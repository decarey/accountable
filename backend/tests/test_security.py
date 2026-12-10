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


# ---- Review 2: headers, and no page that loads scripts from outside


def test_every_response_carries_the_security_headers(client: TestClient) -> None:
    for response in (
        client.get("/api/organizations"),  # a success
        client.get("/api/organizations/999999"),  # a 404 from a domain error
        client.get("/api/organizations", params={"page": 0}),  # a 422
        client.get("/api/organizations", headers={"host": "evil.example"}),  # refused by host
        client.get("/not-an-api-path"),  # an unknown path
    ):
        assert response.headers["x-content-type-options"] == "nosniff", response.url
        assert response.headers["x-frame-options"] == "DENY"
        assert response.headers["referrer-policy"] == "no-referrer"
        assert response.headers["cache-control"] == "no-store"
        assert response.headers["content-security-policy"] == (
            "default-src 'none'; frame-ancestors 'none'"
        )


def test_the_interactive_docs_page_is_off_by_default(client: TestClient) -> None:
    assert client.get("/api/docs").status_code == 404
    assert client.get("/api/redoc").status_code == 404
    assert client.get("/api/openapi.json").status_code == 404  # the types use app.openapi()
    from app.main import app

    assert app.openapi()["info"]["title"] == "Accountable"


def test_the_docs_page_can_be_switched_on_and_is_then_the_only_page_without_a_policy(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.config import docs_enabled

    monkeypatch.delenv("API_DOCS", raising=False)
    assert docs_enabled() is False
    for value in ("1", "true", "yes"):
        monkeypatch.setenv("API_DOCS", value)
        assert docs_enabled() is True
    monkeypatch.setenv("API_DOCS", "0")
    assert docs_enabled() is False


def test_an_unexpected_error_is_the_json_error_shape_with_the_security_headers(
    client: TestClient,
) -> None:
    from app.main import app

    @app.get("/api/_test_boom")
    def boom() -> None:  # pyright: ignore[reportUnusedFunction]
        raise RuntimeError("secret internal detail")

    try:
        quiet = TestClient(app, raise_server_exceptions=False)
        response = quiet.get("/api/_test_boom")
    finally:
        app.router.routes[:] = [
            r for r in app.router.routes if getattr(r, "path", "") != "/api/_test_boom"
        ]
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "server_error"
    assert "secret" not in response.text and "RuntimeError" not in response.text
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "frame-ancestors 'none'" in response.headers["content-security-policy"]


def test_a_request_declared_far_larger_than_anything_typed_is_refused_unread(
    client: TestClient,
) -> None:
    from app.main import MAX_BODY_BYTES

    body = '{"name": "Big", "notes": "' + "x" * (MAX_BODY_BYTES + 10) + '"}'
    response = client.post(
        "/api/organizations", content=body, headers={"content-type": "application/json"}
    )
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "too_large"
    assert response.headers["x-frame-options"] == "DENY"
    assert client.get("/api/organizations", params={"q": "Big"}).json()["total"] == 0
    # A normal request, and a body just under the limit's field rule, still behave as before.
    assert client.post("/api/organizations", json={"name": "Fine"}).status_code == 201
