"""users who sign in, and who last changed each record

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-10 09:00:00.000000

Users gain the id their sign-in gives them and an email (DB5), and user 1 becomes "Sample data".
Organizations, contacts, deals and activities gain `updated_by_id` (R7), filled from who added
them. Settings become each person's own (DB2), so the one shared welcome row is dropped and the
banner shows again for everyone.

On Postgres only: row-level security is turned on for every table (DB6), the duplicate indexes fold
case the way the services do (R10), and every id sequence moves past the largest id, since 0001
and the sample data insert their ids by hand.
"""

import warnings
from collections.abc import Generator, Sequence
from contextlib import contextmanager

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

RECORDS = ("organizations", "contacts", "deals", "activities")
TABLES_WITH_IDS = ("users", *RECORDS, "deal_stage_history")
EVERY_TABLE = (*TABLES_WITH_IDS, "settings", "alembic_version")

# The duplicate rules' indexes. On Postgres they fold case in every alphabet whatever the
# database's own locale (R10), as `fold()` in app/db/text.py does.
_ICU_INDEXES = (
    ("ux_organizations_name_active", "organizations", "name", "archived_at IS NULL"),
    (
        "ux_contacts_email_active",
        "contacts",
        "email",
        "archived_at IS NULL AND email IS NOT NULL",
    ),
)


def _is_postgres() -> bool:
    return op.get_context().dialect.name == "postgresql"


@contextmanager
def _expected_reflection_warning() -> Generator[None]:
    """SQLAlchemy warns that it can't reflect the expression indexes, which are put back below."""
    with warnings.catch_warnings():
        warnings.filterwarnings("ignore", message="Skipped unsupported reflection")
        yield


def _restore_duplicate_indexes() -> None:
    """On SQLite, batch mode copies a table, and the copy loses indexes on an expression, which
    can't be reflected. Put the duplicate rules' indexes back as 0001 made them."""
    if _is_postgres():
        return
    for name, table, column, where in _ICU_INDEXES:
        op.execute(
            f"CREATE UNIQUE INDEX IF NOT EXISTS {name} ON {table} (lower({column})) WHERE {where}"
        )


def _settings_table(*, per_person: bool) -> None:
    columns = [
        sa.Column("key", sa.String(length=100), nullable=False),
        sa.Column("value", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("owner_id", sa.Integer(), nullable=False),
        sa.Column("archived_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(
            ["owner_id"], ["users.id"], name=op.f("fk_settings_owner_id_users")
        ),
    ]
    if per_person:
        columns += [
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(
                ["user_id"], ["users.id"], name=op.f("fk_settings_user_id_users")
            ),
            sa.PrimaryKeyConstraint("user_id", "key", name=op.f("pk_settings")),
        ]
    else:
        columns.append(sa.PrimaryKeyConstraint("key", name=op.f("pk_settings")))
    op.create_table("settings", *columns)


def upgrade() -> None:
    op.add_column("users", sa.Column("auth_id", sa.String(length=64), nullable=True))
    op.add_column("users", sa.Column("email", sa.String(length=255), nullable=True))
    op.create_index("ux_users_auth_id", "users", ["auth_id"], unique=True)
    op.execute("UPDATE users SET name = 'Sample data' WHERE id = 1")

    for table in RECORDS:
        op.add_column(table, sa.Column("updated_by_id", sa.Integer(), nullable=True))
        op.execute(f"UPDATE {table} SET updated_by_id = owner_id")
        with _expected_reflection_warning(), op.batch_alter_table(table) as batch:
            batch.alter_column("updated_by_id", existing_type=sa.Integer(), nullable=False)
            batch.create_foreign_key(
                op.f(f"fk_{table}_updated_by_id_users"), "users", ["updated_by_id"], ["id"]
            )
    _restore_duplicate_indexes()

    # Dismissal is now each person's own, so the one shared row has no owner to move to.
    op.drop_table("settings")
    _settings_table(per_person=True)

    if _is_postgres():
        _postgres_only()


def _postgres_only() -> None:
    for name, table, column, where in _ICU_INDEXES:
        op.drop_index(name, table_name=table)
        op.execute(
            f'CREATE UNIQUE INDEX {name} ON {table} (lower({column} COLLATE "und-x-icu")) '
            f"WHERE {where}"
        )
    # DB6: no policies, so the public Data API can read and change nothing. The backend connects
    # as the tables' owner, which row-level security does not restrict.
    for table in EVERY_TABLE:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
    for table in TABLES_WITH_IDS:
        op.execute(
            f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), "
            f"COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM {table}"
        )


def downgrade() -> None:
    if _is_postgres():
        for table in EVERY_TABLE:
            op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
        for name, table, column, where in _ICU_INDEXES:
            op.drop_index(name, table_name=table)
            op.execute(f"CREATE UNIQUE INDEX {name} ON {table} (lower({column})) WHERE {where}")

    op.drop_table("settings")
    _settings_table(per_person=False)

    for table in RECORDS:
        with _expected_reflection_warning(), op.batch_alter_table(table) as batch:
            batch.drop_constraint(op.f(f"fk_{table}_updated_by_id_users"), type_="foreignkey")
            batch.drop_column("updated_by_id")
    _restore_duplicate_indexes()

    op.execute("UPDATE users SET name = 'You' WHERE id = 1")
    op.drop_index("ux_users_auth_id", table_name="users")
    with op.batch_alter_table("users") as batch:
        batch.drop_column("email")
        batch.drop_column("auth_id")
