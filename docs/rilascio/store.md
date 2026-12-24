# Pubblicazione su Google Play e App Store

Verificato il 2026-12-24 sulle pagine ufficiali indicate in fondo. Le regole cambiano: ricontrollarle prima dell'invio.

## Cosa blocca la pubblicazione

| | Cosa manca | Perché | Google | Apple |
|---|---|---|---|---|
| 1 | **Accesso obbligatorio** (rischio accettato) | Il 2026-12-24 si è deciso di mantenerlo: la collezione deve seguire la persona su ogni dispositivo. Wizards però vieta di chiedere una registrazione per i contenuti dei fan, e Apple accetta l'accesso obbligatorio solo se le funzioni legate all'account sono importanti | da motivare | da motivare |
| 2 | **Eliminare l'account** dall'app, con i dati online | Obbligatorio se l'app crea account. Oggi non esiste, e il ruolo del database non può cancellare | sì, anche da una pagina web | sì |
| 3 | **Informativa sulla privacy** a un indirizzo pubblico | Richiesta dai due store e dalla schermata di consenso di Google. Bozza in [privacy-bozza.md](privacy-bozza.md) | sì | sì |
| 4 | **Firma di pubblicazione** e formato AAB | L'APK di prova usa la chiave di sviluppo, che è pubblica | sì | — |
| 5 | **Impronta SHA-1 di Google Play** nel client OAuth Android | Google Play firma di nuovo l'app: senza la sua impronta l'accesso con Google fallisce | sì | — |
| 6 | **Client OAuth iOS**, accesso con Apple provato | Il codice c'è, ma non è mai stato eseguito su un iPhone | — | sì |
| 7 | **Ventaglio dei mazzi** | Le carte dietro coprono in parte artista e copyright; Scryfall chiede di non farlo | sì | sì |
| 8 | Descrizione, schermate, questionari su età e dati | Bozza qui sotto | sì | sì |

Già a posto: Android 16 (API 36), richiesto alle app nuove; nessun pagamento e nessun prezzo; nota Fan Content Policy;
nome e logo senza marchi di Wizards; accesso con Apple nel codice, richiesto accanto a quello con Google.

Da togliere prima dell'invio: i permessi Android non usati (`SYSTEM_ALERT_WINDOW`, lettura e scrittura della memoria esterna, `VIBRATE`),
dopo aver verificato che nessuna libreria ne abbia bisogno.

Su iPhone la scansione non c'è ancora: il lettore di testo è solo per Android. L'app nasconde già il pulsante, quindi non blocca.

## Cosa serve dalla persona

- **Google Play:** account sviluppatore. Se è personale e nuovo, prima della pubblicazione serve una prova chiusa con **almeno 12 persone per 14 giorni di fila**, poi si chiede l'accesso alla produzione.
- **Apple:** Apple Developer Program, 99 dollari l'anno. Un Mac non è indispensabile: EAS Build compila nel cloud (il piano gratuito indica 15 compilazioni iOS al mese). Serve un account Expo.
- Un indirizzo email pubblico per assistenza e privacy.
- Le chiavi di firma e gli accessi restano alla persona: mai nel repository, che è pubblico.

## Ordine di lavoro

1. Nuova navigazione e versione web (EP-037), mazzi online e condivisione (EP-038): rendono l'account una funzione vera, ed è la motivazione da dare ad Apple.
2. Eliminazione dell'account: comando nelle Impostazioni, API, permessi del database, pagina web.
3. Privacy pubblicata, ventaglio corretto, permessi ripuliti.
4. AAB firmato e prova interna su Google Play; poi prova chiusa, da avviare presto per i 14 giorni.
5. Prima compilazione iOS e prova con TestFlight; correzioni; invio ad Apple.

La versione installata dall'APK va disinstallata prima di passare a quella di Google Play, perché la firma cambia. La collezione
torna dalla sincronizzazione; i mazzi si importano di nuovo.

## Rischi

- **Accesso obbligatorio.** Se uno store lo rifiuta, la via d'uscita è permettere la ricerca delle carte senza accedere, tenendo l'account per collezione e mazzi.
- **Contenuti di Wizards e Scryfall.** Apple può chiedere la prova del permesso (regola 5.2.2). Si rimanda alla Fan Content Policy e alle regole di Scryfall, ma la decisione è del revisore e Wizards può sempre chiedere di ritirare l'app.
- **L'app resta gratuita**, senza abbonamenti né funzioni a pagamento legate alle carte.

## Scheda dello store (bozza)

- **Nome:** Koollector
- **Descrizione breve (massimo 80 caratteri):** La tua collezione di carte sempre con te, anche senza rete.
- **Descrizione:**

  > Koollector tiene in ordine la tua collezione di carte Magic: The Gathering.
  >
  > • Cerca una carta in italiano o in inglese e scegli edizione e lingua.
  > • Inquadra una carta con la fotocamera per riconoscerla (Android).
  > • Filtra per colore, tipo, edizione e lingua.
  > • Importa un file CSV o una lista di testo.
  > • Consulta i tuoi mazzi, con comandante, numeri e lista completa.
  > • Usala senza rete: si sincronizza quando la connessione torna.
  >
  > Gratuita e senza pubblicità.
  >
  > Koollector è un contenuto non ufficiale dei fan, consentito dalla Fan Content Policy. Non è approvato né sostenuto da Wizards. Parte dei materiali è di proprietà di Wizards of the Coast. ©Wizards of the Coast LLC. Dati e immagini delle carte da Scryfall, che non approva né sostiene l'app.

- **Categoria:** Intrattenimento o Strumenti (da scegliere).
- **Schermate:** collezione, filtri, dettaglio carta, elenco mazzi, mazzo, scansione. Dal telefono vero, dopo il punto 3.

## Fonti

- Google: [prova chiusa](https://support.google.com/googleplay/android-developer/answer/14151465), [eliminazione account](https://support.google.com/googleplay/android-developer/answer/13327111), [livello API](https://support.google.com/googleplay/android-developer/answer/11926878)
- Apple: [linee guida, 4.8, 5.1.1(v) e 5.2.2](https://developer.apple.com/app-store/review/guidelines/), [requisiti SDK](https://developer.apple.com/news/upcoming-requirements/)
- [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy), [regole di Scryfall](https://scryfall.com/docs/api), [piani Expo](https://expo.dev/pricing)
