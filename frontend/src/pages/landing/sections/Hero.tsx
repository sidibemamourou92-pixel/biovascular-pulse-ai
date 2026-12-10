import { ArrowRight, EyeOff, Gauge, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'

import { buttonClasses } from '@/components/ui/Button'
import { useT } from '@/i18n'

import { HeroVisual } from '../HeroVisual'
import { landingMessages } from '../i18n'

const TRUST = [
  { icon: EyeOff, key: 'hero.trust.browser' },
  { icon: ShieldCheck, key: 'hero.trust.noFootage' },
  { icon: Gauge, key: 'hero.trust.quality' },
] as const

export function Hero() {
  const t = useT(landingMessages)
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" />
      <div
        className="pointer-events-none absolute top-[-12rem] left-1/2 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full bg-cyan/10 blur-3xl"
        aria-hidden="true"
      />
      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 pt-16 pb-20 sm:px-6 sm:pt-24 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:px-8 lg:pb-28">
        <div className="animate-fade-up space-y-8">
          <p className="inline-flex items-center gap-2 rounded-full border border-cyan/30 bg-cyan/10 px-3 py-1 text-xs font-medium text-cyan">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan" aria-hidden="true" />
            {t('hero.badge')}
          </p>
          <h1 id="hero-title" className="font-display text-4xl leading-[1.08] font-semibold text-balance sm:text-5xl lg:text-6xl">
            {t('hero.title')} <span className="text-gradient block">{t('hero.titleAccent')}</span>
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-pretty text-muted">{t('hero.lead')}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link to="/register" className={buttonClasses('primary', 'lg')}>
              {t('hero.cta')}
              <ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
            </Link>
            <Link to="/#technology" className={buttonClasses('secondary', 'lg')}>
              {t('hero.explore')}
            </Link>
          </div>
          <ul className="grid gap-3 pt-2 sm:grid-cols-3">
            {TRUST.map(({ icon: Icon, key }) => (
              <li key={key} className="flex items-start gap-2 text-sm text-muted">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
        <div className="animate-fade-up [animation-delay:120ms]">
          <HeroVisual />
        </div>
      </div>
    </section>
  )
}
