import type { Pool, PoolClient } from "pg";
import { GraphQLError } from "graphql";

/** Ruoli ammessi in collection_members (vedi scripts/migrate-002-collection-roles.sql). */
const ROLES = {
  read: ["owner", "member", "viewer"],
  write: ["owner", "member"],
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const isUuid = (value: string): boolean => UUID.test(value);

/** Collezione inesistente e collezione altrui danno lo stesso errore, per non rivelare quali ID esistono. */
export function forbidden(collectionIds: string[]): GraphQLError {
  return new GraphQLError("Collezione non accessibile", {
    extensions: { code: "FORBIDDEN", collectionIds },
  });
}

/**
 * Rifiuta la richiesta se l'utente non ha il permesso su anche una sola delle collezioni.
 * In scrittura va chiamata dentro la transazione: blocca le appartenenze fino al commit,
 * cosi' un permesso non puo' essere revocato tra il controllo e la scrittura.
 */
export async function requireCollectionAccess(
  db: Pool | PoolClient,
  userId: string,
  collectionIds: string[],
  access: keyof typeof ROLES
): Promise<void> {
  const requested = [...new Set(collectionIds)];
  if (!requested.length) return;

  const { rows } = await db.query<{ id: string }>(
    `SELECT collection_id::text AS id
     FROM collection_members
     WHERE user_id = $1::uuid AND collection_id = ANY($2::uuid[]) AND role = ANY($3::text[])
     ORDER BY collection_id
     ${access === "write" ? "FOR SHARE" : ""}`,
    [userId, requested.filter(isUuid), ROLES[access]]
  );

  const allowed = new Set(rows.map((r) => r.id));
  const denied = requested.filter((id) => !allowed.has(id.toLowerCase()));
  if (denied.length) throw forbidden(denied);
}
