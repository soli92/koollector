import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { before, beforeEach, mock, test } from "node:test";
import type { Session } from "../auth/storage";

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
mock.module("react-native", { namedExports: { Platform: { OS: "android" } } });

let saved: string | null = null;
mock.module("expo-secure-store", {
  namedExports: { getItemAsync: async () => saved, setItemAsync: async () => {}, deleteItemAsync: async () => {} },
});

type Change = { cursor: number; collectionId: string; entityId: string };
let changes: Change[] = [];
let failAt: number | null = null;
let pushed: { auth: string | null; ids: string[] }[] = [];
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
  if (operationName === "Push") {
    const ids = variables.input.events.map((e: any) => e.eventId);
    pushed.push({ auth, ids });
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
        payload: { id: c.entityId, cardId: "x", ownerUserId: "u", quantity: 1, updatedAt: "2026" },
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
const enqueue = (session: Session, id: string) =>
  service.enqueueOutbox(session.user.id, {
    id,
    entityType: "owned_cards",
    entityId: id,
    collectionId: "A",
    operation: "UPSERT",
    updatedAt: "2026",
  });
const cards = (session: Session) =>
  files.get(`koollector-${session.user.id}.db`)!.prepare("SELECT id FROM owned_cards ORDER BY id").all().map((r) => r.id);
const change = (cursor: number, collectionId: string): Change => ({
  cursor,
  collectionId,
  entityId: `${collectionId}${cursor}`,
});

before(async () => {
  service = await import("./syncService");
});

beforeEach(() => {
  for (const db of files.values()) db.exec("DELETE FROM owned_cards; DELETE FROM cursor_store; DELETE FROM outbox");
  changes = [];
  pushed = [];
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
  await enqueue(ANNA, "in-attesa");

  enter(BRUNO);
  assert.deepEqual(await sync(BRUNO, "B"), { pushed: 0, pulled: 0 });
  assert.deepEqual(cards(BRUNO), []);
  assert.deepEqual(pushed, []);

  // Anna rientra: ritrova le carte e la modifica parte a suo nome, una volta sola.
  enter(ANNA);
  assert.deepEqual(cards(ANNA), ["A1"]);
  await sync(ANNA, "A");
  await sync(ANNA, "A");
  assert.deepEqual(pushed, [{ auth: "Bearer token-anna", ids: ["in-attesa"] }]);
});

test("se si cambia account durante la sincronizzazione, tutto resta di chi l'ha avviata", async () => {
  changes = [1, 2, 3].map((n) => change(n, "A"));
  await enqueue(ANNA, "x");
  onRequest = () => enter(BRUNO);
  await sync(ANNA, "A");
  assert.deepEqual(new Set(auths), new Set(["Bearer token-anna"]));
  assert.equal(cards(ANNA).length, 3);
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
