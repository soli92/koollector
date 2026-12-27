# Accesso per gli agenti (MCP)

Un assistente legge e modifica la collezione con strumenti pronti, senza costruire le chiamate all'API.
Indirizzo: `https://koollector-api.vercel.app/mcp` (Streamable HTTP, protocolli 2025 e 2026).

## Collegarsi

1. Nell'app, Profilo › Accessi alla collezione: si crea un accesso, «Solo leggere» o «Leggere e modificare».
2. Nell'assistente si aggiunge l'indirizzo e si dà il codice come `Authorization: Bearer kl_…`.
   - **Claude** (web, telefono, computer): connettore personalizzato, accesso con chiave API inviata come
     «Authorization: Bearer».
   - **Claude Code:** `claude mcp add --transport http koollector <indirizzo> --header "Authorization: Bearer ${KOOLLECTOR_API_TOKEN}"`.

Il codice va solo nelle impostazioni dell'assistente, mai in chat. Un accesso per ogni assistente: così lo storico
dice chi ha fatto che cosa e se ne revoca uno senza toccare gli altri.

## Strumenti

| Strumento | Che cosa fa | Accesso |
|---|---|---|
| `search_collection` | carte per nome, anche tradotto, o edizione; senza filtri tutta la collezione; 100 per volta | tutti |
| `collection_changes` | modifiche alle quantità, anche solo dopo una certa `version` | tutti |
| `preview_changes` | che cosa cambierebbe, senza cambiare nulla; restituisce il codice di conferma | che modifica |
| `apply_changes` | applica le modifiche dell'anteprima | che modifica |

Le quantità sono sempre finali; 0 toglie la carta. Al massimo 50 carte per volta. Una carta nuova si indica con
edizione, numero e lingua, oppure con il solo nome: in quel caso resta senza edizione. Se una carta non si trova o
il nome non corrisponde al numero, non si prepara nulla.

## Conferma

Il codice di `preview_changes` è una firma di: accesso, carte, quantità di prima e quantità di dopo. Vale da 15 a 30
minuti. `apply_changes` rifà il calcolo: se la collezione è cambiata o la richiesta è diversa, rifiuta. Il server
non conserva nulla e ripetere la stessa richiesta non ha effetto. Dopo la scrittura rilegge la collezione e
segnala le carte che non risultano come chieste.

**Limite.** Il codice prova che l'agente ha chiesto l'anteprima, non che una persona l'abbia letta. Il sì della
persona dipende dall'assistente: le istruzioni lo chiedono e `apply_changes` è dichiarato come strumento che
modifica, così un assistente come Claude può chiedere il permesso prima di usarlo. Per questo conviene non
autorizzarlo «sempre».

## Isolamento e segreti

- Si entra solo con una credenziale: assente, scaduta, revocata o una sessione dell'app danno 401.
- Il server MCP non ha una credenziale propria. Ogni richiesta costruisce i suoi strumenti per l'accesso di chi
  chiama; tra una richiesta e l'altra non resta nulla.
- Legge e scrive con le stesse funzioni dell'API (`collectionCards`, `collectionHistory`, `pushEvents`), quindi con
  gli stessi controlli. Per questo sta in `apps/api/src/mcp/` e non in un'applicazione separata.
- Valgono i limiti delle credenziali: 60 richieste al minuto e 1000 al giorno. Collegarsi ne usa due o tre.
- `collection_changes` dice se una modifica viene dall'app o da un accesso, non il nome dell'accesso.
- A Scryfall arrivano solo nomi, numeri e ID delle carte da aggiungere.
