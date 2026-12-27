import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, mock, test } from "node:test";
import pg from "pg";

import { signToken } from "../auth/jwt.js";
import { createPublicApp } from "../public-app.js";
import { createCredential, revokeCredential } from "./credentials.js";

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
let server: Server;
let base: string;

before(async () => {
  process.env.JWT_SECRET = "test-secret";
  for (const f of ["setup", "002-sync", "003-decks", "004-deck-shares", "005-delete-account", "006-api-tokens", "007-api-tokens-write", "008-change-source", "009-api-protection", "010-api-tokens-decks"]) {
    const sql = readFileSync(new URL(`../../../../scripts/prod-${f}.sql`, import.meta.url), "utf8");
    await admin.query(sql.replaceAll("koollector", SCHEMA));
  }
  for (const level of ["log", "warn", "error"] as const) mock.method(console, level, () => {});
  await new Promise<void>((resolve) => {
    server = createPublicApp(pool).listen(0, "127.0.0.1", () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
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
async function post(path: string, bearer: string, body: object) {
  const res = await fetch(base + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${bearer}`,
    },
    body: JSON.stringify(body),
  });
  // MCP risponde con un solo evento; una richiesta troppo grande con una pagina.
  const text = (await res.text()).replace(/^event: message\ndata: /, "");
  const json: any = text.startsWith("{") ? JSON.parse(text) : null;
  return { status: res.status, retryAfter: res.headers.get("retry-after"), json };
}
const gql = (bearer: string, query: string) => post("/graphql", bearer, { query });
const tool = (bearer: string, name: string, args: object = {}) =>
  post("/mcp", bearer, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
const CARDS = "{ collectionCards { version } }";
const LIST = "{ apiCredentials { name limitedAt refusedAt } }";

async function log(tokenId: string) {
  const { rows } = await admin.query(
    "SELECT operation, outcome, sum(count)::int AS n FROM api_access_log WHERE token_id = $1 GROUP BY 1, 2",
    [tokenId]
  );
  return Object.fromEntries(rows.map((r) => [`${r.operation} ${r.outcome}`, r.n]));
}

test("il registro dice chi, che cosa e con quale esito, per API e agenti", async () => {
  const user = await newUser();
  const { id, secret } = await createCredential(pool, user, "Agente", { canWrite: true });
  await gql(secret, CARDS);
  await gql(secret, `query NomeScelto { a: collectionCards { version } health }`);
  await gql(secret, CARDS);
  await gql(secret, "{ pullDecks(since: \"0\") { cursor } }");
  await gql(secret, "{ apiCredentials { id } }");
  await gql(secret, "{ inventata }");
  await tool(secret, "search_collection");
  await tool(secret, "preview_changes", { changes: [{ quantity: 1 }] });
  assert.deepEqual(await log(id), {
    "collectionCards ok": 2,
    "collectionCards,health ok": 1,
    "apiCredentials refused": 1,
    "mcp:search_collection ok": 1,
    "mcp:preview_changes refused": 1,
    // Rifiutate prima di sapere che operazione siano.
    "invalid refused": 2,
  });
  const kept = JSON.stringify((await admin.query("SELECT * FROM api_access_log")).rows);
  assert.ok(!kept.includes(secret) && !kept.includes("NomeScelto"));
});

test("un codice revocato o scaduto resta riconoscibile; uno inventato non lascia traccia", async () => {
  const user = await newUser();
  const [gone, old] = [await createCredential(pool, user, "A"), await createCredential(pool, user, "B")];
  await revokeCredential(pool, user, gone.id);
  await admin.query("UPDATE api_tokens SET expires_at = now() WHERE id = $1", [old.id]);
  const count = async () => (await admin.query("SELECT count(*) FROM api_access_log")).rows[0].count;
  assert.equal((await gql(gone.secret, CARDS)).status, 401);
  assert.equal((await tool(old.secret, "search_collection")).status, 401);
  assert.deepEqual(await log(gone.id), { "access revoked": 1 });
  assert.deepEqual(await log(old.id), { "access expired": 1 });
  const before = await count();
  assert.equal((await gql(`kl_${"x".repeat(43)}`, CARDS)).status, 401);
  assert.equal(await count(), before);
});

test("l'interruttore ferma ogni credenziale, non l'app, e si puo' riaccendere", async () => {
  const user = await newUser();
  const { id, secret } = await createCredential(pool, user, "Agente", { canWrite: true });
  await assert.rejects(pool.query("UPDATE api_settings SET credentials_suspended = true"), /permission denied/);
  await admin.query("UPDATE api_settings SET credentials_suspended = true");
  for (const r of [await gql(secret, CARDS), await tool(secret, "search_collection")]) {
    assert.equal(r.status, 503);
    assert.equal(r.retryAfter, "3600");
    assert.equal(r.json.errors[0].extensions.code, "SUSPENDED");
  }
  assert.equal((await gql(signToken(user).jwt, CARDS)).json.data.collectionCards.version, "0");
  await admin.query("UPDATE api_settings SET credentials_suspended = false");
  assert.equal((await gql(secret, CARDS)).status, 200);
  assert.deepEqual(await log(id), { "access suspended": 2, "collectionCards ok": 1 });
});

test("l'uso insolito e' segnalato al titolare per 7 giorni", async () => {
  const user = await newUser();
  const jwt = signToken(user).jwt;
  const list = async () =>
    Object.fromEntries(
      (await gql(jwt, LIST)).json.data.apiCredentials.map((c: any) => [c.name, [!!c.limitedAt, !!c.refusedAt]])
    );
  const [calm, fast, wrong] = [
    await createCredential(pool, user, "Calmo"),
    await createCredential(pool, user, "Veloce"),
    await createCredential(pool, user, "Sbagliato"),
  ];
  await gql(calm.secret, CARDS);
  await admin.query("UPDATE api_tokens SET minute_count = 1000, day_count = 1000, last_used_at = now() WHERE id = $1", [fast.id]);
  assert.equal((await gql(fast.secret, CARDS)).status, 429);
  for (let i = 0; i < 19; i++) await gql(wrong.secret, LIST);
  assert.deepEqual(await list(), { Calmo: [false, false], Veloce: [true, false], Sbagliato: [false, false] });
  await gql(wrong.secret, LIST);
  assert.deepEqual(await list(), { Calmo: [false, false], Veloce: [true, false], Sbagliato: [false, true] });
  await admin.query("UPDATE api_access_log SET hour = hour - interval '8 days'");
  assert.deepEqual(await list(), { Calmo: [false, false], Veloce: [false, false], Sbagliato: [false, false] });
});

test("se il registro non funziona, la lettura riesce lo stesso", async () => {
  const { secret } = await createCredential(pool, await newUser(), "Agente");
  await admin.query(`REVOKE INSERT ON api_access_log FROM ${ROLE}`);
  const r = await gql(secret, CARDS);
  await admin.query(`GRANT INSERT ON api_access_log TO ${ROLE}`);
  assert.equal(r.json.data.collectionCards.version, "0");
});

test("l'API non cancella il registro; l'eliminazione dell'account si'", async () => {
  const user = await newUser();
  const { id, secret } = await createCredential(pool, user, "Agente");
  await gql(secret, CARDS);
  await assert.rejects(pool.query("DELETE FROM api_access_log"), /permission denied/);
  await assert.rejects(pool.query("UPDATE api_access_log SET outcome = 'ok'"), /permission denied/);
  await gql(signToken(user).jwt, "mutation { deleteAccount }");
  assert.deepEqual(await log(id), {});
});

test("i limiti di dimensione valgono anche con una credenziale", async () => {
  const user = await newUser();
  const { secret } = await createCredential(pool, user, "Agente", { canWrite: true });
  const push = (n: number, pad = "") =>
    post("/graphql", secret, {
      query: "mutation($i: PushEventsInput!) { pushEvents(input: $i) { acks { status } } }",
      variables: { i: { deviceId: randomUUID(), events: Array.from({ length: n }, () => ({
        eventId: randomUUID(), collectionId: user, entityType: "owned_cards", entityId: randomUUID(),
        op: "UPSERT", clientTs: "x", actorUserId: "", payload: { pad },
      })) } },
    });
  assert.equal((await push(500)).json.data.pushEvents.acks.length, 500);
  assert.match((await push(501)).json.errors[0].message, /500/);
  assert.equal((await push(1, "x".repeat(1_100_000))).status, 413);
  assert.match((await gql(secret, `{ ${"health ".repeat(301)} }`)).json.errors[0].message, /token/i);
  assert.match((await gql(secret, "{ __schema { types { name } } }")).json.errors[0].message, /introspection/i);
});
