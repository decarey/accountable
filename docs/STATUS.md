# Status

**Phases 0 to 2 of 10 are done.** The app starts, shows the shell with five empty sections, and has a database full of sample data behind it. There are no data screens or API endpoints yet (they start in phase 3). The build follows `docs/PLAN.md` section 2 in order, with `docs/spec.md` frozen as committed in `ec69874`. Calls where the spec is silent are in `docs/DECISIONS.md`.

## How to run it

You need Node 24 or later, `uv` and Google Chrome. Python 3.12 is fetched by `uv` the first time.

```
npm install        # once
npm run dev        # backend on http://127.0.0.1:8000, app on http://127.0.0.1:5173
npm test           # static checks, then pytest, Vitest and Playwright; nothing else needs to be running
npm run seed       # reset the database to the sample data: shows what it will delete, asks, backs up, resets
npm run seed -- --yes     # same without the question
npm run seed -- --large   # also adds about 5,000 organizations, contacts and deals
npm run types      # regenerate frontend/src/api/schema.d.ts after changing the API
npm run trace      # which spec IDs have a test (add --strict at the end of the build)
```

The database is `data/accountable.db` (set `DATABASE_URL` to use another). A new database is migrated and filled with the sample data the first time the backend starts; an existing one is never reseeded, so your changes survive a restart. Reset backups sit beside it as `accountable.db.backup-YYYYMMDD-HHMMSS`. Tests use their own ports (8100 and 5174) and their own database file, so a test run can happen while `npm run dev` is up and never touches your data. Only Mac was tried; Windows and Linux are untested.

## Done

- Phase 0: decisions resolved in `docs/DECISIONS.md` (DEC1 to DEC8, 43 readings of the spec, 6 conflicts, 9 suggested spec changes).
- Phase 1: skeleton. Spec IDs delivered: `A1`, `SH1`, `SH2`, `SH4`, `QB3`, `QB4` (tokens).
  - Backend: FastAPI with `GET /api/health`, settings from `DATABASE_URL`, ruff and pyright configured.
  - Frontend: Vite, React 19, strict TypeScript, Tailwind 4 with the brand tokens in `src/theme/theme.css`, fonts bundled locally, route builders in `src/lib/routes.ts`, the shell (sidebar with Quick add and Search, serif page titles, white panels), five placeholder sections, a not-found page.
  - Checks: ESLint (with the feature-boundary rule), Prettier, `tsc` for the frontend and `e2e`, ruff, pyright, a stale-types check and the spec trace check, all under `npm test`.
  - Tests: 1 pytest, 35 Vitest (routes, shell, brand contrast), 6 Playwright (health through the proxy, shell, fonts, navigation, not-found, a console and network guard on every route).
  - The Playwright fixture fails any test on a console error or warning, an uncaught page error, or a request that leaves this computer. Shown to fail on planted errors, then removed.
  - The boundary rule was shown to fail on three planted violations (a feature reaching into another feature's files, a shared component importing a feature, `lib` importing a component), then removed. The plugin needs an import resolver to see through extensionless imports, otherwise it passes silently, so `checkUnknownLocals` is on.

- Phase 2: data layer, sample data and reset. Spec IDs delivered: `R3`, `R7`, `A17`, `DB1` to `DB4`, `SD1`, `SD2`, `RS1`.
  - `db/`: engine from `DATABASE_URL` (SQLite foreign keys on), one transaction per request that commits before the response is sent and rolls back on any error, all seven tables with the standard columns, check constraints and indexes, the `active()` archive filter and the owner and timestamp helpers.
  - Alembic: one migration creates the schema, the two case-insensitive duplicate-rule indexes (added by hand, because autogenerate can't see them) and the default user. A test builds a database from the migration and checks it has no drift from the table definitions.
  - `context.py` (user and today), `errors.py` (`NotFound`, `Duplicate`, `Invalid`) and the one error shape in `main.py`.
  - Sample data: 25 organizations over 8 industries, 60 contacts, 45 deals (27 open, 12 won, 6 lost), 120 logged activities plus the automatic stage-move entries, stage history for every deal, 6 follow-ups due this week and 4 overdue. Dated from today and the same every time.
  - `npm run seed`: shows counts and the path, asks, saves a timestamped backup, drops everything, migrates, seeds. `--yes` and `--large` work.
  - Tests added: 50 pytest (schema, migrations, context, seed, reset, error shape, transactions). The Playwright run now resets its own database (`data/e2e.db`) before starting the backend. Checked by hash that a full `npm test` leaves `data/accountable.db` unchanged.
  - Tried by hand: first start with no `data/` folder creates and seeds the database; adding a record, stopping and starting again keeps it (26 organizations after restart, no reseed); `npm run seed` with `y` backs up and resets.

## Seen in a real browser (phase 1)

Chrome, at 1440 by 900 and at the 1100px minimum: Instrument Sans body, Instrument Serif page title, Sea Green current section, Midnight Quick add button, rounded white panels with no outlines, page background `#F0F4F5`, nothing in the console. The not-found page and the record placeholders open.

## Toolchain notes

- Node 26, npm 11, uv 0.13, Python 3.12 (pinned in `.python-version`), Chrome installed at `/Applications`.
- TypeScript 5.9 (see `AMB-38`), React 19, Vite 8, Vitest 5, ESLint 10, Tailwind 4, Playwright 1.65.
- Small brand departure, see `AMB-39`: Cerulean and Raspberry fail contrast with white text at small sizes, so chips and small coloured text use darker shades.
- The shell's Quick add and Search buttons do nothing until phase 9. Section pages say they are not built yet.

## Blocked

Nothing.

## Later

Ideas outside the spec go in `docs/DECISIONS.md` under "Spec gaps and suggested changes".

## Next

Phase 3: organizations end to end. The list endpoint with search, sort and paging, create, edit and archive with the cascade preview, the shared table, dialogs and toasts, and the organization page. It is the pattern contacts and deals copy.
