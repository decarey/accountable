"""The dependencies routers use, as short aliases. Kept outside routers/ so routers never
import db.

`scope="function"` makes the transaction end before the response is sent, so a change is committed
before the browser can ask for it again.
"""

from typing import Annotated

from fastapi import Depends, Path, Query
from sqlalchemy.engine import Connection

from app.context import RequestContext, get_context
from app.db.engine import get_connection
from app.schemas.common import MAX_ID

Db = Annotated[Connection, Depends(get_connection, scope="function")]
Ctx = Annotated[RequestContext, Depends(get_context)]

# A record id in the path, or in an optional filter. Out of range reads as "not found" (404) in the
# path (see main.py) and as a bad value (422) in the query.
PathId = Annotated[int, Path(ge=1, le=MAX_ID)]
QueryId = Annotated[int | None, Query(ge=1, le=MAX_ID)]
