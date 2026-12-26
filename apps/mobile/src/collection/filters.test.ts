import assert from "node:assert/strict";
import { test } from "node:test";

import type { OwnedCard } from "./collection";
import type { Details } from "./details";
import { countBy, filterCards, NO_EDITION, NO_FILTERS, type Filters } from "./filters";

const card = (id: string, name: string, extra: Partial<OwnedCard> = {}): OwnedCard => ({
  cardId: `c-${id}`, oracleId: id, name, printedName: null, setCode: null, setName: null,
  collectorNumber: null, lang: null, imageUrl: null, quantity: 1, ...extra,
});
const CARDS = [
  card("1", "Ulamog's Crusher", { setCode: "roe", setName: "Eldrazi", lang: "en" }),
  card("2", "Izzet Signet", { printedName: "Sigillo Izzet", quantity: 3 }),
  card("3", "Séance", { setCode: "dka", setName: "Ascesa", lang: "it" }),
  card("4", "Dryad Arbor", { setCode: "roe", setName: "Eldrazi", lang: "it" }),
  card("5", "Niv-Mizzet, Parun"),
  card("6", "Appena Scansionata"),
];
const DETAILS = new Map<string, Details>(
  [["1", "", "Creature — Eldrazi"], ["2", "", "Artifact"], ["3", "W", "Enchantment"],
    ["4", "G", "Land Creature — Forest Dryad"], ["5", "RU", "Legendary Creature — Dragon"]]
    .map(([oracleId, colors, typeLine]) => [oracleId, { oracleId, colors, typeLine, identity: colors, manaValue: 0, produces: "", faces: [], twoSided: false, imageUrl: null }])
);
const find = (text: string, filters: Partial<Filters> = {}) =>
  filterCards(CARDS, DETAILS, text, { ...NO_FILTERS, ...filters }).map((c) => c.oracleId).join("");

test("testo: accenti, punteggiatura, parole in qualsiasi ordine, nome stampato", () => {
  assert.equal(find(""), "123456");
  assert.equal(find("ulamogs "), "1");
  assert.equal(find("seance"), "3");
  assert.equal(find("parun niv mizzet"), "5");
  assert.equal(find("sigillo"), "2");
  assert.equal(find("???"), "123456");
});

test("filtri: basta una scelta nel gruppo, servono tutti i gruppi", () => {
  assert.equal(find("", { colors: ["W", "G"] }), "34");
  assert.equal(find("", { colors: ["multi"] }), "5");
  assert.equal(find("", { colors: ["none"] }), "12");
  assert.equal(find("", { colors: ["R", "G"] }), "45");
  assert.equal(find("", { colors: ["R", "U", "multi"] }), "5");
  assert.equal(find("", { colors: ["R", "G", "multi"] }), "");
  assert.equal(find("", { colors: ["R", "multi", "none"] }), "125");
  assert.equal(find("", { types: ["Creature"] }), "145");
  assert.equal(find("", { types: ["Land", "Artifact"], langs: ["it"] }), "4");
  assert.equal(find("", { sets: ["roe", NO_EDITION], colors: ["none"] }), "12");
  assert.equal(find("arbor", { langs: ["en"] }), "");
});

test("opzioni con il numero di copie", () => {
  const options = countBy(CARDS, (c) => c.setCode ? { value: c.setCode, label: c.setName! } : null);
  assert.deepEqual(options.map((o) => [o.label, o.count]), [["Ascesa", 1], ["Eldrazi", 2]]);
});
