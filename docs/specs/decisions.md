# Spec: Settled decisions

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

Design choices made when the product was built. Each is part of the behaviour above; they are listed so they aren't reopened by accident.

1. `DEC1` **Funnel meaning**: a deal counts at every stage it has reached, using stage history (`D4`).
2. `DEC2` **Delete wording**: the row button is "Delete"; the confirmation and its button say "Archive", with a line that the record is hidden but kept (`T6`).
3. `DEC3` **Won this month** is a dashboard figure, and Won by month covers the last 12 months (`D2`, `D3`).
4. `DEC4` **Shortcuts**: `/` and `Cmd/Ctrl+K` go to the search box, `Q` opens quick-add, `D` switches between light and dark (`KB1`, `KB2`, `KB7`).
5. `DEC5` **Page size**: 25 rows, with no control to change it (`T3`).
6. `DEC6` **Money**: integer cents everywhere except where shown (`R1`).
7. `DEC7` **Styling**: Tailwind CSS with Radix UI primitives, no component kit.
8. `DEC8` **Won and Lost deals can move back** to any open stage from the deal page stepper or the edit form, placed last in that column with that stage's probability.
9. `DEC9` **Theme** is a choice of Light, Dark or System in the user menu, remembered per browser, with System as the default. `D` still switches between light and dark (`SH6`, `SH8`, `KB7`).
10. `DEC10` **Sign-in** is Supabase Auth with an email and password only. There is no sign-up page: people are added in Supabase's dashboard, with sign-ups turned off there (`AU5`).
11. `DEC11` **No roles**: everyone signed in can see and do everything.
12. `DEC12` **Search** is a box in the top bar with its results beneath it, in place of the search palette (`GS1`, `GS2`).
13. `DEC13` **Names** come from the Display name set in Supabase, or the part of the email before the `@` (`AU5`).
14. `DEC14` **Two ways to run**: on a developer's computer with SQLite and made-up teammates, never touching Supabase, and shared on Render against Supabase (`RUN1`).
