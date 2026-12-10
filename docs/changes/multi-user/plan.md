# Plan: sign-in, search and a user menu

This plan builds what `docs/changes/multi-user/intent.md` asks for, as `docs/spec.md` and its area files describe it. The areas it touches are `sign-in.md`, `hosting.md`, `shell.md`, `search.md`, `rules.md`, `api.md`, `data.md`, `quality.md`, `decisions.md`, and the record pages, timeline and dashboard. Where this plan and the spec disagree, the spec wins and this plan is fixed.

## 1. Files that change

The files are grouped into seven parts. Each file belongs to exactly one part, so each part can be built by a different agent without two of them editing the same file. Where one part needs something from another, the contract is written down here, so they can work side by side.

Shared files that no part edits by hand:

- `frontend/src/api/schema.d.ts` is generated. Whoever leads the build runs `npm run types` once the backend parts of a phase have landed.
- `package-lock.json` and `uv.lock` are rewritten by the installer. Each dependency belongs to one part (below), so only that part runs the install.
- `docs/STATUS.md`, `AGENTS.md` (the layout section) and `docs/TECH_STACK.md` are updated by the lead at the end of each phase.

### New dependencies

Each of these makes the case the intent asks for:

| Dependency | Part | Why |
| --- | --- | --- |
| `psycopg[binary]` (backend) | B | SQLAlchemy can't reach Postgres without a driver. psycopg 3 is the maintained one. |
| `pyjwt[crypto]` (backend) | B | Supabase signs tokens with ES256 and publishes its keys as a JWKS. Checking an elliptic-curve signature by hand is not something to write ourselves. PyJWT's `PyJWKClient` fetches and caches the keys. |
| `@supabase/supabase-js` (frontend) | C | Signing in, renewing the token before it expires, keeping the session across tabs without two tabs renewing at once, and Supabase's error codes (wrong password, too many tries). Hand-written, this is the riskiest code in the change. |
| `@radix-ui/react-dropdown-menu` (frontend) | C, installed for F | The user menu needs arrow keys, a radio group, focus return and Esc (`SH8`). DEC7 already chose Radix primitives. Part C installs it with supabase-js, so only one part touches the lock file. |

`cmdk` stays: the search box uses its `Command` inline instead of in a dialog.

### Part A: the database and who changed what (backend)

| File | Change |
| --- | --- |
| `backend/app/db/tables.py` | `users` gains `auth_id` (unique, nullable) and `email`. Organizations, contacts, deals and activities gain `updated_by_id`. `settings` gains `user_id`, and its key becomes (`user_id`, `key`) (`DB1`, `DB2`, `DB5`). |
| `backend/migrations/env.py` | `render_as_batch=True`, so `ALTER` works on SQLite. |
| `backend/migrations/versions/0002_users_and_who_changed.py` (new) | Adds the columns above and renames user 1 to "Sample data". Fills `updated_by_id` from `owner_id`. Drops the old shared welcome row, since dismissal is now per person. On Postgres it also: turns on row-level security on every table (`DB6`); rebuilds the two duplicate indexes with the same case folding the services use (`R10`); and moves every id sequence past the largest id. |
| `backend/app/db/scope.py` | `stamp_new`, `stamp_changed` and `stamp_archived` also set `updated_by_id` from `ctx.user_id` (`R7`). Every write already goes through them. |
| `backend/app/db/bootstrap.py` | `ensure_default_user` creates "Sample data". In local mode, it adds the made-up teammates on every start if they are missing. After loading the sample data into Postgres, it moves the id sequences past the explicit ids the seed used. |
| `backend/app/services/users.py` (new) | `ensure_user(connection, identity)` adds a person on their first request and keeps their name and email up to date (`AU5`). It also holds `name_for`, the Display name or else the part of the email before the `@`, `initials` (`SH8`), `LOCAL_TEAMMATES`, and `check_local_password` (`AU6`). |
| `backend/app/schemas/common.py` | `UserRef { id, name }`. |
| `backend/app/schemas/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `dashboard.py` | `created_by`, `updated_by` and `created_at` on a record, and `created_by` on timeline entries and recent activity (`A4`, `A8`, `A14`). |
| `backend/app/services/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `dashboard.py` | Join `users` for those names on the reads that return them. |
| `backend/app/services/settings.py`, `backend/app/routers/settings.py`, `backend/app/schemas/settings.py` | Settings belong to the signed-in person (`D1`, `A16`). |
| `backend/app/seed.py` | Refuses a Postgres `DATABASE_URL` and changes nothing (`RS1`). Recreates the Sample data user and the teammates. The non-SQLite backup branch goes. |
| `backend/app/sample_data.py` | `owner_id` and `updated_by_id` are 1 on every row (`SD1`). |
| `backend/tests/factories.py` | `make.user(...)`, plus a `by=` argument on the record builders. |
| `backend/tests/test_who.py` (new) | `R7`, `AU8` (API side), `DB5`. |
| `backend/tests/test_users.py` (new) | `AU5`, `AU6` (password check), initials (`SH8` rule). |
| `backend/tests/test_settings.py` (new) | `D1` per person, `A16`. |
| `backend/tests/test_migrations.py`, `test_schema.py`, `test_seed.py`, `test_reset.py` | The new migration and columns, the seed refusing Postgres, the teammates, and `DB6` in the Postgres SQL the migration emits (alembic offline mode, no database). |

### Part B: sign-in on the server, and hosting (backend, scripts, deploy)

| File | Change |
| --- | --- |
| `backend/app/config.py` | `auth_mode()` is `local` only when `AUTH_MODE=local`, and `supabase` otherwise, so nothing falls back. It reads `supabase_url()`, `publishable_key()` and `database_url()`, rewriting `postgresql://` to `postgresql+psycopg://`. `check_settings()` refuses to start and names what is missing (`RUN4`), and refuses local mode on Postgres. `allowed_hosts()` adds `RENDER_EXTERNAL_HOSTNAME`. |
| `backend/app/auth.py` (new) | Plain Python, no FastAPI. `verify_supabase_token(token)` checks the token against the cached JWKS, its expiry, audience `authenticated` and issuer `<SUPABASE_URL>/auth/v1`. `issue_local_token(user)` and `verify_local_token(token)` use HS256 with a secret made fresh at each start. Each returns an `Identity { auth_id, email, display_name }` or raises `Unauthorized` (`AU7`). |
| `backend/app/errors.py` | `Unauthorized`. |
| `backend/app/context.py` | `RequestContext` stays as it is. `DEFAULT_USER_*` becomes `SAMPLE_DATA_USER_*`. `get_context` is removed from here (see deps). |
| `backend/app/deps.py` | `get_context` reads the `Authorization: Bearer` header, verifies the token for the current mode, calls `users.ensure_user` on the request's connection, and returns the context. `Ctx` stays the alias. `CurrentUser` is for `/me`. |
| `backend/app/routers/auth.py` (new) | `GET /api/auth/config` (`A20`), `POST /api/auth/local` (`A21`, a 404 unless local), `GET /api/me` (`A22`). |
| `backend/app/schemas/auth.py` (new) | `AuthConfig`, `LocalSignIn`, `Session`, `Me`. |
| `backend/app/main.py` | The record routers move under one router that depends on `get_context`, so no route can be left open by mistake. Health and auth-config stay open. `Unauthorized` becomes a 401 `unauthorized` "Sign in to continue." (`A17`). The host check skips `/api/health`, which Render's health check calls with its own host. If `frontend/dist` exists, it is served: `/assets` with long caching, and `index.html` for every other path outside `/api`. Pages get their own content policy (`'self'`, `connect-src 'self' <SUPABASE_URL>`, `style-src 'self' 'unsafe-inline'` for chart styles). `check_settings()` runs in the lifespan, before the migrations. |
| `pyproject.toml`, `uv.lock` | `psycopg[binary]`, `pyjwt[crypto]`. |
| `backend/tests/conftest.py` | Sets `AUTH_MODE=local` and clears `SUPABASE_*` before the app is imported, so a `.env` never matters. The `client` fixture keeps overriding `get_context`, so the 353 existing tests are unchanged. A new `anonymous_client` fixture doesn't override it, and `supabase_keys` makes an EC key pair and a fake JWKS in memory. |
| `backend/tests/test_auth.py` (new) | `AU7`, `A17` (401s), `A20`, `A21`, `A22`, `AU1` (API side). |
| `backend/tests/test_hosting.py` (new) | `RUN1`, `RUN2` (`.env.example` names, no values), `RUN4`, serving the built frontend, the page policy, the health host exemption. |
| `backend/tests/test_security.py`, `test_health.py`, `test_context.py` | Updated for the routes and hosts that are now open, and the context now built from a token. |
| `scripts/dev.mjs` | Starts the backend with `AUTH_MODE=local` and `DATABASE_URL` set to the local file, and removes `SUPABASE_*` from its environment (`RUN1`). |
| `scripts/start.mjs` (new), `package.json` | `npm start`: `process.loadEnvFile('.env')` (built into Node, no dependency), `npm run build --workspace frontend`, then uvicorn on port 8000 with no `AUTH_MODE` (`RUN1`). |
| `render.yaml` (new) | One free web service, Python runtime. Build: `npm ci`, the frontend build, `uv sync`. Start: uvicorn on `$PORT`. Health check: `/api/health`. Env: `PYTHON_VERSION=3.12.x` and `TZ=Europe/Dublin`, plus the three settings with `sync: false`. Region: the one nearest the Supabase project. No `branch:` line (`RUN3`). |
| `.env.example` (new) | The three names, no values (`RUN2`). |

### Part C: the sign-in screen and the session (frontend)

| File | Change |
| --- | --- |
| `frontend/package.json`, `package-lock.json` | `@supabase/supabase-js`, `@radix-ui/react-dropdown-menu`. |
| `frontend/src/features/auth/session.ts` (new) | A `Session` interface: `signIn`, `signOut`, `token()`, `onChange`. Two versions: `supabaseSession` (supabase-js, which renews by itself) and `localSession` (`A21`, with the token in `localStorage` under `accountable.session`). The one to use comes from `A20`. |
| `frontend/src/features/auth/api.ts`, `keys.ts` (new) | `useAuthConfig`, `useMe` (`A22`). |
| `frontend/src/features/auth/SignInScreen.tsx` (new) | `AU2`: the panel, the fields, the messages, Enter, "Signing in", and the notes "Your session has ended" and "You've signed out". |
| `frontend/src/features/auth/AuthGate.tsx` (new) | `AU1`: shows `SignInScreen` instead of the app while signed out, keeps the address, and lets the app render once signed in. Provides `useSignedIn()`: `{ me, signOut }`. On sign-out it clears the query cache (`AU4`). |
| `frontend/src/features/auth/index.ts` (new) | Exports `AuthGate`, `useSignedIn`. |
| `frontend/src/api/client.ts` | Adds `Authorization: Bearer <token>` from a token source that `AuthGate` registers. A 401 reports "session ended" to that source (`AU3`). |
| `frontend/src/main.tsx` | Wraps `<App />` in `<AuthGate>`. |
| `frontend/src/features/auth/Auth.test.tsx`, `session.test.ts`, `frontend/src/api/client.test.ts` (new) | See Proof. |
| `e2e/auth.spec.ts` (new) | See Proof. |

### Part D: who added it, on screen (frontend)

| File | Change |
| --- | --- |
| `frontend/src/components/AddedBy.tsx` (new) | `AU8`: "Added by Sam Patel on 8 Dec 2026", then "Last changed by …" once someone has changed the record. The time is the hover text. Quiet ink. |
| `frontend/src/features/organizations/OrganizationPage.tsx`, `contacts/ContactPage.tsx`, `deals/DealPage.tsx` | `AddedBy` under the header (`O1`, `C1`, `DP1`). |
| `frontend/src/features/activities/TimelineEntry.tsx` | The name of who added the entry (`TL2`). |
| `frontend/src/features/dashboard/RecentActivityPanel.tsx`, `WelcomeBanner.tsx` | Who did it (`D7`), and the new banner text (`D1`). |
| `frontend/src/test/render.tsx` | The stub records carry `created_by` and `updated_by`. |
| `frontend/src/components/AddedBy.test.tsx` (new), `features/activities/Activities.test.tsx`, `features/dashboard/Dashboard.test.tsx`, `features/deals/Deals.test.tsx`, `features/contacts/Contacts.test.tsx`, `features/organizations/OrganizationsScreen.test.tsx` | See Proof. `Deals.test.tsx` also makes `[F-DEAL5]` fast: it takes 1.04 s today, because it types a long value one key at a time; it will paste it (`QB6`). |
| `e2e/who.spec.ts` (new) | See Proof. |

### Part E: search (backend folding, the search feature)

| File | Change |
| --- | --- |
| `backend/app/db/text.py` | Postgres versions of `fold` and `sort_key`, so they give the same answers as the SQLite functions (`R10`). `fold` becomes `lower(x COLLATE "und-x-icu")`, which folds every alphabet whatever the database's locale. `sort_key` removes the same combining marks as the Python version after `normalize(…, NFKD)`, compared `COLLATE "C"`, which is code-point order like SQLite's. |
| `backend/tests/test_text_and_dates.py`, `test_search.py` | The Postgres SQL each one compiles to, and a table of names (accented, Greek, Turkish dotted I, mixed case) whose Python fold and sort key the Postgres expression must match (checked by hand at Test, see Proof). |
| `frontend/src/features/search/SearchBox.tsx` (new, replaces `SearchPalette.tsx`) | `GS1`–`GS3`: an inline `cmdk` combobox. The input has the id `global-search`, and the results panel sits under it. |
| `frontend/src/features/search/index.ts` | Exports `SearchBox`. |
| `frontend/src/features/search/Search.test.tsx` | Rewritten for the box. |
| `e2e/search.spec.ts` | The `GS1` tests are rewritten for the box. The `KB6` and `Q1` tests in it stay, adjusted where they opened the palette. |

### Part F: the shell, the top bar, the user menu and the theme (frontend)

| File | Change |
| --- | --- |
| `frontend/src/components/TopBar.tsx` (new) | `SH7`: a `search` slot on the left and a `menu` slot on the right. It sticks to the top on the page colour. |
| `frontend/src/components/UserMenu.tsx` (new) | `SH8`: the initials badge and the Radix dropdown, with the name and email, the Theme radio group, and Sign out. |
| `frontend/src/components/AppShell.tsx` | Renders `TopBar` above the content. `/` and Cmd/Ctrl+K focus `#global-search` (`KB1`). `useTheme` moves to its new shape. The search-open state goes. |
| `frontend/src/components/Sidebar.tsx` | Only Quick add stays at the bottom (`SH1`, `SH5` retired). |
| `frontend/src/App.tsx` | Passes `<SearchBox />` and the menu's `me` and `signOut` (from `useSignedIn`) to the shell. Quick add is the only overlay left. |
| `frontend/src/lib/theme.ts` | `ThemeChoice = 'light' \| 'dark' \| 'system'`. The default is `system`. It follows `matchMedia('(prefers-color-scheme: dark)')` live. `D` sets the opposite of what is showing (`SH6`, `KB7`). |
| `frontend/src/lib/shortcuts.ts` | `search` focuses the box. Shortcuts are ignored while a menu (`role="menu"`) is open (`KB6`). |
| `frontend/index.html`, `frontend/public/theme-boot.js` (new) | The script that applies the theme before the first paint moves into its own file, so the page's content policy needs no inline script. It now handles `system` too. |
| `frontend/src/components/icons.tsx` | `MoonIcon` goes if nothing else uses it. |
| `frontend/src/components/Sidebar.test.tsx`, `TopBar.test.tsx` (new), `UserMenu.test.tsx` (new), `lib/theme.test.ts`, `lib/shortcuts.test.ts`, `App.test.tsx` | See Proof. |
| `e2e/theme.spec.ts`, `e2e/smoke.spec.ts`, `e2e/accessibility.spec.ts`, `e2e/menu.spec.ts` (new) | See Proof. |

### Part G: the test harness, the subagent and the speed check

| File | Change |
| --- | --- |
| `e2e/playwright.config.ts` | The backend webServer gets `AUTH_MODE=local`. |
| `e2e/fixtures.ts` | An automatic `signedInAs` option, Sam by default. Before each test it calls `A21` and puts the session in `localStorage` with `addInitScript`. `null` starts signed out, for `auth.spec.ts`. |
| `e2e/support/session.ts` (new) | `signInThroughTheScreen(page, who)` for the specs that test the screen itself. |
| `scripts/check-test-speed.mjs` (new), `scripts/test.mjs` | After pytest and Vitest, reads their JUnit files and fails on any unit test over 1 s. On CI (`CI=true`) it only reports, since that machine is slower (`QB6`). |
| `.claude/agents/ui-check.md` | Signs in as `sam@example.com` with `accountable`, and checks the sign-in screen, the top bar and the menu too. |
| `scripts/trace-manual.json` | `RUN3`, the Render deploy, proved by hand. |

## 2. Order of work

Each phase ends with `npm run check` passing, `docs/STATUS.md` updated, and a commit. Within a phase, the parts named together can run side by side.

### Phase 1: sign-in and the database

1. **A and B side by side.**
   - A: the tables, the migration, stamping, users, the reads that return who, per-person settings, and the seed.
   - B: config, the token check, the auth routes, protecting the routers, serving the built frontend, `npm start`, `render.yaml` and `.env.example`.

   The contract between them is `services.users.ensure_user(connection, Identity) -> int` and `check_local_password(email, password) -> user | None`. Done when pytest passes with `AUTH_MODE=local` and with no `.env`.
2. **Lead:** `npm run types`.
3. **C, D and G side by side.**
   - C: the session, the sign-in screen, the gate, the client header and the 401.
   - D: `AddedBy` and the names on the timeline and dashboard, plus the fast `F-DEAL5` test.
   - G: the e2e sign-in fixture, the speed check, `ui-check`.

   Every existing Playwright spec signs in through the fixture, so it runs unchanged. Done when `npm run check` passes, including the 126 old e2e tests.
4. **Lead, by hand:** `npm start` against Supabase. Sign in as the real user. Then check the database through the Supabase MCP server: row-level security, users, sequences, and the folding queries listed in Proof.

### Phase 2: search

1. **E and F side by side.**
   - E: Postgres folding in `text.py`, `SearchBox`, and the search tests.
   - F: `TopBar` with the search slot, the sidebar without Search, `App.tsx` placing `SearchBox`, and `/` and Cmd/Ctrl+K focusing `#global-search`. F also updates `smoke.spec.ts` and `accessibility.spec.ts` for the palette going away.

   The contract between them is that the search box's input has the id `global-search`. Done when `npm run check` passes and `SearchPalette.tsx` is gone.

### Phase 3: the user menu

1. **F alone.** The theme choice in `lib/theme.ts` and `theme-boot.js`, `UserMenu` in the top bar, Sign out calling `signOut` from `useSignedIn` (C, phase 1), and the Dark mode button removed. Then `theme.spec.ts` and the new `menu.spec.ts`.
2. **Lead:** `ui-check` over every page in both modes, and on the sign-in screen. Then the hand checks in Proof. Then `docs/STATUS.md`, the matrix below, `AGENTS.md` (layout) and `docs/TECH_STACK.md`.

Deploy follows: the review, the merge, pushing `main`, and the Render Blueprint, with the three values entered there.

## 3. Risks

1. **Postgres sequences after the seed.** The sample data inserts explicit ids, so on Postgres the next new record would collide with id 1. Bootstrap sets every sequence past the largest id after seeding. Checked by `test_seed.py` (the statements are issued) and at step 1.4 by adding a record.
2. **Case and accents on Postgres.** Supabase's database locale may fold only A to Z, which would break `R10` and the duplicate indexes. `fold` and the indexes use the ICU collation, and `sort_key` strips accents explicitly. The tests have no Postgres, so the parity check runs by hand through the MCP server: one query of the Proof list's names against their Python answers.
3. **Supabase's signing keys.** A project still on the legacy HS256 secret has no public keys, and the publishable key can't check its tokens. Step 1.4 checks that `/auth/v1/.well-known/jwks.json` lists a key. If it doesn't, we turn on JWT signing keys in Supabase rather than putting the secret in the app.
4. **Render's health check and the host check.** Render calls `/api/health` with an internal host name, which would get a 400 and fail every deploy. The health route skips the host check. It reveals nothing.
5. **Render's build image.** The Python runtime needs Node to build the frontend. If `npm` is missing at the first deploy, the build installs Node through `uv`'s tools or switches the service to the Node runtime with `pip install uv`. `render.yaml` is the only file this touches.
6. **The page content policy.** It blocks inline scripts (fixed by moving the theme script to `theme-boot.js`) and inline styles, which Recharts uses (allowed with `style-src 'unsafe-inline'`). supabase-js connects to the Supabase address, which is allowed in `connect-src`. Checked by the smoke test's clean console on the built app at step 1.4 and in `ui-check`.
7. **Connections to Supabase.** The free session pooler allows few clients, and a sleeping Render service leaves stale connections. The engine uses `pool_size=5`, `max_overflow=2` and `pool_pre_ping=True` on Postgres only.
8. **The token in `localStorage`.** Any script on the page could read it, which is how supabase-js works by default. The strict page policy (no inline or third-party scripts) is the defence.
9. **Every existing e2e test now needs a session.** The automatic fixture signs in before each test. If any spec fails at step 1.3, the cause is the fixture, not the spec.
10. **Unit tests under a second.** One Vitest test takes 1.04 s today (`[F-DEAL5]`), and Part D fixes it. The new key-pair fixture makes one P-256 key per session, in milliseconds. The speed check stops any regression locally.
11. **Migrating on SQLite.** Changing the key of `settings` and adding columns needs batch mode, which copies tables. `test_migrations.py` runs 0001 then 0002 on a copy filled with the sample data and checks nothing is lost.
12. **gitleaks and `.env`.** The publishable key in `.env` may be read as an API key. If `npm run check` flags it, the fix is to allow the git-ignored `.env` in `.gitleaks.toml`. That loosens a check, so we ask the person first.
13. **Today's date.** The server's "today" comes from `TZ=Europe/Dublin` on Render and from the computer locally. `npm start` uses the computer's zone, which is right for this person.

## 4. Proof

Every test names the spec IDs it proves. The tests run with no internet connection and never call Supabase (`RUN5`). Each unit test runs in under a second (`QB6`).

### Unit tests: pytest

| File | Tests | IDs |
| --- | --- | --- |
| `test_auth.py` | Each route except the open ones refuses with no token, an expired token, a badly signed token, another project's issuer and the wrong audience: 401, `unauthorized`, "Sign in to continue." Health and auth-config answer signed out. A valid Supabase token, signed with the test key against the fake JWKS, gets through, and the person comes from it; an `X-User` header or a body field changes nothing. A local token is refused in Supabase mode, and a Supabase token in local mode. `A20` gives `local` with no keys in local mode, and the URL and publishable key in Supabase mode. `A21` signs in each teammate, refuses a wrong password with the exact message, and is a 404 in Supabase mode. `A22` returns name, email and initials, and a first request adds the person. | `AU7`, `A17`, `AU1`, `A20`, `A21`, `A22` |
| `test_users.py` | A first token adds the person, and a second doesn't add them again. The Display name is used, or else the part of the email before the `@`. A changed Display name updates the row. Initials: "Sam Patel" is SP, "jo.chen" is JC, "Ana" is A, "anne-marie o_neil" is AM. Teammates are present after a local start, also in an existing database, and absent in Supabase mode. | `AU5`, `AU6`, `SH8` |
| `test_who.py` | Two people: one adds, the other edits, archives, moves on the board and marks a follow-up done. Each time `updated_by` is the second person and `created_by` is unchanged. The stage-change entry is added by the mover. The reads return `{ id, name }`, and a renamed person shows their new name. The seed's records are by Sample data. | `R7`, `AU8`, `DB5`, `A4`, `A8`, `A14` |
| `test_settings.py` | Dismissing the banner hides it for that person only. | `D1`, `A16` |
| `test_hosting.py` | `AUTH_MODE` unset with a setting missing: the start refuses and names it. Local mode with a Postgres URL is refused. `postgresql://` becomes `postgresql+psycopg://`. `.env.example` has the three names and no values. With a built `index.html` in a temporary `frontend/dist`, `/deals/7` serves it with the page policy, `/api/nope` is a JSON 404, and `/api/health` answers with any host. | `RUN1`, `RUN2`, `RUN4`, `A17` |
| `test_migrations.py`, `test_schema.py` | 0002 on a full 0001 database keeps every row, fills `updated_by_id`, and renames user 1. Offline Postgres SQL turns on row-level security for every table and rebuilds the folding indexes. | `DB1`, `DB2`, `DB5`, `DB6` |
| `test_seed.py`, `test_reset.py` | The seed refuses a Postgres URL and changes nothing. A reset brings back the Sample data user, the teammates and the banner for everyone. Sequences are set on Postgres (as statements). | `RS1`, `SD1` |
| `test_text_and_dates.py`, `test_search.py` | The Postgres SQL for `fold` and `sort_key`. The existing accent and case tests still pass on SQLite. | `R10`, `T1`, `T2` |

### Unit tests: Vitest

| File | Tests | IDs |
| --- | --- | --- |
| `features/auth/Auth.test.tsx` | Signed out, the screen shows and the app doesn't. After signing in, the asked-for page renders. Empty fields show their messages. A wrong password shows the message, clears the password and focuses it. "Too many attempts" and "Couldn't reach" show as such. Enter submits once. The button reads "Signing in". The ended and signed-out notes show. | `AU1`, `AU2`, `AU3`, `AU4` |
| `features/auth/session.test.ts` | The local session keeps its token in storage and `signOut` clears it. The Supabase session maps supabase-js errors to the three messages (supabase-js is stubbed). | `AU3`, `AU6` |
| `api/client.test.ts` | Every request carries the token. A 401 ends the session. | `AU3`, `AU7` |
| `components/AddedBy.test.tsx` and the record-page tests in `Contacts`, `Deals`, `OrganizationsScreen` | The added line, the changed line only after a change, and the hover time. | `AU8`, `O1`, `C1`, `DP1` |
| `Activities.test.tsx`, `Dashboard.test.tsx` | Timeline entries and recent activity name who added them. The new banner text. | `TL2`, `D7`, `D1` |
| `features/search/Search.test.tsx` | The placeholder and the `/` hint. One request 150 ms after typing stops. Groups of up to 5. Arrow keys and Enter open a record and clear the box. Old results are dimmed and can't be chosen. Esc once closes the results, twice leaves the box. Recent records when empty. "Nothing found for 'xyz'." "Search isn't working right now." with Try again. Combobox roles and the count. | `GS1`, `GS2`, `GS3`, `KB3` |
| `components/TopBar.test.tsx` | Search on the left, the menu on the right, no border. | `SH7` |
| `components/UserMenu.test.tsx` | The badge's initials and screen-reader name. Name and email. Theme ticks the current choice and stays open. Arrow keys and Esc return the focus. Sign out calls `signOut`. | `SH8`, `AU4` |
| `lib/theme.test.ts` | System by default. Following a `matchMedia` change. `D` from System on a dark device gives Light. The choice is remembered. `theme-boot.js` uses the same key and values. | `SH6`, `KB7` |
| `lib/shortcuts.test.ts` | `/` and Cmd/Ctrl+K go to search. Nothing happens with a menu open. | `KB1`, `KB6` |
| `components/Sidebar.test.tsx` | Only Quick add at the bottom. | `SH1` |
| `features/deals/Deals.test.tsx` | `[F-DEAL5]`, now pasted. | `F-DEAL5`, `QB6` |

### End-to-end tests: Playwright (local mode, no Supabase)

| File | Tests | IDs |
| --- | --- | --- |
| `e2e/auth.spec.ts` | Signed out, `/deals/3` shows the sign-in screen with no sidebar, and `/` does nothing. Signing in as Sam opens `/deals/3`. A wrong password shows the message. A reload stays signed in, and so does a new tab. A token made invalid shows "Your session has ended." axe has no serious problems on the screen in light and dark. | `AU1`, `AU2`, `AU3`, `AU6`, `QB4`, `QB5` |
| `e2e/who.spec.ts` | Sam adds an organization. Jo, in a second browser context, edits it. The page shows "Added by Sam Patel" and "Last changed by Jo Chen". A logged call names Jo in the timeline and in Recent activity. Jo dismissing the banner leaves it for Sam. | `AU8`, `R7`, `D1`, `D7`, `TL2` |
| `e2e/search.spec.ts` | Typing "ACME" finds the organization, "sam" a contact, "renew" a deal, in any case. The arrow keys and Enter open the record. `/` and Cmd/Ctrl+K focus the box. Esc twice. No match. Recent records when empty. | `GS1`, `GS2`, `GS3`, `KB1`, `KB3`, `R10` |
| `e2e/menu.spec.ts` | The initials SP. The menu shows the name and email. Choosing Dark switches at once and a reload stays dark with no flash. System follows `emulateMedia` both ways. Sign out shows "You've signed out.", and Back doesn't show a record. | `SH7`, `SH8`, `SH6`, `AU4` |
| `e2e/theme.spec.ts` | `D` switches and is remembered, but not while typing or with a dialog or menu open. Dark mode holds across every section, the top bar, the menu and the sign-in screen. | `KB7`, `KB6`, `SH6` |
| `e2e/smoke.spec.ts`, `e2e/accessibility.spec.ts` | Shell and axe checks with the top bar and menu instead of the palette and Dark mode button. Tab reaches the search box and the menu button. Every existing check still passes. | `SH1`, `SH2`, `QB3`, `QB4`, `QB5` |
| Every other existing spec | Unchanged, signed in by the fixture. | as today |

### By hand (Test stage)

- **`npm start`** against Supabase on this computer (`RUN1`, success criterion 6). Sign in as the real user. Check every section, add and edit a record, search, the menu and sign out. Nothing in the console. The network goes only to `127.0.0.1` and the Supabase address (`QB3`).
- **Through the Supabase MCP server** (read-only):
  - row-level security is on for every table (`DB6`);
  - `users` holds Sample data and the real user, and no teammates;
  - the sequences are past the largest ids;
  - `alembic_version` is at 0002;
  - `select` of `fold` and `sort_key` over `'École'`, `'ÉCOLE'`, `'Ωmega'`, `'straße'` and `'İstanbul'` matches the Python answers from `test_text_and_dates.py` (`R10`).
- **The publishable key cannot read a table** through the Data API: a `curl` to `/rest/v1/organizations` with the key returns nothing (`DB6`).
- **Render** (`RUN3`, manual entry in `trace-manual.json`). The Blueprint deploys after CI passes on `main`. The service answers at its `onrender.com` address over HTTPS, and signing in works there. A deal late by Dublin's date shows Late.
- **`npm run check` with `.env` present and with it renamed away** passes both times with the network off (`RUN5`, success criterion 1).

### Traceability

| ID | Phase | Proved by |
| --- | --- | --- |
| `AU1`–`AU4` | 1 (`AU4` sign-out button: 3) | `Auth.test.tsx`, `test_auth.py`, `auth.spec.ts`, `menu.spec.ts` |
| `AU5`, `AU6` | 1 | `test_users.py`, `session.test.ts`, `auth.spec.ts` |
| `AU7` | 1 | `test_auth.py`, `client.test.ts` |
| `AU8` | 1 | `test_who.py`, `AddedBy.test.tsx`, `who.spec.ts` |
| `R7`, `DB1`, `DB2`, `DB5`, `DB6` | 1 | `test_who.py`, `test_migrations.py`, `test_schema.py`, MCP check |
| `A17`, `A20`–`A23` | 1 (`A23`: review fixes) | `test_auth.py`, `test_hosting.py`, `test_security.py`, `session.test.ts` |
| `RUN1`, `RUN2`, `RUN4`, `RUN5` | 1 | `test_hosting.py`, `npm start` and `npm run check` by hand |
| `RUN3` | Deploy | By hand, `trace-manual.json` |
| `R10` | 2 | `test_text_and_dates.py`, `search.spec.ts`, MCP check |
| `GS1`–`GS3`, `KB1`, `KB3` | 2 | `Search.test.tsx`, `shortcuts.test.ts`, `search.spec.ts` |
| `SH7` | 2 | `TopBar.test.tsx`, `menu.spec.ts` |
| `SH1`, `SH6`, `SH8`, `KB6`, `KB7` | 3 | `Sidebar.test.tsx`, `theme.test.ts`, `UserMenu.test.tsx`, `menu.spec.ts`, `theme.spec.ts` |
| `D1`, `D7`, `TL2`, `O1`, `C1`, `DP1` | 1 | `test_settings.py`, `Dashboard.test.tsx`, `Activities.test.tsx`, the record-page tests, `who.spec.ts` |
| `RS1`, `SD1` | 1 | `test_seed.py`, `test_reset.py` |
| `QB3`–`QB5` | 1–3 | `smoke.spec.ts`, `accessibility.spec.ts`, `auth.spec.ts`, `npm start` by hand |
| `QB6` | 1 | `scripts/check-test-speed.mjs` in every `npm test` |
| `DEC9`–`DEC14` | Design | `trace-manual.json` (settled decisions) |
| `SH5` | 3 | Retired: manual entry in `trace-manual.json`; `App.test.tsx` checks the button is gone |

## 5. Notes from Build

Where the build differed from this plan, and why:

1. **The badge's name** (`SH8`, spec changed). axe's label-in-name rule (`QB4`, WCAG 2.5.3) fails a button whose name doesn't contain the text it shows, so a voice-control user can't say "SP". The name is now "Account menu, signed in as Sam Patel, SP". axe ignores text in brackets, so the initials follow a comma.
2. **The user menu is not modal.** Radix's modal menu hides the rest of the page from screen readers while it stays focusable, which axe reports as `aria-hidden-focus`. Esc and a click outside still close it, and shortcuts still wait while it is open (`role="menu"`, `KB6`).
3. **`SearchBox` is its own listbox, not `cmdk`.** `cmdk` overwrites the ids of its input, list and rows, so the input could not keep `global-search` and `aria-controls` could not point at the list. The box handles the arrow keys, Enter and Esc itself (about 30 lines) with stable ids. `cmdk` stays for the forms' searchable selects and Quick add.
4. **Migrations run with foreign keys off on SQLite** (`bootstrap.run_alembic`), checked with `PRAGMA foreign_key_check` before commit. The batch copies of 0002 otherwise fail on a database that has data. `users.auth_id` is a unique index rather than a constraint, so adding it needs no copy.
5. **Initials**: "anne-marie o_neil" is AM, not AO, as `SH8` takes the first two words.
6. **`RUN5`** has two tests in `test_hosting.py`: the test run itself has local mode and no Supabase settings, and `dev`, `seed` and the Playwright run drop them.
7. **Existing e2e tests** needed three waits, not fixes: sign-in adds a step before the app renders, so a test that typed or read straight after `goto` or a reload now waits for the page first.
