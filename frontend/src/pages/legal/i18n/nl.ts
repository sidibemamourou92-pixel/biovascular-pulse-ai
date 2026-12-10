import type { LegalMessages } from './en'

export const nl: LegalMessages = {
  eyebrow: 'Juridisch',
  updated: 'Laatst bijgewerkt: {date}',
  draftTitle: 'Conceptdocument',
  draftText:
    'Deze tekst beschrijft hoe het platform momenteel werkt en moet vóór de commerciële lancering nog juridisch worden beoordeeld.',
  translationNote: 'Vertaling ter informatie. Bij verschillen is de Engelse versie leidend.',
  questions: 'Vragen? <link>Neem contact op</link>.',
  documents: {
    privacy: {
      title: 'Privacybeleid',
      sections: [
        {
          heading: 'Onze aanpak',
          body: 'BioVascular Pulse AI is ontworpen rond dataminimalisatie. We verzamelen alleen wat nodig is om je account te laten werken en, met je toestemming, om afgeleide fysiologische metingen op te slaan.',
        },
        {
          heading: 'Wat we standaard nooit verzamelen',
          body: 'Ruwe webcamvideo. In de standaard verwerkingsmodus worden videobeelden in je browser geanalyseerd en nooit geüpload of opgeslagen.',
        },
        {
          heading: 'Wat we opslaan',
          items: [
            'Accountgegevens: e-mailadres, naam, rol, voorkeuren voor taal en tijdzone.',
            'Inloggegevens: je wachtwoord, uitsluitend opgeslagen als gezouten Argon2id-hash.',
            'Sessiegegevens: voor elk ingelogd apparaat een gehasht sessietoken, een browseromschrijving en een ingekort (geanonimiseerd) IP-adres.',
            'Afgeleide metingen — alleen na je toestemming: waarden zoals geschatte polsfrequentie, signaalkwaliteitsscores, algoritme en tijdstempels.',
            'Toestemmingsregistraties: waarmee je hebt ingestemd, welke versie van het beleid en wanneer.',
            'Beveiligingsauditgebeurtenissen (inloggen, wachtwoordwijzigingen, verwijderingen) met ingekorte IP-adressen.',
            'Berichten die je ons via het contactformulier stuurt.',
          ],
        },
        {
          heading: 'Rechtsgronden (AVG)',
          body: 'Uitvoering van de overeenkomst voor het beheer van je account; uitdrukkelijke toestemming (art. 9, lid 2, onder a) voor de verwerking van fysiologische gegevens; gerechtvaardigd belang voor beveiligingslogboeken. Je kunt je toestemming altijd intrekken, zonder dat dit de rechtmatigheid van eerdere verwerking aantast.',
        },
        {
          heading: 'Je rechten',
          body: 'Je kunt je profiel inzien en corrigeren, je meetgeschiedenis verwijderen en je account definitief verwijderen via Instellingen. Je kunt ook een kopie van je gegevens, beperking of bezwaar aanvragen door contact met ons op te nemen met het onderwerp „Privacy & gegevensverzoek”. Je hebt het recht een klacht in te dienen bij je toezichthouder (in Nederland de Autoriteit Persoonsgegevens).',
        },
        {
          heading: 'Beveiliging',
          body: 'Gegevens worden versleuteld tijdens verzending (TLS). Gevoelige identificatiegegevens in vrije tekst worden daarnaast op applicatieniveau versleuteld. Toegang is beperkt per rol en organisatiegegevens zijn per klant gescheiden.',
        },
        {
          heading: 'Bewaartermijn',
          body: 'Accountgegevens worden bewaard zolang je account bestaat. Als je je account verwijdert, worden je persoonsgegevens gewist; beveiligingsauditgebeurtenissen worden bewaard zonder koppeling aan je identiteit.',
        },
      ],
    },
    terms: {
      title: 'Servicevoorwaarden',
      sections: [
        {
          heading: 'De dienst',
          body: 'BioVascular Pulse AI biedt software voor contactloze analyse van fysiologische signalen voor welzijns- en onderzoeksdoeleinden. Functies worden gefaseerd uitgebracht; functies die als „in ontwikkeling” of „experimenteel” zijn gemarkeerd, kunnen wijzigen of worden ingetrokken.',
        },
        {
          heading: 'Geen medisch advies',
          body: '{disclaimer} Gebruik de dienst niet om medische beslissingen te nemen of in noodsituaties.',
        },
        {
          heading: 'Je account',
          body: 'Je bent verantwoordelijk voor het geheimhouden van je inloggegevens en voor de juistheid van de informatie die je verstrekt. Professionele en zakelijke gebruikers moeten geldige toestemming verkrijgen van elke deelnemer die ze meten.',
        },
        {
          heading: 'Aanvaardbaar gebruik',
          body: 'Je mag de dienst niet gebruiken om mensen zonder hun medeweten of toestemming te volgen, om individuele prestaties van werknemers te beoordelen, of om te proberen toegang te krijgen tot gegevens van andere gebruikers of organisaties.',
        },
        {
          heading: 'Abonnementen en facturering',
          body: 'Elk account start met het Gratis-abonnement. Betaalde abonnementen en hun prijzen zijn indicatief tot de facturering start; er wordt nooit iets in rekening gebracht zonder dat je uitdrukkelijk een abonnement afsluit.',
        },
        {
          heading: 'Beëindiging',
          body: 'Je kunt je account op elk moment via Instellingen verwijderen. We kunnen accounts opschorten die deze voorwaarden schenden.',
        },
      ],
    },
    disclaimer: {
      title: 'Medische disclaimer',
      sections: [
        { heading: 'Doel', body: '{disclaimer}' },
        {
          heading: 'Beperkingen van de meting',
          body: 'Metingen met een camera (rPPG) worden beïnvloed door beweging, verlichting, camerakwaliteit, beeldsnelheid, make-up en huidpigmentatie. Resultaten kunnen onnauwkeurig zijn, zelfs als de signaalkwaliteitsindicatoren gunstig zijn.',
        },
        {
          heading: 'PRV is geen HRV',
          body: 'Polsfrequentievariabiliteit uit video is niet gelijk aan hartfrequentievariabiliteit uit een elektrocardiogram (ECG) en wordt gepresenteerd als experimentele uitkomst.',
        },
        {
          heading: 'Stressgerelateerde indicatoren',
          body: 'Een webcam kan geen psychische stress vaststellen. Elke stressgerelateerde indicator die in de toekomst wordt aangeboden, wordt als experimenteel gelabeld en vergezeld van de beperkingen ervan.',
        },
        {
          heading: 'Zoek professionele zorg',
          body: 'Heb je klachten of zorgen over je gezondheid, raadpleeg dan een gekwalificeerde zorgverlener. Bel in een noodgeval de lokale hulpdiensten.',
        },
      ],
    },
  },
}
