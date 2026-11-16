import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { anonymousRefresh, jsonResponse, mockApi, renderRoute } from './utils'

const plans = [
  {
    id: '1',
    code: 'FREE',
    name: 'Free',
    description: 'Explore.',
    audience: 'PERSONAL',
    price_monthly_cents: 0,
    price_yearly_cents: 0,
    currency: 'USD',
    features: ['10 analysis sessions per month'],
    limits: {},
  },
  {
    id: '2',
    code: 'PERSONAL',
    name: 'Personal',
    description: 'Track over time.',
    audience: 'PERSONAL',
    price_monthly_cents: 900,
    price_yearly_cents: 9000,
    currency: 'USD',
    features: ['Unlimited analysis sessions'],
    limits: {},
  },
  {
    id: '3',
    code: 'ENTERPRISE',
    name: 'Enterprise',
    description: 'Organizations.',
    audience: 'ENTERPRISE',
    price_monthly_cents: null,
    price_yearly_cents: null,
    currency: 'USD',
    features: ['API access'],
    limits: {},
  },
]

describe('Landing page', () => {
  it('renders every marketing section, the hero copy and the disclaimer', async () => {
    mockApi({ 'POST /api/v1/auth/refresh': anonymousRefresh, 'GET /api/v1/plans': () => jsonResponse(plans) })
    renderRoute('/')
    expect(
      await screen.findByRole('heading', { level: 1, name: /Understand Your Physiological Signals/ }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Start Free Analysis/ }).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Explore Technology' })).toBeInTheDocument()

    for (const id of [
      'product',
      'how-it-works',
      'technology',
      'features',
      'personal',
      'professional',
      'research',
      'enterprise',
      'pricing',
      'faq',
      'contact',
    ]) {
      expect(document.getElementById(id), `section #${id}`).not.toBeNull()
    }
    expect(screen.getAllByText(/not a medical device/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Illustrative visualization only/)).toBeInTheDocument()
  })

  it('loads pricing from the API and toggles the billing interval', async () => {
    mockApi({ 'POST /api/v1/auth/refresh': anonymousRefresh, 'GET /api/v1/plans': () => jsonResponse(plans) })
    renderRoute('/')
    const pricing = document.getElementById('pricing')!
    expect(await within(pricing).findByText('$9')).toBeInTheDocument()
    expect(within(pricing).getByText('Custom')).toBeInTheDocument()
    await userEvent.click(within(pricing).getByRole('radio', { name: 'Yearly' }))
    expect(within(pricing).getByText('$90')).toBeInTheDocument()
    expect(within(pricing).getByText('2 months free')).toBeInTheDocument()
  })

  it('submits the contact form', async () => {
    let sent: Record<string, unknown> | undefined
    mockApi({
      'POST /api/v1/auth/refresh': anonymousRefresh,
      'GET /api/v1/plans': () => jsonResponse(plans),
      'POST /api/v1/contact': ({ body }) => {
        sent = body as Record<string, unknown>
        return jsonResponse({ message: 'Thank you — your message has been received.' }, 202)
      },
    })
    renderRoute('/?topic=RESEARCH')
    const contact = document.getElementById('contact')!
    const form = within(contact)
    expect(await form.findByLabelText('Topic')).toHaveValue('RESEARCH')
    await userEvent.type(form.getByLabelText(/^Name/), 'Dr. Researcher')
    await userEvent.type(form.getByLabelText(/^Email/), 'lab@university.example.org')
    await userEvent.type(form.getByLabelText(/^Message/), 'We would like to evaluate the research workspace.')
    await userEvent.click(form.getByRole('button', { name: 'Send message' }))
    expect(form.getByText(/Please consent/)).toBeInTheDocument()
    await userEvent.click(form.getByRole('checkbox'))
    await userEvent.click(form.getByRole('button', { name: 'Send message' }))
    expect(await form.findByText(/your message has been received/)).toBeInTheDocument()
    expect(sent).toMatchObject({ topic: 'RESEARCH', consent: true, email: 'lab@university.example.org' })
  })
})
