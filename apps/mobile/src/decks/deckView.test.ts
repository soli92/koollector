import assert from "node:assert/strict";
import { test } from "node:test";

import { fanOf, findIn, groupsOf, listAsText, marksOf, sectionsOf, swapAsText } from "./deckView";
import type { SavedDeck } from "./store";

const carta = { nome: "x" };
const minimal = {
  ci: [],
  lista: [
    { nome: "Capo", quantita: 1, sezione: "Comandante", cardId: "a" },
    { nome: "Island", quantita: 7, sezione: "Terre", cardId: "b" },
    { nome: "Swamp", quantita: 2, sezione: "Terre", cardId: "c" },
  ],
  ix: { Capo: "a", Island: "b" },
  carte: { a: carta, b: carta, c: carta },
} as unknown as SavedDeck;

test("un mazzo senza parti facoltative si mostra lo stesso", () => {
  assert.deepEqual(sectionsOf(minimal).map((s) => s.id), ["pile", "lista", "fonti"]);
  assert.deepEqual(fanOf(minimal), []);
});

test("giudizi e lavori compaiono solo se ci sono", () => {
  const ids = (extra: object) => sectionsOf({ ...minimal, ...extra }).map((s) => s.id);
  const bracket = { valore: "3", nota: "stimato" };
  assert.deepEqual(ids({ bracket, rubrica: [], lavori: [] }), ["pile", "lista", "fonti"]);
  assert.deepEqual(ids({ pro: ["Veloce"] }), ["pile", "giudizi", "lista", "fonti"]);
  const lavori = [{ priorita: "ALTA", titolo: "T", testo: "x" }];
  assert.deepEqual(ids({ lavori }), ["pile", "lavori", "lista", "fonti"]);
});

test("scambi e carte da cercare: titolo al singolare o al plurale, niente se mancano", () => {
  const titles = (extra: object) => sectionsOf({ ...minimal, ...extra }).slice(1, -2).map((s) => s.title);
  const swap = { esce: "A", entra: "B", fiducia: "alta", motivo: "" };
  assert.deepEqual(titles({ scambi: [], pari: ["x"], desideri: [] }), []);
  assert.deepEqual(titles({ scambi: [swap] }), ["Uno scambio proposto"]);
  const desideri = [{ nome: "A", motivo: "", voce: "D1" }];
  assert.deepEqual(titles({ scambi: [swap, swap], desideri }), ["2 scambi proposti", "Carte da cercare"]);
});

test("alternative alla pari in parole", () => {
  assert.equal(swapAsText("−Gallia, the Merrymaker / +Anthropological Mission"), "Anthropological Mission al posto di Gallia, the Merrymaker");
  assert.equal(swapAsText("−Languish / +Killing Wave: gli avversari possono pagare: vita"), "Killing Wave al posto di Languish: gli avversari possono pagare: vita");
  assert.equal(swapAsText("Nessuna."), "Nessuna.");
});

test("voti della rubrica: forti, nella norma, deboli, poi quelli sconosciuti", () => {
  const rubrica = ["Boh", "Debole", "Forte", "Forte"].map((giudizio, i) => ({ codice: "", voce: `${i}`, giudizio, nota: "" }));
  assert.deepEqual(marksOf({ ...minimal, rubrica }).map((m) => [m.name, m.marks.length]), [["Punti forti", 2], ["Punti deboli", 1], ["Boh", 1]]);
  assert.deepEqual(marksOf(minimal), []);
});

test("lista per tipo con i totali, e come testo", () => {
  assert.deepEqual(groupsOf(minimal).map((g) => [g.name, g.count, g.lines.length]), [["Comandante", 1, 1], ["Terre", 9, 2]]);
  assert.equal(listAsText(minimal), "1 Capo\n7 Island\n2 Swamp");
});

test("ricerca per nome, per tipo e per gruppo", () => {
  const deck = { ...minimal, carte: { ...minimal.carte, b: { tipo: "Basic Land — Island" } } } as unknown as SavedDeck;
  const found = (text: string) => findIn(deck, text).flatMap((g) => g.lines.map((l) => l.nome));
  assert.deepEqual(found(" SWA "), ["Swamp"]);
  assert.deepEqual(found("basic"), ["Island"]);
  assert.deepEqual(found("terre"), ["Island", "Swamp"]);
  assert.equal(found("").length, 3);
  assert.deepEqual(found("drago"), []);
});

test("ventaglio: salta le carte senza dati", () => {
  assert.deepEqual(fanOf({ ...minimal, ventaglio: ["Assente", "Island"] }).map((c) => c.name), ["Island"]);
});
