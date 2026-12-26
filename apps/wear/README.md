# Koollector per orologio

Segnapunti per orologi con Wear OS 3 o successivo (Galaxy Watch4 in poi, Pixel Watch): un solo orologio tiene i punti di tutto il tavolo, da 2 a 6 giocatori. Funziona senza telefono e senza rete.

App nativa in Kotlin, separata da `apps/mobile` perché React Native non gira su Wear OS. Ha lo stesso `applicationId` dell'app per telefono, così su Google Play è la stessa app; i suoi `versionCode` partono da 1 000 001.

| File | Cosa contiene |
|---|---|
| `Game.kt` | regole, le stesse di `apps/mobile/src/game/game.ts` |
| `Table.kt` | schermate, tocchi e «Annulla», senza Android |
| `ScoreView.kt` | disegno, tocco, ghiera, lettori di schermo |
| `Store.kt` | partita salvata sull'orologio |
| `MainActivity.kt` | vibrazione, tasto indietro, schermo a basso consumo |

## Comandi

Servono JDK 17+ e Android SDK 36 (`sdk.dir` in `local.properties`). Da `apps/wear`:

```bash
./gradlew testReleaseUnitTest   # regole e schermo simulato; immagini in app/build/schermate
./gradlew assembleRelease       # APK; senza chiave resta non firmato
./gradlew bundleRelease         # AAB per Google Play
```

Per firmare: `KOOLLECTOR_KEYSTORE`, `KOOLLECTOR_KEY_ALIAS` e `KOOLLECTOR_KEYSTORE_PASSWORD` nell'ambiente. La chiave non va mai nel repository.

## Installare sull'orologio

Orologio e computer sulla stessa rete Wi-Fi. Sull'orologio: Impostazioni → Info sull'orologio → Informazioni software → sette tocchi su «Versione software»; poi Opzioni sviluppatore → Debug ADB e Debug wireless → Associa nuovo dispositivo.

```bash
adb pair INDIRIZZO:PORTA        # quelli della schermata di associazione, poi il codice
adb connect INDIRIZZO:PORTA     # quelli della schermata «Debug wireless»
adb -s INDIRIZZO:PORTA install koollector-orologio-1.0.0.apk
```
