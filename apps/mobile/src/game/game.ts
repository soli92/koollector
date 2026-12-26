export const COUNTERS = ["poison", "energy", "experience"] as const;
export type Counter = (typeof COUNTERS)[number];
/** Segni che ha un solo giocatore alla volta. */
export type Title = "monarch" | "initiative";

export type Player = {
  name: string;
  /** Uno dei propri mazzi, se scelto dall'elenco. */
  deckId: string | null;
  deckName: string;
  life: number;
  /** Danni da comandante ricevuti, uno per ogni giocatore nell'ordine di `players`. */
  commander: number[];
  counters: Record<Counter, number>;
};

export type Game = {
  id: string;
  /** «solo»: si segnano solo i propri punti, gli altri servono per i danni da comandante. */
  mode: "solo" | "table";
  startedAt: string;
  endedAt: string | null;
  /** Posizione in `players`; null: nessuno, o partita in corso. */
  winner: number | null;
  monarch: number | null;
  initiative: number | null;
  /** Il primo e' chi usa l'app. */
  players: Player[];
  /** Cresce a ogni modifica: tra la copia del telefono e quella dell'orologio vale la piu' alta. */
  rev?: number;
};

export const revOf = (game: Game) => game.rev ?? 0;
/** `game` come modifica successiva a `last`. */
export const after = (last: Game, game: Game): Game => ({ ...game, rev: revOf(last) + 1 });

export const ME = 0;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const LIVES = [40, 20];
const LETHAL_COMMANDER = 21;
const LETHAL_POISON = 10;

export type Seat = Pick<Player, "name" | "deckId" | "deckName">;

export function newGame(id: string, mode: Game["mode"], life: number, seats: Seat[]): Game {
  return {
    id,
    mode,
    startedAt: new Date().toISOString(),
    endedAt: null,
    winner: null,
    monarch: null,
    initiative: null,
    players: seats.map((seat) => ({
      ...seat,
      life,
      commander: seats.map(() => 0),
      counters: { poison: 0, energy: 0, experience: 0 },
    })),
  };
}

const update = (game: Game, index: number, change: (player: Player) => Player): Game => ({
  ...game,
  players: game.players.map((p, i) => (i === index ? change(p) : p)),
});

export const changeLife = (game: Game, player: number, by: number): Game =>
  update(game, player, (p) => ({ ...p, life: p.life + by }));

/** I danni da comandante sono anche punti vita persi: qui si aggiornano insieme. */
export function changeCommander(game: Game, player: number, from: number, by: number): Game {
  const before = game.players[player].commander[from];
  const after = Math.max(0, before + by);
  if (after === before) return game;
  return update(game, player, (p) => ({
    ...p,
    life: p.life - (after - before),
    commander: p.commander.map((n, i) => (i === from ? after : n)),
  }));
}

export function changeCounter(game: Game, player: number, counter: Counter, by: number): Game {
  const before = game.players[player].counters[counter];
  const after = Math.max(0, before + by);
  if (after === before) return game;
  return update(game, player, (p) => ({
    ...p,
    counters: { ...p.counters, [counter]: after },
  }));
}

/** Prende il segno a chi l'aveva; a chi l'ha gia', lo toglie. */
export const toggleTitle = (game: Game, player: number, title: Title): Game => ({
  ...game,
  [title]: game[title] === player ? null : player,
});

export const finish = (game: Game, winner: number | null): Game => ({
  ...game,
  winner,
  endedAt: new Date().toISOString(),
});

/** Perche' un giocatore avrebbe perso. E' un avviso: la partita la decide il tavolo. */
export function defeat(player: Player): "life" | "commander" | "poison" | null {
  if (player.commander.some((n) => n >= LETHAL_COMMANDER)) return "commander";
  if (player.counters.poison >= LETHAL_POISON) return "poison";
  return player.life <= 0 ? "life" : null;
}

export type Place = { player: number; turn: 0 | 90 | 180 | -90 };

/**
 * Righe di riquadri per un dispositivo al centro del tavolo, ognuno girato verso chi lo legge. In
 * verticale ci si siede anche ai lati; in orizzontale solo sopra e sotto. Chi usa l'app e' in fondo.
 * `isUpright`: su un computer si guarda tutti dallo stesso lato, e chi usa l'app e' il primo.
 */
export function tableRows(players: number, isWide: boolean, isUpright = false): Place[][] {
  if (isUpright) {
    const seats = Array.from({ length: players }, (_, player): Place => ({ player, turn: 0 }));
    const above = Math.ceil(players / 2);
    return [seats.slice(0, above), seats.slice(above)];
  }
  let next = 0;
  const seat = (turn: Place["turn"]): Place => ({
    player: ++next % players,
    turn,
  });
  if (isWide) {
    const above = Math.floor(players / 2);
    return [
      Array.from({ length: above }, () => seat(180)),
      Array.from({ length: players - above }, () => seat(0)),
    ];
  }
  if (players === 2) return [[seat(180)], [seat(0)]];
  const rows = Array.from({ length: Math.floor(players / 2) }, () => [seat(90), seat(-90)]);
  return players % 2 ? [...rows, [seat(0)]] : rows;
}

export type Tally = { name: string; played: number; won: number };

/** Partite di chi usa l'app: il totale e, dal piu' giocato, i suoi mazzi. */
export function tally(games: Game[]): { total: Tally; decks: Tally[] } {
  const total = { name: "", played: 0, won: 0 };
  const decks = new Map<string, Tally>();
  for (const game of games) {
    const { deckId, deckName } = game.players[ME];
    const rows = [total];
    if (deckName) {
      const key = deckId ?? deckName;
      // Le partite arrivano dalla piu' recente: vale l'ultimo nome del mazzo.
      if (!decks.has(key)) decks.set(key, { name: deckName, played: 0, won: 0 });
      rows.push(decks.get(key)!);
    }
    for (const row of rows) {
      row.played++;
      if (game.winner === ME) row.won++;
    }
  }
  return {
    total,
    decks: [...decks.values()].sort((a, b) => b.played - a.played),
  };
}
