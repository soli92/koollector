import assert from "node:assert/strict";
import { test } from "node:test";

import { compareDecks, parsePackage, unknownCards } from "./importPackage";

const card = (nome: string, oracleId: string | null) => ({
  nome, oracleId, tipo: "Instant", costo: "{R}", mv: 1, colori: ["R"], produce: [], gc: false,
  img: "https://cards.scryfall.io/small/front/a/b/ab.jpg", dueLati: false,
});
const deck = (over = {}) => ({
  id: "uno", nome: "Uno", data: "2026-12-22", commander: { nome: "Capo", cardId: "capo" }, ci: ["R"],
  tinta: { h: 1, k: 2, s: 0.1 }, tot: 3, terre: 0, creature: 1, media: 1.5,
  lista: [
    { nome: "Capo", quantita: 1, sezione: "Comandante", cardId: "capo" },
    { nome: "Ignota", quantita: 2, sezione: "Istantanei", cardId: "ignota" },
  ],
  ix: { Capo: "capo", Citata: "citata", Assente: "assente" },
  ...over,
});
const carte = { capo: card("Capo", "o-capo"), ignota: card("Ignota", null), citata: card("Citata", "c"), altra: card("Altra", "a") };
const pack = (over = {}) => JSON.stringify({ formatVersion: 1, decks: [deck()], carte, ...over });
const decksOf = (text: string) => {
  const p = parsePackage(text);
  assert.ok(p.ok, p.ok ? "" : p.error);
  return p.decks;
};
const errorOf = (text: string) => {
  const p = parsePackage(text);
  assert.ok(!p.ok);
  return p.error;
};

test("ogni mazzo porta con se' solo le carte che nomina", () => {
  const [d] = decksOf("\uFEFF" + pack({ campoNuovo: 1 }));
  assert.deepEqual(Object.keys(d.carte).sort(), ["capo", "citata", "ignota"]);
  assert.deepEqual(unknownCards([d]), ["Ignota"]);
});

test("un file sbagliato e' rifiutato intero, con il motivo", () => {
  assert.match(errorOf("Name,Quantity\nLightning Bolt,1"), /non è un pacchetto/);
  assert.match(errorOf("[]"), /non è un pacchetto/);
  assert.match(errorOf(pack({ formatVersion: 2 })), /Aggiorna l’app/);
  assert.match(errorOf(pack({ decks: [] })), /nessun mazzo/);
  assert.match(errorOf(pack({ carte: {} })), /«Uno» sono incompleti/);
  assert.match(errorOf(pack({ decks: [deck(), deck()] })), /due volte/);
  assert.match(errorOf(pack({ decks: [deck({ id: "ok" }), deck({ tot: 100 })] })), /dichiara 100 carte, ma la lista ne ha 3/);
  for (const over of [{ lista: [] }, { tinta: null }, { pro: "testo" }, { rubrica: [["D1"]] }, { nome: "" }]) {
    errorOf(pack({ decks: [deck(over)] }));
  }
});

test("le parti facoltative possono mancare o essere vuote", () => {
  decksOf(pack({ decks: [deck({ pro: [], scambi: [], intro: "", bracket: null })] }));
});

test("riepilogo: nuovi, aggiornati, identici e piu' vecchi di quello salvato", () => {
  const [d] = decksOf(pack());
  const [other] = decksOf(pack({ decks: [deck({ data: "2026-11-01" })] }));
  assert.deepEqual(compareDecks([null], [d]).map((c) => [c.status, c.isOlder]), [["new", false]]);
  assert.equal(compareDecks([JSON.parse(JSON.stringify(d))], [d])[0].status, "same");
  assert.deepEqual(compareDecks([other], [d]).map((c) => [c.status, c.isOlder]), [["updated", false]]);
  assert.deepEqual(compareDecks([d], [other]).map((c) => [c.status, c.isOlder]), [["updated", true]]);
});
