from pydantic import BaseModel

from app.schemas.activities import ActivityRead, FollowUps


class WonThisMonth(BaseModel):
    count: int
    value_cents: int


class Figures(BaseModel):
    open_value_cents: int  # D2: open pipeline value
    expected_revenue_cents: int  # R5, summed over open deals
    won_this_month: WonThisMonth
    late_count: int  # R4


class MonthWon(BaseModel):
    month: str  # YYYY-MM
    count: int
    value_cents: int


class FunnelBand(BaseModel):
    stage: str  # New, Qualified, Proposal, Negotiation, Won
    count: int
    value_cents: int


class StageTotal(BaseModel):
    stage: str
    count: int
    value_cents: int
    expected_revenue_cents: int


class DashboardRead(BaseModel):
    """A14: every dashboard figure and series in one response."""

    figures: Figures
    won_by_month: list[MonthWon]  # D3: last 12 months, oldest first
    funnel: list[FunnelBand]  # D4
    by_stage: list[StageTotal]  # D5
    follow_ups: FollowUps  # D6: the first 10 and how many there are
    recent_activity: list[ActivityRead]  # D7
