import { FlaskConical, HeartPulse } from 'lucide-react'

import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'

import { LIVE_MIN_S, LIVE_WINDOW_MS, type LiveSignal } from '../controller'
import { ALGORITHMS, type AlgorithmId } from '../signal/algorithms'
import type { LiveHeartRate, WindowStatus } from '../signal/heartRate'
import { AlgorithmPicker } from './AlgorithmPicker'
import { Waveform } from './Waveform'

const LIVE_REJECTION: Record<Exclude<WindowStatus, 'valid'>, string> = {
  motion: 'Hold still — movement in the last 10 seconds.',
  low_snr: 'Signal too weak — improve the light on your face.',
  band_edge: 'No clear pulse in the expected range.',
  flat: 'No signal — the skin colour is not changing.',
}

function LiveHeartRateDisplay({ heartRate }: { heartRate: LiveHeartRate | null }) {
  let value = '—'
  let note: string
  if (!heartRate || heartRate.state === 'collecting') {
    const wait = heartRate ? Math.ceil(heartRate.secondsNeeded) : null
    note = wait ? `Heart rate in about ${wait} s (needs 10 s of steady signal).` : 'Heart rate needs 10 s of steady signal.'
  } else if (heartRate.window.status === 'valid') {
    value = String(Math.round(heartRate.window.heartRateBpm!))
    note = `Live estimate from the last 10 s · SNR ${heartRate.window.snrDb!.toFixed(1)} dB`
  } else {
    note = LIVE_REJECTION[heartRate.window.status]
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-line bg-canvas/50 px-4 py-3">
      <HeartPulse className="h-5 w-5 shrink-0 text-cyan" aria-hidden="true" />
      <p className="flex items-baseline gap-1.5">
        <span className="font-display text-3xl font-semibold tabular-nums" data-testid="live-heart-rate">
          {value}
        </span>
        <span className="text-sm text-muted">bpm</span>
      </p>
      <p className="text-sm text-muted">{note}</p>
    </div>
  )
}

export function PulseSignalCard({
  signal,
  algorithm,
  onAlgorithmChange,
}: {
  signal: LiveSignal | null
  algorithm: AlgorithmId
  onAlgorithmChange: (id: AlgorithmId) => void
}) {
  const info = ALGORITHMS[algorithm].info
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            Pulse signal
            <Badge tone="warning">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Experimental
            </Badge>
          </span>
        }
        description="Extracted live from the colour of your skin regions over the last 10 seconds."
        actions={<AlgorithmPicker value={algorithm} onChange={onAlgorithmChange} />}
      />
      <CardBody className="space-y-3">
        <LiveHeartRateDisplay heartRate={signal?.status === 'ready' ? signal.heartRate : null} />
        {!signal || signal.status === 'collecting' ? (
          <div className="space-y-2 py-6" role="status">
            <p className="text-sm text-muted">
              {signal?.message ?? `Collecting signal: needs ${LIVE_MIN_S} s of continuous face tracking.`}
            </p>
            <div className="h-1.5 overflow-hidden rounded-full bg-raised">
              <div
                className="h-full rounded-full bg-cyan/70 transition-[width] duration-300"
                style={{ width: `${Math.min(100, ((signal?.collectedS ?? 0) / LIVE_MIN_S) * 100)}%` }}
              />
            </div>
          </div>
        ) : signal.status === 'unavailable' ? (
          <p className="py-6 text-sm text-muted" role="status">
            Signal unavailable: {signal.message}
          </p>
        ) : signal.flat ? (
          <p className="py-6 text-sm text-muted" role="status">
            No variation detected: the skin colour is constant, so there is no signal to show.
          </p>
        ) : (
          <Waveform
            t={signal.t}
            values={signal.values}
            motion={signal.motion}
            domain={[-LIVE_WINDOW_MS / 1000, 0]}
            label={`Extracted pulse waveform, last 10 seconds, ${algorithm} algorithm`}
            formatTick={(v) => (v === 0 ? 'now' : `${v} s`)}
          />
        )}
        <p className="text-xs leading-relaxed text-muted">
          <span className="font-medium text-ink">{info.name}</span> · {info.reference}. {info.limitations} The live heart
          rate uses only the last 10 seconds and is shown only when that window passes the quality checks; record a
          session for a more reliable result.
        </p>
      </CardBody>
    </Card>
  )
}
