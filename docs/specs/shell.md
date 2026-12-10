# Spec: App shell

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

- `SH1` Left sidebar (white panel on the `#F0F4F5` page in light mode; see `SH6` for dark): wordmark, then Dashboard, Pipeline, Deals, Contacts, Organizations. The current section is marked with Sea Green. At the bottom of the sidebar, a **Quick add** button, a **Search** button and a **Dark mode** button (`SH5`), each showing its shortcut.
- `SH2` Content area: page title in Instrument Serif, actions on the right of the title row, content in rounded panels, white in light mode and black in dark (`SH6`). No outlines and no single-edge borders.
- `SH3` Laptop and desktop only; minimum supported width 1100px, with nothing wider than the window at that width.
- `SH5` Below Search at the bottom of the sidebar, a **Dark mode** button showing its shortcut, `D`. It is a toggle button: pressed in dark mode, not pressed in light mode, and it says so to a screen reader. It switches the whole app at once, with no reload and nothing lost on the page.
- `SH6` **Light and dark mode.** Light mode is the default. The choice is remembered in this browser (not in the database, and not taken from the device's own setting), and a reload or a new tab opens in the remembered mode with no flash of the other one. Light mode looks exactly as it did before dark mode existed, apart from the button. Dark mode uses the brand's dark surfaces: page `#04232E`, black panels and cards, Sea Mist ink. It covers every screen and everything on it: tables, forms, record pages, the pipeline board, the dashboard and its charts, dialogs, the search palette, menus, toasts and the not-found and error pages.

Layout of the shell, with the dashboard as the example:

```mermaid
flowchart LR
  subgraph Sidebar
    direction TB
    logo["<b>Accountable</b>"] ~~~ nav1["Dashboard"] ~~~ nav2["Pipeline"] ~~~ nav3["Deals"] ~~~ nav4["Contacts"] ~~~ nav5["Organizations"] ~~~ qa["Quick add · Q"] ~~~ sr["Search · /"] ~~~ dm["Dark mode · D"]
  end
  subgraph Content["Dashboard"]
    direction TB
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
    welcome ~~~ Figures ~~~ Charts ~~~ Middle ~~~ recent
  end
  Sidebar ~~~ Content
```

- `SH4` Routes: `/` dashboard, `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`. An unknown route shows a friendly not-found page with a link home.

## Keyboard

| ID | Key | Action |
| --- | --- | --- |
| `KB1` | `/` or `Cmd/Ctrl+K` | Open global search |
| `KB2` | `Q` | Open quick-add |
| `KB3` | `Esc` | Close the open dialog, palette or menu (the top one). In a text box with no dialog open, it takes the focus out of the box so the shortcuts work again |
| `KB4` | `Enter` | Submit the focused form. A save already under way is not started again |
| `KB5` | `Tab` | Reaches everything, in reading order, with a visible focus ring. Each choice in a filter row is its own Tab stop, chosen with Enter or Space |
| `KB7` | `D` | Switch between light and dark mode (`SH5`) |

`KB6` Single-letter shortcuts (`/`, `Q`, `D`) are ignored while typing in any field, and all shortcuts are ignored while a dialog or the search palette is open. `Cmd/Ctrl+K` is a chord, so it opens search from inside a field too.
