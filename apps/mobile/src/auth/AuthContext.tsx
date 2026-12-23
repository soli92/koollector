import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

import { apolloClient } from "../graphql/client";
import { renewWithGoogle, signOutFromGoogle } from "./google";
import { clearSession, isFresh, loadSession, saveSession, type Session } from "./storage";

/** La sessione e' scaduta e Google non la rinnova da solo: bisogna rientrare. */
export class SessionExpiredError extends Error {}

type AuthContextValue = {
  /** true finche' non si sa se c'e' una sessione salvata. */
  isLoading: boolean;
  session: Session | null;
  signIn: (session: Session) => Promise<void>;
  signOut: () => Promise<void>;
  /** Sessione valida per il server, rinnovata se serve. */
  freshSession: () => Promise<Session>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    loadSession()
      .then(setSession)
      .catch((e) => console.warn("loadSession", e))
      .finally(() => setIsLoading(false));
  }, []);

  async function signIn(next: Session) {
    await saveSession(next);
    setSession(next);
  }

  const freshSession = useCallback(async () => {
    const current = await loadSession();
    if (!current) throw new SessionExpiredError();
    if (isFresh(current)) return current;

    const next = await renewWithGoogle();
    // Nel frattempo si puo' essere usciti, o Google puo' rispondere con un altro account.
    const still = await loadSession();
    if (!next || still?.user.id !== next.user.id) throw new SessionExpiredError();
    await saveSession(next);
    setSession(next);
    return next;
  }, []);

  async function signOut() {
    await clearSession();
    setSession(null);
    // La sessione koollector e' gia' chiusa: un errore di Google qui non deve bloccare l'uscita.
    await signOutFromGoogle().catch((e) => console.warn("signOutFromGoogle", e));
    await apolloClient.clearStore();
  }

  return (
    <AuthContext.Provider value={{ isLoading, session, signIn, signOut, freshSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth va usato dentro AuthProvider");
  return value;
}
