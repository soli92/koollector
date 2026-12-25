import { loadGoogle } from "./googleIdentity";
import type { Session } from "./storage";

// Stesse funzioni di `google.ts`. L'accesso passa dal pulsante di Google: `google-button.web.tsx`.

/** Nel browser Google non rinnova senza farsi vedere: si rientra col pulsante, dal Profilo. */
export async function renewWithGoogle(): Promise<Session | null> {
  return null;
}

/** Dopo l'eliminazione dell'account: koollector sparisce anche dalle app collegate a Google. */
export async function disconnectGoogle(email: string): Promise<void> {
  const google = await loadGoogle();
  await new Promise<void>((resolve, reject) => {
    // Google potrebbe non rispondere: l'uscita non deve restare ferma.
    const timer = setTimeout(() => reject(new Error("revoke: nessuna risposta")), 5000);
    google.revoke(email, ({ successful, error }) => {
      clearTimeout(timer);
      if (successful) resolve();
      else reject(new Error(`revoke: ${error}`));
    });
  });
}

/** Nulla da dimenticare: il pulsante fa scegliere l'account ogni volta. */
export async function signOutFromGoogle(): Promise<void> {}
