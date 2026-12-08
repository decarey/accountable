"""The archive filter and the stamping helpers (R3, R7).

Every read goes through `active()`. Every insert and update goes through a `stamp_*` helper, so
owner and timestamps are set in one place.
"""

from typing import Any

from sqlalchemy import ColumnElement, Table

from app.context import RequestContext


def active(table: Table) -> ColumnElement[bool]:
    """R3: the one shared filter that hides archived rows."""
    return table.c.archived_at.is_(None)


def stamp_new(ctx: RequestContext, values: dict[str, Any]) -> dict[str, Any]:
    """R7: a new row gets the acting user as owner and the server's time."""
    return {
        **values,
        "owner_id": ctx.user_id,
        "created_at": ctx.now,
        "updated_at": ctx.now,
        "archived_at": None,
    }


def stamp_changed(ctx: RequestContext, values: dict[str, Any]) -> dict[str, Any]:
    """An update moves `updated_at`."""
    return {**values, "updated_at": ctx.now}


def stamp_archived(ctx: RequestContext) -> dict[str, Any]:
    """The values that archive a row: flagged, never erased."""
    return {"archived_at": ctx.now, "updated_at": ctx.now}
