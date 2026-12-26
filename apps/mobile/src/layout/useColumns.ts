import { useWindowDimensions } from "react-native";

import { navWidth, sizeClass } from "./sizeClass";

const GAP = 24;

/** Colonne per un elenco di righe a tutta larghezza: una sul telefono, di piu' dove c'e' posto. */
export function useColumns(minWidth = 400) {
  const { width } = useWindowDimensions();
  const available = width - navWidth(sizeClass(width)) - 32;
  const count = Math.max(1, Math.floor((available + GAP) / (minWidth + GAP)));
  return {
    /** Da passare a una `FlatList`, che per cambiare colonne vuole un'altra `key`. */
    list: {
      numColumns: count,
      columnWrapperStyle: count > 1 ? { gap: GAP } : undefined,
    },
    count,
    /** Larghezza di una riga: l'ultima, se e' sola, non si allarga. */
    cell: { width: count > 1 ? (available - GAP * (count - 1)) / count : ("100%" as const) },
  };
}
