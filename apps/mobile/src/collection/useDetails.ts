import { useEffect, useState } from "react";

import type { OwnedCard } from "./collection";
import { downloadDetails, listDetails, type Details } from "./details";
import { t } from "../i18n/t";

const NONE: string[] = [];

/**
 * Colori, tipi e testi: quelli mancanti si scaricano quando cambia l'elenco. `others`: altre carte
 * (`oracleId`), da passare come costante.
 */
export function useDetails(userId: string, cards: OwnedCard[] | null, others = NONE) {
  const [known, setKnown] = useState(new Map<string, Details>());
  const [state, setState] = useState<"loading" | "done" | "failed">("loading");

  useEffect(() => {
    if (!cards) return;
    const controller = new AbortController();
    const read = async () => {
      const details = await listDetails(userId);
      if (!controller.signal.aborted) setKnown(details);
    };
    (async () => {
      await read();
      if (await downloadDetails(userId, controller.signal, others)) await read();
      if (!controller.signal.aborted) setState("done");
    })().catch((e) => {
      if (controller.signal.aborted) return;
      console.warn("details", e);
      setState("failed");
    });
    return () => controller.abort();
  }, [userId, cards, others]);

  const isComplete = !cards || cards.every((c) => known.has(c.oracleId));
  const note = isComplete
    ? ""
    : state === "failed"
      ? t`Colori e tipi di alcune carte non sono stati scaricati. Controlla la connessione.`
      : t`Sto scaricando colori e tipi delle carte: i filtri si completano da soli.`;
  return { known, note, state };
}
