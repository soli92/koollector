/**
 * Nel browser la lettura sincrona di SQLite chiede una pagina isolata (COOP e COEP), e quelle
 * intestazioni impedirebbero alla finestra di Google di rispondere: qui basta localStorage.
 */
export const readTheme = (): string | null => globalThis.localStorage?.getItem("theme") ?? null;
export const keepTheme = async (id: string | null): Promise<void> => {
  if (id) localStorage.setItem("theme", id);
  else localStorage.removeItem("theme");
};
