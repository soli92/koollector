const NAME = "koollector";

/** Le schede si parlano da qui; un messaggio basta, non serve contenuto. */
const channel = () => new BroadcastChannel(NAME);

/**
 * L'archivio locale si apre in una scheda alla volta. `onHeld` arriva quando tocca a questa: subito,
 * o quando l'altra si chiude o cede il posto. `onWaiting` se un'altra lo sta usando.
 * Il blocco lo tiene il browser: si libera da solo anche se la scheda si chiude male.
 */
export function holdArchive(onHeld: () => void, onWaiting: () => void): void {
  // Browser troppo vecchi per il blocco: si va avanti come prima.
  if (!navigator.locks) return onHeld();
  const forever = new Promise<never>(() => {});
  const hold = () => {
    // Chi ha il posto lo cede ricaricandosi: cosi' chiude l'archivio e si rimette in attesa.
    channel().onmessage = () => window.location.reload();
    onHeld();
    return forever;
  };
  void navigator.locks.request(NAME, { ifAvailable: true }, (lock) => {
    if (lock) return hold();
    onWaiting();
    void navigator.locks.request(NAME, async () => {
      // L'altra scheda e' chiusa, ma il browser puo' metterci un momento a liberarne i file.
      await new Promise((resolve) => setTimeout(resolve, 500));
      return hold();
    });
  });
}

/** Nella navigazione privata Safari e Firefox non danno all'app un posto dove salvare i dati. */
export async function hasStorage(): Promise<boolean> {
  try {
    await navigator.storage.getDirectory();
    return true;
  } catch (e) {
    console.warn("storage", e);
    return false;
  }
}

/** Chiede alla scheda che usa l'archivio di cedere il posto. */
export function askForArchive(): void {
  const c = channel();
  c.postMessage(null);
  c.close();
}
