import Watch, { type Copy } from "../../modules/watch";
import { revOf, type Game } from "./game";
import { currentGame, listGames, removeGame, saveGame } from "./store";
import { EMPTY_BOARD } from "./tokens";
import { saveBoard } from "./tokenStore";

/**
 * Le partite si seguono anche dall'orologio (`apps/wear`). Ogni dispositivo scrive la sua copia e il sistema
 * la consegna quando si ritrovano: qui si leggono le copie, si tiene la piu' recente e si toglie cio' che e'
 * concluso. Dove il modulo non c'e' (web, iPhone) o manca l'orologio non succede nulla.
 */
let isLinked = false;
const listeners = new Set<() => void>();

export const hasWatch = () => isLinked;
/** Avvisa quando dall'orologio e' arrivato qualcosa di nuovo. */
export function onWatchGames(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

async function send(id: string, rev: number, game: Game | null) {
  if (!Watch || !isLinked) return;
  try {
    await Watch.send(id, rev, game && JSON.stringify(game));
  } catch (e) {
    // La partita e' gia' salvata qui: l'orologio la ricevera' alla prossima modifica.
    console.warn("watch send", e);
  }
}

export async function keepGame(userId: string, game: Game): Promise<void> {
  await saveGame(userId, game);
  await send(game.id, revOf(game), game);
}

export async function dropGame(userId: string, game: Game): Promise<void> {
  await removeGame(userId, game.id);
  // Quelle finite l'orologio non le conserva.
  if (!game.endedAt) await send(game.id, revOf(game) + 1, null);
}

/** Per ogni partita la copia che vale; a parita' eliminazione e poi telefono, come fa l'orologio. */
export function latest(copies: Copy[]): Copy[] {
  const best = new Map<string, Copy>();
  const beats = (a: Copy, b: Copy) =>
    a.rev !== b.rev
      ? a.rev > b.rev
      : (a.data === null) !== (b.data === null)
        ? a.data === null
        : a.isMine && !b.isMine;
  for (const copy of copies) {
    const other = best.get(copy.id);
    if (!other || beats(copy, other)) best.set(copy.id, copy);
  }
  return [...best.values()];
}

async function readAll(userId: string): Promise<void> {
  if (!Watch) return;
  const wasLinked = isLinked;
  isLinked = await Watch.hasApp();
  let hasNews = isLinked !== wasLinked;
  for (const copy of latest(await Watch.read())) {
    if (copy.isMine) continue;
    const saved = (await listGames(userId)).find((g) => g.id === copy.id);
    const isNewer = !saved || copy.rev > revOf(saved);
    const game: Game | null = copy.data === null ? null : JSON.parse(copy.data);
    if (isNewer && game) {
      await saveGame(userId, game);
      // Una partita nuova comincia senza token in campo, come quelle iniziate qui.
      if (!saved && !game.endedAt) await saveBoard(userId, EMPTY_BOARD);
      hasNews = true;
    } else if (isNewer && saved && !saved.endedAt) {
      await removeGame(userId, saved.id);
      hasNews = true;
    }
    // Solo adesso che e' al sicuro qui.
    if (!game || game.endedAt) await Watch.forget(copy.id);
  }
  if (hasNews) listeners.forEach((listener) => listener());
}

/** Una lettura alla volta: due insieme salverebbero la stessa partita in ordine sparso. */
let queue: Promise<void> = Promise.resolve();
export function readWatch(userId: string): Promise<void> {
  queue = queue.then(() => readAll(userId)).catch((e) => console.warn("watch read", e));
  return queue;
}

/** Ascolta l'orologio finche' l'app e' aperta. */
export function followWatch(userId: string): () => void {
  if (!Watch) return () => {};
  const listening = Watch.addListener("onChange", () => void readWatch(userId));
  // Dopo la lettura: se l'orologio ha una copia piu' recente, e' quella che si invia.
  void readWatch(userId)
    .then(() => currentGame(userId))
    .then((game) => game && send(game.id, revOf(game), game))
    .catch((e) => console.warn("watch start", e));
  return () => listening.remove();
}
