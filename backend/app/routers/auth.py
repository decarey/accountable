"""Sign-in routes (A20 to A23). The config and local sign-in are open; the rest need a session."""

from fastapi import APIRouter

from app.deps import Ctx, Db, SignedInIdentity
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


@router.post("/auth/local/renew")
def renew_local_session(identity: SignedInIdentity) -> Session:
    return service.renew_local_session(identity)
