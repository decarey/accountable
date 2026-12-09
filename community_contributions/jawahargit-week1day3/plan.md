# Plan: building the Accountable MVP

This plan builds what `docs/intent.md` asks for, as `docs/spec.md` describes it, on the stack in `docs/TECH_STACK.md`. The look is mockup C, Midnight (`docs/mockups/c-midnight-*.html`). When this plan and the spec disagree, the spec wins; when the spec is silent, this plan decides.

Work happens on the `mvp` branch. Each phase ends with its tests passing, so the build can stop after any phase and still run.

## Files that change

Everything below is new, except `docs/STATUS.md`. `README.md` is the course's own guide and is left as it is.

### Repo root

| File | What it holds |
|---|---|
| `package.json` | npm workspace with `frontend/`. Scripts: `dev`, `test`, `test:backend`, `test:frontend`, `test:e2e`, `seed`, `audit`. Dev dependencies: `concurrently`, `@playwright/test` |
| `package-lock.json` | Locked npm dependencies |
| `pyproject.toml`, `uv.lock` | The Python project: FastAPI, Uvicorn, SQLAlchemy, Pydantic, email-validator; dev group: pytest, httpx |
| `playwright.config.ts` | End-to-end tests in `e2e/`, the installed Google Chrome (`channel: "chrome"`), and two `webServer` entries that start a test backend and frontend on their own ports with their own database |
| `data/.gitkeep` | Keeps the folder for `data/accountable.db`, which `.gitignore` already leaves out (`*.db`) |
| `docs/STATUS.md` | How to run the app, and what is done |

### Backend, `backend/`

| File | What it holds |
|---|---|
| `__init__.py`, `app/__init__.py` | Package markers |
| `app/main.py` | The FastAPI app: routers under `/api`, error handlers that turn rule breaks into clear JSON messages, and a startup hook that creates and seeds the database when its tables don't exist yet (not merely when the file is missing, so an empty file left by a crash still gets seeded). Mounts the test-reset router only when `ACCOUNTABLE_TEST=1` |
| `app/config.py` | Settings from the environment: `ACCOUNTABLE_DB` (default `data/accountable.db`), `ACCOUNTABLE_TEST`, the port, and the allowed hosts and origin derived from it |
| `app/security.py` | The security baseline from the spec, as middleware and one dependency: allowed `Host` check, `Origin` check, JSON-only writes, the 1 MB body limit, security headers on every response, an error handler that never returns stack traces, and `current_user`, which every router depends on and which returns the single local user until sign-in arrives |
| `app/db.py` | SQLAlchemy Core: the engine (with `PRAGMA foreign_keys=ON` on every connection), the four tables, indexes, and `create_all` |
| `app/rules.py` | Pure functions: stage list and usual probabilities, `is_open`, `is_late(deal, today)`, `expected_revenue`, follow-up state (overdue or upcoming), name and email normalisation for duplicate checks, card positions between two neighbours |
| `app/schemas.py` | Pydantic models for every request and response, with the spec's field rules (lengths, ranges, email format, enums) |
| `app/listing.py` | Shared search, sort and paging for the three list endpoints: whitelisted sort columns, `LIKE` search on lowercased text, `page` and `page_size` (25, at most 100), and the total count |
| `app/routes/organizations.py` | List, create, read, update, delete, delete-impact |
| `app/routes/contacts.py` | The same, plus the status filter and the contact's timeline |
| `app/routes/deals.py` | The same, plus `move` and the deal's timeline. Every stage change goes through one function that applies the probability rule, sets the close date for Won or Lost, refuses to move a closed deal, and writes the stage-change entry |
| `app/routes/activities.py` | Create, update (including marking done) and delete activities; refuses edits to stage-change entries |
| `app/routes/pipeline.py` | The board: each column's cards in order, counts, totals and expected revenue; Won and Lost limited to the last 90 days |
| `app/routes/dashboard.py` | Every figure, series and list on the dashboard in one response |
| `app/routes/testing.py` | `POST /api/test/reset`: wipes and reseeds the database. Only mounted when `ACCOUNTABLE_TEST=1` **and** the database is not the default `data/accountable.db`; the app refuses to start if the flag is set on the real database |
| `app/seed.py` | The sample data, generated relative to today from a fixed random seed, so it's the same shape every time. Runs as `python -m backend.app.seed` |
| `tests/conftest.py` | A fresh temporary database and a FastAPI `TestClient` for each test, and a fixed "today" |
| `tests/test_*.py` | The backend unit tests listed under Proof |

### Tables

| Table | Columns |
|---|---|
| `organizations` | `id`, `name`, `name_key` (unique), `website`, `industry`, `notes`, `created_at`, `updated_at` |
| `contacts` | `id`, `first_name`, `last_name`, `email`, `email_key` (unique, null allowed), `phone`, `job_title`, `organization_id` (foreign key, `ON DELETE SET NULL`), `status`, `created_at`, `updated_at` |
| `deals` | `id`, `name`, `organization_id` (foreign key, `ON DELETE RESTRICT`), `main_contact_id` (foreign key, `ON DELETE SET NULL`), `stage`, `value_cents`, `probability`, `close_date`, `position` (a real number), `created_at`, `updated_at` |
| `activities` | `id`, `type` (`note`, `call`, `email`, `meeting` or `stage_change`), `contact_id` and `deal_id` (exactly one set, both `ON DELETE CASCADE`), `description`, `occurred_at`, `follow_up_date`, `done`, `created_at`, `updated_at` |

`name_key` and `email_key` hold the trimmed, lowercased value, so the unique index enforces concern 5. Money is stored in whole cents. Dates are calendar dates; `occurred_at` is a local date and time.

### Frontend, `frontend/`

| File | What it holds |
|---|---|
| `package.json` | React, React DOM, React Router, TanStack Query, TanStack Table, Recharts, dnd-kit (`core`, `sortable`, `utilities`), React Hook Form, Zod, `@hookform/resolvers`, Radix Dialog, Sonner (toasts), Lucide, and the Fontsource packages for Instrument Sans, Instrument Serif and JetBrains Mono. Dev: Vite, TypeScript, Vitest, Testing Library, jsdom |
| `vite.config.ts` | React plugin; `/api` proxied to the backend port from `ACCOUNTABLE_API_PORT` (default 8000); Vitest settings |
| `tsconfig.json`, `index.html` | The usual |
| `src/main.tsx`, `src/App.tsx` | Fonts, styles, the query client and the routes |
| `src/styles/tokens.css` | Every color, radius, shadow and font token from the spec's Design section, as CSS variables |
| `src/styles/global.css` | Base styles, focus ring, layout of the shell |
| `src/api/client.ts` | `fetch` wrapper that turns the backend's error messages into thrown errors with a field and a message |
| `src/api/hooks.ts` | TanStack Query hooks for every endpoint, and the cache updates after each change |
| `src/api/types.ts` | Types matching the backend's schemas |
| `src/lib/url.ts` | `safeUrl`: returns a link only for `http` and `https` addresses, so a stored `javascript:` address is shown as plain text |
| `src/lib/format.ts` | Money (`$48,500`, `$846K`, `$1.2M`), dates ("11 Dec", "15 Jan '27", "Today, 14:20"), relative timing ("6 days", "Yesterday") |
| `src/lib/stages.ts` | Stage names, order, colors and text shades |
| `src/components/` | `Sidebar`, `PageHeader`, `Button`, `Panel`, `Badge`, `StageBadge`, `ProbabilityRing`, `DataTable` (on TanStack Table), `SearchBox`, `Pagination`, `Dialog`, `DeleteDialog` (reads delete-impact), `Timeline`, `ActivityForm`, `EmptyState` |
| `src/forms/` | `OrganizationForm`, `ContactForm`, `DealForm`, each with a Zod schema mirroring the backend rules |
| `src/pages/` | `Dashboard`, `Pipeline`, `Deals`, `DealPage`, `Contacts`, `ContactPage`, `Organizations`, `OrganizationPage`, `NotFound` |
| `src/pages/dashboard/` | `Greeting`, `FigureTiles`, `RevenueChart` (Recharts), `Funnel` (a small SVG component), `DealsWonChart` (Recharts), `FollowUps`, `RecentActivity` |
| `src/pages/pipeline/` | `Board`, `Column`, `DealCard`, and `moves.ts`, the pure logic for where a dropped card lands and what the figures become |
| `src/**/*.test.ts(x)` | The frontend unit tests listed under Proof |

### End-to-end tests, `e2e/`

| File | What it holds |
|---|---|
| `fixtures.ts` | Resets the test database before each test through `POST /api/test/reset`, collects browser console errors so any test fails if one appears, and fails any test whose page requests another host |
| `drag.ts` | A drag helper that moves the real mouse in small steps (press, move past dnd-kit's activation distance, move to the target, release). Playwright's one-step `dragTo` doesn't trigger dnd-kit's pointer sensor reliably |
| `*.spec.ts` | The end-to-end tests listed under Proof |

### Commands

| Command | What it runs |
|---|---|
| `npm run dev` | `concurrently` starts `uv run uvicorn backend.app.main:app --reload --reload-dir backend --host 127.0.0.1 --port 8000` and the Vite dev server on 5173 (`strictPort`, so a busy port fails loudly instead of moving) |
| `npm run seed` | `uv run python -m backend.app.seed --reset`. It empties and refills the tables inside the existing file rather than deleting the file, so it works while the app is running, including on Windows, where an open file can't be deleted |
| `npm test` | `test:backend`, then `test:frontend`, then `test:e2e`; stops at the first failure |
| `npm run test:backend` | `uv run pytest backend/tests` |
| `npm run test:frontend` | `vitest run` in the frontend workspace |
| `npm run audit` | `npm audit --omit=dev --audit-level=high`, then `uvx pip-audit` on the locked Python dependencies. Needs the internet, so it isn't part of `npm test`; it runs at the end of phase 8 and before each merge |
| `npm run test:e2e` | `playwright test`. The backend runs on 8100 with `ACCOUNTABLE_TEST=1` and `ACCOUNTABLE_DB=data/test.db`; the frontend runs on 5174 pointed at it. Both `webServer` entries set `reuseExistingServer: false`, so the tests always start their own servers and can never attach to the dev servers and your data |

All commands are plain npm scripts calling `uv`, `vite` and `playwright`, with no shell syntax, so they work the same on Mac, Linux and Windows. Environment variables for the test servers are set in `playwright.config.ts`, not on the command line.

## Order of work

### Phase 1: the skeleton

1. Root `package.json` with the workspace and scripts; `pyproject.toml` with `uv add` for the backend and dev dependencies.
2. A FastAPI app with `GET /api/health`, and a Vite React app that shows the Midnight sidebar and an empty page for each route. Both listen on this computer only: Uvicorn with `--host 127.0.0.1`, Vite with `server.host: 'localhost'`.
3. `security.py` from the start, so every route added later is covered without anyone remembering to: host and origin checks, JSON-only writes, body limit, headers, safe errors and `current_user`. The frontend's Content-Security-Policy is set in `vite.config.ts` for the dev server and the build.
4. `playwright.config.ts` with both `webServer` entries, and one smoke test for each kind: a pytest that calls `/api/health`, a Vitest that renders the sidebar, and a Playwright test that opens `/` and sees the sidebar.
5. **A drag spike**, to take the riskiest unknown out early: a throwaway page with two dnd-kit columns of three cards, and a Playwright test using `e2e/drag.ts` that moves a card between columns and within one and checks the order. If it can't be made reliable, the board's design is reconsidered now, not in phase 6. The page is deleted at the end of the phase; `drag.ts` stays.
6. `docs/STATUS.md` says how to run it.

**Done when** `npm run dev` shows the shell in a browser, `npm test` runs all three smoke tests and `test_security.py` and passes, and the drag spike passes ten runs in a row.

### Phase 2: data, rules and sample data

1. `db.py` with the four tables, foreign keys and unique indexes.
2. `rules.py` with every rule as a pure function.
3. `seed.py` with the sample data from the spec: 25 organizations, 80 contacts, 60 deals, 250 activities, stage-change entries that match each deal's history, 5 late deals, 6 overdue and 8 upcoming follow-ups, Won and Lost spread across the past 12 months.
4. The startup hook that creates and seeds a database with no tables; `npm run seed` resets it in place.

**Done when** the rules and seed tests pass, and `npm run seed` makes a database with the counts above.

### Phase 3: the API

1. `listing.py`, then list, create, read, update and delete for organizations, contacts and deals, with search, sort, paging and the contact status filter.
2. Delete-impact endpoints and the delete rules: blocked organization delete, set-null and cascade behaviour.
3. The single stage-change function, `PATCH` stage changes and `POST /api/deals/{id}/move` with positions.
4. Activities: create, update, mark done, delete; stage-change entries locked.
5. Timelines for contacts (own activities plus those on their deals) and deals.
6. `GET /api/pipeline` and `GET /api/dashboard`.
7. The test-reset router.

**Done when** every backend test under Proof passes.

### Phase 4: the frontend foundation

1. Tokens, global styles, the three fonts from Fontsource, the Sidebar with its expected-revenue panel, PageHeader, Button, Panel, Badge, Dialog and toasts.
2. The API client, types and query hooks.
3. Formatting helpers and stage constants.

**Done when** the format and component unit tests pass, and the shell matches the mockup's sidebar and page header by eye.

### Phase 5: tables, forms and record pages

1. `DataTable`, `SearchBox`, `Pagination`, and the Organizations, Contacts (with the status filter) and Deals tables, with late deals marked.
2. The three forms, with field errors from Zod and from the server (such as a duplicate email), and the unsaved-changes prompt.
3. `DeleteDialog`, driven by delete-impact, including the blocked case.
4. The organization, contact and deal pages, `Timeline` and `ActivityForm`, with the stage selector on open deals.

**Done when** the form and table unit tests pass, and every action works by hand.

### Phase 6: the pipeline board

1. `moves.ts` first, with its tests: where a card lands, which moves are allowed (closed cards stay in their column), and the new column figures.
2. The board with dnd-kit: six columns, solid headers, cards, the drop slot, the add-deal button at each column's foot, and keyboard dragging.
3. Optimistic moves: the figures change when the card lands, the server confirms, and a failed save puts the card back with a message.

**Done when** the board tests pass and the board matches `c-midnight-pipeline.png` by eye.

### Phase 7: the dashboard

1. Greeting, figure tiles with the win-rate ring.
2. Revenue line, funnel, deals-won bars.
3. Follow-ups with mark-done, and recent activity.

**Done when** the dashboard tests pass and the page matches `c-midnight-dashboard.png` by eye.

### Phase 8: end to end and the final check

1. The full Playwright suite under Proof.
2. A Playwright comparison of the dashboard and pipeline with the chosen mockup's screenshots at 1440 pixels, fixing differences that aren't deliberate.
3. A run through every section and action in Chrome by hand, then a quicker pass in Edge, Safari and Firefox.
4. `npm run audit`, fixing or upgrading any library with a high or critical problem, and a check from another device on the network that the app can't be reached.
4. `docs/STATUS.md` updated.

**Done when** `npm test` passes from a clean clone and the hand check finds no console errors.

## Risks

| Risk | Why it matters | What the plan does |
|---|---|---|
| **Card order on the board** | Cards must stay exactly where they're dropped, within and between columns, after a refresh. Renumbering every card on each move is slow and easy to get wrong. | Each deal has a real-number `position`. A drop sets it halfway between its new neighbours, in one request. When the gap gets too small, that column is renumbered on the server. `moves.ts` and the backend tests cover top, middle, bottom and empty columns. |
| **Optimistic drag going wrong** | The figures must change as the card lands, but the server can still refuse (a closed deal, a lost connection). | The board updates the cache first, sends the move, and rolls back with a message on failure. A test forces a failed move. |
| **Foreign keys off in SQLite** | SQLite ignores foreign keys unless each connection turns them on, so delete rules would quietly fail. | `db.py` sets `PRAGMA foreign_keys=ON` on every connection, and tests check each delete rule against the database, not only the API response. |
| **Dates and "today"** | Late deals, overdue follow-ups and "last 12 months" depend on the date. Tests run near midnight, or seed data made yesterday, could give different answers. | The backend reads today from one function that tests can fix. The seed is relative to the day it runs, and end-to-end tests reset it before each test and read expected figures from the API instead of hard-coding them. |
| **Duplicate checks** | Two records that differ only in capitals or spaces must clash, with a clear message. | Normalised `name_key` and `email_key` columns with unique indexes; the API turns the index error into "Another contact already has this email: Jane Cho." |
| **Speed at 1,000 records** | Search, sort and the board must stay quick. | Searching, sorting and paging on the server with indexes on the sorted and searched columns; Won and Lost limited to 90 days on the board; a backend test loads the intent's volumes and checks the list, board and dashboard endpoints stay under the spec's limits. |
| **Running on Windows** | Shell syntax in npm scripts breaks on Windows. | Scripts call programs directly; `concurrently` runs two at once; environment variables live in config files. |
| **End-to-end tests touching real data** | The tests must never change the salesperson's database. If Playwright found the dev servers already running on its ports, it could quietly test against them. | Separate ports and a separate `data/test.db`; `reuseExistingServer: false`; the reset endpoint exists only with `ACCOUNTABLE_TEST=1` on a database other than the default, and the app refuses to start otherwise. |
| **Dragging in end-to-end tests** | dnd-kit listens for pointer movement past a small distance; Playwright's one-step drag often doesn't trigger it, which makes board tests flaky or impossible. | The phase 1 spike proves a step-by-step mouse helper (`e2e/drag.ts`) works before any board code is written. |
| **Resetting while the app runs** | Deleting the database file while the backend has it open fails on Windows and can leave the app pointing at a missing file elsewhere. | The reset empties and refills tables inside the same file. |
| **A slow machine failing the speed test** | Timing tests can fail on a busy laptop even when the code is fine, and a flaky `npm test` gets ignored. | The volume data is built once per test run, each timing is the median of three runs, and a failure message says which endpoint and how slow. |
| **Contrast and brand** | Brand colors are too light for small text, and Instrument Serif must stay an accent. | All colors come from `tokens.css`, which holds the spec's tested values; the visual comparison in phase 8 checks it. |
| **Websites attacking the app on this computer** | With no sign-in, any website open in the same browser could try to send requests to `localhost`: a form that posts to the API (cross-site request forgery), or DNS rebinding to read its data. | The spec's security baseline: `Host` and `Origin` checks, JSON-only writes, no CORS, frame blocking. It lives in `security.py` from phase 1, so new routes can't miss it, and `test_security.py` proves each part. |
| **Harmful input** | A `javascript:` website or a `<script>` in a contact's name would run when shown or clicked; search text could change a query. | Validation on the server, `safeUrl` in the frontend, React's escaping with no raw HTML, bound parameters, a fixed list of sort columns, and escaped `%` and `_`. Tested at both ends. |
| **A strict Content-Security-Policy breaking development** | Vite's dev server needs inline scripts to reload, which a strict policy blocks, so the app might work in development and break when built, or the other way round. | Two policies in `vite.config.ts`, one for development and a strict one for the build; the end-to-end suite runs against the dev server, and phase 8 loads the built app once to check the strict policy. |
| **No internet** | The app must work offline. | Fonts are bundled from Fontsource; no other external requests. The end-to-end suite fails on any request to another host. |

### The riskiest step

Phase 6, the pipeline board. It combines the most moving parts in one screen: dragging between and within six columns, positions that must survive a refresh, figures that change before the server answers, rollback on failure, closed cards that may only move within their column, and keyboard dragging, all of which then has to be driven from Playwright. The plan lowers the risk in three ways: the drag spike in phase 1 proves the test approach first; the backend `move` endpoint and its tests are done in phase 3, so the board only has to call it; and `moves.ts` holds the landing logic as pure functions with their own tests, so the component stays thin.

Second is phase 3's single stage-change function, because five rules meet there (probability, close date, final stages, the timeline entry, the dashboard figures). Every path that changes a stage, `PATCH`, `move` and the deal page's selector, goes through it.

### What this could break

The MVP is the first code in the repo, so there's little existing behaviour to break. These are the places it touches what's already there:

- **The salesperson's data,** through tests or the reset. Covered by the safeguards in the table above.
- **Other apps using ports 8000 and 5173.** Both servers use fixed ports and fail with a clear message if one is taken, rather than starting somewhere unexpected.
- **The repo's existing files.** `.gitignore` already covers `*.db`, `node_modules/` and Playwright's output, so it doesn't change. `README.md`, `AGENTS.md`, `.claude/` and `.mcp.json` are left alone.
- **Pulling Ed's later changes.** Ed's `main` holds the course, not a build, so a merge from it shouldn't touch the MVP's files. Catching up from one of Ed's day branches would conflict, as `README.md` explains.
- **Future changes to the tables.** There are no migrations, so a later change to a table means resetting to sample data and losing the salesperson's changes. Acceptable for the MVP (see below); the next intent that changes a table needs a migration step.

### Decided against

| Option | Why not |
|---|---|
| An ORM | The stack says SQLAlchemy Core. Four tables don't need one. |
| Database migrations (Alembic) | Nothing to migrate yet, and the planned move to Supabase will bring its own. Recorded above as what a table change would break. |
| Paging, search and sort in the browser | Fine for a few hundred rows, too slow at 2,000 contacts and 10,000 activities. |
| Whole-number positions, renumbered on each move | Writes every card in the column on each drop. |
| Recharts' built-in funnel | It can't keep the spec's minimum band width, so a small SVG component draws the funnel. |
| A component library such as MUI or Chakra | Its look would have to be overridden everywhere to match the brand. Radix supplies the hard, accessible parts (dialogs) and the rest is our own CSS on the tokens. |
| Tailwind or CSS-in-JS | Plain CSS on the design tokens is enough for this size and keeps the styles readable next to the spec. |
| A global state library such as Redux | TanStack Query already holds the server data, which is nearly all the state there is. |
| Sign-in and user accounts now | Out of scope in the intent; the course adds sign-in with Supabase in a later session. `current_user` is the single place it will plug in. |
| Rate limiting | Only this computer can reach the app, so there's no one else to limit. Comes with sign-in and deployment. |
| HTTPS on the local server | Traffic never leaves the computer. HTTPS comes with deployment. |
| Encrypting the database file | The operating system's disk encryption already protects it, and the app would need somewhere to keep the key. |
| An owner on every record, ready for several users | Guessing the shape of multi-user data before the intent for it. `current_user` is enough of a hook. |
| Live updates between tabs | One person, one computer. Data refreshes when a page opens or after a change. |
| Serving the built frontend from FastAPI | The intent asks for one command to run it, and `npm run dev` is that command. A production build comes with deployment. |
| A separate test database server | A separate SQLite file is enough. |
| Money as a decimal number | Stored in whole cents, so totals never pick up rounding errors. |

## Proof

Each test is named for what it shows. All of them run in `npm test`.

### Backend unit tests (pytest, `backend/tests/`)

**`test_rules.py`**
- Each stage's usual probability matches the spec.
- A deal is late only when open and its close date is before today.
- Expected revenue is value times probability, and closed deals count for nothing.
- A follow-up is overdue before today, upcoming from today to 14 days ahead, and neither when done.
- Names and emails are normalised by trimming and lowercasing.
- A new position falls between its neighbours, and at the top or bottom of a column.

**`test_seed.py`**
- The seed makes 25 organizations, 80 contacts, 60 deals and 250 activities.
- Every stage, contact status and activity type appears.
- 5 deals are late, 6 follow-ups are overdue and 8 are upcoming.
- Each deal's stage-change entries match its stage.
- Every month of the last 12 has at least one deal won.
- The reset command replaces changed data with fresh sample data.

**`test_organizations.py`, `test_contacts.py`, `test_deals.py`**
- Create, read, update and delete each record.
- Search finds records by each searchable column, ignoring capitals.
- Each sortable column sorts both ways; unknown sort columns are refused.
- Paging returns 25 rows and the right total.
- Contacts filter by status.
- Required fields and field rules are enforced with clear messages.
- A second organization with the same name, or contact with the same email, is refused, ignoring capitals and spaces.
- A deal needs an organization; its main contact must belong to it; changing the organization clears the main contact.

**`test_delete_rules.py`**
- An organization with deals can't be deleted, and the message says how many.
- Deleting an organization keeps its contacts with no organization.
- Deleting a contact deletes its activities and keeps its deals with no main contact.
- Deleting a deal deletes its activities, including stage changes.
- Each delete-impact response gives the counts the dialog shows.

**`test_stage_changes.py`**
- A stage change sets the new stage's usual probability, replacing one set by hand.
- Changing the probability by hand keeps the stage.
- Moving to Won or Lost sets the close date to today and the probability to 100% or 0%.
- A Won or Lost deal can't change stage, by `PATCH` or by `move`, but can be reordered in its column.
- Each stage change adds one "Moved from X to Y" entry, which can't be edited or deleted.

**`test_pipeline.py`**
- Columns come in stage order with cards in position order.
- Column counts, totals and expected revenue match the cards.
- Won and Lost hold only the last 90 days.
- A move to another column, or within one, puts the card exactly between the given neighbours, and it stays there on the next read.
- A new deal goes to the foot of its column.

**`test_activities.py`**
- Activities are created on a contact or a deal, never both or neither.
- Edit, mark done and delete work for ordinary activities.
- A contact's timeline includes activities on its deals, newest first.
- A deal's timeline lists its activities and stage changes, newest first.

**`test_dashboard.py`**
- With known data, every figure tile, the 12 monthly revenue and deal counts, the funnel bands and the win rate are exact.
- Follow-ups list overdue first, oldest first, then upcoming soonest first, and done follow-ups drop out.
- Recent activity shows the 10 latest, stage changes included.
- Marking a deal won changes revenue, deals won, win rate and the open pipeline at once.

**`test_volume.py`**
- With 1,000 organizations, 2,000 contacts, 1,000 deals and 10,000 activities, a list page, a search and a sort answer in under half a second, and the board and dashboard in under a second.

**`test_security.py`**
- A request whose `Host` isn't `127.0.0.1` or `localhost` on the right port is refused with 400.
- A request with an `Origin` from another site is refused with 403; the app's own origin is accepted.
- A `POST`, `PATCH` or `DELETE` sent as a form or plain text, not JSON, is refused with 415.
- A body over 1 MB is refused with 413.
- Unknown fields, out-of-range values and a sort column not on the list are refused with a clear message.
- No response carries CORS headers, even when asked.
- Every response has `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control` and `Content-Security-Policy`.
- A forced server error returns a short message with no stack trace, SQL or file path.
- A website starting with `javascript:`, `data:` or anything but `http` or `https` is refused.
- Search text containing `%`, `_`, quotes and SQL keywords matches literally and changes nothing.
- Every route depends on `current_user` (checked by walking the app's routes).
- The server's address in the dev command is `127.0.0.1`.

**`test_test_reset.py`**
- The reset endpoint exists only when `ACCOUNTABLE_TEST=1`.
- The app refuses to start with `ACCOUNTABLE_TEST=1` on the default database.
- The startup hook seeds a database file that exists but has no tables.
- `npm run seed`'s reset works while another connection has the database open.

### Frontend unit tests (Vitest, `frontend/src/`)

- **`lib/url.test.ts`**: `safeUrl` keeps `http` and `https` links and drops `javascript:`, `data:`, `vbscript:` and odd spellings such as `JaVaScRiPt:` and leading spaces.
- **`lib/format.test.ts`**: money in full and short form; dates this year and later years; relative timing for overdue and upcoming.
- **`pages/pipeline/moves.test.ts`**: where a dropped card lands; open cards can move anywhere; Won and Lost cards only within their column; column totals and expected revenue after a move.
- **`forms/*.test.tsx`**: each form shows required-field and format errors; the deal form limits the main contact to the organization's contacts and clears it when the organization changes; server errors appear under the right field; closing with unsaved changes asks first.
- **`components/DataTable.test.tsx`**: clicking a heading sorts and shows the arrow; the search box waits for a pause; paging controls and "Showing 26-50 of 312"; the empty-search message.
- **`components/DeleteDialog.test.tsx`**: shows the counts from delete-impact; a blocked delete has no Delete button.
- **`components/Timeline.test.tsx`**: entries newest first; stage changes have no buttons; overdue follow-ups are marked.
- **`pages/dashboard/*.test.tsx`**: the greeting changes with the time of day and names overdue and late counts; tiles show the API's figures; the funnel never draws a band narrower than half its width.
- **`components/Sidebar.test.tsx`**: marks the current section and shows expected revenue.

### End-to-end tests (Playwright with Chrome, `e2e/`)

Every test fails if the browser console shows an error or the page requests another host.

- **`start.spec.ts`**: the app opens on the dashboard with sample data on every screen (criterion 1).
- **`organizations.spec.ts`, `contacts.spec.ts`, `deals.spec.ts`**: add, search, sort, edit and delete each record; changes survive a reload; a duplicate name or email is refused; deleting asks first and follows the rules, including the blocked organization delete (criterion 2).
- **`linked-records.spec.ts`**: contacts filter by status; each record page shows its linked records; a contact's timeline includes its deals' activities (criterion 3).
- **`pipeline.spec.ts`**: drag a card to another column and its stage and probability change on the board and in the deals list; drag within a column and to the top and bottom; reload and every card is where it was dropped; column and board figures change as soon as the card lands; a deal added in a column starts at that stage; late cards stand out; a Won card can't leave its column; the board works with the keyboard (criterion 4).
- **`activities.spec.ts`**: log a note, call, email and meeting on a contact and a deal, with and without a follow-up; they appear newest first with stage-change entries; follow-ups show on the dashboard as upcoming or overdue until marked done (criterion 5).
- **`dashboard.spec.ts`**: the dashboard's figures match the API; marking a deal won and adding a follow-up change them (criterion 6).
- **`reset.spec.ts`**: after changes, the reset brings back the sample data (criterion 2).
- **`security.spec.ts`**: an organization saved with a `<script>` in its name and notes shows the text as typed and runs nothing; a `javascript:` website is refused by the form; another site's page can't read the API (a fetch from a second origin is blocked); the app can't be framed (criterion 8).
- **`look.spec.ts`**: the brand fonts are loaded; no page title uses Instrument Serif; the sidebar, tiles and column headers use the token colors. It also saves screenshots of the dashboard and pipeline at 1440 pixels beside the mockup's, for a person to compare. That comparison doesn't pass or fail on pixels, because the seed data differs from the mockup's figures (criterion 7).
### By hand

Criterion 9 can't be automated: before the MVP is called done, someone uses every section and action in Chrome as a salesperson would, checks each screen by eye against the spec and the mockup, and repeats a shorter pass in Edge, Safari and Firefox.
