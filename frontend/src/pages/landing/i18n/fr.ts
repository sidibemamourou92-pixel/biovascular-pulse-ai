import type { Localized } from '@/i18n/core'

import type { LandingMessages } from './en'

export const fr: Localized<LandingMessages> = {
  hero: {
    badge: 'Photopléthysmographie à distance · Bien-être et recherche',
    title: 'Comprenez vos signaux physiologiques.',
    titleAccent: 'Sans contact physique.',
    lead: 'BioVascular Pulse AI transforme la vidéo d’une webcam ordinaire en une analyse pertinente des signaux physiologiques grâce à la photopléthysmographie à distance (rPPG).',
    cta: 'Commencer l’analyse gratuite',
    explore: 'Découvrir la technologie',
    trust: {
      browser: 'Vidéo traitée par défaut dans votre navigateur',
      noFootage: 'Les images brutes ne sont jamais enregistrées',
      quality: 'Chaque résultat est accompagné d’un score de qualité',
    },
  },
  visual: {
    concept: 'Principe d’extraction du signal',
    illustration: 'Illustration',
    svgTitle: 'Illustration d’un visage dans un cadre de positionnement, avec les zones de peau du front et des joues mises en évidence',
    forehead: 'zone du front',
    cheek: 'zone de la joue',
    waveform: 'Onde rPPG stylisée',
    noData: 'aucune donnée réelle',
    caption: 'Visualisation illustrative uniquement — ce n’est pas une mesure réelle.',
  },
  closing: {
    title: 'L’intelligence physiologique sans contact, <em>conçue avec soin</em>.',
    text: 'Créez un compte gratuit dès aujourd’hui. Vous serez prêt pour l’analyse par webcam dès son lancement — avec vos paramètres de confidentialité déjà en place.',
    cta: 'Commencer l’analyse gratuite',
  },
  availability: {
    available: 'Disponible',
    preview: 'Aperçu',
    experimental: 'Aperçu expérimental',
    inDevelopment: 'En développement',
  },
  product: {
    eyebrow: 'Produit',
    title: 'Une webcam. Un signal mesurable. Des limites assumées.',
    description:
      'BioVascular Pulse AI analyse les infimes variations de couleur de la peau du visage provoquées par chaque battement cardiaque, et ne rapporte que ce que le signal permet d’affirmer — jamais davantage.',
    pillars: {
      contactless: {
        title: 'Sans contact par conception',
        text: 'Une simple webcam remplace pinces de doigt et ceintures thoraciques. Restez immobile sous un bon éclairage pendant environ une minute — rien ne touche votre peau.',
      },
      privacy: {
        title: 'Architecture axée sur la confidentialité',
        text: 'Le traitement du signal s’exécute dans votre navigateur. La vidéo brute ne quitte jamais votre appareil, et les valeurs dérivées ne sont enregistrées qu’avec votre consentement explicite.',
      },
      transparent: {
        title: 'Transparence scientifique',
        text: 'Chaque valeur est étiquetée mesurée, estimée ou expérimentale, avec l’algorithme utilisé et un score de confiance. Un signal médiocre ne produit aucun chiffre.',
      },
    },
  },
  how: {
    eyebrow: 'Fonctionnement de la rPPG',
    title: 'Votre pouls est visible — mais pas à l’œil nu',
    description:
      'À chaque battement de cœur, le volume sanguin dans la microcirculation de la peau augmente puis diminue, ce qui modifie la quantité de lumière absorbée. Ces variations sont infimes — bien en deçà de ce que l’on peut voir — mais une caméra les enregistre image après image.',
    step: 'Étape {n}',
    steps: {
      capture: {
        title: 'Capturer',
        text: 'Votre webcam enregistre une vidéo ordinaire à environ 30 images par seconde. Un éclairage stable et homogène et une posture immobile donnent le meilleur signal.',
      },
      locate: {
        title: 'Repérer les zones de peau',
        text: 'Des points de repère du visage identifient la peau bien irriguée — front et joues — tandis que les yeux, les cheveux et l’arrière-plan sont exclus.',
      },
      extract: {
        title: 'Extraire le signal de pouls',
        text: 'Les valeurs moyennes de rouge, de vert et de bleu de ces zones forment des courbes de couleur. Un algorithme rPPG sépare la composante du pouls des mouvements et des variations d’éclairage.',
      },
      assess: {
        title: 'Évaluer, puis rapporter',
        text: 'Un filtrage passe-bande et une analyse spectrale estiment la fréquence du pouls. Un contrôle qualité vérifie les mouvements, l’éclairage et le rapport signal/bruit — et retient les résultats qui échouent.',
      },
    },
  },
  technology: {
    eyebrow: 'Technologie',
    title: 'Des algorithmes validés par les pairs dans un moteur modulaire',
    description:
      'Quatre méthodes rPPG reconnues sont implémentées sous forme de modules indépendants, documentés et testés, pour pouvoir les comparer — et en ajouter de nouvelles — sans réécrire la plateforme.',
    limitation: 'Limite :',
    algorithms: {
      GREEN: {
        text: 'Utilise le canal vert, où l’absorption de l’hémoglobine donne la composante pulsatile la plus forte.',
        limitation: 'Simple et rapide, mais sensible aux mouvements et aux variations d’éclairage.',
      },
      ICA: {
        text: 'Séparation aveugle de sources des courbes RVB en composantes indépendantes ; la plus périodique est retenue.',
        limitation: 'Le choix de la composante peut être ambigu ; nécessite des fenêtres plus longues.',
      },
      CHROM: {
        text: 'Projette les signaux de couleur sur des axes de chrominance qui annulent les reflets spéculaires, selon un modèle de teint standardisé.',
        limitation: 'Suppose un éclairage à balance des blancs correcte.',
      },
      POS: {
        text: 'Projette sur un plan orthogonal au teint de la peau, robuste aux variations d’intensité sans hypothèses fortes.',
        limitation: 'Reste dégradé par les grands mouvements de tête et les très faibles luminosités.',
      },
    },
    architecture: {
      browser: {
        title: 'Traitement dans le navigateur',
        text: 'Mode par défaut. Les images sont traitées localement ; seules les valeurs dérivées peuvent quitter l’appareil, et uniquement avec consentement.',
      },
      server: {
        title: 'Traitement serveur facultatif',
        text: 'Pour les configurations de recherche qui exigent des modèles plus lourds — paramétrable par espace de travail, jamais activé à votre insu.',
      },
      failure: {
        title: 'Échec de mesure explicite',
        text: 'Lorsque le signal est insuffisant, le résultat est « indisponible » avec une raison — aucune valeur n’est jamais inventée.',
      },
    },
    limitsTitle: 'Les limites connues que nous prenons en compte',
    limitsText:
      'Les mesures par caméra sont influencées par les mouvements, un éclairage irrégulier ou scintillant, la fréquence d’images, le maquillage et la pigmentation de la peau — le signal peut être plus faible sur les peaux foncées, une limite documentée dans la littérature rPPG. La variabilité de la fréquence du pouls (PRV) mesurée par caméra n’équivaut pas à la variabilité de la fréquence cardiaque (VFC/HRV) issue d’un ECG. Nous signalons ces facteurs par des scores de qualité et des étiquettes au lieu de les cacher.',
  },
  features: {
    eyebrow: 'Fonctionnalités',
    title: 'Tout ce qu’exige une mesure rigoureuse',
    description:
      'Nous déployons BioVascular Pulse AI par étapes. Chaque fonctionnalité affiche son statut actuel — vous savez toujours ce qui est disponible aujourd’hui.',
    items: {
      heartRate: {
        title: 'Fréquence cardiaque sans contact',
        text: 'Fréquence du pouls à partir de la vidéo du visage, par analyse fréquentielle avec vérification par détection de pics, accompagnée d’un score de confiance — ou d’un échec explicite si le signal n’est pas suffisant.',
      },
      quality: {
        title: 'Évaluation de la qualité du signal',
        text: 'Des contrôles en direct de la position du visage, de l’éclairage, des mouvements et de la fréquence d’images guident chaque session ; chaque résultat indique le rapport signal/bruit, les fenêtres acceptées et la stabilité.',
      },
      prv: {
        title: 'Variabilité de la fréquence du pouls (PRV)',
        text: 'Intervalle moyen, SDNN, RMSSD et pNN50 à partir des battements détectés par la caméra, avec le bruit estimé sur leur chronologie — clairement étiqueté PRV, jamais présenté comme une VFC issue d’un ECG.',
      },
      respiration: {
        title: 'Estimation de la fréquence respiratoire',
        text: 'Fréquence respiratoire déduite de la modulation d’amplitude et d’intervalle du pouls, rapportée uniquement lorsque les deux indicateurs concordent.',
      },
      history: {
        title: 'Historique et tendances',
        text: 'Un tableau de bord avec des périodes allant d’aujourd’hui à 90 jours, ou personnalisées, qui distingue les valeurs mesurées, estimées, expérimentales et indisponibles.',
      },
      privacy: {
        title: 'Confidentialité et contrôle du compte',
        text: 'Connexion sécurisée, gestion des sessions actives et suppression définitive de votre historique de mesures ou de votre compte entier — en quelques clics.',
      },
      reports: {
        title: 'Rapports et exports',
        text: 'Exports CSV des signaux, fenêtres, battements et sessions, et rapports participants imprimables avec statuts des valeurs et limites. Les rapports PDF personnalisés sont en développement.',
      },
      engine: {
        title: 'Moteur multi-algorithmes',
        text: 'GREEN, CHROM, POS et ICA sous forme de modules indépendants et testés, exécutés dans votre navigateur et validés de manière croisée avec un moteur de référence en Python.',
      },
    },
  },
  solutions: {
    eyebrow: 'Solutions',
    title: 'Quatre environnements, un seul modèle de confidentialité',
    description:
      'Les espaces personnel, professionnel, recherche et entreprise partagent le même moteur et la même règle : les données ne sont visibles que par les personnes autorisées par leur propriétaire.',
    personal: {
      eyebrow: 'Personnel',
      title: 'Comprendre vos propres signaux',
      text: 'Faites une courte session par webcam, puis suivez votre pouls et les indicateurs associés au fil des jours et des semaines — chaque valeur étant clairement qualifiée.',
      points: [
        'Session guidée avec retours sur la position du visage, l’éclairage et les mouvements',
        'Historique, tendances et comparaison de sessions',
        'Rapports PDF personnels',
        'Supprimez votre historique de mesures à tout moment',
      ],
      cta: 'Créer un compte personnel',
      status: 'Vérification de la caméra, signal de pouls et estimation de la fréquence cardiaque disponibles en aperçu',
    },
    professional: {
      eyebrow: 'Professionnel',
      title: 'Suivi des participants fondé sur le consentement',
      text: 'Pour les coachs, thérapeutes et praticiens du bien-être qui mesurent des participants avec leur autorisation explicite et révocable.',
      points: [
        'Invitations des participants avec consentement enregistré',
        'Accès limité aux participants qui vous ont autorisé',
        'Comparaison de sessions, rapports imprimables et exports CSV',
        'Codes participants pseudonymes ; identifiants chiffrés au repos',
      ],
      cta: 'Créer un compte professionnel',
      status: 'Participants, liens de consentement, comparaisons et rapports disponibles en aperçu',
    },
    research: {
      eyebrow: 'Recherche',
      title: 'Un espace scientifique transparent',
      text: 'Inspectez chaque étape du traitement — des courbes de couleur brutes au spectre de fréquences — et comparez les algorithmes sur le même enregistrement.',
      points: [
        'Courbes RVB brutes, onde rPPG extraite et spectre FFT',
        'POS, CHROM, GREEN et ICA côte à côte',
        'Paramètres configurables avec limites documentées',
        'Visualisation des artefacts de mouvement et export CSV',
      ],
      cta: 'Créer un compte recherche',
      status: 'Espace recherche disponible en aperçu · s’exécute dans votre navigateur',
    },
    enterprise: {
      eyebrow: 'Entreprise',
      title: 'À l’échelle de l’organisation, confidentialité d’abord',
      text: 'Proposez des mesures de bien-être sans contact dans tous les services, tandis que chaque personne garde le contrôle de ses propres données.',
      points: [
        'Gestion de l’organisation, des services et des membres',
        'Statistiques anonymisées, uniquement issues des membres volontaires, par groupes d’au moins cinq personnes',
        'Accès API en lecture seule à ces statistiques',
        'Préférences de résidence des données par organisation',
      ],
      cta: 'Créer une organisation',
      status: 'Espace organisation disponible en aperçu · rapports PDF en développement',
      noteStrong: 'Aucune surveillance des employés.',
      noteText:
        'Il n’y a aucune notation des performances individuelles, et les résultats individuels ne sont jamais montrés à un employeur. Chaque membre décide si ses résultats comptent dans les statistiques de groupe anonymisées.',
    },
  },
  pricing: {
    eyebrow: 'Tarifs',
    title: 'Commencez gratuitement. Évoluez selon vos besoins.',
    description:
      'Chaque compte démarre avec l’offre Gratuite. Les offres payantes sont affichées avec des tarifs indicatifs et seront proposées à l’achat au fur et à mesure de la sortie de leurs fonctionnalités.',
    interval: 'Périodicité de facturation',
    monthly: 'Mensuel',
    yearly: 'Annuel',
    perSeat: '/ siège',
    perMonth: '/ mois',
    perYear: '/ an',
    custom: 'Sur mesure',
    monthsFree: { one: '{count} mois offert', other: '{count} mois offerts' },
    loading: 'Chargement des offres…',
    loadError: 'Impossible de charger les offres',
    retry: 'Réessayer',
    availableNow: 'Disponible maintenant',
    offline: 'Les paiements en ligne ne sont pas encore activés.',
    taxes: 'Prix en USD, hors taxes applicables.',
    footerOnline: 'Les paiements sont gérés par notre prestataire de paiement ; résiliable à tout moment.',
    footerOffline:
      'Les paiements en ligne ne sont pas encore activés ; les organisations peuvent nous demander une offre sous contrat.',
    cta: {
      free: 'Commencer l’analyse gratuite',
      pro: 'Créer un compte pro',
      proNote: 'Choisissez ensuite Professionnel dans Paramètres › Abonnement.',
      proOffline: 'Démarre avec l’offre Gratuite. Les paiements en ligne ne sont pas encore activés.',
      team: 'Créer une organisation',
      teamNote: 'Choisissez ensuite le nombre de sièges dans l’onglet Offre de l’organisation.',
      teamOffline: 'Démarre avec l’offre Gratuite (10 membres). Les paiements en ligne ne sont pas encore activés.',
      enterprise: 'Contacter l’équipe commerciale',
      get: 'Choisir {plan}',
      getNote: 'Connectez-vous ou créez un compte gratuit, puis choisissez l’offre.',
      startOnFree: 'Commencer avec l’offre Gratuite',
    },
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Des réponses claires',
    items: [
      {
        q: 'BioVascular Pulse AI est-il un dispositif médical ?',
        a: 'Non. BioVascular Pulse AI est une plateforme de bien-être et de recherche. Ce n’est pas un dispositif médical : elle ne fournit aucun diagnostic et ne remplace pas une évaluation médicale professionnelle. En cas d’inquiétude pour votre santé, consultez un professionnel de santé qualifié.',
      },
      {
        q: 'Quelle est la précision de la mesure du pouls par caméra ?',
        a: 'Les études publiées montrent que la rPPG peut concorder étroitement avec les capteurs de contact dans des conditions contrôlées — éclairage bon et homogène, peu de mouvements. La précision diminue avec les mouvements, un éclairage faible ou scintillant et une faible fréquence d’images. C’est pourquoi chaque résultat comporte une classe de qualité et un score de confiance, et pourquoi la plateforme indique « indisponible » plutôt que de deviner lorsque le signal est insuffisant.',
      },
      {
        q: 'Ma vidéo est-elle envoyée dans le cloud ?',
        a: 'Non. Par défaut, les images vidéo sont traitées dans votre navigateur et ne sont jamais envoyées ni enregistrées. Seules des valeurs dérivées — comme une fréquence du pouls estimée et des scores de qualité — peuvent être enregistrées dans votre compte, et uniquement après votre consentement explicite.',
      },
      {
        q: 'Quelle est la différence entre PRV et HRV ?',
        a: 'La variabilité de la fréquence cardiaque (HRV) se mesure à partir de l’activité électrique du cœur (ECG). La variabilité de la fréquence du pouls (PRV) est déduite du rythme des ondes de pouls — ici, à partir de la vidéo. Elles sont liées mais pas équivalentes ; les valeurs issues de la caméra sont donc toujours étiquetées PRV et marquées comme expérimentales.',
      },
      {
        q: 'Est-ce que cela fonctionne pour toutes les couleurs de peau ?',
        a: 'Les méthodes par caméra peuvent produire un signal plus faible sur les peaux foncées, car la mélanine absorbe davantage la lumière qui porte l’information du pouls — une limite documentée dans la littérature rPPG. Notre module de qualité du signal indique quand le signal est trop faible au lieu de produire un chiffre peu fiable, et l’équité entre les couleurs de peau fait partie de notre plan de validation.',
      },
      {
        q: 'Mon employeur peut-il voir mes résultats ?',
        a: 'Non. Les organisations ne voient que des statistiques de groupe anonymisées, et uniquement issues des membres qui choisissent d’y contribuer — chaque chiffre regroupe au moins cinq personnes, et personne ne peut savoir qui y participe. BioVascular Pulse AI ne propose ni surveillance des employés ni notation des performances individuelles.',
      },
      {
        q: 'De quoi ai-je besoin pour faire une mesure ?',
        a: 'Un ordinateur, une tablette ou un téléphone avec une webcam, un navigateur récent et un endroit bien éclairé où vous pouvez rester immobile pendant environ une minute. Aucun matériel supplémentaire n’est nécessaire.',
      },
      {
        q: 'Comment supprimer mes données ?',
        a: 'Depuis les paramètres de votre compte, vous pouvez supprimer tout votre historique de mesures ou supprimer définitivement votre compte, ce qui efface vos données personnelles. Les journaux d’audit de sécurité sont conservés sans lien avec votre identité.',
      },
    ],
  },
  contact: {
    eyebrow: 'Contact',
    title: 'Parlez à l’équipe',
    description:
      'Questions sur la technologie, collaborations de recherche, déploiements en entreprise ou vos données — nous lisons chaque message.',
    reply: 'Nous répondons par e-mail, généralement sous deux jours ouvrés.',
    privacyNote: 'Votre message sert uniquement à vous répondre. Consultez notre <link>politique de confidentialité</link>.',
    dataRequests: 'Pour une demande relative à la protection des données, choisissez « Confidentialité et demande de données ».',
    topics: {
      GENERAL: 'Question générale',
      SALES: 'Entreprise et ventes',
      RESEARCH: 'Collaboration de recherche',
      SUPPORT: 'Assistance compte',
      PRIVACY: 'Confidentialité et demande de données',
    },
    errors: {
      name: 'Saisissez votre nom.',
      email: 'Saisissez une adresse e-mail valide.',
      message: 'Veuillez écrire au moins 10 caractères.',
      consent: 'Veuillez donner votre consentement pour que nous puissions traiter votre message.',
    },
    sentTitle: 'Message envoyé',
    sentText: 'Merci — nous avons bien reçu votre message et vous répondrons par e-mail.',
    name: 'Nom',
    email: 'E-mail',
    organization: 'Organisation (facultatif)',
    topic: 'Sujet',
    message: 'Message',
    consent:
      'J’accepte que BioVascular Pulse AI conserve et utilise mon message et mes coordonnées pour répondre à ma demande.',
    send: 'Envoyer le message',
  },
}
