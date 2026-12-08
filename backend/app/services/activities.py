"""Timeline entries. Phase 5 only needs the system entry a stage change writes (TL3);
the rest of the activity rules arrive with the activity API."""

from sqlalchemy import insert
from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.scope import stamp_new
from app.db.tables import activities


def record_stage_change(
    connection: Connection, ctx: RequestContext, deal_id: int, from_stage: str, to_stage: str
) -> None:
    """The timeline line for a stage change: "Moved from New to Qualified". Called only by
    `change_stage()`."""
    connection.execute(
        insert(activities).values(
            **stamp_new(
                ctx,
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
