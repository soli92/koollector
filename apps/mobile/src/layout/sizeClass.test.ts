import assert from "node:assert/strict";
import { test } from "node:test";

import { columnsFor, hasPanel, inRows, sizeClass } from "./sizeClass";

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
  assert.equal(columnsFor(800), 4);
  assert.equal(columnsFor(100), 2);
});
