import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { makeExecutableSchema } from "@graphql-tools/schema";
import { graphql } from "graphql";
import pg from "pg";

import { resolvers } from "./resolvers.js";
import { typeDefs } from "./typeDefs.js";

// Postgres vero e schema temporaneo, come in routes/auth.test.ts.
const DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://koollector:koollector@localhost:5432/koollector";
const SCHEMA = `test_${randomUUID().replaceAll("-", "")}`;
const admin = new pg.Pool({ connectionString: DB_URL });
const pool = new pg.Pool({ connectionString: DB_URL, options: `-c search_path=${SCHEMA}` });
const schema = makeExecutableSchema({ typeDefs, resolvers });

const sql = (name: string) =>
  readFileSync(new URL(`../../../../scripts/${name}`, import.meta.url), "utf8");

// Dati di scripts/seed-dev.sql
const ANNA = "11111111-1111-4111-8111-111111111111"; // proprietaria di DEMO
const BRUNO = "11111111-1111-4111-8111-222222222222"; // legge DEMO, proprietario di PRIVATA
const DEMO = "22222222-2222-4222-8222-222222222222";
const PRIVATA = "22222222-2222-4222-8222-333333333333";

async function run(user: string | null, source: string, input: object) {
  const { data, errors } = await graphql({
    schema,
    source,
    variableValues: { input },
    contextValue: { pool, actorUserId: user },
  });
  return {
    data: data as any,
    code: errors?.[0]?.extensions.code,
    denied: errors?.[0]?.extensions.collectionIds,
    message: errors?.[0]?.message,
  };
}

const pull = (user: string | null, collectionIds: string[], sinceCursor = "0") =>
  run(
    user,
    `query ($input: PullChangesInput!) {
      pullChanges(input: $input) { nextCursor changes { collectionId entityId payload } }
    }`,
    { deviceId: randomUUID(), sinceCursor, collectionIds }
  );

const push = (user: string | null, events: object[]) =>
  run(
    user,
    `mutation ($input: PushEventsInput!) {
      pushEvents(input: $input) { serverCursor acks { eventId status reason } }
    }`,
    { deviceId: randomUUID(), events }
  );

const create = (user: string | null, id: string, name = "Nuova") =>
  run(
    user,
    `mutation ($input: CreateCollectionInput!) { createCollection(input: $input) { id name } }`,
    { id, name }
  );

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

async function count(collectionId: string): Promise<number> {
  const { rows } = await pool.query(
    "SELECT count(*)::int AS n FROM changes WHERE collection_id = $1",
    [collectionId]
  );
  return rows[0].n;
}

before(async () => {
  await admin.query(`CREATE SCHEMA ${SCHEMA}`);
  for (const f of ["db-init", "migrate-001-auth", "migrate-002-collection-roles", "migrate-008-change-source", "seed-dev"]) {
    await pool.query(sql(`${f}.sql`));
  }
});

after(async () => {
  await pool.end();
  await admin.query(`DROP SCHEMA ${SCHEMA} CASCADE`);
  await admin.end();
});

test("senza accesso ogni operazione e' rifiutata", async () => {
  assert.equal((await pull(null, [DEMO])).code, "UNAUTHENTICATED");
  assert.equal((await push(null, [event(DEMO)])).code, "UNAUTHENTICATED");
  assert.equal((await create(null, randomUUID())).code, "UNAUTHENTICATED");
});

test("lettura: solo le collezioni di cui si e' membri", async () => {
  await push(BRUNO, [event(PRIVATA)]);

  assert.equal((await pull(BRUNO, [PRIVATA])).data.pullChanges.changes.length, 1);
  assert.equal((await pull(BRUNO, [DEMO, PRIVATA.toUpperCase()])).code, undefined);

  const mixed = await pull(ANNA, [DEMO, PRIVATA]);
  assert.equal(mixed.data, null);
  assert.equal(mixed.code, "FORBIDDEN");
  assert.deepEqual(mixed.denied, [PRIVATA]);
});

test("collezione altrui, inesistente o con ID illeggibile: stesso errore", async () => {
  for (const id of [PRIVATA, randomUUID(), "non-un-uuid"]) {
    const read = await pull(ANNA, [id]);
    const write = await push(ANNA, [event(id)]);
    for (const res of [read, write]) {
      assert.equal(res.code, "FORBIDDEN");
      assert.equal(res.message, "Collezione non accessibile");
    }
  }
});

test("scrittura: vietata a viewer ed estranei, e non salva niente nemmeno nelle altre collezioni", async () => {
  const demo = await count(DEMO);
  const privata = await count(PRIVATA);

  const res = await push(BRUNO, [event(PRIVATA), event(DEMO)]);
  assert.equal(res.code, "FORBIDDEN");
  assert.deepEqual(res.denied, [DEMO]);
  assert.equal((await push(ANNA, [event(PRIVATA)])).code, "FORBIDDEN");

  assert.equal(await count(DEMO), demo);
  assert.equal(await count(PRIVATA), privata);
});

test("scrittura: un member puo' modificare", async () => {
  const id = randomUUID();
  await create(ANNA, id);
  await pool.query("INSERT INTO collection_members VALUES ($1, $2, 'member')", [id, BRUNO]);
  assert.equal((await push(BRUNO, [event(id)])).data.pushEvents.acks[0].status, "ACKED");
});

test("un evento non valido non annulla gli altri: ACKED significa salvato", async () => {
  const n = await count(DEMO);
  const bad = event(DEMO, { entityId: "non-un-uuid" });
  const events = [event(DEMO), bad, event(DEMO)];

  const { data } = await push(ANNA, events);
  assert.deepEqual(
    data.pushEvents.acks.map((a: any) => a.status),
    ["ACKED", "FAILED", "ACKED"]
  );
  assert.equal(await count(DEMO), n + 2);

  // L'evento rifiutato non resta registrato: corretto e rinviato, viene salvato.
  const retry = await push(ANNA, [event(DEMO, { eventId: bad.eventId })]);
  const [ack] = retry.data.pushEvents.acks;
  assert.deepEqual([ack.eventId, ack.status, ack.reason], [bad.eventId, "ACKED", null]);
  assert.equal(await count(DEMO), n + 3);
});

test("un errore del database non conferma nessun evento", async (t) => {
  const n = await count(DEMO);
  await pool.query(`
    CREATE FUNCTION guasto() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN RAISE EXCEPTION 'guasto' USING ERRCODE = '53100'; END $$;
    CREATE TRIGGER guasto BEFORE INSERT ON changes FOR EACH ROW
      WHEN (NEW.payload ->> 'name' = 'GUASTO') EXECUTE FUNCTION guasto();`);
  t.after(() => pool.query("DROP FUNCTION guasto CASCADE"));

  const res = await push(ANNA, [event(DEMO), event(DEMO, { payload: { name: "GUASTO" } })]);
  assert.equal(res.data, null);
  assert.equal(res.message, "guasto");
  assert.equal(await count(DEMO), n);
});

test("un secondo invio e' confermato una volta sola; un eventId altrui no", async () => {
  const n = await count(DEMO);
  const ev = event(DEMO);
  await push(ANNA, [ev]);
  assert.equal((await push(ANNA, [ev])).data.pushEvents.acks[0].reason, "duplicate");
  assert.equal(await count(DEMO), n + 1);

  const stolen = await push(BRUNO, [event(PRIVATA, { eventId: ev.eventId })]);
  assert.equal(stolen.data.pushEvents.acks[0].status, "FAILED");
});

test("il payload torna com'era, anche senza oracleId o con campi nuovi", async () => {
  const id = randomUUID();
  await create(ANNA, id);
  // Senza oracleId: app 1.1.0. Il campo sconosciuto e' di una versione futura.
  const events = [event(id), event(id, { payload: { quantity: 0, printedName: null, nuovo: [1, { b: 2 }] } })];
  await push(ANNA, events);
  const { data } = await pull(ANNA, [id]);
  assert.deepEqual(data.pullChanges.changes.map((c: any) => c.payload), events.map((e) => e.payload));
});

test("le modifiche arrivano nell'ordine in cui sono state salvate, a cavallo di 999 e 1000", async () => {
  const id = randomUUID();
  await create(ANNA, id);
  await pool.query("SELECT setval('changes_cursor_seq', 997)");
  const events = [event(id), event(id), event(id), event(id)]; // cursori 998-1001
  await push(ANNA, events);
  const { data } = await pull(ANNA, [id]);
  assert.deepEqual(
    data.pullChanges.changes.map((c: any) => c.entityId),
    events.map((e) => e.entityId)
  );
  assert.equal(data.pullChanges.nextCursor, "1001");
});

test("due scritture contemporanee: chi scarica nel mezzo non perde nessuna modifica", async (t) => {
  await pool.query(`
    CREATE FUNCTION lento() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN PERFORM pg_sleep(0.5); RETURN NEW; END $$;
    CREATE TRIGGER lento BEFORE INSERT ON changes FOR EACH ROW
      WHEN (NEW.payload ->> 'name' = 'LENTO') EXECUTE FUNCTION lento();`);
  t.after(() => pool.query("DROP FUNCTION lento CASCADE"));
  const id = randomUUID();
  await create(ANNA, id);
  const slow = event(id, { payload: { name: "LENTO" } });
  const fast = event(id);

  const slowPush = push(ANNA, [slow]); // prende il cursore piu' basso, ma finisce dopo
  await new Promise((r) => setTimeout(r, 200));
  await push(ANNA, [fast]);
  const first = (await pull(ANNA, [id])).data.pullChanges;
  await slowPush;
  const second = (await pull(ANNA, [id], first.nextCursor)).data.pullChanges;

  assert.deepEqual(
    [...first.changes, ...second.changes].map((c: any) => c.entityId),
    [slow.entityId, fast.entityId]
  );
});

test("chi crea una collezione ne e' proprietario; l'ID non si puo' rubare", async () => {
  const id = randomUUID();
  assert.deepEqual({ ...(await create(ANNA, id, " Mazzi ")).data.createCollection }, { id, name: "Mazzi" });
  const { rows } = await pool.query(
    "SELECT user_id, role FROM collection_members WHERE collection_id = $1",
    [id]
  );
  assert.deepEqual(rows, [{ user_id: ANNA, role: "owner" }]);

  assert.equal((await create(ANNA, id)).data.createCollection.name, "Mazzi");
  assert.equal((await create(BRUNO, id)).code, "FORBIDDEN");
  assert.equal((await pull(BRUNO, [id])).code, "FORBIDDEN");
  assert.equal((await create(ANNA, "x")).code, "BAD_USER_INPUT");
  assert.equal((await create(ANNA, randomUUID(), "  ")).code, "BAD_USER_INPUT");
});

test("la collezione personale la crea solo il suo utente, anche se altri ne conoscono l'ID", async () => {
  // La collezione personale ha lo stesso ID dell'utente.
  const rubata = await create(BRUNO, ANNA.toUpperCase());
  assert.equal(rubata.code, "FORBIDDEN");
  assert.equal((await pool.query("SELECT 1 FROM collections WHERE id = $1", [ANNA])).rowCount, 0);

  assert.equal((await create(ANNA, ANNA, "Personale")).data.createCollection.name, "Personale");
  assert.equal((await create(ANNA, ANNA)).data.createCollection.name, "Personale");
  assert.equal((await create(BRUNO, ANNA)).code, "FORBIDDEN");
  assert.equal((await pull(BRUNO, [ANNA])).code, "FORBIDDEN");
});

test("la migrazione dei ruoli e' ripetibile, ripara i proprietari mancanti e rifiuta altri ruoli", async () => {
  const id = randomUUID();
  await pool.query("INSERT INTO collections VALUES ($1, 'Vecchia', $2)", [id, ANNA]);
  assert.equal((await pull(ANNA, [id])).code, "FORBIDDEN");
  await pool.query(sql("migrate-002-collection-roles.sql"));
  assert.equal((await pull(ANNA, [id])).code, undefined);
  await assert.rejects(
    pool.query("INSERT INTO collection_members VALUES ($1, $2, 'admin')", [id, BRUNO]),
    /collection_members_role_check/
  );
});
