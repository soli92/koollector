import * as SecureStore from "expo-secure-store";

const SESSION_KEY = "koollector_session";

export type Session = {
  jwt: string;
  expiresAt: string;
  user: { id: string; displayName: string; email: string };
};

export async function saveSession(session: Session): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

/** Restituisce null se la sessione manca, e' illeggibile o e' scaduta. */
export async function loadSession(): Promise<Session | null> {
  const raw = await SecureStore.getItemAsync(SESSION_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as Session;
    return Date.parse(session.expiresAt) > Date.now() ? session : null;
  } catch {
    return null;
  }
}

export async function loadJwt(): Promise<string | null> {
  return (await loadSession())?.jwt ?? null;
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY);
}
