import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

import tokens from "@soli92/solids/tokens";
import { firstFamily, isBundled, isThemeId, luminance, THEME_IDS, THEMES } from "./themes";

const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test("ci sono tutti i temi di SoliDS", () => {
  assert.deepEqual([...THEME_IDS].sort(), Object.keys(tokens.themes).sort());
  assert.ok(isThemeId("zoro") && !isThemeId("toString2") && !isThemeId(null));
  assert.deepEqual(THEME_IDS.filter((id) => !THEMES[id].isDark), ["light", "fantasy"]);
});

test("contrasto WCAG AA in ogni tema", () => {
  for (const { id, colors: c } of Object.values(THEMES)) {
    const texts = [[c.text, c.background], [c.muted, c.background], [c.primary, c.background],
      [c.error, c.background], [c.onPrimary, c.primary], [c.onSelected, c.selected],
      [c.text, c.container], [c.muted, c.container]];
    for (const [a, b] of texts) assert.ok(contrast(a, b) >= 4.5, `${id}: ${a} su ${b}`);
    assert.ok(contrast(c.outline, c.background) >= 3, `${id}: bordo`);
  }
});

test("i caratteri dei temi sono inclusi nell'app o di sistema", () => {
  const system = ["ui-sans-serif", "Tahoma"];
  for (const { font } of Object.values(tokens.themes)) {
    for (const family of [font.body, font.heading].map(firstFamily)) {
      assert.ok(isBundled(family) || system.includes(family), family);
    }
  }
  const { plugins } = JSON.parse(readFileSync("app.json", "utf8")).expo;
  const files: string[] = plugins.find((p: string[]) => p[0] === "expo-font")[1].fonts;
  for (const file of files) assert.ok(existsSync(file), file);
  const names = files.map((f) => f.split("/").at(-1)!.replace(".ttf", ""));
  const used = Object.values(THEMES).flatMap(({ body, heading }) => [body?.regular, body?.bold, heading?.bold]);
  assert.deepEqual([...new Set(used.filter(Boolean))].sort(), names.sort());
});

test("su iOS i caratteri hanno il nome scritto nel file", async () => {
  process.env.EXPO_OS = "ios";
  const ios: typeof import("./themes") = await import(["./themes", "ios"].join("?"));
  delete process.env.EXPO_OS;
  assert.equal(THEMES.light.body?.regular, "Inter_400Regular");
  assert.equal(ios.THEMES.light.body?.regular, "Inter-Regular");
  assert.equal(ios.THEMES.light.body?.bold, "Inter-SemiBold");
});
