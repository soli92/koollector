import { useEffect, useState } from "react";

import type { Card } from "./collection";
import { searchCards } from "./scryfall";
import { t } from "../i18n/t";

type SearchState = "idle" | "loading" | "done" | "failed";
const MIN_LENGTH = 2;

/** Cerca su Scryfall mentre si scrive, per nome, in italiano o in inglese. */
export function useCardSearch(query: string) {
  const [found, setFound] = useState<{ query: string; results: Card[]; failed: boolean }>();
  const wanted = query.trim();

  useEffect(() => {
    if (wanted.length < MIN_LENGTH) return;
    const controller = new AbortController();
    // Una pausa nella digitazione, per non mandare a Scryfall una richiesta per ogni lettera.
    const timer = setTimeout(() => {
      searchCards(wanted, controller.signal)
        .then((results) => setFound({ query: wanted, results, failed: false }))
        .catch((e) => {
          if (controller.signal.aborted) return;
          console.warn("searchCards", e);
          setFound({ query: wanted, results: [], failed: true });
        });
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [wanted]);

  const current = found?.query === wanted ? found : undefined;
  const state: SearchState =
    wanted.length < MIN_LENGTH ? "idle" : !current ? "loading" : current.failed ? "failed" : "done";
  return { state, results: current?.results ?? [] };
}

export function searchLabel(state: SearchState, shown: number): string {
  if (state === "failed") return t`Ricerca non riuscita. Controlla la connessione e riprova.`;
  if (state === "done" && shown === 0) return t`Nessuna carta trovata.`;
  return "";
}
