# Plan: building the Accountable MVP

This plan covers how to build the MVP and in what order. `docs/spec.md` says what to build, and `docs/mockups/4-chosen.html` shows how it looks. Read all three before starting.

Where this plan adds a detail the spec leaves open, such as an API field or a message's wording, section 2.1 settles it, and the build follows it. Section 1.6 sets out how the code is laid out. Section 5 maps every item in the spec to the phase that builds it and the test that proves it.

Written 2026-11-27. Built 2026-11-27 and 2026-11-28: all nine phases are done. Section 6 lists what changed during the build.

## 1. Files that change

The repo has only docs and course files today. Everything below is new, apart from the docs at the end.

### 1.1 Repo root

| File | What it's for |
|---|---|
| `package.json` | The npm workspace with `frontend/`, the commands below, and two dev tools: `concurrently` and `@playwright/test` |
| `package-lock.json` | Locks the npm versions |
| `pyproject.toml` | The Python project:<br>Python 3.12 with `fastapi`, `uvicorn[standard]`, `sqlalchemy` and `pydantic-settings`<br>dev group: `pytest` and `httpx`<br>built with `uv_build`, with `module-root = "backend"` and `module-name = "app"`, so uv installs `backend/app` as the package `app`<br>pytest settings: tests in `backend/tests`, with `--import-mode=importlib` |
| `uv.lock` | Locks the Python versions |
| `.python-version` | `3.12`, so uv picks the right Python |
| `playwright.config.ts` | The end-to-end setup (Phase 1):<br>tests in `e2e/`<br>Google Chrome through the `chrome` channel<br>one worker, at 1440×900<br>two test servers of its own |

The commands, in the root `package.json`:

| Script | Runs |
|---|---|
| `dev` | `concurrently --kill-others --names api,web "npm:dev:api" "npm:dev:web"` |
| `dev:api` | `uv run uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir backend` |
| `dev:web` | `npm run dev --workspace frontend`: Vite on port 5173, which opens the browser |
| `seed` | `uv run python -m app.seed` |
| `test` | `concurrently --max-processes 1 --names backend,frontend,e2e --timings "npm:test:backend" "npm:test:frontend" "npm:test:e2e"`: the three in turn, all three even if one fails, with a table of exit codes at the end |
| `test:backend` | `uv run pytest` |
| `test:frontend` | `npm run test --workspace frontend`: a type check, then `vitest run --allowOnly=false` |
| `test:e2e` | `playwright test --forbid-only` |

No script sets an environment variable inline, because that breaks on Windows. Test settings live in `playwright.config.ts` and in the pytest fixtures instead.

### 1.2 Backend (`backend/`)

The code is grouped by business area. Each area has its own folder with the same three files.

```
backend/
  app/
    main.py
    core/            config.py, clock.py, db.py
    tables.py
    organizations/   router.py, schemas.py, service.py
    contacts/        router.py, schemas.py, service.py
    deals/           router.py, schemas.py, service.py, stages.py
    activities/      router.py, schemas.py, service.py
    dashboard/       router.py, schemas.py, service.py, periods.py
    seed/            __main__.py, generate.py, names.py
    testing.py
  tests/
    unit/
    integration/
```

Every folder under `app/` has an empty `__init__.py`.

| File | What it's for |
|---|---|
| `app/main.py` | `create_app()` and `app`:<br>mounts each area's router under `/api`<br>sets the error shapes (section 2.1)<br>has `GET /api/meta`<br>on startup, creates `data/` and any missing tables, and fills a new database with sample data |
| `app/core/config.py` | Settings, read with `pydantic-settings` from environment variables starting `ACCOUNTABLE_`:<br>`ACCOUNTABLE_DB`, defaulting to `data/accountable.db`<br>`ACCOUNTABLE_NOW`<br>`ACCOUNTABLE_TEST` |
| `app/core/clock.py` | `now()` in UTC, and `today()` as the computer's local date. The only place the backend reads the time |
| `app/core/db.py` | The engine, SQLite's foreign keys turned on, and one connection and transaction per request |
| `app/tables.py` | The five tables in SQLAlchemy Core, with their checks, foreign keys and indexes. The whole data model is in one place |
| `app/<area>/router.py` | The area's HTTP calls. Thin: each one checks the input, calls the service and returns the result |
| `app/<area>/schemas.py` | Pydantic models for what the area's calls take and return |
| `app/<area>/service.py` | The area's business rules and queries |
| `app/organizations/service.py` | List, read, create and update, with each organization's figures. The delete preview and the delete |
| `app/contacts/service.py` | List (with the status filter), read, create and update. Making a contact a customer. The delete preview and the delete |
| `app/deals/service.py` | List, read, create and update. `change_stage()`, the only code that changes a stage. Board moves and positions. The board for `GET /api/pipeline`. The delete preview and the delete |
| `app/deals/stages.py` | Pure functions: stages and usual probabilities, open or closed, late and days late, set by hand, and expected revenue |
| `app/activities/service.py` | Create, update and delete activities, including marking follow-ups done. The deal and contact timelines |
| `app/dashboard/service.py` | Everything the dashboard shows |
| `app/dashboard/periods.py` | Pure functions: the dashboard periods, week and month buckets, and follow-up ranges |
| `app/seed/generate.py` | The sample data:<br>`generate(now)` builds it in memory<br>`load()` writes it<br>`reset()` wipes the database and refills it |
| `app/seed/__main__.py` | `uv run python -m app.seed` calls `reset()` and prints a summary |
| `app/seed/names.py` | Made-up company names, people's names, industries and activity wording |
| `app/testing.py` | `POST /api/test/reset`, mounted only when `ACCOUNTABLE_TEST=1` |
| `tests/unit/` | Tests of pure functions, with no database (section 4.1) |
| `tests/integration/` | Tests through the API with FastAPI's TestClient, on a real SQLite file (section 4.1). `conftest.py` provides an empty app and an app with sample data. Each has its own temporary database and a clock fixed at 2026-11-19 14:30 |

### 1.3 Frontend (`frontend/`)

It starts from Vite's `react-ts` template, with the demo files removed. The code is grouped by feature, and each feature folder stays flat. Each component has its CSS Module beside it, such as `Shell.module.css`.

```
frontend/src/
  main.tsx
  app/            App.tsx, queryClient.ts, Shell.tsx, NoServerBanner.tsx
  components/     PageHeader, Panel, Dialog, Select, SegmentedControl, Skeleton, EmptyState,
                  DataTable, ConfirmDelete
  lib/            api.ts, format.ts, search.ts
  styles/         tokens.css, global.css
  features/
    organizations/  OrganizationsPage, OrganizationPage, OrganizationForm, api.ts, types.ts
    contacts/       ContactsPage, ContactPage, ContactForm, StatusPill, api.ts, types.ts
    deals/          DealsPage, DealPage, DealForm, StageBar, StagePill, LateBadge, stages.ts, api.ts, types.ts
    pipeline/       PipelinePage, PipelineSummary, Board, Column, DealCard, board.ts, api.ts, types.ts
    activities/     Timeline, LogActivity, ActivityForm, api.ts, types.ts
    dashboard/      DashboardPage, Greeting, WonCharts, Funnel, FollowUps, RecentActivity, api.ts, types.ts
  test/setup.ts
```

| File | What it's for |
|---|---|
| `package.json` | The `dev`, `build` and `test` scripts, and the libraries from spec 3.2 |
| `vite.config.ts` | Port 5173, or `ACCOUNTABLE_WEB_PORT`, with `strictPort` and host `127.0.0.1`.<br>Opens the browser unless `ACCOUNTABLE_NO_OPEN` is set.<br>Proxies `/api` to port 8000, or `ACCOUNTABLE_API_PORT`. When the API is down, it answers 503 with an `x-accountable-unreachable` header.<br>The `@/` alias for `src/`.<br>Vitest runs in jsdom with `src/test/setup.ts` |
| `index.html`, `tsconfig*.json` | The page title "Accountable", strict TypeScript, and the `@/` alias |
| `src/main.tsx` | Loads the fonts and styles, and renders `App` |
| `src/app/App.tsx` | The routes (`/`, `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations` and `/organizations/:id`), with TanStack Query and Sonner around them |
| `src/app/queryClient.ts` | TanStack Query's settings: retries, and refetching after every save (section 2.1) |
| `src/app/Shell.tsx`, `NoServerBanner.tsx` | The icon rail and page area, and the no-server banner |
| `src/components/` | UI used by more than one feature. `ConfirmDelete` takes the record type and the delete preview's counts, and writes spec 2.4's wording |
| `src/lib/api.ts` | A `fetch` wrapper: JSON in and out, field errors from a 422, and an "unreachable" error |
| `src/lib/format.ts` | Money, short money for chart axes, dates, date and time, percentages, "1 deal" or "2 deals", and website links with `https://` added when it's missing |
| `src/lib/search.ts` | Matches search text against what a row or card shows |
| `src/styles/tokens.css` | Every color token from spec 2.1 as a CSS variable, plus the stage tints from 2.3 and the spacing and type scales |
| `src/styles/global.css` | Base styles: fonts, sizes, shapes, the focus ring, and a `.num` class for JetBrains Mono |
| `src/features/<feature>/` | Everything for one feature: its pages and components, its form with its Zod schema in the same file, `api.ts` with its TanStack Query hooks and mutations, and `types.ts` with the types of its API calls |
| `src/features/deals/stages.ts` | Stage names, colors and usual probabilities, and the expected revenue formula, the same as the backend's |
| `src/features/pipeline/board.ts` | Pure functions for the board: apply a move, work out the totals, and turn a drop position into an index |
| `*.test.ts(x)` beside the code | The Vitest files (section 4.2) |
| `src/test/setup.ts` | Testing Library's matchers |

### 1.4 End-to-end tests (`e2e/`)

| File | What it's for |
|---|---|
| `fixtures.ts` | The setup every test uses:<br>fixes the browser's clock<br>resets the database before each test<br>fails any test that logs a console error<br>Also has helpers to drag a card and to read the API |
| `smoke.spec.ts` | The app opens on the dashboard |
| `tables.spec.ts`, `pipeline.spec.ts`, `records.spec.ts`, `dashboard.spec.ts`, `app.spec.ts` | See section 4.3 |

### 1.5 Docs

| File | Change |
|---|---|
| `docs/STATUS.md` | Updated at the end of each phase. At the end, it also covers the one-time setup and how to run, test and reset the app |
| `docs/plan.md` | This file. Anything decided during the build that changes it gets written here |

**Not changed by the build:** `README.md`, `docs/intent.md`, `docs/spec.md`, `docs/mockups/`, `course/` and `.gitignore`, which already ignores `*.db`, `node_modules/`, `test-results/` and `playwright-report/`. If the build finds a gap in the spec, it asks rather than edits the spec.

### 1.6 Layout rules

The layout follows common practice for FastAPI apps that grow (a folder per business area) and for React apps (a folder per feature). It's meant to take new areas, such as invoices when Accountable grows into an ERP, without reshuffling what's there, and without adding layers the MVP doesn't need.

**Backend**

- **Areas:** each business area is a folder with `router.py`, `schemas.py` and `service.py`.
- **Who calls whom:**
  - a router only calls its own area's service
  - a service may call another area's service. For example, the deals service asks the contacts service to make a contact a customer.
  - nothing imports a router
  - routes never read or write the tables themselves
- **Business rules** live in the services, never in routers or the frontend. This is the service layer that spec 3.1 describes.
- **Tables:** all of them are in `tables.py`, so the data model is in one place. Migrations will need one set of table definitions when Supabase arrives.
- **Splitting:** a file is split only when it gets hard to read, at about 400 lines, and then inside its own folder.
- **A new area** is a new folder with the same three files, its tables in `tables.py`, and one line in `main.py` to mount its router.

**Frontend**

- **`app/`** sets the app up: the routes, the providers and the shell.
- **`features/<feature>/`** holds everything for one feature, in one flat folder.
- **`components/` and `lib/`** hold code used by more than one feature. Neither imports from `features/` or `app/`.
- **A feature can use another feature's components.** For example, Pipeline uses `DealForm`, and the contact page uses `Timeline`. Imports never go round in a circle.
- **Imports use `@/`** for `src/`, such as `@/components/Dialog`.

**Tests**

| Level | Backend | Frontend |
|---|---|---|
| Unit | `backend/tests/unit/`: pure functions, with no database | `*.test.ts` beside the code: pure functions |
| Integration | `backend/tests/integration/`: through the API with TestClient, on a real SQLite file. This tests the validation, rules and database together | `*.test.tsx` beside the components: rendered with Testing Library, without the network |
| End-to-end | `e2e/`: the whole app in Chrome with Playwright | Same |

The fast tests can run alone with `uv run pytest backend/tests/unit` and `npx vitest run src/lib`.

## 2. Order of work

### 2.1 Decisions the build follows

These are details the spec leaves open. They're settled here so they aren't decided again mid-build.

**Addresses and ports**

| Run by | API | Web | Database |
|---|---|---|---|
| `npm run dev` | 127.0.0.1:8000 | 127.0.0.1:5173 | `data/accountable.db` |
| The end-to-end tests | 127.0.0.1:8010 | 127.0.0.1:5183 | `data/e2e.db` |
| pytest | Inside the test | None | A temporary file for each test |

Both servers use strict ports. If a port is taken, they stop with an error rather than move to another port.

**Clock**

- `app/core/clock.py` is the only place the backend reads the time. `today()` is the computer's local date, and times are stored in UTC.
- `ACCOUNTABLE_NOW=2026-11-19T14:30:00`, in local time, starts the clock at that moment when the server starts. It runs on from there. The end-to-end servers set it. `npm run dev` doesn't.
- The end-to-end tests also fix the browser's clock to the same moment, with Playwright's `page.clock.setFixedTime`. That way the date, greeting, sample data and screenshots are the same on every run, and match the mockups' date.
- The frontend takes today's date from `GET /api/meta`, never from the browser. It uses the browser's clock only for the greeting and for the "When" field's starting value.

**API details**

- **Keys:**
  - stages: `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost`
  - statuses: `lead`, `qualified`, `customer`
  - activity types: `note`, `call`, `email`

  The frontend holds the names shown on screen.
- **Dates and times:** dates are `YYYY-MM-DD`. Times are ISO 8601 in UTC, ending in `Z`.
- **Each deal comes with:**
  - `organization` and `main_contact`, each as `{id, name}` or `null`
  - `expected_revenue`
  - `days_late`, which is null unless the deal is late
  - `set_by_hand`
- **Errors:**
  - a 422 returns `{"errors": {"field": "message"}}`
  - a 404 returns `{"detail": "Deal not found"}`
  - any other server error returns JSON with a 500
- **Bad links:** a link to a record that doesn't exist, such as `organization_id: 999`, is a 422 on that field.
- **Two calls added to spec 3.4:**
  - `GET /api/pipeline` returns the board in one call:
    - the six columns in order, each with its cards in position order, its count, value and expected revenue. Won and Lost hold this quarter's deals only.
    - the summary: open value, open count, expected revenue and the number of late deals
    - the first day of the quarter
  - `POST /api/test/reset` wipes the database and refills it. It's only mounted when `ACCOUNTABLE_TEST=1`, which only the end-to-end servers set.

**Stage changes and positions**

- **One function:** `change_stage()` in `app/deals/service.py` is the only code that changes a deal's stage.
  - `POST /deals/{id}/move`, a new stage in `PATCH /deals/{id}`, and the deal page all call it.
  - It returns `effects`: `{close_date_set, contact_now_customer}`, where `contact_now_customer` is `{id, name}` or `null`. The frontend turns them into the message.
- **Positions:** each deal's position is a whole number within its stage, with 0 at the top. A move renumbers the stage it lands in.
- **The `index` in a move** counts the cards the board shows in that column. For Won and Lost, that's this quarter's cards only. The server places the deal just before the card at that index in the full stage, or just after the last card shown.
- **New deals,** and deals whose stage changes anywhere other than the board, go to the top of their column.
- **A move within the same stage** changes only the position. No stage change is recorded, and the probability is kept.
- **`PATCH /deals/{id}` with a new stage:**
  - `change_stage()` runs first. Then any `probability` and `close_date` in the request are applied on top.
  - Won and Lost always keep 100% and 0%.
  - The deal form sets this up: changing its stage fills in the new stage's probability, and for Won or Lost it also fills in today as the close date. So what the user saves is what's kept (spec 1.3).
- **Moving between Won and Lost** sets the close date to today again. The contact stays a customer.

**Figures**

- **Expected revenue:**
  - One deal: value × probability ÷ 100, rounded.
  - A total: add up value × probability first, then round once at the end.
  - Rounding is half up, done in whole numbers on both sides: `(n + 50) // 100`. Never Python's `round()`, which rounds halves to even.
- **Line chart:**
  - Each point is the running total at the end of its bucket, or up to today in the current one.
  - Buckets after today have no point, so the line stops at today. Bars after today are empty.
- **Axis labels:** weeks show their first day as `11-16`, as in mockup 4, and months show as `2026-01`. Tooltips give full dates, such as `2026-11-16 to 2026-11-22`.
- **Ties** in newest-first lists are broken by id, newest first, so the order never changes between loads.

**Frontend data**

- **After any save,** the frontend refetches everything on screen, by calling `invalidateQueries()` with no key. The data is small, so this is cheap, and no figure can go stale.
- **Retries:** queries retry 3 times, with growing gaps.
- **No server:** when a call fails with the "unreachable" error, the banner shows. It checks `/api/meta` every 5 seconds, and goes away by itself once the server answers.
- **Search in the address:** tables keep their search in the address as `?q=`. That lets "See all in Deals" open `/deals?q=Won`.

**Messages the spec doesn't word**

- Moved to an open stage: "Acme renewal moved to Negotiation."
- Lost: "Acme renewal lost. Close date set to 2026-11-19."
- Deleted: "Northwind Logistics deleted."
- A failed move: "Couldn't move Acme renewal. It's back where it was."
- A failed save shows the server's field errors under the fields, or "Couldn't save. Try again." if there are none.
- Saving a form gives no message, as spec 2.4 says, because the change shows on the page.

### 2.2 How to work

- **Phases:** follow the phases in order. Write each phase's tests along with its code, and run them as you go. `npm test` passes at the end of every phase.
- **Layout:** follow section 1.6.
- **Status:** after each phase, update `docs/STATUS.md`. Each phase is a commit point for the user. The agent doesn't commit.
- **The look:** after each phase with screens, take Playwright screenshots and compare them with `docs/mockups/4-chosen-dashboard.png` and `4-chosen-pipeline.png`. The full comparison comes at the Test stage.
- **Libraries:** use the ones in spec 3.2, at current stable versions. If their peer versions clash, use the versions the library's docs name. Never use `--force` or `--legacy-peer-deps`.
- **Python:** add packages with `uv add`, and run Python with `uv run`.
- **No emojis** in code or logs.

### Phase 1: Skeleton and the three commands

Goal: the tooling works from end to end before any feature, including the Python packaging and Chrome on this ARM computer.

1. **Python project:**
   - `uv init --bare`, then `uv python pin 3.12`
   - `uv add fastapi "uvicorn[standard]" sqlalchemy pydantic-settings`, then `uv add --dev pytest httpx`
   - in `pyproject.toml`:
     - `[build-system]` uses `uv_build`, with the version range uv's docs give for the installed uv
     - `[tool.uv.build-backend]` sets `module-root = "backend"` and `module-name = "app"`
     - the pytest settings from section 1.1
   - uv then installs `app` into `.venv` as an editable package, so `import app` works from any folder.
2. **Backend:** `app/main.py`, `app/core/config.py` and `app/core/clock.py`, and `GET /api/meta`. It returns today, now, the first day of the quarter, and the six stages with their usual probabilities.
3. **Frontend:**
   - run `npm create vite@latest frontend -- --template react-ts`, and remove the demo files
   - add Vitest and Testing Library
   - write `vite.config.ts` as in section 1.3, including the `@/` alias, and the same alias in `tsconfig`
   - make the folders from section 1.3: `app/`, `components/`, `lib/`, `styles/` and `features/`
4. **Commands:** the root `package.json` with the workspace and scripts, then `npm install -D concurrently @playwright/test`.
5. **`playwright.config.ts`:**
   - Settings: `channel: 'chrome'`, `workers: 1`, `fullyParallel: false`, viewport 1440×900, and `reuseExistingServer: false`, so the tests never touch the dev servers or your data. While planning, Playwright started the Chrome 158 installed in WSL through the `chrome` channel.
   - The API server:
     - command: `uv run uvicorn app.main:app --host 127.0.0.1 --port 8010`
     - environment: `ACCOUNTABLE_DB=data/e2e.db`, `ACCOUNTABLE_NOW=2026-11-19T14:30:00` and `ACCOUNTABLE_TEST=1`
     - it's ready when `/api/meta` answers. The timeout is 120 seconds, because the first run installs the Python packages.
   - The web server: `npm run dev:web`, with `ACCOUNTABLE_WEB_PORT=5183`, `ACCOUNTABLE_API_PORT=8010` and `ACCOUNTABLE_NO_OPEN=1`.
6. **One test of each kind:**
   - pytest, in `tests/integration/test_app.py`: `/api/meta` lists six stages
   - Vitest: the app renders its shell
   - end-to-end, `smoke.spec.ts`: `/` shows "Accountable"

**Done when:**
- `npm test` runs all three kinds of test, and they pass
- `uv run pytest` works from the repo root with no path settings
- `npm run dev` starts both servers and opens the browser
- `/api/meta` answers through Vite
- Ctrl+C stops both servers

### Phase 2: Database and business areas

Goal: every rule in spec 1.3 and 1.4 works and is tested through the API, before any screen exists. Each area comes with its integration test file (section 4.1).

1. **`app/tables.py` and `app/core/db.py`:** the tables from spec 3.3, with:
   - **checks:** stage, status and type values; value 0 or more; probability 0 to 100; an activity has exactly one of `contact_id` and `deal_id`
   - **foreign keys:** `ON DELETE SET NULL` for links to organizations and contacts, and `CASCADE` for activities and stage changes. The services still do each delete step by step, as spec 3.3 says. The foreign keys are a safety net.
   - **indexes:** on every link column and on `follow_up_date`
   - **times:** stored in UTC
2. **Pure functions:** `app/deals/stages.py` and `app/dashboard/periods.py`, with their unit tests written first.
3. **Validation,** in each area's `schemas.py`, as in spec 1.2:
   - names are required, with spaces trimmed
   - emails must have the shape `something@something.something`, using the same pattern as the frontend
   - value is a whole number, 0 or more
   - probability is 0 to 100
   - new contacts start as Lead
   - an activity with no follow-up date can't be marked done
4. **Organizations:**
   - `GET /organizations`: each organization's number of contacts, number of open deals and open value
   - `GET /organizations/{id}`: the organization, with its contacts and deals, its open pipeline and its value won to date
   - create and update
   - the delete preview and the delete, which keeps the organization's contacts and deals with no organization
5. **Contacts:**
   - `GET /contacts?status=` filters by status
   - `GET /contacts/{id}` returns the contact with their organization and the deals they're the main contact on
   - create and update, and a function that makes a contact a customer, for the deals service
   - the delete preview and the delete
6. **Deals:**
   - list, read, create and update
   - creating a deal at Won or Lost: the close date is today if none is given; at Won, the main contact becomes a customer; no stage change is recorded
   - `change_stage()`, `POST /deals/{id}/move`, and stage changes in `PATCH /deals/{id}`, all as in section 2.1
   - `GET /api/pipeline`
   - the delete preview and the delete
7. **Activities:**
   - create, update and delete, including marking a follow-up done and not done
   - the two timeline calls. Each entry has:
     - `kind`, `id` and `at`. `kind` is `activity` or `stage_change`.
     - for activities: `type`, `description`, `follow_up_date` and `follow_up_done`
     - for stage changes: `from_stage` and `to_stage`
     - `deal`, as `{id, name}` or `null`
8. **Dashboard:** `GET /api/dashboard`. It returns:
   - today, and the period's key, start and end
   - the won figures: revenue, deals won, deals lost, and the win rate or null
   - the buckets, as `{start, end, revenue_running, deals_won}`
   - the open figures: value, count, expected revenue and the number of late deals
   - a funnel row for each open stage
   - the follow-ups:
     - the end of the range and its label
     - the overdue and upcoming lists, each item with its days overdue and its related contact or deal
   - the 10 recent activity entries

**Done when:** the unit and integration tests in section 4.1 pass.

### Phase 3: Sample data

Goal: realistic data that obeys every rule and gives every screen something to show, on any day.

1. **Building and loading,** in `app/seed/generate.py`:
   - `generate(now, seed=42)` builds everything in memory, so it can be tested quickly for many dates
   - `load(conn, data)` inserts it in one transaction
   - `reset()` wipes the database and calls both
2. **The recipe,** from spec 1.6 and concern 1:
   - **Start:** January 1 of last year, or 15 months back if that's earlier.
   - **Organizations:** 25 across 7 industries. Websites use `.example` addresses, so none are real.
   - **Contacts:** 80, with 3 or 4 per organization and 5 with no organization.
   - **Deals:** 140, with values from $5,000 to $90,000 in steps of $500.
     - **Won (70):**
       - at least one in every month of last year
       - one in most weeks of this quarter
       - one today, so quarter to date always has a win
       - the rest spread with a weight that rises over time, to about one a week lately
     - **Lost:** 30.
     - **Open (40):**
       - by stage: New 13, Qualified 11, Proposal 9 and Negotiation 7
       - close dates mostly in the next 90 days
       - 4 late, by 2 to 20 days
       - 2 with no close date
       - 3 with a probability set by hand
   - **History:** each deal has a created date, then stage changes from New up to its current stage, evenly spaced. A won or lost deal's last change is on its close date.
   - **Statuses:** the main contact of every won deal is a customer. The rest are mixed, with every status present.
   - **Activities:** 350, about 60% on deals and 40% on contacts, none later than now.
   - **Follow-ups:**
     - 5 overdue and 1 due today
     - some later this week, this month and this quarter, where the calendar leaves room
     - 15 already done
3. **The reset command:** `uv run python -m app.seed`, run by `npm run seed`, calls `reset()` and prints "Sample data loaded: 25 organizations, 80 contacts, 140 deals, 350 activities."
4. **Startup:** the app fills the database only when it has just created the tables. So deleting every record by hand doesn't bring the sample data back.
5. **The test reset:** `POST /api/test/reset`, in `app/testing.py`, calls the same `reset()`.

**Done when:** `tests/unit/test_seed.py` passes for every date in its list, and the dev app returns the sample data from `/api/dashboard`.

### Phase 4: Frontend foundation

Goal: the shell, the look and the plumbing that every screen shares.

1. **Fonts and styles:** the Fontsource imports (Instrument Sans 400, 500, 600 and 700; Instrument Serif 400; JetBrains Mono 400, 500 and 600), then `tokens.css` and `global.css`. The shapes from spec 2.1:
   - panels: 12px corners, with no outline and no shadow
   - cards: 8px corners, with a soft shadow only while dragged
   - buttons and inputs: 8px corners
   - inputs: filled `page` grey with no border, and a 2px Sea Green ring when focused
2. **The shell,** in `app/Shell.tsx`: the 84px Midnight icon rail from mockup 4 and spec 2.2.
   - lucide icons: `LayoutDashboard`, `SquareKanban`, `Briefcase`, `Users` and `Building2`
   - "Orgs" has an `aria-label` and a tooltip that say "Organizations"
3. **Routes,** in `app/App.tsx`: an empty page for each, in its feature folder, with its `PageHeader`.
4. **Data:** `lib/api.ts`, `app/queryClient.ts` and `app/NoServerBanner.tsx`, with the wording from spec 2.4.
5. **Messages:** Sonner at the bottom right, closing after 4 seconds.
6. **Shared components,** in `components/`:
   - `PageHeader` and `Panel`
   - `Dialog`, from Radix, which closes on Escape
   - `Select`, from Radix
   - `SegmentedControl`, from Radix's ToggleGroup, styled like mockup 4's `.seg`
   - `Skeleton`: pale blocks in the shape of the panels, which every screen shows while its data loads (spec 2.4)
   - `EmptyState`
7. **Stage and status pieces:** `features/deals/stages.ts`, `StagePill` and `LateBadge` in `features/deals/`, and `StatusPill` in `features/contacts/`.
8. **Helpers:** `lib/format.ts`, including website links with `https://` added when it's missing (spec 1.2).

**Done when:**
- the Vitest tests for `format.ts`, `api.ts` and `stages.ts` pass
- stopping the API shows the banner, and starting it again clears it
- a screenshot of the rail matches mockup 4

### Phase 5: Tables and forms

Goal: success criteria 2 and 3: add, search, sort, edit, delete and filter.

1. **`components/DataTable`,** built on TanStack Table:
   - search over the text the visible columns show (`lib/search.ts`)
   - sorting, with an arrow and `aria-sort`
   - the count: "60 contacts", or "12 of 60 contacts" while filtered
   - a heading row that stays in view
   - an alternate row tint and a hover tint, with no row dividers
   - money, dates, percentages and counts right-aligned in JetBrains Mono (spec 2.3)
   - skeleton rows while the table loads
   - clicking a row opens the record
   - edit and delete icon buttons, labeled for screen readers, such as "Edit Acme Freight"
   - the empty message: "No contacts match 'xyz'."
2. **The three table pages,** `OrganizationsPage`, `ContactsPage` and `DealsPage`, each in its feature folder with its `api.ts`, and with spec 1.5's columns and starting sort. On Deals, the Late badge sits in the close date column, and deals with no close date sort last. A deal with no organization shows "No organization" in that column (concern 4).
3. **Contacts' status filter:** a `SegmentedControl` with counts, working together with the search.
4. **Forms:** `OrganizationForm`, `ContactForm` and `DealForm`, each in a `Dialog`, with React Hook Form and its Zod schema in the same file:
   - labels above the fields, required fields marked, and errors under the field
   - Save stays disabled until the required fields are filled
   - the server's field errors show under their fields
   - Industry suggests the industries already in use, through a `<datalist>`
   - **`DealForm`:**
     - the organization is required, including on a deal left with "No organization" (concern 4)
     - the main contact picker has two groups: the organization's contacts, then everyone else
     - changing the stage fills in the probability, and also today's date for Won or Lost (section 2.1)
     - the probability can't be changed for Won and Lost
5. **`components/ConfirmDelete`:**
   - the feature passes the record type and the delete preview's counts, and it shows spec 2.4's wording, in singular or plural
   - the button says "Delete organization", "Delete contact" or "Delete deal"
   - after a delete, the feature removes that record's cached data before refetching. Otherwise the app would ask for a record that no longer exists, and the 404 would show in the console.

**Done when:** the Vitest tests and `tables.spec.ts` pass.

### Phase 6: Pipeline

Goal: success criterion 4. This is the riskiest phase (section 3). Everything here is in `features/pipeline/`.

1. **Header row:** the title, a "39 open deals" chip, the search box and New deal.
2. **`PipelineSummary`:**
   - open pipeline, expected revenue and running late
   - the split bar, with labels such as "New 32%"
   - while searching: "Showing 5 of 50 deals. Totals include all of them."
3. **The board,** with dnd-kit, following its "multiple containers" pattern:
   - a `DndContext` with two sensors:
     - a PointerSensor that starts after 5px, so a click still opens the deal
     - a KeyboardSensor, using `sortableKeyboardCoordinates`
   - a `SortableContext` for each column
   - a `DragOverlay` for the lifted card, with a soft shadow, and a gap where it will land
   - dnd-kit's own auto-scroll near the board's edges
4. **Columns,** as in spec 2.3:
   - their widths and tints
   - headers with the pill, count, "+", value and "Exp" expected revenue
   - Won and Lost say "This quarter", and end with "See all in Deals", which opens `/deals?q=Won` or `/deals?q=Lost`
   - each column scrolls on its own
5. **`DealCard`:**
   - an open version and a closed version
   - a pencil icon in `marigold-text`, with "Set by hand" on hover
   - "Late · 5 days" with an alert icon
   - "No organization" in place of the organization, for a deal that has none (concern 4)
6. **Dropping a card:**
   - `board.ts` turns the drop into `{stage, index}`. The index counts all of the column's cards, even when a search hides some.
   - it applies the move to the cached board at once, in `onMutate`
   - if the save fails, it puts the card back and shows the message
   - messages follow section 2.1. The Won message follows spec 2.4.
7. **Adding in a column:** "+" opens `DealForm` from `features/deals/` at that stage, and the new card appears at the top. A deal added at Won or Lost with a close date outside this quarter isn't on the board, so a message says it's in Deals.
8. **Loading:** skeleton columns while the board loads.

**Done when:** the board's unit tests and `pipeline.spec.ts` pass, including keyboard moves.

### Phase 7: Record pages and timelines

Goal: success criteria 3 and 5.

1. **Pages:** `OrganizationPage`, `ContactPage` and `DealPage`, each in its feature folder, as in spec 2.3, and each with skeletons while it loads. Also:
   - the organization's website is a link, with `https://` added when it's missing (spec 1.2)
   - a deal with no organization shows "No organization" on its page (concern 4)
2. **`features/deals/StageBar`:** six steps. Clicking one moves the deal there, with index 0. Mark won and Mark lost sit beside it.
3. **`features/activities/Timeline`:**
   - type icons: `StickyNote`, `Phone` and `Mail`
   - stage changes have a Sea Green tinted icon and read "Moved from Proposal to Negotiation"
   - on contact timelines, deal entries have an "on deal: X" link
   - a follow-up date with a checkbox, which can be ticked and unticked
   - an edit and delete menu (Radix's DropdownMenu), on activities only
   - when there's nothing yet: "No activity yet. Log the first one above." (spec 2.4)
4. **`features/activities/LogActivity`:** Note, Call and Email buttons, the description, when (starting as now), an optional follow-up date, and Save.
5. **`features/activities/ActivityForm`** for editing. Deleting an activity asks first: "Delete this activity? This can't be undone."

**Done when:** `records.spec.ts` passes.

### Phase 8: Dashboard

Goal: success criteria 6 and 7. Everything here is in `features/dashboard/`.

1. **Layout and greeting:**
   - two columns, as in mockup 4: the figures and charts on the left, and follow-ups and recent activity on the right, about 400px wide (a CSS grid of `minmax(0, 1fr) 400px`)
   - the weekday and date from `/api/meta`, in JetBrains Mono capitals
   - "Good morning" before 12, "Good afternoon" before 18, and "Good evening" after, in Instrument Serif
2. **The Won group:**
   - a heading with the period `SegmentedControl`
   - the three tiles
   - the line chart, in Recharts: an area with a flat Sea Green tint, no gradient, and a 2.5px `sea-green-text` line, with its end value labeled as in mockup 4
   - the bar chart, with Midnight bars
   - each chart in its own panel, with pale horizontal gridlines
   - when there's nothing to show: "No deals won in this period yet."
3. **The Open today group:**
   - a heading with the number of late deals
   - the two tiles
   - the funnel, drawn as a few styled bars rather than with a chart library, since it's centered bars with text on each side
4. **Follow-ups panel:**
   - the `SegmentedControl` under the title
   - the Overdue group, with Raspberry chips
   - "Due by Sunday", "Due by month end" or "Due by quarter end", each row with its date, or "Today" when it's due today (spec 1.3)
   - ticking a follow-up marks it done, and the row leaves the list
   - the empty message
5. **Recent activity:** 10 rows, with type icons, links, and the date and time.
6. **Loading:** skeletons while the data loads.

**Done when:** `dashboard.spec.ts` passes, and a screenshot is close to `4-chosen-dashboard.png`.

### Phase 9: Whole-app checks and handover

Goal: success criteria 1, 7 and 8, as far as tests can take them.

1. **Tests:** write `app.spec.ts` (section 4.3), and fix whatever it finds.
2. **The agent's own pass in Chrome:**
   - run `npm run dev`, at today's real date
   - go through every section and action in intent's success criteria
   - take screenshots, and check the console
3. **`docs/STATUS.md`:**
   - the one-time setup: install Node and uv, then run `npm install`
   - then `npm run dev`, `npm run seed` and `npm test`
   - the address http://localhost:5173, in case the browser didn't open
   - what's done

**Done when:** `npm test` passes in a fresh clone after `npm install`, and `docs/STATUS.md` is up to date.

## 3. Risks

The riskiest step is Phase 6, drag and drop. The next riskiest are the sample data in Phase 3 and the date handling in Phase 2.

| Risk | What could go wrong | How the plan handles it |
|---|---|---|
| Drag and drop | Cards jump, land in the wrong place, or don't go back when a save fails. Sorting across several columns with dnd-kit is the hardest UI code here. Won and Lost show only this quarter, and search hides cards, so the board's order isn't the same as the database's | The logic is pure functions in `features/pipeline/board.ts` and `app/deals/service.py`, with tests.<br>Section 2.1 fixes the index rule.<br>The board follows dnd-kit's own pattern.<br>The end-to-end tests drag with the mouse and move with the keyboard, then refresh |
| Dragging in end-to-end tests | Playwright's `dragTo` doesn't always start a dnd-kit drag | The helper presses the mouse, moves it in several steps, then releases it. The keyboard test is a second way in |
| Dates and time zones | Bugs of one day near midnight, on Sundays, or on the first day of a quarter or year | One clock module.<br>UTC storage with a local "today".<br>The period and sample-data tests run on a list of awkward dates.<br>The end-to-end tests fix the date |
| Sample data on awkward days | On the first day of a quarter, or on a Sunday, the data could break a promise in spec 1.6, such as "quarter to date always has at least one win" | `generate()` is a pure function, tested on many dates |
| Rounding | The backend's and frontend's totals differ by a dollar | The same whole-number, half-up rule on both sides, tested with the same cases |
| Console errors | Chrome logs every failed request, so a 404 after a delete, or a 422, counts as an error. So do React's key warnings | A deleted record's cached data is removed before refetching.<br>Forms check before sending.<br>Every end-to-end test fails on a console error |
| Figures going stale | A total or the dashboard doesn't change after an edit | Everything is refetched after every save (section 2.1) |
| Tests and data | Tests change the data and affect each other, or touch your own data | Their own ports and database file.<br>A reset before each test.<br>One worker.<br>`reuseExistingServer: false` |
| The test-only reset call | It could wipe real data if it were reachable in normal use | It's only mounted when `ACCOUNTABLE_TEST=1`, and an integration test checks it's absent otherwise |
| Python packaging | `backend/app` isn't found as the package `app`, so uvicorn, pytest or the seed command fail to import it | Phase 1 sets up `uv_build` with `module-root = "backend"` before any feature, and its "done when" checks `uv run pytest` and both servers from the repo root |
| The layout wearing down | Business rules slip into routers or components, or features start importing each other in circles | The rules in section 1.6. The review at Deploy checks them. Day 4 of the course adds automatic checks |
| Chrome on ARM | Playwright can't find Chrome | Checked while planning: Playwright started Chrome 158 through the `chrome` channel. Phase 1 confirms it with the real config |
| Opening the browser from WSL | `npm run dev` opens the Windows default browser, which may not be Chrome, or opens none | Vite prints the address, and `docs/STATUS.md` gives it. Windows reaches the app at `localhost:5173` (concern 9) |
| A slow first start | The first `uv run` installs the Python packages, so the browser opens before the API is ready | Queries retry, and the banner clears itself once the API answers |
| Ports already taken | Another app is already on 5173 or 8000 | Strict ports stop with a clear error, rather than quietly moving to another port |
| Windows and Mac | A command only works on Linux | No inline environment variables and no shell-specific commands, only `uv run` and npm scripts. This can't be tested on this computer, so some risk remains |
| Library versions | React 19 clashes with an older library, or Zod 4 with the form resolver | Current stable versions, following each library's docs, and no forced installs |
| Speed | The organizations list or the dashboard runs a query for every row | Grouped queries, and an integration test that times each GET call with the sample data |
| The look drifting from the brand | One-edge borders, gradients or row dividers creep in | The tokens are in one file, and screenshots are compared with mockup 4 after each phase with screens |

**What could this break?** Very little exists yet. The repo has only docs and course files.
- Adding `pyproject.toml` at the root fills the existing `.venv` with the app's packages, and installs `app` in it.
- `course/check_supabase.py` declares its own dependencies, so `uv run` still runs it as before.
- `README.md` isn't touched.

**Decided against:**

- **An index that counts every deal in a stage.** The board can't see the hidden Won and Lost deals, so the server maps the board's index instead.
- **Working out figures in the frontend.** The backend is the single source. The board's instant totals only last until the save finishes.
- **A stage filter on Deals,** as spec section 4 says. "See all in Deals" uses the search instead.
- **Running the end-to-end tests in parallel.** One worker is simpler. The course suggests parallel runs as an optional step at Test.
- **Comparing screenshots pixel by pixel.** It breaks too easily, so screenshots are compared by eye.
- **Recharts' FunnelChart.** It draws trapezoids, like mockup 3's funnel, which wasn't chosen.
- **Running the end-to-end tests at the real date.** Results would change from day to day. The agent's own pass in Phase 9 uses the real date instead.
- **Code grouped by kind across all areas,** such as one `rules/` folder and one `schemas.py` for everything. Every new area would mean editing several shared files.
- **Making `backend` itself the Python package.** It only works when run from the repo root, and leaves no room beside the code for migrations later.
- **Extra layers the MVP doesn't need:**
  - a repository layer or ORM models, since SQLAlchemy Core tables are enough
  - `/api/v1` versioning
  - a TypeScript client generated from the API's schema, which is worth adding when the API grows or Supabase arrives
  - Mock Service Worker for faking the API in component tests
  - page objects for Playwright
  - `index.ts` files that only re-export
  - lint rules that enforce the layout, which Day 4 of the course adds

## 4. Proof

### 4.1 Backend tests (pytest, `backend/tests/`)

**Unit tests** (`tests/unit/`), with no database:

| File | What it checks |
|---|---|
| `test_stages.py` | The usual probabilities.<br>Late means open with a past close date. Never late with no close date, or once won or lost.<br>Days late.<br>"Set by hand".<br>Expected revenue rounding, half up, once at the end of a total |
| `test_periods.py` | The four periods on an ordinary day, the first day of a quarter, January 1 and December 31.<br>Week buckets run Monday to Sunday, are cut at the period's edges, and are named by their first day.<br>Month buckets for years.<br>Follow-up range ends: on a Sunday "this week" is today only, and on a Monday it runs to the next Sunday. Month end and quarter end |
| `test_seed.py` | Runs `generate()` on 2026-11-19, 2026-10-01, 2026-12-31, 2027-01-01, 2026-11-22 (a Sunday), 2026-11-23 (a Monday), 2026-03-31 and 2028-02-29, and checks:<br>the counts<br>every status and stage appears<br>at least 3 late deals and 3 probabilities set by hand<br>won deals' main contacts are customers<br>a win in quarter to date and in every month of last year<br>each deal's history runs from New to its stage, in date order, ending on its close date if it's closed<br>overdue, due today and done follow-ups, and later ones where the calendar allows<br>nothing after now<br>the same date gives the same data |

**Integration tests** (`tests/integration/`), through the API on a real SQLite file:

| File | What it checks |
|---|---|
| `test_app.py` | `/api/meta`.<br>404 for unknown ids, and the 422 and 500 shapes.<br>Data survives a restart: a second app on the same file sees the first one's changes.<br>A new database fills itself on startup.<br>`reset()`, as run by `npm run seed`, wipes and refills a database that already has changes.<br>The test reset call is absent without `ACCOUNTABLE_TEST` |
| `test_organizations.py` | Create, read and update, with required fields and a 422 on the field.<br>The list's counts and open value, and the page's open pipeline and value won.<br>The delete preview's counts match what the delete does. Contacts and deals are kept with no organization |
| `test_contacts.py` | Create, read and update, with required fields and email shape.<br>New contacts start as Lead.<br>The status filter.<br>The delete preview's counts match what the delete does. Deals are kept with no main contact, and the contact's own activities are deleted |
| `test_deals.py` | Create, read and update, with required fields, value and probability limits, and links to missing records.<br>A stage change does all four things.<br>A move within a column changes only the position.<br>Positions after moves to the top, the middle and the end.<br>The Won and Lost index with older won deals hidden.<br>A probability set by hand survives an edit and a move within the column, and is reset by a stage change.<br>`PATCH` with a stage and a probability keeps the saved probability.<br>Won and Lost probabilities are fixed.<br>Creating a deal at Won or Lost: close date, customer, and no stage change recorded.<br>Reopening (concern 5).<br>A contact who's already a customer, and a deal with no main contact.<br>The `effects` returned.<br>Expected revenue, days late and set by hand in the answers.<br>The delete preview's counts match what the delete does. Activities and stage changes are deleted with the deal.<br>Foreign keys are on |
| `test_pipeline.py` | Six columns in order, with cards in position order.<br>Won and Lost show this quarter only.<br>Board totals count open deals only.<br>The late count |
| `test_activities.py` | Create, update and delete.<br>"Done" needs a follow-up date, and can be undone.<br>A deal's timeline: activities and stage changes merged, newest first.<br>A contact's timeline includes their deals' entries, labeled with the deal.<br>A contact's own activities show only on the contact.<br>Changing a deal's main contact moves its history (concern 7).<br>Ties are ordered by id |
| `test_dashboard.py` | Uses a small hand-made dataset with known answers:<br>revenue won, deals won, deals lost and win rate for each period, with no win rate when there's nothing closed<br>the running totals and bars, with nothing after today<br>the open figures and the funnel<br>overdue and upcoming follow-ups for each range, including on a Sunday<br>recent activity: 10 entries, newest first, up to now, including stage changes<br>marking a deal won changes the figures |
| `test_speed.py` | Every GET call answers in under 200 ms with the sample data |

### 4.2 Frontend tests (Vitest, beside the code)

**Unit tests**, on pure functions:

| File | What it checks |
|---|---|
| `lib/format.test.ts` | `$12,500` and `$0`; axis money such as `$150k` and `$1.2M`; `2026-11-19`; `2026-11-19 14:30` on a 24-hour clock; `25%`; "1 deal" and "2 deals"; a website without `https://` gets it added, and one with it is left alone |
| `lib/search.test.ts` | Ignores case; matches any shown column; "proposal" finds deals at Proposal; matches money and dates as shown |
| `lib/api.test.ts` | A 422 becomes field errors. A 503 with the header, or a failed fetch, becomes "unreachable" |
| `features/deals/stages.test.ts` | Expected revenue and totals, with the same rounding cases as the backend |
| `features/pipeline/board.test.ts` | A move within a column and to another column; the totals after a move; turning a drop into an index while a search hides cards; putting a card back after a failed save |

**Component tests**, rendered with Testing Library, without the network:

| File | What it checks |
|---|---|
| `components/DataTable.test.tsx` | Search and the count ("12 of 60 contacts"); sorting both ways, with the arrow; undated deals last; a row click opens the record, but the action buttons don't |
| `components/ConfirmDelete.test.tsx` | The wording for each record type, singular and plural, ending "This can't be undone." |
| `features/contacts/ContactForm.test.tsx` | The name is required; the email must have the right shape; a new contact starts as Lead |
| `features/deals/DealForm.test.tsx` | Required fields; value a whole number 0 or more; probability 0 to 100. Changing the stage fills in the probability, and today for Won or Lost. The probability is fixed at Won and Lost. The contact picker lists the organization's contacts first. A deal with no organization can't be saved |
| `features/dashboard/Greeting.test.tsx` | Morning, afternoon and evening, at their boundaries |

### 4.3 End-to-end tests (Playwright, `e2e/`)

Every test runs at 2026-11-19 14:30 on fresh sample data, and fails on any console error.

| File | What it does |
|---|---|
| `smoke.spec.ts` | `/` opens on the dashboard |
| `tables.spec.ts` | For organizations, contacts and deals:<br>add a record, and find it with the search, checking the count<br>sort by a column both ways<br>edit the record, check no message appears, and refresh to check the edit stayed<br>delete it after reading the confirmation's real counts, and refresh to check it's gone<br>Also:<br>filter contacts by status, with the counts<br>delete an organization, then check its contacts and deals are kept with no organization, that the deal shows "No organization" in Deals, on its card and on its page, and that its form asks for one<br>search "Won" from "See all in Deals" |
| `pipeline.spec.ts` | Drag a card to another column with the mouse. Check that the column and board totals change, then refresh, then check the Deals table shows the new stage and probability.<br>Drop a card higher in its own column, and refresh.<br>Move a card with the keyboard (Space, arrows, Space).<br>Set a probability by hand, check the pencil, move the card within its column (kept), then to another column (reset).<br>Drag to Won, and check the message, the close date and the contact's status.<br>Add a deal with a column's "+", and check it's at the top at that stage.<br>Late cards and late rows in Deals.<br>Search: the cards filter, the totals stay, and the "Showing" line appears.<br>A failed save, faked with a route that returns an error: the card goes back, with the message |
| `records.spec.ts` | An organization page lists and links its contacts and deals, and its website link starts with `https://`.<br>A new deal's timeline says "No activity yet. Log the first one above."<br>Log a call with a follow-up on a deal. Check it's at the top of the deal's timeline, on the main contact's timeline with "on deal", and on the dashboard. Mark it done there, then untick it on the timeline.<br>A contact's own activity shows only on that contact.<br>Move a deal with the stage bar, and check "Moved from … to …" on its timeline and in recent activity.<br>Edit an activity, then delete it.<br>Change a deal's main contact, and check its history moves |
| `dashboard.spec.ts` | For each period, the test works out the won figures itself from `GET /api/deals` and compares them with the tiles. It also checks the charts have one bar or point for each bucket up to today.<br>The open figures and the funnel match the open deals.<br>The follow-up picker changes the heading and the list.<br>The follow-up due today shows "Today".<br>Mark a deal won on its page, then check the dashboard's revenue and deals won go up and the contact is a customer.<br>Log a follow-up for this week, and check it appears |
| `app.spec.ts` | Every screen:<br>shows sample data<br>is screenshotted at 1440×900 and 1280×800, into `test-results/screens/`<br>has no sideways page scroll at 1280<br>shows its content within 1 second, after a first visit warms Vite up<br>Also:<br>no request leaves 127.0.0.1, so the fonts are served locally<br>dialogs close with Escape, and the keyboard reaches Save<br>with the API faked as unreachable, the banner shows spec 2.4's wording |

### 4.4 Success criteria covered

The success criteria are in `docs/intent.md`, numbered 1 to 8.

| # | Proved by |
|---|---|
| 1 | `smoke.spec.ts` and `app.spec.ts`. Phase 1 checks `npm run dev` by hand, and Phase 9 checks the setup in `docs/STATUS.md` |
| 2 | `test_organizations.py`, `test_contacts.py`, `test_deals.py`, `test_app.py` (restart and reset), the DataTable, ConfirmDelete and form tests, `tables.spec.ts` |
| 3 | `test_contacts.py` (status filter), `tables.spec.ts`, `records.spec.ts` |
| 4 | `test_deals.py`, `test_pipeline.py`, `board.test.ts`, `pipeline.spec.ts` |
| 5 | `test_activities.py`, `records.spec.ts` |
| 6 | `test_periods.py`, `test_dashboard.py`, `test_deals.py` (Won), `dashboard.spec.ts` |
| 7 | The screenshots from `app.spec.ts`, compared with mockup 4 after each phase and at Test |
| 8 | The console check in every end-to-end test, the agent's pass in Phase 9, then the user's own pass and sign-off |

### 4.5 Checks by people

Passing tests are needed, but they aren't enough (success criterion 8):

1. **The agent's pass** in Phase 9, with `npm run dev` at today's real date.
2. **At the Test stage,** the comparison with mockup 4 and any fixes.
3. **The user's own pass** in Chrome, and their sign-off.

## 5. Spec coverage

Every item in `docs/spec.md`, with the phase that builds it and what proves it. At the end of each phase, every row for that phase should hold. The review at Deploy can check the build against this table.

"P5" means Phase 5. "Screenshots" means the comparison with mockup 4 after each phase with screens, and at Test.

### Concerns

| Spec item | Built in | Proved by |
|---|---|---|
| 1. Sample data period and size | P3 | `test_seed.py` |
| 2. Won and Lost columns show this quarter, with a link to Deals; board totals count open deals only | P2 (`/api/pipeline`), P6 | `test_pipeline.py`, `pipeline.spec.ts` |
| 3. The funnel shows the value in each open stage | P2, P8 | `test_dashboard.py`, `dashboard.spec.ts` |
| 4. A deal can be left with no organization, and its form asks for one | P2 (organizations delete), P5 (`DealForm`) | `test_organizations.py`, `DealForm.test.tsx`, `tables.spec.ts` |
| 4. "No organization" shown in Deals, on the card and on the deal page | P5, P6, P7 | `tables.spec.ts` |
| 5. Reopening a won or lost deal | P2 (deals) | `test_deals.py` |
| 6. One-time setup, then `npm run dev` opens the browser | P1, P9 (`docs/STATUS.md`) | Checked by hand in P1 and P9 |
| 7. A deal's history follows its main contact | P2 (activities) | `test_activities.py`, `records.spec.ts` |
| 8. Fonts served offline; darker shades for small text | P4 | `app.spec.ts` (no outside requests), screenshots |
| 9. Google Chrome in WSL for the tests | P1 | Every end-to-end test |

### 1. Requirements

| Spec item | Built in | Proved by |
|---|---|---|
| 1.1 One user in Chrome, 1440×900 down to 1280×800, light mode only | P4, P9 | `app.spec.ts` at both sizes |
| 1.1 Runs locally, with no internet | P1, P4 | `app.spec.ts` |
| 1.1 Every change saves as it's made, and survives a refresh and a restart | P2 | `test_app.py` (restart), the refreshes in the end-to-end tests |
| 1.2 Organization fields; Industry suggests the ones in use | P2, P5 | `test_organizations.py`, `tables.spec.ts` |
| 1.2 Website shown as a link, with `https://` added | P4 (`format.ts`), P7 | `format.test.ts`, `records.spec.ts` |
| 1.2 Contact fields; new contacts start as Lead | P2, P5 | `test_contacts.py`, `ContactForm.test.tsx` |
| 1.2 Deal fields; the contact picker's order; the starting stage | P2, P5, P6 | `test_deals.py`, `DealForm.test.tsx`, `pipeline.spec.ts` |
| 1.2 Activity fields; type starts as Note and when starts as now; done needs a follow-up date | P2, P7 | `test_activities.py`, `records.spec.ts` |
| 1.2 Stage change records; created and updated times | P2 | `test_deals.py` |
| 1.3 Usual probabilities | P2 | `test_stages.py` |
| 1.3 The four things on every stage change | P2 | `test_deals.py` |
| 1.3 The edit form fills in the probability | P5 | `DealForm.test.tsx` |
| 1.3 A probability set by hand is kept until the stage changes, and shows "Set by hand" | P2, P6, P7 | `test_deals.py`, `pipeline.spec.ts` |
| 1.3 A move within a column changes only the position | P2, P6 | `test_deals.py`, `pipeline.spec.ts` |
| 1.3 A deal created at Won or Lost | P2 | `test_deals.py` |
| 1.3 Late deals in the Deals table, on the card and on the deal page | P2, P5, P6, P7 | `test_stages.py`, `pipeline.spec.ts` |
| 1.3 Deal and contact timelines; organizations have none | P2, P7 | `test_activities.py`, `records.spec.ts` |
| 1.3 Follow-ups: open, overdue, marked done and not done | P2, P7, P8 | `test_activities.py`, `test_dashboard.py`, `records.spec.ts` |
| 1.3 A follow-up due today shows "Today" | P8 | `dashboard.spec.ts` |
| 1.3 What a delete keeps and removes | P2, P5, P7 | `test_organizations.py`, `test_contacts.py`, `test_deals.py`, `tables.spec.ts` |
| 1.4 "Today" is the computer's date; calendar quarters | P1 (`clock.py`), P2 | `test_periods.py` |
| 1.4 The four periods | P2 | `test_periods.py` |
| 1.4 Won figures, win rate "–", the line and bar charts | P2, P8 | `test_dashboard.py`, `dashboard.spec.ts` |
| 1.4 Weeks run Monday to Sunday, cut at the edges, named by their first day | P2 | `test_periods.py` |
| 1.4 Open figures and the funnel | P2, P8 | `test_dashboard.py`, `dashboard.spec.ts` |
| 1.4 Recent activity: the 10 latest | P2, P8 | `test_dashboard.py`, `records.spec.ts` |
| 1.4 Follow-up ranges | P2, P8 | `test_periods.py`, `dashboard.spec.ts` |
| 1.5 Search, sort, count, add, edit and delete, row click, one page, headings stay in view | P5 | `DataTable.test.tsx`, `tables.spec.ts` |
| 1.5 Each table's columns and starting sort | P5 | `tables.spec.ts` |
| 1.5 Contacts status filter | P2, P5 | `test_contacts.py`, `tables.spec.ts` |
| 1.6 Sample data: dates, size, every case, the rules, wins, history, follow-ups, made-up names, repeatable | P3 | `test_seed.py` |
| 1.6 The reset command; a new database fills itself | P3 | `test_app.py` |
| 1.7 Date, money and percentage formats | P4 | `format.test.ts` |
| 1.7 No console errors | All phases | The console check in every end-to-end test |
| 1.7 Every screen loads in under a second | P2, P9 | `test_speed.py`, `app.spec.ts` |
| 1.7 Keyboard: forms, dialogs, Escape, moving cards | P4, P5, P6 | `pipeline.spec.ts`, `app.spec.ts` |
| 1.7 A plain message when the server isn't running | P4 | `api.test.ts`, `app.spec.ts` |

### 2. Design

| Spec item | Built in | Proved by |
|---|---|---|
| 2.1 Fonts | P4 | `app.spec.ts`, screenshots |
| 2.1 Color tokens, stage colors and status colors | P4 | Screenshots |
| 2.1 Chart styling | P8 | Screenshots |
| 2.1 Shapes: panel, card, button and input corners; inputs filled grey with no border and a Sea Green ring | P4 | Screenshots |
| 2.1 Spacing and type sizes | P4 | Screenshots |
| 2.1 The "Never" list: one-edge borders, row dividers, gradients, exclamation marks | P4 to P8 | Screenshots, review |
| 2.1 Tone and labels | All phases, section 2.1 messages | Review |
| 2.2 Icon rail, navigation order, 24px padding, header row | P4 | Screenshots |
| 2.3 Dashboard: two columns, with the right one about 400px | P8 | Screenshots |
| 2.3 Dashboard: greeting, Won group, Open today group, funnel, follow-ups, recent activity | P8 | `dashboard.spec.ts`, screenshots |
| 2.3 Pipeline: header, search, summary, columns, column headers, adding, cards, dragging | P6 | `pipeline.spec.ts`, screenshots |
| 2.3 Tables: header row, row actions, badges | P5 | `tables.spec.ts` |
| 2.3 Tables: money and dates right-aligned in JetBrains Mono | P5 | Screenshots |
| 2.3 Organization, contact and deal pages | P7 | `records.spec.ts` |
| 2.3 Stage bar with Mark won and Mark lost | P7 | `records.spec.ts`, `dashboard.spec.ts` |
| 2.3 Forms in dialogs; Save disabled until the required fields are filled | P5 | `ContactForm.test.tsx`, `DealForm.test.tsx`, `tables.spec.ts` |
| 2.3 Log activity box | P7 | `records.spec.ts` |
| 2.4 Drag and drop: the card moves at once, and goes back if the save fails | P6 | `board.test.ts`, `pipeline.spec.ts` |
| 2.4 Won and Lost messages | P6, section 2.1 | `pipeline.spec.ts` |
| 2.4 Messages close after 4 seconds | P4 | Checked by eye |
| 2.4 Saving a form gives no message | P5, section 2.1 | `tables.spec.ts` |
| 2.4 Delete confirmation wording | P5 | `ConfirmDelete.test.tsx`, `tables.spec.ts` |
| 2.4 Empty states for follow-ups, deals won and table search | P5, P8 | `DataTable.test.tsx` |
| 2.4 Empty timeline: "No activity yet. Log the first one above." | P7 | `records.spec.ts` |
| 2.4 Loading placeholders on every screen | P4 (`Skeleton`), P5 to P8 | Checked by eye |
| 2.4 The no-server banner | P4 | `app.spec.ts` |

### 3. Technical design

| Spec item | Built in | Proved by |
|---|---|---|
| 3.1 Vite passes `/api` to FastAPI; `concurrently` runs both | P1 | `npm run dev`, checked in P1 |
| 3.1 Business rules in the service layer; one function changes a deal's stage | P2 (each area's `service.py`) | Review against section 1.6 |
| 3.1 The frontend works out only formatting and the board's instant totals | P6 (`board.ts`) | `board.test.ts` |
| 3.1 The server returns expected revenue, days late and set by hand | P2 | `test_deals.py` |
| 3.2 Libraries | P1, P4 to P8 | `package.json`, `pyproject.toml` |
| 3.3 Tables, step-by-step deletes, indexes, schema made on startup, UTC times, "today" set by an environment variable, the database file | P1, P2 | `test_organizations.py`, `test_contacts.py`, `test_deals.py`, `test_app.py` |
| 3.4 Every API call, and the 422 and 404 answers | P1 (`/meta`), P2 | The integration tests |
| 3.5 Commands | P1, P3, P9 | `npm test` |
| 3.6 How each success criterion is tested | Section 4.4 | |

### 4 and 5

| Spec item | Built in | Proved by |
|---|---|---|
| 4. Not in the MVP | Nothing built. Section 3 notes there's no stage filter on Deals | Review |
| 5. Mockup 4 is the reference | P4, P6, P8; the Test stage | Screenshots |

## 6. Changes made during the build

| Phase | Change | Why |
|---|---|---|
| P1 | The dev group uses `httpx2` instead of `httpx` | Starlette's TestClient now warns that `httpx` is deprecated and asks for `httpx2` |
| P1 | `app/core/` also has `errors.py` (the 404 and 422 exceptions, and Pydantic's errors as `{field: message}`) and `schemas.py` (shared types: times ending in `Z`, `{id, name}` links) | Every area uses them, and `main.py` turns them into answers |
| P1 | `playwright.config.ts` waits for each server's log line (`wait`) instead of a `url` | Under WSL's mirrored networking, connecting to a closed `127.0.0.1` port hangs for about two minutes instead of failing. Playwright checks the URL before starting each server, so every run started four minutes late |
| P1 | Vite's `/api` proxy gives up after 5 seconds (`proxyTimeout`) | The same hang would delay the no-server banner by two minutes |
| P1 | One request at a time uses the database (`Depends(..., max_concurrency=1)`), and the transaction commits before the answer is sent (`scope="function"`) | SQLite has one writer. This rules out "database is locked" errors, and a refetch right after a save always sees the change |
| P3 | Contacts per organization are 2 to 4 (15 organizations with 3, 5 with 4 and 5 with 2), not "3 or 4" | 75 contacts across 25 organizations can't all have 3 or 4 |
| P3 | Events on today's date in the sample data happen no later than ten minutes before the current hour | So the end-to-end tests, which reset the data before each test, see the same data all through a run |
| P3 | `POST /api/test/reset` and `npm run seed` share `refill()`, which deletes the rows and loads fresh data in one transaction, and starts ids from 1 again | The test reset goes through the same one-request-at-a-time connection as every other call |
| P4 | `lib/meta.ts` holds `useMeta()`, for `GET /api/meta`, and `lib/mutations.ts` holds `useSave()`, which drops a deleted record's cached data, then refetches everything | Several features need today's date, and every save refetches the same way. `lib/` is where code shared by features goes |
| P4 | The end-to-end web server runs Vite with `--mode e2e` instead of `npm run dev:web` | Vite 8 refuses to start a second dev server for the same project and mode, so `npm test` failed while `npm run dev` was running |
| P5 | `components/` also has `Field` (label, required mark and error), `RecordHeader`, `Facts`, `NotFound` and `RecordPage.module.css` | UI shared by the three forms and the three record pages |
| P5 | `DataTable` renders the page's header row too: the title, the count chip, the search box and the actions | The count and the search belong to the table, and spec 2.3 puts them in the header row |
| P5 | A column sorts ascending on its first click, numbers included | TanStack sorts numbers largest-first by default; one rule for every column is easier to follow |
| P6 | On a card, Space picks it up and drops it, the arrows move it, Escape puts it back, and Enter opens the deal | Enter would otherwise also start a drag, leaving no key to open the deal |
| P7 | Follow-up checkboxes on timelines tick at once and go back if the save fails | Waiting for the save made the box feel stuck |
| P9 | Forms fill themselves only when their dialog opens (`lib/useResetOnOpen.ts`) | Found in the agent's pass: a refetch while an edit form was open reset what had been typed |
| P9 | A record's page stops asking for the record once it's deleted, before it leaves for the list | Found in the agent's pass: React Router leaves a page in a transition, so the deleted record was fetched again and two 404s reached the console |
| Review | `PATCH /api/deals/{id}` returns the deal with `effects`, like a move | So the deal form can show spec 2.4's Won and Lost message |
| Review | The API answers only to the hosts in `ACCOUNTABLE_ALLOWED_HOSTS`, `localhost` and `127.0.0.1` by default | Stops a web page reaching the API through DNS rebinding |
| Test | `npm test` runs all three test commands even if one fails, ends with a table of exit codes, and fails on a test left with `.only` | One run shows every failure, and a stray `.only` can't skip the rest unnoticed |
| Test | The rail's Pipeline and Deals icons are `SquareKanban` and `Briefcase` | They match mockup 4 more closely than `Columns3` and `Handshake` |
| Review | Log activity counts "When" as set by hand only when it's typed or picked in the field itself | The form's own "changed" flag compared with the starting time, so a time set back to it was replaced by the moment of saving |
| Review | Editing an activity sends "When" only when it changed | The field holds minutes, so sending it back dropped the seconds and could move the activity below a stage change on timelines |
| Review | A deal added with a column's "+" at Won or Lost with a close date outside this quarter gives a message that it's in Deals | Those columns show this quarter only, so the new card didn't appear and nothing said why |
