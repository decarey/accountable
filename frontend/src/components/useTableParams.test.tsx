import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MAX_PAGE, MAX_SEARCH_LENGTH } from '../lib/limits'
import { renderWithProviders } from '../test/render'
import { useTableParams } from './useTableParams'

function Probe() {
  const params = useTableParams({ sort: 'name', order: 'asc' })
  return (
    <output data-testid="params">
      {JSON.stringify({ q: params.q.length, page: params.page })}
    </output>
  )
}

const read = () => JSON.parse(screen.getByTestId('params').textContent ?? '{}')

describe('table parameters in the address', () => {
  it('[T1] [T3] cut a search typed or pasted into the address at the longest the server takes', () => {
    renderWithProviders(<Probe />, `/x?q=${'a'.repeat(5000)}`)
    expect(read().q).toBe(MAX_SEARCH_LENGTH)
  })

  it('[T3] fall back to page 1 for a page that is not a real number', () => {
    for (const bad of ['abc', '0', '-3', '2.5', String(MAX_PAGE + 1), '99999999999999999999']) {
      const { unmount } = renderWithProviders(<Probe />, `/x?page=${bad}`)
      expect(read().page, bad).toBe(1)
      unmount()
    }
    renderWithProviders(<Probe />, `/x?page=${MAX_PAGE}`)
    expect(read().page).toBe(MAX_PAGE)
  })
})
