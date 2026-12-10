import { type ReactNode, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { TimelinePanel } from '../activities'
import { ApiError } from '../../api/errors'
import { AddedBy } from '../../components/AddedBy'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { ErrorState } from '../../components/ErrorState'
import { EditIcon, ExternalLinkIcon, TrashIcon } from '../../components/icons'
import { Panel } from '../../components/Panel'
import { Skeleton } from '../../components/Skeleton'
import { webLink } from '../../lib/links'
import { routes } from '../../lib/routes'
import { type Organization, useOrganization } from './api'
import { ArchiveOrganizationDialog } from './ArchiveOrganizationDialog'
import { OrganizationFormDialog } from './OrganizationFormDialog'

/** O1: header, notes, and panels for contacts, deals and the timeline (filled in by later phases). */
export type OrganizationPanels = (organization: { id: number; name: string }) => ReactNode

/**
 * `renderPanels` gives the contacts, deals and timeline panels. The route table supplies them, so
 * no feature imports another to build a page (AGENTS.md).
 */
export function OrganizationPage({ renderPanels }: { renderPanels?: OrganizationPanels }) {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const query = useOrganization(id)
  const [editing, setEditing] = useState(false)
  const [archiving, setArchiving] = useState(false)

  if (query.isPending) return <PageSkeleton />

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404
    return missing ? (
      <Panel>
        <EmptyState
          title="We can't find that organization."
          text="It may have been archived."
          action={
            <Link
              to={routes.organizations()}
              className="rounded-control bg-page px-4 py-2.5 text-[0.92rem] font-medium hover:bg-tint/60"
            >
              Back to organizations
            </Link>
          }
        />
      </Panel>
    ) : (
      <Panel>
        <ErrorState message="This organization didn't load." onRetry={() => void query.refetch()} />
      </Panel>
    )
  }

  const organization: Organization = query.data
  const link = webLink(organization.website)
  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            to={routes.organizations()}
            className="text-[0.88rem] text-ink-soft hover:text-ink hover:underline"
          >
            Organizations
          </Link>
          <h1 className="font-serif text-[2.6rem] leading-none tracking-tight">
            {organization.name}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.95rem] text-ink-soft">
            {organization.website ? (
              link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-cerulean-ink hover:underline"
                >
                  {organization.website.replace(/^https?:\/\//, '')}
                  <ExternalLinkIcon className="h-4 w-4" />
                </a>
              ) : (
                <span>{organization.website}</span> // not a web address: shown, never linked
              )
            ) : null}
            {organization.industry ? <span>{organization.industry}</span> : null}
          </p>
          <div className="mt-2">
            <AddedBy
              createdBy={organization.created_by}
              createdAt={organization.created_at}
              updatedBy={organization.updated_by}
              updatedAt={organization.updated_at}
              changed={organization.changed}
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

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel aria-labelledby="notes-heading" className="lg:col-span-2">
          <h2 id="notes-heading" className="mb-2 text-[1.05rem] font-semibold">
            Notes
          </h2>
          {organization.notes ? (
            <p className="whitespace-pre-wrap">{organization.notes}</p>
          ) : (
            <p className="text-ink-soft">No notes yet.</p>
          )}
        </Panel>
        {renderPanels?.({ id: organization.id, name: organization.name })}
        <TimelinePanel
          scope={{ kind: 'organization', id: organization.id }}
          heading="Activity"
          className="lg:col-span-2"
        />
      </div>

      <OrganizationFormDialog
        open={editing}
        onOpenChange={setEditing}
        organization={organization}
      />
      <ArchiveOrganizationDialog
        organization={archiving ? organization : null}
        onClose={() => setArchiving(false)}
        onArchived={() => void navigate(routes.organizations())}
      />
    </>
  )
}

function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading organization">
      <Skeleton className="mb-3 h-10 w-72" />
      <Skeleton className="mb-6 h-5 w-48" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-32 rounded-panel lg:col-span-2" />
        <Skeleton className="h-40 rounded-panel" />
        <Skeleton className="h-40 rounded-panel" />
      </div>
    </div>
  )
}
