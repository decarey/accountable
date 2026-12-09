# Spec: Accountable

What Accountable is and how it behaves today: who it is for, what each screen shows, what each action does, and the exact rules behind them. This is the authority on behaviour. When the code and this spec disagree, one of them is wrong: decide which, and fix it. A change of behaviour is written here first, then built.

Each change to the product has its own folder, `docs/changes/<branch name>/`, with its `intent.md` (what and why) and `plan.md` (which files, in what order, with what risks and what proof). Those folders are the history of how the product got here. This spec is what it is now, and a change's intent is folded into it when the change is made.

Every requirement carries an ID in backticks, such as `R4` or `A13`. Tests name the IDs they prove, and `scripts/check-trace.mjs` checks that every ID has a test or a manual entry. IDs are never reused or renumbered: if a requirement is dropped, mark it retired and keep its ID. New requirements take the next free number in their group.

Groups: `R` rules, `SH` shell, `KB` keyboard, `T` and `TC` tables, `F-` forms, `D` dashboard, `P` pipeline, `O` `C` `DP` record pages, `TL` timeline, `Q` quick-add, `GS` global search, `A` API, `DB` `SD` `RS` data, seed and reset, `QB` quality bars, `DEC` settled design decisions.

The diagrams are Mermaid, embedded as `mermaid` code blocks so they live next to the text they explain. Wireframes are rough layout sketches, not designs.

## 1. The product

### Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What Accountable is

A business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for one person, running on their own computer: a private CRM that does the everyday essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

It has five sections: a **Dashboard** of how sales are going, a **Pipeline** board of open deals, and tables of **Deals**, **Contacts** and **Organizations**, each opening onto a record page. Every contact and deal has a timeline of what happened and what needs doing next.

### Who uses it

One salesperson, using Accountable on their own computer every day. The rest of the sales team joins later. There is no real customer data to migrate: the sample data is the starting data, and records are entered by hand. No other systems are involved.

### What matters most

- The daily loop must feel effortless: logging a call, note or email on a contact or deal and setting a follow-up, in a few seconds with as few clicks as possible. Where polish and that loop trade off, the loop wins.
- It must not look generic or templated. The brand's fonts, colours and tone are recognisable on every screen, the charts and pipeline carry real personality, and subtle motion (transitions, hover states, small interactions) makes it feel alive without slowing anything down. The brand guidelines (the `brand` skill) take priority over general design guidance.
- It must not be clunky: no needless clicks, awkward forms, slow tables or screens that don't flow into one another.
- The code must be easy for a person to read, follow and maintain, and someone new can find where things live and follow a request from the screen to the database.
- Adding users or ERP later must not mean rewriting what is built. Every record carries created and updated times and an owner, which is a single default user for now. Deletes are archives, so nothing is lost and an audit trail can be built on top later.

### Constraints

- The technology in `docs/TECH_STACK.md`.
- It runs locally with one documented command (`npm run dev`) that works on Mac, Linux and Windows, and needs no internet connection: nothing the app loads leaves the computer.
- Every change is kept: it's still there after a browser refresh and after a restart.
- One documented command (`npm run seed`) resets the data to the sample data, as `RS1` describes.
- Light mode only, for a laptop or desktop screen.

### Not in the product

Sign-in, user accounts or several users; following the device's own dark mode setting, or a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data; a screen to view or restore archived records; making it available beyond the computer it runs on.

### Next

Multi-user: sign-in, ownership and permissions, and a record of who did what. Nothing in the data model may get in its way.

## 2. The big picture

How a request travels from a screen to the database, which is the path the code layout follows (see `AGENTS.md`).

```mermaid
flowchart LR
  subgraph FE["Browser (frontend/)"]
    Screens["Screens<br/>features/"] --> Hooks["Query hooks<br/>api/"]
  end
  subgraph BE["FastAPI (backend/app)"]
    Routers["Routers<br/>HTTP only"] --> Services["Services<br/>business rules"] --> Db["db/<br/>SQLAlchemy Core"]
  end
  Hooks -->|"JSON /api"| Routers
  Db --> SQLite[("SQLite file")]
```

### Four kinds of record

- **Organization**: a company we do business with. Name, website, industry and notes. It has many contacts and many deals.
- **Contact**: a person we deal with. Name, email, phone, job title, the organization they belong to, and a status: lead, qualified or customer. A lead is a contact with the lead status; there is no separate list of leads.
- **Deal**: a potential sale. Name, its organization and main contact, its stage (New, Qualified, Proposal, Negotiation, Won or Lost), its value in US dollars, its probability of close and its expected or actual close date.
- **Activity**: something that happened, or needs to happen, with a contact or deal. Type (note, call or email), the contact or deal it relates to, a description and when it happened, and optionally a follow-up date and whether it's done. Stage changes write their own activities, which are system entries.

## 3. Rules that apply everywhere

- `R1` **Money**: stored and sent as integer cents, always shown with its currency, e.g. `$12,500` or `US$12.5k` in tight spaces (charts, cards). Never a bare number. A deal's value is at most $10,000,000,000.
- `R2` **Dates**: shown as `8 Dec 2026`, always with the year. Timelines and follow-ups use relative labels within 7 days either side of today (Today, Yesterday, Tomorrow, `3 days ago`, `In 3 days`) and the full date beyond that; the full date, and the time for timestamps, is the hover text. Timestamps are stored as UTC and sent as ISO 8601 with a trailing `Z`. Close and follow-up dates are plain `YYYY-MM-DD` dates with no time zone. "Today" on the server is the computer's local date; the browser uses its own local date for relative labels. Close dates, follow-up dates and entry times must fall between 1990 and 2100.
- `R3` **Archive**: deleting is an archive. The record is hidden everywhere in the app but kept in the database with `archived_at` set. Every read filters `archived_at IS NULL` through one shared helper, so archived records never appear in tables, searches, the board, the dashboard or any totals. Archiving cascades in one transaction: an organization takes its contacts, deals and their activities with it; a contact takes its activities; a deal takes its activities. An activity on both a contact and a deal is archived when either is. Archiving a contact doesn't archive or change its deals: while the contact is archived, the deal shows no contact. Archived records don't count as duplicates, so a deleted record can be re-created.
- `R4` **Late**: `stage in (New, Qualified, Proposal, Negotiation)` and `close_date < today - 7 days`. Computed by the API as `is_late`; the UI never recomputes it.
- `R5` **Expected revenue**: `value_cents * probability / 100`, rounded half up to whole cents, computed by the API. Totals are the sum of the rounded figures, so a total always equals the sum of the rows or cards shown.
- `R6` **Stage probabilities**: New 5, Qualified 10, Proposal 25, Negotiation 40, Won 100, Lost 0, deliberately cautious and fixed. A deal takes the new stage's probability on every stage change, unless the same edit also sets a probability by hand. A probability set by hand stays until the stage next changes. Moving to Won or Lost leaves the close date as it was.
- `R7` **Defaults**: every record gets the default user (id 1, "You") as owner, and created and updated times set by the server.
- `R8` **Feedback**: every save shows a short toast. Every list, card and chart has a loading state (skeletons, not spinners) and an error state with a retry button. A screen that fails unexpectedly shows "Something went wrong on this page" with Reload and a link to the dashboard, instead of a blank page; moving to another page clears it.
- `R9` **Tone**: plain business English, short sentences, no jargon, no exclamation marks, as in the brand skill.

## 4. App shell

- `SH1` Left sidebar (white panel on the `#F0F4F5` page in light mode; see `SH6` for dark): wordmark, then Dashboard, Pipeline, Deals, Contacts, Organizations. The current section is marked with Sea Green. At the bottom of the sidebar, a **Quick add** button, a **Search** button and a **Dark mode** button (`SH5`), each showing its shortcut.
- `SH2` Content area: page title in Instrument Serif, actions on the right of the title row, content in rounded panels, white in light mode and black in dark (`SH6`). No outlines and no single-edge borders.
- `SH3` Laptop and desktop only; minimum supported width 1100px, with nothing wider than the window at that width.
- `SH5` Below Search at the bottom of the sidebar, a **Dark mode** button showing its shortcut, `D`. It is a toggle button: pressed in dark mode, not pressed in light mode, and it says so to a screen reader. It switches the whole app at once, with no reload and nothing lost on the page.
- `SH6` **Light and dark mode.** Light mode is the default. The choice is remembered in this browser (not in the database, and not taken from the device's own setting), and a reload or a new tab opens in the remembered mode with no flash of the other one. Light mode looks exactly as it did before dark mode existed, apart from the button. Dark mode uses the brand's dark surfaces: page `#04232E`, black panels and cards, Sea Mist ink. It covers every screen and everything on it: tables, forms, record pages, the pipeline board, the dashboard and its charts, dialogs, the search palette, menus, toasts and the not-found and error pages.

Layout of the shell, with the dashboard as the example:

```mermaid
flowchart LR
  subgraph Sidebar
    direction TB
    logo["<b>Accountable</b>"] ~~~ nav1["Dashboard"] ~~~ nav2["Pipeline"] ~~~ nav3["Deals"] ~~~ nav4["Contacts"] ~~~ nav5["Organizations"] ~~~ qa["Quick add · Q"] ~~~ sr["Search · /"] ~~~ dm["Dark mode · D"]
  end
  subgraph Content["Dashboard"]
    direction TB
    welcome["Welcome banner (until dismissed)"]
    subgraph Figures
      direction LR
      f1["Open pipeline"] ~~~ f2["Expected revenue"] ~~~ f3["Won this month"] ~~~ f4["Running late"]
    end
    subgraph Charts
      direction LR
      c1["Won by month<br/>bars + line"] ~~~ c2["Pipeline funnel"]
    end
    subgraph Middle
      direction LR
      s1["Pipeline by stage"] ~~~ l1["Follow-ups<br/>overdue in red"]
    end
    recent["Recent activity, full width"]
    welcome ~~~ Figures ~~~ Charts ~~~ Middle ~~~ recent
  end
  Sidebar ~~~ Content
```

- `SH4` Routes: `/` dashboard, `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`. An unknown route shows a friendly not-found page with a link home.

### Keyboard

| ID | Key | Action |
| --- | --- | --- |
| `KB1` | `/` or `Cmd/Ctrl+K` | Open global search |
| `KB2` | `Q` | Open quick-add |
| `KB3` | `Esc` | Close the open dialog, palette or menu (the top one). In a text box with no dialog open, it takes the focus out of the box so the shortcuts work again |
| `KB4` | `Enter` | Submit the focused form. A save already under way is not started again |
| `KB5` | `Tab` | Reaches everything, in reading order, with a visible focus ring. Each choice in a filter row is its own Tab stop, chosen with Enter or Space |
| `KB7` | `D` | Switch between light and dark mode (`SH5`) |

`KB6` Single-letter shortcuts (`/`, `Q`, `D`) are ignored while typing in any field, and all shortcuts are ignored while a dialog or the search palette is open. `Cmd/Ctrl+K` is a chord, so it opens search from inside a field too.

## 5. Shared table (Organizations, Contacts, Deals)

- `T1` Search box above the table, filters as you type after 250 ms, case-insensitive substring match on trimmed text, in any alphabet. What it matches: organizations by name, industry and website; contacts by name, email, phone, job title and organization name; deals by name and organization name. Numbers and dates are not searched. Search text is at most 200 characters. The query, and the table's filters, show in the URL (`?q=`, `?status=`, `?stage=`, `?late=true`) so a refresh or a link keeps them.
- `T2` Every column sorts on the server, including counts and expected revenue. Click a heading to sort ascending, again for descending, a third time to return to the default. On the default column the first click goes to descending, since the list already starts ascending. The sorted column shows an arrow. Empty values sort last in both directions; ties break on id so paging is stable. Sorting ignores case and accents, so a name sits with its letter. Sort, order and page live in the URL.
- `T3` Server-side paging, 25 rows per page, with first/previous/next/last, the range ("26 to 50 of 3,412") and no layout jump between pages. Cells stay on one line except the name column, which may wrap. A page outside the range in the URL reads as page 1.
- `T4` Row: click anywhere to open the record's page. The last cell has Edit and Delete icon buttons, which don't open the record.
- `T5` **Add** button top right opens a dialog (see forms). After saving, the table refreshes and the new row is briefly highlighted.
- `T6` **Delete** opens a confirmation naming the record and the counts, e.g. "Archive Acme Ltd? This also archives 4 contacts, 3 deals and 12 activities." The activity count includes stage-change entries and counts each activity once. Buttons: Cancel, and a Raspberry "Archive", with a line saying the record is hidden but kept.
- `T7` **Empty states**: no records at all ("No organizations yet. Add the first one." with the button); no matches ("Nothing matches 'xyz'." with Clear search).
- `T8` Table headers stay visible while scrolling. Keyboard: arrow keys move between rows, `Enter` opens.

### Columns

| ID | Table | Columns (default sort first) |
| --- | --- | --- |
| `TC1` | Organizations | **Name**, Industry, Website, Contacts (count), Open deals (count), Updated |
| `TC2` | Contacts | **Name**, Organization, Job title, Email, Phone, Status (coloured chip), Updated; status filter above the table (All, Lead, Qualified, Customer) |
| `TC3` | Deals | Name, Organization, Stage (chip), Value, Probability, Expected revenue, **Close date** (default sort, soonest first), with the Late marker beside it; stage filter above (All, each stage) and a "Late only" filter |

`T9` Late deals show a Raspberry "Late" marker beside the close date, and the date itself in Raspberry. There is no separate Late column.

### Archiving with a confirmation

```mermaid
sequenceDiagram
  actor U as Salesperson
  participant UI as Table or record page
  participant API
  participant DB as SQLite
  U->>UI: click Delete on "Acme Ltd"
  UI->>API: GET /organizations/7/archive-preview
  API->>DB: count contacts, deals, activities (not archived)
  DB-->>API: 4, 3, 12
  API-->>UI: counts
  UI-->>U: "Archive Acme Ltd? This also archives 4 contacts, 3 deals and 12 activities."
  alt confirms
    U->>UI: Archive
    UI->>API: DELETE /organizations/7
    API->>DB: one transaction: set archived_at on the organization and everything linked
    DB-->>API: ok
    API-->>UI: counts archived
    UI-->>U: toast, row leaves the table
  else cancels
    U->>UI: Cancel
    UI-->>U: nothing changes
  end
```

`T10` Status chip colours: Lead Cerulean, Qualified Marigold, Customer Sea Green. Stage chips: New Cerulean, Qualified Marigold, Proposal Coral, Negotiation Midnight, Won Sea Green, Lost grey. Chips and small coloured text use a darker shade of the same hue where the brand colour fails contrast (Cerulean `#0F7799`, Raspberry `#C43A5B`, Sea Green `#037C5D`, Marigold `#8A6825`, Coral `#A15B46`); the exact brand colours are used for charts, large fills and the active-section marker.

`T11` **Colours in dark mode.** Chips and large fills keep their light-mode colours and text, so a chip reads the same in both modes. Small coloured text on a dark surface uses a lighter shade instead of the darker one: Sea Green `#06D6A0`, Marigold `#FFC145`, Coral `#F78C6B`, Cerulean `#4FB3D9`, Raspberry `#FF7B98`; secondary text is `#8FA9B2`. Midnight is too close to black to show as a fill on a dark surface, so wherever it is a fill (the Negotiation stage in chips, charts and the board, toasts, chart tooltips, the welcome banner, the Quick add button and chosen toggles) dark mode uses Deep Teal `#2A6478`, still with white text, and the logo tile uses it too. Midnight as a line (the Won by month line) uses Sea Mist ink instead. The faint part of a chart bar (the rest of the value) is drawn at 50% strength in dark mode, against 30% in light, so it still shows on black. On Deep Teal, a toast's Sea Green action and icon use `#8FF5D6` and its Coral icon `#FFB59E`.

## 6. Forms

`F-GEN1` One dialog per record type, used for both Add and Edit. Fields validate on blur and again on submit, with the message beside the field. The first invalid field takes focus on a failed submit. Hard checks stop the save; soft warnings say so and let you save anyway. Required fields are kept to a minimum so entering a record is quick. In every text field, control characters are refused (line breaks and tabs are allowed in notes and descriptions), and a value made only of invisible characters counts as empty.

### Organization
| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-ORG1` | Name | Yes | Up to 120 characters; exact duplicate (ignoring case in any alphabet, trimmed, ignoring archived) is refused |
| `F-ORG2` | Website | No | `https://` added if missing; must then be an http or https address with a host containing a dot, and no user name or password. Shown as a link only when it is http or https |
| `F-ORG3` | Industry | No | Free text with suggestions from the industries of active organizations |
| `F-ORG4` | Notes | No | Up to 5,000 characters |

### Contact
| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-CON1` | Name | Yes | Up to 120 characters |
| `F-CON2` | Email | No | Must look like an email, without link parameters (`? & # % , ; < >`, quotes, slashes and brackets are refused; apostrophe and `+` are fine); duplicate (ignoring case, ignoring archived) refused. Empty never conflicts |
| `F-CON3` | Phone | No | Digits, spaces and `+ - ( )` only |
| `F-CON4` | Job title | No | |
| `F-CON5` | Organization | No | Searchable select. Can't be changed or cleared while the contact is the main contact on an active deal of its current organization: "This contact is the main contact on 2 deals with their current organization. Change the contact on those deals first." |
| `F-CON6` | Status | Yes, defaults to Lead | Lead, Qualified, Customer |

### Deal
| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-DEAL1` | Name | Yes | Up to 120 characters |
| `F-DEAL2` | Organization | Yes | Searchable select; "Add new" inline opens the organization dialog |
| `F-DEAL3` | Contact | No | Searchable select, limited to the chosen organization's contacts |
| `F-DEAL4` | Stage | Yes, defaults to New | Six stages |
| `F-DEAL5` | Value | Yes | Dollars and cents; not negative; at most $10,000,000,000 |
| `F-DEAL6` | Probability | No | 0 to 100; prefilled from the stage and re-filled when the stage changes unless edited by hand in this dialog. Sent only when typed in; otherwise the server applies the stage's probability |
| `F-DEAL7` | Close date | No | Date picker. **Soft warning** if an open deal's date is already in the past |

### Activity
| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-ACT1` | Type | Yes | Note, Call, Email; remembers the last used in this browser, starting at Note |
| `F-ACT2` | Description | Yes | Multi-line, up to 2,000 characters |
| `F-ACT3` | When | No | Defaults to now. On the log form it is a quiet "When: now (change)" link that opens a date and time field; the edit form shows it from the start |
| `F-ACT4` | Follow-up | No | Presets Tomorrow (today + 1), In 3 days (today + 3), Next week (the next Monday after today, so 7 days ahead on a Monday), plus a date picker; click a chosen preset again to clear. Clearing the date also clears done; a new date on a done follow-up opens it again |

`F-GEN2` The duplicate message links to the existing record: "A contact with this email already exists: Jo Bloggs."

### Saving a record, including the duplicate rule

```mermaid
flowchart TD
  start([User presses Save or Enter]) --> hard{"Hard checks pass?<br/>required, email, value, probability"}
  hard -- no --> msg["Show a message beside each field<br/>Focus the first invalid field"]
  hard -- yes --> soft{"Soft warning?<br/>e.g. open deal closing in the past"}
  soft -- yes --> anyway{"Save anyway?"}
  anyway -- no --> stop1([Back to the form])
  anyway -- yes --> send
  soft -- no --> send["Send to API"]
  send --> dup{"Exact duplicate?<br/>same email or org name,<br/>ignoring case and archived"}
  dup -- yes --> refuse["409 with existing_id<br/>Message links to the existing record"]
  dup -- no --> save["Save and update timestamps<br/>Toast, close dialog, refresh table"]
```

## 7. Screens

### 7.1 Dashboard
The landing page: how sales are going at a glance. Top to bottom, in panels on a grid:

1. `D1` **Welcome banner** (first run, until dismissed): "This is sample data so you can look around. Reset it any time with `npm run seed`, or start fresh by archiving what you don't need." Dismiss button; the dismissal is stored in the database so it survives a refresh and a restart. The banner waits for the settings, so it never flashes, and doesn't show if they fail to load.
2. `D2` **Four figures**: Open pipeline value, Expected revenue, Won this month (count and value), Deals running late (count, links to Deals filtered to late).
3. `D3` **Won by month** (beside the funnel): bar chart of revenue won, last 12 months, with the count of deals won as a line on a second axis. The legend names each measure with its side, and hover shows both. A deal counts in the month of its most recent move to Won, from stage history, not its close date; a deal no longer Won counts in no month.
4. `D4` **Pipeline funnel**: horizontal bands, one per open stage plus Won, in that order, whose width follows the value that has reached at least that stage. A deal counts with its full value in every band up to the highest stage it has ever reached, from its stage history and current stage, ignoring Lost. A lost deal counts up to where it got; a deal moved back from Won still counts at Won. Names sit beside every band; hover or focus shows deals and share.
5. `D5` **Pipeline by stage** (beside Follow-ups): one bar per open stage, its lower segment expected revenue and its upper segment the rest of the open value, with the expected revenue labelled.
6. `D6` **Follow-ups**: one list of open follow-ups sorted by date, oldest first. Overdue rows have a Raspberry date and "3 days overdue"; one due today is not overdue. Each row: what, who, when, a checkbox to mark done (the row fades, then saves; the toast says "Follow-up marked done." with Undo for 8 seconds; a failed save brings it back), and a click to open its deal, or its contact if it has no deal. Shows 10, with "See all" expanding in place.
7. `D7` **Recent activity** (full width): the latest 10 activities and stage moves across everything, newest first.

`D8` Charts follow the dataviz skill within the brand: stages keep their `T10` colours (with the `T11` changes in dark mode), and each chart carries what colour alone cannot (names beside the bands, a legend, a tooltip, and a table of the numbers for screen readers). Marigold and Coral never sit side by side without a name. Every panel has a one-line empty state.

### 7.2 Pipeline

The open deals as cards on a board, one column per open stage.

```mermaid
flowchart TB
  totals["Board: $184,000 · Expected: $31,200 · 15 deals · Add deal"]
  subgraph Board
    direction LR
    subgraph New["New (4)<br/>$42,000 / exp $2,100"]
      direction TB
      n1["Acme renewal<br/>$12,000 · 5% · 12 Jan"] ~~~ n2["Orbit rollout<br/>$9,500 · 5% · 3 Dec · LATE"] ~~~ n3["+ Add deal"]
    end
    subgraph Qualified["Qualified (4)"]
      direction TB
      q1["Nimbus pilot<br/>$20,000 · 10%"] ~~~ q2["+ Add deal"]
    end
    subgraph Proposal["Proposal (4)"]
      direction TB
      p1["..."] ~~~ p2["+ Add deal"]
    end
    subgraph Negotiation["Negotiation (3)"]
      direction TB
      g1["..."] ~~~ g2["+ Add deal"]
    end
  end
  subgraph Zones["Shown only while dragging"]
    direction LR
    won["Drop here: Won"] ~~~ lost["Drop here: Lost"]
  end
  totals ~~~ Board ~~~ Zones
```

Moving a card:

```mermaid
sequenceDiagram
  actor U as Salesperson
  participant UI as Board (dnd-kit)
  participant Cache as Query cache
  participant API as POST /deals/id/move
  participant DB as SQLite
  U->>UI: drag card, drop in Proposal before card 31
  UI->>Cache: optimistic update, recompute column and board totals
  UI-->>U: card settles, figures change at once
  UI->>API: stage Proposal, before_id 31
  API->>DB: set stage, probability 25, position between neighbours
  API->>DB: insert deal_stage_history row
  API->>DB: insert activity kind stage_change "Moved from Qualified to Proposal"
  DB-->>API: ok
  API-->>UI: fresh /pipeline response
  alt save fails
    UI->>Cache: roll back to the previous board
    UI-->>U: toast "Couldn't move that deal. Try again."
  else saved
    UI->>Cache: replace with the server's board
  end
```

`P8` Dropping on Won or Lost uses the same call with that stage and no `before_id`; the deal then leaves the open board. It stays in the Deals list, the dashboard figures and its timeline.

A deal's life as a state machine:

```mermaid
stateDiagram-v2
  [*] --> New: created (or created in a column)
  state "Open stages" as Open {
    [*] --> New
    New --> Qualified
    Qualified --> Proposal
    Proposal --> Negotiation
  }
  Open --> Open: drag to any other open column, probability follows the stage
  Open --> Won: drop on Won, or stepper
  Open --> Lost: drop on Lost, or stepper
  Won --> Open: back from the deal page or edit form, placed last
  Lost --> Open: back from the deal page or edit form, placed last
  note right of Open
    Late means open and more than 7 days past the close date
  end note
```
- `P1` Four columns (New, Qualified, Proposal, Negotiation), each headed by its name, deal count, total value and expected revenue. A totals strip above the board shows the whole board. Column and board figures are sums of the cards' own rounded figures, so they agree to the cent.
- `P2` A card shows the deal name, organization, value, probability, close date, and a Raspberry "Late" marker when late. Click opens the deal; the drag handle is the whole card with a 5px movement threshold so a click still works.
- `P3` Drag between and within columns with a visible drop position; a card can be dropped anywhere in a column and stays where it was dropped, after a refresh too. A pointer drag is over a column only while the pointer is inside it, so letting go between columns or outside the board changes nothing. Dropping saves the stage and position and updates the figures immediately (optimistic), rolling back with a toast if the save fails. A move within the same column changes only the position: no history, no timeline entry, no change of probability.
- `P4` While dragging, two drop zones, **Won** and **Lost**, slide in below the board and stick to the bottom of the window. Dropping on one closes the deal with that stage; the card animates away. The toast offers Undo for 8 seconds, which moves the deal back to its old stage and place (or last in that column if its neighbour has moved); the probability returns to that stage's usual value.
- `P5` "Add deal" at the foot of each column opens the deal dialog with the stage fixed to that column; the new deal goes last.
- `P6` Empty column: "Nothing in Proposal yet." with the add button.
- `P7` Keyboard: a card can be picked up with `Space`, moved with the arrow keys, and dropped with `Space`; `Esc` puts it back, `Enter` opens the deal, and a screen reader is told where the card is.

### 7.3 Organization page
`O1` Header: name, website link, industry, Edit and Delete. Panels: Notes; Contacts (compact table with Add contact, pre-filled with this organization); Deals (compact table with Add deal); Activity timeline of everything on its contacts and deals, without duplicates, each entry naming the contact or deal it belongs to. The compact tables keep their own search, sort and page, not the URL's.

### 7.4 Contact page
`C1` Header: name, status chip, job title, email and phone as links, organization link, Edit and Delete. Panels: Deals this contact is the main contact on; **Timeline** (below) of the activities logged on this contact.

### 7.5 Deal page
`DP1` Header: name, stage chip, organization and contact links, value, probability, expected revenue, close date, Late marker, Edit and Delete. A stage stepper (New to Negotiation, then Won/Lost buttons) changes the stage in one click, taking the stage's probability. The current stage is marked at full strength in both modes, never faded like a disabled control: the current step and a current Lost in the strong fill with white text, a current Won in Sea Green with Midnight text. Clicking it does nothing. Panel: **Timeline** of the activities logged on this deal, including its stage changes.

### 7.6 Timeline (contact, deal and organization pages)

```mermaid
flowchart TB
  subgraph Deal["Deal: Nimbus pilot · Proposal · $20,000 · 25% · Edit · Delete"]
    direction TB
    stepper["New · Qualified · <b>Proposal</b> · Negotiation · Won · Lost"]
    subgraph Timeline
      direction TB
      form["Note | Call | Email<br/>Spoke to Sam, wants a revised quote<br/>Tomorrow · In 3 days · Next week · pick a date · Log"]
      e1["Call · Today · Sam confirmed budget<br/>Follow up 2 Dec, overdue"]
      e2["Moved from Qualified to Proposal · 3 days ago"]
      e3["Note · 8 Nov · Intro meeting went well<br/>Follow-up done"]
      form ~~~ e1 ~~~ e2 ~~~ e3
    end
    stepper ~~~ Timeline
  end
```

Logging, the daily loop that must stay fastest:

```mermaid
sequenceDiagram
  actor U as Salesperson
  participant Form as Timeline form
  participant Cache as Query cache
  participant API as POST /activities
  participant DB as SQLite
  U->>Form: type a line, pick "Tomorrow"
  U->>Form: Cmd/Ctrl+Enter, or Log
  Form->>Cache: add entry to top of timeline at once, add follow-up to dashboard list
  Form-->>U: form clears, focus stays in the box
  Form->>API: type, description, deal_id, follow_up_date
  API->>DB: insert activity (owner, timestamps)
  DB-->>API: saved row
  API-->>Form: activity with id
  Form->>Cache: swap the temporary entry for the saved one
```

- `TL1` At the top, the **inline log form**, with the record already chosen: type toggle (Note, Call, Email), one text box with focus ready, follow-up presets, and **Log** (`Cmd/Ctrl+Enter` also submits). Logging adds the entry to the top at once with no page change, and takes it off again if the save fails. With the type already set, a call with a follow-up is one typed line and two clicks (a preset, then Log), or the keyboard alone.
- `TL2` Entries newest first: icon by type, text, when, and a follow-up chip (open, overdue in red, or done with a tick). System entries ("Moved from Proposal to Negotiation") are visually quieter and can't be edited or deleted. A timeline shows the latest 500 entries and, when cut, ends with "Showing the latest 500 entries. Older ones are kept but not shown here."
- `TL3` Each user entry has Edit (inline) and Delete (a small confirm, since it archives). Follow-ups can be marked done from the chip; it shows done at once on every timeline holding it and goes back if the save fails.
- `TL4` Empty: "Nothing logged yet. Log the first call." and the form is already focused.

### 7.7 Quick-add
`Q1` A dialog from any screen: a searchable pick of a contact or deal (recent ones first), then the same fields as the inline form. The dialog closes once the server has saved; a failed save keeps what was typed and shows the message in the dialog. The toast reads "Logged on {name}." with an Open contact or Open deal button. It remembers nothing else, and closes with `Esc`.

### 7.8 Global search

`GS1` A command palette (cmdk). Typing searches organizations, contacts and deals together on the server (debounced 150 ms), by the same fields as their tables, grouped by type, up to 5 per group in name order, showing the record's key detail (organization name, email, stage and value). Arrow keys and `Enter` jump to the record. While a newer search is out, the older results are dimmed and can't be chosen. An empty query shows the 5 most recently changed records of each type. No matches: "Nothing found for 'xyz'."

## 8. API contract

`A17` JSON under `/api`. Ids are integers. Errors are `{ "error": { "code", "message", "fields": { name: message } } }` with a 422 for validation, 409 for duplicates (with `existing_id`), 404 when not found or archived, 413 for a body over 1,000,000 bytes, and a `server_error` with a fixed message for anything unexpected. Money is `*_cents` integers on the wire. An id outside 1 to 2,147,483,647 is a 404 in the path and a 422 in a body or filter; a page number is at most 1,000,000. The API answers only to the hosts `127.0.0.1` and `localhost` (plus any in `ALLOWED_HOSTS`), else a 400. Every response, errors included, carries `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and a `default-src 'none'; frame-ancestors 'none'` policy. The interactive API page is off unless `API_DOCS=1`.

| ID | Method and path | Purpose |
| --- | --- | --- |
| `A1` | `GET /api/health` | Liveness for the test runner |
| `A2` | `GET /organizations`, `/contacts`, `/deals` | List with `q`, `sort`, `order`, `page`, `page_size` (up to 100), plus `status` and `organization_id` (contacts), `stage`, `late`, `organization_id` and `contact_id` (deals). An unknown `sort` is a 422. Returns `{ items, total, page, page_size }`. `GET /organizations/industries` gives the distinct industries of active organizations |
| `A3` | `POST` the same paths | Create |
| `A4` | `GET /organizations/{id}` and the others | One record, with linked counts |
| `A5` | `PATCH` the same | Update. Changing a deal's stage goes through the stage rule (`R6`) |
| `A6` | `DELETE` the same | Archive, cascading. Returns the counts archived |
| `A7` | `GET .../{id}/archive-preview` | Counts for the confirmation, without archiving |
| `A8` | `GET /contacts/{id}/activities`, `/deals/{id}/activities`, `/organizations/{id}/activities` | Timeline, newest first, at most 500. Each entry carries its contact and deal as `{ id, name }`, and `overdue` and `days_overdue` |
| `A9` | `POST /activities` | Create, tied to a contact or a deal (at least one). When both are given, the contact's organization must be the deal's, else a 422 on `deal_id` |
| `A10` | `PATCH /activities/{id}`, `DELETE /activities/{id}` | Edit, mark done, archive. A stage-change entry can't be changed (422 on `kind`); `done` without a follow-up date is a 422 |
| `A11` | `GET /follow-ups` | Open follow-ups (user activities with a follow-up date, not done), sorted by date, with `overdue` and `days_overdue`. Returns `{ items, total }`, with an optional `limit` |
| `A12` | `GET /pipeline` | Open deals by column in position order, with column and board totals |
| `A13` | `POST /deals/{id}/move` | Body `{ stage, before_id? }`. Sets stage, probability and position, writes the timeline entry, returns the fresh `/pipeline`. A `before_id` not in the target column is a 422 and nothing changes |
| `A14` | `GET /dashboard` | Every dashboard figure and series in one response |
| `A15` | `GET /search?q=` | Grouped results |
| `A16` | `GET /settings`, `PATCH /settings` | Currently only `welcome_dismissed` |

`A18` `before_id` places a card in front of another card in that column; omitted means last. Positions are integers 1,000 apart; a card dropped between two takes the midpoint, and the service renumbers a column only when the gap is used up. A deal that arrives in a column any other way goes last.

`A19` A deal's `contact_id` must belong to its organization; a mismatch is a 422. The contact side of this rule is `F-CON5`.

## 9. Data

```mermaid
erDiagram
  users ||--o{ organizations : owns
  users ||--o{ contacts : owns
  users ||--o{ deals : owns
  users ||--o{ activities : owns
  organizations ||--o{ contacts : has
  organizations ||--o{ deals : has
  contacts |o--o{ deals : "main contact"
  contacts |o--o{ activities : has
  deals |o--o{ activities : has
  deals ||--o{ deal_stage_history : has
  users {
    int id PK
    string name
  }
  organizations {
    int id PK
    string name
    string website
    string industry
    string notes
  }
  contacts {
    int id PK
    string name
    string email
    string phone
    string job_title
    string status
    int organization_id FK
  }
  deals {
    int id PK
    string name
    string stage
    int value_cents
    int probability
    date close_date
    int position
    int organization_id FK
    int contact_id FK
  }
  activities {
    int id PK
    string kind "user or stage_change"
    string type "note, call or email"
    string description
    datetime occurred_at
    date follow_up_date
    boolean done
    int contact_id FK
    int deal_id FK
  }
  deal_stage_history {
    int id PK
    string from_stage
    string to_stage
    datetime changed_at
    int deal_id FK
  }
  settings {
    string key PK
    string value
  }
```

`DB1` Every table also has `created_at`, `updated_at`, `owner_id` (the default user; null on the default user itself) and `archived_at` (null unless archived), which the diagram leaves out. `settings` is keyed by `key` and has no `id`. `position` orders cards within a column. Money is stored as integer cents. Stages are stored as spelled (`New` ... `Lost`); statuses, activity types and kinds are lowercase (`lead`, `note`, `stage_change`), with a check constraint on each. The duplicate rules are enforced in the service and backed by a partial unique index (lowercase email or name, where not archived). Beyond the tables above:

- `DB2` `settings`: key, value (for the welcome banner).
- `DB3` `deal_stage_history`: deal_id, from_stage, to_stage, changed_at. Written on every stage change, including creation (with no `from_stage`), and used for the funnel and for "won in month X". Every later stage change also writes a timeline entry, an `activities` row with `kind = 'stage_change'`, "Moved from Proposal to Negotiation". All stage changes go through one function.
- `DB4` Indexes on archived flag plus the searched and sorted columns, and on `deals(stage, position)` and `activities(follow_up_date)`.

### Storage and start-up

The database is `data/accountable.db` under the repository root (`DATABASE_URL` overrides it). On start the backend runs the migrations; a database that had no migration history is new and gets the sample data, and an existing one is never reseeded. The database file, its backups and any data folder the app creates are readable by their owner only (not on Windows). In development the backend is on port 8000 and the app on 5173 with `/api` proxied; the tests use 8100 and 5174 and their own database.

### Sample data (default seed)
`SD1` Realistic data so every screen looks alive the first time: about 25 organizations over eight industries, 60 contacts across all three statuses (a handful with no email), 45 deals: 27 open across all four stages (including 8 with close dates in the coming months and 4 late), 12 won and 6 lost across the past 12 months with a visible upward trend. About 120 activities, 6 follow-ups due this week and 4 overdue, plus stage history for every deal and the stage-change entries. A few organizations have long names and a few contacts have none of the optional fields, to exercise the layout. The seed is the same every time and dated from today, so it always looks current.

`SD2` `npm run seed -- --large` adds about 5,000 organizations, contacts and deals for performance checks.

### Reset command
`RS1` `npm run seed` prints what it will delete (counts per table and the database path), waits for `y`, copies the database to `<name>.backup-YYYYMMDD-HHMMSS` beside it (with `-2` and so on if that name is taken), prints that path, then drops every table, migrates from scratch and recreates the default user, settings and sample data. This clears anything archived and brings the welcome banner back. `--yes` skips the question. If there is nothing to back up (a new database) it says so and carries on; a database that isn't a SQLite file gets no backup, and it says so.

```mermaid
flowchart TD
  start([npm run seed]) --> exists{"Database file exists?"}
  exists -- no --> nobackup["Print: no existing data to back up"] --> recreate
  exists -- yes --> show["Print counts per table and the file path"]
  show --> yes{"--yes given?"}
  yes -- no --> ask{"Delete all of this and restore the sample data? y/N"}
  ask -- no --> nothing([Print: nothing changed])
  ask -- yes --> backup
  yes -- yes --> backup["Copy to name.backup-YYYYMMDD-HHMMSS<br/>Print the backup path"]
  backup --> recreate["Recreate tables<br/>Insert sample data and any --large extras"]
  recreate --> done([Print summary])
```

## 10. Quality bars

- `QB1` With about 5,000 of each record, a list request, the board, search and a drop on the board each answer in under 100 ms in the API.
- `QB2` Interaction response under 100 ms for anything not waiting on the server, with optimistic updates for moves, mark-done and logging.
- `QB3` No console errors or warnings on any screen, and no request leaves the computer.
- `QB4` Contrast meets WCAG AA on every text and chip colour, in both light and dark mode (see `T10`, `T11`). Links inside running text are underlined, not told apart by colour alone.
- `QB5` Every interactive element reachable and operable by keyboard, and no serious accessibility problems on any screen.

Before a change is called done, someone uses it in a real browser the way a salesperson would, checks each screen it touches by eye, and sees nothing in the console. Passing tests is necessary but not enough.

## 11. Settled decisions

Design choices made when the product was built. Each is part of the behaviour above; they are listed so they aren't reopened by accident.

1. `DEC1` **Funnel meaning**: a deal counts at every stage it has reached, using stage history (`D4`).
2. `DEC2` **Delete wording**: the row button is "Delete"; the confirmation and its button say "Archive", with a line that the record is hidden but kept (`T6`).
3. `DEC3` **Won this month** is a dashboard figure, and Won by month covers the last 12 months (`D2`, `D3`).
4. `DEC4` **Shortcuts**: `/` and `Cmd/Ctrl+K` open search, `Q` opens quick-add, `D` switches dark mode (`KB1`, `KB2`, `KB7`).
5. `DEC5` **Page size**: 25 rows, with no control to change it (`T3`).
6. `DEC6` **Money**: integer cents everywhere except where shown (`R1`).
7. `DEC7` **Styling**: Tailwind CSS with Radix UI primitives, no component kit.
8. `DEC8` **Won and Lost deals can move back** to any open stage from the deal page stepper or the edit form, placed last in that column with that stage's probability.
9. `DEC9` **Dark mode** is a choice made in the app and remembered per browser, with light as the default; it does not follow the device's setting (`SH5`, `SH6`, `KB7`).
