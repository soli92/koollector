import { randomUUID } from "expo-crypto";
import type { SQLiteDatabase } from "expo-sqlite";
import { getDb } from "../db/db";

/** `cardId` e' l'oracle_id di Scryfall: uguale per tutte le ristampe e le lingue della stessa carta. */
export type Card = { cardId: string; name: string; printedName: string | null };
export type OwnedCard = Card & { quantity: number };
export type CardPayload = OwnedCard & { updatedAt: string };

/** La collezione personale ha lo stesso ID dell'utente: ogni suo dispositivo la trova senza chiederla. */
export const personalCollectionId = (userId: string) => userId;

export async function listCards(userId: string): Promise<OwnedCard[]> {
  const db = await getDb(userId);
  return db.getAllAsync<OwnedCard>(
    `SELECT card_id AS cardId, name, printed_name AS printedName, quantity
     FROM owned_cards WHERE collection_id = ? AND quantity > 0
     ORDER BY name COLLATE NOCASE`,
    [personalCollectionId(userId)]
  );
}

export async function countPending(userId: string): Promise<number> {
  const db = await getDb(userId);
  // Piu' tocchi sulla stessa carta contano come una modifica sola.
  const rows = await db.getAllAsync<{ n: number }>(
    "SELECT COUNT(DISTINCT entity_id) AS n FROM outbox WHERE status = 'PENDING'",
    []
  );
  return rows[0]?.n ?? 0;
}

let queue: Promise<unknown> = Promise.resolve();

/** Le modifiche vanno in fila: due tocchi rapidi leggerebbero la stessa quantita' di partenza. */
export function changeQuantity(userId: string, card: Card, delta: number): Promise<void> {
  const result = queue.then(() => applyDelta(userId, card, delta));
  queue = result.catch(() => {});
  return result;
}

async function applyDelta(userId: string, card: Card, delta: number): Promise<void> {
  const db = await getDb(userId);
  const collectionId = personalCollectionId(userId);
  const [row] = await db.getAllAsync<{ quantity: number; updated_at: string }>(
    "SELECT quantity, updated_at FROM owned_cards WHERE collection_id = ? AND card_id = ?",
    [collectionId, card.cardId]
  );
  const before = row?.quantity ?? 0;
  const quantity = Math.max(0, before + delta);
  if (quantity === before) return;

  // Sempre dopo l'ultima modifica nota, anche se l'orologio di questo telefono e' indietro.
  const updatedAt = new Date(
    Math.max(Date.now(), row ? Date.parse(row.updated_at) + 1 : 0)
  ).toISOString();
  const { cardId, name, printedName } = card;
  const payload: CardPayload = { cardId, name, printedName, quantity, updatedAt };

  // Prima la coda, poi l'elenco: se l'app si chiude nel mezzo, la modifica parte
  // e torna con la sincronizzazione. Al contrario resterebbe solo su questo telefono.
  await enqueueOutbox(db, collectionId, payload);
  await upsertCard(db, collectionId, payload);
}

async function enqueueOutbox(db: SQLiteDatabase, collectionId: string, payload: CardPayload) {
  // Una carta tolta resta come quantita' 0: cosi' anche la rimozione ha una data da confrontare.
  await db.runAsync(
    `INSERT INTO outbox(id, entity_type, entity_id, collection_id, op, payload_json, updated_at)
     VALUES (?, 'owned_cards', ?, ?, 'UPSERT', ?, ?)`,
    [randomUUID(), payload.cardId, collectionId, JSON.stringify(payload), payload.updatedAt]
  );
}

/** Vince la modifica piu' recente (LWW su updated_at). */
export async function upsertCard(db: SQLiteDatabase, collectionId: string, card: CardPayload) {
  await db.runAsync(
    `INSERT INTO owned_cards(collection_id, card_id, name, printed_name, quantity, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(collection_id, card_id) DO UPDATE SET
       name = excluded.name,
       printed_name = excluded.printed_name,
       quantity = excluded.quantity,
       updated_at = excluded.updated_at
     WHERE owned_cards.updated_at < excluded.updated_at`,
    [collectionId, card.cardId, card.name, card.printedName ?? null, card.quantity, card.updatedAt]
  );
}
