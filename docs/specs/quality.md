# Spec: Quality bars

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

- `QB1` With about 5,000 of each record, a list request, the board, search and a drop on the board each answer in under 100 ms in the API, on the local SQLite database. `npm run check` enforces this on a developer's computer; CI only reports the timings, as its shared machine is too slow and too uneven to hold to them (`RUN5`).
- `QB2` Interaction response under 100 ms for anything not waiting on the server, with optimistic updates for moves, mark-done and logging.
- `QB3` No console errors or warnings on any screen, the sign-in screen included. Locally and in the tests, no request leaves the computer. Signed in against Supabase, the browser talks only to the app itself and to the Supabase address.
- `QB4` Contrast meets WCAG AA on every text and chip colour, in both light and dark mode (see `T10`, `T11`). Links inside running text are underlined, not told apart by colour alone.
- `QB5` Every interactive element reachable and operable by keyboard, and no serious accessibility problems on any screen.
- `QB6` Every unit test, pytest and Vitest, old and new, runs in under a second on a developer's computer, because CI runs on a much slower machine.

Before a change is called done, someone uses it in a real browser the way a salesperson would, checks each screen it touches by eye, and sees nothing in the console. Passing tests is necessary but not enough.
