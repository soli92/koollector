/** Le carte che non sono ancora nella collezione. Stessa forma e stesse regole dell'app (mobile/src/collection/scryfall.ts). */
export type Card = {
  cardId: string;
  oracleId: string;
  name: string;
  printedName: string | null;
  setCode: string | null;
  setName: string | null;
  collectorNumber: string | null;
  lang: string | null;
  imageUrl: string | null;
};

type Face = { oracle_id?: string; printed_name?: string; image_uris?: { small?: string } };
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

/** Scryfall non risponde: riprovare ha senso, a differenza di una carta che non esiste. */
export class ScryfallError extends Error {}

// Scryfall accetta due ricerche al secondo.
const PAUSE_MS = 550;
let next = 0;

async function request<T>(path: string, body?: object): Promise<T | null> {
  const wait = next - Date.now();
  next = Math.max(Date.now(), next) + PAUSE_MS;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  let res: Response;
  try {
    res = await fetch(`https://api.scryfall.com/cards/${path}`, {
      signal: AbortSignal.timeout(10_000),
      headers: {
        "User-Agent": "Koollector/1.0",
        Accept: "application/json",
        ...(body && { "Content-Type": "application/json" }),
      },
      ...(body && { method: "POST", body: JSON.stringify(body) }),
    });
    if (res.ok) return (await res.json()) as T;
  } catch {
    throw new ScryfallError("Scryfall non risponde: riprovare tra poco");
  }
  if (res.status === 404) return null;
  throw new ScryfallError(`Scryfall ha risposto ${res.status}: riprovare tra poco`);
}

function toCard(c: ScryfallCard): Card | null {
  const front = c.card_faces?.[0];
  const oracleId = c.oracle_id ?? front?.oracle_id;
  if (!oracleId) return null;
  const faces = c.card_faces?.map((f) => f.printed_name).filter(Boolean).join(" // ");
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

/** Senza edizione, `cardId` e' l'oracleId. */
export const withoutEdition = (card: Card): Card => ({
  ...card,
  cardId: card.oracleId,
  setCode: null,
  setName: null,
  collectorNumber: null,
  lang: null,
  imageUrl: null,
});

export async function findPrint(set: string, number: string, lang: string): Promise<Card | null> {
  const card = await request<ScryfallCard>([set, number, lang].map(encodeURIComponent).join("/"));
  return card && toCard(card);
}

/** Accetta i nomi tradotti e qualche errore di battitura. */
export async function findByName(name: string): Promise<Card | null> {
  const card = await request<ScryfallCard>(`named?fuzzy=${encodeURIComponent(name)}`);
  return card && toCard(card);
}

/** Per ID, al massimo 75: quello di una stampa oppure, per una carta senza edizione, l'oracleId. */
export async function findByIds(ids: string[]): Promise<Map<string, Card>> {
  const found = new Map<string, Card>();
  for (const key of ["id", "oracle_id"] as const) {
    const missing = ids.filter((id) => !found.has(id));
    if (!missing.length) break;
    const page = await request<{ data: ScryfallCard[] }>("collection", {
      identifiers: missing.map((id) => ({ [key]: id })),
    });
    for (const card of (page?.data ?? []).map(toCard)) {
      if (!card) continue;
      if (key === "id") found.set(card.cardId, card);
      else found.set(card.oracleId, withoutEdition(card));
    }
  }
  return found;
}
