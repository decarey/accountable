"""The search route (A15)."""

from fastapi import APIRouter

from app.deps import Ctx, Db
from app.schemas.search import SearchResults
from app.services import search as service

router = APIRouter(tags=["search"])


@router.get("/search")
def search(db: Db, ctx: Ctx, q: str = "") -> SearchResults:
    return service.search(db, ctx, q)
