import assert from "node:assert/strict";
import { test } from "node:test";

import { oklchToHex } from "../theme/oklch";
import { luminance, THEMES } from "../theme/themes";
import { deckTint } from "./deckTint";

// Le tinte dei sette mazzi del 2026-12-22, piu' gli estremi.
const TINTS = [
  { h: 63, k: 247, s: 0.249 },
  { h: 224, k: 14, s: 0.095 },
  { h: 201, k: 353, s: 0.335 },
  { h: 212, k: 76, s: 0.343 },
  { h: 76, k: 4, s: 0.26 },
  { h: 212, k: 63, s: 0.162 },
  { h: 224, k: 36, s: 0.082 },
  ...Array.from({ length: 24 }, (_, i) => ({ h: i * 15, k: (i * 15 + 180) % 360, s: 1 })),
];

const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test("OKLCH in sRGB: valori noti e colori che sRGB non ha", () => {
  assert.equal(oklchToHex(1, 0, 0), "#ffffff");
  assert.equal(oklchToHex(0, 0, 0), "#000000");
  assert.equal(oklchToHex(0.627955, 0.257683, 29.2339), "#ff0000");
  assert.equal(oklchToHex(0.452014, 0.313214, 264.052), "#0000ff");
  assert.match(oklchToHex(0.8, 0.4, 150), /^#[0-9a-f]{6}$/);
});

test("testi leggibili su ogni tinta e in ogni tema", () => {
  for (const { id, isDark } of Object.values(THEMES)) {
    for (const tint of TINTS) {
      const { background, ...texts } = deckTint(tint, isDark);
      for (const [name, color] of Object.entries(texts)) {
        const ratio = contrast(color, background);
        assert.ok(ratio >= 4.5, `${id} ${JSON.stringify(tint)} ${name}: ${ratio.toFixed(2)}`);
      }
    }
  }
});
