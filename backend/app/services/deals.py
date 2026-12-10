"""Deals: the rules, the stage rule and the queries
(F-DEAL1 to F-DEAL7, R4 to R6, TC3, A2 to A7, A19)."""

from datetime import date, timedelta
from typing import Any

from sqlalchemy import ColumnElement, Row, Select, and_, case, func, insert, select, update
from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.scope import active, stamp_changed, stamp_new
from app.db.tables import OPEN_STAGES, STAGES, contacts, deal_stage_history, deals, organizations
from app.errors import Invalid, NotFound
from app.schemas.common import ArchiveCounts, Page
from app.schemas.contacts import OrganizationRef
from app.schemas.deals import ContactRef, DealCreate, DealRead, DealUpdate
from app.services import activities, archive, users
from app.services.listing import ListParams, fetch_page, fetch_rows, search_filter, sort_clauses
from app.services.validation import Rule, apply_rules, date_problem, keep, name_rule

WHAT = "deal"
NAME_LIMIT = 120
MAX_VALUE_CENTS = 10**12  # $10,000,000,000: far beyond a real deal, and sums stay exact everywhere
LATE_AFTER_DAYS = 7

# R6: a deal takes the new stage's probability on every stage change.
STAGE_PROBABILITY = {
    "New": 5,
    "Qualified": 10,
    "Proposal": 25,
    "Negotiation": 40,
    "Won": 100,
    "Lost": 0,
}
POSITION_GAP = 1000  # AMB-13

# R5, in whole cents, rounded half up, in integer arithmetic (AMB-4). SQL and Python agree.
_expected_revenue = (deals.c.value_cents * deals.c.probability + 50) // 100

# Sorting by stage follows the pipeline, not the alphabet.
_stage_rank = case({stage: rank for rank, stage in enumerate(STAGES)}, value=deals.c.stage)


def _late(today: date) -> ColumnElement[bool]:
    """R4: an open deal whose close date is more than 7 days before today."""
    return and_(
        deals.c.stage.in_(OPEN_STAGES),
        deals.c.close_date.is_not(None),
        deals.c.close_date < today - timedelta(days=LATE_AFTER_DAYS),
    )


# An archived contact or organization reads as none (R3, AMB-15).
_joined = (
    users.join_who(deals, deals)
    .outerjoin(
        organizations,
        and_(organizations.c.id == deals.c.organization_id, active(organizations)),
    )
    .outerjoin(contacts, and_(contacts.c.id == deals.c.contact_id, active(contacts)))
)

_SEARCHABLE = (deals.c.name, organizations.c.name)  # AMB-24
_SORTABLE = {
    "name": deals.c.name,
    "organization": organizations.c.name,
    "stage": _stage_rank,
    "value": deals.c.value_cents,
    "probability": deals.c.probability,
    "expected_revenue": _expected_revenue,
    "close_date": deals.c.close_date,
    "updated_at": deals.c.updated_at,
}


def _select_read(today: date) -> Select:  # pyright: ignore[reportMissingTypeArgument]
    return (
        select(
            deals.c.id,
            deals.c.name,
            deals.c.organization_id,
            organizations.c.id.label("org_id"),
            organizations.c.name.label("org_name"),
            contacts.c.id.label("contact_id"),
            contacts.c.name.label("contact_name"),
            deals.c.stage,
            deals.c.value_cents,
            deals.c.probability,
            _expected_revenue.label("expected_revenue_cents"),
            deals.c.close_date,
            _late(today).label("is_late"),
            deals.c.position,
            deals.c.created_at,
            deals.c.updated_at,
            *users.who_columns(),
        )
        .select_from(_joined)
        .where(active(deals))
    )


def _to_read(row: Row[Any]) -> DealRead:
    data = row._mapping
    return DealRead(
        id=data["id"],
        name=data["name"],
        organization_id=data["organization_id"],
        organization=(
            OrganizationRef(id=data["org_id"], name=data["org_name"])
            if data["org_id"] is not None
            else None
        ),
        contact_id=data["contact_id"],
        contact=(
            ContactRef(id=data["contact_id"], name=data["contact_name"])
            if data["contact_id"] is not None
            else None
        ),
        stage=data["stage"],
        value_cents=data["value_cents"],
        probability=data["probability"],
        expected_revenue_cents=data["expected_revenue_cents"],
        close_date=data["close_date"],
        is_late=bool(data["is_late"]),
        position=data["position"],
        created_at=data["created_at"],
        updated_at=data["updated_at"],
        created_by=users.added_by(data),
        updated_by=users.changed_by(data),
        changed=users.was_changed(data),
    )


def _organization_rule(value: int | None) -> tuple[int | None, str | None]:
    """F-DEAL2: required. Whether it exists is checked against the database."""
    if value is None:
        return None, "Choose an organization."
    return value, None


def _stage_rule(value: str | None) -> tuple[str | None, str | None]:
    """F-DEAL4: one of the six stages, in any case, stored as the spec spells it."""
    stage = (value or "").strip()
    match = next((s for s in STAGES if s.lower() == stage.lower()), None)
    if match is None:
        return None, "Choose a stage."
    return match, None


def _value_rule(value: int | None) -> tuple[int | None, str | None]:
    """F-DEAL5, R1: whole cents, not negative, at most $10,000,000,000."""
    if value is None or value < 0:
        return value, "Enter a value of $0 or more."
    if value > MAX_VALUE_CENTS:
        return value, "Enter a value of $10,000,000,000 or less."
    return value, None


def _probability_rule(value: int | None) -> tuple[int | None, str | None]:
    """F-DEAL6: 0 to 100, or None for the stage's usual one (R6)."""
    if value is not None and not 0 <= value <= 100:
        return value, "Enter a probability from 0 to 100."
    return value, None


def _close_date_rule(value: date | None) -> tuple[date | None, str | None]:
    """F-DEAL7: optional, within the date range every record uses."""
    return value, date_problem(value)


_RULES: dict[str, Rule] = {
    "name": name_rule("deal", NAME_LIMIT),
    "organization_id": _organization_rule,
    "contact_id": keep,  # checked against the organization by A19
    "stage": _stage_rule,
    "value_cents": _value_rule,
    "probability": _probability_rule,
    "close_date": _close_date_rule,
}


def _clean(values: dict[str, Any]) -> dict[str, Any]:
    """Apply the field rules to the fields that were sent."""
    return apply_rules(values, _RULES)


def _check_organization(connection: Connection, organization_id: int) -> None:
    found = connection.execute(
        select(organizations.c.id).where(
            organizations.c.id == organization_id, active(organizations)
        )
    ).first()
    if found is None:
        raise Invalid({"organization_id": "Choose an organization from the list."})


def _check_contact(connection: Connection, contact_id: int, organization_id: int) -> None:
    """A19: the contact must exist and belong to the deal's organization."""
    found = connection.execute(
        select(contacts.c.organization_id).where(contacts.c.id == contact_id, active(contacts))
    ).first()
    if found is None or found.organization_id != organization_id:
        raise Invalid({"contact_id": "Choose a contact from this organization."})


def _next_position(connection: Connection, stage: str) -> int:
    """A card that arrives in a column goes last (AMB-13)."""
    highest = connection.execute(
        select(func.max(deals.c.position)).where(deals.c.stage == stage, active(deals))
    ).scalar_one()
    return (highest or 0) + POSITION_GAP


def _record_history(
    connection: Connection,
    ctx: RequestContext,
    deal_id: int,
    from_stage: str | None,
    to_stage: str,
) -> None:
    """DB3: one row per stage a deal has been in, written for the first stage too."""
    connection.execute(
        insert(deal_stage_history).values(
            **stamp_new(
                ctx,
                deal_stage_history,
                {
                    "deal_id": deal_id,
                    "from_stage": from_stage,
                    "to_stage": to_stage,
                    "changed_at": ctx.now,
                },
            )
        )
    )


def change_stage(
    connection: Connection,
    ctx: RequestContext,
    deal_id: int,
    to_stage: str,
    *,
    probability: int | None = None,
) -> bool:
    """The only place a deal's stage changes (R6, DB3, AMB-10 to AMB-12).

    It sets the stage and the probability (the new stage's usual one unless `probability` is
    given), puts the card last in its new column, and writes the history row and the timeline
    line. Returns False, doing nothing, when the deal is already in that stage.
    """
    current = connection.execute(
        select(deals.c.stage).where(deals.c.id == deal_id, active(deals))
    ).first()
    if current is None:
        raise NotFound(WHAT)
    if current.stage == to_stage:
        return False
    connection.execute(
        update(deals)
        .where(deals.c.id == deal_id)
        .values(
            **stamp_changed(
                ctx,
                deals,
                {
                    "stage": to_stage,
                    "probability": STAGE_PROBABILITY[to_stage]
                    if probability is None
                    else probability,
                    "position": _next_position(connection, to_stage),
                },
            )
        )
    )
    _record_history(connection, ctx, deal_id, current.stage, to_stage)
    activities.record_stage_change(connection, ctx, deal_id, current.stage, to_stage)
    return True


def _column(
    connection: Connection, stage: str, *, excluding: int | None = None
) -> list[tuple[int, int]]:
    """The (id, position) of each active deal in a column, in board order."""
    query = (
        select(deals.c.id, deals.c.position)
        .where(deals.c.stage == stage, active(deals))
        .order_by(deals.c.position, deals.c.id)
    )
    if excluding is not None:
        query = query.where(deals.c.id != excluding)
    return [(row.id, row.position) for row in connection.execute(query)]


def _renumber(connection: Connection, stage: str, *, excluding: int) -> None:
    """A18: the gap between two neighbours ran out, so space the column out again, keeping its
    order. Only `position` changes, so those deals do not look as if they were edited."""
    for index, (deal_id, _position) in enumerate(_column(connection, stage, excluding=excluding)):
        connection.execute(
            update(deals).where(deals.c.id == deal_id).values(position=(index + 1) * POSITION_GAP)
        )


def _place(
    connection: Connection, ctx: RequestContext, deal_id: int, stage: str, before_id: int | None
) -> None:
    """A18, AMB-13: put a card in front of `before_id`, or last when it is omitted. The card takes
    a position between its new neighbours, and the column is renumbered only when there is no
    room between them."""
    for _attempt in range(2):
        others = _column(connection, stage, excluding=deal_id)
        if before_id is None:
            position = (others[-1][1] if others else 0) + POSITION_GAP
            break
        index = next(i for i, (other_id, _p) in enumerate(others) if other_id == before_id)
        after = others[index][1]
        if index == 0:
            position = after - POSITION_GAP
            break
        before = others[index - 1][1]
        if after - before >= 2:
            position = (before + after) // 2
            break
        _renumber(connection, stage, excluding=deal_id)
    else:  # pragma: no cover - a renumbered column always has room
        raise RuntimeError("Could not make room in the column.")
    connection.execute(
        update(deals)
        .where(deals.c.id == deal_id)
        .values(**stamp_changed(ctx, deals, {"position": position}))
    )


def move_deal(
    connection: Connection,
    ctx: RequestContext,
    deal_id: int,
    to_stage: str,
    before_id: int | None,
) -> None:
    """A13, A18, P3, P8: set a deal's stage and place it in the column. A new stage goes through
    `change_stage()`, so the probability, history and timeline follow (R6). A move inside the
    column only changes position (AMB-12)."""
    if to_stage not in STAGES:
        raise Invalid({"stage": "Choose one of the six stages."})
    if before_id is not None:
        if before_id == deal_id:
            raise Invalid({"before_id": "A card can't go in front of itself."})
        neighbour = connection.execute(
            select(deals.c.id).where(
                deals.c.id == before_id, deals.c.stage == to_stage, active(deals)
            )
        ).first()
        if neighbour is None:
            raise Invalid({"before_id": "That card isn't in this column."})
    change_stage(connection, ctx, deal_id, to_stage)  # 404 here if the deal is missing
    _place(connection, ctx, deal_id, to_stage, before_id)


def late_count(connection: Connection, ctx: RequestContext) -> int:
    """D2, R4: how many open deals are running late."""
    return int(
        connection.execute(
            select(func.count()).select_from(deals).where(active(deals), _late(ctx.today))
        ).scalar_one()
    )


def open_deals(connection: Connection, ctx: RequestContext) -> list[DealRead]:
    """Every open deal, in stage order and then board order (A12)."""
    rows = connection.execute(
        _select_read(ctx.today)
        .where(deals.c.stage.in_(OPEN_STAGES))
        .order_by(_stage_rank, deals.c.position, deals.c.id)
    ).all()
    return [_to_read(row) for row in rows]


def _list_query(ctx: RequestContext, params: ListParams) -> Select:
    query = _select_read(ctx.today)
    clause = search_filter(params.q, _SEARCHABLE)
    if clause is not None:
        query = query.where(clause)
    return query.order_by(*sort_clauses(params, _SORTABLE, ("close_date", "asc"), deals.c.id))


def find_deals(connection: Connection, ctx: RequestContext, params: ListParams) -> list[DealRead]:
    """The table's search (T1) for global search (A15): one page of matches, not counted."""
    return [_to_read(row) for row in fetch_rows(connection, _list_query(ctx, params), params)]


def list_deals(
    connection: Connection,
    ctx: RequestContext,
    params: ListParams,
    *,
    stage: str | None = None,
    late: bool | None = None,
    organization_id: int | None = None,
    contact_id: int | None = None,
) -> Page[DealRead]:
    if stage is not None and stage not in STAGES:
        raise Invalid({"stage": f"Stage must be one of: {', '.join(STAGES)}."})
    query = _list_query(ctx, params)
    if stage is not None:
        query = query.where(deals.c.stage == stage)
    if late:
        query = query.where(_late(ctx.today))
    if organization_id is not None:
        query = query.where(deals.c.organization_id == organization_id)
    if contact_id is not None:
        query = query.where(deals.c.contact_id == contact_id)
    rows, total = fetch_page(connection, query, params)
    return Page(
        items=[_to_read(row) for row in rows],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )


def get_deal(connection: Connection, ctx: RequestContext, deal_id: int) -> DealRead:
    row = connection.execute(_select_read(ctx.today).where(deals.c.id == deal_id)).first()
    if row is None:
        raise NotFound(WHAT)
    return _to_read(row)


def create_deal(connection: Connection, ctx: RequestContext, data: DealCreate) -> DealRead:
    sent = data.model_dump()
    sent["stage"] = sent["stage"] or "New"  # F-DEAL4
    values = _clean(sent)

    _check_organization(connection, values["organization_id"])
    if values.get("contact_id") is not None:
        _check_contact(connection, values["contact_id"], values["organization_id"])
    if values.get("probability") is None:
        values["probability"] = STAGE_PROBABILITY[values["stage"]]  # R6
    values["position"] = _next_position(connection, values["stage"])

    result = connection.execute(insert(deals).values(**stamp_new(ctx, deals, values)))
    if result.inserted_primary_key is None:  # pragma: no cover - SQLAlchemy always sets it here
        raise RuntimeError("The new deal has no id.")
    deal_id = int(result.inserted_primary_key[0])
    _record_history(connection, ctx, deal_id, None, values["stage"])  # AMB-11: no timeline line
    return get_deal(connection, ctx, deal_id)


def update_deal(
    connection: Connection, ctx: RequestContext, deal_id: int, data: DealUpdate
) -> DealRead:
    current = get_deal(connection, ctx, deal_id)  # 404 if missing or archived
    sent = data.model_dump(exclude_unset=True)
    values = _clean(sent)

    organization_id = values.get("organization_id", current.organization_id)
    if "organization_id" in values:
        _check_organization(connection, organization_id)
    # A19, checked whenever the organization or the contact is written. A stored contact that has
    # since been archived is left alone if the request doesn't mention it (AMB-15).
    if "contact_id" in values and values["contact_id"] is not None:
        _check_contact(connection, values["contact_id"], organization_id)
    elif "organization_id" in values and "contact_id" not in values and current.contact_id:
        _check_contact(connection, current.contact_id, organization_id)

    new_stage = values.pop("stage", None)
    stage_changes = new_stage is not None and new_stage != current.stage
    probability = values.pop("probability", None) if "probability" in values else None
    probability_sent = "probability" in sent and probability is not None
    if not stage_changes and probability_sent:
        values["probability"] = probability  # a hand edit with no stage change (R6)

    if values:
        connection.execute(
            update(deals)
            .where(deals.c.id == deal_id, active(deals))
            .values(**stamp_changed(ctx, deals, values))
        )
    if stage_changes and new_stage is not None:
        # AMB-10: a probability sent with the stage change wins; otherwise the stage's usual one.
        change_stage(connection, ctx, deal_id, new_stage, probability=probability)
    return get_deal(connection, ctx, deal_id)


def archive_preview(connection: Connection, deal_id: int) -> ArchiveCounts:
    return archive.preview(connection, deals, deal_id, WHAT)


def archive_deal(connection: Connection, ctx: RequestContext, deal_id: int) -> ArchiveCounts:
    return archive.archive(connection, ctx, deals, deal_id, WHAT)
