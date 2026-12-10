"""Sign-in on the server: the token check, the open routes and the auth routes (AU7, A17, A20 to
A22). Supabase is a stand-in with its keys in memory (see `supabase_keys`), so nothing leaves this
computer (RUN5)."""

import re
import time
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select

from app.auth import Identity, issue_local_token
from app.db.tables import users
from app.main import app
from tests.conftest import TEST_SUPABASE_URL, SupabaseKeys
from tests.factories import signed_in

REFUSED = {
    "error": {"code": "unauthorized", "message": "Sign in to continue.", "fields": {}},
}
OPEN_ROUTES = {("GET", "/api/health"), ("GET", "/api/auth/config"), ("POST", "/api/auth/local")}


def every_route() -> list[tuple[str, str]]:
    """Each method and path the API has, from its OpenAPI document, with any id set to 1."""
    found = []
    for path, operations in app.openapi()["paths"].items():
        concrete = re.sub(r"\{[a-z_]+\}", "1", path)
        found += [(method.upper(), concrete) for method in operations]
    assert len(found) > 30, "every route should be listed"
    return found


@pytest.mark.spec("A17", "AU1", "AU7")
@pytest.mark.parametrize(("method", "path"), every_route())
def test_every_route_but_the_open_ones_refuses_without_a_token(
    anonymous_client: TestClient, method: str, path: str
) -> None:
    response = anonymous_client.request(method, path, json={})
    if (method, path) in OPEN_ROUTES:
        assert response.json() != REFUSED
    else:
        assert response.status_code == 401, (method, path)
        assert response.json() == REFUSED


@pytest.mark.spec("A17", "AU1")
def test_the_api_schema_is_not_served(anonymous_client: TestClient, client: TestClient) -> None:
    assert anonymous_client.get("/api/openapi.json").json() == {
        "error": {"code": "not_found", "message": "We can't find that.", "fields": {}}
    }
    assert client.get("/api/openapi.json").status_code == 404


@pytest.mark.spec("A1", "A20")
def test_health_and_the_sign_in_config_answer_signed_out(anonymous_client: TestClient) -> None:
    assert anonymous_client.get("/api/health").json() == {"status": "ok"}
    assert anonymous_client.get("/api/auth/config").status_code == 200


# ---- Supabase tokens


@pytest.mark.spec("AU7", "A22", "AU5")
def test_a_valid_supabase_token_gets_through_and_the_person_comes_from_it(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys
) -> None:
    headers = {"Authorization": f"Bearer {supabase_keys.token()}"}
    me = anonymous_client.get("/api/me", headers=headers)
    assert me.status_code == 200
    assert me.json() == {
        "id": 2,
        "name": "Dana Okafor",
        "email": "dana@example.com",
        "initials": "DO",
    }
    assert anonymous_client.get("/api/organizations", headers=headers).status_code == 200


@pytest.mark.spec("AU7", "A17")
@pytest.mark.parametrize(
    "changes",
    [
        {"exp": int((datetime.now(UTC) - timedelta(minutes=1)).timestamp())},  # expired
        {"iss": "https://another-project.supabase.co/auth/v1"},  # another project
        {"aud": "anon"},  # not a signed-in user
        {"sub": None},  # nobody
        {"exp": None},  # never expires
    ],
    ids=["expired", "other issuer", "wrong audience", "no subject", "no expiry"],
)
def test_a_supabase_token_that_is_not_right_is_refused(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys, changes: dict
) -> None:
    headers = {"Authorization": f"Bearer {supabase_keys.token(**changes)}"}
    response = anonymous_client.get("/api/organizations", headers=headers)
    assert (response.status_code, response.json()) == (401, REFUSED)


@pytest.mark.spec("AU7", "A17")
def test_a_badly_signed_token_is_refused(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys
) -> None:
    good = supabase_keys.token()
    header, payload, signature = good.split(".")
    tampered = f"{header}.{payload}.{signature[:-4]}AAAA"
    for token in (tampered, "not-a-token", ""):
        response = anonymous_client.get(
            "/api/organizations", headers={"Authorization": f"Bearer {token}"}
        )
        assert (response.status_code, response.json()) == (401, REFUSED)


@pytest.mark.spec("AU7")
def test_a_token_signed_with_an_unpublished_key_is_refused(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys
) -> None:
    from cryptography.hazmat.primitives.asymmetric import ec

    stranger = SupabaseKeys(ec.generate_private_key(ec.SECP256R1()))
    response = anonymous_client.get(
        "/api/organizations", headers={"Authorization": f"Bearer {stranger.token()}"}
    )
    assert response.status_code == 401


@pytest.mark.spec("AU7")
def test_a_key_supabase_has_retired_is_refused_once_the_keys_are_fetched_again(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys, monkeypatch: pytest.MonkeyPatch
) -> None:
    import jwt
    from cryptography.hazmat.primitives.asymmetric import ec
    from jwt.algorithms import ECAlgorithm

    headers = {"Authorization": f"Bearer {supabase_keys.token()}"}
    assert anonymous_client.get("/api/me", headers=headers).status_code == 200
    # Supabase publishes a new key in place of the old one, and the hour the key set is kept for
    # goes by.
    other = ECAlgorithm.to_jwk(ec.generate_private_key(ec.SECP256R1()).public_key(), as_dict=True)
    jwks = {"keys": [{**other, "kid": "next-key", "alg": "ES256", "use": "sig"}]}
    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", lambda _self: jwks)
    later = time.monotonic() + 3601
    monkeypatch.setattr("jwt.jwk_set_cache.time.monotonic", lambda: later)
    response = anonymous_client.get("/api/me", headers=headers)
    assert (response.status_code, response.json()) == (401, REFUSED)


@pytest.mark.spec("AU3", "AU7", "A17")
def test_when_the_keys_cannot_be_fetched_the_answer_is_try_again_not_signed_out(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys, monkeypatch: pytest.MonkeyPatch
) -> None:
    import jwt

    def unreachable(_self: jwt.PyJWKClient) -> None:
        raise jwt.PyJWKClientConnectionError("Fail to fetch data from the url")

    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", unreachable)
    headers = {"Authorization": f"Bearer {supabase_keys.token()}"}
    response = anonymous_client.get("/api/me", headers=headers)
    assert response.status_code == 503
    assert response.json()["error"] == {
        "code": "sign_in_unavailable",
        "message": "We can't check your sign-in just now. Try again in a moment.",
        "fields": {},
    }


@pytest.mark.spec("AU7")
def test_nothing_else_the_request_says_changes_who_it_is(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys, engine: Engine
) -> None:
    headers = {"Authorization": f"Bearer {supabase_keys.token()}", "X-User": "1"}
    created = anonymous_client.post(
        "/api/organizations",
        json={"name": "Dana's Org", "owner_id": 1, "created_by": {"id": 1, "name": "Sample data"}},
        headers=headers,
    ).json()
    assert created["created_by"] == {"id": 2, "name": "Dana Okafor"}
    assert created["updated_by"] == {"id": 2, "name": "Dana Okafor"}


@pytest.mark.spec("AU7", "RUN4")
def test_a_local_token_is_refused_against_supabase(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys
) -> None:
    token, _ = issue_local_token(Identity("local:sam", "sam@example.com", "Sam Patel"))
    response = anonymous_client.get("/api/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


@pytest.mark.spec("AU7", "AU6")
def test_a_supabase_token_is_refused_in_local_mode(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys, monkeypatch: pytest.MonkeyPatch
) -> None:
    token = supabase_keys.token()
    monkeypatch.setenv("AUTH_MODE", "local")
    response = anonymous_client.get("/api/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


# ---- A20: how the browser signs in


@pytest.mark.spec("A20", "AU6")
def test_the_config_says_local_and_gives_no_keys_in_local_mode(
    anonymous_client: TestClient,
) -> None:
    assert anonymous_client.get("/api/auth/config").json() == {
        "mode": "local",
        "supabase_url": None,
        "publishable_key": None,
    }


@pytest.mark.spec("A20", "AU7")
def test_the_config_gives_the_supabase_address_and_publishable_key(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys
) -> None:
    assert anonymous_client.get("/api/auth/config").json() == {
        "mode": "supabase",
        "supabase_url": TEST_SUPABASE_URL,
        "publishable_key": "sb_publishable_test",
    }


# ---- A21: local sign-in


@pytest.mark.spec("A21", "AU6")
@pytest.mark.parametrize(
    ("email", "name"),
    [
        ("sam@example.com", "Sam Patel"),
        ("jo@example.com", "Jo Chen"),
        ("ALEX@example.com ", "Alex Rivera"),
    ],
)
def test_each_teammate_signs_in_locally(
    anonymous_client: TestClient, email: str, name: str
) -> None:
    response = anonymous_client.post(
        "/api/auth/local", json={"email": email, "password": "accountable"}
    )
    assert response.status_code == 200
    session = response.json()
    assert session["expires_at"].endswith("Z")
    me = anonymous_client.get(
        "/api/me", headers={"Authorization": f"Bearer {session['access_token']}"}
    )
    assert me.json()["name"] == name


@pytest.mark.spec("A21", "AU6")
@pytest.mark.parametrize(
    "body",
    [
        {"email": "sam@example.com", "password": "wrong"},
        {"email": "sam@example.com", "password": "Accountable"},
        {"email": "someone@example.com", "password": "accountable"},
        {"email": "", "password": ""},
    ],
)
def test_a_wrong_email_or_password_is_refused_with_the_message(
    anonymous_client: TestClient, body: dict
) -> None:
    response = anonymous_client.post("/api/auth/local", json=body)
    assert response.status_code == 401
    assert response.json()["error"]["message"] == "That email and password don't match."


@pytest.mark.spec("A21", "RUN4")
def test_local_sign_in_is_not_there_against_supabase(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys
) -> None:
    response = anonymous_client.post(
        "/api/auth/local", json={"email": "sam@example.com", "password": "accountable"}
    )
    assert response.status_code == 404


# ---- A22: the signed-in person


@pytest.mark.spec("A22", "AU5", "SH8")
def test_me_gives_name_email_and_initials_and_a_first_request_adds_the_person(
    anonymous_client: TestClient, engine: Engine
) -> None:
    with engine.connect() as connection:
        assert connection.execute(select(func.count()).select_from(users)).scalar_one() == 1
    headers = signed_in(anonymous_client, "jo@example.com")
    me = anonymous_client.get("/api/me", headers=headers).json()
    assert me == {"id": 2, "name": "Jo Chen", "email": "jo@example.com", "initials": "JC"}
    with engine.connect() as connection:
        assert connection.execute(select(func.count()).select_from(users)).scalar_one() == 2


# ---- A23: a local session carries on (AU3)


@pytest.mark.spec("AU3", "AU6")
def test_a_local_session_outlasts_a_restart_of_the_backend(
    anonymous_client: TestClient, test_database_url: str
) -> None:
    import os
    import stat
    from pathlib import Path

    from app import auth

    headers = signed_in(anonymous_client, "sam@example.com")
    auth._local_secrets.clear()  # what a restart, or a reload in development, forgets
    assert anonymous_client.get("/api/me", headers=headers).status_code == 200
    key_file = Path(test_database_url.removeprefix("sqlite:///") + ".session.key")
    if os.name == "posix":
        assert stat.S_IMODE(key_file.stat().st_mode) == 0o600


@pytest.mark.spec("AU3", "AU6")
def test_a_damaged_key_file_is_replaced_and_ends_the_old_sessions(
    anonymous_client: TestClient, test_database_url: str
) -> None:
    from pathlib import Path

    from app import auth

    headers = signed_in(anonymous_client, "sam@example.com")
    Path(test_database_url.removeprefix("sqlite:///") + ".session.key").write_bytes(b"short")
    auth._local_secrets.clear()
    assert anonymous_client.get("/api/me", headers=headers).status_code == 401


@pytest.mark.spec("A23", "AU3", "AU6")
def test_renewing_a_local_session_gives_a_later_one_for_the_same_person(
    anonymous_client: TestClient,
) -> None:
    signed_in(anonymous_client, "jo@example.com")  # Jo is known to the app
    jo = Identity("local:jo", "jo@example.com", "Jo Chen")
    token, expires = issue_local_token(jo, now=datetime.now(UTC) - timedelta(days=4))
    headers = {"Authorization": f"Bearer {token}"}
    renewed = anonymous_client.post("/api/auth/local/renew", headers=headers)
    assert renewed.status_code == 200
    renewed_until = datetime.fromisoformat(renewed.json()["expires_at"].replace("Z", "+00:00"))
    assert renewed_until - expires >= timedelta(days=4) - timedelta(seconds=5)
    me = anonymous_client.get(
        "/api/me", headers={"Authorization": f"Bearer {renewed.json()['access_token']}"}
    )
    assert me.json()["name"] == "Jo Chen"


@pytest.mark.spec("A23", "RUN4")
def test_there_is_no_local_renewal_against_supabase(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys
) -> None:
    headers = {"Authorization": f"Bearer {supabase_keys.token()}"}
    assert anonymous_client.post("/api/auth/local/renew", headers=headers).status_code == 404
