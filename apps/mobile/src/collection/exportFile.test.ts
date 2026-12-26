import assert from "node:assert/strict";
import { mock, test } from "node:test";

import type { OwnedCard } from "./collection";

mock.module("expo-crypto", { namedExports: { randomUUID: () => "" } });
mock.module("expo-sqlite", { namedExports: {} });

const card = (part: Partial<OwnedCard>): OwnedCard => ({
  cardId: "s1", oracleId: "o1", name: "Fulmine", printedName: null, setCode: "m10", setName: "Magic 2010",
  collectorNumber: "146", lang: "it", imageUrl: null, quantity: 2, ...part,
});

test("il file esportato si rilegge tale e quale, con e senza edizione", async () => {
  const { toCsv } = await import("./exportFile");
  const { parseCards } = await import("./importFile");
  const text = toCsv([
    card({ name: 'Kongming, "Sleeping Dragon"', printedName: "Papà, così è\n?" }),
    card({ cardId: "o2", oracleId: "o2", name: "A // B", setCode: null, setName: null, collectorNumber: null, lang: null }),
  ]);
  const { rows, unknown } = parseCards(text);
  assert.deepEqual(unknown, []);
  assert.deepEqual(rows.map(({ source, ...row }) => row), [
    { name: 'Kongming, "Sleeping Dragon"', quantity: 2, scryfallId: "s1", setCode: "m10", collectorNumber: "146", lang: "it", printedName: "Papà, così è\n?" },
    { name: "A // B", quantity: 2, scryfallId: undefined, setCode: undefined, collectorNumber: undefined, lang: undefined, printedName: undefined },
  ]);
  assert.ok(text.split("\r\n")[2].endsWith(",o2")); // la factory riconosce la carta da qui
});
