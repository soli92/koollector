import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { backOf, buildQuery, editionLabel, editionsUrl, imageAt, listEditions, searchCards } from "./scryfall";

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
  assert.deepEqual(cards.map((c) => c.oracleId), ["3", "1", "2", "4"]);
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

test("edizioni: pagina successiva, immagini mancanti, etichetta", async () => {
  const small = "https://cards.scryfall.io/small/front/a/b/x.jpg?1";
  const base = { name: "Lightning Bolt", oracle_id: "o", set: "m10", set_name: "Magic 2010", collector_number: "146", lang: "it" };
  const data = [
    { ...base, id: "1", image_uris: { small }, image_status: "highres_scan" },
    { ...base, id: "2", image_uris: { small }, image_status: "placeholder" },
    { ...base, id: "3", card_faces: [{ image_uris: { small } }], image_status: "lowres" },
  ];
  reply = Response.json({ data, next_page: "https://api.scryfall.com/p2" });
  const { editions, nextUrl } = await listEditions(editionsUrl("o", "it"));
  assert.deepEqual(editions.map((c) => [c.cardId, c.imageUrl]), [["1", small], ["2", null], ["3", small]]);
  assert.equal(nextUrl, "https://api.scryfall.com/p2");
  assert.equal(editionLabel(editions[0]), "Magic 2010 · n. 146 · Italiano");
  assert.equal(imageAt(small, "normal"), "https://cards.scryfall.io/normal/front/a/b/x.jpg?1");
  assert.equal(imageAt("https://altro.example/small/x.jpg", "small"), null);
});

test("il retro e' la stessa stampa dall'altro lato", () => {
  const front = "https://cards.scryfall.io/small/front/6/9/6904.jpg?1";
  assert.equal(imageAt(backOf(front), "normal"), "https://cards.scryfall.io/normal/back/6/9/6904.jpg?1");
  assert.equal(backOf(null), null);
});

test("una richiesta appesa fallisce da sola, e si puo' annullare prima", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(globalThis, "fetch", (_: string, { signal }: RequestInit) =>
    new Promise((_, reject) => {
      const stop = () => reject(new Error("interrotta"));
      if (signal!.aborted) stop();
      signal!.addEventListener("abort", stop);
    })
  );
  const { findByName } = await import("./scryfall");
  const hanging = assert.rejects(findByName("Opt"), /interrotta/);
  t.mock.timers.tick(15_000);
  await hanging;

  const controller = new AbortController();
  const cancelled = assert.rejects(findByName("Opt", controller.signal), /interrotta/);
  controller.abort();
  await cancelled;
});
