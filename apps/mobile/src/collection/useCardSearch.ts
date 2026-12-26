import { useEffect, useState } from "react";

import { searchCards } from "./scryfall";
import { t } from "../i18n/t";

type SearchState = "idle" | "loading" | "done" | "failed";
const MIN_LENGTH = 2;

type Search<T> = (text: string, signal: AbortSignal) => Promise<T[]>;
type Found<T> = { query: string; search: Search<T>; results: T[]; failed: boolean };

/** Cerca su Scryfall mentre si scrive, per nome, in italiano o in inglese. */
export const useCardSearch = (query: string) => useSearch(query, searchCards);

/** `search`: una funzione costante, altrimenti la ricerca riparte a ogni disegno. */
export function useSearch<T>(query: string, search: Search<T>) {
  const [found, setFound] = useState<Found<T>>();
  const wanted = query.trim();

  useEffect(() => {
    if (wanted.length < MIN_LENGTH) return;
    const controller = new AbortController();
    // Una pausa nella digitazione, per non mandare a Scryfall una richiesta per ogni lettera.
    const timer = setTimeout(() => {
      search(wanted, controller.signal)
        .then((results) => setFound({ query: wanted, search, results, failed: false }))
        .catch((e) => {
          if (controller.signal.aborted) return;
          console.warn("search", e);
          setFound({ query: wanted, search, results: [], failed: true });
        });
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [wanted, search]);

  const current = found?.query === wanted && found.search === search ? found : undefined;
  const state: SearchState =
    wanted.length < MIN_LENGTH ? "idle" : !current ? "loading" : current.failed ? "failed" : "done";
  return { state, results: current?.results ?? [] };
}

export function searchLabel(state: SearchState, shown: number): string {
  if (state === "failed") return t`Ricerca non riuscita. Controlla la connessione e riprova.`;
  if (state === "done" && shown === 0) return t`Nessuna carta trovata.`;
  return "";
}
