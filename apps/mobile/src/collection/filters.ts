import type { Card, OwnedCard } from "./collection";
import type { Details } from "./details";
import { t } from "../i18n/t";

/** Dentro un gruppo basta una scelta (vedi `matchColors` per «Multicolore»); i gruppi scelti devono valere tutti. */
export type Filters = { colors: string[]; types: string[]; sets: string[]; langs: string[] };
export const NO_FILTERS: Filters = { colors: [], types: [], sets: [], langs: [] };

/** Al posto della sigla del set, per le carte senza edizione. */
export const NO_EDITION = "";

export const COLORS: Record<string, string> = {
  W: t`Bianco`,
  U: t`Blu`,
  B: t`Nero`,
  R: t`Rosso`,
  G: t`Verde`,
  none: t`Incolore`,
  multi: t`Multicolore`,
};

export const TYPES: Record<string, string> = {
  Creature: t`Creatura`,
  Instant: t`Istantaneo`,
  Sorcery: t`Stregoneria`,
  Artifact: t`Artefatto`,
  Enchantment: t`Incantesimo`,
  Planeswalker: "Planeswalker",
  Battle: t`Battaglia`,
  Land: t`Terra`,
};

export const countFilters = (f: Filters) => Object.values(f).reduce((n, g) => n + g.length, 0);

/** Senza accenti ne' punteggiatura: «ulamogs» trova «Ulamog's». */
export const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’.,:!?"()]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const names = new WeakMap<Card, string>();
function plainNames(card: Card): string {
  let text = names.get(card);
  if (text === undefined) names.set(card, (text = plain(`${card.name} ${card.printedName ?? ""}`)));
  return text;
}

export function filterCards(
  cards: OwnedCard[],
  details: Map<string, Details>,
  text: string,
  filters: Filters
): OwnedCard[] {
  const words = plain(text).split(" ");
  const { colors, types, sets, langs } = filters;
  return cards.filter((card) => {
    if (!words.every((w) => plainNames(card).includes(w))) return false;
    if (sets.length && !sets.includes(card.setCode ?? NO_EDITION)) return false;
    if (langs.length && !langs.includes(card.lang ?? "")) return false;
    if (!colors.length && !types.length) return true;
    const known = details.get(card.oracleId);
    if (!known) return false;
    return (
      (!colors.length || matchColors(known.colors, colors)) &&
      (!types.length || types.some((t) => known.typeLine.includes(t)))
    );
  });
}

/** Con «Multicolore» la carta deve avere tutti i colori scelti, senza ne basta uno. */
function matchColors(colors: string, wanted: string[]): boolean {
  if (colors === "") return wanted.includes("none");
  const chosen = wanted.filter((c) => c !== "none" && c !== "multi");
  return wanted.includes("multi")
    ? colors.length > 1 && chosen.every((c) => colors.includes(c))
    : chosen.some((c) => colors.includes(c));
}

export type Option = { value: string; label: string; count: number };

/** Edizioni e lingue presenti nella collezione, con il numero di copie. */
export function countBy(
  cards: OwnedCard[],
  key: (card: OwnedCard) => { value: string; label: string } | null
): Option[] {
  const options = new Map<string, Option>();
  for (const card of cards) {
    const found = key(card);
    if (!found) continue;
    const option = options.get(found.value) ?? { ...found, count: 0 };
    option.count += card.quantity;
    options.set(found.value, option);
  }
  return [...options.values()].sort((a, b) => a.label.localeCompare(b.label));
}
