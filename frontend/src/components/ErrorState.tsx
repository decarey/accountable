import { AlertIcon } from './icons'
import { Button } from './Button'

/** R8: every list, card and chart has an error state with a retry. */
export function ErrorState({
  message = "That didn't load.",
  onRetry,
}: {
  message?: string
  onRetry?: () => void
}) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <AlertIcon className="h-7 w-7 text-raspberry-deep" />
      <p className="max-w-md">{message}</p>
      {onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
    </div>
  )
}
