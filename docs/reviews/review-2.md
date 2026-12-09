# Review 2: a second, deeper pass over `mvp`

Policy: `docs/review.md`. Three passes (bugs, security, spec and plan). The reviewer reports and does not change code, so this document was written before any fix. What was done about each finding is in the last section, which was added afterwards.

Scope: all of `mvp` against `main` as it stood after the first review's fixes (`906a7f2`). The first review read the backend line by line and spot-checked the frontend. This one went back over the same ground with a different method: probing the running API with hostile and odd input (very long text, extreme dates, non-ASCII text, control characters, simultaneous requests), checking the HTTP surface (headers, CORS, host, docs page), checking what is stored and with which permissions, reading the frontend files the first review skipped (`lib/dates.ts`, `useTableParams`, the log form and its draft, `main.tsx`, the invalidation table) and re-reading the spec text against behaviour. The OWASP Top 10 was used as a checklist, and the typical bug classes for a CRUD app (limits, encoding, time, concurrency, duplicate rules, failure paths).

## What was checked and found sound

- **Injection (A03):** every query is parameterized; sort columns come from a fixed list; `LIKE` input is escaped; the only `text()` SQL is over a constant table list. React escapes all output and nothing uses `dangerouslySetInnerHTML`.
- **Cross-site requests:** no CORS is configured, so another origin can't read responses or send a JSON write (preflight fails); `text/plain` and form bodies are refused with a 422.
- **Dependencies (A06):** `npm audit` reports 0 vulnerabilities, with and without dev packages. **The Python audit was not run:** the tool is fetched and run on the fly (`uvx pip-audit`) and the environment's permission check refused it. It remains open and is listed under "Not done".
- **Concurrency:** 16 simultaneous creates of one organization name or one contact email give one 201 and fifteen 409s, one stored row. Ten simultaneous moves into one column all succeed with distinct positions.
- **Access control (A01) and auth (A07):** there is deliberately no sign-in (single user). The only barrier is the host check added after the first review.
- **Secrets and personal data:** none in tracked files; `localStorage` holds only the last activity type.

## Important

An Important finding must be fixed before the change merges.

### I1. A long search string crashes the API (Bugs)
`GET /api/search?q=` and every list's `q` with about 50,000 characters or more returns `500 Internal Server Error`. SQLite refuses a `LIKE` pattern past 50,000 bytes ("LIKE or GLOB pattern too complex") and nothing limits the length first (`make_params`, `search_filter` in `services/listing.py`). Reachable from a typed or pasted URL, a bookmark, or a script. The browser has no limit on the search boxes and reads `?q=` from the URL as it is.

### I2. Dates: extreme time zones crash the API, and a typo'd year is accepted (Bugs)
- `occurred_at` of `0001-01-01T00:00:00+05:00` or `9999-12-31T23:59:00-05:00` returns 500: converting to UTC overflows (`_clean` in `services/activities.py`).
- Nothing bounds any date. A close date, follow-up date or entry time typed as year `26` instead of `2026` is saved as the year 26: the date picker allows it. The API then says the follow-up is about 740,000 days overdue, while the browser (where JavaScript reads year 26 as 1926) shows a different date from the one stored.

### I3. Duplicates and search ignore case for non-ASCII text (Bugs, Spec: `F-ORG1`, `F-CON2`, `T1`)
SQLite's `lower()` only folds A to Z. Confirmed on a throwaway database:
- "École Nouvelle" and "école nouvelle" are accepted as two organizations; "ÜNAL@example.com" and "ünal@example.com" as two contacts. The spec says duplicates are refused ignoring case.
- Searching `école` finds only the record written in lower case, never "École Nouvelle"; `ÉCOLE` finds only the upper-case one. The spec says search is case-insensitive.
Any customer name with an accent is affected. The cause is the same in `_refuse_duplicate_*`, `search_filter` and the two unique indexes.

### I4. Two simultaneous renames to one name give 500s (Bugs)
Ten simultaneous `PATCH`es renaming different organizations to the same name: one 200 and nine 500s. The create path catches the database's unique-index error and answers 409; `update_organization` and `update_contact` do not. Two browser tabs can do this. Spec `A17` says a duplicate is a 409 with `existing_id`.

### I5. The database and its backups are readable by every user on the computer (Security, A02 and A05)
`data/accountable.db` and the `.backup-*` copies are created `-rw-r--r--`. On a shared machine any account can read every customer, deal and note. `npm run seed` makes new backup copies with the same permissions.

### I6. The API docs page runs a script from a third-party CDN, and nothing stops the app being framed (Security, A05 and A08)
- `/api/docs` (Swagger UI) loads its JavaScript from `cdn.jsdelivr.net`. That script runs on the API's own origin, which holds all the data, so a compromised or swapped file could read everything. It also breaks the "nothing leaves this computer" property. Nothing in the project uses the page (types are generated from `app.openapi()` directly).
- No response carries any security header. The app can be put in an invisible frame on another site and clicked through (clickjacking) to archive records; there is no `X-Frame-Options` or `frame-ancestors`, no `nosniff`, no referrer policy.

### I7. Control characters and invisible names are accepted (Bugs, Security)
- A NUL byte (`"A\u0000B"`) is accepted and stored in a name. SQLite keeps it; Postgres, which the project plans to move to, rejects it, so the same request would become a 500 after the move. NUL and other control characters in an email pass the regex (`\s` does not match them).
- A name of only a zero-width space (`"​"`) is accepted: Python's `strip()` doesn't remove it. It breaks "name is required" (`F-ORG1`, `F-CON1`, `F-DEAL1`) and gives a record that looks blank in every list.

## Nits

1. **`mailto:` parameter injection.** The email rule accepts `a@b.co?subject=x&body=y`. The contact page puts the address in `mailto:${email}` unchanged, so a stored address can prefill the subject and body of the mail the user's client opens (`ContactPage.tsx:83`, `_EMAIL` in `services/contacts.py`).
2. **No error boundary.** An unexpected error while a screen renders (bad data, a chart library fault) unmounts the whole app and leaves a blank page, with no message or way back. `main.tsx` has none.
3. **Table links with a huge `?page=` or an unknown `?sort=`** show the list's error state and the only ways out are the sidebar or editing the address (`useTableParams`).
4. **Two-digit years in `parseDate`.** `new Date(year, month - 1, day)` reads years 0 to 99 as 1900 to 1999, so a stored year-26 date shows as 1926 (`lib/dates.ts`).

## Spec and plan

`F-ORG1`, `F-CON2` and `T1` are not met for non-ASCII text (I3). `A17` is not met when a duplicate arrives by an update race (I4). `R8` asks for an error state on every list, card and chart; there is none for the app itself (nit 2). Everything else read against the spec text matched. Nothing extra was found.

## Not done

- **Python dependency audit.** Refused by the permission check (it fetches and runs an outside tool). Run `uvx pip-audit` yourself if you want it; nothing in `uv.lock` was inspected by hand.
- **Load beyond the 5,000-row data set**, and a real Postgres. Both are out of scope for the MVP.

## Found while fixing

**I8. Names sort by character code, not alphabetically (Bugs).** `ORDER BY name` compares bytes, so a name typed in lower case (`acme ltd`) sorts after every capitalized name, and `École` sorts after `Zeta`. Every list is affected the moment a record is entered in lower case or with an accent. Found while fixing I3: the same folding was needed in the sort.

---

# Fixes and decisions (added after the fixes)

Written without a person in the loop, so each assumption is stated. Numbers refer to `docs/DECISIONS.md`.

| Finding | Fix | Where |
| --- | --- | --- |
| I1 long search | Search text over 200 characters is a 422 on `q` ("Search for 200 characters or fewer."). The search boxes stop at 200, and `?q=` in the address is cut to 200. `?page=` outside 1 to 1,000,000 reads as page 1. | `AMB-92`; `services/listing.py`, `lib/limits.ts`, `useTableParams`, `DataTable`, `SearchPalette` |
| I2 dates | A close date, follow-up date or entry time outside 1990 to 2100 is a 422 on that field ("Enter a date between 1990 and 2100."). The year is checked before the time zone is applied, so no date can overflow. The forms check the same and the pickers carry `min` and `max`. `parseDate` keeps a two-digit year as written, and `toIsoDate` writes four digits. (nit 4) | `AMB-86`; `services/validation.py`, `lib/dates.ts`, deal and activity forms |
| I3, I8 case rules and sort | `fold()` is `lower()` that knows every alphabet: on SQLite a function registered on each connection, elsewhere the database's own `lower()`. Used for search and for the two duplicate checks. `sort_key()` also sets accents aside, and every text column sorts by it. | `AMB-84`; `db/text.py`, `services/listing.py`, `organizations.py`, `contacts.py` |
| I4 simultaneous edits | `update_organization` and `update_contact` catch the unique-index error and answer 409 with the existing record, as the create path does. | `AMB-88` |
| I5 files readable by others | The database file is created `0600`; older copies and `*.backup-*` files beside it are tightened when the app starts, and new backups are created `0600`. A data folder the app creates is `0700`. | `AMB-87`; `db/engine.py`, `seed.py` |
| I6 CDN docs page, headers | `/api/docs` is off unless `API_DOCS=1`; `/api/redoc` is gone. Every API response carries `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and a content policy of `default-src 'none'; frame-ancestors 'none'`. The dev server sends the framing, `nosniff` and referrer headers. | `AMB-90`; `main.py`, `config.py`, `vite.config.ts` |
| I7 control characters, blank names | A control character is a 422 on the field in every text field (line breaks and tabs are allowed in notes and descriptions). A value with nothing visible counts as empty, so a required name is refused. | `AMB-85`; `services/validation.py`, each resource's `_clean` |
| Nit 1 `mailto:` | The email rule leaves out the characters that mean something in a link; the contact page also encodes the address when it builds the link. | `AMB-89` |
| Nit 2 error boundary | A boundary around each screen (cleared by moving to another page) and one around the whole app show "Something went wrong on this page", with Reload and a link to the dashboard. | `AMB-91`; `components/ErrorBoundary.tsx` |
| Nit 3 table links | Fixed for `?page=` and `?q=`. **Not fixed:** an unknown `?sort=` still shows the list's error state (the 422 names the valid columns). | `AMB-92` |

## Assumptions

- **Date range 1990 to 2100** is a judgement about a sales tool, not something the spec says. It is one constant pair (`MIN_DATE`, `MAX_DATE`, and `MIN_YEAR`, `MAX_YEAR` in the browser) if a different range suits.
- **Search stays accent-sensitive.** The spec asks for case-insensitive search only, so `ecole` does not find `École`. Ordering ignores accents; matching does not.
- **The two unique indexes still use the database's own `lower()`.** They remain a backstop for A to Z. A simultaneous pair of requests that differ only in the case of an accented letter could therefore both be stored; the checks inside the transaction stop every non-simultaneous case. Postgres's `lower()` handles accents, so moving there closes this without a change. A separate lower-cased key column would close it on SQLite too, at the cost of a migration and of touching every place records are inserted. Not done.
- **Only a folder the app creates is made private.** A `data` folder that already exists keeps its permissions (a folder named by `DATABASE_URL` can be shared or belong to someone else); the files in it are what is protected. Where there are no Unix permissions (Windows) nothing is changed.
- **The existing `data/accountable.db` is tightened the next time the app starts**, not by this change.
- **No full content policy for the app's pages.** The dev server's own scripts are inline, so only `frame-ancestors` is set there. There is no production build served yet; when one is, it should send a full policy.
- **`Cache-Control: no-store` on the API.** Nothing in the app relies on the browser's HTTP cache; TanStack Query does its own caching.
- **The email rule is stricter than the standard** (it refuses `? & # % , ; < >`, quotes, slashes and brackets). Addresses that need those are rare, and the apostrophe and `+` are allowed.
- **A 200-character search limit and a 1,000,000-page limit** are far above any real use.
- **The Python audit** was not run (see "Not done" above), so the Python side of A06 is unreviewed.
