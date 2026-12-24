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
  return readCards(await getDb(userId), userId);
}

function readCards(db: SQLiteDatabase, userId: string): Promise<OwnedCard[]> {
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

export const withoutEdition = (card: Card): Card => ({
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
  const [row] = await db.getAllAsync<{ quantity: number }>(
    "SELECT quantity FROM owned_cards WHERE collection_id = ? AND card_id = ?",
    [personalCollectionId(userId), card.cardId]
  );
  const before = row?.quantity ?? 0;
  const quantity = Math.max(0, before + delta);
  if (quantity !== before) await saveLocalChange(db, userId, [{ ...card, quantity }]);
}

/**
 * Porta la collezione almeno alle quantita' del file. Non somma: ripetere lo stesso file non cambia
 * nulla. Una copia con edizione prende il posto di una copia senza edizione, se ce n'e' una in piu'.
 */
export function planImport(owned: OwnedCard[], wanted: OwnedCard[]): OwnedCard[] {
  const quantities = new Map(owned.map((c) => [c.cardId, c.quantity]));
  const get = (id: string) => quantities.get(id) ?? 0;
  const changed = new Map<string, OwnedCard>();
  const add = (card: Card, delta: number) => {
    if (!delta) return;
    quantities.set(card.cardId, get(card.cardId) + delta);
    changed.set(card.cardId, { ...card, quantity: get(card.cardId) });
  };

  const totals = new Map<string, number>();
  for (const c of owned) totals.set(c.oracleId, (totals.get(c.oracleId) ?? 0) + c.quantity);

  const groups = new Map<string, OwnedCard[]>();
  for (const c of wanted) groups.set(c.oracleId, [...(groups.get(c.oracleId) ?? []), c]);

  for (const cards of groups.values()) {
    const unassigned = cards.find((c) => !hasEdition(c));
    const oracleId = cards[0].oracleId;
    const inFile = cards.reduce((sum, c) => sum + c.quantity, 0);
    let missing = Math.max(0, inFile - (totals.get(oracleId) ?? 0));
    let toAssign = Math.max(0, get(oracleId) - (unassigned?.quantity ?? 0));

    for (const card of cards.filter(hasEdition)) {
      const needed = Math.max(0, card.quantity - get(card.cardId));
      const assigned = Math.min(needed, toAssign);
      const added = Math.min(needed - assigned, missing);
      add(card, assigned + added);
      add(withoutEdition(card), -assigned);
      toAssign -= assigned;
      missing -= added;
    }
    if (unassigned) add(unassigned, missing);
  }
  return [...changed.values()];
}

export const importCards = (userId: string, wanted: OwnedCard[]) =>
  enqueue(async () => {
    const db = await getDb(userId);
    const changes = planImport(await readCards(db, userId), wanted);
    if (changes.length) await saveLocalChange(db, userId, changes);
  });

/** Somma le copie a quelle gia' presenti. */
export const addCards = (userId: string, cards: OwnedCard[]) =>
  enqueue(async () => {
    if (!cards.length) return;
    const db = await getDb(userId);
    const owned = new Map((await readCards(db, userId)).map((c) => [c.cardId, c.quantity]));
    const total = cards.map((c) => ({ ...c, quantity: c.quantity + (owned.get(c.cardId) ?? 0) }));
    await saveLocalChange(db, userId, total);
  });

async function saveLocalChange(db: SQLiteDatabase, userId: string, cards: OwnedCard[]) {
  const collectionId = personalCollectionId(userId);
  // Sempre dopo l'ultima modifica nota, anche se l'orologio di questo telefono e' indietro.
  const known = await db.getAllAsync<{ id: string; at: string }>(
    `SELECT card_id AS id, updated_at AS at FROM owned_cards
     WHERE collection_id = ? AND card_id IN (SELECT value FROM json_each(?))`,
    [collectionId, JSON.stringify(cards.map((c) => c.cardId))]
  );
  const last = new Map(known.map(({ id, at }) => [id, Date.parse(at) + 1]));
  const now = Date.now();
  const payloads = cards.map((c): CardPayload => ({
    ...c,
    updatedAt: new Date(Math.max(now, last.get(c.cardId) ?? 0)).toISOString(),
  }));

  // Prima la coda, poi l'elenco: se l'app si chiude nel mezzo, la modifica parte
  // e torna con la sincronizzazione. Al contrario resterebbe solo su questo telefono.
  await enqueueOutbox(db, collectionId, payloads);
  await upsertCards(db, collectionId, payloads);
}

// Una sola istruzione per tutte le righe: un'importazione entra intera o per niente, e in fretta.

async function enqueueOutbox(db: SQLiteDatabase, collectionId: string, payloads: CardPayload[]) {
  // Una carta tolta resta come quantita' 0: cosi' anche la rimozione ha una data da confrontare.
  await db.runAsync(
    `INSERT INTO outbox(id, entity_type, entity_id, collection_id, op, payload_json, updated_at)
     SELECT value ->> 'id', 'owned_cards', value ->> 'card', ?, 'UPSERT', value ->> 'payload', value ->> 'at'
     FROM json_each(?)`,
    [
      collectionId,
      JSON.stringify(
        payloads.map((p) => ({
          id: randomUUID(),
          card: p.cardId,
          payload: JSON.stringify(p),
          at: p.updatedAt,
        }))
      ),
    ]
  );
}

/** Vince la modifica piu' recente (LWW su updated_at). */
export async function upsertCards(db: SQLiteDatabase, collectionId: string, cards: CardPayload[]) {
  await db.runAsync(
    `INSERT INTO owned_cards(collection_id, card_id, name, printed_name, quantity, updated_at,
       oracle_id, set_code, set_name, collector_number, lang, image_url)
     SELECT ?, value ->> 'cardId', value ->> 'name', value ->> 'printedName', value ->> 'quantity',
       value ->> 'updatedAt', value ->> 'oracleId', value ->> 'setCode', value ->> 'setName',
       value ->> 'collectorNumber', value ->> 'lang', value ->> 'imageUrl'
     FROM json_each(?) WHERE true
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
    [collectionId, JSON.stringify(cards)]
  );
}
