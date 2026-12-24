import type { Pool } from "pg";
import { GraphQLError } from "graphql";

type DeckRow = { id: string; data: unknown; updated_at: Date; version: string };

export type SaveDeckInput = { id: string; data?: unknown; updatedAt: string };

/** Chiave arbitraria del lock che mette in fila le scritture su `decks` (vedi CHANGES_LOCK). */
const DECKS_LOCK = 7_265_002;

const MAX_BYTES = 500_000;
const MAX_DECKS = 300;
/** Pochi per volta: un mazzo pesa circa 50 kB e Vercel limita la risposta a 4,5 MB. */
const PAGE = 8;

const COLUMNS = "id, data, updated_at, version::text AS version";

const toDeck = (r: DeckRow) => ({
  id: r.id,
  data: r.data,
  updatedAt: r.updated_at.toISOString(),
});

const invalid = (message: string) =>
  new GraphQLError(message, { extensions: { code: "BAD_USER_INPUT" } });

/** Il contenuto completo lo controlla l'app quando lo riceve: qui basta che sia un mazzo con quell'ID. */
function readInput({ id, data = null, updatedAt }: SaveDeckInput) {
  if (!id || id.length > 200) throw invalid("ID del mazzo non valido");
  const changed = new Date(updatedAt);
  if (Number.isNaN(changed.getTime())) throw invalid("Data del mazzo non valida");
  if (data !== null) {
    const { id: inner, nome } = data as { id?: unknown; nome?: unknown };
    if (inner !== id || typeof nome !== "string" || !nome) throw invalid("Mazzo non valido");
  }
  const json = data === null ? null : JSON.stringify(data);
  if (json && Buffer.byteLength(json) > MAX_BYTES) throw invalid("Mazzo troppo grande");
  return { id, json, changed };
}

/** Salva o rimuove un mazzo dell'utente. Se sul server ce n'e' uno piu' recente, restituisce quello. */
export async function saveDeck(pool: Pool, userId: string, input: SaveDeckInput) {
  const { id, json, changed } = readInput(input);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // In fila, le versioni diventano visibili in ordine: nessun dispositivo ne salta una.
    await client.query("SELECT pg_advisory_xact_lock($1)", [DECKS_LOCK]);

    if (json) {
      const others = await client.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM decks
         WHERE owner_id = $1::uuid AND id <> $2 AND data IS NOT NULL`,
        [userId, id]
      );
      if (others.rows[0].n >= MAX_DECKS) throw invalid(`Al massimo ${MAX_DECKS} mazzi`);
    }
    // Un orologio avanti non deve vincere per sempre: la data non supera quella del server.
    const saved = await client.query(
      `INSERT INTO decks (owner_id, id, data, updated_at)
       VALUES ($1::uuid, $2, $3::json, LEAST($4::timestamptz, now()))
       ON CONFLICT (owner_id, id) DO UPDATE
         SET data = excluded.data, updated_at = excluded.updated_at,
             version = nextval('decks_version_seq')
         WHERE decks.updated_at <= excluded.updated_at`,
      [userId, id, json, changed]
    );
    // Se il mazzo tornera', chi lo vedeva non deve ritrovarlo senza un nuovo invito.
    if (saved.rowCount && !json) {
      await client.query(
        `UPDATE deck_shares SET revoked_at = now()
         WHERE owner_id = $1::uuid AND deck_id = $2 AND revoked_at IS NULL`,
        [userId, id]
      );
    }
    const newer = saved.rowCount
      ? null
      : await client.query<DeckRow>(
          `SELECT ${COLUMNS} FROM decks WHERE owner_id = $1::uuid AND id = $2`,
          [userId, id]
        );
    await client.query("COMMIT");
    return { saved: !newer, current: newer && toDeck(newer.rows[0]) };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Mazzi dell'utente cambiati dopo `since`, compresi quelli rimossi. */
export async function pullDecks(pool: Pool, userId: string, since: string) {
  if (!/^\d{1,18}$/.test(since)) throw invalid("since non numerico");
  const { rows } = await pool.query<DeckRow>(
    `SELECT ${COLUMNS} FROM decks
     WHERE owner_id = $1::uuid AND decks.version > $2::bigint
     ORDER BY decks.version LIMIT ${PAGE}`,
    [userId, since]
  );
  return { next: rows.at(-1)?.version ?? since, decks: rows.map(toDeck) };
}
