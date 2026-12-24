import { hasEdition, type OwnedCard } from "./collection";

export type CardView = {
  /** Copie possedute di ogni edizione; per prima, se c'e', la riga senza edizione. */
  copies: OwnedCard[];
  total: number;
  /** La stampa da mostrare: quella chiesta, altrimenti la prima con un'edizione. */
  shown: OwnedCard | undefined;
};

export function viewCard(owned: OwnedCard[], oracleId: string, cardId?: string): CardView {
  const copies = owned
    .filter((c) => c.oracleId === oracleId)
    .sort((a, b) => Number(hasEdition(a)) - Number(hasEdition(b)));
  return {
    copies,
    total: copies.reduce((sum, c) => sum + c.quantity, 0),
    shown: copies.find((c) => c.cardId === cardId) ?? copies.find(hasEdition) ?? copies[0],
  };
}
