"""Review 2: non-ASCII case rules, control characters, odd dates, long search text, simultaneous
edits, and file permissions."""

import os
import stat
import threading
from collections.abc import Iterator
from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Connection, Engine, event
from sqlalchemy.engine import ExceptionContext

from app.db.engine import get_engine, restrict_to_owner
from app.seed import backup_sqlite
from app.services.listing import MAX_QUERY_LENGTH
from app.services.validation import DATE_MESSAGE, tidy
from tests.factories import Factory

ORGS = "/api/organizations"
CONTACTS = "/api/contacts"


def names(client: TestClient, url: str, **params: str | int) -> list[str]:
    return [item["name"] for item in client.get(url, params=params).json()["items"]]


# ---- I3: case-insensitive for every alphabet


@pytest.mark.spec("F-ORG1", "F-GEN2", "A17")
@pytest.mark.parametrize(
    ("first", "second"),
    [
        ("École Nouvelle", "école nouvelle"),
        ("ÅNGSTRÖM AB", "ångström ab"),
        ("Ωmega", "ωMEGA"),
        ("Привет", "ПРИВЕТ"),
    ],
)
def test_organization_names_are_duplicates_ignoring_case_in_any_alphabet(
    client: TestClient, first: str, second: str
) -> None:
    assert client.post(ORGS, json={"name": first}).status_code == 201
    refused = client.post(ORGS, json={"name": second})
    assert refused.status_code == 409
    assert refused.json()["error"]["code"] == "duplicate"


@pytest.mark.spec("F-CON2", "F-GEN2")
def test_contact_emails_are_duplicates_ignoring_case_in_any_alphabet(client: TestClient) -> None:
    assert client.post(CONTACTS, json={"name": "A", "email": "ÜNAL@example.com"}).status_code == 201
    assert client.post(CONTACTS, json={"name": "B", "email": "ünal@example.com"}).status_code == 409


@pytest.mark.spec("T1")
def test_search_finds_a_name_whatever_the_case_of_accented_letters(
    client: TestClient, make: Factory
) -> None:
    make.org("École Nouvelle")
    make.org("Zoë Foods")
    make.org("Plain Ltd")
    for typed in ("école", "ÉCOLE", "École", "éCoLe"):
        assert names(client, ORGS, q=typed) == ["École Nouvelle"], typed
    assert names(client, ORGS, q="ZOË") == ["Zoë Foods"]
    assert names(client, ORGS, q="plain") == ["Plain Ltd"]
    found = client.get("/api/search", params={"q": "ÉCOLE"}).json()
    assert [o["name"] for o in found["organizations"]] == ["École Nouvelle"]


@pytest.mark.spec("T2")
def test_names_sort_ignoring_case_and_accents_do_not_sort_after_z(
    client: TestClient, make: Factory
) -> None:
    for name in ("zeta", "Alpha", "école", "Beta", "alpha two"):
        make.org(name)
    assert names(client, ORGS, sort="name", order="asc") == [
        "Alpha",
        "alpha two",
        "Beta",
        "école",
        "zeta",
    ]
    assert names(client, ORGS, sort="name", order="desc") == [
        "zeta",
        "école",
        "Beta",
        "alpha two",
        "Alpha",
    ]


@pytest.mark.spec("R10", "T2")
def test_a_mark_postgres_keeps_orders_names_the_same_way_here(
    client: TestClient, make: Factory
) -> None:
    # Hebrew sheva (U+05B0) sorts before the letter resh. Made first, the name without it has the
    # lower id, so a sort that set the mark aside would tie the two and put it first.
    make.org("בר")
    make.org("בְר")
    assert names(client, ORGS, sort="name", order="asc") == ["בְר", "בר"]


# ---- I7: control characters and names with nothing visible


@pytest.mark.spec("F-ORG1", "F-CON1", "F-DEAL1", "A17")
def test_a_name_with_nothing_visible_counts_as_missing(client: TestClient, make: Factory) -> None:
    org = make.org("Acme Ltd")
    for invisible in ("\u200b", " \u200b\u00a0 ", "\u2060", "\ufeff"):
        for url, body in (
            (ORGS, {"name": invisible}),
            (CONTACTS, {"name": invisible}),
            ("/api/deals", {"name": invisible, "organization_id": org, "value_cents": 1}),
        ):
            response = client.post(url, json=body)
            assert response.status_code == 422, (url, invisible)
            assert "name" in response.json()["error"]["fields"]


@pytest.mark.spec("A17")
def test_a_control_character_is_refused_in_a_single_line_field(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Acme Ltd")
    bad = "A\x00B"
    cases = [
        (ORGS, {"name": bad}, "name"),
        (ORGS, {"name": "ok", "industry": "a\x1bb"}, "industry"),
        (ORGS, {"name": "ok", "website": "https://a\x00.example"}, "website"),
        (ORGS, {"name": "ok", "notes": "a\x00b"}, "notes"),
        (CONTACTS, {"name": bad}, "name"),
        (CONTACTS, {"name": "ok", "job_title": "a\x07b"}, "job_title"),
        (CONTACTS, {"name": "ok", "email": "a\x00@b.co"}, "email"),
        (ORGS, {"name": "two\nlines"}, "name"),
        ("/api/deals", {"name": bad, "organization_id": org, "value_cents": 1}, "name"),
    ]
    for url, body, field in cases:
        response = client.post(url, json=body)
        assert response.status_code == 422, (url, body)
        assert field in response.json()["error"]["fields"], (url, body)
    stored = names(client, ORGS, page_size=100)
    assert all("\x00" not in name and "\n" not in name for name in stored)


@pytest.mark.spec("F-ACT2", "F-ORG4")
def test_line_breaks_and_tabs_are_fine_in_a_multi_line_field(
    client: TestClient, make: Factory
) -> None:
    org = client.post(ORGS, json={"name": "Acme", "notes": "one\ntwo\tthree"})
    assert org.status_code == 201 and org.json()["notes"] == "one\ntwo\tthree"
    deal = make.deal(make.org("Beta"))
    note = client.post(
        "/api/activities", json={"type": "note", "description": "a\r\nb", "deal_id": deal}
    )
    assert note.status_code == 201
    assert (
        client.post(
            "/api/activities", json={"type": "note", "description": "a\x00b", "deal_id": deal}
        ).status_code
        == 422
    )


def test_tidy_keeps_real_text_including_joiners_and_accents() -> None:
    assert tidy("  Café ") == ("Café", None)
    assert (
        tidy("family \U0001f468\u200d\U0001f469\u200d\U0001f467")[1] is None
    )  # a ZWJ inside is fine
    assert tidy(None) == ("", None)
    assert tidy("\u200b") == ("", None)
    assert tidy("a\x00")[1] == "Remove tabs, line breaks and other control characters."
    assert tidy("a\nb", multiline=True) == ("a\nb", None)


@pytest.mark.spec("F-CON2", "A17")
@pytest.mark.parametrize(
    "email",
    [
        "a@b.co?subject=x&body=y",
        "a@b.co#frag",
        "a%40b@c.co",
        "a,b@c.co",
        "a@b.co/x",
        "<a@b.co>",
        'a"b@c.co',
        "a;b@c.co",
    ],
)
def test_an_email_that_could_carry_link_parameters_is_refused(
    client: TestClient, email: str
) -> None:
    response = client.post(CONTACTS, json={"name": "M", "email": email})
    assert response.status_code == 422, email
    assert response.json()["error"]["fields"] == {"email": "Enter an email like name@example.com."}


@pytest.mark.spec("F-CON2")
@pytest.mark.parametrize(
    "email",
    [
        "jo@acme.example",
        "o'brien@acme.example",
        "jo+tag@sub.acme.example",
        "first.last@acme.co.uk",
        "ünal@bücher.example",
    ],
)
def test_ordinary_emails_still_pass(client: TestClient, email: str) -> None:
    assert client.post(CONTACTS, json={"name": "M", "email": email}).status_code == 201


# ---- I2: dates


@pytest.mark.spec("A9", "A17", "F-ACT3")
@pytest.mark.parametrize(
    "when",
    [
        "0001-01-01T00:00:00+05:00",
        "9999-12-31T23:59:00-05:00",
        "0026-12-08T10:00:00",
        "1989-12-31T10:00:00Z",
        "2101-01-01T00:00:00Z",
    ],
)
def test_an_entry_time_outside_1990_to_2100_is_refused_not_a_crash(
    client: TestClient, make: Factory, when: str
) -> None:
    deal = make.deal(make.org("Acme"))
    response = client.post(
        "/api/activities",
        json={"type": "note", "description": "x", "deal_id": deal, "occurred_at": when},
    )
    assert response.status_code == 422, when
    assert response.json()["error"]["fields"] == {"occurred_at": DATE_MESSAGE}


@pytest.mark.spec("F-ACT3")
def test_entry_times_at_the_edges_of_the_range_are_fine(client: TestClient, make: Factory) -> None:
    deal = make.deal(make.org("Acme"))
    for when in ("1990-01-01T00:00:00Z", "2100-12-31T23:59:00Z", "2026-12-08T10:00:00+14:00"):
        response = client.post(
            "/api/activities",
            json={"type": "note", "description": "x", "deal_id": deal, "occurred_at": when},
        )
        assert response.status_code == 201, when


@pytest.mark.spec("F-ACT4", "F-DEAL7", "A17")
def test_follow_up_and_close_dates_must_be_between_1990_and_2100(
    client: TestClient, make: Factory
) -> None:
    org = make.org("Acme")
    deal = make.deal(org)
    for bad in ("0026-12-08", "1989-12-31", "2101-01-01", "9999-12-31", "0001-01-01"):
        follow = client.post(
            "/api/activities",
            json={"type": "note", "description": "x", "deal_id": deal, "follow_up_date": bad},
        )
        assert follow.json()["error"]["fields"] == {"follow_up_date": DATE_MESSAGE}, bad
        edit = client.patch(f"/api/deals/{deal}", json={"close_date": bad})
        assert edit.json()["error"]["fields"] == {"close_date": DATE_MESSAGE}, bad
        new = client.post(
            "/api/deals",
            json={"name": "N", "organization_id": org, "value_cents": 1, "close_date": bad},
        )
        assert new.status_code == 422, bad
    good = client.patch(f"/api/deals/{deal}", json={"close_date": date(2100, 12, 31).isoformat()})
    assert good.status_code == 200
    assert client.patch(f"/api/deals/{deal}", json={"close_date": None}).status_code == 200


# ---- I1: search text length


@pytest.mark.spec("T1", "A15", "A17")
def test_search_text_over_the_limit_is_a_field_error_not_a_crash(client: TestClient) -> None:
    too_long = "a" * (MAX_QUERY_LENGTH + 1)
    for url in (ORGS, CONTACTS, "/api/deals"):
        response = client.get(url, params={"q": too_long})
        assert response.status_code == 422, url
        assert response.json()["error"]["fields"] == {
            "q": f"Search for {MAX_QUERY_LENGTH} characters or fewer."
        }
    assert client.get("/api/search", params={"q": too_long}).status_code == 422
    assert client.get("/api/search", params={"q": "a" * 60_000}).status_code == 422
    assert client.get(ORGS, params={"q": "a" * MAX_QUERY_LENGTH}).status_code == 200
    assert client.get(ORGS, params={"q": " " * 500 + "a"}).status_code == 200  # trimmed first


# ---- I4: simultaneous edits


@pytest.mark.spec("F-ORG1", "A17")
def test_simultaneous_renames_to_one_name_leave_one_winner_and_only_409s(
    client: TestClient, make: Factory
) -> None:
    ids = [make.org(f"Rename {n}") for n in range(8)]
    codes: list[int] = []
    gate = threading.Barrier(len(ids))

    def rename(org_id: int) -> None:
        gate.wait()
        codes.append(client.patch(f"{ORGS}/{org_id}", json={"name": "Target"}).status_code)

    threads = [threading.Thread(target=rename, args=(i,)) for i in ids]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(codes) == [200] + [409] * (len(ids) - 1), codes
    assert client.get(ORGS, params={"q": "Target"}).json()["total"] == 1


@pytest.mark.spec("F-CON2", "A17")
def test_simultaneous_email_edits_leave_one_winner_and_only_409s(
    client: TestClient, make: Factory
) -> None:
    ids = [make.contact(f"Person {n}") for n in range(8)]
    codes: list[int] = []
    gate = threading.Barrier(len(ids))

    def change(contact_id: int) -> None:
        gate.wait()
        codes.append(
            client.patch(f"{CONTACTS}/{contact_id}", json={"email": "same@example.com"}).status_code
        )

    threads = [threading.Thread(target=change, args=(i,)) for i in ids]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(codes) == [200] + [409] * (len(ids) - 1), codes


@pytest.fixture
def failed_statements_spoil_the_transaction(engine: Engine) -> Iterator[None]:
    """Make SQLite act as Postgres does after a statement fails: nothing more runs in that
    transaction until it, or a savepoint inside it, is rolled back."""
    spoiled: set[int] = set()

    def failed(context: ExceptionContext) -> None:
        if context.connection is not None:
            spoiled.add(id(context.connection))

    def before_statement(connection: Connection, *_args: object) -> None:
        if id(connection) in spoiled:
            raise RuntimeError("current transaction is aborted")

    def rolled_back(connection: Connection, *_args: object) -> None:
        spoiled.discard(id(connection))

    listeners = [
        ("handle_error", failed),
        ("before_cursor_execute", before_statement),
        ("rollback_savepoint", rolled_back),
        ("rollback", rolled_back),
    ]
    for name, listener in listeners:
        event.listen(engine, name, listener)
    yield
    for name, listener in listeners:
        event.remove(engine, name, listener)


def _miss_the_first_check(monkeypatch: pytest.MonkeyPatch, module: object, check: str) -> None:
    """The other save lands between this one's duplicate check and its write."""
    real = getattr(module, check)
    calls = {"count": 0}

    def late(*args: object, **kwargs: object) -> None:
        calls["count"] += 1
        if calls["count"] > 1:
            real(*args, **kwargs)

    monkeypatch.setattr(module, check, late)


@pytest.mark.spec("F-GEN2", "F-ORG1", "A17")
@pytest.mark.parametrize("how", ["create", "rename"])
@pytest.mark.usefixtures("failed_statements_spoil_the_transaction")
def test_the_losing_organization_save_gets_409_with_the_winners_id_on_postgres(
    client: TestClient, make: Factory, monkeypatch: pytest.MonkeyPatch, how: str
) -> None:
    from app.services import organizations

    winner = make.org("Acme")
    other = make.org("Other")
    _miss_the_first_check(monkeypatch, organizations, "_refuse_duplicate_name")
    if how == "create":
        response = client.post(ORGS, json={"name": "acme"})
    else:
        response = client.patch(f"{ORGS}/{other}", json={"name": "acme"})
    assert response.status_code == 409
    assert response.json()["error"]["existing_id"] == winner


@pytest.mark.spec("F-GEN2", "F-CON2", "A17")
@pytest.mark.parametrize("how", ["create", "edit"])
@pytest.mark.usefixtures("failed_statements_spoil_the_transaction")
def test_the_losing_contact_save_gets_409_with_the_winners_id_on_postgres(
    client: TestClient, make: Factory, monkeypatch: pytest.MonkeyPatch, how: str
) -> None:
    from app.services import contacts

    winner = make.contact("Jo", email="jo@example.com")
    other = make.contact("Al", email="al@example.com")
    _miss_the_first_check(monkeypatch, contacts, "_refuse_duplicate_email")
    if how == "create":
        response = client.post(CONTACTS, json={"name": "Jo Two", "email": "JO@example.com"})
    else:
        response = client.patch(f"{CONTACTS}/{other}", json={"email": "JO@example.com"})
    assert response.status_code == 409
    assert response.json()["error"]["existing_id"] == winner


# ---- I5: the database and its backups are private


@pytest.mark.skipif(os.name != "posix", reason="Unix permissions")
def test_the_database_file_is_private_to_its_owner(test_database_url: str) -> None:
    get_engine()  # creates the engine, and the file, for this test's database
    file = Path(test_database_url.removeprefix("sqlite:///"))
    assert stat.S_IMODE(file.stat().st_mode) == 0o600


@pytest.mark.skipif(os.name != "posix", reason="Unix permissions")
def test_a_new_data_folder_is_private_and_an_existing_one_is_left_alone(tmp_path: Path) -> None:
    from app.db.engine import dispose_engines

    dispose_engines()
    existing = tmp_path / "already-here"
    existing.mkdir(mode=0o755)
    existing.chmod(0o755)
    get_engine(f"sqlite:///{existing / 'a.db'}")
    assert stat.S_IMODE(existing.stat().st_mode) == 0o755  # not ours to change
    assert stat.S_IMODE((existing / "a.db").stat().st_mode) == 0o600
    get_engine(f"sqlite:///{tmp_path / 'fresh' / 'b.db'}")
    assert stat.S_IMODE((tmp_path / "fresh").stat().st_mode) == 0o700
    assert stat.S_IMODE((tmp_path / "fresh" / "b.db").stat().st_mode) == 0o600


@pytest.mark.skipif(os.name != "posix", reason="Unix permissions")
def test_a_loose_old_database_file_is_tightened(tmp_path: Path) -> None:
    from app.db.engine import dispose_engines

    dispose_engines()
    old = tmp_path / "old.db"
    old.write_bytes(b"")
    old.chmod(0o644)
    get_engine(f"sqlite:///{old}")
    assert stat.S_IMODE(old.stat().st_mode) == 0o600


@pytest.mark.skipif(os.name != "posix", reason="Unix permissions")
def test_a_backup_copy_is_private(tmp_path: Path, test_database_url: str) -> None:
    from datetime import datetime

    from app.db.bootstrap import migrate

    migrate()
    source = Path(test_database_url.removeprefix("sqlite:///"))
    copy = backup_sqlite(source, datetime(2026, 12, 8, 12, 0, 0))
    assert copy.exists() and stat.S_IMODE(copy.stat().st_mode) == 0o600
    restrict_to_owner(copy)  # safe to repeat
    assert stat.S_IMODE(copy.stat().st_mode) == 0o600


@pytest.mark.skipif(os.name != "posix", reason="Unix permissions")
def test_old_backup_copies_beside_the_database_are_tightened_too(tmp_path: Path) -> None:
    from app.db.engine import dispose_engines

    dispose_engines()
    db = tmp_path / "app.db"
    old = tmp_path / "app.db.backup-20261208-134526"
    other = tmp_path / "notes.txt"
    for file in (old, other):
        file.write_bytes(b"x")
        file.chmod(0o644)
    get_engine(f"sqlite:///{db}")
    assert stat.S_IMODE(old.stat().st_mode) == 0o600
    assert stat.S_IMODE(other.stat().st_mode) == 0o644  # nothing else is touched


# R10 on Postgres. The tests have no Postgres, so they check the SQL each function compiles to, and
# that the rule that SQL applies gives the Python answers for names in several alphabets. The same
# names are run through the real database by hand at Test (see the plan's Proof).
PARITY_NAMES = [
    "École",
    "ÉCOLE",
    "école",
    "Ωmega",
    "straße",
    "İstanbul",
    "Ærø",
    "Zoë",
    "Nguyễn",
    "בְּרִית",  # Hebrew vowel points, which Postgres keeps
    "مُحَمَّد",  # Arabic vowel marks
    "हिन्दी",  # Devanagari signs
]


def _postgres_sql(expression) -> str:
    from sqlalchemy import literal_column, select
    from sqlalchemy.dialects import postgresql

    return str(select(expression(literal_column("name"))).compile(dialect=postgresql.dialect()))


@pytest.mark.spec("R10", "T1")
def test_fold_on_postgres_lowers_through_the_icu_collation() -> None:
    from app.db.text import fold

    assert _postgres_sql(fold) == 'SELECT lower((name) COLLATE "und-x-icu") AS fold_1'


@pytest.mark.spec("R10", "T2")
def test_sort_key_on_postgres_drops_combining_marks_and_compares_code_points() -> None:
    from app.db.text import _COMBINING_MARKS, sort_key

    sql = _postgres_sql(sort_key)
    assert 'normalize(lower((name) COLLATE "und-x-icu"), NFKD)' in sql
    assert "regexp_replace(normalize" in sql and f"'{_COMBINING_MARKS}', '', 'g')" in sql
    assert sql.rstrip().endswith('COLLATE "C") AS sort_key_1')


@pytest.mark.spec("R10", "T2")
@pytest.mark.parametrize("name", PARITY_NAMES)
def test_the_postgres_sort_rule_gives_the_python_answer(name: str) -> None:
    import re
    import unicodedata

    from app.db.text import _COMBINING_MARKS, _unicode_sort_key

    postgres_rule = re.sub(_COMBINING_MARKS, "", unicodedata.normalize("NFKD", name.lower()))
    assert postgres_rule == _unicode_sort_key(name)
