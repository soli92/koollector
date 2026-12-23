import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { buildQuery, searchCards } from "./scryfall";

let reply = new Response();
const fetched = mock.method(globalThis, "fetch", async () => reply);

test("le parole cercate non diventano operatori di Scryfall", () => {
  assert.equal(buildQuery('  now or  never "-x '), '"now" "or" "never" "-x" lang:any game:paper');
});

test("nomi esatti per primi, una riga per carta, anche a due facce", async () => {
  const data = [
    { name: "Arc Lightning", printed_name: "Fulmine ad Arco", oracle_id: "1" },
    { name: "Barbed Lightning", printed_name: "Il Fulmine", oracle_id: "2" },
    { name: "Lightning Bolt", printed_name: "Fulmine", oracle_id: "3" },
    { name: "Lightning Bolt", oracle_id: "3" },
    { name: "A // B", card_faces: [{ oracle_id: "4", printed_name: "X" }, { oracle_id: "4", printed_name: "Y" }] },
    { name: "Senza ID" },
  ];
  reply = Response.json({ data });
  const cards = await searchCards("Fulmine ");
  assert.deepEqual(cards.map((c) => c.cardId), ["3", "1", "2", "4"]);
  assert.equal(cards[3].printedName, "X // Y");
  const headers = new Headers((fetched.mock.calls[0].arguments as any)[1].headers);
  assert.ok(headers.get("user-agent") && headers.get("accept"));
});

test("nessun risultato non e' un errore; un guasto si'", async () => {
  reply = new Response("{}", { status: 404 });
  assert.deepEqual(await searchCards("zzz"), []);
  reply = new Response("{}", { status: 503 });
  await assert.rejects(searchCards("zzz"), /503/);
});
