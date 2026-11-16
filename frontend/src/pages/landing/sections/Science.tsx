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

import { Section, SectionHeading } from '../shared'

const PILLARS = [
  {
    icon: Video,
    title: 'Contactless by design',
    text: 'A standard webcam replaces finger clips and chest straps. Sit still in good light for about a minute — nothing touches your skin.',
  },
  {
    icon: Lock,
    title: 'Privacy-first architecture',
    text: 'Signal processing runs in your browser. Raw video never leaves your device, and derived values are stored only with your explicit consent.',
  },
  {
    icon: Gauge,
    title: 'Scientifically transparent',
    text: 'Every value is labelled measured, estimated or experimental, with the algorithm used and a confidence score. Poor signals produce no number at all.',
  },
]

export function ProductIntro() {
  return (
    <Section id="product">
      <SectionHeading
        id="product"
        eyebrow="Product"
        title="One webcam. A measurable signal. Honest limits."
        description="BioVascular Pulse AI analyses the minute color changes in facial skin caused by each heartbeat, and reports what the signal can support — never more."
      />
      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {PILLARS.map(({ icon: Icon, title, text }) => (
          <article key={title} className="rounded-2xl border border-line bg-surface p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan/30 bg-cyan/10">
              <Icon className="h-5 w-5 text-cyan" aria-hidden="true" />
            </span>
            <h3 className="mt-5 font-display text-lg font-semibold">{title}</h3>
            <p className="mt-2 leading-relaxed text-muted">{text}</p>
          </article>
        ))}
      </div>
    </Section>
  )
}

const STEPS = [
  {
    icon: Video,
    title: 'Capture',
    text: 'Your webcam records ordinary video at ~30 frames per second. Steady, even lighting and a still posture give the best signal.',
  },
  {
    icon: ScanFace,
    title: 'Locate skin regions',
    text: 'Facial landmarks identify well-perfused skin — forehead and cheeks — while eyes, hair and background are excluded.',
  },
  {
    icon: Waves,
    title: 'Extract the pulse signal',
    text: 'The average red, green and blue values of those regions form color traces. An rPPG algorithm separates the pulse component from motion and lighting changes.',
  },
  {
    icon: Filter,
    title: 'Assess, then report',
    text: 'Band-pass filtering and spectral analysis estimate pulse rate. A quality gate checks motion, lighting and signal-to-noise — and withholds results that do not pass.',
  },
]

export function HowItWorks() {
  return (
    <Section id="how-it-works" className="border-y border-line bg-surface/40">
      <SectionHeading
        id="how-it-works"
        eyebrow="How rPPG works"
        title="Your pulse is visible — just not to the naked eye"
        description="With every heartbeat, blood volume in the skin's microvasculature rises and falls, changing how much light the skin absorbs. These variations are tiny — far below what you can see — but a camera records them frame after frame."
      />
      <ol className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ icon: Icon, title, text }, index) => (
          <li key={title} className="relative rounded-2xl border border-line bg-canvas p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-raised text-cyan">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-display text-sm font-semibold text-muted">Step {index + 1}</span>
            </div>
            <h3 className="mt-5 font-display text-lg font-semibold">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
          </li>
        ))}
      </ol>
    </Section>
  )
}

const ALGORITHMS = [
  {
    name: 'GREEN',
    reference: 'Verkruysse et al., 2008',
    text: 'Uses the green channel, where hemoglobin absorption gives the strongest pulsatile component.',
    limitation: 'Simple and fast, but sensitive to motion and lighting changes.',
  },
  {
    name: 'ICA',
    reference: 'Poh et al., 2010',
    text: 'Blind source separation of the RGB traces into independent components; the most periodic one is selected.',
    limitation: 'Component selection can be ambiguous; needs longer windows.',
  },
  {
    name: 'CHROM',
    reference: 'de Haan & Jeanne, 2013',
    text: 'Projects color signals onto chrominance axes that cancel specular reflections under a standardized skin-tone model.',
    limitation: 'Assumes white-balanced illumination.',
  },
  {
    name: 'POS',
    reference: 'Wang et al., 2017',
    text: 'Projects onto a plane orthogonal to skin tone, robust to intensity variations without strong assumptions.',
    limitation: 'Still degraded by large head movements and very low light.',
  },
]

const ARCHITECTURE = [
  {
    icon: MonitorSmartphone,
    title: 'Browser-side processing',
    text: 'Default mode. Frames are processed locally; only derived values can leave the device, and only with consent.',
  },
  {
    icon: ServerCog,
    title: 'Optional server processing',
    text: 'For research setups that need heavier models — configurable per workspace, never enabled silently.',
  },
  {
    icon: ShieldCheck,
    title: 'Explicit measurement failure',
    text: 'When the signal is insufficient, the result is “unavailable” with a reason — values are never fabricated.',
  },
]

export function Technology() {
  return (
    <Section id="technology">
      <SectionHeading
        id="technology"
        eyebrow="Technology"
        title="Peer-reviewed algorithms in a modular engine"
        description="Four established rPPG methods are implemented as independent, documented and tested modules, so they can be compared — and new methods added — without rewriting the platform."
      />
      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {ALGORITHMS.map((algo) => (
          <article key={algo.name} className="flex flex-col rounded-2xl border border-line bg-surface p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-cyan">{algo.name}</h3>
              <Cpu className="h-4 w-4 text-muted" aria-hidden="true" />
            </div>
            <p className="mt-1 text-xs text-muted">{algo.reference}</p>
            <p className="mt-4 flex-1 text-sm leading-relaxed text-ink/90">{algo.text}</p>
            <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-muted">
              <span className="font-semibold text-warning">Limitation: </span>
              {algo.limitation}
            </p>
          </article>
        ))}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        {ARCHITECTURE.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex gap-4 rounded-2xl border border-line bg-canvas p-5">
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-green" aria-hidden="true" />
            <div>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 grid gap-4 rounded-2xl border border-line bg-surface p-6 sm:p-8 lg:grid-cols-[auto_1fr] lg:items-start">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-raised">
          <Sparkles className="h-5 w-5 text-cyan" aria-hidden="true" />
        </span>
        <div className="space-y-3">
          <h3 className="font-display text-lg font-semibold">Known limitations we design around</h3>
          <p className="leading-relaxed text-muted">
            Camera-based measurements are affected by motion, uneven or flickering light, camera frame rate,
            makeup and skin pigmentation — signal strength can be lower for darker skin tones, a limitation
            documented across the rPPG literature. Pulse-rate variability (PRV) from a camera is not
            equivalent to ECG-derived heart-rate variability (HRV). We surface these factors through
            quality scores and labels instead of hiding them.
          </p>
          <Disclaimer compact />
        </div>
      </div>
    </Section>
  )
}
