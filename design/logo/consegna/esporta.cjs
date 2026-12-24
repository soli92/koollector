// F6: dai master SVG alle immagini dell'app. Uso: node esporta.cjs (serve playwright con Chromium).
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const BG = "#6A1B3F", MARK = "#FFF1F5", DOT = "#FF9A6B"; // Vinaccia
const OUT = path.join(__dirname, "../../../apps/mobile/assets/images");
const svg = (name) => fs.readFileSync(path.join(__dirname, `../master/svg/${name}.svg`), "utf8");

/** share: lato del segno (24 u) rispetto al lato dell'immagine. */
const square = (file, size, share, { bg = "transparent", mark = MARK, dot = DOT, name = "mark" } = {}) => ({
  file, w: size, h: size,
  html: `<div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:${bg};color:${mark};--koollector-dot:${dot}"><div style="width:${size * share}px">${svg(name)}</div></div>`,
});
/** Dentro l'app il logo e' in due strati, che prendono i colori del tema. */
const layer = (file, w, color, dot, name = "logo-soli-verticale", h = Math.round((w * 64) / 84.24)) => ({
  file, w, h,
  html: `<div style="width:${w}px;color:${color};--koollector-dot:${dot}">${svg(name)}</div>`,
});

const files = [
  square("icon.png", 1024, 0.64, { bg: BG }),
  // Android ritaglia l'icona: si vedono 72 dp su 108, e il cerchio sempre visibile e' di 66.
  square("android-icon-foreground.png", 1024, 0.48),
  square("android-icon-monochrome.png", 1024, 0.48, { mark: "#fff", dot: "#fff" }),
  square("splash-icon.png", 1024, 0.6),
  { file: "favicon.png", w: 48, h: 48, html: `<div style="width:48px;height:48px;border-radius:10px;background:${BG};color:${MARK};--koollector-dot:${DOT};display:grid;place-items:center"><div style="width:32px;height:32px">${svg("mark-32")}</div></div>` },
  layer("logo.png", 936, "#000", "transparent"),
  layer("logo-dot.png", 936, "transparent", "#000"),
  layer("mark.png", 448, "#000", "transparent", "mark", 448),
  layer("mark-dot.png", 448, "transparent", "#000", "mark", 448),
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const { file, w, h, html } of files) {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<style>*{margin:0}svg{display:block;width:100%;height:auto}</style>${html}`);
    await page.screenshot({ path: path.join(OUT, file), omitBackground: true });
  }
  await browser.close();
})();
