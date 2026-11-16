import { ArrowRight, EyeOff, Gauge, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'

import { buttonClasses } from '@/components/ui/Button'

import { HeroVisual } from '../HeroVisual'

const TRUST = [
  { icon: EyeOff, text: 'Video processed in your browser by default' },
  { icon: ShieldCheck, text: 'Raw footage is never stored' },
  { icon: Gauge, text: 'Every result carries a quality score' },
]

export function Hero() {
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
            Remote photoplethysmography · Wellness &amp; research
          </p>
          <h1 id="hero-title" className="font-display text-4xl leading-[1.08] font-semibold text-balance sm:text-5xl lg:text-6xl">
            Understand Your Physiological Signals.{' '}
            <span className="text-gradient block">Without Physical Contact.</span>
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-pretty text-muted">
            BioVascular Pulse AI transforms standard webcam video into meaningful physiological signal analysis
            using advanced remote photoplethysmography.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link to="/register" className={buttonClasses('primary', 'lg')}>
              Start Free Analysis
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link to="/#technology" className={buttonClasses('secondary', 'lg')}>
              Explore Technology
            </Link>
          </div>
          <ul className="grid gap-3 pt-2 sm:grid-cols-3">
            {TRUST.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-2 text-sm text-muted">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
                {text}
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
