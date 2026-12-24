import { oklchToHex } from "../theme/oklch";
import type { Deck } from "./store";

export type DeckTint = { background: string; text: string; muted: string; accent: string };

/**
 * Colori ricavati dall'illustrazione del comandante, come nei report: `h` e' la tinta del fondo, `k`
 * quella d'accento, `s` quanto e' colorata l'immagine. La luminosita' segue il tema scelto.
 */
export function deckTint({ h, k, s }: Deck["tinta"], isDark: boolean): DeckTint {
  const c = Math.min(0.075, 0.03 + s * 0.16);
  return isDark
    ? {
        background: oklchToHex(0.27, c * 1.3, h),
        text: oklchToHex(0.96, 0.015, h),
        muted: oklchToHex(0.82, 0.035, h),
        accent: oklchToHex(0.84, 0.13, k),
      }
    : {
        background: oklchToHex(0.92, c * 0.7, h),
        text: oklchToHex(0.22, 0.04, h),
        muted: oklchToHex(0.4, 0.05, h),
        accent: oklchToHex(0.4, 0.13, k),
      };
}
