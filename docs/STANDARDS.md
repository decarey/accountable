# Coding standards

How I want code written in this repo. `AGENTS.md` says where things go; this says what good code looks like.

## What I like

- Code a person can read top to bottom and follow. Plain names that say what a thing is, short functions that do one job, and no clever tricks.
- One owner for each rule. A business rule lives in one service function, and everything else calls it.
- Copying an existing resource rather than inventing a new shape. Extract shared code only when a third copy shows what is common.
- Small changes that do one thing, with the spec updated first when behaviour changes.
- Tests that prove behaviour a salesperson would notice, named with the spec IDs they cover. A test that fails when the rule breaks is worth more than ten that only raise the line count.
- Errors handled where they happen, with a clear message for the person using the app.
- Comments that say why, not what. If code needs a comment to explain what it does, rewrite the code instead.

## What I won't accept

- Code that does something `docs/spec.md` doesn't describe.
- Business rules in routers, components or SQL scattered across files.
- A feature reaching into another feature's files, or anything that breaks the layering rules.
- Generic base classes, repository layers, event buses or other frameworks we don't need yet.
- `any` in TypeScript, `# type: ignore` or disabled lint rules without a comment saying why.
- Money as floats, or dates handled without thinking about the time zone.
- Dead code, commented-out code, leftover debugging and TODOs with no plan behind them.
- Tests that are skipped, flaky or check nothing, and changes merged with any check failing.
- Secrets, personal data or anything that sends data off this computer.
- New dependencies added without a good reason.

## What good looks like

Someone new can open the repo, find where a feature lives in a minute, and follow a request from the screen to the database without asking anyone. `npm test` passes with nothing skipped, the console is clean, and the change has been tried in a real browser. The diff is small, matches the spec and the plan, and reads like the code around it.
