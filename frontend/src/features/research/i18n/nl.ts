import type { Localized } from '@/i18n/core'

import type { ResearchMessages } from './en'

export const nl: Localized<ResearchMessages> = {
  page: {
    title: 'Onderzoeksomgeving',
    preview: 'Preview',
    subtitle: 'Bekijk elke stap van de verwerking en vergelijk algoritmen op dezelfde opname, met instelbare parameters.',
    infoTitle: 'Draait in je browser',
    infoText:
      'Opnamen worden op dit apparaat geanalyseerd; er wordt niets geüpload of opgeslagen. Resultaten met afwijkende parameters zijn alleen voor verkenning en worden nergens anders in het product gebruikt.',
    workspace: 'onderzoeksomgeving',
    analysing: 'Analyseren…',
    failed: 'De analyse is mislukt.',
    detailsFor: 'Details voor',
  },
  recording: {
    title: 'Opname',
    description: 'De laatste opname uit de live-analyse in dit tabblad, of een eerder geëxporteerd bestand met kleurmonsters.',
    useLast: 'Laatste opname gebruiken',
    import: 'Kleurmonsters importeren (CSV)',
    none: 'Nog geen opname in dit tabblad: neem er een op in de live-analyse of importeer een bestand.',
    liveName: 'Live-opname van {date}',
    samples: { one: '{count} monster', other: '{count} monsters' },
    camera: 'camera {fps} bps',
    cameraUnknown: 'beeldsnelheid van de camera onbekend',
  },
  file: {
    'not-samples': 'Dit is geen bestand met kleurmonsters. Gebruik „Ruwe kleurmonsters (CSV)” uit de live-analyse.',
    empty: 'Het bestand bevat geen monsters.',
    'too-long': 'Het bestand is te lang (meer dan een uur aan monsters).',
    'bad-row': 'Regel {line} is geen geldige monsterregel.',
    order: 'Tijdstempels moeten oplopen (regel {line}).',
    'too-large': 'Het bestand is groter dan 20 MB.',
    unreadable: 'Het bestand kon niet worden gelezen.',
  },
  params: {
    title: 'Parameters',
    description: 'De standaardwaarden zijn de gevalideerde instellingen van de live-analyse.',
    defaults: 'Standaard',
    exploratory: 'Verkennend',
    apply: 'Toepassen',
    reset: 'Standaardwaarden herstellen',
    labels: {
      bandLowHz: 'Doorlaatband vanaf (Hz)',
      bandHighHz: 'Doorlaatband tot (Hz)',
      filterOrder: 'Filterorde',
      windowS: 'Hartslagvenster (s)',
      minWindowSnrDb: 'Minimale SNR per venster (dB)',
      maxTimingNoiseMs: 'Grens timingruis PRV (ms)',
      minDepthToNoise: 'Ademamplitude ÷ ruis (×)',
    },
    range: '{label} moet tussen {lo} en {hi} liggen.',
    integer: 'De filterorde moet een geheel getal zijn.',
    band: 'De doorlaatband moet onder het einde ervan beginnen.',
  },
  comparison: {
    title: 'Vergelijking van algoritmen',
    description:
      'Alle vier methoden op dezelfde monsters, met de parameters hieronder. Experimentele metingen zijn in de live-analyse als zodanig gemarkeerd.',
    caption: 'Resultaten per algoritme',
    algorithm: 'Algoritme',
    heartRate: 'Hartslag',
    confidence: 'Betrouwbaarheid',
    windows: 'Vensters',
    breathing: 'Ademhaling',
    notComputed: 'Niet berekend',
    noValue: 'Geen waarde · {reason}',
  },
  traces: {
    title: 'Huidskleursporen',
    description:
      'Gemiddelde kleur van de huidgebieden per beeld na gelijkmatige herbemonstering, als %-afwijking van het gemiddelde. Weergave uitgedund; de CSV bevat elk monster.',
    red: 'Rood',
    green: 'Groen',
    blue: 'Blauw',
    label: 'Kanaal {channel}, verandering in %',
  },
  waves: {
    title: 'Polsgolven',
    description: 'Bandgefilterde, z-gestandaardiseerde uitvoer van elk algoritme; amberkleurige arcering markeert mogelijke bewegingsartefacten.',
    unavailable: 'Niet beschikbaar: {message}',
    flat: 'Vlak signaal: geen variatie.',
    label: 'Polsgolf {id}',
  },
  spectra: {
    title: 'Vermogensspectra',
    description:
      'Periodogram met Hann-venster van elke volledige golf binnen de doorlaatband, genormaliseerd op de hoogste piek. De stippellijn markeert de hartslagschatting, als die er is.',
    label: 'Vermogensspectrum {id}',
    power: 'relatief vermogen',
    none: 'Geen spectrum (geen bruikbaar signaal).',
  },
  exports: {
    title: 'Exports',
    description: 'Gemaakt in deze browser. Engine {engine}.',
    signals: 'Signalen (CSV)',
    windows: 'Hartslagvensters {algorithm} (CSV)',
    beats: 'Slagen {algorithm} (CSV)',
    parameters: 'Parameters (JSON)',
  },
}
