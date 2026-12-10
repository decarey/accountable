"""Pieces every resource's schemas share: paging, archive counts, timestamps, and people."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field, PlainSerializer

# Ids are 32-bit integers (the largest a Postgres `integer` holds). Anything bigger cannot be a
# real record, and SQLite refuses numbers past 64 bits, so it is turned away at the edge.
MAX_ID = 2**31 - 1
RecordId = Annotated[int, Field(le=MAX_ID)]


def _utc_iso(value: datetime) -> str:
    """Stored timestamps are naive UTC. Send them with a trailing Z so browsers read UTC (AMB-3)."""
    return value.replace(microsecond=0).isoformat() + "Z"


UtcDateTime = Annotated[datetime, PlainSerializer(_utc_iso, return_type=str, when_used="json")]


class Page[T](BaseModel):
    """A page of a list (A2): the rows, the total across all pages, and where we are."""

    items: list[T]
    total: int
    page: int
    page_size: int


class ArchiveCounts(BaseModel):
    """How many linked records an archive hides, by kind (A6, A7, T6)."""

    contacts: int = 0
    deals: int = 0
    activities: int = 0


class UserRef(BaseModel):
    """A person, as a record names who added or last changed it (AU8)."""

    id: int
    name: str
