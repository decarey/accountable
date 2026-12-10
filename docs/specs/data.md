# Spec: Data

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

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

## Storage and start-up

The database is `data/accountable.db` under the repository root (`DATABASE_URL` overrides it). On start the backend runs the migrations; a database that had no migration history is new and gets the sample data, and an existing one is never reseeded. The database file, its backups and any data folder the app creates are readable by their owner only (not on Windows). In development the backend is on port 8000 and the app on 5173 with `/api` proxied; the tests use 8100 and 5174 and their own database.

## Sample data (default seed)
`SD1` Realistic data so every screen looks alive the first time: about 25 organizations over eight industries, 60 contacts across all three statuses (a handful with no email), 45 deals: 27 open across all four stages (including 8 with close dates in the coming months and 4 late), 12 won and 6 lost across the past 12 months with a visible upward trend. About 120 activities, 6 follow-ups due this week and 4 overdue, plus stage history for every deal and the stage-change entries. A few organizations have long names and a few contacts have none of the optional fields, to exercise the layout. The seed is the same every time and dated from today, so it always looks current.

`SD2` `npm run seed -- --large` adds about 5,000 organizations, contacts and deals for performance checks.

## Reset command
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
