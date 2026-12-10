import type { LegalMessages } from './en'

export const de: LegalMessages = {
  eyebrow: 'Rechtliches',
  updated: 'Zuletzt aktualisiert: {date}',
  draftTitle: 'Entwurf',
  draftText:
    'Dieser Text beschreibt die aktuelle Funktionsweise der Plattform und wird vor dem kommerziellen Start noch rechtlich geprüft.',
  translationNote: 'Übersetzung zur Orientierung. Bei Abweichungen ist die englische Fassung maßgeblich.',
  questions: 'Fragen? <link>Kontaktieren Sie uns</link>.',
  documents: {
    privacy: {
      title: 'Datenschutzerklärung',
      sections: [
        {
          heading: 'Unser Ansatz',
          body: 'BioVascular Pulse AI ist auf Datenminimierung ausgelegt. Wir erheben nur, was für den Betrieb Ihres Kontos und – mit Ihrer Einwilligung – für die Speicherung abgeleiteter physiologischer Messwerte nötig ist.',
        },
        {
          heading: 'Was wir standardmäßig nie erheben',
          body: 'Rohes Webcam-Video. Im Standard-Verarbeitungsmodus werden Videobilder in Ihrem Browser analysiert und nie hochgeladen oder gespeichert.',
        },
        {
          heading: 'Was wir speichern',
          items: [
            'Kontodaten: E-Mail-Adresse, Name, Rolle, Sprach- und Zeitzoneneinstellungen.',
            'Zugangsdaten: Ihr Passwort, ausschließlich als gesalzener Argon2id-Hash gespeichert.',
            'Sitzungsdaten: für jedes angemeldete Gerät ein gehashtes Sitzungstoken, eine Browserbeschreibung und eine gekürzte (anonymisierte) IP-Adresse.',
            'Abgeleitete Messwerte — nur nach Ihrer Einwilligung: Werte wie geschätzte Pulsfrequenz, Signalqualitätswerte, Algorithmus und Zeitstempel.',
            'Einwilligungsnachweise: wozu Sie eingewilligt haben, welche Version der Richtlinie und wann.',
            'Sicherheits-Auditereignisse (Anmeldungen, Passwortänderungen, Löschungen) mit gekürzten IP-Adressen.',
            'Nachrichten, die Sie uns über das Kontaktformular senden.',
          ],
        },
        {
          heading: 'Rechtsgrundlagen (DSGVO)',
          body: 'Vertragserfüllung für den Betrieb Ihres Kontos; ausdrückliche Einwilligung (Art. 9 Abs. 2 lit. a) für die Verarbeitung physiologischer Daten; berechtigtes Interesse für die Sicherheitsprotokollierung. Sie können Ihre Einwilligung jederzeit widerrufen, ohne dass die Rechtmäßigkeit der bisherigen Verarbeitung berührt wird.',
        },
        {
          heading: 'Ihre Rechte',
          body: 'Sie können Ihr Profil einsehen und berichtigen, Ihren Messverlauf löschen und Ihr Konto in den Einstellungen dauerhaft löschen. Eine Kopie Ihrer Daten, eine Einschränkung oder einen Widerspruch können Sie über das Thema „Datenschutz & Datenanfrage“ beantragen. Sie haben das Recht, sich bei Ihrer Aufsichtsbehörde zu beschweren.',
        },
        {
          heading: 'Sicherheit',
          body: 'Daten werden bei der Übertragung verschlüsselt (TLS). Sensible Freitext-Kennungen werden zusätzlich auf Anwendungsebene verschlüsselt. Der Zugriff ist rollenbasiert eingeschränkt, und Organisationsdaten sind je Mandant getrennt.',
        },
        {
          heading: 'Aufbewahrung',
          body: 'Kontodaten werden aufbewahrt, solange Ihr Konto besteht. Das Löschen Ihres Kontos entfernt Ihre personenbezogenen Daten; Sicherheits-Auditereignisse werden ohne Bezug zu Ihrer Identität aufbewahrt.',
        },
      ],
    },
    terms: {
      title: 'Nutzungsbedingungen',
      sections: [
        {
          heading: 'Der Dienst',
          body: 'BioVascular Pulse AI stellt Software zur kontaktlosen Analyse physiologischer Signale für Wellness- und Forschungszwecke bereit. Funktionen werden schrittweise veröffentlicht; als „in Entwicklung“ oder „experimentell“ gekennzeichnete Funktionen können sich ändern oder entfallen.',
        },
        {
          heading: 'Keine medizinische Beratung',
          body: '{disclaimer} Nutzen Sie den Dienst nicht für medizinische Entscheidungen oder in Notfällen.',
        },
        {
          heading: 'Ihr Konto',
          body: 'Sie sind dafür verantwortlich, Ihre Zugangsdaten vertraulich zu halten und korrekte Angaben zu machen. Professionelle und Unternehmensnutzer müssen von allen Teilnehmenden, die sie messen, eine wirksame Einwilligung einholen.',
        },
        {
          heading: 'Zulässige Nutzung',
          body: 'Sie dürfen den Dienst nicht nutzen, um Personen ohne deren Wissen oder Einwilligung zu überwachen, die Leistung einzelner Beschäftigter zu bewerten oder auf Daten anderer Nutzer oder Organisationen zuzugreifen.',
        },
        {
          heading: 'Tarife und Abrechnung',
          body: 'Jedes Konto startet mit dem Free-Tarif. Kostenpflichtige Tarife und ihre Preise sind bis zum Start der Abrechnung unverbindlich; ohne ausdrückliches Abonnement entstehen Ihnen keine Kosten.',
        },
        {
          heading: 'Kündigung',
          body: 'Sie können Ihr Konto jederzeit in den Einstellungen löschen. Wir können Konten sperren, die gegen diese Bedingungen verstoßen.',
        },
      ],
    },
    disclaimer: {
      title: 'Medizinischer Hinweis',
      sections: [
        { heading: 'Zweck', body: '{disclaimer}' },
        {
          heading: 'Grenzen der Messung',
          body: 'Kamerabasierte (rPPG-)Messungen werden durch Bewegung, Beleuchtung, Kameraqualität, Bildrate, Make-up und Hautpigmentierung beeinflusst. Ergebnisse können ungenau sein, selbst wenn die Signalqualitätsindikatoren günstig sind.',
        },
        {
          heading: 'PRV ist nicht HRV',
          body: 'Die aus Video abgeleitete Pulsratenvariabilität entspricht nicht der aus einem Elektrokardiogramm (EKG) abgeleiteten Herzratenvariabilität und wird als experimentelles Ergebnis dargestellt.',
        },
        {
          heading: 'Stressbezogene Indikatoren',
          body: 'Eine Webcam kann psychischen Stress nicht diagnostizieren. Künftig angebotene stressbezogene Indikatoren werden als experimentell gekennzeichnet und mit ihren Grenzen beschrieben.',
        },
        {
          heading: 'Ärztlichen Rat einholen',
          body: 'Bei Symptomen oder gesundheitlichen Bedenken wenden Sie sich an qualifiziertes medizinisches Fachpersonal. Im Notfall rufen Sie den örtlichen Rettungsdienst.',
        },
      ],
    },
  },
}
