import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { before, mock, test } from "node:test";

import type { Card } from "../collection/collection";
import type { SavedDeck } from "./store";

const sqlite = new DatabaseSync(":memory:");
mock.module("expo-sqlite", {
  namedExports: {
    openDatabaseAsync: async () => ({
      execAsync: async (sql: string) => sqlite.exec(sql),
      getAllAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).all(...args),
      runAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).run(...args),
    }),
  },
});
let n = 0;
mock.module("expo-crypto", { namedExports: { randomUUID: () => `id-${n++}` } });

let ownership: typeof import("./ownership");
let collection: typeof import("../collection/collection");
let store: typeof import("./store");
before(async () => {
  ownership = await import("./ownership");
  collection = await import("../collection/collection");
  store = await import("./store");
});

/** Righe: stampa, copie, carta, tipo. */
const deck = (nome: string, cards: [string, number, string | null, string?][]) => ({
  id: nome, nome, data: "2026-12-22", commander: { nome: "", cardId: cards[0][0] },
  lista: cards.map(([cardId, quantita]) => ({ nome: cardId, quantita, sezione: "", cardId })),
  carte: Object.fromEntries(cards.map(([id, , oracleId, tipo = ""]) => [id, { oracleId, tipo }])),
}) as unknown as SavedDeck;
const print = (cardId: string, oracleId: string, quantity: number) =>
  ({ cardId, oracleId, name: oracleId, quantity }) as Card & { quantity: number };

test("si sommano le edizioni; la copia senza edizione vale e si dichiara solo se serve", () => {
  const d = deck("A", [["bolt-lea", 3, "bolt"], ["ring", 1, "ring"], ["opt", 1, "opt"]]);
  const owned = [print("bolt-m10", "bolt", 1), print("bolt-2x2", "bolt", 1), print("bolt", "bolt", 4),
    print("ring-x", "ring", 1), print("ring", "ring", 1)];
  const found = ownership.compare(d, owned, []);
  assert.deepEqual(found.get("bolt"), { richieste: 3, possedute: 6, mancanti: 0, senzaEdizione: 1, condivisaCon: [], mancantiInTutto: 0 });
  assert.equal(found.get("ring")!.senzaEdizione, 0);
  assert.equal(found.get("opt")!.mancanti, 1);
  assert.deepEqual(ownership.onlyMissing(d, found).lista.map((l) => l.cardId), ["opt"]);
});

test("due stampe della stessa carta nel mazzo contano insieme", () => {
  const d = deck("A", [["relic-1", 2, "relic"], ["relic-2", 1, "relic"]]);
  const found = ownership.compare(d, [print("relic-9", "relic", 2)], []);
  assert.equal(found.get("relic")!.richieste, 3);
  assert.equal(ownership.summaryOf(d, found).mancanti, 1);
});

test("condivisa solo se le copie non bastano per tutti i mazzi, senza contarle due volte", () => {
  const a = deck("A", [["ring", 1, "ring"], ["opt", 1, "opt"]]);
  const others = [deck("B", [["ring-b", 1, "ring"], ["opt", 1, "opt"]]), deck("C", [["ring", 1, "ring"]])];
  const one = ownership.compare(a, [print("ring", "ring", 1)], others);
  assert.deepEqual(one.get("ring")!.condivisaCon, ["B", "C"]);
  assert.equal(one.get("ring")!.mancanti, 0);
  assert.deepEqual(one.get("opt")!.condivisaCon, []); // nessuna copia: manca, non e' condivisa
  assert.deepEqual(ownership.summaryOf(a, one), { mancanti: 1, inTutto: 4, sconosciute: 0 });
  const three = ownership.compare(a, [print("ring", "ring", 3), print("opt", "opt", 1)], others.slice(1));
  assert.deepEqual(ownership.summaryOf(a, three), { mancanti: 0, inTutto: 0, sconosciute: 0 });
});

test("le terre base non mancano mai; una carta non riconosciuta non si confronta", () => {
  const d = deck("A", [["isl", 7, "island", "Basic Land — Island"], ["boh", 1, null]]);
  const found = ownership.compare(d, [print("island", "island", 2)], [deck("B", [["isl", 9, "island"]])]);
  assert.deepEqual(found.get("island"), { richieste: 7, possedute: 2, mancanti: 0, senzaEdizione: 2, condivisaCon: [], mancantiInTutto: 0 });
  assert.deepEqual(ownership.summaryOf(d, found), { mancanti: 0, inTutto: 0, sconosciute: 1 });
});

test("segue la collezione e non la modifica", async () => {
  const a = deck("A", [["ring", 1, "ring"]]);
  await store.saveDecks("anna", [a, deck("B", [["ring", 1, "ring"]])]);
  const read = async (isShared = false) => (await ownership.deckOwnership("anna", a, isShared)).get("ring")!;
  assert.equal((await read()).mancanti, 1);
  await collection.changeQuantity("anna", print("ring", "ring", 0), 1);
  const state = () => JSON.stringify(["outbox", "owned_cards", "decks"].map((t) => sqlite.prepare(`SELECT * FROM ${t}`).all()));
  const before = state();
  assert.deepEqual([(await read()).mancanti, (await read()).condivisaCon], [0, ["B"]]);
  assert.deepEqual((await read(true)).condivisaCon, ["A", "B"]); // mazzo di altri con lo stesso id
  assert.equal(state(), before);
});
