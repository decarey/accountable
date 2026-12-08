import pytest
from fastapi.testclient import TestClient

from app.db.tables import deals, organizations
from tests.factories import Factory

URL = "/api/contacts"


def create(client: TestClient, **body: object):
    return client.post(URL, json=body)


def names(client: TestClient, **params: str | int) -> list[str]:
    response = client.get(URL, params=params)
    assert response.status_code == 200, response.text
    return [item["name"] for item in response.json()["items"]]


@pytest.mark.spec("A3", "TC2", "F-CON6")
def test_create_returns_the_contact_and_status_defaults_to_lead(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Acme Ltd")
    response = create(
        client,
        name="Jo Bloggs",
        email="jo@acme.example",
        phone="+1 (555) 010-2030",
        job_title="Buyer",
        organization_id=org,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["id"] > 0
    assert (body["name"], body["email"], body["phone"], body["job_title"]) == (
        "Jo Bloggs",
        "jo@acme.example",
        "+1 (555) 010-2030",
        "Buyer",
    )
    assert body["status"] == "lead"
    assert body["organization"] == {"id": org, "name": "Acme Ltd"}
    assert body["deal_count"] == 0
    assert body["created_at"].endswith("Z")


@pytest.mark.spec("A4", "A17")
def test_read_one_with_its_deal_count_and_404_for_missing(
    client: TestClient, make: Factory
) -> None:
    org = make.org()
    contact = make.contact("Jo", org=org)
    make.deal(org, contact=contact)
    make.deal(org, contact=contact)
    archived = make.deal(org, contact=contact)
    make.archive(deals, archived)
    body = client.get(f"{URL}/{contact}").json()
    assert body["name"] == "Jo" and body["deal_count"] == 2
    missing = client.get(f"{URL}/9999")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "not_found"


@pytest.mark.spec("F-CON1", "A17")
def test_a_name_is_required_trimmed_and_limited(client: TestClient) -> None:
    for body in ({}, {"name": ""}, {"name": "  "}):
        response = create(client, **body)
        assert response.status_code == 422
        assert response.json()["error"]["fields"] == {"name": "Add a name for this contact."}
    assert create(client, name="  Jo  ").json()["name"] == "Jo"
    assert create(client, name="x" * 120).status_code == 201
    response = create(client, name="y" * 121)
    assert response.json()["error"]["fields"] == {"name": "Use 120 characters or fewer."}


@pytest.mark.spec("F-CON2", "A17")
@pytest.mark.parametrize("bad", ["jo", "jo@", "@acme.example", "jo@acme", "jo bloggs@acme.example"])
def test_an_email_must_look_like_an_email(client: TestClient, bad: str) -> None:
    response = create(client, name="Jo", email=bad)
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {"email": "Enter an email like name@example.com."}


@pytest.mark.spec("F-CON2", "F-GEN2", "A17")
@pytest.mark.parametrize("again", ["jo@acme.example", "JO@ACME.EXAMPLE", "  Jo@Acme.Example "])
def test_a_duplicate_email_is_refused_with_the_existing_contact(
    client: TestClient, again: str
) -> None:
    first = create(client, name="Jo Bloggs", email="jo@acme.example").json()["id"]
    response = create(client, name="Someone else", email=again)
    assert response.status_code == 409
    error = response.json()["error"]
    assert error["code"] == "duplicate"
    assert error["existing_id"] == first
    assert error["message"] == "A contact with this email already exists: Jo Bloggs."


@pytest.mark.spec("F-CON2")
def test_contacts_with_no_email_never_conflict(client: TestClient) -> None:
    assert create(client, name="A").status_code == 201
    assert create(client, name="B", email="").status_code == 201
    assert create(client, name="C", email="   ").status_code == 201
    assert create(client, name="D", email=None).status_code == 201
    assert client.get(URL).json()["total"] == 4


@pytest.mark.spec("F-CON2", "R3")
def test_an_archived_contacts_email_can_be_used_again(client: TestClient) -> None:
    first = create(client, name="Jo", email="jo@acme.example").json()["id"]
    assert client.delete(f"{URL}/{first}").status_code == 200
    again = create(client, name="Jo again", email="jo@acme.example")
    assert again.status_code == 201


@pytest.mark.spec("F-CON3", "A17")
@pytest.mark.parametrize(
    "good", ["5550102030", "+1 555 010 2030", "(555) 010-2030", "+44 (0) 20-7946"]
)
def test_phone_accepts_digits_spaces_and_plus_minus_brackets(client: TestClient, good: str) -> None:
    assert create(client, name="Jo", phone=good).json()["phone"] == good


@pytest.mark.spec("F-CON3", "A17")
@pytest.mark.parametrize("bad", ["call me", "555-ABCD", "555.010.2030", "555#", "ext 12"])
def test_phone_refuses_anything_else(client: TestClient, bad: str) -> None:
    response = create(client, name="Jo", phone=bad)
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {"phone": "Use digits, spaces and + - ( ) only."}


@pytest.mark.spec("F-CON4")
def test_job_title_is_optional_and_limited(client: TestClient) -> None:
    assert create(client, name="Jo").json()["job_title"] is None
    assert create(client, name="Jo2", job_title="  Head of Buying ").json()["job_title"] == (
        "Head of Buying"
    )
    response = create(client, name="Jo3", job_title="t" * 121)
    assert response.json()["error"]["fields"] == {"job_title": "Use 120 characters or fewer."}


@pytest.mark.spec("F-CON5", "A17")
def test_the_organization_must_exist_and_be_active(client: TestClient, make: Factory) -> None:
    org = make.org("Acme")
    gone = make.org("Gone Ltd")
    make.archive(organizations, gone)
    assert create(client, name="Jo", organization_id=org).status_code == 201
    assert create(client, name="Jo2").json()["organization"] is None
    for bad in (999, gone):
        response = create(client, name="Jo3", organization_id=bad)
        assert response.status_code == 422
        assert response.json()["error"]["fields"] == {
            "organization_id": "Choose an organization from the list."
        }


@pytest.mark.spec("F-CON6", "A17")
def test_status_is_one_of_the_three(client: TestClient) -> None:
    for status in ("lead", "qualified", "customer", "Customer", " QUALIFIED "):
        assert create(client, name=f"s {status}", status=status).status_code == 201
    response = create(client, name="Jo", status="prospect")
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {"status": "Choose Lead, Qualified or Customer."}
    assert create(client, name="Stored", status="Customer").json()["status"] == "customer"


@pytest.mark.spec("A5")
def test_update_changes_only_what_is_sent_and_clears_with_null(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Acme")
    contact_id = create(
        client, name="Jo", email="jo@acme.example", job_title="Buyer", organization_id=org
    ).json()["id"]
    body = client.patch(f"{URL}/{contact_id}", json={"status": "customer"}).json()
    assert (body["name"], body["email"], body["job_title"], body["status"]) == (
        "Jo",
        "jo@acme.example",
        "Buyer",
        "customer",
    )
    assert body["organization"]["name"] == "Acme"  # untouched by a PATCH that doesn't mention it
    cleared = client.patch(
        f"{URL}/{contact_id}", json={"email": None, "job_title": "", "organization_id": None}
    ).json()
    assert cleared["email"] is None and cleared["job_title"] is None
    assert cleared["organization"] is None and cleared["organization_id"] is None
    refused = client.patch(f"{URL}/{contact_id}", json={"name": None})
    assert refused.status_code == 422
    assert client.patch(f"{URL}/9999", json={"name": "x"}).status_code == 404


@pytest.mark.spec("A5", "F-CON2", "F-GEN2")
def test_update_refuses_an_email_taken_by_another_but_not_its_own(client: TestClient) -> None:
    mine = create(client, name="Mine", email="mine@acme.example").json()["id"]
    other = create(client, name="Other", email="other@acme.example").json()["id"]
    clash = client.patch(f"{URL}/{mine}", json={"email": "OTHER@acme.example"})
    assert clash.status_code == 409
    assert clash.json()["error"]["existing_id"] == other
    again = client.patch(f"{URL}/{mine}", json={"email": "Mine@Acme.Example"})
    assert again.status_code == 200 and again.json()["email"] == "Mine@Acme.Example"


@pytest.mark.spec("A5")
def test_changing_a_contacts_organization_is_allowed(client: TestClient, make: Factory) -> None:
    first, second = make.org("First"), make.org("Second")
    contact_id = create(client, name="Jo", organization_id=first).json()["id"]
    body = client.patch(f"{URL}/{contact_id}", json={"organization_id": second}).json()
    assert body["organization"] == {"id": second, "name": "Second"}


@pytest.mark.spec("T1", "A2")
def test_search_matches_name_email_phone_job_title_and_organization_name(
    client: TestClient, make: Factory
) -> None:
    acme = make.org("Acme Ltd")
    make.contact("Jo Bloggs", org=acme, email="jo@x.example", phone="555 0100", job_title="Buyer")
    make.contact("Sam Smith", email="sam@y.example", phone="555 0200", job_title="Engineer")
    assert names(client, q="BLOGGS") == ["Jo Bloggs"]
    assert names(client, q="sam@y") == ["Sam Smith"]
    assert names(client, q="0200") == ["Sam Smith"]
    assert names(client, q="engineer") == ["Sam Smith"]
    assert names(client, q="acme") == ["Jo Bloggs"]  # the organization's name
    assert names(client, q="555", sort="name") == ["Jo Bloggs", "Sam Smith"]
    assert names(client, q="nothing") == []


@pytest.mark.spec("TC2", "A2")
def test_the_status_filter(client: TestClient, make: Factory) -> None:
    make.contact("Lead One", status="lead")
    make.contact("Lead Two", status="lead")
    make.contact("Qualified One", status="qualified")
    make.contact("Customer One", status="customer")
    assert names(client, status="lead") == ["Lead One", "Lead Two"]
    assert names(client, status="qualified") == ["Qualified One"]
    assert names(client, status="customer") == ["Customer One"]
    assert len(names(client)) == 4
    # The filter and the search work together, and the total follows both.
    body = client.get(URL, params={"status": "lead", "q": "two"}).json()
    assert [i["name"] for i in body["items"]] == ["Lead Two"] and body["total"] == 1
    bad = client.get(URL, params={"status": "prospect"})
    assert bad.status_code == 422 and "status" in bad.json()["error"]["fields"]


@pytest.mark.spec("O1", "A2")
def test_contacts_can_be_listed_for_one_organization(client: TestClient, make: Factory) -> None:
    acme, other = make.org("Acme"), make.org("Other")
    make.contact("In Acme", org=acme)
    make.contact("In Acme too", org=acme)
    make.contact("Elsewhere", org=other)
    make.contact("Nowhere")
    assert names(client, organization_id=acme) == ["In Acme", "In Acme too"]
    assert names(client, organization_id=other) == ["Elsewhere"]
    assert names(client, organization_id=9999) == []


@pytest.mark.spec("T2", "TC2", "A2")
def test_default_sort_is_name_and_every_column_sorts(client: TestClient, make: Factory) -> None:
    zed = make.org("Zed Ltd")
    abe = make.org("Abe Ltd")
    make.contact("Beth", org=zed, email="b@x.example", phone="3", job_title="Zoologist")
    make.contact("Carl", org=abe, email="c@x.example", phone="1", job_title="Analyst")
    make.contact("Alex", org=None, email=None, phone=None, job_title=None, status="customer")
    assert names(client) == ["Alex", "Beth", "Carl"]
    assert names(client, sort="name", order="desc") == ["Carl", "Beth", "Alex"]
    assert names(client, sort="organization") == ["Carl", "Beth", "Alex"]  # empty last
    assert names(client, sort="organization", order="desc") == ["Beth", "Carl", "Alex"]
    assert names(client, sort="job_title") == ["Carl", "Beth", "Alex"]
    assert names(client, sort="email") == ["Beth", "Carl", "Alex"]
    assert names(client, sort="phone") == ["Carl", "Beth", "Alex"]
    # Status sorts by its word: customer, lead, qualified.
    assert names(client, sort="status") == ["Alex", "Beth", "Carl"]
    assert names(client, sort="status", order="desc") == ["Beth", "Carl", "Alex"]
    assert len(names(client, sort="updated_at")) == 3
    bad = client.get(URL, params={"sort": "password"})
    assert bad.status_code == 422


@pytest.mark.spec("T3", "A2")
def test_paging(client: TestClient, make: Factory) -> None:
    for n in range(30):
        make.contact(f"Person {n:02d}")
    body = client.get(URL).json()
    assert (body["total"], body["page"], body["page_size"], len(body["items"])) == (30, 1, 25, 25)
    assert [i["name"] for i in client.get(URL, params={"page": 2}).json()["items"]] == [
        f"Person {n:02d}" for n in range(25, 30)
    ]


@pytest.mark.spec("R3", "A4", "A7", "A17")
def test_an_archived_contact_is_gone_everywhere(client: TestClient, make: Factory) -> None:
    gone = make.contact("Gone")
    make.contact("Stays")
    assert client.delete(f"{URL}/{gone}").status_code == 200
    assert client.get(f"{URL}/{gone}").status_code == 404
    assert client.get(f"{URL}/{gone}/archive-preview").status_code == 404
    assert client.delete(f"{URL}/{gone}").status_code == 404
    assert client.patch(f"{URL}/{gone}", json={"name": "x"}).status_code == 404
    assert names(client) == ["Stays"]


@pytest.mark.spec("A6", "A7", "T6", "R3")
def test_archiving_a_contact_archives_its_activities_and_nothing_else(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Acme")
    contact = make.contact("Jo", org=org)
    deal = make.deal(org, contact=contact)
    make.activity(contact=contact)
    make.activity(contact=contact)
    make.activity(deal=deal)
    preview = client.get(f"{URL}/{contact}/archive-preview").json()
    assert preview == {"contacts": 0, "deals": 0, "activities": 2}
    done = client.delete(f"{URL}/{contact}")
    assert done.json() == preview
    # The deal and the organization are untouched, and the deal now reports no contact (AMB-15).
    assert client.get(f"/api/organizations/{org}").json()["open_deal_count"] == 1
    assert client.get(f"/api/organizations/{org}").json()["contact_count"] == 0


@pytest.mark.spec("A6", "R3")
def test_archiving_the_contacts_organization_hides_it_and_a_hidden_organization_is_not_shown(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Acme")
    make.contact("Jo", org=org)
    client.delete(f"/api/organizations/{org}")
    assert names(client) == []


@pytest.mark.spec("R3", "TC2")
def test_a_contact_whose_organization_was_archived_on_its_own_shows_no_organization(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Acme")
    keeper = make.contact("Keeper", org=org)
    make.archive(organizations, org)  # archived without the cascade, as a data repair would
    body = client.get(f"{URL}/{keeper}").json()
    assert body["organization"] is None
    assert body["name"] == "Keeper"


@pytest.mark.spec("A19", "F-CON5", "A17")
def test_a_contact_cannot_move_away_from_deals_it_is_the_main_contact_on(
    client: TestClient, make: Factory
) -> None:
    acme, beta = make.org("Acme Ltd"), make.org("Beta Co")
    jo = make.contact("Jo", org=acme)
    deal = make.deal(acme, contact=jo)
    for target in (beta, None):
        response = client.patch(f"{URL}/{jo}", json={"organization_id": target})
        assert response.status_code == 422, target
        assert response.json()["error"]["fields"] == {
            "organization_id": (
                "This contact is the main contact on 1 deal with their current organization. "
                "Change the contact on that deal first."
            )
        }
    assert client.get(f"{URL}/{jo}").json()["organization_id"] == acme  # nothing changed
    # Once the deal no longer names them, they can move.
    assert client.patch(f"/api/deals/{deal}", json={"contact_id": None}).status_code == 200
    moved = client.patch(f"{URL}/{jo}", json={"organization_id": beta})
    assert moved.status_code == 200 and moved.json()["organization_id"] == beta


@pytest.mark.spec("A19")
def test_the_message_counts_the_deals_and_ignores_archived_ones_and_other_edits(
    client: TestClient, make: Factory
) -> None:
    acme, beta = make.org("Acme Ltd"), make.org("Beta Co")
    jo = make.contact("Jo", org=acme)
    make.deal(acme, contact=jo, name="One")
    make.deal(acme, contact=jo, name="Two")
    gone = make.deal(acme, contact=jo, name="Gone")
    make.archive(deals, gone)
    # Other edits are fine, and so is "moving" to the organization they already have.
    assert client.patch(f"{URL}/{jo}", json={"job_title": "Buyer"}).status_code == 200
    assert client.patch(f"{URL}/{jo}", json={"organization_id": acme}).status_code == 200
    message = client.patch(f"{URL}/{jo}", json={"organization_id": beta}).json()["error"]["fields"]
    assert message["organization_id"].startswith("This contact is the main contact on 2 deals")
    assert message["organization_id"].endswith("Change the contact on those deals first.")


@pytest.mark.spec("A19")
def test_a_contact_with_no_deals_moves_freely(client: TestClient, make: Factory) -> None:
    acme, beta = make.org("Acme Ltd"), make.org("Beta Co")
    jo = make.contact("Jo", org=acme)
    assert client.patch(f"{URL}/{jo}", json={"organization_id": beta}).status_code == 200
    assert client.patch(f"{URL}/{jo}", json={"organization_id": None}).status_code == 200
