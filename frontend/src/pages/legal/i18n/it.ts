import type { LegalMessages } from './en'

export const it: LegalMessages = {
  eyebrow: 'Note legali',
  updated: 'Ultimo aggiornamento: {date}',
  draftTitle: 'Documento provvisorio',
  draftText:
    'Questo testo descrive il funzionamento attuale della piattaforma ed è in attesa di revisione legale prima del lancio commerciale.',
  translationNote: 'Traduzione a scopo informativo. In caso di discrepanze, prevale la versione inglese.',
  questions: 'Domande? <link>Contattaci</link>.',
  documents: {
    privacy: {
      title: 'Informativa sulla privacy',
      sections: [
        {
          heading: 'Il nostro approccio',
          body: 'BioVascular Pulse AI è progettato secondo il principio di minimizzazione dei dati. Raccogliamo solo ciò che serve a gestire il tuo account e, con il tuo consenso, a salvare le misurazioni fisiologiche derivate.',
        },
        {
          heading: 'Cosa non raccogliamo mai per impostazione predefinita',
          body: 'Il video grezzo della webcam. Nella modalità di elaborazione predefinita, i fotogrammi vengono analizzati nel tuo browser e non vengono mai caricati né salvati.',
        },
        {
          heading: 'Cosa conserviamo',
          items: [
            'Dati dell’account: indirizzo email, nome, ruolo, preferenze di lingua e fuso orario.',
            'Credenziali: la tua password, conservata solo come hash Argon2id con salt.',
            'Dati di sessione: per ogni dispositivo connesso, un token di sessione sottoposto a hash, una descrizione del browser e un indirizzo IP troncato (anonimizzato).',
            'Misurazioni derivate — solo dopo il tuo consenso: valori come la frequenza del polso stimata, i punteggi di qualità del segnale, l’algoritmo e le marche temporali.',
            'Registri del consenso: a cosa hai acconsentito, quale versione dell’informativa e quando.',
            'Eventi di audit di sicurezza (accessi, modifiche della password, eliminazioni) con indirizzi IP troncati.',
            'I messaggi che ci invii tramite il modulo di contatto.',
          ],
        },
        {
          heading: 'Basi giuridiche (GDPR)',
          body: 'Esecuzione del contratto per la gestione dell’account; consenso esplicito (art. 9, par. 2, lett. a) per il trattamento dei dati fisiologici; legittimo interesse per i registri di sicurezza. Puoi revocare il consenso in qualsiasi momento senza pregiudicare la liceità del trattamento precedente.',
        },
        {
          heading: 'I tuoi diritti',
          body: 'Puoi consultare e correggere il tuo profilo, eliminare lo storico delle misurazioni ed eliminare definitivamente l’account dalle Impostazioni. Puoi anche richiedere una copia dei tuoi dati, la limitazione del trattamento od opporti contattandoci con l’argomento “Privacy e richiesta dati”. Hai il diritto di proporre reclamo all’autorità di controllo (in Italia, il Garante per la protezione dei dati personali).',
        },
        {
          heading: 'Sicurezza',
          body: 'I dati sono cifrati in transito (TLS). Gli identificativi sensibili in testo libero sono inoltre cifrati a livello applicativo. L’accesso è limitato in base al ruolo e i dati di ogni organizzazione sono isolati.',
        },
        {
          heading: 'Conservazione',
          body: 'I dati dell’account sono conservati finché l’account esiste. L’eliminazione dell’account cancella i tuoi dati personali; gli eventi di audit di sicurezza sono conservati senza collegamento alla tua identità.',
        },
      ],
    },
    terms: {
      title: 'Termini di servizio',
      sections: [
        {
          heading: 'Il servizio',
          body: 'BioVascular Pulse AI fornisce un software di analisi senza contatto dei segnali fisiologici per finalità di benessere e ricerca. Le funzionalità vengono rilasciate per fasi; quelle indicate come “in sviluppo” o “sperimentali” possono cambiare o essere ritirate.',
        },
        {
          heading: 'Non è un consiglio medico',
          body: '{disclaimer} Non usare il servizio per prendere decisioni mediche o in situazioni di emergenza.',
        },
        {
          heading: 'Il tuo account',
          body: 'Sei responsabile della riservatezza delle tue credenziali e dell’esattezza delle informazioni fornite. Gli utenti professionali e aziendali devono ottenere un consenso valido da ogni partecipante che misurano.',
        },
        {
          heading: 'Uso consentito',
          body: 'Non puoi usare il servizio per monitorare persone a loro insaputa o senza il loro consenso, per valutare le prestazioni individuali dei dipendenti o per tentare di accedere ai dati di altri utenti od organizzazioni.',
        },
        {
          heading: 'Piani e fatturazione',
          body: 'Ogni account parte con il piano Gratuito. I piani a pagamento e i relativi prezzi sono indicativi fino all’avvio della fatturazione; non ti verrà mai addebitato nulla senza un abbonamento esplicito.',
        },
        {
          heading: 'Recesso',
          body: 'Puoi eliminare il tuo account in qualsiasi momento dalle Impostazioni. Possiamo sospendere gli account che violano questi termini.',
        },
      ],
    },
    disclaimer: {
      title: 'Avvertenza medica',
      sections: [
        { heading: 'Finalità', body: '{disclaimer}' },
        {
          heading: 'Limiti della misurazione',
          body: 'Le misurazioni tramite telecamera (rPPG) risentono di movimento, illuminazione, qualità della telecamera, frequenza dei fotogrammi, trucco e pigmentazione della pelle. I risultati possono essere imprecisi anche quando gli indicatori di qualità del segnale sono favorevoli.',
        },
        {
          heading: 'La PRV non è la HRV',
          body: 'La variabilità della frequenza del polso ricavata dal video non equivale alla variabilità della frequenza cardiaca ricavata da un elettrocardiogramma (ECG) ed è presentata come risultato sperimentale.',
        },
        {
          heading: 'Indicatori legati allo stress',
          body: 'Una webcam non può diagnosticare lo stress psicologico. Qualsiasi indicatore legato allo stress offerto in futuro sarà etichettato come sperimentale e accompagnato dai suoi limiti.',
        },
        {
          heading: 'Rivolgiti a un professionista',
          body: 'In caso di sintomi o dubbi sulla tua salute, consulta un professionista sanitario qualificato. In caso di emergenza, contatta i servizi di emergenza locali.',
        },
      ],
    },
  },
}
