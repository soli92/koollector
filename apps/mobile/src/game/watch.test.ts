import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { mock, test } from "node:test";

import type { Copy } from "../../modules/watch";
import { after, changeLife, finish, newGame, type Game } from "./game";

mock.module("expo-sqlite", {
  namedExports: {
    openDatabaseAsync: async () => {
      const sqlite = new DatabaseSync(":memory:");
      return {
        execAsync: async (sql: string) => sqlite.exec(sql),
        getAllAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).all(...args),
        getFirstAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).get(...args) ?? null,
        runAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).run(...args),
      };
    },
  },
});
mock.module("expo-crypto", { namedExports: { randomUUID } });

/** Le copie presenti sui due dispositivi, come le tiene il sistema. */
let copies: Copy[] = [];
const put = (copy: Copy) => {
  copies = [...copies.filter((c) => c.id !== copy.id || c.isMine !== copy.isMine), copy];
};
const fromWatch = (id: string, rev: number, game: Game | null) =>
  put({ id, rev, data: game && JSON.stringify({ ...game, rev }), isMine: false });
mock.module("../../modules/watch", {
  defaultExport: {
    addListener: () => ({ remove() {} }),
    hasApp: async () => true,
    read: async () => copies,
    send: async (id: string, rev: number, data: string | null) => put({ id, rev, data, isMine: true }),
    forget: async (id: string) => void (copies = copies.filter((c) => c.id !== id)),
  },
});

const seats = ["Io", "Nia"].map((name) => ({ name, deckId: null, deckName: "" }));

test("una partita segnata dall'orologio arriva nello storico, una volta sola", async () => {
  const { readWatch, onWatchGames } = await import("./watch");
  const { currentGame, listGames } = await import("./store");
  let news = 0;
  const stop = onWatchGames(() => news++);
  const game = newGame("polso", "table", 40, seats);
  fromWatch("polso", 3, changeLife(game, 1, -5));
  await readWatch("u");
  assert.equal((await currentGame("u"))?.players[1].life, 35);
  assert.equal(copies.length, 1); // in corso: la copia serve ancora
  await readWatch("u");
  assert.equal(news, 1);

  fromWatch("polso", 4, finish(game, 1));
  await readWatch("u");
  assert.equal(await currentGame("u"), undefined);
  assert.deepEqual((await listGames("u")).map((g) => [g.id, g.winner]), [["polso", 1]]);
  assert.equal(copies.length, 0);
  stop();
});

test("tra telefono e orologio vale la modifica piu' recente", async () => {
  const { dropGame, keepGame, readWatch } = await import("./watch");
  const { currentGame } = await import("./store");
  const game = newGame("g", "table", 40, seats);
  await keepGame("v", { ...changeLife(game, 0, -1), rev: 5 });
  fromWatch("g", 4, changeLife(game, 0, -9)); // vecchia
  await readWatch("v");
  assert.equal((await currentGame("v"))?.players[0].life, 39);
  fromWatch("g", 6, changeLife(game, 0, -2));
  await readWatch("v");
  const now = (await currentGame("v"))!;
  assert.equal(now.players[0].life, 38);

  // Eliminata qui: la copia vecchia dell'orologio non la fa tornare.
  await dropGame("v", now);
  await readWatch("v");
  assert.equal(await currentGame("v"), undefined);
  assert.deepEqual(copies.filter((c) => c.isMine).map((c) => [c.rev, c.data]), [[7, null]]);
  copies = [];
});

test("eliminata dall'orologio sparisce, ma lo storico non si tocca", async () => {
  const { keepGame, readWatch } = await import("./watch");
  const { listGames } = await import("./store");
  await keepGame("w", newGame("a", "table", 40, seats));
  await keepGame("w", finish(newGame("b", "table", 40, seats), 0));
  fromWatch("a", 9, null);
  fromWatch("b", 9, null);
  await readWatch("w");
  assert.deepEqual((await listGames("w")).map((g) => g.id), ["b"]);
});

test("la partita gia' in corso arriva all'orologio appena si collega", async () => {
  const { followWatch, hasWatch, readWatch } = await import("./watch");
  const { saveGame } = await import("./store");
  copies = [];
  await saveGame("z", newGame("prima", "table", 40, seats));
  const stop = followWatch("z");
  await readWatch("z");
  assert.ok(hasWatch());
  assert.deepEqual(copies.map((c) => [c.id, c.isMine]), [["prima", true]]);
  stop();
});

test("i campi sono quelli che l'orologio sa leggere", () => {
  const file = new URL("../../../wear/app/src/test/resources/partita.json", import.meta.url);
  const example = JSON.parse(readFileSync(file.pathname, "utf8"));
  const game = after(newGame("x", "table", 40, seats), newGame("x", "table", 40, seats));
  assert.deepEqual(Object.keys(game).sort(), Object.keys(example).sort());
  assert.deepEqual(Object.keys(game.players[0]).sort(), Object.keys(example.players[0]).sort());
  assert.deepEqual(Object.keys(game.players[0].counters).sort(), Object.keys(example.players[0].counters).sort());
});
