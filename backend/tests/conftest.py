"""Shared test setup.

Every test gets its own database file in a temporary folder and a fixed "today", so a test run
never touches the developer's data and date rules are never flaky (PLAN section 3).
"""

import os
from collections.abc import Iterator
from datetime import date, datetime

import pytest

# TestClient calls the app "testserver". Set before the app is imported, because the host check is
# built when the app is. Real runs only answer to 127.0.0.1 and localhost (see test_security).
os.environ.setdefault("ALLOWED_HOSTS", "127.0.0.1,localhost,testserver")

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import Engine
from sqlalchemy.engine import Connection

from app.context import DEFAULT_USER_ID, RequestContext, get_context
from app.db.bootstrap import ensure_default_user
from app.db.engine import dispose_engines, get_engine
from app.db.tables import metadata
from app.main import app
from tests.factories import Factory

FIXED_TODAY = date(2026, 12, 8)
FIXED_NOW = datetime(2026, 12, 8, 12, 0, 0)


@pytest.fixture(autouse=True)
def test_database_url(tmp_path, monkeypatch: pytest.MonkeyPatch) -> Iterator[str]:
    """Point DATABASE_URL at a temporary file for every test, so nothing can reach real data."""
    url = f"sqlite:///{(tmp_path / 'test.db').as_posix()}"
    monkeypatch.setenv("DATABASE_URL", url)
    yield url
    dispose_engines()


@pytest.fixture
def ctx() -> RequestContext:
    """A context with a fixed date: Tuesday 8 December 2026."""
    return RequestContext(user_id=DEFAULT_USER_ID, today=FIXED_TODAY, now=FIXED_NOW)


@pytest.fixture
def engine(test_database_url: str, ctx: RequestContext) -> Engine:
    """A fresh database built from the table definitions, with the default user."""
    engine = get_engine(test_database_url)
    metadata.create_all(engine)
    with engine.begin() as connection:
        ensure_default_user(connection, ctx)
    return engine


@pytest.fixture
def connection(engine: Engine) -> Iterator[Connection]:
    """A connection in a transaction that commits at the end, as a request would."""
    with engine.begin() as connection:
        yield connection


@pytest.fixture
def client(engine: Engine, ctx: RequestContext) -> Iterator[TestClient]:
    """The real app on the test database, with "today" fixed."""
    app.dependency_overrides[get_context] = lambda: ctx
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def make(engine: Engine, ctx: RequestContext) -> Factory:
    """Builds records straight in the database: `make.org("Acme")`, `make.contact(org=...)`."""
    return Factory(engine, ctx)
