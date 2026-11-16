import { FlaskConical } from 'lucide-react'

import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'

import { LIVE_MIN_S, LIVE_WINDOW_MS, type LiveSignal } from '../controller'
import { ALGORITHMS, type AlgorithmId } from '../signal/algorithms'
import { AlgorithmPicker } from './AlgorithmPicker'
import { Waveform } from './Waveform'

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
          <span className="font-medium text-ink">{info.name}</span> · {info.reference}. {info.limitations} Signal
          quality is not assessed yet and no heart rate is derived in this release: the waveform may contain no pulse
          at all.
        </p>
      </CardBody>
    </Card>
  )
}
