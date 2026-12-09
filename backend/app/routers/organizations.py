"""Organization routes (A2 to A7). Thin: check the input, call one service function, return."""

from typing import Annotated

from fastapi import APIRouter, Query

from app.deps import Ctx, Db, PathId
from app.schemas.common import ArchiveCounts, Page
from app.schemas.organizations import OrganizationCreate, OrganizationRead, OrganizationUpdate
from app.services import organizations as service
from app.services.listing import DEFAULT_PAGE_SIZE, make_params

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.get("")
def list_organizations(
    db: Db,
    q: str | None = None,
    sort: str | None = None,
    order: str | None = None,
    page: Annotated[int, Query()] = 1,
    page_size: Annotated[int, Query()] = DEFAULT_PAGE_SIZE,
) -> Page[OrganizationRead]:
    return service.list_organizations(db, make_params(q, sort, order, page, page_size))


@router.post("", status_code=201)
def create_organization(db: Db, ctx: Ctx, data: OrganizationCreate) -> OrganizationRead:
    return service.create_organization(db, ctx, data)


@router.get("/industries")
def list_industries(db: Db) -> list[str]:
    return service.industries(db)


@router.get("/{organization_id}")
def get_organization(db: Db, organization_id: PathId) -> OrganizationRead:
    return service.get_organization(db, organization_id)


@router.patch("/{organization_id}")
def update_organization(
    db: Db, ctx: Ctx, organization_id: PathId, data: OrganizationUpdate
) -> OrganizationRead:
    return service.update_organization(db, ctx, organization_id, data)


@router.get("/{organization_id}/archive-preview")
def preview_archive_organization(db: Db, organization_id: PathId) -> ArchiveCounts:
    return service.archive_preview(db, organization_id)


@router.delete("/{organization_id}")
def archive_organization(db: Db, ctx: Ctx, organization_id: PathId) -> ArchiveCounts:
    return service.archive_organization(db, ctx, organization_id)
