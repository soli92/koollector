import * as SecureStore from "expo-secure-store";

const SESSION_KEY = "koollector_session";

export type Session = {
  jwt: string;
  expiresAt: string;
  user: { id: string; displayName: string; email: string };
};

export const GUEST_ID = "guest";

/** Uso senza account: ha un archivio locale come gli altri, ma nulla va al server. */
export const GUEST: Session = {
  jwt: "guest",
  expiresAt: "1970-01-01T00:00:00.000Z",
  user: { id: GUEST_ID, displayName: "", email: "" },
};
export const isGuest = (session: Session) => session.user.id === GUEST_ID;

export async function saveSession(session: Session): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

/** Il token vale ancora almeno un minuto: abbastanza per una sincronizzazione. */
export const isFresh = (session: Session): boolean =>
  Date.parse(session.expiresAt) > Date.now() + 60_000;

/**
 * Restituisce null se la sessione manca o e' illeggibile. Una sessione scaduta resta valida per
 * aprire l'archivio locale senza rete; per parlare con il server va prima rinnovata.
 */
export async function loadSession(): Promise<Session | null> {
  const raw = await SecureStore.getItemAsync(SESSION_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as Session;
    return session?.jwt && session.expiresAt && session.user?.id ? session : null;
  } catch {
    return null;
  }
}

export async function loadJwt(): Promise<string | null> {
  const session = await loadSession();
  return session && isFresh(session) ? session.jwt : null;
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY);
}
