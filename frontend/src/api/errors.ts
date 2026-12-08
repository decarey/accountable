/** What the API's error shape (A17) becomes in the browser. */

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  /** A message per field, for the form to show beside the input (422). */
  readonly fields: Record<string, string>
  /** The record that already exists, on a duplicate (409). */
  readonly existingId: number | null

  constructor(init: {
    status: number
    code: string
    message: string
    fields?: Record<string, string>
    existingId?: number | null
  }) {
    super(init.message)
    this.name = 'ApiError'
    this.status = init.status
    this.code = init.code
    this.fields = init.fields ?? {}
    this.existingId = init.existingId ?? null
  }
}

type ErrorBody = {
  error?: {
    code?: string
    message?: string
    fields?: Record<string, string>
    existing_id?: number
  }
}

/** Read a failed response. Anything that is not the API's own shape still gets a plain message. */
export async function errorFromResponse(response: Response): Promise<ApiError> {
  let body: ErrorBody = {}
  try {
    body = (await response.json()) as ErrorBody
  } catch {
    // not JSON: fall through to the generic message
  }
  const detail = body.error
  return new ApiError({
    status: response.status,
    code: detail?.code ?? 'http_error',
    message:
      detail?.message ??
      (response.status >= 500
        ? 'Something went wrong on our side. Try again in a moment.'
        : 'That did not work. Try again.'),
    fields: detail?.fields,
    existingId: detail?.existing_id,
  })
}

export function networkError(): ApiError {
  return new ApiError({
    status: 0,
    code: 'network',
    message: "We couldn't reach the server. Check that Accountable is running, then try again.",
  })
}

/** Field messages from a 422, or none. */
export function fieldErrorsOf(error: unknown): Record<string, string> {
  return error instanceof ApiError && error.status === 422 ? error.fields : {}
}

/** The existing record from a 409, or null. */
export function duplicateOf(error: unknown): { existingId: number; message: string } | null {
  if (error instanceof ApiError && error.status === 409 && error.existingId !== null) {
    return { existingId: error.existingId, message: error.message }
  }
  return null
}

export function messageOf(error: unknown, fallback = 'That did not work. Try again.'): string {
  return error instanceof Error && error.message ? error.message : fallback
}
