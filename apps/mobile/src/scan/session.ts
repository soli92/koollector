import type { Card, OwnedCard } from "../collection/collection";
import { getDb } from "../db/db";
import type { Match } from "./identify";

export type ScanItem = { card: Card; sure: boolean; quantity: number };
/** Le carte lette e non ancora registrate, dalla piu' recente. `ms` e `reads`: quanto e' durata. */
export type ScanSession = { items: ScanItem[]; ms: number; reads: number };

export const EMPTY_SESSION: ScanSession = { items: [], ms: 0, reads: 0 };

export const copiesIn = (items: ScanItem[]) => items.reduce((sum, i) => sum + i.quantity, 0);

const isSame = (item: ScanItem, { card, sure }: Match) =>
  item.card.cardId === card.cardId && item.sure === sure;

/** Una copia in piu'. La carta passa in cima: e' l'ultima letta. */
export function addScan(items: ScanItem[], { card, sure }: Match): ScanItem[] {
  const before = items.find((i) => isSame(i, { card, sure }));
  const rest = items.filter((i) => i !== before);
  return [{ card, sure, quantity: (before?.quantity ?? 0) + 1 }, ...rest];
}

/** Una copia in piu' o in meno, al suo posto. Senza copie la riga sparisce. */
export const changeScan = (items: ScanItem[], item: ScanItem, delta: number): ScanItem[] =>
  items
    .map((i) => (isSame(i, item) ? { ...i, quantity: i.quantity + delta } : i))
    .filter((i) => i.quantity > 0);

/** La persona ha confermato il nome o scelto un'altra carta: le copie si uniscono a quelle certe. */
export function settleScan(items: ScanItem[], item: ScanItem, card: Card): ScanItem[] {
  const settled = { card, sure: true };
  const other = items.find((i) => !isSame(i, item) && isSame(i, settled));
  return items
    .filter((i) => i !== other)
    .map((i) =>
      isSame(i, item) ? { ...settled, quantity: i.quantity + (other?.quantity ?? 0) } : i
    );
}

export const toCards = (items: ScanItem[]): OwnedCard[] =>
  items.map(({ card, quantity }) => ({ ...card, quantity }));

const KEY = "scan_session";

/** Resta sul dispositivo finche' non si registra: chiudere l'app a meta' non perde le carte lette. */
export async function loadSession(userId: string): Promise<ScanSession> {
  const db = await getDb(userId);
  const [row] = await db.getAllAsync<{ value: string }>(
    "SELECT value FROM cursor_store WHERE key = ?",
    [KEY]
  );
  return row ? { ...EMPTY_SESSION, ...JSON.parse(row.value) } : EMPTY_SESSION;
}

export async function saveSession(userId: string, session: ScanSession): Promise<void> {
  const db = await getDb(userId);
  await db.runAsync("INSERT OR REPLACE INTO cursor_store(key, value) VALUES (?, ?)", [
    KEY,
    JSON.stringify(session),
  ]);
}
