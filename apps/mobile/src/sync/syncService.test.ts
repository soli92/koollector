import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { before, beforeEach, mock, test } from "node:test";

// SQLite vero (quello di Node) al posto di expo-sqlite; il server e' simulato con pagine da 2 righe.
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

type Change = { cursor: number; collectionId: string; entityId: string };
let changes: Change[] = [];
let failAt: number | null = null;

mock.module("../graphql/client.ts", {
  namedExports: {
    apolloClient: {
      query: async ({ variables: { input } }: any) => {
        const page = changes
          .filter((c) => c.cursor > Number(input.sinceCursor) && input.collectionIds.includes(c.collectionId))
          .slice(0, 2);
        if (page.some((c) => c.cursor === failAt)) throw new Error("rete assente");
        return {
          data: {
            pullChanges: {
              nextCursor: String(page.at(-1)?.cursor ?? input.sinceCursor),
              changes: page.map((c) => ({
                ...c,
                entityType: "owned_cards",
                op: "UPSERT",
                payload: { id: c.entityId, cardId: "x", ownerUserId: "u", quantity: 1, updatedAt: "2026" },
              })),
            },
          },
        };
      },
    },
  },
});

let syncOnce: typeof import("./syncService").syncOnce;
const sync = (...collectionIds: string[]) => syncOnce({ deviceId: "d", actorUserId: "u", collectionIds });
const cards = () => sqlite.prepare("SELECT id FROM owned_cards ORDER BY id").all().map((r) => r.id);
const change = (cursor: number, collectionId: string): Change => ({
  cursor,
  collectionId,
  entityId: `${collectionId}${cursor}`,
});

before(async () => {
  ({ syncOnce } = await import("./syncService"));
  const { initDb } = await import("../db/db");
  await initDb();
});

beforeEach(() => {
  sqlite.exec("DELETE FROM owned_cards; DELETE FROM cursor_store");
  failAt = null;
});

test("una collezione aggiunta dopo scarica anche il suo storico", async () => {
  changes = [change(1, "B"), change(2, "A"), change(3, "B"), change(4, "A")];
  assert.equal((await sync("A")).pulled, 2);
  assert.equal((await sync("A", "B")).pulled, 2);
  assert.deepEqual(cards(), ["A2", "A4", "B1", "B3"]);
  assert.equal((await sync("A", "B")).pulled, 0);
});

test("scarica tutte le pagine in una volta sola", async () => {
  changes = [1, 2, 3, 4, 5].map((n) => change(n, "A"));
  assert.equal((await sync("A")).pulled, 5);
  assert.equal(cards().length, 5);
});

test("se la rete cade a meta', riprende da dove era arrivato", async () => {
  changes = [1, 2, 3].map((n) => change(n, "A"));
  failAt = 3;
  await assert.rejects(sync("A"), /rete assente/);
  failAt = null;
  assert.equal((await sync("A")).pulled, 1);
  assert.deepEqual(cards(), ["A1", "A2", "A3"]);
});
