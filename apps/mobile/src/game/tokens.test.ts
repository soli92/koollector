import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mock, test } from "node:test";

import type { SavedDeck } from "../decks/store";
import {
  addToken, attack, duplicateTokens, EMPTY_BOARD, endTurn, keyOf, mainUse, markTokens, newTurn, readBoard,
  removeTokens, searchWords, statsOf, strengthenAll, summaryOf, tapTokens, untapTokens, type Board, type Token,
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

const token = (name: string, stats = "2/2", text = "", typeLine = "Creature"): Token => ({
  oracleId: name, sides: [{ name, typeLine, text, stats, imageUrl: null }],
});
const zombies = (count: number) => addToken(EMPTY_BOARD, token("Zombie"), count);
const first = (board: Board) => keyOf(board.groups[0]);
/** Forza e costituzione, pronti, appena entrati, tappati. */
const look = (board: Board) => board.groups.map((g) => [statsOf(g), g.ready, g.fresh, g.tapped].join(" "));

test("i token entrano non pronti, salvo rapidita'; al nuovo turno sono pronti", () => {
  let board = addToken(zombies(2), token("Zombie"));
  board = addToken(board, token("Elemental", "3/1", "Trample, haste"), 2);
  board = addToken(board, token("Zombie"), 1, true); // la copia di una carta resta a parte
  assert.deepEqual(look(board), ["2/2 0 3 0", "3/1 2 0 0", "2/2 0 1 0"]);
  assert.deepEqual(look(newTurn(board)), ["2/2 3 0 0", "3/1 2 0 0", "2/2 1 0 0"]);
  const other = token("Chief", "1/1", "Other creatures you control have haste.");
  assert.deepEqual(look(addToken(EMPTY_BOARD, other)), ["1/1 0 1 0"]);
});

test("si agisce su alcuni: il gruppo si divide e si riunisce da solo", () => {
  let board = newTurn(zombies(4));
  const all = first(board);
  const marked = markTokens(board, all, 1, { plus: 1 });
  assert.deepEqual(look(marked.board), ["2/2 3 0 0", "3/3 1 0 0"]);
  assert.equal(marked.key, keyOf(marked.board.groups[1]));
  const back = markTokens(marked.board, marked.key, 1, { plus: 0 });
  assert.deepEqual(look(back.board), ["2/2 4 0 0"]);
  assert.equal(back.key, all);
  board = tapTokens(board, all, 3);
  assert.deepEqual(look(board), ["2/2 1 0 3"]);
  assert.deepEqual(look(untapTokens(board, all, 2)), ["2/2 3 0 1"]);
  assert.deepEqual(look(removeTokens(board, all, 2)), ["2/2 1 0 1"]); // prima chi ha attaccato
  assert.deepEqual(look(removeTokens(board, all, 9)), []);
  assert.deepEqual(look(duplicateTokens(marked.board, marked.key, 2)), ["2/2 3 2 0", "3/3 1 0 0"]);
});

test("attaccano solo i pronti; cautela non tappa, difensore non attacca", () => {
  let board = newTurn(zombies(2));
  board = addToken(board, token("Zombie"));
  board = addToken(board, token("Angel", "4/4", "Flying, vigilance"));
  board = addToken(board, token("Wall", "0/4", "Defender"));
  board = addToken(newTurn(board), token("Treasure", "", "{T}, Sacrifice this token: Add one mana.", "Artifact — Treasure"));
  board = addToken(board, token("Zombie"));
  assert.deepEqual(summaryOf(board), { count: 7, ready: 4, power: 10, isMore: false });
  board = attack(board);
  assert.deepEqual(look(board), ["2/2 0 1 3", "4/4 1 0 0", "0/4 1 0 0", " 0 1 0"]);
});

test("il bonus vale per chi c'e' gia' e finisce con il turno", () => {
  let board = strengthenAll(newTurn(zombies(2)), { bonus: 1 });
  board = addToken(board, token("Zombie"));
  assert.deepEqual(look(board), ["3/3 2 0 0", "2/2 0 1 0"]);
  board = endTurn(board);
  assert.deepEqual([look(board), board.ended], [["2/2 2 1 0"], true]);
  assert.equal(newTurn(board).ended, false);
});

test("senza costituzione si muore; chi e' stampato 0/0 aspetta i segnalini", () => {
  let board = addToken(zombies(2), token("Army", "0/0"));
  board = addToken(board, token("Spirit", "1/1"));
  board = addToken(board, token("Treasure", "", "", "Artifact"));
  assert.deepEqual(look(strengthenAll(board, { plus: -1 })), ["1/1 0 2 0", "-1/-1 0 1 0", " 0 1 0"]);
  assert.deepEqual(look(markTokens(board, first(board), 1, { plus: -2 }).board)[0], "2/2 0 1 0");
});

test("la forza variabile resta come stampata e non si somma", () => {
  const board = newTurn(addToken(zombies(1), token("Shark", "*/*")));
  const { board: marked } = markTokens(board, keyOf(board.groups[1]), 1, { plus: 2 });
  assert.equal(statsOf(marked.groups[1]), "*/*");
  assert.deepEqual(summaryOf(marked), { count: 2, ready: 2, power: 2, isMore: true });
});

test("l'uso principale: creature, artefatti da consumare, emblemi", () => {
  const use = (...args: Parameters<typeof token>) => mainUse(addToken(EMPTY_BOARD, token(...args)).groups[0]);
  assert.equal(use("Zombie"), "tap");
  assert.equal(use("Clue", "", "{2}, Sacrifice this token: Draw a card.", "Artifact — Clue"), "spend");
  assert.equal(use("Powerstone", "", "{T}: Add {C}.", "Artifact — Powerstone"), "tap");
  assert.equal(use("Emblem", "", "Creatures you control get +1/+1.", "Emblem — Elspeth"), null);
});

test("un campo salvato prima della 1.9.0 si legge ancora", () => {
  const old = { id: "a", token: token("Zombie"), isCopy: false, side: 0, count: 3, tapped: 1, plus: 1, other: 0 };
  const board = readBoard({ deckId: "d", groups: [old, { ...old, id: "b", count: 1, tapped: 0 }] });
  assert.deepEqual([look(board), board.ended, board.deckId], [["3/3 3 0 1"], false, "d"]);
  assert.deepEqual(readBoard(board), board);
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
  const board = addToken({ ...EMPTY_BOARD, deckId: "d" }, tokens[2]);
  await saveBoard("u", board);
  assert.deepEqual(await loadBoard("u"), board);
});
