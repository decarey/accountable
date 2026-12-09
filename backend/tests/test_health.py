import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.mark.spec("A1")
def test_health_answers_ok() -> None:
    response = TestClient(app).get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
