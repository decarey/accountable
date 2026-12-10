"""Every table, defined once with SQLAlchemy Core (DB1 to DB6).

Money is integer cents (R1). Timestamps are naive UTC (AMB-3). Every table carries the standard
columns `created_at`, `updated_at`, `owner_id` and `archived_at` (DB1), and the four records people
change also carry `updated_by_id` (R7). The duplicate rules are backed by partial unique indexes,
declared for both SQLite and Postgres.
"""

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    and_,
    false,
    func,
)

NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

metadata = MetaData(naming_convention=NAMING_CONVENTION)

STAGES = ("New", "Qualified", "Proposal", "Negotiation", "Won", "Lost")
OPEN_STAGES = STAGES[:4]
CONTACT_STATUSES = ("lead", "qualified", "customer")
ACTIVITY_TYPES = ("note", "call", "email")
ACTIVITY_KINDS = ("user", "stage_change")

STANDARD_COLUMN_NAMES = ("created_at", "updated_at", "owner_id", "archived_at")


def standard_columns(*, owner_nullable: bool = False) -> list[Column]:
    """created_at, updated_at, owner_id and archived_at, on every table (DB1)."""
    return [
        Column("created_at", DateTime, nullable=False),
        Column("updated_at", DateTime, nullable=False),
        Column("owner_id", Integer, ForeignKey("users.id"), nullable=owner_nullable),
        Column("archived_at", DateTime, nullable=True),
    ]


def updated_by_column() -> Column:
    """Who last changed the row (R7). Set by the stamping helpers in db/scope.py."""
    return Column("updated_by_id", Integer, ForeignKey("users.id"), nullable=False)


def _in(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


users = Table(
    "users",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(120), nullable=False),
    # DB5: the id the person's sign-in gives them. Null only for user 1, "Sample data".
    Column("auth_id", String(64)),
    Column("email", String(255)),
    # A user has no owner; their owner_id stays null (AMB-40).
    *standard_columns(owner_nullable=True),
    Index("ux_users_auth_id", "auth_id", unique=True),
)

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(120), nullable=False),
    Column("website", String(255)),
    Column("industry", String(120)),
    Column("notes", Text),
    *standard_columns(),
    updated_by_column(),
    Index("ix_organizations_archived_name", "archived_at", "name"),
    Index("ix_organizations_industry", "industry"),
    Index("ix_organizations_updated_at", "updated_at"),
)

# F-ORG1: no two active organizations share a name, ignoring case.
Index(
    "ux_organizations_name_active",
    func.lower(organizations.c.name),
    unique=True,
    sqlite_where=organizations.c.archived_at.is_(None),
    postgresql_where=organizations.c.archived_at.is_(None),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(120), nullable=False),
    Column("email", String(255)),
    Column("phone", String(60)),
    Column("job_title", String(120)),
    Column("status", String(20), nullable=False, server_default="lead"),
    Column("organization_id", Integer, ForeignKey("organizations.id")),
    *standard_columns(),
    updated_by_column(),
    CheckConstraint(_in("status", CONTACT_STATUSES), name="status"),
    Index("ix_contacts_archived_name", "archived_at", "name"),
    Index("ix_contacts_organization_id", "organization_id"),
    Index("ix_contacts_status", "status"),
    Index("ix_contacts_email", "email"),
    Index("ix_contacts_updated_at", "updated_at"),
)

# F-CON2: no two active contacts share an email, ignoring case. A missing email never conflicts.
_contact_email_is_active = and_(contacts.c.archived_at.is_(None), contacts.c.email.is_not(None))
Index(
    "ux_contacts_email_active",
    func.lower(contacts.c.email),
    unique=True,
    sqlite_where=_contact_email_is_active,
    postgresql_where=_contact_email_is_active,
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(120), nullable=False),
    Column("stage", String(20), nullable=False, server_default="New"),
    Column("value_cents", BigInteger, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date),
    # Orders cards within a column; gap-based (A18, AMB-13).
    Column("position", Integer, nullable=False, server_default="0"),
    Column("organization_id", Integer, ForeignKey("organizations.id"), nullable=False),
    Column("contact_id", Integer, ForeignKey("contacts.id")),
    *standard_columns(),
    updated_by_column(),
    CheckConstraint(_in("stage", STAGES), name="stage"),
    CheckConstraint("value_cents >= 0", name="value_not_negative"),
    CheckConstraint("probability >= 0 AND probability <= 100", name="probability_range"),
    Index("ix_deals_stage_position", "stage", "position"),
    Index("ix_deals_archived_name", "archived_at", "name"),
    Index("ix_deals_close_date", "close_date"),
    Index("ix_deals_organization_id", "organization_id"),
    Index("ix_deals_contact_id", "contact_id"),
    Index("ix_deals_updated_at", "updated_at"),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("kind", String(20), nullable=False, server_default="user"),
    # Null for system entries (kind = 'stage_change').
    Column("type", String(10)),
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False),
    Column("follow_up_date", Date),
    Column("done", Boolean, nullable=False, server_default=false()),
    Column("contact_id", Integer, ForeignKey("contacts.id")),
    Column("deal_id", Integer, ForeignKey("deals.id")),
    *standard_columns(),
    updated_by_column(),
    CheckConstraint(_in("kind", ACTIVITY_KINDS), name="kind"),
    CheckConstraint("type IS NULL OR " + _in("type", ACTIVITY_TYPES), name="type"),
    # A9: tied to a contact or a deal, at least one.
    CheckConstraint("contact_id IS NOT NULL OR deal_id IS NOT NULL", name="has_parent"),
    Index("ix_activities_follow_up_date", "follow_up_date"),
    Index("ix_activities_contact_id", "contact_id"),
    Index("ix_activities_deal_id", "deal_id"),
    Index("ix_activities_occurred_at", "occurred_at"),
    Index("ix_activities_archived_at", "archived_at"),
)

# DB3: written on every stage change, including the first (from_stage is null then).
deal_stage_history = Table(
    "deal_stage_history",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("deal_id", Integer, ForeignKey("deals.id"), nullable=False),
    Column("from_stage", String(20)),
    Column("to_stage", String(20), nullable=False),
    Column("changed_at", DateTime, nullable=False),
    *standard_columns(),
    CheckConstraint("from_stage IS NULL OR " + _in("from_stage", STAGES), name="from_stage"),
    CheckConstraint(_in("to_stage", STAGES), name="to_stage"),
    Index("ix_deal_stage_history_deal_id", "deal_id"),
    Index("ix_deal_stage_history_to_stage", "to_stage", "changed_at"),
)

# DB2: each person's own key and value, currently only `welcome_dismissed`.
settings = Table(
    "settings",
    metadata,
    Column("user_id", Integer, ForeignKey("users.id"), primary_key=True),
    Column("key", String(100), primary_key=True),
    Column("value", Text, nullable=False),
    *standard_columns(),
)
