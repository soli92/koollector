import {
  chunks,
  findTokenIds,
  findTokens,
  throttled,
} from "../collection/scryfall";
import { getDb } from "../db/db";
import type { SavedDeck } from "../decks/store";
import { EMPTY_BOARD, type Board, type Token } from "./tokens";

const BOARD = "token_board";

/** I token in campo: restano su questo dispositivo finche' non inizia un'altra partita. */
export async function loadBoard(userId: string): Promise<Board> {
  const db = await getDb(userId);
  const [row] = await db.getAllAsync<{ value: string }>(
    "SELECT value FROM cursor_store WHERE key = ?",
    [BOARD],
  );
  return row ? JSON.parse(row.value) : EMPTY_BOARD;
}

export async function saveBoard(userId: string, board: Board): Promise<void> {
  const db = await getDb(userId);
  await db.runAsync(
    "INSERT OR REPLACE INTO cursor_store(key, value) VALUES (?, ?)",
    [BOARD, JSON.stringify(board)],
  );
}

/** I token che le carte del mazzo possono creare. Si scaricano una volta, poi bastano quelli salvati. */
export async function deckTokens(
  userId: string,
  deck: SavedDeck,
  signal: AbortSignal,
): Promise<Token[]> {
  const db = await getDb(userId);
  const ids = [
    ...new Set(deck.lista.map((l) => l.cardId).filter(Boolean)),
  ].sort();
  const cards = JSON.stringify(ids);
  const [saved] = await db.getAllAsync<{ data: string }>(
    "SELECT data FROM deck_tokens WHERE deck_id = ? AND cards = ?",
    [deck.id, cards],
  );
  if (saved) return JSON.parse(saved.data);

  const run = throttled(signal);
  const found = new Set<string>();
  for (const group of chunks(ids, 75)) {
    for (const id of await run(() => findTokenIds(group, signal)))
      found.add(id);
  }
  // Carte di edizioni diverse indicano stampe diverse dello stesso token: ne basta una.
  const tokens = new Map<string, Token>();
  for (const group of chunks([...found], 75)) {
    for (const token of await run(() => findTokens(group, signal))) {
      if (!tokens.has(token.oracleId)) tokens.set(token.oracleId, token);
    }
  }
  const list = [...tokens.values()].sort((a, b) =>
    a.sides[0].name.localeCompare(b.sides[0].name),
  );
  await db.runAsync(
    "INSERT OR REPLACE INTO deck_tokens(deck_id, cards, data) VALUES (?, ?, ?)",
    [deck.id, cards, JSON.stringify(list)],
  );
  return list;
}
