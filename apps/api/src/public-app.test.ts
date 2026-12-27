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
  process.env.WEB_ORIGINS = "https://app.example, http://localhost:8081";
  for (const f of [
    "prod-setup.sql",
    "prod-002-sync.sql",
    "prod-003-decks.sql",
    "prod-004-deck-shares.sql",
    "prod-005-delete-account.sql",
    "prod-006-api-tokens.sql",
    "prod-007-api-tokens-write.sql",
    "prod-008-change-source.sql",
  ]) {
    const sql = readFileSync(new URL(`../../../scripts/${f}`, import.meta.url), "utf8");
    await admin.query(sql.replaceAll("koollector", SCHEMA));
  }
  await admin.query(`INSERT INTO ${SCHEMA}.users (id, display_name) VALUES ($1, 'Anna'), ($2, 'Bruno')`, [
    ANNA,
    BRUNO,
  ]);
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
/** Una carta come la invia l'app. `over.payload` cambia i singoli campi. */
const event = (collectionId: string, over: { payload?: object; [key: string]: unknown } = {}) => {
  const entityId = (over.entityId as string) ?? randomUUID();
  return {
    eventId: randomUUID(),
    collectionId,
    entityType: "owned_cards",
    entityId,
    op: "UPSERT",
    clientTs: new Date().toISOString(),
    actorUserId: ANNA,
    ...over,
    payload: {
      cardId: entityId,
      name: "Carta",
      quantity: 1,
      updatedAt: new Date().toISOString(),
      ...over.payload,
    },
  };
};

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
  assert.deepEqual((await gql(ANNA, PULL, pull)).body.data.pullChanges.changes, [{ payload: ev.payload }]);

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

test("privacy ed eliminazione: spente senza titolare e contatto, poi nella lingua di chi legge", async () => {
  const open = async (path: string, lang: string) => {
    const res = await fetch(base + path, { headers: { "accept-language": lang } });
    return { status: res.status, text: await res.text() };
  };
  delete process.env.PUBLISHER_NAME;
  delete process.env.CONTACT_EMAIL;
  assert.equal((await open("/privacy", "it")).status, 503);
  assert.equal((await open("/elimina-account", "it")).status, 503);

  process.env.PUBLISHER_NAME = "Prova <b>";
  process.env.CONTACT_EMAIL = "prova@example.com";
  assert.match((await open("/privacy", "it-IT,it;q=0.9")).text, /Titolare: Prova &#60;b&#62;/);
  assert.match((await open("/privacy", "en-US")).text, /Data controller/);
  assert.match((await open("/elimina-account", "fr")).text, /Delete your Koollector account/);
  assert.match((await open("/invito", "en")).text, /A deck shared with you/);
  assert.match((await open("/invito", "it")).text, /Un mazzo condiviso con te/);
});

// Ultimo: elimina Anna.
test("eliminare l'account cancella tutti i suoi dati e nessuno di altri", async () => {
  const shared = randomUUID();
  const deviceId = randomUUID();
  await gql(BRUNO, CREATE, { id: BRUNO, name: "Di Bruno" });
  await gql(BRUNO, PUSH, { deviceId, events: [event(BRUNO)] });
  await gql(ANNA, CREATE, { id: ANNA, name: "Di Anna" });
  await gql(ANNA, PUSH, { deviceId, events: [event(ANNA)] });
  await gql(BRUNO, CREATE, { id: shared, name: "In comune" });
  const db = (sql: string) => admin.query(sql.replaceAll("k.", `${SCHEMA}.`));
  await db(`INSERT INTO k.collection_members VALUES ('${shared}', '${ANNA}', 'member')`);
  await gql(ANNA, PUSH, { deviceId, events: [event(shared)] });
  await db(`INSERT INTO k.decks (owner_id, id, data, updated_at)
            VALUES ('${ANNA}', 'a', '{}', now()), ('${BRUNO}', 'b', '{}', now())`);
  await db(`INSERT INTO k.deck_shares (owner_id, deck_id, token_hash, expires_at, member_id)
            VALUES ('${ANNA}', 'a', 'x', now(), '${BRUNO}'), ('${BRUNO}', 'b', 'y', now(), '${ANNA}'),
                   ('${BRUNO}', 'b', 'z', now(), null)`);

  const DELETE = "mutation { deleteAccount }";
  assert.equal((await gql(null, DELETE)).status, 401);
  assert.equal((await gql(ANNA, DELETE)).body.data.deleteAccount, true);
  assert.equal((await gql(ANNA, DELETE)).body.data.deleteAccount, true); // risposta persa, si riprova

  // Il suo ID non compare piu' in nessuna tabella.
  const tables = "users collections collection_members sync_events changes decks deck_shares".split(" ");
  for (const t of tables) {
    const { rows } = await db(`SELECT 1 FROM k.${t} AS r WHERE r::text LIKE '%${ANNA}%'`);
    assert.equal(rows.length, 0, t);
  }
  const { rows } = await db(`SELECT
    (SELECT count(*)::int FROM k.changes WHERE collection_id = '${BRUNO}') AS own,
    (SELECT count(*)::int FROM k.changes WHERE collection_id = '${shared}') AS shared,
    (SELECT count(*)::int FROM k.decks) AS decks,
    (SELECT count(*)::int FROM k.deck_shares) AS shares`);
  assert.deepEqual(rows[0], { own: 1, shared: 1, decks: 1, shares: 1 });

  // Un altro telefono ancora connesso non ricrea nulla.
  const again = await gql(ANNA, CREATE, { id: ANNA, name: "Di Anna" });
  assert.equal(again.body.errors[0].extensions.code, "UNAUTHENTICATED");
  assert.equal((await db(`SELECT 1 FROM k.collections WHERE id = '${ANNA}'`)).rowCount, 0);
});

test("dal browser risponde solo ai siti elencati", async () => {
  for (const path of ["/auth/exchange", "/graphql"]) {
    const ask = async (origin: string) => {
      const res = await fetch(base + path, {
        method: "OPTIONS",
        headers: {
          origin,
          "access-control-request-method": "POST",
          "access-control-request-headers": "authorization,content-type",
        },
      });
      return res.headers.get("access-control-allow-origin");
    };
    assert.equal(await ask("https://app.example"), "https://app.example", path);
    assert.equal(await ask("http://localhost:8081"), "http://localhost:8081", path);
    assert.equal(await ask("https://altro.example"), null, path);
    assert.equal(await ask("https://app.example.altro.example"), null, path);
  }
  // Anche un errore va letto dal sito, altrimenti sembrerebbe un guasto di rete.
  const res = await fetch(`${base}/graphql`, {
    method: "POST",
    headers: { origin: "https://app.example" },
  });
  assert.equal(res.status, 401);
  assert.equal(res.headers.get("access-control-allow-origin"), "https://app.example");
});
