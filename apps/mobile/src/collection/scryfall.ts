import type { Card } from "./collection";

type Images = { small?: string };
type Face = { oracle_id?: string; printed_name?: string; image_uris?: Images };
type ScryfallCard = Face & {
  id: string;
  name: string;
  set: string;
  set_name: string;
  collector_number: string;
  lang: string;
  image_status?: string;
  card_faces?: Face[];
};
type Page = { data: ScryfallCard[]; next_page?: string };

export const LANGUAGES: Record<string, string> = {
  it: "Italiano",
  en: "Inglese",
  fr: "Francese",
  de: "Tedesco",
  es: "Spagnolo",
  pt: "Portoghese",
  ja: "Giapponese",
  ko: "Coreano",
  ru: "Russo",
  zhs: "Cinese semplificato",
  zht: "Cinese tradizionale",
};

const searchUrl = (query: string, options: string) =>
  `https://api.scryfall.com/cards/search?q=${encodeURIComponent(query)}&${options}`;

async function getPage(url: string, signal?: AbortSignal): Promise<Page> {
  const res = await fetch(url, {
    signal,
    // Scryfall rifiuta le richieste senza queste intestazioni.
    headers: { "User-Agent": "Koollector/1.0", Accept: "application/json" },
  });
  if (res.status === 404) return { data: [] }; // nessuna carta trovata
  if (!res.ok) throw new Error(`Scryfall: HTTP ${res.status}`);
  return (await res.json()) as Page;
}

function toCard(c: ScryfallCard): Card | null {
  const front = c.card_faces?.[0];
  const oracleId = c.oracle_id ?? front?.oracle_id;
  if (!oracleId) return null;
  const faces = c.card_faces?.map((f) => f.printed_name).filter(Boolean).join(" // ");
  // «placeholder» e' un cartello di Scryfall, non la carta.
  const hasImage = c.image_status !== "placeholder" && c.image_status !== "missing";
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
export async function searchCards(text: string, signal?: AbortSignal): Promise<Card[]> {
  const { data } = await getPage(searchUrl(buildQuery(text), "unique=cards&order=name"), signal);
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
  searchUrl(`oracleid:${oracleId} lang:${lang} game:paper`, "unique=prints&order=released");

export async function listEditions(url: string, signal?: AbortSignal) {
  const { data, next_page } = await getPage(url, signal);
  return { editions: data.map(toCard).filter((c) => c !== null), nextUrl: next_page ?? null };
}

/** Solo immagini di Scryfall: l'indirizzo puo' arrivare dalla sincronizzazione. */
export function imageAt(url: string | null, size: "small" | "normal"): string | null {
  if (!url?.startsWith("https://cards.scryfall.io/small/")) return null;
  return url.replace("/small/", `/${size}/`);
}

/** Per esempio «Magic 2010 · n. 146 · Italiano». */
export function editionLabel(card: Card): string {
  if (!card.setName) return "Edizione da scegliere";
  const lang = card.lang && (LANGUAGES[card.lang] ?? card.lang.toUpperCase());
  return [card.setName, `n. ${card.collectorNumber}`, lang].filter(Boolean).join(" · ");
}
