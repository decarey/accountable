"""The session token check (AU7), in plain Python so it can be tested without a server.

On Supabase, the token is checked against the project's published signing keys: the signature, its
expiry, the audience `authenticated` and this project's issuer. In local mode the backend signs its
own tokens for the made-up teammates (AU6), with a secret made fresh at each start, so nothing
issued locally can ever be used anywhere else. Each check gives the person's `Identity`, or raises
`Unauthorized`. The person comes from the token and from nothing else the request says.
"""

import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt

from app.config import supabase_url
from app.errors import Unauthorized

AUDIENCE = "authenticated"
LOCAL_ISSUER = "accountable-local"
LOCAL_SESSION = timedelta(hours=24)
# Supabase signs with an elliptic-curve or RSA key. HS256 is refused, so a token can't be forged
# by signing it with the public key as if it were a shared secret.
SUPABASE_ALGORITHMS = ["ES256", "RS256"]

_LOCAL_SECRET = secrets.token_bytes(32)
_jwks_clients: dict[str, jwt.PyJWKClient] = {}


@dataclass(frozen=True)
class Identity:
    """Who a valid token says the person is."""

    auth_id: str
    email: str
    display_name: str | None = None


def _jwks_client(base_url: str) -> jwt.PyJWKClient:
    """One client per project, which fetches the published keys once and keeps them."""
    if base_url not in _jwks_clients:
        _jwks_clients[base_url] = jwt.PyJWKClient(
            f"{base_url}/auth/v1/.well-known/jwks.json", cache_keys=True, lifespan=3600
        )
    return _jwks_clients[base_url]


def _display_name(claims: dict[str, Any]) -> str | None:
    """The Display name set in Supabase's dashboard, if there is one (AU5)."""
    metadata = claims.get("user_metadata") or {}
    for key in ("display_name", "full_name", "name"):
        value = metadata.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def _identity(claims: dict[str, Any]) -> Identity:
    subject, email = claims.get("sub"), claims.get("email")
    if not isinstance(subject, str) or not subject or not isinstance(email, str) or not email:
        raise Unauthorized()
    return Identity(auth_id=subject, email=email, display_name=_display_name(claims))


def verify_supabase_token(token: str) -> Identity:
    base_url = supabase_url()
    if not base_url:
        raise Unauthorized()
    try:
        key = _jwks_client(base_url).get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            key.key,
            algorithms=SUPABASE_ALGORITHMS,
            audience=AUDIENCE,
            issuer=f"{base_url}/auth/v1",
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except jwt.PyJWTError:
        raise Unauthorized() from None
    return _identity(claims)


def issue_local_token(identity: Identity, now: datetime | None = None) -> tuple[str, datetime]:
    """A session token for a made-up teammate (A21), and when it expires."""
    now = now or datetime.now(UTC)
    expires = now + LOCAL_SESSION
    claims = {
        "sub": identity.auth_id,
        "email": identity.email,
        "user_metadata": {"display_name": identity.display_name},
        "aud": AUDIENCE,
        "iss": LOCAL_ISSUER,
        "iat": int(now.timestamp()),
        "exp": int(expires.timestamp()),
    }
    return jwt.encode(claims, _LOCAL_SECRET, algorithm="HS256"), expires


def verify_local_token(token: str) -> Identity:
    try:
        claims = jwt.decode(
            token,
            _LOCAL_SECRET,
            algorithms=["HS256"],
            audience=AUDIENCE,
            issuer=LOCAL_ISSUER,
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except jwt.PyJWTError:
        raise Unauthorized() from None
    return _identity(claims)
