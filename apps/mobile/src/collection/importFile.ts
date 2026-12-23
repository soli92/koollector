import { withoutEdition, type Card, type OwnedCard } from "./collection";
import { findCards, findTranslations, LANGUAGES, type Identifier } from "./scryfall";

export type Row = {
  /** Riga cosi' com'e' nel file, da mostrare se qualcosa non va. */
  source: string;
  name: string;
  quantity: number;
  scryfallId?: string;
  setCode?: string;
  collectorNumber?: string;
  lang?: string;
  printedName?: string;
};

export type ImportResult = {
  cards: OwnedCard[];
  /** Carta riconosciuta, ma non l'edizione indicata: entra come «Edizione da scegliere». */
  doubtful: string[];
  /** Righe che non si possono importare. */
  unknown: string[];
};

const LANGUAGE_NAMES: Record<string, string> = {
  italian: "it", english: "en", french: "fr", german: "de", spanish: "es", portuguese: "pt",
  japanese: "ja", korean: "ko", russian: "ru", "simplified chinese": "zhs",
  "traditional chinese": "zht", "chinese simplified": "zhs", "chinese traditional": "zht",
  zh_cn: "zhs", zh_tw: "zht", jp: "ja", kr: "ko", sp: "es",
};

// Nomi delle colonne nelle esportazioni piu' comuni, ManaBox compresa.
const COLUMNS = {
  name: ["name", "card name", "nome"],
  quantity: ["quantity", "count", "qty", "quantita", "quantità"],
  setCode: ["set code", "edition code", "set"],
  collectorNumber: ["collector number", "card number", "number"],
  lang: ["language", "lang", "lingua"],
  scryfallId: ["scryfall id"],
  printedName: ["printed name"],
};

/** Legge un CSV con intestazione oppure una lista «2 Nome (SET) 123». */
export function parseCards(text: string): { rows: Row[]; unknown: string[] } {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const firstLine = clean.slice(0, (clean + "\n").indexOf("\n"));
  const separator = [",", ";", "\t"].find((s) => columnsOf(parseCsv(firstLine, s)[0]));
  return separator ? fromCsv(parseCsv(clean, separator), separator) : fromList(clean);
}

function columnsOf(header: string[] = []) {
  const names = header.map((h) => h.trim().toLowerCase());
  const find = (aliases: string[]) => names.findIndex((n) => aliases.includes(n));
  const columns = Object.entries(COLUMNS).map(([key, aliases]) => [key, find(aliases)] as const);
  const index = Object.fromEntries(columns) as Record<keyof typeof COLUMNS, number>;
  return index.name >= 0 && index.quantity >= 0 ? index : null;
}

function fromCsv(lines: string[][], separator: string) {
  const columns = columnsOf(lines[0])!;
  const rows: Row[] = [];
  const unknown: string[] = [];
  for (const line of lines.slice(1)) {
    const source = line.join(separator).trim();
    const get = (key: keyof typeof COLUMNS) => line[columns[key]]?.trim() || undefined;
    const name = get("name");
    const quantity = toQuantity(get("quantity"));
    if (!source.replaceAll(separator, "")) continue;
    if (!name || !quantity) {
      unknown.push(source);
      continue;
    }
    const lang = get("lang")?.toLowerCase();
    rows.push({
      source: `${quantity} ${name}`,
      name,
      quantity,
      scryfallId: get("scryfallId"),
      setCode: get("setCode")?.toLowerCase(),
      collectorNumber: get("collectorNumber"),
      lang: lang && (LANGUAGE_NAMES[lang] ?? lang),
      printedName: get("printedName"),
    });
  }
  return { rows, unknown };
}

function fromList(text: string) {
  const rows: Row[] = [];
  const unknown: string[] = [];
  for (const raw of text.split("\n")) {
    const source = raw.trim();
    if (!source || source.startsWith("#") || source.startsWith("//")) continue;
    const match = /^(\d+)x?\s+(.+?)(?:\s+\((\w+)\)(?:\s+([^\s*]+))?)?(?:\s+\*\w\*)?$/.exec(source);
    const quantity = toQuantity(match?.[1]);
    if (!match || !quantity) unknown.push(source);
    else {
      const [, , name, setCode, collectorNumber] = match;
      rows.push({ source, name, quantity, setCode: setCode?.toLowerCase(), collectorNumber });
    }
  }
  return { rows, unknown };
}

function toQuantity(value?: string): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n < 10_000 ? n : null;
}

/** Campi tra virgolette, con virgolette raddoppiate e a capo all'interno. */
function parseCsv(text: string, separator: string): string[][] {
  const lines: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const line = lines[lines.length - 1];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        line[line.length - 1] += '"';
        i++;
      } else quoted = !quoted;
    } else if (quoted) line[line.length - 1] += ch;
    else if (ch === separator) line.push("");
    else if (ch === "\n") lines.push([""]);
    else line[line.length - 1] += ch;
  }
  return lines;
}

/** Cerca le carte del file su Scryfall. `onProgress` riceve la parte completata, da 0 a 1. */
export async function resolveCards(
  file: { rows: Row[]; unknown: string[] },
  onProgress: (done: number) => void,
  signal?: AbortSignal
): Promise<ImportResult> {
  const { rows } = file;
  const editions = new Map<Row, Card>();
  const byName = new Map<Row, Card>();
  const run = throttled(signal);

  // 1) La stampa indicata dal file, se il nome corrisponde.
  const withPrint = rows.filter((r) => r.scryfallId || (r.setCode && r.collectorNumber));
  await lookup(withPrint, (r) =>
    r.scryfallId ? { id: r.scryfallId } : { set: r.setCode!, collector_number: r.collectorNumber! }
  );

  // 2) La stessa stampa nella lingua indicata: per set e numero Scryfall risponde in inglese.
  for (const lang of new Set(withPrint.map((r) => r.lang))) {
    if (!lang) continue;
    const other = withPrint.filter((r) => r.lang === lang && isOtherLanguage(editions.get(r), lang));
    for (const group of chunks(other, 25)) {
      const cards = group.map((r) => editions.get(r)!);
      const found =
        lang in LANGUAGES ? await run(() => findTranslations(cards, lang, signal)) : [];
      for (const [i, row] of group.entries()) {
        const { setCode, collectorNumber } = cards[i];
        const card = found.find(
          (c) => c.setCode === setCode && c.collectorNumber === collectorNumber
        );
        byName.set(row, withoutEdition(cards[i]));
        if (card) editions.set(row, card);
        else editions.delete(row);
      }
    }
  }

  // 3) Il resto per nome, senza edizione.
  await lookup(
    rows.filter((r) => !editions.has(r) && !byName.has(r)),
    (r) => ({ name: r.name.split(" // ")[0] })
  );
  onProgress(1);

  const cards = new Map<string, OwnedCard>();
  const result: ImportResult = { cards: [], doubtful: [], unknown: [...file.unknown] };
  for (const row of rows) {
    const card = editions.get(row) ?? byName.get(row);
    if (!card) {
      result.unknown.push(row.source);
      continue;
    }
    if (!editions.has(row) && (row.scryfallId || row.setCode)) result.doubtful.push(row.source);
    const quantity = (cards.get(card.cardId)?.quantity ?? 0) + row.quantity;
    const printedName = card.printedName ?? row.printedName ?? null;
    cards.set(card.cardId, { ...card, printedName, quantity });
  }
  result.cards = [...cards.values()];
  return result;

  async function lookup(wanted: Row[], identify: (row: Row) => Identifier) {
    for (const group of chunks(wanted, 75)) {
      const ids = new Map(group.map((r) => [JSON.stringify(identify(r)), identify(r)]));
      const found = await run(() => findCards([...ids.values()], signal));
      const cards = new Map([...ids.keys()].map((key, i) => [key, found[i]]));
      for (const row of group) {
        const id = identify(row);
        const card = cards.get(JSON.stringify(id));
        if (!card || !isSameName(card, row.name)) continue;
        if ("name" in id) byName.set(row, { ...withoutEdition(card), printedName: null });
        else editions.set(row, card);
      }
      onProgress(Math.min(0.99, (editions.size + byName.size) / rows.length));
    }
  }
}

const isOtherLanguage = (card: Card | undefined, lang: string) => !!card && card.lang !== lang;

function isSameName(card: Card, name: string): boolean {
  const front = (s: string) =>
    s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(" // ")[0].trim();
  return [card.name, card.printedName ?? ""].some((n) => front(n) === front(name));
}

function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

/** Scryfall accetta al massimo due di queste richieste al secondo. */
function throttled(signal?: AbortSignal) {
  let next = 0;
  return async <T>(request: () => Promise<T>): Promise<T> => {
    const wait = next - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    signal?.throwIfAborted?.();
    next = Date.now() + 550;
    return request();
  };
}
