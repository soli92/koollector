import assert from "node:assert/strict";
import { before, mock, test } from "node:test";

import type { Card } from "../collection/collection";

mock.module("expo-crypto", { namedExports: { randomUUID: () => "" } });
mock.module("expo-sqlite", { namedExports: {} });

let watch: typeof import("./watch");
let session: typeof import("./session");
before(async () => {
  watch = await import("./watch");
  session = await import("./session");
});

const TAIL = ["TRK • IT Chuck Lukacs", "™ & © 2026 Wizards of the Coast"];
const CARDS: Record<string, string[]> = {
  mugato: ["Mugato 3", "Creatura — Bestia", "Travolgere", "Una belva del pianeta Neural", "U 0208", ...TAIL],
  infermeria: ["Infermeria", "Artefatto", "Guadagni due punti vita", "C 0268", ...TAIL],
  isola: ["Island", "Basic Land — Island", ...TAIL],
  palude: ["Swamp", "Basic Land — Swamp", ...TAIL],
  muro: ["Wall", "Creatura — Muro", "Difensore", ...TAIL],
  presagi: ["Wall of Omens", "Creatura — Muro", "Difensore, pesca una carta", ...TAIL],
  scrivania: ["Bolletta della luce", "Totale da pagare entro il mese"],
  vuoto: [],
  mosso: ["Mvg", "xx creat", "tfav"],
};
const NAMES: Record<string, string> = { mugato: "Mugato", infermeria: "Infermeria", isola: "Island", palude: "Swamp", muro: "Wall", presagi: "Wall of Omens" };
const lines = (id: string) => CARDS[id].map((text, top) => ({ text, top }));
const cardOf = (id: string): Card => ({
  cardId: `p-${id}`, oracleId: `o-${id}`, name: NAMES[id], printedName: null, setCode: "trk", setName: "T", collectorNumber: "1", lang: "it", imageUrl: null,
});

/** Fa scorrere le letture e restituisce le carte contate e quante volte si e' chiesto a Scryfall. */
function pass(readings: string[], sure = true) {
  let state = watch.START;
  let asked = 0;
  let gaveUp = 0;
  const found: string[] = [];
  for (const id of readings) {
    const seen = watch.look(state, lines(id));
    state = seen.watch;
    if (!seen.ask) continue;
    asked++;
    const result = watch.answer(state, lines(id), NAMES[id] ? { card: cardOf(id), sure } : null);
    state = result.watch;
    if (result.gaveUp) gaveUp++;
    if (result.found) found.push(id);
  }
  return { found: found.join(" "), asked, gaveUp };
}
const times = (id: string, n: number) => Array<string>(n).fill(id);

test("una carta ferma conta una volta, con una sola ricerca", () => {
  assert.deepEqual(pass(times("mugato", 30)), { found: "mugato", asked: 1, gaveUp: 0 });
  // Due letture sbagliate nel mezzo non la fanno contare di nuovo.
  assert.equal(pass([...times("mugato", 3), "mosso", "vuoto", ...times("mugato", 5)]).found, "mugato");
});

test("le carte si susseguono anche senza spazi vuoti", () => {
  const { found, asked } = pass(["mugato", "infermeria", "isola", "palude"].flatMap((id) => times(id, 3)));
  assert.equal(found, "mugato infermeria isola palude");
  assert.equal(asked, 4);
  assert.equal(pass([...times("muro", 3), ...times("presagi", 3)]).found, "muro presagi");
});

test("due copie di seguito contano due, se la prima sparisce", () => {
  assert.equal(pass([...times("mugato", 3), ...times("vuoto", 3), ...times("mugato", 3)]).found, "mugato mugato");
});

test("una lettura sola non basta; un nome dubbio si cerca due volte", () => {
  assert.equal(pass(["mugato", "infermeria", "mugato", "infermeria"]).asked, 0);
  assert.deepEqual(pass(times("mugato", 6), false), { found: "mugato", asked: 2, gaveUp: 0 });
});

test("cio' che non e' una carta si cerca tre volte, poi basta", () => {
  assert.deepEqual(pass(times("scrivania", 20)), { found: "", asked: 3, gaveUp: 1 });
  assert.equal(pass([...times("scrivania", 9), ...times("mugato", 2)]).found, "mugato");
});

test("elenco: somma, annulla, corregge", () => {
  const { addScan, changeScan, copiesIn, settleScan, toCards } = session;
  const sure = (id: string) => ({ card: cardOf(id), sure: true });
  let items = addScan(addScan(addScan([], sure("mugato")), sure("isola")), sure("mugato"));
  assert.deepEqual(items.map((i) => [i.card.name, i.quantity]), [["Mugato", 2], ["Island", 1]]);
  items = addScan(items, { card: cardOf("palude"), sure: false });
  assert.equal(copiesIn(items), 4);
  // Era un'altra Mugato: si unisce alle altre, senza perdere copie.
  const settled = settleScan(items, items[0], cardOf("mugato"));
  assert.deepEqual(toCards(settled).map((c) => [c.name, c.quantity]), [["Mugato", 3], ["Island", 1]]);
  assert.deepEqual(settleScan(items, items[0], items[0].card).map((i) => i.sure), [true, true, true]);
  assert.equal(changeScan(items, items[0], -1).length, 2);
});
