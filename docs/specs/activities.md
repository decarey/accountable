# Spec: Activities: timeline and quick-add

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

The rules every form shares are in [forms](forms.md).

## Form

| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-ACT1` | Type | Yes | Note, Call, Email; remembers the last used in this browser, starting at Note |
| `F-ACT2` | Description | Yes | Multi-line, up to 2,000 characters |
| `F-ACT3` | When | No | Defaults to now. On the log form it is a quiet "When: now (change)" link that opens a date and time field; the edit form shows it from the start |
| `F-ACT4` | Follow-up | No | Presets Tomorrow (today + 1), In 3 days (today + 3), Next week (the next Monday after today, so 7 days ahead on a Monday), plus a date picker; click a chosen preset again to clear. Clearing the date also clears done; a new date on a done follow-up opens it again |

## Timeline (contact, deal and organization pages)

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
  participant DB as Database
  U->>Form: type a line, pick "Tomorrow"
  U->>Form: Cmd/Ctrl+Enter, or Log
  Form->>Cache: add entry to top of timeline at once, add follow-up to dashboard list
  Form-->>U: form clears, focus stays in the box
  Form->>API: type, description, deal_id, follow_up_date
  API->>DB: insert activity (who added it, timestamps)
  DB-->>API: saved row
  API-->>Form: activity with id
  Form->>Cache: swap the temporary entry for the saved one
```

- `TL1` At the top, the **inline log form**, with the record already chosen: type toggle (Note, Call, Email), one text box with focus ready, follow-up presets, and **Log** (`Cmd/Ctrl+Enter` also submits). Logging adds the entry to the top at once with no page change, and takes it off again if the save fails. With the type already set, a call with a follow-up is one typed line and two clicks (a preset, then Log), or the keyboard alone.
- `TL2` Entries newest first: icon by type, text, when, who added it (`AU8`), and a follow-up chip (open, overdue in red, or done with a tick). System entries ("Moved from Proposal to Negotiation") are visually quieter and can't be edited or deleted. A timeline shows the latest 500 entries and, when cut, ends with "Showing the latest 500 entries. Older ones are kept but not shown here."
- `TL3` Each user entry has Edit (inline) and Delete (a small confirm, since it archives). Follow-ups can be marked done from the chip; it shows done at once on every timeline holding it and goes back if the save fails.
- `TL4` Empty: "Nothing logged yet. Log the first call." and the form is already focused.

## Quick-add

`Q1` A dialog from any screen: a searchable pick of a contact or deal (recent ones first), then the same fields as the inline form. The dialog closes once the server has saved; a failed save keeps what was typed and shows the message in the dialog. The toast reads "Logged on {name}." with an Open contact or Open deal button. It remembers nothing else, and closes with `Esc`.
