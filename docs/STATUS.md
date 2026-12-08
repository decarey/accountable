# Status

**Phase: planning, moving into design.** No code has been written. The app can't be run yet.

## Done

- `docs/intent.md` written and refined over six interview rounds, committed (`f1f11e0`).
  - Learning and portfolio project, foundation for a Business OS, multi-user next.
  - Soft delete (archive) with cascade and no restore screen; owner and timestamps on every record.
  - Pipeline with four open columns and Won/Lost drop zones; cautious stage probabilities (5/10/25/40); late means more than 7 days past the close date.
  - The core daily loop is logging a call and setting a follow-up; it wins any trade-off with polish.
  - Data rules, first-run experience, global search, shortcuts, empty states, and a reset command that confirms and backs up first.
- First build plan committed (`5fa56d7`).

## In progress

- `docs/spec.md`: first draft with Mermaid diagrams (architecture, layout sketches, sequences, state, ER, flows). Not yet previewed. Not committed.
- `docs/spec.md` now carries a stable ID on each of its 119 requirements (wording unchanged, checked by diff).
- `docs/PLAN.md` rewritten from the intent and the spec, in four sections: files that change, order of work (phases 0 to 10), risks, and proof (unit, end-to-end and manual). Files, phases and a full matrix (4.5) trace every spec ID to its phase, files and tests; a check script is planned to keep the links honest. Not committed. Awaiting the user's review.
- Plan reviewed for maintainability and extended: layout and conventions (section 1.0), Alembic migrations, `DATABASE_URL`, one transaction per request, a request context, a single `change_stage()`, generated API types, feature folders with import boundaries, lint and type checks, new tests and risks. `AGENTS.md` now holds the layout, the where-does-a-change-go table and the add-a-resource recipe, as the target until code exists. Not committed.

## Next

- Review `docs/spec.md` and `docs/PLAN.md`; settle the decisions at the end of the spec (phase 0 of the plan).
- Then start phase 1, the skeleton.
