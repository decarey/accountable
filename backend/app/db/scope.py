"""The archive filter and the stamping helpers (R3, R7).

Every read goes through `active()`. Every insert and update goes through a `stamp_*` helper, so
who and when are set in one place, always from the request's context (R7).
"""

from typing import Any

from sqlalchemy import ColumnElement, Table

from app.context import RequestContext


def active(table: Table) -> ColumnElement[bool]:
    """R3: the one shared filter that hides archived rows."""
    return table.c.archived_at.is_(None)


def _changed_by(ctx: RequestContext, table: Table) -> dict[str, Any]:
    """Who last changed the row, on the tables that record it (R7, DB1)."""
    return {"updated_by_id": ctx.user_id} if "updated_by_id" in table.c else {}


def stamp_new(ctx: RequestContext, table: Table, values: dict[str, Any]) -> dict[str, Any]:
    """R7: a new row is added by the acting person, at the server's time."""
    return {
        **values,
        "owner_id": ctx.user_id,
        **_changed_by(ctx, table),
        "created_at": ctx.now,
        "updated_at": ctx.now,
        "archived_at": None,
    }


def stamp_changed(ctx: RequestContext, table: Table, values: dict[str, Any]) -> dict[str, Any]:
    """An update moves `updated_at`, and records who made it."""
    return {**values, **_changed_by(ctx, table), "updated_at": ctx.now}


def stamp_archived(ctx: RequestContext, table: Table) -> dict[str, Any]:
    """The values that archive a row: flagged, never erased. An archive is a change (R7)."""
    return {"archived_at": ctx.now, **_changed_by(ctx, table), "updated_at": ctx.now}
