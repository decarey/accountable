# Spec: Accountable

What Accountable is and how it behaves today: who it is for, what each screen shows, what each action does, and the exact rules behind them. This is the authority on behaviour. When the code and this spec disagree, one of them is wrong: decide which, and fix it. A change of behaviour is written here first, then built.

The spec is in two parts. This file is the summary of the whole product, with an index of the areas. The detail lives in one file per area in `docs/specs/`, listed in the [index](#3-areas) below. Read this file first, then the area files a change touches.

Each change to the product has its own folder, `docs/changes/<branch name>/`, with its `intent.md` (what and why) and `plan.md` (which files, in what order, with what risks and what proof). Those folders are the history of how the product got here. This spec is what it is now, and a change's intent is folded into it, in this summary and in the area files it affects, when the change is made.

Every requirement carries an ID in backticks, such as `R4` or `A13`. Tests name the IDs they prove, and `scripts/check-trace.mjs` checks that every ID has a test or a manual entry. IDs are never reused or renumbered: if a requirement is dropped, mark it retired and keep its ID. New requirements take the next free number in their group.

Groups: `R` rules, `SH` shell, `KB` keyboard, `T` and `TC` tables, `F-` forms, `D` dashboard, `P` pipeline, `O` `C` `DP` record pages, `TL` timeline, `Q` quick-add, `GS` global search, `A` API, `DB` `SD` `RS` data, seed and reset, `QB` quality bars, `DEC` settled design decisions. The index says which file holds each group.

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

## 3. Areas

| Area | File | What it holds | IDs |
| --- | --- | --- | --- |
| Rules | [specs/rules.md](specs/rules.md) | Rules that apply everywhere: money, dates, archive, late, expected revenue, stage probabilities, defaults, feedback, tone | `R1` to `R9` |
| App shell | [specs/shell.md](specs/shell.md) | Sidebar, content area, light and dark mode, routes, keyboard shortcuts | `SH1` to `SH6`, `KB1` to `KB7` |
| Tables | [specs/tables.md](specs/tables.md) | The shared table for organizations, contacts and deals: search, sort, paging, delete, empty states, columns, chip colours | `T1` to `T11`, `TC1` to `TC3` |
| Forms | [specs/forms.md](specs/forms.md) | What every record dialog shares: validation, warnings, duplicates, saving | `F-GEN1`, `F-GEN2` |
| Organizations | [specs/organizations.md](specs/organizations.md) | The organization form and page | `F-ORG1` to `F-ORG4`, `O1` |
| Contacts | [specs/contacts.md](specs/contacts.md) | The contact form and page | `F-CON1` to `F-CON6`, `C1` |
| Deals | [specs/deals.md](specs/deals.md) | The deal form and page, with its stage stepper | `F-DEAL1` to `F-DEAL7`, `DP1` |
| Activities | [specs/activities.md](specs/activities.md) | The activity form, the timeline and quick-add | `F-ACT1` to `F-ACT4`, `TL1` to `TL4`, `Q1` |
| Dashboard | [specs/dashboard.md](specs/dashboard.md) | The welcome banner, figures, charts, follow-ups and recent activity | `D1` to `D8` |
| Pipeline | [specs/pipeline.md](specs/pipeline.md) | The board, moving cards, Won and Lost, a deal's life through the stages | `P1` to `P8` |
| Global search | [specs/search.md](specs/search.md) | The search palette | `GS1` |
| API | [specs/api.md](specs/api.md) | The API contract: errors, limits, headers, every route, card positions | `A1` to `A19` |
| Data | [specs/data.md](specs/data.md) | Tables, columns and indexes, storage and start-up, sample data, the reset command | `DB1` to `DB4`, `SD1`, `SD2`, `RS1` |
| Quality bars | [specs/quality.md](specs/quality.md) | Speed, console, contrast, keyboard and accessibility, and the check by hand | `QB1` to `QB5` |
| Settled decisions | [specs/decisions.md](specs/decisions.md) | Design choices already made, so they aren't reopened by accident | `DEC1` to `DEC9` |
