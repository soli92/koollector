import assert from "node:assert/strict";
import { mock, test } from "node:test";

const saved = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  },
});

const erased: string[] = [];
let isLocked = false;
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
