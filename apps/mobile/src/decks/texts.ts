import { downloadDetails } from "../collection/details";
import type { SavedDeck } from "./store";

/**
 * Scarica i testi delle carte dei mazzi, da leggere poi senza rete. Continua anche se si cambia
 * schermata; se manca la rete, ogni carta si scarica quando si apre.
 */
export function downloadTexts(userId: string, decks: SavedDeck[]) {
  if (!decks.length) return;
  const cards = decks.flatMap((d) => Object.values(d.carte));
  const ids = [...new Set(cards.flatMap((c) => c.oracleId ?? []))];
  downloadDetails(userId, new AbortController().signal, ids).catch((e) =>
    console.warn("deck details", e)
  );
}
