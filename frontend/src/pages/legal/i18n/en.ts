export interface LegalSection {
  heading: string
  /** Paragraph text; `{disclaimer}` is replaced by the medical disclaimer. */
  body?: string
  /** Bullet list, used instead of (or after) the paragraph. */
  items?: string[]
}

export interface LegalDocument {
  title: string
  sections: LegalSection[]
}

export interface LegalMessages {
  eyebrow: string
  updated: string
  draftTitle: string
  draftText: string
  translationNote: string
  questions: string
  documents: { privacy: LegalDocument; terms: LegalDocument; disclaimer: LegalDocument }
}

export const en: LegalMessages = {
  eyebrow: 'Legal',
  updated: 'Last updated {date}',
  draftTitle: 'Draft document',
  draftText:
    'This text describes how the platform currently works and is pending review by legal counsel before commercial launch.',
  translationNote: '',
  questions: 'Questions? <link>Contact us</link>.',
  documents: {
    privacy: {
      title: 'Privacy policy',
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
          items: [
            'Account data: email address, name, role, language and timezone preferences.',
            'Credentials: your password, stored only as a salted Argon2id hash.',
            'Session data: for each signed-in device, a hashed session token, browser description and a truncated (anonymised) IP address.',
            'Derived measurements — only after you consent: values such as estimated pulse rate, signal-quality scores, algorithm and timestamps.',
            'Consent records: what you agreed to, which policy version, and when.',
            'Security audit events (sign-ins, password changes, deletions) with truncated IP addresses.',
            'Contact-form messages you send us.',
          ],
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
      sections: [
        {
          heading: 'The service',
          body: 'BioVascular Pulse AI provides software for contactless physiological signal analysis for wellness and research purposes. Features are released in stages; features marked “in development” or “experimental” may change or be withdrawn.',
        },
        {
          heading: 'Not medical advice',
          body: '{disclaimer} Do not use the service to make medical decisions or in emergencies.',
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
      sections: [
        { heading: 'Purpose', body: '{disclaimer}' },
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
  },
}
