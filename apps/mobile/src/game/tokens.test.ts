import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mock, test } from "node:test";

import type { SavedDeck } from "../decks/store";
import {
  addToken, changeGroup, EMPTY_BOARD, searchWords, splitGroup, statsOf, untapAll, type Token,
} from "./tokens";

mock.module("expo-sqlite", {
  namedExports: {
    openDatabaseAsync: async () => {
      const sqlite = new DatabaseSync(":memory:");
      return {
        execAsync: async (sql: string) => sqlite.exec(sql),
        getAllAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).all(...args),
        runAsync: async (sql: string, args: any[]) => sqlite.prepare(sql).run(...args),
      };
    },
  },
});

const token = (name: string, stats = "2/2"): Token => ({
  oracleId: name, sides: [{ name, typeLine: "Creature", text: "", stats, imageUrl: null }],
});

test("token uguali stanno insieme; con i segnalini no", () => {
  let board = addToken(addToken(EMPTY_BOARD, token("Zombie"), "a"), token("Zombie"), "b");
  assert.deepEqual(board.groups.map((g) => [g.id, g.count]), [["a", 2]]);
  board = addToken(changeGroup(board, "a", { plus: 1 }), token("Zombie"), "b");
  assert.deepEqual(board.groups.map((g) => [g.id, g.count, statsOf(g)]), [["a", 2, "3/3"], ["b", 1, "2/2"]]);
  board = addToken(board, token("Zombie"), "c", true); // la copia di una carta resta a parte
  assert.equal(board.groups.length, 3);
});

test("i tappati non superano i token; a zero il gruppo esce", () => {
  let board = addToken(addToken(EMPTY_BOARD, token("Zombie"), "a"), token("Zombie"), "a");
  board = changeGroup(board, "a", { tapped: 5 });
  assert.equal(board.groups[0].tapped, 2);
  board = changeGroup(board, "a", { count: 1 });
  assert.equal(board.groups[0].tapped, 1);
  assert.equal(untapAll(board).groups[0].tapped, 0);
  assert.deepEqual(changeGroup(board, "a", { count: 0 }).groups, []);
});

test("separare un token non ne crea e non ne perde", () => {
  let board = changeGroup(addToken(EMPTY_BOARD, token("Zombie"), "a"), "a", { count: 3, tapped: 2 });
  board = splitGroup(board, "a", "b");
  assert.deepEqual(board.groups.map((g) => [g.id, g.count, g.tapped]), [["a", 2, 2], ["b", 1, 0]]);
  board = splitGroup(board, "a", "c"); // tutti tappati
  assert.deepEqual(board.groups.map((g) => [g.id, g.count, g.tapped]), [["a", 1, 1], ["c", 1, 1], ["b", 1, 0]]);
  assert.equal(splitGroup(board, "a", "d").groups.length, 3); // uno solo: nulla da separare
});

test("la forza variabile resta come stampata", () => {
  const board = changeGroup(addToken(EMPTY_BOARD, token("Shark", "*/*"), "a"), "a", { plus: 2 });
  assert.equal(statsOf(board.groups[0]), "*/*");
});

test("i nomi italiani piu' comuni si cercano in inglese", () => {
  assert.deepEqual(searchWords(" Tesoro  Zombie "), ["treasure", "Zombie"]);
});

test("i token di un mazzo: senza doppioni, con le due facce, scaricati una volta sola", async () => {
  const image = (id: string, side = "front") => ({ small: `https://cards.scryfall.io/small/${side}/${id}.jpg` });
  const cards: Record<string, object> = {
    c1: { id: "c1", name: "Uno", all_parts: [
      { id: "c1", component: "combo_piece", type_line: "Sorcery" }, { id: "s1", component: "token", type_line: "Token Creature — Soldier" },
      { id: "c9", component: "combo_piece", type_line: "Creature" }] },
    c2: { id: "c2", name: "Due", all_parts: [
      { id: "s2", component: "token", type_line: "Token Creature — Soldier" }, { id: "i", component: "token", type_line: "Token" },
      { id: "e", component: "combo_piece", type_line: "Emblem — Elspeth" }] },
    s1: { id: "s1", oracle_id: "soldier", name: "Soldier", type_line: "Token Creature — Soldier", power: "1", toughness: "1", image_uris: image("s1") },
    s2: { id: "s2", oracle_id: "soldier", name: "Soldier", type_line: "Token Creature — Soldier", power: "1", toughness: "1", image_uris: image("s2") },
    i: { id: "i", oracle_id: "inc", name: "Incubator // Phyrexian", card_faces: [
      { name: "Incubator", type_line: "Token Artifact — Incubator", image_uris: image("i") },
      { name: "Phyrexian", type_line: "Token Artifact Creature — Phyrexian", power: "0", toughness: "0", image_uris: image("i", "back") }] },
    e: { id: "e", oracle_id: "elspeth", name: "Elspeth Emblem", type_line: "Emblem — Elspeth", image_uris: image("e") },
  };
  let requests = 0;
  mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
    requests++;
    const ids: { id: string }[] = JSON.parse(String(init.body)).identifiers;
    return Response.json({ data: ids.map(({ id }) => cards[id]) });
  });
  const { deckTokens, loadBoard, saveBoard } = await import("./tokenStore");
  const deck = (...ids: string[]) =>
    ({ id: "d", lista: ids.map((cardId) => ({ cardId })), carte: {} }) as unknown as SavedDeck;
  const { signal } = new AbortController();
  const tokens = await deckTokens("u", deck("c1", "c2", "c1"), signal);
  assert.deepEqual(tokens.map((t) => t.oracleId), ["elspeth", "inc", "soldier"]);
  assert.deepEqual(tokens[1].sides.map((s) => [s.name, s.typeLine, s.stats, s.imageUrl]), [
    ["Incubator", "Artifact — Incubator", "", image("i").small],
    ["Phyrexian", "Artifact Creature — Phyrexian", "0/0", image("i", "back").small],
  ]);
  assert.equal(requests, 2);
  assert.deepEqual(await deckTokens("u", deck("c2", "c1"), signal), tokens);
  assert.equal(requests, 2); // stesse carte: bastano quelli salvati
  await deckTokens("u", deck("c1"), signal);
  assert.equal(requests, 4); // il mazzo e' cambiato

  assert.deepEqual(await loadBoard("u"), EMPTY_BOARD);
  const board = addToken({ ...EMPTY_BOARD, deckId: "d" }, tokens[2], "g");
  await saveBoard("u", board);
  assert.deepEqual(await loadBoard("u"), board);
});
