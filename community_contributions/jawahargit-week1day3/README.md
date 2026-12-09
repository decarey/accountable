# Week 1 Day 3: the Accountable MVP

The documents I wrote while building the Accountable MVP, a sales CRM for one person, through Plan, Design, Build and Test.

- `intent.md`: what to build and why, updated from the interview
- `spec.md`: requirements, screens, design tokens, API, security and tests, using mockup C (Midnight)
- `plan.md`: the files, eight phases of work, risks, and the tests that prove each part
- `REVIEW.md`: the review policy each change is checked against

The build: React, Vite and TypeScript on a FastAPI and SQLite backend, with the dashboard, a drag-and-drop pipeline, tables, record pages and timelines. 109 backend, 60 frontend and 44 end-to-end tests. The review against `REVIEW.md` found one Important bug (a deal added in the Won column was dated a month ahead and left off the dashboard), now fixed.

Code: [jawahargit/accountable](https://github.com/jawahargit/accountable)
