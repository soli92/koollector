import assert from "node:assert/strict";
import { mock, test } from "node:test";

import type { OwnedCard } from "./collection";

mock.module("expo-crypto", { namedExports: { randomUUID: () => "" } });
mock.module("expo-sqlite", { namedExports: {} });

const card = (oracleId: string, cardId: string, quantity: number): OwnedCard => ({
  cardId, oracleId, quantity, name: oracleId, printedName: null, setCode: null, setName: null,
  collectorNumber: null, lang: null, imageUrl: null,
});
const OWNED = [card("bolt", "m10", 2), card("bolt", "bolt", 1), card("ring", "ring", 4), card("bolt", "lea", 1)];

test("copie di tutte le edizioni, prima quelle senza", async () => {
  const { viewCard } = await import("./cardView");
  const view = viewCard(OWNED, "bolt", "lea");
  assert.deepEqual([view.total, view.shown?.cardId], [4, "lea"]);
  assert.deepEqual(view.copies.map((c) => c.cardId), ["bolt", "m10", "lea"]);

  // La stampa chiesta non c'e' piu', per esempio tolta poco fa: se ne mostra un'altra.
  assert.equal(viewCard(OWNED, "bolt", "tolta").shown?.cardId, "m10");
  assert.equal(viewCard(OWNED, "ring").shown?.cardId, "ring");
  assert.deepEqual(viewCard(OWNED, "altra"), { copies: [], total: 0, shown: undefined });
});
