import { ErrorState } from '../../components/ErrorState'
import { PageHeader } from '../../components/PageHeader'
import { Panel } from '../../components/Panel'
import { Skeleton } from '../../components/Skeleton'
import { useDashboard, useSettings } from './api'
import { Figures } from './Figures'
import { FollowUpsPanel } from './FollowUpsPanel'
import { FunnelChart } from './FunnelChart'
import { RecentActivityPanel } from './RecentActivityPanel'
import { StageChart } from './StageChart'
import { WelcomeBanner } from './WelcomeBanner'
import { WonByMonthChart } from './WonByMonthChart'

function DashboardSkeleton() {
  return (
    <div aria-label="Loading the dashboard" className="grid grid-cols-5 gap-4">
      <div className="col-span-5 grid grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((n) => (
          <Skeleton key={n} className="h-[118px] !rounded-panel" />
        ))}
      </div>
      <Skeleton className="col-span-3 h-[380px] !rounded-panel" />
      <Skeleton className="col-span-2 h-[380px] !rounded-panel" />
    </div>
  )
}

/** SH1, D1 to D8: the landing page. */
export function DashboardScreen() {
  const dashboard = useDashboard()
  const settings = useSettings()
  const data = dashboard.data

  return (
    <>
      <PageHeader title="Dashboard" />
      {dashboard.isError ? (
        <Panel>
          <ErrorState
            message="The dashboard didn't load."
            onRetry={() => void dashboard.refetch()}
          />
        </Panel>
      ) : !data ? (
        <DashboardSkeleton />
      ) : (
        <div className="grid grid-cols-5 gap-4">
          {settings.data && !settings.data.welcome_dismissed ? (
            <div className="col-span-5">
              <WelcomeBanner />
            </div>
          ) : null}
          <div className="col-span-5">
            <Figures figures={data.figures} />
          </div>
          <WonByMonthChart months={data.won_by_month} />
          <FunnelChart bands={data.funnel} />
          <StageChart stages={data.by_stage} />
          <FollowUpsPanel followUps={data.follow_ups} />
          <RecentActivityPanel entries={data.recent_activity} />
        </div>
      )}
    </>
  )
}
