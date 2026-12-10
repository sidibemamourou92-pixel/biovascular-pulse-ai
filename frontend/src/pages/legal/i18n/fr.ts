import type { LegalMessages } from './en'

export const fr: LegalMessages = {
  eyebrow: 'Mentions légales',
  updated: 'Dernière mise à jour : {date}',
  draftTitle: 'Document provisoire',
  draftText:
    'Ce texte décrit le fonctionnement actuel de la plateforme et doit être relu par un conseil juridique avant le lancement commercial.',
  translationNote: 'Traduction fournie à titre indicatif. En cas de divergence, la version anglaise fait foi.',
  questions: 'Des questions ? <link>Contactez-nous</link>.',
  documents: {
    privacy: {
      title: 'Politique de confidentialité',
      sections: [
        {
          heading: 'Notre approche',
          body: 'BioVascular Pulse AI est conçu selon le principe de minimisation des données. Nous ne collectons que ce qui est nécessaire au fonctionnement de votre compte et, avec votre consentement, à l’enregistrement des mesures physiologiques dérivées.',
        },
        {
          heading: 'Ce que nous ne collectons jamais par défaut',
          body: 'La vidéo brute de la webcam. Dans le mode de traitement par défaut, les images vidéo sont analysées dans votre navigateur et ne sont jamais envoyées ni enregistrées.',
        },
        {
          heading: 'Ce que nous conservons',
          items: [
            'Données de compte : adresse e-mail, nom, rôle, préférences de langue et de fuseau horaire.',
            'Identifiants : votre mot de passe, conservé uniquement sous forme de hachage Argon2id salé.',
            'Données de session : pour chaque appareil connecté, un jeton de session haché, une description du navigateur et une adresse IP tronquée (anonymisée).',
            'Mesures dérivées — uniquement après votre consentement : valeurs telles que la fréquence du pouls estimée, les scores de qualité du signal, l’algorithme et les horodatages.',
            'Registres de consentement : ce que vous avez accepté, quelle version de la politique et quand.',
            'Événements d’audit de sécurité (connexions, changements de mot de passe, suppressions) avec adresses IP tronquées.',
            'Les messages que vous nous envoyez via le formulaire de contact.',
          ],
        },
        {
          heading: 'Bases légales (RGPD)',
          body: 'Exécution du contrat pour le fonctionnement de votre compte ; consentement explicite (art. 9, paragraphe 2, point a) pour le traitement des données physiologiques ; intérêt légitime pour la journalisation de sécurité. Vous pouvez retirer votre consentement à tout moment, sans remettre en cause la licéité du traitement antérieur.',
        },
        {
          heading: 'Vos droits',
          body: 'Vous pouvez consulter et corriger votre profil, supprimer votre historique de mesures et supprimer définitivement votre compte depuis les Paramètres. Vous pouvez aussi demander une copie de vos données, la limitation du traitement ou vous y opposer en nous contactant avec le sujet « Confidentialité et demande de données ». Vous avez le droit d’introduire une réclamation auprès de votre autorité de contrôle (en France, la CNIL).',
        },
        {
          heading: 'Sécurité',
          body: 'Les données sont chiffrées en transit (TLS). Les identifiants sensibles en texte libre sont en outre chiffrés au niveau de l’application. L’accès est restreint selon le rôle, et les données des organisations sont isolées par client.',
        },
        {
          heading: 'Conservation',
          body: 'Les données du compte sont conservées tant que votre compte existe. La suppression de votre compte efface vos données personnelles ; les événements d’audit de sécurité sont conservés sans lien avec votre identité.',
        },
      ],
    },
    terms: {
      title: 'Conditions d’utilisation',
      sections: [
        {
          heading: 'Le service',
          body: 'BioVascular Pulse AI fournit un logiciel d’analyse sans contact des signaux physiologiques à des fins de bien-être et de recherche. Les fonctionnalités sont déployées par étapes ; celles marquées « en développement » ou « expérimental » peuvent évoluer ou être retirées.',
        },
        {
          heading: 'Pas un avis médical',
          body: '{disclaimer} N’utilisez pas le service pour prendre des décisions médicales ni en situation d’urgence.',
        },
        {
          heading: 'Votre compte',
          body: 'Vous êtes responsable de la confidentialité de vos identifiants et de l’exactitude des informations que vous fournissez. Les utilisateurs professionnels et entreprises doivent obtenir un consentement valable de chaque participant qu’ils mesurent.',
        },
        {
          heading: 'Utilisation acceptable',
          body: 'Vous ne pouvez pas utiliser le service pour surveiller des personnes à leur insu ou sans leur consentement, pour noter la performance individuelle d’employés, ni pour tenter d’accéder aux données d’autres utilisateurs ou organisations.',
        },
        {
          heading: 'Offres et facturation',
          body: 'Chaque compte démarre avec l’offre Gratuite. Les offres payantes et leurs prix sont indicatifs jusqu’au lancement de la facturation ; vous ne serez jamais débité sans vous être explicitement abonné.',
        },
        {
          heading: 'Résiliation',
          body: 'Vous pouvez supprimer votre compte à tout moment depuis les Paramètres. Nous pouvons suspendre les comptes qui enfreignent ces conditions.',
        },
      ],
    },
    disclaimer: {
      title: 'Avertissement médical',
      sections: [
        { heading: 'Objet', body: '{disclaimer}' },
        {
          heading: 'Limites des mesures',
          body: 'Les mesures par caméra (rPPG) sont influencées par les mouvements, l’éclairage, la qualité de la caméra, la fréquence d’images, le maquillage et la pigmentation de la peau. Les résultats peuvent être inexacts même lorsque les indicateurs de qualité du signal sont favorables.',
        },
        {
          heading: 'La PRV n’est pas la VFC',
          body: 'La variabilité de la fréquence du pouls déduite de la vidéo n’équivaut pas à la variabilité de la fréquence cardiaque issue d’un électrocardiogramme (ECG) ; elle est présentée comme un résultat expérimental.',
        },
        {
          heading: 'Indicateurs liés au stress',
          body: 'Une webcam ne peut pas diagnostiquer le stress psychologique. Tout indicateur lié au stress proposé à l’avenir sera étiqueté comme expérimental et accompagné de ses limites.',
        },
        {
          heading: 'Consultez un professionnel',
          body: 'Si vous avez des symptômes ou des inquiétudes concernant votre santé, consultez un professionnel de santé qualifié. En cas d’urgence, contactez les services d’urgence locaux.',
        },
      ],
    },
  },
}
