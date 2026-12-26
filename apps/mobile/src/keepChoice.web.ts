/**
 * Nel browser la lettura sincrona di SQLite chiede una pagina isolata (COOP e COEP), e quelle
 * intestazioni impedirebbero alla finestra di Google di rispondere: qui basta localStorage.
 */
export const readChoice = (name: string): string | null =>
  globalThis.localStorage?.getItem(name) ?? null;
export const keepChoice = async (name: string, value: string | null): Promise<void> => {
  if (value) localStorage.setItem(name, value);
  else localStorage.removeItem(name);
};
