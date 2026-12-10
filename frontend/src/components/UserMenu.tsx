import * as Menu from '@radix-ui/react-dropdown-menu'
import type { ThemeChoice } from '../lib/theme'
import { CheckIcon } from './icons'

export type Account = { name: string; email: string; initials: string }

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

const item =
  'flex cursor-pointer items-center gap-2 rounded-control px-3 py-2 text-[0.95rem] text-ink outline-none select-none data-[highlighted]:bg-page'

/**
 * SH8: the round Sea Green badge with the person's initials, and the menu it opens: who is signed
 * in, the theme (SH6) and Sign out (AU4). Radix gives the arrow keys, Enter, Space and Esc, which
 * returns the focus to the badge.
 */
export function UserMenu({
  account,
  theme,
  onThemeChange,
  onSignOut,
}: {
  account: Account
  theme: ThemeChoice
  onThemeChange: (choice: ThemeChoice) => void
  onSignOut: () => void
}) {
  return (
    // Not modal: the rest of the page stays as it is for a screen reader, and Esc or a click
    // outside still closes it.
    <Menu.Root modal={false}>
      <Menu.Trigger
        aria-label={`Account menu, signed in as ${account.name}, ${account.initials}`}
        className="grid h-9 w-9 place-items-center rounded-full bg-sea-green text-[0.85rem] font-semibold text-midnight transition-transform duration-150 hover:scale-105 focus-visible:shadow-[0_0_0_2px_var(--color-page),0_0_0_4px_var(--color-cerulean)] focus-visible:outline-none"
      >
        <span aria-hidden="true">{account.initials}</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          sideOffset={8}
          className="animate-dialog-in z-50 min-w-64 rounded-panel bg-panel p-1.5 shadow-lift"
        >
          <div className="px-3 pt-2 pb-3">
            <p className="font-medium text-ink">{account.name}</p>
            <p className="text-[0.85rem] text-ink-soft">{account.email}</p>
          </div>
          <Menu.Label className="px-3 pt-1 pb-1 text-[0.74rem] font-semibold tracking-wide text-ink-soft uppercase">
            Theme
          </Menu.Label>
          <Menu.RadioGroup
            value={theme}
            onValueChange={(value) => onThemeChange(value as ThemeChoice)}
          >
            {THEMES.map(({ value, label }) => (
              <Menu.RadioItem
                key={value}
                value={value}
                // A choice applies at once and leaves the menu open (SH8).
                onSelect={(event) => event.preventDefault()}
                className={item}
              >
                <span className="grid h-4 w-4 place-items-center">
                  <Menu.ItemIndicator>
                    <CheckIcon className="h-4 w-4" />
                  </Menu.ItemIndicator>
                </span>
                {label}
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
          <div className="my-1.5" />
          <Menu.Item onSelect={onSignOut} className={item}>
            <span className="h-4 w-4" />
            Sign out
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
