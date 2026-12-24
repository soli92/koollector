import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { randomUUID } from "node:crypto";
mock.module("expo-crypto", { namedExports: { randomUUID } });
mock.module("expo-sqlite", { namedExports: { openDatabaseAsync: async () => null } });

type Print = { id: string; name: string; oracle_id: string; set: string; collector_number: string; lang: string; set_name: string; printed_name?: string };
const print = (id: string, name: string, set: string, cn: string, lang = "en", printed?: string): Print => ({
  id, name, oracle_id: `o-${name}`, set, collector_number: cn, lang, set_name: set.toUpperCase(), printed_name: printed,
});
const DB = [
  print("bolt-en", "Lightning Bolt", "m10", "146"),
  print("bolt-it", "Lightning Bolt", "m10", "146", "it", "Fulmine"),
  print("vox", "Võx, Child // Other", "fra", "1"),
];
// Risponde come Scryfall: in inglese, nell'ordine richiesto, con l'elenco delle mancanti.
mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
  if (!url.endsWith("/collection")) {
    return Response.json({ data: DB.filter((c) => c.lang === "it" && decodeURIComponent(url).includes("cn:\"146\"")) });
  }
  const data: Print[] = [];
  const not_found: object[] = [];
  for (const id of JSON.parse(String(init.body)).identifiers) {
    const card = DB.find((c) =>
      id.id ? c.id === id.id
      : id.set ? c.set === id.set && c.collector_number === id.collector_number && c.lang === "en"
      : c.name.split(" // ")[0].toLowerCase() === id.name.toLowerCase());
    if (card) data.push(card);
    else not_found.push(id);
  }
  return Response.json({ data, not_found });
});

test("CSV di ManaBox: virgolette, lingua, righe non valide", async () => {
  const { parseCards } = await import("./importFile");
  const csv = '\uFEFFName,Set code,Set name,Collector number,Foil,Quantity,Scryfall ID,Language\r\n' +
    '"Võx, ""Child""",FRA,Reality Fracture,1,normal,2,vox,it\r\nSenza quantita,FRA,,1,normal,,,\r\n';
  const { rows, unknown } = parseCards(csv);
  assert.deepEqual(rows.map((r) => [r.name, r.quantity, r.setCode, r.scryfallId, r.lang]), [['Võx, "Child"', 2, "fra", "vox", "it"]]);
  assert.equal(unknown.length, 1);
});

test("lista di testo: con e senza edizione, commenti", async () => {
  const { parseCards } = await import("./importFile");
  const { rows, unknown } = parseCards("# commento\n2 Lightning Bolt (M10) 146\n1x 70,000 Light-Years from Home\n1 Erase (Not the Urza's Legacy One)\nciao\n");
  assert.deepEqual(rows.map((r) => [r.quantity, r.name, r.setCode, r.collectorNumber]), [
    [2, "Lightning Bolt", "m10", "146"],
    [1, "70,000 Light-Years from Home", undefined, undefined],
    [1, "Erase (Not the Urza's Legacy One)", undefined, undefined],
  ]);
  assert.deepEqual(unknown, ["ciao"]);
});

test("ricerca: lingua giusta, edizioni dubbie, carte sconosciute", async () => {
  const { parseCards, resolveCards } = await import("./importFile");
  const csv = `Name,Quantity,Set code,Collector number,Language,Scryfall ID,Printed name
Lightning Bolt,2,M10,146,Italian,,
Lightning Bolt,1,M10,146,it,bolt-it,
Lightning Bolt,1,M10,999,en,,
"Vox, Child",1,FRA,1,it,,
Lightning Bolt,1,FRA,1,en,,
"Võx, Child // Other",1,,,,,Nome italiano
Carta Inventata,1,,,,,`;
  const result = await resolveCards(parseCards(csv), () => {});
  assert.deepEqual(result.cards.map((c) => [c.cardId, c.lang, c.quantity, c.printedName]), [
    ["bolt-it", "it", 3, "Fulmine"],
    ["o-Lightning Bolt", null, 2, null],
    ["o-Võx, Child // Other", null, 2, "Nome italiano"],
  ]);
  assert.deepEqual(result.doubtful, ["1 Lightning Bolt", "1 Vox, Child", "1 Lightning Bolt"]);
  assert.deepEqual(result.unknown, ["1 Carta Inventata"]);
});
