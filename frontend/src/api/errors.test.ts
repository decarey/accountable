import { describe, expect, it } from 'vitest'
import { ApiError, apiFetch } from './client'
import { duplicateOf, fieldErrorsOf, messageOf } from './errors'

function respond(status: number, body: unknown, asText = false): void {
  globalThis.fetch = (() =>
    Promise.resolve(
      new Response(asText ? String(body) : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': asText ? 'text/plain' : 'application/json' },
      }),
    )) as typeof fetch
}

describe('API error mapping', () => {
  it('[A17] turns a 422 into a message per field', async () => {
    respond(422, {
      error: {
        code: 'validation_error',
        message: 'Please fix the marked fields.',
        fields: { name: 'Add a name for this organization.' },
      },
    })
    const error = await apiFetch('/organizations', { method: 'POST', body: {} }).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(fieldErrorsOf(error)).toEqual({ name: 'Add a name for this organization.' })
    expect(duplicateOf(error)).toBeNull()
  })

  it('[F-GEN2] turns a 409 into a link target for the existing record', async () => {
    respond(409, {
      error: {
        code: 'duplicate',
        message: 'An organization with this name already exists: Acme Ltd.',
        fields: {},
        existing_id: 7,
      },
    })
    const error = await apiFetch('/organizations', { method: 'POST', body: {} }).catch((e) => e)
    expect(duplicateOf(error)).toEqual({
      existingId: 7,
      message: 'An organization with this name already exists: Acme Ltd.',
    })
    expect(fieldErrorsOf(error)).toEqual({})
  })

  it('[A17] keeps the status and code of a 404', async () => {
    respond(404, {
      error: { code: 'not_found', message: "We can't find that organization.", fields: {} },
    })
    const error = await apiFetch('/organizations/9').catch((e) => e)
    expect(error).toMatchObject({ status: 404, code: 'not_found' })
    expect(messageOf(error)).toBe("We can't find that organization.")
  })

  it('[R8] gives a plain message when the server sends something that is not JSON', async () => {
    respond(500, 'Internal Server Error', true)
    const error = await apiFetch('/organizations').catch((e) => e)
    expect(error).toMatchObject({ status: 500, code: 'http_error' })
    expect(messageOf(error)).toMatch(/something went wrong/i)
  })

  it('[R8] says so when the server cannot be reached', async () => {
    globalThis.fetch = (() => Promise.reject(new TypeError('Failed to fetch'))) as typeof fetch
    const error = await apiFetch('/organizations').catch((e) => e)
    expect(error).toMatchObject({ status: 0, code: 'network' })
    expect(messageOf(error)).toMatch(/couldn't reach the server/i)
  })

  it('[A2] sends the query string and leaves out empty values', async () => {
    let seen = ''
    globalThis.fetch = ((url: string) => {
      seen = url
      return Promise.resolve(new Response('{}', { status: 200 }))
    }) as typeof fetch
    await apiFetch('/organizations', { query: { q: 'acme', sort: undefined, page: 2, order: '' } })
    expect(seen).toBe('/api/organizations?q=acme&page=2')
  })

  it('[A17] ignores field errors that are not from a 422', () => {
    expect(fieldErrorsOf(new Error('boom'))).toEqual({})
    expect(duplicateOf(new Error('boom'))).toBeNull()
  })
})
