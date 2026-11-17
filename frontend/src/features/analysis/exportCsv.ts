/**
 * Local CSV export of derived signal data. Files are generated in the browser
 * and saved by the person; nothing is uploaded.
 */
import { ALGORITHM_IDS } from './signal/algorithms'
import type { HeartRateEstimate } from './signal/heartRate'
import type { VariabilityResult } from './signal/variability'
import { ENGINE_NAME, ENGINE_VERSION, type PipelineResult } from './signal/pipeline'
import type { TraceSample } from './traces'

const NOTICE = '# Experimental signal data from BioVascular Pulse AI. Not a medical measurement.'
const num = (v: number, digits = 6) => (Number.isFinite(v) ? v.toFixed(digits) : '')

/** Processed signals on the uniform time grid, one column per algorithm. */
export function signalsCsv(result: PipelineResult, generatedAt = new Date()): string {
  const t0 = result.tMs[0]
  const columns = ALGORITHM_IDS.map((id) => {
    const r = result.results[id]
    const values = new Array<string>(result.tMs.length).fill('')
    if (r) {
      const offset = Math.round(((r.tMs[0] - t0) * result.fs) / 1000)
      r.signal.forEach((v, i) => (values[offset + i] = num(v)))
    }
    return values
  })
  const lines = [
    NOTICE,
    `# engine: ${ENGINE_NAME} ${ENGINE_VERSION} (browser); resampled at ${result.fs} Hz; band ${result.band[0]}-${result.band[1]} Hz`,
    '# signals: band-passed, oriented so peaks are blood-volume maxima, z-scored (arbitrary units)',
    ...Object.entries(result.errors).map(([id, e]) => `# ${id} unavailable: ${e!.message}`),
    `# generated: ${generatedAt.toISOString()}`,
    `t_s,r,g,b,motion_artifact,${ALGORITHM_IDS.join(',')}`,
  ]
  for (let i = 0; i < result.tMs.length; i++) {
    lines.push(
      [
        num((result.tMs[i] - t0) / 1000, 4),
        num(result.rgb[0][i], 4),
        num(result.rgb[1][i], 4),
        num(result.rgb[2][i], 4),
        result.motionMask[i] ? '1' : '0',
        ...columns.map((c) => c[i]),
      ].join(','),
    )
  }
  return lines.join('\n') + '\n'
}

/** Raw per-frame samples with original timestamps (for re-analysis). */
export function samplesCsv(samples: readonly TraceSample[], generatedAt = new Date()): string {
  const t0 = samples.length ? samples[0].t : 0
  const lines = [
    NOTICE,
    '# per-frame mean colour of skin pixels in the forehead and cheek regions; background = frame outside the face',
    `# generated: ${generatedAt.toISOString()}`,
    't_ms,valid,r,g,b,bg_r,bg_g,bg_b,face_cx_px,face_cy_px,face_width_px,landmarks_fresh',
  ]
  for (const s of samples) {
    lines.push(
      [
        num(s.t - t0, 3),
        s.valid ? '1' : '0',
        num(s.r, 4),
        num(s.g, 4),
        num(s.b, 4),
        num(s.bgR, 4),
        num(s.bgG, 4),
        num(s.bgB, 4),
        num(s.cx, 2),
        num(s.cy, 2),
        num(s.width, 2),
        s.fresh ? '1' : '0',
      ].join(','),
    )
  }
  return lines.join('\n') + '\n'
}

export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Heart-rate analysis windows for one algorithm (the table view of the window chart). */
export function heartRateWindowsCsv(estimate: HeartRateEstimate, t0Ms: number, generatedAt = new Date()): string {
  const lines = [
    '# Heart-rate analysis windows from BioVascular Pulse AI (camera-based estimate). Not a medical measurement.',
    `# engine: ${ENGINE_NAME} ${ENGINE_VERSION} (browser); algorithm: ${estimate.algorithm}`,
    estimate.status === 'ok'
      ? `# session estimate: ${estimate.heartRateBpm!.toFixed(1)} bpm (ESTIMATED), confidence ${estimate.confidence.toFixed(2)}`
      : `# session estimate: unavailable (${estimate.failureReason})`,
    '# heart_rate_bpm is reported for every analysed window; only status=valid windows contribute to the estimate',
    `# generated: ${generatedAt.toISOString()}`,
    'start_s,end_s,status,heart_rate_bpm,snr_db,motion_fraction',
    ...estimate.windows.map((w) =>
      [
        num((w.startMs - t0Ms) / 1000, 3),
        num((w.endMs - t0Ms) / 1000, 3),
        w.status,
        w.heartRateBpm === null ? '' : num(w.heartRateBpm, 2),
        w.snrDb === null ? '' : num(w.snrDb, 2),
        num(w.motionFraction, 3),
      ].join(','),
    ),
  ]
  return lines.join('\n') + '\n'
}

/** Beats and inter-beat intervals behind the PRV indices (the table view of the tachogram). */
/** `offsetS`: start of the analysed signal relative to the session's time origin, in seconds. */
export function beatsCsv(variability: VariabilityResult, offsetS: number, generatedAt = new Date()): string {
  const { prv, respiration } = variability
  const series = prv.beatSeries
  const lines = [
    '# Camera pulse-rate variability (PRV) from BioVascular Pulse AI — EXPERIMENTAL, not ECG-derived HRV.',
    `# engine: ${ENGINE_NAME} ${ENGINE_VERSION} (browser); algorithm: ${prv.algorithm}`,
    prv.status === 'ok'
      ? `# PRV: mean IBI ${num(prv.meanIbiMs!, 1)} ms, SDNN ${prv.sdnnMs === null ? 'n/a' : num(prv.sdnnMs, 1)} ms, RMSSD ${num(prv.rmssdMs!, 1)} ms, pNN50 ${num(prv.pnn50Pct!, 1)} %`
      : `# PRV: unavailable (${prv.failureReason})`,
    `# estimated beat-timing noise: ${prv.timingNoiseMs === null ? 'n/a' : `${num(prv.timingNoiseMs, 2)} ms`}`,
    respiration.status === 'ok'
      ? `# breathing rate: ${num(respiration.ratePerMin!, 1)} /min (experimental)`
      : `# breathing rate: unavailable (${respiration.failureReason})`,
    `# generated: ${generatedAt.toISOString()}`,
    'beat_start_s,beat_end_s,ibi_ms,status',
    ...(series?.intervals ?? []).map((i) =>
      [
        num(i.startS + offsetS, 3),
        num(i.endS + offsetS, 3),
        num(i.ibiS * 1000, 2),
        i.status,
      ].join(','),
    ),
  ]
  return lines.join('\n') + '\n'
}
