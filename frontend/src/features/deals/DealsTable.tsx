import type { ColumnDef } from '@tanstack/react-table'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { DataTable } from '../../components/DataTable'
import { CloseIcon } from '../../components/icons'
import { SegmentedFilter } from '../../components/SegmentedFilter'
import type { TableParams } from '../../components/useTableParams'
import { formatDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { routes } from '../../lib/routes'
import { type Deal, useDeals } from './api'
import { ArchiveDealDialog } from './ArchiveDealDialog'
import { DealFormDialog } from './DealFormDialog'
import { LateMarker, StageChip } from './StageChip'
import { stageFilterOptions } from './stage'

function Dash() {
  return <span className="text-midnight-soft">–</span>
}

const nameColumn: ColumnDef<Deal, unknown> = {
  id: 'name',
  header: 'Name',
  meta: { sortKey: 'name', wrap: true, className: 'max-w-[12rem]' },
  cell: ({ row }) => (
    <Link
      to={routes.deal(row.original.id)}
      className="font-semibold hover:underline focus-visible:underline"
    >
      {row.original.name}
    </Link>
  ),
}
const organizationColumn: ColumnDef<Deal, unknown> = {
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
const stageColumn: ColumnDef<Deal, unknown> = {
  id: 'stage',
  header: 'Stage',
  meta: { sortKey: 'stage' },
  cell: ({ row }) => <StageChip stage={row.original.stage} />,
}
const valueColumn: ColumnDef<Deal, unknown> = {
  id: 'value',
  header: 'Value',
  meta: { sortKey: 'value', align: 'right' },
  cell: ({ row }) => formatMoney(row.original.value_cents),
}
const probabilityColumn: ColumnDef<Deal, unknown> = {
  id: 'probability',
  header: 'Probability',
  meta: { sortKey: 'probability', align: 'right' },
  cell: ({ row }) => `${row.original.probability}%`,
}
const expectedColumn: ColumnDef<Deal, unknown> = {
  id: 'expected_revenue',
  header: 'Expected',
  meta: { sortKey: 'expected_revenue', align: 'right' },
  cell: ({ row }) => formatMoney(row.original.expected_revenue_cents),
}
/** T9: a late deal shows its date in Raspberry with a Late marker beside it (AMB-8). */
const closeDateColumn: ColumnDef<Deal, unknown> = {
  id: 'close_date',
  header: 'Close date',
  meta: { sortKey: 'close_date' },
  cell: ({ row }) => {
    const { close_date, is_late } = row.original
    if (!close_date) return <Dash />
    return (
      <span className="inline-flex items-center gap-2">
        <span className={is_late ? 'font-medium text-raspberry-deep' : undefined}>
          {formatDate(close_date)}
        </span>
        {is_late ? <LateMarker /> : null}
      </span>
    )
  },
}

/** TC3: Name, Organization, Stage, Value, Probability, Expected revenue, Close date. */
const pageColumns = [
  nameColumn,
  organizationColumn,
  stageColumn,
  valueColumn,
  probabilityColumn,
  expectedColumn,
  closeDateColumn,
]
/** On an organization's or a contact's page, the smaller set. */
const panelColumns = [nameColumn, stageColumn, valueColumn, closeDateColumn]

/** TC3: soonest close date first. */
export const DEAL_DEFAULTS = { sort: 'close_date', order: 'asc' } as const

export type DealsTableProps = {
  params: TableParams
  /** Set on a record page: only that record's deals, a compact table, and Add pre-filled. */
  scope?: {
    organization?: { id: number; name: string }
    contact?: { id: number; name: string }
  }
  highlightId?: number | null
  onSaved?: (saved: Deal) => void
  /** Lets the page's own Add button open the dialog by bumping this number. */
  addRequest?: number
}

/** The deals table, for the Deals screen and for the panels on organization and contact pages. */
export function DealsTable({
  params,
  scope,
  highlightId,
  onSaved,
  addRequest = 0,
}: DealsTableProps) {
  const navigate = useNavigate()
  const compact = scope !== undefined
  const list = useDeals({
    q: params.q,
    sort: params.sort,
    order: params.order,
    page: params.page,
    stage: params.filter,
    late: params.flag,
    organizationId: scope?.organization?.id,
    contactId: scope?.contact?.id,
  })

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Deal | null>(null)
  const [archiving, setArchiving] = useState<Deal | null>(null)
  const [seenRequest, setSeenRequest] = useState(addRequest)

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
        noun="deal"
        nounPlural="deals"
        columns={compact ? panelColumns : pageColumns}
        rows={list.data?.items}
        total={list.data?.total}
        params={params}
        isLoading={list.isPending}
        isError={list.isError}
        onRetry={() => void list.refetch()}
        onOpen={(row) => void navigate(routes.deal(row.id))}
        onEdit={(row) => {
          setEditing(row)
          setFormOpen(true)
        }}
        onDelete={setArchiving}
        rowName={(row) => row.name}
        onAdd={add}
        addLabel="Add deal"
        searchLabel="Search deals"
        highlightId={highlightId}
        compact={compact}
        hasFilters={params.filter !== '' || params.flag}
        filters={
          compact ? undefined : (
            <>
              <SegmentedFilter
                label="Stage"
                options={stageFilterOptions}
                value={params.filter}
                onChange={params.setFilter}
              />
              {params.flag ? (
                <button
                  type="button"
                  onClick={() => params.setFlag(false)}
                  aria-label="Remove the late filter"
                  className="inline-flex items-center gap-1.5 rounded-full bg-raspberry-deep px-3 py-1.5 text-[0.85rem] font-semibold text-white transition-colors hover:bg-raspberry-deep/90"
                >
                  Late only
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </>
          )
        }
      />
      <DealFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        deal={editing}
        presetOrganization={scope?.organization}
        presetContact={scope?.contact}
        onSaved={onSaved}
      />
      <ArchiveDealDialog deal={archiving} onClose={() => setArchiving(null)} />
    </>
  )
}
