# Spec: Accountable

What Accountable is and how it behaves today: who it is for, what each screen shows, what each action does, and the exact rules behind them. This is the authority on behaviour. When the code and this spec disagree, one of them is wrong: decide which, and fix it. A change of behaviour is written here first, then built.

The spec is in two parts. This file is the summary of the whole product, with an index of the areas. The detail lives in one file per area in `docs/specs/`, listed in the [index](#3-areas) below. Read this file first, then the area files a change touches.

Each change to the product has its own folder, `docs/changes/<branch name>/`, with its `intent.md` (what and why) and `plan.md` (which files, in what order, with what risks and what proof). Those folders are the history of how the product got here. This spec is what it is now, and a change's intent is folded into it, in this summary and in the area files it affects, when the change is made.

Every requirement carries an ID in backticks, such as `R4` or `A13`. Tests name the IDs they prove, and `scripts/check-trace.mjs` checks that every ID has a test or a manual entry. IDs are never reused or renumbered: if a requirement is dropped, mark it retired and keep its ID. New requirements take the next free number in their group.

Groups: `R` rules, `SH` shell, `KB` keyboard, `T` and `TC` tables, `F-` forms, `D` dashboard, `P` pipeline, `O` `C` `DP` record pages, `TL` timeline, `Q` quick-add, `GS` global search, `A` API, `DB` `SD` `RS` data, seed and reset, `QB` quality bars, `DEC` settled design decisions, `AU` sign-in and users, `RUN` running and hosting. The index says which file holds each group.

The diagrams are Mermaid, embedded as `mermaid` code blocks so they live next to the text they explain. Wireframes are rough layout sketches, not designs.

## 1. The product

### Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What Accountable is

A business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for a small team, shared on the web: everyone signs in and works on the same organizations, contacts and deals. It does the everyday essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

It has five sections: a **Dashboard** of how sales are going, a **Pipeline** board of open deals, and tables of **Deals**, **Contacts** and **Organizations**, each opening onto a record page. Every contact and deal has a timeline of what happened and what needs doing next, and every record shows who added it. A search box in the top bar finds any organization, contact or deal, and a menu under your initials holds the theme (light, dark or system) and signing out.

### Who uses it

A small sales team, each person signing in with their own email and password and using Accountable every day. Whoever runs it adds people in Supabase's dashboard; there is no sign-up page, and everyone can do everything. There is no real customer data to migrate: the shared app starts with the sample data, and records are entered by hand. The only other systems are Supabase, which holds the data and checks sign-in, and Render, which hosts the app.

### What matters most

- The daily loop must feel effortless: logging a call, note or email on a contact or deal and setting a follow-up, in a few seconds with as few clicks as possible. Where polish and that loop trade off, the loop wins.
- It must not look generic or templated. The brand's fonts, colours and tone are recognisable on every screen, the charts and pipeline carry real personality, and subtle motion (transitions, hover states, small interactions) makes it feel alive without slowing anything down. The brand guidelines (the `brand` skill) take priority over general design guidance.
- It must not be clunky: no needless clicks, awkward forms, slow tables or screens that don't flow into one another.
- The code must be easy for a person to read, follow and maintain, and someone new can find where things live and follow a request from the screen to the database.
- Adding roles and permissions or ERP later must not mean rewriting what is built. Every record carries created and updated times, who added it and who last changed it. Deletes are archives, so nothing is lost and a full audit trail can be built on top later.

### Constraints

- The technology in `docs/TECH_STACK.md`.
- The shared app runs on the web as one service on Render's free plan, with its data in Postgres on Supabase and sign-in through Supabase Auth (`RUN3`). Using it needs an internet connection.
- On a developer's computer, one documented command (`npm run dev`) runs it on Mac, Linux and Windows with a local SQLite file and made-up teammates, and never touches Supabase. `npm start` runs the built app the way Render does, against Supabase (`RUN1`). The tests need no internet connection and no secrets (`RUN5`).
- Every change is kept: it's still there after a browser refresh and after a restart.
- One documented command (`npm run seed`) resets the local data to the sample data, as `RS1` describes. It never resets the shared data.
- For a laptop or desktop screen, in light or dark mode.

### Not in the product

Roles and permissions; signing in with Google or magic links, a password reset or a sign-up page; a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data, including moving a local database to Supabase; a screen to view or restore archived records.

### Next

Roles and permissions, and a full record of who did what, built on the who-added and who-changed columns every record already has. Nothing in the data model may get in their way.

## 2. The big picture

How a request travels from a screen to the database, which is the path the code layout follows (see `AGENTS.md`).

```mermaid
flowchart LR
  subgraph FE["Browser (frontend/)"]
    SignIn["Sign-in screen"]
    Screens["Screens<br/>features/"] --> Hooks["Query hooks<br/>api/"]
  end
  subgraph BE["FastAPI (backend/app)"]
    Check["Token check"] --> Routers["Routers<br/>HTTP only"] --> Services["Services<br/>business rules"] --> Db["db/<br/>SQLAlchemy Core"]
    Built["Built frontend"]
  end
  SignIn <-->|"email and password,<br/>session token"| Auth["Supabase Auth"]
  Hooks -->|"JSON /api with the token"| Check
  Built -.->|"pages and scripts"| FE
  Db --> Store[("Postgres on Supabase<br/>(SQLite file locally and in tests)")]
```

On Render, one FastAPI service serves both the built frontend and the API. The browser signs in with Supabase Auth directly, holding only the publishable key, and sends its session token with every API request. The backend checks the token and takes the person from it (`AU7`). On a developer's computer and in the tests, the backend signs people in itself and Supabase is never called (`AU6`).

### Four kinds of record

- **Organization**: a company we do business with. Name, website, industry and notes. It has many contacts and many deals.
- **Contact**: a person we deal with. Name, email, phone, job title, the organization they belong to, and a status: lead, qualified or customer. A lead is a contact with the lead status; there is no separate list of leads.
- **Deal**: a potential sale. Name, its organization and main contact, its stage (New, Qualified, Proposal, Negotiation, Won or Lost), its value in US dollars, its probability of close and its expected or actual close date.
- **Activity**: something that happened, or needs to happen, with a contact or deal. Type (note, call or email), the contact or deal it relates to, a description and when it happened, and optionally a follow-up date and whether it's done. Stage changes write their own activities, which are system entries.

Each of them records who added it and who last changed it: **users**, the people on the team, each with a name and an email (`AU5`, `DB5`).

## 3. Areas

| Area | File | What it holds | IDs |
| --- | --- | --- | --- |
| Rules | [specs/rules.md](specs/rules.md) | Rules that apply everywhere: money, dates, archive, late, expected revenue, stage probabilities, who and when, feedback, tone, text matching | `R1` to `R10` |
| App shell | [specs/shell.md](specs/shell.md) | Sidebar, top bar, user menu, content area, light, dark and system theme, routes, keyboard shortcuts | `SH1` to `SH8` (`SH5` retired), `KB1` to `KB7` |
| Tables | [specs/tables.md](specs/tables.md) | The shared table for organizations, contacts and deals: search, sort, paging, delete, empty states, columns, chip colours | `T1` to `T11`, `TC1` to `TC3` |
| Forms | [specs/forms.md](specs/forms.md) | What every record dialog shares: validation, warnings, duplicates, saving | `F-GEN1`, `F-GEN2` |
| Organizations | [specs/organizations.md](specs/organizations.md) | The organization form and page | `F-ORG1` to `F-ORG4`, `O1` |
| Contacts | [specs/contacts.md](specs/contacts.md) | The contact form and page | `F-CON1` to `F-CON6`, `C1` |
| Deals | [specs/deals.md](specs/deals.md) | The deal form and page, with its stage stepper | `F-DEAL1` to `F-DEAL7`, `DP1` |
| Activities | [specs/activities.md](specs/activities.md) | The activity form, the timeline and quick-add | `F-ACT1` to `F-ACT4`, `TL1` to `TL4`, `Q1` |
| Dashboard | [specs/dashboard.md](specs/dashboard.md) | The welcome banner, figures, charts, follow-ups and recent activity | `D1` to `D8` |
| Pipeline | [specs/pipeline.md](specs/pipeline.md) | The board, moving cards, Won and Lost, a deal's life through the stages | `P1` to `P8` |
| Search | [specs/search.md](specs/search.md) | The search box in the top bar and its results | `GS1` to `GS3` |
| Sign-in and users | [specs/sign-in.md](specs/sign-in.md) | The sign-in screen, sessions, signing out, people, local sign-in, the token check, who added a record | `AU1` to `AU8` |
| API | [specs/api.md](specs/api.md) | The API contract: sign-in, errors, limits, headers, every route, card positions | `A1` to `A23` |
| Data | [specs/data.md](specs/data.md) | Tables, columns and indexes, users, row-level security, storage and start-up, sample data, the reset command | `DB1` to `DB6`, `SD1`, `SD2`, `RS1` |
| Running and hosting | [specs/hosting.md](specs/hosting.md) | Running locally and the way Render does, the settings, Render, checks and CI | `RUN1` to `RUN5` |
| Quality bars | [specs/quality.md](specs/quality.md) | Speed, console, contrast, keyboard and accessibility, unit test speed, and the check by hand | `QB1` to `QB6` |
| Settled decisions | [specs/decisions.md](specs/decisions.md) | Design choices already made, so they aren't reopened by accident | `DEC1` to `DEC14` |
