/** Research workspace: local re-analysis. SYNTHETIC data only, never real measurements. */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { samplesCsv } from '@/features/analysis/exportCsv'
import { sampleFromAnalysis, type TraceSample } from '@/features/analysis/traces'
import {
  DEFAULT_RESEARCH_PARAMETERS,
  isDefault,
  runResearchAnalysis,
  validateParameters,
} from '@/features/research/analysis'
import { parseSamplesCsv, SamplesFileError } from '@/features/research/samplesCsv'

import { breathingAnalysis } from './analysisFakes'
import { jsonResponse, makeUser, mockApi, renderRoute, tokenResponse } from './utils'

function samples(seconds = 40): TraceSample[] {
  const out: TraceSample[] = []
  for (let t = 0; t < seconds * 1000; t += 1000 / 30) out.push(sampleFromAnalysis(breathingAnalysis(t, 72, 15, 5)))
  return out
}

describe('colour-samples files', () => {
  it('round-trips the live-analysis export', () => {
    const original = samples(5)
    const parsed = parseSamplesCsv(samplesCsv(original))
    expect(parsed).toHaveLength(original.length)
    expect(parsed[10].g).toBeCloseTo(original[10].g, 3)
    expect(parsed[10].t).toBeCloseTo(original[10].t - original[0].t, 2)
    expect(parsed[10].valid).toBe(original[10].valid)
  })

  it.each([
    ['not a samples file', 'a,b,c\n1,2,3\n'],
    [
      'too few rows',
      '# x\nt_ms,valid,r,g,b,bg_r,bg_g,bg_b,face_cx_px,face_cy_px,face_width_px,landmarks_fresh\n0,1,1,1,1,1,1,1,1,1,1,1\n',
    ],
    [
      'a malformed row',
      't_ms,valid,r,g,b,bg_r,bg_g,bg_b,face_cx_px,face_cy_px,face_width_px,landmarks_fresh\n0,1,1,1,1,1,1,1,1,1,1,1\n33,1,x,1,1,1,1,1,1,1,1,1\n',
    ],
    [
      'decreasing timestamps',
      't_ms,valid,r,g,b,bg_r,bg_g,bg_b,face_cx_px,face_cy_px,face_width_px,landmarks_fresh\n33,1,1,1,1,1,1,1,1,1,1,1\n0,1,1,1,1,1,1,1,1,1,1,1\n',
    ],
  ])('rejects %s', (_, text) => {
    expect(() => parseSamplesCsv(text)).toThrow(SamplesFileError)
  })
})

describe('re-analysis', () => {
  it('reproduces the live analysis with default parameters', () => {
    const r = runResearchAnalysis(samples(), DEFAULT_RESEARCH_PARAMETERS, 30)
    expect(r.heartRate.POS?.heartRateBpm).toBeCloseTo(72, 0)
    expect(r.variability.POS?.respiration.ratePerMin).toBeCloseTo(15, 0)
    const spectrum = r.spectra.POS!
    const peak = spectrum.bpm[spectrum.power.indexOf(1)]
    expect(peak).toBeCloseTo(72, -0.5)
  })

  it('applies changed parameters', () => {
    const p = { ...DEFAULT_RESEARCH_PARAMETERS, minWindowSnrDb: 9.9 }
    expect(isDefault(p)).toBe(false)
    const r = runResearchAnalysis(samples(), p, 30)
    expect(r.parameters.minWindowSnrDb).toBe(9.9)
    expect(r.pipeline.band).toEqual([0.7, 4])
  })

  it('validates parameters', () => {
    expect(validateParameters(DEFAULT_RESEARCH_PARAMETERS)).toBeNull()
    expect(validateParameters({ ...DEFAULT_RESEARCH_PARAMETERS, bandLowHz: 0.1 })).toMatch(/Pass band from/)
    expect(validateParameters({ ...DEFAULT_RESEARCH_PARAMETERS, filterOrder: 2.5 })).toMatch(/whole number/)
  })
})

describe('Research workspace page', () => {
  const researcher = makeUser({ role: 'RESEARCHER', environments: ['PERSONAL', 'RESEARCH'] })

  it('imports a samples file and compares algorithms locally', async () => {
    const fetchMock = mockApi({ 'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(researcher)) })
    renderRoute('/app/research')
    expect(await screen.findByRole('heading', { name: 'Research workspace' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Use the last recording/ })).toBeDisabled()
    const file = new File([samplesCsv(samples())], 'session.csv', { type: 'text/csv' })
    await userEvent.upload(screen.getByLabelText(/Import colour samples/), file)
    const table = await screen.findByRole('table', { name: 'Results per algorithm' })
    const pos = within(table).getByRole('row', { name: /POS/ })
    expect(within(pos).getByText(/7\d\.\d bpm/)).toBeInTheDocument()
    expect(screen.getByText(/camera frame rate unknown/)).toBeInTheDocument()
    expect(screen.getByRole('figure', { name: 'POS power spectrum' })).toBeInTheDocument()
    expect(screen.getByText('Defaults')).toBeInTheDocument()

    const snr = screen.getByLabelText('Minimum window SNR (dB)')
    await userEvent.clear(snr)
    await userEvent.type(snr, '3')
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('Exploratory')).toBeInTheDocument()
    // Only the session refresh call: nothing is uploaded.
    expect(fetchMock.mock.calls.every(([url]) => String(url).endsWith('/auth/refresh'))).toBe(true)
  })

  it('rejects out-of-range parameters', async () => {
    mockApi({ 'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(researcher)) })
    renderRoute('/app/research')
    const low = await screen.findByLabelText('Pass band from (Hz)')
    await userEvent.clear(low)
    await userEvent.type(low, '5')
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText(/Pass band from \(Hz\) must be between 0.3 and 1.5/)).toBeInTheDocument()
  })

  it('is not part of other accounts', async () => {
    mockApi({ 'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(makeUser())) })
    renderRoute('/app/research')
    expect(await screen.findByText(/research workspace is not part of your account/)).toBeInTheDocument()
  })
})
