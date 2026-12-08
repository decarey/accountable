# Status

**Phase 1 of 10 is done: the skeleton.** The app starts and shows the shell with five empty sections. Nothing else is built yet. The build follows `docs/PLAN.md` section 2 in order, with `docs/spec.md` frozen as committed in `ec69874`. Calls where the spec is silent are in `docs/DECISIONS.md`.

## How to run it

You need Node 24 or later, `uv` and Google Chrome. Python 3.12 is fetched by `uv` the first time.

```
npm install        # once
npm run dev        # backend on http://127.0.0.1:8000, app on http://127.0.0.1:5173
npm test           # static checks, then pytest, Vitest and Playwright; nothing else needs to be running
npm run types      # regenerate frontend/src/api/schema.d.ts after changing the API
npm run trace      # which spec IDs have a test (add --strict at the end of the build)
```

`npm run seed` arrives in phase 2. Tests use their own ports (8100 and 5174) and their own database file, so a test run can happen while `npm run dev` is up and never touches your data. Only Mac was tried; Windows and Linux are untested.

## Done

- Phase 0: decisions resolved in `docs/DECISIONS.md` (DEC1 to DEC8, 39 readings of the spec, 6 conflicts, 9 suggested spec changes).
- Phase 1: skeleton. Spec IDs delivered: `A1`, `SH1`, `SH2`, `SH4`, `QB3`, `QB4` (tokens).
  - Backend: FastAPI with `GET /api/health`, settings from `DATABASE_URL`, ruff and pyright configured.
  - Frontend: Vite, React 19, strict TypeScript, Tailwind 4 with the brand tokens in `src/theme/theme.css`, fonts bundled locally, route builders in `src/lib/routes.ts`, the shell (sidebar with Quick add and Search, serif page titles, white panels), five placeholder sections, a not-found page.
  - Checks: ESLint (with the feature-boundary rule), Prettier, `tsc` for the frontend and `e2e`, ruff, pyright, a stale-types check and the spec trace check, all under `npm test`.
  - Tests: 1 pytest, 35 Vitest (routes, shell, brand contrast), 6 Playwright (health through the proxy, shell, fonts, navigation, not-found, a console and network guard on every route).
  - The Playwright fixture fails any test on a console error or warning, an uncaught page error, or a request that leaves this computer. Shown to fail on planted errors, then removed.
  - The boundary rule was shown to fail on three planted violations (a feature reaching into another feature's files, a shared component importing a feature, `lib` importing a component), then removed. The plugin needs an import resolver to see through extensionless imports, otherwise it passes silently, so `checkUnknownLocals` is on.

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

Phase 2: the data layer (`db/` package, Alembic migration, request context, domain errors), the sample data, and `npm run seed`.
