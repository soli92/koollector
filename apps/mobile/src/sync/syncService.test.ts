import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { before, beforeEach, mock, test } from "node:test";
import type { Session } from "../auth/storage";
import type { Card, CardPayload } from "../collection/collection";

// Client Apollo e SQLite sono veri (quello di Node al posto di expo-sqlite);
// sono simulati la rete, con pagine da 2 righe, e l'archivio sicuro del telefono.
const files = new Map<string, DatabaseSync>();
let failOpen = false;
mock.module("expo-sqlite", {
  namedExports: {
    openDatabaseAsync: async (name: string) => {
      if (failOpen) throw new Error("disco pieno");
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
mock.module("expo-crypto", { namedExports: { randomUUID } });
mock.module("react-native", { namedExports: { Platform: { OS: "android" } } });

let saved: string | null = null;
mock.module("expo-secure-store", {
  namedExports: { getItemAsync: async () => saved, setItemAsync: async () => {}, deleteItemAsync: async () => {} },
});

type Change = { cursor: number; collectionId: string; entityId: string; payload?: CardPayload };
let changes: Change[] = [];
let failAt: number | null = null;
let pushed: { auth: string | null; events: any[] }[] = [];
let created: string[] = [];
let auths: (string | null)[] = [];
let onRequest = () => {};

mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
  const auth = new Headers(init.headers).get("authorization");
  const { operationName, variables } = JSON.parse(String(init.body));
  auths.push(auth);
  onRequest();
  const reply = (data: object) =>
    new Response(JSON.stringify({ data }), { headers: { "content-type": "application/json" } });

  if (operationName === "Health") return reply({ health: "ok" });
  if (operationName === "CreateCollection") {
    created.push(variables.input.id);
    return reply({ createCollection: { __typename: "Collection", ...variables.input } });
  }
  if (operationName === "Push") {
    const ids = variables.input.events.map((e: any) => e.eventId);
    pushed.push({ auth, events: variables.input.events });
    const acks = ids.map((eventId: string) => ({ __typename: "PushAck", eventId, status: "ACKED", reason: null }));
    return reply({ pushEvents: { __typename: "PushEventsResult", serverCursor: "0", acks } });
  }

  const { sinceCursor, collectionIds } = variables.input;
  const page = changes
    .filter((c) => c.cursor > Number(sinceCursor) && collectionIds.includes(c.collectionId))
    .slice(0, 2);
  if (page.some((c) => c.cursor === failAt)) throw new Error("rete assente");
  return reply({
    pullChanges: {
      __typename: "PullChangesResult",
      nextCursor: String(page.at(-1)?.cursor ?? sinceCursor),
      changes: page.map((c) => ({
        __typename: "PulledChange",
        collectionId: c.collectionId,
        entityType: "owned_cards",
        entityId: c.entityId,
        op: "UPSERT",
        payload: c.payload ?? card(c.entityId, 1, "2026"),
        serverTs: "2026",
        serverCursor: String(c.cursor),
      })),
    },
  });
});

const account = (id: string): Session => ({
  jwt: `token-${id}`,
  expiresAt: "2999-01-01T00:00:00Z",
  user: { id, displayName: id, email: `${id}@example.com` },
});
const enter = (session: Session | null) => (saved = session && JSON.stringify(session));
const ANNA = account("anna");
const BRUNO = account("bruno");

let service: typeof import("./syncService");
const sync = (session: Session, ...collectionIds: string[]) =>
  service.syncOnce({ session, deviceId: "d", collectionIds });
const card = (cardId: string, quantity: number, updatedAt: string): CardPayload => ({
  cardId,
  name: cardId,
  printedName: null,
  quantity,
  updatedAt,
});
let collection: typeof import("../collection/collection");
const print = (cardId: string, setName: string | null): Card => ({
  cardId,
  oracleId: "bolt",
  name: "Lightning Bolt",
  printedName: "Fulmine",
  setCode: setName && "set",
  setName,
  collectorNumber: setName && "1",
  lang: setName && "it",
  imageUrl: null,
});
const BOLT = print("bolt", null); // come le salvava la versione 1.1.0
const tap = (session: Session, delta: number, which = BOLT) =>
  collection.changeQuantity(session.user.id, which, delta);
const quantities = async (session: Session) =>
  (await collection.listCards(session.user.id)).map((c) => [c.name, c.quantity]);
const sentQuantities = () => pushed.flatMap((p) => p.events.map((e) => e.payload.quantity));
const cards = (session: Session) =>
  files.get(`koollector-${session.user.id}.db`)!.prepare("SELECT card_id FROM owned_cards ORDER BY card_id").all().map((r) => r.card_id);
const change = (cursor: number, collectionId: string): Change => ({
  cursor,
  collectionId,
  entityId: `${collectionId}${cursor}`,
});

before(async () => {
  service = await import("./syncService");
  collection = await import("../collection/collection");
});

beforeEach(() => {
  for (const db of files.values()) db.exec("DELETE FROM owned_cards; DELETE FROM cursor_store; DELETE FROM outbox; DELETE FROM collections");
  changes = [];
  pushed = [];
  created = [];
  auths = [];
  failAt = null;
  onRequest = () => {};
  enter(ANNA);
});

test("una collezione aggiunta dopo scarica anche il suo storico", async () => {
  changes = [change(1, "B"), change(2, "A"), change(3, "B"), change(4, "A")];
  assert.equal((await sync(ANNA, "A")).pulled, 2);
  assert.equal((await sync(ANNA, "A", "B")).pulled, 2);
  assert.deepEqual(cards(ANNA), ["A2", "A4", "B1", "B3"]);
  assert.equal((await sync(ANNA, "A", "B")).pulled, 0);
});

test("scarica tutte le pagine in una volta sola", async () => {
  changes = [1, 2, 3, 4, 5].map((n) => change(n, "A"));
  assert.equal((await sync(ANNA, "A")).pulled, 5);
  assert.equal(cards(ANNA).length, 5);
});

test("se la rete cade a meta', riprende da dove era arrivato", async () => {
  changes = [1, 2, 3].map((n) => change(n, "A"));
  failAt = 3;
  await assert.rejects(sync(ANNA, "A"), /rete assente/);
  failAt = null;
  assert.equal((await sync(ANNA, "A")).pulled, 1);
  assert.deepEqual(cards(ANNA), ["A1", "A2", "A3"]);
});

test("un altro account non vede i dati e non invia le modifiche in attesa del primo", async () => {
  changes = [change(1, "A")];
  await sync(ANNA, "A");
  await tap(ANNA, 1);

  enter(BRUNO);
  assert.deepEqual(await sync(BRUNO, "B"), { pushed: 0, pulled: 0 });
  assert.deepEqual(cards(BRUNO), []);
  assert.equal(pushed.length, 0);

  // Anna rientra: ritrova le carte e la modifica parte a suo nome, una volta sola.
  enter(ANNA);
  assert.deepEqual(cards(ANNA), ["A1", "bolt"]);
  await sync(ANNA, "A");
  await sync(ANNA, "A");
  assert.deepEqual(pushed.map((p) => [p.auth, p.events.length]), [["Bearer token-anna", 1]]);
});

test("se si cambia account durante la sincronizzazione, tutto resta di chi l'ha avviata", async () => {
  changes = [1, 2, 3].map((n) => change(n, "A"));
  await tap(ANNA, 1);
  onRequest = () => enter(BRUNO);
  await sync(ANNA, "A");
  assert.deepEqual(new Set(auths), new Set(["Bearer token-anna"]));
  assert.equal(cards(ANNA).length, 4);
});

test("le altre richieste usano il token salvato; senza sessione non ne mandano", async () => {
  const { apolloClient } = await import("../graphql/client");
  const { HEALTH } = await import("../graphql/queries");
  await apolloClient.query({ query: HEALTH, fetchPolicy: "no-cache" });
  enter(null);
  await apolloClient.query({ query: HEALTH, fetchPolicy: "no-cache" });
  assert.deepEqual(auths, ["Bearer token-anna", null]);
});

test("se l'archivio non si apre, il tentativo dopo riprova", async () => {
  const { getDb } = await import("../db/db");
  failOpen = true;
  await assert.rejects(getDb("carla"), /disco pieno/);
  failOpen = false;
  assert.equal(await getDb("carla"), await getDb("carla"));
});

test("tocchi rapidi: nessuno va perso, e le carte tolte spariscono dall'elenco", async () => {
  // Senza attendere: l'elenco letto subito dopo deve gia' comprenderli.
  for (let i = 0; i < 3; i++) void tap(ANNA, 1);
  assert.deepEqual(await quantities(ANNA), [["Lightning Bolt", 3]]);
  assert.equal(await collection.countPending(ANNA.user.id), 1);
  await tap(ANNA, -3);
  await tap(ANNA, -1); // sotto zero non succede nulla
  assert.deepEqual(await quantities(ANNA), []);

  await service.syncPersonal(ANNA);
  assert.deepEqual(sentQuantities(), [1, 2, 3, 0]);
  assert.equal(await collection.countPending(ANNA.user.id), 0);
});

test("la collezione personale si crea una volta sola, con l'ID dell'utente", async () => {
  await service.syncPersonal(ANNA);
  await service.syncPersonal(ANNA);
  assert.deepEqual(created, ["anna"]);
});

test("vince la modifica piu' recente, comprese le rimozioni", async () => {
  const at = (ms: number) => new Date(Date.now() + ms).toISOString();
  const remote = (cursor: number, quantity: number, when: string): Change => ({
    cursor,
    collectionId: "anna",
    entityId: "bolt",
    payload: { ...card("bolt", quantity, when), name: BOLT.name },
  });
  await tap(ANNA, 2);

  changes = [remote(1, 9, at(-60_000))];
  await service.syncPersonal(ANNA);
  assert.deepEqual(await quantities(ANNA), [["Lightning Bolt", 2]]);

  // Un altro telefono, con l'orologio avanti di un'ora, la toglie.
  changes.push(remote(2, 0, at(3_600_000)));
  await service.syncPersonal(ANNA);
  assert.deepEqual(await quantities(ANNA), []);

  // Riaggiungerla qui deve comunque risultare una modifica successiva.
  await tap(ANNA, 1);
  assert.deepEqual(await quantities(ANNA), [["Lightning Bolt", 1]]);
  await service.syncPersonal(ANNA);
  assert.ok(pushed.at(-1)!.events[0].payload.updatedAt > changes[1].payload!.updatedAt);
});

test("invia anche piu' di 200 modifiche in una volta", async () => {
  for (let i = 0; i < 205; i++) await tap(ANNA, 1);
  assert.equal((await service.syncPersonal(ANNA)).pushed, 205);
  assert.deepEqual(pushed.map((p) => p.events.length), [200, 5]);
});

test("sessione scaduta: apre l'archivio ma il suo token non si usa piu'", async () => {
  const storage = await import("../auth/storage");
  enter({ ...ANNA, expiresAt: "2020-01-01T00:00:00Z" });
  assert.equal((await storage.loadSession())?.user.id, "anna");
  assert.equal(await storage.loadJwt(), null);
  saved = "{}";
  assert.equal(await storage.loadSession(), null);
});

test("ogni edizione ha la sua quantita'; la copia senza edizione viene assegnata, non sommata", async () => {
  const [m10, m11] = [print("m10", "Magic 2010"), print("m11", "Magic 2011")];
  await tap(ANNA, 1); // senza edizione
  await collection.addEdition("anna", m10);
  await collection.addEdition("anna", m10);
  await collection.addEdition("anna", m11);
  const rows = (await collection.listCards("anna")).map((c) => [c.setName, c.lang, c.quantity]);
  assert.deepEqual(rows, [["Magic 2010", "it", 2], ["Magic 2011", "it", 1]]);
});

test("una modifica della versione 1.1.0 non cancella l'edizione", async () => {
  await tap(ANNA, 1, print("m10", "Magic 2010"));
  const payload = { ...card("m10", 5, "2099-01-01T00:00:00.000Z"), name: "Lightning Bolt" };
  changes = [{ cursor: 1, collectionId: "anna", entityId: "m10", payload }];
  await service.syncPersonal(ANNA);
  const [row] = await collection.listCards("anna");
  assert.deepEqual([row.quantity, row.setName, row.oracleId], [5, "Magic 2010", "bolt"]);
});

test("un archivio della versione 1.1.0 si apre con le sue carte, anche una seconda volta", async () => {
  const old = new DatabaseSync(":memory:");
  old.exec(`CREATE TABLE owned_cards (
    collection_id TEXT NOT NULL, card_id TEXT NOT NULL, name TEXT NOT NULL, printed_name TEXT,
    quantity INTEGER NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (collection_id, card_id));
    INSERT INTO owned_cards VALUES ('vecchio', 'bolt', 'Lightning Bolt', 'Fulmine', 2, '2026')`);
  files.set("koollector-vecchio.db", old);
  const [row] = await collection.listCards("vecchio");
  assert.deepEqual([row.quantity, collection.hasEdition(row)], [2, false]);

  // Stesso file riaperto da un avvio successivo dell'app.
  files.set("koollector-riavvio.db", old);
  await collection.listCards("riavvio");
  await collection.addEdition("vecchio", print("m10", "Magic 2010"));
  const rows = (await collection.listCards("vecchio")).map((c) => [c.setName, c.quantity]);
  assert.deepEqual(rows, [[null, 1], ["Magic 2010", 1]]);
});

test("importazione: non somma, non perde copie e assegna le edizioni", async () => {
  const [m10, m11, none] = [print("m10", "Magic 2010"), print("m11", "Magic 2011"), BOLT];
  const own = (card: Card, quantity: number) => ({ ...card, quantity });
  const rows = async () =>
    (await collection.listCards("anna")).map((c) => [c.setName, c.quantity]);

  await collection.importCards("anna", [own(none, 3)]);
  assert.deepEqual(await rows(), [[null, 3]]);

  // Un file piu' preciso assegna le edizioni senza cambiare il totale; ripeterlo non fa nulla.
  const better = [own(m10, 2), own(none, 1)];
  for (let i = 0; i < 2; i++) await collection.importCards("anna", better);
  assert.deepEqual(await rows(), [[null, 1], ["Magic 2010", 2]]);
  assert.deepEqual(collection.planImport(await collection.listCards("anna"), better), []);

  // Edizione cambiata a mano: il file non la riporta indietro e non aggiunge doppioni.
  await tap(ANNA, -1, m10);
  await collection.addEdition("anna", m11);
  await tap(ANNA, 1, none);
  await collection.importCards("anna", better);
  assert.deepEqual(await rows(), [[null, 1], ["Magic 2010", 1], ["Magic 2011", 1]]);
});

test("importa e invia piu' di mille carte in poco tempo", async () => {
  const cards = Array.from({ length: 1300 }, (_, i) => ({
    ...print(`p${i}`, "Magic 2010"), oracleId: `o${i}`, name: `Carta "${i}"`, quantity: 1,
  }));
  const start = performance.now();
  await collection.importCards("anna", cards);
  assert.equal(await collection.countPending("anna"), 1300);
  assert.equal((await service.syncPersonal(ANNA)).pushed, 1300);
  assert.equal((await collection.listCards("anna")).length, 1300);
  assert.ok(performance.now() - start < 3000);
  // Il server accetta al massimo 1 MB per richiesta.
  assert.ok(Math.max(...pushed.map((p) => JSON.stringify(p.events).length)) < 500_000);
});
