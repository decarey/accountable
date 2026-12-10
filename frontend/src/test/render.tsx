import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { vi } from 'vitest'
import { ToastProvider } from '../components/Toast'

/** Shows the current URL, so a test can check that search, sort and page live in it. */
function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.pathname + location.search}</output>
}

export function renderWithProviders(ui: ReactNode, path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          {ui}
          <LocationProbe />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

type Handler = (request: {
  url: URL
  method: string
  body: unknown
}) => unknown | Response | Promise<unknown>

/**
 * Replace `fetch` with a function that answers from `handler`. Return a value for a 200 with JSON,
 * or a Response for anything else. Returns the list of requests made.
 */
export function stubApi(handler: Handler) {
  const calls: { url: URL; method: string; body: unknown }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init?: RequestInit) => {
      const request = {
        url: new URL(input, 'http://localhost'),
        method: init?.method ?? 'GET',
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      }
      calls.push(request)
      const result = await handler(request)
      if (result instanceof Response) return result
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }),
  )
  return calls
}

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** The people the stub records name as having added and changed them (AU8). */
export const SAMPLE_DATA_USER = { id: 1, name: 'Sample data' }
export const SAM = { id: 2, name: 'Sam Patel' }

/** `created_by`, `updated_by` and `changed` for a stub record: Sample data unless a test says
 * otherwise, and changed when someone else changed it. */
export function whoAdded(createdBy = SAMPLE_DATA_USER, updatedBy = createdBy) {
  return { created_by: createdBy, updated_by: updatedBy, changed: updatedBy !== createdBy }
}
