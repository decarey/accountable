from pydantic import BaseModel

from app.schemas.common import RecordId
from app.schemas.deals import DealRead


class MoveDeal(BaseModel):
    """A13: the stage a card was dropped in, and the card it now sits in front of (none: last)."""

    stage: str = ""
    before_id: RecordId | None = None


class PipelineTotals(BaseModel):
    count: int
    value_cents: int
    expected_revenue_cents: int


class PipelineColumn(PipelineTotals):
    stage: str
    deals: list[DealRead]


class PipelineRead(BaseModel):
    """A12: the four open columns in order, with the totals for each and for the whole board."""

    columns: list[PipelineColumn]
    totals: PipelineTotals
