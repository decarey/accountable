# Spec: Running and hosting

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

Where the data lives and what happens at start-up are in [data](data.md). Sign-in on each kind of run is in [sign-in](sign-in.md).

- `RUN1` **Two ways to run.** `npm run dev` runs Accountable on this computer with a local SQLite file, the sample data and the made-up teammates (`AU6`). `npm run dev`, `npm run seed` and every test ignore the Supabase settings, whether or not they are in `.env`, and need no internet connection. `npm start` builds the frontend and runs the app the way Render does: one server on port 8000 that serves the built frontend and the API, runs the migrations as it starts, and uses Postgres and sign-in on Supabase with the settings from `.env`. Its migrations change the real database.
- `RUN2` **Settings.** There are three settings: `DATABASE_URL`, Supabase's session pooler connection string; `SUPABASE_URL`; and `SUPABASE_PUBLISHABLE_KEY`. On this computer they are in `.env`, which git ignores, and for the shared app they are entered in Render. `.env.example` lists the names without values. No secret is written in any committed file.
- `RUN3` **Render.** The shared app is one web service on Render's free plan, described by `render.yaml` at the root of the repository. That file:
  - builds the frontend and installs the backend
  - starts the server, which runs the migrations first
  - checks it through `GET /api/health`
  - sets the Python version
  - sets `TZ` to the team's time zone, `Europe/Dublin`, so the server's "today" is the team's today (`R2`)

  The service's region is the Render region nearest the Supabase project. The file names the three settings, but their values are entered in Render. The app answers over HTTPS at its `onrender.com` address, and deploys from `main` each time CI passes there. On the free plan it sleeps after 15 minutes without a visit and takes about a minute to wake.
- `RUN4` **No silent fallback.** Started the way Render starts it, the app refuses to start without all three settings and names the missing ones. It never falls back to local sign-in or a local database: it also refuses to start when `DATABASE_URL` is not a Postgres address, before it migrates anything, since a local file on Render is lost at the next deploy. Local sign-in refuses to run against a Postgres database.
- `RUN5` **Checks and CI.** `npm run check` and CI need no secrets, and never call Supabase, with or without a `.env`. The tests need no internet connection. The end-to-end tests and the `ui-check` subagent sign in as a made-up teammate (`AU6`).
