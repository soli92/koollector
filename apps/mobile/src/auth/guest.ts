import { addCards, listCards } from "../collection/collection";
import { getDb } from "../db/db";
import { mergeDecks, savedDecks } from "../decks/store";
import { listGames, saveGame } from "../game/store";
import { GUEST_ID } from "./storage";

export type GuestCount = { cards: number; decks: number; games: number };

/** Quanto resta su questo dispositivo di cio' che si e' salvato senza account. */
export async function countGuestData(): Promise<GuestCount> {
  const [cards, decks, games] = await Promise.all([
    listCards(GUEST_ID),
    savedDecks(GUEST_ID),
    listGames(GUEST_ID),
  ]);
  return {
    cards: cards.reduce((sum, c) => sum + c.quantity, 0),
    decks: decks.length,
    games: games.length,
  };
}

/**
 * Sposta nell'account cio' che si e' salvato senza. Va chiamata solo dopo una sincronizzazione
 * riuscita: le copie si sommano a quelle dell'account, che quindi devono essere gia' qui.
 */
export async function moveGuestData(userId: string): Promise<void> {
  await mergeDecks(userId, await savedDecks(GUEST_ID));
  await addCards(userId, await listCards(GUEST_ID));
  for (const game of await listGames(GUEST_ID)) await saveGame(userId, game);
  const db = await getDb(GUEST_ID);
  await db.execAsync(
    "BEGIN; DELETE FROM owned_cards; DELETE FROM outbox; DELETE FROM decks; DELETE FROM games; COMMIT;",
  );
}
