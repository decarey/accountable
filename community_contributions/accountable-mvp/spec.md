# Spec: the Accountable MVP

This spec turns `docs/intent.md` into requirements and a design that `docs/plan.md` can be built from. If the two disagree, intent.md wins, except where a concern below has been decided otherwise. The chosen mockup is recorded in section 5, and section 2 follows it.

## Concerns

These were raised when the spec was drafted, and each recommendation was agreed on 2026-11-19. The rest of the spec follows them.

1. **The sample data covers all of last year, and there's more of it.**
   - **Decision:** the data starts on January 1 of last year, or 15 months back if that's earlier. It has about 25 organizations, 80 contacts, 140 deals (about 40 open, 70 won and 30 lost) and 350 activities. Wins rise over time, like a growing business, to about one a week in recent quarters.
   - **Why:** 80 deals over 15 months gives only about two wins a month, so most weeks on a quarter chart would be empty. And 15 months back from 2026-11-19 only reaches August 2025, which would leave "Last year" empty from January to July.

2. **The Won and Lost columns show this quarter only.**
   - **Decision:** each has a link to the rest in Deals. Their column totals cover this quarter too, and say so. The board's own totals count open deals only.
   - **Why:** otherwise every deal ever closed would sit on the board, with 70 cards in Won from the sample data alone.

3. **The funnel shows the value in each open stage.**
   - **Decision:** for New to Negotiation, each stage shows its value, deal count and expected revenue.
   - **Why:** "how much value reaches each stage" could also mean the value at that stage or later. The value in each stage matches the Pipeline's column totals, so the two screens agree.

4. **A deal can be left with no organization.**
   - **Decision:** when its organization is deleted, the deal shows "No organization". The next time it's edited, the form asks for one.
   - **Why:** a deal must have an organization, but deleting an organization unlinks its deals. The alternative, blocking the delete while the organization still has deals, was turned down.

5. **Reopening a won or lost deal.**
   - **Decision:** when a won or lost deal moves back to an open stage:
     - its close date stays as it is, and can be edited
     - its contact stays a customer
     - the move is logged like any other, and the deal takes the new stage's usual probability
   - **Why:** the intent doesn't say what happens in this case.

6. **A one-time setup, then one command.**
   - **Decision:** `docs/STATUS.md` documents the one-time setup: install Node and uv, then run `npm install`. After that, `npm run dev` is the one command every time, and it opens the dashboard in the browser by itself. uv installs the Python side on its own the first time.
   - **Why:** `npm run dev` can't work until Node and uv are installed and `npm install` has run.

7. **A deal's history follows its current main contact.**
   - **Decision:** if a deal's main contact changes, its activities and stage changes move to the new contact's timeline.
   - **Why:** it's the simplest rule, and the full history always stays on the deal itself.

8. **Two small brand adjustments.**
   - **Fonts:** the brand names Google Fonts, but the app must work offline, so the same three fonts are installed as npm packages (Fontsource) and served with the app.
   - **Colors:** Cerulean and Raspberry are too light behind small white text (3.96:1 and 3.62:1, below the 4.5:1 that small text needs). Small text and buttons use darker shades instead, as the brand already does for Sea Green and Marigold (section 2.1).

9. **Google Chrome for the end-to-end tests.** Raised while making the mockups, and settled on 2026-11-20.
   - **Decision:** Google Chrome is installed in WSL (Ubuntu 24.04 on arm64, Chrome 158, from Google's arm64 package), and the end-to-end tests use it through Playwright's `chrome` channel, as `docs/TECH_STACK.md` says. Chrome on Windows is used for the user's own check, as success criterion 8 says, and reaches the app through `localhost`.
   - **Why:** this computer runs Linux on ARM inside WSL, and Chrome wasn't installed there. Google now publishes Chrome for ARM64 Linux, so the tests can run in the same browser the user uses, rather than in Playwright's Chromium. Playwright's own `npx playwright install chrome` refuses Linux on ARM, so Chrome was installed with `apt` instead.

---

## 1. Requirements

### 1.1 Who and where

- **User:** one salesperson, using Chrome on their own computer.
- **Screens:** laptop and desktop, designed at 1440×900 and working down to 1280×800. Light mode only.
- **Runs locally:** no internet needed. Data lives in a SQLite file.
- **Saving:** every change saves as it's made, with no Save-all button. Changes survive a refresh and a restart.

### 1.2 Records

**Organization**

| Field | Type | Rules |
|---|---|---|
| Name | text | Required |
| Website | text | Optional. Shown as a link, with `https://` added if it's missing |
| Industry | text | Optional. Suggests industries already in use |
| Notes | long text | Optional |

**Contact**

| Field | Type | Rules |
|---|---|---|
| Name | text | Required. One field for the full name |
| Email | text | Optional. Must look like an email address |
| Phone | text | Optional. Any format |
| Job title | text | Optional |
| Organization | link | Optional |
| Status | Lead, Qualified or Customer | Required. New contacts start as Lead |

**Deal**

| Field | Type | Rules |
|---|---|---|
| Name | text | Required |
| Organization | link | Required (see concern 4) |
| Main contact | link | Optional. The picker lists the organization's contacts first, then everyone else |
| Stage | New, Qualified, Proposal, Negotiation, Won, Lost | Required. New deals start at New, or at the stage of the column they're added in |
| Value | whole US dollars, 0 or more | Required |
| Probability | whole percent, 0 to 100 | Comes from the stage and can be changed on open deals. Fixed at 100% for Won and 0% for Lost |
| Close date | date | Optional. The expected date while the deal is open, the actual date once it's won or lost |
| Position | number | The deal's place in its pipeline column. Not shown |

**Activity**

| Field | Type | Rules |
|---|---|---|
| Type | Note, Call or Email | Required. Starts as Note |
| Description | long text | Required |
| Related to | one contact or one deal | Set by where the activity is logged |
| When | date and time | Required. Starts as now |
| Follow-up date | date | Optional |
| Done | yes or no | Only applies when there's a follow-up date |

**Stage change.** The app records one each time a deal changes stage: the deal, the old stage, the new stage and when. It can't be edited.

Every record keeps the time it was created and last updated.

### 1.3 Rules

**Stages and probability**

- Usual probabilities: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, Lost 0%. These are fixed.
- A deal can change stage on the board, on its own page or in the edit form. Whichever way it happens, the app does the same four things:
  1. It sets the probability to the new stage's usual one.
  2. It records a stage change, which appears as "Moved from Proposal to Negotiation".
  3. If the new stage is Won or Lost, it sets the close date to today.
  4. If the new stage is Won and the deal has a main contact who isn't a customer yet, it makes them a customer.
- **In the edit form,** changing the stage fills in the new stage's probability. The user can still change it before saving, and what they save is what's kept.
- **A probability set by hand** is kept through edits and moves within a column, and replaced at the next stage change. When a deal's probability differs from its stage's usual one, it shows "Set by hand".
- **Moving a card within its column** changes only its position.
- **A deal created at Won or Lost:**
  - Its close date is today if none is entered.
  - At Won, its main contact becomes a customer.
  - Creating a deal doesn't record a stage change.

**Late deals.** A deal is late when it's open (New to Negotiation) and its close date is before today. It shows "Late" and the number of days in the Deals table, on its card and on its page. A deal with no close date is never late.

**Timelines** (newest first)

- **A deal's timeline:** its activities and stage changes.
- **A contact's timeline:** their own activities, plus the activities and stage changes of every deal they're the main contact on. Each deal entry is labeled with the deal's name.
- **Organizations** have no timeline. Their page lists their contacts and deals.

**Follow-ups**

- An activity with a follow-up date that isn't done is an open follow-up.
- It's overdue when its date is before today. A follow-up due today counts as upcoming and shows "Today".
- It can be marked done on the dashboard or on a timeline, and marked not done again on the timeline.

**Deleting**

| Deleting | Kept, but unlinked | Deleted with it |
|---|---|---|
| Organization | Its contacts and deals, which are left with no organization | Nothing else |
| Contact | The deals they're the main contact on, which are left with no main contact | Their own activities |
| Deal | Its organization and main contact | Its activities and stage changes |
| Activity | Nothing | Nothing else |

The confirmation gives the real counts (section 2.4). A delete can't be undone.

### 1.4 Dashboard figures

**"Today"** is the computer's date. Fiscal years and quarters are calendar years and quarters.

**Periods**

| Period | From | To |
|---|---|---|
| Quarter to date (the default) | First day of this quarter | Today |
| Year to date | January 1 | Today |
| Last quarter | First day of last quarter | Last day of last quarter |
| Last year | January 1 last year | December 31 last year |

**Won figures** follow the period picker:

| Figure | How it's worked out |
|---|---|
| Revenue won | Total value of Won deals whose close date is in the period |
| Deals won | How many of those deals there are |
| Win rate | Deals won ÷ deals won or lost with a close date in the period. Shows "–" when there are none |
| Revenue won chart (line) | Running total through the period. One point a week for quarters, one a month for years. In a to-date period the line stops at today, but the axis runs to the end of the period, so you can see how far through it you are |
| Deals won chart (bars) | Deals won in each week or month |

Weeks run Monday to Sunday. The first and last weeks of a period are cut off at the period's edges. Each week is labeled with its first day.

**Open figures** always show what's open today:

| Figure | How it's worked out |
|---|---|
| Open pipeline | Total value of open deals, and how many there are |
| Expected revenue | Sum of value × probability across open deals, rounded to whole dollars at the end |
| Funnel | For each open stage: its value, deal count and expected revenue (concern 3) |

**Recent activity** shows the 10 latest activities and stage changes up to now, across all records, newest first.

**Follow-ups** shows every overdue follow-up first, then the upcoming ones up to the end of the period the follow-up picker sets: this week (to Sunday), this month or this quarter. Both groups are sorted by date.

### 1.5 Tables

Organizations, Contacts and Deals all behave the same way:

- **Search:** filters as you type, ignores case, and matches the text of any column shown. Typing "proposal" finds deals at Proposal.
- **Sort:** click a heading to sort by it. Click again to reverse. An arrow shows the direction.
- **Count:** the table shows how many rows there are, such as "60 contacts", or "12 of 60 contacts" while filtered.
- **Add:** a "New organization", "New contact" or "New deal" button.
- **Edit and delete:** buttons on every row. Clicking anywhere else on the row opens the record.
- **One page:** all rows are on one page, and the headings stay in view while scrolling. No pagination in the MVP.

| Table | Columns | Starts sorted by |
|---|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals, Open value | Name, A to Z |
| Contacts | Name, Status, Organization, Job title, Email, Phone | Name, A to Z |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Expected revenue, Close date | Close date, soonest first, with undated deals last |

Contacts also have a status filter: All, Lead, Qualified or Customer, each with its count. It works together with the search.

### 1.6 Sample data

- **Dates:** from January 1 of last year to today, or from 15 months back if that's earlier (concern 1). Every date counts back from the day the data is created.
- **Size:** about 25 organizations in several industries, 80 contacts, 140 deals and 350 activities (concern 1).
- **Every case appears:**
  - every contact status and every deal stage
  - a few open deals running late
  - a few probabilities set by hand
- **Consistent with the rules:** the main contact of every won deal is a customer.
- **Wins:** most weeks of this quarter and every month of last year have wins, rising over time. Quarter to date always has at least one win, even on the first day of a quarter.
- **History:** each deal has stage changes leading up to its current stage, so timelines and recent activity show moves.
- **Follow-ups:**
  - some overdue
  - at least one due today
  - some due later this week, later this month and later this quarter, wherever the calendar leaves room
  - some already done
- **Names:** all companies and people are made up.
- **Repeatable:** the data is generated with a fixed random seed, so the same day always gives the same data, and tests can rely on it.
- **Reset:** `npm run seed` wipes the database and refills it. A new database fills itself the first time the app starts.

### 1.7 Formats and quality

- **Dates:** `2026-11-19`. Date and time: `2026-11-19 14:30`, on a 24-hour clock.
- **Money:** `$12,500`, in whole dollars. Chart axes may shorten it to `$150k`; everywhere else it's written out in full.
- **Percentages:** `25%`.
- **Errors:** none in Chrome's console on any screen.
- **Speed:** every screen loads with the sample data in under a second on an ordinary laptop.
- **Keyboard:** forms and dialogs work from the keyboard. Escape closes a dialog, and cards can be moved with the keyboard as well as the mouse.
- **No server:** if the server isn't running, the page says so in plain words (section 2.4).

---

## 2. Design

The mockups will settle the details of the look. This section fixes what every mockup and the build must follow.

### 2.1 Brand applied

**Fonts**

| Font | Used for |
|---|---|
| Instrument Sans | All interface text |
| JetBrains Mono | Money, dates, percentages and counts, in tables, cards and figures |
| Instrument Serif | Sparingly: the dashboard greeting and empty-state messages |

**Colors**

| Token | Value | Use |
|---|---|---|
| `page` | `#F0F4F5` | Page background |
| `panel` | `#FFFFFF` | Panels, cards, dialogs and tables |
| `ink` | Midnight `#073B4C` | Text and headings |
| `ink-muted` | `#4F6D77` | Labels and secondary text. Passes small-text contrast on both backgrounds |
| `sea-green` | `#06D6A0`, Midnight text | Main buttons, active navigation, the revenue chart |
| `sea-green-text` | `#05775A` | Sea Green as text or links |
| `marigold` | `#FFC145`, Midnight text | Qualified stage and status |
| `marigold-text` | `#8A5D00` | Marigold as text |
| `coral` | `#F78C6B`, Midnight text | Proposal stage |
| `coral-text` | `#B44A2A` | Coral as text |
| `cerulean` | `#118AB2`, white text at 16px bold or larger | Negotiation stage |
| `cerulean-text` | `#0B6E8F` | Cerulean as text, and as a fill behind small white text |
| `raspberry` | `#EF476F` | Alerts: Late, Overdue |
| `raspberry-text` | `#C42850` | Alert text, and the fill of Delete buttons behind white text |
| `sea-mist` | `#CDD8DB`, Midnight text | Lost stage, Lead status, quiet fills |

**Stage colors.** The four open stages follow the brand's order for things side by side. Raspberry is kept for alerts, so it's never a stage color.

| Stage | Fill | Text |
|---|---|---|
| New | Sea Green | Midnight |
| Qualified | Marigold | Midnight |
| Proposal | Coral | Midnight |
| Negotiation | Cerulean | White |
| Won | Midnight | White |
| Lost | Sea Mist | Midnight |

**Contact status colors.** Lead is Sea Mist, Qualified is Marigold, Customer is Sea Green.

**Charts**

- **Revenue won:** a line in `sea-green-text`, 2.5px wide, over a flat Sea Green tint with no gradient.
- **Deals won:** Midnight bars.
- **Funnel:** stage colors.
- **Gridlines:** pale and horizontal only. Axis labels use `ink-muted`.

**Shapes and spacing**

- **Panels:** rounded (12px), with no outline and no shadow. White on the grey page is enough.
- **Cards:** 8px corners. A card lifts with a soft shadow only while it's dragged.
- **Buttons and inputs:** 8px corners. Inputs are filled `page` grey with no border, and show a 2px Sea Green ring when focused.
- **Spacing:** a 4/8/12/16/24/32px scale.
- **Type sizes:**
  - page titles: 22px semibold. The dashboard has a greeting instead (section 2.3).
  - panel titles: 16px semibold
  - body: 14px. The Pipeline board uses 13px, so more cards fit.
  - small text: 12px
  - headline figures: 30px JetBrains Mono

**Never**

- Borders on one edge, such as a colored stripe on a card or panel, or a line along the top of the page.
- Row dividers in tables. Rows use a faint alternate tint and a hover tint instead.
- Gradient fills.
- Exclamation marks.

**Tone.** Short, plain labels: "New deal", "Log activity", "Mark won", "Mark lost", "Save", "Cancel", "Delete". Money always shows its `$`.

### 2.2 App shell

- **Sidebar:** a narrow icon rail, 84px wide, in Midnight. It's always this width and doesn't collapse or expand.
  - At the top is a 40px Sea Green square with a Midnight "A", standing for Accountable.
  - Each page is an icon with a short label under it, in Sea Mist: Dashboard, Pipeline, Deals, Contacts and Orgs. "Orgs" is short for Organizations, and the full name shows on hover and to screen readers.
  - The current page is a Sea Green rounded square with a Midnight icon and label.
- **Navigation order:** daily use, as above. Icons come from lucide.
- **Content:** 24px padding at the sides. Each page opens with a header row: the title on the left, its actions on the right. There's no top bar.

### 2.3 Screens

**Dashboard.** As in mockup 1 (`docs/mockups/4-chosen-dashboard.png`).

```
+----+-------------------------------------------------------------------------+
| A  | THURSDAY 2026-11-19                                                     |
|    | Good afternoon                                                          |
|[##]|                                                                         |
|Dash| WON     [Quarter to date|Year to date|Last quarter|Last year]           |
|    | +--------------+ +------------+ +------------+  +----------------------+ |
|Pipe| | Revenue won  | | Deals won  | | Win rate   |  | Follow-ups           | |
|    | | $291,500     | | 11         | | 69%        |  | [This week|Month|Q]  | |
|Deal| +--------------+ +------------+ +------------+  | ! OVERDUE . 3        | |
|    | +--------------------------------------------+  | [ ] Send the quote   | |
|Cont| | Revenue won: line, running total by week   |  |     Kiln monitoring  | |
|    | +--------------------------------------------+  | DUE BY SUNDAY . 5    | |
|Orgs| | Deals won: bars by week                    |  | [ ] Confirm start    | |
|    | +--------------------------------------------+  +----------------------+ |
|    | OPEN TODAY                   4 deals running late| Recent activity      | |
|    | +---------------------+ +---------------------+  |  (o) Talked through..| |
|    | | Open pipeline       | | Expected revenue    |  |  (>) Moved from ...  | |
|    | | $1,346,500 . 39     | | $470,300            |  |  ...                 | |
|    | +---------------------+ +---------------------+  |                      | |
|    | | Pipeline by stage: centered funnel bars    |  |                      | |
|    | +--------------------------------------------+  +----------------------+ |
+----+-------------------------------------------------------------------------+
```

- **Greeting:** the weekday and date in small JetBrains Mono capitals, then "Good morning", "Good afternoon" or "Good evening" in Instrument Serif, about 40px.
- **Two columns:** the figures and charts on the left. Follow-ups and recent activity on the right, about 400px wide.
- **Two groups on the left,** each under a small grey heading in capitals:
  - **Won** has the period picker on the right of its heading, so it's clear what the picker changes. Below it:
    - three tiles: Revenue won (with the dates the period covers), Deals won (with how many were lost), and Win rate
    - the Revenue won line chart, in its own panel
    - the Deals won bar chart, in its own panel
  - **Open today** has no picker. Its heading says how many deals are running late. Below it:
    - two tiles: Open pipeline (with the number of open deals) and Expected revenue ("Value × probability of close")
    - the funnel
- **Funnel:** a panel titled "Pipeline by stage". Each open stage has a row:
  - on the left: the stage name, its deal count and usual probability
  - in the middle: a centered bar in the stage color, as wide as the stage's share of the largest stage's value
  - on the right: the value, and the expected revenue under it
- **Follow-ups:** the picker sits under the panel title. Then two groups:
  - "Overdue", in `raspberry-text` with an alert icon, with each row showing a Raspberry-tinted chip such as "6 days"
  - "Due by Sunday", "Due by month end" or "Due by quarter end", following the picker, with each row showing its date, or "Today"
  - Each row has a checkbox, the description and the related contact or deal as a link. Rows alternate a faint tint. Ticking a follow-up marks it done, and it leaves the list.
- **Recent activity:** each row has a round icon for the type, the description or "Moved from X to Y", then the record as a link and the date and time. Stage changes have a Sea Green tinted icon.

**Pipeline.** As in mockup 3 (`docs/mockups/4-chosen-pipeline.png`).

```
+----+-------------------------------------------------------------------------+
| A  | Pipeline [39 open deals]                     [Search deals] [+ New deal]|
|    | +---------------------------------------------------------------------+ |
|Dash| | Open pipeline  Expected revenue  Running late  ======|=====|====|=== | |
|    | | $1,346,500     $470,300          4             New 32% Qualified 26% ..| |
|[##]| +---------------------------------------------------------------------+ |
|Pipe| +----------+ +----------+ +----------+ +-----------+ +--------+ +------+ |
|    | |(New) 14 +| |(Qual) 11 | |(Prop) 8  | |(Negot) 6  | |(Won) 11| |(Lost)| |
|Deal| |$432,000  | |$352,000  | |$339,500  | |$223,000   | |$291,500| |$104k | |
|    | |Exp $43,200 |...       | |...       | |...        | |This qtr| |      | |
|Cont| |+--------+| |          | |          | |           | |+------+| |      | |
|    | ||Name    || |          | |          | |           | ||Name  || |      | |
|Orgs| ||Org     || |          | |          | |           | ||$ date|| |      | |
|    | ||$ 10% date |          | |          | |           | |+------+| |      | |
|    | |+--------+| |          | |          | |           | |See all | |      | |
+----+-------------------------------------------------------------------------+
```

- **Header row:** the title, a chip with the number of open deals, a search box and the New deal button.
- **Search:** filters the cards by deal name, organization or contact as you type. The totals still count every deal, and a line under the summary says so: "Showing 5 of 50 deals. Totals include all of them."
- **Summary panel:** open pipeline, expected revenue and the number of deals running late. Beside them is a thin bar split by stage, with each open stage's share of the pipeline value under it, such as "New 32%".
- **Columns:**
  - six columns sharing the width, at least 150px each. Won and Lost are a little narrower than the open stages. If the screen is too narrow, the board scrolls sideways, and it scrolls on its own while a card is dragged near its edge.
  - each column is tinted with its stage color: New 13%, Qualified 17%, Proposal 15%, Negotiation 12%, and Midnight at 8% for Won and 5% for Lost. This is a fill, never a border.
  - each column scrolls on its own, so the board always fits the window.
- **Column headers:** the stage as a filled pill, the deal count, a "+" button, the total value, and the expected revenue. Won and Lost say "This quarter" (concern 2), and end with a "See all in Deals" link.
- **Adding:** the "+" opens the New deal form at that stage. The new card goes to the top of the column.
- **Cards** are white, compact, and have no colored edges.
  - **Open deals:** the name and organization on one line each, cut short with "…" if too long. Then the value, the probability and the close date on one row. A probability set by hand shows a pencil icon and Marigold text, with "Set by hand" on hover. A late deal adds "Late · 5 days" in `raspberry-text` with an alert icon.
  - **Won and Lost:** just the name, value and close date.
  - Clicking a card opens the deal.
- **While dragging:** a gap shows where the card will land. The totals change the moment it drops.

**Tables** (Organizations, Contacts, Deals)

- **Header row:** the title and count, the search box and the New button. Contacts also have their status filter as a segmented control.
- **Row actions:** pencil and bin icon buttons at the end of each row, labeled for screen readers, such as "Edit Acme Freight".
- **Badges:** stages and statuses show as colored pills.
- **Figures:** money and dates are right-aligned in JetBrains Mono.

**Organization page**

- **Header:** the name, industry, website link and notes, with Edit and Delete.
- **Totals:** open pipeline, and value won to date.
- **Contacts:** name, status, job title and email.
- **Deals:** name, stage, value and close date.
- **Links:** every contact and deal opens its own page.

**Contact page**

- **Header:** the name, status pill, job title, organization link, email (a mail link) and phone, with Edit and Delete.
- **Left column:** the deals they're the main contact on.
- **Main column:** a "Log activity" box at the top of the timeline. Each entry has:
  - a type icon, the description and the date and time
  - "on deal: X" for deal entries
  - its follow-up and a checkbox, if it has one
  - an edit and delete menu on activities. Stage changes are plain and have no menu.

**Deal page**

- **Header:** the name, stage pill and "Late" if it applies, with Edit and Delete.
- **Stage bar:** six steps, the current one filled. Clicking a step moves the deal there. "Mark won" and "Mark lost" sit beside it.
- **Facts:** value, probability ("Set by hand" when it applies), expected revenue, close date, organization link and main contact link.
- **Timeline:** with a "Log activity" box, the same as on the contact page.

**Forms.** Every add and edit form opens in a dialog over the current page.

- **Labels and errors:** labels sit above the fields. Required fields are marked, and errors show under the field.
- **Saving:** Save stays disabled until the required fields are filled. Saving closes the dialog, and the page updates.

**Log activity box**

- The type, as three buttons: Note, Call or Email.
- The description.
- When, which starts as now.
- An optional follow-up date.
- A Save button.

### 2.4 Interactions and messages

- **Drag and drop:** the card moves at once and the totals update. The save happens in the background. If it fails, the card goes back and a message explains why.
- **Won and Lost:** moving a deal to Won shows a message listing what happened: "Acme renewal won. Close date set to 2026-11-19. Jane Park is now a customer." The last sentence appears only if their status actually changed. Lost works the same way, without the customer part.
- **Messages:** small notices at the bottom right that close by themselves after 4 seconds. They're used for stage changes, deletes and errors. Saving a form gives no message, because the change is visible.
- **Delete confirmations**, with the real counts:
  - "Delete Northwind Logistics? Its 4 contacts and 3 deals will be kept, with no organization."
  - "Delete Jane Park? Their 2 deals will be kept, with no main contact. Their 6 activities will be deleted."
  - "Delete Acme renewal? Its 5 activities and 3 stage changes will be deleted."
  - Each one ends: "This can't be undone." The buttons are Cancel and "Delete organization", "Delete contact" or "Delete deal", in Raspberry.
- **Empty states:** "No follow-ups due by Sunday.", "No deals won in this period yet.", "No activity yet. Log the first one above.", "No contacts match 'xyz'."
- **Loading:** pale placeholder blocks in the shape of the panels.
- **No server:** a banner reading "Can't reach Accountable. Check that `npm run dev` is still running, then refresh."

---

## 3. Technical design

### 3.1 How it fits together

```
Chrome  --  React app (Vite, port 5173)  --/api-->  FastAPI (port 8000)  --  SQLAlchemy Core  --  SQLite file
```

- **Running both:** `npm run dev` starts both servers together with `concurrently`. Vite passes `/api` requests on to FastAPI.
- **Where the rules live:** every business rule from 1.3 and 1.4 is in the backend's service layer, with one service for each area: organizations, contacts, deals, activities and the dashboard. Routes only call their own area's service, and never change the data themselves. A deal's stage only changes through one function in the deals service, so the board, the deal page and the edit form all behave the same way.
- **What the frontend works out:** only formatting and the board's instant totals, using the same formula as the backend. The server's numbers replace them once the save finishes.
- **Server-only figures:** the API returns each deal's expected revenue, days late and "set by hand" flag ready-made, so there's one source of truth.

### 3.2 Libraries

| Need | Library |
|---|---|
| Pages and links | React Router |
| Server data, caching and instant updates | TanStack Query |
| Tables (search, sort) | TanStack Table |
| Charts | Recharts |
| Drag and drop, including the keyboard | dnd-kit |
| Forms and validation | React Hook Form with Zod |
| Dialogs, menus, select boxes and popovers | Radix UI primitives |
| Icons | lucide-react |
| Messages | Sonner |
| Dates | date-fns |
| Fonts, served offline | Fontsource |
| Styling | CSS Modules, with the color tokens as CSS variables in one file |
| Backend | FastAPI, Pydantic, pydantic-settings, SQLAlchemy Core, Uvicorn |
| Running both servers | concurrently |
| Tests | Vitest with Testing Library, pytest with FastAPI's TestClient, Playwright Test |

### 3.3 Data model

| Table | Columns |
|---|---|
| `organizations` | id, name, website, industry, notes, created_at, updated_at |
| `contacts` | id, name, email, phone, job_title, organization_id (set to empty if the organization is deleted), status, created_at, updated_at |
| `deals` | id, name, organization_id (set to empty), main_contact_id (set to empty), stage, value, probability, close_date, position, created_at, updated_at |
| `activities` | id, type, description, occurred_at, follow_up_date, follow_up_done, contact_id or deal_id (exactly one), created_at, updated_at |
| `stage_changes` | id, deal_id, from_stage, to_stage, changed_at |

- **Deletes:** SQLite's foreign keys are switched on, and the rules module still does each delete step by step in one transaction, so the counts in the confirmation are exactly what happens.
- **Indexes:** on every link column, and on `follow_up_date`.
- **Schema:** the tables are created on startup if they're missing. There's no migration tool in the MVP.
- **Time:** times are stored in UTC and dates as plain dates. "Today" is the computer's local date. Tests can fix "today" with an environment variable.
- **Database file:** `data/accountable.db`, which git ignores. An environment variable points the tests at their own file.

### 3.4 API

All under `/api`, in JSON.

| Call | What it does |
|---|---|
| `GET /organizations` | The list, with counts of contacts and open deals, and open value |
| `GET /organizations/{id}` | One organization, with its contacts and deals |
| `POST /organizations`, `PATCH /organizations/{id}` | Create, update |
| `GET /organizations/{id}/delete-preview` | What a delete would keep and remove, as counts |
| `DELETE /organizations/{id}` | Delete, following the rules |
| The same five calls for `/contacts` and `/deals` | `GET /contacts` takes `?status=` |
| `POST /deals/{id}/move` | Takes `{stage, index}`. Changes the stage, the position or both |
| `GET /contacts/{id}/timeline`, `GET /deals/{id}/timeline` | Activities and stage changes merged, newest first |
| `POST /activities`, `PATCH /activities/{id}`, `DELETE /activities/{id}` | Log, edit, delete, mark a follow-up done |
| `GET /dashboard?period=qtd\|ytd\|last_quarter\|last_year&follow_ups=week\|month\|quarter` | Everything the dashboard shows, in one call |
| `GET /meta` | The stages with their usual probabilities, and today's date |

Bad input returns a 422 with a message for each field. An unknown id returns a 404.

### 3.5 Commands

| Command | What it does |
|---|---|
| `npm install` | Once, after installing Node and uv |
| `npm run dev` | Starts both servers and opens the dashboard in the browser |
| `npm run seed` | Resets the database to fresh sample data |
| `npm test` | Runs pytest, then Vitest, then Playwright, and fails if any of them fails. The end-to-end tests start their own servers on other ports, with their own database |

### 3.6 How each success criterion is tested

| # | Unit tests | End-to-end test |
|---|---|---|
| 1 | Seed: counts, every status and stage, wins in every period | The app opens on the dashboard with data on every screen |
| 2 | Create, update, delete and unlink rules | Add, search, sort, edit and delete on each table, then refresh. Reset with the seed |
| 3 | Status filter on the contacts list | Filter contacts by status. Linked records show on each record's page |
| 4 | Move: stage, position and probability reset. A probability set by hand survives an edit | Drag to another column and within a column, refresh, and check the totals and the deals table |
| 5 | Timeline merging, including deal entries on the contact | Log an activity and a follow-up, then see them on the deal and the contact |
| 6 | Period edges, week cut-offs, the follow-up range on a Sunday, Won side effects | Mark a deal won, then check the dashboard figures and the contact's status |
| 7, 8 | Formatting helpers | A screenshot of every screen and a console-error check on every page. Then the agent's pass in Chrome, then yours |

---

## 4. Not in the MVP

Beyond the list in `intent.md`, these were considered and left out:

- **Comparisons with the previous period** on the dashboard, such as "+12% vs last quarter." They're left out to keep the figures easy to check, and are easy to add later.
- Pagination, saved filters and a stage filter on Deals. Search already matches stage names.
- Undo after a delete, bulk edit and bulk delete.
- A search across the whole app.
- Editing the stages' usual probabilities.
- A timeline for organizations.
- A database migration tool. That comes with Supabase.

## 5. Chosen mockup

Three mockups were made on 2026-11-19. The look combines parts of two of them, chosen on 2026-11-20:

| Part | Taken from | What it brings |
|---|---|---|
| Sidebar | Mockup 3, Compact console | A narrow Midnight icon rail with labels, leaving more width for the pages |
| Dashboard | Mockup 1, Midnight rail | The calm two-column layout: won figures and charts under their period picker, then what's open today, with follow-ups and recent activity beside them |
| Pipeline | Mockup 3, Compact console | Stage-tinted columns, compact cards, a summary panel with the split of the pipeline by stage, and search |

Mockup 4, `docs/mockups/4-chosen.html`, puts the three together, with screenshots beside it. It was chosen as the final design on 2026-11-20. It's the reference for the build and for comparing the app with the design at Test. Mockups 1 to 3 stay as the record of the options.

Not taken: mockup 2 (Open ledger), with its dark hero panel and split-bar pipeline. Mockup 3's dashboard, with its figure tiles with small charts and its funnel drawn as trapezoids. And the wide sidebar of mockups 1 and 2.
