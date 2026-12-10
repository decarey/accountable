import pytest
from sqlalchemy import Engine, inspect, select, text, update
from sqlalchemy.engine import Connection
from sqlalchemy.exc import IntegrityError

from app.context import SAMPLE_DATA_USER_ID, RequestContext
from app.db.scope import active, stamp_archived, stamp_changed, stamp_new
from app.db.tables import (
    STANDARD_COLUMN_NAMES,
    activities,
    contacts,
    deals,
    metadata,
    organizations,
    settings,
    users,
)

pytestmark = pytest.mark.usefixtures("engine")


def add_org(connection: Connection, ctx: RequestContext, name: str = "Acme Ltd") -> int:
    result = connection.execute(
        organizations.insert().values(**stamp_new(ctx, organizations, {"name": name}))
    )
    assert result.inserted_primary_key is not None
    return int(result.inserted_primary_key[0])


@pytest.mark.spec("DB1")
def test_every_table_has_the_standard_columns(engine: Engine) -> None:
    names = {table.name for table in metadata.sorted_tables}
    assert names == {
        "users",
        "organizations",
        "contacts",
        "deals",
        "activities",
        "deal_stage_history",
        "settings",
    }
    inspector = inspect(engine)
    for name in names:
        columns = {column["name"] for column in inspector.get_columns(name)}
        assert set(STANDARD_COLUMN_NAMES) <= columns, f"{name} is missing a standard column"
        # Everything except `settings` (keyed by person and name) has an integer id.
        assert ("id" in columns) == (name != "settings"), name


@pytest.mark.spec("DB1", "R7")
def test_new_rows_are_owned_by_the_default_user_with_server_timestamps(
    connection: Connection, ctx: RequestContext
) -> None:
    org_id = add_org(connection, ctx)
    row = connection.execute(select(organizations).where(organizations.c.id == org_id)).one()
    assert row.owner_id == SAMPLE_DATA_USER_ID
    assert row.created_at == ctx.now
    assert row.updated_at == ctx.now
    assert row.archived_at is None


@pytest.mark.spec("DB1", "R7")
def test_the_sample_data_user_exists_and_has_no_owner(connection: Connection) -> None:
    user = connection.execute(select(users)).one()
    assert (user.id, user.name, user.owner_id) == (SAMPLE_DATA_USER_ID, "Sample data", None)


@pytest.mark.spec("DB1", "R7")
def test_updating_moves_updated_at(connection: Connection, ctx: RequestContext) -> None:
    org_id = add_org(connection, ctx)
    later = RequestContext(ctx.user_id, ctx.today, ctx.now.replace(hour=15))
    connection.execute(
        update(organizations)
        .where(organizations.c.id == org_id)
        .values(**stamp_changed(later, organizations, {"industry": "Retail"}))
    )
    row = connection.execute(select(organizations).where(organizations.c.id == org_id)).one()
    assert row.created_at == ctx.now
    assert row.updated_at == later.now > row.created_at


@pytest.mark.spec("R3")
def test_active_hides_archived_rows_but_they_stay_in_the_table(
    connection: Connection, ctx: RequestContext
) -> None:
    keep = add_org(connection, ctx, "Keep Ltd")
    gone = add_org(connection, ctx, "Gone Ltd")
    connection.execute(
        update(organizations)
        .where(organizations.c.id == gone)
        .values(**stamp_archived(ctx, organizations))
    )
    visible = connection.execute(select(organizations.c.id).where(active(organizations))).scalars()
    assert list(visible) == [keep]
    # Archiving flags the row; it is never erased (success criterion 8).
    everything = connection.execute(select(organizations.c.id).order_by(organizations.c.id))
    assert list(everything.scalars()) == [keep, gone]


@pytest.mark.spec("DB1")
def test_foreign_keys_are_enforced(connection: Connection, ctx: RequestContext) -> None:
    with pytest.raises(IntegrityError):
        connection.execute(
            deals.insert().values(
                **stamp_new(
                    ctx,
                    deals,
                    {
                        "name": "Orphan",
                        "value_cents": 100,
                        "probability": 5,
                        "organization_id": 999,
                    },
                )
            )
        )


@pytest.mark.spec("DB1")
def test_a_deal_cannot_have_a_negative_value_or_an_impossible_probability(
    connection: Connection, ctx: RequestContext
) -> None:
    org_id = add_org(connection, ctx)

    def deal(**changes) -> dict:
        values = {
            "name": "Deal",
            "value_cents": 100,
            "probability": 5,
            "organization_id": org_id,
            **changes,
        }
        return stamp_new(ctx, deals, values)

    for bad in ({"value_cents": -1}, {"probability": 101}, {"probability": -1}, {"stage": "Dead"}):
        with connection.begin_nested(), pytest.raises(IntegrityError):
            connection.execute(deals.insert().values(**deal(**bad)))
    connection.execute(deals.insert().values(**deal()))


@pytest.mark.spec("DB1")
def test_an_activity_needs_a_contact_or_a_deal(connection: Connection, ctx: RequestContext) -> None:
    orphan = stamp_new(
        ctx,
        activities,
        {"kind": "user", "type": "note", "description": "x", "occurred_at": ctx.now},
    )
    with connection.begin_nested(), pytest.raises(IntegrityError):
        connection.execute(activities.insert().values(**orphan))
    org_id = add_org(connection, ctx)
    contact = connection.execute(
        contacts.insert().values(
            **stamp_new(ctx, contacts, {"name": "Jo", "status": "lead", "organization_id": org_id})
        )
    )
    assert contact.inserted_primary_key is not None
    connection.execute(
        activities.insert().values(**{**orphan, "contact_id": contact.inserted_primary_key[0]})
    )


@pytest.mark.spec("DB4")
def test_the_key_indexes_exist(engine: Engine) -> None:
    inspector = inspect(engine)

    def index_columns(table: str) -> dict[str | None, list[str | None]]:
        return {i["name"]: list(i["column_names"]) for i in inspector.get_indexes(table)}

    assert index_columns("deals")["ix_deals_stage_position"] == ["stage", "position"]
    assert index_columns("activities")["ix_activities_follow_up_date"] == ["follow_up_date"]
    # The archive flag, with the searched and sorted columns.
    assert index_columns("organizations")["ix_organizations_archived_name"] == [
        "archived_at",
        "name",
    ]
    assert index_columns("contacts")["ix_contacts_archived_name"] == ["archived_at", "name"]
    assert index_columns("deals")["ix_deals_archived_name"] == ["archived_at", "name"]
    assert index_columns("deals")["ix_deals_close_date"] == ["close_date"]
    # SQLAlchemy cannot reflect expression indexes, so read the two duplicate-rule ones directly.
    with engine.connect() as connection:
        sql = dict(
            connection.execute(
                text("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL")
            ).all()
        )
    assert "lower(name)" in sql["ux_organizations_name_active"]
    assert "UNIQUE" in sql["ux_organizations_name_active"]
    assert "lower(email)" in sql["ux_contacts_email_active"]


@pytest.mark.spec("DB1")
def test_duplicate_names_and_emails_are_refused_ignoring_case_and_archived_rows(
    connection: Connection, ctx: RequestContext
) -> None:
    add_org(connection, ctx, "Acme Ltd")
    with connection.begin_nested(), pytest.raises(IntegrityError):
        add_org(connection, ctx, "ACME LTD")

    def contact(email: str | None) -> dict:
        return stamp_new(ctx, contacts, {"name": "Jo", "status": "lead", "email": email})

    connection.execute(contacts.insert().values(**contact("jo@acme.example")))
    with connection.begin_nested(), pytest.raises(IntegrityError):
        connection.execute(contacts.insert().values(**contact("JO@Acme.Example")))
    # A contact with no email is never blocked.
    connection.execute(contacts.insert().values(**contact(None)))
    connection.execute(contacts.insert().values(**contact(None)))

    # An archived record doesn't count, so the name can be used again.
    connection.execute(
        update(organizations)
        .where(organizations.c.name == "Acme Ltd")
        .values(**stamp_archived(ctx, organizations))
    )
    add_org(connection, ctx, "Acme Ltd")


@pytest.mark.spec("DB2")
def test_settings_hold_a_key_and_a_value_for_each_person(
    connection: Connection, ctx: RequestContext
) -> None:
    def setting(user_id: int, value: str) -> dict:
        return stamp_new(
            ctx, settings, {"user_id": user_id, "key": "welcome_dismissed", "value": value}
        )

    connection.execute(settings.insert().values(**setting(SAMPLE_DATA_USER_ID, "true")))
    row = connection.execute(select(settings)).one()
    assert (row.user_id, row.key, row.value) == (SAMPLE_DATA_USER_ID, "welcome_dismissed", "true")
    with connection.begin_nested(), pytest.raises(IntegrityError):
        connection.execute(settings.insert().values(**setting(SAMPLE_DATA_USER_ID, "x")))
