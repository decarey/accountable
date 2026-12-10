# Spec: API contract

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

`A17` JSON under `/api`. Ids are integers. Errors are `{ "error": { "code", "message", "fields": { name: message } } }` with a 422 for validation, 409 for duplicates (with `existing_id`), 404 when not found or archived, 413 for a body over 1,000,000 bytes, and a `server_error` with a fixed message for anything unexpected. Money is `*_cents` integers on the wire. An id outside 1 to 2,147,483,647 is a 404 in the path and a 422 in a body or filter; a page number is at most 1,000,000. The API answers only to the hosts `127.0.0.1` and `localhost` (plus any in `ALLOWED_HOSTS`), else a 400. Every response, errors included, carries `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and a `default-src 'none'; frame-ancestors 'none'` policy. The interactive API page is off unless `API_DOCS=1`.

| ID | Method and path | Purpose |
| --- | --- | --- |
| `A1` | `GET /api/health` | Liveness for the test runner |
| `A2` | `GET /organizations`, `/contacts`, `/deals` | List with `q`, `sort`, `order`, `page`, `page_size` (up to 100), plus `status` and `organization_id` (contacts), `stage`, `late`, `organization_id` and `contact_id` (deals). An unknown `sort` is a 422. Returns `{ items, total, page, page_size }`. `GET /organizations/industries` gives the distinct industries of active organizations |
| `A3` | `POST` the same paths | Create |
| `A4` | `GET /organizations/{id}` and the others | One record, with linked counts |
| `A5` | `PATCH` the same | Update. Changing a deal's stage goes through the stage rule (`R6`) |
| `A6` | `DELETE` the same | Archive, cascading. Returns the counts archived |
| `A7` | `GET .../{id}/archive-preview` | Counts for the confirmation, without archiving |
| `A8` | `GET /contacts/{id}/activities`, `/deals/{id}/activities`, `/organizations/{id}/activities` | Timeline, newest first, at most 500. Each entry carries its contact and deal as `{ id, name }`, and `overdue` and `days_overdue` |
| `A9` | `POST /activities` | Create, tied to a contact or a deal (at least one). When both are given, the contact's organization must be the deal's, else a 422 on `deal_id` |
| `A10` | `PATCH /activities/{id}`, `DELETE /activities/{id}` | Edit, mark done, archive. A stage-change entry can't be changed (422 on `kind`); `done` without a follow-up date is a 422 |
| `A11` | `GET /follow-ups` | Open follow-ups (user activities with a follow-up date, not done), sorted by date, with `overdue` and `days_overdue`. Returns `{ items, total }`, with an optional `limit` |
| `A12` | `GET /pipeline` | Open deals by column in position order, with column and board totals |
| `A13` | `POST /deals/{id}/move` | Body `{ stage, before_id? }`. Sets stage, probability and position, writes the timeline entry, returns the fresh `/pipeline`. A `before_id` not in the target column is a 422 and nothing changes |
| `A14` | `GET /dashboard` | Every dashboard figure and series in one response |
| `A15` | `GET /search?q=` | Grouped results |
| `A16` | `GET /settings`, `PATCH /settings` | Currently only `welcome_dismissed` |

`A18` `before_id` places a card in front of another card in that column; omitted means last. Positions are integers 1,000 apart; a card dropped between two takes the midpoint, and the service renumbers a column only when the gap is used up. A deal that arrives in a column any other way goes last.

`A19` A deal's `contact_id` must belong to its organization; a mismatch is a 422. The contact side of this rule is `F-CON5`.
