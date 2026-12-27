import { createHash, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { GraphQLError } from "graphql";

import { isUuid, requireCollectionAccess } from "./access.js";

/**
 * Credenziali con cui un applicativo o un agente legge la collezione (docs/api/credenziali-e-contratto.md).
 * Sono tutte in sola lettura: per le scritture serve prima il controllo del contenuto di pushEvents.
 */
export const PREFIX = "kl_";
const DAYS = 90;
const MAX_ACTIVE = 10;
const MAX_NAME = 60;
const PAGE = 500;
const PER_MINUTE = 60;
const PER_DAY = 1000;

/** Chi entra con una credenziale: non e' una sessione, quindi le altre operazioni gli sono vietate. */
export type Credential = { ownerId: string; collectionId: string };

const refused = (code: string, message: string) =>
  new GraphQLError(message, { extensions: { code } });

const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

/**
 * null se sconosciuta, scaduta o revocata: chi chiama non sa quale dei tre.
 * Conta la richiesta: `retryAfter`, in secondi, c'e' solo oltre il limite. Il conteggio sta nel database
 * perche' su Vercel ogni istanza ha la propria memoria.
 */
export async function findCredential(
  pool: Pool,
  secret: string
): Promise<(Credential & { retryAfter: number | null }) | null> {
  const { rows } = await pool.query<Credential & { retryAfter: number | null }>(
    `UPDATE api_tokens SET
       minute_count = CASE WHEN date_trunc('minute', last_used_at) = date_trunc('minute', now())
                      THEN minute_count ELSE 0 END + 1,
       day_count = CASE WHEN date_trunc('day', last_used_at, 'UTC') = date_trunc('day', now(), 'UTC')
                   THEN day_count ELSE 0 END + 1,
       last_used_at = now()
     WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
     RETURNING owner_id::text AS "ownerId", collection_id::text AS "collectionId",
       CASE
         WHEN day_count > ${PER_DAY} THEN
           ceil(extract(epoch FROM date_trunc('day', now(), 'UTC') + interval '1 day' - now()))::int
         WHEN minute_count > ${PER_MINUTE} THEN
           ceil(extract(epoch FROM date_trunc('minute', now()) + interval '1 minute' - now()))::int
       END AS "retryAfter"`,
    [hash(secret)]
  );
  return rows[0] ?? null;
}

/** Vale per la collezione personale, che ha l'ID del suo utente. */
export async function createCredential(pool: Pool, userId: string, input: string) {
  const name = input.trim();
  if (!name || name.length > MAX_NAME) {
    throw refused("BAD_USER_INPUT", `Serve un nome da 1 a ${MAX_NAME} caratteri`);
  }
  const secret = PREFIX + randomBytes(32).toString("base64url");
  const { rows } = await pool.query<{ id: string; expires_at: Date }>(
    `INSERT INTO api_tokens (owner_id, collection_id, name, token_hash, expires_at)
     SELECT $1::uuid, $1::uuid, $2, $3, now() + make_interval(days => ${DAYS})
     WHERE (SELECT count(*) FROM api_tokens
            WHERE owner_id = $1::uuid AND revoked_at IS NULL AND expires_at > now()) < ${MAX_ACTIVE}
     RETURNING id::text, expires_at`,
    [userId, name, hash(secret)]
  );
  if (!rows[0]) throw refused("TOO_MANY_CREDENTIALS", `Al massimo ${MAX_ACTIVE} credenziali`);
  return { id: rows[0].id, secret, expiresAt: rows[0].expires_at.toISOString() };
}

/** Quelle non revocate, comprese le scadute: si vede perche' un applicativo ha smesso di funzionare. */
export async function listCredentials(pool: Pool, userId: string) {
  const { rows } = await pool.query<{
    id: string;
    name: string;
    expires_at: Date;
    last_used_at: Date | null;
  }>(
    `SELECT id::text, name, expires_at, last_used_at FROM api_tokens
     WHERE owner_id = $1::uuid AND revoked_at IS NULL ORDER BY created_at DESC`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    expiresAt: r.expires_at.toISOString(),
    lastUsedAt: r.last_used_at?.toISOString() ?? null,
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
  { ownerId, collectionId }: Credential,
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
    version: rows[0].version,
    nextAfter: found.length === PAGE ? found[PAGE - 1].id : null,
    cards: found
      .map(({ id, payload: p }) => ({
        cardId: id,
        // La versione 1.1.0 dell'app non lo inviava: per quelle carte coincide con cardId.
        oracleId: p.oracleId ?? id,
        name: p.name,
        quantity: p.quantity,
        setCode: p.setCode,
        collectorNumber: p.collectorNumber,
        lang: p.lang,
        updatedAt: p.updatedAt,
      }))
      .filter((c) => Number(c.quantity) > 0),
  };
}
