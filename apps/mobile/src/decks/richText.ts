import type { SavedDeck } from "./store";

/** Un pezzo di testo: semplice, simbolo di mana («R/G») o carta che si apre toccandola. */
export type Piece =
  | { kind: "text"; text: string }
  | { kind: "symbol"; text: string }
  | { kind: "card"; text: string; cardId: string };

const BASICS = ["Plains", "Island", "Swamp", "Mountain", "Forest"];
const escaped = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Senza \p{L}, che non tutti i motori JavaScript dei telefoni conoscono.
const isLetter = (char: string | undefined) => !!char && /[a-zà-öø-ÿ]/i.test(char);

/** Come nella vetrina: niente nomi cortissimi ne' terre base, che nel testo sono spesso altro. */
const namesIn = ({ ix, carte }: SavedDeck) =>
  Object.keys(ix)
    .filter((n) => n.length > 4 && !BASICS.includes(n) && carte[ix[n]]?.oracleId)
    .sort((a, b) => b.length - a.length); // «Sol Ring of X» prima di «Sol Ring»

/** Divide un testo del report. Un nome vale solo intero: «Vulcan» non si apre dentro «Vulcani». */
export function piecesOf(text: string, deck: SavedDeck): Piece[] {
  const rx = new RegExp(["\\{([^{}\\s]+)\\}", ...namesIn(deck).map(escaped)].join("|"), "g");
  const pieces: Piece[] = [];
  let done = 0;
  for (const match of text.matchAll(rx)) {
    const [found, symbol] = match;
    const end = match.index + found.length;
    if (!symbol && (isLetter(text[match.index - 1]) || isLetter(text[end]))) continue;
    if (match.index > done) pieces.push({ kind: "text", text: text.slice(done, match.index) });
    pieces.push(
      symbol
        ? { kind: "symbol", text: symbol }
        : { kind: "card", text: found, cardId: deck.ix[found] }
    );
    done = end;
  }
  if (done < text.length) pieces.push({ kind: "text", text: text.slice(done) });
  return pieces;
}
