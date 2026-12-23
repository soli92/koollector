import type { Card } from "./collection";

type ScryfallCard = {
  name: string;
  printed_name?: string;
  oracle_id?: string;
  card_faces?: { oracle_id?: string; printed_name?: string }[];
};

/** Ogni parola tra virgolette: senza, Scryfall leggerebbe «or» e «-» come operatori. */
export function buildQuery(text: string): string {
  const words = text.replace(/["\\]/g, " ").split(/\s+/).filter(Boolean);
  return `${words.map((w) => `"${w}"`).join(" ")} lang:any game:paper`;
}

/** Cerca per nome in tutte le lingue stampate. I nomi uguali al testo cercato vengono per primi. */
export async function searchCards(text: string, signal?: AbortSignal): Promise<Card[]> {
  const params = `q=${encodeURIComponent(buildQuery(text))}&unique=cards&order=name`;
  const res = await fetch(`https://api.scryfall.com/cards/search?${params}`, {
    signal,
    // Scryfall rifiuta le richieste senza queste intestazioni.
    headers: { "User-Agent": "Koollector/1.0", Accept: "application/json" },
  });
  if (res.status === 404) return []; // nessuna carta trovata
  if (!res.ok) throw new Error(`Scryfall: HTTP ${res.status}`);

  const { data } = (await res.json()) as { data: ScryfallCard[] };
  const cards = new Map<string, Card>();
  for (const c of data) {
    const cardId = c.oracle_id ?? c.card_faces?.[0]?.oracle_id;
    if (!cardId || cards.has(cardId)) continue;
    const faces = c.card_faces?.map((f) => f.printed_name).filter(Boolean).join(" // ");
    cards.set(cardId, { cardId, name: c.name, printedName: c.printed_name || faces || null });
  }

  const wanted = text.trim().toLowerCase();
  const rank = ({ name, printedName }: Card) => {
    const names = [name, printedName ?? ""].map((n) => n.toLowerCase());
    if (names.includes(wanted)) return 0;
    return names.some((n) => n.startsWith(wanted)) ? 1 : 2;
  };
  return [...cards.values()].sort((a, b) => rank(a) - rank(b)); // sort e' stabile: resta l'ordine per nome
}
