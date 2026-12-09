"""Search, sort and paging for every list, in one place (T1 to T3, A2).

A resource's service says which columns can be searched and sorted. This module does the rest,
so organizations, contacts and deals behave the same way.
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from sqlalchemy import ColumnElement, Row, Select, String, func, or_, select
from sqlalchemy.engine import Connection

from app.db.text import fold, fold_text, sort_key
from app.errors import Invalid

MAX_PAGE_SIZE = 100
MAX_QUERY_LENGTH = 200  # SQLite refuses a LIKE pattern past 50,000 bytes; nobody types more
MAX_PAGE = 1_000_000  # far past any real list, and keeps the offset a sane number
DEFAULT_PAGE_SIZE = 25  # DEC5


@dataclass(frozen=True)
class ListParams:
    q: str = ""
    sort: str | None = None
    order: str | None = None  # None means the default column's own direction
    page: int = 1
    page_size: int = DEFAULT_PAGE_SIZE

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size


def make_params(
    q: str | None = None,
    sort: str | None = None,
    order: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
) -> ListParams:
    """Check the paging inputs and tidy the search text."""
    fields: dict[str, str] = {}
    if order not in (None, "asc", "desc"):
        fields["order"] = "Order must be asc or desc."
    if not 1 <= page <= MAX_PAGE:
        fields["page"] = f"Page must be between 1 and {MAX_PAGE:,}."
    if not 1 <= page_size <= MAX_PAGE_SIZE:
        fields["page_size"] = f"Page size must be between 1 and {MAX_PAGE_SIZE}."
    text = (q or "").strip()
    if len(text) > MAX_QUERY_LENGTH:
        fields["q"] = f"Search for {MAX_QUERY_LENGTH} characters or fewer."
    if fields:
        raise Invalid(fields)
    return ListParams(text, sort or None, order or None, page, page_size)


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def search_filter(q: str, columns: Sequence[ColumnElement[Any]]) -> ColumnElement[bool] | None:
    """Case-insensitive 'contains' across several columns (T1). No search text means no filter."""
    if not q:
        return None
    pattern = f"%{_escape_like(fold_text(q))}%"
    return or_(*(fold(column).like(pattern, escape="\\") for column in columns))


def sort_clauses(
    params: ListParams,
    sortable: Mapping[str, ColumnElement[Any]],
    default: tuple[str, str],
    tie_breaker: ColumnElement[Any],
) -> list[ColumnElement[Any]]:
    """ORDER BY for the chosen column, or the default (T2). Empty values go last in both
    directions, and ties break on the id so paging is stable (AMB-9)."""
    if params.sort:
        key, direction = params.sort, params.order or "asc"
    else:
        key, direction = default[0], params.order or default[1]
    if key not in sortable:
        raise Invalid({"sort": f"You can sort by: {', '.join(sortable)}."})
    column = sortable[key]
    if isinstance(getattr(column, "type", None), String):
        column = sort_key(column)  # "acme" sorts with "Acme", "École" with "E" (AMB-84)
    ordered = column.desc().nulls_last() if direction == "desc" else column.asc().nulls_last()
    return [ordered, tie_breaker.asc()]


def fetch_rows(connection: Connection, query: Select, params: ListParams) -> list[Row[Any]]:
    """The rows for the page, without counting the rest (global search shows no totals)."""
    return list(connection.execute(query.limit(params.page_size).offset(params.offset)).all())


def fetch_page(
    connection: Connection, query: Select, params: ListParams
) -> tuple[list[Row[Any]], int]:
    """The rows for the page, and the total number of rows across every page."""
    total = connection.execute(select(func.count()).select_from(query.order_by(None).subquery()))
    return fetch_rows(connection, query, params), total.scalar_one()
