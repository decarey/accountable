from pydantic import BaseModel

from app.schemas.common import UserRef, UtcDateTime


class OrganizationCreate(BaseModel):
    """Only the shape is checked here. The rules and messages live in the service (F-ORG1 to 4)."""

    name: str = ""
    website: str | None = None
    industry: str | None = None
    notes: str | None = None


class OrganizationUpdate(BaseModel):
    """Every field optional: only what is sent changes."""

    name: str | None = None
    website: str | None = None
    industry: str | None = None
    notes: str | None = None


class OrganizationRead(BaseModel):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    contact_count: int  # active contacts (TC1)
    open_deal_count: int  # active deals in an open stage (TC1)
    created_at: UtcDateTime
    updated_at: UtcDateTime
    created_by: UserRef  # AU8
    # AU8: changed by anyone since it was added. The timestamps are sent to the second, so two
    # within one second can't tell this.
    changed: bool
    updated_by: UserRef
