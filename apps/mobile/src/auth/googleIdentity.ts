import { GOOGLE_WEB_CLIENT_ID } from "../config";

/** Libreria di Google per i siti (Google Identity Services). Solo per i file `.web`. */
type GoogleId = {
  initialize(options: { client_id: string; callback: (r: { credential: string }) => void }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
  revoke(hint: string, done: (r: { successful: boolean; error?: string }) => void): void;
};

const SRC = "https://accounts.google.com/gsi/client";
let loading: Promise<GoogleId> | undefined;
let listener: ((idToken: string) => void) | undefined;

/** Si carica solo quando serve: chi usa l'app senza account non contatta Google. */
export function loadGoogle(): Promise<GoogleId> {
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SRC;
    script.onload = () => {
      const id: GoogleId | undefined = (window as any).google?.accounts?.id;
      if (!id) return reject(new Error("Libreria di Google illeggibile"));
      // Il token e' emesso per lo stesso client ID del telefono: il server non accetta altro.
      id.initialize({
        client_id: GOOGLE_WEB_CLIENT_ID,
        callback: ({ credential }) => listener?.(credential),
      });
      resolve(id);
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("Libreria di Google non caricata"));
    };
    document.head.append(script);
  }).catch((e) => {
    loading = undefined; // la prossima volta si riprova
    throw e;
  });
  return loading;
}

/** Riceve gli accessi fatti col pulsante di Google. Restituisce la funzione per smettere. */
export function onIdToken(next: (idToken: string) => void): () => void {
  listener = next;
  return () => {
    if (listener === next) listener = undefined;
  };
}
