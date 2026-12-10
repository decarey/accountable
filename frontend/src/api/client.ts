/** The one place the browser talks to the backend, carrying the session token (AU7). */
import { ApiError, errorFromResponse, networkError } from './errors'

/** Where requests get the session token, and who to tell when the API refuses it (AU3). */
export type TokenSource = {
  token: () => Promise<string | null>
  onRefused: () => void
}

let tokenSource: TokenSource | null = null

/** Set by the sign-in gate once it knows how this browser signs in. */
export function setTokenSource(source: TokenSource | null): void {
  tokenSource = source
}

async function headersFor(options: RequestOptions): Promise<Record<string, string>> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  const token = await tokenSource?.token()
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'

export type RequestOptions = {
  method?: Method
  body?: unknown
  query?: Record<string, string | number | boolean | null | undefined>
  signal?: AbortSignal
}

function withQuery(path: string, query: RequestOptions['query']): string {
  if (!query) return path
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `${path}?${text}` : path
}

/** Fetch JSON from `/api`. Failures throw an ApiError with the API's own message and fields. */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(withQuery(`/api${path}`, options.query), {
      method: options.method ?? 'GET',
      headers: await headersFor(options),
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw networkError()
  }
  if (response.status === 401) tokenSource?.onRefused()
  if (!response.ok) throw await errorFromResponse(response)
  return (await response.json()) as T
}

export { ApiError }
