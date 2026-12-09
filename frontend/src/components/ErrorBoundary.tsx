import { Component, type ReactNode } from 'react'
import { Panel } from './Panel'

type Props = {
  children: ReactNode
  /** When this changes the screen is tried again, so moving to another page clears the message. */
  resetKey?: string
}

type State = { failed: boolean }

/**
 * R8: an error the screen did not expect, such as bad data meeting a chart, shows a message and a
 * way back instead of a blank page (AMB-91). The errors a request returns are handled where it is
 * made, with a retry; this is for the ones nothing else catches.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidUpdate(previous: Props) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) {
      this.setState({ failed: false })
    }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <Panel role="alert" className="flex min-h-80 flex-col items-start justify-center gap-4">
        <p className="font-serif text-4xl">Something went wrong on this page.</p>
        <p className="max-w-prose text-midnight-soft">
          Your records are safe. Reload the page, or go back to the dashboard.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-control bg-sea-green px-4 py-2.5 font-medium text-midnight transition-colors hover:bg-sea-green/85"
          >
            Reload the page
          </button>
          <a
            href="/"
            className="rounded-control bg-page px-4 py-2.5 font-medium text-midnight transition-colors hover:bg-sea-mist/60"
          >
            Go to the dashboard
          </a>
        </div>
      </Panel>
    )
  }
}
