from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.db.tables import contacts, organizations
from tests.conftest import FIXED_TODAY
from tests.factories import Factory

URL = "/api/deals"


def create(client: TestClient, **body: object):
    return client.post(URL, json=body)


def names(client: TestClient, **params: str | int | bool) -> list[str]:
    response = client.get(URL, params=params)
    assert response.status_code == 200, response.text
    return [item["name"] for item in response.json()["items"]]


@pytest.fixture
def acme(make: Factory) -> int:
    return make.org("Acme Ltd")


@pytest.mark.spec("A3", "TC3", "F-DEAL4", "F-DEAL6", "R6")
def test_create_returns_the_deal_with_the_stage_defaults(client: TestClient, acme: int) -> None:
    response = create(client, name="Big order", organization_id=acme, value_cents=1_250_000)
    assert response.status_code == 201
    body = response.json()
    assert body["id"] > 0
    assert (body["name"], body["stage"], body["probability"]) == ("Big order", "New", 5)
    assert body["value_cents"] == 1_250_000
    assert body["organization"] == {"id": acme, "name": "Acme Ltd"}
    assert body["contact"] is None and body["close_date"] is None
    assert body["expected_revenue_cents"] == 62_500
    assert body["is_late"] is False
    assert body["created_at"].endswith("Z")


@pytest.mark.spec("R6", "F-DEAL4", "F-DEAL6")
@pytest.mark.parametrize(
    ("stage", "probability"),
    [
        ("New", 5),
        ("Qualified", 10),
        ("Proposal", 25),
        ("Negotiation", 40),
        ("Won", 100),
        ("Lost", 0),
    ],
)
def test_a_new_deal_takes_its_stages_probability_unless_one_is_given(
    client: TestClient, acme: int, stage: str, probability: int
) -> None:
    body = create(client, name="D", organization_id=acme, value_cents=100, stage=stage).json()
    assert body["probability"] == probability
    chosen = create(
        client, name="E", organization_id=acme, value_cents=100, stage=stage, probability=63
    ).json()
    assert chosen["probability"] == 63


@pytest.mark.spec("A4", "A17")
def test_read_one_and_404_for_missing(client: TestClient, acme: int, make: Factory) -> None:
    deal = make.deal(acme, name="Found")
    assert client.get(f"{URL}/{deal}").json()["name"] == "Found"
    missing = client.get(f"{URL}/9999")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "not_found"


@pytest.mark.spec("F-DEAL1", "A17")
def test_a_name_is_required_trimmed_and_limited(client: TestClient, acme: int) -> None:
    for body in ({}, {"name": ""}, {"name": "  "}):
        response = create(client, organization_id=acme, value_cents=1, **body)
        assert response.status_code == 422
        assert response.json()["error"]["fields"] == {"name": "Add a name for this deal."}
    assert create(client, name="  D  ", organization_id=acme, value_cents=1).json()["name"] == "D"
    long = create(client, name="y" * 121, organization_id=acme, value_cents=1)
    assert long.json()["error"]["fields"] == {"name": "Use 120 characters or fewer."}


@pytest.mark.spec("F-DEAL2", "A17")
def test_the_organization_is_required_and_must_be_active(client: TestClient, make: Factory) -> None:
    missing = create(client, name="D", value_cents=1)
    assert missing.status_code == 422
    assert missing.json()["error"]["fields"] == {"organization_id": "Choose an organization."}
    gone = make.org("Gone")
    make.archive(organizations, gone)
    for bad in (999, gone):
        response = create(client, name="D", organization_id=bad, value_cents=1)
        assert response.json()["error"]["fields"] == {
            "organization_id": "Choose an organization from the list."
        }


@pytest.mark.spec("F-DEAL3", "A19", "A17")
def test_the_contact_must_belong_to_the_deals_organization(
    client: TestClient, acme: int, make: Factory
) -> None:
    mine = make.contact("Mine", org=acme)
    other_org = make.org("Other")
    theirs = make.contact("Theirs", org=other_org)
    loose = make.contact("No organization")
    ok = create(client, name="D", organization_id=acme, value_cents=1, contact_id=mine)
    assert ok.status_code == 201 and ok.json()["contact"] == {"id": mine, "name": "Mine"}
    for bad in (theirs, loose, 9999):
        response = create(client, name="D", organization_id=acme, value_cents=1, contact_id=bad)
        assert response.status_code == 422
        assert response.json()["error"]["fields"] == {
            "contact_id": "Choose a contact from this organization."
        }


@pytest.mark.spec("F-DEAL4", "A17")
def test_stage_is_one_of_the_six(client: TestClient, acme: int) -> None:
    for stage in ("New", "Qualified", "Proposal", "Negotiation", "Won", "Lost", "won"):
        assert (
            create(client, name=stage, organization_id=acme, value_cents=1, stage=stage).status_code
            == 201
        )
    response = create(client, name="D", organization_id=acme, value_cents=1, stage="Closed")
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {"stage": "Choose a stage."}
    assert (
        create(client, name="W", organization_id=acme, value_cents=1, stage="won").json()["stage"]
        == "Won"
    )


@pytest.mark.spec("F-DEAL5", "R1", "A17")
def test_value_is_required_and_not_negative(client: TestClient, acme: int) -> None:
    assert create(client, name="Free", organization_id=acme, value_cents=0).status_code == 201
    for body in ({}, {"value_cents": -1}, {"value_cents": None}):
        response = create(client, name="D", organization_id=acme, **body)
        assert response.status_code == 422
        assert response.json()["error"]["fields"] == {"value_cents": "Enter a value of $0 or more."}


@pytest.mark.spec("F-DEAL6", "A17")
def test_probability_is_0_to_100(client: TestClient, acme: int) -> None:
    for good in (0, 100, 37):
        made = create(client, name="D", organization_id=acme, value_cents=1, probability=good)
        assert made.json()["probability"] == good
    for bad in (-1, 101):
        response = create(client, name="D", organization_id=acme, value_cents=1, probability=bad)
        assert response.status_code == 422
        assert response.json()["error"]["fields"] == {
            "probability": "Enter a probability from 0 to 100."
        }


@pytest.mark.spec("F-DEAL7", "A17")
def test_close_date_is_a_plain_date_and_optional(client: TestClient, acme: int) -> None:
    body = create(
        client, name="D", organization_id=acme, value_cents=1, close_date="2026-12-31"
    ).json()
    assert body["close_date"] == "2026-12-31"
    bad = create(client, name="D", organization_id=acme, value_cents=1, close_date="31/12/2026")
    assert bad.status_code == 422
    assert bad.json()["error"]["code"] == "validation_error"


@pytest.mark.spec("R5", "TC3")
@pytest.mark.parametrize(
    ("value_cents", "probability", "expected"),
    [
        (1_250_000, 25, 312_500),
        (1_000_000, 0, 0),
        (1_000_000, 100, 1_000_000),
        (999, 5, 50),  # 49.95 rounds half up to 50
        (990, 5, 50),  # 49.5 rounds up
        (989, 5, 49),  # 49.45 rounds down
        (1, 50, 1),  # 0.5 rounds up
        (0, 40, 0),
    ],
)
def test_expected_revenue_is_value_times_probability_in_whole_cents_rounded_half_up(
    client: TestClient, acme: int, value_cents: int, probability: int, expected: int
) -> None:
    body = create(
        client, name="D", organization_id=acme, value_cents=value_cents, probability=probability
    ).json()
    assert body["expected_revenue_cents"] == expected
    listed = client.get(URL).json()["items"][0]
    assert listed["expected_revenue_cents"] == expected  # SQL and the read agree


@pytest.mark.spec("R4", "TC3")
@pytest.mark.parametrize(
    ("days_ago", "stage", "late"),
    [
        (8, "New", True),
        (8, "Qualified", True),
        (30, "Proposal", True),
        (365, "Negotiation", True),
        (7, "Negotiation", False),  # exactly 7 days: not yet late
        (6, "New", False),
        (0, "New", False),
        (-5, "New", False),  # due in the future
        (30, "Won", False),
        (30, "Lost", False),
    ],
)
def test_a_deal_is_late_when_open_and_more_than_7_days_past_its_close_date(
    client: TestClient, acme: int, make: Factory, days_ago: int, stage: str, late: bool
) -> None:
    deal = make.deal(acme, stage=stage, close_date=FIXED_TODAY - timedelta(days=days_ago))
    assert client.get(f"{URL}/{deal}").json()["is_late"] is late
    assert (names(client, late=True) == ["A deal"]) is late


@pytest.mark.spec("R4")
def test_a_deal_with_no_close_date_is_never_late(
    client: TestClient, acme: int, make: Factory
) -> None:
    deal = make.deal(acme, stage="New", close_date=None)
    assert client.get(f"{URL}/{deal}").json()["is_late"] is False
    assert names(client, late=True) == []


@pytest.mark.spec("A5", "R6", "F-DEAL6")
def test_update_changes_only_what_is_sent(client: TestClient, acme: int, make: Factory) -> None:
    deal = make.deal(acme, name="Old", value_cents=500_00, close_date=date(2027, 1, 31))
    body = client.patch(f"{URL}/{deal}", json={"name": "New name"}).json()
    assert (body["name"], body["value_cents"], body["close_date"], body["stage"]) == (
        "New name",
        500_00,
        "2027-01-31",
        "New",
    )
    cleared = client.patch(f"{URL}/{deal}", json={"close_date": None}).json()
    assert cleared["close_date"] is None
    assert client.patch(f"{URL}/{deal}", json={"name": ""}).status_code == 422
    assert client.patch(f"{URL}/9999", json={"name": "x"}).status_code == 404


@pytest.mark.spec("A5", "A19")
def test_update_checks_the_contact_against_the_organization(
    client: TestClient, acme: int, make: Factory
) -> None:
    mine = make.contact("Mine", org=acme)
    other_org = make.org("Other")
    theirs = make.contact("Theirs", org=other_org)
    deal = make.deal(acme, contact=mine)
    refused = client.patch(f"{URL}/{deal}", json={"contact_id": theirs})
    assert refused.status_code == 422
    # Moving the deal to another organization while keeping a contact from the first is refused too.
    moved = client.patch(f"{URL}/{deal}", json={"organization_id": other_org})
    assert moved.status_code == 422
    assert moved.json()["error"]["fields"] == {
        "contact_id": "Choose a contact from this organization."
    }
    both = client.patch(f"{URL}/{deal}", json={"organization_id": other_org, "contact_id": theirs})
    assert both.status_code == 200
    assert both.json()["organization"]["name"] == "Other"
    cleared = client.patch(f"{URL}/{deal}", json={"contact_id": None})
    assert cleared.json()["contact"] is None


@pytest.mark.spec("A19", "R3")
def test_an_archived_contact_reads_as_none_and_a_patch_that_ignores_it_leaves_it(
    client: TestClient, acme: int, make: Factory
) -> None:
    contact = make.contact("Jo", org=acme)
    deal = make.deal(acme, contact=contact)
    make.archive(contacts, contact)
    body = client.get(f"{URL}/{deal}").json()
    assert body["contact"] is None and body["contact_id"] is None
    assert client.patch(f"{URL}/{deal}", json={"name": "Renamed"}).status_code == 200


@pytest.mark.spec("T1", "A2")
def test_search_matches_the_deal_name_and_the_organization_name(
    client: TestClient, make: Factory
) -> None:
    acme, beta = make.org("Acme Ltd"), make.org("Beta Co")
    make.deal(acme, name="Warehouse fit-out")
    make.deal(beta, name="Roof repair")
    assert names(client, q="WAREHOUSE") == ["Warehouse fit-out"]
    assert names(client, q="beta") == ["Roof repair"]
    assert names(client, q="nothing") == []


@pytest.mark.spec("TC3", "A2")
def test_the_stage_filter_and_the_other_list_filters(client: TestClient, make: Factory) -> None:
    acme, beta = make.org("Acme Ltd"), make.org("Beta Co")
    jo = make.contact("Jo", org=acme)
    make.deal(acme, name="a-new", stage="New", contact=jo)
    make.deal(acme, name="a-won", stage="Won")
    make.deal(beta, name="b-new", stage="New")
    make.deal(beta, name="b-lost", stage="Lost")
    assert names(client, stage="New", sort="name") == ["a-new", "b-new"]
    assert names(client, stage="Won") == ["a-won"]
    assert names(client, organization_id=beta, sort="name") == ["b-lost", "b-new"]
    assert names(client, contact_id=jo) == ["a-new"]
    assert names(client, stage="New", organization_id=acme) == ["a-new"]
    body = client.get(URL, params={"stage": "New", "q": "b-"}).json()
    assert body["total"] == 1
    bad = client.get(URL, params={"stage": "Closed"})
    assert bad.status_code == 422 and "stage" in bad.json()["error"]["fields"]


@pytest.mark.spec("T2", "TC3", "A2")
def test_default_sort_is_close_date_soonest_first_with_empty_dates_last(
    client: TestClient, acme: int, make: Factory
) -> None:
    make.deal(acme, name="later", close_date=date(2027, 3, 1))
    make.deal(acme, name="sooner", close_date=date(2027, 1, 1))
    make.deal(acme, name="undated", close_date=None)
    assert names(client) == ["sooner", "later", "undated"]
    assert names(client, order="desc") == ["later", "sooner", "undated"]  # still last


@pytest.mark.spec("T2", "TC3", "A2", "R5")
def test_every_column_sorts_and_stage_follows_the_pipeline(
    client: TestClient, make: Factory
) -> None:
    zed, abe = make.org("Zed Ltd"), make.org("Abe Ltd")
    make.deal(zed, name="b", stage="Won", value_cents=300, probability=100)
    make.deal(abe, name="c", stage="New", value_cents=100, probability=50)
    make.deal(abe, name="a", stage="Negotiation", value_cents=200, probability=10)
    assert names(client, sort="name") == ["a", "b", "c"]
    assert names(client, sort="organization") == ["c", "a", "b"]  # ties go by id
    assert names(client, sort="stage") == ["c", "a", "b"]  # New, Negotiation, Won
    assert names(client, sort="stage", order="desc") == ["b", "a", "c"]
    assert names(client, sort="value") == ["c", "a", "b"]
    assert names(client, sort="probability") == ["a", "c", "b"]
    assert names(client, sort="expected_revenue") == ["a", "c", "b"]  # 20, 50, 300
    assert names(client, sort="expected_revenue", order="desc") == ["b", "c", "a"]
    assert len(names(client, sort="updated_at")) == 3
    assert client.get(URL, params={"sort": "password"}).status_code == 422


@pytest.mark.spec("T3", "A2")
def test_paging(client: TestClient, acme: int, make: Factory) -> None:
    for n in range(30):
        make.deal(acme, name=f"Deal {n:02d}")
    body = client.get(URL, params={"sort": "name"}).json()
    assert (body["total"], body["page"], body["page_size"], len(body["items"])) == (30, 1, 25, 25)
    assert len(client.get(URL, params={"page": 2}).json()["items"]) == 5


@pytest.mark.spec("R3", "A4", "A7", "A17")
def test_an_archived_deal_is_gone_everywhere(client: TestClient, acme: int, make: Factory) -> None:
    gone = make.deal(acme, name="Gone")
    make.deal(acme, name="Stays")
    assert client.delete(f"{URL}/{gone}").status_code == 200
    assert client.get(f"{URL}/{gone}").status_code == 404
    assert client.get(f"{URL}/{gone}/archive-preview").status_code == 404
    assert client.delete(f"{URL}/{gone}").status_code == 404
    assert client.patch(f"{URL}/{gone}", json={"name": "x"}).status_code == 404
    assert names(client) == ["Stays"]


@pytest.mark.spec("A6", "A7", "T6", "R3")
def test_archiving_a_deal_archives_its_activities_including_stage_entries(
    client: TestClient, acme: int, make: Factory
) -> None:
    deal = make.deal(acme)
    make.activity(deal=deal)
    make.activity(deal=deal, kind="stage_change", type=None, description="Moved from New to Won")
    contact = make.contact("Jo", org=acme)
    make.activity(contact=contact)  # not the deal's
    preview = client.get(f"{URL}/{deal}/archive-preview").json()
    assert preview == {"contacts": 0, "deals": 0, "activities": 2}
    assert client.delete(f"{URL}/{deal}").json() == preview
    assert client.get(f"/api/contacts/{contact}").status_code == 200  # the contact stays
