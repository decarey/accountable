import io

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import Engine, inspect, select, text
from sqlalchemy.exc import IntegrityError

from app.db.bootstrap import alembic_config, is_new, migrate, run_alembic
from app.db.engine import get_engine
from app.db.tables import metadata, users


@pytest.fixture
def migrated(test_database_url: str) -> Engine:
    engine = get_engine(test_database_url)
    assert is_new(engine)
    migrate(engine)
    return engine


@pytest.mark.spec("DB1", "DB2", "DB3", "DB4")
def test_migrations_build_a_schema_with_no_drift_from_the_table_definitions(
    migrated: Engine,
) -> None:
    assert not is_new(migrated)
    with migrated.connect() as connection:
        differences = compare_metadata(MigrationContext.configure(connection), metadata)
    assert differences == [], "run `alembic revision --autogenerate` and review the result"
    assert set(inspect(migrated).get_table_names()) == {
        *(table.name for table in metadata.sorted_tables),
        "alembic_version",
    }


@pytest.mark.spec("DB1", "R7")
def test_the_migrations_create_the_sample_data_user(migrated: Engine) -> None:
    with migrated.connect() as connection:
        user = connection.execute(select(users)).one()
    assert (user.id, user.name, user.owner_id) == (1, "Sample data", None)


@pytest.mark.spec("DB1", "DB4")
def test_the_migration_creates_the_duplicate_rule_indexes(migrated: Engine) -> None:
    # Autogenerate cannot see these, so the migration adds them by hand. Check they exist.
    with migrated.connect() as connection:
        sql = dict(
            connection.execute(
                text("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL")
            ).all()
        )
    for name, expression in (
        ("ux_organizations_name_active", "lower(name)"),
        ("ux_contacts_email_active", "lower(email)"),
    ):
        assert (
            "UNIQUE" in sql[name] and expression in sql[name] and "archived_at IS NULL" in sql[name]
        )


def test_running_the_migrations_twice_is_harmless(migrated: Engine) -> None:
    migrate(migrated)
    with migrated.connect() as connection:
        assert connection.execute(select(users.c.id)).all() == [(1,)]


def test_the_migration_can_be_undone(migrated: Engine) -> None:
    run_alembic(migrated, lambda config: command.downgrade(config, "base"))
    assert inspect(migrated).get_table_names() == ["alembic_version"]


# ---- 0002: people who sign in, who changed what, and Postgres's own rules


def _fill_a_0001_database(engine: Engine) -> None:
    """A database as the MVP left it: records, an archived one, history and the shared setting."""
    stamp = "'2026-12-01 09:00:00', '2026-12-02 09:00:00', 1"
    statements = [
        f"INSERT INTO organizations (id, name, created_at, updated_at, owner_id) "
        f"VALUES (1, 'Acme', {stamp}), (2, 'Old Co', {stamp})",
        "UPDATE organizations SET archived_at = '2026-12-03 09:00:00' WHERE id = 2",
        f"INSERT INTO contacts (id, name, email, organization_id, created_at, updated_at, owner_id)"
        f" VALUES (1, 'Ana', 'ana@acme.example', 1, {stamp})",
        f"INSERT INTO deals (id, name, value_cents, probability, organization_id, contact_id, "
        f"created_at, updated_at, owner_id) VALUES (1, 'Renewal', 500000, 5, 1, 1, {stamp})",
        f"INSERT INTO deal_stage_history (id, deal_id, to_stage, changed_at, created_at, "
        f"updated_at, owner_id) VALUES (1, 1, 'New', '2026-12-01 09:00:00', {stamp})",
        f"INSERT INTO activities (id, type, description, occurred_at, contact_id, deal_id, "
        f"created_at, updated_at, owner_id) "
        f"VALUES (1, 'call', 'Called', '2026-12-01 09:00:00', 1, 1, {stamp})",
        f"INSERT INTO settings (key, value, created_at, updated_at, owner_id) "
        f"VALUES ('welcome_dismissed', 'true', {stamp})",
    ]
    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))


@pytest.mark.spec("DB1", "DB2", "DB5", "R7")
def test_0002_keeps_every_record_and_says_who_changed_each_one(test_database_url: str) -> None:
    engine = get_engine(test_database_url)
    run_alembic(engine, lambda config: command.upgrade(config, "0001"))
    _fill_a_0001_database(engine)
    migrate(engine)

    with engine.connect() as connection:
        for table, count in (
            ("organizations", 2),
            ("contacts", 1),
            ("deals", 1),
            ("activities", 1),
            ("deal_stage_history", 1),
        ):
            assert connection.execute(text(f"SELECT COUNT(*) FROM {table}")).scalar_one() == count
        for table in ("organizations", "contacts", "deals", "activities"):
            who = connection.execute(text(f"SELECT DISTINCT updated_by_id FROM {table}")).all()
            assert who == [(1,)], table
        user = connection.execute(select(users)).one()
        assert (user.id, user.name, user.auth_id, user.email) == (1, "Sample data", None, None)
        # Dismissal is now each person's own, so the shared row is gone and the banner is back.
        assert connection.execute(text("SELECT COUNT(*) FROM settings")).scalar_one() == 0
        archived = connection.execute(text("SELECT archived_at FROM organizations WHERE id = 2"))
        assert archived.scalar_one() is not None
        differences = compare_metadata(MigrationContext.configure(connection), metadata)
    assert differences == []


@pytest.mark.spec("DB1", "F-ORG1", "F-CON2")
def test_0002_keeps_the_duplicate_rule_indexes_on_sqlite(migrated: Engine) -> None:
    with migrated.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO organizations (name, created_at, updated_at, owner_id, updated_by_id)"
                " VALUES ('Acme', '2026-12-01', '2026-12-01', 1, 1)"
            )
        )
    with pytest.raises(IntegrityError), migrated.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO organizations (name, created_at, updated_at, owner_id, updated_by_id)"
                " VALUES ('ACME', '2026-12-01', '2026-12-01', 1, 1)"
            )
        )


def postgres_sql(monkeypatch: pytest.MonkeyPatch, *, downgrade: bool = False) -> str:
    """The SQL the migrations would run on Postgres, written out by alembic without a database."""
    monkeypatch.setenv("DATABASE_URL", "postgresql://someone@db.example/postgres")
    config = alembic_config()
    config.output_buffer = io.StringIO()
    if downgrade:
        command.downgrade(config, "0002:0001", sql=True)
    else:
        command.upgrade(config, "head", sql=True)
    return config.output_buffer.getvalue()


@pytest.mark.spec("DB6")
def test_on_postgres_row_level_security_is_on_for_every_table(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    sql = postgres_sql(monkeypatch)
    for table in [*(t.name for t in metadata.sorted_tables), "alembic_version"]:
        assert f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY" in sql, table
    assert "CREATE POLICY" not in sql  # no policies: the Data API can reach nothing


@pytest.mark.spec("R10", "F-ORG1", "F-CON2")
def test_on_postgres_the_duplicate_indexes_fold_case_in_every_alphabet(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    sql = postgres_sql(monkeypatch)
    assert (
        "CREATE UNIQUE INDEX ux_organizations_name_active ON organizations "
        '(lower(name COLLATE "und-x-icu")) WHERE archived_at IS NULL' in sql
    )
    assert (
        "CREATE UNIQUE INDEX ux_contacts_email_active ON contacts "
        '(lower(email COLLATE "und-x-icu")) WHERE archived_at IS NULL AND email IS NOT NULL' in sql
    )


@pytest.mark.spec("DB5")
def test_on_postgres_every_id_sequence_moves_past_the_largest_id(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    sql = postgres_sql(monkeypatch)
    for table in (
        "users",
        "organizations",
        "contacts",
        "deals",
        "activities",
        "deal_stage_history",
    ):
        assert f"setval(pg_get_serial_sequence('{table}', 'id')" in sql, table


def test_on_postgres_0002_can_be_undone(monkeypatch: pytest.MonkeyPatch) -> None:
    sql = postgres_sql(monkeypatch, downgrade=True)
    assert "DISABLE ROW LEVEL SECURITY" in sql
    assert "DROP COLUMN updated_by_id" in sql


@pytest.mark.spec("DB1")
def test_foreign_keys_are_enforced_again_after_migrating(migrated: Engine) -> None:
    for _ in range(3):  # every pooled connection, including the one that migrated
        with pytest.raises(IntegrityError), migrated.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO contacts (name, organization_id, created_at, updated_at, "
                    "owner_id, updated_by_id) VALUES ('Jo', 999, '2026-12-01', '2026-12-01', 1, 1)"
                )
            )
