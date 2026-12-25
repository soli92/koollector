import assert from "node:assert/strict";
import { test } from "node:test";

import { piecesOf } from "./richText";
import type { SavedDeck } from "./store";

const card = { oracleId: "o" };
const deck = {
  ix: { "Sol Ring": "a", "Sol Ring Deluxe": "b", Vulcan: "c", Island: "d", Fury: "e", Assente: "z", Ignota: "f" },
  carte: { a: card, b: card, c: card, d: card, e: card, f: { oracleId: null } },
} as unknown as SavedDeck;
/** «[nome]» per le carte, «{X}» per i simboli. */
const read = (text: string) =>
  piecesOf(text, deck)
    .map((p) => (p.kind === "card" ? `[${p.text}:${p.cardId}]` : p.kind === "symbol" ? `{${p.text}}` : p.text))
    .join("");

test("simboli e nomi di carta nei testi dei report", () => {
  assert.equal(read("Howler ha solo egida {2} più 2 vite"), "Howler ha solo egida {2} più 2 vite");
  assert.deepEqual(piecesOf("{2}{R/G}", deck).map((p) => `${p.kind} ${p.text}`), ["symbol 2", "symbol R/G"]);
  assert.equal(read("Le sei copie di Sol Ring, e Sol Ring Deluxe."), "Le sei copie di [Sol Ring:a], e [Sol Ring Deluxe:b].");
});

test("nomi dentro altre parole, corti, di terre base o senza dati restano testo", () => {
  const same = "Vulcani e Vulcanà, Fury, Island, Assente, Ignota";
  assert.equal(read(same), same);
  assert.deepEqual(piecesOf("Niente da sostituire.", deck), [{ kind: "text", text: "Niente da sostituire." }]);
  assert.deepEqual(piecesOf("", deck), []);
});
