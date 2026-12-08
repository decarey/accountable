# Build plan

How we build what `docs/intent.md` describes, using the stack in `docs/TECH_STACK.md`. Each milestone is a vertical slice: it ends with something that runs, is tested and is checked in a browser, and `docs/STATUS.md` is updated before starting the next one.

## Architecture

```
accountable/
  package.json          npm scripts: dev, test, seed (frontend/ is a workspace)
  pyproject.toml, uv.lock
  backend/
    app/
      main.py           FastAPI app, router wiring
      db.py             SQLAlchemy Core engine, table definitions
      schemas.py        Pydantic request and response models
      routers/          one file per resource: organizations, contacts, deals, activities, dashboard, search
      services/         business rules (stage probabilities, archive cascade, duplicates, timeline entries)
      seed.py           sample data, the confirm-and-backup reset
    tests/
  frontend/
    src/
      api/              typed client and TanStack Query hooks
      components/       shared UI: DataTable, Dialog, QuickAdd, SearchPalette, EmptyState
      features/         dashboard, organizations, contacts, deals, pipeline, activities
      theme/            brand tokens (fonts, colors)
  e2e/                  Playwright Test
```

The layers are routers (HTTP), services (rules), and db (tables). Routers never contain business rules, and services never know about HTTP. That keeps the request path from screen to database easy to follow.

### Libraries

| Need | Choice |
| --- | --- |
| Routing | React Router |
| Server state | TanStack Query |
| Tables (sort, server-side paging) | TanStack Table |
| Drag and drop | dnd-kit |
| Charts | Recharts |
| Forms and validation | React Hook Form with Zod |
| Styling | Tailwind CSS with Radix UI primitives for dialogs, menus and popovers |
| Global search palette | cmdk |
| Unit tests | Vitest and Testing Library, pytest |

### Data model

Every table has `id`, `created_at`, `updated_at`, `owner_id` (a single default user row for now) and `archived_at` (null unless archived). Every query filters on `archived_at IS NULL` in one shared place.

- `users`: id, name. One seeded default user.
- `organizations`: name, website, industry, notes.
- `contacts`: name, email, phone, job_title, organization_id, status.
- `deals`: name, organization_id, contact_id, stage, value (integer cents), probability, close_date, position.
- `activities`: type, contact_id, deal_id, description, occurred_at, follow_up_date, done. System entries for stage moves use the same table with a `kind` of `stage_change`.

Notes:

- `position` orders cards within a column. Use gap-based or fractional ordering so a drop updates one row.
- Money is stored as integer cents and shown as US dollars.
- Expected revenue is value times probability, calculated by the API and not stored.
- Late means open and more than 7 days past the close date. The API returns an `is_late` flag so the table and the card agree.
- Exact-duplicate checks are case-insensitive and ignore archived rows.

### API

REST and JSON under `/api`. List endpoints take `q`, `sort`, `order`, `page` and `page_size` and search and sort on the server, so thousands of rows stay quick. Other endpoints:

- Create, read, update and archive for each resource, with archive previews that return the counts of linked records for the confirmation dialog.
- `POST /deals/{id}/move` takes a stage and a position, updates probability, writes the timeline entry and returns the fresh board totals.
- `/pipeline`: open deals by column with column totals.
- `/dashboard`: all dashboard figures in one call.
- `/search`: organizations, contacts and deals together.
- `PATCH /activities/{id}` marks a follow-up done.

## Milestones

1. **Skeleton.** Root `package.json` with `dev`, `test` and `seed`. Backend and frontend start together, a health endpoint, one Vitest test, one pytest test and one Playwright test that all pass under `npm test`. Brand tokens and fonts loaded. App shell with navigation to five empty sections.
2. **Data layer and sample data.** Tables, shared archive filter, owner and timestamps, the seed with realistic data (including late deals, won and lost deals across past months, and overdue follow-ups). `npm run seed` with confirm, backup and `--yes`. A large-data seed option (a few thousand records) for performance checks. Tests use their own database.
3. **Organizations, end to end.** The pattern the other resources copy: API, the shared `DataTable` (search, sort, paging, add, edit, archive with counts), validation, duplicate rule, empty states, detail page with linked contacts and deals.
4. **Contacts.** Same pattern, plus the status filter and the timeline on the detail page.
5. **Deals and activities.** Deals table with late highlighting, deal detail page, the inline activity form with follow-up presets, edit and delete for activities, stage-change timeline entries.
6. **Pipeline.** Board, drag between and within columns, persisted positions, Won and Lost drop zones, add-into-column, live totals, late cards.
7. **Dashboard.** Won deals and revenue by month (line and bar charts), open pipeline and expected revenue, the funnel, recent activity, the follow-ups list with mark done.
8. **Everywhere features.** Global quick-add, global search palette, keyboard shortcuts, welcome banner, remaining empty states.
9. **Polish and verification.** Motion and hover detail, brand review of every screen, performance check at thousands of records, then the full end-to-end walk in a real browser with no console errors, and a run through the success criteria in the intent.

## Testing approach

- **Backend (pytest):** each rule has a test: stage probabilities, manual probability kept until the stage changes, archive cascade, duplicates, late flag, dashboard figures, ordering.
- **Frontend (Vitest):** forms and validation, the table, and any calculation shown on screen.
- **End to end (Playwright):** one spec per section covering add, search, sort, edit, archive and persistence after reload, plus drag and drop on the pipeline and the dashboard reacting to a won deal.
- Each milestone's checks run in a real browser before it is called done, as the intent requires, and not only by tests.

## Risks and how we handle them

- **Drag and drop with persisted order.** Isolated in milestone 6 with its own API and tests. Use dnd-kit's sortable preset and verify with Playwright.
- **Performance at thousands of records.** Server-side paging from the start, and a large seed so slowness shows up early, not at the end.
- **Archive filter forgotten in a query.** One shared helper, and a test that archived records are absent from every list, total and search.
- **Scope.** The quick-add, global search, motion polish and shortcuts are real work. They sit late in the plan on purpose, so the core is solid before they're added.

## Decisions to confirm

- Money as integer cents (recommended) versus decimals.
- Tailwind with Radix primitives for styling, versus a ready-made component kit.
- Milestone order: dashboard last, since it needs the data to exist, even though it is the landing page.
