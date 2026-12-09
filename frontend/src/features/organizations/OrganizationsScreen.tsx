import type { ColumnDef } from '@tanstack/react-table'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../components/Button'
import { DataTable } from '../../components/DataTable'
import { PlusIcon } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { Panel } from '../../components/Panel'
import { useTableParams } from '../../components/useTableParams'
import { describeTimestamp } from '../../lib/dates'
import { routes } from '../../lib/routes'
import { type Organization, useOrganizations } from './api'
import { ArchiveOrganizationDialog } from './ArchiveOrganizationDialog'
import { OrganizationFormDialog } from './OrganizationFormDialog'

const DEFAULTS = { sort: 'name', order: 'asc' } as const

/** TC1: Name, Industry, Website, Contacts, Open deals, Updated. */
const columns: ColumnDef<Organization, unknown>[] = [
  {
    id: 'name',
    header: 'Name',
    meta: { sortKey: 'name', wrap: true, className: 'max-w-xs' },
    cell: ({ row }) => (
      <Link
        to={routes.organization(row.original.id)}
        className="font-semibold hover:underline focus-visible:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    id: 'industry',
    header: 'Industry',
    meta: { sortKey: 'industry' },
    cell: ({ row }) => row.original.industry ?? <Dash />,
  },
  {
    id: 'website',
    header: 'Website',
    meta: { sortKey: 'website' },
    cell: ({ row }) =>
      row.original.website ? (
        <span className="text-cerulean-deep">
          {row.original.website.replace(/^https?:\/\//, '')}
        </span>
      ) : (
        <Dash />
      ),
  },
  {
    id: 'contacts',
    header: 'Contacts',
    meta: { sortKey: 'contacts', align: 'right' },
    cell: ({ row }) => row.original.contact_count,
  },
  {
    id: 'open_deals',
    header: 'Open deals',
    meta: { sortKey: 'open_deals', align: 'right' },
    cell: ({ row }) => row.original.open_deal_count,
  },
  {
    id: 'updated_at',
    header: 'Updated',
    meta: { sortKey: 'updated_at' },
    cell: ({ row }) => {
      const { label, title } = describeTimestamp(row.original.updated_at)
      return <span title={title}>{label}</span>
    },
  },
]

function Dash() {
  return <span className="text-midnight-soft">–</span>
}

export function OrganizationsScreen() {
  const navigate = useNavigate()
  const params = useTableParams(DEFAULTS)
  const list = useOrganizations({
    q: params.q,
    sort: params.sort,
    order: params.order,
    page: params.page,
  })

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Organization | null>(null)
  const [archiving, setArchiving] = useState<Organization | null>(null)
  const [highlightId, setHighlightId] = useState<number | null>(null)

  const add = () => {
    setEditing(null)
    setFormOpen(true)
  }
  const stableColumns = useMemo(() => columns, [])

  return (
    <>
      <PageHeader
        title="Organizations"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={add}>
            Add organization
          </Button>
        }
      />
      <Panel>
        <DataTable
          noun="organization"
          nounPlural="organizations"
          columns={stableColumns}
          rows={list.data?.items}
          total={list.data?.total}
          params={params}
          isLoading={list.isPending}
          isError={list.isError}
          onRetry={() => void list.refetch()}
          onOpen={(row) => void navigate(routes.organization(row.id))}
          onEdit={(row) => {
            setEditing(row)
            setFormOpen(true)
          }}
          onDelete={setArchiving}
          rowName={(row) => row.name}
          onAdd={add}
          addLabel="Add organization"
          searchLabel="Search organizations"
          highlightId={highlightId}
        />
      </Panel>

      <OrganizationFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        organization={editing}
        onSaved={(saved) => {
          setHighlightId(saved.id)
          window.setTimeout(() => setHighlightId(null), 2600)
        }}
      />
      <ArchiveOrganizationDialog organization={archiving} onClose={() => setArchiving(null)} />
    </>
  )
}
