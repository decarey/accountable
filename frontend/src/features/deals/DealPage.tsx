import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { TimelinePanel } from '../activities'
import { ApiError, messageOf } from '../../api/errors'
import { AddedBy } from '../../components/AddedBy'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { ErrorState } from '../../components/ErrorState'
import { EditIcon, TrashIcon } from '../../components/icons'
import { Panel } from '../../components/Panel'
import { Skeleton } from '../../components/Skeleton'
import { useToast } from '../../components/Toast'
import { formatDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { routes } from '../../lib/routes'
import { type Deal, useChangeStage, useDeal } from './api'
import { ArchiveDealDialog } from './ArchiveDealDialog'
import { DealFormDialog } from './DealFormDialog'
import { LateMarker, StageChip } from './StageChip'
import { StageStepper } from './StageStepper'

/** DP1: header with the facts and the stage stepper, then the timeline (phase 6). */
export function DealPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const toast = useToast()
  const query = useDeal(id)
  const changeStage = useChangeStage(id)
  const [editing, setEditing] = useState(false)
  const [archiving, setArchiving] = useState(false)

  if (query.isPending) return <PageSkeleton />

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404
    return missing ? (
      <Panel>
        <EmptyState
          title="We can't find that deal."
          text="It may have been archived."
          action={
            <Link
              to={routes.deals()}
              className="rounded-control bg-page px-4 py-2.5 text-[0.92rem] font-medium hover:bg-tint/60"
            >
              Back to deals
            </Link>
          }
        />
      </Panel>
    ) : (
      <Panel>
        <ErrorState message="This deal didn't load." onRetry={() => void query.refetch()} />
      </Panel>
    )
  }

  const deal: Deal = query.data

  async function moveTo(stage: string) {
    try {
      await changeStage.mutateAsync(stage)
      toast.success(`Moved to ${stage}.`)
    } catch (error) {
      toast.error(messageOf(error))
    }
  }

  return (
    <>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to={routes.deals()}
            className="text-[0.88rem] text-ink-soft hover:text-ink hover:underline"
          >
            Deals
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-[2.6rem] leading-none tracking-tight">{deal.name}</h1>
            <StageChip stage={deal.stage} />
            {deal.is_late ? <LateMarker /> : null}
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.95rem] text-ink-soft">
            {deal.organization ? (
              <Link
                to={routes.organization(deal.organization.id)}
                className="text-cerulean-ink hover:underline"
              >
                {deal.organization.name}
              </Link>
            ) : null}
            {deal.contact ? (
              <Link
                to={routes.contact(deal.contact.id)}
                className="text-cerulean-ink hover:underline"
              >
                {deal.contact.name}
              </Link>
            ) : null}
          </p>
          <div className="mt-2">
            <AddedBy
              createdBy={deal.created_by}
              createdAt={deal.created_at}
              updatedBy={deal.updated_by}
              updatedAt={deal.updated_at}
              changed={deal.changed}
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

      <Panel className="mb-4" aria-label="Deal summary">
        <dl className="mb-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <Fact label="Value" value={formatMoney(deal.value_cents)} />
          <Fact label="Probability" value={`${deal.probability}%`} />
          <Fact label="Expected revenue" value={formatMoney(deal.expected_revenue_cents)} />
          <Fact
            label="Close date"
            value={deal.close_date ? formatDate(deal.close_date) : 'Not set'}
            alert={deal.is_late}
          />
        </dl>
        <StageStepper
          stage={deal.stage}
          onChange={(stage) => void moveTo(stage)}
          disabled={changeStage.isPending}
        />
      </Panel>

      <TimelinePanel scope={{ kind: 'deal', id: deal.id }} />

      <DealFormDialog open={editing} onOpenChange={setEditing} deal={deal} />
      <ArchiveDealDialog
        deal={archiving ? deal : null}
        onClose={() => setArchiving(false)}
        onArchived={() => void navigate(routes.deals())}
      />
    </>
  )
}

function Fact({ label, value, alert = false }: { label: string; value: string; alert?: boolean }) {
  return (
    <div>
      <dt className="text-[0.8rem] font-semibold tracking-wide text-ink-soft uppercase">{label}</dt>
      <dd
        className={
          alert ? 'text-[1.3rem] font-semibold text-raspberry-ink' : 'text-[1.3rem] font-semibold'
        }
      >
        {value}
      </dd>
    </div>
  )
}

function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading deal">
      <Skeleton className="mb-3 h-10 w-72" />
      <Skeleton className="mb-6 h-5 w-64" />
      <Skeleton className="mb-4 h-44 rounded-panel" />
      <Skeleton className="h-40 rounded-panel" />
    </div>
  )
}
