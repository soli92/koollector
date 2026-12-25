/**
 * Nel browser la sessione sta in localStorage: resta dopo aver chiuso la scheda, come sul telefono.
 * Rischio accettato: uno script estraneo eseguito nella pagina potrebbe leggerla. Lo stesso script
 * leggerebbe comunque l'archivio locale; il token dura 24 ore e da solo non si rinnova.
 */
export const getItem = async (key: string): Promise<string | null> => localStorage.getItem(key);
export const setItem = async (key: string, value: string): Promise<void> =>
  localStorage.setItem(key, value);
export const removeItem = async (key: string): Promise<void> => localStorage.removeItem(key);
