"""Case-insensitive text in SQL, for every alphabet (AMB-84).

SQLite's own `lower()` only folds A to Z, so "École" and "école" were different names and a search
for "école" missed "École". `fold()` is `lower()` everywhere, except on SQLite where it calls a
Unicode-aware function registered on each connection. Postgres's `lower()` already knows other
alphabets, so the move there needs no change.
"""

import unicodedata

from sqlalchemy import String
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.sql.expression import FunctionElement


class fold(FunctionElement[str]):  # noqa: N801 - reads like the SQL function it stands for
    """The text in lower case. Compare it with `fold_text(...)` of the other side."""

    type = String()
    name = "fold"
    inherit_cache = True


@compiles(fold)
def _fold_default(element: fold, compiler, **kw) -> str:  # pyright: ignore[reportUnusedFunction]
    return f"lower({compiler.process(element.clauses, **kw)})"


@compiles(fold, "sqlite")
def _fold_sqlite(element: fold, compiler, **kw) -> str:  # pyright: ignore[reportUnusedFunction]
    return f"unicode_lower({compiler.process(element.clauses, **kw)})"


class sort_key(FunctionElement[str]):  # noqa: N801 - reads like the SQL function it stands for
    """The text as it should be ordered: case ignored and accents set aside, so "École" sorts with
    "E" and not after "Z". For ORDER BY only; matching still tells "e" and "é" apart."""

    type = String()
    name = "sort_key"
    inherit_cache = True


@compiles(sort_key)
def _sort_key_default(element: sort_key, compiler, **kw) -> str:  # pyright: ignore[reportUnusedFunction]
    return f"lower({compiler.process(element.clauses, **kw)})"


@compiles(sort_key, "sqlite")
def _sort_key_sqlite(element: sort_key, compiler, **kw) -> str:  # pyright: ignore[reportUnusedFunction]
    return f"unicode_sort_key({compiler.process(element.clauses, **kw)})"


def fold_text(text: str) -> str:
    """The same rule in Python, for the value being compared with a `fold()` column."""
    return text.lower()


def _unicode_lower(value: object) -> str | None:
    return None if value is None else str(value).lower()


def _unicode_sort_key(value: object) -> str | None:
    if value is None:
        return None
    text = str(value).lower()
    if text.isascii():
        return text  # nothing to decompose or set aside, and most names are plain ASCII (QB1)
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def register_sqlite_functions(dbapi_connection) -> None:
    """Give a SQLite connection the functions `fold()` and `sort_key()` need."""
    dbapi_connection.create_function("unicode_lower", 1, _unicode_lower, deterministic=True)
    dbapi_connection.create_function("unicode_sort_key", 1, _unicode_sort_key, deterministic=True)
