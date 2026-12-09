import { Link } from 'react-router-dom'
import { routes } from '../lib/routes'
import { Panel } from './Panel'

/** SH4: an unknown route shows a friendly page with a link home. */
export function NotFound() {
  return (
    <Panel className="flex min-h-80 flex-col items-start justify-center gap-4">
      <p className="font-serif text-4xl">We can't find that page.</p>
      <p className="max-w-prose text-midnight-soft">
        The link may be old, or the record may have been archived.
      </p>
      <Link
        to={routes.dashboard()}
        className="rounded-control bg-sea-green px-4 py-2.5 font-medium text-midnight transition-colors hover:bg-sea-green/85"
      >
        Go to the dashboard
      </Link>
    </Panel>
  )
}
