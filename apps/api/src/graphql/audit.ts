import type { Pool } from "pg";
import type { ApolloServerPlugin } from "@apollo/server";

import type { GqlContext } from "./resolvers.js";

/**
 * Registro dell'uso delle credenziali (docs/api/protezioni.md): chi, quando, che cosa e con quale esito.
 * Mai il segreto ne' le carte. Le modifiche hanno gia' il loro autore in `changes.source_event_id`.
 */
export type Outcome = "ok" | "refused" | "error" | "rate_limited" | "suspended" | "expired" | "revoked";

/** Se il registro non risponde la richiesta prosegue: e' nello stesso database, che darebbe gia' errore. */
async function write(pool: Pool, sql: string, values: unknown[]) {
  try {
    await pool.query(
      `INSERT INTO api_access_log (token_id, hour, operation, outcome) ${sql}
       ON CONFLICT (token_id, hour, operation, outcome)
       DO UPDATE SET count = api_access_log.count + 1, last_at = now()`,
      values
    );
  } catch (e) {
    console.error("audit:", e);
  }
}

export const record = (pool: Pool, tokenId: string, operation: string, outcome: Outcome) =>
  write(pool, "VALUES ($1::uuid, date_trunc('hour', now()), $2, $3)", [tokenId, operation, outcome]);

/** Un codice sconosciuto non lascia traccia: non si sa di chi sia, e chiunque potrebbe riempire il registro. */
export const recordInactive = (pool: Pool, tokenHash: string) =>
  write(
    pool,
    `SELECT id, date_trunc('hour', now()), 'access',
       CASE WHEN revoked_at IS NOT NULL THEN 'revoked' ELSE 'expired' END
     FROM api_tokens WHERE token_hash = $1`,
    [tokenHash]
  );

/** Un esito per richiesta GraphQL. I nomi sono quelli dei campi, non quello scelto da chi chiama. */
export const auditPlugin: ApolloServerPlugin<GqlContext> = {
  async requestDidStart() {
    return {
      async willSendResponse({ contextValue, operation, response }) {
        const { credential, pool } = contextValue;
        if (!credential) return;
        const fields = (operation?.selectionSet.selections ?? []).flatMap((s) =>
          s.kind === "Field" ? [s.name.value] : []
        );
        const errors = response.body.kind === "single" ? response.body.singleResult.errors : undefined;
        const failed = errors?.some((e) => e.extensions?.code === "INTERNAL_SERVER_ERROR");
        await record(
          pool,
          credential.id,
          [...new Set(fields)].sort().join(",").slice(0, 200) || "invalid",
          failed ? "error" : errors?.length ? "refused" : "ok"
        );
      },
    };
  },
};
