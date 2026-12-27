import { listDecks } from "../decks/store";
import { t } from "../i18n/t";
import { COUNTERS, MAX_PLAYERS, ME, MIN_PLAYERS, type Game } from "./game";
import { listGames, saveGame } from "./store";

const FORMAT = "koollector-partite";
const VERSION = 1;

/** Le partite finite, in un file che `readHistory` rilegge. Quella in corso resta dov'e'. */
export const toHistory = (games: Game[]): string =>
  JSON.stringify({ format: FORMAT, version: VERSION, games: games.filter((g) => g.endedAt) });

type Shape = Record<string, unknown>;
const isObject = (v: unknown): v is Shape =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string";
const isDate = (v: unknown) => isText(v) && !Number.isNaN(Date.parse(v));

function isFinished(v: unknown): v is Game {
  if (!isObject(v) || !isText(v.id) || !v.id || !Array.isArray(v.players)) return false;
  const { players } = v;
  const isSeat = (n: unknown) =>
    n === null || (Number.isInteger(n) && (n as number) >= 0 && (n as number) < players.length);
  return (
    (v.mode === "solo" || v.mode === "table") &&
    isDate(v.startedAt) &&
    isDate(v.endedAt) &&
    [v.winner, v.monarch, v.initiative].every(isSeat) &&
    (v.rev === undefined || Number.isInteger(v.rev)) &&
    players.length >= MIN_PLAYERS &&
    players.length <= MAX_PLAYERS &&
    players.every(
      (p) =>
        isObject(p) &&
        isText(p.name) &&
        isText(p.deckName) &&
        (p.deckId === null || isText(p.deckId)) &&
        Number.isInteger(p.life) &&
        Array.isArray(p.commander) &&
        p.commander.length === players.length &&
        p.commander.every(Number.isInteger) &&
        isObject(p.counters) &&
        COUNTERS.every((c) => Number.isInteger((p.counters as Shape)[c]))
    )
  );
}

type History = { ok: true; games: Game[] } | { ok: false; error: string };

/** Entra tutto o niente: una partita rovinata fa rifiutare il file. */
export function readHistory(text: string): History {
  let file: unknown;
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    file = null;
  }
  if (!isObject(file) || file.format !== FORMAT || !Array.isArray(file.games)) {
    return { ok: false, error: t`Questo file non contiene lo storico delle partite.` };
  }
  if (file.version !== VERSION) {
    return {
      ok: false,
      error: t`Il file viene da una versione più recente dell’app. Aggiorna l’app e riprova.`,
    };
  }
  if (!file.games.every(isFinished)) {
    return { ok: false, error: t`Il file è rovinato: lo storico è come prima.` };
  }
  return { ok: true, games: file.games };
}

/** Aggiunge le partite che mancano e dice quante sono. Quelle gia' presenti non si toccano. */
export async function restoreHistory(userId: string, games: Game[]): Promise<number> {
  const known = new Set((await listGames(userId)).map((g) => g.id));
  const decks = await listDecks(userId);
  let added = 0;
  for (const game of games) {
    if (known.has(game.id)) continue;
    known.add(game.id);
    await saveGame(userId, {
      ...game,
      players: game.players.map((p, i) => {
        if (i !== ME || !p.deckId || decks.some((d) => d.id === p.deckId)) return p;
        // Un mazzo rifatto dopo la reinstallazione ha un altro id: con il nome le vittorie restano insieme.
        return { ...p, deckId: decks.find((d) => d.nome === p.deckName)?.id ?? p.deckId };
      }),
    });
    added++;
  }
  return added;
}
