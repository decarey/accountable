# Plan: building the Accountable MVP

This plan builds what `docs/spec.md` describes, which delivers `docs/intent.md`, on the stack in `docs/TECH_STACK.md`. The look is option B in `docs/mockups/` (`option-b-dashboard.html` and `option-b-pipeline.html`). Where this plan and the spec disagree, the spec wins and this plan should be fixed. The last part of Proof traces every spec item to the phase that delivers it and the tests that prove it.

The work runs in eight phases, in order. Each phase ends at a checkpoint:

- `npm test` passes, including the tests written in that phase.
- `docs/STATUS.md` says what now works.
- The work is ready to commit. The student makes the commits.

Nothing exists yet apart from the docs, so nearly every file below is new.

## 1. Files that change

### How the code is organized

The code is grouped by business area, not by technical layer, so each area can grow, and new ones can be added, without touching the others:

- **Backend.** `backend/` holds the shared plumbing: the app, settings, database, clock, error handling and sample data. `backend/crm/` holds the CRM, with one module per record. Each module has its Pydantic models, its queries and its routes, in that order. Queries are plain functions that take a connection, so the seed, a script or a later area can call them without going through HTTP. The ERP will get its own package beside `crm/`.
- **Frontend.** `src/app/` is the shell and routes, `src/ui/` the brand components used across screens, `src/lib/` the shared code that isn't visual, and `src/features/<area>/` everything for one area: its pages, forms, components, API hooks, types and pure logic. A feature can use another feature's exports (the pipeline opens the deal form). Code moves into `ui/` or `lib/` only once a second feature needs it.
- **API paths stay flat** (`/api/deals`, and later `/api/invoices`). They don't mirror the folders.
- **No layers that only pass calls through,** and no helper until something needs it twice.
- **The database is a URL**, so the later move to Supabase's Postgres is a setting and migrations, not a rewrite.

### Root

| File | What it holds |
|---|---|
| `package.json` | An npm workspace with `frontend`. Scripts: `dev` (`node scripts/dev.mjs`), `seed` (`uv run python -m backend.seed`), and `test`, which runs `test:backend` (`uv run pytest`), `test:frontend` (`npm test --workspace frontend`) and `test:e2e` (`playwright test`) in turn, joined by `&&` so the first failure stops it. Dev dependencies: `concurrently`, `@playwright/test`, `@axe-core/playwright`. |
| `package-lock.json` | The npm lock file. |
| `pyproject.toml`, `uv.lock`, `.python-version` | The Python 3.12 project, added with `uv add`. Dependencies: `fastapi`, `uvicorn`, `sqlalchemy` (2.x, Core only). Dev group: `pytest`, `httpx`. `[tool.uv] package = false`. Pytest settings: `testpaths = ["backend/tests"]`, `pythonpath = ["."]`. |
| `playwright.config.ts` | End-to-end tests in `e2e/` against the installed Google Chrome (`channel: "chrome"`), one worker, no retries locally. Two `webServer` entries start the API on port 8001 and Vite on port 5174, so the tests can run while `npm run dev` is running. The API gets `DATABASE_URL` (a SQLite file in the OS temp folder) and `ACCOUNTABLE_TEST_RESET=1`, and Vite gets `ACCOUNTABLE_WEB_PORT=5174` and `ACCOUNTABLE_API_PORT=8001`. All are set through the `env` option, not shell syntax, so it works on Windows. `reuseExistingServer: false`. |
| `scripts/dev.mjs` | The one command, written with Node's built-ins only, because it runs before `npm install`. Every check names what's wrong and how to fix it, for example "uv isn't installed. Install it from https://docs.astral.sh/uv/getting-started/installation/ and run npm run dev again." It does the following in order. **1. Node:** checks the version is 24 or later. **2. uv:** runs `uv --version`, with `shell: true` on Windows. **3. Installs:** runs `npm install` if `node_modules` is missing, then `uv sync`. **4. Ports:** checks that 8000 and 5173 are free. **5. Start:** runs the API (`uv run uvicorn backend.main:app --host 127.0.0.1 --port 8000`) and Vite through `concurrently --kill-others --names api,web`. **6. Address:** prints `Accountable is running at http://localhost:5173` once both answer. Ctrl+C stops both on Mac, Linux and Windows. |
| `.gitignore` | No change. `*.db` already covers `data/accountable.db`. |
| `README.md` | No change. It is the course's guide. |

### Backend (`backend/`)

A Python package run from the repo root: `uvicorn backend.main:app`. Sixteen modules in all.

| File | What it holds |
|---|---|
| `backend/__init__.py` | Empty. |
| `backend/main.py` | `create_app(database_url=None)` and `app = create_app()`. It includes `crm.routers` under `/api` and adds `GET /api/health`. It also adds `POST /api/_test/reset`, which reseeds, but only when `ACCOUNTABLE_TEST_RESET=1`. On startup it calls `db.create_schema` and seeds if the database is new, meaning the `deals` table doesn't exist yet. A database that exists but is empty is left empty. It registers the validation-error handler. |
| `backend/config.py` | `database_url()`: `DATABASE_URL`, or by default `sqlite:///` plus `data/accountable.db` at the repo root, creating `data/` if it's missing. `test_reset_enabled()`. |
| `backend/db.py` | The SQLAlchemy Core `MetaData` and the four tables (below), with real `Date`, `DateTime` and `Boolean` column types. SQLite stores these as ISO text, and Postgres as proper columns. `make_engine(url)` adds `check_same_thread=False` and a `connect` event running `PRAGMA foreign_keys = ON`, but only when the URL is SQLite. `create_schema(engine)` is the one place `create_all` is called, and migrations will replace it later. A `get_conn` FastAPI dependency opens one transaction per request (`engine.begin()`). |
| `backend/clock.py` | `today()` and `now()` in the computer's local time. All code calls `clock.today()` through the module, never `date.today()` directly, so tests can fix the date. |
| `backend/errors.py` | The handler that turns FastAPI's validation errors into plain English, with status 422: `{"detail": "Name is required.", "errors": [{"field": "name", "message": "Name is required."}]}`. Other errors are raised as `HTTPException` with a plain-English `detail`. A missing record gives 404, for example "That deal doesn't exist.", and an edit to a stage change gives 409. |
| `backend/seed_data.py` | The fixed sample records, taken from `docs/mockups/shared/data.js` so the app can be compared with the mockup figure for figure (see Phase 2). |
| `backend/seed.py` | `seed(conn, today)` deletes every row and inserts the sample data, building every date from `today`. It uses the `crm` query functions where they fit. `main()` runs it on the configured database in one transaction and prints `Sample data restored: 20 organizations, 40 contacts, 60 deals, 80 activities.` It runs as `python -m backend.seed`. |
| `backend/crm/__init__.py` | `routers`: the list of the CRM's routers, which `main.py` includes. |
| `backend/crm/fields.py` | The Pydantic field types the records share. **`Name`:** trimmed, and blank gives "Name is required." **`Text`:** trimmed, and an empty string becomes null. **`Email` and `Website`:** a simple format check, only when filled in. **`Dollars`:** a whole number of 0 or more. **`Percent`:** a whole number from 0 to 100. |
| `backend/crm/stages.py` | The stage rules, pure, with no database: `STAGES`, `OPEN_STAGES`, `DEFAULT_PROBABILITY`, `STAGE_RANK`, `is_open`, `is_late(stage, close_date, today)`, `expected_units(value, probability)`, `furthest(old, new)`, `stage_change(deal, new_stage, today, sent_fields)` (the field changes and the stage-change entry), `place(column_ids, deal_id, index)` (a column's new order), `stage_change_text(from, to)`. |
| `backend/crm/organizations.py` | Models `OrganizationIn`, `OrganizationPatch` and `OrganizationOut`. Queries: `list_organizations` (with `contact_count`, `deal_count` and `open_value`), `get_organization` (with its contacts and deals), `create_organization`, `update_organization`, `delete_impact` and `delete_organization`. Its router. |
| `backend/crm/contacts.py` | The same shape. Status defaults to lead. The list includes `organization_name`, and the detail includes the organization and the deals the contact is the main contact for. The delete removes the activities that would be left with no link first, in the same transaction. |
| `backend/crm/deals.py` | The same shape, plus `MoveIn {stage, index}` and `move_deal`. The list is in stage order then `position`, with `organization_name` and `contact_name`. Create, update and move apply `stages.py` and record stage changes through `activities.add_stage_change`. |
| `backend/crm/activities.py` | The same shape, plus `add_stage_change(conn, deal, from_stage, to_stage, at)`. The list is filtered by `contact_id` and `deal_id`, newest first, with names. Create refuses `stage_change` and an activity with no links. Update and delete refuse stage changes with 409. |
| `backend/crm/dashboard.py` | `figures(deals, activities, today)`, a pure function returning the `/dashboard` payload described in Phase 3, and the route that loads the rows and calls it. |
| `backend/tests/conftest.py` | Fixtures: `database_url` (a new SQLite file in `tmp_path`), `client` (a `TestClient` on `create_app(database_url)`), `seeded_client`, `fixed_today` (monkeypatches `clock.today` and `clock.now`), and small builders (`make_org`, `make_contact`, `make_deal`, `make_activity`). |
| `backend/tests/test_*.py` | See Proof. |

Tables (spec 2.1 and 3.2):

| Table | Columns |
|---|---|
| `organizations` | `id`, `name` not null, `website`, `industry`, `notes`, `created_at`, `updated_at` |
| `contacts` | `id`, `name` not null, `email`, `phone`, `job_title`, `organization_id` → organizations `ON DELETE SET NULL`, `status` not null default `lead` (check: lead, qualified, customer), `created_at`, `updated_at` |
| `deals` | `id`, `name` not null, `organization_id` → organizations `SET NULL`, `contact_id` → contacts `SET NULL`, `stage` not null (check), `value` integer not null ≥ 0, `probability` integer not null 0–100, `close_date` date (nullable), `position` integer not null, `furthest_stage` not null (check: New to Won), `created_at`, `updated_at` |
| `activities` | `id`, `type` not null (check: note, call, email, stage_change), `description` not null, `occurred_at` date and time (local), `follow_up_date` date (nullable), `done` boolean default false, `contact_id` → contacts `SET NULL`, `deal_id` → deals `SET NULL`, `from_stage` and `to_stage` (stage changes only, for the timeline's arrow colour), `created_at`, `updated_at`, and a check that `contact_id` or `deal_id` is set |

`created_at` and `updated_at` are date and time columns, set by the query functions. Indexes: `deals(stage, position)`, `activities(contact_id)`, `activities(deal_id)`, `activities(follow_up_date)`.

### Frontend (`frontend/`)

React, Vite and TypeScript. The visual reference is option B. Its tokens in `docs/mockups/shared/tokens.css` are copied in, without the Google Fonts import.

| File | What it holds |
|---|---|
| `frontend/package.json` | Dependencies: `react`, `react-dom`, `react-router` (v7), `@tanstack/react-query`, `@tanstack/react-table`, `recharts` (v3), `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `react-hook-form`, `@hookform/resolvers`, `zod`, `radix-ui`, `lucide-react`, `@fontsource/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource/jetbrains-mono`. Dev: `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`. Scripts: `dev` (`vite`), and `test` (`tsc --noEmit && vitest run`, so a type error fails `npm test` too). |
| `frontend/index.html`, `tsconfig.json`, `src/vite-env.d.ts` | The Vite app, with strict TypeScript. |
| `frontend/vite.config.ts` | Port from `ACCOUNTABLE_WEB_PORT` (default 5173), `strictPort: true`, host `127.0.0.1`. `/api` is proxied to `http://127.0.0.1:${ACCOUNTABLE_API_PORT ?? 8000}`, an IPv4 address so `localhost` can't resolve to IPv6 and miss the API. Vitest settings: `environment: "jsdom"`, `setupFiles: ["src/test/setup.ts"]`. |
| `src/main.tsx` | Mounts `App`. |
| `src/styles/fonts.ts` | Imports the `@fontsource` weights in use: Instrument Sans 400, 500, 600 and 700, Instrument Serif 400 (regular and italic), JetBrains Mono 400 and 500. |
| `src/styles/tokens.css`, `src/styles/base.css` | The colour tokens in spec 4.2, the type scale in 4.3, spacing, the focus ring (2px `--cerulean-text`, 2px offset) and base element styles. `tabular-nums` on JetBrains Mono figures. |
| `src/app/App.tsx` | The providers (TanStack Query, Radix Tooltip, the toaster) and the routes: `/`, `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id`, `/pipeline`, and the not-found page. The `QueryClient`'s mutation cache has one `onSettled` setting that refreshes every query after any change. The data is small and a stage change touches deals, activities, organizations and the dashboard at once, so no mutation hook has to list what to refresh. |
| `src/app/AppShell.tsx`, `Sidebar.tsx`, `NotFoundPage.tsx` | **`Sidebar`:** 232px wide, with the logo and wordmark, the five sections with their Lucide icons, today's date at the bottom, and a white pill with `--sea-green-text` on the current section. On `/pipeline` it becomes a 72px icon rail with tooltips and accessible labels. **`AppShell`:** the page frame, with 32px padding and a 1440px maximum width, or the full width with 24px padding on the pipeline. **`NotFoundPage`:** the page for unknown addresses. |
| `src/lib/api.ts` | A `fetch` wrapper. It throws `ApiError` with `status`, `detail` and the per-field `errors`. |
| `src/lib/stages.ts` | Stage names, order, default probabilities, colours (fill, text, tint) and pill text colour, plus status badge colours. It's in `lib/` because the badges, deals, pipeline, timeline and dashboard all use it. |
| `src/lib/money.ts` | `formatMoney` (`$48,500`), `formatMoneyShort` (`$1.2M`, `$48.5K`, `$900`), `expectedRevenue(deals)` (summed exactly, rounded once for display). |
| `src/lib/dates.ts` | `todayISO()` in local time, `parseISODate` (never `new Date("YYYY-MM-DD")`, which reads as UTC), `formatDate` (`12 Mar 2026`), `relativeDay` (`Today`, `Yesterday`, `In 3 days`, `3 days ago`), `isLate(deal, today)`, `isOverdue(activity, today)`. |
| `src/lib/fields.ts` | The Zod pieces the forms share, mirroring `crm/fields.py` with the same messages: name, optional text, email, website, dollars and percent. |
| `src/lib/tableState.ts` | `useTableUrlState`: keeps `q`, `sort`, `dir` and, on Contacts, `status` in the URL search params. |
| `src/ui/Button.tsx`, `Panel.tsx`, `PageHeader.tsx`, `StageBadge.tsx`, `StatusBadge.tsx`, `LateBadge.tsx` | The buttons, panel, title row with the primary action, and badges in spec 4.5. |
| `src/ui/Money.tsx` | A short amount (`$48.5K`) with the full amount in a tooltip, for headline figures and column totals (spec 4.3). Tables and forms use `formatMoney` in full. |
| `src/ui/Field.tsx` | The label, the "Required" marker, and an error linked to its field with `aria-describedby`. |
| `src/ui/SidePanel.tsx`, `ConfirmDialog.tsx`, `Toaster.tsx`, `Tooltip.tsx`, `SegmentedControl.tsx`, `EmptyState.tsx` | Radix Dialog as a 480px panel from the right, Radix AlertDialog with focus starting on Cancel, Radix Toast at the bottom right with `useToast`, the tooltip, Radix ToggleGroup, and the one-line empty state. Every Radix dialog has a `Description`. |
| `src/ui/DataTable.tsx`, `SearchBox.tsx` | A generic TanStack Table. **Search:** case-insensitive, across the text columns. **Headings:** buttons with `aria-sort`. **Name column:** a link that opens the record. **Numbers:** right-aligned, in mono. **Rows:** Edit and Delete icon buttons with labels. It also shows the count under the table and the empty state. |
| `src/ui/DeleteRecordDialog.tsx`, `deleteMessage.ts` | The delete dialog every record kind uses. It takes `kind`, `id` and `name`, fetches the delete impact, shows the sentence and button label from `deleteMessage`, deletes, toasts, and goes back to the list when the open record was deleted. It's the one `ui/` component that calls the API, because every kind uses it the same way. |
| `src/features/organizations/` | `OrganizationsPage.tsx`, `OrganizationPage.tsx`, `OrganizationForm.tsx` (with its Zod schema; industry is an `<input list>` with a `<datalist>` of the industries in use) and `api.ts` (types and query and mutation hooks). |
| `src/features/contacts/` | `ContactsPage.tsx` (with the status filter), `ContactPage.tsx`, `ContactForm.tsx` and `api.ts`. |
| `src/features/deals/` | `DealsPage.tsx`, `DealPage.tsx` (with the close date labelled "Expected close" or "Closed on", and the Late badge), `DealForm.tsx` and `api.ts`. `DealForm` behaves as follows. **Pickers:** native `<select>`s. **Contact picker:** two `<optgroup>`s, the deal's organization first, then everyone else. **Picking a stage:** fills in that stage's probability, and today's close date for Won or Lost. **Date label:** switches between "Expected close" and "Closed on". |
| `src/features/activities/` | `Timeline.tsx`, `TimelineEntry.tsx`, `ActivityForm.tsx` and `api.ts`. **Timeline:** entries newest first on a vertical line. Each has a round type icon, or an arrow in the stage colour for a stage change, a link to the other record, the follow-up date (in `--raspberry-text` when overdue) and a done checkbox. Edit and Delete are shown except on stage changes. **ActivityForm:** the type as three toggle buttons, the date defaulting to now, an optional follow-up date, and contact and deal pickers, at least one of which must be filled. |
| `src/features/pipeline/` | **`PipelinePage.tsx`:** the page. **`Board.tsx`:** `DndContext` with a pointer sensor (5px activation distance) and a keyboard sensor (`sortableKeyboardCoordinates`). The dragged card lifts with a stronger shadow in a drag overlay, and a gap opens where it will land. **`Column.tsx`:** the pill, count, value, expected revenue, share bar and "+". **`DealCard.tsx` and `ClosedList.tsx`:** open-stage cards, and Won and Lost rows with "Show all N". **`BoardSummary.tsx`:** the figures above the board. **`announcements.ts`:** screen reader messages such as "Picked up Annual contract, in Proposal, position 1 of 4." **`pipeline.ts`:** `groupByStage`, `moveDeal` (the server's rules: new probability, close date for Won and Lost, new order), `columnTotals` and `boardTotals` (count, value, expected, late count and value). **`api.ts`:** `useMoveDeal`, which updates the deals cache at once and rolls back on error. |
| `src/features/dashboard/` | `DashboardPage.tsx`, `RevenueHero.tsx`, `RunningTotalChart.tsx`, `PipelineStrip.tsx`, `Funnel.tsx` with `funnelLayout.ts` (bar heights, band shapes, the share carried on; not `funnel.ts`, which collides with `Funnel.tsx` on the case-insensitive file systems of Mac and Windows), `ClosedDealsChart.tsx`, `FollowUps.tsx`, `RecentActivity.tsx`, `ChartTooltip.tsx` and `api.ts`. Phase 7 describes each. |
| `src/test/setup.ts` | `@testing-library/jest-dom`, a `ResizeObserver` stub, and cleanup. |
| `src/**/*.test.ts(x)` | Beside the code they test. See Proof. |

### End-to-end tests (`e2e/`)

| File | What it holds |
|---|---|
| `e2e/fixtures.ts` | An extended `test` that resets the database through `/api/_test/reset` before each test. It fails the test on any browser console error or warning, or any page error. A test can allow a named message, such as the 500 in the rollback test. |
| `e2e/helpers.ts` | **`dragTo(page, source, target)`:** drags with `page.mouse` in several small steps, because dnd-kit's pointer sensor needs real movement. **`api(page)`:** reads figures from the API to compare with the screen. **Date helpers.** |
| `e2e/*.spec.ts` | See Proof. |

### Docs

| File | What changes |
|---|---|
| `docs/STATUS.md` | Phase 1 replaces "The project has not yet started." with how to run it: install Node.js 24 or later (https://nodejs.org/en/download) and uv (https://docs.astral.sh/uv/getting-started/installation/), with the Mac, Linux and Windows commands, then `npm run dev`, `npm run seed` and `npm test`. Each phase adds a line under Done. |
| `docs/plan.md` | This file. |
| `docs/intent.md`, `docs/spec.md`, `docs/TECH_STACK.md`, `docs/mockups/` | No change, unless building shows the spec is wrong. Then the spec is fixed first and the change is noted in `STATUS.md`. |

## 2. Order of work

### Phase 1: the skeleton, the one command and the test runner

Goal: `npm run dev` starts an empty app on both ports and `npm test` runs all three test suites, before any feature exists.

1. Add root `package.json` with the workspace and scripts, and install `concurrently`, `@playwright/test` and `@axe-core/playwright`.
2. `uv init` the Python project for 3.12 and `uv add` the dependencies. Create `backend/main.py` with `GET /api/health` returning `{"ok": true}`, plus `config.py` (reading `DATABASE_URL`) and `clock.py`.
3. Create the Vite app in `frontend/` with the dependencies listed above. Add:
   - `fonts.ts`, `tokens.css` and `base.css`;
   - `src/app/` with `App`, `AppShell` and the `Sidebar`, including today's date and the icon rail on `/pipeline`;
   - a placeholder page for each route, showing its title.
4. Write `scripts/dev.mjs`, with each check and its message.
5. Write `playwright.config.ts` and `e2e/fixtures.ts`.
6. Write `lib/money.ts`, so Vitest has real code to test from the start.
7. Write the first tests: `test_health.py`, `money.test.ts`, and `e2e/start.spec.ts`. The start test checks that the dashboard loads, the sidebar reaches every section and shows today's date, every request goes to `127.0.0.1` with the fonts served locally, and the console is clean. It grows in later phases as the screens fill in.
8. Update `docs/STATUS.md` with the prerequisites and how to run it.

Checkpoint: `npm test` passes. `npm run dev` from a fresh clone installs what's missing and opens on http://localhost:5173. Run it once with `uv` hidden from `PATH` and once with port 5173 taken, and check that each message says plainly what to do. Stopping it with Ctrl+C stops both servers.

### Phase 2: database, stage rules and sample data

Goal: a new database fills itself with sample data that adds up, and the stage rules are written and tested once.

1. Write `db.py`:
   - the tables, indexes and checks, with `Date` and `DateTime` columns;
   - `make_engine`, adding the SQLite-only settings for SQLite URLs;
   - `create_schema`.

   In `main.py`, create and seed on startup when the database is new.
2. Write `crm/stages.py`:
   - **Stage change.** The new stage's probability, unless the request sent a probability. A close date of today for Won and Lost, unless the request sent one. `furthest_stage = max(old, new)` by rank, with Lost never counted. An entry reading "Moved from Proposal to Negotiation", dated now. Changing to the same stage does nothing.
   - **Place.** Remove the deal from its old column. Insert it at `index` in the new one, clamped to the column's length. Return both columns numbered 0, 1, 2 and so on.
   - **Expected revenue.** Kept exact as `value × probability`, in hundredths of a dollar, and divided by 100 only for display, so column totals and the board total always add up.
3. Write `seed_data.py` from `docs/mockups/shared/data.js`:
   - **20 organizations** in at least 6 industries.
   - **40 contacts**, about a third at each status:
     - the mockup's 20;
     - a second contact at 16 of the organizations;
     - 4 with no organization, so that case shows in the sample data.
   - **60 deals**: 18 open (6 New, 5 Qualified, 4 Proposal and 3 Negotiation), 24 won and 18 lost, with the mockup's names, values and `reached` stages.
   - **80 notes, calls and emails**: the mockup's 7 recent ones and 9 open follow-ups, plus 64 more written as realistic business activity, most with their follow-ups done.
   - **Stage changes**: the mockup's 3 recent ones come from the deals' histories, with their dates kept.
4. Write `seed.py`. Dates are built from `today` as follows:
   - **Won and lost close dates** are stored as months-ago and day-of-month, so every one of the 12 months keeps its won and lost deals whatever day the seed runs. A day past the end of a short month becomes its last day, and a day after today in the current month becomes today.
   - **Open close dates, activities and follow-ups** are stored as day offsets from the mockup's 30 Nov 2026. That keeps the 3 late deals, 4 overdue follow-ups, 1 due today and 4 coming up.
   - **Created dates** fall inside the last 12 months, so all 60 deals count in the funnel.
   - **Stage history.** Each deal gets the stage-change entries that match its history (a Negotiation deal has New to Qualified, Qualified to Proposal and Proposal to Negotiation), dated between its creation and today, and a `furthest_stage` that agrees with them. A won or lost deal's last entry falls on its close date.
   - **Positions.** Open columns follow the mockup order. Won and Lost run newest first.
   - The same `today` always gives the same data.
5. Add the test reset route to `main.py`.
6. Write `test_stages.py`, `test_seed.py` and `test_persistence.py`.

Checkpoint: a first start creates `data/accountable.db` with the sample data. `npm run seed` restores it, even while the app is running. The tests pass.

### Phase 3: the API

Goal: every endpoint in spec 3.3 works and is tested, including the delete rules and the dashboard figures.

1. Write `errors.py` and `crm/fields.py`. A missing name gives 422 with "Name is required." A bad email gives "Enter an email address like name@company.com." A missing record gives 404.
2. Write `crm/organizations.py`, `contacts.py`, `deals.py` and `activities.py`, each as models, queries and routes:
   - **Lists.** Organizations include `contact_count`, `deal_count` and `open_value`. Contacts include `organization_name`. Deals include `organization_name` and `contact_name`, sorted by stage order then `position`. Activities include `contact_name` and `deal_name` (and, for stage changes, `from_stage` and `to_stage`), newest first by `occurred_at` then `id`.
   - **Detail pages.** `GET /organizations/{id}` includes its contacts and deals. `GET /contacts/{id}` includes its organization and the deals it's the main contact for. `GET /deals/{id}` includes its organization and contact.
   - **Created and updated times.** Every create sets `created_at` and `updated_at`, and every update sets `updated_at`.
   - **New deals.** `POST /deals` puts the deal at the bottom of its column, fills in the stage's probability when none is sent, and the close date of today when it's created at Won or Lost with none sent. `furthest_stage` is set to the stage, or New for a deal created at Lost. Creating a deal adds no stage-change entry.
   - **Editing deals.** `PATCH /deals/{id}` applies `stages.stage_change` using the fields that were sent, and puts a deal that changed stage at the bottom of its new column.
   - **Moving deals.** `POST /deals/{id}/move {stage, index}` places the deal and renumbers both columns. When the stage changes, it applies the stage-change rules and adds the entry. It returns the moved deal.
   - **Activities.** `POST /activities` refuses `stage_change` and an activity with no links. `PATCH` and `DELETE` on a stage change return 409: "Stage changes can't be edited or deleted. They go when the deal is deleted."
   - **Deletes and their impact.** `GET /{kind}/{id}/delete-impact` and the deletes follow spec 2.3. Deleting a contact or deal first deletes the activities that would be left with no link, in the same transaction, then the row. `ON DELETE SET NULL` does the rest.
3. Write `crm/dashboard.py`.
   - **The 12 months** are the current calendar month and the 11 before it. "In the last 12 months" means closed from the first day of the earliest of those months up to today.
   - **Win rate** is won ÷ (won + lost) by count over the same months, or `null` with no closed deals.
   - **This month's change** is compared with last month, or `null` when last month had no revenue.
   - **The funnel** counts deals created in those months by `furthest_stage`.
   - **Follow-ups** are activities with a follow-up date that aren't done. They go into Overdue (before today), Today, or Coming up (after today), each soonest first.
   - **Recent activity** is the 10 newest of any type, stage changes included.

   The payload:

   ```
   { today, months: [{ month: "2026-11", won_value, won_count, lost_count, running_total }],
     revenue: { total, deals_won, deals_lost, win_rate, this_month, last_month, change_pct, monthly_average },
     pipeline: { count, value, expected, stages: [{ stage, count, value, expected, probability }] },
     funnel: [{ stage, count, value, carried_on_pct }],
     follow_ups: { overdue: [...], today: [...], upcoming: [...] },
     recent: [...] }
   ```

   Money is whole dollars, and expected revenue is rounded to the dollar only after summing.
4. Write the API tests, `test_dashboard.py` and `test_speed.py`.

Checkpoint: every endpoint answers with the sample data in under 100ms. The tests pass.

### Phase 4: frontend foundations

Goal: the pieces every screen shares are built and tested, so the screens in later phases are mostly assembly.

1. Write `lib/api.ts`, `stages.ts`, `dates.ts`, `fields.ts` and `tableState.ts`, and add `expectedRevenue` to `money.ts`.
2. Add the refresh-everything setting to the `QueryClient` in `App.tsx`.
3. Write the `ui/` components to spec 4.5, including `Money`, `DataTable` (with the name column linking to the record), `SearchBox` and `DeleteRecordDialog`. Check each against the option B mockup by eye in the browser.
4. Write the Vitest tests for `lib/`, `DataTable` and `deleteMessage`.

Checkpoint: the Vitest suite passes, and the components match option B by eye.

### Phase 5: tables, forms and record pages

Goal: Organizations, Contacts and Deals can be added, found, sorted, edited, deleted and opened, and activities can be logged from contacts and deals.

1. Write `api.ts` in `features/organizations`, `contacts`, `deals` and `activities`.
2. Write the Organizations, Contacts and Deals pages. Each has a header with its Add button, a toolbar (search, plus the status filter on Contacts), the table and the count, with state in the URL. The Deals table shows the Late badge.
3. Write the four forms, each in a `SidePanel` with its Zod schema built from `lib/fields.ts`. Saving toasts "Deal saved", and server field errors show under their fields. The organization form suggests the industries already in use.
4. Put the delete dialog on every row and record page, for example "Delete Northwind Ltd? Its 4 contacts and 2 deals will be kept, with no organization." with "Cancel" and "Delete organization".
5. Build the organization, contact and deal pages, in the two-column layout in spec 4.6:
   - An Add on an organization page starts the new record linked to it.
   - The deal page labels its date "Expected close" or "Closed on", and shows the Late badge when the deal is late.
6. Build `Timeline` and `ActivityForm`:
   - From a contact, the activity starts linked to the contact. From a deal, it starts linked to the deal and its main contact.
   - Done checkboxes work.
   - Stage changes show without Edit or Delete.
7. Write the component tests for `OrganizationForm`, `DealForm`, `ActivityForm` and `Timeline`, and the end-to-end tests for organizations, contacts, deals and activities.

Checkpoint: every record can be managed by mouse and by keyboard, and every change survives a reload. The tests pass.

### Phase 6: the pipeline

This is the riskiest phase (see Risks).

Goal: the board in spec 2.4 and 4.6, with drag and drop that's correct, quick, saved, and undone when the save fails.

1. Lay out `PipelinePage` with the icon rail and a CSS grid: four open columns at `minmax(0, 1fr)` and Won and Lost at `minmax(0, .78fr)`, option B's ratio (about four-fifths). The columns fill the window's height and scroll on their own. Check at 1280px and 1440px that nothing scrolls sideways.
2. Build `BoardSummary`, `Column` headers, `DealCard` and `ClosedList`:
   - Totals come from `pipeline.ts` on the cached deals, so they change when the cache does.
   - Column totals use `Money`, with the full amount in a tooltip.
   - Every stage colour sits beside the stage's name: the pill in each header names the stage for its cards' probability bars.
3. Wire `Board`:
   - **A drop.** It calls `useMoveDeal` with the target column and the index under the pointer. The cache updates at once using `moveDeal`, the request is sent, and on failure the cache is restored and a toast says "Couldn't save the move. The deal is back where it was." The refresh after every change then shows the server's order and the new stage-change entry.
   - **Dragging.** The card lifts in the drag overlay and a gap opens where it will land.
   - **Clicks.** A click without movement opens the deal page.
   - **Won and Lost.** When a card is dropped into a collapsed list, the list expands so the card stays in view where it landed.
4. Wire the keyboard: Space picks up a card, the arrows move it within and between columns, Space drops it, and Escape cancels. The announcements describe each step.
5. Wire "+" on each column header to open `DealForm` with that stage.
6. Write `e2e/pipeline.spec.ts` and the `pipeline.ts` tests that remain.

Checkpoint: drag, keyboard move, reorder, rollback, opening a card and add-in-column all pass end to end. A reload shows every card where it was dropped.

### Phase 7: the dashboard

Goal: the landing page in spec 2.4 and 4.6, matching option B, with figures that match the data.

1. Lay out the 12-column grid with 16px gaps. The header has the Instrument Serif greeting ("Good morning", "Good afternoon" or "Good evening", then "Here's where sales stand.") and "All amounts in US dollars" on the right.
2. Build the panels from `features/dashboard/api.ts`:
   - **`RevenueHero`:** the 52px revenue-won figure, the deals won and win rate, this month with its change on last month, and the monthly average. Headline figures use `Money`.
   - **`RunningTotalChart`:** a Recharts area and line chart. The line is 2px in `--sea-green-text` over a 15% Sea Green area, with a point per month, the latest total labelled, and a crosshair tooltip giving that month and the total so far.
   - **`PipelineStrip`:** the value bar and the expected revenue bar on the same scale, in HTML. Parts are 2px apart and carry their value when wide enough. Each part has a tooltip, the totals sit at the right, and a key gives each stage's count, usual probability and expected revenue.
   - **`Funnel`:** an SVG funnel. Bars are in the stage colours (Won in Midnight), with the stage name, value and count under each. Bands are in the earlier stage's tint and carry the share that carried on. Tooltips on each.
   - **`ClosedDealsChart`:** a Recharts bar chart of deals closed per month. Won is above a centre line in Sea Green and lost below it in `--lost`, as negative values with ticks shown as positive counts. It has a legend and a tooltip per bar.
   - **`FollowUps`:** Overdue, Today and Coming up, the Raspberry overdue badge, "Mark done" and "Log activity".
   - **`RecentActivity`:** the 10 newest activities in two columns.

   Follow the `dataviz` rules: thin marks, 2px gaps, a tooltip on every mark, and text in text colours, never the series colour.
3. Wire "Mark done" and "Log activity". The page refreshes after either.
4. Write the `funnelLayout.ts` tests and `e2e/dashboard.spec.ts`.

Checkpoint: each dashboard figure equals the same figure computed in the test from `/api/deals` and `/api/activities`, and it changes after a deal is marked won or a follow-up is added.

### Phase 8: accessibility, speed and the walk-through

Goal: the success criteria that tests alone can't settle are checked.

1. Write `e2e/accessibility.spec.ts` and `e2e/speed.spec.ts`. Fix what they find.
2. Compare each screen with option B, in Playwright screenshots at 1440px and 1280px, and fix the differences that matter: layout, spacing, type sizes and colours. Check that every stage colour has its stage's name beside it.
3. Do the browser walk-through in Proof, by hand, with the console open.
4. Start from a fresh clone with `npm run dev` and follow `docs/STATUS.md` word for word.
5. Update `docs/STATUS.md`: what's done, and anything left for later.

Checkpoint: `npm test` passes, the walk-through is done with no console errors, and `STATUS.md` is current.

## 3. Risks

| Risk | What could go wrong | How the plan handles it |
|---|---|---|
| **Drag and drop (the riskiest step)** | Cards land in the wrong place, the board and server disagree after an optimistic move, a failed save leaves the board wrong, collapsed Won and Lost lists hide dropped cards, or Playwright's `dragTo` doesn't trigger dnd-kit at all. | The ordering rules live in one pure function on each side (`stages.place`, `pipeline.moveDeal`), unit-tested with the same cases. The server stays the source of truth: every move ends with a refresh. Rollback is tested by making the request fail with `page.route`. Drags in tests use `page.mouse` with small steps. Collapsed lists expand on drop. Phase 6 comes before the dashboard, so problems show early. |
| **Dates off by a day** | JavaScript reads `"2026-03-12"` as UTC midnight, which is the day before in the Americas. Late badges, follow-up groups and "Today" would then be wrong. | Dates are sent as ISO strings and parsed by hand into local dates (`parseISODate`). The date tests set `process.env.TZ` to `America/Los_Angeles` and then `Pacific/Auckland`, which Node applies straight away. |
| **Month edges** | On the 1st of the month, or the 31st, the 12-month window, "this month", "last month" and the sample data can come out wrong or empty. | `clock` is injectable. `test_dashboard.py` and `test_seed.py` run on 1 March, 31 March, 29 February and 1 January. The seed's months-ago placement keeps every month filled. |
| **SQLite foreign keys are off by default** | Without the pragma, `ON DELETE SET NULL` silently does nothing and deletes leave links to missing records. | The pragma runs on every SQLite connection. A test checks that deleting an organization leaves its contacts and deals with no organization. Activities that would lose their last link are deleted first, which the check constraint backs up. |
| **SQLite habits that block the move to Postgres** | Dates kept as plain strings, SQLite-only settings applied everywhere, or a file path where a connection address belongs, would mean rewriting the database code when Supabase arrives. | The database is set by `DATABASE_URL`. Columns use `Date`, `DateTime` and `Boolean`. The SQLite settings apply only to SQLite URLs. Queries use SQLAlchemy Core with no raw SQL. |
| **Expected revenue that doesn't add up** | Rounding each deal, or each column, makes the board total differ by a dollar from the sum of its columns, and criterion 6 asks for figures that match. | Sums stay exact in hundredths of a dollar and are rounded once for display, on both server and client. A test adds up the columns. |
| **Probability and close date set twice** | The edit form and the server could both apply the stage defaults and overwrite what the person typed. | The form fills in the defaults when the stage is picked. The server applies them only to fields the request didn't send. Both sides have tests, and an end-to-end test types over the probability and checks it's kept. |
| **Stale screens** | After a move or a delete, another screen shows old counts, such as the organizations table's open value or the dashboard. | One setting on the `QueryClient` refreshes every query after any change. With this much data that costs a few milliseconds. |
| **Console warnings fail the end-to-end tests** | Libraries warn in development: React Router future flags in v6, Recharts on older React, Radix when a dialog has no description. | React Router v7 and Recharts v3 are used, every dialog has a `Description`, and the console fixture catches anything new straight away, while it's still easy to trace. |
| **Ports and `localhost`** | Port 8000 or 5173 is taken, or `localhost` resolves to IPv6 while the API listens on IPv4. | `dev.mjs` checks both ports first and names the one in use. The API binds to `127.0.0.1`, Vite proxies to `127.0.0.1`, and `strictPort` stops Vite from moving to another port quietly. The tests use 8001 and 5174. |
| **Windows** | Shell syntax in scripts (`FOO=bar cmd`, `rm -rf`), `uv` not found without a shell, or Ctrl+C leaving a server running. | Scripts are Node or plain commands joined by `&&`. Environment variables go through Playwright's `env` and Node's `spawn`. `uv` is run with `shell: true` on Windows. `concurrently --kill-others` stops both. |
| **The test reset route** | A route that wipes the data could be reachable in normal use. | It's added only when `ACCOUNTABLE_TEST_RESET=1`, which only `playwright.config.ts` sets. A backend test checks it returns 404 otherwise. |
| **Timing tests are flaky** | Speed checks fail on a busy machine. | Each is measured warm, as the median of five runs, against the spec's limits (100ms per API call, 500ms per screen). If one fails, the cause is found and fixed. The limit isn't raised to make it pass. |
| **Charts don't render in jsdom** | Recharts needs real layout, so Vitest shows nothing useful. | Chart logic (funnel geometry, figures) is in pure functions tested in Vitest. The charts themselves are checked end to end, along with their tooltips. |
| **No migrations** | Changing a table after the student has data means the new column isn't there, since `create_all` doesn't alter existing tables. | Accepted for the MVP. A schema change means `npm run seed`, which is noted in `STATUS.md`. `db.create_schema` is the one place migrations will replace when Supabase arrives later in the course. |
| **Drifting from the chosen design** | Screens built from the spec alone end up looking different from option B. | `tokens.css` is copied from the mockups, and Phase 8 compares screenshots with the mockups at two widths. |

What this could break: nothing that exists today. `README.md`, `course/`, `community_contributions/`, `docs/mockups/` and the `.claude/` settings aren't touched. The one shared resource is the student's database, and the tests never use it.

Decided against:

- **Grouping code by layer** (all schemas in one file, all queries in another, all routes in a third). Every new area would touch every layer. Each record's module holds its own instead.
- **A separate data layer** between routes and queries. With SQLAlchemy Core the queries are a few lines, and plain functions in each module can already be called without HTTP.
- **Custom error classes.** `HTTPException` with a plain-English `detail` does the job. Only the validation handler is custom, because FastAPI doesn't word those errors for people.
- **A unit-test suite for `dev.mjs`.** It would be a fourth test runner for three small checks. They're proved by hand from a fresh clone in Phases 1 and 8.
- **Server-side search, sorting and paging.** Tables hold at most a few hundred rows, so the browser does it, as spec 3.3 says.
- **Alembic migrations.** Not yet. See the risk above.
- **A state library such as Redux or Zustand.** TanStack Query holds the server data, and the rest is local component state or the URL.
- **Listing what each change refreshes.** It's easy to get wrong, and refreshing everything is fast enough here.
- **Sign-in hooks, an owner on every record, or a "linked to anything" activity.** Each arrives with a later intent, and nothing here blocks it. When sign-in comes, the current user is passed into requests the same way the connection is, and organizations get their own activity link when they get a timeline.
- **TypeScript types generated from the API.** Each feature's `api.ts` holds its types for now. Generation is worth it once the API grows.
- **Money in cents.** Deal values are whole-dollar estimates, as the spec says. Invoices will need cents, in their own columns.
- **Recharts' `FunnelChart`.** It draws trapezoids, not the bars joined by bands in option B, so the funnel is a small SVG component. The open pipeline is two HTML bars, because a stacked bar chart adds nothing for two rows.
- **A combobox library for pickers.** Native `<select>`s with `<optgroup>`s work with the keyboard and screen readers. The lists are short.
- **Serving the built frontend from FastAPI.** `npm run dev` runs Vite and the API side by side, which is all the MVP needs. A production build comes with deployment.
- **A separate `is_late` field from the server.** Late is worked out in the browser from stage and close date, so a card moved to Won stops being late straight away, before the server answers.

## 4. Proof

`npm test` runs it all, in this order: backend (pytest), frontend (type check, then Vitest), end to end (Playwright). It fails if any test fails. Every test uses a database of its own, so the student's data is never touched.

### Backend unit tests (`backend/tests/`)

- **`test_health.py`**
  - `/api/health` answers.
  - The reset route returns 404 unless `ACCOUNTABLE_TEST_RESET=1`.
- **`test_stages.py`**
  - The default probability for each stage.
  - A stage change sets the probability, unless one was sent.
  - Won and Lost set the close date to today, unless one was sent.
  - Moving back from Won to an open stage keeps the close date.
  - `furthest_stage` never goes down and ignores Lost.
  - The entry's text reads "Moved from Proposal to Negotiation", and changing to the same stage adds nothing.
  - `place`:
    - in the same column, upwards and downwards;
    - into another column at its top, middle and bottom;
    - into an empty column;
    - an index past the end is clamped;
    - positions are always 0 to n−1.
  - `is_late`: open and past its date, due today, closed, no date.
  - Expected revenue is exact and the columns add up to the board total.
- **`test_seed.py`**
  - The counts:
    - 20 organizations in at least 6 industries;
    - 40 contacts with every status, 36 with an organization and 4 without;
    - 60 deals (6, 5, 4 and 3 open, 24 won, 18 lost);
    - 80 activities of the three types, plus stage changes that agree with each deal's `furthest_stage`.
  - Every one of the 12 months has at least one won and one lost deal.
  - 3 late deals, 4 overdue follow-ups, 1 due today and 4 in the next week.
  - Values between $2,000 and $150,000.
  - The same results on 1 January, 29 February, 1 March, 31 March and 30 November.
  - The same `today` gives the same data.
  - Reseeding replaces everything.
  - `python -m backend.seed`, run as a subprocess on a temporary database, prints its line and restores the data.
- **`test_persistence.py`**
  - A record created through one app instance is still there from a new instance on the same database, which is a restart.
  - A new database is seeded on startup.
  - An existing one, even an empty one, isn't reseeded.
  - Dates come back as the same dates and times they went in as.
- **`test_organizations_api.py`**
  - Create, read, update and delete.
  - `created_at` and `updated_at` are set, and `updated_at` changes on PATCH.
  - A blank name gives 422 with "Name is required." and its field.
  - A bad website gives 422. An empty website is allowed.
  - The list's contact count, deal count and open value.
  - The detail includes contacts and deals.
  - The delete impact counts.
  - Deleting keeps the contacts and deals with no organization.
  - A missing id gives 404.
- **`test_contacts_api.py`**
  - Create, read, update and delete.
  - Status defaults to lead, and an unknown status gives 422.
  - A bad email gives 422.
  - The list includes the organization name.
  - The detail includes the deals it's the main contact for.
  - Deleting:
    - removes activities linked only to the contact;
    - keeps activities also linked to a deal, linked to the deal only;
    - keeps its deals with no main contact.
  - The delete impact counts match what the delete does.
- **`test_deals_api.py`**
  - Create, read, update and delete.
  - Name, stage and value are required. A negative value gives 422, and a probability of 101 gives 422.
  - A new deal takes its stage's probability and goes to the bottom of its column.
  - A deal created at Won gets today's date.
  - Creating a deal adds no stage-change entry, and a deal created at Lost has `furthest_stage` New.
  - PATCH with a new stage and no probability takes the default, and with a probability keeps it.
  - PATCH to Lost sets today's date. PATCH to Lost with a date keeps that date.
  - A stage change adds one entry, and an unchanged stage adds none.
  - Deleting removes its stage changes and the activities linked only to it, and keeps activities also linked to a contact.
  - The list is in stage then position order, with organization and contact names.
- **`test_pipeline_api.py`**
  - A move to another column at an index:
    - changes the stage, probability and close date;
    - adds an entry;
    - renumbers both columns.
  - A move within a column reorders it and adds no entry.
  - An index past the end goes to the bottom.
  - Moving into Won and back out to Negotiation keeps the close date and `furthest_stage` Won.
  - An unknown stage gives 422, and an unknown deal gives 404.
- **`test_activities_api.py`**
  - Creating a note, a call and an email.
  - No link gives 422, and a link to a missing contact gives 422.
  - `stage_change` can't be created.
  - Filtering by contact and by deal, newest first, with names.
  - Marking done.
  - PATCH and DELETE on a stage change give 409 with the plain-English message.
  - Deleting a note.
- **`test_dashboard.py`**
  - With `figures()` on hand-built data and fixed dates:
    - the 12-month window and its edges, including a deal closed on the first day of the earliest month and one closed the day before it;
    - the monthly won value and counts, and the running total;
    - the revenue total, deals won and lost, and the win rate, which is `null` with no closed deals;
    - this month, last month, and the change, which is `null` when last month is 0;
    - the monthly average;
    - the pipeline by open stage, with expected revenue;
    - the funnel by `furthest_stage`: a lost deal that reached Proposal counts at New, Qualified and Proposal, a deal created 13 months ago doesn't count, and the shares carried on;
    - follow-ups grouped into overdue, today and coming up, soonest first, with done ones left out;
    - the 10 most recent activities, stage changes included.
  - On seeded data:
    - `/api/dashboard` agrees with totals computed in the test from `/api/deals` and `/api/activities`;
    - it changes after a deal is moved to Won and after a follow-up is added.
- **`test_speed.py`**
  - Every GET endpoint answers in under 100ms on the sample data, taking the median of five warm calls.

### Frontend unit tests (Vitest, `frontend/src/`)

- **`lib/money.test.ts`**
  - `$48,500`, `$0`, `$1.2M`, `$48.5K` and `$900`.
  - No `.0` (`$2M`, not `$2.0M`).
  - Expected revenue summed exactly.
- **`lib/dates.test.ts`** (run under two time zones)
  - `parseISODate` keeps the day.
  - `formatDate` gives `12 Mar 2026`.
  - `relativeDay` for today, yesterday, tomorrow, in 3 days and 3 days ago.
  - `isLate` for open past its date, open due today, won, and no date.
  - `isOverdue` for not done and done.
- **`lib/stages.test.ts`**
  - The order, the default probabilities and the colours match spec 4.2.
  - Won uses white text and New uses Midnight.
- **`lib/fields.test.ts`**
  - Name is required, with "Name is required."
  - Email and website are checked only when filled in.
  - Dollars is a whole number of 0 or more, and percent is from 0 to 100.
- **`lib/tableState.test.ts`**
  - Search, sort and status are read from the URL and written to it.
  - Clicking a heading twice reverses the sort.
- **`ui/deleteMessage.test.ts`**
  - The sentence for each kind with zero, one and several linked records, for example "Its 1 contact and 2 deals will be kept, with no organization."
  - The button label.
- **`ui/DataTable.test.tsx`**
  - Search is case-insensitive and covers only the text columns.
  - Sorting is ascending then descending, with `aria-sort`.
  - The name links to the record.
  - The empty-state line and the count line.
  - The row actions have accessible labels.
- **`features/organizations/OrganizationForm.test.tsx`**
  - Industry suggests the industries it was given.
  - A blank name shows its error under the field.
- **`features/deals/DealForm.test.tsx`**
  - Picking Negotiation fills 75%.
  - Typing 60% then saving submits 60.
  - Picking Won fills today's date and the label becomes "Closed on". Picking an open stage again brings back "Expected close".
  - The contact picker lists the deal's organization first.
  - Errors show under their fields and are linked to them.
- **`features/activities/ActivityForm.test.tsx`**
  - It starts with the links it was given.
  - Clearing both links shows the error.
  - The date defaults to now.
- **`features/activities/Timeline.test.tsx`**
  - Newest first.
  - A stage change has no Edit or Delete.
  - An overdue follow-up date is shown in the overdue style.
  - The link to the other record.
- **`features/pipeline/pipeline.test.ts`**
  - The same `place` cases as the backend.
  - `moveDeal` sets probability and close date as the server does.
  - Column totals and board totals, which leave out Won and Lost.
  - The late count and value.
- **`features/dashboard/funnelLayout.test.ts`**
  - The bar heights are proportional to value.
  - The shares carried on, including a stage with no value.
  - The bands join adjacent bars.

### End-to-end tests (Playwright, `e2e/`)

Each test starts from fresh sample data and fails on any console error or warning.

- **`start.spec.ts`**
  - `/` is the dashboard, with sample figures.
  - The sidebar reaches all five sections, marks the current one and shows today's date. Each section shows sample records.
  - The pipeline shows the icon rail, with a label for each icon.
  - Every request the app makes goes to `127.0.0.1`, and the three fonts load from the app itself.
  - Unknown addresses show the not-found page.
- **`organizations.spec.ts`**
  - Add an organization:
    - its industry field suggests the industries already in use;
    - it appears in the table and is found by searching part of its name in a different case;
    - it's still there after a reload.
  - Sort by name and by open value, both ways. The sort stays after a reload.
  - Clicking its name opens its page.
  - Edit it and see the change.
  - Its page shows its contacts and deals. Add a contact from it, already linked.
  - Delete it. The dialog says how many contacts and deals will be kept. Its contacts then show no organization.
- **`contacts.spec.ts`**
  - The status filter combines with search and stays after a reload.
  - A sample contact with no organization shows none.
  - Add a lead and a customer.
  - Edit a status.
  - The contact page shows its organization (linked), its deals and its timeline.
  - The delete dialog's counts, and its deals keep going with no main contact.
- **`deals.spec.ts`**
  - Add a deal with only name, stage and value.
  - A late deal shows the Late badge and its date in Raspberry, in the table and on its page.
  - In the edit form:
    - changing the stage fills the probability;
    - typing over it is kept after saving;
    - Won relabels the date "Closed on" with today.
  - The deal page says "Expected close" while the deal is open and "Closed on" once it's won.
  - The contact picker groups the deal's organization first.
  - The deal page shows the expected revenue and the timeline with the stage-change entry.
  - Delete a deal.
- **`pipeline.spec.ts`**
  - Drag a Proposal card to Negotiation:
    - the board and column totals change before the request finishes (held with `page.route`);
    - the deals table then shows Negotiation and 75%;
    - the deal's timeline has "Moved from Proposal to Negotiation".
  - Drag a card higher in its own column, reload, and it's where it was dropped.
  - Drag a card into Won:
    - its row appears where it was dropped;
    - it leaves the open totals;
    - its close date is today.
  - Make the move request fail. The card goes back, the totals go back, and the toast shows.
  - Move a card with the keyboard alone (Space, arrows, Space) and check it after a reload.
  - Clicking a card opens its deal page.
  - "+" on Qualified opens the form with Qualified set, and the new card is at the bottom of Qualified.
  - The 3 late cards carry the Late badge, and the summary says 3 late and their value.
  - Hovering a column total shows the full amount.
  - "Show all 24" expands Won.
  - At 1280px wide, all six columns are visible with no sideways scroll.
- **`activities.spec.ts`**
  - Log a call with a follow-up on a contact:
    - it's at the top of the timeline;
    - it shows under Coming up on the dashboard;
    - "Mark done" removes it there and ticks it on the timeline.
  - An activity logged from a deal is linked to the deal and its main contact, and shows on both timelines.
  - Edit and delete an activity.
  - A stage-change entry has no Edit or Delete.
- **`dashboard.spec.ts`**
  - The figures match the API data computed in the test: revenue won, deals won, win rate, this month, the monthly average, the open pipeline value and expected revenue, the funnel values, and the overdue count.
  - Hovering a headline figure shows the full amount.
  - Each chart renders with 12 months, and hovering a point or bar shows its tooltip with the full amount.
  - Moving a deal to Won raises revenue won and this month.
  - A new overdue follow-up raises the overdue badge.
  - Recent activity shows 10 entries, each linking to its record.
- **`keyboard.spec.ts`**
  - Using only the keyboard, from the Deals page: reach search, sort a column, open Add, fill and save the form, open a row's Delete and cancel it.
  - Focus is visible at each step (the focus ring's computed style).
  - Dialogs trap focus, close with Escape, and return focus to the button that opened them.
- **`accessibility.spec.ts`**
  - Axe (`@axe-core/playwright`, WCAG 2 A and AA rules) finds no violations on every screen, with a form and a delete dialog open.
  - That covers field labels and colour contrast.
- **`speed.spec.ts`**
  - Each screen is ready in under 500ms after navigating from the sidebar, as the median of five warm runs. Ready means its main content is visible.
  - Saving a form and dropping a card each show their result in under 500ms.

### Success criteria and where each is proved

| Criterion | Proved by |
|---|---|
| 1. Start and land on the dashboard with sample data | `test_persistence.py`, `test_seed.py`, `start.spec.ts`, fresh-clone start (Phases 1 and 8) |
| 2. Add, search, sort, edit, delete, persist, reset | the API tests, `test_persistence.py`, `test_seed.py` (the seed command), `organizations`, `contacts` and `deals` specs |
| 3. Status filter and linked records | `contacts.spec.ts`, `organizations.spec.ts`, `deals.spec.ts` |
| 4. Pipeline drag, probability, order kept, totals, add in column, late | `test_stages.py`, `test_pipeline_api.py`, `pipeline.test.ts`, `pipeline.spec.ts` |
| 5. Timelines, stage-change entries, follow-ups | `test_activities_api.py`, `Timeline.test.tsx`, `activities.spec.ts`, `pipeline.spec.ts` |
| 6. Dashboard figures match and update | `test_dashboard.py`, `dashboard.spec.ts` |
| 7. Sharp, on brand, stunning dashboard | the screenshot comparison with option B and the walk-through |
| 8. Speed | `test_speed.py`, `speed.spec.ts` |
| 9. Keyboard, focus and labels | `keyboard.spec.ts`, `accessibility.spec.ts`, `DealForm.test.tsx`, `DataTable.test.tsx` |
| 10. A full working day | the walk-through |
| 11. Used end to end in a real browser | every e2e spec, plus the walk-through by hand |

### Spec items and where each is delivered

The IDs are the ones in `docs/spec.md`. A new spec requirement needs a row here, with a phase and a test, before it's built.

| ID | Spec item | Phase | Proved by |
|---|---|---|---|
| C1 | Fonts bundled with `@fontsource` | 1 | `start.spec` (fonts load locally) |
| C2 | Darker shades for text; white text only when large or bold | 1, 4 | `accessibility.spec` (contrast) |
| C3 | Stage colours; Raspberry kept for alerts | 4 | `stages.test` |
| C4 | `furthest_stage` for the funnel | 2, 3 | `test_stages`, `test_dashboard`, `test_seed` |
| C5 | Stage-change entries can't be edited or deleted | 2, 3, 5 | `test_activities_api`, `Timeline.test`, `activities.spec` |
| C6 | Probability fills in on stage pick and can be typed over | 3, 5 | `test_deals_api`, `DealForm.test`, `deals.spec` |
| C7 | "Expected close" or "Closed on"; date kept when reopened | 2, 5 | `test_stages`, `DealForm.test`, `deals.spec` (form and page) |
| C8 | Node and uv checked by `npm run dev` | 1 | fresh-clone start, with `uv` hidden and a port taken |
| C9 | Sample dates relative to the seed day | 2 | `test_seed` |
| C10 | Contact picker lists the deal's organization first | 5 | `DealForm.test`, `deals.spec` |
| C11 | Icon rail and stretching columns | 1, 6 | `start.spec`, `pipeline.spec` (1280px) |
| C12 | About 60 deals (18 open, 24 won, 18 lost) | 2 | `test_seed` |
| C13 | Every stage colour carries its name | 6, 7 | screenshot comparison and walk-through (by eye) |
| 1 | Five sections, light mode, 1280px and wider | 1–8 | `start.spec`, `pipeline.spec`, screenshots at 1280 and 1440 |
| 2.1a | Four records, their fields and required fields | 2, 3, 5 | the API tests, `fields.test` |
| 2.1b | `created_at` and `updated_at` on every record | 2, 3 | `test_organizations_api` |
| 2.1c | Email and website checked only when filled in | 3, 4 | `test_organizations_api`, `test_contacts_api`, `fields.test` |
| 2.1d | Industry suggests the ones already in use | 5 | `OrganizationForm.test`, `organizations.spec` |
| 2.1e | A new deal takes its stage's probability | 3 | `test_deals_api` |
| 2.1f | Activities start linked to where they're logged; one link must remain | 5 | `ActivityForm.test`, `activities.spec`, `test_activities_api` |
| 2.1g | A won or lost deal needs a close date, and can't close after today | 3, 5 (added at review) | `test_deals_api`, `DealForm.test` |
| 2.2.1 | Probability becomes the new stage's | 2, 3, 6 | `test_stages`, `test_pipeline_api`, `pipeline.spec` |
| 2.2.2 | Won or Lost sets the close date to today; the form lets you type over it | 2, 3, 5, 6 | `test_stages`, `test_deals_api`, `DealForm.test`, `test_pipeline_api`, `pipeline.spec` |
| 2.2.3 | `furthest_stage` updated | 2 | `test_stages`, `test_pipeline_api` |
| 2.2.4 | "Moved from X to Y" entry added | 2, 3 | `test_stages`, `test_deals_api`, `pipeline.spec` |
| 2.2.5 | Bottom of the new column unless dropped at a place | 2, 3, 6 | `test_stages`, `test_deals_api`, `test_pipeline_api` |
| 2.2.6 | Creating a deal adds no stage-change entry; one created at Lost counts as reaching New | 3 | `test_deals_api` |
| 2.3a | Delete dialog names the record and gives the counts | 3, 4, 5 | delete-impact tests, `deleteMessage.test`, `organizations.spec`, `contacts.spec` |
| 2.3b | Organization: contacts and deals kept | 3 | `test_organizations_api`, `organizations.spec` |
| 2.3c | Contact: activity and deal rules | 3 | `test_contacts_api`, `contacts.spec` |
| 2.3d | Deal: activities and stage changes | 3 | `test_deals_api`, `deals.spec` |
| 2.3e | Activity: just the activity | 3, 5 | `test_activities_api`, `activities.spec` |
| D1 | Revenue won, win rate, this month, monthly average | 3, 7 | `test_dashboard`, `dashboard.spec` |
| D2 | Running-total line chart and its tooltip | 3, 7 | `test_dashboard`, `dashboard.spec` |
| D3 | Open pipeline and expected revenue bars, with key | 3, 7 | `test_dashboard`, `dashboard.spec` |
| D4 | Funnel with bands and the share carried on | 3, 7 | `test_dashboard`, `funnelLayout.test`, `dashboard.spec` |
| D5 | Closed deals: won above the line, lost below | 3, 7 | `test_dashboard`, `dashboard.spec` |
| D6 | Follow-ups: three groups, overdue badge, Mark done | 3, 7 | `test_dashboard`, `activities.spec`, `dashboard.spec` |
| D7 | Recent activity: 10 newest, linked | 3, 7 | `test_dashboard`, `dashboard.spec` |
| D8 | The 12 months: this calendar month and the 11 before it | 3 | `test_dashboard` (the window's edges) |
| T1 | Search, sort, Add, Edit and Delete on each row | 4, 5 | `DataTable.test`, the table specs |
| T2 | Clicking a row's name opens the record | 4, 5 | `DataTable.test`, `organizations.spec` |
| T3 | Organizations columns | 3, 5 | `test_organizations_api`, `organizations.spec` |
| T4 | Contacts columns and status filter | 5 | `contacts.spec` |
| T5 | Deals columns and Late badge | 5 | `deals.spec` |
| T6 | Search, sort and filter kept in the URL | 4, 5 | `tableState.test`, `organizations.spec`, `contacts.spec` |
| R1 | Organization page, with Add linked to it | 3, 5 | `test_organizations_api`, `organizations.spec` |
| R2 | Contact page | 3, 5 | `test_contacts_api`, `contacts.spec` |
| R3 | Deal page, with expected revenue, date label and Late badge | 3, 5 | `deals.spec` |
| R4 | Timeline entries | 5 | `Timeline.test`, `activities.spec` |
| P1 | Six columns at 1280px, Won and Lost narrower | 6 | `pipeline.spec` |
| P2 | Board summary with late deals | 6 | `pipeline.test`, `pipeline.spec` |
| P3 | Column headers; Won and Lost show count and value only | 6 | `pipeline.test`, `pipeline.spec` |
| P4 | Card contents and Late badge | 6 | `pipeline.spec` |
| P5 | Won and Lost rows, first 10, "Show all" | 2, 6 | `pipeline.spec` |
| P6 | Drop anywhere, figures update at once, roll back on failure | 6 | `pipeline.test`, `pipeline.spec` |
| P7 | "+" adds a deal at that stage, at the bottom | 6 | `pipeline.spec` |
| P8 | Clicking a card opens the deal | 6 | `pipeline.spec` |
| N1 | Start: ports, prints the address, seeds a new database | 1, 2 | fresh-clone start, `test_persistence` |
| N2 | Reset with `npm run seed` | 2 | `test_seed` (runs the command) |
| N3 | Works offline, fonts included | 1 | `start.spec` (every request local) |
| N4 | Saved before shown as done, except pipeline moves | 3, 5, 6 | `test_persistence`, reload checks in the specs |
| N5 | Speed: 100ms per API call, 500ms per screen | 3, 8 | `test_speed`, `speed.spec` |
| N6 | Keyboard, focus, dialogs, keyboard moves on the board | 4, 5, 6, 8 | `keyboard.spec`, `pipeline.spec`, `accessibility.spec` |
| N7 | No console errors or warnings | 1, all | every e2e spec |
| N8 | Tests use their own database | 1, 2 | `conftest.py`, `playwright.config.ts` |
| 2.6 | Sample data: counts, 12 months, late deals and follow-ups | 2 | `test_seed` |
| 3.1 | Libraries | 1, 4–7 | installed in Phase 1 |
| 3.2 | Tables, `SET NULL`, orphaned activities deleted first, positions, date columns, `from_stage` and `to_stage`, `DATABASE_URL` | 1, 2, 3 | `test_stages`, the delete tests, `test_persistence` (dates come back unchanged) |
| A1 | Organizations endpoints, with counts and open value | 3 | `test_organizations_api` |
| A2 | Contacts endpoints | 3 | `test_contacts_api` |
| A3 | Deals endpoints; PATCH applies the stage rules | 3 | `test_deals_api` |
| A4 | `POST /deals/{id}/move` | 3 | `test_pipeline_api` |
| A5 | Activities endpoints; stage changes refuse PATCH and DELETE | 3 | `test_activities_api` |
| A6 | `GET /{kind}/{id}/delete-impact` | 3 | the API tests for each kind |
| A7 | `GET /dashboard` | 3 | `test_dashboard` |
| A8 | `GET /health` | 1 | `test_health` |
| A9 | `POST /_test/reset`, for the tests only | 2 | `test_health` (404 without the setting), `e2e/fixtures.ts` |
| A10 | Plain-English errors: 404, 422 with each field's message, 409 for stage changes | 3 | the API tests |
| 4.1 | Principles | 5–7 | walk-through (by eye) |
| 4.2 | Colour tokens; gradient only under the revenue line | 1, 4, 7 | `stages.test`, `accessibility.spec`, screenshots |
| 4.3 | Type, and short money with the full amount in a tooltip | 1, 4, 6, 7 | `money.test`, `pipeline.spec`, `dashboard.spec` |
| 4.4 | Layout: sidebar with today's date, rail, grid, panels | 1, 6, 7 | `start.spec`, screenshots |
| 4.5 | Components | 4, 5 | `DataTable.test`, `DealForm.test`, `keyboard.spec` |
| 4.6 | Screens, including the lifted card and the gap where it lands | 5, 6, 7 | screenshots against option B, walk-through |
| 4.7 | Words, date and money formats | 4, 5 | `dates.test`, `money.test` |
| 5 | Traceability to the success criteria | Proof | the success criteria table above |

### The walk-through (by hand, Phase 8)

With `npm run dev` running from a fresh clone, in Chrome at 1440px and again at 1280px, with the console open:

1. Land on the dashboard and check every figure and chart against option B. Hover each chart and headline figure.
2. Add an organization, two contacts (a lead and a customer) and a deal for it, using the keyboard for one of them.
3. Search, sort and filter each table. Reload and check the state is kept.
4. Log a call with a follow-up on the deal, then see it on the dashboard and mark it done.
5. Drag the deal through every stage to Won on the pipeline. Watch the totals, then check the deal's timeline and the dashboard.
6. Reorder cards within a column, then reload.
7. Edit the deal's stage and probability in the form.
8. Delete an activity, the contact and the organization, reading each dialog.
9. Stop the app, start it again, and check everything is still there.
10. Run `npm run seed` and check the sample data is back.
11. Note anything that looks off against option B or the brand, fix it, and repeat the affected steps.

The MVP is done when `npm test` passes, the walk-through finds no errors in the console, and `docs/STATUS.md` says so.
