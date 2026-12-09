# Build plan

How we build what `docs/intent.md` asks for, to the detail in `docs/spec.md`, on the stack in `docs/TECH_STACK.md`. Four sections: the files that change, the order of work, the risks, and the proof. Nothing here is code; no code is written until the plan is agreed.

Rules for the work itself:

- Each phase is a vertical slice that ends with something that runs, passes its tests and has been looked at in a real browser.
- A phase isn't finished until `docs/STATUS.md` is updated, as `AGENTS.md` requires.
- Tests are written with the feature, not after it. A phase's tests in section 4 are part of its "done".
- `README.md` and `docs/TECH_STACK.md` are not touched.
- Code follows the layout and conventions in section 1.0 and `AGENTS.md`: layers only depend in one direction, one resource has the same name in every layer, and a rule has one owner.
- Every feature traces back to an ID in `docs/spec.md` (such as `R4` or `A13`). The files, phases and tests below cite those IDs, section 4.5 holds the full matrix, and a script checks the links (see 4.5).

---

## 1. Files that change

The repository holds only docs today, so almost everything below is new. "Phase" says where the file first appears (see section 2).

### 1.0 Layout and conventions

The aim is that a new person, or an AI, can tell where any change belongs. The operational version of this, with the recipe for adding a resource, lives in `AGENTS.md`; this is the reasoning.

**Dependency directions** (a file may only import in the direction of the arrow):

```mermaid
flowchart LR
  subgraph Backend
    R["routers"] --> S["services"] --> D["db"]
    R --> SC["schemas"]
    S --> SC
    S --> S2["other services (one way, no cycles)"]
  end
  subgraph Frontend
    F["features"] --> C["components"] --> L["lib"]
    F --> A["api"]
    F --> FI["other features via index.ts only"]
  end
```

- **One resource, one name in every layer.** Organizations is `db/tables.py` (table), `schemas/organizations.py`, `services/organizations.py`, `routers/organizations.py`, `features/organizations/`, and tests named after it. A new ERP resource is the same set of files.
- **Services own the rules.** They take a request context (user id and today's date) and a database connection, raise domain errors (`NotFound`, `Duplicate`, `Invalid`), and know nothing about HTTP. Routers validate input, open the transaction, call one service function and return its result. Only `main.py` turns domain errors into the HTTP error shape.
- **One transaction per request.** A router dependency opens it and commits at the end; services never commit. The archive cascade, and a move (deal, history row, timeline entry), are therefore all or nothing.
- **Every write goes through a service.** That gives a single seam to add an audit trail later. Owner and timestamps are stamped in one helper, not per service.
- **One owner for each rule.** A deal's stage change is one function, `change_stage()` in `services/deals.py`. The edit endpoint and the pipeline move both call it; `services/pipeline.py` only decides ordering. The timeline's system entry comes from `services/activities.py`, called by `change_stage()` (deals depends on activities, never the reverse).
- **Linked-record rules in one place.** The archive cascade is table-driven: one registry lists each record's children, so a new resource registers itself there instead of editing an if-chain.
- **The database stays portable.** `DATABASE_URL`, not a file path. SQLAlchemy Core only, no SQLite-only features: SQLite gets foreign keys switched on, and the duplicate-rule partial unique index is declared for both SQLite and Postgres. Schema changes go through Alembic migrations.
- **One source for API types.** The frontend's types are generated from FastAPI's OpenAPI schema and checked for staleness, so the two sides can't drift. The wire format is snake_case, so nothing is renamed on the way.
- **A feature's code lives together.** Each folder in `features/` holds its screens, its query hooks (`api.ts`), its query keys (`keys.ts`) and a public `index.ts`. Other features import only from `index.ts`, enforced by lint. Refreshing cached data across features (logging an activity updates follow-ups and the dashboard; a move updates the board, deals and dashboard) is listed in one file, `api/invalidation.ts`.
- **Kept simple on purpose.** No generic CRUD base class, repository layer, event bus or dependency-injection container; `services/` stays flat; the API has no version prefix. Copy a pattern twice, extract a shared helper the third time. When ERP arrives, group into `crm/` and `erp/` packages, which is a file move.

### 1.1 Existing files

| File | Change | Phase |
| --- | --- | --- |
| `docs/STATUS.md` | Updated at the end of every phase, and gains the "how to run" section | all |
| `docs/spec.md` | Small fixes found while building; any behaviour change is made here first, then in code | all |
| `AGENTS.md` | Links to `docs/spec.md` and `docs/PLAN.md`, plus the "How the code is laid out" section with the add-a-resource recipe. Written in phase 0 as the target; corrected once the code exists | 0 |
| `.gitignore` | Add `*.backup-*` so reset backups are never committed (existing `*.db` rules cover the database itself) | 2 |

### 1.2 Root

| File | Purpose | Spec IDs | Phase |
| --- | --- | --- | --- |
| `package.json` | npm scripts `dev`, `test`, `seed`, `lint`, `typecheck`, `types`; `frontend` as the only workspace; dev tools (`concurrently`, `@playwright/test`). `npm test` runs lint, typecheck, the stale-types check, then all tests | none (intent constraint: one command) | 1 |
| `pyproject.toml`, `uv.lock` | Python 3.12 project: FastAPI, uvicorn, SQLAlchemy, Alembic, pydantic, pytest, httpx; ruff and pyright configured here | none (tech stack) | 1 |
| `eslint.config.js`, `.prettierrc` | ESLint (including the feature-boundary rule) and Prettier for the frontend and scripts | none (maintainability) | 1 |
| `scripts/dev.mjs` | Starts backend and frontend together, works on Mac, Linux and Windows | none (intent constraint) | 1 |
| `scripts/test.mjs` | Runs the static checks, pytest, Vitest and Playwright in turn and fails if any fails | QB3 | 1 |
| `scripts/gen-types.mjs` | Exports the OpenAPI schema from FastAPI and generates the frontend types; `--check` fails if the committed file is stale | A2 to A16 | 1 |
| `scripts/check-trace.mjs` | The traceability check described in 4.5 | all | 1 |
| `scripts/trace-manual.json` | IDs proven by the manual walk rather than a test | all | 1 |
| `scripts/seed.mjs` | Forwards arguments (`--yes`, `--large`) to the Python reset command | RS1, SD2 | 2 |

### 1.3 Backend (`backend/`)

| File | Purpose | Spec IDs | Phase |
| --- | --- | --- | --- |
| `app/main.py` | FastAPI app, router wiring, the one place domain errors become HTTP responses, `GET /api/health` | A1, A17 | 1 |
| `app/config.py` | Settings from the environment, mainly `DATABASE_URL`; tests always set their own | RS1 | 1 |
| `app/context.py` | The request context (user id, today's date) and its dependency; the single seam for sign-in and for fixing "today" in tests | R7, R4 | 2 |
| `app/db/engine.py` | Engine from `DATABASE_URL`, SQLite foreign keys switched on, the one-transaction-per-request connection dependency | DB1 | 2 |
| `app/db/tables.py` | All tables with the standard columns, indexes, and partial unique indexes for both SQLite and Postgres | DB1 to DB4 | 2 |
| `app/db/scope.py` | The shared `active()` archive filter, and the helpers that stamp owner and timestamps | R3, R7 | 2 |
| `migrations/`, `alembic.ini` | Alembic migrations; the first one creates the MVP tables. The reset command runs migrations, then seeds | DB1 to DB4 | 2 |
| `app/errors.py` | Domain errors: `NotFound`, `Duplicate` (with `existing_id`), `Invalid` (with field messages), and the error shape they map to | A17, F-GEN2 | 2 |
| `app/schemas/` | Pydantic request and response models, one file per resource plus `common.py` for paging; includes `*_cents`, `is_late`, `expected_revenue_cents` | R1, R4, R5, A2 to A16 | 3 on |
| `app/services/listing.py` | One shared helper for `q`, `sort`, `order`, `page`, `page_size` | T1, T2, T3, A2 | 3 |
| `app/services/archive.py` | Archive preview counts and the cascade, driven by one registry of each record's children | R3, T6, A6, A7 | 3 |
| `app/services/organizations.py` | Rules and queries for organizations, duplicate check | F-ORG1 to F-ORG4, TC1, F-GEN2 | 3 |
| `app/services/contacts.py` | Same for contacts, status filter | F-CON1 to F-CON6, TC2, F-GEN2 | 4 |
| `app/services/deals.py` | Stage probabilities, late flag, expected revenue, contact-belongs-to-organization rule, and `change_stage()` which writes stage, probability and history | R4, R5, R6, F-DEAL1 to F-DEAL7, TC3, A19, DB3 | 5 |
| `app/services/activities.py` | Timeline, system entries (used by `change_stage()`), follow-ups, mark done | F-ACT1 to F-ACT4, TL1 to TL4, A8 to A11 | 6 |
| `app/services/pipeline.py` | Board query, totals, ordering with `before_id`, gap-based positions and renumbering; calls `change_stage()` for stage moves | P1 to P8, A12, A13, A18 | 7 |
| `app/services/dashboard.py` | Figures, won-by-month series, funnel from stage history, stage totals | D2 to D7, A14 | 8 |
| `app/services/settings.py` | `welcome_dismissed` | D1, DB2, A16 | 8 |
| `app/services/search.py` | Grouped global search | GS1, A15 | 9 |
| `app/routers/` | One thin file per resource: `organizations`, `contacts`, `deals`, `activities`, `follow_ups`, `pipeline`, `dashboard`, `search`, `settings`. Validate, open the transaction, call one service function. No rules | A1 to A16 | 3 to 9 |
| `app/sample_data.py` | The default sample data and the `--large` extras, including stage history for won and lost deals | SD1, SD2, DB3 | 2 |
| `app/seed.py` | The reset command: counts, prompt, `--yes`, timestamped backup, migrate, seed | RS1, SD1, SD2 | 2 |
| `tests/conftest.py` | Test database, a fixed "today", the API client, a context for tests | all | 2 |
| `tests/factories.py` | Helpers that build organizations, contacts, deals and activities in one line | all | 3 |
| `tests/` | The test files listed in section 4 | all (see 4.5) | with each phase |

### 1.4 Frontend (`frontend/`)

| File or folder | Purpose | Spec IDs | Phase |
| --- | --- | --- | --- |
| `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html` | Vite and React with strict TypeScript; dev proxy of `/api` to the backend | SH4 | 1 |
| `tailwind.config.ts` and `src/theme/` | Brand tokens: colours, radius, type scale; fonts bundled locally with `@fontsource` so nothing loads from the internet | QB4, R9 | 1 |
| `src/main.tsx`, `src/App.tsx` | Providers (Query, Router, Toast) and the route table from spec section 2 | SH4, R8 | 1 |
| `src/lib/routes.ts` | Path builders for every route, so links aren't hand-typed strings | SH4 | 1 |
| `src/lib/money.ts`, `dates.ts`, `format.ts` | Cents to `$12,500` and `US$12.5k`, absolute and relative dates | R1, R2 | 3 |
| `src/api/client.ts`, `errors.ts` | The one fetch wrapper (where sign-in headers go later), and error mapping to form fields | F-GEN2, A17 | 3 |
| `src/api/schema.d.ts` | Generated from the OpenAPI schema by `npm run types`. Never edited by hand | A2 to A16 | 3 on |
| `src/api/invalidation.ts` | Which cached queries each action refreshes, across features | A2 to A16 | 3 on |
| `src/components/AppShell`, `Sidebar` | Layout with the sidebar, Quick add and Search buttons | SH1, SH2, SH3 | 1 |
| `src/components/DataTable` | Shared table: search, sort cycle, paging, URL state, row actions, empty states, skeletons | T1 to T8, TC1 to TC3, R8 | 3 |
| `src/components/Dialog`, `ConfirmArchiveDialog`, `Toast`, `Chip`, `EmptyState`, `ErrorState`, `Skeleton` | Shared UI on Radix primitives | T6, T7, T10, R8, KB3 | 3 |
| `src/components/form/` | Field wrapper, searchable select, date picker, follow-up presets | F-GEN1, KB4, F-ACT4 | 3 to 6 |
| `src/features/organizations/` | `api.ts`, `keys.ts`, list, form dialog, detail page, `index.ts` | TC1, F-ORG1 to F-ORG4, O1 | 3 |
| `src/features/contacts/` | Same shape, plus the status filter | TC2, F-CON1 to F-CON6, C1 | 4 |
| `src/features/deals/` | Same shape, plus stage filter, late marker and the stage stepper | TC3, T9, F-DEAL1 to F-DEAL7, DP1 | 5 |
| `src/features/activities/` | Same shape: timeline, inline log form, entry edit and delete, follow-up chip | F-ACT1 to F-ACT4, TL1 to TL4 | 6 |
| `src/features/pipeline/` | Same shape: board, columns, cards, Won and Lost drop zones, optimistic move | P1 to P8, T9 | 7 |
| `src/features/dashboard/` | Same shape: figures, three charts, follow-ups list, recent activity, welcome banner | D1 to D8 | 8 |
| `src/features/quickadd/`, `search/` | Quick-add dialog and the search palette | Q1, GS1 | 9 |
| `src/lib/shortcuts.ts` | Keyboard handling that ignores keys typed into fields | KB1, KB2, KB6 | 9 |
| `src/**/*.test.ts(x)` | Vitest tests, beside the code they test | all (see 4.5) | with each phase |

### 1.5 End to end (`e2e/`)

| File | Purpose | Phase |
| --- | --- | --- |
| `playwright.config.ts` | Installed Chrome, starts backend and frontend itself on test-only ports with a test database | 1 |
| `global-setup.ts` | Resets the test database with `seed --yes` before each run | 2 |
| `fixtures.ts` | A shared fixture that fails any test that logs a console error or warning | 1 |
| `support/` | Small helpers for the table, dialogs, timeline and board, so specs don't repeat selectors | 3 on |
| `*.spec.ts` | See section 4 | with each phase |

### 1.6 Libraries

Choices of mine, not from the tech stack document; any can be swapped before phase 1.

| Need | Choice |
| --- | --- |
| Routing, server state | React Router, TanStack Query |
| Tables | TanStack Table (server-driven sort and paging) |
| Drag and drop | dnd-kit (sortable preset, keyboard sensor) |
| Charts | Recharts |
| Forms and validation | React Hook Form with Zod |
| Styling | Tailwind CSS with Radix UI primitives |
| Search palette | cmdk |
| Fonts | `@fontsource` packages (Instrument Sans, Instrument Serif, JetBrains Mono) |
| Database migrations | Alembic |
| Frontend API types | openapi-typescript, from FastAPI's OpenAPI schema |
| Static checks | ESLint with a boundaries plugin, Prettier, `tsc`, ruff, pyright |
| Accessibility checks | `@axe-core/playwright` |
| Tests | Vitest and Testing Library, pytest |

---

## 2. Order of work

Phases run in order. Each lists what it delivers, then what must be true before the next begins. Proof for each phase is in section 4.

### Phase 0: settle the open decisions

Before any code, the decisions at the end of `docs/spec.md` (funnel meaning, "Archive" versus "Delete" wording, extra dashboard figure, shortcuts, page size), money as integer cents, and Tailwind with Radix versus a component kit. Review the layout and conventions in section 1.0 and `AGENTS.md`, approve the libraries in 1.6, preview the Mermaid diagrams, and commit the docs.

Done when: the spec has no open "decide" items.

Spec IDs delivered: DEC1 to DEC8.

### Phase 1: skeleton

Root scripts, FastAPI with a health endpoint, Vite and React with strict TypeScript, the brand tokens and local fonts, the app shell with navigation to five empty sections (using the route builders), the lint, type-check and generated-types checks including the feature-boundary rule, and one test of each kind wired into `npm test`.

Done when: `npm run dev` shows the shell in a browser with brand fonts and colours, and `npm test` passes the static checks plus one pytest, one Vitest and one Playwright test, started from nothing else running. A deliberate boundary violation is shown to fail lint, then removed.

Spec IDs delivered: A1, SH1, SH2, SH4, QB3, QB4 (tokens).

### Phase 2: data layer, sample data and reset

The `db/` package (engine from `DATABASE_URL` with SQLite foreign keys on, the per-request transaction, tables, the archive filter and stamping helpers), the first Alembic migration, the request context, domain errors, the sample data (with stage history), the `seed` command (prompt, backup, `--yes`, migrate, seed), and the `--large` option. Tests use their own database, a fixed "today" and the factories.

Done when: `npm run seed` behaves as the intent describes, and the schema, migration, transaction, context, archive-filter and seed tests pass.

Spec IDs delivered: R3, R7, A17, DB1 to DB4, SD1, SD2, RS1.

### Phase 3: organizations end to end

The pattern everything else copies, built to the conventions in 1.0 (schema, service with context and domain errors, thin router, generated types, a feature folder with `api.ts`, `keys.ts` and `index.ts`): list endpoint with search, sort and paging; create, edit, archive with preview and the table-driven cascade; duplicate and validation rules; the shared `DataTable`, dialogs, toasts, chips and empty states; the organization detail page (contacts and deals panels appear empty until phases 4 and 5).

Done when: an organization can be added, found, sorted, edited and archived in the browser, survives a reload, and the table, dialogs and error handling are reusable as they are. Contacts and deals will copy this phase's shape, so any awkwardness is fixed here and not copied twice.

Spec IDs delivered: R1, R2, R8, T1 to T8, TC1, F-GEN1, F-GEN2, F-ORG1 to F-ORG4, A2 to A7, O1, KB3, KB4.

### Phase 4: contacts

Same pattern, plus the status filter, email duplicate rule, organization select, the contact page, and the organization page's contact panel.

Done when: contacts behave as in spec sections 3 and 4, including the no-email case.

Spec IDs delivered: TC2, F-CON1 to F-CON6, C1, T10 (status chips); extends A2 to A7 and F-GEN2 to contacts.

### Phase 5: deals and the stage rule

Deals list with stage filter, late marker and expected revenue; the deal form with probability prefill; the stage rule and stage history as one `change_stage()` function used by every path that changes a stage; the deal page with stage stepper; the organization and contact deal panels.

Done when: the stage, probability, late and expected-revenue rules pass their tests and show correctly in the table and on the deal page.

Spec IDs delivered: R4, R5, R6, TC3, T9, T10 (stage chips), F-DEAL1 to F-DEAL7, DP1, A19; extends A2 to A7 to deals.

### Phase 6: activities, timeline and follow-ups

Activity API and timeline (with the system-entry function that `change_stage()` calls), the inline log form with follow-up presets and `Cmd/Ctrl+Enter`, edit and delete, system stage-change entries, the follow-ups endpoint, and the timelines on contact, deal and organization pages. This is the daily loop, so it gets timed against the "few seconds" goal here, not at the end.

Done when: logging a call with a follow-up takes one typed line and two clicks (or the keyboard alone), the entry appears at once, and stage changes appear as system entries.

Spec IDs delivered: F-ACT1 to F-ACT4, TL1 to TL4, A8 to A11.

### Phase 7: pipeline

Board endpoint and totals, the move endpoint with ordering (stage changes go through `change_stage()`), the board with drag between and within columns, Won and Lost drop zones with undo, add-into-column, late cards, keyboard dragging, optimistic update with rollback.

Done when: every sentence of success criterion 4 is demonstrated in a browser, and persisted order survives a reload.

Spec IDs delivered: P1 to P8, A12, A13, A18.

### Phase 8: dashboard

Dashboard endpoint, figures, won-by-month combined chart, funnel, stage chart, follow-ups list with mark done and undo, recent activity, welcome banner with its setting.

Done when: dashboard figures equal values computed independently from the data, and marking a deal won or logging a follow-up changes them.

Spec IDs delivered: D1 to D8, A14, A16.

### Phase 9: quick-add, search and keyboard

Quick-add dialog, search endpoint and palette, the shortcut layer, and the remaining empty states.

Done when: from any screen, `/` finds and opens a record and `Q` logs an activity with a follow-up, and neither fires while typing in a field.

Spec IDs delivered: Q1, GS1, A15, KB1, KB2, KB6.

### Phase 10: polish and verification

Motion and hover detail, a brand review of every screen against the brand skill, the contrast and keyboard sweep, the performance check at `--large`, then the full walk through every section and action in a real browser with no console errors, and a final pass through the ten success criteria in the intent.

Done when: section 4's manual checks are all ticked and `STATUS.md` says the MVP is complete and how to run it.

Spec IDs delivered: QB1, QB2, QB5, SH3, KB5, T8 (proof), R9 (review), and the final check that every ID has proof.

```mermaid
flowchart LR
  P0["0 Decisions"] --> P1["1 Skeleton"] --> P2["2 Data and seed"] --> P3["3 Organizations"]
  P3 --> P4["4 Contacts"] --> P5["5 Deals"] --> P6["6 Activities"] --> P7["7 Pipeline"]
  P7 --> P8["8 Dashboard"] --> P9["9 Quick-add, search, keys"] --> P10["10 Polish and walk"]
```

Why this order: each phase needs only what the earlier ones built. The dashboard is the landing page but sits late because it summarises everything else. The activity timeline comes before the pipeline so stage moves already have somewhere to write their entries.

---

## 3. Risks

| Risk | Why it matters | What we do about it |
| --- | --- | --- |
| Drag and drop with a persisted order | Hardest interaction, easy to get subtly wrong (off-by-one, lost drops) | Its own phase; ordering logic lives in one backend service with direct tests; dnd-kit's sortable preset; keyboard sensor tested too |
| Drag tests that flake in Playwright | A flaky suite gets ignored | Use dnd-kit-friendly drag steps (small moves, waits for the drop animation), run the pipeline spec repeatedly before trusting it, and keep a keyboard-based version as a stable second check |
| Optimistic updates showing wrong state | Moves, logging and mark-done update the screen before the server answers | One cache update function per action, a rollback path with its own unit test, and the server's response always replaces the guess |
| Archive filter missing from a query | Archived records would leak into totals or search | One `active()` helper used by every read; a test that creates archived data and checks every list, count, search, board, follow-up and dashboard figure |
| Duplicate rule races and edge cases | Case, spaces, archived rows, empty emails | Checked in the service and backed by a partial unique index on lowercase email or name where not archived, declared for both SQLite and Postgres; tests for each edge |
| Late and "today" boundaries | Off-by-one at exactly 7 days, time zone drift | Close and follow-up dates are plain dates; "today" comes from the request context, which tests can fix; tests at 6, 7 and 8 days |
| Funnel needs stage history | Seeded won and lost deals need history or the funnel is wrong from day one | The seed writes history; a dashboard test compares the funnel with hand-counted values; spec decision settled in phase 0 |
| Performance at thousands of records | Slow tables would fail a stated success criterion | Server-side paging from phase 3; indexes in phase 2; `--large` seed and a timed test; the full browser check in phase 10 |
| Works offline | The constraint says no internet needed | Fonts bundled locally; no CDN links; an e2e check that fails on any external request |
| Cross-platform commands | Must work on Mac, Linux and Windows | Node scripts (not shell) for `dev`, `test` and `seed`; path handling with `pathlib`; backup names without colons; I can only run Mac here, so Windows and Linux are untested and `STATUS.md` will say so |
| The seed prompt in automation | An interactive question would hang tests | `--yes` skips it; a test confirms the prompt runs when `--yes` is absent and a "no" changes nothing |
| Tests touching real data | Intent says tests must never change the user's data | The database comes from `DATABASE_URL`, which tests always set; a test asserts the test and dev databases differ; backup test runs in a temp folder |
| Scope growth | Quick-add, search, shortcuts, motion and the dashboard are each real work | They sit late; the daily loop wins any trade-off; phase 10 polish is cut before correctness is |
| Accessibility and contrast of brand colours | Marigold and Sea Green need dark text | A unit test of every colour pairing against WCAG AA, plus axe in the e2e suite |
| Libraries chosen by me | Not in the tech stack document | Listed in section 1.6 for approval in phase 0 |
| Schema changes with no migrations | ERP means new tables and columns on data someone cares about | Alembic from phase 2; a test that migrations build the same schema as the table definitions and report no drift |
| SQLite today, Postgres later | SQLite ignores foreign keys by default and has its own quirks | `DATABASE_URL`; foreign keys switched on and tested; SQLAlchemy Core only; dialect-specific index options for both |
| Half-finished writes | Archive cascade and a move touch several tables | One transaction per request, services never commit; tests that force a failure mid-way and check nothing changed |
| Rules duplicated in two places | Stage change from the edit form and from a drag could drift | One `change_stage()`; a test that both paths give identical results |
| Frontend and backend types drifting | Hand-written types go stale silently | Types generated from OpenAPI; `npm test` fails if the generated file is stale |
| Features coupling to each other's internals | Makes change risky and hard to follow | Import only through a feature's `index.ts`, enforced by lint; cross-feature cache refreshes live in `api/invalidation.ts` |
| Stale screens after an action | Logging or moving changes data shown on other screens | The invalidation map, with a unit test per action listing the queries it refreshes; the e2e specs check the other screens update |
| Layout rules ignored over time | Conventions only help if followed | `test_layering` and the ESLint boundary rule fail on violations; `AGENTS.md` states the rules and the add-a-resource recipe |
| Diagrams unchecked | The Mermaid blocks haven't been previewed | Preview in phase 0 and fix any that don't draw |
| One person on a large plan | Ten phases is a lot | Each phase ends in a working app and a committed state, so stopping anywhere leaves something usable |

---

## 4. Proof

Static checks (ESLint including the feature boundaries, Prettier, `tsc`, ruff, pyright, and the stale-types check) run first under `npm test` and count as proof of the conventions in 1.0. Then three kinds of proof: unit tests (pytest and Vitest), end-to-end tests (Playwright in real Chrome), and a manual walk in a real browser. All automated tests run under `npm test` and use their own database. A test that is "new in phase N" is written in that phase.

### 4.1 Backend unit tests (pytest, `backend/tests/`)

| File | What it proves | Phase |
| --- | --- | --- |
| `test_health.py` | Health endpoint answers | 1 |
| `test_schema.py` | Every table has `id`, `created_at`, `updated_at`, `owner_id`, `archived_at`; new rows get the default user as owner; updating moves `updated_at`; the key indexes exist | 2 |
| `test_layering.py` | Services don't import FastAPI; routers don't import `db`; `db` imports no services or routers; no service imports another cyclically; only `main.py` maps domain errors to HTTP | 3 |
| `test_migrations.py` | Migrations build an empty database whose schema matches the table definitions, with no drift; the reset command runs them | 2 |
| `test_transactions.py` | A failure part-way through an archive cascade or a move leaves the database unchanged; services never commit | 3, extended 7 |
| `test_context.py` | Owner comes from the request context; "today" from the context drives late, overdue and the dashboard; foreign keys are enforced | 2 |
| `test_seed.py` | Sample data matches the spec's counts and mix: every stage, every contact status, contacts without email, late deals, overdue and upcoming follow-ups, won and lost across 12 months with history rows; `--large` reaches thousands | 2 |
| `test_reset.py` | Prompt shows counts and path; "no" changes nothing; "yes" and `--yes` back up to a timestamped file and print where; a new database skips the backup; archived records are gone afterwards; the test database is never the dev database | 2 |
| `test_listing.py` | `q` is case-insensitive and matches the right columns; every sort column ascends and descends; paging returns the right slice and total; page past the end is empty | 3 |
| `test_organizations.py` | Create, read, update; required name; length and website normalisation; exact duplicate (case, spaces) gives 409 with `existing_id`; archived name doesn't count; contacts and open-deal counts correct | 3 |
| `test_archive.py` | Preview counts equal what archiving does; organization archives its contacts, deals and activities; contact and deal archive their activities; archived records are absent from every list, count, search, follow-up, board and dashboard figure; re-creating an archived name works; archived rows still exist in the database; every table with an archive flag is covered by the cascade registry | 3, extended 4 to 9 |
| `test_contacts.py` | Required name; email format; duplicate email 409 (case-insensitive); empty email never conflicts; phone rule; status filter; organization link | 4 |
| `test_deals.py` | Required fields; negative value and probability outside 0 to 100 give 422; contact must belong to the organization; new deal takes its stage's probability; manual probability kept until the stage changes; `is_late` false at 7 days, true at 8, never for Won or Lost; expected revenue and its rounding; `stage` and `late` filters; default sort by close date | 5 |
| `test_stage_history.py` | A history row on create and on every stage change; the timeline entry reads "Moved from X to Y"; the edit endpoint and the pipeline move give identical results because both use `change_stage()` | 5 |
| `test_activities.py` | Needs a contact or a deal; timeline newest first; organization timeline gathers its contacts' and deals'; edit; mark done; delete archives; system entries refuse edit and delete | 6 |
| `test_follow_ups.py` | Sorted by date; overdue flag and `days_overdue`; done ones excluded; archived excluded | 6 |
| `test_pipeline.py` | Four columns in position order; column and board totals; move across columns, within a column, to the end, before a given card; probability follows stage; gap exhaustion renumbers without reordering; Won and Lost leave the board; a bad `before_id` is refused | 7 |
| `test_dashboard.py` | Figures match a small hand-built data set; twelve months returned including empty ones; funnel counts follow stage history; a deal marked won and a new follow-up change the figures | 8 |
| `test_settings.py` | `welcome_dismissed` persists | 8 |
| `test_search.py` | Grouped by type, at most five each, case-insensitive, finds by the fields in the spec, excludes archived | 9 |
| `test_performance.py` | With the large data set, a list, a search and a sorted page each return in under 100 ms | 10 (data from 2) |

### 4.2 Frontend unit tests (Vitest, beside the code)

| Area | What it proves | Phase |
| --- | --- | --- |
| `money`, `dates` | `$12,500` and `US$12.5k` formats, never a bare number; relative and absolute dates, "Today", "3 days ago" | 3 |
| Zod schemas | Each form's required fields, email, value, probability and phone rules; soft warning for a past close date on an open deal | 3 to 6 |
| Route builders | Each builder produces the path the router expects | 1 |
| Cache invalidation map | Each action (archive, log activity, mark done, move, change stage) refreshes exactly the queries it should | 3, extended 5 to 7 |
| API error mapping | A 422 becomes field messages; a 409 becomes a link to the existing record | 3 |
| `DataTable` | Sort cycles ascending, descending, default; sort, page and search live in the URL; range text "26 to 50 of 3,412"; the row opens on click but the action buttons don't; both empty states | 3 |
| `ConfirmArchiveDialog` | Shows the counts and the "hidden but kept" line; Cancel does nothing | 3 |
| Deal form | Probability prefills from the stage and refills on stage change unless edited by hand; contacts limited to the chosen organization | 5 |
| Follow-up presets | Tomorrow, In 3 days, Next week is Monday; clicking again clears | 6 |
| Timeline | Newest first; system entries have no edit or delete; empty state with "Log the first call"; `Cmd/Ctrl+Enter` submits | 6 |
| Board cache logic | Moving a card recomputes column and board totals; rollback restores them; Won and Lost remove the card | 7 |
| Dashboard mapping | Funnel, by-month and stage-chart data shaped correctly from the API response | 8 |
| Follow-ups list | Overdue label and ordering | 8 |
| Welcome banner | Dismiss calls the setting and hides the banner | 8 |
| Shortcuts | `/`, `Cmd/Ctrl+K` and `Q` fire, are ignored inside inputs, `Esc` closes | 9 |
| Search palette | Debounce, grouping, "Nothing found" message, `Enter` opens the highlighted record | 9 |
| Brand tokens | Every text and chip colour pairing meets WCAG AA | 1, extended as used |

### 4.3 End-to-end tests (Playwright, `e2e/`)

Every spec uses the console-clean fixture, so any console error or warning fails it. The suite starts the app itself on a freshly reset test database.

| Spec | Journey it proves | Intent criteria | Phase |
| --- | --- | --- | --- |
| `smoke.spec.ts` | App starts and shows the shell | 1 | 1 |
| `start.spec.ts` | Lands on the dashboard with sample data in every section; banner shows, dismisses and stays dismissed after a reload; no request leaves localhost | 1 | 8 |
| `organizations.spec.ts` | Add, search, sort, edit; invalid input shows messages; duplicate refused with a link; archive shows counts, hides the record; reload keeps the changes | 2 | 3 |
| `contacts.spec.ts` | Add a lead with no email; status filter; duplicate email refused; the record page shows its organization; archiving an organization removes its contacts everywhere | 2, 3 | 4 |
| `deals.spec.ts` | Add a deal; soft warning for a past date and "save anyway"; late marker; stage filter; edit with a manual probability; the stepper changes the stage and writes a timeline entry; the deals list shows stage and probability | 2, 3, 4 | 5 |
| `activities.spec.ts` | Log a call with a follow-up inline using the keyboard and also the mouse; entry appears at the top; stage change appears as a system entry; edit and delete; the follow-up shows on the dashboard; persists after a reload | 5, 9 | 6 |
| `pipeline.spec.ts` | Drag to another column changes stage and probability (checked in the Deals list); drop higher and lower in the same column and keep it after a reload; board and column totals change at once; drop on Won and Lost removes the card and the dashboard reflects it; add into a column starts at that stage; late cards stand out; keyboard drag works | 4 | 7 |
| `dashboard.spec.ts` | Figures equal values calculated from the API; line, bar and funnel charts render; marking a deal won and logging a follow-up change the figures; follow-up mark-done and undo; overdue shown in red | 6, 7 | 8 |
| `search.spec.ts` | `/` and `Cmd/Ctrl+K` open the palette from several screens; finding and opening a record from each type; shortcuts ignored while typing | 9 | 9 |
| `quickadd.spec.ts` | `Q` from a different screen logs an activity with a follow-up on a chosen contact, and it appears on that timeline and the dashboard | 9 | 9 |
| `empty-states.spec.ts` | New contact with no activity, a search with no matches, an empty board column, and a fresh empty table each show their message and next-step button, and the button works | 9 | 9 |
| `persistence.spec.ts` | A record added, then the backend stopped and started again, is still there | 2 | 10 |
| `performance.spec.ts` | With the large data set, searching, sorting and paging a table respond within the budget | 2 | 10 |
| `accessibility.spec.ts` | Axe finds no serious violations on each screen; a full add-and-log journey works with the keyboard only | 10 |

### 4.4 Manual proof in a real browser

Automated tests are necessary, not enough (criterion 10). In phase 10, and briefly at the end of every phase, I run the app in Chrome and check by eye. I record what I saw in `docs/STATUS.md`.

- Walk every section and every action in the intent, as a salesperson would.
- Each screen against the brand skill: fonts, colours, no outlines or single-edge borders, tone, money always with its currency.
- Chart quality and motion: hover states, transitions, drag feel, nothing janky.
- The browser console is empty on every screen.
- Time the daily loop: log a call with a follow-up from a record and from quick-add.
- Start from a clean checkout using only the documented command, as a non-technical person would.

### 4.5 Spec traceability

Every requirement in `docs/spec.md` has an ID. This is how each one is traced from the spec, to the phase and files that build it, to the tests that prove it.

**How the links are kept honest**

- Backend tests carry the IDs they cover in a marker, `@pytest.mark.spec("R4", "R5")`. Vitest and Playwright tests put the ID in square brackets at the start of the test title, for example `[A13] move to Won removes the card`.
- `scripts/check-trace.mjs` reads every ID from `docs/spec.md` and every ID cited by a test. It always fails on a test that cites an ID the spec doesn't have (a typo, or a requirement that was renamed). From phase 10 it also fails on any spec ID with no test and no entry in `scripts/trace-manual.json`. Before then it only reports the uncovered IDs, so a phase isn't blocked by features not built yet.
- The spec is the source: a behaviour changes in the spec first, keeping its ID, and then the code and tests follow. A dropped requirement keeps its ID and is marked retired.
- This matrix is updated in the same commit as the work, and `STATUS.md` records which IDs are delivered.

**Matrix.** "Built in" names the main files from section 1; "Proof" names the tests from 4.1 to 4.4. Unit means a pytest or Vitest test listed there.

| ID | Requirement | Phase | Built in | Proof |
| --- | --- | --- | --- | --- |
| `R1` | Money in cents, shown with currency | 3 | `schemas/`, `lib/money.ts` | money unit tests, `test_deals` |
| `R2` | Date formats, relative with full date on hover | 3 | `lib/dates.ts` | dates unit tests |
| `R3` | Archive filter in one shared helper | 2 | `db/scope.py` | `test_archive`, `test_schema` |
| `R4` | Late: open and over 7 days past close | 5 | `services/deals.py`, `context.py` (today) | `test_deals` (6, 7, 8 days), `test_context`, `deals.spec` |
| `R5` | Expected revenue, calculated and rounded | 5 | `services/deals.py` | `test_deals`, `test_dashboard`, `dashboard.spec` |
| `R6` | Stage probabilities, manual value kept until stage changes | 5 | `services/deals.py` (`change_stage()`) | `test_deals`, deal form unit, `pipeline.spec` |
| `R7` | Default owner, server timestamps | 2 | `db/scope.py`, `context.py` | `test_schema`, `test_context` |
| `R8` | Toasts, skeletons, error states with retry | 3 | `components/Toast`, `Skeleton`, `ErrorState` | `DataTable` unit, `organizations.spec`, manual |
| `R9` | Plain business English tone | all | all copy | manual only (4.4) |
| `SH1` | Sidebar with sections, Quick add, Search | 1 | `AppShell`, `Sidebar` | `smoke.spec`, manual |
| `SH2` | Content area styling (serif title, white panels, no outlines) | 1 | `AppShell`, `theme/` | manual brand review |
| `SH3` | Desktop only, 1100px minimum | 10 | `AppShell` | manual at 1100px; `accessibility.spec` runs at that width |
| `SH4` | Route table and not-found page | 1 | `App.tsx` | `smoke.spec` |
| `KB1` | `/` and `Cmd/Ctrl+K` open search | 9 | `lib/shortcuts.ts` | shortcuts unit, `search.spec` |
| `KB2` | `Q` opens quick-add | 9 | `lib/shortcuts.ts` | shortcuts unit, `quickadd.spec` |
| `KB3` | `Esc` closes dialogs, palette, menus | 3 | `components/Dialog` | dialog unit, `organizations.spec` |
| `KB4` | `Enter` submits the focused form | 3 | `components/form/` | form unit, `organizations.spec` |
| `KB5` | `Tab` reaches everything with a visible focus ring | 10 | all components | `accessibility.spec` |
| `KB6` | Single-letter shortcuts ignored while typing | 9 | `lib/shortcuts.ts` | shortcuts unit, `search.spec` |
| `T1` | Debounced search, in the URL | 3 | `services/listing.py`, `DataTable` | `test_listing`, `DataTable` unit, `organizations.spec` |
| `T2` | Sort cycle on headings, in the URL | 3 | `services/listing.py`, `DataTable` | `test_listing`, `DataTable` unit, `organizations.spec` |
| `T3` | Server paging, 25 rows, range text | 3 | `services/listing.py`, `DataTable` | `test_listing`, `DataTable` unit, `performance.spec` |
| `T4` | Row click opens; Edit and Delete buttons don't | 3 | `DataTable` | `DataTable` unit, `organizations.spec` |
| `T5` | Add dialog, new row highlighted | 3 | `DataTable`, feature dialogs | `organizations.spec`, `contacts.spec`, `deals.spec` |
| `T6` | Archive confirmation with counts | 3 | `services/archive.py`, `ConfirmArchiveDialog` | `test_archive`, dialog unit, `organizations.spec` |
| `T7` | Two empty states on tables | 3 | `EmptyState` | `DataTable` unit, `empty-states.spec` |
| `T8` | Sticky headers, arrow keys between rows | 3 | `DataTable` | `accessibility.spec`, manual (sticky header) |
| `TC1` | Organization columns | 3 | `features/organizations/`, `services/organizations.py` | `test_organizations` (counts), `organizations.spec` |
| `TC2` | Contact columns and status filter | 4 | `features/contacts/` | `test_contacts`, `contacts.spec` |
| `TC3` | Deal columns, stage filter, default sort | 5 | `features/deals/` | `test_deals`, `deals.spec` |
| `T9` | Late marker on table and card | 5 | `features/deals/`, `features/pipeline/` | `deals.spec`, `pipeline.spec` |
| `T10` | Status and stage chip colours | 4, 5 | `components/Chip` | brand token tests, manual |
| `F-GEN1` | One dialog for add and edit, validation on blur and submit, focus first error | 3 | `Dialog`, `components/form/` | Zod and form unit, `organizations.spec` |
| `F-GEN2` | Duplicate message links to the existing record | 3 | `errors.py`, API error mapping | error mapping unit, `test_organizations`, `test_contacts`, `organizations.spec`, `contacts.spec` |
| `F-ORG1` | Organization name: required, 120 characters, no exact duplicate | 3 | `services/organizations.py` | `test_organizations`, Zod unit |
| `F-ORG2` | Website: web address, `https://` added | 3 | `services/organizations.py`, Zod | `test_organizations`, Zod unit |
| `F-ORG3` | Industry: free text with suggestions | 3 | organization form | `organizations.spec` |
| `F-ORG4` | Notes up to 5,000 characters | 3 | `schemas/`, Zod | `test_organizations`, Zod unit |
| `F-CON1` | Contact name required, 120 characters | 4 | `services/contacts.py` | `test_contacts`, Zod unit |
| `F-CON2` | Email format and duplicate; empty never conflicts | 4 | `services/contacts.py` | `test_contacts`, `contacts.spec` |
| `F-CON3` | Phone characters | 4 | `services/contacts.py`, Zod | `test_contacts`, Zod unit |
| `F-CON4` | Job title optional | 4 | contact form | `contacts.spec` |
| `F-CON5` | Organization searchable select | 4 | contact form | `contacts.spec` |
| `F-CON6` | Status required, defaults to Lead | 4 | `services/contacts.py` | `test_contacts`, `contacts.spec` |
| `F-DEAL1` | Deal name required | 5 | `services/deals.py` | `test_deals`, Zod unit |
| `F-DEAL2` | Organization required, inline "Add new" | 5 | deal form | `test_deals`, `deals.spec` |
| `F-DEAL3` | Contact limited to the organization | 5 | `services/deals.py`, deal form | `test_deals`, deal form unit |
| `F-DEAL4` | Stage required, defaults to New | 5 | `services/deals.py` | `test_deals`, `deals.spec` |
| `F-DEAL5` | Value required, not negative, in dollars and cents | 5 | `services/deals.py`, Zod | `test_deals`, Zod unit |
| `F-DEAL6` | Probability 0 to 100, prefilled and refilled unless edited | 5 | `services/deals.py`, deal form | `test_deals`, deal form unit, `deals.spec` |
| `F-DEAL7` | Close date with soft past-date warning | 5 | deal form, Zod | Zod unit, `deals.spec` |
| `F-ACT1` | Type: note, call or email; remembers last used | 6 | `features/activities/` | timeline unit, `activities.spec` |
| `F-ACT2` | Description required, 2,000 characters | 6 | `services/activities.py` | `test_activities`, Zod unit |
| `F-ACT3` | When defaults to now, editable | 6 | `services/activities.py`, form | `test_activities`, `activities.spec` |
| `F-ACT4` | Follow-up presets plus date picker, click to clear | 6 | `components/form/` | presets unit, `activities.spec` |
| `D1` | Welcome banner, dismissal stored | 8 | `features/dashboard/`, `services/settings.py` | banner unit, `test_settings`, `start.spec` |
| `D2` | Four headline figures | 8 | `services/dashboard.py` | `test_dashboard`, `dashboard.spec` |
| `D3` | Won by month, bars and line, 12 months | 8 | `services/dashboard.py`, dashboard charts | `test_dashboard`, mapping unit, `dashboard.spec` |
| `D4` | Funnel from stage history | 8 | `services/dashboard.py` | `test_dashboard`, `test_stage_history`, `dashboard.spec` |
| `D5` | Pipeline by stage | 8 | `services/dashboard.py` | `test_dashboard`, mapping unit |
| `D6` | Follow-ups list, overdue red, mark done with undo | 8 | `services/activities.py`, dashboard | `test_follow_ups`, follow-ups unit, `dashboard.spec` |
| `D7` | Recent activity | 8 | `services/dashboard.py` | `test_dashboard`, `dashboard.spec` |
| `D8` | Charts follow the dataviz skill, empty states | 8 | dashboard charts | manual brand review, `dashboard.spec` (charts render) |
| `P1` | Four columns with counts and totals, board totals strip | 7 | `services/pipeline.py`, board | `test_pipeline`, board unit, `pipeline.spec` |
| `P2` | Card contents, click opens, drag threshold | 7 | `features/pipeline/` | `pipeline.spec` |
| `P3` | Drag between and within columns, optimistic with rollback | 7 | board, `services/pipeline.py` | `test_pipeline`, board unit, `pipeline.spec` |
| `P4` | Won and Lost drop zones with undo | 7 | board | `test_pipeline`, `pipeline.spec` |
| `P5` | Add deal into a column at that stage | 7 | board, deal form | `pipeline.spec` |
| `P6` | Empty column message | 7 | board | `empty-states.spec` |
| `P7` | Keyboard drag | 7 | board (dnd-kit sensor) | `pipeline.spec`, `accessibility.spec` |
| `P8` | Won or Lost uses the same move call | 7 | `services/pipeline.py` | `test_pipeline` |
| `O1` | Organization page: notes, contacts, deals, timeline | 3, 4, 5, 6 | `features/organizations/` | `organizations.spec`, `contacts.spec`, `deals.spec` |
| `C1` | Contact page: header, deals, timeline | 4, 5, 6 | `features/contacts/` | `contacts.spec` |
| `DP1` | Deal page: header, stage stepper, timeline | 5, 6 | `features/deals/` | `deals.spec` |
| `TL1` | Inline log form, three clicks or fewer, immediate entry | 6 | `features/activities/` | timeline unit, `activities.spec`, manual timing |
| `TL2` | Newest first; quiet system entries; follow-up chip states | 6 | `features/activities/`, `services/activities.py` | `test_activities`, timeline unit, `activities.spec` |
| `TL3` | Edit inline, delete with confirm, mark done from the chip | 6 | `features/activities/` | `test_activities`, `activities.spec` |
| `TL4` | Empty timeline with focused form | 6 | `features/activities/` | timeline unit, `empty-states.spec` |
| `Q1` | Quick-add from any screen | 9 | `features/quickadd/` | `quickadd.spec` |
| `GS1` | Global search palette | 9 | `features/search/`, `services/search.py` | `test_search`, palette unit, `search.spec` |
| `A1` | Health endpoint | 1 | `main.py` | `test_health`, `smoke.spec` |
| `A2` | List endpoints with search, sort, paging, filters | 3, 4, 5 | `routers/`, `services/listing.py` | `test_listing`, `test_organizations`, `test_contacts`, `test_deals` |
| `A3` | Create | 3, 4, 5 | `routers/`, `services/` | `test_organizations`, `test_contacts`, `test_deals` |
| `A4` | Read one with linked counts | 3, 4, 5 | `routers/`, `services/` | `test_organizations`, `test_contacts`, `test_deals` |
| `A5` | Update, including the stage rule | 3, 4, 5 | `routers/`, `services/deals.py` (`change_stage()`) | `test_organizations`, `test_contacts`, `test_deals` |
| `A6` | Archive with cascade | 3 | `services/archive.py` | `test_archive`, `test_transactions` |
| `A7` | Archive preview | 3 | `services/archive.py` | `test_archive` |
| `A8` | Timeline endpoints | 6 | `routers/activities.py` | `test_activities` |
| `A9` | Create activity | 6 | `routers/activities.py` | `test_activities` |
| `A10` | Edit, done, archive activity | 6 | `routers/activities.py` | `test_activities` |
| `A11` | Follow-ups endpoint | 6 | `routers/follow_ups.py` | `test_follow_ups` |
| `A12` | Pipeline endpoint | 7 | `routers/pipeline.py` | `test_pipeline` |
| `A13` | Move endpoint | 7 | `services/pipeline.py`, `services/deals.py` (`change_stage()`) | `test_pipeline`, `test_stage_history`, `pipeline.spec` |
| `A14` | Dashboard endpoint | 8 | `routers/dashboard.py` | `test_dashboard` |
| `A15` | Search endpoint | 9 | `routers/search.py` | `test_search` |
| `A16` | Settings endpoints | 8 | `routers/settings.py` | `test_settings` |
| `A17` | Error shape: 422, 409 with `existing_id`, 404 | 2 | `errors.py`, `main.py` | `test_organizations`, `test_contacts`, error mapping unit |
| `A18` | `before_id` ordering, gap renumbering | 7 | `services/pipeline.py` | `test_pipeline` |
| `A19` | Contact must belong to the deal's organization | 5 | `services/deals.py` | `test_deals` |
| `DB1` | Standard columns on every table | 2 | `db/tables.py`, `migrations/` | `test_schema`, `test_migrations` |
| `DB2` | Settings table | 2 | `db/tables.py`, `migrations/` | `test_schema`, `test_migrations`, `test_settings` |
| `DB3` | Stage history table, written on every change | 2, 5 | `db/tables.py`, `services/deals.py` (`change_stage()`) | `test_stage_history`, `test_seed` |
| `DB4` | Indexes | 2 | `db/tables.py`, `migrations/` | `test_schema`, `test_migrations`, `test_performance` |
| `SD1` | Default sample data | 2 | `sample_data.py` | `test_seed`, `start.spec` |
| `SD2` | `--large` data set | 2 | `sample_data.py` | `test_seed`, `test_performance`, `performance.spec` |
| `RS1` | Reset: prompt, backup, `--yes` | 2 | `seed.py` | `test_reset` |
| `QB1` | Under 100 ms for lists and board drops | 10 | `services/listing.py`, indexes | `test_performance`, `performance.spec` |
| `QB2` | Interactions respond in under 100 ms, optimistic updates | 10 | `src/api/` hooks | `performance.spec`, board unit, manual |
| `QB3` | No console errors or warnings | 1 | `e2e/fixtures.ts` | the fixture, applied in every spec; manual |
| `QB4` | WCAG AA contrast | 1, 10 | `theme/` | brand token tests, `accessibility.spec` |
| `QB5` | Everything keyboard operable | 10 | all components | `accessibility.spec` |
| `DEC1` to `DEC8` | Open design decisions | 0 | none | recorded as resolved in the spec and `STATUS.md` |

**Gaps in automated proof.** These IDs rely on manual checking, so they are the ones most likely to slip: `R9` (tone), `SH2` (look of the content area), `SH3` (1100px width), `D8` (chart quality), `T10` (colours beyond contrast), `TL1` (the time taken to log), and the stage and sticky-header parts of `T8`. The manual walk in 4.4 covers them and each is listed in `scripts/trace-manual.json`; the final check in phase 10 shows a tick against each.

**Features not in the spec.** Items from the intent that the spec doesn't give an ID are listed so none are lost. The intent's "runs with one documented command on Mac, Linux and Windows", "no internet needed", and "persists after a restart" are covered by `scripts/dev.mjs`, the offline check in `start.spec` and `persistence.spec`, and have no spec ID. If you want them traceable, they need IDs in the spec.

### 4.6 Success criteria traceability

| Intent criterion | Where it is proved |
| --- | --- |
| 1 Start and land on the dashboard | `start.spec`, `smoke.spec`, manual clean start |
| 2 Add, search, sort, edit, delete, persistence, reset, validation, duplicates, speed | `test_organizations`, `test_contacts`, `test_deals`, `test_archive`, `test_reset`, `test_listing`, `test_performance`, the three table specs, `persistence.spec`, `performance.spec` |
| 3 Status filter, linked records | `test_contacts`, `contacts.spec` |
| 4 Pipeline behaviour | `test_pipeline`, board cache tests, `pipeline.spec` |
| 5 Timeline and follow-ups | `test_activities`, `test_follow_ups`, `test_stage_history`, `activities.spec` |
| 6 Dashboard figures | `test_dashboard`, `dashboard.spec` |
| 7 Sharp, on brand, three charts | Manual brand review, `dashboard.spec` chart checks, brand token tests |
| 8 Multi-user ready | `test_schema`, `test_archive` |
| 9 Fast logging, flow, search, shortcuts, empty states, readable code | `activities.spec`, `quickadd.spec`, `search.spec`, `empty-states.spec`, `test_layering`, manual timing and code read |
| 10 End to end in a real browser | Section 4.4 |
