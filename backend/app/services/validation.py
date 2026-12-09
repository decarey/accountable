"""Checks that more than one resource's rules share: what counts as text, and which dates make
sense. Each resource's `_clean` calls these, so a rule has one owner (AMB-85, AMB-86)."""

import unicodedata
from collections.abc import Callable
from datetime import date
from typing import Any

from app.errors import Invalid

# A date outside this range is a typing slip (year 26 for 2026), not a real date for a sales record.
MIN_DATE = date(1990, 1, 1)
MAX_DATE = date(2100, 12, 31)
DATE_MESSAGE = f"Enter a date between {MIN_DATE.year} and {MAX_DATE.year}."

CONTROL_MESSAGE = "Remove tabs, line breaks and other control characters."

# Characters that show nothing: control, format (such as a zero-width space) and space separators.
_INVISIBLE = {"Cc", "Cf", "Zs", "Zl", "Zp"}


def date_problem(value: date | None) -> str | None:
    """The message for a date that is out of range, or None when it is fine or absent."""
    if value is not None and not MIN_DATE <= value <= MAX_DATE:
        return DATE_MESSAGE
    return None


def tidy(value: str | None, *, multiline: bool = False) -> tuple[str, str | None]:
    """Trim a text value. Returns (text, problem).

    A control character (a NUL byte, an escape) is a problem: it is never typed on purpose and some
    databases refuse it. In a multi-line field a line break and a tab are allowed. A value with
    nothing visible in it, such as a lone zero-width space, comes back empty, so a required field
    treats it as missing.
    """
    text = (value or "").strip()
    allowed = "\n\r\t" if multiline else ""
    if any(unicodedata.category(ch) == "Cc" and ch not in allowed for ch in text):
        return text, CONTROL_MESSAGE
    if all(unicodedata.category(ch) in _INVISIBLE for ch in text):
        return "", None
    return text, None


# A field rule takes the value that was sent and returns (cleaned value, problem or None).
Rule = Callable[[Any], tuple[Any, str | None]]


def apply_rules(values: dict[str, Any], rules: dict[str, Rule]) -> dict[str, Any]:
    """Run each field's rule on the fields that were sent. Returns the cleaned values, or raises
    Invalid with every field's problem at once."""
    problems: dict[str, str] = {}
    cleaned: dict[str, Any] = {}
    for field, rule in rules.items():
        if field not in values:
            continue
        value, problem = rule(values[field])
        if problem is None:
            cleaned[field] = value
        else:
            problems[field] = problem
    if problems:
        raise Invalid(problems)
    return cleaned


def name_rule(noun: str, limit: int) -> Rule:
    """The required name every record has: tidy, not empty, and at most `limit` characters."""

    def rule(value: str | None) -> tuple[str, str | None]:
        name, problem = tidy(value)
        if problem:
            return name, problem
        if not name:
            return name, f"Add a name for this {noun}."
        if len(name) > limit:
            return name, f"Use {limit} characters or fewer."
        return name, None

    return rule


def keep(value: Any) -> tuple[Any, None]:
    """A field whose rule lives elsewhere (an id checked against the database): kept as sent."""
    return value, None
