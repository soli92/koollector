import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { mock, test } from "node:test";
import ts from "typescript";

import { en } from "./en";

mock.module("react-native", { namedExports: { Platform: { OS: "android" } } });
mock.module("expo-sqlite", { namedExports: {} });
mock.module("expo-crypto", { namedExports: { randomUUID: () => "" } });

/** Tutte le frasi scritte nel codice con t`…`. */
function phrases(): Set<string> {
  const found = new Set<string>();
  for (const dir of ["app", "components", "src"]) {
    for (const file of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
      if (!/\.tsx?$/.test(file) || file.includes(".test.")) continue;
      const text = readFileSync(`${dir}/${file}`, "utf8");
      const visit = (node: ts.Node) => {
        if (ts.isTaggedTemplateExpression(node) && node.tag.getText() === "t") {
          const { template } = node;
          found.add(
            ts.isNoSubstitutionTemplateLiteral(template)
              ? template.text
              : template.templateSpans.reduce(
                  (all, s, i) => `${all}{${i}}${s.literal.text}`,
                  template.head.text
                )
          );
        }
        ts.forEachChild(node, visit);
      };
      visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
    }
  }
  return found;
}

test("ogni frase ha la traduzione inglese, con gli stessi valori, e nessuna e' di troppo", async () => {
  const { ORDER } = await import("../decks/build");
  const used = new Set([...phrases(), ...ORDER]);
  assert.ok(used.size > 200);
  assert.deepEqual(
    [...used].filter((p) => !(p in en)),
    []
  );
  assert.deepEqual(
    Object.keys(en).filter((p) => !used.has(p)),
    []
  );
  const values = (text: string) => (text.match(/\{\d+\}/g) ?? []).sort().join();
  for (const [it, text] of Object.entries(en)) {
    assert.ok(text.trim(), it);
    assert.equal(values(text), values(it), it);
  }
});

test("i valori prendono il loro posto; quelli assenti non si scrivono", async () => {
  const { LANG, t, translate } = await import("./t");
  assert.equal(LANG, "it"); // i test girano in italiano
  assert.equal(t`Ne hai già ${3}${false}.`, "Ne hai già 3.");
  assert.equal(t`Annulla|modifica`, "Annulla");
  assert.equal(translate("Sconosciuta"), "Sconosciuta");
});
