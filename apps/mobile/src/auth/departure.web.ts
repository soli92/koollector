import { eraseDb } from "../db/db";

/**
 * Un browser puo' essere condiviso: chi esce non lascia l'archivio locale a chi viene dopo.
 * La cancellazione si annota prima di uscire e si fa alla riapertura della pagina, quando nessuna
 * lettura o sincronizzazione e' in corso. Se la pagina si chiude a meta', si completa la volta dopo.
 */
export const ERASES_ON_SIGN_OUT: boolean = true;

const KEY = "koollector_departed";
const departed = (): string[] => JSON.parse(localStorage.getItem(KEY) ?? "[]");

export async function eraseLater(userId: string): Promise<void> {
  localStorage.setItem(KEY, JSON.stringify([...new Set([...departed(), userId])]));
}

export async function eraseDeparted(): Promise<void> {
  for (const userId of departed()) {
    await eraseDb(userId);
    localStorage.setItem(KEY, JSON.stringify(departed().filter((id) => id !== userId)));
  }
}

export function restart(): void {
  window.location.replace("/");
}
