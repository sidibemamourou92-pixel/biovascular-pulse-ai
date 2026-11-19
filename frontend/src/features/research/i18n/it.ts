import type { Localized } from '@/i18n/core'

import type { ResearchMessages } from './en'

export const it: Localized<ResearchMessages> = {
  page: {
    title: 'Area di ricerca',
    preview: 'Anteprima',
    subtitle: 'Esamina ogni fase dell’elaborazione e confronta gli algoritmi sulla stessa registrazione, con parametri regolabili.',
    infoTitle: 'Eseguito nel tuo browser',
    infoText:
      'Le registrazioni vengono analizzate su questo dispositivo; nulla viene caricato o conservato. I risultati ottenuti con parametri non predefiniti servono solo all’esplorazione e non vengono usati in nessun’altra parte del prodotto.',
    workspace: 'area di ricerca',
    analysing: 'Analisi in corso…',
    failed: 'L’analisi non è riuscita.',
    detailsFor: 'Dettagli per',
  },
  recording: {
    title: 'Registrazione',
    description: 'L’ultima registrazione dell’analisi dal vivo in questa scheda, o un file di campioni di colore esportato in precedenza.',
    useLast: 'Usa l’ultima registrazione',
    import: 'Importa campioni di colore (CSV)',
    none: 'Ancora nessuna registrazione in questa scheda: registrane una nell’analisi dal vivo o importa un file.',
    liveName: 'Registrazione dal vivo del {date}',
    samples: { one: '{count} campione', other: '{count} campioni' },
    camera: 'fotocamera {fps} fps',
    cameraUnknown: 'frequenza dei fotogrammi della fotocamera sconosciuta',
  },
  file: {
    'not-samples': 'Questo non è un file di campioni di colore. Usa «Campioni di colore grezzi (CSV)» esportato dall’analisi dal vivo.',
    empty: 'Il file non contiene campioni.',
    'too-long': 'Il file è troppo lungo (più di un’ora di campioni).',
    'bad-row': 'La riga {line} non è una riga di campione valida.',
    order: 'I timestamp devono essere crescenti (riga {line}).',
    'too-large': 'Il file supera i 20 MB.',
    unreadable: 'Impossibile leggere il file.',
  },
  params: {
    title: 'Parametri',
    description: 'I valori predefiniti sono le impostazioni convalidate dell’analisi dal vivo.',
    defaults: 'Predefiniti',
    exploratory: 'Esplorativo',
    apply: 'Applica',
    reset: 'Ripristina predefiniti',
    labels: {
      bandLowHz: 'Banda passante da (Hz)',
      bandHighHz: 'Banda passante fino a (Hz)',
      filterOrder: 'Ordine del filtro',
      windowS: 'Finestra di frequenza cardiaca (s)',
      minWindowSnrDb: 'SNR minimo per finestra (dB)',
      maxTimingNoiseMs: 'Limite del rumore temporale PRV (ms)',
      minDepthToNoise: 'Ampiezza respiratoria ÷ rumore (×)',
    },
    range: '{label} deve essere compreso tra {lo} e {hi}.',
    integer: 'L’ordine del filtro deve essere un numero intero.',
    band: 'La banda passante deve iniziare prima della sua fine.',
  },
  comparison: {
    title: 'Confronto degli algoritmi',
    description:
      'I quattro metodi sugli stessi campioni, con i parametri qui sotto. Le misure sperimentali sono indicate come tali nell’analisi dal vivo.',
    caption: 'Risultati per algoritmo',
    algorithm: 'Algoritmo',
    heartRate: 'Frequenza cardiaca',
    confidence: 'Affidabilità',
    windows: 'Finestre',
    breathing: 'Respirazione',
    notComputed: 'Non calcolato',
    noValue: 'Nessun valore · {reason}',
  },
  traces: {
    title: 'Tracce del colore della pelle',
    description:
      'Colore medio delle aree di pelle per fotogramma dopo ricampionamento uniforme, come variazione % rispetto alla media. Visualizzazione alleggerita; il CSV contiene tutti i campioni.',
    red: 'Rosso',
    green: 'Verde',
    blue: 'Blu',
    label: 'Canale {channel}, variazione %',
  },
  waves: {
    title: 'Onde del polso',
    description: 'Uscita filtrata e standardizzata (z) di ogni algoritmo; l’ombreggiatura ambra indica possibili artefatti da movimento.',
    unavailable: 'Non disponibile: {message}',
    flat: 'Segnale piatto: nessuna variazione.',
    label: 'Onda del polso {id}',
  },
  spectra: {
    title: 'Spettri di potenza',
    description:
      'Periodogramma con finestra di Hann di ogni onda completa nella banda passante, normalizzato sul picco più alto. La linea tratteggiata indica la stima della frequenza cardiaca, quando presente.',
    label: 'Spettro di potenza {id}',
    power: 'potenza relativa',
    none: 'Nessuno spettro (nessun segnale utilizzabile).',
  },
  exports: {
    title: 'Esportazioni',
    description: 'Generate in questo browser. Motore {engine}.',
    signals: 'Segnali (CSV)',
    windows: 'Finestre di frequenza cardiaca {algorithm} (CSV)',
    beats: 'Battiti {algorithm} (CSV)',
    parameters: 'Parametri (JSON)',
  },
}
