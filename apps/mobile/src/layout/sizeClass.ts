/**
 * Quanto e' largo lo spazio, non che dispositivo e': vale anche per una finestra ridimensionata.
 * - compact: telefono, barra in basso;
 * - medium: barra laterale;
 * - expanded: anche elenco e dettaglio affiancati;
 * - large: menu con i nomi e carte a griglia.
 */
export type SizeClass = "compact" | "medium" | "expanded" | "large";

export function sizeClass(width: number): SizeClass {
  if (width < 600) return "compact";
  if (width < 840) return "medium";
  return width < 1200 ? "expanded" : "large";
}

export const hasPanel = (size: SizeClass) => size === "expanded" || size === "large";

/** Larghezza del riquadro del dettaglio, accanto all'elenco. */
export const PANEL_WIDTH = 380;
/** Ingombro del menu laterale. */
export const navWidth = (size: SizeClass) =>
  size === "compact" ? 0 : size === "large" ? 232 : 104;

/** Quante carte affiancare nella griglia. */
export const columnsFor = (width: number) => Math.max(2, Math.floor(width / 180));

export function inRows<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size)
  );
}
