import React, { createContext, useContext, useEffect, useState } from "react";

import { apolloClient } from "../graphql/client";
import { signOutFromGoogle } from "./google";
import { clearSession, loadSession, saveSession, type Session } from "./storage";

type AuthContextValue = {
  /** true finche' non si sa se c'e' una sessione salvata. */
  isLoading: boolean;
  session: Session | null;
  signIn: (session: Session) => Promise<void>;
  signOut: () => Promise<void>;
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

  async function signOut() {
    await clearSession();
    setSession(null);
    // La sessione koollector e' gia' chiusa: un errore di Google qui non deve bloccare l'uscita.
    await signOutFromGoogle().catch((e) => console.warn("signOutFromGoogle", e));
    await apolloClient.clearStore();
  }

  return (
    <AuthContext.Provider value={{ isLoading, session, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth va usato dentro AuthProvider");
  return value;
}
