"""The dashboard route (A14)."""

from fastapi import APIRouter

from app.deps import Ctx, Db
from app.schemas.dashboard import DashboardRead
from app.services import dashboard as service

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard")
def get_dashboard(db: Db, ctx: Ctx) -> DashboardRead:
    return service.dashboard(db, ctx)
