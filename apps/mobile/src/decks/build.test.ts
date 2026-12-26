import assert from "node:assert/strict";
import { before, mock, test } from "node:test";

import type { OwnedCard } from "../collection/collection";
import type { Details } from "../collection/details";

mock.module("react-native", { namedExports: { Platform: { OS: "android" } } });
mock.module("expo-sqlite", { namedExports: {} });
mock.module("expo-crypto", { namedExports: { randomUUID: () => "id" } });

let build: typeof import("./build");
let isSavedDeck: typeof import("./importPackage").isSavedDeck;
before(async () => {
  build = await import("./build");
  ({ isSavedDeck } = await import("./importPackage"));
});

const TODAY = "2026-12-24";
const known = new Map<string, Details>();
const owned: OwnedCard[] = [];
function own(name: string, typeLine: string, identity: string, manaValue: number, quantity = 1, text = "") {
  const face = { name, manaCost: `{${manaValue}}`, typeLine, text, stats: "" };
  known.set(name, { oracleId: name, colors: identity, identity, manaValue, typeLine, produces: "", faces: [face], twoSided: false, imageUrl: "img" });
  owned.push({
    cardId: `${name}-1`, oracleId: name, name, printedName: null, setCode: "s", setName: "S", collectorNumber: "1", lang: "it", imageUrl: null, quantity,
  });
}
own("Jace", "Legendary Creature — Human", "WU", 3);
own("Orso", "Creature — Bear", "", 2, 3);
own("Golem", "Artifact Creature — Golem", "", 5);
own("Lampo", "Instant", "U", 1);
own("Isola viva", "Land Creature — Island", "U", 0);
own("Ratti", "Creature — Rat", "", 3, 9, "A deck can have any number of cards named Ratti.");
own("Nani", "Creature — Dwarf", "", 3, 9, "A deck can have up to seven cards named Nani.");
own("Teferi", "Legendary Planeswalker — Teferi", "U", 4, 1, "Teferi can be your commander.");
own("Copter", "Legendary Artifact — Vehicle", "", 2);
own("Urza", "Legendary Planeswalker — Urza", "U", 4);
own("Plains", "Basic Land — Plains", "W", 0, 20);

const entry = (name: string) => build.entriesOf(owned, known).find((e) => e.card.nome === name)!;

test("chi puo' fare da comandante e quante copie si possono mettere", () => {
  const entries = build.entriesOf(owned, known);
  assert.deepEqual(entries.filter((e) => e.canLead).map((e) => e.card.nome), ["Jace", "Teferi", "Copter"]);
  assert.deepEqual(["Orso", "Ratti", "Nani"].map((n) => entry(n).max), [1, 9, 7]);
  assert.equal(entries.some((e) => e.card.nome === "Plains"), false); // ha la sua scheda
});

test("le edizioni della stessa carta contano insieme; senza dettagli la carta aspetta", () => {
  const second = { ...owned[5], cardId: "Ratti-2", quantity: 4 };
  const unknown = { ...owned[1], oracleId: "?", cardId: "?" };
  const [rats, ...rest] = build.entriesOf([owned[5], second, unknown], known);
  assert.deepEqual([rats.max, rest.length], [13, 0]);
  const stale = new Map([["Orso", { ...known.get("Orso")!, identity: null }]]);
  assert.deepEqual(build.entriesOf([owned[1]], stale), []); // riga della versione 1.4.0
});

test("un mazzo nuovo e' valido per l'app, l'archivio e la sincronizzazione", () => {
  let deck = build.newDeck("app-1", entry("Jace"), TODAY);
  assert.deepEqual([deck.tot, deck.ci, deck.origine], [1, ["W", "U"], "app"]);
  assert.ok(isSavedDeck(JSON.parse(JSON.stringify(deck))));
  for (const [name, n] of [["Lampo", 1], ["Isola viva", 1], ["Golem", 1], ["Ratti", 3]] as const) {
    deck = build.withCopies(deck, entry(name), n, "2026-12-25");
  }
  assert.ok(isSavedDeck(JSON.parse(JSON.stringify(deck))));
  assert.deepEqual(deck.lista.map((l) => [l.nome, l.quantita, l.sezione]), [
    ["Jace", 1, "Comandante"], ["Golem", 1, "Creature"], ["Ratti", 3, "Creature"], ["Lampo", 1, "Istantanei"], ["Isola viva", 1, "Terre"],
  ]);
  // Media senza terre: (3 + 5 + 3*3 + 1) / 6.
  assert.deepEqual([deck.tot, deck.terre, deck.creature, deck.media, deck.data], [7, 1, 6, 3, "2026-12-25"]);
  assert.deepEqual(deck.ventaglio, ["Golem", "Ratti", "Lampo"]);
});

test("togliere una carta non lascia tracce; il comandante resta", () => {
  const start = build.newDeck("app-1", entry("Jace"), TODAY);
  const added = build.withCopies(start, entry("Orso"), 1, TODAY);
  assert.deepEqual([...build.copiesIn(added)], [["Jace", 1], ["Orso", 1]]);
  // La stessa carta in un'altra stampa e' sempre la stessa riga.
  const other = build.withCopies(added, { ...entry("Orso"), cardId: "altra" }, 1, TODAY);
  assert.equal(other.tot, 2);
  assert.deepEqual(build.withCopies(other, entry("Orso"), 0, TODAY), start);
  assert.equal(build.withCopies(start, entry("Jace"), 0, TODAY), start);
});

test("comandante incolore; terre base ammesse anche se non possedute", () => {
  const deck = build.newDeck("app-2", entry("Copter"), TODAY);
  assert.deepEqual([deck.ci, deck.tinta.s], [[], 0]);
  assert.ok(isSavedDeck(deck));
  const id = build.BASIC_LANDS[1].oracleId;
  const [island] = build.basicEntries(new Map([[id, { ...known.get("Plains")!, oracleId: id, typeLine: "Basic Land — Island", identity: "U" }]]));
  assert.deepEqual([island.card.nome, island.identity, island.max], ["Island", "U", 100]);
  assert.equal(build.withCopies(deck, island, 30, TODAY).terre, 30);
});
