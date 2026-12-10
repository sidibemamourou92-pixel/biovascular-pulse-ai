import { FlaskConical, HeartPulse } from 'lucide-react'

import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { useT } from '@/i18n'
import { formatNumber } from '@/lib/format'

import { LIVE_MIN_S, LIVE_WINDOW_MS, type LiveSignal } from '../controller'
import { analysisMessages } from '../i18n'
import { ALGORITHMS, type AlgorithmId } from '../signal/algorithms'
import type { LiveHeartRate } from '../signal/heartRate'
import { AlgorithmPicker } from './AlgorithmPicker'
import { Waveform } from './Waveform'

function LiveHeartRateDisplay({ heartRate }: { heartRate: LiveHeartRate | null }) {
  const t = useT(analysisMessages)
  let value = '—'
  let note: string
  if (!heartRate || heartRate.state === 'collecting') {
    const wait = heartRate ? Math.ceil(heartRate.secondsNeeded) : null
    note = wait ? t('live.waitAbout', { n: wait }) : t('live.needs10')
  } else if (heartRate.window.status === 'valid') {
    value = String(Math.round(heartRate.window.heartRateBpm!))
    note = t('live.estimate', { snr: formatNumber(heartRate.window.snrDb!, 1) })
  } else {
    note = t(`live.rejection.${heartRate.window.status}`)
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
  const t = useT(analysisMessages)
  const info = ALGORITHMS[algorithm].info
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {t('live.title')}
            <Badge tone="warning">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              {t('live.experimental')}
            </Badge>
          </span>
        }
        description={t('live.description')}
        actions={<AlgorithmPicker value={algorithm} onChange={onAlgorithmChange} />}
      />
      <CardBody className="space-y-3">
        <LiveHeartRateDisplay heartRate={signal?.status === 'ready' ? signal.heartRate : null} />
        {!signal || signal.status === 'collecting' ? (
          <div className="space-y-2 py-6" role="status">
            <p className="text-sm text-muted">
              {signal
                ? t('live.collecting', { collected: formatNumber(signal.collectedS ?? 0, 1), needed: LIVE_MIN_S })
                : t('live.collectingStart', { needed: LIVE_MIN_S })}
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
            {t('live.unavailable', { message: signal.message })}
          </p>
        ) : signal.flat ? (
          <p className="py-6 text-sm text-muted" role="status">
            {t('live.flat')}
          </p>
        ) : (
          <Waveform
            t={signal.t}
            values={signal.values}
            motion={signal.motion}
            domain={[-LIVE_WINDOW_MS / 1000, 0]}
            label={t('live.waveLabel', { algorithm })}
            formatTick={(v) => (v === 0 ? t('live.now') : `${v} s`)}
          />
        )}
        <p className="text-xs leading-relaxed text-muted">
          <span className="font-medium text-ink">{t(`algorithm.${algorithm}.name`)}</span> · {info.reference}.{' '}
          {t(`algorithm.${algorithm}.limitations`)} {t('live.note')}
        </p>
      </CardBody>
    </Card>
  )
}
