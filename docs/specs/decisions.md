# Spec: Settled decisions

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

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
