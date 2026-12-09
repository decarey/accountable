# Spec: the Accountable MVP

This spec turns `docs/intent.md` into requirements and a design for the MVP. The intent decides what the product does and why; this spec decides how it works and how it looks. The look follows the brand skill in `.claude/skills/brand/SKILL.md`, which takes priority over general design guidance. The stack is in `docs/TECH_STACK.md`.

The chosen design is **mockup C, Midnight**: `docs/mockups/c-midnight-dashboard.html` and `docs/mockups/c-midnight-pipeline.html`, with their screenshots. Where this spec and the mockup differ, this spec wins. Screens the mockup doesn't show (tables, record pages, forms) use the same shell, colors, type and shapes.

## Concerns

Each concern has the decision this spec takes, so the build can go ahead. Any of them can be changed before the build starts.

1. **The pipeline board with 1,000 deals.** Over a year, most deals end up Won or Lost, and those two columns could hold hundreds of cards each. That makes the board slow to draw and drag. **Decision:** the board shows every open deal, and the Won and Lost columns show deals closed in the last 90 days, with a "See all in Deals" link at the foot of each. Column totals count the cards shown.
2. **Six stages, five brand colors.** The brand gives Sea Green, Marigold and Coral for three things side by side, then Cerulean and Raspberry. Raspberry is also the alert color, which the app needs for late deals and overdue follow-ups. **Decision:** the four open stages take Sea Green, Marigold, Coral and Cerulean in that order. Won is Midnight and Lost is a neutral grey. Raspberry is kept for alerts only. Where a stage color fills a large area behind white text, as in the Negotiation column header, it uses the darker shade (`cerulean-text`).
3. **Brand colors are too light for small text, and two white-text pairs fail contrast.** Sea Green, Marigold and Coral reach only 1.6 to 2.4:1 on white. White text on Cerulean (3.96:1) and Raspberry (3.62:1) misses the 4.5:1 that small text needs. The brand already says to darken colors for small text. **Decision:** the design tokens below include a darker text shade of each color, at least 4.5:1 on both white and the page background. Small white text sits on the darker Cerulean and Raspberry shades. Large fills, chart marks and badges with Midnight text use the brand colors as they are.
4. **No internet connection.** The brand fonts come from Google Fonts, which needs the internet. **Decision:** the fonts are installed as npm packages (Fontsource) and served by the app.
5. **Duplicates and empty emails.** The intent blocks two contacts with the same email, but doesn't say whether email is required. **Decision:** email is optional; when it's given, it must be unique. Names and emails are compared with spaces trimmed and capitals ignored, so `Acme Ltd` and `acme ltd ` count as the same.
6. **A deal's main contact from another organization.** Nothing stops a deal at Acme having a main contact from Globex. **Decision:** the main contact must belong to the deal's organization when it is chosen. The contact picker lists only that organization's contacts. If the deal's organization changes, the main contact is cleared.
7. **Close dates of won and lost deals.** The dashboard counts revenue won by month, so it needs the date a deal was won. **Decision:** when a deal moves to Won or Lost, its close date becomes today. It can be edited afterwards to correct it.
8. **Editing a closed deal.** Won and Lost are final, but a value or date might still be wrong. **Decision:** a Won or Lost deal can still be edited, except for its stage and its probability, which stay at 100% or 0%. It can be deleted.
9. **Stage-change entries.** The intent says activities can be edited and deleted, but the automatic "Moved from Proposal to Negotiation" entries are history. **Decision:** stage-change entries can't be edited or deleted. They go when their deal is deleted.
10. **Browsers.** The automated tests run in Chrome only. Edge, Safari and Firefox are checked by hand before the MVP is called done.
11. **Serif page titles in the chosen mockup.** Mockup C set every page title in Instrument Serif italic, but the brand keeps Instrument Serif for accents and uses Instrument Sans for headings. **Decision (the student's):** follow the brand. Page titles are Instrument Sans. The serif is used only for the wordmark and the dashboard greeting, which are accents. The mockup has been updated to match.
12. **A dark sidebar in a light-mode MVP.** The intent says light mode. **Decision:** the Midnight sidebar is part of the light-mode design, like a dark header on a light site. Every page's working area stays light, and the sidebar uses the brand's ink for dark backgrounds, Sea Mist. Dark mode for the whole app remains out of scope.

## Users and scope

One salesperson uses Accountable every day on their own laptop or desktop, in a browser. There is no sign-in. The rest of the sales team joins in a later intent.

In scope: the five sections, the four kinds of record, activities and follow-ups, sample data, the reset command, light mode on screens 1280 pixels wide and up (usable down to 1024).

Out of scope, from the intent: sign-in, user accounts or several users; dark mode or a phone layout; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data.

## Records

All records have an id and the date and time they were created and last changed. Dates without a time (close date, follow-up date) are calendar dates in the computer's local time zone.

### Organization

| Field | Rules |
|---|---|
| Name | Required, up to 200 characters, unique (see concern 5) |
| Website | Optional; if given, a web address. Shown as a link that opens in a new tab |
| Industry | Optional, chosen from a fixed list: Software, Manufacturing, Retail, Healthcare, Financial services, Professional services, Education, Logistics, Hospitality, Construction, Other |
| Notes | Optional, up to 5,000 characters |

### Contact

| Field | Rules |
|---|---|
| First name, last name | First name required; last name optional |
| Email | Optional; if given, a valid email address, unique (see concern 5) |
| Phone | Optional, free text |
| Job title | Optional |
| Organization | Optional |
| Status | Required: Lead, Qualified or Customer. New contacts start as Lead |

### Deal

| Field | Rules |
|---|---|
| Name | Required, up to 200 characters |
| Organization | Required |
| Main contact | Optional; must belong to the organization (see concern 6) |
| Stage | Required: New, Qualified, Proposal, Negotiation, Won or Lost |
| Value | Required, US dollars, 0 or more, whole cents |
| Probability of close | Whole percent, 0 to 100. Set from the stage unless changed by hand |
| Close date | Required. Expected for open deals, actual for Won and Lost |
| Position | The card's place within its column on the board |

Usual probability by stage: New 10%, Qualified 20%, Proposal 40%, Negotiation 60%, Won 100%, Lost 0%.

- A new deal takes its stage's usual probability unless one is entered.
- When a deal changes stage, it takes the new stage's usual probability, even if one was set by hand.
- Changing the probability by hand keeps the stage.
- Won and Lost are final: a deal in either can't change stage (concern 8).
- A deal is **late** when it is open (not Won or Lost) and its close date is before today.
- **Expected revenue** of a deal is its value times its probability. Only open deals count towards expected revenue and the open pipeline.

### Activity

| Field | Rules |
|---|---|
| Type | Required: Note, Call, Email or Meeting. Stage-change entries have their own type, which can't be chosen in the form |
| Relates to | Exactly one contact or one deal |
| Description | Required, up to 5,000 characters |
| When | Required, a date and time; defaults to now |
| Follow-up date | Optional |
| Done | Only for activities with a follow-up date; starts as not done |

A **follow-up** is an activity with a follow-up date that isn't done. It is **overdue** when the date is before today, and **upcoming** when it is today or within the next 14 days.

## Rules for linked records

| Deleting | Is blocked when | What happens to linked records |
|---|---|---|
| Organization | It has any deals | Its contacts are kept, with no organization |
| Contact | Never | Its own activities are deleted. Deals where it was the main contact are kept, with no main contact |
| Deal | Never | Its activities, including stage-change entries, are deleted |
| Activity | It is a stage-change entry | Nothing else |

The delete dialog names the record and says, with counts, what will happen. For example: "Delete Jane Cho? Their 6 activities will be deleted. 2 deals will be kept with no main contact." When a delete is blocked, the dialog says why and has no Delete button: "Acme Ltd has 4 deals. Move or delete them first."

## Screens

### The app shell

- A Midnight sidebar on the left, 228 pixels wide and the full height of the window. At the top, the wordmark "Accountable." in Instrument Serif italic, white, with the full stop in Sea Green. Below it, the five sections: Dashboard, Pipeline, Deals, Contacts, Organizations, each with an icon, in Sea Mist. The current section is a solid Sea Green pill with its label in Midnight. At the foot, a small panel (Sea Mist at 8% on Midnight) with the expected revenue of open deals, so it's always in view.
- The main area sits on the page background. Each page has a title in Instrument Sans, a short line under it where useful, and its actions at the top right. There is no bar or line across the top of the page.
- Each section has its own address (`/`, `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`), so the browser's back button and refresh work.
- Small messages ("Deal saved", "Contact deleted") appear at the bottom right for a few seconds.

### Tables (Deals, Contacts, Organizations)

Every table works the same way:

- A search box at the top left. It searches as you type, after a short pause, across the table's text columns.
- Click a column heading to sort by it; click again to reverse. An arrow shows the sort.
- An **Add** button at the top right opens the form for a new record.
- Each row has edit and delete buttons at its right end. Clicking anywhere else on the row opens the record's page.
- 25 rows a page, with page controls and "Showing 26-50 of 312" at the foot. Search, sort and paging happen on the server, so they stay quick at the data volumes in the intent.
- When a search finds nothing, the table says so and offers to clear the search.

| Table | Columns (default sort first) |
|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals, Open pipeline value |
| Contacts | Name, Organization, Job title, Email, Phone, Status. Status filter: All, Lead, Qualified, Customer |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Expected revenue, Close date. Sorted by close date |

Organizations and contacts sort by name by default. On the Deals table, a late deal's close date is in Raspberry text with a "Late" badge.

### Forms

Forms open in a dialog over the current page. Required fields are marked. Errors show under the field they belong to, in words a salesperson understands: "Another contact already has this email: Jane Cho." Save is disabled while saving. Closing a form with unsaved changes asks first.

### Organization page

A header panel with the name, industry, website and notes, and Edit and Delete buttons. Below it, two panels side by side: **Contacts** (name, job title, status) and **Deals** (name, stage, value, close date), each with an Add button that fills in this organization.

### Contact page

A header panel with the name, status, job title, organization (a link), email (a `mailto:` link) and phone, and Edit and Delete buttons. Below it:

- **Deals**: deals where this contact is the main contact.
- **Timeline**: everything that has happened with this contact, newest first. It shows the contact's own activities and those on its deals, each marked with the deal's name. A **Log activity** button opens the activity form for this contact.

### Deal page

A header panel with the name, stage (a colored badge), value, probability, expected revenue, close date (with the Late badge when late), organization and main contact (links), and Edit and Delete buttons. Open deals have a stage selector here as well as on the board. Below it, the **Timeline**, newest first, with a **Log activity** button.

### Timeline entries

Each entry shows an icon for its type, the description, and when it happened ("Today, 14:20", "3 Nov 2026"). An entry with a follow-up shows its date with a Done checkbox; an overdue one shows in Raspberry. Edit and delete appear on hover. Stage-change entries are shorter, with no buttons: "Moved from Proposal to Negotiation".

### Pipeline

- Six columns side by side, left to right: New, Qualified, Proposal, Negotiation, Won, Lost, sharing the width of the main area so all six fit at 1280 pixels without scrolling sideways.
- Each column starts with a solid header block in its stage color, with 14px rounded corners: the stage name in bold with the number of deals in a small pill, the total value in JetBrains Mono, and the expected revenue (or "Last 90 days" for Won and Lost). Text is Midnight on Sea Green, Marigold, Coral and Lost grey, and white on Negotiation (`cerulean-text`) and Won (Midnight).
- At the top right of the page, two small white panels: the total value and the expected revenue of all open deals.
- Each card leads with its value in JetBrains Mono at 18px, then the deal name in bold and the organization in muted text. Its foot has the close date on the left and, on the right, a small ring filled to the probability in the stage's text shade, with the percentage beside it. Dates this year drop the year ("11 Dec"); later years are short ("15 Jan '27").
- A late card shows a clock icon and "Late, 24 Nov" in `raspberry-text` at its foot. It has no colored edge.
- While a card is dragged it tilts slightly and lifts with a stronger shadow, and the place it will land shows as a Sea Green tinted slot with a Sea Green outline.
- Drag a card to another column to change its stage, or up and down to change its place. A card stays exactly where it is dropped, after a refresh too. The figures update the moment the card lands; if saving fails, the card goes back and a message says why.
- Won and Lost cards can be reordered within their column but not dragged out of it. Open cards can be dropped into Won or Lost.
- Each column has an **Add deal** button at its foot that opens the deal form at that stage.
- Clicking a card opens the deal's page.
- Dragging also works with the keyboard: Space to pick up, arrow keys to move, Space to drop.
- Won and Lost show the last 90 days of deals (concern 1).

### Dashboard

The landing page. A greeting, a row of figure tiles, the charts, then the lists.

**Greeting:** "Good morning.", "Good afternoon." or "Good evening." by the time of day, in Instrument Serif italic at 40px. Under it, the date and what needs attention, in plain words: "Wednesday 2 December. 3 follow-ups are overdue and 4 deals are running late." When nothing is overdue or late, it says so. At the top right, **Log activity** (secondary) and **Add deal** (primary).

**Figure tiles,** four across, the first wider than the others:

- **Revenue won, last 12 months**: solid Sea Green, the exact amount ("$1,033,500") with the number of deals won under it.
- **Open pipeline**: solid Marigold, the total value of open deals in short form ("$846K") with the number of open deals.
- **Expected revenue**: solid Coral, the total of open deals' expected revenue in short form, with "Value times probability".
- **Win rate, last 12 months**: white, deals won divided by deals won and lost, with "27 won, 11 lost" and a Sea Green ring filled to the rate.

Text on the colored tiles is Midnight. Short amounts show the exact amount on hover.

**Charts,** in a row: revenue (wide) and the funnel.

- **Revenue won by month**: a line chart over the last 12 months including this one. The line is Midnight with a light Sea Green fill under it. Hovering a month shows a Midnight tooltip with the month and the exact amount.
- **Pipeline funnel**: a tapering funnel, one band per open stage from New at the top to Negotiation at the bottom, each in its stage color. A band's width follows the value in that stage and the stages after it, but never less than half the panel, so every label fits. Each band is labelled with the stage, its value, the number of deals and the expected revenue. Under it, one line: deals won and lost in the last 12 months, and the number of late deals.

**The bottom row,** three panels:

- **Deals won by month**: a bar chart over the same 12 months, with rounded Midnight bars. The current month, still in progress, is Lost grey.
- **Follow-ups**: overdue first (oldest first), then upcoming within the next 14 days (soonest first). Each is a rounded row on the page grey, with a checkbox to mark it done, the description, who or what it relates to (a link) and how late or when it's due ("6 days", "Yesterday", "3 Dec"). Overdue rows have a pale Raspberry tint and their timing in `raspberry-text`. A follow-up is gone from the list once done. The panel title shows how many are overdue.
- **Recent activity**: the 10 latest activities across all records, stage changes included, each a rounded row on the page grey with a round icon for its type, the description, the contact or deal it relates to (a link) and when. Stage changes have a Midnight icon with a Sea Green arrow.

All dashboard figures come from the database each time the page opens, so they reflect a deal marked won or a follow-up added a moment ago.

## Design

### Colors

| Token | Value | Use |
|---|---|---|
| `page` | `#F0F4F5` | Page background |
| `panel` | `#FFFFFF` | Panels, cards, tables, dialogs |
| `ink` | `#073B4C` Midnight | Text and icons, the sidebar, primary buttons |
| `mist` | `#CDD8DB` Sea Mist | Text and icons on the Midnight sidebar |
| `ink-muted` | `#52707C` | Secondary text, column headings, empty states (5.3:1 on white) |
| `line` | `#E3EAEC` | Row dividers inside tables, form field outlines |
| `sea-green` | `#06D6A0` | Current section in the sidebar, revenue tile, New stage, fill under the revenue line, win-rate ring |
| `marigold` | `#FFC145` | Open pipeline tile, Qualified stage |
| `coral` | `#F78C6B` | Expected revenue tile, Proposal stage |
| `cerulean` | `#118AB2` | Negotiation stage, information |
| `raspberry` | `#EF476F` | Late, overdue, delete |
| `won` | `#073B4C` Midnight | Won stage, deals-won bars |
| `lost` | `#A3B4BA` | Lost stage, the current month's deals-won bar |

Darker shades for small text and for fills behind small white text (concern 3), each at least 4.5:1 on white and on the page background:

| Token | Value |
|---|---|
| `sea-green-text` | `#047E5E` |
| `marigold-text` | `#956300` |
| `coral-text` | `#CD390B` |
| `cerulean-text` | `#0F789B` |
| `raspberry-text` | `#D91342` |

Badges use a pale tint of their color (about 15%) with the matching text shade, such as a Late badge in `raspberry-text` on a pale Raspberry tint.

### Type

| Use | Font | Size and weight |
|---|---|---|
| Wordmark in the sidebar | Instrument Serif | 30px, italic |
| Dashboard greeting | Instrument Serif | 40px, italic |
| Page titles | Instrument Sans | 28px, semibold |
| Panel titles | Instrument Sans | 16px, semibold |
| Body, tables, forms | Instrument Sans | 14px, regular |
| Small labels, column headings | Instrument Sans | 12px, medium |
| Figure tiles | JetBrains Mono | 34px, medium |
| Card values on the board | JetBrains Mono | 18px, medium |
| Money, percentages, dates in tables and cards | JetBrains Mono | 12px to 13px, regular |

Instrument Serif is used only for the wordmark and the greeting (concern 11).

Money is always shown with its currency: `$48,500` in tables and cards, `$846K` or `$1.2M` in smaller figure tiles and chart axes, with the exact amount on hover.

### Surfaces and shape

- Panels and figure tiles are 16px rounded; board cards, column headers, list rows and the sidebar's current-section pill are 10px to 14px rounded. None has an outline. White panels and cards have a soft shadow to set them off the page background. Cards being dragged lift with a stronger shadow.
- No border on one edge of a panel or card, and no line across the top of the page (from the brand).
- Gradients only as the light fill under the revenue line.
- Spacing on a 4px grid; 20px between panels, 20px to 24px inside them.
- Buttons are pills, 40px high with fully rounded ends. Primary: Midnight with white text. Secondary: white with a soft shadow and Midnight text. Delete: `raspberry-text` with white text.
- Focus is shown with a 2px Cerulean ring on every control.

### Tone

Plain business English, short labels, no jargon, no exclamation marks. Buttons say what they do: "Add deal", "Log activity", "Delete contact". Empty states say what to do next: "No follow-ups due. Log an activity with a follow-up date to see it here."

## How it is built

The stack is in `docs/TECH_STACK.md`: React, TypeScript and Vite in `frontend/`, FastAPI with SQLAlchemy Core and SQLite in `backend/`.

Suggested libraries, all widely used:

| Need | Library |
|---|---|
| Routing | React Router |
| Fetching and caching data | TanStack Query |
| Tables | TanStack Table |
| Charts | Recharts |
| Drag and drop on the board | dnd-kit |
| Forms and validation | React Hook Form with Zod |
| Icons | Lucide |
| Fonts, served locally | Fontsource packages for the three brand fonts |

### API

JSON under `/api`. List endpoints take `q` (search), `sort`, `order`, `page` and `page_size`, and return the rows with the total count.

| Endpoints | What they do |
|---|---|
| `GET/POST /api/organizations`, `GET/PATCH/DELETE /api/organizations/{id}` | Organizations, with counts of contacts and open deals |
| `GET/POST /api/contacts`, `GET/PATCH/DELETE /api/contacts/{id}` | Contacts; the list also takes `status` |
| `GET/POST /api/deals`, `GET/PATCH/DELETE /api/deals/{id}` | Deals; a stage change through PATCH applies the probability rule and adds the stage-change entry |
| `POST /api/deals/{id}/move` | Moves a card to a stage and a place in its column, in one step |
| `GET /api/pipeline` | The board: each column's cards in order, with counts, totals and expected revenue |
| `GET /api/{contacts or deals}/{id}/timeline` | A record's timeline, newest first |
| `POST /api/activities`, `PATCH/DELETE /api/activities/{id}` | Log, edit, mark done and delete activities |
| `GET /api/{organizations, contacts or deals}/{id}/delete-impact` | What deleting would do, for the dialog |
| `GET /api/dashboard` | Every figure, chart series and list on the dashboard |

The server enforces every rule in this spec, including uniqueness, required links, final stages and blocked deletes, and returns a clear message when one is broken. The frontend checks the same rules in its forms, so the salesperson sees them before saving.

### Data

- One SQLite file, `data/accountable.db`, kept out of git. It is created and filled with sample data the first time the app starts.
- `npm run seed` deletes it and makes a fresh one with sample data.
- The tests use a database of their own, so they never touch this one.

### Sample data

Generated relative to the day it is created, so the dashboard always looks current:

- 25 organizations across at least 8 industries.
- 80 contacts: about a third each of Lead, Qualified and Customer, plus a few with no organization.
- 60 deals: open deals at every open stage with close dates spread over the next 4 months, 5 of them late; Won and Lost deals spread over the past 12 months, with more won than lost, enough to give every month a figure and a visible trend.
- 250 activities of all four types across contacts and deals, with stage-change entries that match each deal's history, 6 follow-ups overdue and 8 due in the next two weeks.
- Realistic but invented names, companies and amounts from $2,000 to $250,000.

## Quality

- **Speed:** with the data volumes in the intent, a table page, a search or a sort answers in under half a second, and the board and dashboard load in under a second on a normal laptop.
- **Browsers:** current desktop Chrome, Edge, Safari and Firefox (concern 10).
- **Accessibility:** text contrast at least 4.5:1, every action works with the keyboard, focus is always visible, form fields have labels, and color is never the only signal (late and overdue also have a badge or word).
- **Errors:** if the server can't be reached or a save fails, the page says so and keeps what the salesperson typed. No errors in the browser console during normal use.

## Security

There is no sign-in in the MVP; it comes in a later intent. Without it, the threats are other devices on the same network, websites open in the same browser that try to call the app on the salesperson's computer, and harmful text typed or pasted into a field. Each rule below answers one of them.

### Only this computer can reach it

- The backend listens on `127.0.0.1` only, and the frontend dev server on `localhost` only, never on all network interfaces.
- The backend accepts a request only when its `Host` header is `127.0.0.1` or `localhost` with the expected port. This stops DNS rebinding, where a website points its own name at the salesperson's computer to get around the browser's same-origin rule.

### Other websites can't read or change its data

- No CORS headers are sent, so the browser blocks other sites from reading any response.
- Every request that changes data (`POST`, `PATCH`, `DELETE`) must have `Content-Type: application/json`. A plain HTML form on another site can't send that without the browser first asking permission, which the backend never gives.
- When a request carries an `Origin` header, it must be the app's own origin; otherwise it is refused with 403.
- The app can't be shown inside a frame on another site (`X-Frame-Options: DENY` and `frame-ancestors 'none'`), which stops click-jacking.

### Everything typed in is checked

- The backend validates every field against the rules under Records: types, lengths, ranges, allowed values and email format. Unknown fields are refused, and request bodies over 1 MB are refused.
- Website addresses must start with `http://` or `https://`. Anything else, such as `javascript:`, is refused on save, and the frontend checks again before making a link. Links open in a new tab with `rel="noopener noreferrer"`.
- Text is always shown as text. React escapes it, and the code never inserts HTML from data.
- Database queries use SQLAlchemy Core with bound parameters, never text built from input. Sort columns come from a fixed list, and `%` and `_` in search text are escaped so they match literally.
- List requests cap `page_size` at 100.

### Responses give nothing away

- Errors return a short message and a field name. Stack traces, SQL and file paths are never sent to the browser.
- API responses send `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store`, and a `Content-Security-Policy` of `default-src 'none'`, since they are data, not pages.
- The frontend sets a Content-Security-Policy that allows only its own scripts, styles, fonts and API, and no other host. Vite's development mode needs inline scripts for reloading, so the strict policy applies to the production build; development allows inline scripts from its own origin only.

### Data, secrets and tests

- The database file stays in `data/`, which git ignores, so contact details are never committed. Logs don't record request bodies.
- There are no secrets in the MVP. If one is added later, it goes in `.env`, which git ignores.
- The test-reset endpoint exists only when tests run, on a test database, and the app refuses to start if it's switched on against the real one.
- `npm run audit` checks the npm and Python libraries for known security problems (`npm audit --omit=dev --audit-level=high` and `pip-audit`). It needs the internet, so it runs before each merge rather than inside `npm test`.

### Ready for sign-in later

Every API route already goes through one shared FastAPI dependency, `current_user`, which returns the single local user for now. Sign-in replaces that one function, and every route is covered without being touched.

## Tests

- **Backend unit tests (pytest):** probability rules, final stages, late and expected revenue, delete rules and blocked deletes, uniqueness, main contact must belong to the organization, dashboard figures against known data, card ordering.
- **Frontend unit tests (Vitest):** money and date formatting, form validation, table and board components.
- **End-to-end tests (Playwright, Chrome):** one for each success criterion in the intent: start on the dashboard; add, search, sort, edit and delete each record; status filter and linked records; drag cards between and within columns and refresh; log activities and follow-ups and mark one done; a deal marked Won changes the dashboard; reset brings back the sample data; a `javascript:` website and a `<script>` in a name are never run.
- **Security tests (pytest):** a request with a foreign `Host` or `Origin` is refused; a write without `Content-Type: application/json` is refused; oversized bodies, unknown fields and bad sort columns are refused; security headers are on every response; errors contain no stack traces; search text with `%`, `_` and quotes is treated literally; the test-reset endpoint can't be switched on against the real database.

## Done when

Every success criterion in `docs/intent.md` is met, `npm test` passes, and someone has used every section and action in a real browser, checked each screen by eye against this spec and the chosen mockup, and seen no errors in the console.
