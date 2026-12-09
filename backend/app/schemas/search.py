from pydantic import BaseModel

from app.schemas.contacts import ContactRead
from app.schemas.deals import DealRead
from app.schemas.organizations import OrganizationRead


class SearchResults(BaseModel):
    """A15: matches grouped by type, at most five in each (GS1)."""

    organizations: list[OrganizationRead]
    contacts: list[ContactRead]
    deals: list[DealRead]
