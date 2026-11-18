import type { Localized } from '@/i18n/core'

import type { LandingMessages } from './en'

export const de: Localized<LandingMessages> = {
  hero: {
    badge: 'Kontaktlose Photoplethysmographie · Wellness & Forschung',
    title: 'Verstehen Sie Ihre physiologischen Signale.',
    titleAccent: 'Ganz ohne Körperkontakt.',
    lead: 'BioVascular Pulse AI verwandelt gewöhnliches Webcam-Video mithilfe fortschrittlicher Remote-Photoplethysmographie in eine aussagekräftige Analyse physiologischer Signale.',
    cta: 'Kostenlose Analyse starten',
    explore: 'Technologie entdecken',
    trust: {
      browser: 'Video wird standardmäßig in Ihrem Browser verarbeitet',
      noFootage: 'Rohaufnahmen werden nie gespeichert',
      quality: 'Jedes Ergebnis hat einen Qualitätswert',
    },
  },
  visual: {
    concept: 'Prinzip der Signalgewinnung',
    illustration: 'Illustration',
    svgTitle: 'Illustration eines Gesichts in einem Positionierungsrahmen mit hervorgehobenen Hautregionen an Stirn und Wangen',
    forehead: 'Stirn-ROI',
    cheek: 'Wangen-ROI',
    waveform: 'Stilisierte rPPG-Kurve',
    noData: 'keine echten Daten',
    caption: 'Nur zur Veranschaulichung — keine echte Messung.',
  },
  closing: {
    title: 'Kontaktlose physiologische Intelligenz, <em>mit Sorgfalt entwickelt</em>.',
    text: 'Erstellen Sie noch heute ein kostenloses Konto. Sobald die Webcam-Analyse verfügbar ist, sind Sie startklar — mit bereits eingerichteten Datenschutzeinstellungen.',
    cta: 'Kostenlose Analyse starten',
  },
  availability: {
    available: 'Verfügbar',
    preview: 'Vorschau',
    experimental: 'Experimentelle Vorschau',
    inDevelopment: 'In Entwicklung',
  },
  product: {
    eyebrow: 'Produkt',
    title: 'Eine Webcam. Ein messbares Signal. Ehrliche Grenzen.',
    description:
      'BioVascular Pulse AI analysiert die winzigen Farbveränderungen der Gesichtshaut, die jeder Herzschlag verursacht, und berichtet nur, was das Signal hergibt — nie mehr.',
    pillars: {
      contactless: {
        title: 'Kontaktlos aus Prinzip',
        text: 'Eine normale Webcam ersetzt Fingerclips und Brustgurte. Sitzen Sie bei gutem Licht etwa eine Minute still — nichts berührt Ihre Haut.',
      },
      privacy: {
        title: 'Datenschutz als Architekturprinzip',
        text: 'Die Signalverarbeitung läuft in Ihrem Browser. Rohvideo verlässt nie Ihr Gerät, und abgeleitete Werte werden nur mit Ihrer ausdrücklichen Einwilligung gespeichert.',
      },
      transparent: {
        title: 'Wissenschaftlich transparent',
        text: 'Jeder Wert ist als gemessen, geschätzt oder experimentell gekennzeichnet, mit dem verwendeten Algorithmus und einem Konfidenzwert. Schlechte Signale liefern überhaupt keine Zahl.',
      },
    },
  },
  how: {
    eyebrow: 'So funktioniert rPPG',
    title: 'Ihr Puls ist sichtbar — nur nicht mit bloßem Auge',
    description:
      'Mit jedem Herzschlag steigt und fällt das Blutvolumen in den feinen Gefäßen der Haut und verändert, wie viel Licht die Haut aufnimmt. Diese Schwankungen sind winzig — weit unter dem, was man sehen kann —, doch eine Kamera zeichnet sie Bild für Bild auf.',
    step: 'Schritt {n}',
    steps: {
      capture: {
        title: 'Aufnehmen',
        text: 'Ihre Webcam nimmt normales Video mit etwa 30 Bildern pro Sekunde auf. Gleichmäßiges, ruhiges Licht und eine stille Haltung liefern das beste Signal.',
      },
      locate: {
        title: 'Hautregionen finden',
        text: 'Gesichtsmerkmale bestimmen gut durchblutete Haut — Stirn und Wangen —, während Augen, Haare und Hintergrund ausgeschlossen werden.',
      },
      extract: {
        title: 'Pulssignal gewinnen',
        text: 'Die mittleren Rot-, Grün- und Blauwerte dieser Regionen bilden Farbkurven. Ein rPPG-Algorithmus trennt die Pulskomponente von Bewegungen und Lichtänderungen.',
      },
      assess: {
        title: 'Prüfen, dann berichten',
        text: 'Bandpassfilterung und Spektralanalyse schätzen die Pulsfrequenz. Eine Qualitätsprüfung kontrolliert Bewegung, Licht und Signal-Rausch-Abstand — und hält Ergebnisse zurück, die nicht bestehen.',
      },
    },
  },
  technology: {
    eyebrow: 'Technologie',
    title: 'Begutachtete Algorithmen in einer modularen Engine',
    description:
      'Vier etablierte rPPG-Verfahren sind als unabhängige, dokumentierte und getestete Module umgesetzt, sodass sie verglichen — und neue Verfahren ergänzt — werden können, ohne die Plattform neu zu schreiben.',
    limitation: 'Einschränkung:',
    algorithms: {
      GREEN: {
        text: 'Nutzt den Grünkanal, in dem die Absorption von Hämoglobin die stärkste pulsatile Komponente liefert.',
        limitation: 'Einfach und schnell, aber empfindlich gegenüber Bewegung und Lichtänderungen.',
      },
      ICA: {
        text: 'Blinde Quellentrennung der RGB-Kurven in unabhängige Komponenten; die periodischste wird ausgewählt.',
        limitation: 'Die Auswahl der Komponente kann mehrdeutig sein; benötigt längere Fenster.',
      },
      CHROM: {
        text: 'Projiziert Farbsignale auf Chrominanzachsen, die spiegelnde Reflexionen unter einem standardisierten Hauttonmodell aufheben.',
        limitation: 'Setzt eine weißabgeglichene Beleuchtung voraus.',
      },
      POS: {
        text: 'Projiziert auf eine Ebene orthogonal zum Hautton, robust gegenüber Intensitätsschwankungen ohne starke Annahmen.',
        limitation: 'Wird dennoch durch große Kopfbewegungen und sehr wenig Licht beeinträchtigt.',
      },
    },
    architecture: {
      browser: {
        title: 'Verarbeitung im Browser',
        text: 'Standardmodus. Bilder werden lokal verarbeitet; nur abgeleitete Werte können das Gerät verlassen, und nur mit Einwilligung.',
      },
      server: {
        title: 'Optionale Serververarbeitung',
        text: 'Für Forschungsaufbauten, die aufwendigere Modelle brauchen — pro Arbeitsbereich konfigurierbar, nie stillschweigend aktiviert.',
      },
      failure: {
        title: 'Ausdrückliches Scheitern der Messung',
        text: 'Ist das Signal unzureichend, lautet das Ergebnis „nicht verfügbar“ mit Begründung — Werte werden nie erfunden.',
      },
    },
    limitsTitle: 'Bekannte Grenzen, die wir berücksichtigen',
    limitsText:
      'Kamerabasierte Messungen werden durch Bewegung, ungleichmäßiges oder flackerndes Licht, die Bildrate, Make-up und Hautpigmentierung beeinflusst — bei dunkleren Hauttönen kann das Signal schwächer sein, eine in der rPPG-Literatur dokumentierte Einschränkung. Die per Kamera ermittelte Pulsratenvariabilität (PRV) ist nicht gleichbedeutend mit der aus dem EKG abgeleiteten Herzratenvariabilität (HRV). Wir machen diese Faktoren über Qualitätswerte und Kennzeichnungen sichtbar, statt sie zu verbergen.',
  },
  features: {
    eyebrow: 'Funktionen',
    title: 'Alles, was eine sorgfältige Messung braucht',
    description:
      'Wir veröffentlichen BioVascular Pulse AI schrittweise. Jede Funktion zeigt ihren aktuellen Status — so wissen Sie immer, was heute verfügbar ist.',
    items: {
      heartRate: {
        title: 'Kontaktlose Herzfrequenz',
        text: 'Pulsfrequenz aus dem Gesichtsvideo per Frequenzanalyse mit Gegenprüfung durch Spitzenerkennung, angegeben mit Konfidenzwert — oder ein ausdrückliches Scheitern, wenn das Signal nicht ausreicht.',
      },
      quality: {
        title: 'Bewertung der Signalqualität',
        text: 'Live-Prüfungen von Gesichtsposition, Licht, Bewegung und Bildrate begleiten jede Sitzung; jedes Ergebnis nennt Signal-Rausch-Abstand, akzeptierte Fenster und Stabilität.',
      },
      prv: {
        title: 'Pulsratenvariabilität (PRV)',
        text: 'Mittleres Intervall, SDNN, RMSSD und pNN50 aus kamerabasiert erkannten Schlägen, mit dem geschätzten Zeitrauschen — klar als PRV gekennzeichnet, nie als EKG-basierte HRV dargestellt.',
      },
      respiration: {
        title: 'Schätzung der Atemfrequenz',
        text: 'Atemfrequenz aus der Amplituden- und Intervallmodulation des Pulses, nur angegeben, wenn beide Indikatoren übereinstimmen.',
      },
      history: {
        title: 'Verlauf und Trends',
        text: 'Ein Dashboard mit Zeiträumen von heute bis 90 Tage oder benutzerdefiniert, das gemessene, geschätzte, experimentelle und nicht verfügbare Werte unterscheidet.',
      },
      privacy: {
        title: 'Datenschutz und Kontoverwaltung',
        text: 'Sichere Anmeldung, Verwaltung aktiver Sitzungen und dauerhaftes Löschen Ihres Messverlaufs oder des gesamten Kontos — mit wenigen Klicks.',
      },
      reports: {
        title: 'Berichte und Exporte',
        text: 'CSV-Exporte von Signalen, Fenstern, Schlägen und Sitzungen sowie druckbare Teilnehmerberichte mit Wertstatus und Einschränkungen. Gebrandete PDF-Berichte sind in Entwicklung.',
      },
      engine: {
        title: 'Multi-Algorithmus-Engine',
        text: 'GREEN, CHROM, POS und ICA als unabhängige, getestete Module, die in Ihrem Browser laufen und gegen eine Python-Referenz-Engine kreuzvalidiert sind.',
      },
    },
  },
  solutions: {
    eyebrow: 'Lösungen',
    title: 'Vier Umgebungen, ein Datenschutzmodell',
    description:
      'Private, professionelle, Forschungs- und Unternehmensbereiche teilen dieselbe Engine und dieselbe Regel: Daten sehen nur Personen, die ihr Eigentümer autorisiert hat.',
    personal: {
      eyebrow: 'Privat',
      title: 'Die eigenen Signale verstehen',
      text: 'Machen Sie eine kurze Webcam-Sitzung und verfolgen Sie Ihren Puls und verwandte Indikatoren über Tage und Wochen — jeder Wert klar eingeordnet.',
      points: [
        'Geführte Sitzung mit Rückmeldung zu Gesichtsposition, Licht und Bewegung',
        'Verlauf, Trends und Sitzungsvergleich',
        'Persönliche PDF-Berichte',
        'Messverlauf jederzeit löschen',
      ],
      cta: 'Privates Konto erstellen',
      status: 'Kameraprüfung, Pulssignal und Herzfrequenzschätzung als Vorschau verfügbar',
    },
    professional: {
      eyebrow: 'Professionell',
      title: 'Einwilligungsbasierte Abläufe mit Teilnehmenden',
      text: 'Für Coaches, Therapeutinnen und Therapeuten sowie Wellness-Fachleute, die Teilnehmende mit deren ausdrücklicher, widerruflicher Erlaubnis messen.',
      points: [
        'Einladungen an Teilnehmende mit dokumentierter Einwilligung',
        'Zugriff nur auf Teilnehmende, die Sie autorisiert haben',
        'Sitzungsvergleich, druckbare Berichte und CSV-Exporte',
        'Pseudonyme Teilnehmercodes; Kennungen verschlüsselt gespeichert',
      ],
      cta: 'Professionelles Konto erstellen',
      status: 'Teilnehmende, Einwilligungslinks, Vergleiche und Berichte als Vorschau verfügbar',
    },
    research: {
      eyebrow: 'Forschung',
      title: 'Ein transparenter wissenschaftlicher Arbeitsbereich',
      text: 'Untersuchen Sie jede Stufe der Verarbeitung — von rohen Farbkurven bis zum Frequenzspektrum — und vergleichen Sie Algorithmen an derselben Aufnahme.',
      points: [
        'Rohe RGB-Kurven, extrahierte rPPG-Kurve und FFT-Spektrum',
        'POS, CHROM, GREEN und ICA nebeneinander',
        'Konfigurierbare Parameter mit dokumentierten Grenzen',
        'Visualisierung von Bewegungsartefakten und CSV-Export',
      ],
      cta: 'Forschungskonto erstellen',
      status: 'Forschungsbereich als Vorschau verfügbar · läuft in Ihrem Browser',
    },
    enterprise: {
      eyebrow: 'Unternehmen',
      title: 'Organisationsweit, Datenschutz zuerst',
      text: 'Bieten Sie kontaktlose Wellness-Messungen in allen Abteilungen an, während jede Person die Kontrolle über ihre eigenen Daten behält.',
      points: [
        'Verwaltung von Organisation, Abteilungen und Mitgliedern',
        'Anonymisierte Statistiken, nur von zustimmenden Mitgliedern, in Gruppen von mindestens fünf',
        'Lesender API-Zugriff auf diese Statistiken',
        'Datenstandort-Präferenzen pro Organisation',
      ],
      cta: 'Organisation erstellen',
      status: 'Organisationsbereich als Vorschau verfügbar · PDF-Berichte in Entwicklung',
      noteStrong: 'Keine Mitarbeiterüberwachung.',
      noteText:
        'Es gibt keine individuelle Leistungsbewertung, und Einzelergebnisse werden nie einem Arbeitgeber gezeigt. Jedes Mitglied entscheidet selbst, ob seine Ergebnisse in die anonymisierten Gruppenstatistiken einfließen.',
    },
  },
  pricing: {
    eyebrow: 'Preise',
    title: 'Kostenlos starten. Wachsen, wenn nötig.',
    description:
      'Jedes Konto startet mit dem Free-Tarif. Kostenpflichtige Tarife werden mit Richtpreisen angezeigt und sind buchbar, sobald ihre Funktionen veröffentlicht sind.',
    interval: 'Abrechnungszeitraum',
    monthly: 'Monatlich',
    yearly: 'Jährlich',
    perSeat: '/ Platz',
    perMonth: '/ Monat',
    perYear: '/ Jahr',
    custom: 'Individuell',
    monthsFree: { one: '{count} Monat gratis', other: '{count} Monate gratis' },
    loading: 'Tarife werden geladen…',
    loadError: 'Tarife konnten nicht geladen werden',
    retry: 'Erneut versuchen',
    availableNow: 'Jetzt verfügbar',
    offline: 'Online-Zahlungen sind noch nicht aktiviert.',
    taxes: 'Preise in USD, zuzüglich anfallender Steuern.',
    footerOnline: 'Zahlungen werden von unserem Zahlungsdienstleister abgewickelt; jederzeit kündbar.',
    footerOffline: 'Online-Zahlungen sind noch nicht aktiviert; Organisationen können bei uns einen Vertragstarif anfragen.',
    cta: {
      free: 'Kostenlose Analyse starten',
      pro: 'Pro-Konto erstellen',
      proNote: 'Wählen Sie dann Professional unter Einstellungen › Abonnement.',
      proOffline: 'Startet mit Free. Online-Zahlungen sind noch nicht aktiviert.',
      team: 'Organisation erstellen',
      teamNote: 'Wählen Sie dann die Plätze im Tab „Tarif“ der Organisation.',
      teamOffline: 'Startet mit Free (10 Mitglieder). Online-Zahlungen sind noch nicht aktiviert.',
      enterprise: 'Vertrieb kontaktieren',
      get: '{plan} wählen',
      getNote: 'Melden Sie sich an oder erstellen Sie ein kostenloses Konto und wählen Sie dann den Tarif.',
      startOnFree: 'Mit Free starten',
    },
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Fragen, klar beantwortet',
    items: [
      {
        q: 'Ist BioVascular Pulse AI ein Medizinprodukt?',
        a: 'Nein. BioVascular Pulse AI ist eine Plattform für Wellness und Forschung. Sie ist kein Medizinprodukt, stellt keine Diagnosen und ersetzt keine professionelle medizinische Beurteilung. Bei gesundheitlichen Bedenken wenden Sie sich an qualifiziertes medizinisches Fachpersonal.',
      },
      {
        q: 'Wie genau ist die kamerabasierte Pulsmessung?',
        a: 'Veröffentlichte Studien zeigen, dass rPPG unter kontrollierten Bedingungen — gutes, gleichmäßiges Licht und wenig Bewegung — eng mit Kontaktsensoren übereinstimmen kann. Die Genauigkeit sinkt bei Bewegung, schwachem oder flackerndem Licht und niedriger Bildrate. Deshalb hat jedes Ergebnis eine Qualitätsklasse und einen Konfidenzwert, und die Plattform meldet „nicht verfügbar“, statt zu raten, wenn das Signal nicht ausreicht.',
      },
      {
        q: 'Wird mein Video in die Cloud hochgeladen?',
        a: 'Nein. Standardmäßig werden Videobilder in Ihrem Browser verarbeitet und nie hochgeladen oder gespeichert. Nur abgeleitete Werte — etwa eine geschätzte Pulsfrequenz und Qualitätswerte — können in Ihrem Konto gespeichert werden, und nur nach Ihrer ausdrücklichen Einwilligung.',
      },
      {
        q: 'Was ist der Unterschied zwischen PRV und HRV?',
        a: 'Die Herzratenvariabilität (HRV) wird aus der elektrischen Aktivität des Herzens (EKG) gemessen. Die Pulsratenvariabilität (PRV) wird aus dem Zeitverlauf der Pulswellen abgeleitet — hier aus dem Video. Beide hängen zusammen, sind aber nicht gleichwertig; kamerabasierte Werte sind daher immer als PRV und experimentell gekennzeichnet.',
      },
      {
        q: 'Funktioniert es bei jedem Hautton?',
        a: 'Kamerabasierte Verfahren können bei dunkleren Hauttönen ein schwächeres Signal liefern, weil Melanin mehr von dem Licht absorbiert, das die Pulsinformation trägt — eine in der rPPG-Literatur dokumentierte Einschränkung. Unser Qualitätsmodul meldet, wenn das Signal zu schwach ist, statt eine unzuverlässige Zahl zu erzeugen, und Fairness über Hauttöne hinweg ist Teil unseres Validierungsplans.',
      },
      {
        q: 'Kann mein Arbeitgeber meine Ergebnisse sehen?',
        a: 'Nein. Organisationen sehen nur anonymisierte Gruppenstatistiken, und nur von Mitgliedern, die freiwillig beitragen — jede Zahl umfasst mindestens fünf Personen, und niemand kann sehen, wer teilnimmt. BioVascular Pulse AI bietet weder Mitarbeiterüberwachung noch individuelle Leistungsbewertung.',
      },
      {
        q: 'Was brauche ich für eine Messung?',
        a: 'Einen Computer, ein Tablet oder ein Smartphone mit Webcam, einen aktuellen Browser und einen gut beleuchteten Ort, an dem Sie etwa eine Minute still sitzen können. Zusätzliche Hardware ist nicht nötig.',
      },
      {
        q: 'Wie lösche ich meine Daten?',
        a: 'In Ihren Kontoeinstellungen können Sie Ihren gesamten Messverlauf löschen oder Ihr Konto dauerhaft löschen, wodurch Ihre personenbezogenen Daten entfernt werden. Sicherheits-Auditprotokolle werden ohne Bezug zu Ihrer Identität aufbewahrt.',
      },
    ],
  },
  contact: {
    eyebrow: 'Kontakt',
    title: 'Sprechen Sie mit dem Team',
    description:
      'Fragen zur Technologie, zu Forschungskooperationen, Unternehmenseinsätzen oder Ihren Daten — wir lesen jede Nachricht.',
    reply: 'Wir antworten per E-Mail, in der Regel innerhalb von zwei Werktagen.',
    privacyNote: 'Ihre Nachricht wird nur zur Beantwortung verwendet. Siehe unsere <link>Datenschutzerklärung</link>.',
    dataRequests: 'Für Datenschutzanfragen wählen Sie „Datenschutz & Datenanfrage“.',
    topics: {
      GENERAL: 'Allgemeine Frage',
      SALES: 'Unternehmen & Vertrieb',
      RESEARCH: 'Forschungskooperation',
      SUPPORT: 'Konto-Support',
      PRIVACY: 'Datenschutz & Datenanfrage',
    },
    errors: {
      name: 'Geben Sie Ihren Namen ein.',
      email: 'Geben Sie eine gültige E-Mail-Adresse ein.',
      message: 'Bitte schreiben Sie mindestens 10 Zeichen.',
      consent: 'Bitte willigen Sie ein, damit wir Ihre Nachricht bearbeiten können.',
    },
    sentTitle: 'Nachricht gesendet',
    sentText: 'Vielen Dank — wir haben Ihre Nachricht erhalten und antworten per E-Mail.',
    name: 'Name',
    email: 'E-Mail',
    organization: 'Organisation (optional)',
    topic: 'Thema',
    message: 'Nachricht',
    consent:
      'Ich bin damit einverstanden, dass BioVascular Pulse AI meine Nachricht und Kontaktdaten speichert und verwendet, um meine Anfrage zu beantworten.',
    send: 'Nachricht senden',
  },
}
