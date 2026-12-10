"""Settings from the environment (RUN2).

Two ways to run (RUN1). With `AUTH_MODE=local`, set only by `npm run dev`, the seed and the tests,
the app signs in the made-up teammates itself against a local database (AU6). Anything else is the
way Render runs it: Postgres and sign-in on Supabase, and nothing falls back (RUN4).
"""

import os
from pathlib import Path
from typing import Literal

from sqlalchemy.engine import make_url

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATABASE_URL = f"sqlite:///{(REPO_ROOT / 'data' / 'accountable.db').as_posix()}"

# The three settings the shared app needs: in .env on this computer, and entered in Render.
REQUIRED_SETTINGS = ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")

AuthMode = Literal["local", "supabase"]


class SettingsProblem(Exception):
    """The app can't start with the settings it was given (RUN4)."""


def auth_mode() -> AuthMode:
    """Local only when asked for by name, so a missing setting never means local sign-in."""
    return "local" if os.environ.get("AUTH_MODE", "") == "local" else "supabase"


def supabase_url() -> str:
    return os.environ.get("SUPABASE_URL", "").strip().rstrip("/")


def publishable_key() -> str:
    return os.environ.get("SUPABASE_PUBLISHABLE_KEY", "").strip()


def allowed_hosts() -> list[str]:
    """The host names the app answers to: this computer's own, the onrender.com address Render
    gives the service, and any in ALLOWED_HOSTS (a comma-separated list)."""
    configured = os.environ.get("ALLOWED_HOSTS", "127.0.0.1,localhost")
    hosts = [host.strip() for host in configured.split(",") if host.strip()]
    render_host = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "").strip()
    if render_host and render_host not in hosts:
        hosts.append(render_host)
    return hosts


def frontend_dist() -> Path:
    """Where `npm run build` puts the frontend, which the server serves when it is there (RUN1)."""
    return REPO_ROOT / "frontend" / "dist"


def docs_enabled() -> bool:
    """The interactive API page is off unless API_DOCS=1. It loads its scripts from a public CDN,
    and a script from outside would run on the same address that serves all the data (AMB-90)."""
    return os.environ.get("API_DOCS", "") in ("1", "true", "yes")


def database_url() -> str:
    """The database to use. Supabase gives a `postgresql://` address; SQLAlchemy reaches it through
    psycopg 3. Tests always set their own DATABASE_URL (see AMB-32)."""
    url = os.environ.get("DATABASE_URL", "").strip() or DEFAULT_DATABASE_URL
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


def local_session_key_file() -> Path | None:
    """Where local sign-in keeps the secret it signs sessions with: beside the local database
    file, so it lasts across restarts (AU6). None for a database with no file."""
    parsed = make_url(database_url())
    if parsed.get_backend_name() != "sqlite" or parsed.database in (None, "", ":memory:"):
        return None
    return Path(f"{parsed.database}.session.key")


def is_postgres(url: str) -> bool:
    return make_url(url).get_backend_name() == "postgresql"


def check_settings() -> None:
    """RUN4: refuse to start, naming what is missing, rather than fall back to anything."""
    if auth_mode() == "local":
        if is_postgres(database_url()):
            raise SettingsProblem(
                "Local sign-in only runs against a local database. "
                "Unset AUTH_MODE to run against Supabase."
            )
        return
    missing = [name for name in REQUIRED_SETTINGS if not os.environ.get(name, "").strip()]
    if missing:
        raise SettingsProblem(
            "Accountable can't start without these settings: " + ", ".join(missing) + "."
        )
    if not is_postgres(database_url()):
        # A local file on Render is lost at the next deploy, and the team's work with it.
        raise SettingsProblem(
            "DATABASE_URL must be a Postgres address (postgresql://...) when signing in on "
            "Supabase. Set AUTH_MODE=local to run against a local database."
        )
