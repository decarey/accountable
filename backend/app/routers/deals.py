"""Deal routes (A2 to A7). Thin: check the input, call one service function, return."""

from typing import Annotated

from fastapi import APIRouter, Query

from app.deps import Ctx, Db, PathId, QueryId
from app.schemas.common import ArchiveCounts, Page
from app.schemas.deals import DealCreate, DealRead, DealUpdate
from app.services import deals as service
from app.services.listing import DEFAULT_PAGE_SIZE, make_params

router = APIRouter(prefix="/deals", tags=["deals"])


@router.get("")
def list_deals(
    db: Db,
    ctx: Ctx,
    q: str | None = None,
    sort: str | None = None,
    order: str | None = None,
    stage: str | None = None,
    late: bool | None = None,
    organization_id: QueryId = None,
    contact_id: QueryId = None,
    page: Annotated[int, Query()] = 1,
    page_size: Annotated[int, Query()] = DEFAULT_PAGE_SIZE,
) -> Page[DealRead]:
    return service.list_deals(
        db,
        ctx,
        make_params(q, sort, order, page, page_size),
        stage=stage,
        late=late,
        organization_id=organization_id,
        contact_id=contact_id,
    )


@router.post("", status_code=201)
def create_deal(db: Db, ctx: Ctx, data: DealCreate) -> DealRead:
    return service.create_deal(db, ctx, data)


@router.get("/{deal_id}")
def get_deal(db: Db, ctx: Ctx, deal_id: PathId) -> DealRead:
    return service.get_deal(db, ctx, deal_id)


@router.patch("/{deal_id}")
def update_deal(db: Db, ctx: Ctx, deal_id: PathId, data: DealUpdate) -> DealRead:
    return service.update_deal(db, ctx, deal_id, data)


@router.get("/{deal_id}/archive-preview")
def preview_archive_deal(db: Db, deal_id: PathId) -> ArchiveCounts:
    return service.archive_preview(db, deal_id)


@router.delete("/{deal_id}")
def archive_deal(db: Db, ctx: Ctx, deal_id: PathId) -> ArchiveCounts:
    return service.archive_deal(db, ctx, deal_id)
