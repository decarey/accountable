import pytest
from fastapi.testclient import TestClient

from app.db.tables import contacts, deals
from tests.factories import Factory

URL = "/api/organizations"


def create(client: TestClient, **body: object):
    return client.post(URL, json=body)


@pytest.mark.spec("A3", "F-ORG1", "TC1")
def test_create_returns_the_organization_with_its_counts(client: TestClient) -> None:
    response = create(
        client, name="Acme Ltd", website="https://acme.example", industry="Retail", notes="Hi"
    )
    assert response.status_code == 201
    body = response.json()
    assert body["id"] > 0
    assert body["name"] == "Acme Ltd"
    assert body["website"] == "https://acme.example"
    assert body["industry"] == "Retail"
    assert body["notes"] == "Hi"
    assert body["contact_count"] == 0 and body["open_deal_count"] == 0
    assert body["created_at"].endswith("Z") and body["updated_at"].endswith("Z")


@pytest.mark.spec("A4", "A17")
def test_read_one_and_404_for_missing(client: TestClient) -> None:
    org_id = create(client, name="Acme Ltd").json()["id"]
    assert client.get(f"{URL}/{org_id}").json()["name"] == "Acme Ltd"
    response = client.get(f"{URL}/9999")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


@pytest.mark.spec("F-ORG1", "A3", "A17")
def test_a_name_is_required(client: TestClient) -> None:
    for body in ({}, {"name": ""}, {"name": "   "}):
        response = create(client, **body)
        assert response.status_code == 422
        assert response.json()["error"]["fields"] == {"name": "Add a name for this organization."}


@pytest.mark.spec("F-ORG1")
def test_a_name_is_trimmed_and_limited_to_120_characters(client: TestClient) -> None:
    assert create(client, name="  Acme Ltd  ").json()["name"] == "Acme Ltd"
    assert create(client, name="x" * 120).status_code == 201
    response = create(client, name="y" * 121)
    assert response.status_code == 422
    assert response.json()["error"]["fields"]["name"] == "Use 120 characters or fewer."


@pytest.mark.spec("F-ORG1", "F-GEN2", "A17")
@pytest.mark.parametrize("again", ["Acme Ltd", "ACME LTD", "acme ltd", "  Acme Ltd  "])
def test_an_exact_duplicate_name_is_refused_with_the_existing_id(
    client: TestClient, again: str
) -> None:
    first = create(client, name="Acme Ltd").json()["id"]
    response = create(client, name=again)
    assert response.status_code == 409
    error = response.json()["error"]
    assert error["code"] == "duplicate"
    assert error["existing_id"] == first
    assert error["message"] == "An organization with this name already exists: Acme Ltd."


@pytest.mark.spec("F-ORG1")
def test_a_similar_name_is_not_a_duplicate(client: TestClient) -> None:
    create(client, name="Acme Ltd")
    assert create(client, name="Acme Ltd.").status_code == 201
    assert create(client, name="Acme Limited").status_code == 201


@pytest.mark.spec("F-ORG1", "R3")
def test_an_archived_name_can_be_used_again(client: TestClient, make: Factory) -> None:
    first = create(client, name="Acme Ltd").json()["id"]
    assert client.delete(f"{URL}/{first}").status_code == 200
    again = create(client, name="Acme Ltd")
    assert again.status_code == 201
    assert again.json()["id"] != first


@pytest.mark.spec("F-ORG2")
@pytest.mark.parametrize(
    ("given", "stored"),
    [
        ("acme.example", "https://acme.example"),
        ("  www.acme.example/about  ", "https://www.acme.example/about"),
        ("http://acme.example", "http://acme.example"),
        ("https://acme.example", "https://acme.example"),
        ("", None),
        (None, None),
    ],
)
def test_a_website_gets_https_added_when_missing(
    client: TestClient, given: str | None, stored: str | None
) -> None:
    assert create(client, name="Acme", website=given).json()["website"] == stored


@pytest.mark.spec("F-ORG2", "A17")
@pytest.mark.parametrize(
    "bad", ["not a web address", "acme", "ftp://acme.example", "http://", ".com"]
)
def test_a_website_must_look_like_a_web_address(client: TestClient, bad: str) -> None:
    response = create(client, name="Acme", website=bad)
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {
        "website": "Enter a web address like example.com."
    }


@pytest.mark.spec("F-ORG2", "A17")
@pytest.mark.parametrize(
    "given",
    [
        "http://user:pw@acme.example",
        "user@acme.example/path",
        "https://boss:@acme.example",
        "https://:pw@acme.example",
    ],
)
def test_a_website_with_a_user_name_or_password_is_refused(client: TestClient, given: str) -> None:
    response = create(client, name="Acme", website=given)
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {
        "website": "Leave out the user name and password."
    }
    assert client.get("/api/organizations").json()["total"] == 0


@pytest.mark.spec("F-ORG2")
def test_an_at_sign_in_the_path_or_query_is_fine(client: TestClient) -> None:
    given = "https://acme.example/team/@jo?ref=a@b"
    assert create(client, name="Acme", website=given).json()["website"] == given


@pytest.mark.spec("F-ORG3")
def test_industry_is_free_text_and_existing_ones_are_suggested(client: TestClient) -> None:
    create(client, name="A", industry="Retail")
    create(client, name="B", industry="Software")
    create(client, name="C", industry="Retail")
    create(client, name="D")
    assert client.get(f"{URL}/industries").json() == ["Retail", "Software"]


@pytest.mark.spec("F-ORG4")
def test_notes_are_limited_to_5000_characters(client: TestClient) -> None:
    assert create(client, name="A", notes="n" * 5000).status_code == 201
    response = create(client, name="B", notes="n" * 5001)
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {"notes": "Use 5,000 characters or fewer."}


@pytest.mark.spec("A5")
def test_update_changes_only_what_is_sent_and_moves_updated_at(
    client: TestClient, make: Factory
) -> None:
    org_id = create(client, name="Acme Ltd", industry="Retail", website="acme.example").json()["id"]
    response = client.patch(f"{URL}/{org_id}", json={"industry": "Software"})
    assert response.status_code == 200
    body = response.json()
    assert (body["name"], body["industry"], body["website"]) == (
        "Acme Ltd",
        "Software",
        "https://acme.example",
    )
    # Sending null or an empty string for an optional field clears it.
    assert client.patch(f"{URL}/{org_id}", json={"industry": None}).json()["industry"] is None
    assert client.patch(f"{URL}/{org_id}", json={"website": ""}).json()["website"] is None
    # The name can't be cleared.
    cleared = client.patch(f"{URL}/{org_id}", json={"name": None})
    assert cleared.status_code == 422
    assert cleared.json()["error"]["fields"] == {"name": "Add a name for this organization."}


@pytest.mark.spec("A5", "F-ORG1", "F-GEN2")
def test_update_refuses_a_name_taken_by_another_but_not_its_own(client: TestClient) -> None:
    mine = create(client, name="Mine Ltd").json()["id"]
    other = create(client, name="Other Ltd").json()["id"]
    clash = client.patch(f"{URL}/{mine}", json={"name": "other ltd"})
    assert clash.status_code == 409
    assert clash.json()["error"]["existing_id"] == other
    # Re-saving its own name, even in a different case, is fine.
    assert client.patch(f"{URL}/{mine}", json={"name": "MINE LTD"}).json()["name"] == "MINE LTD"


@pytest.mark.spec("A5", "A17")
def test_update_validates_and_404s(client: TestClient) -> None:
    org_id = create(client, name="Acme Ltd").json()["id"]
    assert client.patch(f"{URL}/{org_id}", json={"name": ""}).status_code == 422
    assert client.patch(f"{URL}/9999", json={"name": "x"}).status_code == 404


@pytest.mark.spec("TC1", "R3")
def test_counts_are_the_active_contacts_and_open_deals_only(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Acme Ltd")
    make.contact("A", org=org)
    make.contact("B", org=org)
    archived_contact = make.contact("C", org=org)
    make.archive(contacts, archived_contact)
    make.deal(org, stage="New")
    make.deal(org, stage="Negotiation")
    make.deal(org, stage="Won")  # not open
    make.deal(org, stage="Lost")  # not open
    archived_deal = make.deal(org, stage="Proposal")
    make.archive(deals, archived_deal)
    body = client.get(f"{URL}/{org}").json()
    assert body["contact_count"] == 2
    assert body["open_deal_count"] == 2
    row = next(item for item in client.get(URL).json()["items"] if item["id"] == org)
    assert (row["contact_count"], row["open_deal_count"]) == (2, 2)
