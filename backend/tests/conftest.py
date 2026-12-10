"""Shared test setup.

Every test gets its own database file in a temporary folder and a fixed "today", so a test run
never touches the developer's data and date rules are never flaky (PLAN section 3).
"""

import os
from collections.abc import Iterator
from datetime import date, datetime
from pathlib import Path

import pytest

# TestClient calls the app "testserver". Set before the app is imported, because the host check is
# built when the app is. Real runs only answer to 127.0.0.1 and localhost (see test_security).
os.environ.setdefault("ALLOWED_HOSTS", "127.0.0.1,localhost,testserver")
# RUN5: the tests sign in locally and never reach Supabase, whatever this computer's settings say.
os.environ["AUTH_MODE"] = "local"
for _name in ("SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "RENDER_EXTERNAL_HOSTNAME"):
    os.environ.pop(_name, None)

from dataclasses import dataclass  # noqa: E402
from datetime import UTC, timedelta  # noqa: E402
from typing import Any  # noqa: E402

import jwt  # noqa: E402
from cryptography.hazmat.primitives.asymmetric import ec  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from jwt.algorithms import ECAlgorithm  # noqa: E402
from sqlalchemy import Engine  # noqa: E402
from sqlalchemy.engine import Connection  # noqa: E402

from app import auth, main  # noqa: E402
from app.context import SAMPLE_DATA_USER_ID, RequestContext  # noqa: E402
from app.db.bootstrap import ensure_default_user  # noqa: E402
from app.db.engine import dispose_engines, get_engine  # noqa: E402
from app.db.tables import metadata  # noqa: E402
from app.deps import get_context  # noqa: E402
from app.main import app  # noqa: E402
from tests.factories import Factory  # noqa: E402

FIXED_TODAY = date(2026, 12, 8)
FIXED_NOW = datetime(2026, 12, 8, 12, 0, 0)


@pytest.fixture(autouse=True)
def test_database_url(tmp_path, monkeypatch: pytest.MonkeyPatch) -> Iterator[str]:
    """Point DATABASE_URL at a temporary file for every test, so nothing can reach real data."""
    url = f"sqlite:///{(tmp_path / 'test.db').as_posix()}"
    monkeypatch.setenv("DATABASE_URL", url)
    yield url
    dispose_engines()


@pytest.fixture(autouse=True)
def no_built_frontend(tmp_path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A folder for the built frontend that starts empty, so a build left on this computer never
    changes what a test sees. test_hosting puts a page in it."""
    dist = tmp_path / "dist"
    monkeypatch.setattr(main, "frontend_dist", lambda: dist)
    return dist


@pytest.fixture
def ctx() -> RequestContext:
    """A context with a fixed date: Tuesday 8 December 2026."""
    return RequestContext(user_id=SAMPLE_DATA_USER_ID, today=FIXED_TODAY, now=FIXED_NOW)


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
    """The real app on the test database, with "today" fixed and the session already settled: the
    person is the Sample data user. Sign-in itself is tested with `anonymous_client`."""
    app.dependency_overrides[get_context] = lambda: ctx
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def anonymous_client(engine: Engine) -> TestClient:
    """The real app with no one signed in, so every request needs its own session token."""
    app.dependency_overrides.clear()
    return TestClient(app)


TEST_SUPABASE_URL = "https://test-project.supabase.co"


@pytest.fixture(scope="session")
def _signing_key() -> ec.EllipticCurvePrivateKey:
    """One P-256 key for the whole run, made in memory: a few milliseconds (QB6)."""
    return ec.generate_private_key(ec.SECP256R1())


@dataclass
class SupabaseKeys:
    """A stand-in Supabase project: tokens signed with a test key that its fake JWKS publishes."""

    key: ec.EllipticCurvePrivateKey
    kid: str = "test-key"

    def token(self, **changes: Any) -> str:
        now = datetime.now(UTC)
        claims: dict[str, Any] = {
            "sub": "5b0f0a52-0000-4000-8000-000000000001",
            "email": "dana@example.com",
            "aud": "authenticated",
            "iss": f"{TEST_SUPABASE_URL}/auth/v1",
            "role": "authenticated",
            "exp": int((now + timedelta(hours=1)).timestamp()),
            "user_metadata": {"display_name": "Dana Okafor"},
            **changes,
        }
        claims = {name: value for name, value in claims.items() if value is not None}
        return jwt.encode(claims, self.key, algorithm="ES256", headers={"kid": self.kid})


@pytest.fixture
def supabase_keys(
    _signing_key: ec.EllipticCurvePrivateKey, monkeypatch: pytest.MonkeyPatch
) -> SupabaseKeys:
    """Run the app as Render does, against a fake Supabase whose keys are served from memory, so
    nothing reaches the internet (RUN5)."""
    monkeypatch.delenv("AUTH_MODE")
    monkeypatch.setenv("SUPABASE_URL", TEST_SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    public = ECAlgorithm.to_jwk(_signing_key.public_key(), as_dict=True)
    jwks = {"keys": [{**public, "kid": "test-key", "alg": "ES256", "use": "sig"}]}
    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", lambda _self: jwks)
    monkeypatch.setattr(auth, "_jwks_clients", {})
    return SupabaseKeys(_signing_key)


@pytest.fixture
def make(engine: Engine, ctx: RequestContext) -> Factory:
    """Builds records straight in the database: `make.org("Acme")`, `make.contact(org=...)`."""
    return Factory(engine, ctx)
