import type { Pool } from "pg";
import { GraphQLError } from "graphql";

import { isUuid, requireCollectionAccess } from "./access.js";

const PAGE = 100;

const invalid = (field: string) =>
  new GraphQLError(`${field} non valido`, { extensions: { code: "BAD_USER_INPUT" } });

/**
 * Le modifiche che hanno cambiato una quantita' nella collezione personale, dalla piu' recente.
 * Come in `collectionCards`, una modifica con `updatedAt` non piu' recente della precedente non ha
 * avuto effetto nell'app: non compare e non conta per la quantita' di prima.
 */
export async function collectionHistory(
  pool: Pool,
  userId: string,
  { before, oracleId }: { before?: string | null; oracleId?: string | null }
) {
  if (before != null && !/^\d{1,18}$/.test(before)) throw invalid("before");
  if (oracleId != null && !isUuid(oracleId)) throw invalid("oracleId");
  await requireCollectionAccess(pool, userId, [userId], "read");
  const { rows } = await pool.query<{
    id: string;
    cardId: string;
    payload: Record<string, unknown>;
    from: number;
    to: number;
    at: Date;
    source: string | null;
    accessName: string | null;
  }>(
    `WITH c AS (
       SELECT cursor, entity_id, payload, server_ts, source_event_id,
         COALESCE(payload ->> 'updatedAt', '') COLLATE "C" AS at,
         CASE WHEN jsonb_typeof(payload -> 'quantity') = 'number'
              THEN (payload ->> 'quantity')::numeric::int ELSE 0 END AS quantity
       FROM changes
       WHERE collection_id = $1::uuid AND entity_type = 'owned_cards' AND op = 'UPSERT'
         AND jsonb_typeof(payload) = 'object'
         AND ($3::text IS NULL OR COALESCE(payload ->> 'oracleId', entity_id::text) = $3)
     ), m AS (
       SELECT *, max(at) OVER (PARTITION BY entity_id ORDER BY cursor
                               ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS newest
       FROM c
     ), kept AS (
       SELECT *, COALESCE(lag(quantity) OVER (PARTITION BY entity_id ORDER BY cursor), 0) AS previous
       FROM m WHERE newest IS NULL OR at > newest
     )
     SELECT k.cursor::text AS id, k.entity_id::text AS "cardId", k.payload, k.previous AS "from",
       k.quantity AS "to", k.server_ts AS at, t.name AS "accessName",
       CASE WHEN t.id IS NOT NULL THEN 'access' WHEN e.event_id IS NOT NULL THEN 'app' END AS source
     FROM kept k
     LEFT JOIN sync_events e ON e.event_id = k.source_event_id
     LEFT JOIN api_tokens t ON t.id = e.device_id AND t.owner_id = $1::uuid
     WHERE k.quantity <> k.previous AND ($2::bigint IS NULL OR k.cursor < $2::bigint)
     ORDER BY k.cursor DESC
     LIMIT ${PAGE + 1}`,
    [userId, before ?? null, oracleId?.toLowerCase() ?? null]
  );
  const page = rows.slice(0, PAGE);
  return {
    nextBefore: rows.length > PAGE ? page[PAGE - 1].id : null,
    changes: page.map(({ payload: p, at, ...row }) => ({
      ...row,
      at: at.toISOString(),
      oracleId: p.oracleId ?? row.cardId,
      name: p.name ?? "",
      setName: p.setName,
      collectorNumber: p.collectorNumber,
      lang: p.lang,
    })),
  };
}
