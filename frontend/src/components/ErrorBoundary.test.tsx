import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'

function Broken(): never {
  throw new Error('bad data met a chart')
}

beforeEach(() => {
  // React reports an error it caught; the test expects one, so keep the output quiet.
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

describe('error boundary', () => {
  it('[R8] shows a message and a way back instead of a blank page', async () => {
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    )
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong on this page.')
    expect(alert).toHaveTextContent('Your records are safe.')
    expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/')
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    await userEvent.click(screen.getByRole('button', { name: 'Reload the page' }))
    expect(reload).toHaveBeenCalledOnce()
    vi.unstubAllGlobals()
  })

  it('[R8] leaves a screen that works alone', () => {
    render(
      <ErrorBoundary>
        <p>All fine</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('All fine')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('[R8] tries again when the reset key changes, so moving to another page clears it', () => {
    let broken = true
    function Maybe() {
      if (broken) throw new Error('first page is broken')
      return <p>Second page</p>
    }
    const { rerender } = render(
      <ErrorBoundary resetKey="/deals/1">
        <Maybe />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()
    broken = false
    rerender(
      <ErrorBoundary resetKey="/deals/1">
        <Maybe />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toBeInTheDocument() // same page: stays on the message
    rerender(
      <ErrorBoundary resetKey="/contacts">
        <Maybe />
      </ErrorBoundary>,
    )
    expect(screen.getByText('Second page')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
