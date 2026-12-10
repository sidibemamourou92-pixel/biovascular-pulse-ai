import type { Localized } from '@/i18n/core'

import type { ResearchMessages } from './en'

export const fr: Localized<ResearchMessages> = {
  page: {
    title: 'Espace recherche',
    preview: 'Aperçu',
    subtitle: 'Inspectez chaque étape du traitement et comparez les algorithmes sur le même enregistrement, avec des paramètres ajustables.',
    infoTitle: 'Exécuté dans votre navigateur',
    infoText:
      'Les enregistrements sont analysés sur cet appareil ; rien n’est envoyé ni conservé. Les résultats obtenus avec des paramètres non par défaut servent uniquement à l’exploration et ne sont utilisés nulle part ailleurs dans le produit.',
    workspace: 'espace recherche',
    analysing: 'Analyse en cours…',
    failed: 'L’analyse a échoué.',
    detailsFor: 'Détails pour',
  },
  recording: {
    title: 'Enregistrement',
    description: 'Le dernier enregistrement de l’analyse en direct dans cet onglet, ou un fichier d’échantillons de couleur exporté auparavant.',
    useLast: 'Utiliser le dernier enregistrement',
    import: 'Importer des échantillons de couleur (CSV)',
    none: 'Aucun enregistrement dans cet onglet : enregistrez-en un dans l’analyse en direct, ou importez un fichier.',
    liveName: 'Enregistrement en direct du {date}',
    samples: { one: '{count} échantillon', other: '{count} échantillons' },
    camera: 'caméra {fps} i/s',
    cameraUnknown: 'fréquence d’images de la caméra inconnue',
  },
  file: {
    'not-samples': 'Ce n’est pas un fichier d’échantillons de couleur. Utilisez « Échantillons de couleur bruts (CSV) » exporté depuis l’analyse en direct.',
    empty: 'Le fichier ne contient aucun échantillon.',
    'too-long': 'Le fichier est trop long (plus d’une heure d’échantillons).',
    'bad-row': 'La ligne {line} n’est pas une ligne d’échantillon valide.',
    order: 'Les horodatages doivent être croissants (ligne {line}).',
    'too-large': 'Le fichier dépasse 20 Mo.',
    unreadable: 'Le fichier n’a pas pu être lu.',
  },
  params: {
    title: 'Paramètres',
    description: 'Les valeurs par défaut sont les réglages validés de l’analyse en direct.',
    defaults: 'Par défaut',
    exploratory: 'Exploratoire',
    apply: 'Appliquer',
    reset: 'Rétablir les valeurs par défaut',
    labels: {
      bandLowHz: 'Bande passante à partir de (Hz)',
      bandHighHz: 'Bande passante jusqu’à (Hz)',
      filterOrder: 'Ordre du filtre',
      windowS: 'Fenêtre de fréquence cardiaque (s)',
      minWindowSnrDb: 'SNR minimal par fenêtre (dB)',
      maxTimingNoiseMs: 'Limite du bruit temporel PRV (ms)',
      minDepthToNoise: 'Amplitude respiratoire ÷ bruit (×)',
    },
    range: '{label} doit être compris entre {lo} et {hi}.',
    integer: 'L’ordre du filtre doit être un nombre entier.',
    band: 'La bande passante doit commencer avant sa fin.',
  },
  comparison: {
    title: 'Comparaison des algorithmes',
    description:
      'Les quatre méthodes sur les mêmes échantillons, avec les paramètres ci-dessous. Les mesures expérimentales sont signalées comme telles dans l’analyse en direct.',
    caption: 'Résultats par algorithme',
    algorithm: 'Algorithme',
    heartRate: 'Fréquence cardiaque',
    confidence: 'Confiance',
    windows: 'Fenêtres',
    breathing: 'Respiration',
    notComputed: 'Non calculé',
    noValue: 'Aucune valeur · {reason}',
  },
  traces: {
    title: 'Traces de couleur de la peau',
    description:
      'Couleur moyenne des zones de peau par image après rééchantillonnage uniforme, en % d’écart à la moyenne. Affichage allégé ; le CSV contient tous les échantillons.',
    red: 'Rouge',
    green: 'Vert',
    blue: 'Bleu',
    label: 'Canal {channel}, variation en %',
  },
  waves: {
    title: 'Ondes de pouls',
    description: 'Sortie filtrée et centrée-réduite de chaque algorithme ; les zones ambrées signalent de possibles artefacts de mouvement.',
    unavailable: 'Indisponible : {message}',
    flat: 'Signal plat : aucune variation.',
    label: 'Onde de pouls {id}',
  },
  spectra: {
    title: 'Spectres de puissance',
    description:
      'Périodogramme (fenêtre de Hann) de chaque onde complète dans la bande passante, normalisé sur son pic le plus élevé. La ligne pointillée marque l’estimation de fréquence cardiaque, lorsqu’il y en a une.',
    label: 'Spectre de puissance {id}',
    power: 'puissance relative',
    none: 'Pas de spectre (aucun signal exploitable).',
  },
  exports: {
    title: 'Exports',
    description: 'Générés dans ce navigateur. Moteur {engine}.',
    signals: 'Signaux (CSV)',
    windows: 'Fenêtres de fréquence cardiaque {algorithm} (CSV)',
    beats: 'Battements {algorithm} (CSV)',
    parameters: 'Paramètres (JSON)',
  },
}
