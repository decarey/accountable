"""Settings routes (A16): the signed-in person's own."""

from fastapi import APIRouter

from app.deps import Ctx, Db
from app.schemas.settings import SettingsRead, SettingsUpdate
from app.services import settings as service

router = APIRouter(tags=["settings"])


@router.get("/settings")
def get_settings(db: Db, ctx: Ctx) -> SettingsRead:
    return service.get_settings(db, ctx)


@router.patch("/settings")
def update_settings(db: Db, ctx: Ctx, data: SettingsUpdate) -> SettingsRead:
    return service.update_settings(db, ctx, data)
