import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { knowsMana, manaOf } from "./mana";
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
