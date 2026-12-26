import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { mock, test } from "node:test";

import type { OwnedCard } from "../collection/collection";
import type { SavedDeck } from "../decks/store";
import { newGame } from "../game/game";

mock.module("expo-sqlite", {
  namedExports: {
    openDatabaseAsync: async () => {
      const sqlite = new DatabaseSync(":memory:");
      return {
        execAsync: async (sql: string) => sqlite.exec(sql),
        getAllAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).all(...args),
        runAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).run(...args),
      };
    },
  },
});
mock.module("expo-crypto", { namedExports: { randomUUID } });
mock.module("expo-secure-store", { namedExports: {} });

const card = (cardId: string, quantity: number): OwnedCard => ({
  cardId, oracleId: `o-${cardId}`, name: cardId, printedName: null, setCode: "s", setName: "S", collectorNumber: "1", lang: "it", imageUrl: null, quantity,
});
const deck = (id: string, data: string, nome: string) =>
  ({ id, data, nome, lista: [], carte: {}, commander: { nome: "", cardId: "" } }) as unknown as SavedDeck;

test("i dati salvati senza account si sommano a quelli dell'account, una volta sola", async () => {
  const { addCards, countPending, listCards } = await import("../collection/collection");
  const { savedDecks, saveDecks } = await import("../decks/store");
  const { countGuestData, moveGuestData } = await import("./guest");
  const { listGames, saveGame } = await import("../game/store");
  const { GUEST_ID } = await import("./storage");

  await addCards(GUEST_ID, [card("bolt", 2), card("island", 1)]);
  await saveDecks(GUEST_ID, [deck("a", "2026-12-20", "Vecchio"), deck("b", "2026-12-24", "Mio")]);
  await saveGame(GUEST_ID, newGame("g", "solo", 40, []));
  await addCards("anna", [card("bolt", 3)]);
  await saveDecks("anna", [deck("a", "2026-12-22", "Recente")]);
  assert.deepEqual(await countGuestData(), { cards: 3, decks: 2, games: 1 });

  await moveGuestData("anna");
  await moveGuestData("anna"); // la seconda volta non c'e' piu' nulla
  const owned = (await listCards("anna")).map((c) => [c.name, c.quantity]);
  assert.deepEqual(owned, [["bolt", 5], ["island", 1]]);
  assert.deepEqual((await savedDecks("anna")).map((d) => d.nome).sort(), ["Mio", "Recente"]);
  assert.deepEqual((await listGames("anna")).map((g) => g.id), ["g"]);
  assert.equal(await countPending("anna"), 2); // partono con la prossima sincronizzazione
  assert.deepEqual(await countGuestData(), { cards: 0, decks: 0, games: 0 });
});
