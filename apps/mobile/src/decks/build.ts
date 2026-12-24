import { hasEdition, type OwnedCard } from "../collection/collection";
import type { Details } from "../collection/details";
import type { DeckCard, DeckLine, SavedDeck } from "./store";

/** Carte di un mazzo Commander, comandante compreso. */
export const DECK_SIZE = 100;

/** Una carta che si puo' mettere nel mazzo, con le regole che la riguardano. */
export type Entry = {
  cardId: string;
  card: DeckCard & { oracleId: string };
  printedName: string | null;
  /** Lettere dell'identita' di colore, nell'ordine WUBRG. */
  identity: string;
  canLead: boolean;
  /** Quante copie se ne possono mettere: per regola e per quante se ne possiedono. */
  max: number;
};

/** Stampe in inglese di Scryfall. Non servono in collezione: le terre base di solito non si registrano. */
export const BASIC_LANDS = [
  {
    oracleId: "bc71ebf6-2056-41f7-be35-b2e5c34afa99",
    name: "Plains",
    printedName: "Pianura",
    color: "W",
  },
  {
    oracleId: "b2c6aa39-2d2a-459c-a555-fb48ba993373",
    name: "Island",
    printedName: "Isola",
    color: "U",
  },
  {
    oracleId: "56719f6a-1a6c-4c0a-8d21-18f7d7350b68",
    name: "Swamp",
    printedName: "Palude",
    color: "B",
  },
  {
    oracleId: "a3fb7228-e76b-4e96-a40e-20b5fed75685",
    name: "Mountain",
    printedName: "Montagna",
    color: "R",
  },
  {
    oracleId: "b34bb2dc-c1af-4d77-b0b3-a0fb342a5fc6",
    name: "Forest",
    printedName: "Foresta",
    color: "G",
  },
];
const isBasic = (type: string) => /\bBasic\b/.test(type);
const frontType = (type: string) => type.split(" // ")[0];

const canLead = ({ typeLine, faces }: Details) => {
  const type = frontType(typeLine);
  if (/Legendary.*\b(Creature|Vehicle|Spacecraft)\b/.test(type)) return true;
  return /can be your commander/.test(faces?.[0]?.text ?? "");
};

const COPIES: Record<string, number> = { seven: 7, nine: 9 };
/** Una sola copia, salvo le terre base e le carte che dicono il contrario. */
export function copiesAllowed({ typeLine, faces }: Details): number {
  const text = faces?.[0]?.text ?? "";
  if (isBasic(typeLine) || /A deck can have any number of cards named/.test(text)) return Infinity;
  const limited = text.match(/A deck can have up to (\w+) cards named/);
  return limited ? (COPIES[limited[1]] ?? 1) : 1;
}

const toDeckCard = (oracleId: string, name: string, imageUrl: string | null, d: Details) => ({
  nome: name,
  oracleId,
  tipo: d.typeLine,
  costo: (d.faces ?? [])
    .map((f) => f.manaCost)
    .filter(Boolean)
    .join(" // "),
  mv: d.manaValue ?? 0,
  colori: [...d.colors],
  produce: [],
  gc: false,
  img: imageUrl ?? d.imageUrl ?? "",
  dueLati: d.twoSided,
});

/** Le carte possedute, una voce per carta con le copie di tutte le edizioni. Senza dettagli non compaiono. */
export function entriesOf(owned: OwnedCard[], details: Map<string, Details>): Entry[] {
  const groups = new Map<string, OwnedCard[]>();
  for (const c of owned) groups.set(c.oracleId, [...(groups.get(c.oracleId) ?? []), c]);
  return [...groups.values()].flatMap((prints) => {
    const shown = prints.find(hasEdition) ?? prints[0];
    const d = details.get(shown.oracleId);
    if (!d?.faces?.length || d.identity === null || isBasic(d.typeLine)) return [];
    const copies = prints.reduce((sum, c) => sum + c.quantity, 0);
    return {
      cardId: shown.cardId,
      card: toDeckCard(shown.oracleId, shown.name, shown.imageUrl, d),
      printedName: prints.find((c) => c.printedName)?.printedName ?? null,
      identity: d.identity,
      canLead: canLead(d),
      max: Math.min(copies, copiesAllowed(d)),
    };
  });
}

export function basicEntries(details: Map<string, Details>): Entry[] {
  return BASIC_LANDS.flatMap(({ oracleId, name, printedName, color }) => {
    const d = details.get(oracleId);
    if (!d?.faces?.length) return [];
    return {
      cardId: oracleId,
      card: toDeckCard(oracleId, name, null, d),
      printedName,
      identity: color,
      canLead: false,
      max: DECK_SIZE,
    };
  });
}

/** Il primo tipo che corrisponde, sul fronte: una creatura artefatto sta fra le creature. */
const SECTIONS: [string, string][] = [
  ["Land", "Terre"],
  ["Creature", "Creature"],
  ["Planeswalker", "Planeswalker"],
  ["Instant", "Istantanei"],
  ["Sorcery", "Stregonerie"],
  ["Artifact", "Artefatti"],
  ["Enchantment", "Incantesimi"],
  ["Battle", "Battaglie"],
];
const LEADER = "Comandante";
/** Nomi salvati nei mazzi, uguali a quelli dei report: si traducono solo quando si mostrano. */
export const ORDER = [LEADER, ...SECTIONS.slice(1).map(([, name]) => name), "Altre", "Terre"];
const sectionOf = (type: string) =>
  SECTIONS.find(([t]) => new RegExp(`\\b${t}\\b`).test(frontType(type)))?.[1] ?? "Altre";

/** Tinte di partenza per colore: un mazzo creato qui non ha un'illustrazione gia' analizzata. */
const HUES: Record<string, number> = { W: 95, U: 245, B: 310, R: 30, G: 145 };

export function newDeck(id: string, leader: Entry, today: string): SavedDeck {
  const { cardId, card, identity } = leader;
  const [first, second = first] = [...identity];
  return complete(
    {
      id,
      origine: "app",
      nome: card.nome,
      data: today,
      commander: { nome: card.nome, cardId },
      ci: [...identity],
      tinta: first ? { h: HUES[first], k: HUES[second], s: 0.25 } : { h: 60, k: 60, s: 0 },
      tot: 0,
      terre: 0,
      creature: 0,
      media: 0,
      lista: [{ nome: card.nome, quantita: 1, sezione: LEADER, cardId }],
      ix: {},
      carte: { [cardId]: card },
    },
    today
  );
}

/** Copie nel mazzo di ogni carta, per `oracleId`: la stampa puo' essere cambiata nella collezione. */
export function copiesIn(deck: SavedDeck): Map<string, number> {
  const copies = new Map<string, number>();
  for (const { cardId, quantita } of deck.lista) {
    const id = deck.carte[cardId]?.oracleId ?? cardId;
    copies.set(id, (copies.get(id) ?? 0) + quantita);
  }
  return copies;
}

/** Porta una carta a `quantity` copie; 0 la toglie. Il comandante non si tocca. */
export function withCopies(
  deck: SavedDeck,
  { cardId, card }: Pick<Entry, "cardId" | "card">,
  quantity: number,
  today: string
): SavedDeck {
  const same = (l: DeckLine) => deck.carte[l.cardId]?.oracleId === card.oracleId;
  if (deck.lista.some((l) => same(l) && l.sezione === LEADER)) return deck;
  const lista = deck.lista.filter((l) => !same(l));
  if (quantity > 0) {
    lista.push({ nome: card.nome, quantita: quantity, sezione: sectionOf(card.tipo), cardId });
  }
  return complete({ ...deck, lista, carte: { ...deck.carte, [cardId]: card } }, today);
}

/** Ordina la lista e ricalcola cio' che ne dipende. */
function complete(deck: SavedDeck, today: string): SavedDeck {
  const lista = [...deck.lista].sort(
    (a, b) =>
      ORDER.indexOf(a.sezione) - ORDER.indexOf(b.sezione) || a.nome.localeCompare(b.nome, "en")
  );
  const carte = Object.fromEntries(lista.map((l) => [l.cardId, deck.carte[l.cardId]]));
  const count = (lines: DeckLine[]) => lines.reduce((sum, l) => sum + l.quantita, 0);
  const spells = lista.filter((l) => l.sezione !== "Terre");
  const value = spells.reduce((sum, l) => sum + carte[l.cardId].mv * l.quantita, 0);
  // Accanto al comandante, le quattro carte piu' costose.
  const fan = spells
    .filter((l) => l.sezione !== LEADER)
    .sort((a, b) => carte[b.cardId].mv - carte[a.cardId].mv)
    .slice(0, 4);
  return {
    ...deck,
    data: today,
    lista,
    carte,
    tot: count(lista),
    terre: count(lista.filter((l) => l.sezione === "Terre")),
    creature: count(lista.filter((l) => /\bCreature\b/.test(frontType(carte[l.cardId].tipo)))),
    media: spells.length ? Math.round((value / count(spells)) * 100) / 100 : 0,
    ventaglio: fan.map((l) => l.nome),
    ix: Object.fromEntries(lista.map((l) => [l.nome, l.cardId])),
  };
}
