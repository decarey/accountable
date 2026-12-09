# Accountable MVP: Akadam

My Week 1 Day 3 documents for the Accountable MVP, a sales CRM for one person running locally: dashboard, organizations, contacts, deals and a drag-and-drop pipeline, on React + Vite and FastAPI + SQLite.

- `intent.md`: the intent, after the intent interview
- `spec.md`: requirements with IDs (C1 to C13, then 2.1a, D1, T1, P1, N1, A1 and so on), the technical design and the visual design
- `plan.md`: eight build phases, the risks, and the tests that prove each spec ID
- `REVIEW.md`: the review policy

The design is option B from the mockups: a fixed sidebar that folds to an icon rail on the pipeline, so all six columns fit a 1280px screen. The mockups and their screenshots are in [docs/mockups](https://github.com/Akadam2004/Accountable_vK/tree/main/docs/mockups).

The review against `REVIEW.md` found no Important issues, but it did find small bugs the tests had missed: empty values jumping to the top of a descending sort, two quick pipeline moves undoing each other on screen, and a won deal with no close date, or one in the future, silently missing from the dashboard's revenue. The last one became a new spec rule, 2.1g.

The full build is in my fork: https://github.com/Akadam2004/Accountable_vK
