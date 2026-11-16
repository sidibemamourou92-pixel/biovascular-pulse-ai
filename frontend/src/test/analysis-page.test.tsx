import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { CameraError } from '@/features/analysis/camera'
import { CaptureDepsContext } from '@/features/analysis/useCapture'
import { AnalysisPage } from '@/pages/app/AnalysisPage'

import { createFakeEnv, noFace, pulsingAnalysis, runFrames, type FakeEnv } from './analysisFakes'

function renderPage(env: FakeEnv) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <CaptureDepsContext.Provider value={() => env.deps}>
        <AnalysisPage />
      </CaptureDepsContext.Provider>
    </QueryClientProvider>,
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
    expect(within(summary).getByText(/No physiological values \(such as heart rate\) were computed/)).toBeInTheDocument()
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
