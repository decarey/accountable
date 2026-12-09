import { messageOf } from '../../api/errors'
import { Button } from '../../components/Button'
import { Panel } from '../../components/Panel'
import { useToast } from '../../components/Toast'
import { useDismissWelcome } from './api'

/** D1: first run only. The dismissal is saved in the database. */
export function WelcomeBanner() {
  const dismiss = useDismissWelcome()
  const toast = useToast()
  return (
    <Panel
      aria-label="Welcome"
      className="animate-rise-in flex items-center justify-between gap-6 !bg-midnight !py-4 text-white"
    >
      <p className="max-w-3xl text-[0.95rem]">
        This is sample data so you can look around. Reset it any time with{' '}
        <code className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[0.85rem]">
          npm run seed
        </code>
        , or start fresh by archiving what you don&apos;t need.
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
