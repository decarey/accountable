from collections import Counter
from datetime import date, datetime, timedelta

import pytest
from sqlalchemy import Engine, func, select
from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.bootstrap import ensure_default_user
from app.db.engine import get_engine
from app.db.tables import (
    OPEN_STAGES,
    activities,
    contacts,
    deal_stage_history,
    deals,
    metadata,
    organizations,
    settings,
)
from app.sample_data import insert_sample_data


@pytest.fixture
def seeded(connection: Connection, ctx: RequestContext) -> Connection:
    insert_sample_data(connection, ctx)
    return connection


def month_index(day: date, today: date) -> int:
    """0 for this month, 1 for last month, and so on."""
    return (today.year - day.year) * 12 + today.month - day.month


@pytest.mark.spec("SD1")
def test_organizations_span_eight_industries_with_a_few_long_names(seeded: Connection) -> None:
    rows = seeded.execute(select(organizations.c.name, organizations.c.industry)).all()
    assert len(rows) == 25
    assert len({industry for _, industry in rows}) == 8
    assert sum(len(name) > 60 for name, _ in rows) >= 2
    assert len({name.lower() for name, _ in rows}) == 25


@pytest.mark.spec("SD1")
def test_contacts_cover_every_status_and_include_gaps(seeded: Connection) -> None:
    rows = seeded.execute(select(contacts)).all()
    assert len(rows) == 60
    assert Counter(row.status for row in rows) == {"lead": 24, "qualified": 18, "customer": 18}
    assert sum(row.email is None for row in rows) == 6  # a handful have no email
    bare = [r for r in rows if not (r.email or r.phone or r.job_title or r.organization_id)]
    assert len(bare) == 4  # a few have none of the optional fields
    emails = [row.email.lower() for row in rows if row.email]
    assert len(emails) == len(set(emails))


@pytest.mark.spec("SD1", "R4")
def test_deals_have_the_specified_mix(seeded: Connection, ctx: RequestContext) -> None:
    rows = seeded.execute(select(deals)).all()
    assert len(rows) == 45
    by_stage = Counter(row.stage for row in rows)
    assert by_stage["Won"] == 12 and by_stage["Lost"] == 6
    open_deals = [row for row in rows if row.stage in OPEN_STAGES]
    assert len(open_deals) == 27  # CON-2: 15 + 8 + 4
    assert all(by_stage[stage] >= 6 for stage in OPEN_STAGES)  # spread over all four stages
    late = [d for d in open_deals if d.close_date < ctx.today - timedelta(days=7)]
    assert len(late) == 4  # R4: open and more than 7 days past the close date
    assert sum(d.close_date >= ctx.today + timedelta(days=60) for d in open_deals) == 8
    # Some probabilities are set by hand, the rest follow the stage.
    usual = {"New": 5, "Qualified": 10, "Proposal": 25, "Negotiation": 40}
    assert sum(d.probability != usual[d.stage] for d in open_deals) == 3
    assert {d.probability for d in rows if d.stage == "Won"} == {100}
    assert {d.probability for d in rows if d.stage == "Lost"} == {0}


@pytest.mark.spec("SD1", "DB3")
def test_won_and_lost_deals_are_spread_over_twelve_months_with_an_upward_trend(
    seeded: Connection, ctx: RequestContext
) -> None:
    rows = seeded.execute(
        select(deal_stage_history.c.changed_at, deals.c.value_cents, deals.c.stage)
        .join(deals, deals.c.id == deal_stage_history.c.deal_id)
        .where(deal_stage_history.c.to_stage == deals.c.stage, deals.c.stage.in_(["Won", "Lost"]))
    ).all()
    won = [
        (month_index(r.changed_at.date(), ctx.today), r.value_cents)
        for r in rows
        if r.stage == "Won"
    ]
    lost = [month_index(r.changed_at.date(), ctx.today) for r in rows if r.stage == "Lost"]
    assert len(won) == 12 and len(lost) == 6
    assert all(0 <= month < 12 for month, _ in won) and all(0 <= month < 12 for month in lost)
    assert len({month for month, _ in won}) >= 8
    older = sum(value for month, value in won if month >= 6)
    newer = sum(value for month, value in won if month < 6)
    assert newer > 2 * older  # a visible upward trend
    assert any(month == 0 for month, _ in won)  # something won this month


@pytest.mark.spec("DB3", "SD1")
def test_every_deal_has_a_consistent_stage_history(seeded: Connection, ctx: RequestContext) -> None:
    deal_rows = {row.id: row for row in seeded.execute(select(deals)).all()}
    history = seeded.execute(
        select(deal_stage_history).order_by(deal_stage_history.c.deal_id, deal_stage_history.c.id)
    ).all()
    per_deal: dict[int, list] = {}
    for row in history:
        per_deal.setdefault(row.deal_id, []).append(row)
    assert set(per_deal) == set(deal_rows)
    for deal_id, rows in per_deal.items():
        assert rows[0].from_stage is None and rows[0].to_stage == "New"  # the first change
        for before, after in zip(rows, rows[1:], strict=False):
            assert after.from_stage == before.to_stage
            assert after.changed_at >= before.changed_at
        assert rows[-1].to_stage == deal_rows[deal_id].stage
        assert rows[-1].changed_at <= ctx.now
        if deal_rows[deal_id].stage in ("Won", "Lost"):
            assert rows[-1].changed_at.date() == deal_rows[deal_id].close_date


@pytest.mark.spec("SD1", "DB3")
def test_each_stage_move_has_a_timeline_entry(seeded: Connection) -> None:
    history = seeded.execute(
        select(deal_stage_history.c.deal_id, func.count()).group_by(deal_stage_history.c.deal_id)
    ).all()
    entries = dict(
        seeded.execute(
            select(activities.c.deal_id, func.count())
            .where(activities.c.kind == "stage_change")
            .group_by(activities.c.deal_id)
        ).all()
    )
    for deal_id, rows in history:
        assert entries.get(deal_id, 0) == rows - 1  # the first row, creation, has no entry
    sample = seeded.execute(
        select(activities.c.description).where(activities.c.kind == "stage_change").limit(1)
    ).scalar_one()
    assert sample.startswith("Moved from ") and " to " in sample


@pytest.mark.spec("SD1")
def test_activities_and_follow_ups(seeded: Connection, ctx: RequestContext) -> None:
    user = seeded.execute(select(activities).where(activities.c.kind == "user")).all()
    assert len(user) == 120
    assert {row.type for row in user} == {"note", "call", "email"}
    assert all(row.contact_id or row.deal_id for row in user)
    assert all(row.occurred_at <= ctx.now for row in user)
    open_follow_ups = [r for r in user if r.follow_up_date and not r.done]
    overdue = [r for r in open_follow_ups if r.follow_up_date < ctx.today]
    this_week = [
        r for r in open_follow_ups if ctx.today <= r.follow_up_date < ctx.today + timedelta(days=7)
    ]
    assert len(overdue) == 4 and len(this_week) == 6 and len(open_follow_ups) == 10
    assert any(r.done and r.follow_up_date for r in user)  # done ones exist too


@pytest.mark.spec("SD1", "DB1")
def test_a_deals_contact_belongs_to_its_organization(seeded: Connection) -> None:
    rows = seeded.execute(
        select(deals.c.organization_id, contacts.c.organization_id.label("contact_org")).join(
            contacts, contacts.c.id == deals.c.contact_id
        )
    ).all()
    assert rows and all(row.organization_id == row.contact_org for row in rows)


@pytest.mark.spec("SD1", "DB2", "D1")
def test_no_one_has_dismissed_the_welcome_banner_in_the_sample_data(seeded: Connection) -> None:
    assert seeded.execute(select(func.count()).select_from(settings)).scalar_one() == 0


@pytest.mark.spec("SD1", "R7")
def test_every_row_has_an_owner_and_nothing_is_dated_in_the_future(
    seeded: Connection, ctx: RequestContext
) -> None:
    for table in (organizations, contacts, deals, activities, deal_stage_history, settings):
        bad = seeded.execute(
            select(func.count())
            .select_from(table)
            .where(
                (table.c.owner_id != ctx.user_id)
                | (table.c.created_at > ctx.now)
                | table.c.archived_at.is_not(None)
            )
        ).scalar_one()
        assert bad == 0, table.name


@pytest.mark.spec("SD1")
def test_the_sample_data_is_the_same_every_time(ctx: RequestContext, tmp_path) -> None:
    def dump() -> list:
        engine = get_engine(
            f"sqlite:///{(tmp_path / f'run{len(list(tmp_path.iterdir()))}.db').as_posix()}"
        )
        metadata.create_all(engine)
        with engine.begin() as connection:
            ensure_default_user(connection, ctx)
            insert_sample_data(connection, ctx)
            return [
                connection.execute(select(table).order_by(*table.primary_key.columns)).all()
                for table in (organizations, contacts, deals, activities, deal_stage_history)
            ]

    assert dump() == dump()


@pytest.mark.spec("SD1")
def test_the_data_is_dated_from_today_so_it_always_looks_current(engine: Engine) -> None:
    def late_count(today: date) -> int:
        ctx = RequestContext(
            user_id=1,
            today=today,
            now=datetime.combine(today, datetime.min.time()) + timedelta(hours=12),
        )
        with engine.begin() as connection:
            for table in reversed(metadata.sorted_tables):
                if table.name != "users":
                    connection.execute(table.delete())
            insert_sample_data(connection, ctx)
            rows = connection.execute(
                select(deals.c.close_date).where(deals.c.stage.in_(OPEN_STAGES))
            ).all()
        return sum(r.close_date < today - timedelta(days=7) for r in rows)

    assert late_count(date(2026, 12, 8)) == 4
    assert late_count(date(2027, 6, 30)) == 4


@pytest.mark.spec("SD2")
def test_the_large_option_adds_thousands_of_each_main_record(
    connection: Connection, ctx: RequestContext
) -> None:
    added = insert_sample_data(connection, ctx, large=True)
    for name in ("organizations", "contacts", "deals"):
        assert added[name] >= 5000
        table = {"organizations": organizations, "contacts": contacts, "deals": deals}[name]
        assert connection.execute(select(func.count()).select_from(table)).scalar_one() >= 5000
    # Still unique where the duplicate rules need it, and nothing broke the sample data.
    names = connection.execute(select(func.lower(organizations.c.name))).scalars().all()
    assert len(names) == len(set(names))
    emails = (
        connection.execute(
            select(func.lower(contacts.c.email)).where(contacts.c.email.is_not(None))
        )
        .scalars()
        .all()
    )
    assert len(emails) == len(set(emails))


@pytest.mark.spec("SD1", "DB5")
def test_on_postgres_the_id_sequences_move_past_the_seeded_ids() -> None:
    """The sample data sets its own ids. On Postgres the sequences must follow, or the next new
    record would collide with id 1 (plan risk 1). Checked as the statements issued."""
    from types import SimpleNamespace
    from typing import cast

    from app.db.bootstrap import move_sequences_past_ids

    issued: list[str] = []
    postgres = SimpleNamespace(
        dialect=SimpleNamespace(name="postgresql"),
        execute=lambda statement: issued.append(str(statement)),
    )
    move_sequences_past_ids(cast(Connection, postgres))
    tables = [statement.split("FROM ")[-1] for statement in issued]
    assert sorted(tables) == sorted(
        ["users", "organizations", "contacts", "deals", "activities", "deal_stage_history"]
    )
    assert all("COALESCE(MAX(id), 1), MAX(id) IS NOT NULL" in s for s in issued)

    sqlite = SimpleNamespace(dialect=SimpleNamespace(name="sqlite"), execute=issued.append)
    issued.clear()
    move_sequences_past_ids(cast(Connection, sqlite))
    assert issued == []
