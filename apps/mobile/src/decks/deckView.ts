import type { DeckCard, DeckLine, SavedDeck } from "./store";
import { t } from "../i18n/t";

/** Le sezioni della pagina, nell'ordine dei report. Una sezione senza dati non si mostra. */
const SECTIONS = [
  { id: "lista", title: t`La lista`, has: (d: SavedDeck) => d.lista.length > 0 },
  { id: "fonti", title: t`Fonti e data`, has: () => true },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

export const sectionsOf = (deck: SavedDeck): { id: SectionId; title: string }[] =>
  SECTIONS.filter((s) => s.has(deck)).map(({ id, title }) => ({ id, title }));

export type DeckGroup = { name: string; count: number; lines: DeckLine[] };

/** La lista divisa per tipo, nell'ordine del pacchetto. */
export function groupsOf(deck: SavedDeck): DeckGroup[] {
  const groups = new Map<string, DeckGroup>();
  for (const line of deck.lista) {
    const group = groups.get(line.sezione) ?? { name: line.sezione, count: 0, lines: [] };
    group.count += line.quantita;
    group.lines.push(line);
    groups.set(line.sezione, group);
  }
  return [...groups.values()];
}

/** Le carte accanto al comandante, al massimo quattro. Quelle senza dati si saltano. */
export const fanOf = (deck: SavedDeck): { name: string; card: DeckCard }[] =>
  (deck.ventaglio ?? [])
    .flatMap((name) => {
      const card = deck.carte[deck.ix[name]];
      return card ? [{ name, card }] : [];
    })
    .slice(0, 4);

export const listAsText = (deck: SavedDeck) =>
  deck.lista.map((l) => `${l.quantita} ${l.nome}`).join("\n");
