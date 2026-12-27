import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, mock, test } from "node:test";
import { Kind, parse } from "graphql";
import pg from "pg";

import { signToken } from "../auth/jwt.js";
import { createPublicApp } from "../public-app.js";
import { typeDefs } from "./typeDefs.js";

// Come in public-app.test.ts: script del database online e ruolo limitato dell'API.
const DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://koollector:koollector@localhost:5432/koollector";
const SCHEMA = `test_${randomUUID().replaceAll("-", "")}`;
const ROLE = `${SCHEMA}_api`;
const admin = new pg.Pool({ connectionString: DB_URL, options: `-c search_path=${SCHEMA}` });
const pool = new pg.Pool({
  connectionString: DB_URL,
  options: `-c search_path=${SCHEMA} -c role=${ROLE}`,
});
const [ANNA, BRUNO, CARLA, DINO] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const logged: string[] = [];
let server: Server;
let base: string;

before(async () => {
  process.env.JWT_SECRET = "test-secret";
  for (const f of ["setup", "002-sync", "003-decks", "004-deck-shares", "005-delete-account", "006-api-tokens", "007-api-tokens-write", "008-change-source", "009-api-protection", "010-api-tokens-decks"]) {
    const sql = readFileSync(new URL(`../../../../scripts/prod-${f}.sql`, import.meta.url), "utf8");
    await admin.query(sql.replaceAll("koollector", SCHEMA));
  }
  for (const id of [ANNA, BRUNO, CARLA, DINO]) {
    await admin.query("INSERT INTO users (id) VALUES ($1)", [id]);
    await admin.query("INSERT INTO collections (id, name, created_by_user_id) VALUES ($1, 'Mia', $1)", [id]);
    await admin.query("INSERT INTO collection_members VALUES ($1, $1, 'owner')", [id]);
  }
  for (const level of ["log", "warn", "error"] as const) {
    mock.method(console, level, (...args: unknown[]) => void logged.push(args.map(String).join(" ")));
  }
  await new Promise<void>((resolve) => {
    server = createPublicApp(pool).listen(0, "127.0.0.1", () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.close();
  await pool.end();
  await admin.query(`DROP SCHEMA ${SCHEMA} CASCADE; DROP ROLE ${ROLE}`);
  await admin.end();
});

async function call(bearer: string, query: string, variables: object = {}) {
  const res = await fetch(`${base}/graphql`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({ query, variables }),
  });
  const { data, errors } = (await res.json()) as any;
  return { status: res.status, data, code: errors?.[0]?.extensions?.code };
}
const session = (user: string) => signToken(user).jwt;

const CREATE = "mutation ($name: String!) { createApiCredential(name: $name) { id secret expiresAt } }";
const LIST = "{ apiCredentials { id name canWrite canReadDecks expiresAt lastUsedAt } }";
const CREATE_WRITER = "mutation ($name: String!) { createApiCredential(name: $name, canWrite: true) { id secret } }";
const PUSH = "mutation ($input: PushEventsInput!) { pushEvents(input: $input) { acks { status reason } } }";
const REVOKE = "mutation ($id: String!) { revokeApiCredential(id: $id) }";
const CARDS = `query ($after: String) { collectionCards(after: $after) { version nextAfter
  cards { cardId oracleId name quantity setCode collectorNumber lang updatedAt } } }`;

const create = async (user: string, name = "Factory") =>
  (await call(session(user), CREATE, { name })).data.createApiCredential as {
    id: string;
    secret: string;
    expiresAt: string;
  };
const add = (user: string, id: string, payload: object | null) =>
  admin.query(
    "INSERT INTO changes (collection_id, entity_type, entity_id, op, payload) VALUES ($1, 'owned_cards', $2, 'UPSERT', $3)",
    [user, id, payload && JSON.stringify({ cardId: id, name: "Carta", ...payload })]
  );
async function readAll(bearer: string) {
  const cards: any[] = [];
  let next: string | null = null;
  do {
    const { data } = await call(bearer, CARDS, { after: next });
    cards.push(...data.collectionCards.cards);
    next = data.collectionCards.nextAfter;
  } while (next);
  return cards;
}

test("una credenziale legge la collezione del suo titolare e solo quella", async () => {
  const [mine, others] = [randomUUID(), randomUUID()];
  await add(ANNA, mine, { quantity: 2, oracleId: others, setCode: "mh3", updatedAt: "2026-01-01" });
  await add(BRUNO, others, { quantity: 1, updatedAt: "2026-01-01" });
  const { secret } = await create(ANNA);
  assert.match(secret, /^kl_[\w-]{43}$/);
  const { status, data } = await call(secret, CARDS);
  assert.equal(status, 200);
  assert.equal(data.collectionCards.nextAfter, null);
  assert.deepEqual(data.collectionCards.cards, [
    { cardId: mine, oracleId: others, name: "Carta", quantity: 2, setCode: "mh3", collectorNumber: null, lang: null, updatedAt: "2026-01-01" },
  ]);
  assert.deepEqual((await readAll(await create(BRUNO).then((c) => c.secret))).map((c) => c.cardId), [others]);
  assert.deepEqual(await readAll(session(ANNA)), data.collectionCards.cards);
});

test("a una credenziale e' vietata ogni altra operazione, anche quelle che verranno", async () => {
  const { id, secret } = await create(ANNA);
  const samples: Record<string, string> = {
    String: '"x"',
    Boolean: "true",
    PullChangesInput: `{ deviceId: "x", sinceCursor: "0", collectionIds: ["${ANNA}"] }`,
    CreateCollectionInput: `{ id: "${randomUUID()}", name: "x" }`,
    PushEventsInput: `{ deviceId: "${randomUUID()}", events: [] }`,
    SaveDeckInput: '{ id: "x", updatedAt: "2026-01-01T00:00:00.000Z" }',
  };
  let tried = 0;
  for (const def of parse(typeDefs).definitions) {
    if (def.kind !== Kind.OBJECT_TYPE_DEFINITION || !["Query", "Mutation"].includes(def.name.value)) continue;
    for (const field of def.fields ?? []) {
      if (["health", "collectionCards"].includes(field.name.value)) continue;
      const args = (field.arguments ?? []).map((a) => {
        const type = a.type.kind === Kind.NON_NULL_TYPE ? a.type.type : a.type;
        return `${a.name.value}: ${samples[(type as any).name.value]}`;
      });
      let type: any = field.type;
      while (type.type) type = type.type;
      const isLeaf = ["String", "Boolean"].includes(type.name.value);
      const query: string = `${def.name.value.toLowerCase()} { ${field.name.value}${args.length ? `(${args})` : ""}${isLeaf ? "" : " { __typename }"} }`;
      assert.equal((await call(secret, query)).code, "FORBIDDEN", query);
      tried++;
    }
  }
  assert.ok(tried >= 15);
  assert.equal((await call(secret, REVOKE, { id })).code, "FORBIDDEN");
  assert.equal((await admin.query("SELECT 1 FROM users WHERE id = $1", [ANNA])).rowCount, 1);
});

test("elenco con ultimo uso; revocata, scaduta o inventata rispondono allo stesso modo", async () => {
  const { id, secret, expiresAt } = await create(CARLA, "  Agente ");
  const days = (Date.parse(expiresAt) - Date.now()) / 86_400_000;
  assert.ok(days > 89 && days < 91);
  const list = async () => (await call(session(CARLA), LIST)).data.apiCredentials;
  assert.deepEqual(await list(), [{ id, name: "Agente", canWrite: false, canReadDecks: false, expiresAt, lastUsedAt: null }]);
  await call(secret, CARDS);
  assert.ok(Date.now() - Date.parse((await list())[0].lastUsedAt) < 5000);

  // Bruno non la vede e non la revoca.
  assert.ok(!(await call(session(BRUNO), LIST)).data.apiCredentials.some((c: any) => c.id === id));
  assert.equal((await call(session(BRUNO), REVOKE, { id })).data.revokeApiCredential, false);
  assert.equal((await call(secret, CARDS)).status, 200);

  assert.equal((await call(session(CARLA), REVOKE, { id })).data.revokeApiCredential, true);
  assert.equal((await call(session(CARLA), REVOKE, { id })).data.revokeApiCredential, true);
  assert.deepEqual(await list(), []);
  const old = await create(CARLA);
  await admin.query("UPDATE api_tokens SET expires_at = now() - interval '1 second' WHERE id = $1", [old.id]);
  for (const bad of [secret, old.secret, `kl_${"a".repeat(43)}`, "kl_"]) {
    const r = await call(bad, CARDS);
    assert.deepEqual([r.status, r.code, r.data], [401, "UNAUTHENTICATED", undefined]);
  }
  assert.deepEqual((await list()).map((c: any) => c.id), [old.id]); // la scaduta resta visibile
});

test("il segreto non resta nel database ne' nei log, e l'impronta non si puo' cambiare", async () => {
  const { id, secret } = await create(ANNA);
  await call(secret, CARDS);
  await call(secret, "{ non esiste }");
  const { rows } = await admin.query("SELECT t::text AS row FROM api_tokens t");
  assert.ok(!rows.some((r) => r.row.includes(secret.slice(3))));
  assert.ok(!logged.some((line) => line.includes(secret.slice(3))));
  for (const sql of [
    `UPDATE api_tokens SET token_hash = 'x' WHERE id = '${id}'`,
    `UPDATE api_tokens SET expires_at = now() WHERE id = '${id}'`,
    `UPDATE api_tokens SET can_write = true WHERE id = '${id}'`,
    `UPDATE api_tokens SET can_read_decks = true WHERE id = '${id}'`,
    `DELETE FROM api_tokens WHERE id = '${id}'`,
  ]) await assert.rejects(pool.query(sql), /permission denied/);
});

test("nome e numero delle credenziali sono limitati", async () => {
  for (const name of ["  ", "x".repeat(61)]) {
    assert.equal((await call(session(DINO), CREATE, { name })).code, "BAD_USER_INPUT");
  }
  for (let i = 0; i < 10; i++) await create(DINO);
  assert.equal((await call(session(DINO), CREATE, { name: "x" })).code, "TOO_MANY_CREDENTIALS");
});

test("vale la stessa modifica che terrebbe l'app, su dati casuali e a pagine", async (t) => {
  const user = DINO;
  const { rows } = await admin.query("SELECT id FROM api_tokens WHERE owner_id = $1 LIMIT 1", [user]);
  await call(session(user), REVOKE, { id: rows[0].id });
  const { secret } = await create(user);
  const ids = Array.from({ length: 1300 }, () => randomUUID());
  const changes = Array.from({ length: 10_000 }, (_, i) => ({
    cardId: ids[i < 1300 ? i : Math.floor(Math.random() * 1300)],
    name: `Carta ${i}`,
    quantity: Math.floor(Math.random() * 4),
    // Poche date diverse: molte modifiche arrivano fuori ordine o alla pari.
    updatedAt: `2026-01-0${1 + Math.floor(Math.random() * 9)}T00:00:00.000Z`,
  }));
  await admin.query(
    `INSERT INTO changes (collection_id, entity_type, entity_id, op, payload)
     SELECT $1, 'owned_cards', (p ->> 'cardId')::uuid, 'UPSERT', p
     FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS x(p, n) ORDER BY n`,
    [user, JSON.stringify(changes)]
  );
  await add(user, randomUUID(), null);
  // `upsertCards` dell'app: sostituisce solo se la data e' strettamente successiva.
  const kept = new Map<string, (typeof changes)[number]>();
  for (const c of changes) {
    const old = kept.get(c.cardId);
    if (!old || old.updatedAt < c.updatedAt) kept.set(c.cardId, c);
  }
  const expected = [...kept.values()].filter((c) => c.quantity > 0);
  const start = performance.now();
  const cards = await readAll(secret);
  t.diagnostic(`${cards.length} carte da ${changes.length} modifiche in ${Math.round(performance.now() - start)} ms`);
  const short = (c: any) => `${c.cardId} ${c.name} ${c.quantity} ${c.updatedAt}`;
  assert.deepEqual(cards.map(short).sort(), expected.map(short).sort());
  assert.ok(cards.every((c) => c.oracleId === c.cardId));

  const version = async () => (await call(secret, CARDS)).data.collectionCards.version;
  const before = await version();
  assert.equal(await version(), before); // leggere non scrive
  await add(user, ids[0], { quantity: 9, updatedAt: "2027" });
  assert.notEqual(await version(), before);
});

const cardEvent = (collectionId: string, over: object = {}, payload: object = {}) => {
  const id = randomUUID();
  const iso = new Date().toISOString();
  return {
    eventId: randomUUID(), collectionId, entityType: "owned_cards", entityId: id, op: "UPSERT", clientTs: iso, actorUserId: "",
    ...over,
    payload: { cardId: id, name: "Carta", quantity: 1, updatedAt: iso, ...payload },
  };
};
const send = (bearer: string, events: object[]) =>
  call(bearer, PUSH, { input: { deviceId: randomUUID(), events } });

test("con il permesso di scrittura cambia solo la collezione del titolare, e il registro dice chi e' stato", async () => {
  const { id, secret } = (await call(session(CARLA), CREATE_WRITER, { name: "Scrive" })).data.createApiCredential;
  assert.equal((await call(session(CARLA), LIST)).data.apiCredentials[0].canWrite, true);
  const ev = cardEvent(CARLA, {}, { quantity: 3, printedName: "Mappa", imageUrl: "https://x/1.jpg" });
  assert.deepEqual((await send(secret, [ev, ev])).data.pushEvents.acks, [
    { status: "ACKED", reason: null },
    { status: "ACKED", reason: "duplicate" },
  ]);
  const { rows } = await admin.query("SELECT device_id, actor_user_id FROM sync_events WHERE event_id = $1", [ev.eventId]);
  assert.deepEqual(rows, [{ device_id: id, actor_user_id: CARLA }]);
  const read = (await call(secret, `{ collectionCards { collectionId cards { cardId quantity printedName imageUrl } } }`)).data.collectionCards;
  assert.equal(read.collectionId, CARLA);
  assert.deepEqual(read.cards.find((c: any) => c.cardId === ev.entityId), {
    cardId: ev.entityId, quantity: 3, printedName: "Mappa", imageUrl: "https://x/1.jpg",
  });

  const changes = async () => (await admin.query("SELECT count(*)::int AS n FROM changes")).rows[0].n;
  const n = await changes();
  assert.equal((await send(secret, [cardEvent(ANNA)])).code, "FORBIDDEN");
  assert.equal((await send(secret, [cardEvent(CARLA), cardEvent(ANNA)])).code, "FORBIDDEN");
  const reader = await create(CARLA);
  assert.equal((await send(reader.secret, [cardEvent(CARLA)])).code, "FORBIDDEN");
  assert.equal((await send(reader.secret, [])).code, "FORBIDDEN");
  assert.equal((await call(secret, CREATE_WRITER, { name: "x" })).code, "FORBIDDEN");
  assert.equal((await call(secret, "mutation { deleteAccount }")).code, "FORBIDDEN");
  // Chi puo' solo leggere la collezione non la cambia nemmeno con una credenziale.
  await admin.query("UPDATE collection_members SET role = 'viewer' WHERE user_id = $1", [CARLA]);
  assert.equal((await send(secret, [cardEvent(CARLA)])).code, "FORBIDDEN");
  await admin.query("UPDATE collection_members SET role = 'owner' WHERE user_id = $1", [CARLA]);
  assert.equal(await changes(), n);
});

test("lo storico dice che cosa e' cambiato, quando e chi e' stato", async () => {
  const user = randomUUID();
  await admin.query("INSERT INTO users (id) VALUES ($1)", [user]);
  await admin.query("INSERT INTO collections (id, name, created_by_user_id) VALUES ($1, 'Mia', $1)", [user]);
  await admin.query("INSERT INTO collection_members VALUES ($1, $1, 'owner')", [user]);
  const history = async (args = "") =>
    (await call(session(user), `{ collectionHistory${args} { nextBefore changes { id oracleId name from to at source accessName } } }`));
  const short = async (args = "") =>
    (await history(args)).data.collectionHistory.changes.map((c: any) => [c.name, c.from, c.to, c.source, c.accessName]);

  const [bolt, opt] = [randomUUID(), randomUUID()];
  const day = (n: number) => `2026-01-0${n}T00:00:00.000Z`;
  const event = (id: string, name: string, quantity: number, n: number) =>
    cardEvent(user, { entityId: id }, { cardId: id, name, quantity, updatedAt: day(n) });
  await add(user, bolt, { name: "Bolt", quantity: 2, updatedAt: day(1) }); // prima di questa versione
  const { id, secret } = (await call(session(user), CREATE_WRITER, { name: "Factory" })).data.createApiCredential;
  await send(session(user), [event(bolt, "Bolt", 5, 4), event(opt, "Opt", 1, 1)]);
  await send(secret, [
    event(bolt, "Bolt", 9, 2), // piu' vecchia: l'app non la tiene
    event(bolt, "Bolt", 8, 4), // alla pari: vale la prima
    event(bolt, "Bolt", 5, 5), // stessa quantita'
    event(bolt, "Bolt", 0, 6),
  ]);
  await call(session(user), REVOKE, { id });
  assert.deepEqual(await short(), [
    ["Bolt", 5, 0, "access", "Factory"],
    ["Opt", 0, 1, "app", null],
    ["Bolt", 2, 5, "app", null],
    ["Bolt", 0, 2, null, null],
  ]);
  assert.deepEqual(await short(`(oracleId: "${opt.toUpperCase()}")`), [["Opt", 0, 1, "app", null]]);
  const { changes: all } = (await history()).data.collectionHistory;
  assert.ok(Math.abs(Date.now() - Date.parse(all[0].at)) < 60_000);
  assert.equal((await short(`(before: "${all[1].id}")`)).length, 2);
  assert.deepEqual((await call(session(ANNA), `{ collectionHistory(oracleId: "${bolt}") { changes { id } } }`)).data.collectionHistory.changes, []);
  for (const args of ['(before: "x")', '(before: "-1")', '(oracleId: "x")']) {
    assert.equal((await history(args)).code, "BAD_USER_INPUT");
  }

  // A pagine: nessuna modifica saltata o ripetuta.
  await send(session(user), Array.from({ length: 230 }, (_, i) => event(randomUUID(), `C${i}`, 1, 1)));
  const seen: string[] = [];
  let next: string | null = null;
  do {
    const page: any = (await history(next ? `(before: "${next}")` : "")).data.collectionHistory;
    seen.push(...page.changes.map((c: any) => c.id));
    next = page.nextBefore;
  } while (next);
  assert.equal(seen.length, 234);
  assert.equal(new Set(seen).size, 234);
});

test("una carta non valida e' rifiutata da sola, con il motivo", async () => {
  const { secret } = (await call(session(CARLA), CREATE_WRITER, { name: "Scrive" })).data.createApiCredential;
  const at = (ms: number) => new Date(Date.now() + ms).toISOString();
  const cases: [string | null, object, object?][] = [
    [null, {}],
    [null, { quantity: 0, oracleId: null, setCode: null }],
    [null, { quantity: 9999, updatedAt: at(4 * 60_000) }],
    ["name non valido", { name: undefined }],
    ["name non valido", { name: "  " }],
    ["name non valido", { name: "x".repeat(301) }],
    ["cardId non valido", { cardId: randomUUID() }],
    ["cardId non valido", { cardId: 7 }],
    ["oracleId non valido", { oracleId: "x" }],
    ["quantity non valida", { quantity: -1 }],
    ["quantity non valida", { quantity: 1.5 }],
    ["quantity non valida", { quantity: "2" }],
    ["quantity non valida", { quantity: 10_000 }],
    ["updatedAt non valido", { updatedAt: "2026-12-27" }],
    ["updatedAt non valido", { updatedAt: "2026-02-31T00:00:00.000Z" }],
    ["updatedAt non valido", { updatedAt: undefined }],
    ["updatedAt nel futuro", { updatedAt: at(6 * 60_000) }],
    ["lang non valido", { lang: 3 }],
    ["imageUrl non valido", { imageUrl: "x".repeat(1001) }],
    ["tipo di evento non ammesso", {}, { op: "DELETE" }],
    ["tipo di evento non ammesso", {}, { entityType: "decks" }],
  ];
  const { acks } = (await send(secret, cases.map(([, p, over]) => cardEvent(CARLA, over, p)))).data.pushEvents;
  assert.deepEqual(acks.map((a: any) => a.reason), cases.map(([reason]) => reason));
  assert.deepEqual(acks.map((a: any) => a.status), cases.map(([reason]) => (reason ? "FAILED" : "ACKED")));
  const bare = { ...cardEvent(CARLA), payload: null };
  assert.equal((await send(secret, [bare])).data.pushEvents.acks[0].reason, "payload non valido");
  // Un telefono con l'orologio avanti continua a sincronizzare.
  const ahead = cardEvent(CARLA, {}, { updatedAt: at(86_400_000) });
  assert.equal((await send(session(CARLA), [ahead])).data.pushEvents.acks[0].status, "ACKED");
});

test("oltre 60 richieste al minuto o 1000 al giorno risponde 429, senza toccare le altre credenziali", async () => {
  const [{ id, secret }, other] = [await create(ANNA), await create(ANNA)];
  const ask = (bearer: string) =>
    fetch(`${base}/graphql`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
      body: JSON.stringify({ query: "{ health }" }),
    });
  const set = (sql: string) => admin.query(`UPDATE api_tokens SET ${sql} WHERE id = $1`, [id]);

  // Un minuto lontano dal cambio: i conteggi si riferiscono all'ultimo uso.
  await set("last_used_at = now(), minute_count = 58, day_count = 58");
  const statuses = await Promise.all(Array.from({ length: 5 }, () => ask(secret).then((r) => r.status)));
  const crossed = (await admin.query("SELECT minute_count AS n FROM api_tokens WHERE id = $1", [id])).rows[0].n < 63;
  if (!crossed) assert.deepEqual(statuses.sort(), [200, 200, 429, 429, 429]);
  assert.equal((await ask(other.secret)).status, 200);

  await set("last_used_at = now() - interval '1 minute', minute_count = 99, day_count = 99");
  assert.equal((await ask(secret)).status, 200);
  await set("last_used_at = now(), minute_count = 0, day_count = 1000");
  const over = await ask(secret);
  assert.equal(over.status, 429);
  const wait = Number(over.headers.get("retry-after"));
  assert.ok(wait > 0 && wait <= 86_400);
  assert.equal(((await over.json()) as any).errors[0].extensions.code, "RATE_LIMITED");
  await set("last_used_at = now() - interval '1 day', day_count = 1000");
  assert.equal((await ask(secret)).status, 200);
});

test("tolto il ruolo o eliminato l'account, la credenziale non apre piu' nulla", async () => {
  const { secret } = await create(BRUNO);
  await admin.query("DELETE FROM collection_members WHERE user_id = $1", [BRUNO]);
  assert.equal((await call(secret, CARDS)).code, "FORBIDDEN");
  assert.equal((await call(session(BRUNO), "mutation { deleteAccount }")).data.deleteAccount, true);
  assert.equal((await call(secret, CARDS)).status, 401);
  assert.equal((await admin.query("SELECT 1 FROM api_tokens WHERE owner_id = $1", [BRUNO])).rowCount, 0);
});

test("il permesso sui mazzi si chiede alla creazione e non apre i mazzi di GraphQL", async () => {
  const user = randomUUID();
  await admin.query("INSERT INTO users (id) VALUES ($1)", [user]);
  // Come le credenziali nate prima di prod-010.
  await admin.query(
    "INSERT INTO api_tokens (owner_id, collection_id, name, token_hash, expires_at) VALUES ($1::uuid, $1::uuid, 'Vecchia', gen_random_uuid()::text, now() + interval '1 day')",
    [user]
  );
  const made = await call(
    session(user),
    'mutation { createApiCredential(name: "Mazzi", canReadDecks: true) { secret } }'
  );
  const secret = made.data.createApiCredential.secret;
  const list = (await call(session(user), LIST)).data.apiCredentials;
  assert.deepEqual(
    Object.fromEntries(list.map((c: any) => [c.name, [c.canWrite, c.canReadDecks]])),
    { Vecchia: [false, false], Mazzi: [false, true] }
  );
  assert.ok((await call(secret, '{ pullDecks(since: "0") { cursor } }')).code);
});
