import { Building2, Check, FlaskConical, ShieldOff, Stethoscope, User } from 'lucide-react'
import { Link } from 'react-router'

import { buttonClasses } from '@/components/ui/Button'
import { useMessages } from '@/i18n'

import { landingMessages } from '../i18n'
import { SectionHeading } from '../shared'

const SOLUTIONS = [
  { id: 'personal', icon: User, to: '/register' },
  { id: 'professional', icon: Stethoscope, to: '/register?type=PROFESSIONAL' },
  { id: 'research', icon: FlaskConical, to: '/register?type=RESEARCH' },
  { id: 'enterprise', icon: Building2, to: '/register?type=ENTERPRISE' },
] as const

export function Solutions() {
  const { solutions } = useMessages(landingMessages)
  const { enterprise } = solutions
  return (
    <section id="solutions" aria-labelledby="solutions-title" className="py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="solutions"
          eyebrow={solutions.eyebrow}
          title={solutions.title}
          description={solutions.description}
        />
        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          {SOLUTIONS.map(({ id, icon: Icon, to }) => {
            const s = solutions[id]
            return (
              <article
                key={id}
                id={id}
                aria-labelledby={`${id}-title`}
                className="flex scroll-mt-24 flex-col rounded-3xl border border-line bg-surface p-6 sm:p-8"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan/30 bg-cyan/10">
                    <Icon className="h-5 w-5 text-cyan" aria-hidden="true" />
                  </span>
                  <p className="text-sm font-semibold tracking-wider text-cyan uppercase">{s.eyebrow}</p>
                </div>
                <h3 id={`${id}-title`} className="mt-5 font-display text-2xl font-semibold">
                  {s.title}
                </h3>
                <p className="mt-3 leading-relaxed text-muted">{s.text}</p>
                <ul className="mt-6 space-y-3">
                  {s.points.map((point) => (
                    <li key={point} className="flex gap-3 text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-cyan" aria-hidden="true" />
                      <span className="text-ink/90">{point}</span>
                    </li>
                  ))}
                </ul>
                {id === 'enterprise' && (
                  <p className="mt-6 flex gap-2 rounded-xl border border-green/25 bg-green/5 p-3 text-sm text-muted">
                    <ShieldOff className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
                    <span>
                      <strong className="text-ink">{enterprise.noteStrong}</strong> {enterprise.noteText}
                    </span>
                  </p>
                )}
                <div className="mt-auto flex flex-col gap-3 pt-8 sm:flex-row sm:items-center sm:justify-between">
                  <Link to={to} className={buttonClasses('secondary', 'md')}>
                    {s.cta}
                  </Link>
                  <p className="text-xs text-muted">{s.status}</p>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
