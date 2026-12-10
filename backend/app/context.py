"""The request context: who is acting, and what "today" is.

The person comes from the request's session token (see deps.py and AU7), and "today" is the
server's local date (R2). Services take a context and never read the clock or the user themselves.
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime

# DB5: user 1 added the sample data, and can never sign in.
SAMPLE_DATA_USER_ID = 1
SAMPLE_DATA_USER_NAME = "Sample data"


@dataclass(frozen=True)
class RequestContext:
    user_id: int
    today: date  # the server's local date (R2, AMB-1)
    now: datetime  # naive UTC, as stored (AMB-3)


def utc_now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def context_for(user_id: int) -> RequestContext:
    """The context for a person acting now."""
    return RequestContext(user_id=user_id, today=date.today(), now=utc_now())


def sample_data_context() -> RequestContext:
    """The context the sample data is added in (SD1)."""
    return context_for(SAMPLE_DATA_USER_ID)
