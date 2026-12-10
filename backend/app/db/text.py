"""Case-insensitive text in SQL, for every alphabet (AMB-84).

SQLite's own `lower()` only folds A to Z, so "École" and "école" were different names and a search
for "école" missed "École". On SQLite, `fold()` and `sort_key()` call Unicode-aware functions
registered on each connection. On Postgres (Supabase) they are plain SQL that gives the same
answers (R10): the database's own locale may fold only A to Z, so `fold()` lowers through the ICU
collation, which knows every alphabet, and `sort_key()` decomposes the letters and drops the same
combining marks as the Python version, then compares code points, as SQLite does.
"""

import re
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


@compiles(fold, "postgresql")
def _fold_postgres(element: fold, compiler, **kw) -> str:  # pyright: ignore[reportUnusedFunction]
    return f'lower(({compiler.process(element.clauses, **kw)}) COLLATE "und-x-icu")'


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


# The combining marks a sort sets aside, on both databases (R10): the accents of Latin, Greek and
# Cyrillic names, their extensions and supplement, those for symbols, and half marks. Marks in
# other scripts (Hebrew vowel points, for one) are kept, because Postgres has no test for "any
# combining mark" and the two databases must order names the same way.
_COMBINING_MARKS = "[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]"
_COMBINING_MARK = re.compile(_COMBINING_MARKS)


@compiles(sort_key, "postgresql")
def _sort_key_postgres(element: sort_key, compiler, **kw) -> str:  # pyright: ignore[reportUnusedFunction]
    text = compiler.process(element.clauses, **kw)
    lowered = f'lower(({text}) COLLATE "und-x-icu")'
    return (
        f"(regexp_replace(normalize({lowered}, NFKD), '{_COMBINING_MARKS}', '', 'g') COLLATE \"C\")"
    )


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
    return _COMBINING_MARK.sub("", unicodedata.normalize("NFKD", text))


def register_sqlite_functions(dbapi_connection) -> None:
    """Give a SQLite connection the functions `fold()` and `sort_key()` need."""
    dbapi_connection.create_function("unicode_lower", 1, _unicode_lower, deterministic=True)
    dbapi_connection.create_function("unicode_sort_key", 1, _unicode_sort_key, deterministic=True)
