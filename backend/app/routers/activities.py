"""Timeline and follow-up routes (A8 to A11). Thin: check the input, call one service function."""

from typing import Annotated

from fastapi import APIRouter, Query

from app.deps import Ctx, Db, PathId
from app.schemas.activities import ActivityCreate, ActivityRead, ActivityUpdate, FollowUps
from app.schemas.common import ArchiveCounts
from app.services import activities as service

router = APIRouter(tags=["activities"])


@router.get("/contacts/{contact_id}/activities")
def contact_activities(db: Db, ctx: Ctx, contact_id: PathId) -> list[ActivityRead]:
    return service.contact_timeline(db, ctx, contact_id)


@router.get("/deals/{deal_id}/activities")
def deal_activities(db: Db, ctx: Ctx, deal_id: PathId) -> list[ActivityRead]:
    return service.deal_timeline(db, ctx, deal_id)


@router.get("/organizations/{organization_id}/activities")
def organization_activities(db: Db, ctx: Ctx, organization_id: PathId) -> list[ActivityRead]:
    return service.organization_timeline(db, ctx, organization_id)


@router.post("/activities", status_code=201)
def create_activity(db: Db, ctx: Ctx, data: ActivityCreate) -> ActivityRead:
    return service.create_activity(db, ctx, data)


@router.patch("/activities/{activity_id}")
def update_activity(db: Db, ctx: Ctx, activity_id: PathId, data: ActivityUpdate) -> ActivityRead:
    return service.update_activity(db, ctx, activity_id, data)


@router.delete("/activities/{activity_id}")
def archive_activity(db: Db, ctx: Ctx, activity_id: PathId) -> ArchiveCounts:
    return service.archive_activity(db, ctx, activity_id)


@router.get("/follow-ups")
def follow_ups(
    db: Db, ctx: Ctx, limit: Annotated[int | None, Query(ge=1, le=500)] = None
) -> FollowUps:
    return service.list_follow_ups(db, ctx, limit)
