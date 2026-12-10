"""Who added a record and who last changed it (R7, AU8, DB5, A4, A8, A14). Two made-up teammates
sign in for real: Sam adds, Jo changes."""

from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, Table, select

from app.db.tables import activities, contacts, deals, organizations
from tests.conftest import SupabaseKeys
from tests.factories import signed_in

SAM = {"id": 2, "name": "Sam Patel"}
JO = {"id": 3, "name": "Jo Chen"}


@pytest.fixture
def sam(anonymous_client: TestClient) -> dict[str, str]:
    return signed_in(anonymous_client, "sam@example.com")


@pytest.fixture
def jo(anonymous_client: TestClient, sam: dict[str, str]) -> dict[str, str]:
    return signed_in(anonymous_client, "jo@example.com")  # after Sam, so the ids are fixed


def who_in_the_table(engine: Engine, table: Table, row_id: int) -> tuple[int, int]:
    with engine.connect() as connection:
        row = connection.execute(
            select(table.c.owner_id, table.c.updated_by_id).where(table.c.id == row_id)
        ).one()
    return row.owner_id, row.updated_by_id


@pytest.fixture
def records(anonymous_client: TestClient, sam: dict[str, str]) -> dict[str, int]:
    """An organization, a contact, a deal and a follow-up, all added by Sam."""
    api = anonymous_client
    org = api.post("/api/organizations", json={"name": "Northwind"}, headers=sam).json()["id"]
    contact = api.post(
        "/api/contacts", json={"name": "Ana Silva", "organization_id": org}, headers=sam
    ).json()["id"]
    deal = api.post(
        "/api/deals",
        json={"name": "Northwind renewal", "organization_id": org, "value_cents": 500_000},
        headers=sam,
    ).json()["id"]
    follow_up = api.post(
        "/api/activities",
        json={
            "deal_id": deal,
            "type": "call",
            "description": "Call about the renewal",
            "follow_up_date": "2026-12-20",
        },
        headers=sam,
    ).json()["id"]
    return {"org": org, "contact": contact, "deal": deal, "follow_up": follow_up}


@pytest.mark.spec("R7", "AU8", "A4")
def test_a_new_record_is_added_and_last_changed_by_whoever_added_it(
    anonymous_client: TestClient, sam: dict[str, str], records: dict[str, int]
) -> None:
    for path in (
        f"/api/organizations/{records['org']}",
        f"/api/contacts/{records['contact']}",
        f"/api/deals/{records['deal']}",
    ):
        record = anonymous_client.get(path, headers=sam).json()
        assert (record["created_by"], record["updated_by"]) == (SAM, SAM), path
        assert record["created_at"].endswith("Z")
        assert record["changed"] is False, path


@pytest.mark.spec("R7", "AU8", "A4")
def test_an_edit_records_who_changed_it_and_keeps_who_added_it(
    anonymous_client: TestClient,
    jo: dict[str, str],
    records: dict[str, int],
) -> None:
    api = anonymous_client
    for path, change in (
        (f"/api/organizations/{records['org']}", {"industry": "Retail"}),
        (f"/api/contacts/{records['contact']}", {"job_title": "Buyer"}),
        (f"/api/deals/{records['deal']}", {"value_cents": 600_000}),
    ):
        changed = api.patch(path, json=change, headers=jo).json()
        assert (changed["created_by"], changed["updated_by"]) == (SAM, JO), path
        assert changed["changed"] is True, path


@pytest.mark.spec("AU8", "A4")
def test_an_edit_in_the_same_second_as_the_add_still_counts_as_a_change(
    anonymous_client: TestClient,
    sam: dict[str, str],
    jo: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    api = anonymous_client
    moments = iter(datetime(2026, 12, 8, 10, 0, 0, tenth * 100_000) for tenth in range(1, 100))
    monkeypatch.setattr("app.context.utc_now", lambda: next(moments))
    org = api.post("/api/organizations", json={"name": "Quick Ltd"}, headers=sam).json()["id"]
    contact = api.post("/api/contacts", json={"name": "Quick Person"}, headers=sam).json()["id"]
    deal = api.post(
        "/api/deals",
        json={"name": "Quick deal", "organization_id": org, "value_cents": 50},
        headers=sam,
    ).json()["id"]
    for path, change in (
        (f"/api/organizations/{org}", {"industry": "Retail"}),
        (f"/api/contacts/{contact}", {"job_title": "Buyer"}),
        (f"/api/deals/{deal}", {"value_cents": 100}),
    ):
        changed = api.patch(path, json=change, headers=jo).json()
        assert changed["created_at"] == changed["updated_at"] == "2026-12-08T10:00:00Z"
        assert (changed["changed"], changed["updated_by"]) == (True, JO), path


@pytest.mark.spec("R7", "A8", "A14", "TL2", "D7")
def test_a_move_on_the_board_is_by_the_mover_and_so_is_its_timeline_entry(
    anonymous_client: TestClient,
    engine: Engine,
    sam: dict[str, str],
    jo: dict[str, str],
    records: dict[str, int],
) -> None:
    api = anonymous_client
    assert api.post(
        f"/api/deals/{records['deal']}/move", json={"stage": "Qualified"}, headers=jo
    ).is_success
    assert who_in_the_table(engine, deals, records["deal"]) == (SAM["id"], JO["id"])
    timeline = api.get(f"/api/deals/{records['deal']}/activities", headers=sam).json()
    by_kind = {entry["kind"]: entry["created_by"] for entry in timeline}
    assert by_kind == {"stage_change": JO, "user": SAM}
    recent = api.get("/api/dashboard", headers=sam).json()["recent_activity"]
    assert recent[0]["description"] == "Moved from New to Qualified"
    assert recent[0]["created_by"] == JO


@pytest.mark.spec("R7")
def test_marking_a_follow_up_done_is_a_change_by_whoever_did_it(
    anonymous_client: TestClient, engine: Engine, jo: dict[str, str], records: dict[str, int]
) -> None:
    done = anonymous_client.patch(
        f"/api/activities/{records['follow_up']}", json={"done": True}, headers=jo
    ).json()
    assert done["created_by"] == SAM  # the entry still names who added it (TL2)
    assert who_in_the_table(engine, activities, records["follow_up"]) == (SAM["id"], JO["id"])


@pytest.mark.spec("R7")
def test_an_archive_is_a_change_by_whoever_archived_it_down_the_cascade(
    anonymous_client: TestClient, engine: Engine, jo: dict[str, str], records: dict[str, int]
) -> None:
    assert anonymous_client.delete(f"/api/organizations/{records['org']}", headers=jo).is_success
    for table, key in (
        (organizations, "org"),
        (contacts, "contact"),
        (deals, "deal"),
        (activities, "follow_up"),
    ):
        assert who_in_the_table(engine, table, records[key]) == (SAM["id"], JO["id"]), table.name


@pytest.mark.spec("AU8", "AU5")
def test_a_renamed_person_shows_under_their_new_name(
    anonymous_client: TestClient, supabase_keys: SupabaseKeys
) -> None:
    before = {"Authorization": f"Bearer {supabase_keys.token()}"}
    org = anonymous_client.post("/api/organizations", json={"name": "Fabrikam"}, headers=before)
    assert org.json()["created_by"]["name"] == "Dana Okafor"
    renamed = supabase_keys.token(user_metadata={"display_name": "Dana Okafor-Reid"})
    after = {"Authorization": f"Bearer {renamed}"}
    again = anonymous_client.get(f"/api/organizations/{org.json()['id']}", headers=after).json()
    assert again["created_by"] == {"id": 2, "name": "Dana Okafor-Reid"}
    listed = anonymous_client.get("/api/organizations", headers=after).json()["items"][0]
    assert listed["created_by"]["name"] == "Dana Okafor-Reid"


@pytest.mark.spec("DB5", "SD1", "R7")
def test_the_sample_data_is_added_by_the_sample_data_user(
    anonymous_client: TestClient, engine: Engine, sam: dict[str, str]
) -> None:
    from app.context import sample_data_context
    from app.sample_data import insert_sample_data

    with engine.begin() as connection:
        insert_sample_data(connection, sample_data_context())
    first = anonymous_client.get("/api/deals", headers=sam).json()["items"][0]
    assert first["created_by"] == first["updated_by"] == {"id": 1, "name": "Sample data"}
