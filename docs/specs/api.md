# Spec: API contract

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

`A17` JSON under `/api`. Ids are integers. Every route except `GET /api/health`, `GET /api/auth/config` and, in local mode, `POST /api/auth/local` needs a session token in an `Authorization: Bearer` header (`AU7`). Without one, or with one that has expired, is badly signed or was issued anywhere else, the answer is a 401 with the code `unauthorized` and "Sign in to continue." When Supabase's signing keys can't be fetched, so a token can't be checked, the answer is a 503 with the code `sign_in_unavailable` and "We can't check your sign-in just now. Try again in a moment.", which does not end the session (`AU3`). Errors are `{ "error": { "code", "message", "fields": { name: message } } }` with a 422 for validation, 409 for duplicates (with `existing_id`), 404 when not found or archived, 413 for a body over 1,000,000 bytes, and a `server_error` with a fixed message for anything unexpected. Money is `*_cents` integers on the wire. An id outside 1 to 2,147,483,647 is a 404 in the path and a 422 in a body or filter; a page number is at most 1,000,000. The app answers only to the hosts `127.0.0.1` and `localhost`, the `onrender.com` address Render gives the service, and any in `ALLOWED_HOSTS`; any other host gets a 400. Every API response, errors included, carries `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and a `default-src 'none'; frame-ancestors 'none'` policy. The same server serves the built frontend for every path outside `/api` (`RUN1`), and an unknown path under `/api` is a JSON 404. The pages carry the same headers, except that their policy lets them load only the app's own scripts, styles, fonts and images, and connect only to the app itself and the Supabase address. Built files with a content hash in their name may be cached; the page itself may not. The interactive API page, and the API schema at `/api/openapi.json` it reads, are off unless `API_DOCS=1`; off, both are a 404.

| ID | Method and path | Purpose |
| --- | --- | --- |
| `A1` | `GET /api/health` | Liveness for the test runner and Render's health check. Needs no sign-in |
| `A2` | `GET /organizations`, `/contacts`, `/deals` | List with `q`, `sort`, `order`, `page`, `page_size` (up to 100), plus `status` and `organization_id` (contacts), `stage`, `late`, `organization_id` and `contact_id` (deals). An unknown `sort` is a 422. Returns `{ items, total, page, page_size }`. `GET /organizations/industries` gives the distinct industries of active organizations |
| `A3` | `POST` the same paths | Create |
| `A4` | `GET /organizations/{id}` and the others | One record, with linked counts, and `created_by` and `updated_by` as `{ id, name }` with `created_at` and `updated_at`, and `changed`, true once anyone has changed it since it was added (`AU8`) |
| `A5` | `PATCH` the same | Update. Changing a deal's stage goes through the stage rule (`R6`) |
| `A6` | `DELETE` the same | Archive, cascading. Returns the counts archived |
| `A7` | `GET .../{id}/archive-preview` | Counts for the confirmation, without archiving |
| `A8` | `GET /contacts/{id}/activities`, `/deals/{id}/activities`, `/organizations/{id}/activities` | Timeline, newest first, at most 500. Each entry carries its contact and deal as `{ id, name }`, `created_by` as `{ id, name }`, and `overdue` and `days_overdue` |
| `A9` | `POST /activities` | Create, tied to a contact or a deal (at least one). When both are given, the contact's organization must be the deal's, else a 422 on `deal_id` |
| `A10` | `PATCH /activities/{id}`, `DELETE /activities/{id}` | Edit, mark done, archive. A stage-change entry can't be changed (422 on `kind`); `done` without a follow-up date is a 422 |
| `A11` | `GET /follow-ups` | Open follow-ups (user activities with a follow-up date, not done), sorted by date, with `overdue` and `days_overdue`. Returns `{ items, total }`, with an optional `limit` |
| `A12` | `GET /pipeline` | Open deals by column in position order, with column and board totals |
| `A13` | `POST /deals/{id}/move` | Body `{ stage, before_id? }`. Sets stage, probability and position, writes the timeline entry, returns the fresh `/pipeline`. A `before_id` not in the target column is a 422 and nothing changes |
| `A14` | `GET /dashboard` | Every dashboard figure and series in one response. Each recent activity carries `created_by` as `{ id, name }` |
| `A15` | `GET /search?q=` | Grouped results |
| `A16` | `GET /settings`, `PATCH /settings` | The signed-in person's own settings: currently only `welcome_dismissed` |
| `A20` | `GET /api/auth/config` | Open to everyone. `{ mode }`: `supabase`, with `supabase_url` and `publishable_key`, or `local`. Nothing secret |
| `A21` | `POST /api/auth/local` | Local mode only; otherwise a 404. Body `{ email, password }`. A made-up teammate's email and password give `{ access_token, expires_at }`; anything else is a 401 with "That email and password don't match." (`AU6`) |
| `A22` | `GET /api/me` | The signed-in person: `{ id, name, email, initials }`. A person's first request adds them to the users table (`AU5`) |
| `A23` | `POST /api/auth/local/renew` | Local mode only; otherwise a 404. With a valid local token, a fresh `{ access_token, expires_at }` for the same person (`AU3`, `AU6`) |

`A18` `before_id` places a card in front of another card in that column; omitted means last. Positions are integers 1,000 apart; a card dropped between two takes the midpoint, and the service renumbers a column only when the gap is used up. A deal that arrives in a column any other way goes last.

`A19` A deal's `contact_id` must belong to its organization; a mismatch is a 422. The contact side of this rule is `F-CON5`.
