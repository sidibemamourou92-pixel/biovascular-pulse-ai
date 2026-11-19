import { CheckCircle2, Info, TriangleAlert, XCircle } from 'lucide-react'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { useT } from '@/i18n'
import { formatDuration, formatNumber } from '@/lib/format'

import type { AcquisitionSummary, Verdict } from '../acquisition'
import { acquisitionReason, analysisMessages } from '../i18n'

const VERDICT: Record<Verdict, { tone: 'green' | 'warning' | 'danger'; icon: typeof CheckCircle2 }> = {
  suitable: { tone: 'green', icon: CheckCircle2 },
  marginal: { tone: 'warning', icon: TriangleAlert },
  unsuitable: { tone: 'danger', icon: XCircle },
}

const pct = (r: number) => `${Math.round(r * 100)}%`

export function AcquisitionSummaryCard({
  summary,
  onRunAgain,
}: {
  summary: AcquisitionSummary
  onRunAgain?: () => void
}) {
  const t = useT(analysisMessages)
  const verdict = VERDICT[summary.verdict]
  const fps = (v: number | null) => (v === null ? '—' : t('page.perSecond', { value: formatNumber(v, 1) }))
  const metrics = [
    {
      label: t('summary.duration'),
      value: t('summary.durationOf', {
        done: formatDuration(summary.durationMs / 1000),
        target: formatDuration(summary.targetMs / 1000),
      }),
    },
    { label: t('summary.cameraFps'), value: fps(summary.meanCameraFps) },
    { label: t('summary.analysed'), value: `${summary.analysedFrames} (${fps(summary.meanAnalysisFps)})` },
    {
      label: t('summary.jitter'),
      value: summary.frameIntervalJitterMs === null ? '—' : `${formatNumber(summary.frameIntervalJitterMs, 1)} ms`,
    },
    { label: t('summary.face'), value: pct(summary.ratios.face) },
    { label: t('summary.position'), value: pct(summary.ratios.position) },
    { label: t('summary.lighting'), value: pct(summary.ratios.lighting) },
    { label: t('summary.still'), value: pct(summary.ratios.motion) },
  ]
  const reasons = summary.reasonCodes?.map(acquisitionReason) ?? summary.reasons

  return (
    <Card role="region" aria-labelledby="summary-title">
      <CardHeader
        title={<span id="summary-title">{t('summary.title')}</span>}
        description={t('summary.description')}
        actions={
          <Badge tone={verdict.tone}>
            <verdict.icon className="h-3 w-3" aria-hidden="true" />
            {t(`summary.verdicts.${summary.verdict}.label`)}
          </Badge>
        }
      />
      <CardBody className="space-y-5">
        <p className="text-sm text-ink">
          {t(`summary.verdicts.${summary.verdict}.text`)}{' '}
          <span className="text-muted">{t('summary.validFrames', { pct: pct(summary.ratios.valid) })}</span>
        </p>
        {reasons.length > 0 && (
          <ul className="space-y-1.5 text-sm text-muted">
            {reasons.map((reason) => (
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
          <span>{t('summary.note')}</span>
        </p>
        {onRunAgain && (
          <Button variant="secondary" onClick={onRunAgain}>
            {t('summary.runAgain')}
          </Button>
        )}
      </CardBody>
    </Card>
  )
}
