import { Activity, BarChart3, FileDown, Gauge, HeartPulse, Layers, ShieldCheck, Wind } from 'lucide-react'

import { useT } from '@/i18n'

import { landingMessages } from '../i18n'
import { AvailabilityBadge, Section, SectionHeading, type Availability } from '../shared'

const FEATURES = [
  { icon: HeartPulse, id: 'heartRate', status: 'preview' },
  { icon: Gauge, id: 'quality', status: 'preview' },
  { icon: Activity, id: 'prv', status: 'experimental' },
  { icon: Wind, id: 'respiration', status: 'experimental' },
  { icon: BarChart3, id: 'history', status: 'available' },
  { icon: ShieldCheck, id: 'privacy', status: 'available' },
  { icon: FileDown, id: 'reports', status: 'preview' },
  { icon: Layers, id: 'engine', status: 'preview' },
] as const satisfies readonly { icon: typeof Activity; id: string; status: Availability }[]

export function Features() {
  const t = useT(landingMessages)
  return (
    <Section id="features" className="border-y border-line bg-surface/40">
      <SectionHeading
        id="features"
        eyebrow={t('features.eyebrow')}
        title={t('features.title')}
        description={t('features.description')}
      />
      <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map(({ icon: Icon, id, status }) => (
          <li key={id} className="flex flex-col rounded-2xl border border-line bg-canvas p-6">
            <Icon className="h-6 w-6 text-cyan" aria-hidden="true" />
            <h3 className="mt-4 font-display text-base font-semibold">{t(`features.items.${id}.title`)}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{t(`features.items.${id}.text`)}</p>
            <div className="mt-5">
              <AvailabilityBadge status={status} />
            </div>
          </li>
        ))}
      </ul>
    </Section>
  )
}
