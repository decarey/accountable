# Spec: the Accountable MVP

The detailed design: what each screen shows, what each action does, and the exact rules behind them. `docs/intent.md` says what and why, `docs/PLAN.md` says which files change, in what order, with what risks and what proof. Where this spec is silent, the intent wins; where the two disagree, fix the spec.

Status: first draft, awaiting review. Items marked **(decide)** are listed again at the end.

Every requirement carries an ID in backticks, such as `R4` or `A13`. `docs/PLAN.md` uses these IDs to trace each feature to the files that build it and the tests that prove it. IDs are never reused or renumbered: if a requirement is dropped, mark it retired and keep its ID. New requirements take the next free number in their group.

Groups: `R` rules, `SH` shell, `KB` keyboard, `T` and `TC` tables, `F-` forms, `D` dashboard, `P` pipeline, `O` `C` `DP` record pages, `TL` timeline, `Q` quick-add, `GS` global search, `A` API, `DB` `SD` `RS` data, seed and reset, `QB` quality bars, `DEC` decisions.

The diagrams are Mermaid, embedded as `mermaid` code blocks so they live next to the text they explain. GitHub and most Markdown editors draw them. Wireframes are rough layout sketches, not designs.

## 0. The big picture

How a request travels from a screen to the database, which is the path the code layout follows (see `docs/PLAN.md`).

```mermaid
flowchart LR
  subgraph FE["Browser (frontend/)"]
    Screens["Screens<br/>features/"] --> Hooks["Query hooks<br/>api/"]
  end
  subgraph BE["FastAPI (backend/app)"]
    Routers["Routers<br/>HTTP only"] --> Services["Services<br/>business rules"] --> Db["db.py<br/>SQLAlchemy Core"]
  end
  Hooks -->|"JSON /api"| Routers
  Db --> SQLite[("SQLite file")]
```

## 1. Rules that apply everywhere

- `R1` **Money**: stored as integer cents, always shown with its currency, e.g. `$12,500` or `US$12.5k` in tight spaces (charts, cards). Never a bare number.
- `R2` **Dates**: shown as `8 Dec 2026`; relative (`Today`, `Yesterday`, `3 days ago`) in timelines and follow-ups, with the full date on hover. Stored as UTC; close and follow-up dates are plain dates, with no time zone.
- `R3` **Archive**: every read filters `archived_at IS NULL` through one shared helper. Archiving sets `archived_at` and cascades as in the intent.
- `R4` **Late**: `stage in (New, Qualified, Proposal, Negotiation)` and `close_date < today - 7 days`. Computed by the API as `is_late`; the UI never recomputes it.
- `R5` **Expected revenue**: `value_cents * probability / 100`, rounded to whole cents, computed by the API.
- `R6` **Stage probabilities**: New 5, Qualified 10, Proposal 25, Negotiation 40, Won 100, Lost 0. A deal takes the new stage's probability on every stage change. A probability edited by hand stays until the stage next changes.
- `R7` **Defaults**: new organization, contact and deal records get the default user as owner. Timestamps are set by the server.
- `R8` **Feedback**: every save shows a short toast. Every list, card and chart has a loading state (skeletons, not spinners) and an error state with a retry button.
- `R9` **Tone**: plain business English, short sentences, no jargon, as in the brand skill.

## 2. App shell

- `SH1` Left sidebar (white panel on the `#F0F4F5` page): wordmark, then Dashboard, Pipeline, Deals, Contacts, Organizations. The current section is marked with Sea Green. At the bottom of the sidebar, a **Quick add** button and a **Search** button, each showing its shortcut.
- `SH2` Content area: page title in Instrument Serif, actions on the right of the title row, content in white rounded panels. No outlines and no single-edge borders.
- `SH3` Laptop and desktop only; minimum supported width 1100px.

Layout of the shell, with the dashboard as the example:

```mermaid
flowchart LR
  subgraph Sidebar
    direction TB
    logo["<b>Accountable</b>"] ~~~ nav1["Dashboard"] ~~~ nav2["Pipeline"] ~~~ nav3["Deals"] ~~~ nav4["Contacts"] ~~~ nav5["Organizations"] ~~~ qa["Quick add · Q"] ~~~ sr["Search · /"]
  end
  subgraph Content["Dashboard"]
    direction TB
    subgraph Figures
      direction LR
      f1["Open pipeline"] ~~~ f2["Expected revenue"] ~~~ f3["Won this month"] ~~~ f4["Running late"]
    end
    subgraph Charts
      direction LR
      c1["Won by month<br/>bars + line"] ~~~ c2["Pipeline funnel"]
    end
    subgraph Lists
      direction LR
      l1["Follow-ups<br/>overdue in red"] ~~~ l2["Recent activity"]
    end
    Figures ~~~ Charts ~~~ Lists
  end
  Sidebar ~~~ Content
```

- `SH4` Routes: `/` dashboard, `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`. An unknown route shows a friendly not-found page with a link home.

### Keyboard

| ID | Key | Action |
| --- | --- | --- |
| `KB1` | `/` or `Cmd/Ctrl+K` | Open global search |
| `KB2` | `Q` | Open quick-add |
| `KB3` | `Esc` | Close the open dialog, palette or menu |
| `KB4` | `Enter` | Submit the focused form |
| `KB5` | `Tab` | Reaches everything, in reading order, with a visible focus ring |

`KB6` Single-letter shortcuts are ignored while typing in any field.

## 3. Shared table (Organizations, Contacts, Deals)

- `T1` Search box above the table, filters as you type after 250 ms, matches across the visible text columns, case-insensitive. The query shows in the URL (`?q=`) so a refresh keeps it.
- `T2` Click a column heading to sort ascending, again for descending, a third time to return to the default. The sorted column shows an arrow. Sort and page also live in the URL.
- `T3` Server-side paging, 25 rows per page, with first/previous/next/last, the range ("26 to 50 of 3,412") and no layout jump between pages.
- `T4` Row: click anywhere to open the record's page. The last cell has Edit and Delete icon buttons, which don't open the record.
- `T5` **Add** button top right opens a dialog (see forms). After saving, the table refreshes and the new row is briefly highlighted.
- `T6` **Delete** opens a confirmation naming the record and the counts, e.g. "Archive Acme Ltd? This also archives 4 contacts, 3 deals and 12 activities." Buttons: Cancel, and a Raspberry "Archive". The wording is "Archive" because it is one, with a line saying it's hidden but kept.
- `T7` **Empty states**: no records at all ("No organizations yet. Add the first one." with the button); no matches ("Nothing matches 'xyz'." with Clear search).
- `T8` Table headers stay visible while scrolling. Keyboard: arrow keys move between rows, `Enter` opens.

### Columns

| ID | Table | Columns (default sort first) |
| --- | --- | --- |
| `TC1` | Organizations | **Name**, Industry, Website, Contacts (count), Open deals (count), Updated |
| `TC2` | Contacts | **Name**, Organization, Job title, Email, Phone, Status (coloured chip), Updated; status filter above the table (All, Lead, Qualified, Customer) |
| `TC3` | Deals | **Name**, Organization, Stage (chip), Value, Probability, Expected revenue, Close date, Late flag; stage filter above (All, each stage). Default sort is close date, soonest first |

`T9` Late deals show a Raspberry "Late" marker beside the close date, and the date itself in Raspberry.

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

`T10` Status chip colours: Lead Cerulean, Qualified Marigold, Customer Sea Green. Stage chips: New Cerulean, Qualified Marigold, Proposal Coral, Negotiation Midnight, Won Sea Green, Lost grey.

## 4. Forms

`F-GEN1` One dialog per record type, used for both Add and Edit. Fields validate on blur and again on submit, with the message beside the field. The first invalid field takes focus on a failed submit.

### Organization
| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-ORG1` | Name | Yes | Up to 120 characters; exact duplicate (case-insensitive, trimmed, ignoring archived) is refused |
| `F-ORG2` | Website | No | Must look like a web address; `https://` added if missing |
| `F-ORG3` | Industry | No | Free text with suggestions from existing values |
| `F-ORG4` | Notes | No | Up to 5,000 characters |

### Contact
| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-CON1` | Name | Yes | Up to 120 characters |
| `F-CON2` | Email | No | Must look like an email; duplicate (case-insensitive, ignoring archived) refused. Empty never conflicts |
| `F-CON3` | Phone | No | Digits, spaces and `+ - ( )` only |
| `F-CON4` | Job title | No | |
| `F-CON5` | Organization | No | Searchable select |
| `F-CON6` | Status | Yes, defaults to Lead | Lead, Qualified, Customer |

### Deal
| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-DEAL1` | Name | Yes | Up to 120 characters |
| `F-DEAL2` | Organization | Yes | Searchable select; "Add new" inline opens the organization dialog |
| `F-DEAL3` | Contact | No | Searchable select, limited to the chosen organization's contacts |
| `F-DEAL4` | Stage | Yes, defaults to New | Six stages |
| `F-DEAL5` | Value | Yes | Dollars and cents; not negative |
| `F-DEAL6` | Probability | No | 0 to 100; prefilled from the stage and re-filled when the stage changes unless edited by hand |
| `F-DEAL7` | Close date | No | Date picker. **Soft warning** if an open deal's date is already in the past |

### Activity
| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-ACT1` | Type | Yes | Note, Call, Email; remembers the last used |
| `F-ACT2` | Description | Yes | Multi-line, up to 2,000 characters |
| `F-ACT3` | When | No | Defaults to now; editable |
| `F-ACT4` | Follow-up | No | Presets Tomorrow, In 3 days, Next week (Monday), plus a date picker; click a chosen preset again to clear |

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

## 5. Screens

### 5.1 Dashboard
Top to bottom, in white panels on a grid:

1. `D1` **Welcome banner** (first run only): "This is sample data so you can look around. Reset it any time with `npm run seed`, or start fresh by archiving what you don't need." Dismiss button; the dismissal is stored in the database so it survives a restart.
2. `D2` **Four figures**: Open pipeline value, Expected revenue, Won this month (count and value), Deals running late (count, links to Deals filtered to late).
3. `D3` **Won by month**: bar chart of revenue won, last 12 months, with the count of deals won as a line on a second axis. Hover shows both.
4. `D4` **Pipeline funnel**: horizontal funnel, one band per open stage plus Won, showing the value that has reached at least that stage. **(decide)** the wording of "reached": a deal counts at a stage if it is currently there or beyond it, using its stage history.
5. `D5` **Pipeline by stage**: open value per column as stacked bars with expected revenue marked.
6. `D6` **Follow-ups**: one list sorted by date, oldest first. Overdue rows have a Raspberry date and "3 days overdue". Each row: what, who, when, a checkbox to mark done (the row fades out with an undo toast), and a click to open the record. Shows 10, with "See all" expanding in place.
7. `D7` **Recent activity**: the latest 10 activities and stage moves across everything, newest first.

`D8` Charts follow the dataviz skill: brand colours, direct labels where they fit, tooltips on hover, no chart junk. Every panel has a one-line empty state.

### 5.2 Pipeline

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

The Won and Lost strip is drawn at the bottom only while a card is being dragged.

Moving a card, as the code does it:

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

`P8` Dropping on Won or Lost uses the same call with that stage and no `before_id`; the deal then leaves the open board.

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
  Won --> Open: move back from the deal page
  Lost --> Open: move back from the deal page
  note right of Open
    Late means open and more than 7 days past the close date
  end note
```
- `P1` Four columns (New, Qualified, Proposal, Negotiation), each headed by its name, deal count, total value and expected revenue. A totals strip above the board shows the whole board.
- `P2` A card shows the deal name, organization, value, probability, close date, and a Raspberry "Late" marker when late. Click opens the deal; the drag handle is the whole card with a 5px movement threshold so a click still works.
- `P3` Drag between and within columns with a visible drop position. Dropping saves the stage and position and updates the figures immediately (optimistic), rolling back with a toast if the save fails.
- `P4` While dragging, two drop zones, **Won** and **Lost**, slide in below the board. Dropping on one closes the deal with that stage; the card animates away. The toast offers Undo for 8 seconds.
- `P5` "Add deal" at the foot of each column opens the deal dialog with the stage fixed to that column.
- `P6` Empty column: "Nothing in Proposal yet." with the add button.
- `P7` Keyboard: a card can be picked up with `Space`, moved with the arrow keys, and dropped with `Space` (dnd-kit's keyboard sensor).

### 5.3 Organization page
`O1` Header: name, website link, industry, Edit and Delete. Panels: Notes; Contacts (compact table with Add contact, pre-filled with this organization); Deals (compact table with Add deal); Activity timeline of everything on its contacts and deals.

### 5.4 Contact page
`C1` Header: name, status chip, job title, email and phone as links, organization link, Edit and Delete. Panels: Deals this contact is the main contact on; **Timeline** (below).

### 5.5 Deal page
`DP1` Header: name, stage chip, organization and contact links, value, probability, expected revenue, close date, Late marker, Edit and Delete. A stage stepper (New to Negotiation, then Won/Lost buttons) changes the stage in one click. Panel: **Timeline**.

### 5.6 Timeline (contact and deal pages)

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

The structure of the entries themselves:
- `TL1` At the top, the **inline log form**: type toggle (Note, Call, Email), one text box with focus ready, follow-up presets, and **Log** (`Cmd/Ctrl+Enter` also submits). Logging adds the entry to the top at once with no page change. The goal is three clicks or fewer, and one keystroke to start.
- `TL2` Entries newest first: icon by type, text, when, and a follow-up chip (open, overdue in red, or done with a tick). System entries ("Moved from Proposal to Negotiation") are visually quieter and can't be edited or deleted.
- `TL3` Each user entry has Edit (inline) and Delete (a small confirm, since it archives). Follow-ups can be marked done from the chip.
- `TL4` Empty: "Nothing logged yet. Log the first call." and the form is already focused.

### 5.7 Quick-add
`Q1` A dialog from any screen: a searchable pick of a contact or deal (recent ones first), then the same fields as the inline form. On save the toast links to the record. It remembers nothing else, and closes with `Esc`.

### 5.8 Global search

`GS1` A command palette (cmdk). Typing searches organizations, contacts and deals together on the server (debounced 150 ms), grouped by type, up to 5 per group, showing the record's key detail (organization name, email, stage and value). Arrow keys and `Enter` jump to the record. Empty query shows recent records. No matches: "Nothing found for 'xyz'."

## 6. API contract

`A17` JSON under `/api`. Ids are integers. Errors are `{ "error": { "code", "message", "fields": { name: message } } }` with a 422 for validation, 409 for duplicates (with `existing_id`), and 404 when not found or archived. Money is `*_cents` integers on the wire.

| ID | Method and path | Purpose |
| --- | --- | --- |
| `A1` | `GET /health` | Liveness for the test runner |
| `A2` | `GET /organizations`, `/contacts`, `/deals` | List with `q`, `sort`, `order`, `page`, `page_size`, plus `status` (contacts), `stage` and `late` (deals). Returns `{ items, total, page, page_size }` |
| `A3` | `POST` the same paths | Create |
| `A4` | `GET /organizations/{id}` and the others | One record, with linked counts |
| `A5` | `PATCH` the same | Update. Changing a deal's stage goes through the stage rule |
| `A6` | `DELETE` the same | Archive, cascading. Returns the counts archived |
| `A7` | `GET .../{id}/archive-preview` | Counts for the confirmation, without archiving |
| `A8` | `GET /contacts/{id}/activities`, `/deals/{id}/activities`, `/organizations/{id}/activities` | Timeline, newest first |
| `A9` | `POST /activities` | Create, tied to a contact or a deal (at least one) |
| `A10` | `PATCH /activities/{id}`, `DELETE /activities/{id}` | Edit, mark done, archive |
| `A11` | `GET /follow-ups` | Open follow-ups sorted by date, with `overdue` and `days_overdue` |
| `A12` | `GET /pipeline` | Open deals by column in position order, with column and board totals |
| `A13` | `POST /deals/{id}/move` | Body `{ stage, before_id? }`. Sets stage, probability and position, writes the timeline entry, returns the fresh `/pipeline` |
| `A14` | `GET /dashboard` | Every dashboard figure and series in one response |
| `A15` | `GET /search?q=` | Grouped results |
| `A16` | `GET /settings`, `PATCH /settings` | Currently only `welcome_dismissed` |

`A18` `before_id` places a card in front of another card in that column; omitted means last. Positions are gap-based integers; the service renumbers a column only when the gap is exhausted.

`A19` A deal's `contact_id` must belong to its organization; a mismatch is a 422.

## 7. Data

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

`DB1` Every table also has `created_at`, `updated_at`, `owner_id` (one seeded default user for now) and `archived_at` (null unless archived), which the diagram leaves out. `position` orders cards within a column. Money is stored as integer cents. The duplicate rules are enforced in the service and backed by a partial unique index (lowercase email or name, where not archived). Beyond the tables above:

- `DB2` `settings`: key, value (for the welcome banner).
- `DB3` `deal_stage_history`: deal_id, from_stage, to_stage, changed_at. Written on every stage change, including the first, and used for the funnel and for "won in month X". Timeline stage entries are `activities` rows with `kind = 'stage_change'`.
- `DB4` Indexes on archived flag plus the searched and sorted columns, and on `deals(stage, position)` and `activities(follow_up_date)`.

### Sample data (default seed)
`SD1` About 25 organizations over eight industries, 60 contacts across all three statuses (a handful with no email), 45 deals: 15 open and spread over all four stages, 12 won and 6 lost across the past 12 months with a visible upward trend, 8 with close dates in the coming months, and 4 late. About 120 activities, 6 follow-ups due this week and 4 overdue. A few organizations have long names and a few contacts have none of the optional fields, to exercise the layout.

`SD2` `npm run seed -- --large` adds about 5,000 organizations, contacts and deals for performance checks.

### Reset command
`RS1` `npm run seed` prints what it will delete (counts per table and the database path), waits for `y`, copies the database to `<name>.backup-YYYYMMDD-HHMMSS` beside it, prints that path, then recreates the sample data. `--yes` skips the question. If there is nothing to back up (a new database) it says so and carries on.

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

## 8. Quality bars

- `QB1` A list request on 5,000 rows returns in under 100 ms locally; a drop on the board saves in under 100 ms.
- `QB2` Interaction response under 100 ms for anything not waiting on the server, with optimistic updates for moves, mark-done and logging.
- `QB3` No console errors or warnings on any screen.
- `QB4` Contrast meets WCAG AA on every text and chip colour (Marigold and Sea Green need dark text).
- `QB5` Every interactive element reachable and operable by keyboard.

## 9. Decisions to confirm

1. `DEC1` **Funnel meaning**: count a deal at every stage it has reached (needs stage history, as specced), or only where it is now.
2. `DEC2` **Delete wording**: "Archive" on the button and dialog (accurate, as specced), or "Delete" as the intent's text says.
3. `DEC3` **Won-this-month figure** on the dashboard, and the 12-month window, are my additions to the intent's "designer's call".
4. `DEC4` **Search shortcut**: `/` and `Cmd/Ctrl+K`, and `Q` for quick-add.
5. `DEC5` **Page size** of 25 rows.
6. `DEC6` **Money** as integer cents, as specced (recommended), or decimals.
7. `DEC7` **Styling**: Tailwind with Radix primitives, or a ready-made component kit.
8. `DEC8` **Won and Lost deals moving back** to an open stage from the deal page, as the state diagram shows, or not allowed.
