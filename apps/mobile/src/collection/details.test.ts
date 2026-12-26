import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { before, beforeEach, mock, test } from "node:test";

// SQLite vero, quello di Node; e' simulata solo la rete.
const files = new Map<string, DatabaseSync>();
mock.module("expo-sqlite", {
  namedExports: {
    openDatabaseAsync: async (name: string) => {
      const sqlite = files.get(name) ?? new DatabaseSync(":memory:");
      files.set(name, sqlite);
      return {
        execAsync: async (sql: string) => sqlite.exec(sql),
        getAllAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).all(...args),
        runAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).run(...args),
      };
    },
  },
});

const image = (side: string) => ({ small: `https://cards.scryfall.io/small/${side}/a/b/x.jpg` });
const known: Record<string, object> = {
  bolt: { id: "stampa", oracle_id: "bolt", name: "Lightning Bolt", mana_cost: "{R}", type_line: "Instant", oracle_text: "3 danni", colors: ["R"], color_identity: ["R"], cmc: 1, image_uris: image("front") },
  delver: {
    name: "Delver of Secrets // Insectile Aberration",
    type_line: "Creature — Human Wizard // Creature — Human Insect",
    card_faces: [
      { name: "Delver of Secrets", mana_cost: "{U}", type_line: "Creature — Human Wizard", oracle_text: "a", power: "1", toughness: "1", colors: ["U"], image_uris: image("front") },
      { name: "Insectile Aberration", mana_cost: "", type_line: "Creature — Human Insect", oracle_text: "Flying", power: "3", toughness: "2", colors: ["U"], image_uris: image("back") },
    ],
  },
  giant: {
    name: "Bonecrusher Giant // Stomp",
    type_line: "Creature — Giant // Instant — Adventure",
    colors: ["R"],
    image_uris: image("front"),
    card_faces: [
      { name: "Bonecrusher Giant", mana_cost: "{2}{R}", type_line: "Creature — Giant", power: "4", toughness: "3" },
      { name: "Stomp", mana_cost: "{1}{R}", type_line: "Instant — Adventure" },
    ],
  },
  // Come risponde Scryfall per una terra.
  torre: { oracle_id: "torre", name: "Command Tower", type_line: "Land", produced_mana: ["B", "G", "R", "U", "W"] },
  teferi: { name: "Teferi", mana_cost: "{3}{W}{U}", type_line: "Legendary Planeswalker — Teferi", loyalty: "4", colors: ["U", "W"] },
};
let asked: string[][] = [];
mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
  const ids: { oracle_id: string }[] = JSON.parse(String(init.body)).identifiers;
  asked.push(ids.map((i) => i.oracle_id).sort());
  return Response.json({
    data: ids.flatMap((i) => known[i.oracle_id] ?? []),
    not_found: ids.filter((i) => !known[i.oracle_id]),
  });
});

let details: typeof import("./details");
const signal = new AbortController().signal;
const own = (user: string, ...ids: string[]) => {
  const db = files.get(`koollector-${user}.db`)!;
  for (const id of ids) {
    db.prepare("INSERT INTO owned_cards(collection_id, card_id, name, quantity, updated_at, oracle_id) VALUES ('c', ?, ?, 1, '2026', ?)").run(id, id, id);
  }
};

before(async () => {
  details = await import("./details");
});
beforeEach(() => {
  asked = [];
});

test("costo, testo e valori restano sul telefono, anche per due facce o due lati", async () => {
  await details.listDetails("anna");
  own("anna", "bolt", "delver", "giant", "teferi");
  assert.equal(await details.downloadDetails("anna", signal), true);
  const all = await details.listDetails("anna");

  assert.deepEqual(all.get("bolt"), {
    oracleId: "bolt",
    colors: "R",
    identity: "R",
    manaValue: 1,
    produces: "",
    typeLine: "Instant",
    faces: [{ name: "Lightning Bolt", manaCost: "{R}", typeLine: "Instant", text: "3 danni", stats: "" }],
    twoSided: false,
    imageUrl: image("front").small,
  });
  const delver = all.get("delver")!;
  assert.deepEqual([delver.twoSided, delver.faces!.map((f) => f.stats)], [true, ["1/1", "3/2"]]);
  const giant = all.get("giant")!;
  assert.deepEqual([giant.twoSided, giant.faces!.map((f) => f.manaCost)], [false, ["{2}{R}", "{1}{R}"]]);
  assert.equal(all.get("teferi")!.faces![0].stats, "4");

  assert.equal(await details.downloadDetails("anna", signal), false);
  assert.equal(asked.length, 1);
});

test("scarica anche carte non possedute; una sconosciuta a Scryfall si chiede una volta sola", async () => {
  await details.listDetails("bruno");
  own("bruno", "bolt");
  await details.downloadDetails("bruno", signal, ["bolt", "delver", "ignota"]);
  assert.deepEqual(asked, [["bolt", "delver", "ignota"]]);
  assert.deepEqual((await details.listDetails("bruno")).get("ignota")!.faces, []);
  assert.equal(await details.downloadDetails("bruno", signal, ["delver", "ignota"]), false);
});

test("una carta sola si scarica senza le altre", async () => {
  assert.equal(await details.getDetails("carla", "teferi"), null);
  own("carla", "bolt");
  const teferi = await details.fetchDetails("carla", "teferi", signal);
  assert.deepEqual(asked, [["teferi"]]);
  assert.deepEqual(await details.getDetails("carla", "teferi"), teferi);
});

test("un archivio della 1.3.0 conserva colori e tipi e si completa da solo", async () => {
  const old = new DatabaseSync(":memory:");
  old.exec(`CREATE TABLE card_details (oracle_id TEXT PRIMARY KEY, colors TEXT NOT NULL, type_line TEXT NOT NULL);
    INSERT INTO card_details VALUES ('bolt', 'R', 'Instant')`);
  files.set("koollector-vecchio.db", old);
  const before = (await details.listDetails("vecchio")).get("bolt")!;
  assert.deepEqual([before.colors, before.typeLine, before.faces], ["R", "Instant", null]);

  own("vecchio", "bolt");
  await details.downloadDetails("vecchio", signal);
  assert.equal((await details.listDetails("vecchio")).get("bolt")!.faces![0].manaCost, "{R}");

  files.set("koollector-riavvio.db", old); // stesso file, avvio successivo
  assert.equal((await details.listDetails("riavvio")).get("bolt")!.faces!.length, 1);
});

test("il mana prodotto si completa solo per le carte chieste, anche in un archivio precedente", async () => {
  const old = new DatabaseSync(":memory:");
  old.exec(`CREATE TABLE card_details (oracle_id TEXT PRIMARY KEY, colors TEXT NOT NULL, type_line TEXT NOT NULL, faces TEXT, two_sided INTEGER, image_url TEXT, identity TEXT, mana_value REAL);
    INSERT INTO card_details VALUES ('torre', '', 'Land', '[]', 0, NULL, '', 0), ('bolt', 'R', 'Instant', '[]', 0, NULL, 'R', 1)`);
  files.set("koollector-prima.db", old);
  await details.listDetails("prima");
  own("prima", "torre", "bolt");
  assert.equal(await details.downloadDetails("prima", signal), false); // le altre non si riscaricano
  assert.equal((await details.savedMana("prima", ["torre"])).size, 0);
  await details.downloadMana("prima", ["torre", "ignota"], signal);
  assert.deepEqual(asked, [["ignota", "torre"]]);
  assert.deepEqual([...(await details.savedMana("prima", ["torre", "ignota", "bolt"]))].sort(), [["ignota", ""], ["torre", "BGRUW"]]);
});
