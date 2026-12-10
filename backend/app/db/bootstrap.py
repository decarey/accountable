"""Setting a database up: run the migrations, and fill a brand-new one with the sample data.

Used by the backend on startup (AMB-33) and by the reset command (AMB-34).
"""

from collections.abc import Callable
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, inspect, select, text
from sqlalchemy.engine import Connection

from app.config import database_url
from app.context import SAMPLE_DATA_USER_ID, SAMPLE_DATA_USER_NAME, RequestContext
from app.db.engine import get_engine
from app.db.tables import metadata, users

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "alembic.ini"


def alembic_config() -> Config:
    config = Config(str(ALEMBIC_INI))
    config.set_main_option("script_location", str(ALEMBIC_INI.parent / "migrations"))
    config.set_main_option("sqlalchemy.url", database_url().replace("%", "%%"))
    return config


def run_alembic(engine: Engine, step: Callable[[Config], None]) -> None:
    """Run a migration step in one transaction. On SQLite, batch mode changes a table by copying it
    and dropping the old one, which foreign keys refuse while other rows point at it. So they are
    off while it runs, checked before it commits, and back on before the connection is reused."""
    config = alembic_config()
    with engine.connect() as connection:
        sqlite = connection.dialect.name == "sqlite"
        if sqlite:
            connection.exec_driver_sql("PRAGMA foreign_keys=OFF")
            connection.commit()  # a pragma only takes effect outside a transaction
        try:
            with connection.begin():
                config.attributes["connection"] = connection
                step(config)
                if sqlite and connection.exec_driver_sql("PRAGMA foreign_key_check").first():
                    raise RuntimeError("A migration left a record pointing at nothing.")
        finally:
            if sqlite:
                connection.exec_driver_sql("PRAGMA foreign_keys=ON")
                connection.commit()


def migrate(engine: Engine | None = None) -> None:
    """Bring the database up to the latest migration. Safe to run on every start."""
    run_alembic(engine or get_engine(), lambda config: command.upgrade(config, "head"))


def is_new(engine: Engine | None = None) -> bool:
    """A database with no migration history has never been set up."""
    engine = engine or get_engine()
    return "alembic_version" not in inspect(engine).get_table_names()


def ensure_default_user(connection: Connection, ctx: RequestContext) -> None:
    """Insert user 1, "Sample data" (DB5), if it is missing. The migrations do this too; tests that
    build the schema without migrations call it directly."""
    exists = connection.execute(select(users.c.id).where(users.c.id == SAMPLE_DATA_USER_ID)).first()
    if exists is None:
        connection.execute(
            users.insert().values(
                id=SAMPLE_DATA_USER_ID,
                name=SAMPLE_DATA_USER_NAME,
                created_at=ctx.now,
                updated_at=ctx.now,
                owner_id=None,
                archived_at=None,
            )
        )


def move_sequences_past_ids(connection: Connection) -> None:
    """The sample data sets its ids itself, which Postgres's id sequences don't see. Move each one
    past the largest id, so the next new record doesn't collide with one already there. SQLite
    needs nothing: it always takes the next id after the largest."""
    if connection.dialect.name != "postgresql":
        return
    for table in metadata.sorted_tables:
        if "id" in table.c:
            connection.execute(
                text(
                    f"SELECT setval(pg_get_serial_sequence('{table.name}', 'id'), "
                    f"COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM {table.name}"
                )
            )


def ensure_database() -> bool:
    """Migrate, and load the sample data if the database was new, on Supabase as well. Returns
    True if it was new."""
    from app.context import sample_data_context
    from app.sample_data import insert_sample_data

    engine = get_engine()
    was_new = is_new(engine)
    migrate(engine)
    if was_new:
        ctx = sample_data_context()
        with engine.begin() as connection:
            ensure_default_user(connection, ctx)
            insert_sample_data(connection, ctx)
            move_sequences_past_ids(connection)
    return was_new
