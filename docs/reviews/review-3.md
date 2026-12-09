# Review 3: a third pass, aimed at the fixes themselves and at what the first two missed

Policy: `docs/review.md`. Same three passes. As with review 2, the findings were written down before the fixes were made, with one exception noted under K2.

Scope: all of `mvp` against `main`, after the fixes from review 2 (uncommitted at the time, on top of `906a7f2`). Method this time:

- **A review of review 2's own changes**, because a fix is new code. Each claim made in `DECISIONS.md` (`AMB-84` to `AMB-92`) was checked against what the running API actually does, not against what its tests assert.
- **Areas the first two passes did not reach:** the unhandled-error path, request size, mass assignment, HTTP methods and odd paths, repeat and double submission of forms, the production build, git history for secrets, test timing under load, the input paths of the pickers and Quick add.
- OWASP Top 10 and the usual CRUD failure classes again, this time including A04 (design: resource limits), A08 (integrity) and A09 (logging).

## What was checked and found sound

- **Mass assignment:** `id`, `owner_id`, `archived_at`, `created_at`, `updated_at`, `contact_count`, `position`, `is_late` and `expected_revenue_cents` in a request body are ignored; the server sets them (confirmed by reading the stored record back).
- **Methods and paths:** `PUT` and `HEAD` give 405 in the standard error shape; `/1.5`, `//api/...` and `/%2e%2e/` give 404; nothing reaches another route.
- **Secrets:** a search of the whole git history (every branch) for key, token and private-key patterns found nothing.
- **Production build:** `npm run build` succeeds (one chunk-size note, no error).
- **Repeat submission:** the three record dialogs (organization, contact, deal) and the archive dialog disable their buttons while a save is out, and that blocks a held Enter. The inline log form clears its text at once, so a repeated Ctrl+Enter is refused as empty.
- **Speed after review 2:** lists with the new Unicode-aware sort take 3 to 13 ms with 5,000 records of each kind; a board drop takes 40 to 45 ms; the on-screen timings are 37 to 41 ms. All inside 100 ms.
- **Review 2's changes behave as described** for non-ASCII duplicates, search and sort, control characters, date range, long search text, simultaneous renames, file permissions, the host check and the docs page.

## Important

### K1. An unhandled error answers in plain text, with none of the security headers (Bugs, Security)
`GET` on a route that raises an unexpected exception returns `500 Internal Server Error` as `text/plain`, with no `X-Frame-Options`, no content policy and none of the other headers. Review 2 (`AMB-90`) says every API response carries them, and `A17` says errors have the one JSON shape. Both are untrue for this one case: the header code wraps normal responses, and an unhandled exception is turned into a response by Starlette's outermost layer, outside it. The browser app copes (it maps any 500 to "Something went wrong on our side"), so the user sees nothing wrong, but the API contract and the headers claim are broken exactly where a bug would otherwise surface. The exception text is not leaked.

### K2. Quick add logs the same entry once per key press (Bugs)
In Quick add, holding or repeating Cmd/Ctrl+Enter while the save is still out logs the entry again each time: three presses made three `POST /activities` (reproduced with a test before the fix). `log()` in `QuickAddDialog.tsx` has no guard and, unlike the inline log form, does not clear the text until the save has succeeded. Key repeat makes this easy to do by accident, and each extra entry shows on the timeline and, with a follow-up, on the dashboard. *The failing test was written first and the one-line guard added as soon as it was confirmed, before this document was finished.*

## Nits

1. **No limit on request size.** A 5 MB body is read and parsed in full before being refused for another reason (`POST /organizations` with 5 MB of notes took the whole body). Nothing a person types is over a few kilobytes.
2. **The pickers have no input limit.** The organization and contact pickers (`SearchSelect`) and Quick add's search take any length of text; pasting over 200 characters sends a request the server now refuses (`AMB-92`), so the picker shows an error instead of "no matches".
3. **A website link trusts the server alone.** `OrganizationPage` puts `organization.website` into `href` unchecked. The server only stores `http` and `https` addresses, but a record edited in the database, or saved before that rule, could hold `javascript:`, which would run on click. A one-line check at the point of use removes the dependence.
4. **The board-drop speed test is fragile.** `test_a_drop_on_a_big_board_saves_in_under_100_ms` takes the worst of three cold requests, so one slow moment fails it. It failed once in a full run and passed on every repeat (6 of 6 alone), at 40 to 45 ms against a 100 ms budget. The statistic, not the code, is the problem.
5. **The control-character message is vague.** "Remove the control characters." means nothing to someone who pasted a tab or a line break into a name.

## Spec and plan

Nothing new. `A17` (error shape) is the one clause this review found untrue in a case the earlier reviews covered only for JSON errors (K1).

## Not done

- **Python dependency audit** (refused by the permission check in review 2; unchanged).
- **A request-size limit for chunked bodies.** A limit on the declared length is straightforward; one on a stream with no declared length needs a wrapper around the request body. See the assumptions.

---

# Fixes and decisions (added after the fixes)

| Finding | Fix | Where |
| --- | --- | --- |
| K1 unhandled error | An exception handler for anything uncaught answers the standard JSON error (`server_error`, a fixed message, no detail) with the same headers as every other response. The error is still re-raised after the answer, so the server log keeps it. | `AMB-93`; `main.py` |
| K2 repeated Quick add | `log()` returns at once while a save is out. A test holds the save open and presses Ctrl+Enter three times: one request. A second test does the same for Enter in the organization form (already safe; now pinned). | `AMB-96`; `QuickAddDialog.tsx` |
| Nit 1 request size | A request that declares a body over 1,000,000 bytes is refused with 413 before it is read. | `AMB-94`; `main.py` |
| Nit 2 pickers | The two record pickers and Quick add's search stop at 200 characters, like the other search boxes. | `AMB-92` (extended); `SearchSelect`, `QuickAddDialog` |
| Nit 3 website link | The link is built only from an `http` or `https` address (`webLink`); anything else is shown as plain text. | `AMB-95`; `lib/links.ts`, `OrganizationPage.tsx` |
| Nit 4 speed test | Warms up with one request, then takes the median of seven drops against the 100 ms budget, and fails any single one over 300 ms. | `AMB-97`; `test_performance.py` |
| Nit 5 message | "Remove tabs, line breaks and other control characters." | `services/validation.py` |

## Assumptions

- **1,000,000 bytes** is about 200 times the largest legitimate request (a note of 5,000 characters is at most 20 KB in UTF-8). The limit uses the declared `Content-Length`. A client that sends a body in pieces with no declared length is not limited by this; the field rules still refuse an oversized value after it has been read. Closing that needs a wrapper around the request stream or a reverse proxy, which suits a deployment more than an MVP.
- **The speed test's median-and-ceiling rule** is a judgement. The budget in the spec (`QB1`) is about what a person feels, so the typical drop must be inside it; the three-times ceiling still catches a real regression that is slow every time.
- **The unhandled-error answer says "Try again in a moment"**, matching the browser's own wording for a 500, so both read the same.
- **A website that is not an `http` or `https` address is shown as text, not hidden**, so a person can see it and correct it by editing.

## Checked again after the fixes

`npm test`: static checks pass; 353 pytest, 246 Vitest, 121 Playwright (the last full run). The spec diff against `ec69874` is 0 lines.
