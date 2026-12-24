import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { before, beforeEach, mock, test } from "node:test";

import type { Session } from "../auth/storage";

// Come in syncDecks.test.ts: client Apollo e SQLite veri, rete simulata.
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
mock.module("react-native", { namedExports: { Platform: { OS: "android" } } });
mock.module("expo-secure-store", {
  namedExports: { getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} },
});

type Shared = { id: string; ownerName: string | null; version: string; data: any };
let server: Shared[] = [];
let read: string[] = [];
let offline = false;
let gone = "";

mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
  if (offline) throw new Error("rete assente");
  const { operationName, variables } = JSON.parse(String(init.body));
  const json = (data: object) => new Response(JSON.stringify({ data }), { headers: { "content-type": "application/json" } });
  if (operationName === "SharedDecks") {
    return json({ sharedDecks: server.map(({ id, ownerName, version }) => ({ __typename: "S", id, ownerName, version })) });
  }
  read.push(variables.id);
  const found = server.find((s) => s.id === variables.id && s.id !== gone);
  return json({ sharedDeck: found ? { __typename: "C", version: found.version, data: found.data } : null });
});

const deck = (nome: string) => ({
  id: "m", nome, data: "2026-12-24", commander: { nome: "A", cardId: "a" }, ci: ["R"], tinta: { h: 63, k: 247, s: 0.2 },
  media: 3, terre: 0, creature: 1, ix: {}, tot: 1, lista: [{ nome: "A", quantita: 1, sezione: "Creature", cardId: "a" }],
  carte: { a: { nome: "A", oracleId: "o-a", tipo: "", costo: "{R}", mv: 1, colori: [], produce: [], gc: false, img: "", dueLati: false } },
});

const session = { jwt: "t", expiresAt: "2999", user: { id: "u", displayName: "", email: "" } } as Session;
let store: typeof import("../decks/store");
let syncShared: typeof import("./syncShared").syncShared;
const names = async () => (await store.listShared("u")).map((d) => [d.nome, d.ownerName]);

before(async () => {
  store = await import("../decks/store");
  ({ syncShared } = await import("./syncShared"));
  await store.listShared("u");
});
beforeEach(() => {
  sqlite.exec("DELETE FROM shared_decks");
  [server, read, offline, gone] = [[], [], false, ""];
});

test("i mazzi condivisi si leggono senza rete e non si mescolano ai propri", async () => {
  server = [
    { id: "s1", ownerName: "Anna", version: "4", data: deck("Uno") },
    { id: "s2", ownerName: null, version: "5", data: deck("Due") }, // stesso ID di mazzo, altra persona
  ];
  assert.equal((await syncShared(session)).length, 2);
  offline = true;
  assert.deepEqual(await names(), [["Due", null], ["Uno", "Anna"]]);
  assert.equal((await store.getShared("u", "s1"))?.deck.nome, "Uno");
  assert.deepEqual(await store.listDecks("u"), []);
  assert.equal(await store.countPendingDecks("u"), 0);
  await assert.rejects(syncShared(session));
  assert.equal((await names()).length, 2); // senza rete non sparisce niente
});

test("scarica solo i mazzi cambiati e toglie quelli revocati", async () => {
  server = [
    { id: "s1", ownerName: "Anna", version: "4", data: deck("Uno") },
    { id: "s2", ownerName: "Anna", version: "5", data: deck("Due") },
  ];
  await syncShared(session);
  read = [];
  server = [{ ...server[1], version: "6", data: deck("Due nuovo") }];
  await syncShared(session);
  await syncShared(session);
  assert.deepEqual(read, ["s2"]);
  assert.deepEqual(await names(), [["Due nuovo", "Anna"]]);
  assert.equal(await store.getShared("u", "s1"), null);
});

test("un mazzo illeggibile o appena revocato non ferma gli altri", async () => {
  server = [
    { id: "s1", ownerName: "Anna", version: "1", data: { nome: "rotto" } },
    { id: "s2", ownerName: "Anna", version: "2", data: deck("Tolto") },
    { id: "s3", ownerName: "Anna", version: "3", data: deck("Buono") },
  ];
  gone = "s2";
  await syncShared(session);
  assert.deepEqual(await names(), [["Buono", "Anna"]]);
});
