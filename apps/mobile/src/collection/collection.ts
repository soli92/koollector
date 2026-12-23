import { randomUUID } from "expo-crypto";
import type { SQLiteDatabase } from "expo-sqlite";
import { getDb } from "../db/db";

/**
 * `cardId` e' l'ID Scryfall della stampa: distingue edizione, numero e lingua. `oracleId` e' uguale
 * per tutte le stampe della stessa carta. Le carte salvate dalla versione 1.1.0 non hanno
 * edizione: per loro `cardId` e `oracleId` coincidono.
 */
export type Card = {
  cardId: string;
  oracleId: string;
  name: string;
  printedName: string | null;
  setCode: string | null;
  setName: string | null;
  collectorNumber: string | null;
  lang: string | null;
  imageUrl: string | null;
};
export type OwnedCard = Card & { quantity: number };
/** I campi dell'edizione mancano nelle modifiche inviate dalla versione 1.1.0. */
export type CardPayload = Pick<OwnedCard, "cardId" | "name" | "quantity"> &
  Partial<Card> & { updatedAt: string };

export const hasEdition = (card: Card) => card.cardId !== card.oracleId;

/** La collezione personale ha lo stesso ID dell'utente: ogni suo dispositivo la trova senza chiederla. */
export const personalCollectionId = (userId: string) => userId;

/** Le modifiche vanno in fila: due tocchi rapidi leggerebbero la stessa quantita' di partenza. */
let queue: Promise<unknown> = Promise.resolve();

/** Comprende le modifiche gia' richieste ma non ancora scritte. */
export async function listCards(userId: string): Promise<OwnedCard[]> {
  await queue;
  const db = await getDb(userId);
  return db.getAllAsync<OwnedCard>(
    `SELECT card_id AS cardId, COALESCE(oracle_id, card_id) AS oracleId, name,
       printed_name AS printedName, set_code AS setCode, set_name AS setName,
       collector_number AS collectorNumber, lang, image_url AS imageUrl, quantity
     FROM owned_cards WHERE collection_id = ? AND quantity > 0
     ORDER BY name COLLATE NOCASE, set_name, collector_number, lang`,
    [personalCollectionId(userId)]
  );
}

export async function countPending(userId: string): Promise<number> {
  await queue;
  const db = await getDb(userId);
  // Piu' tocchi sulla stessa carta contano come una modifica sola.
  const rows = await db.getAllAsync<{ n: number }>(
    "SELECT COUNT(DISTINCT entity_id) AS n FROM outbox WHERE status = 'PENDING'",
    []
  );
  return rows[0]?.n ?? 0;
}

export const changeQuantity = (userId: string, card: Card, delta: number) =>
  enqueue(() => applyDelta(userId, card, delta));

/** Aggiunge una copia; se ce n'e' una senza edizione, le assegna questa e il totale non cambia. */
export const addEdition = (userId: string, card: Card) =>
  enqueue(async () => {
    // Prima l'aggiunta: se l'app si chiude nel mezzo c'e' una copia in piu', non una in meno.
    await applyDelta(userId, card, 1);
    await applyDelta(userId, withoutEdition(card), -1); // senza copie non fa nulla
  });

function enqueue(job: () => Promise<void>): Promise<void> {
  const result = queue.then(job);
  queue = result.catch(() => {});
  return result;
}

const withoutEdition = (card: Card): Card => ({
  ...card,
  cardId: card.oracleId,
  setCode: null,
  setName: null,
  collectorNumber: null,
  lang: null,
  imageUrl: null,
});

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
  const payload: CardPayload = { ...card, quantity, updatedAt };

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
    `INSERT INTO owned_cards(collection_id, card_id, name, printed_name, quantity, updated_at,
       oracle_id, set_code, set_name, collector_number, lang, image_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(collection_id, card_id) DO UPDATE SET
       name = excluded.name,
       printed_name = excluded.printed_name,
       quantity = excluded.quantity,
       updated_at = excluded.updated_at,
       oracle_id = COALESCE(excluded.oracle_id, oracle_id),
       set_code = COALESCE(excluded.set_code, set_code),
       set_name = COALESCE(excluded.set_name, set_name),
       collector_number = COALESCE(excluded.collector_number, collector_number),
       lang = COALESCE(excluded.lang, lang),
       image_url = COALESCE(excluded.image_url, image_url)
     WHERE owned_cards.updated_at < excluded.updated_at`,
    [
      collectionId,
      card.cardId,
      card.name,
      card.printedName ?? null,
      card.quantity,
      card.updatedAt,
      card.oracleId ?? null,
      card.setCode ?? null,
      card.setName ?? null,
      card.collectorNumber ?? null,
      card.lang ?? null,
      card.imageUrl ?? null,
    ]
  );
}
