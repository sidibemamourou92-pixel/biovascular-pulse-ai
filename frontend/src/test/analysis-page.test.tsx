import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

import { CameraError } from '@/features/analysis/camera'
import { CaptureDepsContext } from '@/features/analysis/useCapture'
import { AnalysisPage } from '@/pages/app/AnalysisPage'

import { breathingAnalysis, createFakeEnv, noFace, pulsingAnalysis, runFrames, type FakeEnv } from './analysisFakes'
import { jsonResponse, mockApi, type MockRequest } from './utils'

function renderPage(env: FakeEnv) {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <CaptureDepsContext.Provider value={() => env.deps}>
          <AnalysisPage />
        </CaptureDepsContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

const frames = (env: FakeEnv, from: number, to: number) => act(() => runFrames(env, from, to))

describe('Live analysis page', () => {
  it('starts with the camera off and states that nothing is recorded', () => {
    renderPage(createFakeEnv())
    expect(screen.getByText('Your camera is off')).toBeInTheDocument()
    expect(screen.getAllByText(/never recorded or uploaded/).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Start acquisition/ })).toBeDisabled()
  })

  it('explains a blocked camera and offers to retry', async () => {
    const env = createFakeEnv({ openCamera: () => Promise.reject(new CameraError('permission-denied')) })
    renderPage(env)
    await userEvent.click(screen.getByRole('button', { name: 'Enable camera' }))
    expect(await screen.findByText('Camera access is blocked')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(env.deps.openCamera).toHaveBeenCalledTimes(2)
  })

  it('shows guidance while no face is visible', async () => {
    const env = createFakeEnv()
    env.setAnalysis((t) => noFace(t))
    renderPage(env)
    await userEvent.click(screen.getByRole('button', { name: 'Enable camera' }))
    await screen.findByText('Show face landmarks')
    await frames(env, 0, 800)
    const conditions = screen.getByRole('list', { name: 'Measurement conditions' })
    expect(within(conditions).getAllByText(/No face detected/).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Start acquisition/ })).toBeDisabled()
  })

  it('runs a full acquisition and shows the quality summary', async () => {
    const env = createFakeEnv()
    renderPage(env)
    await userEvent.click(screen.getByRole('button', { name: 'Enable camera' }))
    await screen.findByText('Show face landmarks')
    await frames(env, 0, 1000)
    expect(screen.getAllByText('Good')).toHaveLength(4)

    await userEvent.click(screen.getByRole('radio', { name: '30 s' }))
    await userEvent.click(screen.getByRole('button', { name: /Start acquisition/ }))
    expect(screen.getByRole('progressbar', { name: 'Acquisition progress' })).toBeInTheDocument()
    await frames(env, 1033, 31_200)

    const summary = await screen.findByRole('region', { name: 'Acquisition quality' })
    expect(within(summary).getByText('Suitable')).toBeInTheDocument()
    expect(within(summary).getByText(/nothing from this session is\s+stored or uploaded unless you choose/)).toBeInTheDocument()
    // The fake camera has no pulse: an explicit failure, never a number.
    const heart = await screen.findByRole('region', { name: /Heart rate/ })
    expect(await within(heart).findByText('No heart rate for this session')).toBeInTheDocument()
    expect(within(heart).getByTestId('heart-rate-value')).toHaveTextContent('—')
    expect(within(heart).getAllByText('Unavailable').length).toBeGreaterThan(0)
    const recorded = await screen.findByRole('region', { name: /Recorded signal/ })
    expect(within(recorded).getByRole('button', { name: /Signals \(CSV\)/ })).toBeInTheDocument()
    expect(within(recorded).getByRole('button', { name: 'Run reference check' })).toBeDisabled()
    await userEvent.click(within(summary).getByRole('button', { name: 'Run again' }))
    expect(screen.queryByRole('region', { name: 'Acquisition quality' })).not.toBeInTheDocument()
  })

  it('shows the live pulse signal once enough signal has been collected', async () => {
    const env = createFakeEnv()
    env.setAnalysis((t) => pulsingAnalysis(t))
    renderPage(env)
    await userEvent.click(screen.getByRole('button', { name: 'Enable camera' }))
    await screen.findByText('Show face landmarks')
    await frames(env, 0, 2000)
    expect(screen.getByText(/Collecting signal/)).toBeInTheDocument()
    await frames(env, 2033, 6500)
    await userEvent.click(screen.getByRole('radio', { name: 'CHROM' }))
    expect(await screen.findByRole('img', { name: /Extracted pulse waveform, last 10 seconds, CHROM/ })).toBeInTheDocument()
  })
})

describe('Heart rate', () => {
  async function recordPulse(env: FakeEnv) {
    env.setAnalysis((t) => pulsingAnalysis(t, 72))
    renderPage(env)
    await userEvent.click(screen.getByRole('button', { name: 'Enable camera' }))
    await screen.findByText('Show face landmarks')
    await frames(env, 0, 1000)
    await userEvent.click(screen.getByRole('radio', { name: '30 s' }))
    await userEvent.click(screen.getByRole('button', { name: /Start acquisition/ }))
    await frames(env, 1033, 31_200)
    return screen.findByRole('region', { name: /Heart rate/ })
  }

  it('shows a live estimate only after a full window of steady signal', async () => {
    const env = createFakeEnv()
    env.setAnalysis((t) => pulsingAnalysis(t, 72))
    renderPage(env)
    await userEvent.click(screen.getByRole('button', { name: 'Enable camera' }))
    await screen.findByText('Show face landmarks')
    await frames(env, 0, 6000)
    expect(screen.getByTestId('live-heart-rate')).toHaveTextContent('—')
    expect(screen.getByText(/Heart rate (in about \d+ s|needs 10 s)/)).toBeInTheDocument()
    await frames(env, 6033, 13_000)
    // The live view refreshes on a timer; changing the algorithm refreshes it immediately.
    await userEvent.click(screen.getByRole('radio', { name: 'CHROM' }))
    expect(Number(screen.getByTestId('live-heart-rate').textContent)).toBeCloseTo(72, -1)
    expect(screen.getByText(/Live estimate from the last 10 s/)).toBeInTheDocument()
  })

  it('reports an estimated heart rate and saves it with consent', async () => {
    const saved: MockRequest[] = []
    mockApi({
      'GET /api/v1/users/me/consents': () => jsonResponse([]),
      'POST /api/v1/measurements': (req) => {
        saved.push(req)
        return jsonResponse({ id: 'session-1', status: 'COMPLETED' }, 201)
      },
    })
    const heart = await recordPulse(createFakeEnv())
    const value = await within(heart).findByTestId('heart-rate-value')
    expect(Number(value.textContent)).toBeCloseTo(72, -0.5)
    expect(within(heart).getAllByText('Estimated').length).toBeGreaterThan(0)
    expect(within(heart).getByText(/not yet been validated/)).toBeInTheDocument()
    expect(within(heart).getByRole('table', { name: 'Heart-rate estimate per algorithm' })).toBeInTheDocument()

    const save = within(heart).getByRole('button', { name: 'Save to history' })
    await within(heart).findByRole('checkbox', { name: /I consent to BioVascular Pulse AI storing/ })
    expect(save).toBeDisabled()
    await userEvent.click(within(heart).getByRole('checkbox', { name: /I consent/ }))
    await userEvent.click(save)
    expect(await within(heart).findByText('Saved to your history')).toBeInTheDocument()

    expect(saved).toHaveLength(1)
    const body = saved[0].body as Record<string, unknown> & { heart_rate: Record<string, unknown> }
    expect(body.consent).toBe(true)
    expect(body.algorithm).toBe('POS')
    expect(body.heart_rate.status).toBe('ok')
    expect(body.heart_rate.heart_rate_bpm as number).toBeCloseTo(72, 0)
    expect(Object.keys(body).sort()).toEqual([
      'algorithm',
      'algorithm_version',
      'consent',
      'duration_seconds',
      'ended_at',
      'heart_rate',
      'mean_frame_rate',
      'parameters',
      'prv',
      'quality_windows',
      'respiration',
      'started_at',
    ])
    const prv = body.prv as Record<string, unknown>
    const respiration = body.respiration as Record<string, unknown>
    // Each experimental measure is either reported with its values or failed with a reason and no values.
    expect(['ok', 'failed']).toContain(prv.status)
    if (prv.status === 'failed') expect(prv.rmssd_ms).toBeNull()
    if (respiration.status === 'failed') expect(respiration.rate_per_min).toBeNull()
  })

  it('does not ask again when storage consent is already active', async () => {
    mockApi({
      'GET /api/v1/users/me/consents': () =>
        jsonResponse([
          {
            id: 'c1',
            consent_type: 'CLOUD_MEASUREMENT_STORAGE',
            policy_version: 'v1',
            granted_at: '2026-11-01T10:00:00Z',
            withdrawn_at: null,
            active: true,
          },
        ]),
    })
    const heart = await recordPulse(createFakeEnv())
    expect(await within(heart).findByText(/You consented to storing measurements/)).toBeInTheDocument()
    expect(within(heart).queryByRole('checkbox', { name: /I consent/ })).not.toBeInTheDocument()
    expect(within(heart).getByRole('button', { name: 'Save to history' })).toBeEnabled()
  })
})

describe('Pulse-rate variability and breathing', () => {
  it('reports experimental PRV and breathing rate for a pulse with breathing', async () => {
    mockApi({ 'GET /api/v1/users/me/consents': () => jsonResponse([]) })
    const env = createFakeEnv()
    env.setAnalysis((t) => breathingAnalysis(t, 72, 15, 5))
    renderPage(env)
    await userEvent.click(screen.getByRole('button', { name: 'Enable camera' }))
    await screen.findByText('Show face landmarks')
    await frames(env, 0, 1000)
    await userEvent.click(screen.getByRole('radio', { name: '1 min' }))
    await userEvent.click(screen.getByRole('button', { name: /Start acquisition/ }))
    await frames(env, 1033, 61_500)

    const card = await screen.findByRole('region', { name: /Pulse-rate variability and breathing/ })
    expect(within(card).getByText(/not ECG-derived heart-rate variability \(HRV\)/)).toBeInTheDocument()
    expect(within(card).getAllByText('Experimental').length).toBeGreaterThan(1)
    for (const label of ['RMSSD', 'SDNN', 'pNN50', 'Mean interval']) {
      expect(within(card).getByText(label)).toBeInTheDocument()
    }
    expect(within(card).getByText(/Estimated beat-timing noise/)).toBeInTheDocument()
    expect(Number(within(card).getByTestId('breathing-rate-value').textContent)).toBeCloseTo(15, -0.5)
    expect(within(card).getByRole('button', { name: /Beats and intervals \(CSV\)/ })).toBeInTheDocument()
  })

  it('explains why no breathing rate is reported without breathing modulation', async () => {
    mockApi({ 'GET /api/v1/users/me/consents': () => jsonResponse([]) })
    const env = createFakeEnv()
    env.setAnalysis((t) => breathingAnalysis(t, 72, 15, 0, 0))
    renderPage(env)
    await userEvent.click(screen.getByRole('button', { name: 'Enable camera' }))
    await screen.findByText('Show face landmarks')
    await frames(env, 0, 1000)
    await userEvent.click(screen.getByRole('radio', { name: '30 s' }))
    await userEvent.click(screen.getByRole('button', { name: /Start acquisition/ }))
    await frames(env, 1033, 31_200)
    const card = await screen.findByRole('region', { name: /Pulse-rate variability and breathing/ })
    expect(within(card).getByText('No breathing rate for this session')).toBeInTheDocument()
    expect(within(card).queryByTestId('breathing-rate-value')).not.toBeInTheDocument()
  })
})
