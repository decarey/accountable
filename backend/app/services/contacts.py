"""Contacts: the rules and the queries (F-CON1 to F-CON6, TC2, F-GEN2, A2 to A7)."""

import re
from typing import Any

from sqlalchemy import Row, Select, and_, func, insert, select, update
from sqlalchemy.engine import Connection
from sqlalchemy.exc import IntegrityError

from app.context import RequestContext
from app.db.scope import active, stamp_changed, stamp_new
from app.db.tables import CONTACT_STATUSES, contacts, deals, organizations
from app.db.text import fold, fold_text
from app.errors import Duplicate, Invalid, NotFound
from app.schemas.common import ArchiveCounts, Page
from app.schemas.contacts import ContactCreate, ContactRead, ContactUpdate, OrganizationRef
from app.services import archive, users
from app.services.listing import ListParams, fetch_page, fetch_rows, search_filter, sort_clauses
from app.services.validation import Rule, apply_rules, keep, name_rule, tidy

WHAT = "contact"
NAME_LIMIT = 120
EMAIL_LIMIT = 255
PHONE_LIMIT = 60

# Looks like an email. Characters that mean something in a link or a header (? & # % , ; < > double
# quotes, slashes, brackets; not the apostrophe, which real addresses use) are left out, so an
# address cannot carry a subject, a body or a second recipient into the mail link (AMB-89).
_PART = r"[^@\s?&#%,;<>\"\\/()\[\]]"
_EMAIL = re.compile(rf"^{_PART}+@{_PART}+\.{_PART}+$")
_PHONE = re.compile(r"^[0-9 +\-()]+$")

# Counted for the contact page (A4). Archived deals never count (R3).
_deal_count = (
    select(func.count())
    .where(deals.c.contact_id == contacts.c.id, active(deals))
    .scalar_subquery()
    .label("deal_count")
)

# An organization only shows while it is active (R3).
_organization_join = users.join_who(contacts, contacts).outerjoin(
    organizations,
    and_(organizations.c.id == contacts.c.organization_id, active(organizations)),
)

_SEARCHABLE = (  # AMB-24
    contacts.c.name,
    contacts.c.email,
    contacts.c.phone,
    contacts.c.job_title,
    organizations.c.name,
)
_SORTABLE = {
    "name": contacts.c.name,
    "organization": organizations.c.name,
    "job_title": contacts.c.job_title,
    "email": contacts.c.email,
    "phone": contacts.c.phone,
    "status": contacts.c.status,
    "updated_at": contacts.c.updated_at,
}


def _select_read() -> Select:  # pyright: ignore[reportMissingTypeArgument]
    return (
        select(
            contacts.c.id,
            contacts.c.name,
            contacts.c.email,
            contacts.c.phone,
            contacts.c.job_title,
            contacts.c.status,
            contacts.c.organization_id,
            organizations.c.id.label("org_id"),
            organizations.c.name.label("org_name"),
            contacts.c.created_at,
            contacts.c.updated_at,
            _deal_count,
            *users.who_columns(),
        )
        .select_from(_organization_join)
        .where(active(contacts))
    )


def _to_read(row: Row[Any]) -> ContactRead:
    data = row._mapping
    organization = (
        OrganizationRef(id=data["org_id"], name=data["org_name"])
        if data["org_id"] is not None
        else None
    )
    return ContactRead(
        id=data["id"],
        name=data["name"],
        email=data["email"],
        phone=data["phone"],
        job_title=data["job_title"],
        status=data["status"],
        # An archived organization reads as none, like the link itself (R3).
        organization_id=data["org_id"],
        organization=organization,
        deal_count=data["deal_count"],
        created_at=data["created_at"],
        updated_at=data["updated_at"],
        created_by=users.added_by(data),
        updated_by=users.changed_by(data),
        changed=users.was_changed(data),
    )


def _check_organization(connection: Connection, organization_id: int | None) -> None:
    """F-CON5: the organization must exist and not be archived."""
    if organization_id is None:
        return
    found = connection.execute(
        select(organizations.c.id).where(
            organizations.c.id == organization_id, active(organizations)
        )
    ).first()
    if found is None:
        raise Invalid({"organization_id": "Choose an organization from the list."})


def _email_rule(value: str | None) -> tuple[str | None, str | None]:
    """F-CON2: empty clears it; otherwise it must look like an email."""
    email, problem = tidy(value)
    if not email and not problem:
        return None, None
    if problem or len(email) > EMAIL_LIMIT or not _EMAIL.match(email):
        return email, "Enter an email like name@example.com."
    return email, None


def _phone_rule(value: str | None) -> tuple[str | None, str | None]:
    """F-CON3: empty clears it; otherwise digits, spaces and + - ( ) only."""
    phone = (value or "").strip()
    if not phone:
        return None, None
    if len(phone) > PHONE_LIMIT or not _PHONE.match(phone):
        return phone, "Use digits, spaces and + - ( ) only."
    return phone, None


def _job_title_rule(value: str | None) -> tuple[str | None, str | None]:
    """F-CON4: optional; empty clears it."""
    title, problem = tidy(value)
    if problem:
        return title, problem
    if len(title) > NAME_LIMIT:
        return title, f"Use {NAME_LIMIT} characters or fewer."
    return title or None, None


def _status_rule(value: str | None) -> tuple[str, str | None]:
    """F-CON6: one of the three statuses, in any case."""
    status = (value or "").strip().lower()
    if status not in CONTACT_STATUSES:
        return status, "Choose Lead, Qualified or Customer."
    return status, None


_RULES: dict[str, Rule] = {
    "name": name_rule("contact", NAME_LIMIT),
    "email": _email_rule,
    "phone": _phone_rule,
    "job_title": _job_title_rule,
    "status": _status_rule,
    "organization_id": keep,  # checked against the database by _check_organization
}


def _clean(values: dict[str, Any]) -> dict[str, Any]:
    """Apply the field rules to the fields that were sent. Null or empty clears an optional field;
    the name can never be empty."""
    return apply_rules(values, _RULES)


def _refuse_leaving_deals_behind(
    connection: Connection, contact_id: int, new_organization_id: int | None
) -> None:
    """A19: a deal's contact must belong to the deal's organization. So a contact cannot move to a
    different organization (or to none) while it is the main contact on active deals somewhere else.
    The person changes the contact on those deals first (AMB-78)."""
    query = (
        select(func.count())
        .select_from(deals)
        .where(deals.c.contact_id == contact_id, active(deals))
    )
    if new_organization_id is not None:
        query = query.where(deals.c.organization_id != new_organization_id)
    count = int(connection.execute(query).scalar_one())
    if count:
        deal_word = "deal" if count == 1 else "deals"
        raise Invalid(
            {
                "organization_id": (
                    f"This contact is the main contact on {count} {deal_word} with their "
                    f"current organization. Change the contact on "
                    f"{'that deal' if count == 1 else 'those deals'} first."
                )
            }
        )


def _refuse_duplicate_email(
    connection: Connection, email: str | None, *, ignoring_id: int | None = None
) -> None:
    """F-CON2: no two active contacts share an email, ignoring case. A missing email never
    conflicts, and archived contacts are free."""
    if email is None:
        return
    query = select(contacts.c.id, contacts.c.name).where(
        fold(contacts.c.email) == fold_text(email), active(contacts)
    )
    if ignoring_id is not None:
        query = query.where(contacts.c.id != ignoring_id)
    existing = connection.execute(query).first()
    if existing is not None:
        raise Duplicate(f"A contact with this email already exists: {existing.name}.", existing.id)


def _list_query(params: ListParams) -> Select:
    query = _select_read()
    clause = search_filter(params.q, _SEARCHABLE)
    if clause is not None:
        query = query.where(clause)
    return query.order_by(*sort_clauses(params, _SORTABLE, ("name", "asc"), contacts.c.id))


def find_contacts(connection: Connection, params: ListParams) -> list[ContactRead]:
    """The table's search (T1) for global search (A15): one page of matches, not counted."""
    return [_to_read(row) for row in fetch_rows(connection, _list_query(params), params)]


def list_contacts(
    connection: Connection,
    params: ListParams,
    status: str | None = None,
    organization_id: int | None = None,
) -> Page[ContactRead]:
    if status is not None and status not in CONTACT_STATUSES:
        raise Invalid({"status": "Status must be lead, qualified or customer."})
    query = _list_query(params)
    if status is not None:
        query = query.where(contacts.c.status == status)
    if organization_id is not None:  # the organization page's contact panel (O1, AMB-49)
        query = query.where(contacts.c.organization_id == organization_id)
    rows, total = fetch_page(connection, query, params)
    return Page(
        items=[_to_read(row) for row in rows],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )


def get_contact(connection: Connection, contact_id: int) -> ContactRead:
    row = connection.execute(_select_read().where(contacts.c.id == contact_id)).first()
    if row is None:
        raise NotFound(WHAT)
    return _to_read(row)


def create_contact(connection: Connection, ctx: RequestContext, data: ContactCreate) -> ContactRead:
    sent = data.model_dump()
    if sent["status"] is None:
        sent["status"] = "lead"  # F-CON6
    values = _clean(sent)
    _check_organization(connection, values["organization_id"])
    _refuse_duplicate_email(connection, values["email"])
    try:
        # Two saves at once: the unique index catches what the check above could not. The insert
        # runs in a savepoint, so after it fails the transaction can still look up the winner
        # (Postgres refuses anything else in a transaction where a statement failed).
        with connection.begin_nested():
            result = connection.execute(insert(contacts).values(**stamp_new(ctx, contacts, values)))
    except IntegrityError:
        _refuse_duplicate_email(connection, values["email"])
        raise
    if result.inserted_primary_key is None:  # pragma: no cover - SQLAlchemy always sets it here
        raise RuntimeError("The new contact has no id.")
    return get_contact(connection, int(result.inserted_primary_key[0]))


def update_contact(
    connection: Connection, ctx: RequestContext, contact_id: int, data: ContactUpdate
) -> ContactRead:
    current = get_contact(connection, contact_id)  # 404 if missing or archived
    values = _clean(data.model_dump(exclude_unset=True))
    if "organization_id" in values:
        _check_organization(connection, values["organization_id"])
        if values["organization_id"] != current.organization_id:
            _refuse_leaving_deals_behind(connection, contact_id, values["organization_id"])
    if "email" in values:
        _refuse_duplicate_email(connection, values["email"], ignoring_id=contact_id)
    if values:
        try:
            # Two edits at once: the unique index catches what the check above could not
            # (AMB-88). In a savepoint, as in create_contact.
            with connection.begin_nested():
                connection.execute(
                    update(contacts)
                    .where(contacts.c.id == contact_id, active(contacts))
                    .values(**stamp_changed(ctx, contacts, values))
                )
        except IntegrityError:
            if "email" in values:
                _refuse_duplicate_email(connection, values["email"], ignoring_id=contact_id)
            raise
    return get_contact(connection, contact_id)


def archive_preview(connection: Connection, contact_id: int) -> ArchiveCounts:
    return archive.preview(connection, contacts, contact_id, WHAT)


def archive_contact(connection: Connection, ctx: RequestContext, contact_id: int) -> ArchiveCounts:
    return archive.archive(connection, ctx, contacts, contact_id, WHAT)
