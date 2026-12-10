"""Sign-in shapes (A20 to A22)."""

from typing import Literal

from pydantic import BaseModel

from app.schemas.common import UtcDateTime


class AuthConfig(BaseModel):
    """A20: how the browser signs in. Nothing here is secret: the publishable key is public."""

    mode: Literal["local", "supabase"]
    supabase_url: str | None = None
    publishable_key: str | None = None


class LocalSignIn(BaseModel):
    """A21: a made-up teammate's email and password (AU6)."""

    email: str = ""
    password: str = ""


class Session(BaseModel):
    access_token: str
    expires_at: UtcDateTime


class Me(BaseModel):
    """A22: the signed-in person."""

    id: int
    name: str
    email: str
    initials: str
