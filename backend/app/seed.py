"""The reset command: `npm run seed` (RS1).

Resets the local SQLite database only: pointed at Postgres it refuses and changes nothing, so it can
never clear the shared data. Shows what it is about to delete, waits for a yes, saves a timestamped
backup beside the database, then recreates the tables, the Sample data user, the made-up teammates
and the sample data. `--yes` skips the question (tests and scripts). `--large` adds about 5,000
organizations, contacts and deals (SD2).
"""

import argparse
import sqlite3
import sys
import warnings
from collections.abc import Callable
from datetime import datetime
from pathlib import Path

from sqlalchemy import Engine, MetaData, inspect, text
from sqlalchemy.engine import make_url

from app.config import database_url
from app.context import sample_data_context
from app.db.bootstrap import ensure_default_user, migrate
from app.db.engine import dispose_engines, get_engine, restrict_to_owner
from app.db.tables import metadata
from app.sample_data import insert_sample_data
from app.services.users import ensure_local_teammates

COUNT_ORDER = [
    "organizations",
    "contacts",
    "deals",
    "activities",
    "deal_stage_history",
    "settings",
    "users",
]


def database_file(url: str) -> Path | None:
    """The SQLite file behind a URL, or None for any other database."""
    parsed = make_url(url)
    if parsed.get_backend_name() == "sqlite" and parsed.database not in (None, "", ":memory:"):
        return Path(parsed.database)
    return None


def count_rows(engine: Engine) -> dict[str, int]:
    """Rows per table, for the tables that exist. Archived rows count: they are in the file."""
    existing = set(inspect(engine).get_table_names())
    counts: dict[str, int] = {}
    with engine.connect() as connection:
        for name in COUNT_ORDER:
            if name in existing:
                counts[name] = connection.execute(
                    text(f'SELECT COUNT(*) FROM "{name}"')
                ).scalar_one()
    return counts


def backup_sqlite(path: Path, now: datetime) -> Path:
    """Copy the database to `<name>.backup-YYYYMMDD-HHMMSS` beside it, without colons (RS1)."""
    stamp = now.strftime("%Y%m%d-%H%M%S")
    target = path.with_name(f"{path.name}.backup-{stamp}")
    counter = 2
    while target.exists():
        target = path.with_name(f"{path.name}.backup-{stamp}-{counter}")
        counter += 1
    restrict_to_owner(target)  # private before anything is written to it (AMB-87)
    source = sqlite3.connect(path)
    destination = sqlite3.connect(target)
    try:
        source.backup(destination)
    finally:
        destination.close()
        source.close()
    return target


def drop_everything(engine: Engine) -> None:
    """Drop every table, including Alembic's own, so migrations start from nothing (AMB-34)."""
    reflected = MetaData()
    with warnings.catch_warnings():
        # Expected: SQLAlchemy cannot reflect the two expression-based unique indexes. They go
        # with their tables when those are dropped, so nothing is lost.
        warnings.filterwarnings("ignore", message="Skipped unsupported reflection")
        reflected.reflect(bind=engine)
    reflected.drop_all(bind=engine)


def run(
    argv: list[str],
    *,
    input_fn: Callable[[str], str] = input,
    out: Callable[[str], None] = print,
    now: datetime | None = None,
) -> int:
    parser = argparse.ArgumentParser(prog="npm run seed", description=__doc__)
    parser.add_argument("--yes", action="store_true", help="skip the question")
    parser.add_argument("--large", action="store_true", help="add about 5,000 of each main record")
    args = parser.parse_args(argv)

    url = database_url()
    path = database_file(url)
    if path is None:
        out("npm run seed only resets the local database, so nothing changed.")
        return 1
    engine = get_engine(url)
    counts = count_rows(engine)
    has_data = bool(counts) and path.exists()

    if has_data:
        out(f"This will delete everything in the database at {path}:")
        for name, count in counts.items():
            out(f"  {name}: {count}")
        if not args.yes:
            try:
                answer = input_fn("Delete all of this and restore the sample data? [y/N] ")
            except EOFError:
                answer = ""
            if answer.strip().lower() not in ("y", "yes"):
                out("Nothing changed.")
                return 0
        saved = backup_sqlite(path, now or datetime.now())
        out(f"Saved a backup copy to {saved}")
    else:
        out("There is no existing data to back up.")

    drop_everything(engine)
    dispose_engines()
    engine = get_engine(url)
    migrate(engine)
    ctx = sample_data_context()
    with engine.begin() as connection:
        ensure_default_user(connection, ctx)
        ensure_local_teammates(connection)
        added = insert_sample_data(connection, ctx, large=args.large)

    out("Restored the sample data:")
    for name in COUNT_ORDER:
        if name in added:
            out(f"  {name}: {added[name]}")
    return 0


if __name__ == "__main__":
    # metadata is imported so a stale install fails here rather than half way through a reset.
    assert metadata.tables
    sys.exit(run(sys.argv[1:]))
