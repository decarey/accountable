# Spec: Dashboard

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

The landing page: how sales are going at a glance. Top to bottom, in panels on a grid:

1. `D1` **Welcome banner** (first run, until dismissed): "This is sample data so you can look around. Reset it any time with `npm run seed`, or start fresh by archiving what you don't need." Dismiss button; the dismissal is stored in the database so it survives a refresh and a restart. The banner waits for the settings, so it never flashes, and doesn't show if they fail to load.
2. `D2` **Four figures**: Open pipeline value, Expected revenue, Won this month (count and value), Deals running late (count, links to Deals filtered to late).
3. `D3` **Won by month** (beside the funnel): bar chart of revenue won, last 12 months, with the count of deals won as a line on a second axis. The legend names each measure with its side, and hover shows both. A deal counts in the month of its most recent move to Won, from stage history, not its close date; a deal no longer Won counts in no month.
4. `D4` **Pipeline funnel**: horizontal bands, one per open stage plus Won, in that order, whose width follows the value that has reached at least that stage. A deal counts with its full value in every band up to the highest stage it has ever reached, from its stage history and current stage, ignoring Lost. A lost deal counts up to where it got; a deal moved back from Won still counts at Won. Names sit beside every band; hover or focus shows deals and share.
5. `D5` **Pipeline by stage** (beside Follow-ups): one bar per open stage, its lower segment expected revenue and its upper segment the rest of the open value, with the expected revenue labelled.
6. `D6` **Follow-ups**: one list of open follow-ups sorted by date, oldest first. Overdue rows have a Raspberry date and "3 days overdue"; one due today is not overdue. Each row: what, who, when, a checkbox to mark done (the row fades, then saves; the toast says "Follow-up marked done." with Undo for 8 seconds; a failed save brings it back), and a click to open its deal, or its contact if it has no deal. Shows 10, with "See all" expanding in place.
7. `D7` **Recent activity** (full width): the latest 10 activities and stage moves across everything, newest first.

`D8` Charts follow the dataviz skill within the brand: stages keep their `T10` colours (with the `T11` changes in dark mode), and each chart carries what colour alone cannot (names beside the bands, a legend, a tooltip, and a table of the numbers for screen readers). Marigold and Coral never sit side by side without a name. Every panel has a one-line empty state.
