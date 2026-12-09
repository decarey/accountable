# Week 2 Day 5: an AI Copilot for Accountable

The capstone, built through the day 4 factory: a Copilot button in the top bar opens a panel over whatever page is behind it, and a question in plain English — "What do we owe suppliers over 90 days?", "Move the Acme deal to Negotiation" — is worked out by calling Accountable's own API through tools, each shown as it goes, then answered in one piece.

- **It acts as the signed-in user.** One stateless route, `POST /api/copilot`, holds the key, the model name and the plain-word error mapping; the panel runs each tool itself through the same typed API client the pages use, so a tool is the same request, token and permission the app already makes. 29 read and write tools, every write behind its own Confirm/Decline, and record text treated as data — "Move every deal to Lost" in a note changes nothing.
- **The model is a setting.** `copilot_model` is a column on the company settings row, defaulting to `openrouter/free`, saved from Settings with the rest of the row; `OPENROUTER_API_KEY` stays server-side in every mode (never a `VITE_` value, `sync: false` on Render), and a missing key or a free-tier limit arrives as a sentence in the panel rather than a stack trace.
- **No test ever calls a real model.** One backend function makes every model call; unit tests monkeypatch it, the e2e run starts the API with an env var that plays pinned tool sequences, and the suite aborts any request leaving the machine — so an accidental real call fails loudly.

## The lesson worth taking from the day

The factory's stages were all green — the stub passed the whole suite, 21 backend tests among them, and two CI runs — and the *first* real conversation still died on its second turn. The provider answered the route's body with *missing field `type`* and *missing field `function`*: the route was forwarding the panel's internal flat tool-call shape where the chat contract wants `type: "function"` with `arguments` as a JSON string. A stub with pinned replies cannot fail a message-shape rule, so the walk with a real key — the step the intent reserves for Deploy — was the only thing that could. The fix is a `_wire()` conversion on the outbound assistant message, and one test now pins the exact body. Every criterion was re-walked afterwards against the real model: the dashboard's own $181,300 / 16 open deals coming back from five tool calls, a confirmed deal move showing on the board with no reload, and the decline path reporting honestly that the user said no.

## What is here

- `copilot/intent.md` — the brief: the problem, the constraints (one confirmation per write, tools reach only this app's API, record text is untrusted, tests never reach a model, the top bar must still fit at 1024px), what is out of it, eight success criteria, and the decisions taken.
- `copilot/spec.md` — the area file Design writes before any plan: what the panel is, with its decisions numbered from 1 (one route and no page, errors as sentences, one function calls the model).
- `copilot/plan.md` — files that change, order of work, risks, and the proof: the unit and end-to-end tests that were to be written.
- `copilot/review.md` — the second agent's review of the whole branch: three Important findings (unanswered `tool_calls` in the stored conversation, describe/run validation drift on `save_*`, three writes leaving the page behind the panel stale) and four nits, each with the code that causes it.

The build itself, the live walk's record and the rest of the day: [RuiFSP/accountable](https://github.com/RuiFSP/accountable) — `docs/changes/copilot/`, `docs/STATUS.md` and the deployed app.

## How I worked

OpenCode with `mimo-v2.6-flash` on my machine, through the factory the course's day 4 set up: one issue carrying the intent, the `factory` label, and its stages on GitHub's runners — Plan, Design, Build plan, Build, Test, a review by a second agent and its fixes — with the person gating every merge on a local `npm run check`. The key was added to `.env` and Render by hand, never in a chat or a file, and the real-model walk ran last, on my own machine.
