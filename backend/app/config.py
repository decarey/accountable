"""Settings from the environment. The only one that matters is DATABASE_URL."""

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATABASE_URL = f"sqlite:///{(REPO_ROOT / 'data' / 'accountable.db').as_posix()}"


def allowed_hosts() -> list[str]:
    """The host names the API answers to. Only this computer's own, unless ALLOWED_HOSTS says more
    (a comma-separated list, for a deployment behind a real domain)."""
    configured = os.environ.get("ALLOWED_HOSTS", "127.0.0.1,localhost")
    return [host.strip() for host in configured.split(",") if host.strip()]


def docs_enabled() -> bool:
    """The interactive API page is off unless API_DOCS=1. It loads its scripts from a public CDN,
    and a script from outside would run on the same address that serves all the data (AMB-90)."""
    return os.environ.get("API_DOCS", "") in ("1", "true", "yes")


def database_url() -> str:
    """The database to use. Tests always set their own DATABASE_URL (see AMB-32)."""
    return os.environ.get("DATABASE_URL", DEFAULT_DATABASE_URL)
