import { ChevronDown } from 'lucide-react'

import { Section, SectionHeading } from '../shared'

const FAQ = [
  {
    q: 'Is BioVascular Pulse AI a medical device?',
    a: 'No. BioVascular Pulse AI is a wellness and research-oriented platform. It is not a medical device, does not provide a diagnosis and does not replace professional medical assessment. If you have health concerns, consult a qualified healthcare professional.',
  },
  {
    q: 'How accurate is camera-based pulse measurement?',
    a: 'Published research shows that rPPG can agree closely with contact sensors under controlled conditions — good, even lighting and little movement. Accuracy drops with motion, poor or flickering light and low frame rates. That is why every result carries a quality class and confidence score, and why the platform reports “unavailable” rather than guessing when the signal is insufficient.',
  },
  {
    q: 'Is my video uploaded to the cloud?',
    a: 'No. By default, video frames are processed in your browser and are never uploaded or stored. Only derived values — such as an estimated pulse rate and quality scores — can be saved to your account, and only after you explicitly consent.',
  },
  {
    q: 'What is the difference between PRV and HRV?',
    a: 'Heart-rate variability (HRV) is measured from the electrical activity of the heart (ECG). Pulse-rate variability (PRV) is derived from the timing of pulse waves — here, from video. They are related but not equivalent, so camera-derived values are always labelled PRV and marked experimental.',
  },
  {
    q: 'Does it work for every skin tone?',
    a: 'Camera-based methods can produce a weaker signal on darker skin tones, because melanin absorbs more of the light that carries the pulse information — a limitation documented across the rPPG literature. Our signal-quality module reports when the signal is too weak instead of producing an unreliable number, and fairness across skin tones is part of our validation plan.',
  },
  {
    q: 'Can my employer see my results?',
    a: 'No. Organizations only see anonymized group statistics, and only from members who choose to contribute — every figure combines at least five people, and nobody can see who takes part. BioVascular Pulse AI does not offer employee surveillance or individual performance scoring.',
  },
  {
    q: 'What do I need to take a measurement?',
    a: 'A computer, tablet or phone with a webcam, a recent browser, and a well-lit space where you can sit still for about a minute. No additional hardware is required.',
  },
  {
    q: 'How do I delete my data?',
    a: 'From your account settings you can delete your entire measurement history or permanently delete your account, which erases your personal data. Security audit records are kept without a link to your identity.',
  },
]

export function Faq() {
  return (
    <Section id="faq">
      <SectionHeading id="faq" eyebrow="FAQ" title="Questions, answered plainly" />
      <div className="mx-auto mt-12 max-w-3xl divide-y divide-line rounded-2xl border border-line bg-surface">
        {FAQ.map(({ q, a }) => (
          <details key={q} className="group px-5 py-1 sm:px-6">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium text-ink [&::-webkit-details-marker]:hidden">
              <h3 className="text-base">{q}</h3>
              <ChevronDown
                className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <p className="pb-5 leading-relaxed text-muted">{a}</p>
          </details>
        ))}
      </div>
    </Section>
  )
}
