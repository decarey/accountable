# Spec: Global search

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

`GS1` A command palette (cmdk). Typing searches organizations, contacts and deals together on the server (debounced 150 ms), by the same fields as their tables, grouped by type, up to 5 per group in name order, showing the record's key detail (organization name, email, stage and value). Arrow keys and `Enter` jump to the record. While a newer search is out, the older results are dimmed and can't be chosen. An empty query shows the 5 most recently changed records of each type. No matches: "Nothing found for 'xyz'."
