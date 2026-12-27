import { LANG, t } from "../i18n/t";

/** Una modifica alla quantita' di una stampa. */
export type Change = {
  id: string;
  cardId: string;
  oracleId: string;
  name: string;
  setName: string | null;
  collectorNumber: string | null;
  lang: string | null;
  from: number;
  to: number;
  /** Quando e' arrivata online. */
  at: string;
  /** app, access (un accesso alla collezione) oppure null: non registrato. */
  source: string | null;
  accessName: string | null;
};

const copies = (n: number) => (n === 1 ? t`1 copia` : t`${n} copie`);

/** Che cosa e' successo, e chi e' stato se si sa. */
export function describe({ from, to, at, source, accessName }: Change) {
  const what =
    from === 0
      ? t`Aggiunta: ${copies(to)}`
      : to === 0
        ? t`Tolta: prima ${copies(from)}`
        : t`Da ${from} a ${copies(to)}`;
  const time = new Date(at).toLocaleTimeString(LANG, { hour: "2-digit", minute: "2-digit" });
  const who = source === "access" ? t`da «${accessName}»` : source === "app" && t`dall’app`;
  return { what, when: [time, who].filter(Boolean).join(" · ") };
}

/** Un gruppo per giorno, nell'ora locale. L'elenco e' gia' in ordine. */
export function byDay(changes: Change[]): { title: string; data: Change[] }[] {
  const days: { title: string; data: Change[] }[] = [];
  for (const change of changes) {
    const title = new Date(change.at).toLocaleDateString(LANG, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    const last = days.at(-1);
    if (last?.title === title) last.data.push(change);
    else days.push({ title, data: [change] });
  }
  return days;
}
