import tokens from "@soli92/solids/tokens";
import { t } from "../i18n/t";

/** I temi di SoliDS nell'ordine della schermata: prima i due di base, poi per nome. */
export const THEME_LABELS = {
  light: t`Chiaro`,
  dark: t`Scuro`,
  "captain-america": "Capitan America",
  cyberpunk: "Cyberpunk",
  fantasy: "Fantasy",
  "90s-party": t`Festa anni ’90`,
  ichigo: "Ichigo",
  inuyasha: "Inuyasha",
  sasuke: "Sasuke",
  steampunk: "Steampunk",
  vegeta: "Vegeta",
  zoro: "Zoro",
};
export type ThemeId = keyof typeof THEME_LABELS;
export const THEME_IDS = Object.keys(THEME_LABELS) as ThemeId[];
export const isThemeId = (id: string | null): id is ThemeId => id !== null && id in THEME_LABELS;

type Font = { regular: string; bold: string };

/** Caratteri inclusi nell'app (vedi app.json). Chi non e' in elenco diventa quello di sistema. */
const FONTS: Record<string, Font> = {
  Inter: { regular: file("Inter_400Regular"), bold: file("Inter_600SemiBold") },
  "Space Grotesk": { regular: file("SpaceGrotesk_400Regular"), bold: file("SpaceGrotesk_600SemiBold") },
  "Source Serif 4": { regular: file("SourceSerif4_400Regular"), bold: file("SourceSerif4_600SemiBold") },
  "Libre Baskerville": { regular: file("LibreBaskerville_400Regular"), bold: file("LibreBaskerville_700Bold") },
  Merriweather: { regular: file("Merriweather_400Regular"), bold: file("Merriweather_700Bold") },
  // Solo per i titoli.
  "DM Sans": title("DMSans_700Bold"),
  Oswald: title("Oswald_600SemiBold"),
  "Russo One": title("RussoOne_400Regular"),
  Orbitron: title("Orbitron_700Bold"),
  Cinzel: title("Cinzel_700Bold"),
  "Bebas Neue": title("BebasNeue_400Regular"),
  "Crimson Text": title("CrimsonText_700Bold"),
  Rajdhani: title("Rajdhani_700Bold"),
};

function title(name: string): Font {
  return { regular: file(name), bold: file(name) };
}

/**
 * iOS vuole il nome scritto dentro il carattere (Inter-Regular), Android quello del file. Nel browser
 * serve anche che cosa usare finche' il file non arriva.
 */
export function file(name: string, os = process.env.EXPO_OS): string {
  if (os === "web") return `${name}, system-ui, sans-serif`;
  return os === "ios" ? name.replace(/_\d+/, "-") : name;
}

/** Il primo carattere dell'elenco CSS: «'Inter', ui-sans-serif, …». */
export const firstFamily = (css: string) => css.split(",")[0].replace(/['"]/g, "").trim();
export const isBundled = (family: string) => family in FONTS;

function createTheme(id: ThemeId) {
  const { color, font, corner } = tokens.themes[id];
  const role = color.role;
  return {
    id,
    label: THEME_LABELS[id],
    isDark: luminance(role.surface) < 0.2,
    colors: {
      background: role.surface,
      text: role["on-surface"],
      muted: role["on-surface-variant"],
      primary: role.primary,
      onPrimary: role["on-primary"],
      selected: role["secondary-container"],
      onSelected: role["on-secondary-container"],
      error: role.error,
      /** Bordo di campi e pulsanti. */
      outline: role.outline,
      /** Riga che separa gli elementi di un elenco. */
      divider: role["outline-variant"],
      /** Fondo della barra di navigazione. */
      container: role["surface-container"],
    },
    /** undefined: carattere di sistema. */
    body: FONTS[firstFamily(font.body)] as Font | undefined,
    heading: FONTS[firstFamily(font.heading)] as Font | undefined,
    radius: parseInt(corner.medium, 10),
  };
}
export type Theme = ReturnType<typeof createTheme>;

export const THEMES = Object.fromEntries(THEME_IDS.map((id) => [id, createTheme(id)])) as Record<
  ThemeId,
  Theme
>;

/** Luminanza relativa WCAG, da 0 a 1. */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
