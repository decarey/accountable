"""The dashboard's figures and series, in one response (D2 to D7, A14).

The rules that are easy to get wrong are in the decisions file: which month a deal was won in
(AMB-6), what "reached a stage" means for the funnel (AMB-5), and the pipeline chart (AMB-7).
"""

from collections import defaultdict
from datetime import UTC, date

from sqlalchemy import func, select
from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.scope import active
from app.db.tables import OPEN_STAGES, deal_stage_history, deals
from app.schemas.dashboard import (
    DashboardRead,
    Figures,
    FunnelBand,
    MonthWon,
    StageTotal,
    WonThisMonth,
)
from app.services import activities, pipeline
from app.services import deals as deals_service

FOLLOW_UPS_SHOWN = 10
RECENT_SHOWN = 10
MONTHS = 12
FUNNEL_STAGES = (*OPEN_STAGES, "Won")  # AMB-5, in order


def _month_key(day: date) -> str:
    return f"{day.year:04d}-{day.month:02d}"


def last_months(today: date, count: int = MONTHS) -> list[str]:
    """The `count` months ending with the current one, oldest first."""
    year, month = today.year, today.month
    keys: list[str] = []
    for _ in range(count):
        keys.append(f"{year:04d}-{month:02d}")
        month -= 1
        if month == 0:
            year, month = year - 1, 12
    return keys[::-1]


def _won_by_month(connection: Connection, ctx: RequestContext) -> list[MonthWon]:
    """D3, AMB-6: a deal that is Won now counts in the month of its latest move to Won, in the
    server's local time. A deal that is no longer Won counts in no month."""
    latest = (
        select(
            deal_stage_history.c.deal_id,
            func.max(deal_stage_history.c.changed_at).label("won_at"),
        )
        .where(deal_stage_history.c.to_stage == "Won", active(deal_stage_history))
        .group_by(deal_stage_history.c.deal_id)
        .subquery()
    )
    rows = connection.execute(
        select(deals.c.value_cents, latest.c.won_at)
        .join(latest, latest.c.deal_id == deals.c.id)
        .where(deals.c.stage == "Won", active(deals))
    ).all()
    counts: dict[str, int] = defaultdict(int)
    values: dict[str, int] = defaultdict(int)
    for row in rows:
        local = row.won_at.replace(tzinfo=UTC).astimezone().date()
        counts[_month_key(local)] += 1
        values[_month_key(local)] += row.value_cents
    return [
        MonthWon(month=key, count=counts[key], value_cents=values[key])
        for key in last_months(ctx.today)
    ]


def _funnel(connection: Connection) -> list[FunnelBand]:
    """D4, AMB-5: each deal counts, with its whole value, in every band up to the highest stage it
    has reached. Lost is not a stage on the way, so a lost deal counts up to where it got to."""
    rank = {stage: index for index, stage in enumerate(FUNNEL_STAGES)}
    reached: dict[int, int] = {}
    current = connection.execute(
        select(deals.c.id, deals.c.stage, deals.c.value_cents).where(active(deals))
    ).all()
    value = {row.id: row.value_cents for row in current}
    for row in current:
        if row.stage in rank:
            reached[row.id] = rank[row.stage]
    history = connection.execute(
        select(deal_stage_history.c.deal_id, deal_stage_history.c.to_stage)
        .join(deals, deals.c.id == deal_stage_history.c.deal_id)
        .where(active(deals), active(deal_stage_history))
    )
    for row in history:
        if row.to_stage in rank:
            reached[row.deal_id] = max(reached.get(row.deal_id, -1), rank[row.to_stage])
    bands = []
    for stage, index in rank.items():
        ids = [deal_id for deal_id, highest in reached.items() if highest >= index]
        bands.append(
            FunnelBand(stage=stage, count=len(ids), value_cents=sum(value[i] for i in ids))
        )
    return bands


def dashboard(connection: Connection, ctx: RequestContext) -> DashboardRead:
    board = pipeline.board(connection, ctx)
    months = _won_by_month(connection, ctx)
    this_month = months[-1]
    return DashboardRead(
        figures=Figures(
            open_value_cents=board.totals.value_cents,
            expected_revenue_cents=board.totals.expected_revenue_cents,
            won_this_month=WonThisMonth(count=this_month.count, value_cents=this_month.value_cents),
            late_count=deals_service.late_count(connection, ctx),
        ),
        won_by_month=months,
        funnel=_funnel(connection),
        by_stage=[
            StageTotal(
                stage=column.stage,
                count=column.count,
                value_cents=column.value_cents,
                expected_revenue_cents=column.expected_revenue_cents,
            )
            for column in board.columns
        ],
        follow_ups=activities.list_follow_ups(connection, ctx, FOLLOW_UPS_SHOWN),
        recent_activity=activities.recent_activity(connection, ctx, RECENT_SHOWN),
    )
