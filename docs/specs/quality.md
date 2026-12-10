# Spec: Quality bars

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

- `QB1` With about 5,000 of each record, a list request, the board, search and a drop on the board each answer in under 100 ms in the API.
- `QB2` Interaction response under 100 ms for anything not waiting on the server, with optimistic updates for moves, mark-done and logging.
- `QB3` No console errors or warnings on any screen, and no request leaves the computer.
- `QB4` Contrast meets WCAG AA on every text and chip colour, in both light and dark mode (see `T10`, `T11`). Links inside running text are underlined, not told apart by colour alone.
- `QB5` Every interactive element reachable and operable by keyboard, and no serious accessibility problems on any screen.

Before a change is called done, someone uses it in a real browser the way a salesperson would, checks each screen it touches by eye, and sees nothing in the console. Passing tests is necessary but not enough.
