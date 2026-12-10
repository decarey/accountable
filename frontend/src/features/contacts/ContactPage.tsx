import { type ReactNode, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { TimelinePanel } from '../activities'
import { ApiError } from '../../api/errors'
import { AddedBy } from '../../components/AddedBy'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { ErrorState } from '../../components/ErrorState'
import { EditIcon, TrashIcon } from '../../components/icons'
import { Panel } from '../../components/Panel'
import { Skeleton } from '../../components/Skeleton'
import { routes } from '../../lib/routes'
import { type Contact, useContact } from './api'
import { ArchiveContactDialog } from './ArchiveContactDialog'
import { ContactFormDialog } from './ContactFormDialog'
import { StatusChip } from './StatusChip'

export type ContactPanels = (contact: {
  id: number
  name: string
  organization: { id: number; name: string } | null
}) => ReactNode

/** C1: header, the deals panel (given by the route table) and the timeline. */
export function ContactPage({ renderPanels }: { renderPanels?: ContactPanels }) {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const query = useContact(id)
  const [editing, setEditing] = useState(false)
  const [archiving, setArchiving] = useState(false)

  if (query.isPending) return <PageSkeleton />

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404
    return missing ? (
      <Panel>
        <EmptyState
          title="We can't find that contact."
          text="It may have been archived."
          action={
            <Link
              to={routes.contacts()}
              className="rounded-control bg-page px-4 py-2.5 text-[0.92rem] font-medium hover:bg-tint/60"
            >
              Back to contacts
            </Link>
          }
        />
      </Panel>
    ) : (
      <Panel>
        <ErrorState message="This contact didn't load." onRetry={() => void query.refetch()} />
      </Panel>
    )
  }

  const contact: Contact = query.data
  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            to={routes.contacts()}
            className="text-[0.88rem] text-ink-soft hover:text-ink hover:underline"
          >
            Contacts
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-[2.6rem] leading-none tracking-tight">{contact.name}</h1>
            <StatusChip status={contact.status} />
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.95rem] text-ink-soft">
            {contact.job_title ? <span>{contact.job_title}</span> : null}
            {contact.organization ? (
              <Link
                to={routes.organization(contact.organization.id)}
                className="text-cerulean-ink hover:underline"
              >
                {contact.organization.name}
              </Link>
            ) : null}
            {contact.email ? (
              <a
                href={`mailto:${encodeURIComponent(contact.email).replace('%40', '@')}`}
                className="text-cerulean-ink hover:underline"
              >
                {contact.email}
              </a>
            ) : null}
            {contact.phone ? (
              <a
                href={`tel:${contact.phone.replace(/[^0-9+]/g, '')}`}
                className="text-cerulean-ink hover:underline"
              >
                {contact.phone}
              </a>
            ) : null}
          </p>
          <div className="mt-2">
            <AddedBy
              createdBy={contact.created_by}
              createdAt={contact.created_at}
              updatedBy={contact.updated_by}
              updatedAt={contact.updated_at}
              changed={contact.changed}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button icon={EditIcon} onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button variant="danger" icon={TrashIcon} onClick={() => setArchiving(true)}>
            Delete
          </Button>
        </div>
      </header>

      <div className="grid gap-4">
        {renderPanels?.({ id: contact.id, name: contact.name, organization: contact.organization })}
        <TimelinePanel scope={{ kind: 'contact', id: contact.id }} />
      </div>

      <ContactFormDialog open={editing} onOpenChange={setEditing} contact={contact} />
      <ArchiveContactDialog
        contact={archiving ? contact : null}
        onClose={() => setArchiving(false)}
        onArchived={() => void navigate(routes.contacts())}
      />
    </>
  )
}

function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading contact">
      <Skeleton className="mb-3 h-10 w-72" />
      <Skeleton className="mb-6 h-5 w-64" />
      <div className="grid gap-4">
        <Skeleton className="h-32 rounded-panel" />
        <Skeleton className="h-40 rounded-panel" />
      </div>
    </div>
  )
}
