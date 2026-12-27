import assert from "node:assert/strict";
import { test } from "node:test";

import { byDay, describe, type Change } from "./history";

const change = (over: Partial<Change>): Change => ({
  id: "1", cardId: "c", oracleId: "o", name: "Bolt", setName: null, collectorNumber: null,
  lang: null, from: 0, to: 1, at: new Date(2026, 11, 27, 9, 5).toISOString(), source: null, accessName: null,
  ...over,
});

test("dice che cosa e' successo e chi e' stato", () => {
  const what = (from: number, to: number) => describe(change({ from, to })).what;
  assert.equal(what(0, 1), "Aggiunta: 1 copia");
  assert.equal(what(0, 4), "Aggiunta: 4 copie");
  assert.equal(what(3, 0), "Tolta: prima 3 copie");
  assert.equal(what(2, 5), "Da 2 a 5 copie");
  assert.equal(what(2, 1), "Da 2 a 1 copia");
  assert.equal(describe(change({})).when, "09:05");
  assert.equal(describe(change({ source: "app" })).when, "09:05 · dall’app");
  assert.equal(describe(change({ source: "access", accessName: "Factory" })).when, "09:05 · da «Factory»");
});

test("un gruppo per giorno, nell'ora locale", () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 59).toISOString();
  const days = byDay([change({ id: "3", at: at(27, 0) }), change({ id: "2", at: at(26, 23) }), change({ id: "1", at: at(26, 0) })]);
  assert.deepEqual(days.map((d) => [d.title, d.data.map((c) => c.id)]), [
    ["domenica 27 dicembre 2026", ["3"]],
    ["sabato 26 dicembre 2026", ["2", "1"]],
  ]);
  assert.deepEqual(byDay([]), []);
});
