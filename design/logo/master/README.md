# F3: master «Nove tasche»

`costruisci.py` genera i file in `svg/`. Disegno fatto da un agente, non a mano come chiede la procedura: la prova del contributo umano è più debole, se un giorno il marchio va registrato.

| Misura | Valore (u = 1/24 del lato) |
|---|---|
| Tasca | 5 × 7 u, raggio 0,8 u |
| Luce fra le tasche | 1 u |
| Inclinazione delle due carte di destra | 3 u |
| Punto | diametro 3,2 u |
| Area di rispetto | 4 u per il segno, 5 u con la scritta (scelta, non misurata) |

- **Perché inclinate:** con le tasche dritte il segno si leggeva «H» (`varianti.png`, V0).
- **Sotto i 40 px** si usano `mark-32`, `mark-24` e `mark-16`, ridisegnate su pixel interi. A 16 px il punto non c'è.
- **Firma:** «Soli» non scende sotto i 20 px di altezza, come vuole il marchio Soli. Il logo orizzontale con firma va quindi usato da 93 px di altezza in su; sul telefono si usa quello verticale, da 240 px.
- **Caratteri:** DM Sans Bold per il nome, Inter SemiBold per «powered by», entrambi OFL e convertiti in tracciati.
- **Licenza:** i loghi non rientrano nella licenza MIT del codice.

Prove tecniche in `prove-g3.png`: favicon, icona, maschera tonda, sfocatura, cerchio di sicurezza e grande formato. Le ha guardate chi ha disegnato il segno: manca la revisione separata chiesta dal gate G3.
