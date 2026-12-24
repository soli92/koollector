import { createHash, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { GraphQLError } from "graphql";

import { isUuid } from "./access.js";

const INVITE_DAYS = 7;
/** Inviti aperti e persone con accesso, per mazzo. */
const MAX_SHARES = 50;

const refused = (code: string, message: string) =>
  new GraphQLError(message, { extensions: { code } });

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Il nome puo' essere l'email, se l'accesso non ne ha fornito un altro: agli altri non si mostra. */
const publicName = (name: string | null) => (name && !name.includes("@") ? name : null);

/**
 * Cio' che vede chi e' invitato. Le altre parti del report (scambi, giudizi, fonti…) parlano anche
 * delle carte possedute dal proprietario: qui si elenca che cosa passa, non che cosa si toglie.
 */
const SHARED_FIELDS = [
  "id",
  "origine",
  "nome",
  "data",
  "commander",
  "ci",
  "tinta",
  "tot",
  "terre",
  "creature",
  "media",
  "lista",
  "gc",
  "bracket",
  "ventaglio",
  "intro",
  "ix",
  "carte",
] as const;

function sharedData(data: Record<string, unknown>) {
  return Object.fromEntries(SHARED_FIELDS.filter((f) => f in data).map((f) => [f, data[f]]));
}

export async function createDeckInvite(pool: Pool, userId: string, deckId: string) {
  const token = randomBytes(32).toString("base64url");
  const { rows } = await pool.query<{ expires_at: Date }>(
    `INSERT INTO deck_shares (owner_id, deck_id, token_hash, expires_at)
     SELECT owner_id, id, $3, now() + make_interval(days => ${INVITE_DAYS}) FROM decks
     WHERE owner_id = $1::uuid AND id = $2 AND data IS NOT NULL
       AND (SELECT count(*) FROM deck_shares s
            WHERE s.owner_id = $1::uuid AND s.deck_id = $2 AND s.revoked_at IS NULL
              AND (s.member_id IS NOT NULL OR s.expires_at > now())) < ${MAX_SHARES}
     RETURNING expires_at`,
    [userId, deckId, hash(token)]
  );
  if (rows[0]) return { token, expiresAt: rows[0].expires_at.toISOString() };

  const deck = await pool.query(
    "SELECT 1 FROM decks WHERE owner_id = $1::uuid AND id = $2 AND data IS NOT NULL",
    [userId, deckId]
  );
  if (!deck.rowCount) throw refused("DECK_NOT_FOUND", "Mazzo non trovato");
  throw refused("TOO_MANY_SHARES", `Al massimo ${MAX_SHARES} inviti per mazzo`);
}

/** Invito ancora valido, oppure gia' accettato dalla stessa persona: riaprire il link non e' un errore. */
async function findInvite(pool: Pool, userId: string, token: string) {
  const { rows } = await pool.query<{
    id: string;
    owner_id: string;
    deck_id: string;
    member_id: string | null;
    deck_name: string;
    owner_name: string | null;
  }>(
    `SELECT s.id::text, s.owner_id::text, s.deck_id, s.member_id::text,
            d.data ->> 'nome' AS deck_name, u.display_name AS owner_name
     FROM deck_shares s
     JOIN decks d ON d.owner_id = s.owner_id AND d.id = s.deck_id AND d.data IS NOT NULL
     JOIN users u ON u.id = s.owner_id
     WHERE s.token_hash = $2 AND s.revoked_at IS NULL
       AND (s.member_id = $1::uuid OR (s.member_id IS NULL AND s.expires_at > now()))`,
    [userId, hash(token)]
  );
  // Un solo motivo per tutti i casi: non si rivela se l'invito e' esistito.
  if (!rows[0]) throw refused("INVITE_NOT_VALID", "Invito non valido");
  if (rows[0].owner_id === userId) throw refused("OWN_DECK", "Il mazzo e' tuo");
  return rows[0];
}

export async function deckInvite(pool: Pool, userId: string, token: string) {
  const invite = await findInvite(pool, userId, token);
  return { deckName: invite.deck_name, ownerName: publicName(invite.owner_name) };
}

/** Restituisce l'ID dell'accesso. Un invito vale per una sola persona. */
export async function acceptDeckInvite(pool: Pool, userId: string, token: string) {
  const invite = await findInvite(pool, userId, token);
  if (invite.member_id) return invite.id;

  // Chi vede gia' il mazzo non consuma un secondo invito.
  const already = await pool.query<{ id: string }>(
    `SELECT id::text FROM deck_shares
     WHERE member_id = $1::uuid AND owner_id = $2::uuid AND deck_id = $3 AND revoked_at IS NULL`,
    [userId, invite.owner_id, invite.deck_id]
  );
  if (already.rows[0]) return already.rows[0].id;

  // Le condizioni si ripetono: tra la lettura e qui l'invito puo' essere stato preso o annullato.
  const accepted = await pool.query(
    `UPDATE deck_shares SET member_id = $1::uuid, accepted_at = now()
     WHERE id = $2::uuid AND member_id IS NULL AND revoked_at IS NULL AND expires_at > now()`,
    [userId, invite.id]
  );
  if (!accepted.rowCount) throw refused("INVITE_NOT_VALID", "Invito non valido");
  return invite.id;
}

/** Per il proprietario: chi vede il mazzo e gli inviti ancora aperti. */
export async function deckShares(pool: Pool, userId: string, deckId: string) {
  const { rows } = await pool.query<{
    id: string;
    member_id: string | null;
    display_name: string | null;
    expires_at: Date;
  }>(
    `SELECT s.id::text, s.member_id::text, u.display_name, s.expires_at
     FROM deck_shares s LEFT JOIN users u ON u.id = s.member_id
     WHERE s.owner_id = $1::uuid AND s.deck_id = $2 AND s.revoked_at IS NULL
       AND (s.member_id IS NOT NULL OR s.expires_at > now())
     ORDER BY s.created_at`,
    [userId, deckId]
  );
  return rows.map((r) => ({
    id: r.id,
    accepted: r.member_id !== null,
    memberName: publicName(r.display_name),
    expiresAt: r.expires_at.toISOString(),
  }));
}

/** Il proprietario toglie l'accesso o annulla l'invito; chi e' invitato rinuncia al mazzo. */
export async function endDeckShare(pool: Pool, userId: string, id: string) {
  if (!isUuid(id)) return false;
  const { rowCount } = await pool.query(
    `UPDATE deck_shares SET revoked_at = now()
     WHERE id = $2::uuid AND revoked_at IS NULL AND $1::uuid IN (owner_id, member_id)`,
    [userId, id]
  );
  return rowCount === 1;
}

const VISIBLE = `FROM deck_shares s
  JOIN decks d ON d.owner_id = s.owner_id AND d.id = s.deck_id AND d.data IS NOT NULL
  JOIN users u ON u.id = s.owner_id
  WHERE s.member_id = $1::uuid AND s.revoked_at IS NULL`;

/** Senza contenuto: l'app chiede solo i mazzi di cui non ha gia' questa versione. */
export async function sharedDecks(pool: Pool, userId: string) {
  const { rows } = await pool.query<{ id: string; version: string; display_name: string | null }>(
    `SELECT s.id::text, d.version::text, u.display_name ${VISIBLE} ORDER BY s.accepted_at`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    version: r.version,
    ownerName: publicName(r.display_name),
  }));
}

export async function sharedDeck(pool: Pool, userId: string, id: string) {
  if (!isUuid(id)) return null;
  const { rows } = await pool.query<{ data: Record<string, unknown>; version: string }>(
    `SELECT d.data, d.version::text ${VISIBLE} AND s.id = $2::uuid`,
    [userId, id]
  );
  return rows[0] ? { version: rows[0].version, data: sharedData(rows[0].data) } : null;
}
