"""The dependencies routers use, as short aliases. Kept outside routers/ so routers never
import db.

`scope="function"` makes the transaction end before the response is sent, so a change is committed
before the browser can ask for it again.
"""

from typing import Annotated

from fastapi import Depends, Path, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.engine import Connection

from app.auth import Identity, verify_local_token, verify_supabase_token
from app.config import auth_mode
from app.context import RequestContext, context_for
from app.db.engine import get_connection
from app.errors import Unauthorized
from app.schemas.common import MAX_ID
from app.services import users

Db = Annotated[Connection, Depends(get_connection, scope="function")]

_bearer = HTTPBearer(auto_error=False)


def get_identity(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> Identity:
    """AU7: who the session token says this is. A local token only counts in local mode, and a
    Supabase token only against Supabase."""
    if credentials is None or not credentials.credentials:
        raise Unauthorized()
    if auth_mode() == "local":
        return verify_local_token(credentials.credentials)
    return verify_supabase_token(credentials.credentials)


def get_context(db: Db, identity: Annotated[Identity, Depends(get_identity)]) -> RequestContext:
    """The person acting, taken from the token alone, added on their first request (AU5)."""
    return context_for(users.ensure_user(db, identity))


Ctx = Annotated[RequestContext, Depends(get_context)]
SignedInIdentity = Annotated[Identity, Depends(get_identity)]

# A record id in the path, or in an optional filter. Out of range reads as "not found" (404) in the
# path (see main.py) and as a bad value (422) in the query.
PathId = Annotated[int, Path(ge=1, le=MAX_ID)]
QueryId = Annotated[int | None, Query(ge=1, le=MAX_ID)]
