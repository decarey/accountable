"""Contact routes (A2 to A7). Thin: check the input, call one service function, return."""

from typing import Annotated

from fastapi import APIRouter, Query

from app.deps import Ctx, Db, PathId, QueryId
from app.schemas.common import ArchiveCounts, Page
from app.schemas.contacts import ContactCreate, ContactRead, ContactUpdate
from app.services import contacts as service
from app.services.listing import DEFAULT_PAGE_SIZE, make_params

router = APIRouter(prefix="/contacts", tags=["contacts"])


@router.get("")
def list_contacts(
    db: Db,
    q: str | None = None,
    sort: str | None = None,
    order: str | None = None,
    status: str | None = None,
    organization_id: QueryId = None,
    page: Annotated[int, Query()] = 1,
    page_size: Annotated[int, Query()] = DEFAULT_PAGE_SIZE,
) -> Page[ContactRead]:
    return service.list_contacts(
        db, make_params(q, sort, order, page, page_size), status, organization_id
    )


@router.post("", status_code=201)
def create_contact(db: Db, ctx: Ctx, data: ContactCreate) -> ContactRead:
    return service.create_contact(db, ctx, data)


@router.get("/{contact_id}")
def get_contact(db: Db, contact_id: PathId) -> ContactRead:
    return service.get_contact(db, contact_id)


@router.patch("/{contact_id}")
def update_contact(db: Db, ctx: Ctx, contact_id: PathId, data: ContactUpdate) -> ContactRead:
    return service.update_contact(db, ctx, contact_id, data)


@router.get("/{contact_id}/archive-preview")
def preview_archive_contact(db: Db, contact_id: PathId) -> ArchiveCounts:
    return service.archive_preview(db, contact_id)


@router.delete("/{contact_id}")
def archive_contact(db: Db, ctx: Ctx, contact_id: PathId) -> ArchiveCounts:
    return service.archive_contact(db, ctx, contact_id)
