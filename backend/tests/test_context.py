from datetime import date, datetime

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.engine import Connection

from app.config import DEFAULT_DATABASE_URL, database_url
from app.context import SAMPLE_DATA_USER_ID, RequestContext, sample_data_context
from app.db.scope import stamp_new
from app.db.tables import organizations, users
from app.deps import Ctx, get_context


@pytest.mark.spec("R7")
def test_the_sample_data_is_added_by_the_sample_data_user_today() -> None:
    ctx = sample_data_context()
    assert ctx.user_id == SAMPLE_DATA_USER_ID
    assert ctx.today == date.today()


@pytest.mark.spec("R7")
def test_owner_comes_from_the_context(connection: Connection, ctx: RequestContext) -> None:
    connection.execute(
        users.insert().values(
            id=2,
            name="Sam",
            created_at=ctx.now,
            updated_at=ctx.now,
            owner_id=None,
            archived_at=None,
        )
    )
    sam = RequestContext(user_id=2, today=ctx.today, now=ctx.now)
    connection.execute(
        organizations.insert().values(**stamp_new(sam, organizations, {"name": "Sam's Org"}))
    )
    owner = connection.execute(select(organizations.c.owner_id)).scalar_one()
    assert owner == 2


@pytest.mark.spec("R4", "R7")
def test_a_route_sees_the_context_a_test_fixed_not_the_real_clock() -> None:
    """Routers get the context through a dependency, so a test can set any date and any user."""
    probe = FastAPI()

    @probe.get("/probe")
    def read(ctx: Ctx) -> dict[str, str | int]:
        return {"today": ctx.today.isoformat(), "user_id": ctx.user_id}

    fake = RequestContext(user_id=7, today=date(2001, 1, 1), now=datetime(2001, 1, 1, 9, 0))
    probe.dependency_overrides[get_context] = lambda: fake
    assert TestClient(probe).get("/probe").json() == {"today": "2001-01-01", "user_id": 7}
    assert fake.today != date.today()


def test_tests_never_use_the_developers_database(test_database_url: str) -> None:
    assert database_url() == test_database_url
    assert test_database_url != DEFAULT_DATABASE_URL
    assert (
        "pytest" in test_database_url or "/tmp" in test_database_url or "/var/" in test_database_url
    )
