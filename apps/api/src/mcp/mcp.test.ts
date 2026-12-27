import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, mock, test } from "node:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import pg from "pg";

import { signToken } from "../auth/jwt.js";
import { createCredential, revokeCredential } from "../graphql/credentials.js";
import { createPublicApp } from "../public-app.js";

// Come in credentials.test.ts: script del database online e ruolo limitato dell'API.
const DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://koollector:koollector@localhost:5432/koollector";
const SCHEMA = `test_${randomUUID().replaceAll("-", "")}`;
const ROLE = `${SCHEMA}_api`;
const admin = new pg.Pool({ connectionString: DB_URL, options: `-c search_path=${SCHEMA}` });
const pool = new pg.Pool({
  connectionString: DB_URL,
  options: `-c search_path=${SCHEMA} -c role=${ROLE}`,
});
const logged: string[] = [];
const secrets: string[] = [];
const clients: Client[] = [];
let server: Server;
let base: string;

const [BOLT, BOLT_M10, ELF, ELF_MH3] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const print = (id: string, oracle_id: string, name: string, set: string, printed_name?: string) => ({
  id, oracle_id, name, printed_name, set, set_name: `Set ${set}`, collector_number: "146", lang: "it",
  image_uris: { small: "https://cards.scryfall.io/small/front/x.jpg" },
});
const PRINTS = [
  print(BOLT_M10, BOLT, "Lightning Bolt", "m10", "Fulmine"),
  print(ELF_MH3, ELF, "Llanowar Elves", "mh3", "Elfi di Llanowar"),
];
let scryfallDown = false;

function scryfall(url: URL, init?: RequestInit): Response {
  if (scryfallDown) return new Response("", { status: 503 });
  const path = url.pathname.replace("/cards/", "");
  if (path === "collection") {
    const { identifiers } = JSON.parse(String(init?.body)) as { identifiers: { id?: string; oracle_id?: string }[] };
    const data = identifiers.flatMap((i) => PRINTS.find((p) => p.id === i.id || p.oracle_id === i.oracle_id) ?? []);
    return Response.json({ data });
  }
  const fuzzy = url.searchParams.get("fuzzy")?.toLowerCase();
  const found = PRINTS.find((p) =>
    path === "named"
      ? [p.name, p.printed_name].some((n) => n?.toLowerCase() === fuzzy)
      : path === `${p.set}/${p.collector_number}/${p.lang}`
  );
  return found ? Response.json(found) : new Response("{}", { status: 404 });
}

before(async () => {
  process.env.JWT_SECRET = "test-secret";
  for (const f of ["setup", "002-sync", "003-decks", "004-deck-shares", "005-delete-account", "006-api-tokens", "007-api-tokens-write", "008-change-source", "009-api-protection", "010-api-tokens-decks"]) {
    const sql = readFileSync(new URL(`../../../../scripts/prod-${f}.sql`, import.meta.url), "utf8");
    await admin.query(sql.replaceAll("koollector", SCHEMA));
  }
  for (const level of ["log", "warn", "error"] as const) {
    mock.method(console, level, (...args: unknown[]) => void logged.push(args.map(String).join(" ")));
  }
  const realFetch = globalThis.fetch;
  mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    return url.hostname === "api.scryfall.com" ? scryfall(url, init) : realFetch(input, init);
  });
  await new Promise<void>((resolve) => {
    server = createPublicApp(pool).listen(0, "127.0.0.1", () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
});

after(async () => {
  for (const c of clients) await c.close();
  server.closeAllConnections();
  server.close();
  await pool.end();
  await admin.query(`DROP SCHEMA ${SCHEMA} CASCADE; DROP ROLE ${ROLE}`);
  await admin.end();
});

async function newUser() {
  const id = randomUUID();
  await admin.query("INSERT INTO users (id) VALUES ($1)", [id]);
  await admin.query("INSERT INTO collections (id, name, created_by_user_id) VALUES ($1, 'Mia', $1)", [id]);
  await admin.query("INSERT INTO collection_members VALUES ($1, $1, 'owner')", [id]);
  return id;
}
const add = (user: string, id: string, name: string, quantity: number, more: object = {}) =>
  admin.query(
    "INSERT INTO changes (collection_id, entity_type, entity_id, op, payload) VALUES ($1, 'owned_cards', $2, 'UPSERT', $3)",
    [user, id, JSON.stringify({ cardId: id, oracleId: id, name, quantity, updatedAt: new Date().toISOString(), ...more })]
  );
async function connect(secret: string) {
  const client = new Client({ name: "prova", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base), {
      requestInit: { headers: { authorization: `Bearer ${secret}` } },
    })
  );
  clients.push(client);
  return client;
}
async function agent(user: string, canWrite: boolean, canReadDecks = false) {
  const { id, secret } = await createCredential(pool, user, "Assistente", { canWrite, canReadDecks });
  secrets.push(secret);
  const client = await connect(secret);
  const call = async (name: string, args: object = {}) => {
    const r = await client.callTool({ name, arguments: args as Record<string, unknown> });
    const text = (r.content as { text: string }[])[0].text;
    return { isError: !!r.isError, text, data: r.isError ? null : JSON.parse(text) };
  };
  return { id, secret, client, call };
}
const rows = async (user: string) =>
  Number((await admin.query("SELECT count(*) FROM changes WHERE collection_id = $1", [user])).rows[0].count);

test("senza credenziale, con una sessione dell'app o con una revocata non si entra", async () => {
  const user = await newUser();
  const { id, secret } = await createCredential(pool, user, "X", { canWrite: true });
  secrets.push(secret);
  await revokeCredential(pool, user, id);
  for (const bearer of [null, `kl_${"x".repeat(43)}`, signToken(user).jwt, secret]) {
    const res = await fetch(base, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(bearer && { authorization: `Bearer ${bearer}` }),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    assert.equal(res.status, 401);
    assert.equal(res.headers.get("www-authenticate"), "Bearer");
    assert.ok(!(await res.text()).includes("search_collection"));
  }
});

test("ogni agente vede solo la collezione del suo titolare, anche indicando le carte di un altro", async () => {
  const [anna, bruno] = [await newUser(), await newUser()];
  await add(anna, BOLT_M10, "Lightning Bolt", 2, { oracleId: BOLT, printedName: "Fulmine", setCode: "m10", setName: "Magic 2010", collectorNumber: "146", lang: "it" });
  await add(bruno, ELF, "Llanowar Elves", 7);
  const [a, b] = [await agent(anna, true), await agent(bruno, true)];
  const mine = await a.call("search_collection");
  assert.equal(mine.data.total_cards, 1);
  assert.equal(mine.data.total_copies, 2);
  assert.equal(mine.data.next_offset, null);
  assert.deepEqual(mine.data.cards, [
    { card_id: BOLT_M10, name: "Lightning Bolt", printed_name: "Fulmine", set: "m10", set_name: "Magic 2010", collector_number: "146", lang: "it", quantity: 2 },
  ]);
  assert.deepEqual((await b.call("search_collection")).data.cards.map((c: any) => c.name), ["Llanowar Elves"]);
  assert.deepEqual((await b.call("collection_changes")).data.changes.map((c: any) => c.name), ["Llanowar Elves"]);
  // Per Anna l'elfo di Bruno e' una carta che non ha: si parte da 0, non da 7.
  const preview = await a.call("preview_changes", { changes: [{ card_id: ELF, quantity: 1 }] });
  assert.deepEqual([preview.data.changes[0].from, preview.data.changes[0].to], [0, 1]);
  // Il codice di Anna non vale per Bruno, che scriverebbe comunque solo nella propria collezione.
  const stolen = await b.call("apply_changes", {
    changes: [{ card_id: BOLT_M10, quantity: 9 }],
    confirmation_code: preview.data.confirmation_code,
  });
  assert.ok(stolen.isError);
  assert.deepEqual([await rows(anna), await rows(bruno)], [1, 1]);
});

test("cerca per parole del nome, anche tradotto e senza accenti, e per edizione", async () => {
  const user = await newUser();
  await add(user, BOLT_M10, "Lightning Bolt", 1, { oracleId: BOLT, printedName: "Fulmine", setCode: "m10", setName: "Magic 2010" });
  await add(user, ELF, "Lim-Dûl the Necromancer", 3);
  const { call } = await agent(user, false);
  const names = async (args: object) => (await call("search_collection", args)).data.cards.map((c: any) => c.name);
  assert.deepEqual(await names({ name: "bolt light" }), ["Lightning Bolt"]);
  assert.deepEqual(await names({ name: "fulmine" }), ["Lightning Bolt"]);
  assert.deepEqual(await names({ name: "lim-dul" }), ["Lim-Dûl the Necromancer"]);
  assert.deepEqual(await names({ set: "M10" }), ["Lightning Bolt"]);
  assert.deepEqual(await names({ set: "magic 2010" }), ["Lightning Bolt"]);
  assert.deepEqual(await names({ name: "assente" }), []);
});

test("una collezione grande si legge a pagine, con i totali di tutta", async () => {
  const user = await newUser();
  await admin.query(
    `INSERT INTO changes (collection_id, entity_type, entity_id, op, payload)
     SELECT $1, 'owned_cards', id, 'UPSERT', jsonb_build_object('cardId', id, 'oracleId', id, 'name', 'Carta ' || n, 'quantity', 2, 'updatedAt', '2026-01-01T00:00:00.000Z')
     FROM (SELECT gen_random_uuid() AS id, n FROM generate_series(1, 1205) n) x`,
    [user]
  );
  const { call } = await agent(user, false);
  const seen = new Set<string>();
  let offset: number | null = 0;
  while (offset !== null) {
    const { data }: any = await call("search_collection", { offset });
    assert.deepEqual([data.total_cards, data.total_copies], [1205, 2410]);
    for (const c of data.cards) seen.add(c.card_id);
    offset = data.next_offset;
  }
  assert.equal(seen.size, 1205);
});

test("una credenziale di sola lettura non ha gli strumenti per scrivere", async () => {
  const user = await newUser();
  await add(user, BOLT, "Lightning Bolt", 1);
  const { client } = await agent(user, false);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["collection_changes", "search_collection"]);
  for (const name of ["preview_changes", "apply_changes"]) {
    const args = { changes: [{ card_id: BOLT, quantity: 5 }], confirmation_code: "0".repeat(16) };
    const refused = await client.callTool({ name, arguments: args }).then((r) => !!r.isError, () => true);
    assert.ok(refused, name);
  }
  assert.equal(await rows(user), 1);
});

test("si scrive solo con il codice dell'anteprima, e una volta sola", async () => {
  const user = await newUser();
  await add(user, BOLT, "Lightning Bolt", 1);
  const { call, client } = await agent(user, true);
  const apply = (await client.listTools()).tools.find((t) => t.name === "apply_changes");
  assert.equal(apply?.annotations?.readOnlyHint, false);

  const preview = await call("preview_changes", {
    changes: [
      { card_id: BOLT, quantity: 0 },
      { set: "M10", collector_number: "146", lang: "it", name: "fulmine", quantity: 3 },
      { name: "Elfi di Llanowar", quantity: 2 },
    ],
  });
  assert.deepEqual(
    preview.data.changes.map((c: any) => [c.card_id, c.name, c.set, c.from, c.to]),
    [
      [BOLT, "Lightning Bolt", undefined, 1, 0],
      [BOLT_M10, "Lightning Bolt", "m10", 0, 3],
      [ELF, "Llanowar Elves", undefined, 0, 2],
    ]
  );
  assert.equal(await rows(user), 1, "l'anteprima non scrive");

  const changes = preview.data.changes.map((c: any) => ({ card_id: c.card_id, quantity: c.to }));
  const { confirmation_code } = preview.data;
  const wrong = [
    { changes, confirmation_code: "0".repeat(16) },
    { changes, confirmation_code: "" },
    { changes: changes.slice(1), confirmation_code },
    { changes: [{ ...changes[0], quantity: 4 }, ...changes.slice(1)], confirmation_code },
  ];
  for (const args of wrong) assert.match((await call("apply_changes", args)).text, /^Non applicato/);
  assert.ok((await call("apply_changes", { changes })).isError, "il codice e' obbligatorio");
  assert.equal(await rows(user), 1);

  const done = await call("apply_changes", { changes, confirmation_code });
  assert.equal(done.data.applied.length, 3);
  assert.equal(done.data.problems, undefined);
  const owned = (await call("search_collection")).data.cards;
  assert.deepEqual(owned.map((c: any) => [c.card_id, c.quantity]).sort(), [[BOLT_M10, 3], [ELF, 2]].sort());
  assert.equal(await rows(user), 4);

  // Ripetere la richiesta, per esempio dopo una risposta persa, non cambia nulla.
  assert.deepEqual((await call("apply_changes", { changes, confirmation_code })).data.applied, []);
  assert.equal(await rows(user), 4);
  const { data } = await call("collection_changes", { since_version: "0" });
  assert.deepEqual(data.changes.slice(0, 3).map((c: any) => c.source), ["access", "access", "access"]);
  const stored = (await admin.query("SELECT payload FROM changes WHERE entity_id = $1 AND collection_id = $2", [BOLT_M10, user])).rows[0].payload;
  assert.equal(stored.imageUrl, "https://cards.scryfall.io/small/front/x.jpg");
});

test("se la collezione cambia dopo l'anteprima, il codice non vale piu'", async () => {
  const user = await newUser();
  await add(user, BOLT, "Lightning Bolt", 1);
  const { call } = await agent(user, true);
  const { data } = await call("preview_changes", { changes: [{ card_id: BOLT, quantity: 4 }] });
  await add(user, BOLT, "Lightning Bolt", 2);
  const args = { changes: [{ card_id: BOLT, quantity: 4 }], confirmation_code: data.confirmation_code };
  assert.match((await call("apply_changes", args)).text, /^Non applicato/);
  assert.equal(await rows(user), 2);
});

test("il codice scade", async () => {
  const user = await newUser();
  await add(user, BOLT, "Lightning Bolt", 1);
  const { call } = await agent(user, true);
  const { data } = await call("preview_changes", { changes: [{ card_id: BOLT, quantity: 4 }] });
  const args = { changes: [{ card_id: BOLT, quantity: 4 }], confirmation_code: data.confirmation_code };
  const now = Date.now();
  const clock = mock.method(Date, "now", () => now + 31 * 60_000);
  assert.match((await call("apply_changes", args)).text, /^Non applicato/);
  clock.mock.restore();
  assert.equal((await call("apply_changes", args)).data.applied.length, 1);
});

test("vince sulla modifica precedente anche se il telefono aveva l'orologio avanti", async () => {
  const user = await newUser();
  await add(user, BOLT, "Lightning Bolt", 1, { updatedAt: new Date(Date.now() + 60_000).toISOString() });
  const { call } = await agent(user, true);
  const changes = [{ card_id: BOLT, quantity: 4 }];
  const { data } = await call("preview_changes", { changes });
  const done = await call("apply_changes", { changes, confirmation_code: data.confirmation_code });
  assert.equal(done.data.problems, undefined);
  assert.equal((await call("search_collection")).data.total_copies, 4);
});

test("un dubbio su una carta ferma tutta l'anteprima e dice quale", async () => {
  const user = await newUser();
  await add(user, BOLT, "Lightning Bolt", 1);
  const { call } = await agent(user, true);
  const refused = async (...changes: object[]) => {
    const r = await call("preview_changes", { changes });
    assert.ok(r.isError);
    return r.text;
  };
  assert.match(await refused({ card_id: BOLT, quantity: 2 }, { name: "Inventata", quantity: 1 }), /Inventata: carta non trovata/);
  assert.match(await refused({ card_id: randomUUID(), quantity: 1 }), /carta non trovata/);
  assert.match(await refused({ set: "m10", quantity: 1 }), /m10: indicare/);
  assert.match(await refused({ set: "m10", collector_number: "146", lang: "it", name: "Giant Growth", quantity: 1 }), /e' di «Lightning Bolt»/);
  assert.match(await refused({ card_id: BOLT, quantity: 2 }, { card_id: BOLT, quantity: 3 }), /due volte/);
  for (const quantity of [-1, 1.5, 10_000]) await refused({ card_id: BOLT, quantity });
  scryfallDown = true;
  assert.match(await refused({ name: "Llanowar Elves", quantity: 1 }), /riprovare/);
  scryfallDown = false;
  const same = await call("preview_changes", { changes: [{ card_id: BOLT, quantity: 1 }] });
  assert.equal(same.data.confirmation_code, undefined);
});

test("le modifiche da una versione in poi", async () => {
  const user = await newUser();
  await add(user, BOLT, "Lightning Bolt", 1);
  const { call } = await agent(user, false);
  const { version } = (await call("search_collection")).data;
  assert.deepEqual((await call("collection_changes", { since_version: version })).data, { next_before: null, changes: [] });
  await add(user, BOLT, "Lightning Bolt", 3);
  const { changes } = (await call("collection_changes", { since_version: version })).data;
  assert.deepEqual(changes.map((c: any) => [c.name, c.from, c.to]), [["Lightning Bolt", 1, 3]]);
});

test("un guasto non rivela dettagli e nessun segreto finisce nei log", async () => {
  const user = await newUser();
  const { call } = await agent(user, true);
  await admin.query("ALTER TABLE changes RENAME TO changes_x");
  const r = await call("search_collection");
  await admin.query("ALTER TABLE changes_x RENAME TO changes");
  assert.ok(r.isError);
  assert.equal(r.text, "Errore interno: riprovare tra poco");
  assert.ok(logged.some((l) => l.startsWith("mcp:")));
  for (const s of secrets) assert.ok(!logged.join("\n").includes(s));
});

/** Righe: stampa, copie, carta, tipo. Gli stessi casi di apps/mobile/src/decks/ownership.test.ts. */
type DeckRow = [string, number, string | null, string?];
const saveDeck = (user: string, id: string, cards: DeckRow[] | null, more: object = {}) =>
  admin.query("INSERT INTO decks (owner_id, id, data, updated_at) VALUES ($1, $2, $3, now())", [
    user,
    id,
    cards &&
      JSON.stringify({
        id, nome: `Mazzo ${id}`, commander: { nome: "Capo", cardId: cards[0][0] }, ci: ["U"], tot: 100, intro: "TESTO LUNGO",
        lista: cards.map(([cardId, quantita]) => ({ nome: cardId, quantita, sezione: "Magie", cardId })),
        carte: Object.fromEntries(cards.map(([c, , oracleId, tipo = ""]) => [c, { oracleId, tipo, img: "IMMAGINE" }])),
        ...more,
      }),
  ]);

test("senza il permesso sui mazzi gli strumenti non ci sono", async () => {
  const user = await newUser();
  await saveDeck(user, "m1", [["ring", 1, "ring"]]);
  const { client, call } = await agent(user, true);
  const names = (await client.listTools()).tools.map((t) => t.name);
  assert.ok(!names.includes("list_decks") && !names.includes("get_deck"));
  for (const [tool, args] of [["list_decks", {}], ["get_deck", { deck_id: "m1" }]] as const) {
    const r = await call(tool, args).catch((e: Error) => ({ isError: true, text: e.message }));
    assert.ok(r.isError && !r.text.includes("Mazzo m1"));
  }
});

test("si vedono solo i propri mazzi, non quelli rimossi, di altri o condivisi", async () => {
  const [anna, bruno] = [await newUser(), await newUser()];
  await saveDeck(anna, "m1", [["ring", 1, "ring"]]);
  await saveDeck(anna, "tolto", null);
  await saveDeck(bruno, "b1", [["elf", 1, "elf"]]);
  await admin.query(
    "INSERT INTO deck_shares (owner_id, deck_id, token_hash, expires_at, member_id, accepted_at) VALUES ($1, 'b1', gen_random_uuid()::text, now() + interval '1 day', $2, now())",
    [bruno, anna]
  );
  const { client, call } = await agent(anna, false, true);
  const { decks } = (await call("list_decks")).data;
  assert.equal(decks.length, 1);
  const { updated_at, ...deck } = decks[0];
  assert.ok(updated_at);
  assert.deepEqual(deck, { deck_id: "m1", name: "Mazzo m1", commander: "Capo", color_identity: ["U"], total_cards: 100 });
  for (const deck_id of ["b1", "tolto", "inventato"]) {
    const r = await call("get_deck", { deck_id });
    assert.ok(r.isError);
    assert.match(r.text, /non trovato/);
  }
  assert.ok((await client.listTools()).tools.every((t) => t.annotations?.readOnlyHint));
});

test("le carte mancanti sono quelle dell'app: ogni stampa vale, le terre base non mancano", async () => {
  const user = await newUser();
  await add(user, BOLT_M10, "Lightning Bolt", 2, { oracleId: BOLT });
  await add(user, BOLT, "Lightning Bolt", 4);
  await add(user, ELF, "Llanowar Elves", 2);
  const RING = "6ad8011d-3471-4369-9d68-b264cc027487", ISLAND = "b2c6aa39-2d2a-459c-a555-fb48ba993373";
  await saveDeck(user, "m1", [
    ["bolt-lea", 3, BOLT], ["elf-1", 2, ELF], ["elf-2", 1, ELF], ["ring", 1, RING],
    ["isl", 7, ISLAND, "Basic Land \u2014 Island"], ["boh", 1, null],
  ]);
  await saveDeck(user, "rotto", [["ring", 1, RING]], { lista: "no" });
  const { call } = await agent(user, false, true);
  const all = (await call("get_deck", { deck_id: "m1" })).data;
  assert.deepEqual(
    all.cards.map((c: any) => [c.name, c.quantity, c.owned, c.missing]),
    [["bolt-lea", 3, 6, 0], ["elf-1", 3, 2, 1], ["ring", 1, 0, 1], ["isl", 7, 0, 0], ["boh", 1, null, null]]
  );
  assert.deepEqual([all.total_cards, all.missing_copies, all.unrecognized], [15, 2, ["boh"]]);
  assert.ok(!/TESTO|IMMAGINE/.test(JSON.stringify(all)));
  const missing = (await call("get_deck", { deck_id: "m1", missing_only: true })).data;
  assert.deepEqual(missing.cards.map((c: any) => c.name), ["elf-1", "ring"]);
  // Un mazzo illeggibile non ferma gli altri.
  assert.match((await call("get_deck", { deck_id: "rotto" })).text, /formato/);
  assert.equal((await call("list_decks")).data.decks.length, 2);
});
