import type { Line } from "../../modules/text-reader";
import { plain } from "../collection/filters";
import type { Card } from "../collection/collection";
import { distanceInside, isCardIn, type Match } from "./identify";

/**
 * Scansione continua: decide, una lettura dopo l'altra, quando c'e' una carta da cercare. Lavora sul
 * solo testo letto, cosi' una carta ferma sotto la fotocamera non costa richieste a Scryfall.
 */
export type Watch = {
  previous: Line[] | null;
  /** L'ultima carta contata, e da quante letture non si vede piu'. */
  counted: { card: Card; lines: Line[] } | null;
  gap: number;
  /** Testo cercato senza un esito certo. */
  refused: Line[] | null;
  tries: number;
};
export const START: Watch = { previous: null, counted: null, gap: 0, refused: null, tries: 0 };

/** Una lettura sbagliata capita: la stessa carta si conta di nuovo solo se sparisce per almeno tre. */
const GONE = 3;
const MAX_TRIES = 3;

/** `ask`: due letture di fila concordano su una carta non ancora contata. */
export function look(watch: Watch, lines: Line[]): { watch: Watch; ask: boolean } {
  const { counted, previous } = watch;
  const readable = useful(lines).length >= 2;
  const isCounted =
    readable && !!counted && (isCardIn(counted.card, lines) || isSameView(counted.lines, lines));
  if (isCounted && watch.gap < GONE) {
    return { watch: { ...watch, previous: null, gap: 0 }, ask: false };
  }
  const next: Watch = {
    ...watch,
    previous: readable ? lines : null,
    // Tornata dopo essere sparita: e' un'altra copia.
    ...(isCounted ? { counted: null, gap: 0 } : { gap: watch.gap + 1 }),
  };
  const isSteady =
    readable && !!previous && (hasSameTop(previous, lines) || isSameView(previous, lines));
  return { watch: next, ask: isSteady && !(isRefused(watch, lines) && watch.tries >= MAX_TRIES) };
}

const isRefused = ({ refused }: Watch, lines: Line[]) => !!refused && isSameView(refused, lines);

/**
 * L'esito della ricerca. Un nome dubbio si cerca una seconda volta prima di contarlo; `gaveUp`: la
 * carta non si riconosce, inutile insistere.
 */
export function answer(
  watch: Watch,
  lines: Line[],
  match: Match | null
): { watch: Watch; found: Match | null; gaveUp: boolean } {
  const tries = (isRefused(watch, lines) ? watch.tries : 0) + 1;
  if (match && (match.sure || tries > 1)) {
    const counted = { card: match.card, lines };
    return { watch: { ...START, counted }, found: match, gaveUp: false };
  }
  return {
    watch: { ...watch, refused: lines, tries },
    found: null,
    gaveUp: tries === MAX_TRIES,
  };
}

/** Le righe che distinguono una carta: non il copyright, uguale su tutte. */
const useful = (lines: Line[]) =>
  [...lines]
    .sort((a, b) => a.top - b.top)
    .filter((l) => !/©|™|wizards/i.test(l.text))
    .map((l) => plain(l.text))
    .filter((t) => t.replace(/[^\p{L}]/gu, "").length > 2);

function isAlike(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return long.length <= 1.6 * short.length && distanceInside(short, long) <= short.length / 5;
}

const hasSameTop = (a: Line[], b: Line[]) => isAlike(useful(a)[0], useful(b)[0]);

/** Piu' di meta' delle righe in comune. Due terre base dello stesso set ne hanno meta', non di piu'. */
function isSameView(a: Line[], b: Line[]): boolean {
  const [few, many] = [useful(a), useful(b)].sort((x, y) => x.length - y.length);
  const common = few.filter((text) => many.some((other) => isAlike(text, other))).length;
  return common >= 2 && common > few.length / 2;
}
