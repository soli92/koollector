import * as z from "zod/v4";

import { readCollection, Refused, type McpContext } from "./collection.js";

/**
 * I mazzi del titolare, solo in lettura; quelli condivisi con lui non ci sono. Il formato e' `SavedDeck` dell'app
 * (apps/mobile/src/decks/store.ts): qui si leggono solo i campi utili, senza testi ne' immagini.
 */
const Content = z.object({
  nome: z.string(),
  commander: z.object({ nome: z.string() }),
  lista: z.array(z.object({ nome: z.string(), quantita: z.number(), sezione: z.string(), cardId: z.string() })),
  carte: z.record(z.string(), z.object({ oracleId: z.string().nullish(), tipo: z.string().optional() })),
});

export async function listDecks({ pool, credential }: McpContext) {
  const { rows } = await pool.query(
    `SELECT id AS deck_id, data ->> 'nome' AS name, data -> 'commander' ->> 'nome' AS commander,
       data -> 'ci' AS color_identity, data -> 'tot' AS total_cards, updated_at
     FROM decks WHERE owner_id = $1::uuid AND data IS NOT NULL
     ORDER BY 2, 1`,
    [credential.ownerId]
  );
  return { decks: rows };
}

/**
 * Una riga per carta, con le regole dell'app (`compare` in apps/mobile/src/decks/ownership.ts): vale ogni stampa,
 * le terre base non mancano mai, una carta non riconosciuta non si confronta.
 */
export async function readDeck(ctx: McpContext, deckId: string, missingOnly: boolean) {
  const { rows } = await ctx.pool.query<{ data: unknown }>(
    "SELECT data FROM decks WHERE owner_id = $1::uuid AND id = $2 AND data IS NOT NULL",
    [ctx.credential.ownerId, deckId]
  );
  if (!rows[0]) throw new Refused("Mazzo non trovato: usare un deck_id di list_decks");
  const parsed = Content.safeParse(rows[0].data);
  if (!parsed.success) throw new Refused("Questo mazzo ha un formato che non so leggere");
  const deck = parsed.data;

  const owned = new Map<string, number>();
  for (const c of (await readCollection(ctx)).cards) {
    owned.set(c.oracleId, (owned.get(c.oracleId) ?? 0) + c.quantity);
  }
  type Line = { name: string; section: string; quantity: number; owned: number | null; missing: number | null };
  const lines = new Map<string, Line>();
  // Come nell'app: basta una stampa che risulti terra base.
  const basics = new Set(
    Object.values(deck.carte).flatMap((c) => (c.oracleId && /\bBasic\b/.test(c.tipo ?? "") ? [c.oracleId] : []))
  );
  for (const { nome, quantita, sezione, cardId } of deck.lista) {
    const oracleId = deck.carte[cardId]?.oracleId;
    const key = oracleId ?? `? ${nome}`;
    const line = lines.get(key);
    if (line) line.quantity += quantita;
    else
      lines.set(key, {
        name: nome,
        section: sezione,
        quantity: quantita,
        owned: oracleId ? (owned.get(oracleId) ?? 0) : null,
        missing: null,
      });
  }
  for (const [id, line] of lines) {
    if (line.owned !== null) line.missing = basics.has(id) ? 0 : Math.max(0, line.quantity - line.owned);
  }
  const all = [...lines.values()];
  return {
    name: deck.nome,
    commander: deck.commander.nome,
    total_cards: all.reduce((n, l) => n + l.quantity, 0),
    missing_copies: all.reduce((n, l) => n + (l.missing ?? 0), 0),
    unrecognized: all.filter((l) => l.owned === null).map((l) => l.name),
    cards: missingOnly ? all.filter((l) => l.missing) : all,
  };
}
