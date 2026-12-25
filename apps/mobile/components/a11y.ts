// Stato dei pulsanti per i lettori di schermo. Il telefono legge `accessibilityState`; il browser lo
// ignora e vuole un attributo `aria-*`, diverso secondo il significato.

/** Scelta che resta attiva: filtri, lingua, tema. */
export const pressedState = (selected: boolean) => ({
  accessibilityState: { selected },
  "aria-pressed": selected,
});

/** Elemento di un elenco mostrato ora. Gli altri tacciono: altrimenti ogni carta direbbe «non premuta». */
export const currentState = (selected: boolean) => ({
  accessibilityState: { selected },
  "aria-current": selected || undefined,
});
