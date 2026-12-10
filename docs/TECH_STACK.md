This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend uses SQLAlchemy Core with no raw SQL, and Alembic for the schema. On a developer's computer the data is in a local SQLite file, filled with the sample data when the database is new. Shared, it is Postgres on Supabase, reached with `psycopg` 3.

Sign-in: Supabase Auth in the browser through `@supabase/supabase-js`; the backend checks its tokens against the project's public keys with `pyjwt[crypto]`. `npm run dev`, the tests and `npm run seed` sign in locally instead, as made-up teammates, and never touch Supabase. The user menu is a Radix dropdown (`@radix-ui/react-dropdown-menu`).

Hosting: one Render web service, described in `render.yaml`, that builds the frontend and serves it from FastAPI alongside the API. `npm start` runs the same build on this computer against Supabase, with the three settings in `.env` (see `.env.example`).

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together
- `npm test` runs all the tests and fails if any test fails
- `npm run seed` resets the local database to the sample data
- `npm start` builds the frontend and runs the app against Supabase, as Render does

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.
