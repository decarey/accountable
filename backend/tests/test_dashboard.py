from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.engine import get_engine
from app.db.tables import activities, deal_stage_history, deals
from app.sample_data import insert_sample_data
from app.services.dashboard import last_months
from tests.conftest import FIXED_NOW, FIXED_TODAY
from tests.factories import Factory


def get(client: TestClient) -> dict:
    response = client.get("/api/dashboard")
    assert response.status_code == 200, response.text
    return response.json()


def history(make: Factory, deal: int, from_stage: str | None, to_stage: str, when: datetime):
    make._insert(
        deal_stage_history,
        {"deal_id": deal, "from_stage": from_stage, "to_stage": to_stage, "changed_at": when},
    )


def deal_at(make: Factory, org: int, name: str, stage: str, value_cents: int) -> int:
    """A deal that is in `stage` now but has no history row for it yet, so a test can write the
    history it wants (the factory's own first row would be dated today)."""
    deal = make.deal(org, name, "New", value_cents=value_cents)
    with get_engine().begin() as connection:
        connection.execute(deal_stage_history.delete().where(deal_stage_history.c.deal_id == deal))
        connection.execute(deals.update().where(deals.c.id == deal).values(stage=stage))
    history(make, deal, None, "New", noon(2026, 1, 5))
    return deal


def noon(year: int, month: int, day: int = 15) -> datetime:
    return datetime(year, month, day, 12, 0, 0)


@pytest.mark.spec("A14", "D2", "R5")
def test_the_four_figures(client: TestClient, make: Factory) -> None:
    org = make.org()
    make.deal(org, "New one", "New", value_cents=1_000_00)  # 5%: 5,000 cents
    make.deal(org, "Proposal", "Proposal", value_cents=4_000_00)  # 25%: 100,000
    make.deal(
        org, "Late", "Negotiation", value_cents=2_000_00, close_date=FIXED_TODAY - timedelta(days=9)
    )  # 40%: 80,000
    make.deal(
        org, "Just on time", "New", value_cents=100_00, close_date=FIXED_TODAY - timedelta(days=7)
    )  # 7 days is not yet late
    won = make.deal(org, "Won", "Won", value_cents=3_000_00)
    history(make, won, "Negotiation", "Won", FIXED_NOW)
    make.deal(
        org, "Lost", "Lost", value_cents=9_000_00, close_date=FIXED_TODAY - timedelta(days=60)
    )
    figures = get(client)["figures"]
    assert figures["open_value_cents"] == 100_000 + 400_000 + 200_000 + 10_000
    assert figures["expected_revenue_cents"] == 5_000 + 100_000 + 80_000 + 500
    assert figures["won_this_month"] == {"count": 1, "value_cents": 300_000}
    assert figures["late_count"] == 1  # Won and Lost are never late


@pytest.mark.spec("A14", "D3", "DB3")
def test_won_by_month_covers_twelve_months_oldest_first(client: TestClient, make: Factory) -> None:
    org = make.org()
    for stamp, value in [(noon(2026, 12, 2), 100), (noon(2026, 12, 5), 250), (noon(2026, 7), 400)]:
        deal = deal_at(make, org, f"Won {stamp:%m-%d} {value}", "Won", value * 100)
        history(make, deal, "Proposal", "Won", stamp)
    too_old = deal_at(make, org, "Too old", "Won", 999_00)
    history(make, too_old, "Proposal", "Won", noon(2025, 11))
    data = get(client)["won_by_month"]
    assert len(data) == 12
    assert [m["month"] for m in data] == last_months(FIXED_TODAY)
    assert data[0]["month"] == "2026-01"
    assert data[-1]["month"] == "2026-12"
    by = {m["month"]: m for m in data}
    assert by["2026-12"] == {"month": "2026-12", "count": 2, "value_cents": 35_000}
    assert by["2026-07"] == {"month": "2026-07", "count": 1, "value_cents": 40_000}
    assert sum(m["count"] for m in data) == 3  # the one from last November is outside the window
    assert by["2026-03"]["count"] == 0


@pytest.mark.spec("D3")
def test_a_deal_counts_in_the_month_of_its_latest_win_and_not_once_it_is_reopened(
    client: TestClient, make: Factory
) -> None:
    org = make.org()
    again = deal_at(make, org, "Won twice", "Won", 100_00)
    history(make, again, "Proposal", "Won", noon(2026, 8))
    history(make, again, "Won", "Negotiation", noon(2026, 9))
    history(make, again, "Negotiation", "Won", noon(2026, 10))
    reopened = deal_at(make, org, "Reopened", "Negotiation", 50_00)
    history(make, reopened, "Negotiation", "Won", noon(2026, 8))
    history(make, reopened, "Won", "Negotiation", noon(2026, 9))
    by = {m["month"]: m for m in get(client)["won_by_month"]}
    assert by["2026-10"]["count"] == 1
    assert by["2026-08"]["count"] == 0
    assert sum(m["count"] for m in by.values()) == 1


@pytest.mark.spec("A14", "D4", "DEC1")
def test_the_funnel_counts_a_deal_at_every_stage_it_reached(
    client: TestClient, make: Factory
) -> None:
    org = make.org()
    make.deal(org, "Only new", "New", value_cents=100_00)
    make.deal(org, "Qualified", "Qualified", value_cents=200_00)
    lost = make.deal(org, "Lost at Proposal", "Lost", value_cents=400_00)
    history(make, lost, "New", "Qualified", noon(2026, 10))
    history(make, lost, "Qualified", "Proposal", noon(2026, 11))
    history(make, lost, "Proposal", "Lost", noon(2026, 12, 1))
    won = make.deal(org, "Won", "Won", value_cents=800_00)
    for a, b in [("New", "Qualified"), ("Qualified", "Proposal"), ("Proposal", "Negotiation")]:
        history(make, won, a, b, noon(2026, 9))
    history(make, won, "Negotiation", "Won", noon(2026, 10))
    back = make.deal(org, "Won then back", "Proposal", value_cents=1_600_00)
    history(make, back, "Negotiation", "Won", noon(2026, 10))
    history(make, back, "Won", "Proposal", noon(2026, 11))
    funnel = {band["stage"]: band for band in get(client)["funnel"]}
    assert list(funnel) == ["New", "Qualified", "Proposal", "Negotiation", "Won"]
    # Everyone reached New: 100 + 200 + 400 + 800 + 1,600.
    assert (funnel["New"]["count"], funnel["New"]["value_cents"]) == (5, 310_000)
    # Qualified and beyond: not "Only new".
    assert (funnel["Qualified"]["count"], funnel["Qualified"]["value_cents"]) == (4, 300_000)
    # Proposal and beyond: Qualified is out; the lost one got this far.
    assert (funnel["Proposal"]["count"], funnel["Proposal"]["value_cents"]) == (3, 280_000)
    # Negotiation and beyond: only the won one and the one that went back.
    assert (funnel["Negotiation"]["count"], funnel["Negotiation"]["value_cents"]) == (2, 240_000)
    assert (funnel["Won"]["count"], funnel["Won"]["value_cents"]) == (2, 240_000)


@pytest.mark.spec("D4", "R3")
def test_archived_deals_are_not_in_the_funnel_or_the_month_series(
    client: TestClient, make: Factory
) -> None:
    org = make.org()
    won = make.deal(org, "Won", "Won", value_cents=100_00)
    history(make, won, "Proposal", "Won", FIXED_NOW)
    assert client.delete(f"/api/deals/{won}").status_code == 200
    data = get(client)
    assert data["funnel"][0]["count"] == 0
    assert data["won_by_month"][-1]["count"] == 0
    assert data["figures"]["won_this_month"]["count"] == 0


@pytest.mark.spec("A14", "D5")
def test_pipeline_by_stage_matches_the_board(client: TestClient, make: Factory) -> None:
    org = make.org()
    make.deal(org, "A", "New", value_cents=1_000_00)
    make.deal(org, "B", "Proposal", value_cents=4_000_00)
    make.deal(org, "C", "Proposal", value_cents=2_000_00)
    stages = get(client)["by_stage"]
    assert [s["stage"] for s in stages] == ["New", "Qualified", "Proposal", "Negotiation"]
    new, qualified, proposal, _ = stages
    assert (new["count"], new["value_cents"], new["expected_revenue_cents"]) == (1, 100_000, 5_000)
    assert qualified == {
        "stage": "Qualified",
        "count": 0,
        "value_cents": 0,
        "expected_revenue_cents": 0,
    }
    assert (proposal["value_cents"], proposal["expected_revenue_cents"]) == (600_000, 150_000)


@pytest.mark.spec("A14", "D6", "A11")
def test_follow_ups_are_the_first_ten_with_the_total(client: TestClient, make: Factory) -> None:
    contact = make.contact()
    for n in range(12):
        make.activity(
            contact=contact,
            description=f"F{n:02d}",
            follow_up_date=FIXED_TODAY + timedelta(days=n - 3),
        )
    follow_ups = get(client)["follow_ups"]
    assert follow_ups["total"] == 12
    assert [f["description"] for f in follow_ups["items"]] == [f"F{n:02d}" for n in range(10)]
    assert follow_ups["items"][0]["days_overdue"] == 3


@pytest.mark.spec("A14", "D7")
def test_recent_activity_is_the_latest_ten_including_stage_moves(
    client: TestClient, make: Factory
) -> None:
    org = make.org()
    contact = make.contact(org=org)
    for n in range(11):
        make.activity(
            contact=contact,
            description=f"Entry {n}",
            occurred_at=FIXED_NOW - timedelta(days=20 - n),
        )
    deal = make.deal(org)
    client.patch(f"/api/deals/{deal}", json={"stage": "Qualified"})  # a system entry, now
    recent = get(client)["recent_activity"]
    assert len(recent) == 10
    assert recent[0]["description"] == "Moved from New to Qualified"
    assert recent[0]["kind"] == "stage_change"
    assert [r["description"] for r in recent[1:4]] == ["Entry 10", "Entry 9", "Entry 8"]
    assert "Entry 0" not in [r["description"] for r in recent]


@pytest.mark.spec("A16", "D1", "DB2")
def test_the_welcome_setting_starts_open_and_stays_dismissed(client: TestClient) -> None:
    assert client.get("/api/settings").json() == {"welcome_dismissed": False}
    assert client.patch("/api/settings", json={"welcome_dismissed": True}).json() == {
        "welcome_dismissed": True
    }
    assert client.get("/api/settings").json() == {"welcome_dismissed": True}
    # An empty patch changes nothing, and it can be turned back on.
    assert client.patch("/api/settings", json={}).json() == {"welcome_dismissed": True}
    assert client.patch("/api/settings", json={"welcome_dismissed": False}).json() == {
        "welcome_dismissed": False
    }


@pytest.mark.spec("A14", "D2", "D3", "D4", "SD1")
def test_figures_on_the_sample_data_equal_values_worked_out_from_the_raw_rows(
    client: TestClient, connection: Connection, ctx: RequestContext
) -> None:
    insert_sample_data(connection, ctx)
    connection.commit()
    data = get(client)
    with get_engine().connect() as raw:
        open_rows = raw.execute(
            select(deals.c.value_cents, deals.c.probability, deals.c.close_date).where(
                deals.c.stage.in_(["New", "Qualified", "Proposal", "Negotiation"]),
                deals.c.archived_at.is_(None),
            )
        ).all()
        won_rows = raw.execute(
            select(deals.c.id, deals.c.value_cents).where(
                deals.c.stage == "Won", deals.c.archived_at.is_(None)
            )
        ).all()
        won_at = {
            row.deal_id: max(
                r.changed_at
                for r in raw.execute(
                    select(deal_stage_history.c.changed_at).where(
                        deal_stage_history.c.deal_id == row.deal_id,
                        deal_stage_history.c.to_stage == "Won",
                    )
                )
            )
            for row in raw.execute(
                select(deal_stage_history.c.deal_id)
                .where(deal_stage_history.c.to_stage == "Won")
                .distinct()
            )
        }
        recent = (
            raw.execute(
                select(activities.c.description)
                .where(activities.c.archived_at.is_(None))
                .order_by(activities.c.occurred_at.desc(), activities.c.id.desc())
                .limit(10)
            )
            .scalars()
            .all()
        )
    figures = data["figures"]
    assert figures["open_value_cents"] == sum(r.value_cents for r in open_rows)
    assert figures["expected_revenue_cents"] == sum(
        (r.value_cents * r.probability + 50) // 100 for r in open_rows
    )
    assert figures["late_count"] == sum(
        1 for r in open_rows if r.close_date and r.close_date < FIXED_TODAY - timedelta(days=7)
    )
    assert len(open_rows) == 27
    in_window = {m["month"] for m in data["won_by_month"]}
    expected = {}
    for row in won_rows:
        local = won_at[row.id].replace(tzinfo=__import__("datetime").UTC).astimezone().date()
        key = f"{local.year:04d}-{local.month:02d}"
        if key in in_window:
            expected[key] = expected.get(key, 0) + row.value_cents
    assert {
        m["month"]: m["value_cents"] for m in data["won_by_month"] if m["value_cents"]
    } == expected
    assert [r["description"] for r in data["recent_activity"]] == list(recent)
    funnel = data["funnel"]
    assert funnel[0]["count"] == 45  # every deal reached New
    values = [band["value_cents"] for band in funnel]
    assert values == sorted(values, reverse=True)  # a funnel only narrows
