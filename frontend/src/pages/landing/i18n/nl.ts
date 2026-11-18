import type { Localized } from '@/i18n/core'

import type { LandingMessages } from './en'

export const nl: Localized<LandingMessages> = {
  hero: {
    badge: 'Fotoplethysmografie op afstand · Welzijn & onderzoek',
    title: 'Begrijp je fysiologische signalen.',
    titleAccent: 'Zonder fysiek contact.',
    lead: 'BioVascular Pulse AI zet gewone webcamvideo om in een zinvolle analyse van fysiologische signalen met geavanceerde fotoplethysmografie op afstand.',
    cta: 'Start gratis analyse',
    explore: 'Ontdek de technologie',
    trust: {
      browser: 'Video wordt standaard in je browser verwerkt',
      noFootage: 'Ruwe beelden worden nooit opgeslagen',
      quality: 'Elk resultaat heeft een kwaliteitsscore',
    },
  },
  visual: {
    concept: 'Principe van signaalextractie',
    illustration: 'Illustratie',
    svgTitle: 'Illustratie van een gezicht in een positioneringskader met de huidgebieden van voorhoofd en wangen gemarkeerd',
    forehead: 'ROI voorhoofd',
    cheek: 'ROI wang',
    waveform: 'Gestileerde rPPG-golf',
    noData: 'geen echte gegevens',
    caption: 'Alleen ter illustratie — geen echte meting.',
  },
  closing: {
    title: 'Contactloze fysiologische intelligentie, <em>met zorg gebouwd</em>.',
    text: 'Maak vandaag een gratis account aan. Je bent klaar voor webcamanalyse zodra die beschikbaar komt — met je privacyinstellingen al op orde.',
    cta: 'Start gratis analyse',
  },
  availability: {
    available: 'Beschikbaar',
    preview: 'Preview',
    experimental: 'Experimentele preview',
    inDevelopment: 'In ontwikkeling',
  },
  product: {
    eyebrow: 'Product',
    title: 'Eén webcam. Een meetbaar signaal. Eerlijke grenzen.',
    description:
      'BioVascular Pulse AI analyseert de minieme kleurveranderingen in de gezichtshuid die elke hartslag veroorzaakt, en rapporteert alleen wat het signaal kan onderbouwen — nooit meer.',
    pillars: {
      contactless: {
        title: 'Contactloos door ontwerp',
        text: 'Een gewone webcam vervangt vingerclips en borstbanden. Zit ongeveer een minuut stil in goed licht — niets raakt je huid.',
      },
      privacy: {
        title: 'Architectuur met privacy voorop',
        text: 'Signaalverwerking draait in je browser. Ruwe video verlaat nooit je apparaat en afgeleide waarden worden alleen met je uitdrukkelijke toestemming opgeslagen.',
      },
      transparent: {
        title: 'Wetenschappelijk transparant',
        text: 'Elke waarde is gelabeld als gemeten, geschat of experimenteel, met het gebruikte algoritme en een betrouwbaarheidsscore. Slechte signalen leveren helemaal geen getal op.',
      },
    },
  },
  how: {
    eyebrow: 'Hoe rPPG werkt',
    title: 'Je hartslag is zichtbaar — alleen niet met het blote oog',
    description:
      'Bij elke hartslag stijgt en daalt het bloedvolume in de kleine bloedvaten van de huid, waardoor de huid meer of minder licht absorbeert. Die variaties zijn klein — ver onder wat je kunt zien — maar een camera legt ze beeld na beeld vast.',
    step: 'Stap {n}',
    steps: {
      capture: {
        title: 'Opnemen',
        text: 'Je webcam neemt gewone video op met ongeveer 30 beelden per seconde. Stabiel, gelijkmatig licht en stilzitten geven het beste signaal.',
      },
      locate: {
        title: 'Huidgebieden vinden',
        text: 'Gezichtskenmerken bepalen goed doorbloede huid — voorhoofd en wangen — terwijl ogen, haar en achtergrond worden uitgesloten.',
      },
      extract: {
        title: 'Het polssignaal extraheren',
        text: 'De gemiddelde rood-, groen- en blauwwaarden van die gebieden vormen kleurcurves. Een rPPG-algoritme scheidt de polscomponent van beweging en lichtveranderingen.',
      },
      assess: {
        title: 'Beoordelen, dan rapporteren',
        text: 'Banddoorlaatfiltering en spectrale analyse schatten de polsfrequentie. Een kwaliteitscontrole beoordeelt beweging, licht en signaal-ruisverhouding — en houdt resultaten tegen die niet slagen.',
      },
    },
  },
  technology: {
    eyebrow: 'Technologie',
    title: 'Peer-reviewed algoritmen in een modulaire engine',
    description:
      'Vier gevestigde rPPG-methoden zijn geïmplementeerd als onafhankelijke, gedocumenteerde en geteste modules, zodat ze vergeleken — en nieuwe methoden toegevoegd — kunnen worden zonder het platform te herschrijven.',
    limitation: 'Beperking:',
    algorithms: {
      GREEN: {
        text: 'Gebruikt het groene kanaal, waar de absorptie door hemoglobine de sterkste pulserende component geeft.',
        limitation: 'Eenvoudig en snel, maar gevoelig voor beweging en lichtveranderingen.',
      },
      ICA: {
        text: 'Blinde bronscheiding van de RGB-curves in onafhankelijke componenten; de meest periodieke wordt gekozen.',
        limitation: 'De keuze van de component kan dubbelzinnig zijn; vereist langere vensters.',
      },
      CHROM: {
        text: 'Projecteert kleursignalen op chrominantie-assen die spiegelende reflecties opheffen volgens een gestandaardiseerd huidtoonmodel.',
        limitation: 'Gaat uit van verlichting met witbalans.',
      },
      POS: {
        text: 'Projecteert op een vlak loodrecht op de huidtoon, robuust voor intensiteitsvariaties zonder sterke aannames.',
        limitation: 'Wordt nog steeds verstoord door grote hoofdbewegingen en zeer weinig licht.',
      },
    },
    architecture: {
      browser: {
        title: 'Verwerking in de browser',
        text: 'Standaardmodus. Beelden worden lokaal verwerkt; alleen afgeleide waarden kunnen het apparaat verlaten, en alleen met toestemming.',
      },
      server: {
        title: 'Optionele serververwerking',
        text: 'Voor onderzoeksopstellingen die zwaardere modellen nodig hebben — per werkomgeving instelbaar, nooit stilzwijgend ingeschakeld.',
      },
      failure: {
        title: 'Expliciet mislukte meting',
        text: 'Als het signaal onvoldoende is, is het resultaat „niet beschikbaar” met een reden — waarden worden nooit verzonnen.',
      },
    },
    limitsTitle: 'Bekende beperkingen waar we rekening mee houden',
    limitsText:
      'Metingen met een camera worden beïnvloed door beweging, ongelijkmatig of flikkerend licht, de beeldsnelheid, make-up en huidpigmentatie — bij donkerdere huidtinten kan het signaal zwakker zijn, een beperking die in de rPPG-literatuur is beschreven. Polsfrequentievariabiliteit (PRV) via een camera is niet gelijk aan hartfrequentievariabiliteit (HRV) uit een ECG. We maken deze factoren zichtbaar met kwaliteitsscores en labels in plaats van ze te verbergen.',
  },
  features: {
    eyebrow: 'Functies',
    title: 'Alles wat een zorgvuldige meting nodig heeft',
    description:
      'We brengen BioVascular Pulse AI gefaseerd uit. Elke functie toont haar huidige status — zo weet je altijd wat vandaag beschikbaar is.',
    items: {
      heartRate: {
        title: 'Contactloze hartslag',
        text: 'Polsfrequentie uit gezichtsvideo via frequentieanalyse met een controle door piekdetectie, gerapporteerd met een betrouwbaarheidsscore — of een expliciete mislukking als het signaal niet goed genoeg is.',
      },
      quality: {
        title: 'Beoordeling van signaalkwaliteit',
        text: 'Live controles van gezichtspositie, licht, beweging en beeldsnelheid begeleiden elke sessie; elk resultaat vermeldt signaal-ruisverhouding, geaccepteerde vensters en stabiliteit.',
      },
      prv: {
        title: 'Polsfrequentievariabiliteit (PRV)',
        text: 'Gemiddeld interval, SDNN, RMSSD en pNN50 uit door de camera gedetecteerde slagen, met de geschatte timingruis — duidelijk gelabeld als PRV, nooit gepresenteerd als HRV op basis van ECG.',
      },
      respiration: {
        title: 'Schatting van de ademfrequentie',
        text: 'Ademfrequentie uit de amplitude- en intervalmodulatie van de pols, alleen gerapporteerd als beide indicatoren overeenkomen.',
      },
      history: {
        title: 'Geschiedenis en trends',
        text: 'Een dashboard met periodes van vandaag tot 90 dagen of aangepast, dat gemeten, geschatte, experimentele en niet-beschikbare waarden onderscheidt.',
      },
      privacy: {
        title: 'Privacy en accountbeheer',
        text: 'Veilig inloggen, beheer van actieve sessies en definitief verwijderen van je meetgeschiedenis of hele account — in een paar klikken.',
      },
      reports: {
        title: 'Rapporten en exports',
        text: 'CSV-exports van signalen, vensters, slagen en sessies, en afdrukbare deelnemersrapporten met waardestatus en beperkingen. Gebrande PDF-rapporten zijn in ontwikkeling.',
      },
      engine: {
        title: 'Multi-algoritme-engine',
        text: 'GREEN, CHROM, POS en ICA als onafhankelijke, geteste modules die in je browser draaien, kruisgevalideerd met een Python-referentie-engine.',
      },
    },
  },
  solutions: {
    eyebrow: 'Oplossingen',
    title: 'Vier omgevingen, één privacymodel',
    description:
      'Persoonlijke, professionele, onderzoeks- en bedrijfsomgevingen delen dezelfde engine en dezelfde regel: gegevens zijn alleen zichtbaar voor mensen die de eigenaar heeft gemachtigd.',
    personal: {
      eyebrow: 'Persoonlijk',
      title: 'Begrijp je eigen signalen',
      text: 'Doe een korte webcamsessie en volg je pols en verwante indicatoren over dagen en weken — met elke waarde duidelijk gekwalificeerd.',
      points: [
        'Begeleide sessie met feedback over gezichtspositie, licht en beweging',
        'Geschiedenis, trends en vergelijking van sessies',
        'Persoonlijke PDF-rapporten',
        'Verwijder je meetgeschiedenis wanneer je wilt',
      ],
      cta: 'Persoonlijk account aanmaken',
      status: 'Cameracontrole, polssignaal en hartslagschatting beschikbaar als preview',
    },
    professional: {
      eyebrow: 'Professioneel',
      title: 'Werkwijzen met deelnemers op basis van toestemming',
      text: 'Voor coaches, therapeuten en welzijnsprofessionals die deelnemers meten met hun uitdrukkelijke, intrekbare toestemming.',
      points: [
        'Uitnodigingen voor deelnemers met vastgelegde toestemming',
        'Toegang beperkt tot deelnemers die jou hebben gemachtigd',
        'Sessievergelijking, afdrukbare rapporten en CSV-exports',
        'Pseudonieme deelnemerscodes; identificatiegegevens versleuteld opgeslagen',
      ],
      cta: 'Professioneel account aanmaken',
      status: 'Deelnemers, toestemmingslinks, vergelijkingen en rapporten beschikbaar als preview',
    },
    research: {
      eyebrow: 'Onderzoek',
      title: 'Een transparante wetenschappelijke werkomgeving',
      text: 'Bekijk elke stap van de verwerking — van ruwe kleurcurves tot het frequentiespectrum — en vergelijk algoritmen op dezelfde opname.',
      points: [
        'Ruwe RGB-curves, geëxtraheerde rPPG-golf en FFT-spectrum',
        'POS, CHROM, GREEN en ICA naast elkaar',
        'Instelbare parameters met gedocumenteerde beperkingen',
        'Visualisatie van bewegingsartefacten en CSV-export',
      ],
      cta: 'Onderzoeksaccount aanmaken',
      status: 'Onderzoeksomgeving beschikbaar als preview · draait in je browser',
    },
    enterprise: {
      eyebrow: 'Onderneming',
      title: 'Organisatiebreed, privacy voorop',
      text: 'Bied contactloze welzijnsmetingen aan in alle afdelingen, terwijl iedereen de controle over de eigen gegevens houdt.',
      points: [
        'Beheer van organisatie, afdelingen en leden',
        'Geanonimiseerde statistieken, alleen van leden die meedoen, in groepen van minstens vijf',
        'Alleen-lezen API-toegang tot die statistieken',
        'Voorkeuren voor gegevensopslaglocatie per organisatie',
      ],
      cta: 'Organisatie aanmaken',
      status: 'Organisatieomgeving beschikbaar als preview · PDF-rapporten in ontwikkeling',
      noteStrong: 'Geen werknemersmonitoring.',
      noteText:
        'Er is geen individuele prestatiebeoordeling en individuele resultaten worden nooit aan een werkgever getoond. Elk lid beslist zelf of zijn resultaten meetellen in de geanonimiseerde groepsstatistieken.',
    },
  },
  pricing: {
    eyebrow: 'Prijzen',
    title: 'Begin gratis. Groei wanneer het nodig is.',
    description:
      'Elk account start met het Gratis-abonnement. Betaalde abonnementen worden getoond met indicatieve prijzen en worden te koop aangeboden zodra hun functies uitkomen.',
    interval: 'Factuurperiode',
    monthly: 'Maandelijks',
    yearly: 'Jaarlijks',
    perSeat: '/ plaats',
    perMonth: '/ maand',
    perYear: '/ jaar',
    custom: 'Op maat',
    monthsFree: { one: '{count} maand gratis', other: '{count} maanden gratis' },
    loading: 'Abonnementen laden…',
    loadError: 'Abonnementen konden niet worden geladen',
    retry: 'Opnieuw proberen',
    availableNow: 'Nu beschikbaar',
    offline: 'Online betalingen zijn nog niet ingeschakeld.',
    taxes: 'Prijzen in USD, exclusief toepasselijke belastingen.',
    footerOnline: 'Betalingen worden verwerkt door onze betaalprovider; op elk moment opzegbaar.',
    footerOffline: 'Online betalingen zijn nog niet ingeschakeld; organisaties kunnen ons om een contractabonnement vragen.',
    cta: {
      free: 'Start gratis analyse',
      pro: 'Pro-account aanmaken',
      proNote: 'Kies daarna Professioneel onder Instellingen › Abonnement.',
      proOffline: 'Start met Gratis. Online betalingen zijn nog niet ingeschakeld.',
      team: 'Organisatie aanmaken',
      teamNote: 'Kies daarna plaatsen op het tabblad Abonnement van de organisatie.',
      teamOffline: 'Start met Gratis (10 leden). Online betalingen zijn nog niet ingeschakeld.',
      enterprise: 'Contact met sales',
      get: '{plan} kiezen',
      getNote: 'Log in of maak een gratis account aan en kies daarna het abonnement.',
      startOnFree: 'Start met Gratis',
    },
  },
  faq: {
    eyebrow: 'Veelgestelde vragen',
    title: 'Vragen, helder beantwoord',
    items: [
      {
        q: 'Is BioVascular Pulse AI een medisch hulpmiddel?',
        a: 'Nee. BioVascular Pulse AI is een platform gericht op welzijn en onderzoek. Het is geen medisch hulpmiddel, stelt geen diagnose en vervangt geen professionele medische beoordeling. Heb je zorgen over je gezondheid, raadpleeg dan een gekwalificeerde zorgverlener.',
      },
      {
        q: 'Hoe nauwkeurig is polsmeting met een camera?',
        a: 'Gepubliceerd onderzoek toont aan dat rPPG onder gecontroleerde omstandigheden — goed, gelijkmatig licht en weinig beweging — nauw kan overeenkomen met contactsensoren. De nauwkeurigheid daalt bij beweging, slecht of flikkerend licht en lage beeldsnelheden. Daarom heeft elk resultaat een kwaliteitsklasse en betrouwbaarheidsscore, en meldt het platform „niet beschikbaar” in plaats van te gokken als het signaal onvoldoende is.',
      },
      {
        q: 'Wordt mijn video naar de cloud geüpload?',
        a: 'Nee. Standaard worden videobeelden in je browser verwerkt en nooit geüpload of opgeslagen. Alleen afgeleide waarden — zoals een geschatte polsfrequentie en kwaliteitsscores — kunnen in je account worden bewaard, en alleen na je uitdrukkelijke toestemming.',
      },
      {
        q: 'Wat is het verschil tussen PRV en HRV?',
        a: 'Hartfrequentievariabiliteit (HRV) wordt gemeten aan de elektrische activiteit van het hart (ECG). Polsfrequentievariabiliteit (PRV) wordt afgeleid uit de timing van polsgolven — hier uit video. Ze zijn verwant maar niet gelijkwaardig, dus waarden van de camera zijn altijd gelabeld als PRV en gemarkeerd als experimenteel.',
      },
      {
        q: 'Werkt het voor elke huidskleur?',
        a: 'Methoden met een camera kunnen bij donkerdere huidtinten een zwakker signaal geven, omdat melanine meer van het licht absorbeert dat de polsinformatie draagt — een beperking die in de rPPG-literatuur is beschreven. Onze signaalkwaliteitsmodule meldt wanneer het signaal te zwak is in plaats van een onbetrouwbaar getal te geven, en eerlijkheid over huidtinten heen maakt deel uit van ons validatieplan.',
      },
      {
        q: 'Kan mijn werkgever mijn resultaten zien?',
        a: 'Nee. Organisaties zien alleen geanonimiseerde groepsstatistieken, en alleen van leden die ervoor kiezen bij te dragen — elk cijfer combineert minstens vijf personen en niemand kan zien wie meedoet. BioVascular Pulse AI biedt geen werknemersmonitoring of individuele prestatiebeoordeling.',
      },
      {
        q: 'Wat heb ik nodig voor een meting?',
        a: 'Een computer, tablet of telefoon met webcam, een recente browser en een goed verlichte plek waar je ongeveer een minuut stil kunt zitten. Er is geen extra hardware nodig.',
      },
      {
        q: 'Hoe verwijder ik mijn gegevens?',
        a: 'In je accountinstellingen kun je je hele meetgeschiedenis verwijderen of je account definitief verwijderen, waardoor je persoonsgegevens worden gewist. Beveiligingsauditlogboeken worden bewaard zonder koppeling aan je identiteit.',
      },
    ],
  },
  contact: {
    eyebrow: 'Contact',
    title: 'Praat met het team',
    description:
      'Vragen over de technologie, onderzoekssamenwerkingen, toepassingen in bedrijven of je gegevens — we lezen elk bericht.',
    reply: 'We antwoorden per e-mail, meestal binnen twee werkdagen.',
    privacyNote: 'Je bericht wordt alleen gebruikt om je te antwoorden. Zie ons <link>privacybeleid</link>.',
    dataRequests: 'Kies voor verzoeken over gegevensbescherming „Privacy & gegevensverzoek”.',
    topics: {
      GENERAL: 'Algemene vraag',
      SALES: 'Bedrijven & verkoop',
      RESEARCH: 'Onderzoekssamenwerking',
      SUPPORT: 'Accountondersteuning',
      PRIVACY: 'Privacy & gegevensverzoek',
    },
    errors: {
      name: 'Vul je naam in.',
      email: 'Vul een geldig e-mailadres in.',
      message: 'Schrijf minstens 10 tekens.',
      consent: 'Geef toestemming zodat we je bericht kunnen verwerken.',
    },
    sentTitle: 'Bericht verzonden',
    sentText: 'Bedankt — we hebben je bericht ontvangen en antwoorden per e-mail.',
    name: 'Naam',
    email: 'E-mail',
    organization: 'Organisatie (optioneel)',
    topic: 'Onderwerp',
    message: 'Bericht',
    consent:
      'Ik ga ermee akkoord dat BioVascular Pulse AI mijn bericht en contactgegevens opslaat en gebruikt om op mijn verzoek te reageren.',
    send: 'Bericht verzenden',
  },
}
