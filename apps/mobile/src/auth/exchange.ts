import { API_URL } from "../config";
import type { Session } from "./storage";

/**
 * Scambia il token del provider con una sessione koollector; al primo ingresso crea l'account.
 * Con `renew` non lo crea: restituisce null se nel frattempo e' stato eliminato.
 */
export async function exchangeIdToken(
  provider: "google" | "apple",
  idToken: string,
  renew: true
): Promise<Session | null>;
export async function exchangeIdToken(
  provider: "google" | "apple",
  idToken: string
): Promise<Session>;
export async function exchangeIdToken(
  provider: "google" | "apple",
  idToken: string,
  renew = false
): Promise<Session | null> {
  const response = await fetch(`${API_URL}/auth/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider, idToken, renew }),
  });
  if (renew && response.status === 404) return null;
  if (!response.ok) throw new Error(`auth/exchange: HTTP ${response.status}`);

  const { jwt, expiresAt, user } = (await response.json()) as Session;
  return { jwt, expiresAt, user };
}
