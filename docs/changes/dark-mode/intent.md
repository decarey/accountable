# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Decisions

- The choice is remembered in this browser only (local storage), not in the database settings. It is applied before the first paint, so a reload in dark mode never flashes light. No API or migration change.
- The toggle is a button at the bottom of the sidebar, beside Quick add and Search (`SH1`), so it is on every page. It also has a single-letter shortcut, `D`, which follows the same rules as `/` and `Q` (`KB6`: ignored while typing in a field or while a dialog or the palette is open).
- The dark palette is derived from the brand. The brand skill already names the dark surfaces (page `#04232E`, black panels and cards, Sea Mist ink); the rest (lighter shades for small coloured text, a quieter secondary ink, and a stand-in for Midnight where it is a fill) is chosen to pass WCAG AA on dark (`QB4`, `T10`). The plan lists every dark token for review before it is built.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
