from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update

from app.db.engine import get_engine
from app.db.tables import organizations
from tests.conftest import FIXED_NOW
from tests.factories import Factory


def search(client: TestClient, q: str | None = None) -> dict:
    response = client.get("/api/search", params={} if q is None else {"q": q})
    assert response.status_code == 200, response.text
    return response.json()


def names(group: list[dict]) -> list[str]:
    return [item["name"] for item in group]


@pytest.mark.spec("A15", "GS1")
def test_one_search_finds_all_three_kinds_grouped(client: TestClient, make: Factory) -> None:
    org = make.org("Nimbus Cloud", industry="Software")
    contact = make.contact("Nina Nimbus", org=org, email="nina@nimbus.example")
    make.deal(org, "Nimbus rollout", "Proposal", value_cents=20_000_00, contact=contact)
    make.org("Unrelated Ltd")
    found = search(client, "nimbus")
    assert names(found["organizations"]) == ["Nimbus Cloud"]
    assert names(found["contacts"]) == ["Nina Nimbus"]
    assert names(found["deals"]) == ["Nimbus rollout"]
    # The key detail each result shows: industry, email and organization, stage and value.
    assert found["organizations"][0]["industry"] == "Software"
    assert found["contacts"][0]["email"] == "nina@nimbus.example"
    assert found["contacts"][0]["organization"]["name"] == "Nimbus Cloud"
    assert found["deals"][0]["stage"] == "Proposal"
    assert found["deals"][0]["value_cents"] == 2_000_000
    assert found["deals"][0]["organization"]["name"] == "Nimbus Cloud"


@pytest.mark.spec("GS1", "T1")
def test_it_matches_the_fields_each_table_searches_and_ignores_case(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Harbour Freight", website="https://harbour.example")
    make.contact("Pat Quay", org=org, email="pat@quay.example", job_title="Dockmaster")
    assert names(search(client, "HARBOUR")["organizations"]) == ["Harbour Freight"]
    assert names(search(client, "quay.example")["contacts"]) == ["Pat Quay"]
    # A deal is found by its organization's name too (AMB-24).
    make.deal(org, "Pier extension")
    assert names(search(client, "harbour fr")["deals"]) == ["Pier extension"]


@pytest.mark.spec("GS1")
def test_at_most_five_of_each_kind(client: TestClient, make: Factory) -> None:
    org = make.org("Bulk Org")
    for n in range(8):
        make.contact(f"Bulk Contact {n}", org=org)
        make.deal(org, f"Bulk Deal {n}")
    found = search(client, "bulk")
    assert len(found["contacts"]) == 5
    assert len(found["deals"]) == 5
    assert names(found["contacts"]) == [f"Bulk Contact {n}" for n in range(5)]  # in name order


@pytest.mark.spec("GS1")
def test_no_text_gives_the_five_most_recently_changed_of_each_kind(
    client: TestClient, make: Factory
) -> None:
    org_ids = [make.org(f"Org {n}") for n in range(7)]
    with get_engine().begin() as connection:
        for n, org_id in enumerate(org_ids):
            connection.execute(
                update(organizations)
                .where(organizations.c.id == org_id)
                .values(updated_at=FIXED_NOW - timedelta(days=10 - n))
            )
    for q in (None, "", "   "):
        assert names(search(client, q)["organizations"]) == [f"Org {n}" for n in (6, 5, 4, 3, 2)]


@pytest.mark.spec("GS1", "R3")
def test_archived_records_are_never_found(client: TestClient, make: Factory) -> None:
    org = make.org("Hidden Org")
    contact = make.contact("Hidden Person", org=org)
    deal = make.deal(org, "Hidden Deal")
    assert client.delete(f"/api/deals/{deal}").status_code == 200
    assert client.delete(f"/api/contacts/{contact}").status_code == 200
    found = search(client, "hidden")
    assert names(found["organizations"]) == ["Hidden Org"]
    assert found["contacts"] == []
    assert found["deals"] == []
    assert client.delete(f"/api/organizations/{org}").status_code == 200
    found = search(client, "hidden")
    assert found == {"organizations": [], "contacts": [], "deals": []}


@pytest.mark.spec("GS1")
def test_no_match_is_three_empty_groups_and_wildcards_are_plain_text(
    client: TestClient, make: Factory
) -> None:
    make.org("100% Pure")
    make.org("Plain Org")
    assert search(client, "xyz") == {"organizations": [], "contacts": [], "deals": []}
    assert names(search(client, "100%")["organizations"]) == ["100% Pure"]
    assert search(client, "%")["organizations"][0]["name"] == "100% Pure"
    assert len(search(client, "%")["organizations"]) == 1


@pytest.mark.spec("A17")
def test_the_search_route_lives_under_api(client: TestClient) -> None:
    assert client.get("/search").status_code == 404
    assert client.get("/api/search").status_code == 200
