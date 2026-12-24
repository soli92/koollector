# F3: master «Drago con la cresta»

Un drago arrotolato a spirale attorno alla carta che custodisce. `costruisci.py` genera i file in `svg/`. Disegno fatto da un agente, non a mano come chiede la procedura: la prova del contributo umano è più debole, se un giorno il marchio va registrato.

| Misura | Valore (griglia da 100 unità, poi portata a 24) |
|---|---|
| Corpo | 13, angoli 14 fuori e 4 dentro |
| Stacchi | da 4,5 a 5,5 |
| Carta | 19 × 21, raggio 3,5 |
| Cresta | tre punte da 7,5, passo 14 |
| Area di rispetto | 1/6 del lato (scelta, non misurata) |

- **Perché guarda a sinistra:** rivolto a destra si leggeva «G» o «6».
- **Sotto i 40 px** si usano `mark-32`, `mark-24` e `mark-16`. A 24 px sparisce l'occhio, a 16 px anche cresta e coda.
- **Colori:** il drago usa `currentColor`, la carta `--koollector-dot`; se manca, prende il colore del drago.
- **Firma:** «Soli» non scende sotto i 20 px di altezza, come vuole il marchio Soli. Il logo orizzontale con firma va usato da 93 px di altezza in su, quello verticale da 240 px.
- **Caratteri:** DM Sans Bold per il nome, Inter SemiBold per «powered by», entrambi OFL e convertiti in tracciati.
- **Licenza:** i loghi non rientrano nella licenza MIT del codice.

Il segno precedente, «Nove tasche», è in `../archivio-nove-tasche/`.
