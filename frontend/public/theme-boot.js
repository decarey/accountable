// SH6: apply the remembered theme before the first paint, so a reload in dark mode never flashes
// light. Light or Dark as chosen; System, or nothing remembered, follows the device. It is a file
// of its own so the page's content policy needs no inline script. The key and values match
// src/lib/theme.ts (checked by theme.test.ts).
/* global window, document */
{
  try {
    const choice = window.localStorage.getItem('accountable.theme')
    const dark =
      choice === 'dark' ||
      (choice !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    if (dark) document.documentElement.dataset.theme = 'dark'
  } catch {
    // Storage refused: show light, the default.
  }
}
