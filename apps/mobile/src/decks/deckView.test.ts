import assert from "node:assert/strict";
import { test } from "node:test";

import { fanOf, groupsOf, listAsText, sectionsOf } from "./deckView";
import type { SavedDeck } from "./store";

const carta = { nome: "x" };
const minimal = {
  lista: [
    { nome: "Capo", quantita: 1, sezione: "Comandante", cardId: "a" },
    { nome: "Island", quantita: 7, sezione: "Terre", cardId: "b" },
    { nome: "Swamp", quantita: 2, sezione: "Terre", cardId: "c" },
  ],
  ix: { Capo: "a", Island: "b" },
  carte: { a: carta, b: carta, c: carta },
} as unknown as SavedDeck;

test("un mazzo senza parti facoltative si mostra lo stesso", () => {
  assert.deepEqual(sectionsOf(minimal).map((s) => s.id), ["lista", "fonti"]);
  assert.deepEqual(fanOf(minimal), []);
});

test("lista per tipo con i totali, e come testo", () => {
  assert.deepEqual(groupsOf(minimal).map((g) => [g.name, g.count, g.lines.length]), [["Comandante", 1, 1], ["Terre", 9, 2]]);
  assert.equal(listAsText(minimal), "1 Capo\n7 Island\n2 Swamp");
});

test("ventaglio: salta le carte senza dati", () => {
  assert.deepEqual(fanOf({ ...minimal, ventaglio: ["Assente", "Island"] }).map((c) => c.name), ["Island"]);
});
