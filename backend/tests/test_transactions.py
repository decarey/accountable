"""One transaction per request: committed before the response is sent, rolled back on any error."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, Table, func, select

from app.context import RequestContext
from app.db.scope import stamp_new
from app.db.tables import organizations
from app.deps import Ctx, Db, get_context
from app.errors import Invalid
from app.main import register_error_handlers


@pytest.fixture
def probe(ctx: RequestContext) -> TestClient:
    small = FastAPI()
    register_error_handlers(small)
    small.dependency_overrides[get_context] = lambda: ctx

    def insert(db: Db, ctx: RequestContext, name: str) -> None:
        db.execute(organizations.insert().values(**stamp_new(ctx, organizations, {"name": name})))

    @small.post("/ok")
    def ok(db: Db, ctx: Ctx) -> dict[str, str]:
        insert(db, ctx, "Saved")
        return {"status": "saved"}

    @small.post("/domain-error")
    def domain_error(db: Db, ctx: Ctx) -> None:
        insert(db, ctx, "First half")
        raise Invalid({"name": "Stop."})

    @small.post("/crash")
    def crash(db: Db, ctx: Ctx) -> None:
        insert(db, ctx, "First half")
        raise RuntimeError("boom")

    return TestClient(small, raise_server_exceptions=False)


def names(engine: Engine) -> list[str]:
    with engine.connect() as connection:
        return list(connection.execute(select(organizations.c.name)).scalars())


def test_a_change_is_committed_before_the_response_is_sent(
    probe: TestClient, engine: Engine
) -> None:
    response = probe.post("/ok")
    assert response.status_code == 200
    # Another connection sees it as soon as the response is back, so a reload can't race the commit.
    assert names(engine) == ["Saved"]


def test_a_domain_error_part_way_through_rolls_everything_back(
    probe: TestClient, engine: Engine
) -> None:
    assert probe.post("/domain-error").status_code == 422
    assert names(engine) == []


def test_a_crash_part_way_through_rolls_everything_back(probe: TestClient, engine: Engine) -> None:
    assert probe.post("/crash").status_code == 500
    assert names(engine) == []


def test_services_never_commit(connection, ctx: RequestContext, engine: Engine) -> None:
    """Rows written on a connection are invisible to others until the request's transaction ends."""
    connection.execute(
        organizations.insert().values(**stamp_new(ctx, organizations, {"name": "Pending"}))
    )
    with engine.connect() as other:
        assert other.execute(select(func.count()).select_from(organizations)).scalar_one() == 0


@pytest.mark.spec("A6", "R3")
def test_a_failure_part_way_through_an_archive_cascade_changes_nothing(
    client: TestClient, engine: Engine, make, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.db.tables import activities, contacts, deals
    from app.services import archive

    org = make.org("Acme Ltd")
    contact = make.contact("Jo", org=org)
    deal = make.deal(org)
    make.activity(contact=contact)
    make.activity(deal=deal)

    real = archive.stamp_archived
    calls = {"count": 0}

    def fails_on_the_second_table(ctx: RequestContext, table: Table) -> dict:
        calls["count"] += 1
        if calls["count"] == 2:
            raise RuntimeError("the disk filled up")
        return real(ctx, table)

    monkeypatch.setattr(archive, "stamp_archived", fails_on_the_second_table)
    with pytest.raises(RuntimeError):
        client.delete(f"/api/organizations/{org}")
    assert calls["count"] >= 2  # it really did get part way through

    with engine.connect() as connection:
        for table in (organizations, contacts, deals, activities):
            flagged = connection.execute(
                select(func.count()).select_from(table).where(table.c.archived_at.is_not(None))
            ).scalar_one()
            assert flagged == 0, f"{table.name} was left half archived"
