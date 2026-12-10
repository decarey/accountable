from datetime import date

from pydantic import BaseModel

from app.schemas.common import RecordId, UserRef, UtcDateTime
from app.schemas.contacts import OrganizationRef


class ContactRef(BaseModel):
    id: int
    name: str


class DealCreate(BaseModel):
    """Only the shape is checked here. The rules and messages live in the service (F-DEAL1 to 7)."""

    name: str = ""
    organization_id: RecordId | None = None
    contact_id: RecordId | None = None
    stage: str | None = None  # defaults to New (F-DEAL4)
    value_cents: int | None = None
    probability: int | None = None  # defaults to the stage's (R6)
    close_date: date | None = None


class DealUpdate(BaseModel):
    """Every field optional: only what is sent changes."""

    name: str | None = None
    organization_id: RecordId | None = None
    contact_id: RecordId | None = None
    stage: str | None = None
    value_cents: int | None = None
    probability: int | None = None
    close_date: date | None = None


class DealRead(BaseModel):
    id: int
    name: str
    organization_id: int
    organization: OrganizationRef | None
    contact_id: int | None  # null while the contact is archived (AMB-15)
    contact: ContactRef | None
    stage: str
    value_cents: int
    probability: int
    expected_revenue_cents: int  # R5, computed here so the screens never do the sum
    close_date: date | None
    is_late: bool  # R4, computed here so the screens never do the sum
    position: int
    created_at: UtcDateTime
    updated_at: UtcDateTime
    created_by: UserRef  # AU8
    # AU8: changed by anyone since it was added. The timestamps are sent to the second, so two
    # within one second can't tell this.
    changed: bool
    updated_by: UserRef
