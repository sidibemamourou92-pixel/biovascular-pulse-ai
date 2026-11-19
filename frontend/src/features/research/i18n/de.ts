import type { Localized } from '@/i18n/core'

import type { ResearchMessages } from './en'

export const de: Localized<ResearchMessages> = {
  page: {
    title: 'Forschungsbereich',
    preview: 'Vorschau',
    subtitle: 'Untersuchen Sie jede Stufe der Verarbeitung und vergleichen Sie Algorithmen an derselben Aufnahme mit einstellbaren Parametern.',
    infoTitle: 'Läuft in Ihrem Browser',
    infoText:
      'Aufnahmen werden auf diesem Gerät analysiert; nichts wird hochgeladen oder gespeichert. Ergebnisse mit nicht standardmäßigen Parametern dienen nur der Erkundung und werden nirgendwo sonst im Produkt verwendet.',
    workspace: 'Forschungsbereich',
    analysing: 'Wird analysiert…',
    failed: 'Die Analyse ist fehlgeschlagen.',
    detailsFor: 'Details für',
  },
  recording: {
    title: 'Aufnahme',
    description: 'Die letzte Aufnahme der Live-Analyse in diesem Tab oder eine zuvor exportierte Farbproben-Datei.',
    useLast: 'Letzte Aufnahme verwenden',
    import: 'Farbproben importieren (CSV)',
    none: 'Noch keine Aufnahme in diesem Tab: Nehmen Sie eine in der Live-Analyse auf oder importieren Sie eine Datei.',
    liveName: 'Live-Aufnahme vom {date}',
    samples: { one: '{count} Probe', other: '{count} Proben' },
    camera: 'Kamera {fps} B/s',
    cameraUnknown: 'Bildrate der Kamera unbekannt',
  },
  file: {
    'not-samples': 'Dies ist keine Farbproben-Datei. Verwenden Sie „Rohe Farbproben (CSV)“ aus der Live-Analyse.',
    empty: 'Die Datei enthält keine Proben.',
    'too-long': 'Die Datei ist zu lang (mehr als eine Stunde an Proben).',
    'bad-row': 'Zeile {line} ist keine gültige Probenzeile.',
    order: 'Zeitstempel müssen aufsteigend sein (Zeile {line}).',
    'too-large': 'Die Datei ist größer als 20 MB.',
    unreadable: 'Die Datei konnte nicht gelesen werden.',
  },
  params: {
    title: 'Parameter',
    description: 'Die Standardwerte sind die validierten Einstellungen der Live-Analyse.',
    defaults: 'Standard',
    exploratory: 'Explorativ',
    apply: 'Anwenden',
    reset: 'Auf Standard zurücksetzen',
    labels: {
      bandLowHz: 'Durchlassbereich ab (Hz)',
      bandHighHz: 'Durchlassbereich bis (Hz)',
      filterOrder: 'Filterordnung',
      windowS: 'Herzfrequenz-Fenster (s)',
      minWindowSnrDb: 'Minimales SNR pro Fenster (dB)',
      maxTimingNoiseMs: 'PRV-Zeitrauschgrenze (ms)',
      minDepthToNoise: 'Atemamplitude ÷ Rauschen (×)',
    },
    range: '{label} muss zwischen {lo} und {hi} liegen.',
    integer: 'Die Filterordnung muss eine ganze Zahl sein.',
    band: 'Der Durchlassbereich muss unterhalb seines Endes beginnen.',
  },
  comparison: {
    title: 'Algorithmenvergleich',
    description:
      'Alle vier Methoden auf denselben Proben, mit den Parametern unten. Experimentelle Messwerte sind in der Live-Analyse als solche gekennzeichnet.',
    caption: 'Ergebnisse pro Algorithmus',
    algorithm: 'Algorithmus',
    heartRate: 'Herzfrequenz',
    confidence: 'Konfidenz',
    windows: 'Fenster',
    breathing: 'Atmung',
    notComputed: 'Nicht berechnet',
    noValue: 'Kein Wert · {reason}',
  },
  traces: {
    title: 'Hautfarbverläufe',
    description:
      'Mittlere Farbe der Hautbereiche pro Bild nach gleichmäßiger Neuabtastung, als %-Abweichung vom Mittelwert. Anzeige ausgedünnt; die CSV enthält jede Probe.',
    red: 'Rot',
    green: 'Grün',
    blue: 'Blau',
    label: 'Kanal {channel}, Änderung in %',
  },
  waves: {
    title: 'Pulswellen',
    description: 'Bandpassgefilterte, z-standardisierte Ausgabe jedes Algorithmus; bernsteinfarbene Bereiche markieren mögliche Bewegungsartefakte.',
    unavailable: 'Nicht verfügbar: {message}',
    flat: 'Flaches Signal: keine Variation.',
    label: 'Pulswelle {id}',
  },
  spectra: {
    title: 'Leistungsspektren',
    description:
      'Periodogramm mit Hann-Fenster jeder gesamten Welle im Durchlassbereich, normiert auf ihren höchsten Peak. Die gestrichelte Linie markiert die Herzfrequenzschätzung, sofern vorhanden.',
    label: 'Leistungsspektrum {id}',
    power: 'relative Leistung',
    none: 'Kein Spektrum (kein verwertbares Signal).',
  },
  exports: {
    title: 'Exporte',
    description: 'In diesem Browser erzeugt. Engine {engine}.',
    signals: 'Signale (CSV)',
    windows: 'Herzfrequenz-Fenster {algorithm} (CSV)',
    beats: 'Schläge {algorithm} (CSV)',
    parameters: 'Parameter (JSON)',
  },
}
