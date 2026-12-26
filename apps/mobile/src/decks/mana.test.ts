import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { knowsMana, landsToLookUp, manaOf, withLandMana } from "./mana";
import type { SavedDeck } from "./store";

type Row = [quantita: number, sezione: string, costo: string, produce: string];
type Fixture = Record<string, { ci: string[]; terre: number; lista: Row[] }>;

/** Due mazzi veri, senza nomi. I risultati attesi vengono da `mana()` della vetrina della factory. */
const FIXTURE: Fixture = JSON.parse(readFileSync("src/decks/mana.fixture.json", "utf8"));

const deckOf = ({ ci, terre, lista }: Fixture[string]) =>
  ({
    ci,
    terre,
    lista: lista.map(([quantita, sezione], i) => ({ quantita, sezione, cardId: `${i}` })),
    carte: Object.fromEntries(
      lista.map(([, , costo, produce], i) => [i, { costo, produce: [...produce] }])
    ),
  }) as unknown as SavedDeck;

const summary = (deck: SavedDeck) =>
  manaOf(deck).map((s) => `${s.color} ${s.symbols} ${s.lands}`).join(", ");

test("stessi numeri della vetrina per due mazzi", () => {
  assert.equal(
    summary(deckOf(FIXTURE["ashling-the-limitless"])),
    "W 7 14, U 14 15, B 13 17, R 21 19, G 36 24"
  );
  assert.equal(summary(deckOf(FIXTURE["captain-howler-physical-deck"])), "U 43 19, R 45 17");
});

test("senza sapere che cosa producono le terre, o senza colori, la sezione manca", () => {
  const known: Row[] = [[1, "Terre", "", "G"], [1, "Creature", "{G/W}{G}", ""]];
  assert.ok(knowsMana(deckOf({ ci: ["G"], terre: 1, lista: known })));
  assert.ok(!knowsMana(deckOf({ ci: [], terre: 1, lista: known })));
  assert.ok(!knowsMana(deckOf({ ci: ["G"], terre: 1, lista: [[1, "Terre", "", ""], [1, "Artefatti", "{2}", "G"]] })));
  assert.equal(summary(deckOf({ ci: ["W", "G"], terre: 1, lista: known })), "W 1 0, G 2 1");
});

test("nei mazzi composti nell'app il mana delle terre viene dai dettagli delle carte", () => {
  const card = (oracleId: string, costo = "") => ({ oracleId, costo, produce: [] });
  const deck = {
    origine: "app", ci: ["U", "R"], terre: 4,
    lista: [
      { cardId: "1", sezione: "Creature", quantita: 1 }, { cardId: "2", sezione: "Terre", quantita: 2 },
      { cardId: "3", sezione: "Terre", quantita: 1 }, { cardId: "4", sezione: "Terre", quantita: 1 },
    ],
    carte: { 1: card("elfo", "{U/R}{U}"), 2: card("isola"), 3: card("torre"), 4: card("distese") },
  } as unknown as SavedDeck;
  assert.ok(!knowsMana(deck));
  assert.deepEqual(landsToLookUp(deck), ["isola", "torre", "distese"]);
  const some = new Map([["isola", "U"], ["torre", "BGRUW"]]);
  assert.equal(withLandMana(deck, some), deck); // una terra ignota falserebbe il conto
  const full = withLandMana(deck, some.set("distese", ""));
  assert.ok(knowsMana(full));
  assert.equal(summary(full), "U 2 3, R 1 1");
  assert.deepEqual(landsToLookUp({ ...deck, origine: undefined }), []); // i report lo sanno gia'
});
