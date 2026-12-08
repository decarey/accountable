"""change_stage() is the only place a stage changes: R6, DB3, AMB-10 to AMB-12."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select

from app.db.tables import activities, deal_stage_history, deals
from tests.factories import Factory

URL = "/api/deals"


def history(engine: Engine, deal_id: int) -> list[tuple[str | None, str]]:
    with engine.connect() as connection:
        rows = connection.execute(
            select(deal_stage_history.c.from_stage, deal_stage_history.c.to_stage)
            .where(deal_stage_history.c.deal_id == deal_id)
            .order_by(deal_stage_history.c.id)
        )
        return [(row.from_stage, row.to_stage) for row in rows]


def timeline(engine: Engine, deal_id: int) -> list[tuple[str, str]]:
    with engine.connect() as connection:
        rows = connection.execute(
            select(activities.c.kind, activities.c.description)
            .where(activities.c.deal_id == deal_id)
            .order_by(activities.c.id)
        )
        return [(row.kind, row.description) for row in rows]


@pytest.fixture
def deal(client: TestClient) -> int:
    org = client.post("/api/organizations", json={"name": "Acme Ltd"}).json()["id"]
    return client.post(
        URL, json={"name": "Big order", "organization_id": org, "value_cents": 1_000_000}
    ).json()["id"]


@pytest.mark.spec("DB3")
def test_creating_a_deal_writes_a_history_row_but_no_timeline_entry(
    deal: int, engine: Engine
) -> None:
    assert history(engine, deal) == [(None, "New")]
    assert timeline(engine, deal) == []


@pytest.mark.spec("R6", "A5")
@pytest.mark.parametrize(
    ("stage", "probability"),
    [("Qualified", 10), ("Proposal", 25), ("Negotiation", 40), ("Won", 100), ("Lost", 0)],
)
def test_a_stage_change_takes_the_new_stages_probability(
    client: TestClient, deal: int, stage: str, probability: int
) -> None:
    body = client.patch(f"{URL}/{deal}", json={"stage": stage}).json()
    assert (body["stage"], body["probability"]) == (stage, probability)


@pytest.mark.spec("R6")
def test_a_hand_set_probability_stays_until_the_stage_next_changes(
    client: TestClient, deal: int
) -> None:
    client.patch(f"{URL}/{deal}", json={"probability": 73})
    assert client.get(f"{URL}/{deal}").json()["probability"] == 73
    # Edits that don't change the stage leave it alone.
    client.patch(f"{URL}/{deal}", json={"name": "Renamed", "value_cents": 5})
    assert client.get(f"{URL}/{deal}").json()["probability"] == 73
    # The same stage sent again is not a change.
    client.patch(f"{URL}/{deal}", json={"stage": "New"})
    assert client.get(f"{URL}/{deal}").json()["probability"] == 73
    # The next stage change replaces it.
    assert client.patch(f"{URL}/{deal}", json={"stage": "Proposal"}).json()["probability"] == 25


@pytest.mark.spec("R6", "F-DEAL6")
def test_a_probability_sent_with_the_stage_change_wins(client: TestClient, deal: int) -> None:
    body = client.patch(f"{URL}/{deal}", json={"stage": "Proposal", "probability": 60}).json()
    assert (body["stage"], body["probability"]) == ("Proposal", 60)


@pytest.mark.spec("DB3", "TL3")
def test_every_stage_change_writes_one_history_row_and_one_timeline_entry(
    client: TestClient, deal: int, engine: Engine
) -> None:
    client.patch(f"{URL}/{deal}", json={"stage": "Qualified"})
    client.patch(f"{URL}/{deal}", json={"stage": "Won"})
    client.patch(f"{URL}/{deal}", json={"stage": "Negotiation"})  # back from Won
    assert history(engine, deal) == [
        (None, "New"),
        ("New", "Qualified"),
        ("Qualified", "Won"),
        ("Won", "Negotiation"),
    ]
    assert timeline(engine, deal) == [
        ("stage_change", "Moved from New to Qualified"),
        ("stage_change", "Moved from Qualified to Won"),
        ("stage_change", "Moved from Won to Negotiation"),
    ]


@pytest.mark.spec("DB3")
def test_edits_that_keep_the_stage_write_no_history_and_no_timeline(
    client: TestClient, deal: int, engine: Engine
) -> None:
    client.patch(f"{URL}/{deal}", json={"stage": "New", "name": "Same stage"})
    assert history(engine, deal) == [(None, "New")]
    assert timeline(engine, deal) == []


@pytest.mark.spec("A5", "R3")
def test_a_refused_edit_changes_neither_the_stage_nor_the_history(
    client: TestClient, deal: int, engine: Engine
) -> None:
    refused = client.patch(f"{URL}/{deal}", json={"stage": "Won", "name": ""})
    assert refused.status_code == 422
    assert client.get(f"{URL}/{deal}").json()["stage"] == "New"
    assert history(engine, deal) == [(None, "New")]


@pytest.mark.spec("A18")
def test_a_card_that_arrives_in_a_column_goes_last(client: TestClient, make: Factory) -> None:
    org = make.org("Acme")
    first = make.deal(org, name="first", stage="Proposal")
    second = client.post(
        URL, json={"name": "second", "organization_id": org, "value_cents": 1, "stage": "Proposal"}
    ).json()
    moved = client.patch(f"{URL}/{first}", json={"stage": "Qualified"}).json()
    assert second["position"] > 0
    back = client.patch(f"{URL}/{first}", json={"stage": "Proposal"}).json()
    assert back["position"] > second["position"]
    assert moved["position"] > 0


@pytest.mark.spec("R6", "DB3")
def test_the_stage_rule_has_one_owner(engine: Engine) -> None:
    """Only change_stage() sets a deal's stage after it is created (AGENTS.md)."""
    import ast
    from pathlib import Path

    app = Path(__file__).resolve().parents[1] / "app"
    offenders: list[str] = []
    for path in sorted(app.rglob("*.py")):
        if path.name in {"deals.py", "sample_data.py", "tables.py", "seed.py"}:
            continue
        tree = ast.parse(path.read_text())
        for node in ast.walk(tree):
            if isinstance(node, ast.Constant) and node.value == "stage":
                offenders.append(f"{path.relative_to(app)}:{node.lineno}")
    assert not offenders, f"stage is written outside services/deals.py: {offenders}"
    assert deals.c.stage is not None
