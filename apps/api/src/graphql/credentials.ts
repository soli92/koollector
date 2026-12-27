import { createHash, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { GraphQLError } from "graphql";

import { isUuid, requireCollectionAccess } from "./access.js";
import { record, recordInactive } from "./audit.js";

/**
 * Credenziali con cui un applicativo o un agente legge la collezione (docs/api/credenziali-e-contratto.md).
 * Leggono; se create con `canWrite` possono anche cambiare le quantita' con pushEvents.
 * Con `canReadDecks` leggono anche i mazzi, ma solo dagli strumenti MCP.
 */
export const PREFIX = "kl_";
const DAYS = 90;
const MAX_ACTIVE = 10;
const MAX_NAME = 60;
const PAGE = 500;
const PER_MINUTE = 60;
const PER_DAY = 1000;
/** Uso anomalo: limite superato, oppure questo numero di richieste rifiutate o fallite in un'ora. */
const MANY_REFUSED = 20;
const ALERT_DAYS = 7;

/** Chi entra con una credenziale: non e' una sessione, quindi le altre operazioni gli sono vietate. */
export type Credential = {
  id: string;
  ownerId: string;
  collectionId: string;
  canWrite: boolean;
  canReadDecks: boolean;
};

const refused = (code: string, message: string) =>
  new GraphQLError(message, { extensions: { code } });

const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

/** Che cosa ferma la richiesta: sospensione di tutte le credenziali, oppure limite superato. */
type Stop = { isSuspended: boolean; retryAfter: number | null };

/**
 * null se sconosciuta, scaduta o revocata: chi chiama non sa quale dei tre.
 * Conta la richiesta: `retryAfter`, in secondi, c'e' solo oltre il limite. Il conteggio sta nel database
 * perche' su Vercel ogni istanza ha la propria memoria.
 */
export async function findCredential(
  pool: Pool,
  secret: string
): Promise<(Credential & Stop) | null> {
  const { rows } = await pool.query<Credential & Stop>(
    `UPDATE api_tokens SET
       minute_count = CASE WHEN date_trunc('minute', last_used_at) = date_trunc('minute', now())
                      THEN minute_count ELSE 0 END + 1,
       day_count = CASE WHEN date_trunc('day', last_used_at, 'UTC') = date_trunc('day', now(), 'UTC')
                   THEN day_count ELSE 0 END + 1,
       last_used_at = now()
     WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
     RETURNING id::text, owner_id::text AS "ownerId", collection_id::text AS "collectionId",
       can_write AS "canWrite", can_read_decks AS "canReadDecks",
       (SELECT credentials_suspended FROM api_settings) AS "isSuspended",
       CASE
         WHEN day_count > ${PER_DAY} THEN
           ceil(extract(epoch FROM date_trunc('day', now(), 'UTC') + interval '1 day' - now()))::int
         WHEN minute_count > ${PER_MINUTE} THEN
           ceil(extract(epoch FROM date_trunc('minute', now()) + interval '1 minute' - now()))::int
       END AS "retryAfter"`,
    [hash(secret)]
  );
  const found = rows[0];
  if (!found) await recordInactive(pool, hash(secret));
  else if (found.isSuspended) await record(pool, found.id, "access", "suspended");
  else if (found.retryAfter) await record(pool, found.id, "access", "rate_limited");
  return found ?? null;
}

/** Vale per la collezione personale, che ha l'ID del suo utente. */
export async function createCredential(
  pool: Pool,
  userId: string,
  input: string,
  { canWrite = false, canReadDecks = false }: { canWrite?: boolean; canReadDecks?: boolean } = {}
) {
  const name = input.trim();
  if (!name || name.length > MAX_NAME) {
    throw refused("BAD_USER_INPUT", `Serve un nome da 1 a ${MAX_NAME} caratteri`);
  }
  const secret = PREFIX + randomBytes(32).toString("base64url");
  const { rows } = await pool.query<{ id: string; expires_at: Date }>(
    `INSERT INTO api_tokens (owner_id, collection_id, name, token_hash, can_write, can_read_decks, expires_at)
     SELECT $1::uuid, $1::uuid, $2, $3, $4, $5, now() + make_interval(days => ${DAYS})
     WHERE (SELECT count(*) FROM api_tokens
            WHERE owner_id = $1::uuid AND revoked_at IS NULL AND expires_at > now()) < ${MAX_ACTIVE}
     RETURNING id::text, expires_at`,
    [userId, name, hash(secret), canWrite, canReadDecks]
  );
  if (!rows[0]) throw refused("TOO_MANY_CREDENTIALS", `Al massimo ${MAX_ACTIVE} credenziali`);
  return { id: rows[0].id, secret, expiresAt: rows[0].expires_at.toISOString() };
}

/** Quelle non revocate, comprese le scadute: si vede perche' un applicativo ha smesso di funzionare. */
export async function listCredentials(pool: Pool, userId: string) {
  const { rows } = await pool.query<{
    id: string;
    name: string;
    can_write: boolean;
    can_read_decks: boolean;
    expires_at: Date;
    last_used_at: Date | null;
    limited_at: Date | null;
    refused_at: Date | null;
  }>(
    `SELECT id::text, name, can_write, can_read_decks, expires_at, last_used_at, a.limited_at, a.refused_at
     FROM api_tokens t
     CROSS JOIN LATERAL (
       SELECT max(at) FILTER (WHERE limited > 0) AS limited_at,
              max(at) FILTER (WHERE refused >= ${MANY_REFUSED}) AS refused_at
       FROM (
         SELECT max(last_at) AS at,
           COALESCE(sum(count) FILTER (WHERE outcome = 'rate_limited'), 0) AS limited,
           COALESCE(sum(count) FILTER (WHERE outcome IN ('refused', 'error')), 0) AS refused
         FROM api_access_log
         WHERE token_id = t.id AND hour > now() - interval '${ALERT_DAYS} days'
         GROUP BY hour
       ) h
     ) a
     WHERE owner_id = $1::uuid AND revoked_at IS NULL ORDER BY created_at DESC`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    canWrite: r.can_write,
    canReadDecks: r.can_read_decks,
    expiresAt: r.expires_at.toISOString(),
    lastUsedAt: r.last_used_at?.toISOString() ?? null,
    limitedAt: r.limited_at?.toISOString() ?? null,
    refusedAt: r.refused_at?.toISOString() ?? null,
  }));
}

/** Ripetere la revoca non e' un errore. */
export async function revokeCredential(pool: Pool, userId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const { rowCount } = await pool.query(
    `UPDATE api_tokens SET revoked_at = COALESCE(revoked_at, now())
     WHERE id = $1::uuid AND owner_id = $2::uuid`,
    [id, userId]
  );
  return !!rowCount;
}

type Row = { version: string; id: string | null; payload: Record<string, unknown> };

/**
 * Le carte possedute adesso, a pagine. Per ogni carta vale la modifica che terrebbe l'app (`upsertCards`):
 * quella con `updatedAt` piu' recente, confrontato come testo; a parita', la prima arrivata.
 * `version` cresce a ogni modifica: se cambia tra due pagine, la lettura va ricominciata.
 */
export async function collectionCards(
  pool: Pool,
  { ownerId, collectionId }: Pick<Credential, "ownerId" | "collectionId">,
  after: string | null | undefined
) {
  if (after && !isUuid(after)) throw refused("BAD_USER_INPUT", "after non valido");
  await requireCollectionAccess(pool, ownerId, [collectionId], "read");
  const { rows } = await pool.query<Row>(
    `WITH v AS (
       SELECT COALESCE(MAX(cursor), 0)::text AS version FROM changes WHERE collection_id = $1::uuid
     ), c AS (
       SELECT DISTINCT ON (entity_id) entity_id, payload FROM changes
       WHERE collection_id = $1::uuid AND entity_type = 'owned_cards' AND op = 'UPSERT'
         AND jsonb_typeof(payload) = 'object'
         AND ($2::uuid IS NULL OR entity_id > $2::uuid)
       ORDER BY entity_id, payload ->> 'updatedAt' COLLATE "C" DESC NULLS LAST, cursor
       LIMIT ${PAGE}
     )
     SELECT v.version, c.entity_id::text AS id, c.payload FROM v LEFT JOIN c ON true
     ORDER BY c.entity_id`,
    [collectionId, after ?? null]
  );
  const found = rows.filter((r) => r.id);
  return {
    collectionId,
    version: rows[0].version,
    nextAfter: found.length === PAGE ? found[PAGE - 1].id : null,
    cards: found
      .map(({ id, payload: p }) => ({
        cardId: id,
        // La versione 1.1.0 dell'app non lo inviava: per quelle carte coincide con cardId.
        oracleId: p.oracleId ?? id,
        name: p.name,
        printedName: p.printedName,
        quantity: p.quantity,
        setCode: p.setCode,
        setName: p.setName,
        collectorNumber: p.collectorNumber,
        lang: p.lang,
        imageUrl: p.imageUrl,
        updatedAt: p.updatedAt,
      }))
      .filter((c) => Number(c.quantity) > 0),
  };
}
