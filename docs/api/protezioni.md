# Protezioni degli accessi esterni

Valgono per le credenziali, cioè programmi e assistenti (API e MCP). L'app non è mai toccata.

## Interruttore

Sospende **tutte** le credenziali, di ogni utente, con effetto dalla richiesta successiva. Rispondono 503,
codice `SUSPENDED`. Non le revoca: alla riattivazione funzionano di nuovo. Per un solo codice basta la revoca
nell'app.

**Quando:** Vercel o il database sono al limite, oppure c'è un abuso che non si riesce a fermare in altro modo.
**Chi decide:** il titolare del prodotto. **Chi esegue:** il titolare, dall'editor SQL di Supabase, oppure una
sessione su sua richiesta. L'API può solo leggere l'interruttore.

```sql
update koollector.api_settings set credentials_suspended = true;   -- sospende
update koollector.api_settings set credentials_suspended = false;  -- riattiva
```

**Controllo:** `https://koollector-api.vercel.app/health` risponde `ok`, l'app sincronizza una modifica e un
assistente riceve l'avviso di sospensione.

L'interruttore è nel database e non in una variabile di Vercel, perché una variabile richiede una nuova
pubblicazione. Ogni richiesta sospesa costa ancora una chiamata e tre istruzioni brevi. Se il problema è il database
stesso, si ferma tutto il traffico da Vercel, app compresa: l'app continua a funzionare sul telefono e
sincronizza dopo.

## Registro

`api_access_log`: una riga per credenziale, ora, operazione ed esito, con quante volte e quando l'ultima. Così un
abuso continuo occupa poche righe.

| Esito | Significato |
|---|---|
| `ok` | richiesta riuscita |
| `refused` | richiesta non valida o vietata, oppure carta non trovata |
| `error` | guasto del server |
| `rate_limited`, `suspended` | fermata prima di leggere la richiesta |
| `revoked`, `expired` | codice non più valido, ancora in uso da qualcuno |

- L'operazione è il nome del campo GraphQL o dello strumento (`mcp:search_collection`), oppure `invalid` se la richiesta GraphQL
  non è valida. Mai il segreto né le carte.
- Un codice sconosciuto non lascia traccia: non ha un titolare, e chiunque potrebbe riempire il registro.
- Non compaiono il collegamento MCP, l'elenco degli strumenti e le chiamate con parametri che il protocollo rifiuta.
- Se il registro non si scrive, la richiesta prosegue e l'errore va nei log.
- Le modifiche hanno il loro autore in `changes.source_event_id`.

```sql
select t.name, l.* from koollector.api_access_log l
join koollector.api_tokens t on t.id = l.token_id order by last_at desc limit 50;
```

**Conservazione:** le righe spariscono con l'account. L'API non può cancellarle. Se crescono troppo, il titolare
toglie quelle vecchie: `delete from koollector.api_access_log where hour < now() - interval '90 days';`

## Avviso

In Profilo › Accessi alla collezione un codice è segnalato per 7 giorni se ha superato il limite di frequenza (60
richieste al minuto o 1000 al giorno) oppure ha avuto almeno 20 richieste rifiutate o fallite nella stessa ora.
È solo un avviso: revoca la persona.
