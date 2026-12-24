import { addCards, listCards } from "../collection/collection";
import { getDb } from "../db/db";
import { mergeDecks, savedDecks } from "../decks/store";
import { GUEST_ID } from "./storage";

/** Quanto resta su questo dispositivo di cio' che si e' salvato senza account. */
export async function countGuestData(): Promise<{ cards: number; decks: number }> {
  const [cards, decks] = await Promise.all([listCards(GUEST_ID), savedDecks(GUEST_ID)]);
  return { cards: cards.reduce((sum, c) => sum + c.quantity, 0), decks: decks.length };
}

/**
 * Sposta nell'account cio' che si e' salvato senza. Va chiamata solo dopo una sincronizzazione
 * riuscita: le copie si sommano a quelle dell'account, che quindi devono essere gia' qui.
 */
export async function moveGuestData(userId: string): Promise<void> {
  await mergeDecks(userId, await savedDecks(GUEST_ID));
  await addCards(userId, await listCards(GUEST_ID));
  const db = await getDb(GUEST_ID);
  await db.execAsync("BEGIN; DELETE FROM owned_cards; DELETE FROM outbox; DELETE FROM decks; COMMIT;");
}
