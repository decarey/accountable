"""Checks that more than one resource's rules share: what counts as text, and which dates make
sense. Each resource's `_clean` calls these, so a rule has one owner (AMB-85, AMB-86)."""

import unicodedata
from datetime import date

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
