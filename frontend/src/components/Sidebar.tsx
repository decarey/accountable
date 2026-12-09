import clsx from 'clsx'
import type { ComponentType, SVGProps } from 'react'
import { NavLink } from 'react-router-dom'
import { routes } from '../lib/routes'
import {
  ContactsIcon,
  DashboardIcon,
  DealsIcon,
  OrganizationsIcon,
  PipelineIcon,
  MoonIcon,
  PlusIcon,
  SearchIcon,
} from './icons'
import { Wordmark } from './Wordmark'

type NavItem = {
  label: string
  to: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
}

/** SH1: Dashboard, Pipeline, Deals, Contacts, Organizations, in that order. */
const navItems: NavItem[] = [
  { label: 'Dashboard', to: routes.dashboard(), icon: DashboardIcon },
  { label: 'Pipeline', to: routes.pipeline(), icon: PipelineIcon },
  { label: 'Deals', to: routes.deals(), icon: DealsIcon },
  { label: 'Contacts', to: routes.contacts(), icon: ContactsIcon },
  { label: 'Organizations', to: routes.organizations(), icon: OrganizationsIcon },
]

function Keycap({ children, tone }: { children: string; tone: 'light' | 'dark' }) {
  return (
    <kbd
      className={clsx(
        'ml-auto rounded-md px-1.5 py-0.5 font-mono text-[0.7rem] leading-none font-medium',
        tone === 'dark' ? 'bg-white/15 text-white' : 'bg-page text-ink-soft',
      )}
    >
      {children}
    </kbd>
  )
}

export type SidebarProps = {
  onQuickAdd?: () => void
  onSearch?: () => void
  darkMode?: boolean
  onToggleTheme?: () => void
}

const quietButton =
  'flex items-center gap-3 rounded-control bg-page px-3 py-2.5 text-[0.95rem] font-medium text-ink transition-colors duration-150 hover:bg-tint/60'

export function Sidebar({ onQuickAdd, onSearch, darkMode = false, onToggleTheme }: SidebarProps) {
  return (
    <aside
      aria-label="Main"
      className="sticky top-3 flex h-[calc(100vh-1.5rem)] w-64 shrink-0 flex-col rounded-panel bg-panel p-4 shadow-panel"
    >
      <div className="pt-1 pb-6">
        <Wordmark />
      </div>

      <nav aria-label="Sections" className="flex flex-col gap-1">
        {navItems.map(({ label, to, icon: ItemIcon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === routes.dashboard()}
            className={({ isActive }) =>
              clsx(
                'group flex items-center gap-3 rounded-control px-3 py-2.5 text-[0.95rem] font-medium transition-colors duration-150',
                isActive
                  ? 'bg-sea-green text-midnight'
                  : 'text-ink-soft hover:bg-page hover:text-ink',
              )
            }
          >
            <ItemIcon className="shrink-0 transition-transform duration-150 group-hover:scale-110" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-2">
        <button
          type="button"
          onClick={onQuickAdd}
          className="flex items-center gap-3 rounded-control bg-strong px-3 py-2.5 text-[0.95rem] font-medium text-white transition-colors duration-150 hover:bg-strong/90"
        >
          <PlusIcon className="shrink-0" />
          Quick add
          <Keycap tone="dark">Q</Keycap>
        </button>
        <button type="button" onClick={onSearch} className={quietButton}>
          <SearchIcon className="shrink-0" />
          Search
          <Keycap tone="light">/</Keycap>
        </button>
        {/* SH5: a toggle button, so a screen reader hears whether dark mode is on. */}
        <button
          type="button"
          aria-pressed={darkMode}
          onClick={onToggleTheme}
          className={quietButton}
        >
          <MoonIcon className="shrink-0" />
          Dark mode
          <Keycap tone="light">D</Keycap>
        </button>
      </div>
    </aside>
  )
}
