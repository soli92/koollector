import type { SavedDeck } from "./store";

/** Per un colore: quanti simboli chiedono i costi e quante terre lo danno. */
export type ManaSource = { color: string; symbols: number; lands: number };

const LANDS = "Terre";

/** I mazzi composti nell'app non sanno quale mana producono le terre: un conto a zero ingannerebbe. */
export const knowsMana = (deck: SavedDeck): boolean =>
  deck.ci.length > 0 &&
  deck.lista.some((l) => l.sezione === LANDS && deck.carte[l.cardId]?.produce?.length > 0);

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
