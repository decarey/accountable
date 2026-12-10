import { messageOf } from '../../api/errors'
import { Button } from '../../components/Button'
import { Panel } from '../../components/Panel'
import { useToast } from '../../components/Toast'
import { useDismissWelcome } from './api'

/** D1: until each person dismisses it. Their dismissal is saved in the database. */
export function WelcomeBanner() {
  const dismiss = useDismissWelcome()
  const toast = useToast()
  return (
    <Panel
      aria-label="Welcome"
      className="animate-rise-in flex items-center justify-between gap-6 !bg-strong !py-4 text-white"
    >
      <p className="max-w-3xl text-[0.95rem]">
        This is sample data so you can look around. Archive what you don&apos;t need when
        you&apos;re ready to start.
      </p>
      <Button
        variant="primary"
        disabled={dismiss.isPending}
        onClick={() => dismiss.mutate(undefined, { onError: (e) => toast.error(messageOf(e)) })}
      >
        Dismiss
      </Button>
    </Panel>
  )
}
