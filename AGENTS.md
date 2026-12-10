# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It is the short summary of the whole product as it stands today: the problem it solves, who uses it and how a request travels, with an index of the product's areas. The detail is in one file per area in `docs/specs/` (`deals.md`, `pipeline.md`, `api.md`, ...), with every requirement given an ID (`R4`, `A13`, ...). Together they are the authority on behaviour. After the summary, read only the area files the current change touches: the index says which file holds each area and each group of IDs.

- `docs/spec.md`: the product today in summary, with the index of the areas
- `docs/specs/<area>.md`: one file per area, holding the detail and every requirement with an ID
- `docs/changes/<branch name>/`: one folder per change, named after its branch, holding
  - `intent.md`: what the change is for and why
  - `plan.md`: the files that change, the order of work, the risks and the proof
- `docs/STANDARDS.md`: how code in this repo must be written. Follow it in every change. It is the person's own file: don't edit it, suggest changes instead
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far, and how to run the app
- `docs/review.md`: the review policy every change is checked against
- `docs/IMPROVE.md`: follow it at Deploy, after the review fixes and before the merge

Read only the current change's folder: the one named after the current branch (`git branch --show-current`). The other folders are history, already folded into the spec; don't read them or work from them. A new change starts by creating its folder with `intent.md`, then updates the spec with its behaviour, then writes `plan.md`.

Keep the spec up to date in the same change that changes the behaviour: every area file the change affects, `docs/spec.md` too when the summary or the index no longer holds (a new area, a new group of IDs, a change to what the product is), and a new area file, added to the index, when a change brings a new area.

Update `docs/STATUS.md` when you finish a piece of work

## Checks

Run `npm run check` before you call a piece of work done, and don't call it done until it passes. It runs gitleaks over the history and the working files, then `npm test`: Prettier, ESLint (TypeScript, React Hooks and accessibility rules), ruff format and ruff check, a complexity limit of 15 per function, `tsc` and ty (and pyright), the stale-types and spec-trace checks, then pytest and Vitest with at least 80% coverage, then Playwright. `npm run check:quick` is the same without Playwright, for quick loops. `npm run format` fixes the formatting.

Hooks run some of this for you. A git pre-commit hook (`lefthook.yml`, installed by `npm install`) formats the staged files, then runs lint, the type checks and gitleaks; it skips the tests. In Claude Code (`.claude/settings.json`), `scripts/hooks/stop-check.mjs` runs `npm run check:quick` when a turn ends and sends a failure back once, and `scripts/hooks/protect-env.mjs` refuses any change to `.env`, including any shell command that names it. Don't bypass them (`--no-verify`, or editing a hook to get past it).

Fix what a check finds; never loosen a rule, raise a limit, lower the coverage or skip a test to get past it. If a rule doesn't suit this project, ask the person first.

## How the code is laid out

This layout was first set by the MVP's plan, and all of the MVP is built; correct this section as soon as the real code differs from it. So far the differences are: `backend/app/deps.py` holds the `Db` and `Ctx` aliases and `backend/app/routers/` holds one thin file per resource, `frontend/src/components/` also has `useTableParams.ts` (URL and local table state), `SegmentedFilter.tsx`, `Toast.tsx` and `form/` (fields and `SearchSelect`), `frontend/src/api/lookups.ts` feeds the searchable selects, `frontend/src/test/render.tsx` holds the test providers (`renderWithProviders`, `stubApi`), `e2e/organizations.spec.ts` is the pattern for a resource's browser tests, `backend/app/db/` also has `bootstrap.py` (migrate, first-start seeding, default user), `backend/alembic.ini` and `backend/migrations/` are in place, `e2e/reset-test-db.mjs` gives the Playwright run its own database, `scripts/` also holds `run-steps.mjs`, `summarize-tests.mjs` (the report written by `npm test` into `test-reports/`) and `trace-manual.json`, `frontend/src/theme/theme.css` holds the brand tokens (Tailwind 4 has no config file), `frontend/src/test/setup.ts` is the Vitest setup, and `e2e/playwright.config.ts` and `e2e/fixtures.ts` are in place. `backend/app/services/activities.py` and `routers/activities.py` hold the timeline and follow-up rules, `frontend/src/features/activities/` holds the timeline panel and the log form (record pages import `TimelinePanel` from its `index.ts`), `services/pipeline.py` and `routers/pipeline.py` build the board and take the move (the move itself is `move_deal()` in `services/deals.py`), `frontend/src/features/pipeline/` holds the board, `services/dashboard.py`, `services/settings.py` and their routers feed the dashboard, `frontend/src/features/dashboard/` holds its panels and charts, `services/search.py` and `routers/search.py` serve the palette, `frontend/src/features/search/` is the search box in the top bar (`SearchBox`, input id `global-search`), `QuickAddDialog` lives in `features/activities/`, `lib/shortcuts.ts` has the key rules and `focusSearch`, and `AppShell` takes `search`, `account` and an `overlays` function from `App.tsx`, `e2e/accessibility.spec.ts` and `e2e/performance.spec.ts` hold the Tab, axe and speed checks, `e2e/support/records.ts` holds helpers that make and clean up records, and `OrganizationPage` and `ContactPage` take a `renderPanels` function that `App.tsx` supplies for contacts and deals panels, so those features never import each other. `backend/app/services/validation.py` holds the text and date rules every service shares (`tidy`, `date_problem`), `backend/app/db/text.py` holds `fold` and `sort_key` (case and accent rules for search, duplicates and sorting), `frontend/src/components/ErrorBoundary.tsx` catches a screen that fails, `frontend/src/lib/limits.ts` and `lib/links.ts` hold the search limits and the safe website link, and `docs/reviews/` holds the written review rounds. `services/validation.py` also has `apply_rules`, `name_rule` and `keep`: each resource's `_clean` is a table of one rule per field. `features/pipeline/drag.ts` holds what a drag on the board means (pure functions, unit tested), `components/form/FormFooter.tsx` is the Cancel and Save pair under every record dialog, `backend/app/sample_data.py` builds the seed in a `_SampleData` class, one method per kind of record, and `scripts/check.mjs` and `scripts/gitleaks.mjs` run `npm run check`. `frontend/src/lib/theme.ts` holds light and dark mode (`useTheme`, used by `AppShell`), `frontend/index.html` applies the remembered mode before the first paint, `theme.css` ends with the dark values of the role tokens, and `e2e/theme.spec.ts` tests the toggle. `.claude/agents/` holds two project subagents, both on Sonnet: `reviewer` reviews a branch or commit against `docs/review.md` and changes nothing (its Bash goes through `scripts/hooks/read-only-bash.mjs`, which lets only reading commands through), and `ui-check` looks at the running app with the Playwright MCP server and saves its screenshots in the git-ignored `.playwright-mcp/` (`scripts/hooks/screenshots-in-folder.mjs` refuses any other place). Sign-in: `backend/app/auth.py` checks tokens (Supabase's through its public keys, or the local ones `npm run dev` and the tests use), `deps.py` turns a token into the request's person (`get_context`) and the `signed_in` router in `main.py` refuses every route without one, `services/users.py` adds people on their first request and holds the made-up teammates, `who` joins and initials, and `routers/auth.py` serves `/api/auth/config`, `/api/auth/local` and `/api/me`. `main.py` also serves the built frontend (`npm start`, Render) from its 404 handler, with the page's content policy, and `HostCheck` lets `/api/health` through for Render. `frontend/src/features/auth/` holds `AuthGate` (wraps the app in `main.tsx`), the sign-in screen and the two session kinds (`session.ts`), and `useSignedIn` gives the shell who is signed in. `api/client.ts` takes a `TokenSource` from the gate. `components/AddedBy.tsx` is the "Added by" line on record pages, `components/TopBar.tsx` and `components/UserMenu.tsx` are the bar above the content and its menu, and `frontend/public/theme-boot.js` applies the theme before the first paint (no inline script). `scripts/start.mjs` is `npm start`, `render.yaml` the Render Blueprint, `.env.example` the three settings, and `scripts/check-test-speed.mjs` fails `npm test` on a unit test over a second. In `e2e/`, `fixtures.ts` signs every test in as Sam (`signedInAs`, null to start signed out) and `support/session.ts` signs in through the screen. The sections below the layout are unchanged.

```
backend/app/
  main.py           app and router wiring; the only place domain errors become HTTP responses
  config.py         settings from the environment (DATABASE_URL, ALLOWED_HOSTS)
  context.py        request context: user id and today's date
  errors.py         domain errors: NotFound, Duplicate, Invalid
  db/               engine.py (connection, transaction), tables.py, scope.py (archive filter, stamping)
  schemas/          one Pydantic file per resource
  services/         business rules, one file per resource, plus listing, archive, dashboard, search
  routers/          one thin file per resource
  seed.py, sample_data.py
backend/migrations/ Alembic
backend/tests/      pytest, with conftest.py and factories.py
frontend/src/
  api/              client, error mapping, generated schema.d.ts, invalidation.ts
  components/       shared UI (DataTable, dialogs, chips, form pieces)
  features/<name>/  api.ts (hooks), keys.ts, screens, index.ts
  lib/              routes, money, dates, shortcuts
  theme/            brand tokens
e2e/                Playwright, with support/ helpers
```

### Which way things may depend

- Backend: `routers` call `services`, `services` call `db`. `schemas` are shared by routers and services. A service may call another service, never in a cycle.
- Frontend: `features` use `components`, `lib` and `api`. A feature uses another feature only through that feature's `index.ts`.
- Services never import FastAPI. Routers contain no business rules. `test_layering` and the ESLint boundary rule enforce this.

### Where does a change go?

| Change | Goes in |
| --- | --- |
| A business rule (stage probability, late, duplicates) | `services/<resource>.py`, one owner per rule |
| A new field or table | `db/tables.py` plus an Alembic migration, then `schemas/`, then `npm run types` |
| An HTTP route | `routers/<resource>.py`, thin: validate, call one service function, return |
| Stage changes | `change_stage()` in `services/deals.py`, and nowhere else |
| Which linked records an archive also archives | the archive registry in `services/archive.py` |
| A screen or its data hooks | `frontend/src/features/<name>/` |
| UI used by more than one feature | `frontend/src/components/` |
| Cache refresh across features | `frontend/src/api/invalidation.ts` |
| A link to a page | a builder in `frontend/src/lib/routes.ts` |

### Adding a resource (for example products)

1. Write its requirements with new IDs in a new area file, `docs/specs/<name>.md`, and add it to the index in `docs/spec.md`.
2. Add the table to `db/tables.py` with the standard columns (`id`, `created_at`, `updated_at`, `owner_id`, `archived_at`), then `alembic revision --autogenerate`.
3. Add `schemas/<name>.py`.
4. Add `services/<name>.py`: take the request context and a connection, raise domain errors, use `active()` on every read, stamp owner and timestamps with the helpers. Register its children in the archive registry if it owns any.
5. Add `routers/<name>.py` and include it in `main.py`.
6. Run `npm run types` to regenerate the frontend types.
7. Add `frontend/src/features/<name>/` (`api.ts`, `keys.ts`, screens, `index.ts`), the route in `lib/routes.ts`, and any cross-feature refreshes in `api/invalidation.ts`.
8. Write the tests with the spec IDs they cover (see below), then update the matrix in the current change's `plan.md` and `docs/STATUS.md`.

Copy an existing resource rather than inventing a new shape. Do not add a generic CRUD base class, a repository layer or an event bus; extract shared code only when a third copy shows what is common.

### Conventions

- Money is integer cents everywhere except where it is shown. The wire format is snake_case.
- Every write goes through a service, so an audit trail has one place to hook in. Services never commit; the request's transaction does.
- A behaviour change is made in the spec first, in the area file that holds its ID and keeping that ID, then in code and tests.
- Tests name the spec IDs they prove: a `@pytest.mark.spec("R4")` marker in pytest, `[R4]` at the start of a Vitest or Playwright test title (several groups, such as `[R4] [R5]`, all count). Never start a title with `${...}`: the check can't read it, and fails. `scripts/check-trace.mjs` checks them against the IDs in `docs/spec.md` and `docs/specs/`.
- Static checks (ESLint, Prettier, `tsc`, ruff, pyright, ty, stale generated types) run under `npm test`, and `npm run check` adds gitleaks (see Checks above).
