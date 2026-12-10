"""Intent criterion 2: a change is still there after a restart, and a restart never brings the
sample data back (AMB-33). A restart here is the backend's own startup, run again on the same
file."""

from collections.abc import Generator
from contextlib import contextmanager

import pytest
from fastapi.testclient import TestClient

from app.db.engine import dispose_engines
from app.main import app
from tests.factories import signed_in


@contextmanager
def start() -> Generator[TestClient]:
    """The backend's start-up (settings check, migrations, sample data, teammates), then Sam
    signed in."""
    with TestClient(app) as client:
        client.headers.update(signed_in(client))
        yield client


def listing(client: TestClient, path: str) -> dict:
    return client.get(f"/api/{path}", params={"page_size": 100}).json()


@pytest.mark.spec("D1", "SD1", "R3")
def test_changes_survive_a_restart_and_sample_data_is_not_loaded_again() -> None:
    with start() as first:  # the first start migrates a new file and loads the sample data
        assert listing(first, "organizations")["total"] == 25
        added = first.post("/api/organizations", json={"name": "Survivor Ltd"}).json()
        contact = first.post(
            "/api/contacts", json={"name": "Sam Stays", "organization_id": added["id"]}
        ).json()
        first.post(
            "/api/activities",
            json={"contact_id": contact["id"], "type": "note", "description": "Still here"},
        )
        victim = listing(first, "deals")["items"][0]
        assert first.delete(f"/api/deals/{victim['id']}").status_code == 200
        first.patch("/api/settings", json={"welcome_dismissed": True})
    dispose_engines()  # the backend is stopped

    with start() as second:  # started again on the same file
        assert listing(second, "organizations")["total"] == 26
        assert [o["name"] for o in listing(second, "organizations")["items"]].count(
            "Survivor Ltd"
        ) == 1
        assert second.get(f"/api/contacts/{contact['id']}").json()["name"] == "Sam Stays"
        timeline = second.get(f"/api/contacts/{contact['id']}/activities").json()
        assert [e["description"] for e in timeline] == ["Still here"]
        # The archived deal is still hidden, and the sample deals did not come back.
        assert second.get(f"/api/deals/{victim['id']}").status_code == 404
        assert listing(second, "deals")["total"] == 44
        assert second.get("/api/settings").json() == {"welcome_dismissed": True}
