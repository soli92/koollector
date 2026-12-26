# Pubblicazione su Google Play e App Store

Verificato il 2026-12-24 sulle pagine ufficiali indicate in fondo. Le regole cambiano: ricontrollarle prima dell'invio.

## A che punto siamo

| | Requisito | Stato | Google | Apple |
|---|---|---|---|---|
| 1 | Uso senza registrazione | Fatto nella 1.6.0 | – | sì |
| 2 | Eliminare l'account dall'app e da una pagina web | Fatto nella 1.6.0. Funzione online dal 2026-12-24 | sì | sì |
| 3 | Informativa sulla privacy pubblica | Online: `/privacy` risponde dal 2026-12-26 | sì | sì |
| 4 | Permessi ridotti | Fatto nella 1.6.0: restano fotocamera, rete e quelli delle librerie; dalla 1.11.0 anche la vibrazione, per la scansione continua | sì | – |
| 5 | AAB con chiave di caricamento | Ultimi: telefono 1.14.0 (26), orologio 1.1.1 (1000003). La chiave di caricamento è della persona | sì | – |
| 6 | Impronta SHA-1 nel client OAuth Android | Da aggiungere: chiave di firma di Google Play. Senza, l'accesso con Google fallisce | sì | – |
| 7 | Client OAuth iOS e prima prova su iPhone | Da fare: il codice c'è, ma non è mai stato eseguito | – | sì |
| 8 | Revoca del token di Apple all'eliminazione dell'account | Da fare | – | sì |
| 9 | Schermate della scheda | Google Play: fatte, nel pacchetto consegnato. App Store: da rifare senza il pulsante della scansione | sì | sì |

Su iPhone la scansione non c'è ancora: il lettore di testo è solo per Android. L'app nasconde il pulsante, quindi non blocca.

## Cosa serve dalla persona

- **Google Play:** account sviluppatore. Se è personale e nuovo, serve una prova chiusa con **almeno 12 persone per 14 giorni di fila**, poi si chiede l'accesso alla produzione.
- **Apple:** Apple Developer Program, 99 dollari l'anno, e un account Expo: EAS Build compila nel cloud, un Mac non è indispensabile.
- Il nome da mostrare come titolare e un indirizzo email pubblico.
- Le chiavi di firma restano alla persona: mai nel repository, che è pubblico.

## Ordine di lavoro

Google Play: [guida passo per passo](guida-google-play.md).

App Store, dopo l'iscrizione ad Apple: client OAuth iOS, revoca del token di Apple, prima compilazione con EAS, prova con TestFlight, schermate, invio.

L'APK di prova va disinstallato prima di installare la versione di Google Play, perché la firma cambia. **Chi usa l'app senza account
perde i dati**: prima conviene accedere e portarli nell'account. Collezione e mazzi di chi ha un account tornano da soli. Lo storico delle partite no: si salva in un file e si ripristina (dalla 1.14.0).

## Rischi

- **Simboli di mana.** La Fan Content Policy li elenca fra i marchi di Wizards. L'app li usa nei filtri, nei costi e nei mazzi: è una scelta, e Wizards può chiedere di toglierli.
- **Contenuti di Wizards e Scryfall.** Apple può chiedere la prova del permesso (regola 5.2.2). Si rimanda alla Fan Content Policy e alle regole di Scryfall, ma decide il revisore, e Wizards può sempre chiedere di ritirare l'app.
- **L'app resta gratuita**, senza abbonamenti né funzioni a pagamento legate alle carte.

## Scheda dello store

Categoria: Intrattenimento. Immagine in evidenza: `docs/rilascio/immagine-in-evidenza.png`. Icona: `docs/rilascio/icona-512.png`.
Schermate, della 1.10.1 (la collezione della 1.12.0): collezione, carta, elenco mazzi, mazzo, fonti di mana, partita al tavolo, token. Orologio, della 1.1.1: partita, danni da comandante, menu, inizio, fine.

### Italiano

**Nome:** Koollector

**Descrizione breve:** La tua collezione di carte sempre con te, anche senza rete.

**Descrizione:**

> Koollector tiene in ordine la tua collezione di carte Magic: The Gathering.
>
> • Cerca una carta in italiano o in inglese e scegli edizione e lingua.
> • Inquadra una carta con la fotocamera per riconoscerla.
> • Filtra per colore, tipo, edizione e lingua.
> • Importa un file CSV o una lista di testo.
> • Componi mazzi Commander con le carte che possiedi.
> • Segna punti vita, danni da comandante e segnalini, da solo o per tutto il tavolo.
> • Tieni in campo i token del tuo mazzo e ritrova le partite giocate.
> • Tieni i punti dal polso con un orologio Wear OS, collegato al telefono.
> • Usala senza rete e senza registrarti.
>
> Con un account, collezione e mazzi ti seguono su ogni dispositivo e puoi mostrare un mazzo a chi vuoi, in sola lettura.
>
> Gratuita e senza pubblicità.
>
> Koollector è un contenuto non ufficiale dei fan, consentito dalla Fan Content Policy. Non è approvato né sostenuto da Wizards. Parte dei materiali è di proprietà di Wizards of the Coast. ©Wizards of the Coast LLC. Dati e immagini delle carte da Scryfall, che non approva né sostiene l'app.

### Inglese

**Name:** Koollector

**Short description:** Your card collection always with you, even offline.

**Full description:**

> Koollector keeps your Magic: The Gathering card collection in order.
>
> • Search for a card in English or Italian and choose its printing and language.
> • Point your camera at a card to recognize it.
> • Filter by color, type, set and language.
> • Import a CSV file or a text list.
> • Build Commander decks with the cards you own.
> • Track life, commander damage and counters, for yourself or the whole table.
> • Keep your deck's tokens on the battlefield and look back at the games you played.
> • Keep score from your wrist with a Wear OS watch, linked to your phone.
> • Use it offline and without signing up.
>
> With an account, your collection and decks follow you on every device, and you can show a deck to anyone you like, read-only.
>
> Free, with no ads.
>
> Koollector is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. Card data and images from Scryfall, which does not endorse or sponsor the app.

La riga sull'orologio va tolta finché l'app per Wear OS non è pubblicata, e sempre per Apple. Per Apple togliere anche la riga sulla fotocamera finché la scansione non esiste su iPhone.

## Risposte ai questionari di Google Play

**Accesso all'app:** istruzioni in [guida-google-play.md](guida-google-play.md). Se il revisore chiede credenziali, serve un account Google dedicato.

**Annunci:** no. **Pubblico:** dai 13 anni in su. **Contenuti generati dagli utenti:** un mazzo si mostra solo a chi riceve l'invito; non ci sono messaggi né contenuti pubblici.

**Sicurezza dei dati** (dati cifrati in transito; eliminazione dall'app o da `/elimina-account`; nessun dato venduto):

| Dato | Perché | Obbligatorio |
|---|---|---|
| Nome, email, ID utente | Gestione dell'account | No: solo con un account |
| Altri contenuti generati dagli utenti (carte e mazzi) | Funzioni dell'app | No: solo con un account |
| Identificativi del dispositivo o altri ID (casuale, creato dall'app) | Sincronizzazione | No: solo con un account |
| Dati diagnostici e ID di installazione raccolti da ML Kit | Analisi, da parte di Google | Sì, se si usa la scansione. Ricontrollare la [pagina di ML Kit](https://developers.google.com/ml-kit/android-data-disclosure) |

Le foto non si dichiarano: si leggono sul telefono e non vengono inviate.

## Fonti

- Google: [prova chiusa](https://support.google.com/googleplay/android-developer/answer/14151465), [eliminazione account](https://support.google.com/googleplay/android-developer/answer/13327111), [livello API](https://support.google.com/googleplay/android-developer/answer/11926878)
- Apple: [linee guida, 4.8, 5.1.1(v) e 5.2.2](https://developer.apple.com/app-store/review/guidelines/), [eliminazione account](https://developer.apple.com/support/offering-account-deletion-in-your-app), [requisiti SDK](https://developer.apple.com/news/upcoming-requirements/)
- [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy), [regole di Scryfall](https://scryfall.com/docs/api), [piani Expo](https://expo.dev/pricing)
