"""The session token check (AU7), in plain Python so it can be tested without a server.

On Supabase, the token is checked against the project's published signing keys: the signature, its
expiry, the audience `authenticated` and this project's issuer. In local mode the backend signs its
own tokens for the made-up teammates (AU6), with a secret made for the local database and kept in
a private file beside it, so nothing issued locally can be used anywhere else, and a restart (or a
reload in development) doesn't end anyone's session (AU3). Each check gives the person's
`Identity`, or raises `Unauthorized`. The person comes from the token and from nothing else the
request says.
"""

import os
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import jwt

from app.config import local_session_key_file, supabase_url
from app.errors import SignInUnavailable, Unauthorized

AUDIENCE = "authenticated"
LOCAL_ISSUER = "accountable-local"
# A local session lasts a week, and the browser renews it once half of that has gone (A23), so it
# carries on while someone works, as a Supabase session does (AU3).
LOCAL_SESSION = timedelta(days=7)
# Supabase signs with an elliptic-curve or RSA key. HS256 is refused, so a token can't be forged
# by signing it with the public key as if it were a shared secret.
SUPABASE_ALGORITHMS = ["ES256", "RS256"]

_SECRET_BYTES = 32
_local_secrets: dict[str, bytes] = {}
_jwks_clients: dict[str, jwt.PyJWKClient] = {}


@dataclass(frozen=True)
class Identity:
    """Who a valid token says the person is."""

    auth_id: str
    email: str
    display_name: str | None = None


def _jwks_client(base_url: str) -> jwt.PyJWKClient:
    """One client per project, which keeps the published keys for an hour. PyJWT's own per-key
    cache is left off: it never expires, so a key Supabase has retired would stay trusted."""
    if base_url not in _jwks_clients:
        _jwks_clients[base_url] = jwt.PyJWKClient(
            f"{base_url}/auth/v1/.well-known/jwks.json", cache_keys=False, lifespan=3600
        )
    return _jwks_clients[base_url]


def _read_or_make_secret(path: Path) -> bytes:
    """The secret in `path`, made on first use, readable by its owner only (AMB-87)."""
    try:
        descriptor = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        secret = path.read_bytes()
        if len(secret) == _SECRET_BYTES:
            return secret
        path.unlink()  # unreadable or cut short: start again, which ends the local sessions
        return _read_or_make_secret(path)
    secret = secrets.token_bytes(_SECRET_BYTES)
    with os.fdopen(descriptor, "wb") as file:
        file.write(secret)
    return secret


def _local_secret() -> bytes:
    """The secret local sessions are signed with, one per local database."""
    path = local_session_key_file()
    where = str(path) if path else ""
    if where not in _local_secrets:
        _local_secrets[where] = (
            _read_or_make_secret(path) if path else secrets.token_bytes(_SECRET_BYTES)
        )
    return _local_secrets[where]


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
    except jwt.PyJWKClientConnectionError:
        # Supabase's keys couldn't be fetched. The token may well be good, so this is not a 401,
        # which would sign the person out: they can try again in a moment (AU3).
        raise SignInUnavailable() from None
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
    return jwt.encode(claims, _local_secret(), algorithm="HS256"), expires


def verify_local_token(token: str) -> Identity:
    try:
        claims = jwt.decode(
            token,
            _local_secret(),
            algorithms=["HS256"],
            audience=AUDIENCE,
            issuer=LOCAL_ISSUER,
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except jwt.PyJWTError:
        raise Unauthorized() from None
    return _identity(claims)
