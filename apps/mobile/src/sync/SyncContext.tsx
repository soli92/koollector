import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";

import { SessionExpiredError, useAuth } from "@/src/auth/AuthContext";
import { GUEST_ID } from "@/src/auth/storage";
import { countPending } from "@/src/collection/collection";
import { countPendingDecks } from "@/src/decks/store";
import { downloadTexts } from "@/src/decks/texts";

import { syncDecks } from "./syncDecks";
import { syncPersonal } from "./syncService";
import { syncShared } from "./syncShared";
import { t } from "../i18n/t";

/** «local»: uso senza account, non c'e' nulla da sincronizzare. */
type SyncState = "idle" | "running" | "done" | "failed" | "expired" | "local";

type Sync = {
  state: SyncState;
  /** Modifiche ancora da inviare. */
  pending: number;
  /** Cresce alla fine di ogni tentativo: chi mostra carte e mazzi li rilegge. */
  finished: number;
  run: () => Promise<void>;
  /** Prima di uscire: invia tutto cio' che puo' e dice quante modifiche restano. */
  flush: () => Promise<number>;
  /** Da chiamare quando carte o mazzi possono essere cambiati: li invia dopo una breve pausa. */
  noteChanges: () => Promise<void>;
};

const SyncContext = createContext<Sync | null>(null);

export function useSync(): Sync {
  const sync = useContext(SyncContext);
  if (!sync) throw new Error("useSync fuori da SyncProvider");
  return sync;
}

/** Pausa prima dell'invio, per mandare insieme piu' tocchi di seguito. */
const PAUSE_MS = 3000;

export function SyncProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const { freshSession } = useAuth();
  const [state, setState] = useState<SyncState>(userId === GUEST_ID ? "local" : "idle");
  const [pending, setPending] = useState(0);
  const [finished, setFinished] = useState(0);
  const running = useRef<Promise<void>>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const known = useRef(0);

  const readPending = useCallback(async () => {
    if (userId === GUEST_ID) return 0;
    const [cards, decks] = await Promise.all([countPending(userId), countPendingDecks(userId)]);
    const count = cards + decks;
    setPending(count);
    return count;
  }, [userId]);

  const attempt = useCallback(async () => {
    clearTimeout(timer.current);
    setState("running");
    try {
      const session = await freshSession();
      if (session.user.id !== userId) return;
      await syncPersonal(session);
      const own = await syncDecks(session);
      downloadTexts(userId, [...own, ...(await syncShared(session))]);
      setState("done");
    } catch (e) {
      console.warn("sync", e);
      setState(e instanceof SessionExpiredError ? "expired" : "failed");
    } finally {
      running.current = undefined;
      // Anche dopo un errore: una parte delle modifiche puo' essere arrivata.
      known.current = await readPending().catch(() => known.current);
      setFinished((n) => n + 1);
    }
  }, [freshSession, readPending, userId]);

  /** Se un invio e' gia' in corso, aspetta quello. */
  const run = useCallback(async () => {
    if (userId === GUEST_ID) return;
    await (running.current ??= attempt());
  }, [attempt, userId]);

  const flush = useCallback(async () => {
    await run();
    // Una modifica fatta durante l'invio puo' esserne rimasta fuori.
    if (await readPending()) await run();
    return readPending();
  }, [readPending, run]);

  const noteChanges = useCallback(async () => {
    const count = await readPending();
    // Solo se c'e' qualcosa di nuovo: senza rete non si riprova di continuo.
    if (count <= known.current) return;
    known.current = count;
    clearTimeout(timer.current);
    const send = () => {
      // Durante un altro invio si aspetta: questa modifica potrebbe esserne rimasta fuori.
      if (running.current) timer.current = setTimeout(send, PAUSE_MS);
      else void run();
    };
    timer.current = setTimeout(send, PAUSE_MS);
  }, [readPending, run]);

  // All'apertura e ogni volta che si torna nell'app.
  useEffect(() => {
    void run();
    const subscription = AppState.addEventListener("change", (s) => {
      if (s === "active") void run();
    });
    return () => {
      subscription.remove();
      clearTimeout(timer.current);
    };
  }, [run]);

  const value = useMemo(
    () => ({ state, pending, finished, run, flush, noteChanges }),
    [state, pending, finished, run, flush, noteChanges]
  );
  return <SyncContext value={value}>{children}</SyncContext>;
}

export function syncLabel({ state, pending }: Pick<Sync, "state" | "pending">): string {
  const waiting = pending === 1 ? t`1 modifica da inviare` : t`${pending} modifiche da inviare`;
  if (state === "local") return t`Solo su questo dispositivo`;
  if (state === "running") return t`Sincronizzazione in corso…`;
  if (state === "expired") return t`Accesso scaduto: rientra dal Profilo per sincronizzare`;
  if (state === "failed")
    return pending
      ? t`Non sincronizzata. ${waiting}`
      : t`Non sincronizzata. Controlla la connessione`;
  if (pending) return waiting;
  return state === "done" ? t`Sincronizzata` : "";
}
