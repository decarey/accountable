# Decisions

How the build reads `docs/spec.md`. The spec is frozen (as committed in `ec69874`) and is never edited. This file records the calls made where the spec is silent, unclear or inconsistent. It never overrides the spec. Where a call affects behaviour, the code or test names its entry here (for example `AMB-12`).

Four sections: resolved decisions (`DEC`), ambiguities and my reading (`AMB`), conflicts (`CON`), and spec gaps and suggested changes (`GAP`). New entries take the next free number in their group.

## 1. Resolved decisions

These are the spec's section 9 items. Each takes the as-specced or recommended option.

| ID | Decision | Resolved as |
| --- | --- | --- |
| `DEC1` | Funnel meaning | A deal counts at every stage it has reached, using stage history (see `AMB-5` for the exact rule) |
| `DEC2` | Delete wording | "Archive" on the confirmation button and dialog. The row icon button is labelled "Delete" in its tooltip and accessible name, because spec `T4` calls it that and the intent says "delete". The dialog says it is hidden but kept |
| `DEC3` | Won-this-month figure, 12-month window | Kept as specced (`D2`, `D3`) |
| `DEC4` | Shortcuts | `/` and `Cmd/Ctrl+K` open search, `Q` opens quick-add |
| `DEC5` | Page size | 25 rows. The API accepts `page_size` up to 100 |
| `DEC6` | Money | Integer cents everywhere except where shown |
| `DEC7` | Styling | Tailwind CSS with Radix UI primitives. No component kit |
| `DEC8` | Won and Lost moving back | Allowed. From the deal page stepper and from the edit form, a Won or Lost deal can go back to any open stage. It is placed last in that column and takes that stage's probability |

## 2. Ambiguities and my reading

### Rules and dates

- `AMB-1` **"Today".** (`R2`, `R4`, `A11`, `D6`) Server "today" comes from the request context and defaults to the server's local date, which is the user's date because the app runs on their own computer. Tests fix it. The browser uses its own local date for relative labels such as "Today" and "3 days ago". Alternative: UTC date; rejected because it flips the date in the evening in some time zones.
- `AMB-2` **Date display.** (`R2`) Absolute dates always show the year (`8 Nov 2026`), as the spec's example does. Relative labels are used for dates within 7 days either side of today (`Today`, `Yesterday`, `3 days ago`, `Tomorrow`, `In 3 days`). Older or further dates are absolute. The full date is the hover title. Alternative: relative forever ("45 days ago"); rejected as hard to read.
- `AMB-3` **Timestamps on the wire.** (`R2`, `DB1`) Stored as naive UTC in SQLite and serialised as ISO 8601 with a trailing `Z`, so the browser always parses them as UTC. Plain dates (close date, follow-up date) are `YYYY-MM-DD` strings with no zone.
- `AMB-4` **Rounding of expected revenue.** (`R5`) Half up, in integer arithmetic: `(value_cents * probability + 50) // 100`. Per-deal values are rounded first and totals are the sum of the rounded values, so a total always equals the sum of the rows shown. The same expression is used in SQL for aggregates.
- `AMB-5` **Funnel rule.** (`D4`, `DEC1`, `DB3`) Stage order for the funnel is New, Qualified, Proposal, Negotiation, Won. For each non-archived deal, its "highest stage reached" is the highest rank among every `to_stage` in its history and its current stage, ignoring Lost. A deal counts, with its full `value_cents`, in every band up to and including that stage. A Lost deal counts up to the highest stage it reached before it was lost. A deal moved back from Won to an open stage still counts at Won, because it did reach it. Alternative: current stage only (the other half of `DEC1`).
- `AMB-6` **Which month a deal was won in.** (`D2`, `D3`, `DB3`) A currently Won deal is in the month of its most recent history row with `to_stage = 'Won'`, using that row's `changed_at` converted to the server's local date. It does not use `close_date`. Moving a deal to Won in the app does not change its close date (see `GAP-1`). The seed makes `close_date` and the Won history date agree for won deals. A deal that is no longer Won counts in no month.
- `AMB-7` **Pipeline by stage chart.** (`D5`) "Stacked bars with expected revenue marked": one bar per open stage, two stacked segments. The lower segment is expected revenue and the upper segment is the rest of the open value, so the bar's total height is the open value. The expected revenue figure is labelled on the bar.
- `AMB-8` **"Late flag" column.** (`TC3`, `T9`) The Deals table has no separate Late column. The Late marker sits beside the close date, as `T9` describes, and the date is Raspberry. The API still returns `is_late` on every deal and accepts `late=true` as a filter. Alternative: a standalone column that repeats the marker.
- `AMB-9` **Default sorts and nulls.** (`T2`, `TC1` to `TC3`) Organizations and contacts default to name ascending. Deals default to close date ascending. In any sort, rows with no value in the sort column come last, in both directions. Ties break on `id` so paging is stable.

### Deals and stages

- `AMB-10` **Probability on edit.** (`R6`, `F-DEAL6`, `A5`) On a PATCH that changes the stage: if the request also carries a `probability`, that value is used (the form has already applied the prefill-unless-edited rule); if it doesn't, the new stage's usual probability is used. Stepper clicks, pipeline moves and drops on Won and Lost never send a probability, so they always take the stage's usual one. A PATCH that doesn't change the stage keeps the probability unless one is sent. In the edit form, "edited by hand" means touched during this dialog session.
- `AMB-11` **Stage history on create.** (`DB3`) Creating a deal writes a history row with `from_stage = NULL`. It does not write a timeline entry, because "Moved from nothing to New" says nothing useful. Every later stage change writes a history row and a timeline entry, through `change_stage()`.
- `AMB-12` **Moves inside a column.** (`P3`, `A13`) A move to the deal's current stage only changes position. It writes no history row, no timeline entry and doesn't touch the probability.
- `AMB-13` **Position numbers.** (`A18`) Positions are integers spaced 1,000 apart. A card dropped between two neighbours takes the midpoint. When the gap is below 1, the column is renumbered in place at 1,000 spacing, keeping order. A deal that arrives in a column by any route other than a drag with `before_id` goes last. A new deal created into a column goes last.
- `AMB-14` **Undo on Won or Lost.** (`P4`) Undo is a normal move back to the previous stage with `before_id` set to the card that followed it. Because it goes through the stage rule, the probability returns to that stage's usual value, so a hand-set probability is not restored (`GAP-2`). Both moves appear in the timeline, which is accurate.
- `AMB-15` **Archived contact on a deal.** (`A19`, `R3`) Archiving a contact doesn't archive its deals and doesn't clear `contact_id`, because nothing is erased. The deal API reports the contact as null while the contact is archived, and the deal form shows it empty. A PATCH that doesn't mention the contact leaves the stored value alone.
- `AMB-16` **Changing a contact's organization.** (`A19`) Allowed. Existing deals that name that contact are not re-checked. `A19` applies when a deal is written. See `GAP-3`.

### Activities and timelines

- `AMB-17` **What a timeline shows.** (`A8`, `TL2`, `O1`) A contact's timeline is activities whose `contact_id` is that contact. A deal's is activities whose `deal_id` is that deal, including stage-change entries. An organization's is everything on its contacts or deals, without duplicates. Logging against a deal doesn't also attach the deal's main contact. Entries on an organization page carry a small link naming the contact or deal they belong to, which the spec doesn't mention but the page is unreadable without.
- `AMB-18` **Activities with both a contact and a deal.** (`A9`) Allowed through the API. The quick-add and inline form send only one. Such an activity is archived if either parent is archived.
- `AMB-19` **Archive counts include system entries.** (`T6`, `A7`) "N activities" counts every non-archived activity row, user and stage-change, because they all disappear from the timeline. For an organization, activities are counted once even if they belong to both a contact and a deal of that organization.
- `AMB-20` **Follow-ups.** (`A11`, `D6`) Open follow-up means a non-archived user activity with a follow-up date and `done = false`. Overdue means the date is before today. A follow-up due today is open and not overdue. `days_overdue` is `today - follow_up_date` for overdue ones, otherwise 0. Clearing a follow-up date also resets `done`. Marking done and undoing it use `PATCH /activities/{id}`.
- `AMB-21` **Follow-up presets.** (`F-ACT4`) Tomorrow is today plus 1. In 3 days is today plus 3. Next week is the next Monday strictly after today, so on a Monday it is 7 days ahead.
- `AMB-22` **Recent activity.** (`D7`) The latest 10 non-archived activities, user and stage-change, ordered by `occurred_at` descending, then `id` descending.
- `AMB-23` **Remembered type.** (`F-ACT1`) The last used type is kept in the browser's local storage and defaults to Note.

### Tables, search and navigation

- `AMB-24` **What table search matches.** (`T1`, `A2`) Organizations: name, industry, website. Contacts: name, email, phone, job title, organization name. Deals: name, organization name. Case-insensitive substring match, whitespace trimmed. Numbers and dates are not searched.
- `AMB-25` **Every column sorts.** (`T2`, `TC1` to `TC3`) Every visible column can be sorted server-side, including the computed ones (contact count, open deal count, expected revenue). The API `sort` parameter takes the column's key and rejects unknown keys with 422.
- `AMB-26` **Filters in the URL.** (`T1`, `T2`, `TC2`, `TC3`) The status filter (`?status=`), stage filter (`?stage=`) and late filter (`?late=true`) live in the URL with `q`, `sort`, `order` and `page`, so the dashboard's "running late" link and a refresh both work.
- `AMB-27` **Global search.** (`GS1`, `Q1`, `A15`) Matches the same fields as the table search. An empty query returns the 5 most recently updated records of each type, which is what "recent records" means. The quick-add picker uses the same endpoint and shows only the contact and deal groups.
- `AMB-28` **Shortcuts while a dialog is open.** (`KB1`, `KB2`, `KB6`) `/`, `Cmd/Ctrl+K` and `Q` do nothing while any dialog or the search palette is open, as well as while typing in a field. `Esc` always closes the top one.
- `AMB-29` **Compact tables on record pages.** (`O1`, `C1`) The contact and deal panels on a record page reuse the shared table, with its own local state instead of the URL, so two panels on one page don't fight over `?q=`.
- `AMB-30` **Form field limits.** (`F-ORG2`, `F-CON3`) A web address is accepted when, after `https://` is added if missing, it parses as an http or https URL with a host containing a dot. A phone number is accepted when it contains only digits, spaces and `+ - ( )`, exactly as the spec says. No minimum number of digits is required.

### Data, seed and startup

- `AMB-31` **Default user.** (`R7`, `DB1`) One row in `users`, id 1, name "You", created by the first migration so it exists in any database. The reset command keeps it.
- `AMB-32` **Where the database lives.** (`RS1`) `DATABASE_URL` defaults to `sqlite:///data/accountable.db` under the repository root. The `data/` folder is git-ignored. Backups sit beside it as `accountable.db.backup-YYYYMMDD-HHMMSS`.
- `AMB-33` **First start.** (intent: first run) On startup the backend runs migrations, then loads the sample data if the database had no migration history before this start, which means it is new. It never reseeds an existing database, so changes survive a restart. `npm run seed` is the only way to reset.
- `AMB-34` **Reset mechanics.** (`RS1`) After the backup, the reset drops every table (including Alembic's version table), runs the migrations from scratch, and inserts the default user, settings and sample data. This also clears anything archived. The welcome banner returns, because `welcome_dismissed` is reset.
- `AMB-35` **Sample data arithmetic.** (`SD1`) See `CON-2`. The seed has 27 open deals, 12 won and 6 lost, 45 in all. The seed is deterministic (fixed random seed) and every date is computed from "today", so it always looks current. It also writes history rows for every deal and stage-change timeline entries for the later transitions. Those system entries are in addition to the "about 120" user activities.
- `AMB-36` **Stage history for seeded deals.** (`DB3`, `SD1`) Open deals past New get a history row for each stage up to the current one, dated in the past. Won deals get a row at their win date and Lost deals one at their loss date, both spread over the last 12 months. This makes the funnel and won-by-month reproducible.
- `AMB-37` **Ports and commands.** (`A1`) Dev: backend on 8000, frontend on 5173 with `/api` proxied. Tests: backend on 8100 and frontend on 5174, each with its own database file, so a test run can happen while the dev servers are up.
- `AMB-38` **Frontend tooling versions.** (PLAN 1.6) The registry has newer majors than the plan assumed. TypeScript stays on 5.9: typescript-eslint requires TypeScript below 6.1 and openapi-typescript expects 5.x, so 7.x would break both. TanStack Table is pinned to 8.x when phase 3 needs it, because its 9.x API can't be verified here. Everything else is on its current major (React 19, Vite 8, Vitest 5, ESLint 10, Tailwind 4). Tailwind 4 has no `tailwind.config.ts`; the brand tokens live in `frontend/src/theme/theme.css` as a CSS `@theme` block, and the contrast tests read that same file, so there is no second copy to drift.
- `AMB-39` **Brand colours that fail contrast at small sizes.** (`QB4`, `T9`, `T10`, `D6`) Measured against WCAG AA (4.5:1): Midnight text on Sea Green (6.4), Marigold (7.5) and Coral (5.1) passes. White on Cerulean (3.96) and white on Raspberry (3.62) fails, and so does Raspberry or Cerulean as small text on white. The brand skill already says to darken bright colours for small text on light backgrounds, so the same is done here. The exact brand colours are used for charts, large fills, the active-section marker and anything 18px bold or bigger. Chips, the Late marker and small coloured text use a darkened shade of the same hue: Cerulean `#0F7799`, Raspberry `#C43A5B`, Sea Green ink `#037C5D`, Marigold ink `#8A6825`, Coral ink `#A15B46`. Each pairing is checked by a unit test. Alternative: keep the exact hex on small chips and accept failing `QB4`.
- `AMB-40` **Standard columns on every table.** (`DB1`) `DB1` says every table has `created_at`, `updated_at`, `owner_id` and `archived_at`, and the ER diagram shows `settings` keyed by `key` rather than `id`. Followed literally: all seven tables carry the four columns. `users` has no owner of its own, so its `owner_id` is nullable and null for the default user. `settings` keeps `key` as its primary key and has no `id`. Alternative: leave `users` and `settings` without them.
- `AMB-41` **Stored words.** (`F-DEAL4`, `F-CON6`, `F-ACT1`, `A13`) Stages are stored and sent as the spec spells them: `New`, `Qualified`, `Proposal`, `Negotiation`, `Won`, `Lost`. Contact statuses and activity types and kinds are lowercase, as the intent and the ER diagram spell them: `lead`, `qualified`, `customer`; `note`, `call`, `email`; `user`, `stage_change`. The screens show them capitalised. A database check constraint keeps each column to these values.
- `AMB-42` **Reset when the database file is not SQLite.** (`RS1`) The backup step is only built for a SQLite file. For any other `DATABASE_URL` the command says no backup was made and still asks before deleting.
- `AMB-43` **Two resets in the same second.** (`RS1`) The second backup gets `-2` on the end of its name, so no backup is ever overwritten.
- `AMB-44` **An extra endpoint for industry suggestions.** (`F-ORG3`, `A2`) `F-ORG3` wants suggestions from existing industries, but section 5 lists no endpoint that returns them. Added `GET /api/organizations/industries`, returning the distinct industries of active organizations, sorted. It is read-only and is not used by anything else. Alternative: derive them from the current page of the list, which would miss most of them.
- `AMB-45` **First click on the default sort column.** (`T2`) The list starts sorted by Name ascending, so a first click on Name that "sorts ascending" would change nothing. On the default column the first click goes to descending, the second returns to the default. Every other column goes ascending, descending, default, as written.
- `AMB-46` **Archive pages are not refetched after archiving.** (`A6`, `R8`) When an organization is archived, its own page and its archive preview would only answer "not found", and would flash a not-found message before the screen moves on. They are marked stale, not refetched; everything else the archive touches is refreshed (`api/invalidation.ts`).
- `AMB-47` **Relative dates.** (`R2`) "Relative within 7 days" is read as: Today, Yesterday and Tomorrow, then `N days ago` and `In N days` up to 7 days either side, then the full date. The full date, and the time for timestamps, is the hover text.
- `AMB-48` **Table cells do not wrap, except the main name column.** (`T3`, `T8`) Cells and headings stay on one line so rows keep an even height and paging does not make the table jump. The name column may wrap onto a second line, because the sample data has names over 80 characters and one of those would push the other columns off screen.
- `AMB-49` **A contacts filter by organization.** (`O1`, `A2`) The organization page needs its own contacts, and `A2` lists only `status` as an extra filter. Added an optional `organization_id` query parameter on `GET /contacts`. Searching by the organization's name would also match similarly named ones.

## 3. Conflicts

- `CON-1` **Health path.** `A1` says `GET /health` but `A17` says everything is under `/api`. Followed `A17` and PLAN 1.3: `GET /api/health`.
- `CON-2` **Sample data counts.** `SD1` lists "45 deals: 15 open and spread over all four stages, 12 won and 6 lost, 8 with close dates in the coming months, and 4 late". The groups only add up to 45 if they don't overlap, but "coming months" and "late" can only be open deals. Followed the reading where 15 + 8 + 4 = 27 are open, all spread across the four stages, and 12 + 6 are closed, giving 45. The mock board in section 5.2 shows 15 deals; that is an illustration.
- `CON-3` **Won month: history or close date.** `DB3` says stage history is used for "won in month X". The intent describes a deal's date as "expected or actual close date". Followed `DB3` (`AMB-6`), since `D3` needs a reliable date and a close date can be edited freely.
- `CON-4` **Frozen spec versus the spec's own note and AGENTS.md.** The spec header says "where the two disagree, fix the spec", and `AGENTS.md` says behaviour changes go in the spec first. The instruction for this build overrides both: the spec is read-only and gaps are recorded here.
- `CON-5` **PLAN phase 0 versus the frozen spec.** PLAN phase 0 is "done when the spec has no open decide items", and the matrix says `DEC1` to `DEC8` are "recorded as resolved in the spec". They are resolved in section 1 of this file instead. The spec still lists them as open.
- `CON-6` **Spec says "fix the spec" for ambiguity; intent says it wins when the spec is silent.** Where the spec was silent I used the intent. Where they differed (`CON-3`) I used the spec, as the more specific document.

## 4. Spec gaps and suggested changes

For review later. None of these are built unless noted.

- `GAP-1` **Close date when a deal is won or lost.** Moving a deal to Won or Lost leaves its close date alone, so a deal won today can show a close date in the future, or none. Suggest the stage rule sets `close_date` to today when a deal closes with a later or empty date. Not built, to stay inside the spec.
- `GAP-2` **Undo loses a hand-set probability.** `A13`'s body has no `probability`, so an undo can't restore one (`AMB-14`). Suggest an optional `probability` in the move body, or an undo endpoint.
- `GAP-3` **Contact moves organization.** Deals naming that contact keep a contact from a different organization (`AMB-16`). Suggest either blocking the change when deals exist or clearing the deals' contact.
- `GAP-4` **No IDs for several intent constraints.** One documented command on Mac, Linux and Windows, no internet needed, and persistence after a restart have no IDs. The tests cover them anyway (`persistence.spec`, an external-request check, `scripts/dev.mjs`). Windows and Linux can't be tried on this machine.
- `GAP-5` **Page size.** There is no page-size control. 25 is fixed in the UI.
- `GAP-6` **Archived contact on a deal** has no stated behaviour (`AMB-15`). Suggest a line in `T6` or `A19`.
- `GAP-7` **Timeline entries on an organization page** need a "who or what" label (`AMB-17`). Suggest adding it to `O1`.
- `GAP-9` **Brand skill pairs white text with Cerulean and Raspberry**, which is below AA for small text (`AMB-39`). Suggest the brand skill names a darker shade for small text on those two.
- `GAP-8` **Spec section 0 shows `db.py`**, the layout and PLAN use a `db/` package. The package is what is built.
