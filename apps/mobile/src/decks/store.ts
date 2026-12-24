import { getDb } from "../db/db";

/**
 * Formato del pacchetto della factory, versione 1. Le parti con «?» mancano se il report non le ha.
 * I nomi dei campi sono quelli del file.
 */
export type DeckCard = {
  nome: string;
  /** null: la factory non ha riconosciuto la carta. */
  oracleId: string | null;
  tipo: string;
  costo: string;
  mv: number;
  colori: string[];
  produce: string[];
  gc: boolean;
  img: string;
  dueLati: boolean;
};

export type DeckLine = { nome: string; quantita: number; sezione: string; cardId: string };

export type Deck = {
  id: string;
  /** «app»: composto qui, e quindi modificabile. Assente nei mazzi dei report. */
  origine?: "app";
  nome: string;
  data: string;
  commander: { nome: string; cardId: string };
  ci: string[];
  tinta: { h: number; k: number; s: number };
  tot: number;
  terre: number;
  creature: number;
  media: number;
  lista: DeckLine[];
  gc?: string[];
  bracket?: { valore: string; nota: string };
  ventaglio?: string[];
  intro?: string;
  pro?: string[];
  contro?: string[];
  rubrica?: { codice: string; voce: string; giudizio: string; nota: string }[];
  lavori?: { priorita: string; titolo: string; testo: string }[];
  scambi?: { esce: string; entra: string; fiducia: string; motivo: string }[];
  effetto?: { voce: string; prima: string; dopo: string }[];
  pari?: string[];
  scartate?: string[];
  desideri?: { nome: string; motivo: string; voce: string }[];
  confronto?: { titolo: string; testo: string }[];
  fonti?: { percorso: string; descrizione: string }[];
  limiti?: string;
  /** Dal nome alla stampa, per aprire le carte citate nei testi. */
  ix: Record<string, string>;
};

/** Ogni mazzo salvato porta con se' le sue carte: si apre senza rete e senza gli altri. */
export type SavedDeck = Deck & { carte: Record<string, DeckCard> };

export type DeckSummary = Pick<Deck, "id" | "nome" | "data" | "ci" | "tinta" | "tot"> & {
  /** Nome del comandante. */
  commander: string;
  img: string | null;
  importedAt: string;
};

const now = () => new Date().toISOString();

/**
 * Un mazzo con lo stesso `id` viene sostituito, gli altri restano. Una sola istruzione: entrano
 * tutti o nessuno.
 */
export async function saveDecks(userId: string, decks: SavedDeck[]): Promise<void> {
  const db = await getDb(userId);
  await db.runAsync(
    `INSERT OR REPLACE INTO decks(id, data, imported_at)
     SELECT value ->> 'id', value, ? FROM json_each(?)`,
    [now(), JSON.stringify(decks)]
  );
}

export const savedDecks = async (userId: string): Promise<SavedDeck[]> =>
  (await readDecks(userId)).map(({ deck }) => deck);

/** Aggiunge i mazzi. Se uno c'e' gia', resta il piu' recente. */
export async function mergeDecks(userId: string, decks: SavedDeck[]): Promise<void> {
  const dates = new Map((await savedDecks(userId)).map((d) => [d.id, d.data]));
  const wanted = decks.filter((d) => d.data > (dates.get(d.id) ?? ""));
  if (wanted.length) await saveDecks(userId, wanted);
}

export async function listDecks(userId: string): Promise<DeckSummary[]> {
  const rows = await readDecks(userId);
  return rows
    .map(({ deck, importedAt }) => ({ ...summary(deck), importedAt }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "it"));
}

function summary({ id, nome, data, ci, tinta, tot, commander, carte }: SavedDeck) {
  const img = carte[commander.cardId]?.img ?? null;
  return { id, nome, data, ci, tinta, tot, commander: commander.nome, img };
}

type SharedRow = { id: string; ownerName: string | null; version: string; data: string };

/** Mazzo di un'altra persona. `id` e' quello dell'accesso; `importedAt` la versione del server. */
export type SharedSummary = DeckSummary & { ownerName: string | null };

export async function listShared(userId: string): Promise<SharedSummary[]> {
  const db = await getDb(userId);
  const rows = await db.getAllAsync<SharedRow>(
    "SELECT id, owner_name AS ownerName, version, data FROM shared_decks",
    []
  );
  return rows
    .map(({ id, ownerName, version, data }) => ({
      ...summary(JSON.parse(data)),
      id,
      importedAt: version,
      ownerName,
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "it"));
}

export async function getShared(userId: string, id: string) {
  const db = await getDb(userId);
  const [row] = await db.getAllAsync<SharedRow>(
    "SELECT id, owner_name AS ownerName, version, data FROM shared_decks WHERE id = ?",
    [id]
  );
  return row ? { deck: JSON.parse(row.data) as SavedDeck, ownerName: row.ownerName } : null;
}

export async function getDeck(userId: string, id: string): Promise<SavedDeck | null> {
  const db = await getDb(userId);
  const [row] = await db.getAllAsync<{ data: string }>(
    "SELECT data FROM decks WHERE id = ? AND deleted = 0",
    [id]
  );
  return row ? JSON.parse(row.data) : null;
}

/** Sparisce subito da qui e, alla prossima sincronizzazione, dagli altri dispositivi. */
export async function deleteDeck(userId: string, id: string): Promise<void> {
  const db = await getDb(userId);
  await db.runAsync("UPDATE decks SET deleted = 1, pending = 1, imported_at = ? WHERE id = ?", [
    now(),
    id,
  ]);
}

export async function countPendingDecks(userId: string): Promise<number> {
  const db = await getDb(userId);
  const [row] = await db.getAllAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM decks WHERE pending = 1",
    []
  );
  return row.n;
}

/** Mazzi che contengono la carta, in qualunque stampa, con il numero di copie. */
export async function decksContaining(userId: string, oracleId: string) {
  const rows = await readDecks(userId);
  return rows
    .map(({ deck }) => ({
      id: deck.id,
      nome: deck.nome,
      quantita: deck.lista
        .filter((l) => deck.carte[l.cardId]?.oracleId === oracleId)
        .reduce((sum, l) => sum + l.quantita, 0),
    }))
    .filter((d) => d.quantita > 0)
    .sort((a, b) => a.nome.localeCompare(b.nome, "it"));
}

/** In quali mazzi e' gia' ogni carta (`oracleId`), tranne quello indicato. */
export async function decksByCard(userId: string, except?: string): Promise<Map<string, string[]>> {
  const names = new Map<string, string[]>();
  for (const { deck } of await readDecks(userId)) {
    if (deck.id === except) continue;
    const cards = deck.lista.flatMap((l) => deck.carte[l.cardId]?.oracleId ?? []);
    for (const id of new Set(cards)) names.set(id, [...(names.get(id) ?? []), deck.nome]);
  }
  return names;
}

async function readDecks(userId: string): Promise<{ deck: SavedDeck; importedAt: string }[]> {
  const db = await getDb(userId);
  const rows = await db.getAllAsync<{ data: string; importedAt: string }>(
    "SELECT data, imported_at AS importedAt FROM decks WHERE deleted = 0",
    []
  );
  return rows.map((r) => ({ deck: JSON.parse(r.data), importedAt: r.importedAt }));
}
