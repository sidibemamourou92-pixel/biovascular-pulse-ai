import { CheckCircle2, Info, TriangleAlert, XCircle } from 'lucide-react'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { formatDuration } from '@/lib/format'

import type { AcquisitionSummary, Verdict } from '../acquisition'

const VERDICT: Record<Verdict, { label: string; tone: 'green' | 'warning' | 'danger'; icon: typeof CheckCircle2; text: string }> = {
  suitable: {
    label: 'Suitable',
    tone: 'green',
    icon: CheckCircle2,
    text: 'These conditions would support pulse analysis.',
  },
  marginal: {
    label: 'Marginal',
    tone: 'warning',
    icon: TriangleAlert,
    text: 'Usable, but results would carry reduced confidence. Improve the points below.',
  },
  unsuitable: {
    label: 'Not suitable',
    tone: 'danger',
    icon: XCircle,
    text: 'A pulse measurement in these conditions would be reported as unavailable.',
  },
}

const pct = (r: number) => `${Math.round(r * 100)}%`
const fps = (v: number | null) => (v === null ? '—' : `${v.toFixed(1)} /s`)

export function AcquisitionSummaryCard({
  summary,
  onRunAgain,
}: {
  summary: AcquisitionSummary
  onRunAgain?: () => void
}) {
  const verdict = VERDICT[summary.verdict]
  const metrics = [
    { label: 'Duration', value: `${formatDuration(summary.durationMs / 1000)} of ${formatDuration(summary.targetMs / 1000)}` },
    { label: 'Camera frame rate', value: fps(summary.meanCameraFps) },
    { label: 'Frames analysed', value: `${summary.analysedFrames} (${fps(summary.meanAnalysisFps)})` },
    {
      label: 'Frame timing jitter',
      value: summary.frameIntervalJitterMs === null ? '—' : `${summary.frameIntervalJitterMs.toFixed(1)} ms`,
    },
    { label: 'Face detected', value: pct(summary.ratios.face) },
    { label: 'Position OK', value: pct(summary.ratios.position) },
    { label: 'Lighting OK', value: pct(summary.ratios.lighting) },
    { label: 'Held still', value: pct(summary.ratios.motion) },
  ]

  return (
    <Card role="region" aria-labelledby="summary-title">
      <CardHeader
        title={<span id="summary-title">Acquisition quality</span>}
        description="Whether this session's capture conditions would support pulse analysis."
        actions={
          <Badge tone={verdict.tone}>
            <verdict.icon className="h-3 w-3" aria-hidden="true" />
            {verdict.label}
          </Badge>
        }
      />
      <CardBody className="space-y-5">
        <p className="text-sm text-ink">
          {verdict.text}{' '}
          <span className="text-muted">
            {pct(summary.ratios.valid)} of analysed frames met every condition.
          </span>
        </p>
        {summary.reasons.length > 0 && (
          <ul className="space-y-1.5 text-sm text-muted">
            {summary.reasons.map((reason) => (
              <li key={reason} className="flex gap-2">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                {reason}
              </li>
            ))}
          </ul>
        )}
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
          {metrics.map((m) => (
            <div key={m.label} className="bg-surface px-3 py-2.5">
              <dt className="text-xs text-muted">{m.label}</dt>
              <dd className="mt-0.5 text-sm font-semibold tabular-nums">{m.value}</dd>
            </div>
          ))}
        </dl>
        <p className="flex gap-2 rounded-xl border border-cyan/25 bg-cyan/5 px-3 py-2.5 text-sm text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan" aria-hidden="true" />
          <span>
            This summary describes the recording conditions. Video was not recorded, and nothing from this session is
            stored or uploaded unless you choose to save the result.
          </span>
        </p>
        {onRunAgain && (
          <Button variant="secondary" onClick={onRunAgain}>
            Run again
          </Button>
        )}
      </CardBody>
    </Card>
  )
}
