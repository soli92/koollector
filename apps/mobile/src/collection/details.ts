import type { SQLiteDatabase } from "expo-sqlite";

import { getDb } from "../db/db";
import { chunks, findDetails, throttled } from "./scryfall";

/** `stats`: forza e costituzione, fedelta' o difesa, per esempio «4/4». I testi sono in inglese. */
export type Face = {
  name: string;
  manaCost: string;
  typeLine: string;
  text: string;
  stats: string;
};

export type Details = {
  oracleId: string;
  /** Le lettere di Scryfall, per esempio «WU»; vuoto se la carta e' incolore. */
  colors: string;
  /** Identita' di colore, nell'ordine WUBRG. null, come `manaValue`: da riscaricare. */
  identity: string | null;
  manaValue: number | null;
  /** Il mana che puo' dare, per esempio «CUR»; vuoto se non ne da'. null: non ancora scaricato. */
  produces: string | null;
  typeLine: string;
  /** Vuoto se Scryfall non conosce la carta; null se manca ancora, dopo un aggiornamento dell'app. */
  faces: Face[] | null;
  /** Ha un'immagine anche sul retro. Falso per avventure e carte divise, che hanno due facce ma un lato. */
  twoSided: boolean;
  /** Una stampa scelta da Scryfall: solo per mostrare la carta quando l'edizione non si sa. */
  imageUrl: string | null;
};

type DetailsRow = Omit<Details, "faces" | "twoSided"> & {
  faces: string | null;
  twoSided: number | null;
};
const COLUMNS =
  "oracle_id AS oracleId, colors, identity, mana_value AS manaValue, produces, type_line AS typeLine, faces, two_sided AS twoSided, image_url AS imageUrl";
const fromRow = (d: DetailsRow): Details => ({
  ...d,
  faces: d.faces === null ? null : JSON.parse(d.faces),
  twoSided: d.twoSided === 1,
});

/**
 * Si scaricano da Scryfall e restano su questo telefono, cosi' filtri e dettaglio funzionano senza
 * rete. Non fanno parte della collezione e non si sincronizzano.
 */
export async function listDetails(userId: string): Promise<Map<string, Details>> {
  const db = await getDb(userId);
  const rows = await db.getAllAsync<DetailsRow>(`SELECT ${COLUMNS} FROM card_details`, []);
  return new Map(rows.map((d) => [d.oracleId, fromRow(d)]));
}

/** I dettagli salvati di una carta, anche incompleti (`faces: null`). */
export async function getDetails(userId: string, oracleId: string): Promise<Details | null> {
  const db = await getDb(userId);
  const [row] = await db.getAllAsync<DetailsRow>(
    `SELECT ${COLUMNS} FROM card_details WHERE oracle_id = ?`,
    [oracleId]
  );
  return row ? fromRow(row) : null;
}

/** Scarica e salva i dettagli di una carta sola, senza aspettare le altre che mancano. */
export async function fetchDetails(
  userId: string,
  oracleId: string,
  signal: AbortSignal
): Promise<Details> {
  const details = await findDetails([oracleId], signal);
  await saveDetails(await getDb(userId), details);
  return details[0];
}

/**
 * Scarica i dettagli che mancano, per le carte possedute e per quelle in `others` (`oracleId`).
 * Restituisce false se non mancava nulla.
 */
export async function downloadDetails(
  userId: string,
  signal: AbortSignal,
  others: string[] = []
): Promise<boolean> {
  const db = await getDb(userId);
  const missing = await db.getAllAsync<{ id: string }>(
    `SELECT id FROM (
       SELECT COALESCE(oracle_id, card_id) AS id FROM owned_cards WHERE quantity > 0
       UNION SELECT value FROM json_each(?)
     ) WHERE id NOT IN (SELECT oracle_id FROM card_details WHERE identity IS NOT NULL)`,
    [JSON.stringify(others)]
  );
  await download(
    db,
    missing.map((r) => r.id),
    signal
  );
  return missing.length > 0;
}

/** Il mana prodotto, gia' salvato, delle carte richieste (`oracleId`). Mancano quelle da scaricare. */
export async function savedMana(userId: string, oracleIds: string[]): Promise<Map<string, string>> {
  const db = await getDb(userId);
  const rows = await db.getAllAsync<{ id: string; produces: string }>(
    `SELECT oracle_id AS id, produces FROM card_details
     WHERE produces IS NOT NULL AND oracle_id IN (SELECT value FROM json_each(?))`,
    [JSON.stringify(oracleIds)]
  );
  return new Map(rows.map((r) => [r.id, r.produces]));
}

/** Scarica di nuovo queste carte, per completare quelle salvate senza il mana prodotto. */
export async function downloadMana(userId: string, oracleIds: string[], signal: AbortSignal) {
  await download(await getDb(userId), oracleIds, signal);
}

async function download(db: SQLiteDatabase, oracleIds: string[], signal: AbortSignal) {
  const run = throttled(signal);
  for (const ids of chunks(oracleIds, 75)) {
    await saveDetails(db, await run(() => findDetails(ids, signal)));
  }
}

async function saveDetails(db: SQLiteDatabase, details: Details[]) {
  await db.runAsync(
    `INSERT OR REPLACE INTO card_details(oracle_id, colors, identity, mana_value, produces, type_line, faces, two_sided, image_url)
     SELECT value ->> 'oracleId', value ->> 'colors', value ->> 'identity', value ->> 'manaValue', value ->> 'produces', value ->> 'typeLine', value ->> 'faces',
       value ->> 'twoSided', value ->> 'imageUrl'
     FROM json_each(?)`,
    [JSON.stringify(details)]
  );
}
