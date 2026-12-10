"""Archiving, and what it takes with it (R3, T6, A6, A7).

Which linked records an archive also archives is listed once, in ARCHIVE_LINKS. A new resource
registers its children here instead of editing an if-chain. Nothing is ever deleted: archiving sets
`archived_at` (R3), and archived rows are hidden everywhere by `active()`.
"""

from dataclasses import dataclass

from sqlalchemy import Column, Table, select, update
from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.scope import active, stamp_archived
from app.db.tables import activities, contacts, deals, organizations
from app.errors import NotFound
from app.schemas.common import ArchiveCounts


@dataclass(frozen=True)
class Link:
    """A child that goes with its parent: the child table, and its column pointing at the parent."""

    child: Table
    via: Column


# Archiving an organization archives its contacts, deals and activities. Archiving a contact or a
# deal archives its activities. (An activity on both a contact and a deal goes if either does.)
ARCHIVE_LINKS: dict[Table, tuple[Link, ...]] = {
    organizations: (
        Link(contacts, contacts.c.organization_id),
        Link(deals, deals.c.organization_id),
    ),
    contacts: (Link(activities, activities.c.contact_id),),
    deals: (Link(activities, activities.c.deal_id),),
}

# Tables with an archive flag that are not parents or children above, and why.
NOT_CASCADED = {
    "users": "the default user is never archived",
    "settings": "settings are not records a user archives",
    "deal_stage_history": "kept with its deal; every read joins through the deal's active() filter",
}

_CHUNK = 500  # keep well under SQLite's limit on bound parameters


def _chunks(ids: list[int]) -> list[list[int]]:
    return [ids[i : i + _CHUNK] for i in range(0, len(ids), _CHUNK)]


def collect(connection: Connection, root: Table, root_id: int, what: str) -> dict[Table, set[int]]:
    """Every active record that would be archived, by table, starting from one active record."""
    exists = connection.execute(select(root.c.id).where(root.c.id == root_id, active(root))).first()
    if exists is None:
        raise NotFound(what)
    found: dict[Table, set[int]] = {root: {root_id}}
    queue: list[tuple[Table, set[int]]] = [(root, {root_id})]
    while queue:
        table, ids = queue.pop()
        for link in ARCHIVE_LINKS.get(table, ()):
            seen = found.setdefault(link.child, set())
            new: set[int] = set()
            for chunk in _chunks(sorted(ids)):
                rows = connection.execute(
                    select(link.child.c.id).where(link.via.in_(chunk), active(link.child))
                )
                new |= set(rows.scalars()) - seen
            if new:
                seen |= new
                queue.append((link.child, new))
    return found


def counts_of(found: dict[Table, set[int]], root: Table) -> ArchiveCounts:
    """The linked records only, not the one being archived."""
    return ArchiveCounts(
        contacts=len(found.get(contacts, set())) if root is not contacts else 0,
        deals=len(found.get(deals, set())) if root is not deals else 0,
        activities=len(found.get(activities, set())) if root is not activities else 0,
    )


def preview(connection: Connection, root: Table, root_id: int, what: str) -> ArchiveCounts:
    """What archiving would also archive, without archiving anything (A7)."""
    return counts_of(collect(connection, root, root_id, what), root)


def archive(
    connection: Connection, ctx: RequestContext, root: Table, root_id: int, what: str
) -> ArchiveCounts:
    """Archive the record and everything linked to it, all in the request's transaction (A6)."""
    found = collect(connection, root, root_id, what)
    for table, ids in found.items():
        for chunk in _chunks(sorted(ids)):
            connection.execute(
                update(table)
                .where(table.c.id.in_(chunk), active(table))
                .values(**stamp_archived(ctx, table))
            )
    return counts_of(found, root)
