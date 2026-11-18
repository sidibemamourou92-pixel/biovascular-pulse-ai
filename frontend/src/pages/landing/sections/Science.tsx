import {
  Cpu,
  Filter,
  Gauge,
  Lock,
  MonitorSmartphone,
  ScanFace,
  ServerCog,
  ShieldCheck,
  Sparkles,
  Video,
  Waves,
} from 'lucide-react'

import { Disclaimer } from '@/components/layout/Disclaimer'
import { useT } from '@/i18n'

import { landingMessages } from '../i18n'
import { Section, SectionHeading } from '../shared'

const PILLARS = [
  { icon: Video, id: 'contactless' },
  { icon: Lock, id: 'privacy' },
  { icon: Gauge, id: 'transparent' },
] as const

export function ProductIntro() {
  const t = useT(landingMessages)
  return (
    <Section id="product">
      <SectionHeading
        id="product"
        eyebrow={t('product.eyebrow')}
        title={t('product.title')}
        description={t('product.description')}
      />
      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {PILLARS.map(({ icon: Icon, id }) => (
          <article key={id} className="rounded-2xl border border-line bg-surface p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan/30 bg-cyan/10">
              <Icon className="h-5 w-5 text-cyan" aria-hidden="true" />
            </span>
            <h3 className="mt-5 font-display text-lg font-semibold">{t(`product.pillars.${id}.title`)}</h3>
            <p className="mt-2 leading-relaxed text-muted">{t(`product.pillars.${id}.text`)}</p>
          </article>
        ))}
      </div>
    </Section>
  )
}

const STEPS = [
  { icon: Video, id: 'capture' },
  { icon: ScanFace, id: 'locate' },
  { icon: Waves, id: 'extract' },
  { icon: Filter, id: 'assess' },
] as const

export function HowItWorks() {
  const t = useT(landingMessages)
  return (
    <Section id="how-it-works" className="border-y border-line bg-surface/40">
      <SectionHeading
        id="how-it-works"
        eyebrow={t('how.eyebrow')}
        title={t('how.title')}
        description={t('how.description')}
      />
      <ol className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ icon: Icon, id }, index) => (
          <li key={id} className="relative rounded-2xl border border-line bg-canvas p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-raised text-cyan">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-display text-sm font-semibold text-muted">{t('how.step', { n: index + 1 })}</span>
            </div>
            <h3 className="mt-5 font-display text-lg font-semibold">{t(`how.steps.${id}.title`)}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t(`how.steps.${id}.text`)}</p>
          </li>
        ))}
      </ol>
    </Section>
  )
}

const ALGORITHMS = [
  { name: 'GREEN', reference: 'Verkruysse et al., 2008' },
  { name: 'ICA', reference: 'Poh et al., 2010' },
  { name: 'CHROM', reference: 'de Haan & Jeanne, 2013' },
  { name: 'POS', reference: 'Wang et al., 2017' },
] as const

const ARCHITECTURE = [
  { icon: MonitorSmartphone, id: 'browser' },
  { icon: ServerCog, id: 'server' },
  { icon: ShieldCheck, id: 'failure' },
] as const

export function Technology() {
  const t = useT(landingMessages)
  return (
    <Section id="technology">
      <SectionHeading
        id="technology"
        eyebrow={t('technology.eyebrow')}
        title={t('technology.title')}
        description={t('technology.description')}
      />
      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {ALGORITHMS.map((algo) => (
          <article key={algo.name} className="flex flex-col rounded-2xl border border-line bg-surface p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-cyan">{algo.name}</h3>
              <Cpu className="h-4 w-4 text-muted" aria-hidden="true" />
            </div>
            <p className="mt-1 text-xs text-muted">{algo.reference}</p>
            <p className="mt-4 flex-1 text-sm leading-relaxed text-ink/90">{t(`technology.algorithms.${algo.name}.text`)}</p>
            <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-muted">
              <span className="font-semibold text-warning">{t('technology.limitation')} </span>
              {t(`technology.algorithms.${algo.name}.limitation`)}
            </p>
          </article>
        ))}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        {ARCHITECTURE.map(({ icon: Icon, id }) => (
          <div key={id} className="flex gap-4 rounded-2xl border border-line bg-canvas p-5">
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-green" aria-hidden="true" />
            <div>
              <h3 className="font-semibold">{t(`technology.architecture.${id}.title`)}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{t(`technology.architecture.${id}.text`)}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 grid gap-4 rounded-2xl border border-line bg-surface p-6 sm:p-8 lg:grid-cols-[auto_1fr] lg:items-start">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-raised">
          <Sparkles className="h-5 w-5 text-cyan" aria-hidden="true" />
        </span>
        <div className="space-y-3">
          <h3 className="font-display text-lg font-semibold">{t('technology.limitsTitle')}</h3>
          <p className="leading-relaxed text-muted">{t('technology.limitsText')}</p>
          <Disclaimer compact />
        </div>
      </div>
    </Section>
  )
}
