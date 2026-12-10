export const en = {
  hero: {
    badge: 'Remote photoplethysmography · Wellness & research',
    title: 'Understand Your Physiological Signals.',
    titleAccent: 'Without Physical Contact.',
    lead: 'BioVascular Pulse AI transforms standard webcam video into meaningful physiological signal analysis using advanced remote photoplethysmography.',
    cta: 'Start Free Analysis',
    explore: 'Explore Technology',
    trust: {
      browser: 'Video processed in your browser by default',
      noFootage: 'Raw footage is never stored',
      quality: 'Every result carries a quality score',
    },
  },
  visual: {
    concept: 'Signal extraction concept',
    illustration: 'Illustration',
    svgTitle: 'Illustration of a face inside a positioning frame with forehead and cheek skin regions highlighted',
    forehead: 'forehead ROI',
    cheek: 'cheek ROI',
    waveform: 'Stylised rPPG waveform',
    noData: 'no real data',
    caption: 'Illustrative visualization only — not a real measurement.',
  },
  closing: {
    title: 'Contactless physiological intelligence, <em>built with care</em>.',
    text: 'Create a free account today. You will be ready for webcam analysis the moment it rolls out — with your privacy settings already in place.',
    cta: 'Start Free Analysis',
  },
  availability: {
    available: 'Available',
    preview: 'Preview',
    experimental: 'Experimental preview',
    inDevelopment: 'In development',
  },
  product: {
    eyebrow: 'Product',
    title: 'One webcam. A measurable signal. Honest limits.',
    description:
      'BioVascular Pulse AI analyses the minute color changes in facial skin caused by each heartbeat, and reports what the signal can support — never more.',
    pillars: {
      contactless: {
        title: 'Contactless by design',
        text: 'A standard webcam replaces finger clips and chest straps. Sit still in good light for about a minute — nothing touches your skin.',
      },
      privacy: {
        title: 'Privacy-first architecture',
        text: 'Signal processing runs in your browser. Raw video never leaves your device, and derived values are stored only with your explicit consent.',
      },
      transparent: {
        title: 'Scientifically transparent',
        text: 'Every value is labelled measured, estimated or experimental, with the algorithm used and a confidence score. Poor signals produce no number at all.',
      },
    },
  },
  how: {
    eyebrow: 'How rPPG works',
    title: 'Your pulse is visible — just not to the naked eye',
    description:
      "With every heartbeat, blood volume in the skin's microvasculature rises and falls, changing how much light the skin absorbs. These variations are tiny — far below what you can see — but a camera records them frame after frame.",
    step: 'Step {n}',
    steps: {
      capture: {
        title: 'Capture',
        text: 'Your webcam records ordinary video at ~30 frames per second. Steady, even lighting and a still posture give the best signal.',
      },
      locate: {
        title: 'Locate skin regions',
        text: 'Facial landmarks identify well-perfused skin — forehead and cheeks — while eyes, hair and background are excluded.',
      },
      extract: {
        title: 'Extract the pulse signal',
        text: 'The average red, green and blue values of those regions form color traces. An rPPG algorithm separates the pulse component from motion and lighting changes.',
      },
      assess: {
        title: 'Assess, then report',
        text: 'Band-pass filtering and spectral analysis estimate pulse rate. A quality gate checks motion, lighting and signal-to-noise — and withholds results that do not pass.',
      },
    },
  },
  technology: {
    eyebrow: 'Technology',
    title: 'Peer-reviewed algorithms in a modular engine',
    description:
      'Four established rPPG methods are implemented as independent, documented and tested modules, so they can be compared — and new methods added — without rewriting the platform.',
    limitation: 'Limitation:',
    algorithms: {
      GREEN: {
        text: 'Uses the green channel, where hemoglobin absorption gives the strongest pulsatile component.',
        limitation: 'Simple and fast, but sensitive to motion and lighting changes.',
      },
      ICA: {
        text: 'Blind source separation of the RGB traces into independent components; the most periodic one is selected.',
        limitation: 'Component selection can be ambiguous; needs longer windows.',
      },
      CHROM: {
        text: 'Projects color signals onto chrominance axes that cancel specular reflections under a standardized skin-tone model.',
        limitation: 'Assumes white-balanced illumination.',
      },
      POS: {
        text: 'Projects onto a plane orthogonal to skin tone, robust to intensity variations without strong assumptions.',
        limitation: 'Still degraded by large head movements and very low light.',
      },
    },
    architecture: {
      browser: {
        title: 'Browser-side processing',
        text: 'Default mode. Frames are processed locally; only derived values can leave the device, and only with consent.',
      },
      server: {
        title: 'Optional server processing',
        text: 'For research setups that need heavier models — configurable per workspace, never enabled silently.',
      },
      failure: {
        title: 'Explicit measurement failure',
        text: 'When the signal is insufficient, the result is “unavailable” with a reason — values are never fabricated.',
      },
    },
    limitsTitle: 'Known limitations we design around',
    limitsText:
      'Camera-based measurements are affected by motion, uneven or flickering light, camera frame rate, makeup and skin pigmentation — signal strength can be lower for darker skin tones, a limitation documented across the rPPG literature. Pulse-rate variability (PRV) from a camera is not equivalent to ECG-derived heart-rate variability (HRV). We surface these factors through quality scores and labels instead of hiding them.',
  },
  features: {
    eyebrow: 'Features',
    title: 'Everything a careful measurement needs',
    description:
      'We are releasing BioVascular Pulse AI in stages. Each capability shows its current status — so you always know what is live today.',
    items: {
      heartRate: {
        title: 'Contactless heart rate',
        text: 'Pulse rate from facial video using frequency-domain analysis with a peak-detection cross-check, reported with a confidence score — or an explicit failure when the signal is not good enough.',
      },
      quality: {
        title: 'Signal quality assessment',
        text: 'Live checks of face position, lighting, movement and frame rate guide every session; each result reports signal-to-noise ratio, accepted windows and stability.',
      },
      prv: {
        title: 'Pulse-rate variability (PRV)',
        text: 'Mean interval, SDNN, RMSSD and pNN50 from camera-detected beats, with the estimated beat-timing noise — clearly labelled PRV, never presented as ECG-based HRV.',
      },
      respiration: {
        title: 'Respiratory rate estimate',
        text: 'Breathing frequency from the amplitude and interval modulation of the pulse, reported only when both indicators agree.',
      },
      history: {
        title: 'History and trends',
        text: 'A dashboard with date ranges from today to 90 days or custom periods, distinguishing measured, estimated, experimental and unavailable values.',
      },
      privacy: {
        title: 'Privacy and account controls',
        text: 'Secure sign-in, active-session management, and permanent deletion of your measurement history or entire account — in a few clicks.',
      },
      reports: {
        title: 'Reports and exports',
        text: 'CSV exports of signals, windows, beats and sessions, and printable participant reports with value statuses and limitations. Branded PDF reports are in development.',
      },
      engine: {
        title: 'Multi-algorithm engine',
        text: 'GREEN, CHROM, POS and ICA as independent, tested modules running in your browser, cross-validated against a Python reference engine.',
      },
    },
  },
  solutions: {
    eyebrow: 'Solutions',
    title: 'Four environments, one privacy model',
    description:
      'Personal, professional, research and enterprise workspaces share the same engine and the same rule: data is only seen by people its owner has authorized.',
    personal: {
      eyebrow: 'Personal',
      title: 'Understand your own signals',
      text: 'Take a short webcam session, then follow your pulse and related indicators over days and weeks — with every value clearly qualified.',
      points: [
        'Guided session with face positioning, lighting and movement feedback',
        'History, trends and session comparison',
        'Personal PDF reports',
        'Delete your measurement history at any time',
      ],
      cta: 'Create a personal account',
      status: 'Camera check, pulse signal and heart-rate estimate available as a preview',
    },
    professional: {
      eyebrow: 'Professional',
      title: 'Consent-based participant workflows',
      text: 'For coaches, therapists and wellness practitioners who measure participants with their explicit, revocable permission.',
      points: [
        'Participant invitations with recorded consent',
        'Access limited to participants who authorized you',
        'Session comparison, printable reports and CSV exports',
        'Pseudonymous participant codes; identifiers encrypted at rest',
      ],
      cta: 'Create a professional account',
      status: 'Participants, consent links, comparisons and reports available as a preview',
    },
    research: {
      eyebrow: 'Research',
      title: 'A transparent scientific workspace',
      text: 'Inspect every stage of the pipeline — from raw color traces to the frequency spectrum — and compare algorithms on the same recording.',
      points: [
        'Raw RGB traces, extracted rPPG waveform and FFT spectrum',
        'POS, CHROM, GREEN and ICA side by side',
        'Configurable parameters with documented limitations',
        'Motion-artifact visualization and CSV export',
      ],
      cta: 'Create a research account',
      status: 'Research workspace available as a preview · runs in your browser',
    },
    enterprise: {
      eyebrow: 'Enterprise',
      title: 'Organization-wide, privacy-first',
      text: 'Offer contactless wellness measurements across departments while every individual keeps control of their own data.',
      points: [
        'Organization, department and member management',
        'Anonymized statistics, only from members who opt in, in groups of at least five',
        'Read-only API access to those statistics',
        'Data-residency preferences per organization',
      ],
      cta: 'Create an organization',
      status: 'Organization workspace available as a preview · PDF reports in development',
      noteStrong: 'No employee surveillance.',
      noteText:
        'There is no individual performance scoring, and individual results are never shown to an employer. Each member decides whether their results count toward anonymized group statistics.',
    },
  },
  pricing: {
    eyebrow: 'Pricing',
    title: 'Start free. Grow when you need to.',
    description:
      'Every account starts on the Free plan. Paid plans are shown with indicative pricing and will open for purchase as their features are released.',
    interval: 'Billing interval',
    monthly: 'Monthly',
    yearly: 'Yearly',
    perSeat: '/ seat',
    perMonth: '/ month',
    perYear: '/ year',
    custom: 'Custom',
    monthsFree: { one: '{count} month free', other: '{count} months free' },
    loading: 'Loading plans…',
    loadError: 'Plans could not be loaded',
    retry: 'Retry',
    availableNow: 'Available now',
    offline: 'Online payments are not enabled yet.',
    taxes: 'Prices in USD, excluding applicable taxes.',
    footerOnline: 'Payments are handled by our payment provider; cancel at any time.',
    footerOffline: 'Online payments are not enabled yet; organizations can ask us for a contract plan.',
    cta: {
      free: 'Start Free Analysis',
      pro: 'Create pro account',
      proNote: 'Then choose Professional under Settings › Subscription.',
      proOffline: 'Starts on Free. Online payments are not enabled yet.',
      team: 'Create an organization',
      teamNote: 'Then choose seats on the organization\'s Plan tab.',
      teamOffline: 'Starts on Free (10 members). Online payments are not enabled yet.',
      enterprise: 'Contact sales',
      get: 'Get {plan}',
      getNote: 'Sign in or create a free account, then choose the plan.',
      startOnFree: 'Start on Free',
    },
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Questions, answered plainly',
    items: [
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
    ],
  },
  contact: {
    eyebrow: 'Contact',
    title: 'Talk to the team',
    description:
      'Questions about the technology, research collaborations, enterprise deployments or your data — we read every message.',
    reply: 'We reply by email, usually within two business days.',
    privacyNote: 'Your message is used only to answer you. See our <link>privacy policy</link>.',
    dataRequests: 'For data-protection requests, choose “Privacy & data request”.',
    topics: {
      GENERAL: 'General question',
      SALES: 'Enterprise & sales',
      RESEARCH: 'Research collaboration',
      SUPPORT: 'Account support',
      PRIVACY: 'Privacy & data request',
    },
    errors: {
      name: 'Enter your name.',
      email: 'Enter a valid email address.',
      message: 'Please write at least 10 characters.',
      consent: 'Please consent so we can process your message.',
    },
    sentTitle: 'Message sent',
    sentText: 'Thank you — we received your message and will reply by email.',
    name: 'Name',
    email: 'Email',
    organization: 'Organization (optional)',
    topic: 'Topic',
    message: 'Message',
    consent:
      'I agree that BioVascular Pulse AI may store and use my message and contact details to respond to my request.',
    send: 'Send message',
  },
}

export type LandingMessages = typeof en
