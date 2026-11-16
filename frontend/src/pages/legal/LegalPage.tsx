import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { DISCLAIMER_TEXT } from '@/components/layout/Disclaimer'
import { NotFoundPage } from '@/pages/NotFoundPage'

interface LegalDocument {
  title: string
  updated: string
  sections: { heading: string; body: ReactNode }[]
}

const DOCUMENTS: Record<string, LegalDocument> = {
  privacy: {
    title: 'Privacy policy',
    updated: 'November 2026',
    sections: [
      {
        heading: 'Our approach',
        body: 'BioVascular Pulse AI is designed around data minimisation. We collect only what is needed to run your account and, with your consent, to store derived physiological measurements.',
      },
      {
        heading: 'What we never collect by default',
        body: 'Raw webcam video. In the default processing mode, video frames are analysed in your browser and are never uploaded or stored.',
      },
      {
        heading: 'What we store',
        body: (
          <ul className="list-disc space-y-1 pl-5">
            <li>Account data: email address, name, role, language and timezone preferences.</li>
            <li>Credentials: your password, stored only as a salted Argon2id hash.</li>
            <li>
              Session data: for each signed-in device, a hashed session token, browser description and a truncated
              (anonymised) IP address.
            </li>
            <li>
              Derived measurements — only after you consent: values such as estimated pulse rate, signal-quality
              scores, algorithm and timestamps.
            </li>
            <li>Consent records: what you agreed to, which policy version, and when.</li>
            <li>Security audit events (sign-ins, password changes, deletions) with truncated IP addresses.</li>
            <li>Contact-form messages you send us.</li>
          </ul>
        ),
      },
      {
        heading: 'Legal bases (GDPR)',
        body: 'Contract performance for running your account; explicit consent (Art. 9(2)(a)) for processing physiological data; legitimate interest for security logging. You can withdraw consent at any time without affecting the lawfulness of prior processing.',
      },
      {
        heading: 'Your rights',
        body: 'You can access and correct your profile, delete your measurement history, and permanently delete your account from Settings. You may also request a copy of your data, restriction or objection by contacting us with the topic “Privacy & data request”. You have the right to lodge a complaint with your supervisory authority.',
      },
      {
        heading: 'Security',
        body: 'Data is encrypted in transit (TLS). Sensitive free-text identifiers are additionally encrypted at the application level. Access is restricted by role, and organisation data is isolated per tenant.',
      },
      {
        heading: 'Retention',
        body: 'Account data is kept while your account exists. Deleting your account erases your personal data; security audit events are retained without a link to your identity.',
      },
    ],
  },
  terms: {
    title: 'Terms of service',
    updated: 'November 2026',
    sections: [
      {
        heading: 'The service',
        body: 'BioVascular Pulse AI provides software for contactless physiological signal analysis for wellness and research purposes. Features are released in stages; features marked “in development” or “experimental” may change or be withdrawn.',
      },
      {
        heading: 'Not medical advice',
        body: `${DISCLAIMER_TEXT} Do not use the service to make medical decisions or in emergencies.`,
      },
      {
        heading: 'Your account',
        body: 'You are responsible for keeping your credentials confidential and for the accuracy of the information you provide. Professional and enterprise users must obtain valid consent from every participant they measure.',
      },
      {
        heading: 'Acceptable use',
        body: 'You may not use the service to monitor people without their knowledge or consent, to score individual employee performance, or to attempt to access data belonging to other users or organisations.',
      },
      {
        heading: 'Plans and billing',
        body: 'Every account starts on the Free plan. Paid plans and their prices are indicative until billing is launched; you will never be charged without explicitly subscribing.',
      },
      {
        heading: 'Termination',
        body: 'You may delete your account at any time from Settings. We may suspend accounts that breach these terms.',
      },
    ],
  },
  disclaimer: {
    title: 'Medical disclaimer',
    updated: 'November 2026',
    sections: [
      { heading: 'Purpose', body: DISCLAIMER_TEXT },
      {
        heading: 'Measurement limitations',
        body: 'Camera-based (rPPG) measurements are affected by movement, lighting, camera quality, frame rate, makeup and skin pigmentation. Results may be inaccurate even when the signal-quality indicators are favourable.',
      },
      {
        heading: 'PRV is not HRV',
        body: 'Pulse-rate variability derived from video is not equivalent to heart-rate variability derived from an electrocardiogram (ECG) and is presented as an experimental output.',
      },
      {
        heading: 'Stress-related indicators',
        body: 'A webcam cannot diagnose psychological stress. Any stress-related indicator offered in future will be labelled experimental and accompanied by its limitations.',
      },
      {
        heading: 'Seek professional care',
        body: 'If you have symptoms or concerns about your health, consult a qualified healthcare professional. In an emergency, contact your local emergency services.',
      },
    ],
  },
}

export function LegalPage() {
  const { document: key = '' } = useParams()
  const doc = DOCUMENTS[key]
  if (!doc) return <NotFoundPage />
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
      <p className="text-sm font-semibold tracking-wider text-cyan uppercase">Legal</p>
      <h1 className="mt-3 font-display text-4xl font-semibold">{doc.title}</h1>
      <p className="mt-2 text-sm text-muted">Last updated {doc.updated}</p>
      <Alert tone="warning" title="Draft document" className="mt-8">
        This text describes how the platform currently works and is pending review by legal counsel before
        commercial launch.
      </Alert>
      <div className="mt-10 space-y-8">
        {doc.sections.map((section) => (
          <section key={section.heading} className="space-y-2">
            <h2 className="font-display text-xl font-semibold">{section.heading}</h2>
            <div className="leading-relaxed text-muted">{section.body}</div>
          </section>
        ))}
      </div>
      <p className="mt-12 text-sm text-muted">
        Questions? <Link to="/?topic=PRIVACY#contact" className="text-cyan hover:underline">Contact us</Link>.
      </p>
    </article>
  )
}
