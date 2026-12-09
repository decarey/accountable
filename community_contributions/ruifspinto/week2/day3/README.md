# Week 2 Day 3: three features built side by side

Three developers on one computer, each in its own worktree with its own coding agent, while the lead prepared `main` first and merged each feature as it finished: **quotes**, **invoices with payments** and **bills**. Then five pieces of work side by side, and a UI check over every page in both modes.

- **Quotes** — a quote on any open deal: product lines, a live preview beside the form, a PDF, five status totals. Accepting it moves the deal to Won at the quote's value.
- **Invoices** — made from a won deal with its lines held to the deal's value, issued and voided, paid in part or in full, three designs for the PDF, and one half of the dashboard's Money section.
- **Bills** — supplier bills with a derived paid/overdue status, a due date that follows the bill date until set by hand, and the spending chart in the other half of Money.

## What is here

- `prepare-day3/intent.md` — the lead's list of what all three features would build or change in shared code, made once before any of them started: the money sums both documents use, atomic quote and invoice numbers, delete holds, the Money section's tabbed home, the shared UI, and test runs that take turns so no more than two `npm run check` runs go at once.
- `quotes/intent.md`, `invoices/intent.md`, `bills/intent.md` — the agreed bar for each feature.

The plans, the reviews and the whole day's record are in my fork:

- Plans: [quotes](https://github.com/RuiFSP/accountable/blob/main/docs/changes/quotes/plan.md), [invoices](https://github.com/RuiFSP/accountable/blob/main/docs/changes/invoices/plan.md), [bills](https://github.com/RuiFSP/accountable/blob/main/docs/changes/bills/plan.md)
- Reviews: [quotes](https://github.com/RuiFSP/accountable/blob/main/docs/changes/quotes/independent-review.md), [invoices](https://github.com/RuiFSP/accountable/blob/main/docs/changes/invoices/independent-review.md), [bills](https://github.com/RuiFSP/accountable/blob/main/docs/changes/bills/independent-review.md), and [the three together](https://github.com/RuiFSP/accountable/blob/main/docs/changes/review/independent-review.md), diffed against the `before-erp` tag
- The build, stage by stage: https://github.com/RuiFSP/accountable

## How I worked

OpenCode with `mimo-v2.6-flash`, one agent per feature in its own worktree, on branches `quotes`, `invoices` and `bills`, after the lead's `prepare` branch had moved the shared code out of the way. Merged as they finished — bills, then quotes, then invoices — renumbering the migrations each branch had taken from the same starting number, and running `npm run check:quick` after every merge, since code that merges cleanly can still fail. Then five pieces side by side: one Money section, the combined review, a refactor to one document renderer behind characterization tests, one story in the sample data, and the cash flow chart.

The reviews earned their keep. Quotes' found a hold count that counted deals instead of quotes and a long PDF that printed a page per cell; bills' found Mark paid showing an optimistic row instead of what the server stored; the combined review found accepting a quote moving a deal's value out from under an invoice's lock, and a due date that stopped following its bill date. Every gate green at the end: `npm run check` passes with 1103 tests (424 backend, 547 frontend, 34 script, 98 end-to-end).
