import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field

from app.errors import Duplicate, Invalid, NotFound
from app.main import app, register_error_handlers


class NewThing(BaseModel):
    name: str = Field(min_length=1)
    value: int = Field(ge=0)


@pytest.fixture
def probe() -> TestClient:
    """A tiny app with the same error handlers as the real one, and routes that raise each error."""
    small = FastAPI()
    register_error_handlers(small)

    @small.get("/missing")
    def missing() -> None:
        raise NotFound("organization")

    @small.get("/duplicate")
    def duplicate() -> None:
        raise Duplicate("An organization with this name already exists: Acme Ltd.", existing_id=7)

    @small.get("/invalid")
    def invalid() -> None:
        raise Invalid({"name": "Add a name.", "value": "A value can't be negative."})

    @small.post("/things")
    def create(thing: NewThing) -> NewThing:
        return thing

    return TestClient(small)


@pytest.mark.spec("A17")
def test_not_found_is_a_404_in_the_error_shape(probe: TestClient) -> None:
    response = probe.get("/missing")
    assert response.status_code == 404
    assert response.json() == {
        "error": {"code": "not_found", "message": "We can't find that organization.", "fields": {}}
    }


@pytest.mark.spec("A17", "F-GEN2")
def test_a_duplicate_is_a_409_with_the_existing_id(probe: TestClient) -> None:
    response = probe.get("/duplicate")
    assert response.status_code == 409
    assert response.json() == {
        "error": {
            "code": "duplicate",
            "message": "An organization with this name already exists: Acme Ltd.",
            "fields": {},
            "existing_id": 7,
        }
    }


@pytest.mark.spec("A17")
def test_invalid_is_a_422_with_a_message_per_field(probe: TestClient) -> None:
    response = probe.get("/invalid")
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["fields"] == {"name": "Add a name.", "value": "A value can't be negative."}


@pytest.mark.spec("A17")
def test_a_request_the_framework_rejects_gets_the_same_shape(probe: TestClient) -> None:
    response = probe.post("/things", json={"name": "", "value": -1})
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert set(error["fields"]) == {"name", "value"}
    assert all(isinstance(message, str) and message for message in error["fields"].values())


@pytest.mark.spec("A17")
def test_an_unknown_api_path_is_a_404_in_the_error_shape(client: TestClient) -> None:
    response = client.get("/api/nothing-here")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
    assert app.exception_handlers  # the real app has the handlers too
