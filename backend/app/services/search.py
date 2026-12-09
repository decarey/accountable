"""Global search (GS1, A15): organizations, contacts and deals together, five of each at most.

It asks each resource's own list for its matches, so a record is found by the same fields as in
its table (AMB-27). With no text it returns the five most recently changed of each type. It shows
no totals, so it doesn't count every match (QB1).
"""

from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.schemas.search import SearchResults
from app.services import contacts, deals, organizations
from app.services.listing import make_params

PER_GROUP = 5


def search(connection: Connection, ctx: RequestContext, q: str = "") -> SearchResults:
    text = q.strip()
    # Recent first when nothing was typed; otherwise in name order, which reads predictably.
    params = make_params(
        text,
        sort="updated_at" if not text else "name",
        order="desc" if not text else "asc",
        page_size=PER_GROUP,
    )
    return SearchResults(
        organizations=organizations.find_organizations(connection, params),
        contacts=contacts.find_contacts(connection, params),
        deals=deals.find_deals(connection, ctx, params),
    )
