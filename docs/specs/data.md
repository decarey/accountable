# Spec: Data

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

```mermaid
erDiagram
  users ||--o{ organizations : "adds and changes"
  users ||--o{ contacts : "adds and changes"
  users ||--o{ deals : "adds and changes"
  users ||--o{ activities : "adds and changes"
  users ||--o{ settings : has
  organizations ||--o{ contacts : has
  organizations ||--o{ deals : has
  contacts |o--o{ deals : "main contact"
  contacts |o--o{ activities : has
  deals |o--o{ activities : has
  deals ||--o{ deal_stage_history : has
  users {
    int id PK
    string auth_id
    string email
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
    int user_id PK
    string key PK
    string value
  }
```

`DB1` Every table also has `created_at`, `updated_at`, `owner_id` (who added the row; null on the rows of `users`) and `archived_at` (null unless archived), which the diagram leaves out. Organizations, contacts, deals and activities also have `updated_by_id`, who last changed them (`R7`). `settings` is keyed by `user_id` and `key` and has no `id`. `position` orders cards within a column. Money is stored as integer cents. Stages are stored as spelled (`New` ... `Lost`); statuses, activity types and kinds are lowercase (`lead`, `note`, `stage_change`), with a check constraint on each. The duplicate rules are enforced in the service and backed by a partial unique index (lowercase email or name, where not archived). Beyond the tables above:

- `DB2` `settings`: user_id, key, value. Each person's own (for the welcome banner).
- `DB3` `deal_stage_history`: deal_id, from_stage, to_stage, changed_at. Written on every stage change, including creation (with no `from_stage`), and used for the funnel and for "won in month X". Every later stage change also writes a timeline entry, an `activities` row with `kind = 'stage_change'`, "Moved from Proposal to Negotiation". All stage changes go through one function.
- `DB4` Indexes on archived flag plus the searched and sorted columns, and on `deals(stage, position)` and `activities(follow_up_date)`.
- `DB5` `users`: id, auth_id, email, name. `auth_id` is the id the person's sign-in gives them: their Supabase user id, or a made-up teammate's local id (`AU6`). It is unique, and null only for user 1. User 1 is "Sample data". It can't sign in, and it is shown as having added the sample data and anything recorded before sign-in existed. People are added as they first sign in (`AU5`).
- `DB6` On Postgres, row-level security is on for every table, with no policies. The publishable key is public by design, so this stops anyone using it to read or change the tables through Supabase's own Data API. The backend connects as the database's owner, so it is unaffected. A migration turns it on, and every table a later change adds gets it in the same migration.

## Storage and start-up

The shared app keeps its data in Postgres on Supabase, at `DATABASE_URL` (`RUN2`). On a developer's computer and in the tests, the database is a SQLite file, `data/accountable.db` under the repository root, and the tests use their own (`RUN1`). On start the backend runs the migrations. A database that had no migration history is new and gets the sample data, on Supabase as well, and an existing one is never reseeded. A local database always has the three made-up teammates: they are added on start when missing, so an existing local database gets them too (`AU6`). The shared database never does. The SQLite file, its backups and any data folder the app creates are readable by their owner only (not on Windows). In development the backend is on port 8000 and the app on 5173 with `/api` proxied; the tests use 8100 and 5174 and their own database.

## Sample data (default seed)
`SD1` Realistic data so every screen looks alive the first time: about 25 organizations over eight industries, 60 contacts across all three statuses (a handful with no email), 45 deals: 27 open across all four stages (including 8 with close dates in the coming months and 4 late), 12 won and 6 lost across the past 12 months with a visible upward trend. About 120 activities, 6 follow-ups due this week and 4 overdue, plus stage history for every deal and the stage-change entries. A few organizations have long names and a few contacts have none of the optional fields, to exercise the layout. The seed is the same every time and dated from today, so it always looks current. All of it is added by the "Sample data" user (`DB5`).

`SD2` `npm run seed -- --large` adds about 5,000 organizations, contacts and deals for performance checks.

## Reset command
`RS1` `npm run seed` resets the local SQLite database only. Pointed at a Postgres database it refuses, saying that it only resets the local database, and changes nothing, so it can never clear the shared data. It prints what it will delete (counts per table and the database path), waits for `y`, copies the database to `<name>.backup-YYYYMMDD-HHMMSS` beside it (with `-2` and so on if that name is taken), prints that path, then drops every table, migrates from scratch and recreates the Sample data user, the made-up teammates, the settings and the sample data. This clears anything archived and brings the welcome banner back for everyone. `--yes` skips the question. If there is nothing to back up (a new database) it says so and carries on.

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
