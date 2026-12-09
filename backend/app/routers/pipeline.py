"""Board routes (A12, A13). Thin: check the input, call one service function."""

from fastapi import APIRouter

from app.deps import Ctx, Db, PathId
from app.schemas.pipeline import MoveDeal, PipelineRead
from app.services import pipeline as service

router = APIRouter(tags=["pipeline"])


@router.get("/pipeline")
def get_pipeline(db: Db, ctx: Ctx) -> PipelineRead:
    return service.board(db, ctx)


@router.post("/deals/{deal_id}/move")
def move_deal(db: Db, ctx: Ctx, deal_id: PathId, data: MoveDeal) -> PipelineRead:
    return service.move(db, ctx, deal_id, data)
