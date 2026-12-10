"""Organizations: the rules and the queries (F-ORG1 to F-ORG4, TC1, F-GEN2, A2 to A7)."""

from typing import Any
from urllib.parse import urlsplit

from sqlalchemy import Row, Select, func, insert, select, update
from sqlalchemy.engine import Connection
from sqlalchemy.exc import IntegrityError

from app.context import RequestContext
from app.db.scope import active, stamp_changed, stamp_new
from app.db.tables import OPEN_STAGES, contacts, deals, organizations
from app.db.text import fold, fold_text
from app.errors import Duplicate, Invalid, NotFound
from app.schemas.common import ArchiveCounts, Page
from app.schemas.organizations import OrganizationCreate, OrganizationRead, OrganizationUpdate
from app.services import archive, users
from app.services.listing import ListParams, fetch_page, fetch_rows, search_filter, sort_clauses
from app.services.validation import tidy

WHAT = "organization"
NAME_LIMIT = 120
NOTES_LIMIT = 5000

# Counts shown in the table (TC1). Archived contacts and deals never count (R3).
_contact_count = (
    select(func.count())
    .where(contacts.c.organization_id == organizations.c.id, active(contacts))
    .scalar_subquery()
    .label("contact_count")
)
_open_deal_count = (
    select(func.count())
    .where(
        deals.c.organization_id == organizations.c.id,
        active(deals),
        deals.c.stage.in_(OPEN_STAGES),
    )
    .scalar_subquery()
    .label("open_deal_count")
)

_SEARCHABLE = (organizations.c.name, organizations.c.industry, organizations.c.website)  # AMB-24
_SORTABLE = {
    "name": organizations.c.name,
    "industry": organizations.c.industry,
    "website": organizations.c.website,
    "contacts": _contact_count,
    "open_deals": _open_deal_count,
    "updated_at": organizations.c.updated_at,
}


def _select_read() -> Select:  # pyright: ignore[reportMissingTypeArgument]
    return (
        select(
            organizations.c.id,
            organizations.c.name,
            organizations.c.website,
            organizations.c.industry,
            organizations.c.notes,
            organizations.c.created_at,
            organizations.c.updated_at,
            _contact_count,
            _open_deal_count,
            *users.who_columns(),
        )
        .select_from(users.join_who(organizations, organizations))
        .where(active(organizations))
    )


def _to_read(row: Row[Any]) -> OrganizationRead:
    data = row._mapping
    return OrganizationRead.model_validate(
        {
            **data,
            "created_by": users.added_by(data),
            "updated_by": users.changed_by(data),
            "changed": users.was_changed(data),
        }
    )


def _clean_website(value: str | None) -> str | None:
    """F-ORG2: it must look like a web address, and https:// is added if it is missing."""
    text, problem = tidy(value)
    if problem:
        raise Invalid({"website": problem})
    if not text:
        return None
    if "://" not in text:
        text = f"https://{text}"
    try:
        parts = urlsplit(text)
        host = parts.hostname or ""
    except ValueError:
        raise Invalid({"website": "Enter a web address like example.com."}) from None
    looks_right = (
        parts.scheme in ("http", "https")
        and "." in host
        and not host.startswith(".")
        and not host.endswith(".")
        and " " not in text
    )
    if not looks_right:
        raise Invalid({"website": "Enter a web address like example.com."})
    if parts.username is not None or parts.password is not None:
        # http://name:pw@host/ shows one site and goes to another, and keeps a password in a link.
        raise Invalid({"website": "Leave out the user name and password."})
    return text


def _clean(values: dict[str, Any]) -> dict[str, Any]:
    """Apply the field rules to the fields that were sent. Sending null or an empty string clears
    an optional field; the name can never be empty."""
    problems: dict[str, str] = {}
    cleaned: dict[str, Any] = {}

    if "name" in values:
        name, problem = tidy(values.get("name"))
        if problem:
            problems["name"] = problem
        elif not name:
            problems["name"] = "Add a name for this organization."
        elif len(name) > NAME_LIMIT:
            problems["name"] = f"Use {NAME_LIMIT} characters or fewer."
        else:
            cleaned["name"] = name

    if "website" in values:
        try:
            cleaned["website"] = _clean_website(values["website"])
        except Invalid as error:
            problems.update(error.fields)

    if "industry" in values:
        industry, problem = tidy(values["industry"])
        if problem:
            problems["industry"] = problem
        elif len(industry) > NAME_LIMIT:
            problems["industry"] = f"Use {NAME_LIMIT} characters or fewer."
        else:
            cleaned["industry"] = industry or None

    if "notes" in values:
        notes, problem = tidy(values["notes"], multiline=True)
        if problem:
            problems["notes"] = problem
        elif len(notes) > NOTES_LIMIT:
            problems["notes"] = "Use 5,000 characters or fewer."
        else:
            cleaned["notes"] = notes or None

    if problems:
        raise Invalid(problems)
    return cleaned


def _refuse_duplicate_name(
    connection: Connection, name: str, *, ignoring_id: int | None = None
) -> None:
    """F-ORG1: no two active organizations share a name, ignoring case. Archived ones are free."""
    query = select(organizations.c.id, organizations.c.name).where(
        fold(organizations.c.name) == fold_text(name), active(organizations)
    )
    if ignoring_id is not None:
        query = query.where(organizations.c.id != ignoring_id)
    existing = connection.execute(query).first()
    if existing is not None:
        raise Duplicate(
            f"An organization with this name already exists: {existing.name}.", existing.id
        )


def _list_query(params: ListParams) -> Select:
    query = _select_read()
    clause = search_filter(params.q, _SEARCHABLE)
    if clause is not None:
        query = query.where(clause)
    return query.order_by(*sort_clauses(params, _SORTABLE, ("name", "asc"), organizations.c.id))


def find_organizations(connection: Connection, params: ListParams) -> list[OrganizationRead]:
    """The table's search (T1) for global search (A15): one page of matches, not counted."""
    return [_to_read(row) for row in fetch_rows(connection, _list_query(params), params)]


def list_organizations(connection: Connection, params: ListParams) -> Page[OrganizationRead]:
    rows, total = fetch_page(connection, _list_query(params), params)
    return Page(
        items=[_to_read(row) for row in rows],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )


def get_organization(connection: Connection, organization_id: int) -> OrganizationRead:
    row = connection.execute(_select_read().where(organizations.c.id == organization_id)).first()
    if row is None:
        raise NotFound(WHAT)
    return _to_read(row)


def industries(connection: Connection) -> list[str]:
    """The industries already in use, for the suggestions on the form (F-ORG3)."""
    rows = connection.execute(
        select(organizations.c.industry)
        .where(active(organizations), organizations.c.industry.is_not(None))
        .distinct()
        .order_by(organizations.c.industry)
    )
    return list(rows.scalars())


def create_organization(
    connection: Connection, ctx: RequestContext, data: OrganizationCreate
) -> OrganizationRead:
    values = _clean(data.model_dump())
    _refuse_duplicate_name(connection, values["name"])
    try:
        # Two saves at once: the unique index catches what the check above could not. The insert
        # runs in a savepoint, so after it fails the transaction can still look up the winner
        # (Postgres refuses anything else in a transaction where a statement failed).
        with connection.begin_nested():
            result = connection.execute(
                insert(organizations).values(**stamp_new(ctx, organizations, values))
            )
    except IntegrityError:
        _refuse_duplicate_name(connection, values["name"])
        raise
    if result.inserted_primary_key is None:  # pragma: no cover - SQLAlchemy always sets it here
        raise RuntimeError("The new organization has no id.")
    return get_organization(connection, int(result.inserted_primary_key[0]))


def update_organization(
    connection: Connection,
    ctx: RequestContext,
    organization_id: int,
    data: OrganizationUpdate,
) -> OrganizationRead:
    get_organization(connection, organization_id)  # 404 if missing or archived
    sent = data.model_dump(exclude_unset=True)
    values = _clean(sent)
    if "name" in values:
        _refuse_duplicate_name(connection, values["name"], ignoring_id=organization_id)
    if values:
        try:
            # Two renames at once: the unique index catches what the check above could not
            # (AMB-88). In a savepoint, as in create_organization.
            with connection.begin_nested():
                connection.execute(
                    update(organizations)
                    .where(organizations.c.id == organization_id, active(organizations))
                    .values(**stamp_changed(ctx, organizations, values))
                )
        except IntegrityError:
            if "name" in values:
                _refuse_duplicate_name(connection, values["name"], ignoring_id=organization_id)
            raise
    return get_organization(connection, organization_id)


def archive_preview(connection: Connection, organization_id: int) -> ArchiveCounts:
    return archive.preview(connection, organizations, organization_id, WHAT)


def archive_organization(
    connection: Connection, ctx: RequestContext, organization_id: int
) -> ArchiveCounts:
    return archive.archive(connection, ctx, organizations, organization_id, WHAT)
