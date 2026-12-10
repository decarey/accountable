# Independent review of multi-user

Reviewed `multi-user` at `a465e7b` against `main` at `e7ed813`, using the project review policy and the multi-user plan. The following findings are Important under that policy.

## Authentication and hosting

1. **A retired Supabase signing key stays trusted.** In `backend/app/auth.py:44`, `cache_keys=True` enables PyJWT's per-key cache, which has no time limit. The hour-long lifespan applies only to the key set. After Supabase removes a key, a running worker can continue accepting otherwise-valid tokens signed by that key until eviction or restart. Disable the per-key cache and test removal after the key-set lifetime expires (`AU7`).
2. **An outage fetching signing keys signs users out.** In `backend/app/auth.py`, `verify_supabase_token` catches all `PyJWTError` exceptions, including `PyJWKClientConnectionError`. When the server needs keys and Supabase is temporarily unreachable, the API returns 401 for a valid session. The frontend responds by calling sign-out. Map key-service connection failures to a retryable service error and reserve 401 for rejected credentials (`AU3`, `AU7`).
3. **Production mode accepts a SQLite database.** In `backend/app/config.py:86`, production validation checks only that the three settings have values. With a SQLite URL and Supabase sign-in settings, startup migrates and serves a local file. A Render redeploy can then lose team writes. Validate the database dialect before migration and cover the production-mode SQLite case (`RUN1`, `RUN4`).
4. **The API schema is public while signed out.** In `backend/app/main.py`, FastAPI registers `/api/openapi.json` outside the authenticated router even with interactive docs disabled. It exposes the route and schema inventory, and it is absent from the open-route list in `A17`. Protect the schema endpoint or disable its HTTP route when docs are off, and include it in signed-out route tests.
5. **A failed profile load leaves a blank page.** In `frontend/src/features/auth/AuthGate.tsx:130`, a network error or 500 from `/api/me` leaves `me.data` unset after the query exhausts its retry. The gate renders nothing, hiding the whole app and any recovery control. Render the error with a retry action and test a failed request followed by a successful retry (`R8`).

## Shared records and data integrity

6. **Concurrent duplicate saves return 500 on Postgres.** In `backend/app/services/organizations.py:221` and `backend/app/services/contacts.py:274`, two requests can pass the duplicate lookup before either commits. The losing write raises a uniqueness error. Its handler then queries inside the failed Postgres transaction, so it cannot return the existing record ID. The edit paths have the same issue. Isolate the write in a savepoint and perform the lookup after rolling it back. Verify the losing request gets 409 with the winner's ID (`A17`, `F-GEN2`).
7. **A rapid edit can hide who last changed a record.** In `frontend/src/components/AddedBy.tsx`, the component decides whether to show the last editor by comparing the two wire timestamps. The serializer in `backend/app/schemas/common.py:16` discards fractional seconds. A record created and then edited within the same second shows only its creator, even when someone else made the edit. Preserve enough precision or return an explicit change indicator. Cover a same-second edit (`AU8`).
8. **Postgres and SQLite sort some names differently.** In `backend/app/db/text.py`, the Postgres sort key removes a fixed set of Unicode ranges, while SQLite removes every character with a nonzero Unicode combining class. For example, Hebrew sheva (U+05B0) survives the Postgres expression and is removed by SQLite. Two names differing only by that mark tie on SQLite and can appear in the opposite order on Postgres. Align the rules and test ordering with IDs chosen to expose the difference (`R10`).

## Accessibility

9. **The pending sign-in button fails the project's contrast requirement in both themes.** In `frontend/src/features/auth/SignInScreen.tsx`, submitting disables the primary button. Its shared `disabled:opacity-50` composites Midnight text and Sea Green fill over the panel. Calculated from the theme tokens, “Signing in” has **2.00:1** contrast on the white panel and **2.66:1** on black. Both fall below the project's 4.5:1 requirement for this text, including disabled controls. Give the pending state accessible foreground and fill colours and verify both themes (`QB4`, `AU2`).

## Session lifecycle

10. **Signing out leaves record data in memory.** In `frontend/src/features/auth/AuthGate.tsx`, `endSession` removes queries only. The mutation cache still holds submitted fields, results and optimistic snapshots. A pipeline move already in flight can also call `setQueryData` after sign-out and put the board back into the cleared query cache. Isolate each session’s cache and test signing out with a move pending, then settling it before the next sign-in (`AU4`).
11. **Local sessions expire while someone is working.** In `backend/app/auth.py`, local tokens expire after 24 hours and the signing secret changes on every backend restart, including development reloads. The local adapter in `frontend/src/features/auth/session.ts` has no renewal path. The next protected request can discard an open form and require another sign-in. Implement session continuity or document and agree an explicit local-mode exception to `AU3`.

## Verification scope

The branch's status document still lists the live Supabase and Render checks as pending. This review did not access either service. In particular, local SQLite tests and generated migration SQL do not establish that the deployed database enforces row-level security or that concurrent Postgres writes return the specified responses.

`npm run check` passed in an isolated copy of the branch, including all 140 Playwright tests. Direct local checks also confirmed that production settings accept SQLite, that two timestamps within a second serialize identically, and that SQLite gives the same sort key to the Hebrew example with and without sheva.
