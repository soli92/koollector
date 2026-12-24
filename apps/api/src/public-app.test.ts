import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import pg from "pg";

import { signToken } from "./auth/jwt.js";
import { createPublicApp } from "./public-app.js";

// Usa gli script del database online e il suo ruolo limitato, con nomi temporanei:
// se manca un permesso, fallisce qui e non dopo la pubblicazione.
const DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://koollector:koollector@localhost:5432/koollector";
const SCHEMA = `test_${randomUUID().replaceAll("-", "")}`;
const ROLE = `${SCHEMA}_api`;
const admin = new pg.Pool({ connectionString: DB_URL });
const pool = new pg.Pool({
  connectionString: DB_URL,
  options: `-c search_path=${SCHEMA} -c role=${ROLE}`,
});
const ANNA = randomUUID();
const BRUNO = randomUUID();
let server: Server;
let base: string;

before(async () => {
  process.env.JWT_SECRET = "test-secret";
  for (const f of ["prod-setup.sql", "prod-002-sync.sql"]) {
    const sql = readFileSync(new URL(`../../../scripts/${f}`, import.meta.url), "utf8");
    await admin.query(sql.replaceAll("koollector", SCHEMA));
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

async function gql(user: string | null, query: string, input?: object) {
  const res = await fetch(`${base}/graphql`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(user && { authorization: `Bearer ${signToken(user).jwt}` }),
    },
    body: JSON.stringify({ query, variables: { input } }),
  });
  return { status: res.status, body: (await res.json()) as any };
}
const CREATE = "mutation ($input: CreateCollectionInput!) { createCollection(input: $input) { id } }";
const PUSH = "mutation ($input: PushEventsInput!) { pushEvents(input: $input) { acks { status reason } } }";
const PULL = "query ($input: PullChangesInput!) { pullChanges(input: $input) { changes { payload } } }";
const event = (collectionId: string, over: object = {}) => ({
  eventId: randomUUID(),
  collectionId,
  entityType: "owned_cards",
  entityId: randomUUID(),
  op: "UPSERT",
  payload: { quantity: 2 },
  clientTs: "2026",
  actorUserId: ANNA,
  ...over,
});

test("senza una sessione valida /graphql risponde 401, qualunque sia la richiesta", async () => {
  assert.equal((await gql(null, "{ health }")).status, 401);
  assert.equal((await gql(null, "non e' una query")).body.errors[0].extensions.code, "UNAUTHENTICATED");
  const fake = await fetch(`${base}/graphql`, { method: "POST", headers: { authorization: "Bearer finto" } });
  assert.equal(fake.status, 401);
  assert.equal((await fetch(`${base}/health`)).status, 200);
  assert.equal((await fetch(`${base}/altro`)).status, 404);
});

test("col ruolo online: creare, inviare e scaricare funziona, e solo per i membri", async () => {
  const id = randomUUID();
  const deviceId = randomUUID();
  const pull = { deviceId, sinceCursor: "0", collectionIds: [id] };

  assert.equal((await gql(ANNA, CREATE, { id, name: "Mazzi" })).body.data.createCollection.id, id);
  assert.equal((await gql(ANNA, CREATE, { id, name: "Mazzi" })).body.data.createCollection.id, id);
  const ev = event(id);
  const events = [ev, ev, event(id, { entityId: "x" })];
  const { acks } = (await gql(ANNA, PUSH, { deviceId, events })).body.data.pushEvents;
  assert.deepEqual(acks.map((a: any) => a.status), ["ACKED", "ACKED", "FAILED"]);
  assert.equal(acks[1].reason, "duplicate");
  assert.deepEqual((await gql(ANNA, PULL, pull)).body.data.pullChanges.changes, [{ payload: { quantity: 2 } }]);

  assert.equal((await gql(BRUNO, PULL, pull)).body.errors[0].extensions.code, "FORBIDDEN");
  assert.equal(
    (await gql(BRUNO, PUSH, { deviceId, events: [event(id)] })).body.errors[0].extensions.code,
    "FORBIDDEN"
  );
});

test("il ruolo online non puo' cancellare ne' riscrivere le modifiche", async () => {
  for (const sql of [
    "DELETE FROM changes",
    "UPDATE changes SET op = 'x'",
    "DELETE FROM collection_members",
    "UPDATE collection_members SET user_id = gen_random_uuid()",
    "DELETE FROM collections",
  ]) {
    await assert.rejects(pool.query(sql), /permission denied/, sql);
  }
});

test("rifiuta richieste troppo grandi, ripetute o esplorative", async () => {
  const deviceId = randomUUID();
  const id = randomUUID();
  await gql(ANNA, CREATE, { id, name: "Grande" });
  const many = await gql(ANNA, PUSH, { deviceId, events: Array.from({ length: 501 }, () => event(id)) });
  assert.equal(many.body.errors[0].extensions.code, "BAD_USER_INPUT");

  const aliases = Array.from({ length: 200 }, (_, i) => `h${i}: health`).join(" ");
  assert.equal((await gql(ANNA, `{ ${aliases} }`)).status, 400);
  assert.equal((await gql(ANNA, "{ __schema { types { name } } }")).status, 400);

  const huge = await fetch(`${base}/graphql`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${signToken(ANNA).jwt}` },
    body: JSON.stringify({ query: "{ health }", x: "x".repeat(1_100_000) }),
  });
  assert.equal(huge.status, 413);
});

test("gli errori del database non arrivano all'app", async () => {
  const { body } = await gql(ANNA, PULL, {
    deviceId: randomUUID(),
    sinceCursor: "99999999999999999999",
    collectionIds: [(await admin.query(`SELECT id FROM ${SCHEMA}.collections LIMIT 1`)).rows[0].id],
  });
  assert.equal(body.errors[0].message, "Internal error");
  assert.doesNotMatch(JSON.stringify(body), /bigint|stacktrace/);
});

test("la pagina dell'invito si apre senza accesso e non contiene segreti", async () => {
  const page = await fetch(`${base}/invito`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy") ?? "", /default-src 'none'/);
  assert.match(await page.text(), /koollector:\/\/invite\?token=/);
});
