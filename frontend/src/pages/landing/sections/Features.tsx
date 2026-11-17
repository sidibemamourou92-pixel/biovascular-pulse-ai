import {
  Activity,
  BarChart3,
  FileDown,
  Gauge,
  HeartPulse,
  Layers,
  ShieldCheck,
  Wind,
} from 'lucide-react'

import { AvailabilityBadge, Section, SectionHeading, type Availability } from '../shared'

const FEATURES: { icon: typeof Activity; title: string; text: string; status: Availability }[] = [
  {
    icon: HeartPulse,
    title: 'Contactless heart rate',
    text: 'Pulse rate from facial video using frequency-domain analysis with a peak-detection cross-check, reported with a confidence score — or an explicit failure when the signal is not good enough.',
    status: 'preview',
  },
  {
    icon: Gauge,
    title: 'Signal quality assessment',
    text: 'Live checks of face position, lighting, movement and frame rate guide every session; each result reports signal-to-noise ratio, accepted windows and stability.',
    status: 'preview',
  },
  {
    icon: Activity,
    title: 'Pulse-rate variability (PRV)',
    text: 'Mean interval, SDNN, RMSSD and pNN50 from camera-detected beats, with the estimated beat-timing noise — clearly labelled PRV, never presented as ECG-based HRV.',
    status: 'experimental',
  },
  {
    icon: Wind,
    title: 'Respiratory rate estimate',
    text: 'Breathing frequency from the amplitude and interval modulation of the pulse, reported only when both indicators agree.',
    status: 'experimental',
  },
  {
    icon: BarChart3,
    title: 'History and trends',
    text: 'A dashboard with date ranges from today to 90 days or custom periods, distinguishing measured, estimated, experimental and unavailable values.',
    status: 'available',
  },
  {
    icon: ShieldCheck,
    title: 'Privacy and account controls',
    text: 'Secure sign-in, active-session management, and permanent deletion of your measurement history or entire account — in a few clicks.',
    status: 'available',
  },
  {
    icon: FileDown,
    title: 'Reports and exports',
    text: 'CSV exports of signals, windows, beats and sessions, and printable participant reports with value statuses and limitations. Branded PDF reports are in development.',
    status: 'preview',
  },
  {
    icon: Layers,
    title: 'Multi-algorithm engine',
    text: 'GREEN, CHROM, POS and ICA as independent, tested modules running in your browser, cross-validated against a Python reference engine.',
    status: 'preview',
  },
]

export function Features() {
  return (
    <Section id="features" className="border-y border-line bg-surface/40">
      <SectionHeading
        id="features"
        eyebrow="Features"
        title="Everything a careful measurement needs"
        description="We are releasing BioVascular Pulse AI in stages. Each capability shows its current status — so you always know what is live today."
      />
      <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map(({ icon: Icon, title, text, status }) => (
          <li key={title} className="flex flex-col rounded-2xl border border-line bg-canvas p-6">
            <Icon className="h-6 w-6 text-cyan" aria-hidden="true" />
            <h3 className="mt-4 font-display text-base font-semibold">{title}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{text}</p>
            <div className="mt-5">
              <AvailabilityBadge status={status} />
            </div>
          </li>
        ))}
      </ul>
    </Section>
  )
}
