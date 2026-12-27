import { SessionExpiredError } from "./expired";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

import { apolloClient } from "../graphql/client";
import { deleteDb } from "../db/db";
import { DELETE_ACCOUNT } from "../graphql/sync.gql";
import { eraseDeparted, eraseLater, restart } from "./departure";
import { disconnectGoogle, renewWithGoogle, signOutFromGoogle } from "./google";
import {
  clearSession,
  GUEST,
  isFresh,
  isGuest,
  loadSession,
  saveSession,
  type Session,
} from "./storage";

/** La sessione e' scaduta e Google non la rinnova da solo: bisogna rientrare. */
export { SessionExpiredError };

type AuthContextValue = {
  /** true finche' non si sa se c'e' una sessione salvata. */
  isLoading: boolean;
  /** Anche senza account c'e' una sessione: `isGuest` la riconosce. null: scelta da fare. */
  session: Session | null;
  signIn: (session: Session) => Promise<void>;
  signOut: () => Promise<void>;
  /** Usa l'app senza account: i dati restano su questo dispositivo. */
  continueAsGuest: () => Promise<void>;
  /** Elimina l'account online, poi la copia su questo dispositivo. */
  deleteAccount: () => Promise<void>;
  /** Sessione valida per il server, rinnovata se serve. */
  freshSession: () => Promise<Session>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    // Prima di tutto: chi e' uscito da questo browser non lascia dati. Un errore non blocca l'app,
    // ma blocca il prossimo accesso (vedi signIn).
    eraseDeparted()
      .catch((e) => console.warn("eraseDeparted", e))
      .then(loadSession)
      .then(setSession)
      .catch((e) => console.warn("loadSession", e))
      .finally(() => setIsLoading(false));
  }, []);

  async function signIn(next: Session) {
    await eraseDeparted();
    await saveSession(next);
    setSession(next);
  }

  const continueAsGuest = () => signIn(GUEST);

  const freshSession = useCallback(async () => {
    const current = await loadSession();
    if (!current || isGuest(current)) throw new SessionExpiredError();
    if (isFresh(current)) return current;

    const next = await renewWithGoogle();
    // Nel frattempo si puo' essere usciti, o Google puo' rispondere con un altro account.
    const still = await loadSession();
    if (!next || still?.user.id !== next.user.id) throw new SessionExpiredError();
    await saveSession(next);
    setSession(next);
    return next;
  }, []);

  async function leave(userId: string, forgetGoogle: () => Promise<void>) {
    await eraseLater(userId);
    await clearSession();
    setSession(null);
    // La sessione koollector e' gia' chiusa: un errore di Google qui non deve bloccare l'uscita.
    await forgetGoogle().catch((e) => console.warn("google", e));
    await apolloClient.clearStore();
  }

  async function signOut() {
    if (!session) return;
    await leave(session.user.id, signOutFromGoogle);
    restart();
  }

  async function deleteAccount() {
    const { jwt, user } = await freshSession();
    await apolloClient.mutate({
      mutation: DELETE_ACCOUNT,
      context: { headers: { authorization: `Bearer ${jwt}` } },
      fetchPolicy: "no-cache",
    });
    await leave(user.id, () => disconnectGoogle(user.email));
    await deleteDb(user.id).catch((e) => console.warn("deleteDb", e));
    restart();
  }

  return (
    <AuthContext.Provider
      value={{ isLoading, session, signIn, continueAsGuest, signOut, deleteAccount, freshSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth va usato dentro AuthProvider");
  return value;
}
