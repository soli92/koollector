import { hasEdition, listCards, type OwnedCard } from "../collection/collection";
import { savedDecks, type SavedDeck } from "./store";

/** Una carta del mazzo contro la collezione. Le stampe non contano: si confronta per `oracleId`. */
export type Ownership = {
  richieste: number;
  possedute: number;
  /** Sempre 0 per le terre base, che si usano anche senza registrarle. */
  mancanti: number;
  /** Copie senza edizione che servono per arrivare a quelle richieste. */
  senzaEdizione: number;
  /** Altri mazzi che vogliono la carta, solo se le copie non bastano per tutti. */
  condivisaCon: string[];
  /** Copie che mancano per montare insieme tutti i mazzi. */
  mancantiInTutto: number;
};
export type DeckOwnership = Map<string, Ownership>;

const isBasic = (type: string) => /\bBasic\b/.test(type);

/** Copie richieste di ogni carta. Quelle non riconosciute non si possono confrontare. */
function wantedBy({ lista, carte }: SavedDeck): Map<string, number> {
  const wanted = new Map<string, number>();
  for (const { cardId, quantita } of lista) {
    const id = carte[cardId]?.oracleId;
    if (id) wanted.set(id, (wanted.get(id) ?? 0) + quantita);
  }
  return wanted;
}

export function compare(deck: SavedDeck, owned: OwnedCard[], others: SavedDeck[]): DeckOwnership {
  const copies = new Map<string, { all: number; loose: number }>();
  for (const card of owned) {
    const count = copies.get(card.oracleId) ?? { all: 0, loose: 0 };
    count.all += card.quantity;
    if (!hasEdition(card)) count.loose += card.quantity;
    copies.set(card.oracleId, count);
  }
  const basics = new Set(
    Object.values(deck.carte).flatMap((c) => (c.oracleId && isBasic(c.tipo) ? c.oracleId : []))
  );
  const elsewhere = others.map((d) => ({ nome: d.nome, wanted: wantedBy(d) }));

  return new Map(
    [...wantedBy(deck)].map(([id, richieste]) => {
      const { all: possedute, loose } = copies.get(id) ?? { all: 0, loose: 0 };
      const users = elsewhere.filter((d) => d.wanted.has(id));
      const total = users.reduce((sum, d) => sum + d.wanted.get(id)!, richieste);
      const mancantiInTutto = basics.has(id) ? 0 : Math.max(0, total - possedute);
      return [
        id,
        {
          richieste,
          possedute,
          mancanti: basics.has(id) ? 0 : Math.max(0, richieste - possedute),
          senzaEdizione: Math.min(loose, Math.max(0, richieste - (possedute - loose))),
          // Senza nemmeno una copia non c'e' niente da condividere: la carta manca e basta.
          condivisaCon: possedute > 0 && mancantiInTutto > 0 ? users.map((d) => d.nome) : [],
          mancantiInTutto,
        },
      ];
    })
  );
}

/** Solo lettura, da qui e senza rete. Un mazzo di altri si confronta con tutti i propri. */
export async function deckOwnership(
  userId: string,
  deck: SavedDeck,
  isShared: boolean
): Promise<DeckOwnership> {
  const [owned, mine] = await Promise.all([listCards(userId), savedDecks(userId)]);
  return compare(deck, owned, isShared ? mine : mine.filter((d) => d.id !== deck.id));
}

export const ownershipOf = (deck: SavedDeck, cardId: string, owned?: DeckOwnership) =>
  owned?.get(deck.carte[cardId]?.oracleId ?? "");

export function summaryOf(deck: SavedDeck, owned: DeckOwnership) {
  const all = [...owned.values()];
  return {
    mancanti: all.reduce((sum, o) => sum + o.mancanti, 0),
    /** Ne servono cosi' tante solo se ci sono carte condivise. */
    inTutto: all.some((o) => o.condivisaCon.length)
      ? all.reduce((sum, o) => sum + o.mancantiInTutto, 0)
      : 0,
    sconosciute: deck.lista.filter((l) => !deck.carte[l.cardId]?.oracleId).length,
  };
}

export const onlyMissing = (deck: SavedDeck, owned: DeckOwnership): SavedDeck => ({
  ...deck,
  lista: deck.lista.filter((l) => ownershipOf(deck, l.cardId, owned)?.mancanti),
});
