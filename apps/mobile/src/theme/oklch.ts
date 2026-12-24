/** Da OKLCH a esadecimale: React Native non conosce `oklch()`. `h` in gradi. */
export function oklchToHex(l: number, c: number, h: number): string {
  // Fuori da sRGB si riduce il croma finche' il colore esiste: luminosita' e tinta restano quelle.
  let [low, high] = [0, c];
  if (inGamut(toLinear(l, c, h))) low = c;
  else {
    for (let i = 0; i < 20; i++) {
      const middle = (low + high) / 2;
      if (inGamut(toLinear(l, middle, h))) low = middle;
      else high = middle;
    }
  }
  return (
    "#" +
    toLinear(l, low, h)
      .map((v) => {
        const x = Math.min(1, Math.max(0, v));
        const s = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
        return Math.round(s * 255)
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}

const inGamut = (rgb: number[]) => rgb.every((v) => v >= -1e-4 && v <= 1.0001);

/** OKLab di Björn Ottosson: https://bottosson.github.io/posts/oklab/ */
function toLinear(L: number, c: number, h: number): number[] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
