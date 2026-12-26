import { getDb } from "../db/db";
import type { Game } from "./game";

const read = (rows: { data: string }[]): Game[] => rows.map((r) => JSON.parse(r.data));

export async function saveGame(userId: string, game: Game): Promise<void> {
  const db = await getDb(userId);
  await db.runAsync(
    `INSERT INTO games (id, started_at, ended_at, data) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET ended_at = excluded.ended_at, data = excluded.data`,
    [game.id, game.startedAt, game.endedAt, JSON.stringify(game)]
  );
}

/** Tutte, dalla piu' recente. */
export async function listGames(userId: string): Promise<Game[]> {
  const db = await getDb(userId);
  return read(await db.getAllAsync("SELECT data FROM games ORDER BY started_at DESC", []));
}

/** La partita in corso, se c'e'. */
export async function currentGame(userId: string): Promise<Game | undefined> {
  return (await listGames(userId)).find((g) => !g.endedAt);
}

/** Toglie tutte le partite finite; quella in corso resta. */
export async function clearHistory(userId: string): Promise<void> {
  const db = await getDb(userId);
  await db.runAsync("DELETE FROM games WHERE ended_at IS NOT NULL", []);
}

export async function removeGame(userId: string, id: string): Promise<void> {
  const db = await getDb(userId);
  await db.runAsync("DELETE FROM games WHERE id = ?", [id]);
}
