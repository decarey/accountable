# Week 2 Day 4: a software factory, ported to OpenCode

Ed's day 4 runs each change through a factory on GitHub's runners: an issue labeled `factory` becomes a branch, and stages take it through Plan, Design, Build plan, Build, Test, a draft pull request, a review by a second agent, and its fixes — a person gates every merge. His engine is Claude Code, so the day's first job was a port, and then we ran it.

- **The port** — `claude -p` becomes `opencode run --standalone --auto --session <id> --format json`, `CLAUDE_CODE_OAUTH_TOKEN` becomes the `OPENCODE_API_KEY` secret, the model is pinned to `opencode-go/mimo-v2.6-flash`, Playwright MCP is written to the runner's own config, a dev server starts around the Test stage for ui-check, and the turn-end hook steps aside in CI. The nine stage prompts are Ed's, byte for byte.
- **The trial** — issue #1 "Quote to invoice" labeled at 13:50, PR #7 merged at 18:42: seven stages green in about four and a half hours, 37 files built, one Important finding (a button the API would refuse) plus four nits. The fix stage repaired the finding and corrected three spec files. The lead ran the full `npm run check` locally (green) and merged; the syncing agent brought the other open PRs up to date.

## What is here

- `factory-workflow.md` — the guide we wrote afterwards: principles, the stages and their commit checkpoints, how to sequence issues, where to look for what, and the gotchas of the first run.
- `factory/intent.md` — the intent for the port: the problem, the constraints (pinned model, secret never in the repo, prompts untouched), and the decisions taken on its own.
- `factory/plan.md` — the port's plan: every file that changed and the order of work.
- `quote-to-invoice/intent.md` — the trial issue's brief, written the way the factory needs one: self-contained, with the agent's decisions logged at the end.

The rest of the day's record — the plan, the ui-check report and the review — is in my fork: [factory](https://github.com/RuiFSP/accountable/blob/main/docs/changes/factory/plan.md), [quote to invoice](https://github.com/RuiFSP/accountable/blob/main/docs/changes/quote-to-invoice/review.md), and the build itself: https://github.com/RuiFSP/accountable

## How I worked

OpenCode with `mimo-v2.6-flash` for the port on my machine, then GitHub's runners on the same model through the factory's stages, one issue, one branch, one pull request at a time. The merge gate stayed mine: `npm run check` locally, never the factory's green status alone.
