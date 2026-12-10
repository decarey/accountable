import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, renderWithProviders, SAM, stubApi, whoAdded } from '../../test/render'
import type { Organization } from './api'
import { OrganizationFormDialog } from './OrganizationFormDialog'
import { OrganizationPage } from './OrganizationPage'
import { looksLikeWebAddress } from './schema'

const SAVED: Organization = {
  id: 9,
  name: 'Acme Ltd',
  website: 'https://acme.example',
  industry: 'Retail',
  notes: null,
  contact_count: 0,
  open_deal_count: 0,
  created_at: '2026-12-08T10:00:00Z',
  updated_at: '2026-12-08T10:00:00Z',
  ...whoAdded(),
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function openForm(organization?: Organization) {
  const onOpenChange = vi.fn()
  const onSaved = vi.fn()
  renderWithProviders(
    <OrganizationFormDialog
      open
      onOpenChange={onOpenChange}
      organization={organization}
      onSaved={onSaved}
    />,
  )
  return { onOpenChange, onSaved }
}

function serve(save?: (body: unknown, method: string) => unknown) {
  return stubApi((request) => {
    if (request.url.pathname === '/api/organizations/industries') return ['Retail', 'Software']
    return save ? save(request.body, request.method) : SAVED
  })
}

describe('organization form, saved twice in a row', () => {
  it('[KB4] Enter pressed again while the save is out saves once, not once per press', async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => (release = resolve))
    const calls = stubApi(async (request) => {
      if (request.url.pathname === '/api/organizations/industries') return []
      if (request.method === 'POST') await gate
      return SAVED
    })
    const user = userEvent.setup()
    openForm()
    await user.type(await screen.findByLabelText(/^Name/), 'Acme Ltd')
    await user.keyboard('{Enter}{Enter}{Enter}')
    release()
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)
  })
})

describe('organization form', () => {
  it('[F-GEN1] is one dialog, titled for Add or for Edit', async () => {
    serve()
    openForm()
    expect(await screen.findByRole('dialog', { name: 'Add organization' })).toBeInTheDocument()
  })

  it('[F-GEN1] edit fills in the current values', async () => {
    serve()
    openForm(SAVED)
    expect(await screen.findByRole('dialog', { name: 'Edit organization' })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Acme Ltd')
    expect(screen.getByLabelText(/^Website/)).toHaveValue('https://acme.example')
    expect(screen.getByLabelText(/^Industry/)).toHaveValue('Retail')
  })

  it('[F-ORG1] [F-GEN1] a required name shows its message beside the field on blur', async () => {
    serve()
    const user = userEvent.setup()
    openForm()
    const name = await screen.findByLabelText(/^Name/)
    await user.click(name)
    await user.tab()
    expect(await screen.findByText('Add a name for this organization.')).toBeInTheDocument()
    expect(name).toHaveAttribute('aria-invalid', 'true')
  })

  it('[F-GEN1] a failed submit focuses the first invalid field and sends nothing', async () => {
    const calls = serve()
    const user = userEvent.setup()
    openForm()
    await user.type(await screen.findByLabelText(/^Website/), 'not a web address')
    await user.click(screen.getByRole('button', { name: 'Add organization' }))
    expect(await screen.findByText('Add a name for this organization.')).toBeInTheDocument()
    expect(screen.getByText('Enter a web address like example.com.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(/^Name/)).toHaveFocus())
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)
  })

  it('[F-ORG1] limits the name to 120 characters', async () => {
    serve()
    const user = userEvent.setup()
    openForm()
    await user.type(await screen.findByLabelText(/^Name/), 'x'.repeat(121))
    await user.tab()
    expect(await screen.findByText('Use 120 characters or fewer.')).toBeInTheDocument()
  })

  it('[F-ORG2] accepts a bare domain and rejects text that is not a web address', () => {
    for (const good of ['', 'acme.example', 'www.acme.example/about', 'https://acme.example']) {
      expect(looksLikeWebAddress(good), good).toBe(true)
    }
    for (const bad of ['acme', 'not a web address', 'ftp://acme.example', 'http://', '.com']) {
      expect(looksLikeWebAddress(bad), bad).toBe(false)
    }
  })

  it('[F-ORG3] suggests industries that already exist, and still takes any text', async () => {
    serve()
    const user = userEvent.setup()
    openForm()
    const industry = await screen.findByLabelText(/^Industry/)
    await waitFor(() => expect(document.querySelectorAll('datalist option')).toHaveLength(2))
    expect(
      [...document.querySelectorAll('datalist option')].map((o) => o.getAttribute('value')),
    ).toEqual(['Retail', 'Software'])
    await user.type(industry, 'Brand new industry')
    expect(industry).toHaveValue('Brand new industry')
  })

  it('[F-ORG4] counts the notes against the 5,000 limit and refuses more', async () => {
    serve()
    const user = userEvent.setup()
    openForm()
    const notes = await screen.findByLabelText(/^Notes/)
    expect(screen.getByText('0 / 5,000')).toBeInTheDocument()
    await user.click(notes)
    await user.paste('n'.repeat(5001))
    expect(screen.getByText('5,001 / 5,000')).toBeInTheDocument()
    await user.tab()
    expect(await screen.findByText('Use 5,000 characters or fewer.')).toBeInTheDocument()
  })

  it('[KB4] Enter in a field submits the form, and [R8] a toast confirms the save', async () => {
    const calls = serve()
    const user = userEvent.setup()
    const { onOpenChange, onSaved } = openForm()
    await user.type(await screen.findByLabelText(/^Name/), 'Acme Ltd{Enter}')
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(SAVED))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    const post = calls.find((c) => c.method === 'POST')
    expect(post?.body).toEqual({ name: 'Acme Ltd', website: null, industry: null, notes: null })
    expect(await screen.findByText('Added Acme Ltd.')).toBeInTheDocument()
  })

  it('[A5] editing sends a PATCH to that organization and says it was saved', async () => {
    const calls = serve()
    const user = userEvent.setup()
    openForm(SAVED)
    const industry = await screen.findByLabelText(/^Industry/)
    await user.clear(industry)
    await user.type(industry, 'Software')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    const patch = calls.find((c) => c.method === 'PATCH')
    expect(patch?.url.pathname).toBe('/api/organizations/9')
    expect(patch?.body).toMatchObject({ name: 'Acme Ltd', industry: 'Software' })
    expect(await screen.findByText('Saved Acme Ltd.')).toBeInTheDocument()
  })

  it('[KB3] Esc closes the dialog without saving', async () => {
    const calls = serve()
    const user = userEvent.setup()
    const { onOpenChange } = openForm()
    await screen.findByRole('dialog')
    await user.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)
  })

  it('[F-GEN2] a duplicate name is explained, links to the existing record, and keeps the form open', async () => {
    serve(() =>
      jsonResponse(409, {
        error: {
          code: 'duplicate',
          message: 'An organization with this name already exists: Acme Ltd.',
          fields: {},
          existing_id: 3,
        },
      }),
    )
    const user = userEvent.setup()
    const { onOpenChange } = openForm()
    await user.type(await screen.findByLabelText(/^Name/), 'acme ltd{Enter}')
    const link = await screen.findByRole('link', { name: 'Acme Ltd' })
    expect(link).toHaveAttribute('href', '/organizations/3')
    expect(screen.getByText(/already exists/)).toBeInTheDocument()
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByLabelText(/^Name/)).toHaveAttribute('aria-invalid', 'true')
  })

  it('[A17] field messages from the server appear beside the right fields', async () => {
    serve(() =>
      jsonResponse(422, {
        error: {
          code: 'validation_error',
          message: 'Please fix the marked fields.',
          fields: { website: 'Enter a web address like example.com.' },
        },
      }),
    )
    const user = userEvent.setup()
    openForm()
    await user.type(await screen.findByLabelText(/^Name/), 'Acme Ltd{Enter}')
    expect(await screen.findByText('Enter a web address like example.com.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(/^Website/)).toHaveFocus())
  })

  it('[R8] a server failure shows a plain message and keeps what was typed', async () => {
    serve(() =>
      jsonResponse(500, {
        error: { code: 'server', message: 'Something went wrong on our side.', fields: {} },
      }),
    )
    const user = userEvent.setup()
    openForm()
    await user.type(await screen.findByLabelText(/^Name/), 'Acme Ltd{Enter}')
    expect(await screen.findByText('Something went wrong on our side.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Acme Ltd')
  })
})

describe('organization page', () => {
  function renderPage(handler: Parameters<typeof stubApi>[0]) {
    stubApi(handler)
    // The route's id comes from the URL, so give the page a route to read it from.
    return renderWithProviders(<OrganizationPage />, '/organizations/9')
  }

  it('[O1] says it cannot find an archived or missing organization', async () => {
    renderPage(() =>
      jsonResponse(404, {
        error: { code: 'not_found', message: "We can't find that organization.", fields: {} },
      }),
    )
    // useParams has no route here, so the id is NaN and the request 404s just the same.
    expect(await screen.findByText("We can't find that organization.")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to organizations' })).toHaveAttribute(
      'href',
      '/organizations',
    )
  })

  it('[O1] [AU8] shows under the header who added it and who last changed it', async () => {
    renderPage(({ url }) =>
      url.pathname.endsWith('/activities')
        ? []
        : {
            ...SAVED,
            ...whoAdded(SAM, { id: 3, name: 'Jo Chen' }),
            created_at: '2026-12-08T10:00:00Z',
            updated_at: '2026-12-09T10:00:00Z',
          },
    )
    expect(await screen.findByText(/Added by/)).toHaveTextContent(
      'Added by Sam Patel on 8 Dec 2026 · Last changed by Jo Chen on 9 Dec 2026',
    )
  })
})
