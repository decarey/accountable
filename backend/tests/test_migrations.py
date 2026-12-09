import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from sqlalchemy import Engine, inspect, select, text

from app.db.bootstrap import ALEMBIC_INI, is_new, migrate
from app.db.engine import get_engine
from app.db.tables import metadata, users


def alembic_config() -> Config:
    config = Config(str(ALEMBIC_INI))
    config.set_main_option("script_location", str(ALEMBIC_INI.parent / "migrations"))
    return config


@pytest.fixture
def migrated(test_database_url: str) -> Engine:
    engine = get_engine(test_database_url)
    assert is_new(engine)
    migrate(engine)
    return engine


@pytest.mark.spec("DB1", "DB2", "DB3", "DB4")
def test_migrations_build_a_schema_with_no_drift_from_the_table_definitions(
    migrated: Engine,
) -> None:
    assert not is_new(migrated)
    with migrated.connect() as connection:
        differences = compare_metadata(MigrationContext.configure(connection), metadata)
    assert differences == [], "run `alembic revision --autogenerate` and review the result"
    assert set(inspect(migrated).get_table_names()) == {
        *(table.name for table in metadata.sorted_tables),
        "alembic_version",
    }


@pytest.mark.spec("DB1", "R7")
def test_the_migration_creates_the_default_user(migrated: Engine) -> None:
    with migrated.connect() as connection:
        user = connection.execute(select(users)).one()
    assert (user.id, user.name, user.owner_id) == (1, "You", None)


@pytest.mark.spec("DB1", "DB4")
def test_the_migration_creates_the_duplicate_rule_indexes(migrated: Engine) -> None:
    # Autogenerate cannot see these, so the migration adds them by hand. Check they exist.
    with migrated.connect() as connection:
        sql = dict(
            connection.execute(
                text("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL")
            ).all()
        )
    for name, expression in (
        ("ux_organizations_name_active", "lower(name)"),
        ("ux_contacts_email_active", "lower(email)"),
    ):
        assert (
            "UNIQUE" in sql[name] and expression in sql[name] and "archived_at IS NULL" in sql[name]
        )


def test_running_the_migrations_twice_is_harmless(migrated: Engine) -> None:
    migrate(migrated)
    with migrated.connect() as connection:
        assert connection.execute(select(users.c.id)).all() == [(1,)]


def test_the_migration_can_be_undone(migrated: Engine) -> None:
    config = alembic_config()
    with migrated.begin() as connection:
        config.attributes["connection"] = connection
        command.downgrade(config, "base")
    assert inspect(migrated).get_table_names() == ["alembic_version"]
