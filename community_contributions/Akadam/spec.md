# Spec: the Accountable MVP

This spec turns `docs/intent.md` into requirements and a design for the MVP. Where the two disagree, `intent.md` wins and this spec should be fixed. The look follows the `brand` skill.

Each requirement has an ID. The concerns are **C1** to **C13**. The other requirements carry a bold tag such as **2.1c**, **D1**, **T2**, **R3**, **P4**, **N5** or **A6**. Sections that hold one requirement or a design (2.6, 3.1, 3.2 and 4.1 to 4.7) use their section number. `docs/plan.md` traces each ID to the phase that builds it and the tests that prove it, so IDs aren't reused or renumbered. A new requirement takes the next free ID in its section.

## Concerns

These are problems or gaps found while writing the spec. The recommended fix for each was agreed, and the rest of the spec follows it. The technical ones are also in `docs/TECH_STACK.md`.

- **C1. Fonts need the internet.** The brand fonts come from Google Fonts, but the app must work offline. *Decision:* bundle them with the `@fontsource` packages (Instrument Sans, Instrument Serif and JetBrains Mono), so the files ship with the app and nothing is fetched at runtime.
- **C2. Some brand colour pairs fail accessibility contrast.** White text on Cerulean is 3.96:1 and on Raspberry 3.62:1, below the 4.5:1 that WCAG AA asks of normal text, and criterion 9 asks for accessible forms. Sea Green (1.89:1) and Marigold on white also fail the 3:1 needed for thin chart lines and icons. *Decision:* use Cerulean and Raspberry with white text only for large or bold text (buttons at 14px semibold or bigger, badges in bold). Use the darkened text shades in section 4.2 for text, thin lines and icons, and keep the full brand colours for fills: bars, areas, badges and card accents.
- **C3. Six stages, five brand colours, and Raspberry already means "alert".** The brand gives five colours in a fixed order, the pipeline has six stages, and late deals and overdue follow-ups need Raspberry. *Decision:* the open stages take the brand order (New Sea Green, Qualified Marigold, Proposal Coral, Negotiation Cerulean), Won is Midnight, Lost is a neutral grey, and Raspberry is kept only for late, overdue and delete.
- **C4. The funnel needs history the intent doesn't model.** "How much value reaches each stage" means knowing the furthest stage each deal got to, including lost deals. *Decision:* each deal stores a `furthest_stage` (the highest open stage, or Won, it has ever been at), updated on every stage change. The funnel counts deals created in the last 12 months.
- **C5. The automatic stage-change entries need rules.** The intent says they appear by themselves, but not whether they can be edited or deleted. *Decision:* they are activities of a fourth, system type, `stage_change`, linked only to the deal. They can't be edited or deleted on their own, and they go when the deal is deleted.
- **C6. The probability rule is ambiguous in the edit form.** If someone changes both the stage and the probability in one save, which wins? *Decision:* when the stage changes, the probability field updates to the stage's usual value as soon as the stage is picked, and the person can then type over it before saving. What they save is kept.
- **C7. The close date does two jobs.** It is the expected date while a deal is open and the actual date once it's won or lost. *Decision:* keep one field and label it "Expected close" or "Closed on" depending on the stage. Moving a deal from Won or Lost back to an open stage leaves the date as it is.
- **C8. The one command needs Node and uv already installed.** A non-technical user (criterion 1) may not have them. *Decision:* `docs/STATUS.md` lists the two installs with links, for Mac, Linux and Windows, and `npm run dev` checks for both and says plainly what's missing.
- **C9. Sample data goes stale.** Fixed dates would make every follow-up overdue a month later. *Decision:* the seed builds every date relative to the day it runs.
- **C10. A deal's contact may belong to another organization.** The intent doesn't say whether that's allowed. *Decision:* allow it, but list the deal's organization's contacts first in the picker.

These three came out of the mockups in `docs/mockups/`:

- **C11. Six 260px columns don't fit a laptop screen.** At 1440px wide, Won and Lost fall off the right edge. *Decision:* on the pipeline page the sidebar shrinks to an icon rail and the columns stretch to fill the width, with Won and Lost a little narrower (option B).
- **C12. The planned sample data is too small for monthly charts.** With about 8 won and 4 lost deals over 12 months, most months have 0 or 1 of each. *Decision:* about 60 deals: 18 open, 24 won and 18 lost, spread over the 12 months (see 2.6).
- **C13. Coral and Marigold are hard to tell apart**, and the lighter brand colours are faint on white. The palette check puts Coral next to Marigold below the level where full-colour readers can easily separate them, and those two stages sit side by side. *Decision:* every mark in a stage colour also carries the stage's name, as a label, a pill or a key beside it; colour never identifies a stage on its own.

## 1. Scope

In scope: the five sections (Dashboard, Organizations, Contacts, Deals, Pipeline), the four kinds of record, sample data, one command to start the app and one to reset it, for one person on their own computer, in light mode, on a desktop or laptop screen of 1280px wide or more.

Out of scope, as the intent says: sign-in and several users, dark mode, phones, AI, integrations, currencies other than US dollars, extra reports, tags and custom fields, editable stages, and import and export.

## 2. Requirements

### 2.1 Records

**2.1a** The four records, with required fields in bold:

| Record | Fields (required in bold) | Links |
|---|---|---|
| Organization | **name**, website, industry, notes | has many contacts and deals |
| Contact | **name**, email, phone, job title, status (lead, qualified or customer; lead by default) | optional organization |
| Deal | **name**, **stage**, **value** (whole US dollars, 0 or more), probability (0 to 100), close date, position in its column, furthest stage | optional organization, optional main contact |
| Activity | **type** (note, call or email), **description**, **date**, follow-up date, done | a contact, a deal, or both (at least one) |

**2.1b** Every record also has `created_at` and `updated_at`, set when it's created and when it's changed.

Field rules:

- **2.1c** Website and email are checked for a sensible format only when they're filled in.
- **2.1d** Industry is free text, with the industries already in use offered as suggestions.
- **2.1e** A new deal's probability is the usual one for its stage: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, Lost 0%.
- **2.1f** Activities logged from a contact page start linked to that contact, and from a deal page to that deal and its main contact. Either link can be changed or cleared, as long as one remains.
- **2.1g** A won or lost deal's close date is the day it closed, so it's required and can't be after today: "A won or lost deal needs the day it closed." and "A won or lost deal can't close after today." A deal created at Won or Lost with no date still gets today (2.2.2). An open deal's expected close date can be blank or any day. (Added at review: a deal saved as won with no date, or "next week", was missing from the dashboard's revenue, with nothing to say why.)

### 2.2 Stage changes

Whenever a deal's stage changes, whether by drag or in the edit form:

- **2.2.1** Its probability becomes the new stage's usual one (see C6 for the edit form).
- **2.2.2** If the new stage is Won or Lost, its close date becomes today. In the edit form the date fills in with today when Won or Lost is picked, and can be typed over before saving, as the probability can (C6).
- **2.2.3** Its `furthest_stage` is updated.
- **2.2.4** A `stage_change` activity is added, dated now, reading "Moved from Proposal to Negotiation".
- **2.2.5** It goes to the bottom of its new column, unless it was dropped at a particular place.

**2.2.6** Creating a deal isn't a stage change. It adds no stage-change entry, and its `furthest_stage` starts at its own stage, or at New for a deal created at Lost.

### 2.3 Deletes

**2.3a** Deleting always asks first, in a dialog that names the record and says what happens to what it's linked to, with the counts, for example: "Delete Northwind Ltd? Its 4 contacts and 2 deals will be kept, with no organization."

- **2.3b Organization:** its contacts and deals are kept, with no organization.
- **2.3c Contact:** activities linked only to it are deleted. Activities also linked to a deal are kept, linked to the deal only. Deals it's the main contact for are kept, with no main contact.
- **2.3d Deal:** activities linked only to it, including its stage changes, are deleted. Activities also linked to a contact are kept, linked to the contact only.
- **2.3e Activity:** just the activity.

### 2.4 Sections

**Dashboard**, the landing page at `/`:

- **D1** Revenue won: the total won in the last 12 months as the page's largest figure, with the number of deals won and the win rate (won ÷ (won + lost), by count). Beside it, revenue won this month with the change on last month, and the monthly average.
- **D2** Line chart: the running total of revenue won over the last 12 months, by close date, one point per month. Each point's tooltip gives that month's revenue and the total so far.
- **D3** Open pipeline: one bar split by open stage, each part sized by its value, and under it a shorter bar on the same scale split by expected revenue (the sum of value × probability over open deals). The totals sit at the right of each bar. A key under them gives each stage's deal count, usual probability and expected revenue.
- **D4** Funnel: the value of deals that reached each stage, New through Won, for deals created in the last 12 months, drawn as one bar per stage joined by bands, with the share that carried on to the next stage.
- **D5** Bar chart: deals closed per month for the last 12 months, won above a centre line and lost below it.
- **D6** Follow-ups: a column down the right of the page with the number overdue as a Raspberry badge in its heading. Activities with a follow-up date that aren't done, in three groups (Overdue, Today and Coming up), soonest first, each with a "Mark done" checkbox.
- **D7** Recent activity: the 10 newest activities of any type, across the full width in two columns, each linking to its contact or deal.
- **D8** The 12 months: every figure for the last 12 months covers this calendar month and the 11 before it. Closed deals count by close date, from the first day of the earliest month up to today, and the funnel counts deals by the day they were created.

**Organizations, Contacts and Deals** tables:

- **T1** A search box that matches as you type (case-insensitive, on the text columns), sortable columns (click a heading to sort ascending, again for descending), an "Add" button, and Edit and Delete on each row.
- **T2** Clicking a row's name opens the record.
- **T3** Organizations: name, industry, website, number of contacts, number of deals, open deal value.
- **T4** Contacts: name, organization, job title, email, phone, status. A status filter (All, Lead, Qualified, Customer) sits next to the search and combines with it.
- **T5** Deals: name, organization, main contact, stage, value, probability, close date. A late deal (open, with a close date before today) shows a "Late" badge and its date in Raspberry.
- **T6** The search, sort and filter are kept in the URL, so a refresh keeps them.

**Record pages:**

- **R1** Organization (`/organizations/:id`): its details with Edit and Delete, then its contacts and its deals as compact tables, each with an "Add" that starts the new record linked to this organization.
- **R2** Contact (`/contacts/:id`): details, organization (linked), deals they're the main contact for, and the timeline with "Log activity".
- **R3** Deal (`/deals/:id`): details including stage, value, probability, expected revenue and close date (with the Late badge when late), organization and main contact (linked), and the timeline with "Log activity".
- **R4** Timeline: newest first by date. Each entry shows its type icon, description, date, links to the other record when it has both, its follow-up date and done state, and Edit and Delete, except for stage changes.

**Pipeline** (`/pipeline`):

- **P1** Six columns in stage order, all visible on a screen 1280px wide or more: the sidebar shrinks to an icon rail on this page, the four open columns share the width equally, and Won and Lost are about four-fifths as wide.
- **P2** A board summary above the columns shows the open total value, the expected revenue, and the late deals' count and value in Raspberry text.
- **P3** Each open column's header shows the stage as a pill, the number of deals, the total value, the expected revenue, and a thin bar showing the column's share of the open value. Won and Lost show their count and value only.
- **P4** Cards in open columns show the deal name, organization, value, close date, probability (with a short bar in the stage colour) and expected revenue. Late cards carry the Late badge and their date in Raspberry text.
- **P5** Won and Lost list their deals as compact rows (name, organization, value and close date), in their column order like any other column (the sample data starts them newest first). The first 10 show, and "Show all 24" expands the list. Rows are dragged and dropped like cards.
- **P6** Drag a card to any place in any column. The figures update straight away, the move is saved in the background, and if the save fails the card goes back and a message says so.
- **P7** A "+" in each column header opens the new deal form with that stage set. The new card goes at the bottom of the column.
- **P8** Clicking a card opens the deal page.

### 2.5 Non-functional requirements

- **N1 Start:** `npm run dev` starts the backend on port 8000 and the frontend on port 5173, opens nothing by itself, and prints the address. A new database is filled with sample data.
- **N2 Reset:** `npm run seed` replaces all data with fresh sample data.
- **N3 Offline:** nothing is loaded from the internet at runtime, including fonts.
- **N4 Persistence:** every change is saved to SQLite before the screen shows it as done, except pipeline moves, which show first and roll back on failure.
- **N5 Speed:** with the sample data, each API call answers in under 100ms locally and each screen is ready in under 500ms.
- **N6 Keyboard:** every action works by keyboard. Focus is always visible. Dialogs trap focus, close with Escape and return focus to where it was. Pipeline cards can be moved with the keyboard (Space to pick up, arrows to move, Space to drop). Every field has a visible label, and errors are linked to their field.
- **N7 Errors:** the browser console has no errors or warnings in normal use.
- **N8 Tests:** as `docs/TECH_STACK.md` describes, with their own database.

### 2.6 Sample data

About 20 organizations across at least 6 industries; 40 contacts, roughly a third at each status, most with an organization; about 60 deals: 18 open at every open stage, 24 won and 18 lost spread over the past 12 months so that every month has some of each, several open deals expected to close in the next three months and 3 running late; and 80 activities of all three types plus the matching stage changes, with about 5 follow-ups due in the next week and 4 overdue. Names, companies and amounts read as real business data, ranging from $2,000 to $150,000.

## 3. Technical design

### 3.1 Libraries

| Need | Library |
|---|---|
| Routing | React Router |
| Server data and caching | TanStack Query |
| Tables | TanStack Table |
| Charts | Recharts |
| Drag and drop | dnd-kit (core and sortable), which includes keyboard dragging |
| Forms and validation | React Hook Form with Zod |
| Dialogs, menus and popovers | Radix UI primitives |
| Icons | Lucide |
| Fonts | `@fontsource/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource/jetbrains-mono` |
| Backend | FastAPI, Pydantic, SQLAlchemy Core, SQLite |
| Running both at once | `concurrently` |

### 3.2 Database

Tables `organizations`, `contacts`, `deals` and `activities`, with the fields in 2.1. Foreign keys are `ON DELETE SET NULL` (contact and deal to organization, deal to main contact, activity to contact and to deal). Deleting a contact or deal first deletes the activities that would be left with no links, in the same transaction. `deals.position` is an integer within its stage; a move renumbers the column it leaves and the column it joins. Money is a whole number of dollars. Dates and times are stored in date columns and sent as ISO strings. Stage-change activities also store `from_stage` and `to_stage`, which give the timeline's arrow its stage colour.

The database is set by the `DATABASE_URL` setting, which defaults to a SQLite file at `data/accountable.db`. Moving to Postgres later is then a change of setting, and the tests point it at a database of their own.

### 3.3 API

JSON under `/api`. Lists return everything, since the data is small; tables search and sort in the browser.

| ID | Method and path | Purpose |
|---|---|---|
| A1 | `GET/POST /organizations`, `GET/PATCH/DELETE /organizations/{id}` | Organizations, with counts and open value in the list |
| A2 | `GET/POST /contacts`, `GET/PATCH/DELETE /contacts/{id}` | Contacts, with organization name |
| A3 | `GET/POST /deals`, `GET/PATCH/DELETE /deals/{id}` | Deals, with organization and contact names; PATCH applies the rules in 2.2 |
| A4 | `POST /deals/{id}/move` with `{stage, index}` | Pipeline move to a place in a column |
| A5 | `GET /activities?contact_id=&deal_id=`, `POST /activities`, `PATCH/DELETE /activities/{id}` | Timelines and logging; stage changes refuse PATCH and DELETE with 409 |
| A6 | `GET /{kind}/{id}/delete-impact` | The counts for the delete dialog |
| A7 | `GET /dashboard` | Every dashboard figure in one response |
| A8 | `GET /health` | `{"ok": true}` when the API is running |
| A9 | `POST /_test/reset` | Restores the sample data for the end-to-end tests. It exists only when the tests start the API with `ACCOUNTABLE_TEST_RESET=1`, and returns 404 otherwise |

**A10** Errors return `{"detail": "..."}` in plain English: 404 for a missing record, 422 for a bad field (with an `errors` list giving each field's message), and 409 for an edit or delete of a stage change.

## 4. Design

The chosen design is option B in `docs/mockups/` (`option-b-dashboard.html` and `option-b-pipeline.html`, with a screenshot of each). Options A and C are kept there for reference. Where this section and the mockup differ, this section wins.

### 4.1 Principles

Calm and quick to read. White panels on a pale page, Midnight ink, and colour used for meaning (stages, late, money won), not decoration. Numbers line up and are easy to compare. Every screen answers one question first: the dashboard "how are sales going", a table "where is it", a record "what's happening with it", the pipeline "what's moving".

### 4.2 Colour tokens

| Token | Value | Use |
|---|---|---|
| `--page` | `#F0F4F5` | Page background |
| `--panel` | `#FFFFFF` | Panels, cards, tables, dialogs |
| `--ink` | `#073B4C` Midnight | Text, headings, Won stage |
| `--ink-muted` | `#4F6E79` | Secondary text, column headings, axis labels |
| `--line` | `#E1E8EA` | Table row dividers and chart gridlines only (panels have no outline) |
| `--sea-green` | `#06D6A0` | Primary fills: main button, New stage, won revenue |
| `--sea-green-text` | `#037A5C` | Sea Green text, links, thin lines |
| `--marigold` | `#FFC145` | Qualified stage fills |
| `--marigold-text` | `#8A5D00` | Marigold text and thin lines |
| `--coral` | `#F78C6B` | Proposal stage fills |
| `--coral-text` | `#B04A2C` | Coral text and thin lines |
| `--cerulean` | `#118AB2` | Negotiation stage, information |
| `--cerulean-text` | `#0E7396` | Cerulean text, focus ring |
| `--raspberry` | `#EF476F` | Late, overdue and delete fills |
| `--raspberry-text` | `#C42A50` | Late and overdue text, form errors |
| `--lost` | `#9DB0B6` | Lost stage |
| `--strip` | `#E6ECEE` | Pipeline columns, avatar circles |
| Stage tints | New `#CDF7EC`, Qualified `#FFEFCC`, Proposal `#FDE2D9`, Negotiation `#CFE8F0` | The funnel's bands between stages |

Buttons and badges on Sea Green, Marigold and Coral use Midnight text. On Midnight (the Won pill) they use white text. White text on Cerulean or Raspberry passes AA only as large text (18.66px bold or 24px), so badges and buttons with white text use the darker `--cerulean-text` and `--raspberry-text` as their fill: the Negotiation pill, the Lead badge, the Late badge and the delete button. Gradients appear only as a faint fill under the revenue line. A stage colour never appears without the stage's name beside it (C13).

### 4.3 Type

Instrument Sans for everything except: JetBrains Mono for money, percentages, dates in tables and counts, with tabular figures so columns line up; and Instrument Serif for the one accent line on the dashboard ("Good morning. Here's where sales stand.").

| Style | Size / weight |
|---|---|
| Page title | 28px / 600 |
| Section title | 18px / 600 |
| Hero figure (revenue won on the dashboard) | 52px / 500, JetBrains Mono |
| Headline figure (beside the hero, pipeline column totals) | 22 to 24px / 500, JetBrains Mono |
| Summary figure (pipeline board summary) | 18px / 500, JetBrains Mono |
| Body and table text | 14px / 400 |
| Label, column heading | 12px / 600, `--ink-muted` |

Money shows with its currency as `$48,500` in full in tables and forms, and `$1.2M` or `$48.5K` on charts and headline figures, with the full amount in a tooltip. The dashboard says once, at the right of its header, that all amounts are in US dollars.

### 4.4 Layout

- A fixed sidebar 232px wide on the page background: the Accountable logo and wordmark, then Dashboard, Organizations, Contacts, Deals and Pipeline, each with a Lucide icon, and today's date at the bottom. The current section has a white pill with `--sea-green-text` text.
- On the pipeline page the sidebar is a 72px icon rail: the logo and the five icons, each with its name as a tooltip and as its accessible label.
- The content area has 32px padding and a maximum width of 1440px, except the pipeline, which uses the full width with 24px padding.
- The dashboard sits on a 12-column grid with 16px gaps.
- Each page starts with a header row: title on the left, the primary action ("Add deal") on the right.
- Panels have 12px rounded corners, 24px padding, no outline, and a very soft shadow (`0 1px 2px rgba(7,59,76,.06)`). Spacing follows a 4px grid.

### 4.5 Components

- **Buttons:** primary is Sea Green with Midnight text; secondary is white with Midnight text; destructive is `--raspberry-text` with white text and only appears in delete dialogs. All are 36px high with 8px corners.
- **Stage badge:** a pill in the stage colour with its name, used in tables, record pages, the deals list and the pipeline column headers.
- **Status badge:** Lead in `--cerulean-text`, Qualified in Marigold, Customer in Sea Green.
- **Late badge:** "Late" on `--raspberry-text` with white bold text, plus the date in `--raspberry-text`.
- **Tables:** white panel, 44px rows, row dividers in `--line`, a sort arrow next to the sorted heading, numbers right-aligned in JetBrains Mono. Row actions (Edit, Delete) are icon buttons with labels for screen readers, always visible but quiet until the row is hovered or focused.
- **Search:** a field with a search icon at the top left of each table, placeholder "Search deals".
- **Forms:** open in a side panel 480px wide from the right, so the table stays in view. Labels sit above fields; required fields are marked "Required" next to the label rather than with an asterisk. Save is the primary button; Cancel and Escape close it. Errors appear under the field in `--raspberry-text`.
- **Delete dialog:** centred, title "Delete Northwind Ltd?", the plain-English consequences from 2.3, and the buttons "Cancel" and "Delete organization". Focus starts on Cancel.
- **Toasts:** bottom right, for "Deal saved", "Contact deleted" and for failures ("Couldn't save the move. The deal is back where it was.").
- **Focus:** a 2px `--cerulean-text` ring with 2px offset on every focusable element.
- **Empty states:** one plain line and the add action, for example "No contacts match 'zeta'." or "No activity yet. Log a call, email or note."

### 4.6 Screens

**Dashboard**

```
┌──────────────────────────────────────────────────────────────────────┐
│ Dashboard                                       All amounts in US    │
│ Good morning. Here's where sales stand. (Serif)  dollars             │
├─────────────────────────────────────────────┬────────────────────────┤
│ Revenue won in the last 12 months  Won this │ Follow-ups  [4 overdue]│
│ $664,000  (hero)                   month    │ Overdue                │
│ 24 deals won. 57% of the 42 ...    $96,000  │ [ ] Call Dana ...  late│
│                                    Monthly  │ Today                  │
│ running total, line + soft area    average  │ [ ] Agree terms ...    │
│ ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾  │ Coming up              │
├─────────────────────────────────────────────┤ [ ] Send proposal ...  │
│ Open pipeline                      18 deals │                        │
│ Value    [New|Qualified|Proposal|Negot.] $  │                        │
│ Expected [N|Q|Prop |Negot.]              $  │                        │
│ key: stage, deals at %, expected            │ Log activity           │
├──────────────────────────────┬──────────────┴────────────────────────┤
│ Funnel, last 12 months       │ Deals closed by month                 │
│ ▌▒▒▌▒▒▌▒▒▌▒▒▌  New → Won     │ won above the line, lost below        │
├──────────────────────────────┴───────────────────────────────────────┤
│ Recent activity: 10 newest, in two columns                           │
└──────────────────────────────────────────────────────────────────────┘
```

Chart details: gridlines in `--line`, axis labels in `--ink-muted` 12px, tooltips as small white panels with the full amount, no legend where a direct label will do. The running-total line is drawn in `--sea-green-text` at 2px so it passes contrast, with a point per month and the latest total labelled, over a Sea Green area at 15% opacity. The pipeline strip's parts are 2px apart; parts wide enough carry their value inside, and every part has a tooltip. The funnel's bars are in the stage colours (Won in Midnight), joined by bands in the earlier stage's tint, with the share that carried on written on each band and the value and deal count under each bar. The closed-deals chart uses Sea Green for won and `--lost` for lost, with a legend that says which side is which.

**Tables:** header row (title, Add button), a toolbar (search and, on Contacts, the status filter as a segmented control), then the table panel. A count under the table: "40 contacts".

**Record pages:** a two-column layout. The left column (about 360px) holds a details panel with the fields as label and value pairs, and Edit and Delete at the top; below it the linked records. The right column holds the timeline panel: a "Log activity" button that opens a short inline form (type as three toggle buttons, description, date defaulting to now, optional follow-up date), then the entries on a vertical line, each with a round icon (note, phone, mail, or an arrow in the stage colour for stage changes). Overdue follow-ups on the timeline show their date in `--raspberry-text`.

**Pipeline:**

```
┌──┬─────────────────────────────────────────────────────────────────────┐
│▣ │ Pipeline     [Open pipeline] [Expected revenue] [Late, 3] [Add deal]│
│  ├──────────┬──────────┬──────────┬───────────┬─────────┬──────────────┤
│▤ │(New) 6 + │(Qual) 5 +│(Prop) 4 +│(Negot) 3 +│(Won) 24+│(Lost) 18 +   │
│  │$74K      │$140K     │$165K     │$253K      │$664K    │$412K         │
│▤ │$7.4K exp.│$35K exp. │$82.5K    │$189.8K    │Won, all │Lost, all     │
│  │▬──────── │▬▬─────── │▬▬▬────── │▬▬▬▬▬───── │time     │time          │
│▤ │┌────────┐│          │          │           │┌───────┐│┌───────┐     │
│  ││Name    ││  cards   │          │           ││row $K ││││row $K │     │
│▤ ││Org     ││          │          │           ││row $K ││││row $K │     │
│  ││$18,000 ││          │          │           ││Show   ││││Show   │     │
│  ││10% ▬── ││          │          │           ││all 24 ││││all 18 │     │
│  │└────────┘│          │          │           │└───────┘│└───────┘     │
└──┴──────────┴──────────┴──────────┴───────────┴─────────┴──────────────┘
```

Columns sit on `--strip` with 12px gaps, fill the height of the window, and each scrolls on its own. The summary figures are small white panels; the late one has an alert icon and Raspberry text. Cards are white with 8px corners: the name and organization, the Late badge at the top right when late, then the value in JetBrains Mono beside the close date, then the probability, its bar and the expected revenue. Won and Lost rows sit in one white panel per column, divided by `--line`, with long organization names cut short with an ellipsis. A dragged card lifts with a stronger shadow, and a gap opens where it will land.

### 4.7 Words

Plain business English, short labels, no exclamation marks. Buttons say what they do: "Add contact", "Save deal", "Log activity", "Mark done", "Delete deal". Dates read as "12 Mar 2026" in tables and "Today", "Yesterday" or "In 3 days" for follow-ups, with the full date in a tooltip. Money always carries its `$`.

## 5. Traceability to the success criteria

| Criterion | Covered by |
|---|---|
| 1. Start and land on the dashboard | N1, 2.6, C8 |
| 2. Add, search, sort, edit, delete, persist, reset | 2.3a–2.3e, T1–T6, N1, N2, N4 |
| 3. Status filter and linked records | T4, R1–R3 |
| 4. Pipeline drag, totals, add in column, late | 2.2.1–2.2.5, P1–P8, 3.2 |
| 5. Timelines and follow-ups | 2.2.4, R4, D6 |
| 6. Dashboard figures match | D1–D8, A7, backend tests |
| 7. Sharp, on brand, stunning dashboard | 4.1–4.7 |
| 8. Speed | N5 |
| 9. Keyboard and labels | N6, 4.5 (Focus and Forms) |
| 10. A full working day | the whole spec, checked in the browser walk-through |
| 11. End-to-end check in a real browser | e2e tests plus a manual walk-through before done |
