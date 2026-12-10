import { Link, useParams } from 'react-router'

import { disclaimerText } from '@/components/layout/Disclaimer'
import { Alert } from '@/components/ui/Alert'
import { Trans, useLocale, useMessages } from '@/i18n'
import { formatDateWith } from '@/lib/format'
import { NotFoundPage } from '@/pages/NotFoundPage'

import { legalMessages } from './i18n'

/** Date the legal texts were last revised. */
const UPDATED = new Date(2026, 10, 1)

function isDocumentKey(key: string): key is 'privacy' | 'terms' | 'disclaimer' {
  return key === 'privacy' || key === 'terms' || key === 'disclaimer'
}

export function LegalPage() {
  const { document: key = '' } = useParams()
  const { locale } = useLocale()
  const m = useMessages(legalMessages)
  if (!isDocumentKey(key)) return <NotFoundPage />
  const doc = m.documents[key]
  const disclaimer = disclaimerText()
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
      <p className="text-sm font-semibold tracking-wider text-cyan uppercase">{m.eyebrow}</p>
      <h1 className="mt-3 font-display text-4xl font-semibold">{doc.title}</h1>
      <p className="mt-2 text-sm text-muted">
        {m.updated.replace('{date}', formatDateWith(UPDATED, { month: 'long', year: 'numeric' }))}
      </p>
      <Alert tone="warning" title={m.draftTitle} className="mt-8">
        {m.draftText}
        {locale !== 'en' && m.translationNote && <span className="mt-1 block">{m.translationNote}</span>}
      </Alert>
      <div className="mt-10 space-y-8">
        {doc.sections.map((section) => (
          <section key={section.heading} className="space-y-2">
            <h2 className="font-display text-xl font-semibold">{section.heading}</h2>
            <div className="space-y-2 leading-relaxed text-muted">
              {section.body && <p>{section.body.replace('{disclaimer}', disclaimer)}</p>}
              {section.items && (
                <ul className="list-disc space-y-1 ps-5">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ))}
      </div>
      <p className="mt-12 text-sm text-muted">
        <Trans
          text={m.questions}
          tags={{
            link: (chunk) => (
              <Link to="/?topic=PRIVACY#contact" className="text-cyan hover:underline">
                {chunk}
              </Link>
            ),
          }}
        />
      </p>
    </article>
  )
}
