from datetime import date, datetime

from pydantic import BaseModel

from app.schemas.common import RecordId, UserRef, UtcDateTime


class ActivityCreate(BaseModel):
    """Only the shape is checked here. The rules and messages live in the service (F-ACT1 to 4)."""

    type: str = ""
    description: str = ""
    occurred_at: datetime | None = None  # defaults to now (F-ACT3)
    follow_up_date: date | None = None
    contact_id: RecordId | None = None
    deal_id: RecordId | None = None


class ActivityUpdate(BaseModel):
    """Only what is sent changes. `follow_up_date: null` clears the follow-up (AMB-20)."""

    type: str | None = None
    description: str | None = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    done: bool | None = None


class ActivityRef(BaseModel):
    """The contact or deal an entry belongs to, so a timeline can link to it (AMB-17)."""

    id: int
    name: str


class ActivityRead(BaseModel):
    id: int
    kind: str  # user or stage_change (AMB-41)
    type: str | None  # note, call or email; none for system entries
    description: str
    occurred_at: UtcDateTime
    follow_up_date: date | None
    done: bool
    # A follow-up that is open and dated before today (AMB-20).
    overdue: bool
    days_overdue: int
    contact_id: int | None
    contact: ActivityRef | None
    deal_id: int | None
    deal: ActivityRef | None
    created_at: UtcDateTime
    updated_at: UtcDateTime
    created_by: UserRef  # AU8, TL2, D7


class FollowUps(BaseModel):
    """A11: open follow-ups, oldest date first, and how many there are in all."""

    items: list[ActivityRead]
    total: int
