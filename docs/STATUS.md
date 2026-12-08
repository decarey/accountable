# Status

**Phase: planning, moving into design.** No code has been written. The app can't be run yet.

## Done

- `docs/intent.md` written and refined over six interview rounds, committed (`f1f11e0`).
  - Learning and portfolio project, foundation for a Business OS, multi-user next.
  - Soft delete (archive) with cascade and no restore screen; owner and timestamps on every record.
  - Pipeline with four open columns and Won/Lost drop zones; cautious stage probabilities (5/10/25/40); late means more than 7 days past the close date.
  - The core daily loop is logging a call and setting a follow-up; it wins any trade-off with polish.
  - Data rules, first-run experience, global search, shortcuts, empty states, and a reset command that confirms and backs up first.
- `docs/PLAN.md`: architecture, libraries, data model, API, nine milestones, testing approach and risks.

## In progress

- Design stage: `docs/spec.md`, the detailed behaviour of every screen, field and endpoint, written from the intent and the plan.

## Next

- Review `docs/spec.md` and settle the decisions at its end.
- Settle the three decisions at the end of `docs/PLAN.md` (money as cents, Tailwind with Radix, dashboard last).
- Then start milestone 1, the skeleton.
