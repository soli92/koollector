import assert from "node:assert/strict";
import { test } from "node:test";

import { columnsFor, evenColumns, hasPanel, inRows, sizeClass } from "./sizeClass";

test("la disposizione cambia a 600, 840 e 1200", () => {
  const at = [320, 599, 600, 839, 840, 1199, 1200, 2560].map(sizeClass);
  assert.deepEqual(at, [
    "compact",
    "compact",
    "medium",
    "medium",
    "expanded",
    "expanded",
    "large",
    "large",
  ]);
  assert.deepEqual(at.map(hasPanel), [false, false, false, false, true, true, true, true]);
});

test("griglia: righe complete, l'ultima con cio' che resta", () => {
  assert.deepEqual(inRows([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(inRows([], 3), []);
  assert.equal(columnsFor(800, 180), 4);
  assert.equal(columnsFor(100, 180), 2);
  assert.equal(columnsFor(328, 150), 2);
});

test("i giocatori riempiono la larghezza con righe pari", () => {
  const columns = (count: number, width: number) => evenColumns(count, width, 360, 32);
  assert.deepEqual(
    [2, 4, 6].map((n) => columns(n, 328)),
    [1, 1, 1]
  ); // telefono: mai piu' largo
  assert.deepEqual(
    [2, 3, 4, 5, 6].map((n) => columns(n, 864)),
    [2, 2, 2, 2, 2]
  );
  assert.deepEqual(
    [2, 3, 4, 5, 6].map((n) => columns(n, 1176)),
    [2, 3, 2, 3, 3]
  );
  assert.deepEqual(
    [2, 3, 4, 5, 6].map((n) => columns(n, 1656)),
    [2, 3, 4, 3, 3]
  );
});
