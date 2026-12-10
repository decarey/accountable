from pydantic import BaseModel

from app.schemas.common import RecordId, UserRef, UtcDateTime


class ContactCreate(BaseModel):
    """Only the shape is checked here. The rules and messages live in the service (F-CON1 to 6)."""

    name: str = ""
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    status: str | None = None  # defaults to lead (F-CON6)
    organization_id: RecordId | None = None


class ContactUpdate(BaseModel):
    """Every field optional: only what is sent changes."""

    name: str | None = None
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    status: str | None = None
    organization_id: RecordId | None = None


class OrganizationRef(BaseModel):
    id: int
    name: str


class ContactRead(BaseModel):
    id: int
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    status: str
    organization_id: int | None
    organization: OrganizationRef | None
    deal_count: int  # active deals naming this contact as the main contact (A4)
    created_at: UtcDateTime
    updated_at: UtcDateTime
    created_by: UserRef  # AU8
    # AU8: changed by anyone since it was added. The timestamps are sent to the second, so two
    # within one second can't tell this.
    changed: bool
    updated_by: UserRef
