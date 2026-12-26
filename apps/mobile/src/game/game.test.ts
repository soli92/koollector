import assert from "node:assert/strict";
import { test } from "node:test";

import {
  changeCommander, changeCounter, changeLife, defeat, finish, MAX_PLAYERS, MIN_PLAYERS, newGame, tableRows, tally,
  toggleTitle,
} from "./game";

const seat = (name: string, deckId: string | null = null, deckName = "") => ({ name, deckId, deckName });
const start = (n = 4) => newGame("g", "table", 40, Array.from({ length: n }, (_, i) => seat(`G${i}`)));

test("i danni da comandante tolgono punti vita, e correggerli li restituisce", () => {
  let game = changeCommander(start(), 0, 2, 7);
  assert.equal(game.players[0].life, 33);
  assert.deepEqual(game.players[0].commander, [0, 0, 7, 0]);
  game = changeCommander(game, 0, 2, -10); // non si scende sotto zero
  assert.equal(game.players[0].life, 40);
  assert.equal(changeCommander(game, 0, 2, -1), game); // nulla da annullare
});

test("si perde a 0 punti vita, a 21 danni dello stesso comandante, a 10 veleno", () => {
  const game = start();
  assert.equal(defeat(game.players[0]), null);
  assert.equal(defeat(changeLife(game, 0, -40).players[0]), "life");
  const spread = changeCommander(changeCommander(game, 0, 1, 11), 0, 2, 11);
  assert.equal(defeat(spread.players[0]), null); // 22 in tutto, ma di due comandanti
  assert.equal(defeat(changeCommander(spread, 0, 1, 10).players[0]), "commander");
  assert.equal(defeat(changeCounter(game, 0, "poison", 9).players[0]), null);
  assert.equal(defeat(changeCounter(game, 0, "poison", 10).players[0]), "poison");
});

test("un segno appartiene a un solo giocatore", () => {
  const game = toggleTitle(toggleTitle(start(), 1, "monarch"), 3, "monarch");
  assert.equal(game.monarch, 3);
  assert.equal(toggleTitle(game, 3, "monarch").monarch, null);
  assert.equal(game.initiative, null);
});

test("al tavolo ogni giocatore ha un solo posto, e chi usa l'app e' in fondo", () => {
  for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++)
    for (const wide of [false, true]) {
      const seats = tableRows(n, wide).flat();
      assert.deepEqual(seats.map((s) => s.player).sort(), Array.from({ length: n }, (_, i) => i));
      assert.equal(seats.at(-1)!.player, 0);
    }
  const upright = tableRows(5, true, true);
  assert.deepEqual(upright.map((r) => r.map((s) => s.player)), [[0, 1, 2], [3, 4]]);
  assert.ok(upright.flat().every((s) => s.turn === 0));
  assert.deepEqual(tableRows(3, false).map((r) => r.map((s) => s.turn)), [[90, -90], [0]]);
});

test("il riepilogo conta le proprie partite, in tutto e per mazzo", () => {
  const played = (id: string, name: string, winner: number | null) =>
    finish(newGame(id, "solo", 40, [seat("Io", "m1", name), seat("Altro")]), winner);
  const other = finish(newGame("d", "solo", 40, [seat("Io"), seat("Altro")]), 0);
  const { total, decks } = tally([played("a", "Nome nuovo", 0), played("b", "Nome vecchio", 1), other]);
  assert.deepEqual([total.played, total.won], [3, 2]);
  assert.deepEqual(decks, [{ name: "Nome nuovo", played: 2, won: 1 }]);
});
