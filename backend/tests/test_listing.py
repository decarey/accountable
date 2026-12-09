"""Search, sort and paging, proved through organizations (the shared helper serves every list)."""

import pytest
from fastapi.testclient import TestClient

from tests.factories import Factory

URL = "/api/organizations"


def names(client: TestClient, **params: str | int) -> list[str]:
    response = client.get(URL, params=params)
    assert response.status_code == 200, response.text
    return [item["name"] for item in response.json()["items"]]


@pytest.fixture
def sample(make: Factory) -> Factory:
    make.org("Brightwave Software", industry="Software", website="https://www.brightwave.example")
    make.org("Harborview Clinics", industry="Healthcare", website="https://harbor.example")
    make.org("atlas Engineering", industry="Manufacturing", notes="Brightwave is a customer")
    make.org("Zephyr Foods", industry=None, website=None)
    return make


@pytest.mark.spec("T1", "A2")
def test_search_is_case_insensitive_and_matches_name_industry_and_website(
    client: TestClient, sample: Factory
) -> None:
    assert names(client, q="BRIGHTWAVE") == ["Brightwave Software"]  # name and website, not notes
    assert names(client, q="health") == ["Harborview Clinics"]  # industry
    assert names(client, q="harbor.example") == ["Harborview Clinics"]  # website
    assert names(client, q="ATLAS") == ["atlas Engineering"]
    assert names(client, q="  atlas  ") == ["atlas Engineering"]  # trimmed
    assert names(client, q="nothing like this") == []
    assert names(client, q="a", page_size=100) != []


@pytest.mark.spec("T1")
def test_search_text_is_taken_literally_not_as_a_pattern(client: TestClient, make: Factory) -> None:
    make.org("100% Pure Water")
    make.org("Plain Ltd")
    make.org("under_score Ltd")
    assert names(client, q="100%") == ["100% Pure Water"]
    assert names(client, q="%") == ["100% Pure Water"]
    assert names(client, q="_") == ["under_score Ltd"]


@pytest.mark.spec("T2", "A2")
def test_the_default_order_is_name_ascending_ignoring_nothing_else(
    client: TestClient, sample: Factory
) -> None:
    # Ascending ignoring case: "atlas" sits among the A names, not after the capitals (AMB-84).
    result = names(client)
    assert result == [
        "atlas Engineering",
        "Brightwave Software",
        "Harborview Clinics",
        "Zephyr Foods",
    ]
    assert result == sorted(result, key=str.lower)


@pytest.mark.spec("T2", "A2")
@pytest.mark.parametrize("column", ["name", "industry", "website", "updated_at"])
def test_every_text_column_sorts_both_ways(
    client: TestClient, sample: Factory, column: str
) -> None:
    ascending = client.get(URL, params={"sort": column, "order": "asc"}).json()["items"]
    descending = client.get(URL, params={"sort": column, "order": "desc"}).json()["items"]
    assert len(ascending) == len(descending) == 4
    if column in ("name", "industry", "website"):
        key = {"name": "name", "industry": "industry", "website": "website"}[column]
        present = [row[key] for row in ascending if row[key] is not None]
        assert present == sorted(present, key=str.lower)
        present_desc = [row[key] for row in descending if row[key] is not None]
        assert present_desc == sorted(present_desc, key=str.lower, reverse=True)


@pytest.mark.spec("T2")
def test_empty_values_come_last_in_both_directions(client: TestClient, sample: Factory) -> None:
    # Zephyr Foods has no industry and no website.
    assert names(client, sort="industry", order="asc")[-1] == "Zephyr Foods"
    assert names(client, sort="industry", order="desc")[-1] == "Zephyr Foods"
    assert names(client, sort="website", order="asc")[-1] in ("Zephyr Foods", "atlas Engineering")


@pytest.mark.spec("T2", "TC1")
def test_the_count_columns_sort(client: TestClient, make: Factory) -> None:
    few = make.org("Few")
    many = make.org("Many")
    none = make.org("None")
    make.contact("a", org=few)
    for n in range(3):
        make.contact(f"b{n}", org=many)
    make.deal(many)
    make.deal(many)
    make.deal(few)
    assert names(client, sort="contacts", order="desc") == ["Many", "Few", "None"]
    assert names(client, sort="contacts", order="asc") == ["None", "Few", "Many"]
    assert names(client, sort="open_deals", order="desc") == ["Many", "Few", "None"]
    assert none  # created last, no links


@pytest.mark.spec("T2")
def test_ties_break_on_id_so_paging_is_stable(client: TestClient, make: Factory) -> None:
    for n in range(6):
        make.org(f"Org {n}", industry="Same")
    first = [item["id"] for item in client.get(URL, params={"sort": "industry"}).json()["items"]]
    assert first == sorted(first)
    pages = [
        client.get(URL, params={"sort": "industry", "page": p, "page_size": 2}).json()["items"]
        for p in (1, 2, 3)
    ]
    assert [item["id"] for page in pages for item in page] == first


@pytest.mark.spec("T2", "A2", "A17")
def test_an_unknown_sort_column_or_order_is_refused(client: TestClient) -> None:
    bad_sort = client.get(URL, params={"sort": "password"})
    assert bad_sort.status_code == 422
    assert "sort" in bad_sort.json()["error"]["fields"]
    bad_order = client.get(URL, params={"order": "sideways"})
    assert bad_order.status_code == 422
    assert "order" in bad_order.json()["error"]["fields"]


@pytest.mark.spec("T3", "A2")
def test_paging_returns_the_right_slice_and_the_total(client: TestClient, make: Factory) -> None:
    for n in range(60):
        make.org(f"Org {n:02d}")
    first = client.get(URL, params={"page": 1}).json()
    assert (first["total"], first["page"], first["page_size"]) == (60, 1, 25)
    assert [i["name"] for i in first["items"]] == [f"Org {n:02d}" for n in range(25)]
    third = client.get(URL, params={"page": 3}).json()
    assert [i["name"] for i in third["items"]] == [f"Org {n:02d}" for n in range(50, 60)]
    assert third["total"] == 60
    custom = client.get(URL, params={"page": 2, "page_size": 10}).json()
    assert [i["name"] for i in custom["items"]] == [f"Org {n:02d}" for n in range(10, 20)]


@pytest.mark.spec("T3", "A2")
def test_a_page_past_the_end_is_empty_but_still_reports_the_total(
    client: TestClient, sample: Factory
) -> None:
    body = client.get(URL, params={"page": 9}).json()
    assert body["items"] == [] and body["total"] == 4 and body["page"] == 9


@pytest.mark.spec("T3", "T1", "A2")
def test_the_total_counts_matches_across_every_page(client: TestClient, make: Factory) -> None:
    for n in range(30):
        make.org(f"Match {n:02d}")
    make.org("Other")
    body = client.get(URL, params={"q": "match", "page_size": 10}).json()
    assert body["total"] == 30 and len(body["items"]) == 10


@pytest.mark.spec("T3", "A2", "A17")
@pytest.mark.parametrize(
    "params",
    [{"page": 0}, {"page": -1}, {"page_size": 0}, {"page_size": 101}],
)
def test_bad_paging_is_refused(client: TestClient, params: dict[str, int]) -> None:
    response = client.get(URL, params=params)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
