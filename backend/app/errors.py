"""Domain errors. Services raise these; only main.py turns them into HTTP responses (A17)."""


class DomainError(Exception):
    """Base class, so main.py can catch every domain error in one place."""


class NotFound(DomainError):
    """The record does not exist, or it is archived."""

    def __init__(self, what: str = "record") -> None:
        self.what = what
        super().__init__(f"We can't find that {what}.")


class Duplicate(DomainError):
    """An exact duplicate: the same organization name or contact email (F-GEN2)."""

    def __init__(self, message: str, existing_id: int) -> None:
        self.existing_id = existing_id
        super().__init__(message)


class Invalid(DomainError):
    """A value the rules refuse. `fields` maps a field name to the message shown beside it."""

    def __init__(
        self, fields: dict[str, str], message: str = "Please fix the marked fields."
    ) -> None:
        self.fields = fields
        super().__init__(message)


class Unauthorized(DomainError):
    """No session token, or one that is expired, badly signed or from anywhere else (A17, AU7)."""

    def __init__(self, message: str = "Sign in to continue.") -> None:
        super().__init__(message)


class SignInUnavailable(DomainError):
    """The sign-in service's keys can't be fetched just now, so a token can't be checked (AU7)."""

    def __init__(self) -> None:
        super().__init__("We can't check your sign-in just now. Try again in a moment.")
