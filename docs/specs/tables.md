# Spec: Shared table (Organizations, Contacts, Deals)

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

- `T1` Search box above the table, filters as you type after 250 ms, case-insensitive substring match on trimmed text, in any alphabet (`R10`). What it matches: organizations by name, industry and website; contacts by name, email, phone, job title and organization name; deals by name and organization name. Numbers and dates are not searched. Search text is at most 200 characters. The query, and the table's filters, show in the URL (`?q=`, `?status=`, `?stage=`, `?late=true`) so a refresh or a link keeps them.
- `T2` Every column sorts on the server, including counts and expected revenue. Click a heading to sort ascending, again for descending, a third time to return to the default. On the default column the first click goes to descending, since the list already starts ascending. The sorted column shows an arrow. Empty values sort last in both directions; ties break on id so paging is stable. Sorting ignores case and accents, so a name sits with its letter. Sort, order and page live in the URL.
- `T3` Server-side paging, 25 rows per page, with first/previous/next/last, the range ("26 to 50 of 3,412") and no layout jump between pages. Cells stay on one line except the name column, which may wrap. A page outside the range in the URL reads as page 1.
- `T4` Row: click anywhere to open the record's page. The last cell has Edit and Delete icon buttons, which don't open the record.
- `T5` **Add** button top right opens a dialog (see forms). After saving, the table refreshes and the new row is briefly highlighted.
- `T6` **Delete** opens a confirmation naming the record and the counts, e.g. "Archive Acme Ltd? This also archives 4 contacts, 3 deals and 12 activities." The activity count includes stage-change entries and counts each activity once. Buttons: Cancel, and a Raspberry "Archive", with a line saying the record is hidden but kept.
- `T7` **Empty states**: no records at all ("No organizations yet. Add the first one." with the button); no matches ("Nothing matches 'xyz'." with Clear search).
- `T8` Table headers stay visible while scrolling. Keyboard: arrow keys move between rows, `Enter` opens.

## Columns

| ID | Table | Columns (default sort first) |
| --- | --- | --- |
| `TC1` | Organizations | **Name**, Industry, Website, Contacts (count), Open deals (count), Updated |
| `TC2` | Contacts | **Name**, Organization, Job title, Email, Phone, Status (coloured chip), Updated; status filter above the table (All, Lead, Qualified, Customer) |
| `TC3` | Deals | Name, Organization, Stage (chip), Value, Probability, Expected revenue, **Close date** (default sort, soonest first), with the Late marker beside it; stage filter above (All, each stage) and a "Late only" filter |

`T9` Late deals show a Raspberry "Late" marker beside the close date, and the date itself in Raspberry. There is no separate Late column.

## Archiving with a confirmation

```mermaid
sequenceDiagram
  actor U as Salesperson
  participant UI as Table or record page
  participant API
  participant DB as Database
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
