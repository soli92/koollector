import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { before, mock, test } from "node:test";

import type { SavedDeck } from "./store";

const files = new Map<string, DatabaseSync>();
mock.module("expo-sqlite", {
  namedExports: {
    openDatabaseAsync: async (name: string) => {
      const sqlite = files.get(name) ?? new DatabaseSync(":memory:");
      files.set(name, sqlite);
      return {
        execAsync: async (sql: string) => sqlite.exec(sql),
        getAllAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).all(...args),
        runAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).run(...args),
      };
    },
  },
});

const deck = (id: string, nome: string, cards: [string, number, string | null][]): SavedDeck => ({
  id, nome, data: "2026-12-22", commander: { nome: cards[0][0], cardId: cards[0][0] },
  ci: ["R"], tinta: { h: 63, k: 247, s: 0.2 }, media: 3, terre: 0, creature: 0, ix: {},
  tot: cards.reduce((n, c) => n + c[1], 0),
  lista: cards.map(([c, quantita]) => ({ nome: c, quantita, sezione: "Creature", cardId: c })),
  carte: Object.fromEntries(cards.map(([c, , oracleId]) => [c, {
    nome: c, oracleId, tipo: "", costo: "{R}", mv: 1, colori: [], produce: [], gc: false, img: `img-${c}`, dueLati: false,
  }])),
});

let store: typeof import("./store");
before(async () => {
  store = await import("./store");
});

test("reimportare aggiorna il mazzo, non lo duplica e non tocca gli altri", async () => {
  const ashling = deck("ashling", "Cenerina", [["a", 1, "o-a"], ["bolt-m10", 1, "bolt"]]);
  await store.saveDecks("anna", [ashling, deck("tidus", "Tidus", [["t", 1, "o-t"], ["bolt-lea", 2, "bolt"]])]);
  assert.deepEqual((await store.listDecks("anna")).map((d) => [d.nome, d.tot, d.img]), [["Cenerina", 2, "img-a"], ["Tidus", 3, "img-t"]]);
  assert.deepEqual(await store.getDeck("anna", "ashling"), ashling);
  assert.deepEqual(await store.decksContaining("anna", "bolt"), [
    { id: "ashling", nome: "Cenerina", quantita: 1 },
    { id: "tidus", nome: "Tidus", quantita: 2 },
  ]);

  await store.saveDecks("anna", [deck("ashling", "Cenerina", [["a", 1, "o-a"], ["ignota", 1, null]])]);
  assert.equal((await store.listDecks("anna")).length, 2);
  assert.deepEqual((await store.decksContaining("anna", "bolt")).map((d) => d.id), ["tidus"]);
  assert.equal((await store.getDeck("anna", "ashling"))!.lista[1].nome, "ignota");
});

test("ogni account ha i suoi mazzi, che restano dopo il riavvio", async () => {
  assert.deepEqual(await store.listDecks("bruno"), []);
  assert.equal(await store.getDeck("bruno", "ashling"), null);

  files.set("koollector-riavvio.db", files.get("koollector-anna.db")!); // stesso file riaperto
  assert.equal((await store.listDecks("riavvio")).length, 2);
  await store.deleteDeck("riavvio", "ashling");
  assert.deepEqual((await store.listDecks("riavvio")).map((d) => d.id), ["tidus"]);
});

test("se un mazzo non e' valido non ne entra nessuno", async () => {
  const broken = { ...deck("rotto", "Rotto", [["x", 1, null]]), id: undefined as unknown as string };
  await assert.rejects(store.saveDecks("carla", [deck("ok", "Ok", [["y", 1, null]]), broken]));
  assert.deepEqual(await store.listDecks("carla"), []);
});
