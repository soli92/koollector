# Credenziali e contratto dell'API

Decisioni che guidano l'apertura dell'API ad altri applicativi e ad agenti (EP-035, dalla versione
1.5.0). **Che cosa esiste oggi** è nella sezione qui sotto. Gli agenti hanno strumenti pronti: [mcp.md](mcp.md).
Le collezioni condivise sono decise ma non attive.

## Che cosa c'è

- L'utente crea e revoca le credenziali nell'app, da Profilo › Accessi alla collezione. Al massimo 10 attive.
- Ognuna legge la sola collezione personale di chi l'ha creata, per 90 giorni.
- Legge con `collectionCards(after)`. Se creata con «Leggere e modificare» (`canWrite`), scrive con `pushEvents`,
  solo nella sua collezione; nel registro `sync_events` il dispositivo è l'ID della credenziale. Il permesso non si
  cambia dopo la creazione. Tutte le altre operazioni, salvo `health`, rispondono
  `FORBIDDEN`: una credenziale non è mai trattata come una sessione, quindi anche un'operazione aggiunta in
  futuro nasce vietata. Un test le prova tutte.
- Se creata con il permesso sui mazzi (`canReadDecks`), li legge solo dagli strumenti MCP: [mcp.md](mcp.md).
- `collectionCards` restituisce le carte possedute adesso, 500 righe per pagina. Si ripete con `after` uguale a
  `nextAfter` finché è `null`. Se `version` cambia tra due pagine, si ricomincia dalla prima.
- Tra più modifiche della stessa carta vale quella che terrebbe l'app: `updatedAt` più recente; a parità, la
  prima arrivata.
- `collectionHistory(before, oracleId)` elenca le modifiche alle quantità, dalla più recente, con chi le ha fatte:
  l'app o una credenziale, indicata per nome anche se revocata. La legge solo una sessione dell'app, non una
  credenziale; gli agenti hanno `collection_changes`. Il legame è `changes.source_event_id`; le modifiche precedenti a `prod-008` non hanno origine.
- Codice: `apps/api/src/graphql/credentials.ts`; tabella: `scripts/prod-006-api-tokens.sql`.

Ogni decisione ha uno stato: **confermata**, se l'ha approvata il titolare del prodotto (2026-12-24, domande in
`management/questions.md` della factory); **tecnica**, se è una scelta di progetto.

## Punto di partenza

| Aspetto | Com'è oggi | Dove |
|---|---|---|
| Accesso | `Authorization: Bearer <JWT>`, valido 24 ore, ottenuto con Google | `apps/api/src/auth/` |
| Senza sessione | HTTP 401, codice `UNAUTHENTICATED`, prima di leggere il corpo | `public-app.ts` |
| Permessi | ruolo per collezione: `owner` e `member` scrivono, `viewer` legge | `graphql/access.ts` |
| Collezione altrui o inesistente | stesso errore, `FORBIDDEN`, per non rivelare quali ID esistono | `graphql/access.ts` |
| Operazioni di sincronizzazione | `health`, `pullChanges`, `createCollection`, `pushEvents` | `graphql/typeDefs.ts` |
| Limiti | 500 eventi per richiesta, 1 MB di corpo, 300 token GraphQL, 200 variazioni per pagina | `public-app.ts`, `resolvers.ts` |
| Introspezione | spenta: il contratto si legge in questa cartella | `public-app.ts` |
| Database | il ruolo `koollector_api` non può cancellare né riscrivere le modifiche | `scripts/prod-002-sync.sql` |

## Credenziali

| Decisione | Valore | Stato |
|---|---|---|
| Forma | 32 byte casuali in base64url, con prefisso `kl_`; nessuna informazione all'interno | tecnica |
| Sul server | solo l'impronta SHA-256; il valore si vede una volta, alla creazione | tecnica |
| Ambito | `read` oppure `write` (che comprende `read`), per una sola collezione | confermata, Q_033 |
| Durata | 90 giorni | confermata, Q_033 |
| Rinnovo | si crea una nuova credenziale con la stessa configurazione e si revoca la vecchia | confermata, Q_033 |
| Revoca | dall'app, con effetto dalla richiesta successiva | confermata, Q_033 |
| Accesso effettivo | il minore tra l'ambito della credenziale e il ruolo attuale del titolare | tecnica |
| Vietato a ogni credenziale | creare, rinnovare o revocare credenziali; creare collezioni; gestire membri | confermata, Q_033 |
| Interfaccia MCP per agenti | attiva, con le stesse credenziali: [mcp.md](mcp.md) | confermata, Q_037 |

SHA-256 senza sale basta perché il valore è casuale e lungo 256 bit: non si può indovinare per tentativi,
come accadrebbe con una password. Una credenziale opaca, al contrario di un JWT, si può revocare subito.

La credenziale viaggia nella stessa intestazione del JWT, `Authorization: Bearer kl_…`. Il prefisso
distingue i due percorsi; quello del JWT non cambia, quindi le app installate non se ne accorgono.

## Ognuno vede solo il suo

Regola confermata, valida per app, applicativi e agenti, qualunque sia la strada (API o MCP):

- senza credenziale non si legge nulla, a parte `health`;
- una credenziale appartiene a un utente e apre solo la collezione indicata, se quell'utente vi ha ancora accesso;
- **non esiste una credenziale che vede tutto**, nemmeno per la manutenzione;
- chiedere la collezione di un altro dà `FORBIDDEN`, lo stesso errore di una che non esiste;
- il server MCP non ha una credenziale propria: usa quella di chi si collega e le stesse funzioni dell'API.

Lo dimostrano test con due utenti, per l'API (`credentials.test.ts`) e per MCP (`mcp.test.ts`).

## Scritture

`pushEvents` vale anche per le credenziali `write`, con le stesse regole dell'app:

- `payload.quantity` è la **quantità finale**, mai una differenza; 0 significa carta tolta;
- vince il `payload.updatedAt` più recente, non l'ordine di arrivo. Il formato è quello di
  `Date.toISOString()`, per esempio `2026-12-24T09:30:00.000Z`: l'app confronta le date come testo;
- ripetere un `eventId` non ha effetto e risponde `ACKED` con motivo `duplicate`.

### Controllo del contenuto

**Attivo** (`apps/api/src/graphql/events.ts`). Senza, una carta priva di `name` verrebbe registrata, ma sul telefono l'archivio la rifiuta
(`NOT NULL`), la pagina non si applica e il cursore non avanza: **la sincronizzazione di quella
collezione si fermerebbe per tutti, a ogni tentativo**, e il registro non si può correggere.

Il server rifiuta quindi il singolo evento (`FAILED`, con il motivo) se:

| Campo | Regola |
|---|---|
| `entityType`, `op` | solo `owned_cards` e `UPSERT` |
| `payload.cardId` | UUID, uguale a `entityId` |
| `payload.name` | testo da 1 a 300 caratteri |
| `payload.quantity` | intero da 0 a 9999 |
| `payload.updatedAt` | formato esatto qui sopra; al massimo 5 minuti nel futuro |
| `payload.oracleId` | UUID; può mancare, come nell'app 1.1.0 |
| gli altri campi noti | testo fino a 1000 caratteri, o assenti; quelli sconosciuti si conservano |

Il limite sul futuro serve perché una data del 2099 vincerebbe su ogni modifica successiva fatta a mano.
Per le sessioni dell'app la regola sulla data non si applica: un telefono con l'orologio sbagliato perderebbe
la sincronizzazione. Le altre regole valgono per tutti: il 2026-12-27 le rispettavano tutte le 1336 modifiche
già registrate online.

## Limiti

| Limite | Valore | Stato |
|---|---|---|
| Frequenza | 60 richieste al minuto e 1000 al giorno per credenziale | confermata, Q_034 |
| Oltre il limite | HTTP 429, codice `RATE_LIMITED`, intestazione `Retry-After` in secondi | tecnica |
| Se Vercel si satura | si sospendono tutte le credenziali, mai l'app: [protezioni.md](protezioni.md) | confermata, Q_034 |
| Altri limiti | quelli del punto di partenza, uguali per app e credenziali | tecnica |

Il conteggio sta nella riga della credenziale, non in memoria: su Vercel ogni istanza ha la propria. Minuti e
giorni sono quelli dell'orologio (UTC), quindi a cavallo di due minuti possono passare fino a 120 richieste.

## Dove tenere il segreto

- Solo in una variabile d'ambiente o nell'archivio dei segreti della piattaforma. Nella factory si chiama
  `KOOLLECTOR_API_TOKEN`.
- Mai in un file versionato, in un indirizzo, in un log o in una chat. Gli esempi usano `kl_…`.
- Se compare dove non deve: **revocarla subito**, crearne una nuova e controllare le modifiche fatte nel
  frattempo. Cancellare il messaggio o il commit non basta.

## Errori

| Codice | HTTP | Quando | Riprovare? |
|---|---|---|---|
| `UNAUTHENTICATED` | 401 | credenziale assente, sconosciuta, scaduta o revocata; il motivo non si distingue | no |
| `FORBIDDEN` | 200 | collezione non accessibile, ambito insufficiente, operazione vietata | no |
| `BAD_USER_INPUT` | 200 | richiesta non valida, per esempio più di 500 eventi | no, va corretta |
| `RATE_LIMITED` | 429 | limite di frequenza | sì, dopo `Retry-After` |
| `SUSPENDED` | 503 | accessi esterni sospesi; l'app funziona | sì, più tardi |
| `INTERNAL_SERVER_ERROR` | 200 | guasto del server | sì, con lo stesso `eventId` |

I codici con HTTP 200 stanno in `errors[].extensions.code`, come prevede GraphQL. `RATE_LIMITED` è nuovo; gli
altri esistono già. Un evento rifiutato non fa fallire gli altri: l'esito di ciascuno è in `acks`.

## Versioni

Il contratto avrà un numero di versione restituito dall'API (TSK-662). Aggiungere campi o operazioni non lo
cambia; togliere o cambiare significato sì, e la versione precedente resta servita. Proposta: per 180 giorni,
da confermare. Le app già installate devono continuare a sincronizzare senza aggiornarsi (TSK-688).
