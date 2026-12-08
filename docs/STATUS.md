# Status

**Phases 0 to 9 of 10 are done.** Organizations, contacts and deals work end to end: list, search, sort, paging, add, edit, archive and a detail page, on top of the shell and the sample data. A deal's stage changes in one click. Contact, deal and organization pages have a timeline, and contacts and deals have the inline log form with follow-ups. The pipeline board drags between and within columns and onto Won and Lost. The dashboard shows the figures, charts, follow-ups and recent activity. The build follows `docs/PLAN.md` section 2 in order, with `docs/spec.md` frozen as committed in `ec69874`. Calls where the spec is silent are in `docs/DECISIONS.md`.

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

- Phase 3: organizations end to end. Spec IDs delivered: `R1`, `R2`, `R8`, `T1` to `T8`, `TC1`, `F-GEN1`, `F-GEN2`, `F-ORG1` to `F-ORG4`, `A2` to `A7`, `O1`, `KB3`, `KB4`.
  - Backend: `/api/organizations` (list with search, sort and paging; create; read; patch; archive preview; archive; industries). Rules in `services/organizations.py`; the shared list helper in `services/listing.py`; the cascade is the registry in `services/archive.py`, with a test that fails if a new table with `archived_at` is left out of it. `deps.py` moved to `app/deps.py` so routers and services share one layer map.
  - Frontend: `DataTable` (TanStack Table 8: search in the URL after 250 ms, sort cycle, 25 per page with range, clickable and arrow-key rows, sticky header, skeletons, empty and error states), `Dialog`, `ConfirmArchiveDialog`, `Toast`, `Chip`, form fields, and `api/` (client, error mapping, one invalidation map). `features/organizations/` holds the list, the form dialog (react-hook-form and zod) and the detail page.
  - Tests added: 65 pytest (listing, organizations, archive and cascade, layering, transaction rollback), 61 Vitest (money, dates, formats, error mapping, invalidation, the table and the form), 18 Playwright (the whole flow in Chrome, with the console guard on). Each opens a real browser and archives what it creates, so the sample data stays as it was.
  - Seen in Chrome at 1440 by 900: the list, the archive dialog with the cascade counts, and the organization page. Screenshots are written to `test-results/screens/` by the Playwright run.
  - Extra endpoint and other readings: `AMB-44` to `AMB-48`.

- Phase 4: contacts. Spec IDs delivered: `TC2`, `F-CON1` to `F-CON6`, `C1`, `T10` (status chips); `A2` to `A7`, `F-GEN2` and `O1` extended to contacts.
  - Backend: `/api/contacts` with search over name, email, phone, job title and organization name, the status filter, sorting on every column, the email rule (shape, case-insensitive duplicate among active contacts, empty never conflicts), phone and status rules, and the organization check. The archive cascade already covered a contact's activities.
  - Frontend: `features/contacts/` (list with the status filter, form dialog, archive dialog, contact page, status chips, and `ContactsPanel` for the organization page). New shared pieces: `SearchSelect` (a combobox that searches the server), `SegmentedFilter`, a compact table mode, and a local-state table hook so two tables on one page do not share the URL. `api/lookups.ts` feeds selects without one feature importing another.
  - Tests added: 37 pytest, 19 Vitest, 14 Playwright, covering every ID above. `[T10]` stage chips arrive with deals in phase 5.
  - Seen in Chrome at 1440 by 900: the contacts list (all columns fit, long organization names wrap, emails are cut with the full address on hover), the contact page and the organization page with its contacts panel. Screenshots go to `test-results/screens/`.
  - Extra reading: `AMB-49` (an `organization_id` filter on the contacts list).
- Phase 5: deals and the stage rule. Spec IDs delivered: `R4`, `R5`, `R6`, `TC3`, `T9`, `T10` (stage chips), `F-DEAL1` to `F-DEAL7`, `DP1`, `A19`; `A2` to `A7`, `F-GEN2`, `O1` and `C1` extended to deals.
  - Backend: `/api/deals` with search, the stage and late filters, sorting on every column, and `change_stage()` in `services/deals.py` as the only place a stage is written (probability, position, history row, timeline entry). Expected revenue and `is_late` are worked out by the API. A deal's contact must belong to its organization.
  - Frontend: `features/deals/` (list with stage filter and a "Late only" chip for `?late=true`, form dialog with probability prefill, an organization "Add new" row and a contact limited to the chosen organization, archive dialog, stage stepper and Won and Lost buttons on the deal page, `DealsPanel` for organization and contact pages).
  - Tests added: 57 pytest, 28 Vitest, 16 Playwright covering every ID above.
  - Seen in Chrome at 1440 by 900: the deals list, the deal page with its stepper and Late marker, and the deals panel on an organization page. Screenshots go to `test-results/screens/`.
  - Extra readings: `AMB-50` to `AMB-52`.
- Phase 6: activities, timeline and follow-ups. Spec IDs delivered: `F-ACT1` to `F-ACT4`, `TL1` to `TL4`, `A8` to `A11`.
  - Backend: `services/activities.py` (timelines for a contact, a deal and an organization, create, edit, mark done, archive, open follow-ups with `overdue` and `days_overdue`; the stage-change entry is still written here, by `change_stage()` only). System entries cannot be edited or deleted.
  - Frontend: `features/activities/` with `TimelinePanel` (used on the contact, deal and organization pages), `LogForm` (type toggle that remembers the last type, a focused text box, follow-up presets that clear on a second click, a date picker, an editable time, Log and Ctrl or Cmd+Enter; the entry shows before the server answers and comes off again if the save fails), inline edit, a small delete confirm, and the follow-up chip (open, overdue in Raspberry, done with a tick) that marks it done. `ActivityFields` is shared so Quick add can reuse it.
  - Timing: with the type already set, a call with a follow-up is one typed line and two clicks (a preset, then Log), or the keyboard alone with Ctrl or Cmd+Enter.
  - Tests added: 22 pytest, 21 Vitest, 14 Playwright covering every ID above.
  - Seen in Chrome at 1440 by 900: the empty timeline, a contact timeline with open, overdue and done chips, a deal timeline with stage moves, and the organization activity list. Screenshots go to `test-results/screens/`.
  - Extra readings: `AMB-53` to `AMB-56`.
- Phase 7: pipeline. Spec IDs delivered: `P1` to `P8`, `A12`, `A13`, `A18`.
  - Backend: `GET /pipeline` (four open columns in position order with column and board totals) and `POST /deals/{id}/move`. `move_deal()` in `services/deals.py` sends a new stage through `change_stage()` and then places the card: before `before_id`, or last. Positions are 1,000 apart, a card dropped between two takes the midpoint, and a column is renumbered only when the gap is used up. `services/pipeline.py` builds the board.
  - Frontend: `features/pipeline/` (dnd-kit). Cards drag between and within columns with a drop position shown, the figures change at once and roll back with a toast if the save fails, Won and Lost zones appear while a card is held (Undo for 8 seconds), Add deal at the foot of each column fixes the stage, empty columns say so, late cards are marked. Space picks a card up, the arrow keys move it, Space drops it, Enter opens the deal, and a screen reader is told where the card is.
  - Tests added: 16 pytest, 18 Vitest, 15 Playwright (real pointer drags and keyboard drags, run three times in a row without a failure).
  - Seen in Chrome: the board, a card held with the zones showing, an empty board, and the deals list after a drag. Screenshots go to `test-results/screens/`.
  - Extra readings: `AMB-57` to `AMB-60`. New library: `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` (named in PLAN section 1.6).
- Phase 8: dashboard. Spec IDs delivered: `D1` to `D8`, `A14`, `A16`.
  - Backend: `GET /dashboard` (figures, 12 months won, funnel, stage totals, first 10 follow-ups with the total, 10 recent entries) in `services/dashboard.py`, which reuses the board totals, `activities` and `deals` instead of recomputing them. `GET` and `PATCH /settings` for `welcome_dismissed`.
  - Frontend: `features/dashboard/`. Recharts for Won by month (bars and a line) and Pipeline by stage (stacked bars, expected revenue labelled), a plain funnel, follow-ups you can tick off with Undo and expand with See all, recent activity, the welcome banner, skeletons, an error with a retry, and an empty state for each panel. Every chart has a table of its numbers for screen readers.
  - Tests added: 10 pytest (the sample-data figures are checked against values worked out from the raw rows), 17 Vitest, 13 Playwright.
  - Seen in Chrome: the full dashboard, dismissed, and with no data. Screenshots go to `test-results/screens/`.
  - Extra readings: `AMB-61` to `AMB-66`. New library: Recharts (PLAN 1.6).
- Phase 9: quick-add, search and shortcuts. Spec IDs delivered: `Q1`, `GS1`, `A15`, `KB1`, `KB2`, `KB6`.
  - Backend: `GET /search?q=` in `services/search.py`, which asks the organization, contact and deal lists for five each, so a record is found by the same fields as in its table.
  - Frontend: `features/search/` is the cmdk palette (150 ms pause, grouped, key detail, recent records when empty, "Nothing found for 'xyz'."). `QuickAddDialog` in `features/activities/` picks a contact or deal then shows the inline form's fields. `lib/shortcuts.ts` holds the key rules: `/` and Cmd or Ctrl+K search, `Q` quick add, ignored while typing or with a dialog open.
  - Tests added: 7 pytest, 28 Vitest, 11 Playwright.
  - Seen in Chrome: the palette with all three kinds, the Quick add pick and entry steps.
  - Extra readings: `AMB-67` to `AMB-72`. New library: cmdk (PLAN 1.6).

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

Phase 10: polish and verification.
