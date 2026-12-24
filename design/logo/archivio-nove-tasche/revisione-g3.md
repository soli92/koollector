# Revisione G3: master «Nove tasche»

Fase F3, gate G3 (verifica tecnica). Revisore separato: non ha disegnato il segno. Data: 2026-12-24.
Oggetto: `master/svg/*`, le immagini in `apps/mobile/assets/images/`, l'uso in `components/logo.tsx` e `app/login.tsx`.
Colore: Vinaccia (fondo `#6A1B3F`, segno `#FFF1F5`, punto `#FF9A6B`).

## Verdetto: conditional

Il segno regge quasi tutte le prove e nessun criterio di Rand scende a 1. Restano un punto serio (16 px) e alcune correzioni piccole. Si può procedere a F4 solo dopo la correzione 1.

## 0. Metodo e limiti

- Ho rifatto i rendering io, con Chromium (DPR 1) e PIL, e li ho guardati. Cartella di lavoro: `/tmp/claude-0/s/168353540888/scratchpad/g3-review/` (non fa parte del repo).
- T1: 8 distrattori disegnati da me (K a stanghetta, K a tondi, K a quadrati, K a cerchi, K a chevron, K a tessere dritte con e senza punto, H a tessere), in ordine casuale, a 16 e 32 px, su chiaro e scuro. Ho misurato anche la somiglianza in pixel (IoU).
- Il giudizio di riconoscibilità è mio, non un test con persone, e non è cieco. T10 è una striscia di tab simulata, non un browser con favicon vera.
- T9: l'ho calcolato io (formula WCAG) sulle coppie di `colore/proposte.py` e ho rieseguito `themes.test.ts` (3 test su 3 passano).

## 1. Esiti dei test

| Test | Esito | Evidenza |
|---|---|---|
| T1 16/32 tra distrattori | **limite** | A 32 px si distingue: tessere, braccia inclinate e punto. A 16 px sta dentro la nuvola delle K a blocchi (IoU 0,48-0,66, media fra distrattori 0,58); le braccia inclinano solo di 2 px. Si legge «K», ma come disegno a puntini. |
| T2 icona 48/64/128 | **passa** | `icon.png`: segno 484×599 px su 1024 (58,5%), distanza massima dal centro 380 px (limite maskable 410). Gli spazi di 1 u a 48 px sono 1,2 px e reggono. |
| T3 avatar 40/80/160 | **passa** | Forma intatta in cerchio e quadrato, chiaro e scuro. A 40 px il punto è piccolo ma staccato. |
| T4 monocromo | **passa** | 1 `<path>` e 1 `<circle>`, nessuno stroke, nessun filtro. Il punto non porta informazione che manchi al segno. |
| T5 squint 80-160 | **passa** | La K a tre colonne resta riconoscibile. |
| T6 blur | **limite** | A lato/16 regge. A lato/8 diventa una macchia grigia: a 64 e 128 px si intuisce ancora la K, a 32 px no, e il punto sparisce. |
| T7 grande formato | **passa** | 1000 px: archi puliti, nessuna gobba. Angoli aguzzi delle braccia raccordati con raggio 0,8 u. |
| T8 zona sicura | **passa** | `icon.png` 380 ≤ 410. Foreground Android: 268 px, dentro i 312 px della zona al 61% (vedi problema 2). |
| T9 contrasto | **passa** | Segno su fondo 10,4:1; punto su fondo 5,5:1; punto `#A32A5C` su bianco 6,9:1; punto `#F0709F` su `#0B0F14` 6,9:1. Nell'app, testo e primario su fondo sono ≥ 4,5:1 in tutti i 12 temi (test eseguito). |
| T10 tab chiara e scura | **passa** | Leggibile a 16 e 32 px, ma a 16 px sembra una griglia di quadrati con due trattini. |
| T11 pixel | **passa** | Grigi su pixel non vuoti: 16 px 15%, 24 px 21%, 32 px 23%. Tessere sulla griglia intera. I grigi sono solo diagonali, angoli e il punto (a 32 px il punto ha centro intero e raggio 2,5: bordo a mezzo pixel). |
| Vettoriale | **passa** | Master: coordinate decimali (0,5; 0,8), contorni chiusi, nessuna sovrapposizione. Small: coordinate intere. Il punto è un `<circle>`, non un tracciato: il README dice «solo tracciati pieni», va corretto. |

## 2. Letture sbagliate e distintività

- **H**: risolta dall'inclinazione delle braccia (V0 dritta si legge H).
- **K con due punti («K:»)**: il punto sta nella bocca della K e si può leggere come due punti o puntino finale. Rischio basso, ma da chiedere nel test dei 5 secondi.
- **iK / IK / «K Koollector»**: la tessera in mezzo accanto allo stelo fa «iK»; e il segno K davanti a una scritta che comincia per K dice la K due volte (`logo.svg`, `logo-soli.svg`). Rischio medio-basso.
- **Griglia di app / tessere Windows**: tre colonne di rettangoli con celle vuote ricordano l'icona «tutte le app». È il rischio di genericità più reale; il punto e le braccia inclinate sono ciò che lo toglie.
- **Freccia, play, QR, omino**: non emergono a 48 px o più. A 16 px, il disegno a puntini può ricordare un codice o il braille.
- **«Koolector», «Collector», «Kool», «Kollector»**: la scritta in DM Sans Bold si legge «Koollector» senza ambiguità.
- **Marchi noti, solo ipotesi da verificare in TMview ed EUIPO (classi 9, 42, 41, 28)**: marchi a K geometrica in ambito software (Kotlin, Klaviyo, Kinsta); marchi a griglia di tessere (Windows, «Google apps»); app Magic di collezione (Moxfield, Archidekt, ManaBox, Deckbox, Delver Lens, Cardsphere, TCGplayer). Non ho potuto consultare le banche dati.

## 3. Griglia dei 7 criteri di Rand (1-3)

| Criterio | Punti | Motivo |
|---|---|---|
| Distintività | **2** | Tessere inclinate e punto danno un segno proprio da 32 px in su; a 16 px si confonde con altre K a blocchi; il genere «griglia» è comune. |
| Visibilità | **3** | Sagoma compatta, regge squint, blur lato/16 e tab. |
| Usabilità | **2** | Funziona in un colore, ma servono 4 master (24, 32, 16 e grande) e l'icona Android è troppo piccola. |
| Memorabilità | **2** | Si descrive («K fatta di carte, con un punto»), ma l'idea «carte» passa solo con spiegazione. |
| Universalità | **2** | Letture alternative («iK», app-grid, «K:»), nessuna grave. |
| Durabilità | **3** | Geometria semplice, nessun effetto, nessuna moda. |
| Atemporalità | **2** | Il punto accento sa di marchio tech; la griglia di tessere è un gesto di questi anni. |

Nessun criterio a 1: passa il requisito del gate.

## 4. Problemi, in ordine di gravità

**1. Alta: a 16 px la K è un disegno a puntini (`mark-16.svg`, `favicon.png`).**
Evidenza: `px-all-x10.png` e `t1-chiaro-c.png` nella cartella di lavoro. Le braccia inclinano di 2 px su 4, la K si regge sullo stelo a tre quadrati; il punto manca; la lettura è vicina a un codice a puntini. Il brief chiede un favicon dedicato a 16 e 32 px.
Correzione: a 16 px portare l'inclinazione da 2 a 3 px (4,5 u) e mantenere le braccia larghe 4 px. Braccio alto: (11,1) (15,1) (12,5) (8,5). Braccio basso: (8,11) (12,11) (15,15) (11,15). Tasche e spazi invariati. Poi rifare T1 e T10 e il test dei 5 secondi in F4 anche a 16 px.

**2. Media: l'icona Android è più piccola del dovuto (`android-icon-foreground.png`, `android-icon-monochrome.png`).**
Evidenza: segno 342×423 px, cioè 41% dell'altezza; distanza massima dal centro 268 px contro 312 px consentiti. `icon.png` e `splash-icon.png` hanno invece il 58,5%. Con il segno al 41%, uno spazio di 1 u vale circa 0,9 px a 48 dp: si chiude.
Correzione: ingrandire il segno di 1,12 volte (ca. 383×474 px, distanza massima 300 px) e rifare la prova con maschera tonda e l'icona monocroma.

**3. Media: «Soli» è esattamente al limite dei 20 px (`logo.tsx`).**
Evidenza: a 312 pt di larghezza «Soli» è alto 20 px (misurato sul raster). La larghezza si restringe con `maxWidth: 100%`: con un telefono da 320 dp e `padding: 24`, il logo è 272 pt e «Soli» scende a 17,4 px, contro la regola del marchio Soli.
Correzione: o si riduce il padding laterale (non basta da solo), o sotto 312 pt si usa il lockup orizzontale compatto con firma, o si dichiara nel README la soglia a 312 pt e si accetta il caso dei telefoni stretti. Meglio la seconda strada.

**4. Media: la K del segno e la K della scritta (`logo.svg`, `logo-soli*.svg`).**
Il segno è una K e la scritta comincia con K: «K Koollector». Non è un errore tecnico. Correzione: decidere in F4 se la ripetizione disturba (test di descrizione); se sì, nel lockup orizzontale usare solo la scritta con il segno come icona sola.

**5. Bassa: favicon 16/32 non consegnati come file dell'app.**
`favicon.png` è un solo file da 48 px (scalato dal master, bordi sfumati). Esportare `favicon-16.png` e `favicon-32.png` dai master piccoli su tessera Vinaccia e puntare `app.json` > `web.favicon` al 32 px.

**6. Bassa: il punto con `var(--koollector-dot, currentColor)` (`mark.svg`).**
Caricato come `<img>`, o in strumenti che non leggono le variabili CSS, il punto diventa del colore del segno. È un degrado accettabile ma va scritto nel README, insieme alla correzione «solo tracciati pieni, più un cerchio».

**7. Bassa: la prova di T10 è simulata.** Va rifatta su un browser vero con la favicon vera, dopo la correzione 5.

## 5. Cosa non ho potuto verificare

- Anteriorità in TMview ed EUIPO: nessun accesso, solo ipotesi nella sezione 2.
- Test con persone (5 secondi, scelta forzata): è F4.
- Icona sul telefono reale (launcher Android, tema monocromo, splash scuro): non provata.
- Il verso dei contorni (antiorario/orario) non è stato verificato con un lint mio.
- Disegno a mano: il README dichiara che il master è stato fatto da un agente, non a mano; la procedura lo chiede a mano. Non è un difetto tecnico, ma incide sulla prova del contributo umano.
