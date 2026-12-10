import type { Localized } from '@/i18n/core'

import type { LandingMessages } from './en'

export const it: Localized<LandingMessages> = {
  hero: {
    badge: 'Fotopletismografia remota · Benessere e ricerca',
    title: 'Comprendi i tuoi segnali fisiologici.',
    titleAccent: 'Senza contatto fisico.',
    lead: 'BioVascular Pulse AI trasforma il video di una normale webcam in un’analisi significativa dei segnali fisiologici grazie a una fotopletismografia remota avanzata.',
    cta: 'Inizia l’analisi gratuita',
    explore: 'Scopri la tecnologia',
    trust: {
      browser: 'Video elaborato nel tuo browser per impostazione predefinita',
      noFootage: 'Le riprese grezze non vengono mai salvate',
      quality: 'Ogni risultato riporta un punteggio di qualità',
    },
  },
  visual: {
    concept: 'Principio di estrazione del segnale',
    illustration: 'Illustrazione',
    svgTitle: 'Illustrazione di un volto all’interno di una cornice di posizionamento con le regioni di pelle della fronte e delle guance evidenziate',
    forehead: 'ROI fronte',
    cheek: 'ROI guancia',
    waveform: 'Onda rPPG stilizzata',
    noData: 'nessun dato reale',
    caption: 'Visualizzazione puramente illustrativa — non è una misurazione reale.',
  },
  closing: {
    title: 'Intelligenza fisiologica senza contatto, <em>costruita con cura</em>.',
    text: 'Crea oggi un account gratuito. Sarai pronto per l’analisi via webcam non appena sarà disponibile, con le impostazioni di privacy già configurate.',
    cta: 'Inizia l’analisi gratuita',
  },
  availability: {
    available: 'Disponibile',
    preview: 'Anteprima',
    experimental: 'Anteprima sperimentale',
    inDevelopment: 'In sviluppo',
  },
  product: {
    eyebrow: 'Prodotto',
    title: 'Una webcam. Un segnale misurabile. Limiti dichiarati.',
    description:
      'BioVascular Pulse AI analizza le minime variazioni di colore della pelle del viso causate da ogni battito e riporta solo ciò che il segnale può sostenere — mai di più.',
    pillars: {
      contactless: {
        title: 'Senza contatto per progettazione',
        text: 'Una normale webcam sostituisce pinze per dito e fasce toraciche. Resta fermo con una buona luce per circa un minuto: nulla tocca la tua pelle.',
      },
      privacy: {
        title: 'Architettura incentrata sulla privacy',
        text: 'L’elaborazione del segnale avviene nel tuo browser. Il video grezzo non lascia mai il dispositivo e i valori derivati vengono salvati solo con il tuo consenso esplicito.',
      },
      transparent: {
        title: 'Trasparenza scientifica',
        text: 'Ogni valore è etichettato come misurato, stimato o sperimentale, con l’algoritmo usato e un punteggio di affidabilità. I segnali scadenti non producono alcun numero.',
      },
    },
  },
  how: {
    eyebrow: 'Come funziona la rPPG',
    title: 'Il tuo polso è visibile — solo non a occhio nudo',
    description:
      'A ogni battito, il volume di sangue nel microcircolo della pelle sale e scende, cambiando la quantità di luce assorbita. Queste variazioni sono minime — ben al di sotto di ciò che si può vedere — ma una telecamera le registra fotogramma dopo fotogramma.',
    step: 'Passo {n}',
    steps: {
      capture: {
        title: 'Acquisire',
        text: 'La webcam registra un normale video a circa 30 fotogrammi al secondo. Un’illuminazione stabile e uniforme e una postura ferma danno il segnale migliore.',
      },
      locate: {
        title: 'Individuare le zone di pelle',
        text: 'I punti di riferimento del volto identificano la pelle ben irrorata — fronte e guance — escludendo occhi, capelli e sfondo.',
      },
      extract: {
        title: 'Estrarre il segnale del polso',
        text: 'I valori medi di rosso, verde e blu di queste zone formano tracce di colore. Un algoritmo rPPG separa la componente del polso dai movimenti e dalle variazioni di luce.',
      },
      assess: {
        title: 'Valutare, poi riportare',
        text: 'Il filtraggio passa-banda e l’analisi spettrale stimano la frequenza del polso. Un controllo di qualità verifica movimento, luce e rapporto segnale/rumore, e trattiene i risultati che non lo superano.',
      },
    },
  },
  technology: {
    eyebrow: 'Tecnologia',
    title: 'Algoritmi validati dalla comunità scientifica in un motore modulare',
    description:
      'Quattro metodi rPPG consolidati sono implementati come moduli indipendenti, documentati e testati, così da poterli confrontare — e aggiungerne di nuovi — senza riscrivere la piattaforma.',
    limitation: 'Limite:',
    algorithms: {
      GREEN: {
        text: 'Usa il canale verde, dove l’assorbimento dell’emoglobina dà la componente pulsatile più forte.',
        limitation: 'Semplice e veloce, ma sensibile al movimento e alle variazioni di luce.',
      },
      ICA: {
        text: 'Separazione cieca delle sorgenti delle tracce RGB in componenti indipendenti; viene scelta la più periodica.',
        limitation: 'La scelta della componente può essere ambigua; richiede finestre più lunghe.',
      },
      CHROM: {
        text: 'Proietta i segnali di colore su assi di crominanza che annullano i riflessi speculari secondo un modello standardizzato di tono della pelle.',
        limitation: 'Presuppone un’illuminazione con bilanciamento del bianco.',
      },
      POS: {
        text: 'Proietta su un piano ortogonale al tono della pelle, robusto alle variazioni di intensità senza ipotesi forti.',
        limitation: 'Resta penalizzato da ampi movimenti della testa e da luce molto scarsa.',
      },
    },
    architecture: {
      browser: {
        title: 'Elaborazione nel browser',
        text: 'Modalità predefinita. I fotogrammi sono elaborati localmente; solo i valori derivati possono lasciare il dispositivo, e solo con consenso.',
      },
      server: {
        title: 'Elaborazione su server facoltativa',
        text: 'Per configurazioni di ricerca che richiedono modelli più pesanti — configurabile per area di lavoro, mai attivata di nascosto.',
      },
      failure: {
        title: 'Fallimento esplicito della misura',
        text: 'Quando il segnale è insufficiente, il risultato è “non disponibile” con una motivazione: i valori non vengono mai inventati.',
      },
    },
    limitsTitle: 'Limiti noti di cui teniamo conto',
    limitsText:
      'Le misurazioni tramite telecamera risentono di movimento, luce irregolare o tremolante, frequenza dei fotogrammi, trucco e pigmentazione della pelle — il segnale può essere più debole sulle carnagioni più scure, un limite documentato nella letteratura rPPG. La variabilità della frequenza del polso (PRV) da telecamera non equivale alla variabilità della frequenza cardiaca (HRV) derivata dall’ECG. Mostriamo questi fattori con punteggi di qualità ed etichette invece di nasconderli.',
  },
  features: {
    eyebrow: 'Funzionalità',
    title: 'Tutto ciò che serve a una misurazione accurata',
    description:
      'Stiamo rilasciando BioVascular Pulse AI per fasi. Ogni funzionalità mostra il suo stato attuale, così sai sempre cosa è già disponibile oggi.',
    items: {
      heartRate: {
        title: 'Frequenza cardiaca senza contatto',
        text: 'Frequenza del polso dal video del volto tramite analisi nel dominio della frequenza con verifica incrociata dei picchi, riportata con un punteggio di affidabilità — oppure un fallimento esplicito se il segnale non è sufficiente.',
      },
      quality: {
        title: 'Valutazione della qualità del segnale',
        text: 'Controlli in tempo reale su posizione del volto, luce, movimento e frequenza dei fotogrammi guidano ogni sessione; ogni risultato riporta rapporto segnale/rumore, finestre accettate e stabilità.',
      },
      prv: {
        title: 'Variabilità della frequenza del polso (PRV)',
        text: 'Intervallo medio, SDNN, RMSSD e pNN50 dai battiti rilevati dalla telecamera, con il rumore stimato sui tempi — sempre etichettata come PRV, mai presentata come HRV basata su ECG.',
      },
      respiration: {
        title: 'Stima della frequenza respiratoria',
        text: 'Frequenza respiratoria dalla modulazione di ampiezza e di intervallo del polso, riportata solo quando i due indicatori concordano.',
      },
      history: {
        title: 'Storico e tendenze',
        text: 'Una dashboard con periodi da oggi a 90 giorni o personalizzati, che distingue valori misurati, stimati, sperimentali e non disponibili.',
      },
      privacy: {
        title: 'Privacy e controllo dell’account',
        text: 'Accesso sicuro, gestione delle sessioni attive ed eliminazione definitiva dello storico delle misurazioni o dell’intero account, in pochi clic.',
      },
      reports: {
        title: 'Report ed esportazioni',
        text: 'Esportazioni CSV di segnali, finestre, battiti e sessioni, e report dei partecipanti stampabili con stato dei valori e limiti. I report PDF personalizzati sono in sviluppo.',
      },
      engine: {
        title: 'Motore multi-algoritmo',
        text: 'GREEN, CHROM, POS e ICA come moduli indipendenti e testati eseguiti nel tuo browser, con validazione incrociata rispetto a un motore di riferimento in Python.',
      },
    },
  },
  solutions: {
    eyebrow: 'Soluzioni',
    title: 'Quattro ambienti, un unico modello di privacy',
    description:
      'Le aree personale, professionale, ricerca e azienda condividono lo stesso motore e la stessa regola: i dati sono visibili solo alle persone autorizzate dal loro proprietario.',
    personal: {
      eyebrow: 'Personale',
      title: 'Comprendi i tuoi segnali',
      text: 'Fai una breve sessione con la webcam e segui il tuo polso e gli indicatori correlati nel corso di giorni e settimane, con ogni valore chiaramente qualificato.',
      points: [
        'Sessione guidata con indicazioni su posizione del volto, luce e movimento',
        'Storico, tendenze e confronto tra sessioni',
        'Report PDF personali',
        'Elimina lo storico delle misurazioni in qualsiasi momento',
      ],
      cta: 'Crea un account personale',
      status: 'Verifica della fotocamera, segnale del polso e stima della frequenza cardiaca disponibili in anteprima',
    },
    professional: {
      eyebrow: 'Professionale',
      title: 'Flussi di lavoro con i partecipanti basati sul consenso',
      text: 'Per coach, terapeuti e operatori del benessere che misurano i partecipanti con il loro permesso esplicito e revocabile.',
      points: [
        'Inviti ai partecipanti con consenso registrato',
        'Accesso limitato ai partecipanti che ti hanno autorizzato',
        'Confronto tra sessioni, report stampabili ed esportazioni CSV',
        'Codici partecipante pseudonimi; identificativi cifrati a riposo',
      ],
      cta: 'Crea un account professionale',
      status: 'Partecipanti, link di consenso, confronti e report disponibili in anteprima',
    },
    research: {
      eyebrow: 'Ricerca',
      title: 'Un’area scientifica trasparente',
      text: 'Esamina ogni fase dell’elaborazione — dalle tracce di colore grezze allo spettro di frequenza — e confronta gli algoritmi sulla stessa registrazione.',
      points: [
        'Tracce RGB grezze, onda rPPG estratta e spettro FFT',
        'POS, CHROM, GREEN e ICA a confronto',
        'Parametri configurabili con limiti documentati',
        'Visualizzazione degli artefatti da movimento ed esportazione CSV',
      ],
      cta: 'Crea un account di ricerca',
      status: 'Area di ricerca disponibile in anteprima · eseguita nel tuo browser',
    },
    enterprise: {
      eyebrow: 'Azienda',
      title: 'In tutta l’organizzazione, privacy prima di tutto',
      text: 'Offri misurazioni del benessere senza contatto in tutti i reparti, mentre ogni persona mantiene il controllo dei propri dati.',
      points: [
        'Gestione di organizzazione, reparti e membri',
        'Statistiche anonimizzate, solo dai membri che aderiscono, in gruppi di almeno cinque',
        'Accesso API in sola lettura a tali statistiche',
        'Preferenze di residenza dei dati per organizzazione',
      ],
      cta: 'Crea un’organizzazione',
      status: 'Area organizzazione disponibile in anteprima · report PDF in sviluppo',
      noteStrong: 'Nessuna sorveglianza dei dipendenti.',
      noteText:
        'Non esiste alcuna valutazione delle prestazioni individuali e i risultati individuali non vengono mai mostrati al datore di lavoro. Ogni membro decide se i propri risultati contribuiscono alle statistiche di gruppo anonimizzate.',
    },
  },
  pricing: {
    eyebrow: 'Prezzi',
    title: 'Inizia gratis. Cresci quando serve.',
    description:
      'Ogni account parte con il piano Gratuito. I piani a pagamento sono mostrati con prezzi indicativi e saranno acquistabili man mano che le loro funzionalità verranno rilasciate.',
    interval: 'Periodicità di fatturazione',
    monthly: 'Mensile',
    yearly: 'Annuale',
    perSeat: '/ postazione',
    perMonth: '/ mese',
    perYear: '/ anno',
    custom: 'Su misura',
    monthsFree: { one: '{count} mese gratis', other: '{count} mesi gratis' },
    loading: 'Caricamento dei piani…',
    loadError: 'Impossibile caricare i piani',
    retry: 'Riprova',
    availableNow: 'Disponibile ora',
    offline: 'I pagamenti online non sono ancora attivi.',
    taxes: 'Prezzi in USD, imposte applicabili escluse.',
    footerOnline: 'I pagamenti sono gestiti dal nostro fornitore di pagamenti; puoi disdire in qualsiasi momento.',
    footerOffline: 'I pagamenti online non sono ancora attivi; le organizzazioni possono richiederci un piano a contratto.',
    cta: {
      free: 'Inizia l’analisi gratuita',
      pro: 'Crea un account pro',
      proNote: 'Poi scegli Professionale in Impostazioni › Abbonamento.',
      proOffline: 'Parte con il piano Gratuito. I pagamenti online non sono ancora attivi.',
      team: 'Crea un’organizzazione',
      teamNote: 'Poi scegli le postazioni nella scheda Piano dell’organizzazione.',
      teamOffline: 'Parte con il piano Gratuito (10 membri). I pagamenti online non sono ancora attivi.',
      enterprise: 'Contatta le vendite',
      get: 'Scegli {plan}',
      getNote: 'Accedi o crea un account gratuito, poi scegli il piano.',
      startOnFree: 'Inizia con il piano Gratuito',
    },
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Domande, risposte chiare',
    items: [
      {
        q: 'BioVascular Pulse AI è un dispositivo medico?',
        a: 'No. BioVascular Pulse AI è una piattaforma orientata al benessere e alla ricerca. Non è un dispositivo medico, non fornisce diagnosi e non sostituisce una valutazione medica professionale. In caso di dubbi sulla tua salute, rivolgiti a un professionista sanitario qualificato.',
      },
      {
        q: 'Quanto è precisa la misurazione del polso con la telecamera?',
        a: 'Gli studi pubblicati mostrano che la rPPG può concordare strettamente con i sensori a contatto in condizioni controllate — luce buona e uniforme e pochi movimenti. La precisione cala con il movimento, la luce scarsa o tremolante e le basse frequenze dei fotogrammi. Per questo ogni risultato riporta una classe di qualità e un punteggio di affidabilità, e la piattaforma indica “non disponibile” invece di tirare a indovinare quando il segnale è insufficiente.',
      },
      {
        q: 'Il mio video viene caricato nel cloud?',
        a: 'No. Per impostazione predefinita, i fotogrammi vengono elaborati nel tuo browser e non vengono mai caricati né salvati. Solo i valori derivati — come una frequenza del polso stimata e i punteggi di qualità — possono essere salvati nel tuo account, e solo dopo il tuo consenso esplicito.',
      },
      {
        q: 'Qual è la differenza tra PRV e HRV?',
        a: 'La variabilità della frequenza cardiaca (HRV) si misura dall’attività elettrica del cuore (ECG). La variabilità della frequenza del polso (PRV) si ricava dai tempi delle onde del polso — qui, dal video. Sono correlate ma non equivalenti, perciò i valori ottenuti dalla telecamera sono sempre etichettati come PRV e segnalati come sperimentali.',
      },
      {
        q: 'Funziona con ogni tono di pelle?',
        a: 'I metodi basati su telecamera possono produrre un segnale più debole sulle carnagioni più scure, perché la melanina assorbe di più la luce che porta l’informazione del polso — un limite documentato nella letteratura rPPG. Il nostro modulo di qualità del segnale segnala quando il segnale è troppo debole invece di produrre un numero inaffidabile, e l’equità tra i diversi toni di pelle fa parte del nostro piano di validazione.',
      },
      {
        q: 'Il mio datore di lavoro può vedere i miei risultati?',
        a: 'No. Le organizzazioni vedono solo statistiche di gruppo anonimizzate, e solo dai membri che scelgono di contribuire: ogni dato riunisce almeno cinque persone e nessuno può vedere chi partecipa. BioVascular Pulse AI non offre sorveglianza dei dipendenti né valutazioni delle prestazioni individuali.',
      },
      {
        q: 'Cosa mi serve per fare una misurazione?',
        a: 'Un computer, un tablet o uno smartphone con webcam, un browser recente e un ambiente ben illuminato in cui restare fermo per circa un minuto. Non serve alcun hardware aggiuntivo.',
      },
      {
        q: 'Come elimino i miei dati?',
        a: 'Dalle impostazioni dell’account puoi eliminare tutto lo storico delle misurazioni oppure eliminare definitivamente l’account, cancellando i tuoi dati personali. I registri di audit di sicurezza vengono conservati senza collegamento alla tua identità.',
      },
    ],
  },
  contact: {
    eyebrow: 'Contatti',
    title: 'Parla con il team',
    description:
      'Domande sulla tecnologia, collaborazioni di ricerca, implementazioni aziendali o sui tuoi dati: leggiamo ogni messaggio.',
    reply: 'Rispondiamo via email, di solito entro due giorni lavorativi.',
    privacyNote: 'Il tuo messaggio viene usato solo per risponderti. Consulta la nostra <link>informativa sulla privacy</link>.',
    dataRequests: 'Per richieste sulla protezione dei dati, scegli “Privacy e richiesta dati”.',
    topics: {
      GENERAL: 'Domanda generale',
      SALES: 'Aziende e vendite',
      RESEARCH: 'Collaborazione di ricerca',
      SUPPORT: 'Assistenza account',
      PRIVACY: 'Privacy e richiesta dati',
    },
    errors: {
      name: 'Inserisci il tuo nome.',
      email: 'Inserisci un indirizzo email valido.',
      message: 'Scrivi almeno 10 caratteri.',
      consent: 'Dai il tuo consenso affinché possiamo gestire il messaggio.',
    },
    sentTitle: 'Messaggio inviato',
    sentText: 'Grazie: abbiamo ricevuto il tuo messaggio e ti risponderemo via email.',
    name: 'Nome',
    email: 'Email',
    organization: 'Organizzazione (facoltativo)',
    topic: 'Argomento',
    message: 'Messaggio',
    consent:
      'Acconsento a che BioVascular Pulse AI conservi e utilizzi il mio messaggio e i miei dati di contatto per rispondere alla mia richiesta.',
    send: 'Invia messaggio',
  },
}
