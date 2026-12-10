"""Timeline entries and follow-ups: the rules and the queries (F-ACT1 to F-ACT4, TL1 to TL4,
A8 to A11). The system entry for a stage change (`record_stage_change`) is written here too, and
only `change_stage()` calls it."""

from datetime import UTC
from typing import Any

from sqlalchemy import Row, Select, and_, exists, func, insert, or_, select, update
from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.scope import active, stamp_archived, stamp_changed, stamp_new
from app.db.tables import ACTIVITY_TYPES, activities, contacts, deals, organizations
from app.errors import Invalid, NotFound
from app.schemas.activities import (
    ActivityCreate,
    ActivityRead,
    ActivityRef,
    ActivityUpdate,
    FollowUps,
)
from app.schemas.common import ArchiveCounts
from app.services import users
from app.services.validation import DATE_MESSAGE, MAX_DATE, MIN_DATE, date_problem, tidy

WHAT = "activity"
DESCRIPTION_LIMIT = 2000
TIMELINE_LIMIT = 500  # AMB-53

# A contact or a deal only shows while it is active (R3).
_contact_join = users.join_who(activities, activities, changed=False).outerjoin(
    contacts, and_(contacts.c.id == activities.c.contact_id, active(contacts))
)
_deal_join = _contact_join.outerjoin(deals, and_(deals.c.id == activities.c.deal_id, active(deals)))


def _select_read() -> Select:  # pyright: ignore[reportMissingTypeArgument]
    return (
        select(
            activities,
            contacts.c.id.label("c_id"),
            contacts.c.name.label("c_name"),
            deals.c.id.label("d_id"),
            deals.c.name.label("d_name"),
            *users.who_columns(changed=False),
        )
        .select_from(_deal_join)
        .where(active(activities))
    )


def _newest_first(query: Select) -> Select:  # pyright: ignore[reportMissingTypeArgument]
    return query.order_by(activities.c.occurred_at.desc(), activities.c.id.desc())


def _to_read(row: Row[Any], ctx: RequestContext) -> ActivityRead:
    data = row._mapping
    due = data["follow_up_date"]
    overdue = data["kind"] == "user" and due is not None and not data["done"] and due < ctx.today
    return ActivityRead(
        id=data["id"],
        kind=data["kind"],
        type=data["type"],
        description=data["description"],
        occurred_at=data["occurred_at"],
        follow_up_date=due,
        done=data["done"],
        overdue=overdue,
        days_overdue=(ctx.today - due).days if overdue and due is not None else 0,
        contact_id=data["c_id"],
        contact=ActivityRef(id=data["c_id"], name=data["c_name"])
        if data["c_id"] is not None
        else None,
        deal_id=data["d_id"],
        deal=ActivityRef(id=data["d_id"], name=data["d_name"])
        if data["d_id"] is not None
        else None,
        created_at=data["created_at"],
        updated_at=data["updated_at"],
        created_by=users.added_by(data),
    )


def get_activity(connection: Connection, ctx: RequestContext, activity_id: int) -> ActivityRead:
    row = connection.execute(_select_read().where(activities.c.id == activity_id)).first()
    if row is None:
        raise NotFound(WHAT)
    return _to_read(row, ctx)


def _timeline(connection: Connection, ctx: RequestContext, clause: Any) -> list[ActivityRead]:
    rows = connection.execute(
        _newest_first(_select_read().where(clause)).limit(TIMELINE_LIMIT)
    ).all()
    return [_to_read(row, ctx) for row in rows]


def _require(connection: Connection, table: Any, record_id: int, what: str) -> None:
    found = connection.execute(
        select(table.c.id).where(table.c.id == record_id, active(table))
    ).first()
    if found is None:
        raise NotFound(what)


def contact_timeline(
    connection: Connection, ctx: RequestContext, contact_id: int
) -> list[ActivityRead]:
    """A8: the activities on this contact (AMB-17)."""
    _require(connection, contacts, contact_id, "contact")
    return _timeline(connection, ctx, activities.c.contact_id == contact_id)


def deal_timeline(connection: Connection, ctx: RequestContext, deal_id: int) -> list[ActivityRead]:
    """A8: the activities on this deal, stage changes included (AMB-17)."""
    _require(connection, deals, deal_id, "deal")
    return _timeline(connection, ctx, activities.c.deal_id == deal_id)


def organization_timeline(
    connection: Connection, ctx: RequestContext, organization_id: int
) -> list[ActivityRead]:
    """A8, O1: everything on the organization's contacts or deals, each entry once (AMB-17)."""
    _require(connection, organizations, organization_id, "organization")
    # Correlated to the activity only, so the subqueries keep their own contact and deal tables
    # instead of folding into the joins of the main query.
    on_a_contact = exists(
        select(contacts.c.id)
        .where(
            contacts.c.id == activities.c.contact_id,
            contacts.c.organization_id == organization_id,
            active(contacts),
        )
        .correlate(activities)
    )
    on_a_deal = exists(
        select(deals.c.id)
        .where(
            deals.c.id == activities.c.deal_id,
            deals.c.organization_id == organization_id,
            active(deals),
        )
        .correlate(activities)
    )
    return _timeline(connection, ctx, or_(on_a_contact, on_a_deal))


def _clean(values: dict[str, Any]) -> dict[str, Any]:
    """Apply the field rules to the fields that were sent."""
    problems: dict[str, str] = {}
    cleaned: dict[str, Any] = {}

    if "type" in values:
        kind = (values["type"] or "").strip().lower()
        if kind not in ACTIVITY_TYPES:
            problems["type"] = "Choose Note, Call or Email."
        else:
            cleaned["type"] = kind

    if "description" in values:
        text, problem = tidy(values["description"], multiline=True)
        if problem:
            problems["description"] = problem
        elif not text:
            problems["description"] = "Add a description."
        elif len(text) > DESCRIPTION_LIMIT:
            problems["description"] = "Use 2,000 characters or fewer."
        else:
            cleaned["description"] = text

    if "occurred_at" in values:
        when = values["occurred_at"]
        if when is None:
            problems["occurred_at"] = "Enter a date and time."
        elif not MIN_DATE.year <= when.year <= MAX_DATE.year:
            problems["occurred_at"] = DATE_MESSAGE  # checked first: converting year 1 can overflow
        else:
            # Stored as naive UTC (AMB-3).
            cleaned["occurred_at"] = (
                when.astimezone(UTC).replace(tzinfo=None) if when.tzinfo else when
            )

    if "follow_up_date" in values:
        if (problem := date_problem(values["follow_up_date"])) is not None:
            problems["follow_up_date"] = problem
        else:
            cleaned["follow_up_date"] = values["follow_up_date"]

    if problems:
        raise Invalid(problems)
    return cleaned


def create_activity(
    connection: Connection, ctx: RequestContext, data: ActivityCreate
) -> ActivityRead:
    """A9: a user entry on a contact or a deal."""
    sent = data.model_dump(exclude={"contact_id", "deal_id"})
    if sent["occurred_at"] is None:
        sent["occurred_at"] = ctx.now  # F-ACT3
    values = _clean(sent)
    if data.contact_id is None and data.deal_id is None:
        raise Invalid({"contact_id": "Choose a contact or a deal."})
    if data.contact_id is not None:
        _require_parent(connection, contacts, data.contact_id, "contact_id")
    if data.deal_id is not None:
        _require_parent(connection, deals, data.deal_id, "deal_id")
    if data.contact_id is not None and data.deal_id is not None:
        _require_same_organization(connection, data.contact_id, data.deal_id)
    result = connection.execute(
        insert(activities).values(
            **stamp_new(
                ctx,
                activities,
                {
                    **values,
                    "kind": "user",
                    "done": False,
                    "contact_id": data.contact_id,
                    "deal_id": data.deal_id,
                },
            )
        )
    )
    if result.inserted_primary_key is None:  # pragma: no cover - SQLAlchemy always sets it here
        raise RuntimeError("The new activity has no id.")
    return get_activity(connection, ctx, int(result.inserted_primary_key[0]))


def _require_parent(connection: Connection, table: Any, record_id: int, field: str) -> None:
    found = connection.execute(
        select(table.c.id).where(table.c.id == record_id, active(table))
    ).first()
    if found is None:
        what = "contact" if field == "contact_id" else "deal"
        raise Invalid({field: f"Choose a {what} from the list."})


def _require_same_organization(connection: Connection, contact_id: int, deal_id: int) -> None:
    """An entry on both a contact and a deal needs them to belong together: the same organization,
    as for a deal's contact (A19, AMB-81). The screens only ever log on one of them."""
    contact = connection.execute(
        select(contacts.c.organization_id).where(contacts.c.id == contact_id)
    ).scalar_one()
    deal = connection.execute(
        select(deals.c.organization_id).where(deals.c.id == deal_id)
    ).scalar_one()
    if contact != deal:
        raise Invalid({"deal_id": "Choose a deal from this contact's organization."})


def _user_entry(connection: Connection, ctx: RequestContext, activity_id: int) -> ActivityRead:
    """The entry, if it can be changed: system entries can't be (TL2)."""
    current = get_activity(connection, ctx, activity_id)
    if current.kind != "user":
        raise Invalid({"kind": "A system entry can't be changed."})
    return current


def update_activity(
    connection: Connection, ctx: RequestContext, activity_id: int, data: ActivityUpdate
) -> ActivityRead:
    """A10: edit an entry, or mark its follow-up done or open again (TL3)."""
    current = _user_entry(connection, ctx, activity_id)
    sent = data.model_dump(exclude_unset=True)
    done = sent.pop("done", None)
    values = _clean(sent)
    follow_up = values.get("follow_up_date", current.follow_up_date)
    if done is not None:
        if follow_up is None:
            raise Invalid({"done": "There is no follow-up to mark done."})
        values["done"] = done
    if follow_up is None:
        values["done"] = False  # AMB-20: clearing a follow-up resets done
    elif "follow_up_date" in values and values["follow_up_date"] != current.follow_up_date:
        # A new date is a new follow-up, so it is open again.
        values.setdefault("done", False)
    if values:
        connection.execute(
            update(activities)
            .where(activities.c.id == activity_id, active(activities))
            .values(**stamp_changed(ctx, activities, values))
        )
    return get_activity(connection, ctx, activity_id)


def archive_activity(
    connection: Connection, ctx: RequestContext, activity_id: int
) -> ArchiveCounts:
    """A10: archive a user entry (TL3)."""
    _user_entry(connection, ctx, activity_id)
    connection.execute(
        update(activities)
        .where(activities.c.id == activity_id, active(activities))
        .values(**stamp_archived(ctx, activities))
    )
    return ArchiveCounts()


def list_follow_ups(
    connection: Connection, ctx: RequestContext, limit: int | None = None
) -> FollowUps:
    """A11: open follow-ups, oldest date first (AMB-20). An open one is a user entry with a date
    that is not done."""
    open_clause = and_(
        activities.c.kind == "user",
        activities.c.follow_up_date.is_not(None),
        activities.c.done.is_(False),
    )
    query = (
        _select_read()
        .where(open_clause)
        .order_by(activities.c.follow_up_date.asc(), activities.c.id.asc())
    )
    if limit is not None:
        query = query.limit(limit)
    rows = connection.execute(query).all()
    total = connection.execute(
        select(func.count()).select_from(activities).where(active(activities), open_clause)
    ).scalar_one()
    return FollowUps(items=[_to_read(row, ctx) for row in rows], total=int(total))


def recent_activity(
    connection: Connection, ctx: RequestContext, limit: int = 10
) -> list[ActivityRead]:
    """D7, AMB-22: the latest entries across everything, user and stage moves, newest first."""
    rows = connection.execute(_newest_first(_select_read()).limit(limit)).all()
    return [_to_read(row, ctx) for row in rows]


def record_stage_change(
    connection: Connection, ctx: RequestContext, deal_id: int, from_stage: str, to_stage: str
) -> None:
    """The timeline line for a stage change: "Moved from New to Qualified". Called only by
    `change_stage()`."""
    connection.execute(
        insert(activities).values(
            **stamp_new(
                ctx,
                activities,
                {
                    "kind": "stage_change",
                    "type": None,
                    "description": f"Moved from {from_stage} to {to_stage}",
                    "occurred_at": ctx.now,
                    "follow_up_date": None,
                    "done": False,
                    "contact_id": None,
                    "deal_id": deal_id,
                },
            )
        )
    )
