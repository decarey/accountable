"""Setting a database up: run the migrations, and fill a brand-new one with the sample data.

Used by the backend on startup (AMB-33) and by the reset command (AMB-34).
"""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, inspect, select

from app.config import database_url
from app.context import DEFAULT_USER_ID, DEFAULT_USER_NAME, RequestContext
from app.db.engine import get_engine
from app.db.tables import users

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "alembic.ini"


def migrate(engine: Engine | None = None) -> None:
    """Bring the database up to the latest migration. Safe to run on every start."""
    engine = engine or get_engine()
    config = Config(str(ALEMBIC_INI))
    config.set_main_option("script_location", str(ALEMBIC_INI.parent / "migrations"))
    config.set_main_option("sqlalchemy.url", database_url().replace("%", "%%"))
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "head")


def is_new(engine: Engine | None = None) -> bool:
    """A database with no migration history has never been set up."""
    engine = engine or get_engine()
    return "alembic_version" not in inspect(engine).get_table_names()


def ensure_default_user(connection, ctx: RequestContext) -> None:
    """Insert the default user if it is missing. The migration does this too; tests that build the
    schema without migrations call it directly."""
    exists = connection.execute(select(users.c.id).where(users.c.id == DEFAULT_USER_ID)).first()
    if exists is None:
        connection.execute(
            users.insert().values(
                id=DEFAULT_USER_ID,
                name=DEFAULT_USER_NAME,
                created_at=ctx.now,
                updated_at=ctx.now,
                owner_id=None,
                archived_at=None,
            )
        )


def ensure_database() -> bool:
    """Migrate, and load the sample data if the database was new. Returns True if it was new."""
    from app.context import default_context
    from app.sample_data import insert_sample_data

    engine = get_engine()
    was_new = is_new(engine)
    migrate(engine)
    if was_new:
        ctx = default_context()
        with engine.begin() as connection:
            ensure_default_user(connection, ctx)
            insert_sample_data(connection, ctx)
    return was_new
