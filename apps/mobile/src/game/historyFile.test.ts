import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { mock, test } from "node:test";

import { finish, newGame, tally, type Game } from "./game";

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

const seats = [
  { name: "Io", deckId: "vecchio", deckName: "Draghi" },
  { name: "Nia", deckId: null, deckName: "Elfi" },
];
const played = (id: string, winner: number | null = 0) => finish(newGame(id, "table", 40, seats), winner);
const errorOf = async (text: string) => {
  const read = (await import("./historyFile")).readHistory(text);
  assert.ok(!read.ok);
  return read.error;
};

test("lo storico salvato torna uguale su un dispositivo vuoto, e due volte non raddoppia", async () => {
  const { readHistory, restoreHistory, toHistory } = await import("./historyFile");
  const { listGames, saveGame } = await import("./store");
  await saveGame("prima", { ...played("a"), rev: 7 });
  await saveGame("prima", played("b", null));
  await saveGame("prima", newGame("in corso", "solo", 20, seats));
  const read = readHistory(toHistory(await listGames("prima")));
  assert.ok(read.ok);
  assert.equal(await restoreHistory("dopo", read.games), 2);
  const finished = (await listGames("prima")).filter((g) => g.endedAt);
  assert.deepEqual(await listGames("dopo"), finished);
  assert.equal(await restoreHistory("dopo", [...read.games, ...read.games]), 0);
  assert.equal((await listGames("dopo")).length, 2);
});

test("cio' che c'e' gia' non cambia, nemmeno la partita in corso", async () => {
  const { restoreHistory } = await import("./historyFile");
  const { currentGame, listGames, saveGame } = await import("./store");
  await saveGame("u", newGame("corrente", "table", 40, seats));
  await saveGame("u", played("a", 1));
  assert.equal(await restoreHistory("u", [played("a", 0), played("corrente"), played("c")]), 1);
  assert.equal((await currentGame("u"))?.id, "corrente");
  assert.equal((await listGames("u")).find((g) => g.id === "a")?.winner, 1);
});

test("un mazzo rifatto con lo stesso nome tiene insieme le vittorie", async () => {
  const { restoreHistory } = await import("./historyFile");
  const { listGames, saveGame } = await import("./store");
  const { getDb } = await import("../db/db");
  const deck = { id: "nuovo", nome: "Draghi", data: "", ci: [], tinta: {}, tot: 100, commander: { nome: "", cardId: "" }, carte: {} };
  await (await getDb("m")).runAsync("INSERT INTO decks (id, data, imported_at) VALUES (?, ?, ?)", ["nuovo", JSON.stringify(deck), "2026"]);
  await saveGame("m", finish(newGame("n", "table", 40, [{ ...seats[0], deckId: "nuovo" }, seats[1]]), 1));
  await restoreHistory("m", [played("a")]);
  assert.deepEqual(tally(await listGames("m")).decks, [{ name: "Draghi", played: 2, won: 1 }]);
});

test("i file sbagliati si rifiutano con il motivo", async () => {
  const { toHistory } = await import("./historyFile");
  const file = (change: (g: any) => void) => {
    const all = JSON.parse(toHistory([played("a"), played("b")]));
    change(all.games[1]);
    return JSON.stringify(all);
  };
  for (const text of ["", "Name,Quantity", "[]", "{}", '{"formatVersion":1}']) assert.match(await errorOf(text), /non contiene/);
  assert.match(await errorOf('{"format":"koollector-partite","version":2,"games":[]}'), /più recente/);
  const breaks: ((g: Game & Record<string, any>) => void)[] = [
    (g) => (g.winner = 2),
    (g) => (g.endedAt = null),
    (g) => (g.startedAt = "ieri"),
    (g) => g.players.pop(),
    (g) => (g.players[0].commander = [0]),
    (g) => delete (g.players[1] as any).counters,
    (g) => delete (g.players[1] as any).name,
  ];
  for (const change of breaks) assert.match(await errorOf(file(change)), /rovinato/);
});
