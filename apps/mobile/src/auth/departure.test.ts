import assert from "node:assert/strict";
import { mock, test } from "node:test";

const saved = new Map<string, string>();
const reopened: string[] = [];
const listeners: ((e: object) => void)[] = [];
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  },
  window: {
    location: { replace: (url: string) => void reopened.push(url) },
    addEventListener: (_: string, f: (e: object) => void) => void listeners.push(f),
  },
});

const erased: string[] = [];
let isLocked = false;
mock.module("expo-secure-store", { namedExports: {} });
mock.module("../db/db", {
  namedExports: {
    eraseDb: async (userId: string) => {
      if (isLocked) throw new Error("archivio aperto altrove");
      erased.push(userId);
    },
  },
});

test("nel browser chi esce viene cancellato; se non riesce, si riprova finche' riesce", async () => {
  const { eraseDeparted, eraseLater } = await import("./departure.web");
  await eraseDeparted(); // nessuno e' uscito
  assert.deepEqual(erased, []);

  await eraseLater("anna");
  await eraseLater("anna");
  await eraseLater("bruno");
  isLocked = true;
  await assert.rejects(eraseDeparted());
  isLocked = false;
  await eraseDeparted();
  assert.deepEqual(erased, ["anna", "bruno"]);
  await eraseDeparted();
  assert.equal(erased.length, 2);
});

test("l'uscita da un'altra scheda riapre anche questa; il rinnovo della sessione no", async () => {
  await import("./departure.web");
  const { SESSION_KEY } = await import("./storage");
  const change = (key: string, oldValue: string | null, newValue: string | null) =>
    listeners.forEach((f) => f({ key, oldValue, newValue }));
  change(SESSION_KEY, "vecchia", "nuova");
  change("theme", "dark", null);
  assert.deepEqual(reopened, []);
  change(SESSION_KEY, "vecchia", null);
  assert.deepEqual(reopened, ["/"]);
});
