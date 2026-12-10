"""Running the way Render does: the settings, no silent fallback, and one server for the built
frontend and the API (RUN1, RUN2, RUN4, A17)."""

import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import REPO_ROOT, REQUIRED_SETTINGS, SettingsProblem, check_settings, database_url
from app.main import app
from tests.conftest import SupabaseKeys

PAGE = "<!doctype html><title>Accountable</title><div id=root></div>"


@pytest.mark.spec("RUN4")
@pytest.mark.parametrize("missing", REQUIRED_SETTINGS)
def test_the_start_refuses_and_names_a_missing_setting(
    supabase_keys: SupabaseKeys, monkeypatch: pytest.MonkeyPatch, missing: str
) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://someone@db.example/postgres")
    monkeypatch.setenv(missing, " ")
    with pytest.raises(SettingsProblem, match=f"without these settings: {missing}\\.$"):
        check_settings()


@pytest.mark.spec("RUN4")
def test_with_no_settings_at_all_it_names_all_three_and_never_starts(
    monkeypatch: pytest.MonkeyPatch, test_database_url: str
) -> None:
    monkeypatch.delenv("AUTH_MODE")
    monkeypatch.delenv("DATABASE_URL")
    with pytest.raises(SettingsProblem) as refused:
        check_settings()
    assert str(refused.value) == (
        "Accountable can't start without these settings: "
        "DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY."
    )
    # The server's start-up refuses too. The test database is set, so nothing else could be used.
    monkeypatch.setenv("DATABASE_URL", test_database_url)
    with pytest.raises(SettingsProblem, match="SUPABASE_URL"), TestClient(app):
        pass


@pytest.mark.spec("RUN1", "RUN4")
def test_signing_in_on_supabase_refuses_a_local_database_file(
    supabase_keys: SupabaseKeys, monkeypatch: pytest.MonkeyPatch, test_database_url: str
) -> None:
    monkeypatch.setenv("DATABASE_URL", test_database_url)
    with pytest.raises(SettingsProblem, match="DATABASE_URL must be a Postgres address"):
        check_settings()
    # The server's start refuses before it migrates anything into the file.
    with pytest.raises(SettingsProblem, match="Postgres"), TestClient(app):
        pass
    assert not Path(test_database_url.removeprefix("sqlite:///")).exists()


@pytest.mark.spec("RUN4", "AU6")
def test_local_sign_in_refuses_a_postgres_database(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://someone@db.example/postgres")
    with pytest.raises(SettingsProblem, match="Local sign-in only runs against a local database"):
        check_settings()


@pytest.mark.spec("RUN1", "RUN2")
@pytest.mark.parametrize("scheme", ["postgresql", "postgres"])
def test_a_supabase_address_is_reached_through_psycopg(
    monkeypatch: pytest.MonkeyPatch, scheme: str
) -> None:
    monkeypatch.setenv("DATABASE_URL", f"{scheme}://user:pw@pooler.supabase.com:5432/postgres")
    assert database_url() == "postgresql+psycopg://user:pw@pooler.supabase.com:5432/postgres"


@pytest.mark.spec("RUN2")
def test_the_example_settings_name_the_three_and_hold_no_values() -> None:
    lines = (REPO_ROOT / ".env.example").read_text().splitlines()
    settings = [line for line in lines if line.strip() and not line.startswith("#")]
    assert settings == [f"{name}=" for name in REQUIRED_SETTINGS]


@pytest.mark.spec("RUN1", "A17")
def test_the_built_frontend_is_served_for_every_page_with_its_own_policy(
    client: TestClient, no_built_frontend: Path, supabase_keys: SupabaseKeys
) -> None:
    (no_built_frontend / "assets").mkdir(parents=True)
    (no_built_frontend / "index.html").write_text(PAGE)
    (no_built_frontend / "assets" / "app-3f2a1b.js").write_text("console.log(1)")
    (no_built_frontend / "theme-boot.js").write_text("//")

    page = client.get("/deals/7")
    assert page.status_code == 200 and page.text == PAGE
    assert page.headers["content-type"].startswith("text/html")
    assert page.headers["cache-control"] == "no-store"
    policy = page.headers["content-security-policy"]
    assert "script-src 'self';" in policy and "'unsafe-inline'" not in policy.split("style-src")[0]
    assert re.search(r"connect-src 'self' https://test-project\.supabase\.co;", policy)
    assert "frame-ancestors 'none'" in policy
    assert page.headers["x-frame-options"] == "DENY"

    script = client.get("/assets/app-3f2a1b.js")
    assert script.text == "console.log(1)"
    assert script.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert client.get("/theme-boot.js").headers["cache-control"] == "no-store"

    assert client.get("/").text == PAGE


@pytest.mark.spec("A17")
def test_unknown_api_paths_stay_json_404s_and_files_outside_the_build_stay_hidden(
    client: TestClient, no_built_frontend: Path
) -> None:
    no_built_frontend.mkdir()
    (no_built_frontend / "index.html").write_text(PAGE)
    missing = client.get("/api/nope")
    assert missing.status_code == 404 and missing.json()["error"]["code"] == "not_found"
    assert (
        missing.headers["content-security-policy"] == "default-src 'none'; frame-ancestors 'none'"
    )
    assert client.post("/deals/7").status_code in (404, 405)
    # A path that climbs out of the build folder gets the page, never the file.
    assert client.get("/..%2F..%2Fpyproject.toml").text == PAGE


@pytest.mark.spec("A17", "RUN1")
def test_without_a_build_an_unknown_page_is_a_json_404(client: TestClient) -> None:
    response = client.get("/deals/7")
    assert response.status_code == 404 and response.json()["error"]["code"] == "not_found"


@pytest.mark.spec("A1", "RUN3")
def test_the_health_check_answers_under_any_host_and_nothing_else_does(client: TestClient) -> None:
    health = client.get("/api/health", headers={"host": "10.0.3.7:10000"})
    assert health.json() == {"status": "ok"}
    refused = client.get("/api/organizations", headers={"host": "10.0.3.7:10000"})
    assert refused.status_code == 400


@pytest.mark.spec("A17", "RUN3")
def test_the_service_answers_at_the_address_render_gives_it(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.config import allowed_hosts

    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", "accountable.onrender.com")
    assert allowed_hosts() == ["127.0.0.1", "localhost", "testserver", "accountable.onrender.com"]


@pytest.mark.spec("RUN5", "RUN1")
def test_the_tests_run_locally_whatever_this_computers_settings_say() -> None:
    """conftest.py sets local mode and takes the Supabase settings away before the app is
    imported, so a settings file on this computer never reaches a test."""
    import os

    assert os.environ["AUTH_MODE"] == "local"
    assert "SUPABASE_URL" not in os.environ and "SUPABASE_PUBLISHABLE_KEY" not in os.environ
    assert database_url().startswith("sqlite:///")


@pytest.mark.spec("RUN5", "RUN1")
def test_dev_seed_and_the_end_to_end_run_drop_the_supabase_settings() -> None:
    dev = (REPO_ROOT / "scripts" / "dev.mjs").read_text()
    seed = (REPO_ROOT / "scripts" / "seed.mjs").read_text()
    e2e = (REPO_ROOT / "e2e" / "playwright.config.ts").read_text()
    assert "AUTH_MODE: 'local'" in dev and "SUPABASE_PUBLISHABLE_KEY" in dev
    assert "delete env.SUPABASE_URL" in seed and "delete env.SUPABASE_PUBLISHABLE_KEY" in seed
    assert "AUTH_MODE: 'local'" in e2e and "SUPABASE_URL: ''" in e2e
