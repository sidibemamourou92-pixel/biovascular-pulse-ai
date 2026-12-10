import { ChevronDown } from 'lucide-react'

import { useMessages } from '@/i18n'

import { landingMessages } from '../i18n'
import { Section, SectionHeading } from '../shared'

export function Faq() {
  const { faq } = useMessages(landingMessages)
  return (
    <Section id="faq">
      <SectionHeading id="faq" eyebrow={faq.eyebrow} title={faq.title} />
      <div className="mx-auto mt-12 max-w-3xl divide-y divide-line rounded-2xl border border-line bg-surface">
        {faq.items.map(({ q, a }) => (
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
