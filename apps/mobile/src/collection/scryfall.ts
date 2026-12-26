import type { Card } from "./collection";
import type { Details } from "./details";
import type { Side, Token } from "../game/tokens";
import { t } from "../i18n/t";

type Images = { small?: string };
type Face = {
  name?: string;
  oracle_id?: string;
  printed_name?: string;
  image_uris?: Images;
  colors?: string[];
  color_identity?: string[];
  cmc?: number;
  mana_cost?: string;
  type_line?: string;
  oracle_text?: string;
  power?: string;
  toughness?: string;
  loyalty?: string;
  defense?: string;
};
type ScryfallCard = Face & {
  id: string;
  name: string;
  set: string;
  set_name: string;
  collector_number: string;
  lang: string;
  image_status?: string;
  card_faces?: Face[];
  /** Carte collegate: tra queste i token che la carta crea. */
  all_parts?: { id: string; component: string; type_line: string }[];
};
type Page = { data: ScryfallCard[]; next_page?: string; not_found?: object[] };

export const LANGUAGES: Record<string, string> = {
  it: t`Italiano`,
  en: t`Inglese`,
  fr: t`Francese`,
  de: t`Tedesco`,
  es: t`Spagnolo`,
  pt: t`Portoghese`,
  ja: t`Giapponese`,
  ko: t`Coreano`,
  ru: t`Russo`,
  zhs: t`Cinese semplificato`,
  zht: t`Cinese tradizionale`,
};

const searchUrl = (query: string, options: string) =>
  `https://api.scryfall.com/cards/search?q=${encodeURIComponent(query)}&${options}`;

/** Con una rete debole una richiesta puo' restare appesa: oltre questo tempo vale come fallita. */
const TIMEOUT_MS = 15_000;

/** null se Scryfall non trova nulla. */
async function request<T>(url: string, signal?: AbortSignal, body?: object): Promise<T | null> {
  // `AbortSignal.any` e `AbortSignal.timeout` mancano sul telefono.
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, TIMEOUT_MS);
  signal?.addEventListener("abort", abort);
  if (signal?.aborted) abort();
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      // Scryfall rifiuta le richieste senza User-Agent e Accept.
      headers: {
        "User-Agent": "Koollector/1.0",
        Accept: "application/json",
        ...(body && { "Content-Type": "application/json" }),
      },
      ...(body && { method: "POST", body: JSON.stringify(body) }),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Scryfall: HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

const getPage = async (url: string, signal?: AbortSignal, body?: object) =>
  (await request<Page>(url, signal, body)) ?? { data: [] };

async function getCard(
  path: string,
  signal?: AbortSignal,
): Promise<Card | null> {
  const card = await request<ScryfallCard>(
    `https://api.scryfall.com/cards/${path}`,
    signal,
  );
  return card && toCard(card);
}

export const findPrint = (
  set: string,
  number: string,
  lang: string,
  signal?: AbortSignal,
) => getCard([set, number, lang].map(encodeURIComponent).join("/"), signal);

/** Tollera qualche errore di lettura e accetta i nomi tradotti. */
export const findByName = (name: string, signal?: AbortSignal) =>
  getCard(`named?fuzzy=${encodeURIComponent(name)}`, signal);

function toCard(c: ScryfallCard): Card | null {
  const front = c.card_faces?.[0];
  const oracleId = c.oracle_id ?? front?.oracle_id;
  if (!oracleId) return null;
  const faces = c.card_faces
    ?.map((f) => f.printed_name)
    .filter(Boolean)
    .join(" // ");
  // «placeholder» e' un cartello di Scryfall, non la carta.
  const hasImage =
    c.image_status !== "placeholder" && c.image_status !== "missing";
  return {
    cardId: c.id,
    oracleId,
    name: c.name,
    printedName: c.printed_name || faces || null,
    setCode: c.set,
    setName: c.set_name,
    collectorNumber: c.collector_number,
    lang: c.lang,
    imageUrl: (hasImage && (c.image_uris ?? front?.image_uris)?.small) || null,
  };
}

/** Ogni parola tra virgolette: senza, Scryfall leggerebbe «or» e «-» come operatori. */
export function buildQuery(text: string): string {
  const words = text.replace(/["\\]/g, " ").split(/\s+/).filter(Boolean);
  return `${words.map((w) => `"${w}"`).join(" ")} lang:any game:paper`;
}

/**
 * Cerca per nome in tutte le lingue stampate: una stampa qualsiasi per ogni carta.
 * I nomi uguali al testo cercato vengono per primi.
 */
export async function searchCards(
  text: string,
  signal?: AbortSignal,
): Promise<Card[]> {
  const { data } = await getPage(
    searchUrl(buildQuery(text), "unique=cards&order=name"),
    signal,
  );
  const cards = new Map<string, Card>();
  for (const card of data.map(toCard)) {
    if (card && !cards.has(card.oracleId)) cards.set(card.oracleId, card);
  }

  const wanted = text.trim().toLowerCase();
  const rank = ({ name, printedName }: Card) => {
    const names = [name, printedName ?? ""].map((n) => n.toLowerCase());
    if (names.includes(wanted)) return 0;
    return names.some((n) => n.startsWith(wanted)) ? 1 : 2;
  };
  return [...cards.values()].sort((a, b) => rank(a) - rank(b)); // sort e' stabile: resta l'ordine per nome
}

/** Prima pagina delle stampe di una carta in una lingua, dalla piu' recente. */
export const editionsUrl = (oracleId: string, lang: string) =>
  searchUrl(
    `oracleid:${oracleId} lang:${lang} game:paper`,
    "unique=prints&order=released",
  );

export async function listEditions(url: string, signal?: AbortSignal) {
  const { data, next_page } = await getPage(url, signal);
  return {
    editions: data.map(toCard).filter((c) => c !== null),
    nextUrl: next_page ?? null,
  };
}

export type Identifier =
  | { id: string }
  | { set: string; collector_number: string }
  | { name: string }
  | { oracle_id: string };

/** Al massimo 75 alla volta. Il risultato ha una voce per ogni richiesta: null se non trovata. */
export const findCards = async (ids: Identifier[], signal?: AbortSignal) =>
  (await getCollection(ids, signal)).map((c) => c && toCard(c));

async function getCollection(ids: Identifier[], signal?: AbortSignal) {
  const url = "https://api.scryfall.com/cards/collection";
  const { data, not_found = [] } = await getPage(url, signal, {
    identifiers: ids,
  });
  // Le carte trovate arrivano nell'ordine richiesto; le altre sono elencate a parte.
  const missing = new Set(not_found.map(identifierKey));
  const found = ids.filter((id) => !missing.has(identifierKey(id)));
  if (found.length !== data.length)
    throw new Error("Scryfall: risposta incompleta");
  const cards = new Map(found.map((id, i) => [id, data[i]]));
  return ids.map((id) => cards.get(id) ?? null);
}

/** Colori, tipo e testo di ogni faccia, al massimo 75 carte alla volta. Vuoti per una carta che Scryfall non conosce. */
export async function findDetails(
  oracleIds: string[],
  signal?: AbortSignal,
): Promise<Details[]> {
  const cards = await getCollection(
    oracleIds.map((oracle_id) => ({ oracle_id })),
    signal,
  );
  return cards.map((card, i) => ({
    oracleId: oracleIds[i],
    colors: (card?.colors ?? card?.card_faces?.[0].colors ?? []).join(""),
    identity: [..."WUBRG"]
      .filter((c) => card?.color_identity?.includes(c))
      .join(""),
    manaValue: card?.cmc ?? 0,
    typeLine: card?.type_line ?? "",
    faces: card ? (card.card_faces ?? [card]).map(toFace) : [],
    twoSided: !!card?.card_faces?.[1]?.image_uris,
    imageUrl: (card && toCard(card)?.imageUrl) ?? null,
  }));
}

/** Al massimo 75 carte alla volta: gli `id` dei token e degli emblemi che possono creare. */
export async function findTokenIds(
  cardIds: string[],
  signal?: AbortSignal,
): Promise<string[]> {
  const cards = await getCollection(
    cardIds.map((id) => ({ id })),
    signal,
  );
  return cards.flatMap((card) =>
    (card?.all_parts ?? [])
      .filter(
        (p) =>
          p.component === "token" || /\b(Token|Emblem)\b/.test(p.type_line),
      )
      .map((p) => p.id)
      .filter((id) => id !== card?.id),
  );
}

/** Al massimo 75 alla volta. Va bene qualsiasi carta: un token puo' esserne la copia. */
export async function findTokens(
  ids: string[],
  signal?: AbortSignal,
): Promise<Token[]> {
  const cards = await getCollection(
    ids.map((id) => ({ id })),
    signal,
  );
  return cards.flatMap((card) => (card && toToken(card)) ?? []);
}

/** Token ed emblemi con queste parole nel nome, al massimo una pagina. */
export async function searchTokens(
  words: string[],
  signal?: AbortSignal,
): Promise<Token[]> {
  const names = words.map((w) => `"${w.replace(/["\\]/g, "")}"`).join(" ");
  const { data } = await getPage(
    searchUrl(`${names} (t:token or t:emblem)`, "unique=cards&order=name"),
    signal,
  );
  const wanted = words.join(" ").toLowerCase();
  const rank = ({ sides }: Token) =>
    (sides[0].name.toLowerCase() === wanted ? 0 : 2) + (sides.length - 1);
  return data
    .flatMap((card) => toToken(card) ?? [])
    .sort((a, b) => rank(a) - rank(b));
}

function toToken(card: ScryfallCard): Token | null {
  const known = toCard(card);
  if (!known) return null;
  // Avventure e carte divise hanno due facce ma un lato solo.
  const hasBack = !!card.card_faces?.[1]?.image_uris;
  const faces: Face[] = hasBack
    ? card.card_faces!
    : [{ ...card.card_faces?.[0], ...card }];
  return {
    oracleId: known.oracleId,
    sides: faces.map((face, i): Side => {
      const { name, typeLine, text, stats } = toFace(face);
      return {
        name,
        typeLine: typeLine.replace(/\bToken /g, ""),
        text,
        stats,
        imageUrl: i === 0 ? known.imageUrl : backOf(known.imageUrl),
      };
    }),
  };
}

const toFace = (f: Face) => ({
  name: f.name ?? "",
  manaCost: f.mana_cost ?? "",
  typeLine: f.type_line ?? "",
  text: f.oracle_text ?? "",
  stats:
    f.power !== undefined
      ? `${f.power}/${f.toughness}`
      : (f.loyalty ?? f.defense ?? ""),
});

const identifierKey = (id: object) =>
  JSON.stringify(Object.entries(id).sort()).toLowerCase();

/**
 * Le stesse stampe in un'altra lingua, dove esistono. Al massimo 25 alla volta: Scryfall rifiuta le
 * ricerche oltre 1000 caratteri.
 */
export async function findTranslations(
  cards: Card[],
  lang: string,
  signal?: AbortSignal,
) {
  const prints = cards
    .map((c) => `(e:${c.setCode} cn:"${c.collectorNumber}")`)
    .join(" or ");
  const { data } = await getPage(
    searchUrl(`(${prints}) lang:${lang}`, "unique=prints"),
    signal,
  );
  return data.map(toCard).filter((c) => c !== null);
}

/** Solo immagini di Scryfall: l'indirizzo puo' arrivare dalla sincronizzazione. */
export function imageAt(
  url: string | null,
  size: "small" | "normal",
): string | null {
  if (!url?.startsWith("https://cards.scryfall.io/small/")) return null;
  return url.replace("/small/", `/${size}/`);
}

/** Il retro della stessa stampa. Ha senso solo per le carte `twoSided`. */
export const backOf = (url: string | null) =>
  url?.replace("/front/", "/back/") ?? null;

/** Per esempio «Magic 2010 · n. 146 · Italiano». */
export function editionLabel(card: Card): string {
  if (!card.setName) return t`Edizione da scegliere`;
  const lang = card.lang && (LANGUAGES[card.lang] ?? card.lang.toUpperCase());
  return [card.setName, `n. ${card.collectorNumber}`, lang]
    .filter(Boolean)
    .join(" · ");
}

export function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    result.push(items.slice(i, i + size));
  return result;
}

/** Scryfall accetta al massimo due di queste richieste al secondo. */
export function throttled(signal?: AbortSignal) {
  let next = 0;
  return async <T>(request: () => Promise<T>): Promise<T> => {
    const wait = next - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    signal?.throwIfAborted?.();
    next = Date.now() + 550;
    return request();
  };
}
