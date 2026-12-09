# Plan: dark mode

Spec: `SH5`, `SH6`, `KB7`, `T11`, `DEC9`, and the changed `SH1`, `KB6`, `D8`, `QB4`, `DEC4`.

## Approach

Tailwind 4 turns every `--color-*` in `@theme` into a utility that reads the CSS variable at run time. So dark mode needs no JavaScript per component: `theme.css` gets one `:root[data-theme='dark']` block that gives the **role** tokens their dark values, and a small `lib/theme.ts` sets `data-theme` on `<html>`. Everything that uses a role token follows the mode by itself, including the Recharts SVGs, which already read `var(--color-…)`.

The work is mostly renaming. Today, colour names are used for roles: `text-midnight` means "ink", `bg-white` means "panel", and `bg-sea-mist/60` means "hover". In dark mode those roles need new values, but the brand colours themselves must not change. Midnight text on a Sea Green chip has to stay Midnight. So:

- **Brand constants** (`sea-green`, `marigold`, `coral`, `cerulean`, `raspberry`, `midnight`, `sea-mist`, and the `-deep` fills `cerulean-deep`, `raspberry-deep`) keep one value in both modes. They are used for chips, large fills and text on those fills.
- **Role tokens** take a second value in dark mode. Their light values are today's values, so light mode renders the same pixels.

No new dependency is needed. The toggle is about 40 lines of our own code.

## Dark tokens, for review

Contrast figures are WCAG ratios against the dark page `#04232E` and a black panel `#000000`. The AA target is 4.5 for text. For the Deep Teal fill it is 3 against the panel, as a large non-text shape.

| Role token | Used for | Light (unchanged) | Dark | Contrast in dark |
| --- | --- | --- | --- | --- |
| `page` | page background, inputs, quiet buttons | `#F0F4F5` | `#04232E` (brand) | n/a |
| `panel` | panels, cards, dialogs, palette, menus, sidebar | `#FFFFFF` | `#000000` (brand) | n/a |
| `ink` (new) | body text | `#073B4C` | `#CDD8DB` Sea Mist (brand) | 11.2 page, 14.4 panel |
| `ink-soft` (new) | secondary text | `#476470` | `#8FA9B2` | 6.6 page, 8.5 panel |
| `tint` (new) | hover and selected washes (`/30` to `/60`), avatar circles | `#CDD8DB` | `#24505F` | ink 7.9, soft ink 4.6 on the `/60` wash over the page |
| `line` (new) | table header rule, chart grid lines | `#CDD8DB` | `#24505F` | n/a |
| `strong` (new) | Midnight used as a fill (`T11` list), with white text | `#073B4C` | `#2A6478` Deep Teal | white 6.6; 3.2 against the panel |
| `sea-green-on-strong`, `coral-on-strong` (new, added during the build) | the toast's action and icons, on a `strong` fill | `#06D6A0`, `#F78C6B` | `#8FF5D6`, `#FFB59E` | 5.1 and 3.9 on Deep Teal (the brand shades give 3.5 and 2.8) |
| `sea-green-ink` | small Sea Green text | `#037C5D` | `#06D6A0` | 8.7 page, 11.1 panel |
| `marigold-ink` | small Marigold text | `#8A6825` | `#FFC145` | 10.1 page, 13.0 panel |
| `coral-ink` | small Coral text | `#A15B46` | `#F78C6B` | 6.9 page, 8.9 panel |
| `cerulean-ink` (new) | small Cerulean text (links, info) | `#0F7799` | `#4FB3D9` | 6.8 page, 8.8 panel |
| `raspberry-ink` (new) | small Raspberry text (errors, Late, overdue) | `#C43A5B` | `#FF7B98` | 6.6 page, 8.5 panel |
| `--shadow-panel`, `--shadow-lift` | panel and popover shadows | Midnight based | black based, a little stronger | n/a |

`color-scheme: dark` is also set in dark mode, so scrollbars, the date picker and other native controls match.

Not changed, by design (`T11`): chip fills and their text, the Sea Green active-section marker, `text-white` on fills, the `bg-white/10` and `bg-white/15` details on dark fills, and the dialog overlay (`midnight/45`, which dims well over both modes).

## Files, in order of work

1. **Tokens**: `frontend/src/theme/theme.css`
   - Add the new role tokens with today's values, and the `:root[data-theme='dark']` block. Keep `midnight-soft` as the constant fill that `DropZones` and the `StageChart` legend use.
   - `frontend/src/index.css`: `html` uses `ink` instead of `midnight`, and so does the focus outline. Set `color-scheme` per mode.
2. **Token test**: `frontend/src/theme/tokens.test.ts`
   - Read both blocks.
   - Assert every light role value equals the value it replaces (the "looks exactly the same" guard).
   - Run every pairing from the table above in dark mode (`[QB4] [T11]`).
3. **Rename the role uses** (mechanical, file by file; `rg` lists them):
   - `text-midnight` → `text-ink` and `text-midnight-soft` → `text-ink-soft`, except text on a brand fill: the active nav item, chips, and Midnight text on Sea Green, Marigold or Coral.
   - `bg-white` (focus states, `SegmentedFilter`, the palette list) → `bg-panel`, and `ring-white` → `ring-panel`.
   - `bg-sea-mist/…`, `divide-sea-mist/…` and `border-sea-mist` used as washes → `tint`. The grey chip and chart "no value" swatches stay `sea-mist`.
   - `shadow-[0_1px_0_var(--color-sea-mist)]` and the chart grids → `line`.
   - `text-cerulean-deep` and `text-raspberry-deep` → the `-ink` tokens. Focus and error rings in `Field`, `SearchSelect` and `ActivityFields` move to the `-ink` token for errors; the Cerulean focus ring stays.
   - `bg-midnight` as a fill → `bg-strong`. This covers `Toast`, `ChartPanel` tooltip, `FunnelChart` tooltip and Negotiation band, `BoardColumn` Negotiation, `Chip` midnight, `StageStepper` and `ActivityFields` chosen states, `WelcomeBanner`, the Quick add button, and the `WonByMonthChart` line and marker. In `StageChart` and `WonByMonthChart`, the `var(--color-midnight)` used for the Negotiation series becomes `var(--color-strong)`, and the one used for labels becomes `var(--color-ink)`.
   - `Wordmark`: its Midnight letters become `ink`.
4. **Mode state**: `frontend/src/lib/theme.ts` (new), with a unit test
   - `readTheme()` returns `'light'` unless storage says `'dark'`, so a missing value, a bad value or blocked storage all give light.
   - `applyTheme(theme)` sets `data-theme` on `<html>`.
   - `useTheme()` returns `[theme, toggle]` and saves to `localStorage` under `accountable.theme`.
5. **No flash on load**: `frontend/index.html`
   - A five-line inline script in `<head>` reads the same key and sets `data-theme` before the CSS paints.
   - A Vitest test reads `index.html?raw` and checks it uses the same key and value as `lib/theme.ts`, so the two can't drift.
6. **Shortcut**: `frontend/src/lib/shortcuts.ts`
   - `Shortcut` gains `'theme'`, and `d` maps to it under the same `KB6` rules.
   - Add cases to `lib/shortcuts.test.ts`: `D` toggles; it is ignored in a field, with a modifier key, or with a dialog open.
7. **Button and wiring**: `components/Sidebar.tsx` and `components/AppShell.tsx`
   - `AppShell` calls `useTheme()` and adds `theme` to `useGlobalShortcuts`.
   - `Sidebar` gets `darkMode` and `onToggleTheme` props and renders the **Dark mode** button under Search, styled like Search, with `aria-pressed` and a moon icon (`MoonIcon`, the same in both modes) added to `components/icons.tsx` and a `D` keycap.
   - A new `components/Sidebar.test.tsx` covers the label, the pressed state and the click.
8. **End-to-end**: `e2e/theme.spec.ts` (new), following `e2e/organizations.spec.ts`
   - `[SH5] [SH6]` A new browser opens in light mode, and the button is not pressed. A click switches `<html>` to dark and the page background to `#04232E`. A reload is still dark, with no light frame: `data-theme` is checked on `DOMContentLoaded`, before React mounts.
   - `[KB7]` `D` switches the mode back, and `D` typed in a search box does not.
   - `[SH6]` The mode holds across the sections: it visits the dashboard, pipeline, a record page and a dialog.
9. **Accessibility in dark mode**: `e2e/accessibility.spec.ts`
   - Run the existing axe passes over every screen, and over the dialogs, palette and menus, a second time in dark mode (`[QB4] [QB5] [T11]`).
   - Tab-order checks are unchanged. The new button is one more Tab stop in the sidebar, so update the expected order.
10. **Screenshots**: with the app running on the sample data, take the dashboard and the pipeline at 1440×900 in both modes, using the Playwright MCP browser. Save them as `docs/changes/dark-mode/{dashboard,pipeline}-{light,dark}.png`. This is a one-off step, not a script kept in the repo.
11. **Trace and docs**: add `DEC9` to `scripts/trace-manual.json`, matching the other `DEC` entries. Update `docs/STATUS.md`, and update the layout paragraph in `AGENTS.md` for `lib/theme.ts`.

## Risks

- **Light mode drifting.** The rename touches about 40 files, and one wrong swap changes a light colour. Guards:
  - Every new light role value equals the value it replaces, and the token test asserts it.
  - Before step 3, take light screenshots of every screen on this branch's starting commit, then compare them pixel by pixel afterwards with the sidebar's bottom strip masked.
  - Any difference is a bug.
- **Midnight's two roles.** Midnight is ink on light surfaces and a fill elsewhere, so the rename has to judge each use: text on Sea Green, Marigold or Coral stays Midnight. Step 3 goes through the files one at a time rather than with a blind find and replace, and the dark axe pass catches what slips through.
- **Opacity modifiers on variables.** `bg-tint/60` compiles to `color-mix()` over the variable. Tailwind 4 already does this for today's `bg-sea-mist/60`, so it isn't new, but the dark screenshots are checked for washes that turned out too strong.
- **Flash on reload.** In a production build, the CSS loads before the module script, so without the inline script a dark-mode reload would show one light frame. The inline script and the e2e check on `DOMContentLoaded` cover this.
- **Storage blocked** (private windows, strict settings): `readTheme()` and the save both catch the error and fall back to light, with no console error (`QB3`).
- **Charts.** Recharts draws some colours from props rather than CSS. Any colour passed as a literal hex string wouldn't follow the mode. None exist today (checked with `rg '#[0-9a-f]{6}'` over `features/`), and the token test keeps it that way by failing on a hex literal in `.tsx`.

## Proof

| Spec ID | Proved by |
| --- | --- |
| `SH5` | `Sidebar.test.tsx` (label, `aria-pressed`, click); `e2e/theme.spec.ts` |
| `SH6` | `e2e/theme.spec.ts` (default light, remembered after reload, no flash, holds across sections); `lib/theme.test.ts` (fallbacks); light-mode pixel comparison (manual, recorded in STATUS) |
| `KB7` | `lib/shortcuts` unit tests; `e2e/theme.spec.ts` |
| `KB6` | existing shortcut tests, extended to `D` |
| `T11` | `tokens.test.ts` dark pairings; dark axe pass |
| `QB4` | `tokens.test.ts` (both modes); axe in both modes |
| `QB5` | axe in both modes; Tab-order test with the new stop |
| `D8` | dark screenshots of the dashboard checked by eye |
| `DEC9` | `scripts/trace-manual.json` |

## What changed during the build

- Two shades added, `sea-green-on-strong` and `coral-on-strong`, in the token table above and in `T11`. The toast puts brand Sea Green text on the `strong` fill, which gives only 3.5:1 on Deep Teal.
- `--chart-faint-opacity` (0.3 light, 0.5 dark) in `theme.css`. At 30%, the "rest of the value" bars in "Pipeline by stage" almost disappear on black.
- The Won by month line and its legend use `ink`, not `strong`. It is a line, not a fill, and Sea Mist reads better on black than Deep Teal.
- Text on Sea Green washes (`bg-sea-green/25` in the stepper, `/15` in the Won drop zone) uses `ink`. Midnight on a dark green wash is unreadable.
- Two `'#fff'` literals in the charts became `var(--color-panel)`. The new token test now forbids hex literals in `.tsx`.
- From the review: the current stage's Won or Lost button on a deal page was disabled, so it was drawn at half strength (2.5:1 in light, 1.4:1 in dark). `DP1` now says the current stage is marked at full strength. The button stays enabled, a click on it does nothing, and Lost uses a new `strong` variant of `Button`. The look changes slightly in light mode too, which you approved.
- From the review: the axe tests in `e2e/accessibility.spec.ts` were titled from a variable, which `scripts/check-trace.mjs` cannot read. They are now four tests with literal titles, and the dark ones start with `[T11]`.

Done when `npm run check` passes, the four screenshots are in this folder, and the light-mode comparison shows no difference outside the new button.
