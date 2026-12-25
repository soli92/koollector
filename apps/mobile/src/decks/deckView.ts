import { knowsMana } from "./mana";
import type { DeckCard, DeckLine, SavedDeck } from "./store";
import { t, translate } from "../i18n/t";

/** Il solo bracket non basta: e' gia' in cima alla pagina, ed e' cio' che resta a un mazzo condiviso. */
export function hasJudgement({ rubrica, pro, contro }: SavedDeck): boolean {
  return [rubrica, pro, contro].some((part) => !!part?.length);
}

/** Le sezioni della pagina, nell'ordine dei report. Una sezione senza dati non si mostra. */
const SECTIONS = [
  { id: "pile", title: t`Il mazzo, carta per carta`, has: (d: SavedDeck) => d.lista.length > 0 },
  { id: "mana", title: t`Da dove arriva il mana`, has: knowsMana },
  { id: "giudizi", title: t`Come sta il mazzo`, has: hasJudgement },
  { id: "lavori", title: t`Su cosa lavorare`, has: (d: SavedDeck) => !!d.lavori?.length },
  {
    id: "scambi",
    title: ({ scambi }: SavedDeck) =>
      scambi?.length === 1 ? t`Uno scambio proposto` : t`${scambi?.length} scambi proposti`,
    has: (d: SavedDeck) => !!d.scambi?.length,
  },
  { id: "desideri", title: t`Carte da cercare`, has: (d: SavedDeck) => !!d.desideri?.length },
  { id: "lista", title: t`La lista`, has: (d: SavedDeck) => d.lista.length > 0 },
  { id: "fonti", title: t`Fonti e data`, has: () => true },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

export const sectionsOf = (deck: SavedDeck): { id: SectionId; title: string }[] =>
  SECTIONS.filter((s) => s.has(deck)).map(({ id, title }) => ({
    id,
    title: typeof title === "function" ? title(deck) : title,
  }));

/** «−A / +B: motivo» diventa «B al posto di A: motivo». Un testo scritto in altro modo resta com'e'. */
export function swapAsText(text: string): string {
  const [, out, into, why = ""] = /^[−-](.+?) \/ \+([^:]+)(:.*)?$/.exec(text) ?? [];
  return out ? t`${into} al posto di ${out}` + why : text;
}

const MARKS: Record<string, string> = {
  Forte: t`Punti forti`,
  Ok: t`Nella norma`,
  Debole: t`Punti deboli`,
};

/** Le voci della rubrica divise per giudizio. Uno sconosciuto resta, in fondo, con il suo nome. */
export function marksOf({ rubrica }: SavedDeck) {
  const all = rubrica ?? [];
  return [...new Set([...Object.keys(MARKS), ...all.map((r) => r.giudizio)])]
    .map((g) => ({ name: MARKS[g] ?? g, marks: all.filter((r) => r.giudizio === g) }))
    .filter(({ marks }) => marks.length > 0);
}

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

/** I gruppi con le sole carte che hanno il testo nel nome o nel tipo, in inglese o come titolo del gruppo. */
export function findIn(deck: SavedDeck, text: string): DeckGroup[] {
  const wanted = text.trim().toLowerCase();
  if (!wanted) return groupsOf(deck);
  return groupsOf({
    ...deck,
    lista: deck.lista.filter((l) =>
      [l.nome, deck.carte[l.cardId]?.tipo, translate(l.sezione)]
        .join("\n")
        .toLowerCase()
        .includes(wanted)
    ),
  });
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
