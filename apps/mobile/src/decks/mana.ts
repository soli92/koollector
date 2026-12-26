import type { SavedDeck } from "./store";

/** Per un colore: quanti simboli chiedono i costi e quante terre lo danno. */
export type ManaSource = { color: string; symbols: number; lands: number };

const LANDS = "Terre";

/** Senza sapere quale mana producono le terre, un conto a zero ingannerebbe. */
export const knowsMana = (deck: SavedDeck): boolean =>
  deck.ci.length > 0 &&
  deck.lista.some((l) => l.sezione === LANDS && deck.carte[l.cardId]?.produce?.length > 0);

/**
 * Le terre (`oracleId`) di cui il mazzo non dice che mana producono. Nei mazzi composti nell'app sono
 * tutte: il dato sta fra i dettagli delle carte. In quelli dei report una terra senza mana non ne produce.
 */
export const landsToLookUp = (deck: SavedDeck): string[] =>
  deck.origine === "app" && deck.ci.length > 0
    ? deck.lista.flatMap((l) => (l.sezione === LANDS && deck.carte[l.cardId]?.oracleId) || [])
    : [];

/** Il mazzo con il mana prodotto da ogni terra; invariato se ne manca anche una sola. */
export function withLandMana(deck: SavedDeck, produced: Map<string, string>): SavedDeck {
  const lands = new Set(landsToLookUp(deck));
  if (![...lands].every((id) => produced.has(id))) return deck;
  const carte = Object.entries(deck.carte).map(([cardId, card]) => {
    const isLand = card.oracleId !== null && lands.has(card.oracleId);
    return [cardId, isLand ? { ...card, produce: [...produced.get(card.oracleId!)!] } : card];
  });
  return { ...deck, carte: Object.fromEntries(carte) };
}

/**
 * Stesso conto della vetrina della factory. Un simbolo ibrido vale per entrambi i colori. Una terra
 * che ne cerca un'altra non ha `produce` nei dati, quindi non e' una fonte.
 */
export const manaOf = (deck: SavedDeck): ManaSource[] =>
  deck.ci.map((color) => {
    let symbols = 0;
    let lands = 0;
    for (const { cardId, quantita, sezione } of deck.lista) {
      const card = deck.carte[cardId];
      if (sezione === LANDS) lands += card.produce?.includes(color) ? quantita : 0;
      else {
        const asked = card.costo.match(/\{[^}]+\}/g) ?? [];
        symbols += quantita * asked.filter((s) => s.includes(color)).length;
      }
    }
    return { color, symbols, lands };
  });
