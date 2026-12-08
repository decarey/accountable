import type { ColumnDef } from '@tanstack/react-table'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { DataTable } from '../../components/DataTable'
import { SegmentedFilter } from '../../components/SegmentedFilter'
import type { TableParams } from '../../components/useTableParams'
import { describeTimestamp } from '../../lib/dates'
import { routes } from '../../lib/routes'
import { type Contact, useContacts } from './api'
import { ArchiveContactDialog } from './ArchiveContactDialog'
import { ContactFormDialog } from './ContactFormDialog'
import { StatusChip } from './StatusChip'
import { statusFilterOptions } from './status'

function Dash() {
  return <span className="text-midnight-soft">–</span>
}

const nameColumn: ColumnDef<Contact, unknown> = {
  id: 'name',
  header: 'Name',
  meta: { sortKey: 'name', wrap: true, className: 'max-w-[12rem]' },
  cell: ({ row }) => (
    <Link
      to={routes.contact(row.original.id)}
      className="font-semibold hover:underline focus-visible:underline"
    >
      {row.original.name}
    </Link>
  ),
}
const organizationColumn: ColumnDef<Contact, unknown> = {
  id: 'organization',
  header: 'Organization',
  meta: { sortKey: 'organization', wrap: true, className: 'max-w-[11rem]' },
  cell: ({ row }) =>
    row.original.organization ? (
      <Link
        to={routes.organization(row.original.organization.id)}
        className="hover:underline focus-visible:underline"
      >
        {row.original.organization.name}
      </Link>
    ) : (
      <Dash />
    ),
}
const jobTitleColumn: ColumnDef<Contact, unknown> = {
  id: 'job_title',
  header: 'Job title',
  meta: { sortKey: 'job_title', wrap: true, className: 'max-w-[9rem]' },
  cell: ({ row }) => row.original.job_title ?? <Dash />,
}
const emailColumn: ColumnDef<Contact, unknown> = {
  id: 'email',
  header: 'Email',
  meta: { sortKey: 'email' },
  cell: ({ row }) =>
    row.original.email ? (
      <span className="block max-w-[12rem] truncate" title={row.original.email}>
        {row.original.email}
      </span>
    ) : (
      <Dash />
    ),
}
const phoneColumn: ColumnDef<Contact, unknown> = {
  id: 'phone',
  header: 'Phone',
  meta: { sortKey: 'phone' },
  cell: ({ row }) => row.original.phone ?? <Dash />,
}
const statusColumn: ColumnDef<Contact, unknown> = {
  id: 'status',
  header: 'Status',
  meta: { sortKey: 'status' },
  cell: ({ row }) => <StatusChip status={row.original.status} />,
}
const updatedColumn: ColumnDef<Contact, unknown> = {
  id: 'updated_at',
  header: 'Updated',
  meta: { sortKey: 'updated_at' },
  cell: ({ row }) => {
    const { label, title } = describeTimestamp(row.original.updated_at)
    return <span title={title}>{label}</span>
  },
}

/** TC2: Name, Organization, Job title, Email, Phone, Status, Updated. */
const pageColumns = [
  nameColumn,
  organizationColumn,
  jobTitleColumn,
  emailColumn,
  phoneColumn,
  statusColumn,
  updatedColumn,
]
/** On an organization's page the organization is known, so its column is left out. */
const panelColumns = [nameColumn, jobTitleColumn, emailColumn, statusColumn]

export const CONTACT_DEFAULTS = { sort: 'name', order: 'asc' } as const

export type ContactsTableProps = {
  params: TableParams
  /** Set on an organization's page: only its contacts, a compact table, and Add pre-filled. */
  organization?: { id: number; name: string }
  /** Which contact to flash after saving. */
  highlightId?: number | null
  onSaved?: (saved: Contact) => void
  /** Lets the page's own Add button open the dialog. */
  addRequest?: number
}

/** The contacts table, for the Contacts screen and the organization page's panel. */
export function ContactsTable({
  params,
  organization,
  highlightId,
  onSaved,
  addRequest = 0,
}: ContactsTableProps) {
  const navigate = useNavigate()
  const compact = organization !== undefined
  const list = useContacts({
    q: params.q,
    sort: params.sort,
    order: params.order,
    page: params.page,
    status: params.filter,
    organizationId: organization?.id,
  })

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Contact | null>(null)
  const [archiving, setArchiving] = useState<Contact | null>(null)
  const [seenRequest, setSeenRequest] = useState(addRequest)

  // The page's Add button asks by bumping `addRequest`; this opens the dialog once per bump.
  if (addRequest !== seenRequest) {
    setSeenRequest(addRequest)
    setEditing(null)
    setFormOpen(true)
  }

  const add = () => {
    setEditing(null)
    setFormOpen(true)
  }

  return (
    <>
      <DataTable
        noun="contact"
        nounPlural="contacts"
        columns={compact ? panelColumns : pageColumns}
        rows={list.data?.items}
        total={list.data?.total}
        params={params}
        isLoading={list.isPending}
        isError={list.isError}
        onRetry={() => void list.refetch()}
        onOpen={(row) => void navigate(routes.contact(row.id))}
        onEdit={(row) => {
          setEditing(row)
          setFormOpen(true)
        }}
        onDelete={setArchiving}
        rowName={(row) => row.name}
        onAdd={add}
        addLabel="Add contact"
        searchLabel="Search contacts"
        highlightId={highlightId}
        compact={compact}
        hasFilters={params.filter !== ''}
        filters={
          compact ? undefined : (
            <SegmentedFilter
              label="Status"
              options={statusFilterOptions}
              value={params.filter}
              onChange={params.setFilter}
            />
          )
        }
      />
      <ContactFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        contact={editing}
        presetOrganization={organization}
        onSaved={onSaved}
      />
      <ArchiveContactDialog contact={archiving} onClose={() => setArchiving(null)} />
    </>
  )
}
