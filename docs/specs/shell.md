# Spec: App shell

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

- `SH1` Left sidebar (white panel on the `#F0F4F5` page in light mode; see `SH6` for dark): wordmark, then Dashboard, Pipeline, Deals, Contacts, Organizations. The current section is marked with Sea Green. At the bottom of the sidebar, a **Quick add** button showing its shortcut, `Q`.
- `SH2` Content area: page title in Instrument Serif, actions on the right of the title row, content in rounded panels, white in light mode and black in dark (`SH6`). No outlines and no single-edge borders.
- `SH3` Laptop and desktop only; minimum supported width 1100px, with nothing wider than the window at that width.
- `SH5` Retired. The sidebar's Dark mode button became the theme choice in the user menu (`SH8`).
- `SH6` **Light, dark and system theme.** The user menu (`SH8`) offers Light, Dark and System. System follows the device's own setting, and follows it when it changes while the app is open. A browser with no remembered choice starts on System. The choice is remembered in this browser, not in the database and not for each person, and applies to the sign-in screen too. A reload or a new tab opens in the remembered mode with no flash of the other one. A change switches the whole app at once, with no reload and nothing lost on the page. Light mode looks as it did before dark mode existed. Dark mode uses the brand's dark surfaces: page `#04232E`, black panels and cards, Sea Mist ink. It covers every screen and everything on it: the sign-in screen, the top bar and its search results, the user menu, tables, forms, record pages, the pipeline board, the dashboard and its charts, dialogs, menus, toasts and the not-found and error pages.
- `SH7` **Top bar.** Above the content is a top bar on the page colour, with no border and no panel of its own. The search box (`GS1`) is on the left, up to 480px wide, and the user menu button is on the right. The top bar stays in place while the page scrolls, and the content passes under it. The page title row sits below it.
- `SH8` **User menu.** The button is a round Sea Green badge with the signed-in person's initials in Midnight, in both modes. Its name for a screen reader is "Account menu, signed in as Sam Patel, SP", which ends with the initials it shows, so a person using voice control can say what they see (`QB4`). The initials are the first letters of the first two words of the person's name (`AU5`), in capitals, with words split at spaces, dots, hyphens and underscores: "Sam Patel" is SP, "jo.chen" is JC and "Ana" is A. A click opens a menu holding:
  - the person's name, and their email in quiet text
  - **Theme**: Light, Dark or System, the current one ticked. A choice applies at once and leaves the menu open
  - **Sign out** (`AU4`)

  Arrow keys move through the menu, Enter or Space chooses, and Esc closes it and returns the focus to the button.

Layout of the shell, with the dashboard as the example:

```mermaid
flowchart LR
  subgraph Sidebar
    direction TB
    logo["<b>Accountable</b>"] ~~~ nav1["Dashboard"] ~~~ nav2["Pipeline"] ~~~ nav3["Deals"] ~~~ nav4["Contacts"] ~~~ nav5["Organizations"] ~~~ qa["Quick add · Q"]
  end
  subgraph Content["Dashboard"]
    direction TB
    subgraph Top["Top bar"]
      direction LR
      search["Search organizations, contacts and deals · /"] ~~~ menu(("SP"))
    end
    welcome["Welcome banner (until dismissed)"]
    subgraph Figures
      direction LR
      f1["Open pipeline"] ~~~ f2["Expected revenue"] ~~~ f3["Won this month"] ~~~ f4["Running late"]
    end
    subgraph Charts
      direction LR
      c1["Won by month<br/>bars + line"] ~~~ c2["Pipeline funnel"]
    end
    subgraph Middle
      direction LR
      s1["Pipeline by stage"] ~~~ l1["Follow-ups<br/>overdue in red"]
    end
    recent["Recent activity, full width"]
    Top ~~~ welcome ~~~ Figures ~~~ Charts ~~~ Middle ~~~ recent
  end
  Sidebar ~~~ Content
```

- `SH4` Routes: `/` dashboard, `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`. An unknown route shows a friendly not-found page with a link home. Signed out, every route shows the sign-in screen at the same address (`AU1`).

## Keyboard

| ID | Key | Action |
| --- | --- | --- |
| `KB1` | `/` or `Cmd/Ctrl+K` | Put the focus in the search box in the top bar (`GS1`) |
| `KB2` | `Q` | Open quick-add |
| `KB3` | `Esc` | Close the open dialog, search results or menu (the top one). In a text box with no dialog open, it takes the focus out of the box so the shortcuts work again |
| `KB4` | `Enter` | Submit the focused form. A save already under way is not started again |
| `KB5` | `Tab` | Reaches everything, in reading order, with a visible focus ring. Each choice in a filter row is its own Tab stop, chosen with Enter or Space |
| `KB7` | `D` | Switch between light and dark: to the opposite of what is showing, remembered as that choice, so on System it leaves System (`SH6`) |

`KB6` Single-letter shortcuts (`/`, `Q`, `D`) are ignored while typing in any field, and all shortcuts are ignored while a dialog or a menu is open. `Cmd/Ctrl+K` is a chord, so it reaches the search box from inside a field too. Signed out, no shortcut does anything (`AU1`).
