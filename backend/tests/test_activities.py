from datetime import date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.db.tables import contacts
from tests.conftest import FIXED_NOW, FIXED_TODAY
from tests.factories import Factory


def log(client: TestClient, **body: object):
    return client.post("/api/activities", json={"type": "call", "description": "Spoke", **body})


def timeline(client: TestClient, path: str) -> list[dict]:
    response = client.get(path)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.spec("A9", "F-ACT1", "F-ACT2", "F-ACT3")
def test_create_on_a_contact_defaults_the_time_to_now(client: TestClient, make: Factory) -> None:
    contact = make.contact("Jo", org=make.org())
    response = log(client, contact_id=contact, description="  Sam confirmed budget  ")
    assert response.status_code == 201
    body = response.json()
    assert body["kind"] == "user"
    assert body["type"] == "call"
    assert body["description"] == "Sam confirmed budget"
    assert body["occurred_at"] == FIXED_NOW.isoformat() + "Z"
    assert body["follow_up_date"] is None
    assert body["done"] is False
    assert body["contact"]["name"] == "Jo"
    assert body["deal"] is None


@pytest.mark.spec("A9", "F-ACT3")
def test_an_edited_time_is_kept_and_stored_as_utc(client: TestClient, make: Factory) -> None:
    contact = make.contact()
    response = log(client, contact_id=contact, occurred_at="2026-12-01T09:30:00+02:00")
    assert response.json()["occurred_at"] == "2026-12-01T07:30:00Z"


@pytest.mark.spec("A9")
def test_create_on_a_deal(client: TestClient, make: Factory) -> None:
    deal = make.deal(make.org(), "Big order")
    body = log(client, deal_id=deal, type="email").json()
    assert body["deal"] == {"id": deal, "name": "Big order"}
    assert body["contact"] is None


@pytest.mark.spec("A9", "A17")
def test_needs_a_contact_or_a_deal(client: TestClient) -> None:
    response = log(client)
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {"contact_id": "Choose a contact or a deal."}


@pytest.mark.spec("A9", "A19", "A17")
def test_an_entry_on_a_contact_and_a_deal_needs_the_same_organization(
    client: TestClient, make: Factory
) -> None:
    acme, beta = make.org("Acme Ltd"), make.org("Beta Co")
    jo = make.contact("Jo", org=acme)
    stranger = make.contact("Sam", org=beta)
    loner = make.contact("Pat")  # no organization
    deal = make.deal(acme, "Big order")
    ok = log(client, contact_id=jo, deal_id=deal)
    assert ok.status_code == 201
    assert ok.json()["contact"]["id"] == jo and ok.json()["deal"]["id"] == deal
    for who in (stranger, loner):
        refused = log(client, contact_id=who, deal_id=deal)
        assert refused.status_code == 422, who
        assert refused.json()["error"]["fields"] == {
            "deal_id": "Choose a deal from this contact's organization."
        }


@pytest.mark.spec("A9", "A17")
def test_a_missing_or_archived_parent_is_refused(client: TestClient, make: Factory) -> None:
    contact = make.contact()
    make.archive(contacts, contact)
    response = log(client, contact_id=contact)
    assert response.status_code == 422
    assert "contact_id" in response.json()["error"]["fields"]
    assert log(client, deal_id=9999).status_code == 422


@pytest.mark.spec("F-ACT1", "F-ACT2", "A17")
def test_type_and_description_rules(client: TestClient, make: Factory) -> None:
    contact = make.contact()
    bad_type = log(client, contact_id=contact, type="meeting")
    assert bad_type.json()["error"]["fields"] == {"type": "Choose Note, Call or Email."}
    empty = log(client, contact_id=contact, description="   ")
    assert empty.json()["error"]["fields"] == {"description": "Add a description."}
    long = log(client, contact_id=contact, description="x" * 2001)
    assert long.json()["error"]["fields"] == {"description": "Use 2,000 characters or fewer."}
    assert log(client, contact_id=contact, description="x" * 2000).status_code == 201
    assert log(client, contact_id=contact, type="NOTE").json()["type"] == "note"


@pytest.mark.spec("F-ACT4", "A9")
def test_a_follow_up_date_is_saved(client: TestClient, make: Factory) -> None:
    contact = make.contact()
    body = log(client, contact_id=contact, follow_up_date="2026-12-09").json()
    assert body["follow_up_date"] == "2026-12-09"
    assert body["overdue"] is False


@pytest.mark.spec("A8", "TL2")
def test_a_deal_timeline_is_newest_first_with_stage_moves(
    client: TestClient, make: Factory
) -> None:
    deal = make.deal(make.org())
    make.activity(deal=deal, description="First", occurred_at=FIXED_NOW - timedelta(days=3))
    make.activity(deal=deal, description="Third", occurred_at=FIXED_NOW - timedelta(hours=1))
    make.activity(deal=deal, description="Second", occurred_at=FIXED_NOW - timedelta(days=1))
    client.patch(f"/api/deals/{deal}", json={"stage": "Qualified"})
    entries = timeline(client, f"/api/deals/{deal}/activities")
    assert [e["description"] for e in entries] == [
        "Moved from New to Qualified",
        "Third",
        "Second",
        "First",
    ]
    assert entries[0]["kind"] == "stage_change"
    assert entries[0]["type"] is None


@pytest.mark.spec("A8")
def test_a_contact_timeline_holds_only_that_contacts_entries(
    client: TestClient, make: Factory
) -> None:
    org = make.org()
    jo = make.contact("Jo", org=org)
    sam = make.contact("Sam", org=org)
    deal = make.deal(org, contact=jo)
    make.activity(contact=jo, description="On Jo")
    make.activity(contact=sam, description="On Sam")
    make.activity(deal=deal, description="On the deal")
    assert [e["description"] for e in timeline(client, f"/api/contacts/{jo}/activities")] == [
        "On Jo"
    ]


@pytest.mark.spec("A8", "O1")
def test_an_organization_timeline_has_its_contacts_and_deals_once_each(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Acme")
    other = make.org("Other")
    jo = make.contact("Jo", org=org)
    deal = make.deal(org, "Big order")
    elsewhere = make.contact("Else", org=other)
    make.activity(contact=jo, description="On Jo", occurred_at=FIXED_NOW - timedelta(days=2))
    make.activity(deal=deal, description="On deal", occurred_at=FIXED_NOW - timedelta(days=1))
    make.activity(
        contact=jo, deal=deal, description="On both", occurred_at=FIXED_NOW - timedelta(hours=1)
    )
    make.activity(contact=elsewhere, description="Not ours")
    entries = timeline(client, f"/api/organizations/{org}/activities")
    assert [e["description"] for e in entries] == ["On both", "On deal", "On Jo"]
    # The page names which contact or deal each entry belongs to (AMB-17).
    assert entries[0]["contact"]["name"] == "Jo"
    assert entries[0]["deal"]["name"] == "Big order"


@pytest.mark.spec("A8", "R3", "A17")
def test_archived_parents_and_entries_are_hidden(client: TestClient, make: Factory) -> None:
    from app.db.tables import activities

    org = make.org()
    jo = make.contact("Jo", org=org)
    gone = make.activity(contact=jo, description="Gone")
    make.activity(contact=jo, description="Kept")
    make.archive(activities, gone)
    assert [e["description"] for e in timeline(client, f"/api/contacts/{jo}/activities")] == [
        "Kept"
    ]
    assert client.delete(f"/api/contacts/{jo}").status_code == 200  # cascades
    for path in (f"/api/contacts/{jo}/activities", "/api/deals/999/activities"):
        assert client.get(path).status_code == 404
    assert timeline(client, f"/api/organizations/{org}/activities") == []
    assert client.get("/api/organizations/999/activities").status_code == 404


@pytest.mark.spec("A10", "TL3")
def test_edit_an_entry(client: TestClient, make: Factory) -> None:
    activity = make.activity(contact=make.contact(), type="note", description="Old")
    response = client.patch(
        f"/api/activities/{activity}",
        json={"type": "email", "description": "New text", "occurred_at": "2026-12-02T10:00:00Z"},
    )
    assert response.status_code == 200
    body = response.json()
    assert (body["type"], body["description"], body["occurred_at"]) == (
        "email",
        "New text",
        "2026-12-02T10:00:00Z",
    )
    bad = client.patch(f"/api/activities/{activity}", json={"description": ""})
    assert bad.status_code == 422


@pytest.mark.spec("A10", "TL3")
def test_mark_a_follow_up_done_and_open_again(client: TestClient, make: Factory) -> None:
    activity = make.activity(contact=make.contact(), follow_up_date=FIXED_TODAY)
    url = f"/api/activities/{activity}"
    assert client.patch(url, json={"done": True}).json()["done"] is True
    assert client.patch(url, json={"done": False}).json()["done"] is False


@pytest.mark.spec("A10", "A17")
def test_done_needs_a_follow_up(client: TestClient, make: Factory) -> None:
    activity = make.activity(contact=make.contact())
    response = client.patch(f"/api/activities/{activity}", json={"done": True})
    assert response.status_code == 422
    assert "done" in response.json()["error"]["fields"]


@pytest.mark.spec("A10")
def test_clearing_a_follow_up_also_resets_done(client: TestClient, make: Factory) -> None:
    activity = make.activity(contact=make.contact(), follow_up_date=FIXED_TODAY, done=True)
    body = client.patch(f"/api/activities/{activity}", json={"follow_up_date": None}).json()
    assert body["follow_up_date"] is None
    assert body["done"] is False


@pytest.mark.spec("A10", "F-ACT4")
def test_a_new_follow_up_date_is_open_again(client: TestClient, make: Factory) -> None:
    activity = make.activity(contact=make.contact(), follow_up_date=FIXED_TODAY, done=True)
    body = client.patch(f"/api/activities/{activity}", json={"follow_up_date": "2026-12-20"}).json()
    assert (body["follow_up_date"], body["done"]) == ("2026-12-20", False)


@pytest.mark.spec("A10", "TL2")
def test_system_entries_cannot_be_edited_or_deleted(client: TestClient, make: Factory) -> None:
    deal = make.deal(make.org())
    client.patch(f"/api/deals/{deal}", json={"stage": "Won"})
    entry = timeline(client, f"/api/deals/{deal}/activities")[0]
    assert entry["kind"] == "stage_change"
    patched = client.patch(f"/api/activities/{entry['id']}", json={"description": "Hacked"})
    assert patched.status_code == 422
    assert client.delete(f"/api/activities/{entry['id']}").status_code == 422
    assert (
        timeline(client, f"/api/deals/{deal}/activities")[0]["description"] == entry["description"]
    )


@pytest.mark.spec("A10", "TL3", "R3")
def test_delete_archives_and_hides_the_entry(client: TestClient, make: Factory) -> None:
    contact = make.contact()
    activity = make.activity(contact=contact)
    assert client.delete(f"/api/activities/{activity}").status_code == 200
    assert timeline(client, f"/api/contacts/{contact}/activities") == []
    assert client.delete(f"/api/activities/{activity}").status_code == 404
    assert client.patch(f"/api/activities/{activity}", json={"done": True}).status_code == 404


@pytest.mark.spec("A11")
def test_follow_ups_are_open_ones_oldest_first_with_overdue_days(
    client: TestClient, make: Factory
) -> None:
    jo = make.contact("Jo")
    deal = make.deal(make.org(), "Big order")
    day = timedelta(days=1)
    make.activity(contact=jo, description="Later", follow_up_date=FIXED_TODAY + 3 * day)
    make.activity(deal=deal, description="Late", follow_up_date=FIXED_TODAY - 3 * day)
    make.activity(contact=jo, description="Today", follow_up_date=FIXED_TODAY)
    make.activity(contact=jo, description="Done", follow_up_date=FIXED_TODAY - day, done=True)
    make.activity(contact=jo, description="None")
    body = client.get("/api/follow-ups").json()
    assert body["total"] == 3
    assert [i["description"] for i in body["items"]] == ["Late", "Today", "Later"]
    late, today, later = body["items"]
    assert (late["overdue"], late["days_overdue"]) == (True, 3)
    assert (today["overdue"], today["days_overdue"]) == (False, 0)  # due today is open
    assert (later["overdue"], later["days_overdue"]) == (False, 0)
    assert late["deal"]["name"] == "Big order"


@pytest.mark.spec("A11", "R3")
def test_follow_ups_leave_out_archived_and_respect_the_limit(
    client: TestClient, make: Factory
) -> None:
    kept = make.contact("Kept")
    gone = make.contact("Gone")
    for n in range(4):
        make.activity(contact=kept, description=f"K{n}", follow_up_date=date(2026, 12, 10 + n))
    make.activity(contact=gone, description="Hidden", follow_up_date=date(2026, 12, 1))
    assert client.delete(f"/api/contacts/{gone}").status_code == 200  # cascades to its entries
    body = client.get("/api/follow-ups", params={"limit": 2}).json()
    assert body["total"] == 4
    assert [i["description"] for i in body["items"]] == ["K0", "K1"]


@pytest.mark.spec("A11", "TL2")
def test_a_stage_change_entry_is_never_a_follow_up(client: TestClient, make: Factory) -> None:
    deal = make.deal(make.org())
    client.patch(f"/api/deals/{deal}", json={"stage": "Proposal"})
    assert client.get("/api/follow-ups").json() == {"items": [], "total": 0}


@pytest.mark.spec("A9", "R7")
def test_an_entry_is_owned_and_stamped(client: TestClient, make: Factory) -> None:
    from sqlalchemy import select

    from app.context import SAMPLE_DATA_USER_ID
    from app.db.engine import get_engine
    from app.db.tables import activities

    contact = make.contact()
    entry_id = log(client, contact_id=contact).json()["id"]
    with get_engine().connect() as connection:
        row = connection.execute(select(activities).where(activities.c.id == entry_id)).one()
    assert row.owner_id == SAMPLE_DATA_USER_ID
    assert row.created_at == FIXED_NOW
    assert isinstance(row.occurred_at, datetime)
