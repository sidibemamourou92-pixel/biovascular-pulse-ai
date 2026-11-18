import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'

import { Disclaimer } from '@/components/layout/Disclaimer'
import { buttonClasses } from '@/components/ui/Button'
import { Trans, useT } from '@/i18n'

import { landingMessages } from './i18n'

import { Contact } from './sections/Contact'
import { Faq } from './sections/Faq'
import { Features } from './sections/Features'
import { Hero } from './sections/Hero'
import { Pricing } from './sections/Pricing'
import { HowItWorks, ProductIntro, Technology } from './sections/Science'
import { Solutions } from './sections/Solutions'

function ClosingCta() {
  const t = useT(landingMessages)
  return (
    <section aria-labelledby="cta-title" className="px-4 pb-20 sm:px-6 lg:px-8">
      <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl border border-cyan/30 bg-surface px-6 py-14 text-center sm:px-12">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="relative space-y-6">
          <h2 id="cta-title" className="font-display text-3xl font-semibold text-balance sm:text-4xl">
            <Trans text={t('closing.title')} tags={{ em: (chunk) => <span className="text-gradient">{chunk}</span> }} />
          </h2>
          <p className="mx-auto max-w-2xl text-muted">{t('closing.text')}</p>
          <Link to="/register" className={buttonClasses('primary', 'lg')}>
            {t('closing.cta')}
            <ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}

export function LandingPage() {
  return (
    <>
      <Hero />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Disclaimer />
      </div>
      <ProductIntro />
      <HowItWorks />
      <Technology />
      <Features />
      <Solutions />
      <Pricing />
      <Faq />
      <Contact />
      <ClosingCta />
    </>
  )
}
