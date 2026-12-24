import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

mock.module("expo-crypto", { namedExports: { randomUUID: () => "" } });
mock.module("expo-sqlite", { namedExports: { openDatabaseAsync: async () => null } });

const print = (name: string, set: string, cn: string, lang = "en", printed_name?: string) => ({
  id: `${set}-${cn}-${lang}`, oracle_id: `o-${name}`, name, printed_name, set, set_name: set, collector_number: cn, lang,
});
const DB = [
  print("Mugato", "trk", "208", "it", "Mugato"),
  print("Sickbay", "trk", "268", "it", "Infermeria"),
  print("Lightning Bolt", "m10", "146", "it", "Fulmine"),
  print("Lightning Bolt", "m11", "149", "it", "Fulmine"),
  print("Wall", "xxx", "1"),
];
let online = true;
let calls = 0;
mock.method(globalThis, "fetch", async (input: string) => {
  calls++;
  if (!online) throw new TypeError("Network request failed");
  const url = new URL(input);
  const path = url.pathname.split("/").slice(2).map(decodeURIComponent);
  if (path[0] === "search") {
    const [, oracle, lang] = /oracleid:(.+) lang:(\w+)/.exec(url.searchParams.get("q")!)!;
    return Response.json({ data: DB.filter((c) => c.oracle_id === oracle && c.lang === lang) });
  }
  const fuzzy = url.searchParams.get("fuzzy")?.toLowerCase();
  const card = DB.find((c) =>
    fuzzy
      ? [c.name, c.printed_name].some((n) => n?.toLowerCase() === fuzzy)
      : c.set === path[0] && c.collector_number === path[1] && c.lang === path[2]
  );
  return card ? Response.json(card) : new Response("{}", { status: 404 });
});
beforeEach(() => { online = true; calls = 0; });

const scan = async (...texts: string[]) => {
  const { identify } = await import("./identify");
  const match = await identify(texts.map((text, i) => ({ text, top: i * 10 })));
  return match && [match.card.cardId, match.sure];
};

test("riga in basso: numero, set, lingua", async () => {
  const { readPrint } = await import("./identify");
  const read = (...t: string[]) => {
    const { prints, number } = readPrint(t.map((text, top) => ({ text, top })));
    return [prints[0]?.setCode, prints[0]?.lang, number].join(" ");
  };
  assert.equal(read("2/2", "U 0208", "TRK • IT CHUCK LUKACS", "™ & © 2026 Wizards of the Coast"), "trk it 208");
  assert.equal(read("U O2l8", "TRK", "• IT", "© 2026 CBS."), "trk it 218");
  assert.equal(read("FRC EN JONAS DE RO"), "frc en ");
  assert.equal(read("TRC • EN JONAS DE RO", "R 0024"), "trc en 24");
  assert.equal(read("001/302 C", "NEO • JP"), "neo ja 1");
  assert.equal(read("10/10", "Pesca due carte."), "  ");
});

test("il nome conferma set e numero, con una sola richiesta", async () => {
  assert.deepEqual(await scan("Muqato 3", "U 0208", "TRK • IT"), ["trk-208-it", true]);
  assert.equal(calls, 1);
});

test("senza nome la carta va controllata; un nome di un altro set non la smentisce", async () => {
  assert.deepEqual(await scan("Wall", "U 0268", "TRK • IT"), ["trk-268-it", false]);
});

test("numero letto male: vince il nome, se la carta e' dello stesso set", async () => {
  assert.deepEqual(await scan("Mugato", "U 0268", "TRK • IT"), ["trk-208-it", true]);
});

test("solo il nome: edizione dal set o dal numero, altrimenti da scegliere", async () => {
  assert.deepEqual(await scan("Fulmine", "Istantaneo", "146/249"), ["m10-146-it", true]);
  assert.deepEqual(await scan("Fulmine", "M11 • IT"), ["m11-149-it", true]);
  assert.deepEqual(await scan("Fulmine", "Istantaneo"), ["o-Lightning Bolt", true]);
});

test("nulla di leggibile; senza rete e' un errore, non una carta sconosciuta", async () => {
  assert.equal(await scan(), null);
  assert.equal(await scan("???", "a"), null);
  online = false;
  await assert.rejects(scan("Mugato"));
});
