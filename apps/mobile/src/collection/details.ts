import { getDb } from "../db/db";
import { chunks, findDetails, throttled } from "./scryfall";

/** `colors`: le lettere di Scryfall, per esempio «WU»; vuoto se la carta e' incolore. */
export type Details = { oracleId: string; colors: string; typeLine: string };

/**
 * Colori e tipi servono solo ai filtri. Si scaricano da Scryfall e restano su questo telefono:
 * non fanno parte della collezione e non si sincronizzano.
 */
export async function listDetails(userId: string): Promise<Map<string, Details>> {
  const db = await getDb(userId);
  const rows = await db.getAllAsync<Details>(
    "SELECT oracle_id AS oracleId, colors, type_line AS typeLine FROM card_details",
    []
  );
  return new Map(rows.map((d) => [d.oracleId, d]));
}

/** Scarica i dettagli delle carte che non li hanno ancora. Restituisce false se non mancava nulla. */
export async function downloadDetails(userId: string, signal: AbortSignal): Promise<boolean> {
  const db = await getDb(userId);
  const missing = await db.getAllAsync<{ id: string }>(
    `SELECT DISTINCT COALESCE(oracle_id, card_id) AS id FROM owned_cards
     WHERE quantity > 0 AND COALESCE(oracle_id, card_id) NOT IN (SELECT oracle_id FROM card_details)`,
    []
  );
  const run = throttled(signal);
  for (const group of chunks(missing, 75)) {
    const details = await run(() => findDetails(group.map((r) => r.id), signal));
    await db.runAsync(
      `INSERT OR REPLACE INTO card_details(oracle_id, colors, type_line)
       SELECT value ->> 'oracleId', value ->> 'colors', value ->> 'typeLine' FROM json_each(?)`,
      [JSON.stringify(details)]
    );
  }
  return missing.length > 0;
}
