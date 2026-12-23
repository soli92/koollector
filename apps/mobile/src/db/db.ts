import * as SQLite from "expo-sqlite";

const open = new Map<string, Promise<SQLite.SQLiteDatabase>>();

/**
 * Archivio locale di un account. Ogni account ha il suo file: chi entra dopo sullo stesso telefono
 * non vede i dati degli altri e non invia le loro modifiche in attesa. All'uscita non si cancella nulla.
 */
export function getDb(userId: string): Promise<SQLite.SQLiteDatabase> {
  let db = open.get(userId);
  if (!db) {
    db = openDb(userId);
    open.set(userId, db);
    // Un'apertura fallita non va ricordata: la prossima chiamata riprova.
    db.catch(() => open.delete(userId));
  }
  return db;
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
      PRIMARY KEY (collection_id, card_id)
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
  return db;
}
