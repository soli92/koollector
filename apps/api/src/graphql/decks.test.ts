import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { makeExecutableSchema } from "@graphql-tools/schema";
import { graphql } from "graphql";
import pg from "pg";

import { resolvers } from "./resolvers.js";
import { typeDefs } from "./typeDefs.js";

// Postgres vero, con lo schema online e il ruolo dell'API: prova anche che i permessi bastano.
const DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://koollector:koollector@localhost:5432/koollector";
const SCHEMA = `test_${randomUUID().replaceAll("-", "")}`;
const ROLE = `${SCHEMA}_api`;
const admin = new pg.Pool({ connectionString: DB_URL });
const pool = new pg.Pool({
  connectionString: DB_URL,
  options: `-c search_path=${SCHEMA} -c role=${ROLE}`,
});
const schema = makeExecutableSchema({ typeDefs, resolvers });

const ANNA = "11111111-1111-4111-8111-111111111111";
const BRUNO = "11111111-1111-4111-8111-222222222222";
const CARLA = "11111111-1111-4111-8111-333333333333";

async function run(user: string | null, source: string, variableValues: object) {
  const contextValue = { pool, actorUserId: user };
  const { data, errors } = await graphql({
    schema,
    source,
    variableValues: variableValues as Record<string, unknown>,
    contextValue,
  });
  return { data: data as any, code: errors?.[0]?.extensions.code ?? errors?.[0]?.message };
}

const deck = (id: string, nome = id) => ({ id, nome, carte: { z: 1, a: 2 } });

const save = async (user: string | null, id: string, data: unknown, updatedAt: string) => {
  const source = `mutation ($input: SaveDeckInput!) {
    saveDeck(input: $input) { saved current { id data updatedAt } }
  }`;
  const r = await run(user, source, { input: { id, data, updatedAt } });
  return r.code ?? r.data.saveDeck;
};
const pull = async (user: string | null, since = "0") => {
  const r = await run(
    user,
    `query ($since: String!) { pullDecks(since: $since) { next decks { id data updatedAt } } }`,
    { since }
  );
  return r.code ?? r.data.pullDecks;
};
const at = (day: number) => `2026-12-0${day}T10:00:00.000Z`;
const SAVED = { saved: true, current: null };
const plain = (v: unknown) => JSON.parse(JSON.stringify(v));

before(async () => {
  await admin.query(`CREATE SCHEMA ${SCHEMA}`);
  await admin.query(
    ["prod-setup.sql", "prod-002-sync.sql", "prod-003-decks.sql", "prod-004-deck-shares.sql"]
      .map((f) => readFileSync(new URL(`../../../../scripts/${f}`, import.meta.url), "utf8"))
      .join("\n")
      .replaceAll("create schema if not exists koollector;", "")
      .replaceAll("koollector_api", ROLE)
      .replaceAll("koollector.", `${SCHEMA}.`)
      .replaceAll("schema koollector", `schema ${SCHEMA}`)
      .replaceAll("search_path = koollector", `search_path = ${SCHEMA}`)
  );
  await admin.query(
    `INSERT INTO ${SCHEMA}.users (id, display_name) VALUES ($1, 'Anna'), ($2, 'bruno@example.com'), ($3, 'Carla')`,
    [ANNA, BRUNO, CARLA]
  );
});

after(async () => {
  await pool.end();
  await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
  await admin.query(`DROP ROLE IF EXISTS ${ROLE}`);
  await admin.end();
});

test("un mazzo salvato arriva agli altri dispositivi, identico", async () => {
  assert.deepEqual(plain(await save(ANNA, "tidus", deck("tidus"), at(1))), SAVED);
  const first = await pull(ANNA);
  assert.equal(first.decks.length, 1);
  assert.equal(JSON.stringify(first.decks[0].data), JSON.stringify(deck("tidus"))); // anche l'ordine
  assert.equal(first.decks[0].updatedAt, at(1));
  assert.deepEqual(plain(await pull(ANNA, first.next)), { next: first.next, decks: [] });
});

test("vince la modifica piu' recente, in qualunque ordine arrivi", async () => {
  const { next } = await pull(ANNA);
  assert.equal((await save(ANNA, "tidus", deck("tidus", "Nuovo"), at(5))).saved, true);
  const late = await save(ANNA, "tidus", deck("tidus", "Vecchio"), at(3));
  assert.equal(late.saved, false);
  assert.equal(late.current.data.nome, "Nuovo");
  assert.equal((await pull(ANNA, next)).decks[0].data.nome, "Nuovo");
});

test("la rimozione si propaga e un invio piu' vecchio non la annulla", async () => {
  const { next } = await pull(ANNA);
  assert.equal((await save(ANNA, "tidus", null, at(6))).saved, true);
  const { decks } = await pull(ANNA, next);
  assert.deepEqual(plain(decks), [{ id: "tidus", data: null, updatedAt: at(6) }]);
  assert.equal((await save(ANNA, "tidus", deck("tidus"), at(4))).saved, false);
  assert.equal((await save(ANNA, "tidus", deck("tidus"), at(7))).saved, true); // reimportato dopo
});

test("ognuno vede e cambia solo i propri mazzi, anche con lo stesso ID", async () => {
  assert.deepEqual((await pull(BRUNO)).decks, []);
  assert.equal((await save(BRUNO, "tidus", null, at(9))).saved, true);
  assert.equal((await pull(ANNA)).decks.find((d: any) => d.id === "tidus").data.nome, "tidus");
  assert.equal(await save(null, "tidus", null, at(9)), "UNAUTHENTICATED");
  assert.equal(await pull(null), "UNAUTHENTICATED");
});

test("una data nel futuro non blocca le modifiche successive", async () => {
  await save(ANNA, "futuro", deck("futuro"), "2999-01-01T00:00:00.000Z");
  const later = new Date(Date.now() + 1000).toISOString();
  assert.equal((await save(ANNA, "futuro", deck("futuro", "Dopo"), later)).saved, true);
});

test("dati non validi rifiutati", async () => {
  const big = { ...deck("x"), testo: "a".repeat(600_000) };
  for (const data of [{}, [], "x", 3, deck("altro"), { id: "x" }, big]) {
    assert.equal(await save(ANNA, "x", data, at(1)), "BAD_USER_INPUT");
  }
  assert.equal(await save(ANNA, "", null, at(1)), "BAD_USER_INPUT");
  assert.equal(await save(ANNA, "x", deck("x"), "ieri"), "BAD_USER_INPUT");
  assert.equal(await pull(ANNA, "-1; drop"), "BAD_USER_INPUT");
});

test("molti mazzi arrivano a pagine, senza salti anche con scritture contemporanee", async () => {
  const ids = Array.from({ length: 20 }, (_, i) => `m${i}`);
  await Promise.all(ids.map((id) => save(BRUNO, id, deck(id), at(2))));
  const seen: string[] = [];
  for (let since = "0"; ; ) {
    const page = await pull(BRUNO, since);
    if (!page.decks.length) break;
    seen.push(...page.decks.map((d: any) => d.id));
    since = page.next;
  }
  assert.deepEqual(seen.sort(), ["tidus", ...ids].sort());
});

test("l'API non puo' cancellare mazzi ne' cambiarne il proprietario", async () => {
  await assert.rejects(pool.query("DELETE FROM decks"), /permission denied/);
  await assert.rejects(pool.query("UPDATE decks SET owner_id = owner_id"), /permission denied/);
});

// Condivisione in sola lettura.

const ask = async (user: string | null, source: string, field: string) => {
  const r = await run(user, source, {});
  return r.code ?? plain(r.data[field]);
};
const invite = (user: string | null, id: string) =>
  ask(
    user,
    `mutation { createDeckInvite(deckId: "${id}") { token expiresAt } }`,
    "createDeckInvite"
  );
const look = (user: string | null, token: string) =>
  ask(user, `{ deckInvite(token: "${token}") { deckName ownerName } }`, "deckInvite");
const accept = (user: string | null, token: string) =>
  ask(user, `mutation { acceptDeckInvite(token: "${token}") }`, "acceptDeckInvite");
const shares = (user: string | null, id: string) =>
  ask(user, `{ deckShares(deckId: "${id}") { id accepted memberName expiresAt } }`, "deckShares");
const end = (user: string | null, id: string) =>
  ask(user, `mutation { endDeckShare(id: "${id}") }`, "endDeckShare");
const shared = (user: string | null) =>
  ask(user, `{ sharedDecks { id ownerName version } }`, "sharedDecks");
const read = (user: string | null, id: string) =>
  ask(user, `{ sharedDeck(id: "${id}") { version data } }`, "sharedDeck");

test("invito: si vede chi invita, si accetta e si legge il mazzo aggiornato", async () => {
  const report = {
    ...deck("s1", "Condiviso"),
    intro: "Testo",
    fonti: ["Collezione: 1799"],
    scambi: ["x"],
  };
  await save(ANNA, "s1", report, at(1));
  const { token, expiresAt } = await invite(ANNA, "s1");
  const days = (Date.parse(expiresAt) - Date.now()) / 86_400_000;
  assert.ok(days > 6.9 && days <= 7.01);
  assert.deepEqual(await look(CARLA, token), { deckName: "Condiviso", ownerName: "Anna" });
  assert.deepEqual(await shared(CARLA), []); // guardare l'invito non da' accesso

  const id = await accept(CARLA, token);
  assert.equal(await accept(CARLA, token), id); // riaprire il link
  const [entry] = await shared(CARLA);
  assert.equal(entry.id, id);
  assert.equal(entry.ownerName, "Anna");
  // Le parti che parlano della collezione del proprietario restano sul server.
  assert.deepEqual((await read(CARLA, id)).data, { ...deck("s1", "Condiviso"), intro: "Testo" });

  await save(ANNA, "s1", deck("s1", "Nuovo"), at(2));
  assert.notEqual((await shared(CARLA))[0].version, entry.version);
  assert.equal((await read(CARLA, id)).data.nome, "Nuovo");
});

test("chi e' invitato non modifica il mazzo e non vede altro del proprietario", async () => {
  await save(CARLA, "s1", deck("s1", "Di Carla"), at(9));
  assert.equal((await pull(ANNA)).decks.find((d: any) => d.id === "s1").data.nome, "Nuovo");
  assert.deepEqual(
    (await pull(CARLA)).decks.map((d: any) => d.data.nome),
    ["Di Carla"]
  );
  assert.deepEqual(await shares(CARLA, "s1"), []); // quelli del suo mazzo, non di quello di Anna
  assert.equal(await invite(CARLA, "futuro"), "DECK_NOT_FOUND"); // un mazzo di Anna
  const source = `query ($input: PullChangesInput!) { pullChanges(input: $input) { nextCursor } }`;
  const input = { deviceId: "d", sinceCursor: "0", collectionIds: [ANNA] };
  assert.equal((await run(CARLA, source, { input })).code, "FORBIDDEN");
});

test("un invito vale per una persona, non per chi lo ha creato, e non si indovina", async () => {
  await save(ANNA, "s2", deck("s2"), at(1));
  const { token } = await invite(ANNA, "s2");
  assert.equal(await look(ANNA, token), "OWN_DECK");
  assert.equal(await accept(ANNA, token), "OWN_DECK");
  assert.equal(await accept(null, token), "UNAUTHENTICATED");
  // Due persone insieme: entra una sola.
  const both = await Promise.all([accept(BRUNO, token), accept(CARLA, token)]);
  assert.equal(both.filter((r) => r === "INVITE_NOT_VALID").length, 1);
  assert.equal(await look(CARLA, "x".repeat(43)), "INVITE_NOT_VALID");
  const stored = await pool.query("SELECT * FROM deck_shares");
  assert.ok(!JSON.stringify(stored.rows).includes(token));
});

test("invito annullato o scaduto rifiutato; chi vede gia' il mazzo non ne consuma un altro", async () => {
  await save(ANNA, "s3", deck("s3"), at(1));
  const cancelled = await invite(ANNA, "s3");
  const [row] = await shares(ANNA, "s3");
  assert.deepEqual([row.accepted, row.memberName], [false, null]);
  assert.equal(await end(CARLA, row.id), false); // non e' suo
  assert.equal(await end(ANNA, row.id), true);
  assert.equal(await accept(CARLA, cancelled.token), "INVITE_NOT_VALID");

  const expired = await invite(ANNA, "s3");
  await admin.query(
    `UPDATE ${SCHEMA}.deck_shares SET expires_at = now() - interval '1 second' WHERE deck_id = 's3'`
  );
  assert.equal(await accept(CARLA, expired.token), "INVITE_NOT_VALID");
  assert.deepEqual(await shares(ANNA, "s3"), []);

  const id = await accept(CARLA, (await invite(ANNA, "s3")).token);
  const second = await invite(ANNA, "s3");
  assert.equal(await accept(CARLA, second.token), id);
  assert.match(await accept(BRUNO, second.token), /^[0-9a-f-]{36}$/);
  const list = await shares(ANNA, "s3");
  assert.deepEqual(
    list.map((s: any) => s.memberName),
    ["Carla", null]
  ); // Bruno: solo l'email, non si mostra
  assert.ok(!JSON.stringify(list).includes("@"));
});

test("revoca, rinuncia e rimozione del mazzo tolgono l'accesso", async () => {
  const list = await shares(ANNA, "s3");
  const [carla, bruno] = list.map((s: any) => s.id);
  assert.equal(await read(BRUNO, carla), null); // l'accesso di un'altra persona
  assert.equal(await end(ANNA, carla), true);
  assert.equal(await read(CARLA, carla), null);
  assert.ok(!(await shared(CARLA)).some((s: any) => s.id === carla));
  assert.equal(await end(BRUNO, bruno), true);
  assert.deepEqual(await shares(ANNA, "s3"), []);

  const again = await accept(CARLA, (await invite(ANNA, "s3")).token);
  await save(ANNA, "s3", null, at(2));
  assert.equal(await read(CARLA, again), null);
  assert.equal(await invite(ANNA, "s3"), "DECK_NOT_FOUND");
  await save(ANNA, "s3", deck("s3"), at(3)); // reimportato: serve un nuovo invito
  assert.equal(await read(CARLA, again), null);
});

test("al massimo 50 inviti per mazzo; l'API non cambia proprietario ne' scadenza", async () => {
  await save(ANNA, "s4", deck("s4"), at(1));
  for (let i = 0; i < 50; i++) await invite(ANNA, "s4");
  assert.equal(await invite(ANNA, "s4"), "TOO_MANY_SHARES");
  await assert.rejects(pool.query("DELETE FROM deck_shares"), /permission denied/);
  await assert.rejects(
    pool.query("UPDATE deck_shares SET owner_id = owner_id"),
    /permission denied/
  );
  await assert.rejects(
    pool.query("UPDATE deck_shares SET expires_at = now()"),
    /permission denied/
  );
});
