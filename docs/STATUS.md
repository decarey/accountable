# Status

**MVP complete. All 10 phases are done.** Accountable is a small sales CRM that runs on one computer: a dashboard with charts, a pipeline board, deals, contacts and organizations with search, sort, paging and archive, a timeline and follow-ups on every record, Quick add, global search and keyboard shortcuts. The build followed section 2 of its plan (`docs/changes/mvp/plan.md`) in order, with the spec frozen as committed in `ec69874`. Calls where that spec was silent are in `docs/changes/mvp/DECISIONS.md`; they are now folded into `docs/spec.md`, which describes the product as it stands.

Proof: `npm run check` runs gitleaks, then `npm test`, which runs the static checks, 353 pytest, 311 Vitest and 126 Playwright tests in Chrome, and fails unless every one of the 124 spec IDs has a test or a manual entry (`scripts/check-trace.mjs --strict`). The manual checks are below.

## How to run it

You need Node 24 or later, `uv`, Google Chrome and gitleaks (`brew install gitleaks`). Python 3.12 is fetched by `uv` the first time.

```
npm install        # once
npm run dev        # backend on http://127.0.0.1:8000, app on http://127.0.0.1:5173
npm run check      # gitleaks, then npm test with 80% coverage; run before calling work done
npm run check:quick  # the same without Playwright
npm test           # static checks, then pytest, Vitest and Playwright; nothing else needs to be running
npm run format     # fix formatting (Prettier and ruff format)
npm run seed       # reset the database to the sample data: shows what it will delete, asks, backs up, resets
npm run seed -- --yes     # same without the question
npm run seed -- --large   # also adds about 5,000 organizations, contacts and deals
npm run types      # regenerate frontend/src/api/schema.d.ts after changing the API
npm run trace      # which spec IDs have a test (npm test runs it with --strict)
```

The database is `data/accountable.db` (set `DATABASE_URL` to use another). A new database is migrated and filled with the sample data the first time the backend starts; an existing one is never reseeded, so your changes survive a restart. Reset backups sit beside it as `accountable.db.backup-YYYYMMDD-HHMMSS`. Tests use their own ports (8100 and 5174) and their own database file, so a test run can happen while `npm run dev` is up and never touches your data. Only Mac was tried; Windows and Linux are untested.

## Done

- Phase 0: decisions resolved in `docs/changes/mvp/DECISIONS.md` (DEC1 to DEC8, 43 readings of the spec, 6 conflicts, 9 suggested spec changes).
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
- Phase 10: polish and verification. Spec IDs delivered: `QB1`, `QB2`, `QB5`, `SH3`, `KB5`, `R9` (by review), and the proof for every other ID.
  - Optimistic mark-done on timelines (`QB2` names it); the earlier chip waited for the server.
  - Fixed what axe and the Tab sweep found: the board's list was invalid for screen readers (the drag button sat on the `li`), links inside a sentence were told apart by colour alone, the funnel rows took focus without a ring, and the search list was too pale while it faded.
  - Tests added: `accessibility.spec.ts` (nothing wider than 1100px, axe with no serious problems on all eight kinds of screen and in the dialogs, the palette and Quick add, Tab reaches every control with a visible ring, a keyboard-only journey), `performance.spec.ts` (logging, ticking a follow-up and dropping a card all answer inside 100 ms with the server held for a second), `test_performance.py` (with about 5,000 of each record every list, the board, search and a drop answer in under 100 ms), `test_persistence.py` (a restart keeps changes and does not reload the sample data), two Vitest for optimistic mark-done.
  - Strict trace is now part of `npm test`. `R9` is the one manual entry besides `DEC1` to `DEC8` (`scripts/trace-manual.json`).
  - Extra readings: `AMB-73` to `AMB-77`.
- Review fixes after phase 10 (`docs/review.md`): numbers too large for the database no longer crash the API (`AMB-79`), a contact can't be moved away from deals it is the main contact on (`AMB-78`), and the API refuses requests that arrive under any host but this computer's own (`AMB-80`). Tests added: 20 pytest (`test_limits.py`, `test_security.py`, three in `test_contacts.py`), 2 Vitest, 1 Playwright. The review's smaller points were fixed too: a website can't carry a user name or password (`AMB-82`), an entry on a contact and a deal needs them in the same organization (`AMB-81`), and a timeline cut at 500 says so (`AMB-83`); 6 pytest and 2 Vitest tests. The note about `.mcp.json` was a misreading: it is listed in `.prettierignore`, not `.gitignore`, so there was no conflict.
- Two more review rounds (`docs/reviews/review-2.md`, `review-3.md`), each written before its fixes, with the decisions in `AMB-84` to `AMB-97`. Fixed: a long search or an extreme date no longer crashes the API, accented names are duplicates and sort and search by case like any other, simultaneous renames give a 409, the database and its backups are private to the account, the API docs page (which loaded a script from a public site) is off unless `API_DOCS=1`, every API answer (including an unexpected error) carries framing and sniffing headers, control characters and invisible-only names are refused, dates must be 1990 to 2100, an email can't carry link parameters, a screen that fails shows a message instead of a blank page, Quick add logs once per save, and a request body over 1 MB is refused. Tests added: about 44 pytest, 17 Vitest, 5 Playwright (`hardening.spec.ts`). **Not done:** the Python dependency audit (the permission check refused the tool), and the two unique indexes still fold only A to Z.
- Docs reorganized for future changes: `docs/spec.md` rewritten to describe the whole product as it stands (problem, users, priorities, constraints and every behaviour, including the readings from the MVP's decisions file), with the same 119 IDs. The MVP's intent, plan and decisions moved to `docs/changes/mvp/`. Each change now gets `docs/changes/<branch name>/` with its own `intent.md` and `plan.md`. No code changed.
- `npm run check` and `npm run check:quick` (Harness, Week 1 Day 4). `check` runs gitleaks over the history and every file git would commit (the git-ignored `.env` is never scanned), then `npm test`, which now also runs ty, the jsx-a11y recommended rules (the `-x` fork, which supports ESLint 10), a complexity limit of 15 (ESLint `complexity`, ruff `C901`), and pytest and Vitest with at least 80% coverage on every measure. `check:quick` leaves out Playwright. `npm run format` runs Prettier and ruff format. Agreed with the person: `jsx-a11y no-autofocus` is off, because the log box is focused on purpose (`TL1`, `TL4`); the two SearchSelect options keep their click handler with a disable comment, because the combobox input handles their keys. Fixed what the checks found without loosening a rule: the form keys (Ctrl or Cmd+Enter, Esc) moved from the `<form>` onto the fields, the funnel bands became buttons, the board card's role is explicit, and the functions over the limit were split (`_clean` in contacts and deals is now a table of per-field rules via `apply_rules`, the seed is a `_SampleData` class and gives byte-identical data, the board's drag rules moved to `features/pipeline/drag.ts` with 16 new Vitest tests, the dialogs share `FormFooter`, and the test summary script is in smaller pieces with identical output).
- Hooks. Git pre-commit through lefthook (`lefthook.yml`; `npm install` installs it with the `prepare` script): Prettier and ruff format on the staged files (fixes are re-staged), then ESLint and ruff check, `tsc`, pyright and ty, and gitleaks on the staged changes; no tests. Claude Code (`.claude/settings.json`): a Stop hook that runs `npm run check:quick` and blocks the stop once with the failure (`stop_hook_active` lets the second stop through), and a PreToolUse hook that refuses any edit to `.env` or `.env.*` (not `.env.example`) through Edit, Write, MultiEdit, NotebookEdit, or a Bash command that names one anywhere, even inside text. Tested by piping made-up tool calls into each script, by live tool calls the hook refused, and by `lefthook run pre-commit` with a badly formatted file (fixed and re-staged) and a fake token (refused).
- CI (`.github/workflows/ci.yml`): one job, `check`, on every push to any branch. It installs gitleaks 8.30.1 (checksum verified) and scans the whole history before anything else is installed, then sets up Node 24 and the latest uv (`astral-sh/setup-uv@v10.4.2`, which has no major tags), runs `npm ci` and `npm run check:quick`, and uploads `test-reports/` as `test-report` when it fails. No secrets. CI leaves out the Playwright tests (changed on branch `subagents`), so it no longer needs the runner's Google Chrome; `npm run check` locally, with Playwright, is still what calls work done. The API speed budgets (`QB1`, in `test_performance.py`) are pytest, so CI still runs them; the browser ones (`QB2`) run only locally.
- First CI run: `QB1` failed on GitHub's runner. With about 5,000 of each record, `/api/search?q=an` took 138 ms against the 100 ms budget (23 ms on the Mac). Made search faster without touching the budget, with results unchanged: global search no longer counts every match, since it shows no totals (`find_organizations`, `find_contacts` and `find_deals` share the table's query through `_list_query`, and `listing.fetch_rows` fetches a page without the count), and the sort key returns plain ASCII text as it is instead of decomposing it. Search is now 11 ms on the Mac. The board (14 ms here) is the closest to its budget on a slow machine.

## Subagents (branch `subagents`)

- Two Claude Code project subagents in `.claude/agents/`, both on Sonnet:
  - `reviewer`: reviews the current branch against `main` (or a given commit or range) with `docs/review.md`, one pass per pass in the policy, and reports Important findings, at most five nits, and what it checked. Tools: Read, Grep, Glob and Bash; a PreToolUse hook in its file, `scripts/hooks/read-only-bash.mjs`, lets a command through only if every part of it reads (git diff, log, show, status, grep, blame and similar; grep, rg, cat, head, tail, ls, find without `-exec` or `-delete`, `sed -n` with a line range, wc, sort, jq) and refuses redirection to files and command substitution. Tested by piping 10 reading and 12 writing commands into it: all reads passed, all writes refused.
  - `ui-check`: opens the running app (`npm run dev`) with the Playwright MCP server, screenshots each page into `.playwright-mcp/` (git-ignored), and checks it against the `brand` skill and `docs/spec.md`, reporting what is broken, off-brand, or in the console. It has the browser tools and read tools only, no edit tools. Playwright MCP saves a file without a name in `.playwright-mcp/`, but resolves an explicit `filename` against the project root, so a PreToolUse hook in its file, `scripts/hooks/screenshots-in-folder.mjs`, refuses any Playwright call whose `filename` is outside `.playwright-mcp/` (checked with 5 allowed and 6 refused names, including `../` and absolute paths).
- Claude Code loads new subagents when a session starts: restart it before using them. Agent-file hooks run only once the folder is trusted.

## Multi-user (branch `multi-user`)

Built, waiting for the hand checks and Deploy. See `docs/changes/multi-user/`: sign-in on Supabase, a search box in the top bar, a user menu, and a deploy to Render. Done so far:

- `intent.md`, with the person's decisions on search, names and the theme.
- The spec split by area, with no change to what it says: `docs/spec.md` is now the summary (the product, the big picture and the four kinds of record) with an index, and the detail is in 15 area files in `docs/specs/` (rules, shell, tables, forms, organizations, contacts, deals, activities, dashboard, pipeline, search, api, data, quality, decisions). Every line of the old spec is in one of them, apart from the intro, which now explains the split, and the same 124 IDs. `AGENTS.md` says to read the summary, then only the area files a change touches, and to keep them up to date in the same change. `docs/review.md` gained a pass that checks it. The `reviewer` and `ui-check` subagents read the area files. `scripts/check-trace.mjs` reads the IDs from the summary and every area file, and `trace-manual.json` points to `docs/specs/decisions.md` (agreed with the person: the only script changed).
- Design: the spec describes the product after this change. New area files `docs/specs/sign-in.md` (`AU1` to `AU8`) and `docs/specs/hosting.md` (`RUN1` to `RUN5`); changes to rules (`R2`, `R7`, new `R10`), shell (`SH5` retired, `SH6` rewritten, new `SH7` top bar and `SH8` user menu, `KB1`, `KB3`, `KB6`, `KB7`), search (`GS1` to `GS3`, the box replaces the palette), the record pages, timeline and dashboard (who added it, `D1` per person), API (`A17` sign-in and hosting, new `A20` to `A22`), data (users, `updated_by_id`, per-person settings, `DB5`, `DB6` row-level security, seed refuses Postgres), quality (`QB3`, new `QB6`) and decisions (`DEC9` rewritten, new `DEC10` to `DEC14`, with manual trace entries).
- Plan: `docs/changes/multi-user/plan.md`, in three phases (sign-in and the database, search, the user menu) and seven parts that share no file. It adds four dependencies, each with its case: `psycopg`, `pyjwt[crypto]`, `@supabase/supabase-js` and `@radix-ui/react-dropdown-menu`. The spec now says the made-up teammates are added to any local database that lacks them, not only a new one.
- Build, phase 1 (sign-in and the database):
  - Backend: migration 0002 adds who added and changed each record, each person's sign-in id and email, and settings per person. On Postgres it also turns on row-level security for every table, makes the duplicate indexes ignore accents, and moves the id sequences past the seeded ids. Every route except health and the sign-in ones needs a token. Supabase tokens are checked against the project's public keys. Local mode (`AUTH_MODE=local`, SQLite only) signs in the made-up teammates Sam Patel, Jo Chen and Alex Rivera with the password `accountable`. A person is added on their first request, and the app refuses to start with a setting missing. FastAPI serves the built frontend with a strict content policy, for `npm start` and Render (`render.yaml`).
  - Frontend: the sign-in screen and `AuthGate`. After signing in, the page that was asked for opens; a refused token ends the session with a note. Record pages show "Added by … · Last changed by …", timeline and Recent activity entries name who added them, and the welcome banner has its new text.
  - Tests: `test_auth`, `test_users`, `test_who`, `test_settings` and `test_hosting`, plus updated migration and seed tests; `Auth.test`, `session.test`, `client.test` and `AddedBy.test`; `auth.spec` and `who.spec`. The e2e fixture signs every test in as Sam. `scripts/check-test-speed.mjs` fails `npm test` on any unit test over a second (on CI it only reports them). `[F-DEAL5]` went from 850 ms to 74 ms by pasting instead of typing.
- Build, phase 2 (search): the search box in the top bar (`SearchBox`, `GS1` to `GS3`) replaces the palette. `/` and Cmd/Ctrl+K put the focus in it, and the sidebar lost its Search button. `fold` and `sort_key` have Postgres versions that give the same answers as SQLite (ICU lowering, accents set aside, code-point order).
- Build, phase 3 (the user menu): a Sea Green initials badge on the right of the top bar opens the person's name and email, Light, Dark or System, and Sign out. System is the default and follows the device live. `D` sets the opposite of what is showing. The theme script moved to `frontend/public/theme-boot.js`. The sidebar's Dark mode button is gone (`SH5` retired).
- Section 5 of `plan.md` lists where the build differed from the plan. There is one spec change: the badge's screen-reader name now ends with the initials ("Account menu, signed in as Sam Patel, SP"), as axe's label-in-name rule requires.
- Proof: `npm run check` passes. That covers gitleaks, the static checks, 473 pytest, 367 Vitest and 140 Playwright tests, every unit test under a second, and all 153 spec IDs with a test or a manual entry.
- Still to do by hand (the plan's Proof):
  - `ui-check` over every page in both modes, and on the sign-in screen.
  - `npm start` against Supabase (step 1.4), with the read-only Supabase MCP checks: row-level security, the users, the sequences, `alembic_version` at 0002, and the `fold` and `sort_key` names. Also check that the publishable key can't read a table.
  - `npm run check` with `.env` present and with it renamed away.
  - Then Deploy, and Render (`RUN3`).
- Independent review fixes (`docs/INDEPENDENT_REVIEW.md`, the eleven Important findings), each with a test that fails without the fix:
  1. Supabase's signing keys are no longer cached per key without a time limit, so a retired key stops working once the key set is fetched again (within the hour).
  2. When Supabase's keys can't be fetched, the API answers 503 `sign_in_unavailable` rather than 401, so nobody is signed out by an outage.
  3. Started the Render way, the app refuses a `DATABASE_URL` that isn't Postgres, before migrating.
  4. `/api/openapi.json` is served only with `API_DOCS=1`. `npm run types` reads `app.openapi()` directly.
  5. If `/api/me` fails, the gate shows "Couldn't reach Accountable." with Try again instead of a blank page.
  6. Organization and contact writes run in a savepoint, so the losing save of two at once gets its 409 with the winner's id on Postgres too. The test makes SQLite refuse statements after a failure, as Postgres does.
  7. Record reads carry `changed`, worked out on the server to the microsecond, and "Last changed by" uses it, so an edit in the same second as the add still shows.
  8. SQLite's sort key sets aside the same fixed set of accent marks as the Postgres expression, so both order names alike (Hebrew, Arabic and Devanagari marks now count on both).
  9. "Signing in" is no longer a faded disabled button: it keeps Sign in's colours (6.4:1) and uses `aria-disabled`.
  10. Each session keeps its records in its own query cache, which sign-out empties (queries and changes) and drops, so a move still under way can't write into the next session.
  11. Local sessions last a week and renew once half has gone (`A23`, `POST /api/auth/local/renew`). The signing secret is kept in `<database>.session.key`, owner-only and git-ignored, so a backend restart signs nobody out.
  - CI: the `QB1` timing limits in `test_performance.py` are only reported on CI (`CI=true`), as `check-test-speed.mjs` already does for `QB6`. The same commit had passed on `multi-user` and failed on `main` (and `a627285` before it), with drops between 106 and 270 ms on GitHub's machine against about 46 ms here. Agreed with the person. Locally the limits are still enforced.
  - Proof: `npm run check` passes: gitleaks, the static checks, 491 pytest, 372 Vitest and 142 Playwright tests, and all 154 spec IDs covered. Not yet seen against a real Postgres or Supabase: findings 2, 6 and 8 are proved by stand-ins (a fake key service, SQLite made to fail like Postgres, and the Python form of the Postgres rule).

## Dark mode (branch `dark-mode`)

Done, see `docs/changes/dark-mode/`. A **Dark mode** button under Search in the sidebar, and the `D` shortcut, switch the whole app. The choice is remembered in this browser, light is the default, and a reload never flashes the other mode (`SH5`, `SH6`, `KB7`, `T11`, `DEC9`).

- How: `theme.css` splits brand colours (fixed) from role tokens (`page`, `panel`, `ink`, `ink-soft`, `tint`, `line`, `strong`, the `-ink` text shades and two `-on-strong` shades). A `:root[data-theme='dark']` block gives the roles their dark values. `lib/theme.ts` sets the attribute and remembers it, and a small script in `index.html` applies it before the first paint. No new dependency.
- Tests: `theme/tokens.test.ts` checks every light value is unchanged, every text pairing passes AA in both modes, and that no `.tsx` hard-codes a colour. `lib/theme.test.ts`, `Sidebar.test.tsx` and `lib/shortcuts.test.ts` cover the logic and the button. `e2e/theme.spec.ts` covers the toggle, `D`, the reload and the sections. Both axe passes in `e2e/accessibility.spec.ts` now run in dark mode too. Removing the script from `index.html` makes the reload test fail, so the no-flash check works.
- Light mode unchanged, checked by eye and by pixel: 12 screens (every section, each record page, not-found, Add deal, Search and Quick add) were photographed before the change and after it, on the same database, and compared. Outside the sidebar every screen is identical, apart from up to 4/255 shading in the "Pipeline by stage" faint bars. That is the same as the noise between two runs of the same code. Inside the sidebar the only change is the new button, which moves Quick add and Search up one row.
- Dark mode seen in Chrome at 1440 by 900: every section, the record pages, the Add deal and Quick add dialogs, and the palette. The screenshots of the dashboard and pipeline in both modes are in `docs/changes/dark-mode/`.
- Review fix: on a deal page, the Won or Lost button for the current stage used to be disabled and drawn at half strength, which gave 2.5:1 contrast in light mode and 1.4:1 in dark. It is now marked at full strength (Won in Sea Green, Lost in the strong fill), and a click on it does nothing, like the current step (`DP1`). This is the one intended change to light mode besides the new button.
- Review fix: the axe tests have literal titles again, so `scripts/check-trace.mjs` can see them. The dark-mode ones start with `[T11]`.

## Manual checks (phase 10, real Chrome)

Each was done by eye in Google Chrome, not only by a test.

- [x] **Every section and action, as a salesperson would.** Dashboard, Pipeline, Deals, Contacts, Organizations and a record page of each kind, with add, edit, archive (with the counts), search, sort, paging, stage change, drag on the board, logging with a follow-up, ticking one off with Undo, Quick add, the search palette. Covered by the Playwright specs, which run in real Chrome, and a walk by hand.
- [x] **Each screen against the brand skill.** Instrument Serif page titles, Instrument Sans text, JetBrains Mono for keys and code, Sea Green primary, Midnight ink, white panels with no outline and no single-edge border, money always with `$`. Screens read: dashboard (with and without the banner, and empty), pipeline (board, a card held, empty), deals, contacts, organizations, a deal, a contact and an organization page (with and without data), the add and archive dialogs, search, Quick add, not found. The small departure for contrast is `AMB-39`; the chart colours are `AMB-62`.
- [x] **Tone (`R9`).** The copy on every screen, toast, empty state and error was read: plain business English, short sentences, no exclamation marks, no "oops". Server messages such as "Please fix the marked fields." are the longest.
- [x] **Chart quality and motion.** Charts draw in, bars and the line have a hover card with both numbers, the funnel shows deals and share on hover or focus, panels rise in one after another, dialogs and toasts ease in, a card lifts as it is dragged and the drop zones slide up, a ticked follow-up fades. All of it is switched off for people who ask for less motion.
- [x] **The console is empty on every screen.** The Playwright fixture fails any test on a console error or warning, an uncaught error or a request that leaves this computer, and every spec uses it. The hand walks (including the clean copy and the 5,000-record data set) printed none.
- [x] **The daily loop.** On a contact or deal page: pick the type if it is not already the last one, type a line, click a follow-up preset, click Log. That is two clicks after the typing, or the keyboard alone with Ctrl or Cmd+Enter. From any screen: `Q`, Enter on the contact, a line, a preset, Ctrl or Cmd+Enter. The entry shows before the server answers (measured inside the page under 100 ms with the server held for a second).
- [x] **A clean copy with only the documented commands.** A fresh copy of the tracked files, no `node_modules`, no database: `npm install` then `npm run dev` had the API and the app up in 4 seconds, created and filled the database, and the app landed on the dashboard with the welcome banner and sample data on the pipeline (27 cards), deals, contacts and organizations (25 rows each), with nothing in the console.
- [x] **A few thousand records.** `npm run seed -- --large` gives 5,045 deals, 5,060 contacts and 5,025 organizations. In Chrome against that data, a table sort took 28 to 95 ms, a page change 65 to 77 ms and a stage filter 65 ms. A typed search took 290 ms from the first key, which includes the typing and the short pause before it is sent. The board (3,369 open deals) and the dashboard loaded with no console messages.

## The ten success criteria (`docs/changes/mvp/intent.md`)

| # | Criterion | Shown by |
| --- | --- | --- |
| 1 | One command starts it and it lands on the dashboard with sample data | The clean-copy check above; `test_seed`, `test_migrations` |
| 2 | Add, search, sort, edit and delete on the three tables; changes survive a refresh and a restart; delete says how many go with it and hides, not erases; reset asks, backs up and restores; bad input and duplicates are refused; thousands of rows stay quick | `organizations`, `contacts`, `deals` specs; `test_archive`, `test_reset`, `test_persistence`, `test_performance`; the 5,000-record timings above |
| 3 | Contacts filter by status; a record page shows what it is linked to | `contacts.spec`, `organizations.spec`, `deals.spec` |
| 4 | Dragging changes stage and probability; the place stays after a refresh; totals change at once; Won and Lost take a card off the board and the dashboard follows; add into a column; late cards stand out | `pipeline.spec`, `test_pipeline`, `dashboard.spec` (a deal marked won changes the figures) |
| 5 | Activities and follow-ups on the timeline, newest first, with a line for each stage change; follow-ups on the dashboard until done | `activities.spec`, `test_activities`, `dashboard.spec` |
| 6 | Dashboard figures match the data and follow a win or a new follow-up | `test_dashboard` (checked against values worked out from the raw rows), `dashboard.spec` |
| 7 | Sharp and on brand; dashboard with a line chart, a bar chart and a pipeline visual | The brand review above; `dashboard.spec`; screenshots in `test-results/screens/` |
| 8 | A base for several users: owner and times on every record; deleted records kept and flagged | `test_schema`, `test_context`, `test_archive` |
| 9 | Logging in a few seconds inline or from Quick add; responsive; search from anywhere; shortcuts; every empty screen offers a next step; the code is easy to find your way around | `search.spec`, `activities.spec`, `performance.spec`, the empty-state tests in each resource spec, `AGENTS.md` |
| 10 | Used end to end in a real browser with nothing in the console | The manual checks above and the console guard in every spec |

## Test reports

`npm test` records each run in `test-reports/<date>-<commit>/` (not committed; the 10 newest are kept, about 36 MB each). Open `index.html` in that folder first. `test-reports/latest.txt` holds the path of the newest run.

- `summary.md` and `summary.json`: commit, pass or fail, counts per suite, each step with its time, failures, the slowest Playwright tests, the spec-trace line, and the speed figures the tests measured (the `QB1` API times and the `QB2` on-screen times, in milliseconds).
- `logs/`: what each step printed, one file per step.
- `pytest.xml`, `vitest.xml`, `playwright.xml`, `playwright.json`: each runner's own results.
- `playwright-html/`: Playwright's report. `playwright-artifacts/`: a screenshot of the end of every test, and a trace for any that failed. `screens/`: the review screenshots.

`npm run e2e` on its own still writes only to `test-results/`, which the next run replaces.

## Seen in a real browser (phase 1)

Chrome, at 1440 by 900 and at the 1100px minimum: Instrument Sans body, Instrument Serif page title, Sea Green current section, Midnight Quick add button, rounded white panels with no outlines, page background `#F0F4F5`, nothing in the console. The not-found page and the record placeholders open.

## Toolchain notes

- Node 26, npm 11, uv 0.13, Python 3.12 (pinned in `.python-version`), Chrome installed at `/Applications`.
- TypeScript 5.9 (see `AMB-38`), React 19, Vite 8, Vitest 5, ESLint 10, Tailwind 4, Playwright 1.65.
- Small brand departure, see `AMB-39`: Cerulean and Raspberry fail contrast with white text at small sizes, so chips and small coloured text use darker shades.
- Pipeline cards, the funnel rows and every control are reachable by Tab; the filters are one Tab stop per choice (`AMB-77`).

## Blocked

Nothing.

## Later

Ideas outside the spec go here until a change takes them up.

- Placeholder text in every field fails `QB4`: 3.05:1 in light mode and 3.94:1 in dark (`placeholder:text-ink-soft/70`). axe does not check placeholders. This is older than dark mode, and fixing it changes how light mode looks, so it needs its own change. The MVP's suggested spec changes are in section 4 of `docs/changes/mvp/DECISIONS.md`.

## Next

Nothing is planned. The nine suggested spec changes from the MVP are in `docs/changes/mvp/DECISIONS.md`.
