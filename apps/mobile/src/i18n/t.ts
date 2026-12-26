import { en } from "./en";

/**
 * I testi si scrivono in italiano nel codice, con `t` davanti: t`Ne hai ${n} copie`. In inglese si
 * cerca la stessa frase in `en.ts`, con {0}, {1}… al posto dei valori. Un test controlla che ci siano tutte.
 * Se in inglese la stessa parola cambia col senso, il senso va dopo «|», che non si mostra:
 * t`Annulla|modifica`.
 * La lingua e' quella del telefono all'apertura: italiano, altrimenti inglese.
 */
export const LANG = /^it\b/i.test(Intl.DateTimeFormat().resolvedOptions().locale) ? "it" : "en";

/** Per i testi che arrivano dai dati, come i gruppi di un mazzo. Uno sconosciuto resta com'e'. */
export const translate = (text: string): string => (LANG === "en" && en[text]) || text;

/** Un valore false o assente non si scrive, come in JSX. */
export function t(parts: TemplateStringsArray, ...values: unknown[]): string {
  const text = parts.reduce((all, part, i) => `${all}{${i - 1}}${part}`);
  return translate(text)
    .replace(/\|.*/, "")
    .replace(/\{(\d+)\}/g, (_, i) => {
      const value = values[Number(i)];
      return value === false || value == null ? "" : String(value);
    });
}
