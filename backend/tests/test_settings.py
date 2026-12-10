"""Each person's own settings: dismissing the welcome banner hides it for that person only (D1,
A16, DB2)."""

import pytest
from fastapi.testclient import TestClient

from tests.factories import signed_in


@pytest.mark.spec("D1", "A16", "DB2")
def test_dismissing_the_banner_hides_it_for_that_person_only(
    anonymous_client: TestClient,
) -> None:
    sam = signed_in(anonymous_client, "sam@example.com")
    jo = signed_in(anonymous_client, "jo@example.com")
    api = anonymous_client
    assert api.get("/api/settings", headers=sam).json() == {"welcome_dismissed": False}

    dismissed = api.patch("/api/settings", json={"welcome_dismissed": True}, headers=jo)
    assert dismissed.json() == {"welcome_dismissed": True}
    assert api.get("/api/settings", headers=jo).json() == {"welcome_dismissed": True}
    assert api.get("/api/settings", headers=sam).json() == {"welcome_dismissed": False}

    api.patch("/api/settings", json={"welcome_dismissed": False}, headers=jo)
    assert api.get("/api/settings", headers=jo).json() == {"welcome_dismissed": False}
