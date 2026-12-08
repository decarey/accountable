"""The engine, and the one transaction per request (PLAN 1.0).

`DATABASE_URL` picks the database. SQLite gets foreign keys switched on. Services never commit:
the connection from `get_connection` commits when the request ends cleanly and rolls back on
any error.
"""

from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.engine import Connection, make_url

from app.config import database_url

_engines: dict[str, Engine] = {}


def get_engine(url: str | None = None) -> Engine:
    """One engine per URL, created on first use. Tests set DATABASE_URL to their own file."""
    url = url or database_url()
    if url not in _engines:
        _engines[url] = _create_engine(url)
    return _engines[url]


def _create_engine(url: str) -> Engine:
    parsed = make_url(url)
    if parsed.get_backend_name() == "sqlite" and parsed.database not in (None, "", ":memory:"):
        Path(parsed.database).parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(url)
    if parsed.get_backend_name() == "sqlite":

        @event.listens_for(engine, "connect")
        def _foreign_keys_on(dbapi_connection, _record) -> None:  # pyright: ignore[reportUnusedFunction]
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
