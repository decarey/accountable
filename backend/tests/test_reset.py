import sqlite3
from datetime import datetime
from pathlib import Path

import pytest
from sqlalchemy import func, select, update

from app.config import database_url
from app.context import sample_data_context
from app.db.engine import dispose_engines, get_engine
from app.db.scope import stamp_archived, stamp_new
from app.db.tables import organizations, users
from app.seed import database_file, run

NOW = datetime(2026, 12, 8, 14, 30, 5)


class Session:
    """Runs the reset command with scripted answers and collects what it prints."""

    def __init__(self, *answers: str) -> None:
        self.answers = list(answers)
        self.output: list[str] = []
        self.asked: list[str] = []

    def run(self, *argv: str) -> int:
        def ask(prompt: str) -> str:
            self.asked.append(prompt)
            if not self.answers:
                raise EOFError
            return self.answers.pop(0)

        return run(list(argv), input_fn=ask, out=self.output.append, now=NOW)

    @property
    def text(self) -> str:
        return "\n".join(self.output)


def org_count() -> int:
    with get_engine().connect() as connection:
        return connection.execute(select(func.count()).select_from(organizations)).scalar_one()


def add_archived_and_extra_orgs() -> None:
    ctx = sample_data_context()
    with get_engine().begin() as connection:
        connection.execute(
            organizations.insert().values(**stamp_new(ctx, organizations, {"name": "My own org"}))
        )
        connection.execute(
            organizations.insert().values(**stamp_new(ctx, organizations, {"name": "Old org"}))
        )
        connection.execute(
            update(organizations)
            .where(organizations.c.name == "Old org")
            .values(**stamp_archived(ctx, organizations))
        )


def db_path() -> Path:
    path = database_file(database_url())
    assert path is not None
    return path


@pytest.mark.spec("RS1")
def test_a_new_database_skips_the_backup_and_says_so() -> None:
    session = Session()
    assert session.run("--yes") == 0
    assert "no existing data to back up" in session.text
    assert "backup copy" not in session.text
    assert org_count() == 25
    assert not list(db_path().parent.glob("*.backup-*"))


@pytest.mark.spec("RS1")
def test_it_shows_what_it_will_delete_with_counts_and_the_path_then_asks() -> None:
    Session().run("--yes")
    add_archived_and_extra_orgs()
    session = Session("n")
    session.run()
    assert str(db_path()) in session.text
    assert "organizations: 27" in session.text  # archived rows are in the file, so they are counted
    assert "contacts: 60" in session.text
    assert session.asked == ["Delete all of this and restore the sample data? [y/N] "]


@pytest.mark.spec("RS1")
@pytest.mark.parametrize("answer", ["n", "N", "", "no", "maybe"])
def test_anything_but_yes_changes_nothing(answer: str) -> None:
    Session().run("--yes")
    add_archived_and_extra_orgs()
    session = Session(answer)
    assert session.run() == 0
    assert "Nothing changed." in session.text
    assert org_count() == 27
    assert not list(db_path().parent.glob("*.backup-*"))


@pytest.mark.spec("RS1")
def test_with_no_terminal_to_answer_it_changes_nothing() -> None:
    Session().run("--yes")
    add_archived_and_extra_orgs()
    session = Session()  # no scripted answer: reading input hits the end of the input
    session.run()
    assert "Nothing changed." in session.text
    assert org_count() == 27


@pytest.mark.spec("RS1", "SD1")
@pytest.mark.parametrize("flags", [(), ("--yes",)])
def test_yes_backs_up_to_a_timestamped_file_then_restores_the_sample_data(
    flags: tuple[str, ...],
) -> None:
    Session().run("--yes")
    add_archived_and_extra_orgs()
    session = Session("y")
    session.run(*flags)
    backup = db_path().with_name(f"{db_path().name}.backup-20261208-143005")
    assert backup.exists()
    assert f"Saved a backup copy to {backup}" in session.text
    assert ":" not in backup.name  # safe on Windows
    assert (session.asked == []) == bool(flags)  # --yes never asks
    # The backup holds what was there before, archived rows included.
    saved = sqlite3.connect(backup)
    assert saved.execute("SELECT COUNT(*) FROM organizations").fetchone() == (27,)
    assert saved.execute(
        "SELECT COUNT(*) FROM organizations WHERE archived_at IS NOT NULL"
    ).fetchone() == (1,)
    saved.close()
    # The live database is the sample data again, and the archived row is gone for good.
    assert org_count() == 25
    with get_engine().connect() as connection:
        names = set(connection.execute(select(organizations.c.name)).scalars())
    assert "My own org" not in names and "Old org" not in names


@pytest.mark.spec("RS1")
def test_two_resets_in_the_same_second_keep_both_backups() -> None:
    Session().run("--yes")
    Session().run("--yes")
    Session().run("--yes")
    names = sorted(p.name for p in db_path().parent.glob("*.backup-*"))
    assert names == [
        "test.db.backup-20261208-143005",
        "test.db.backup-20261208-143005-2",
    ]


@pytest.mark.spec("RS1", "SD2")
def test_the_large_option_is_passed_through() -> None:
    session = Session()
    session.run("--yes", "--large")
    assert org_count() > 5000
    assert "organizations: " in session.text


@pytest.mark.spec("RS1", "D1")
def test_a_reset_brings_the_welcome_banner_back_for_everyone() -> None:
    from app.db.tables import settings

    Session().run("--yes")
    ctx = sample_data_context()
    with get_engine().begin() as connection:
        for user_id in (2, 3):
            connection.execute(
                settings.insert().values(
                    **stamp_new(
                        ctx,
                        settings,
                        {"user_id": user_id, "key": "welcome_dismissed", "value": "true"},
                    )
                )
            )
    Session().run("--yes")
    dispose_engines()
    with get_engine().connect() as connection:
        assert connection.execute(select(func.count()).select_from(settings)).scalar_one() == 0


@pytest.mark.spec("RS1", "SD1", "AU6", "DB5")
def test_a_reset_brings_back_the_sample_data_user_and_the_teammates() -> None:
    Session().run("--yes")
    dispose_engines()
    with get_engine().connect() as connection:
        people = connection.execute(
            select(users.c.id, users.c.name, users.c.email, users.c.auth_id).order_by(users.c.id)
        ).all()
        owners = connection.execute(
            select(organizations.c.owner_id, organizations.c.updated_by_id).distinct()
        ).all()
    assert people == [
        (1, "Sample data", None, None),
        (2, "Sam Patel", "sam@example.com", "local:sam"),
        (3, "Jo Chen", "jo@example.com", "local:jo"),
        (4, "Alex Rivera", "alex@example.com", "local:alex"),
    ]
    assert owners == [(1, 1)]  # SD1: all of it is added by Sample data


@pytest.mark.spec("RS1")
@pytest.mark.parametrize(
    "url", ["postgresql://someone@db.example/postgres", "postgres://someone@db.example/postgres"]
)
def test_it_refuses_a_postgres_database_and_changes_nothing(
    url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    session = Session("y")
    monkeypatch.setenv("DATABASE_URL", url)
    assert session.run("--yes") == 1
    assert session.text == "npm run seed only resets the local database, so nothing changed."
    assert session.asked == []
