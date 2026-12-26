import type { Line } from "../../modules/text-reader";
import { withoutEdition, type Card } from "../collection/collection";
import { plain } from "../collection/filters";
import {
  editionsUrl,
  findByName,
  findPrint,
  listEditions,
  throttled,
} from "../collection/scryfall";

export type Match = {
  /** Senza edizione se si e' letto solo il nome e le stampe possibili sono piu' d'una. */
  card: Card;
  /** false se il nome sulla carta non conferma quello trovato: va controllato a occhio. */
  sure: boolean;
};
type Print = { setCode: string; lang: string };

// Sigle di lingua stampate sulle carte.
const LANGS: Record<string, string> = {
  EN: "en",
  IT: "it",
  FR: "fr",
  DE: "de",
  ES: "es",
  SP: "es",
  PT: "pt",
  JP: "ja",
  KR: "ko",
  RU: "ru",
  CS: "zhs",
  CT: "zht",
};
const PRINT = new RegExp(
  `\\b(?!CBS)(?=\\d?[A-Z])([A-Z0-9]{3,5})(\\s*[^\\w\\s]{1,3}\\s*|\\s+)(${Object.keys(LANGS).join("|")})\\b`,
  "g"
);
const MAX_NAMES = 4;

/** Set e lingua dalla riga in basso, «TRK • IT»; il numero da «U 0208» oppure «146/249». */
export function readPrint(lines: Line[]): { prints: Print[]; number: string | null } {
  const texts = [...lines]
    .sort((a, b) => a.top - b.top)
    .map((l) => l.text)
    .filter((t) => !/©|™|wizards/i.test(t)); // «© 2026 CBS.» non e' ne' un set ne' un numero
  const found = [...texts.join(" ").matchAll(PRINT)];
  // Prima dove c'e' il simbolo tra set e lingua, poi in ordine: «JONAS DE» e' il nome dell'artista.
  found.sort((a, b) => Number(!a[2].trim()) - Number(!b[2].trim()));
  const prints = found.map(([, set, , lang]) => ({
    setCode: set.toLowerCase(),
    lang: LANGS[lang],
  }));

  for (const text of texts.reverse()) {
    const match =
      /(?:^|\s)(\d{1,3})\s*\/\s*\d{3,4}\b/.exec(text) ??
      /^(?:[A-Z]\s*)?([0-9OIl]{4})(?:\s*[A-Z])?$/.exec(text.trim());
    const number = match && Number(match[1].replace(/O/g, "0").replace(/[Il]/g, "1"));
    if (number) return { prints, number: String(number) };
  }
  return { prints, number: null };
}

/** Cerca la carta su Scryfall. null se il testo letto non basta. `run`: da condividere tra ricerche ravvicinate. */
export async function identify(
  lines: Line[],
  signal?: AbortSignal,
  run = throttled(signal)
): Promise<Match | null> {
  const { prints, number } = readPrint(lines);

  let unconfirmed: Card | null = null;
  if (number) {
    for (const { setCode, lang } of prints.slice(0, 2)) {
      const card = await run(() => findPrint(setCode, number, lang, signal));
      if (card && lines.some((l) => isNameIn(card, l.text))) return { card, sure: true };
      unconfirmed ??= card;
    }
  }

  // Il nome e' tra le prime righe leggibili. Se la riga in basso ha gia' dato una carta, il nome la
  // smentisce solo con un'altra dello stesso set: tra le righe c'e' anche il disegno letto per sbaglio.
  for (const text of topTexts(lines)) {
    const card = await run(() => findByName(text, signal));
    if (!card || !isNameIn(card, text) || !isShortEnough(card, text)) continue;
    const isClean = plain(text).length <= 1.2 * shortest(card);
    const lang = prints[0]?.lang ?? card.lang ?? "en";
    const { editions } = await run(() => listEditions(editionsUrl(card.oracleId, lang), signal));
    const inSet = editions.filter((c) => prints.some((p) => p.setCode === c.setCode));
    if (unconfirmed && !inSet.length) continue;
    const sameNumber = (inSet.length ? inSet : editions).filter(
      (c) => c.collectorNumber === number
    );
    const [only, ...others] = sameNumber.length ? sameNumber : inSet;
    if (only && !others.length) return { card: only, sure: true };
    return {
      card: { ...withoutEdition(card), printedName: card.printedName },
      sure: inSet.length > 0 || isClean,
    };
  }
  return unconfirmed && { card: unconfirmed, sure: false };
}

/** Le prime righe leggibili, dall'alto: tra queste c'e' il nome. */
const topTexts = (lines: Line[]) =>
  [...lines]
    .sort((a, b) => a.top - b.top)
    .map((l) => l.text.trim())
    .filter((t) => plain(t).replace(/[^\p{L}]/gu, "").length > 2)
    .slice(0, MAX_NAMES);

/** Oltre al nome, la riga puo' avere solo poco altro: «Wall» non e' «Wall of Omens». */
const isShortEnough = (card: Card, text: string) => plain(text).length <= 1.6 * shortest(card);

/** La carta e' quella che si legge, senza chiedere nulla a Scryfall. */
export const isCardIn = (card: Card, lines: Line[]): boolean =>
  topTexts(lines).some((text) => isShortEnough(card, text) && isNameIn(card, text));

const faces = (card: Card) =>
  [card.name, card.printedName ?? ""]
    .flatMap((n) => n.split(" // "))
    .map(plain)
    .filter(Boolean);
const shortest = (card: Card) => Math.min(...faces(card).map((n) => n.length));

/** Il nome compare nel testo, tollerando un carattere sbagliato ogni cinque. */
function isNameIn(card: Card, text: string): boolean {
  return faces(card).some((name) => distanceInside(name, plain(text)) <= name.length / 5);
}

/** Modifiche minime per trasformare `name` in una parte qualsiasi di `text`. */
export function distanceInside(name: string, text: string): number {
  let row = new Array<number>(text.length + 1).fill(0);
  for (let i = 1; i <= name.length; i++) {
    const next = [i];
    for (let j = 1; j <= text.length; j++) {
      const change = row[j - 1] + (name[i - 1] === text[j - 1] ? 0 : 1);
      next.push(Math.min(change, row[j] + 1, next[j - 1] + 1));
    }
    row = next;
  }
  return Math.min(...row);
}
