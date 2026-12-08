"""Numbers too big to be real are turned away with a normal error, never a 500 (review finding)."""

import pytest
from fastapi.testclient import TestClient

from app.schemas.common import MAX_ID
from app.services.deals import MAX_VALUE_CENTS
from tests.factories import Factory

HUGE = 10**30


@pytest.mark.spec("A17", "F-DEAL5")
def test_a_deal_value_over_the_limit_is_refused_with_a_message(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Acme Ltd")
    body = {"name": "Big", "organization_id": org}
    for value in (MAX_VALUE_CENTS + 1, 2**63, HUGE):
        response = client.post("/api/deals", json={**body, "value_cents": value})
        assert response.status_code == 422, value
        assert response.json()["error"]["fields"] == {
            "value_cents": "Enter a value of $10,000,000,000 or less."
        }
    assert (
        client.post("/api/deals", json={**body, "value_cents": MAX_VALUE_CENTS}).status_code == 201
    )


@pytest.mark.spec("A17")
@pytest.mark.parametrize("path", ["deals", "contacts", "organizations"])
def test_an_id_that_cannot_be_a_record_is_not_found(client: TestClient, path: str) -> None:
    for record_id in (0, -1, MAX_ID + 1, HUGE):
        for suffix in ("", "/archive-preview"):
            response = client.get(f"/api/{path}/{record_id}{suffix}")
            assert response.status_code == 404, (path, record_id, suffix)
            assert response.json()["error"]["code"] == "not_found"
    assert client.patch(f"/api/{path}/{HUGE}", json={}).status_code == 404
    assert client.delete(f"/api/{path}/{HUGE}").status_code == 404
    assert (
        client.get(f"/api/{path}/{MAX_ID}").status_code == 404
    )  # the largest id is fine, just absent


@pytest.mark.spec("A17")
def test_timeline_routes_and_activity_routes_treat_a_huge_id_as_not_found(
    client: TestClient,
) -> None:
    for path in ("contacts", "deals", "organizations"):
        assert client.get(f"/api/{path}/{HUGE}/activities").status_code == 404
    assert client.patch(f"/api/activities/{HUGE}", json={"done": True}).status_code == 404
    assert client.delete(f"/api/activities/{HUGE}").status_code == 404
    assert client.post(f"/api/deals/{HUGE}/move", json={"stage": "New"}).status_code == 404


@pytest.mark.spec("A17")
def test_a_huge_id_in_a_body_or_a_filter_is_a_field_error(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Acme Ltd")
    deal = make.deal(org)
    cases = [
        client.post("/api/deals", json={"name": "X", "organization_id": HUGE}),
        client.post("/api/deals", json={"name": "X", "organization_id": org, "contact_id": HUGE}),
        client.patch(f"/api/deals/{deal}", json={"organization_id": HUGE}),
        client.post("/api/contacts", json={"name": "X", "organization_id": HUGE}),
        client.post("/api/activities", json={"type": "note", "description": "x", "deal_id": HUGE}),
        client.post(f"/api/deals/{deal}/move", json={"stage": "New", "before_id": HUGE}),
        client.get("/api/deals", params={"organization_id": HUGE}),
        client.get("/api/deals", params={"contact_id": HUGE}),
        client.get("/api/contacts", params={"organization_id": HUGE}),
    ]
    for response in cases:
        assert response.status_code == 422, response.request.url
        assert response.json()["error"]["code"] == "validation_error"
        assert "That number is too large." in response.json()["error"]["fields"].values()


@pytest.mark.spec("A2", "A17")
def test_a_page_number_past_the_limit_is_a_field_error(client: TestClient) -> None:
    for path in ("deals", "contacts", "organizations"):
        for page in (1_000_001, HUGE):
            response = client.get(f"/api/{path}", params={"page": page, "page_size": 100})
            assert response.status_code == 422, (path, page)
            assert "page" in response.json()["error"]["fields"]
