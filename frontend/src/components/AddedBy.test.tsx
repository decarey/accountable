import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { formatDateTime } from '../lib/dates'
import { AddedBy } from './AddedBy'

const SAM = { id: 2, name: 'Sam Patel' }
const JO = { id: 3, name: 'Jo Chen' }

describe('AddedBy', () => {
  it('[AU8] says who added the record and on what day, with the time as hover text', () => {
    render(
      <AddedBy
        createdBy={SAM}
        createdAt="2026-12-08T12:00:00Z"
        updatedBy={SAM}
        updatedAt="2026-12-08T12:00:00Z"
        changed={false}
      />,
    )
    const line = screen.getByText(/Added by/)
    expect(line).toHaveTextContent(/^Added by Sam Patel on 8 Dec 2026$/)
    expect(screen.getByText('8 Dec 2026')).toHaveAttribute(
      'title',
      formatDateTime('2026-12-08T12:00:00Z'),
    )
    expect(line).not.toHaveTextContent('Last changed')
  })

  it('[AU8] goes on to who last changed it once anyone has', () => {
    render(
      <AddedBy
        createdBy={SAM}
        createdAt="2026-12-08T12:00:00Z"
        updatedBy={JO}
        updatedAt="2026-12-09T12:00:00Z"
        changed
      />,
    )
    expect(screen.getByText(/Added by/)).toHaveTextContent(
      'Added by Sam Patel on 8 Dec 2026 · Last changed by Jo Chen on 9 Dec 2026',
    )
    expect(screen.getByText('9 Dec 2026')).toHaveAttribute(
      'title',
      formatDateTime('2026-12-09T12:00:00Z'),
    )
  })

  it('[AU8] shows who changed it when the change came in the same second as the add', () => {
    render(
      <AddedBy
        createdBy={SAM}
        createdAt="2026-12-08T12:00:00Z"
        updatedBy={JO}
        updatedAt="2026-12-08T12:00:00Z"
        changed
      />,
    )
    expect(screen.getByText(/Added by/)).toHaveTextContent(
      'Added by Sam Patel on 8 Dec 2026 · Last changed by Jo Chen on 8 Dec 2026',
    )
  })
})
