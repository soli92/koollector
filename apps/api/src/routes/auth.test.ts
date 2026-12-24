import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, mock, test } from "node:test";
import jwt from "jsonwebtoken";
import pg from "pg";

import { verifyToken } from "../auth/jwt.js";
import { googleClient } from "../auth/providers.js";
import { createPublicApp } from "../public-app.js";

// Serve un Postgres vero: ON CONFLICT su un indice parziale non si prova con un finto database.
// Ogni esecuzione usa uno schema temporaneo, quindi non tocca i dati di sviluppo.
const DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://koollector:koollector@localhost:5432/koollector";
const SCHEMA = `test_${randomUUID().replaceAll("-", "")}`;
const CLIENT_ID = "ios.apps.googleusercontent.com";

const google = generateKeyPairSync("rsa", { modulusLength: 2048 });
const intruder = generateKeyPairSync("rsa", { modulusLength: 2048 });

const admin = new pg.Pool({ connectionString: DB_URL });
const pool = new pg.Pool({ connectionString: DB_URL, options: `-c search_path=${SCHEMA}` });
let server: Server;

const sql = (name: string) =>
  readFileSync(new URL(`../../../../scripts/${name}`, import.meta.url), "utf8");

function googleToken(claims: object = {}, key = google.privateKey): string {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      iss: "https://accounts.google.com",
      aud: CLIENT_ID,
      sub: "google-1",
      email: "jace@example.com",
      name: "Jace",
      iat: now,
      exp: now + 3600,
      ...claims,
    },
    key,
    { algorithm: "RS256", keyid: "k1" }
  );
}

async function exchange(body: unknown) {
  const { port } = server.address() as AddressInfo;
  const res = await fetch(`http://127.0.0.1:${port}/auth/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as any };
}

before(async () => {
  await admin.query(`CREATE SCHEMA ${SCHEMA}`);
  await pool.query(sql("db-init.sql"));
  await pool.query(sql("migrate-001-auth.sql"));
  await pool.query(sql("migrate-002-collection-roles.sql"));
  await pool.query(sql("seed-dev.sql"));
  mock.method(googleClient, "getFederatedSignonCertsAsync", async () => ({
    certs: { k1: google.publicKey.export({ type: "spki", format: "pem" }) as string },
    format: "PEM",
  }));
  const app = createPublicApp(pool);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
});

beforeEach(() => {
  process.env.JWT_SECRET = "test-secret";
  process.env.GOOGLE_CLIENT_IDS = `${CLIENT_ID}, android.apps.googleusercontent.com`;
});

after(async () => {
  server?.close();
  await pool.end();
  await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
  await admin.end();
});

test("il primo accesso registra l'utente, il secondo lo riconosce e lo aggiorna", async () => {
  const first = await exchange({ provider: "google", idToken: googleToken() });
  assert.equal(first.status, 200);
  assert.equal(first.body.created, true);
  assert.equal(first.body.user.displayName, "Jace");
  assert.equal(verifyToken(first.body.jwt).sub, first.body.userId);
  assert.ok(Date.parse(first.body.expiresAt) > Date.now());

  const second = await exchange({
    provider: "google",
    idToken: googleToken({ name: "Jace Beleren", aud: "android.apps.googleusercontent.com" }),
  });
  assert.equal(second.status, 200);
  assert.equal(second.body.created, false);
  assert.equal(second.body.userId, first.body.userId);
  assert.equal(second.body.user.displayName, "Jace Beleren");
});

test("account Google diversi sono utenti diversi, anche con la stessa email", async () => {
  const a = await exchange({ provider: "google", idToken: googleToken({ sub: "a" }) });
  const b = await exchange({ provider: "google", idToken: googleToken({ sub: "b" }) });
  assert.equal(b.body.created, true);
  assert.notEqual(a.body.userId, b.body.userId);
});

test("rifiuta i token emessi per un'altra app, scaduti, falsi o illeggibili", async () => {
  const now = Math.floor(Date.now() / 1000);
  const bad = {
    altraApp: googleToken({ aud: "altra-app" }),
    scaduto: googleToken({ iat: now - 90000, exp: now - 86400 }),
    firmaFalsa: googleToken({}, intruder.privateKey),
    illeggibile: "non-un-token",
  };
  for (const [name, idToken] of Object.entries(bad)) {
    const res = await exchange({ provider: "google", idToken });
    assert.equal(res.status, 401, name);
    assert.equal(res.body.jwt, undefined, name);
  }
});

test("senza GOOGLE_CLIENT_IDS nessun token e' accettato", async () => {
  process.env.GOOGLE_CLIENT_IDS = " ";
  const res = await exchange({ provider: "google", idToken: googleToken() });
  assert.equal(res.status, 503);
});

test("richieste incomplete o provider sconosciuto: 400", async () => {
  assert.equal((await exchange({ provider: "google" })).status, 400);
  assert.equal((await exchange({ provider: "google", idToken: { a: 1 } })).status, 400);
  assert.equal((await exchange({ provider: "constructor", idToken: "x" })).status, 400);
});

test("il rinnovo non ricrea un account eliminato", async () => {
  const idToken = googleToken({ sub: "eliminato" });
  assert.equal((await exchange({ provider: "google", idToken, renew: true })).status, 404);
  assert.equal((await exchange({ provider: "google", idToken })).body.created, true);
  assert.equal((await exchange({ provider: "google", idToken, renew: true })).body.created, false);
});
