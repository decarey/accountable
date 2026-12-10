"""The engine, and the one transaction per request (PLAN 1.0).

`DATABASE_URL` picks the database. SQLite gets foreign keys switched on. Services never commit:
the connection from `get_connection` commits when the request ends cleanly and rolls back on
any error.
"""

import os
from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.engine import Connection, make_url

from app.config import database_url
from app.db.text import register_sqlite_functions

_engines: dict[str, Engine] = {}


def get_engine(url: str | None = None) -> Engine:
    """One engine per URL, created on first use. Tests set DATABASE_URL to their own file."""
    url = url or database_url()
    if url not in _engines:
        _engines[url] = _create_engine(url)
    return _engines[url]


def restrict_to_owner(path: Path, *, directory: bool = False) -> None:
    """Make a file (or a folder) readable by its owner only (AMB-87). The database and its backups
    hold every customer record, so other accounts on the computer must not read them. A file is
    created private before anything is written to it. Does nothing where there are no Unix
    permissions."""
    if os.name != "posix":
        return
    if directory:
        path.chmod(0o700)
    elif path.exists():
        path.chmod(0o600)
    else:
        os.close(os.open(path, os.O_CREAT | os.O_WRONLY, 0o600))


def _create_engine(url: str) -> Engine:
    parsed = make_url(url)
    if parsed.get_backend_name() == "sqlite" and parsed.database not in (None, "", ":memory:"):
        file = Path(parsed.database)
        made_folder = not file.parent.exists()
        file.parent.mkdir(parents=True, exist_ok=True)
        if made_folder:  # only a folder this made, never one that was already there
            restrict_to_owner(file.parent, directory=True)
        restrict_to_owner(file)
        for backup in file.parent.glob(f"{file.name}.backup-*"):  # copies made before this rule
            restrict_to_owner(backup)
    if parsed.get_backend_name() == "postgresql":
        # Supabase's free session pooler allows few clients, and a service that has slept leaves
        # stale connections behind, so keep the pool small and test a connection before use.
        engine = create_engine(url, pool_size=5, max_overflow=2, pool_pre_ping=True)
    else:
        engine = create_engine(url)
    if parsed.get_backend_name() == "sqlite":

        @event.listens_for(engine, "connect")
        def _on_connect(dbapi_connection, _record) -> None:  # pyright: ignore[reportUnusedFunction]
            register_sqlite_functions(dbapi_connection)
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return engine


def dispose_engines() -> None:
    """Close every pooled connection. Used before a reset replaces the database file."""
    for engine in _engines.values():
        engine.dispose()
    _engines.clear()


def get_connection() -> Iterator[Connection]:
    """A connection inside one transaction: commit at the end, roll back on any error."""
    with get_engine().begin() as connection:
        yield connection
