"""People (AU5, AU6, DB5): who signs in, their name and initials, and the made-up teammates.

A person is added the first time the backend sees a valid token for them, and their name and email
are brought up to date from the token after that. Locally, three made-up teammates sign in with one
made-up password; the shared app never has them.
"""

import hmac
import re
from typing import Any

from sqlalchemy import Join, Label, Table, insert, select, update
from sqlalchemy.engine import Connection
from sqlalchemy.exc import IntegrityError
from sqlalchemy.sql.expression import FromClause

from app.auth import Identity, issue_local_token
from app.config import auth_mode, publishable_key, supabase_url
from app.context import utc_now
from app.db.tables import users
from app.errors import NotFound, Unauthorized
from app.schemas.auth import AuthConfig, Me, Session
from app.schemas.common import UserRef

# AU6: never a real person's password, and never offered by the shared app (RUN4).
LOCAL_PASSWORD = "accountable"


LOCAL_TEAMMATES = (
    Identity("local:sam", "sam@example.com", "Sam Patel"),
    Identity("local:jo", "jo@example.com", "Jo Chen"),
    Identity("local:alex", "alex@example.com", "Alex Rivera"),
)

_WORD_BREAKS = re.compile(r"[\s._\-]+")

# Who added a record and who last changed it, joined in by the reads that name them (AU8). A
# person always shows under their current name.
_added_by = users.alias("added_by")
_changed_by = users.alias("changed_by")


def name_for(identity: Identity) -> str:
    """The Display name, or else the part of the email before the `@` (AU5)."""
    if identity.display_name and identity.display_name.strip():
        return identity.display_name.strip()[:120]
    return identity.email.split("@", 1)[0][:120]


def initials(name: str) -> str:
    """SH8: the first letters of the first two words, split at spaces, dots, hyphens and
    underscores. "Sam Patel" is SP, "jo.chen" is JC and "Ana" is A."""
    words = [word for word in _WORD_BREAKS.split(name) if word]
    return "".join(word[0] for word in words[:2]).upper()


def join_who(source: FromClause, table: Table, *, changed: bool = True) -> Join:
    """`source` with the people who added and last changed `table`'s rows joined on."""
    joined = source.join(_added_by, _added_by.c.id == table.c.owner_id)
    if changed:
        joined = joined.join(_changed_by, _changed_by.c.id == table.c.updated_by_id)
    return joined


def who_columns(*, changed: bool = True) -> list[Label[Any]]:
    """The columns `who_of` reads, for a select over `join_who`."""
    columns = [_added_by.c.id.label("added_by_id"), _added_by.c.name.label("added_by_name")]
    if changed:
        columns += [
            _changed_by.c.id.label("changed_by_id"),
            _changed_by.c.name.label("changed_by_name"),
        ]
    return columns


def added_by(data: Any) -> UserRef:
    return UserRef(id=data["added_by_id"], name=data["added_by_name"])


def changed_by(data: Any) -> UserRef:
    return UserRef(id=data["changed_by_id"], name=data["changed_by_name"])


def was_changed(data: Any) -> bool:
    """AU8: whether anyone has changed the record since it was added, to the microsecond."""
    return data["updated_at"] != data["created_at"]


def ensure_user(connection: Connection, identity: Identity) -> int:
    """AU5: the person's user id, adding them on their first request and keeping their name and
    email in step with their sign-in."""
    name = name_for(identity)
    row = connection.execute(
        select(users.c.id, users.c.name, users.c.email).where(users.c.auth_id == identity.auth_id)
    ).first()
    now = utc_now()
    if row is None:
        try:
            # A first sign-in sends several requests at once. If another one adds the person
            # first, the unique auth_id refuses this one, and the row it added is used instead.
            with connection.begin_nested():
                result = connection.execute(
                    insert(users).values(
                        auth_id=identity.auth_id,
                        email=identity.email,
                        name=name,
                        created_at=now,
                        updated_at=now,
                    )
                )
        except IntegrityError:
            return ensure_user(connection, identity)
        if result.inserted_primary_key is None:  # pragma: no cover - always set for an insert
            raise RuntimeError("The new user has no id.")
        return int(result.inserted_primary_key[0])
    if (row.name, row.email) != (name, identity.email):
        connection.execute(
            update(users)
            .where(users.c.id == row.id)
            .values(name=name, email=identity.email, updated_at=now)
        )
    return int(row.id)


def ensure_local_teammates(connection: Connection) -> None:
    """AU6: a local database always has the made-up teammates, an existing one included."""
    for teammate in LOCAL_TEAMMATES:
        ensure_user(connection, teammate)


def check_local_password(email: str, password: str) -> Identity | None:
    """The teammate this email and password sign in, or None (AU6)."""
    wanted = email.strip().lower()
    for teammate in LOCAL_TEAMMATES:
        if teammate.email == wanted and hmac.compare_digest(
            password.encode(), LOCAL_PASSWORD.encode()
        ):
            return teammate
    return None


def auth_config() -> AuthConfig:
    """A20: how the browser signs in. Only public values."""
    if auth_mode() == "local":
        return AuthConfig(mode="local")
    return AuthConfig(
        mode="supabase", supabase_url=supabase_url(), publishable_key=publishable_key()
    )


def local_sign_in(connection: Connection, email: str, password: str) -> Session:
    """A21: a session for a made-up teammate. Only in local mode: the shared app has no such
    route (RUN4)."""
    if auth_mode() != "local":
        raise NotFound("page")
    teammate = check_local_password(email, password)
    if teammate is None:
        raise Unauthorized("That email and password don't match.")
    ensure_user(connection, teammate)
    token, expires = issue_local_token(teammate)
    return Session(access_token=token, expires_at=expires.replace(tzinfo=None))


def renew_local_session(identity: Identity) -> Session:
    """A23: a fresh session for whoever the current local token names, so a local session carries
    on while someone works (AU3). Only in local mode."""
    if auth_mode() != "local":
        raise NotFound("page")
    token, expires = issue_local_token(identity)
    return Session(access_token=token, expires_at=expires.replace(tzinfo=None))


def me(connection: Connection, user_id: int) -> Me:
    """A22: the signed-in person, with the initials the user menu shows."""
    row = connection.execute(
        select(users.c.id, users.c.name, users.c.email).where(users.c.id == user_id)
    ).one()
    return Me(id=row.id, name=row.name, email=row.email or "", initials=initials(row.name))
