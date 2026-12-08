"""Who may talk to the API (review finding: DNS rebinding)."""

import pytest
from fastapi.testclient import TestClient

from app.config import allowed_hosts


def test_the_default_hosts_are_this_computers_own_names(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("ALLOWED_HOSTS", raising=False)
    assert allowed_hosts() == ["127.0.0.1", "localhost"]
    monkeypatch.setenv("ALLOWED_HOSTS", " crm.example , localhost ")
    assert allowed_hosts() == ["crm.example", "localhost"]


@pytest.mark.parametrize("host", ["127.0.0.1", "127.0.0.1:5173", "localhost", "localhost:8000"])
def test_requests_for_this_computer_are_answered(client: TestClient, host: str) -> None:
    assert client.get("/api/organizations", headers={"host": host}).status_code == 200


@pytest.mark.parametrize(
    "host",
    ["evil.example", "evil.example:8000", "127.0.0.1.evil.example", "localhost.evil.example"],
)
def test_a_request_that_arrives_under_another_name_is_refused(
    client: TestClient, host: str
) -> None:
    response = client.get("/api/organizations", headers={"host": host})
    assert response.status_code == 400
    assert "items" not in response.text


def test_a_write_under_another_name_changes_nothing(client: TestClient) -> None:
    refused = client.post(
        "/api/organizations", json={"name": "From Elsewhere"}, headers={"host": "evil.example"}
    )
    assert refused.status_code == 400
    assert client.get("/api/organizations", params={"q": "From Elsewhere"}).json()["total"] == 0
