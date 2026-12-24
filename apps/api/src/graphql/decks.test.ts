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
  const r = await run(user, `query ($since: String!) { pullDecks(since: $since) { next decks { id data updatedAt } } }`, { since });
  return r.code ?? r.data.pullDecks;
};
const at = (day: number) => `2026-12-0${day}T10:00:00.000Z`;
const SAVED = { saved: true, current: null };
const plain = (v: unknown) => JSON.parse(JSON.stringify(v));

before(async () => {
  await admin.query(`CREATE SCHEMA ${SCHEMA}`);
  await admin.query(
    ["prod-setup.sql", "prod-003-decks.sql"]
      .map((f) => readFileSync(new URL(`../../../../scripts/${f}`, import.meta.url), "utf8"))
      .join("\n")
      .replaceAll("create schema if not exists koollector;", "")
      .replaceAll("koollector_api", ROLE)
      .replaceAll("koollector.", `${SCHEMA}.`)
      .replaceAll("schema koollector", `schema ${SCHEMA}`)
      .replaceAll("search_path = koollector", `search_path = ${SCHEMA}`)
  );
  await admin.query(`INSERT INTO ${SCHEMA}.users (id) VALUES ($1), ($2)`, [ANNA, BRUNO]);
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
