# Spec: Search

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

The search box sits in the top bar (`SH7`). Each table's own search box is in [tables](tables.md) (`T1`).

- `GS1` A **search box** in the top bar, with a search icon and the placeholder "Search organizations, contacts and deals". Its shortcut, `/`, shows at the right end of the box until you type, and `/` or `Cmd/Ctrl+K` put the focus in it (`KB1`). Typing searches organizations, contacts and deals together on the server, 150 ms after the typing pauses. It matches the same fields as their tables (`T1`) and ignores case (`R10`). Search text is at most 200 characters.
- `GS2` The results drop down in a panel under the box, in three groups: Organizations, Contacts, Deals. Each group shows up to 5 in name order, each with the record's key detail: organization name, email, or stage and value. The arrow keys move through the results from the box, and `Enter` or a click opens the record, then the box clears and closes. While a newer search is out, the older results are dimmed and can't be chosen. Esc closes the results, and a second Esc takes the focus out of the box (`KB3`). A click outside also closes them. To a screen reader the box is a combobox, and it says how many results there are.
- `GS3` With the box empty and focused, the panel shows the 5 most recently changed records of each type. No matches: "Nothing found for 'xyz'." A search that fails: "Search isn't working right now." with Try again.
