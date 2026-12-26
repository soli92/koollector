import * as SQLite from "expo-sqlite";

const open = new Map<string, Promise<SQLite.SQLiteDatabase>>();
/** Gli archivi si aprono uno alla volta: nel browser due aperture insieme falliscono. */
let lastOpening: Promise<unknown> = Promise.resolve();

/**
 * Archivio locale di un account. Ogni account ha il suo file: chi entra dopo sullo stesso telefono
 * non vede i dati degli altri e non invia le loro modifiche in attesa. All'uscita non si cancella nulla;
 * nel browser si' (`auth/departure.web.ts`).
 */
export function getDb(userId: string): Promise<SQLite.SQLiteDatabase> {
  let db = open.get(userId);
  if (!db) {
    db = lastOpening.then(() => openDb(userId));
    lastOpening = db.catch(() => {});
    open.set(userId, db);
    // Un'apertura fallita non va ricordata: la prossima chiamata riprova.
    db.catch(() => open.delete(userId));
  }
  return db;
}

/** Dopo l'eliminazione dell'account. L'archivio resta in `open`: una lettura in ritardo fallisce e non lo ricrea. */
export async function deleteDb(userId: string): Promise<void> {
  const db = await getDb(userId);
  await db.closeAsync();
  await SQLite.deleteDatabaseAsync(`koollector-${userId}.db`);
}

/** Cancella l'archivio di un account che qui nessuno sta usando: chi rientra ne avra' uno nuovo. */
export async function eraseDb(userId: string): Promise<void> {
  const erasing = lastOpening.then(async () => {
    // Aprirlo lo crea, se manca: cosi' la cancellazione riesce comunque.
    const db = await SQLite.openDatabaseAsync(`koollector-${userId}.db`);
    await db.closeAsync();
    await SQLite.deleteDatabaseAsync(`koollector-${userId}.db`);
  });
  lastOpening = erasing.catch(() => {});
  await erasing;
}

/** Schema locale allineato a collection.ts e syncService.ts. */
async function openDb(userId: string): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(`koollector-${userId}.db`);

  await db.execAsync(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cursor_store (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS owned_cards (
      collection_id TEXT NOT NULL,
      card_id TEXT NOT NULL,
      name TEXT NOT NULL,
      printed_name TEXT,
      quantity INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      oracle_id TEXT,
      set_code TEXT,
      set_name TEXT,
      collector_number TEXT,
      lang TEXT,
      image_url TEXT,
      PRIMARY KEY (collection_id, card_id)
    );

    -- Dati di Scryfall sulle carte: si possono riscaricare, non si sincronizzano.
    CREATE TABLE IF NOT EXISTS card_details (
      oracle_id TEXT PRIMARY KEY,
      colors TEXT NOT NULL,
      type_line TEXT NOT NULL,
      faces TEXT, -- NULL: riga scaricata prima della versione 1.4.0, da completare
      two_sided INTEGER,
      image_url TEXT,
      identity TEXT, -- NULL: riga scaricata prima della versione 1.5.0, da completare
      mana_value REAL,
      produces TEXT -- NULL: riga scaricata prima della versione 1.10.0; si completa solo per le terre dei mazzi
    );

    -- imported_at: quando il mazzo e' cambiato, qui o su un altro dispositivo.
    -- deleted: rimosso qui; la riga resta finche' il server non lo sa.
    CREATE TABLE IF NOT EXISTS decks (
      id TEXT NOT NULL PRIMARY KEY,
      data TEXT NOT NULL,
      imported_at TEXT NOT NULL,
      pending INTEGER NOT NULL DEFAULT 1,
      deleted INTEGER NOT NULL DEFAULT 0
    );
    -- Mazzi di altri, in sola lettura: una copia di quelli sul server, da leggere senza rete.
    -- id: quello dell'accesso, non del mazzo.
    CREATE TABLE IF NOT EXISTS shared_decks (
      id TEXT NOT NULL PRIMARY KEY,
      owner_name TEXT,
      version TEXT NOT NULL,
      data TEXT NOT NULL
    );

    -- Partite al tavolo: restano su questo dispositivo. ended_at NULL: in corso.
    CREATE TABLE IF NOT EXISTS games (
      id TEXT NOT NULL PRIMARY KEY,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      data TEXT NOT NULL
    );

    -- Token che un mazzo puo' creare, da Scryfall. cards: le carte lette, per accorgersi se il mazzo cambia.
    CREATE TABLE IF NOT EXISTS deck_tokens (
      deck_id TEXT NOT NULL PRIMARY KEY,
      cards TEXT NOT NULL,
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outbox (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      collection_id TEXT NOT NULL,
      op TEXT NOT NULL,
      payload_json TEXT,
      updated_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Archivi creati dalla versione 1.1.0, che non distingueva le edizioni.
  const columns = await db.getAllAsync<{ name: string }>("PRAGMA table_info(owned_cards)", []);
  if (!columns.some((c) => c.name === "oracle_id")) {
    await db.execAsync(`
      BEGIN;
      ALTER TABLE owned_cards ADD COLUMN oracle_id TEXT;
      ALTER TABLE owned_cards ADD COLUMN set_code TEXT;
      ALTER TABLE owned_cards ADD COLUMN set_name TEXT;
      ALTER TABLE owned_cards ADD COLUMN collector_number TEXT;
      ALTER TABLE owned_cards ADD COLUMN lang TEXT;
      ALTER TABLE owned_cards ADD COLUMN image_url TEXT;
      COMMIT;
    `);
  }

  // Fino alla versione 1.3.0 si salvavano solo colori e tipo.
  const details = await db.getAllAsync<{ name: string }>("PRAGMA table_info(card_details)", []);
  if (!details.some((c) => c.name === "faces")) {
    await db.execAsync(`
      BEGIN;
      ALTER TABLE card_details ADD COLUMN faces TEXT;
      ALTER TABLE card_details ADD COLUMN two_sided INTEGER;
      ALTER TABLE card_details ADD COLUMN image_url TEXT;
      COMMIT;
    `);
  }

  if (!details.some((c) => c.name === "identity")) {
    await db.execAsync(`
      BEGIN;
      ALTER TABLE card_details ADD COLUMN identity TEXT;
      ALTER TABLE card_details ADD COLUMN mana_value REAL;
      COMMIT;
    `);
  }

  if (!details.some((c) => c.name === "produces")) {
    await db.execAsync("ALTER TABLE card_details ADD COLUMN produces TEXT");
  }

  // Fino alla compilazione 13 i mazzi restavano sul dispositivo: quelli salvati sono da inviare.
  const decks = await db.getAllAsync<{ name: string }>("PRAGMA table_info(decks)", []);
  if (!decks.some((c) => c.name === "pending")) {
    await db.execAsync(`
      BEGIN;
      ALTER TABLE decks ADD COLUMN pending INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE decks ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
      COMMIT;
    `);
  }
  return db;
}
