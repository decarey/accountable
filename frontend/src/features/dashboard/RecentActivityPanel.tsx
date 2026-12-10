import { Link } from 'react-router-dom'
import { ArrowRightIcon } from '../../components/icons'
import { describeTimestamp, timeOf } from '../../lib/dates'
import { routes } from '../../lib/routes'
import { type Activity, isActivityType, typeIcon, typeLabel } from '../activities'
import { ChartPanel, PanelEmpty } from './ChartPanel'

function Entry({ entry }: { entry: Activity }) {
  const { label, title } = describeTimestamp(entry.occurred_at)
  const system = entry.kind !== 'user'
  const type = isActivityType(entry.type) ? entry.type : 'note'
  const Icon = system ? ArrowRightIcon : typeIcon[type]
  const owner = entry.deal
    ? { name: entry.deal.name, to: routes.deal(entry.deal.id) }
    : entry.contact
      ? { name: entry.contact.name, to: routes.contact(entry.contact.id) }
      : null
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${system ? 'bg-page' : 'bg-tint/50'}`}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`truncate ${system ? 'text-ink-soft' : ''}`}>{entry.description}</p>
        <p className="truncate text-[0.84rem] text-ink-soft">
          {system ? 'Stage change' : typeLabel[type]} ·{' '}
          <time dateTime={entry.occurred_at} title={title}>
            {label}, {timeOf(entry.occurred_at)}
          </time>
          {` · by ${entry.created_by.name}`}
          {owner ? (
            <>
              {' · '}
              <Link
                to={owner.to}
                className="text-cerulean-ink underline underline-offset-2 hover:decoration-2"
              >
                {owner.name}
              </Link>
            </>
          ) : null}
        </p>
      </div>
    </li>
  )
}

/** D7, AMB-22: the latest ten entries across everything, newest first, each naming who did it. */
export function RecentActivityPanel({ entries }: { entries: Activity[] }) {
  return (
    <ChartPanel
      title="Recent activity"
      subtitle="Notes, calls, emails and stage moves, newest first"
      className="col-span-5"
      delay={400}
    >
      {entries.length === 0 ? (
        <PanelEmpty>Nothing has happened yet. Log a note on a contact or deal.</PanelEmpty>
      ) : (
        <ul aria-label="Recent activity" className="grid grid-cols-2 gap-x-10 divide-page">
          {entries.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </ChartPanel>
  )
}
