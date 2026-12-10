"""People: added on their first sign-in, named from Supabase, and the made-up teammates (AU5, AU6,
SH8)."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.engine import Connection

from app.auth import Identity
from app.db.tables import users
from app.main import app
from app.services.users import (
    check_local_password,
    ensure_local_teammates,
    ensure_user,
    initials,
    name_for,
)
from tests.conftest import SupabaseKeys

DANA = Identity("5b0f0a52-0000-4000-8000-000000000001", "dana@example.com", "Dana Okafor")


def people(connection: Connection) -> list[tuple]:
    return [
        tuple(row)
        for row in connection.execute(
            select(users.c.id, users.c.auth_id, users.c.email, users.c.name).order_by(users.c.id)
        )
    ]


@pytest.mark.spec("AU5", "DB5")
def test_a_first_token_adds_the_person_and_a_second_does_not_add_them_again(
    connection: Connection,
) -> None:
    first = ensure_user(connection, DANA)
    second = ensure_user(connection, DANA)
    assert first == second == 2
    assert people(connection) == [
        (1, None, None, "Sample data"),
        (2, DANA.auth_id, "dana@example.com", "Dana Okafor"),
    ]


@pytest.mark.spec("AU5")
@pytest.mark.parametrize(
    ("display_name", "name"),
    [("Dana Okafor", "Dana Okafor"), ("  Dana O.  ", "Dana O."), (None, "dana"), ("  ", "dana")],
)
def test_the_name_is_the_display_name_or_else_the_email_before_the_at(
    display_name: str | None, name: str
) -> None:
    assert name_for(Identity("x", "dana@example.com", display_name)) == name


@pytest.mark.spec("AU5", "AU8")
def test_a_changed_display_name_or_email_updates_the_person(connection: Connection) -> None:
    ensure_user(connection, DANA)
    ensure_user(connection, Identity(DANA.auth_id, "dana@new.example", "Dana Okafor-Reid"))
    assert people(connection)[1] == (2, DANA.auth_id, "dana@new.example", "Dana Okafor-Reid")


@pytest.mark.spec("AU5")
def test_a_new_person_signing_in_through_the_api_is_added_from_the_token(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys
) -> None:
    token = supabase_keys.token(email="lee.wong@example.com", user_metadata={})
    me = anonymous_client.get("/api/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert (me["name"], me["email"], me["initials"]) == ("lee.wong", "lee.wong@example.com", "LW")


@pytest.mark.spec("SH8")
@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("Sam Patel", "SP"),
        ("jo.chen", "JC"),
        ("Ana", "A"),
        ("anne-marie o_neil", "AM"),
        ("Mary Jane Watson", "MJ"),
        ("  élodie   durand ", "ÉD"),
    ],
)
def test_initials_are_the_first_letters_of_the_first_two_words(name: str, expected: str) -> None:
    assert initials(name) == expected


@pytest.mark.spec("AU6")
def test_the_teammates_sign_in_with_the_made_up_password_only() -> None:
    teammate = check_local_password("Sam@Example.com", "accountable")
    assert teammate is not None and teammate.display_name == "Sam Patel"
    assert check_local_password("sam@example.com", "accountable ") is None
    assert check_local_password("dana@example.com", "accountable") is None


@pytest.mark.spec("AU6", "DB5")
def test_the_teammates_are_added_once_also_to_an_existing_database(
    connection: Connection,
) -> None:
    ensure_local_teammates(connection)
    ensure_local_teammates(connection)
    assert [row[1:] for row in people(connection)] == [
        (None, None, "Sample data"),
        ("local:sam", "sam@example.com", "Sam Patel"),
        ("local:jo", "jo@example.com", "Jo Chen"),
        ("local:alex", "alex@example.com", "Alex Rivera"),
    ]


@pytest.mark.spec("AU6", "RUN1")
def test_a_local_start_adds_the_teammates_and_a_supabase_start_does_not(
    test_database_url: str, monkeypatch: pytest.MonkeyPatch, supabase_keys: SupabaseKeys
) -> None:
    from app.db.engine import dispose_engines, get_engine

    monkeypatch.setenv("DATABASE_URL", test_database_url)
    # The shared database is Postgres, which the start insists on (RUN4). This file stands in for
    # it, so that one check is set aside here.
    with monkeypatch.context() as start:
        start.setattr("app.main.check_settings", lambda: None)
        with TestClient(app):  # started as Render starts it: against Supabase
            pass
    with get_engine().connect() as connection:
        assert [row[3] for row in people(connection)] == ["Sample data"]
    dispose_engines()

    monkeypatch.setenv("AUTH_MODE", "local")
    with TestClient(app):  # started again on the same file, locally
        pass
    with get_engine().connect() as connection:
        assert [row[3] for row in people(connection)] == [
            "Sample data",
            "Sam Patel",
            "Jo Chen",
            "Alex Rivera",
        ]
