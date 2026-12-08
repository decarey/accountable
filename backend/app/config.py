"""Settings from the environment. The only one that matters is DATABASE_URL."""

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATABASE_URL = f"sqlite:///{(REPO_ROOT / 'data' / 'accountable.db').as_posix()}"


def database_url() -> str:
    """The database to use. Tests always set their own DATABASE_URL (see AMB-32)."""
    return os.environ.get("DATABASE_URL", DEFAULT_DATABASE_URL)
