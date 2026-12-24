import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { before, beforeEach, mock, test } from "node:test";

import type { Session } from "../auth/storage";
import type { SavedDeck } from "../decks/store";

// Come in syncService.test.ts: client Apollo e SQLite veri, rete simulata con un server minimo.
// Qui ogni «dispositivo» e' un archivio diverso dello stesso account.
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
mock.module("react-native", { namedExports: { Platform: { OS: "android" } } });
mock.module("expo-secure-store", {
  namedExports: { getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} },
});

type Row = { id: string; data: any; updatedAt: string; version: number };
let server: Row[] = [];
let version = 0;
let sent: string[] = [];
let offline = false;
let onSave = async () => {};
const strip = ({ id, data, updatedAt }: Row) => ({ __typename: "Deck", id, data, updatedAt });

mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
  if (offline) throw new Error("rete assente");
  const { operationName, variables } = JSON.parse(String(init.body));
  const json = (body: object) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  if (operationName === "PullDecks") {
    const page = server.filter((r) => r.version > Number(variables.since)).sort((a, b) => a.version - b.version).slice(0, 2);
    const next = String(page.at(-1)?.version ?? variables.since);
    return json({ data: { pullDecks: { __typename: "R", next, decks: page.map(strip) } } });
  }
  const { input } = variables;
  sent.push(input.id);
  await onSave();
  if (input.id === "rifiutato") {
    return json({ data: null, errors: [{ message: "Mazzo troppo grande", extensions: { code: "BAD_USER_INPUT" } }] });
  }
  const old = server.find((r) => r.id === input.id);
  if (old && old.updatedAt > input.updatedAt) return json({ data: { saveDeck: { __typename: "R", saved: false, current: strip(old) } } });
  server = [...server.filter((r) => r !== old), { ...input, data: input.data ?? null, version: ++version }];
  return json({ data: { saveDeck: { __typename: "R", saved: true, current: null } } });
});

const deck = (id: string, nome = id): SavedDeck => ({
  id, nome, data: "2026-12-24", commander: { nome: "A", cardId: "a" }, ci: ["R"], tinta: { h: 63, k: 247, s: 0.2 },
  media: 3, terre: 0, creature: 1, ix: {}, tot: 1, lista: [{ nome: "A", quantita: 1, sezione: "Creature", cardId: "a" }],
  carte: { a: { nome: "A", oracleId: "o-a", tipo: "", costo: "{R}", mv: 1, colori: [], produce: [], gc: false, img: "", dueLati: false } },
});

let store: typeof import("../decks/store");
let syncDecks: typeof import("./syncDecks").syncDecks;
const sync = (device: string) => syncDecks({ jwt: "t", expiresAt: "2999", user: { id: device, displayName: "", email: "" } } as Session);
const names = async (device: string) => (await store.listDecks(device)).map((d) => d.nome);
const pause = () => new Promise((r) => setTimeout(r, 3)); // date diverse

before(async () => {
  store = await import("../decks/store");
  ({ syncDecks } = await import("./syncDecks"));
});
beforeEach(() => {
  for (const db of files.values()) db.exec("DELETE FROM decks; DELETE FROM cursor_store");
  [server, version, sent, offline, onSave] = [[], 0, [], false, async () => {}];
});

test("un mazzo importato compare sull'altro dispositivo, identico, e si legge senza rete", async () => {
  await store.saveDecks("telefono", [deck("a"), deck("b"), deck("c")]);
  assert.equal(await store.countPendingDecks("telefono"), 3);
  await sync("telefono");
  assert.equal(await store.countPendingDecks("telefono"), 0);

  assert.deepEqual((await sync("tablet")).map((d) => d.id), ["a", "b", "c"]);
  offline = true;
  assert.deepEqual(await names("tablet"), ["a", "b", "c"]);
  assert.equal(JSON.stringify(await store.getDeck("tablet", "a")), JSON.stringify(deck("a")));
  offline = false;
  sent = [];
  await sync("tablet");
  await sync("telefono");
  assert.deepEqual(sent, []); // cio' che si riceve non si rimanda
});

test("i mazzi della versione precedente salgono una volta sola, senza doppioni", async () => {
  const old = new DatabaseSync(":memory:");
  old.exec("CREATE TABLE decks (id TEXT NOT NULL PRIMARY KEY, data TEXT NOT NULL, imported_at TEXT NOT NULL)");
  old.prepare("INSERT INTO decks VALUES ('a', ?, '2026-12-24T09:00:00.000Z')").run(JSON.stringify(deck("a")));
  files.set("koollector-vecchio.db", old);
  await store.saveDecks("telefono", [deck("a", "Dal telefono")]);
  await sync("telefono");

  await sync("vecchio");
  await sync("vecchio");
  assert.deepEqual(sent, ["a", "a"]);
  assert.equal(server.length, 1);
  assert.deepEqual(await names("vecchio"), ["Dal telefono"]); // importato dopo
});

test("la rimozione arriva ovunque; reimportare riporta il mazzo", async () => {
  await store.saveDecks("telefono", [deck("a"), deck("b")]);
  await sync("telefono");
  await sync("tablet");
  await pause();
  offline = true;
  await store.deleteDeck("tablet", "a");
  assert.deepEqual(await names("tablet"), ["b"]);
  assert.equal(await store.getDeck("tablet", "a"), null);
  assert.deepEqual((await store.decksContaining("tablet", "o-a")).map((d) => d.id), ["b"]);
  await assert.rejects(sync("tablet"));
  assert.equal(await store.countPendingDecks("tablet"), 1);

  offline = false;
  await sync("tablet");
  await sync("telefono");
  assert.deepEqual([await names("telefono"), await names("tablet")], [["b"], ["b"]]);

  await pause();
  await store.saveDecks("telefono", [deck("a", "Di nuovo")]);
  await sync("telefono");
  await sync("tablet");
  assert.deepEqual(await names("tablet"), ["b", "Di nuovo"]);
});

test("se due dispositivi cambiano lo stesso mazzo resta l'ultimo, su entrambi", async () => {
  await store.saveDecks("telefono", [deck("a", "Primo")]);
  await pause();
  await store.saveDecks("tablet", [deck("a", "Secondo")]);
  await sync("tablet");
  await sync("telefono");
  await sync("tablet");
  assert.deepEqual([await names("telefono"), await names("tablet")], [["Secondo"], ["Secondo"]]);
});

test("un cambio fatto durante l'invio resta da inviare", async () => {
  await store.saveDecks("telefono", [deck("a", "Prima")]);
  onSave = async () => {
    onSave = async () => {};
    await pause();
    await store.saveDecks("telefono", [deck("a", "Durante")]);
  };
  await sync("telefono");
  assert.deepEqual(await names("telefono"), ["Durante"]);
  assert.equal(await store.countPendingDecks("telefono"), 1);
  await sync("telefono");
  assert.equal(server[0].data.nome, "Durante");
});

test("un mazzo rifiutato o illeggibile non ferma gli altri", async () => {
  await store.saveDecks("telefono", [deck("rifiutato"), deck("b")]);
  server = [{ id: "rotto", data: { id: "rotto", nome: "x" }, updatedAt: "2026", version: ++version }];
  await sync("telefono");
  assert.deepEqual(await names("telefono"), ["b", "rifiutato"]);
  assert.equal(await store.countPendingDecks("telefono"), 1);
  assert.deepEqual(server.map((r) => r.id).sort(), ["b", "rotto"]);
});
