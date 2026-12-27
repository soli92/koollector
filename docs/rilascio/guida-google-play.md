# Pubblicare Koollector su Google Play

Seguire i passi in ordine. Verificato il 2026-12-24, la parte sull'orologio il 2026-12-26; i nomi delle voci nella console possono cambiare.
I file citati sono nel pacchetto `koollector-google-play.zip`; gli AAB si consegnano a parte.

## 1. Account sviluppatore

1. Aprire [play.google.com/console/signup](https://play.google.com/console/signup) e scegliere **Personale**.
2. Nome dello sviluppatore: `Soli92`. Su Google Play si vedono anche nome legale, Paese ed email dello sviluppatore.
3. Pagare 25 dollari, una volta sola. La carta deve essere intestata al nome legale; le prepagate non sono accettate.
4. Verificare l'identità con un documento e il telefono con l'app **Google Play Console**.

## 2. Creare l'app

| Campo | Valore |
|---|---|
| Nome | `Koollector` |
| Nome del pacchetto | `com.koollector.app` |
| Lingua predefinita | Italiano |
| App o gioco | App |
| Gratuita o a pagamento | Gratuita |

## 3. Prova interna

1. **Test e rilascio → Test → Test interno → Crea nuova release**.
2. Lasciare a Google la chiave di firma dell'app (scelta predefinita).
3. Caricare `koollector-1.16.0-28.aab` e incollare le note di rilascio:

   ```
   <it-IT>
   Prima versione: collezione, scansione delle carte, mazzi Commander, segnapunti con segnalini e token, uso senza account.
   </it-IT>
   <en-US>
   First release: collection, card scanning, Commander decks, life counter with counters and tokens, use without an account.
   </en-US>
   ```
4. Aggiungere il proprio indirizzo fra i tester e salvare.

## 4. Accesso con Google

1. In Play Console, alla pagina sulla **firma dell'app**, copiare l'impronta **SHA-1 del certificato della chiave di firma dell'app** (non quella di caricamento).
2. In [Google Cloud → Client](https://console.cloud.google.com/auth/clients) creare un client **Android** con pacchetto `com.koollector.app` e quella impronta. Il client dell'APK di prova resta com'è.
3. In [Google Cloud → Pubblico](https://console.cloud.google.com/auth/audience) controllare lo stato: se è **Test**, premere **Pubblica app**. Altrimenti accedono solo gli utenti di prova elencati.
4. Installare l'app dal link della prova interna, dopo aver disinstallato l'APK, e provare l'accesso. **Prima di disinstallare:** portare carte e mazzi nel proprio account e salvare le partite con **Partita → Salva lo storico in un file**, per esempio su Google Drive. Dopo: **Ripristina lo storico da un file**.

## 5. Scheda dello store

Testi in [store.md](store.md), sezione «Scheda dello store». Aggiungere la traduzione **Inglese (Stati Uniti)**.

| Campo | File o valore |
|---|---|
| Icona | `icona-512.png` |
| Immagine in evidenza | `immagine-in-evidenza.png` |
| Schermate telefono | `it/telefono`, `en/telefono` |
| Schermate tablet 7 e 10 pollici | `it/tablet`, `en/tablet` (le stesse per entrambi) |
| Categoria | Intrattenimento |
| Email di contatto | la stessa dell'informativa |

## 6. Contenuti dell'app

| Domanda | Risposta |
|---|---|
| Norme sulla privacy | `https://koollector-api.vercel.app/privacy` |
| Accesso all'app | Alcune funzioni richiedono l'accesso. Istruzioni qui sotto |
| Annunci | No |
| Classificazione dei contenuti | Categoria «tutte le altre app». Violenza, sesso, droghe, gioco d'azzardo, acquisti, posizione: no. Interazione fra utenti: sì, solo la condivisione di un mazzo su invito |
| Pubblico di destinazione | 13-15, 16-17, 18 e oltre |
| Sicurezza dei dati | Tabella in [store.md](store.md), sezione «Risposte ai questionari» |
| URL per eliminare l'account | `https://koollector-api.vercel.app/elimina-account` |
| ID pubblicità, app governativa, finanza, salute, notizie | No |

Istruzioni per chi controlla l'app:

```
No login is required. On the first screen tap "Continue without an account" to use the collection, card search, camera scanning, imports, deck building, life counter and tokens. All data stays on the device.
Signing in with Google is optional. It only adds online sync and read-only deck sharing. Any Google account works; an account is created automatically at first sign-in. To delete it: Profile > Delete account.
```

## 7. Prova chiusa

1. **Test e rilascio → Test → Test chiuso**: creare la release con lo stesso AAB, scegliere i Paesi e aggiungere gli indirizzi dei tester.
2. Servono **almeno 12 persone iscritte per 14 giorni di fila**. Chi esce ricomincia da capo: invitarne 15 o più.
3. Messaggio da mandare:

   > Ciao! Sto pubblicando Koollector, un'app gratuita per tenere in ordine la collezione di carte Magic. Google mi chiede 12 persone che la provino per 14 giorni. Mi dai l'indirizzo Gmail che usi sul telefono Android? Ti mando il link: iscriviti, installa l'app, usala qualche volta e non uscire dalla prova prima di due settimane. Se qualcosa non va, scrivimi.

4. Annotare che cosa segnalano i tester e che cosa si corregge: Google lo chiede dopo.

## 8. Orologio

Da fare quando la prova dell'app per telefono è avviata. L'app per orologio ha un pacchetto suo e una revisione a parte.

1. **Test e rilascio → Impostazioni avanzate → Fattori di forma → Aggiungi fattore di forma → Wear OS**.
2. Caricare le schermate di `it/orologio` ed `en/orologio`. Google chiede immagini quadrate senza cornice.
3. Nella stessa pagina: **Gestisci** accanto a Wear OS → usare un **canale di rilascio dedicato a Wear OS**.
4. Nel **test chiuso** di Wear OS creare la release con `koollector-orologio-1.1.1-1000003.aab` e le note:

   ```
   <it-IT>
   Segnapunti da polso per tutto il tavolo, collegato al telefono.
   </it-IT>
   <en-US>
   Life counter on your wrist for the whole table, linked to your phone.
   </en-US>
   ```
5. Tornare in **Impostazioni avanzate**, accettare le norme di revisione di Wear OS e avviare il rilascio. L'esito si legge nella sezione Wear OS.

Le pagine di Google non dicono se il test interno vale anche per l'orologio: se la console lo propone, conviene usarlo prima.

Per collegarsi, l'app sul telefono e quella sull'orologio devono arrivare entrambe da Google Play. Dopo la prova con gli APK vanno disinstallate tutte e due. Prima si salva lo storico, come al punto 4.

## 9. Produzione

Dopo 14 giorni: **Dashboard → Richiedi l'accesso alla produzione**. Il controllo richiede di solito fino a 7 giorni. Poi si crea la release di produzione con l'ultimo AAB.

## Fonti

[Account](https://support.google.com/googleplay/android-developer/answer/6112435) · [dati mostrati](https://support.google.com/googleplay/android-developer/answer/13628312) · [creazione dell'app](https://support.google.com/googleplay/android-developer/answer/9859152) · [prova chiusa](https://support.google.com/googleplay/android-developer/answer/14151465) · [immagini](https://support.google.com/googleplay/android-developer/answer/9866151) · [app per orologio](https://developer.android.com/training/wearables/packaging) · [canali per dispositivo](https://support.google.com/googleplay/android-developer/answer/13295490)
