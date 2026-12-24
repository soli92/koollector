# Revisione G3: drago a spirale attorno alla carta

Revisore separato, non ha disegnato il segno. Ho guardato solo gli SVG in `svg/`, con i miei rendering a 16, 24, 32, 48, 180 e 700 px, in colore, solo nero, negativo, sfocato, in ritaglio tondo e accanto alla scritta.

**Verdetto: conditional.** Il segno è distintivo e tiene bene in nero e in ritaglio tondo. Ma sotto i 40 px non si legge come drago, e il tracciato ha tre punti fragili da correggere prima di chiudere G3.

## Cosa ho visto
- A 180 px e più: si vede un drago con corna, muso e cresta, avvolto attorno alla carta. Il segno è chiaro.
- A 48 px: la testa si legge ancora, l'occhio è un puntino.
- A 32 px: testa e cresta restano, ma l'insieme è una spirale quadrata con un becco.
- A 24 px: manca l'occhio, il segno è una «a» con un becco.
- A 16 px: è una «a» minuscola con un gancio. Il drago non c'è più.
- Solo nero e negativo: reggono. La carta, se ha lo stesso colore del drago, resta un quadrato pieno in un foro, e va bene. Con la carta del colore dello sfondo sparisce: non usare quella variante.
- Ritaglio tondo Android (segno al 61%): intatto, corna comprese.
- Sfocatura: a 32 px resta una macchia con la sagoma quadrata; a 64 px la testa si fonde con la spirale; a 128 px regge.
- Vicinanza alla scritta: le punte della cresta puntano verso la «K», ma lo spazio (5,8 su 24) basta. Su chiaro e su scuro i colori danno contrasto buono.

## Letture sbagliate
| Lettura | 16-24 px | 32-48 px | 100 px e più |
|---|---|---|---|
| lettera «a» o chiocciola «@» | molto probabile | probabile | poco |
| «G» o «6» | poco (la testa è a sinistra) | poco | no |
| capra o gazzella (muso lungo, corna all'indietro) | no | possibile | possibile: le corna sono sottili e lisce |
| glifo azteco o greca quadrata | possibile | possibile | possibile: spirale quadrata più testa di profilo |
| serpente | poco | poco | poco |

Simboli offensivi o religiosi: non ne ho trovati. Le tre punte non evocano croci né svastiche. Come ipotesi, non verificata: la spirale quadrata ricorda la greca di molte decorazioni, ma non un simbolo preciso. Per i marchi simili (settore carte, draghi, spirali) restano valide le sole ricerche già elencate in `esplorazione-2/direzioni.md`. Io non ho cercato nulla nelle banche dati.

## Criteri di Rand (1-3)
| Criterio | Punti | Motivo |
|---|---|---|
| Distintività | 3 | Drago spirale attorno a una carta: tra le icone di collezione è raro. |
| Visibilità | 2 | Netto da grande. Sotto i 32 px si perde la testa. |
| Usabilità | 2 | Nero, negativo e tondo reggono. Servono tre disegni diversi per le misure piccole. |
| Memorabilità | 2 | La sagoma quadrata è facile da ricordare; la leggo «drago» solo da 48 px in su. |
| Universalità | 2 | Il drago è comprensibile ovunque, ma la spirale quadrata può sembrare un glifo. |
| Durata | 3 | Forme piene e semplici, nessuna sfumatura. |
| Atemporalità | 2 | Le punte a sega e le corna sottili hanno un sapore da «mascotte di gioco». |

## Problemi (dal più grave)
1. **Alto. A 16 e 24 px il marchio è una «a».** Evidenza: rendering `mark-16` e `mark-24` ingranditi 8 volte. Correzione: non basta ridisegnare. A 16 px tenere la «a» come favicon è accettabile solo se si dichiara. Per la prova T1 serve il confronto con 4 distrattori, che io non ho fatto. A 24 px aggiungere la cresta in forma di 2 denti (sporgenza di 1 px sul lato destro) e un'unica corna: oggi `mark-24` ha 3 denti da 2 px troppo vicini.
2. **Alto. La coda finisce in una punta a spillo.** Evidenza: nel rendering a 700 px la punta in BODY a `Q61 76.5 59.5 74` ha larghezza zero. A 48 px sparisce, a 32 px è un segno sporco. Correzione: chiudere con un'estremità di almeno 3,5 unità: sostituire `Q67 63 62.5 74Q61 76.5 59.5 74Q55.5 64 54.5 55.5` con `Q67 63 63.5 72Q61 77 58.5 72Q55.5 64 54.5 55.5`.
3. **Medio. Lo spazio tra mascella e anello si stringe.** Evidenza: sotto la mascella, tra `(33 34)` e `(25 35,5)` e il bordo dell'anello a y 38,5, restano da 3,3 a 4,5 unità, contro i 4,5-5,5 dichiarati. A 24 px è circa 1 px e si chiude con la sfocatura. Correzione: alzare la mascella di 2 unità: `Q39.5 32 33 34Q23 35.5 18 28.5` diventa `Q39.5 30 33 32Q23 33.5 18 27`. Ricontrollare che il muso (`L7 27.3`) non si schiacci.
4. **Medio. Lettura «capra».** Evidenza: rendering a 700 px: muso lungo e due corna lisce all'indietro. Correzione: accorciare le corna a punte più tozze, per esempio punta da `37 -5` a `35 0` e da `54 -1` a `50 3`, e alzare la base del muso di 1,5 unità per fare una fronte. Non verificato a vista: va provato.
5. **Medio. Corna e occhio troppo sottili.** Le punte a `y -5` e `-1` escono dalla griglia da 100 e a 24 px misurano circa mezzo pixel. L'occhio è un triangolo da 8×7 unità: a 48 px è un punto. Correzione: occhio almeno 10×9 (`M30.5 14L20.5 18L28.5 21Z` diventa `M31 13L19.5 18L28.5 22Z`).
6. **Basso. `mark-24` non è su pixel interi.** Il README lo dichiara su pixel interi, ma il tracciato ha `1.5`, `0.5`, `7.3`, `9.5`, `15.5`. Il test T11 non può passare. Correzione: portare i punti a interi o mezzi pixel coerenti, oppure togliere l'affermazione dal README.
7. **Basso. La carta è piccola** (18×20,5 su 100): a 48 px è un quadratino. Tenerla: è la parte che dice «carta». Se si vuole più peso, 19×22 a `(30,55)` lascia ancora 5,5 verso la coda.

## Cosa non ho potuto verificare
- I test su persone (5 secondi, 4 su 5): vanno fatti da altri.
- Le banche dati TMview ed EUIPO e i quattro marchi USA elencati: non ho cercato.
- Il confronto T1 con distrattori e il confronto con la scritta in altri caratteri.
- La stampa e il grande formato oltre i 700 px. I nodi dei tracciati non li ho contati.
- Altri browser oltre al mio Chromium e i 12 temi.
- Le correzioni proposte ai punti 3, 4 e 5 sono coordinate calcolate a mano e non disegnate: vanno rese e riguardate.

Condizione per il pass: correzioni 1-3 fatte e nuovo rendering a 24, 32 e 48 px riguardato da me o da altro revisore.

## Correzioni applicate dopo la revisione (2026-12-24)

Fatte da chi ha disegnato il segno e riguardate a 24, 32, 48 e 300 px; il revisore non le ha rivalutate.

- Problemi 1 e 6: `mark-24` ridisegnato, con un corno, due punte e bordi del corpo su pixel interi.
- Problema 2: coda arrotondata. Problema 3: mascella alzata di 1,5 unità.
- Problemi 4 e 5: corna più corte e larghe, occhio più grande. Problema 7: carta 19 × 21.
- Accettato: a 16 px si legge «a». L'app non usa quella misura, la favicon parte da `mark-32`.
- Aperti: prova con le persone, T1 con distrattori, registri dei marchi.
