import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addDays, nextMonday, todayIso } from '../../lib/dates'
import { jsonResponse, renderWithProviders, SAMPLE_DATA_USER, stubApi } from '../../test/render'
import type { Activity } from './api'
import { followUpPresets } from './followUp'
import { TIMELINE_LIMIT, TimelinePanel } from './TimelinePanel'
import { lastType } from './type'

const NOW = new Date().toISOString()

function entry(id: number, extra: Partial<Activity> = {}): Activity {
  return {
    id,
    kind: 'user',
    type: 'call',
    description: `Entry ${id}`,
    occurred_at: NOW,
    follow_up_date: null,
    done: false,
    overdue: false,
    days_overdue: 0,
    contact_id: 1,
    contact: { id: 1, name: 'Jo Bloggs' },
    deal_id: null,
    deal: null,
    created_at: NOW,
    updated_at: NOW,
    created_by: SAMPLE_DATA_USER,
    ...extra,
  }
}

type Req = { url: URL; method: string; body: unknown }

/** Serves a timeline that holds `items`, and answers writes with `onWrite`. */
function serve(items: Activity[], onWrite?: (request: Req) => unknown) {
  return stubApi((request) => {
    if (request.method === 'GET') return items
    return onWrite ? onWrite(request) : entry(99)
  })
}

const writes = (calls: Req[]) => calls.filter((c) => c.method !== 'GET')

beforeEach(() => {
  window.localStorage.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const contact = { kind: 'contact', id: 1 } as const
const deal = { kind: 'deal', id: 4 } as const
const description = () => screen.getByRole('textbox', { name: 'Description' })

describe('follow-up presets', () => {
  it('[F-ACT4] are tomorrow, in 3 days and next Monday', () => {
    const today = '2026-12-08'
    expect(followUpPresets(today)).toEqual([
      { label: 'Tomorrow', date: '2026-12-09' },
      { label: 'In 3 days', date: '2026-12-11' },
      { label: 'Next week', date: '2026-12-14' },
    ])
    expect(nextMonday(today)).toBe('2026-12-14')
  })
})

describe('dates on the log form', () => {
  it('[F-ACT4] [F-ACT3] refuses a follow-up or a time in a year nobody means, and sends nothing', async () => {
    const calls = serve([])
    renderWithProviders(<TimelinePanel scope={contact} />)
    const user = userEvent.setup()
    await screen.findByText('Nothing logged yet. Log the first call.')
    const picker = screen.getByLabelText('Follow-up date')
    expect(picker).toHaveAttribute('min', '1990-01-01')
    expect(picker).toHaveAttribute('max', '2100-12-31')
    await user.type(description(), 'Rang them')
    for (const bad of ['0026-12-08', '2101-01-01']) {
      fireEvent.change(picker, { target: { value: bad } })
      await user.click(screen.getByRole('button', { name: 'Log' }))
      expect(await screen.findByText('Enter a date between 1990 and 2100.')).toBeInTheDocument()
    }
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
    fireEvent.change(picker, { target: { value: '2026-12-09' } })
    await user.click(screen.getByRole('button', { name: 'Log' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      follow_up_date: '2026-12-09',
    })
  })
})

describe('a long timeline', () => {
  const many = (count: number) => Array.from({ length: count }, (_, i) => entry(i + 1))

  it('[A8] says so when the server has cut it at the latest 500', async () => {
    serve(many(TIMELINE_LIMIT))
    renderWithProviders(<TimelinePanel scope={contact} />)
    expect(
      await screen.findByText(
        'Showing the latest 500 entries. Older ones are kept but not shown here.',
      ),
    ).toBeInTheDocument()
  })

  it('[A8] says nothing when the whole timeline is shown', async () => {
    serve(many(TIMELINE_LIMIT - 1))
    renderWithProviders(<TimelinePanel scope={contact} />)
    expect(await screen.findByText('Entry 1')).toBeInTheDocument()
    expect(screen.queryByText(/Showing the latest/)).toBeNull()
  })
})

describe('log form', () => {
  it('[TL1] [TL4] has the type toggle, a focused text box, presets and Log; empty says so', async () => {
    serve([])
    renderWithProviders(<TimelinePanel scope={contact} />)
    expect(await screen.findByText('Nothing logged yet. Log the first call.')).toBeInTheDocument()
    const types = within(screen.getByRole('radiogroup', { name: 'Type' })).getAllByRole('radio')
    expect(types.map((t) => t.textContent)).toEqual(['Note', 'Call', 'Email'])
    expect(description()).toHaveFocus()
    const group = screen.getByRole('group', { name: 'Follow-up' })
    expect(
      within(group)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Tomorrow', 'In 3 days', 'Next week'])
    expect(screen.getByRole('button', { name: 'Log' })).toBeInTheDocument()
  })

  it('[TL1] [F-ACT1] [F-ACT2] logging shows the entry at once, clears the box and keeps focus', async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => (release = resolve))
    const items: Activity[] = []
    stubApi((request) => {
      if (request.method === 'GET') return items
      return gate.then(() => entry(50, { description: 'Sam confirmed budget', type: 'email' }))
    })
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await screen.findByText('Nothing logged yet. Log the first call.')
    await user.click(screen.getByRole('radio', { name: 'Email' }))
    await user.type(description(), 'Sam confirmed budget')
    await user.click(screen.getByRole('button', { name: 'Log' }))
    // The server has not answered yet, and the entry is already there.
    expect(await screen.findByText('Sam confirmed budget')).toBeInTheDocument()
    expect(description()).toHaveValue('')
    expect(description()).toHaveFocus()
    expect(screen.queryByText('Nothing logged yet. Log the first call.')).toBeNull()
    release()
  })

  it('[TL1] Ctrl+Enter and Cmd+Enter also log', async () => {
    const calls = serve([])
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await screen.findByText('Nothing logged yet. Log the first call.')
    await user.type(description(), 'First{Control>}{Enter}{/Control}')
    await waitFor(() => expect(writes(calls)).toHaveLength(1))
    await user.type(description(), 'Second{Meta>}{Enter}{/Meta}')
    await waitFor(() => expect(writes(calls)).toHaveLength(2))
    expect(writes(calls).map((c) => (c.body as { description: string }).description)).toEqual([
      'First',
      'Second',
    ])
  })

  it('[A9] [F-ACT3] sends the type, text, contact and a null follow-up; the time is left to the server', async () => {
    const calls = serve([])
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await screen.findByText('Nothing logged yet. Log the first call.')
    await user.type(description(), '  Rang about the quote ')
    await user.click(screen.getByRole('button', { name: 'Log' }))
    await waitFor(() => expect(writes(calls)).toHaveLength(1))
    const sent = writes(calls)[0]!
    expect(sent.url.pathname).toBe('/api/activities')
    expect(sent.body).toEqual({
      type: 'note',
      description: 'Rang about the quote',
      follow_up_date: null,
      contact_id: 1,
    })
  })

  it('[A9] on a deal page the entry is tied to the deal', async () => {
    const calls = serve([])
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={deal} />)
    await screen.findByText('Nothing logged yet. Log the first call.')
    await user.type(description(), 'Sent the proposal')
    await user.click(screen.getByRole('button', { name: 'Log' }))
    await waitFor(() => expect(writes(calls)).toHaveLength(1))
    expect(writes(calls)[0]?.body).toMatchObject({ deal_id: 4 })
    expect(writes(calls)[0]?.body).not.toHaveProperty('contact_id')
    expect(calls[0]?.url.pathname).toBe('/api/deals/4/activities')
  })

  it('[F-ACT4] a preset sets the follow-up date, and clicking it again clears it', async () => {
    const calls = serve([])
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await screen.findByText('Nothing logged yet. Log the first call.')
    const tomorrow = screen.getByRole('button', { name: 'Tomorrow' })
    await user.click(tomorrow)
    expect(tomorrow).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Follow-up date')).toHaveValue(addDays(todayIso(), 1))
    await user.click(screen.getByRole('button', { name: 'In 3 days' }))
    expect(tomorrow).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByLabelText('Follow-up date')).toHaveValue(addDays(todayIso(), 3))
    await user.click(screen.getByRole('button', { name: 'In 3 days' }))
    expect(screen.getByLabelText('Follow-up date')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Next week' }))
    await user.type(description(), 'Call back')
    await user.click(screen.getByRole('button', { name: 'Log' }))
    await waitFor(() => expect(writes(calls)).toHaveLength(1))
    expect(writes(calls)[0]?.body).toMatchObject({ follow_up_date: nextMonday(todayIso()) })
  })

  it('[F-ACT4] a picked date is sent as the follow-up', async () => {
    const calls = serve([])
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await screen.findByText('Nothing logged yet. Log the first call.')
    await user.type(screen.getByLabelText('Follow-up date'), '2027-02-03')
    await user.type(description(), 'Check in')
    await user.click(screen.getByRole('button', { name: 'Log' }))
    await waitFor(() => expect(writes(calls)).toHaveLength(1))
    expect(writes(calls)[0]?.body).toMatchObject({ follow_up_date: '2027-02-03' })
  })

  it('[F-ACT1] [AMB-23] remembers the last type used, starting with Note', async () => {
    serve([])
    expect(lastType()).toBe('note')
    const user = userEvent.setup()
    const first = renderWithProviders(<TimelinePanel scope={contact} />)
    await screen.findByText('Nothing logged yet. Log the first call.')
    expect(screen.getByRole('radio', { name: 'Note' })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('radio', { name: 'Call' }))
    await user.type(description(), 'Rang')
    await user.click(screen.getByRole('button', { name: 'Log' }))
    first.unmount()
    vi.unstubAllGlobals()
    serve([])
    renderWithProviders(<TimelinePanel scope={deal} />)
    await screen.findByText('Nothing logged yet. Log the first call.')
    expect(screen.getByRole('radio', { name: 'Call' })).toHaveAttribute('aria-checked', 'true')
  })

  it('[F-ACT2] needs a description, keeps focus there, and refuses more than 2,000 characters', async () => {
    const calls = serve([])
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await screen.findByText('Nothing logged yet. Log the first call.')
    await user.click(screen.getByRole('button', { name: 'Log' }))
    expect(await screen.findByText('Add a description.')).toBeInTheDocument()
    expect(description()).toHaveFocus()
    await user.type(description(), 'Hi')
    expect(screen.queryByText('Add a description.')).toBeNull()
    await user.clear(description())
    await user.click(description())
    await user.paste('x'.repeat(2001))
    await user.click(screen.getByRole('button', { name: 'Log' }))
    expect(await screen.findByText('Use 2,000 characters or fewer.')).toBeInTheDocument()
    expect(writes(calls)).toHaveLength(0)
  })

  it('[R8] a failed log takes the entry off again and puts the words back', async () => {
    const calls = serve([], () =>
      jsonResponse(500, {
        error: { code: 'server', message: 'Something went wrong on our side.', fields: {} },
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await screen.findByText('Nothing logged yet. Log the first call.')
    await user.type(description(), 'Do not lose me')
    await user.click(screen.getByRole('button', { name: 'Log' }))
    expect(await screen.findByText('Something went wrong on our side.')).toBeInTheDocument()
    expect(description()).toHaveValue('Do not lose me')
    expect(screen.getByText('Nothing logged yet. Log the first call.')).toBeInTheDocument()
    expect(writes(calls)).toHaveLength(1)
  })
})

describe('timeline entries', () => {
  it('[TL2] shows the type icon label, text, when and a follow-up chip: open, overdue, done', async () => {
    const today = todayIso()
    serve([
      entry(1, { description: 'Open one', follow_up_date: addDays(today, 2) }),
      entry(2, {
        description: 'Overdue one',
        follow_up_date: addDays(today, -3),
        overdue: true,
        days_overdue: 3,
      }),
      entry(3, { description: 'Done one', follow_up_date: addDays(today, -1), done: true }),
      entry(4, { description: 'Plain one', type: 'email' }),
    ])
    renderWithProviders(<TimelinePanel scope={contact} />)
    const items = await screen.findAllByRole('listitem')
    expect(items).toHaveLength(4)
    const open = within(items[0]!)
    expect(open.getByText('Call')).toBeInTheDocument()
    expect(open.getByText('Open one')).toBeInTheDocument()
    expect(open.getByText(/Today, \d\d:\d\d/)).toBeInTheDocument()
    expect(open.getByRole('button', { name: /Follow up In 2 days/ }).innerHTML).toContain(
      'bg-cerulean-deep',
    )
    const overdue = within(items[1]!).getByRole('button', { name: /3 days overdue/ })
    expect(overdue.innerHTML).toContain('bg-raspberry-deep')
    const done = within(items[2]!).getByRole('button', { name: /Follow-up done/ })
    expect(done.innerHTML).toContain('bg-sea-green')
    expect(within(items[3]!).getByText('Email')).toBeInTheDocument()
    expect(within(items[3]!).queryByRole('button', { name: /Follow up/ })).toBeNull()
  })

  it('[TL2] [AU8] each entry names who added it, a stage move included', async () => {
    serve([
      entry(1, { description: 'Rang Ana', created_by: { id: 3, name: 'Jo Chen' } }),
      entry(2, {
        kind: 'stage_change',
        type: null,
        description: 'Moved from New to Qualified',
        created_by: { id: 2, name: 'Sam Patel' },
      }),
    ])
    renderWithProviders(<TimelinePanel scope={deal} />)
    const items = await screen.findAllByRole('listitem')
    expect(items[0]).toHaveTextContent('by Jo Chen')
    expect(items[1]).toHaveTextContent('by Sam Patel')
  })

  it('[TL2] system entries are quiet and have no Edit or Delete', async () => {
    serve([
      entry(1, {
        kind: 'stage_change',
        type: null,
        description: 'Moved from Proposal to Negotiation',
        contact_id: null,
        contact: null,
        deal_id: 4,
      }),
      entry(2, { description: 'Mine' }),
    ])
    renderWithProviders(<TimelinePanel scope={deal} />)
    const system = (await screen.findByText('Moved from Proposal to Negotiation')).closest('li')!
    expect(within(system).queryByRole('button')).toBeNull()
    const mine = screen.getByText('Mine').closest('li')!
    expect(within(mine).getByRole('button', { name: 'Edit call' })).toBeInTheDocument()
    expect(within(mine).getByRole('button', { name: 'Delete call' })).toBeInTheDocument()
  })

  it('[TL3] the follow-up chip marks it done, and again marks it open', async () => {
    const calls = serve([entry(7, { follow_up_date: addDays(todayIso(), 1) })], () =>
      entry(7, { follow_up_date: addDays(todayIso(), 1), done: true }),
    )
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await user.click(
      await screen.findByRole('button', { name: /Follow up Tomorrow.*Mark as done/ }),
    )
    await waitFor(() => expect(writes(calls)).toHaveLength(1))
    expect(writes(calls)[0]).toMatchObject({ method: 'PATCH', body: { done: true } })
    expect(writes(calls)[0]?.url.pathname).toBe('/api/activities/7')
  })

  it('[QB2] ticking a follow-up shows at once, before the server has answered', async () => {
    const item = entry(7, { follow_up_date: addDays(todayIso(), 1) })
    let answer: (value: unknown) => void = () => undefined
    serve([item], () => new Promise((resolve) => (answer = resolve)))
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await user.click(
      await screen.findByRole('button', { name: /Follow up Tomorrow.*Mark as done/ }),
    )
    // The save has not come back, and the chip already says done.
    expect(screen.getByRole('button', { name: /Follow-up done.*Mark as not done/ })).toBeVisible()
    answer({ ...item, done: true })
  })

  it('[QB2] a follow-up that could not be saved goes back to open', async () => {
    const item = entry(7, { follow_up_date: addDays(todayIso(), 1) })
    serve([item], () => jsonResponse(500, { error: { code: 'server', message: 'No', fields: {} } }))
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await user.click(
      await screen.findByRole('button', { name: /Follow up Tomorrow.*Mark as done/ }),
    )
    expect(
      await screen.findByRole('button', { name: /Follow up Tomorrow.*Mark as done/ }),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: /Follow-up done/ })).toBeNull()
  })

  it('[TL3] Edit opens the entry in place, saves the changes, and Escape cancels', async () => {
    const calls = serve([entry(7, { description: 'Old words', type: 'note' })], () =>
      entry(7, { description: 'New words' }),
    )
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await user.click(await screen.findByRole('button', { name: 'Edit note' }))
    const form = screen.getByRole('form', { name: 'Edit entry' })
    const box = within(form).getByRole('textbox', { name: 'Description' })
    expect(box).toHaveValue('Old words')
    expect(within(form).getByRole('radio', { name: 'Note' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('form', { name: 'Edit entry' })).toBeNull()
    expect(screen.getByText('Old words')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit note' }))
    const again = within(screen.getByRole('form', { name: 'Edit entry' }))
    await user.clear(again.getByRole('textbox', { name: 'Description' }))
    await user.type(again.getByRole('textbox', { name: 'Description' }), 'New words')
    await user.click(again.getByRole('radio', { name: 'Email' }))
    await user.click(again.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(writes(calls)).toHaveLength(1))
    expect(writes(calls)[0]).toMatchObject({
      method: 'PATCH',
      body: { type: 'email', description: 'New words', follow_up_date: null },
    })
  })

  it('[TL3] Edit refuses an empty description', async () => {
    const calls = serve([entry(7)])
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await user.click(await screen.findByRole('button', { name: 'Edit call' }))
    const form = within(screen.getByRole('form', { name: 'Edit entry' }))
    await user.clear(form.getByRole('textbox', { name: 'Description' }))
    await user.click(form.getByRole('button', { name: 'Save' }))
    expect(await form.findByText('Add a description.')).toBeInTheDocument()
    expect(writes(calls)).toHaveLength(0)
  })

  it('[TL3] Delete asks first, then archives; Cancel changes nothing', async () => {
    const calls = serve([entry(7, { description: 'Remove me' })], () => ({
      contacts: 0,
      deals: 0,
      activities: 0,
    }))
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={contact} />)
    await user.click(await screen.findByRole('button', { name: 'Delete call' }))
    const confirm = screen.getByRole('alertdialog', { name: 'Confirm delete' })
    expect(within(confirm).getByText(/archived/)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(writes(calls)).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Delete call' }))
    await user.click(
      within(screen.getByRole('alertdialog', { name: 'Confirm delete' })).getByRole('button', {
        name: 'Delete',
      }),
    )
    await waitFor(() => expect(writes(calls)).toHaveLength(1))
    expect(writes(calls)[0]).toMatchObject({ method: 'DELETE' })
    expect(writes(calls)[0]?.url.pathname).toBe('/api/activities/7')
    expect(await screen.findByText('Deleted the entry.')).toBeInTheDocument()
  })
})

describe('organization timeline', () => {
  it('[O1] [AMB-17] has no log form, and links each entry to its contact or deal', async () => {
    serve([
      entry(1, { description: 'On Jo', contact: { id: 1, name: 'Jo Bloggs' } }),
      entry(2, {
        description: 'On the deal',
        contact_id: null,
        contact: null,
        deal_id: 4,
        deal: { id: 4, name: 'Big order' },
      }),
    ])
    renderWithProviders(
      <TimelinePanel scope={{ kind: 'organization', id: 9 }} heading="Activity" />,
    )
    await screen.findByText('On Jo')
    expect(screen.getByRole('heading', { level: 2, name: 'Activity' })).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Log an activity' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Jo Bloggs' })).toHaveAttribute('href', '/contacts/1')
    expect(screen.getByRole('link', { name: 'Big order' })).toHaveAttribute('href', '/deals/4')
  })

  it('[R8] shows an error with a retry when the timeline does not load', async () => {
    let fail = true
    stubApi(() =>
      fail
        ? jsonResponse(500, { error: { code: 'server', message: 'Oops', fields: {} } })
        : [entry(1, { description: 'Back again' })],
    )
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel scope={deal} />)
    expect(await screen.findByText("The timeline didn't load.")).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Back again')).toBeInTheDocument()
  })
})
