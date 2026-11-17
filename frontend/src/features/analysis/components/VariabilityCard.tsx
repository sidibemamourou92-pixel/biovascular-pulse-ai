import { Download, FlaskConical, Wind } from 'lucide-react'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ValueStatusBadge } from '@/components/ui/StatusBadges'
import { formatNumber } from '@/lib/format'

import type { RecordingSignal } from '../controller'
import { beatsCsv, downloadText } from '../exportCsv'
import type { AlgorithmId } from '../signal/algorithms'
import { DEFAULT_PRV_CONFIG, PRV_FAILURE_MESSAGES, type PrvEstimate, type PrvFailureReason } from '../signal/prv'
import {
  DEFAULT_RESPIRATION_CONFIG,
  RESPIRATION_FAILURE_MESSAGES,
  type RespirationEstimate,
  type RespirationFailureReason,
} from '../signal/respiration'
import { TachogramChart } from './TachogramChart'

const PRV_GUIDANCE: Record<PrvFailureReason, string> = {
  heart_rate_unavailable: 'A heart-rate estimate is needed first — see the guidance above.',
  frame_rate_too_low: 'Close other apps or use a camera that delivers 30 frames per second.',
  insufficient_duration: 'Record for at least 30 seconds (about one minute for SDNN).',
  timing_noise_too_high:
    'Brighter, even light on your face and sitting a little closer to the camera make individual beats easier to time.',
  too_many_artifacts: 'Keep your head still for the whole recording.',
  too_few_beats: 'Keep your head still for the whole recording.',
}

const RESPIRATION_GUIDANCE: Record<RespirationFailureReason, string> = {
  heart_rate_unavailable: 'A heart-rate estimate is needed first — see the guidance above.',
  insufficient_duration: 'Record for at least 30 seconds.',
  too_few_beats: 'Keep your head still for the whole recording.',
  no_respiratory_modulation:
    'Relax and breathe normally. Breathing slower than 8 per minute or very irregular breathing cannot be estimated.',
  modulations_disagree: 'Sit still, breathe evenly and record again.',
}

function Tile({ label, value, unit, note }: { label: string; value: number | null; unit: string; note?: string }) {
  return (
    <div className="rounded-xl border border-line bg-canvas/50 px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 flex items-baseline gap-1">
        <span className="text-xl font-semibold tabular-nums">{value === null ? '—' : formatNumber(value, 0)}</span>
        <span className="text-xs text-muted">{unit}</span>
      </dd>
      <dd className="mt-1">
        <ValueStatusBadge status={value === null ? 'UNAVAILABLE' : 'EXPERIMENTAL'} />
      </dd>
      {note && <dd className="mt-1 text-xs text-muted">{note}</dd>}
    </div>
  )
}

function PrvSection({ prv, offsetS }: { prv: PrvEstimate; offsetS: number }) {
  const floor = prv.rmssdNoiseFloorMs
  return (
    <section aria-labelledby="prv-title" className="space-y-3">
      <h3 id="prv-title" className="text-sm font-semibold">
        Pulse-rate variability (PRV)
      </h3>
      {prv.status === 'ok' ? (
        <>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Tile
              label="RMSSD"
              value={prv.rmssdMs}
              unit="ms"
              note={
                floor !== null && prv.rmssdMs! <= floor
                  ? `Within the noise floor (about ${formatNumber(floor, 0)} ms): the true value may be lower.`
                  : undefined
              }
            />
            <Tile label="SDNN" value={prv.sdnnMs} unit="ms" note={prv.sdnnNote ?? undefined} />
            <Tile label="pNN50" value={prv.pnn50Pct} unit="%" />
            <Tile label="Mean interval" value={prv.meanIbiMs} unit="ms" />
          </dl>
          <p className="text-sm text-muted">
            Estimated beat-timing noise {formatNumber(prv.timingNoiseMs!, 1)} ms (limit{' '}
            {DEFAULT_PRV_CONFIG.maxTimingNoiseMs} ms) · {prv.intervalsAccepted} of {prv.intervalsTotal} intervals
            accepted. Timing noise inflates RMSSD: values below about {formatNumber(floor!, 0)} ms cannot be told apart
            from noise.
          </p>
        </>
      ) : (
        <Alert tone="warning" title="No pulse-rate variability for this session">
          <p>{PRV_FAILURE_MESSAGES[prv.failureReason!]} No values are reported.</p>
          <p className="mt-1 text-muted">{PRV_GUIDANCE[prv.failureReason!]}</p>
          {prv.failureReason === 'timing_noise_too_high' && prv.timingNoiseMs !== null && (
            <p className="mt-1 text-muted">
              Estimated beat-timing noise {formatNumber(prv.timingNoiseMs, 1)} ms; the limit is{' '}
              {DEFAULT_PRV_CONFIG.maxTimingNoiseMs} ms.
            </p>
          )}
        </Alert>
      )}
      {prv.beatSeries && prv.beatSeries.intervals.length > 0 && (
        <TachogramChart series={prv.beatSeries} offsetS={offsetS} />
      )}
    </section>
  )
}

function BreathingSection({ respiration }: { respiration: RespirationEstimate }) {
  const am = respiration.modulations.find((m) => m.kind === 'AM')
  const fm = respiration.modulations.find((m) => m.kind === 'FM')
  const describe = (label: string, m: typeof am) => {
    if (!m) return `${label}: not computed`
    if (m.valid) return `${label}: ${formatNumber(m.ratePerMin!, 1)} /min`
    if (m.atBandEdge) return `${label}: no peak in range`
    if (m.noiseFloor === null || m.depth < DEFAULT_RESPIRATION_CONFIG.minDepthToNoise * m.noiseFloor) {
      return `${label}: too small compared with beat-timing noise`
    }
    return `${label}: no clear rhythm`
  }
  return (
    <section aria-labelledby="breathing-title" className="space-y-3">
      <h3 id="breathing-title" className="flex items-center gap-2 text-sm font-semibold">
        <Wind className="h-4 w-4 text-cyan" aria-hidden="true" />
        Breathing rate
      </h3>
      {respiration.status === 'ok' ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-semibold tabular-nums" data-testid="breathing-rate-value">
              {formatNumber(respiration.ratePerMin!, 0)}
            </span>
            <span className="text-sm text-muted">breaths/min</span>
          </p>
          <ValueStatusBadge status="EXPERIMENTAL" />
        </div>
      ) : (
        <Alert tone="warning" title="No breathing rate for this session">
          <p>{RESPIRATION_FAILURE_MESSAGES[respiration.failureReason!]} No value is reported.</p>
          <p className="mt-1 text-muted">{RESPIRATION_GUIDANCE[respiration.failureReason!]}</p>
        </Alert>
      )}
      {respiration.modulations.length > 0 && (
        <p className="text-sm text-muted">
          {describe('Pulse amplitude', am)} · {describe('Beat interval', fm)}. A rate is reported only when both are
          clear, clearly larger than beat-timing noise, and agree within 4 /min
          {respiration.bandPerMin &&
            `; searched ${formatNumber(respiration.bandPerMin[0], 0)}–${formatNumber(respiration.bandPerMin[1], 0)} /min`}
          .
        </p>
      )}
    </section>
  )
}

function stamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
}

export function VariabilityCard({ recording, algorithm }: { recording: RecordingSignal; algorithm: AlgorithmId }) {
  const v = recording.variability?.[algorithm]
  const result = recording.result
  if (recording.status !== 'ready' || !result || !v) return null
  const signalStart = result.results[algorithm]?.tMs[0] ?? result.tMs[0]
  const offsetS = (signalStart - result.tMs[0]) / 1000
  return (
    <Card role="region" aria-labelledby="variability-title">
      <CardHeader
        title={
          <span id="variability-title" className="flex flex-wrap items-center gap-2">
            Pulse-rate variability and breathing
            <Badge tone="warning">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Experimental
            </Badge>
          </span>
        }
        description={`From the beats detected in the ${algorithm} signal. Camera pulse-rate variability (PRV) is not ECG-derived heart-rate variability (HRV).`}
      />
      <CardBody className="space-y-6">
        <PrvSection prv={v.prv} offsetS={offsetS} />
        <BreathingSection respiration={v.respiration} />
        <p className="text-xs leading-relaxed text-muted">
          Experimental: not validated on people. On synthetic recordings, accepted RMSSD values were within 12 ms of the
          truth in 90 % of cases and read high at low heart rates with strong breathing; breathing rates were within 0.5
          /min. Periodic interference (for example flickering light) can mimic breathing. Frequency-domain indices
          (LF/HF) need several minutes of data and are not computed.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => downloadText(`bvp-beats-${algorithm}-${stamp()}.csv`, beatsCsv(v, offsetS))}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Beats and intervals (CSV)
          </Button>
        </div>
      </CardBody>
    </Card>
  )
}
