"""The request context: who is acting, and what "today" is.

This is the one seam for sign-in later (the user id) and for fixing the date in tests (AMB-1).
Services take a context and never read the clock or the user themselves.
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime

DEFAULT_USER_ID = 1
DEFAULT_USER_NAME = "You"


@dataclass(frozen=True)
class RequestContext:
    user_id: int
    today: date  # the user's local date (AMB-1)
    now: datetime  # naive UTC, as stored (AMB-3)


def utc_now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def default_context() -> RequestContext:
    return RequestContext(user_id=DEFAULT_USER_ID, today=date.today(), now=utc_now())


def get_context() -> RequestContext:
    """The dependency routers use. Tests override it to fix the date."""
    return default_context()
