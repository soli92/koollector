import assert from "node:assert/strict";
import { test } from "node:test";

type Request = (lock: object | null) => unknown;

test("la prima scheda apre l'archivio, la seconda aspetta e subentra quando l'altra lo lascia", async () => {
  const waiting: Request[] = [];
  let isTaken = false;
  let reloaded = 0;
  const stub = {
    navigator: {
      locks: {
        request: async (_: string, a: { ifAvailable: true } | Request, b?: Request) => {
          if (typeof a === "function") waiting.push(a);
          else if (isTaken) b!(null);
          else {
            isTaken = true;
            b!({});
          }
        },
      },
    },
    window: { location: { reload: () => void reloaded++ } },
  };
  for (const [name, value] of Object.entries(stub))
    Object.defineProperty(globalThis, name, { value, configurable: true });
  const channels: { onmessage?: () => void }[] = [];
  Object.assign(globalThis, {
    BroadcastChannel: class {
      onmessage?: () => void;
      constructor() {
        channels.push(this);
      }
      postMessage() {
        channels.forEach((c) => c !== this && c.onmessage?.());
      }
      close() {}
    },
  });
  const { askForArchive, holdArchive } = await import("./tabLock");
  const events: string[] = [];
  const open = (tab: string) =>
    holdArchive(
      () => events.push(`${tab} usa`),
      () => events.push(`${tab} aspetta`)
    );
  open("A");
  open("B");
  assert.deepEqual(events, ["A usa", "B aspetta"]);
  askForArchive();
  assert.equal(reloaded, 1);
  void waiting[0]({}); // il browser da' il blocco a B
  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.deepEqual(events, ["A usa", "B aspetta", "B usa"]);
});
