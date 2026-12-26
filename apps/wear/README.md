# Koollector per orologio

Segnapunti per orologi con Wear OS 3 o successivo (Galaxy Watch4 in poi, Pixel Watch): un solo orologio tiene i punti di tutto il tavolo, da 2 a 6 giocatori. Funziona senza telefono e senza rete; se il telefono ha Koollector (1.13.0 o successiva), la partita è la stessa su entrambi e quella finita arriva nello storico.

App nativa in Kotlin, separata da `apps/mobile` perché React Native non gira su Wear OS. Ha lo stesso `applicationId` dell'app per telefono, così su Google Play è la stessa app; i suoi `versionCode` partono da 1 000 001.

| File | Cosa contiene |
|---|---|
| `Game.kt` | regole, le stesse di `apps/mobile/src/game/game.ts` |
| `Table.kt` | schermate, tocchi e «Annulla», senza Android |
| `ScoreView.kt` | disegno, tocco, ghiera, lettori di schermo |
| `Store.kt` | partita salvata sull'orologio |
| `PhoneLink.kt` | scambio delle partite con il telefono; l'altra metà è `apps/mobile/modules/watch` |
| `MainActivity.kt` | vibrazione, tasto indietro, schermo a basso consumo |

## Comandi

Servono JDK 17+ e Android SDK 36 (`sdk.dir` in `local.properties`). Da `apps/wear`:

```bash
./gradlew testReleaseUnitTest   # regole e schermo simulato; immagini in app/build/schermate, quelle per lo store in store/
./gradlew assembleRelease       # APK; senza chiave resta non firmato
./gradlew bundleRelease         # AAB per Google Play
```

Per firmare: `KOOLLECTOR_KEYSTORE`, `KOOLLECTOR_KEY_ALIAS` e `KOOLLECTOR_KEYSTORE_PASSWORD` nell'ambiente. La chiave non va mai nel repository.

## Regole di Google Play da mantenere

Dalla [guida alla qualità](https://developer.android.com/docs/quality-guidelines/wear-app-quality), controllate il 2026-12-26: scorrere verso destra chiude (WO-V3), pulsanti di almeno 48 dp (WO-V2), testi necessari di almeno 12 sp che seguono la dimensione scelta (WO-V14, WO-V1), avvio con l'icona su nero (WO-V15). I pulsanti si misurano su uno schermo di 192 dp: sono 94 unità di disegno su 400, più 3 per lato che si possono toccare.

## Installare sull'orologio

Per il collegamento, le app su telefono e orologio devono avere la stessa firma. Gli APK di prova usano tutti la chiave di prova di Expo (`apps/mobile/android/app/debug.keystore`): quella di caricamento serve solo per gli AAB di Google Play.

Orologio e computer sulla stessa rete Wi-Fi. Sull'orologio: Impostazioni → Info sull'orologio → Informazioni software → sette tocchi su «Versione software»; poi Opzioni sviluppatore → Debug ADB e Debug wireless → Associa nuovo dispositivo.

```bash
adb pair INDIRIZZO:PORTA        # quelli della schermata di associazione, poi il codice
adb connect INDIRIZZO:PORTA     # quelli della schermata «Debug wireless»
adb -s INDIRIZZO:PORTA install koollector-orologio-1.1.1.apk
```
