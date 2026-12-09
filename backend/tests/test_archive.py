import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select
from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.tables import (
    activities,
    contacts,
    deals,
    metadata,
    organizations,
)
from app.errors import NotFound
from app.services import archive
from app.services.archive import ARCHIVE_LINKS, NOT_CASCADED
from tests.factories import Factory

URL = "/api/organizations"


def row_count(engine: Engine, table, *, archived: bool | None = None) -> int:
    query = select(func.count()).select_from(table)
    if archived is True:
        query = query.where(table.c.archived_at.is_not(None))
    if archived is False:
        query = query.where(table.c.archived_at.is_(None))
    with engine.connect() as connection:
        return connection.execute(query).scalar_one()


@pytest.fixture
def acme(make: Factory) -> dict[str, int]:
    """An organization with 2 contacts, 3 deals and 12 activities, and an untouched neighbour."""
    org = make.org("Acme Ltd")
    c1, c2 = make.contact("One", org=org), make.contact("Two", org=org)
    d1, d2, d3 = (make.deal(org, name=f"Deal {n}") for n in range(3))
    for _ in range(4):
        make.activity(contact=c1)
    for _ in range(3):
        make.activity(deal=d1)
    for _ in range(3):
        make.activity(deal=d2, contact=c2)  # on both: counted once
    make.activity(
        deal=d3, kind="stage_change", type=None, description="Moved from New to Qualified"
    )
    make.activity(
        deal=d3, kind="stage_change", type=None, description="Moved from Qualified to Won"
    )
    other = make.org("Neighbour Ltd")
    other_contact = make.contact("Neighbour contact", org=other)
    make.deal(other)
    make.activity(contact=other_contact)
    return {"org": org, "other": other}


@pytest.mark.spec("A7", "T6")
def test_the_preview_counts_what_would_be_archived_without_archiving(
    client: TestClient, engine: Engine, acme: dict[str, int]
) -> None:
    response = client.get(f"{URL}/{acme['org']}/archive-preview")
    assert response.status_code == 200
    assert response.json() == {"contacts": 2, "deals": 3, "activities": 12}
    assert row_count(engine, organizations, archived=True) == 0
    assert row_count(engine, activities, archived=True) == 0


@pytest.mark.spec("A6", "A7", "T6", "R3")
def test_archiving_an_organization_archives_everything_linked_and_reports_the_same_counts(
    client: TestClient, engine: Engine, acme: dict[str, int]
) -> None:
    preview = client.get(f"{URL}/{acme['org']}/archive-preview").json()
    response = client.delete(f"{URL}/{acme['org']}")
    assert response.status_code == 200
    assert response.json() == preview == {"contacts": 2, "deals": 3, "activities": 12}
    # Only the archived organization's records went; the neighbour is untouched.
    assert row_count(engine, organizations, archived=True) == 1
    assert row_count(engine, contacts, archived=True) == 2
    assert row_count(engine, deals, archived=True) == 3
    assert row_count(engine, activities, archived=True) == 12
    assert row_count(engine, contacts, archived=False) == 1
    assert row_count(engine, deals, archived=False) == 1
    assert row_count(engine, activities, archived=False) == 1


@pytest.mark.spec("R3", "A6")
def test_archived_rows_stay_in_the_database_flagged_not_erased(
    client: TestClient, engine: Engine, acme: dict[str, int]
) -> None:
    before = {t.name: row_count(engine, t) for t in (organizations, contacts, deals, activities)}
    client.delete(f"{URL}/{acme['org']}")
    after = {t.name: row_count(engine, t) for t in (organizations, contacts, deals, activities)}
    assert before == after


@pytest.mark.spec("R3", "A4", "A7", "A17")
def test_an_archived_organization_is_gone_everywhere(
    client: TestClient, acme: dict[str, int]
) -> None:
    client.delete(f"{URL}/{acme['org']}")
    assert client.get(f"{URL}/{acme['org']}").status_code == 404
    assert client.get(f"{URL}/{acme['org']}/archive-preview").status_code == 404
    assert client.delete(f"{URL}/{acme['org']}").status_code == 404  # archiving twice
    assert client.patch(f"{URL}/{acme['org']}", json={"name": "x"}).status_code == 404
    listed = [item["name"] for item in client.get(URL).json()["items"]]
    assert listed == ["Neighbour Ltd"]
    assert client.get(URL, params={"q": "acme"}).json()["total"] == 0
    assert "Acme" not in " ".join(client.get(f"{URL}/industries").json())


@pytest.mark.spec("T6", "R3")
def test_records_archived_earlier_are_not_counted_again(
    client: TestClient, make: Factory, acme: dict[str, int]
) -> None:
    extra = make.contact("Already gone", org=acme["org"])
    make.archive(contacts, extra)
    assert client.get(f"{URL}/{acme['org']}/archive-preview").json()["contacts"] == 2


@pytest.mark.spec("A6")
def test_archiving_a_contact_archives_only_its_activities(
    connection: Connection, ctx: RequestContext, engine: Engine, make: Factory
) -> None:
    org = make.org("Acme")
    contact = make.contact("Jo", org=org)
    deal = make.deal(org, contact=contact)
    make.activity(contact=contact)
    make.activity(contact=contact)
    make.activity(deal=deal)  # the deal's own activity is not the contact's
    counts = archive.archive(connection, ctx, contacts, contact, "contact")
    assert counts.model_dump() == {"contacts": 0, "deals": 0, "activities": 2}


@pytest.mark.spec("A6")
def test_archiving_a_deal_archives_only_its_activities(
    connection: Connection, ctx: RequestContext, make: Factory
) -> None:
    org = make.org("Acme")
    contact = make.contact("Jo", org=org)
    deal = make.deal(org, contact=contact)
    make.activity(deal=deal)
    make.activity(deal=deal, kind="stage_change", type=None, description="Moved")
    make.activity(contact=contact)
    counts = archive.archive(connection, ctx, deals, deal, "deal")
    assert counts.model_dump() == {"contacts": 0, "deals": 0, "activities": 2}


@pytest.mark.spec("A6", "A17")
def test_archiving_something_that_is_not_there_is_not_found(
    connection: Connection, ctx: RequestContext
) -> None:
    with pytest.raises(NotFound):
        archive.archive(connection, ctx, organizations, 123, "organization")


@pytest.mark.spec("R3", "A6")
def test_every_table_with_an_archive_flag_is_in_the_cascade_registry_or_excused() -> None:
    covered = {parent.name for parent in ARCHIVE_LINKS} | {
        link.child.name for links in ARCHIVE_LINKS.values() for link in links
    }
    flagged = {table.name for table in metadata.sorted_tables if "archived_at" in table.c}
    missing = flagged - covered - set(NOT_CASCADED)
    assert not missing, f"add {sorted(missing)} to ARCHIVE_LINKS, or say why in NOT_CASCADED"
    assert not (covered & set(NOT_CASCADED)), "a table can't be both cascaded and excused"
