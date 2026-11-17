import { Building2, Check, FlaskConical, ShieldOff, Stethoscope, User } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { buttonClasses } from '@/components/ui/Button'
import { cn } from '@/lib/cn'

import { SectionHeading } from '../shared'

interface Solution {
  id: string
  icon: typeof User
  eyebrow: string
  title: string
  text: string
  points: string[]
  cta: { to: string; label: string }
  status: string
  note?: ReactNode
}

const SOLUTIONS: Solution[] = [
  {
    id: 'personal',
    icon: User,
    eyebrow: 'Personal',
    title: 'Understand your own signals',
    text: 'Take a short webcam session, then follow your pulse and related indicators over days and weeks — with every value clearly qualified.',
    points: [
      'Guided session with face positioning, lighting and movement feedback',
      'History, trends and session comparison',
      'Personal PDF reports',
      'Delete your measurement history at any time',
    ],
    cta: { to: '/register', label: 'Create a personal account' },
    status: 'Camera check, pulse signal and heart-rate estimate available as a preview',
  },
  {
    id: 'professional',
    icon: Stethoscope,
    eyebrow: 'Professional',
    title: 'Consent-based participant workflows',
    text: 'For coaches, therapists and wellness practitioners who measure participants with their explicit, revocable permission.',
    points: [
      'Participant invitations with recorded consent',
      'Access limited to participants who authorized you',
      'Session comparison, printable reports and CSV exports',
      'Pseudonymous participant codes; identifiers encrypted at rest',
    ],
    cta: { to: '/register?type=PROFESSIONAL', label: 'Create a professional account' },
    status: 'Participants, consent links, comparisons and reports available as a preview',
  },
  {
    id: 'research',
    icon: FlaskConical,
    eyebrow: 'Research',
    title: 'A transparent scientific workspace',
    text: 'Inspect every stage of the pipeline — from raw color traces to the frequency spectrum — and compare algorithms on the same recording.',
    points: [
      'Raw RGB traces, extracted rPPG waveform and FFT spectrum',
      'POS, CHROM, GREEN and ICA side by side',
      'Configurable parameters with documented limitations',
      'Motion-artifact visualization and CSV export',
    ],
    cta: { to: '/register?type=RESEARCH', label: 'Create a research account' },
    status: 'Research workspace available as a preview · runs in your browser',
  },
  {
    id: 'enterprise',
    icon: Building2,
    eyebrow: 'Enterprise',
    title: 'Organization-wide, privacy-first',
    text: 'Offer contactless wellness measurements across departments while every individual keeps control of their own data.',
    points: [
      'Organization, department and member management',
      'Anonymized statistics, only from members who opt in, in groups of at least five',
      'Read-only API access to those statistics',
      'Data-residency preferences per organization',
    ],
    cta: { to: '/register?type=ENTERPRISE', label: 'Create an organization' },
    status: 'Organization workspace available as a preview · PDF reports in development',
    note: (
      <>
        <ShieldOff className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
        <span>
          <strong className="text-ink">No employee surveillance.</strong> There is no individual performance
          scoring, and individual results are never shown to an employer. Each member decides whether their results
          count toward anonymized group statistics.
        </span>
      </>
    ),
  },
]

export function Solutions() {
  return (
    <section id="solutions" aria-labelledby="solutions-title" className="py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="solutions"
          eyebrow="Solutions"
          title="Four environments, one privacy model"
          description="Personal, professional, research and enterprise workspaces share the same engine and the same rule: data is only seen by people its owner has authorized."
        />
        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          {SOLUTIONS.map((s) => (
            <article
              key={s.id}
              id={s.id}
              aria-labelledby={`${s.id}-title`}
              className="flex scroll-mt-24 flex-col rounded-3xl border border-line bg-surface p-6 sm:p-8"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan/30 bg-cyan/10">
                  <s.icon className="h-5 w-5 text-cyan" aria-hidden="true" />
                </span>
                <p className="text-sm font-semibold tracking-wider text-cyan uppercase">{s.eyebrow}</p>
              </div>
              <h3 id={`${s.id}-title`} className="mt-5 font-display text-2xl font-semibold">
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
              {s.note && (
                <p className="mt-6 flex gap-2 rounded-xl border border-green/25 bg-green/5 p-3 text-sm text-muted">
                  {s.note}
                </p>
              )}
              <div className="mt-auto flex flex-col gap-3 pt-8 sm:flex-row sm:items-center sm:justify-between">
                <Link to={s.cta.to} className={buttonClasses('secondary', 'md')}>
                  {s.cta.label}
                </Link>
                <p className={cn('text-xs text-muted')}>{s.status}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
