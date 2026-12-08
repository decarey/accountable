from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db.engine import get_engine
from app.db.tables import deals
from tests.conftest import FIXED_TODAY
from tests.factories import Factory


def board(client: TestClient) -> dict:
    response = client.get("/api/pipeline")
    assert response.status_code == 200, response.text
    return response.json()


def column(data: dict, stage: str) -> list[str]:
    return [d["name"] for c in data["columns"] if c["stage"] == stage for d in c["deals"]]


def move(client: TestClient, deal: int, stage: str, before_id: int | None = None):
    body: dict[str, object] = {"stage": stage}
    if before_id is not None:
        body["before_id"] = before_id
    return client.post(f"/api/deals/{deal}/move", json=body)


def positions(stage: str) -> dict[int, int]:
    with get_engine().connect() as connection:
        rows = connection.execute(
            select(deals.c.id, deals.c.position).where(deals.c.stage == stage)
        )
        return {row.id: row.position for row in rows}


@pytest.mark.spec("A12", "P1")
def test_four_open_columns_in_order_with_totals(client: TestClient, make: Factory) -> None:
    org = make.org("Acme")
    make.deal(org, "A", "New", value_cents=1_000_00)  # 5%: 5,000 cents
    make.deal(org, "B", "New", value_cents=2_000_00)  # 5%: 10,000
    make.deal(org, "C", "Proposal", value_cents=4_000_00)  # 25%: 100,000
    make.deal(org, "Won one", "Won")
    make.deal(org, "Lost one", "Lost")
    data = board(client)
    assert [c["stage"] for c in data["columns"]] == ["New", "Qualified", "Proposal", "Negotiation"]
    new, qualified, proposal, negotiation = data["columns"]
    assert (new["count"], new["value_cents"], new["expected_revenue_cents"]) == (2, 300_000, 15_000)
    assert (qualified["count"], qualified["value_cents"]) == (0, 0)
    assert qualified["deals"] == []
    assert (proposal["count"], proposal["expected_revenue_cents"]) == (1, 100_000)
    assert negotiation["count"] == 0
    assert data["totals"] == {"count": 3, "value_cents": 700_000, "expected_revenue_cents": 115_000}
    # Won and Lost are off the board.
    assert "Won one" not in [d["name"] for c in data["columns"] for d in c["deals"]]


@pytest.mark.spec("A12", "P2", "R4")
def test_a_card_carries_what_the_board_shows(client: TestClient, make: Factory) -> None:
    org = make.org("Acme")
    make.deal(org, "Late one", "Negotiation", close_date=FIXED_TODAY - timedelta(days=30))
    make.deal(org, "On time", "Negotiation", close_date=FIXED_TODAY + timedelta(days=30))
    cards = board(client)["columns"][3]["deals"]
    late, fine = cards[0], cards[1]
    assert late["organization"] == {"id": org, "name": "Acme"}
    assert (late["is_late"], fine["is_late"]) == (True, False)
    assert late["value_cents"] == 100_000
    assert late["probability"] == 40
    assert late["close_date"] == str(FIXED_TODAY - timedelta(days=30))


@pytest.mark.spec("A12", "R3", "P1")
def test_archived_deals_are_not_on_the_board(client: TestClient, make: Factory) -> None:
    org = make.org()
    keep = make.deal(org, "Keep")
    gone = make.deal(org, "Gone")
    assert client.delete(f"/api/deals/{gone}").status_code == 200
    data = board(client)
    assert column(data, "New") == ["Keep"]
    assert data["totals"]["count"] == 1
    assert keep


@pytest.mark.spec("A12", "P3")
def test_a_column_is_in_position_order(client: TestClient, make: Factory) -> None:
    org = make.org()
    make.deal(org, "Third", "New", position=3000)
    make.deal(org, "First", "New", position=1000)
    make.deal(org, "Second", "New", position=2000)
    assert column(board(client), "New") == ["First", "Second", "Third"]


@pytest.mark.spec("A13", "A18", "P3")
def test_move_to_another_column_before_a_card(client: TestClient, make: Factory) -> None:
    org = make.org()
    mover = make.deal(org, "Mover", "New")
    make.deal(org, "Q1", "Qualified", position=1000)
    q2 = make.deal(org, "Q2", "Qualified", position=2000)
    response = move(client, mover, "Qualified", before_id=q2)
    assert response.status_code == 200
    data = response.json()
    assert column(data, "Qualified") == ["Q1", "Mover", "Q2"]
    assert column(data, "New") == []
    moved = next(d for c in data["columns"] for d in c["deals"] if d["name"] == "Mover")
    assert (moved["stage"], moved["probability"]) == ("Qualified", 10)  # R6
    assert positions("Qualified")[mover] == 1500  # between 1000 and 2000


@pytest.mark.spec("A13", "A18")
def test_move_with_no_before_id_goes_last(client: TestClient, make: Factory) -> None:
    org = make.org()
    mover = make.deal(org, "Mover", "New")
    make.deal(org, "Q1", "Qualified", position=1000)
    make.deal(org, "Q2", "Qualified", position=2000)
    assert column(move(client, mover, "Qualified").json(), "Qualified") == ["Q1", "Q2", "Mover"]


@pytest.mark.spec("A13", "A18")
def test_move_to_the_front_of_a_column(client: TestClient, make: Factory) -> None:
    org = make.org()
    mover = make.deal(org, "Mover", "New")
    first = make.deal(org, "Q1", "Qualified", position=1000)
    data = move(client, mover, "Qualified", before_id=first).json()
    assert column(data, "Qualified") == ["Mover", "Q1"]
    assert positions("Qualified")[mover] == 0


@pytest.mark.spec("A13")
def test_moving_inside_a_column_changes_only_the_order(client: TestClient, make: Factory) -> None:
    org = make.org()
    a = make.deal(org, "A", "Proposal", position=1000)
    make.deal(org, "B", "Proposal", position=2000)
    c = make.deal(org, "C", "Proposal", position=3000)
    with get_engine().begin() as connection:
        connection.execute(deals.update().where(deals.c.id == a).values(probability=61))
    data = move(client, c, "Proposal", before_id=a).json()
    assert column(data, "Proposal") == ["C", "A", "B"]
    # No stage change: the probability stays, and there is no history or timeline line.
    assert next(d for d in data["columns"][2]["deals"] if d["name"] == "A")["probability"] == 61
    assert client.get(f"/api/deals/{c}/activities").json() == []


@pytest.mark.spec("A13", "A18")
def test_dropping_last_in_the_same_column(client: TestClient, make: Factory) -> None:
    org = make.org()
    a = make.deal(org, "A", "New", position=1000)
    make.deal(org, "B", "New", position=2000)
    assert column(move(client, a, "New").json(), "New") == ["B", "A"]


@pytest.mark.spec("A13", "DB3", "TL2")
def test_a_move_between_columns_writes_history_and_a_timeline_entry(
    client: TestClient, make: Factory
) -> None:
    org = make.org()
    deal = make.deal(org, "Mover", "Qualified")
    move(client, deal, "Proposal")
    entries = client.get(f"/api/deals/{deal}/activities").json()
    assert [e["description"] for e in entries] == ["Moved from Qualified to Proposal"]


@pytest.mark.spec("P8", "A13")
def test_dropping_on_won_or_lost_closes_the_deal_and_leaves_the_board(
    client: TestClient, make: Factory
) -> None:
    org = make.org()
    won = make.deal(org, "Won it", "Negotiation")
    lost = make.deal(org, "Lost it", "Proposal")
    after_won = move(client, won, "Won").json()
    assert "Won it" not in column(after_won, "Negotiation")
    after_lost = move(client, lost, "Lost").json()
    assert after_lost["totals"]["count"] == 0
    fresh = client.get(f"/api/deals/{won}").json()
    assert (fresh["stage"], fresh["probability"], fresh["is_late"]) == ("Won", 100, False)
    assert client.get(f"/api/deals/{lost}").json()["probability"] == 0
    assert [e["description"] for e in client.get(f"/api/deals/{won}/activities").json()] == [
        "Moved from Negotiation to Won"
    ]


@pytest.mark.spec("P4")
def test_undo_is_a_move_back_in_front_of_the_card_that_followed(
    client: TestClient, make: Factory
) -> None:
    org = make.org()
    make.deal(org, "First", "Proposal", position=1000)
    second = make.deal(org, "Second", "Proposal", position=2000)
    third = make.deal(org, "Third", "Proposal", position=3000)
    move(client, second, "Won")
    data = move(client, second, "Proposal", before_id=third).json()
    assert column(data, "Proposal") == ["First", "Second", "Third"]
    assert client.get(f"/api/deals/{second}").json()["probability"] == 25
    assert len(client.get(f"/api/deals/{second}/activities").json()) == 2  # both moves are logged


@pytest.mark.spec("A18")
def test_a_column_is_renumbered_only_when_the_gap_is_used_up(
    client: TestClient, make: Factory
) -> None:
    org = make.org()
    left = make.deal(org, "Left", "Qualified", position=1000)
    right = make.deal(org, "Right", "Qualified", position=1001)
    far = make.deal(org, "Far", "Qualified", position=5000)
    mover = make.deal(org, "Mover", "New")
    data = move(client, mover, "Qualified", before_id=right).json()
    assert column(data, "Qualified") == ["Left", "Mover", "Right", "Far"]
    after = positions("Qualified")
    assert after[left] == 1000
    assert after[mover] == 1500
    assert after[right] == 2000
    assert after[far] == 3000
    # With room to spare nothing else is touched.
    mover2 = make.deal(org, "Mover2", "New")
    move(client, mover2, "Qualified", before_id=far)
    assert positions("Qualified")[right] == 2000


@pytest.mark.spec("A18")
def test_many_drops_between_the_same_two_cards_keep_the_order(
    client: TestClient, make: Factory
) -> None:
    org = make.org()
    top = make.deal(org, "Top", "Qualified", position=1000)
    bottom = make.deal(org, "Bottom", "Qualified", position=2000)
    ids = [make.deal(org, f"N{i}", "New") for i in range(14)]
    for deal in ids:
        move(client, deal, "Qualified", before_id=bottom)
    data = board(client)
    assert column(data, "Qualified") == ["Top", *[f"N{i}" for i in range(14)], "Bottom"]
    assert top and bottom


@pytest.mark.spec("A13", "A17")
def test_bad_moves_are_refused(client: TestClient, make: Factory) -> None:
    org = make.org()
    deal = make.deal(org, "Deal", "New")
    other = make.deal(org, "Other", "Proposal")
    bad_stage = move(client, deal, "Closed")
    assert bad_stage.status_code == 422
    assert "stage" in bad_stage.json()["error"]["fields"]
    elsewhere = move(client, deal, "Qualified", before_id=other)  # other is in Proposal
    assert elsewhere.status_code == 422
    assert "before_id" in elsewhere.json()["error"]["fields"]
    assert move(client, deal, "New", before_id=deal).status_code == 422
    assert move(client, 9999, "New").status_code == 404
    gone = make.deal(org, "Gone", "New")
    client.delete(f"/api/deals/{gone}")
    assert move(client, gone, "Qualified").status_code == 404
    assert move(client, deal, "Qualified", before_id=gone).status_code == 422
    # Nothing moved.
    assert client.get(f"/api/deals/{deal}").json()["stage"] == "New"


@pytest.mark.spec("A13", "R7")
def test_a_move_is_one_transaction(client: TestClient, make: Factory) -> None:
    org = make.org()
    deal = make.deal(org, "Deal", "New")
    stale = move(client, deal, "Qualified", before_id=424242)
    assert stale.status_code == 422
    # The refused move left the stage, probability and timeline alone.
    fresh = client.get(f"/api/deals/{deal}").json()
    assert (fresh["stage"], fresh["probability"]) == ("New", 5)
    assert client.get(f"/api/deals/{deal}/activities").json() == []
