"""The board: open deals by column, with totals (P1, A12), and the move behind a drop (A13)."""

from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.tables import OPEN_STAGES
from app.schemas.pipeline import MoveDeal, PipelineColumn, PipelineRead, PipelineTotals
from app.services import deals


def board(connection: Connection, ctx: RequestContext) -> PipelineRead:
    """A12: the four open columns in position order. Won and Lost deals are not on the board."""
    open_deals = deals.open_deals(connection, ctx)
    columns = []
    for stage in OPEN_STAGES:
        cards = [deal for deal in open_deals if deal.stage == stage]
        columns.append(
            PipelineColumn(
                stage=stage,
                count=len(cards),
                value_cents=sum(card.value_cents for card in cards),
                expected_revenue_cents=sum(card.expected_revenue_cents for card in cards),
                deals=cards,
            )
        )
    return PipelineRead(
        columns=columns,
        totals=PipelineTotals(
            count=sum(column.count for column in columns),
            value_cents=sum(column.value_cents for column in columns),
            expected_revenue_cents=sum(column.expected_revenue_cents for column in columns),
        ),
    )


def move(connection: Connection, ctx: RequestContext, deal_id: int, data: MoveDeal) -> PipelineRead:
    """A13: move a deal, then answer with the fresh board."""
    deals.move_deal(connection, ctx, deal_id, data.stage, data.before_id)
    return board(connection, ctx)
