"""The dependencies routers use, as short aliases. Kept outside routers/ so routers never
import db.

`scope="function"` makes the transaction end before the response is sent, so a change is committed
before the browser can ask for it again.
"""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.engine import Connection

from app.context import RequestContext, get_context
from app.db.engine import get_connection

Db = Annotated[Connection, Depends(get_connection, scope="function")]
Ctx = Annotated[RequestContext, Depends(get_context)]
