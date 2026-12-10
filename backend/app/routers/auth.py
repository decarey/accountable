"""Sign-in routes (A20 to A22). The config and local sign-in are open; /me needs a session."""

from fastapi import APIRouter

from app.deps import Ctx, Db
from app.schemas.auth import AuthConfig, LocalSignIn, Me, Session
from app.services import users as service

open_router = APIRouter(tags=["auth"])
router = APIRouter(tags=["auth"])


@open_router.get("/auth/config")
def get_auth_config() -> AuthConfig:
    return service.auth_config()


@open_router.post("/auth/local")
def sign_in_locally(db: Db, data: LocalSignIn) -> Session:
    return service.local_sign_in(db, data.email, data.password)


@router.get("/me")
def get_me(db: Db, ctx: Ctx) -> Me:
    return service.me(db, ctx.user_id)
