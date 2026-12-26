/** Una faccia, come stampata. I testi sono in inglese. */
export type Side = {
  name: string;
  typeLine: string;
  text: string;
  /** Forza e costituzione, o fedelta': per esempio «2/2». */
  stats: string;
  imageUrl: string | null;
};

/** `sides`: due se si puo' girare, come Incubator // Phyrexian. */
export type Token = { oracleId: string; sides: Side[] };

/** Un token e' in uno solo di questi stati. `fresh`: entrato in questo turno, non puo' ancora attaccare. */
export type State = "ready" | "fresh" | "tapped";

/** Token uguali in campo: stessa faccia, stessi segnalini e stesso bonus. */
export type Group = Record<State, number> & {
  token: Token;
  isCopy: boolean;
  side: number;
  /** Segnalini +1/+1 su ognuno; sotto zero sono −1/−1. */
  plus: number;
  /** Altri segnalini su ognuno, per esempio fedelta'. */
  other: number;
  /** Forza e costituzione in piu' fino a fine turno. */
  bonus: number;
};

/** `ended`: il turno di chi gioca e' finito; il prossimo comincia con `newTurn`. */
export type Board = { deckId: string | null; groups: Group[]; ended: boolean };

export const EMPTY_BOARD: Board = { deckId: null, groups: [], ended: false };

/** Prima della 1.9.0 un gruppo aveva solo quantita' e tappati. */
type SavedGroup = Omit<Group, "ready" | "fresh" | "bonus"> &
  Partial<Pick<Group, "ready" | "fresh" | "bonus">> & { count?: number };

export const readBoard = (saved: {
  deckId: string | null;
  groups: SavedGroup[];
  ended?: boolean;
}): Board => ({
  deckId: saved.deckId,
  ended: saved.ended ?? false,
  groups: tidy(
    saved.groups.map(({ token, isCopy, side, plus, other, tapped, ...g }) => ({
      token,
      isCopy,
      side,
      plus,
      other,
      tapped,
      ready: g.ready ?? (g.count ?? 0) - tapped,
      fresh: g.fresh ?? 0,
      bonus: g.bonus ?? 0,
    }))
  ),
});

/** Il token che diventa la copia di qualcos'altro. */
export const isCopyToken = (token: Token) => token.sides[0].name === "Copy";

export const sideOf = ({ token, side }: Pick<Group, "token" | "side">) =>
  token.sides[side] ?? token.sides[0];

/** Distingue i gruppi: con la stessa chiave sono uno solo. */
export const keyOf = (g: Group) =>
  [g.token.oracleId, g.isCopy, g.side, g.plus, g.other, g.bonus].join("|");

export const countOf = (g: Group) => g.ready + g.fresh + g.tapped;

export const isCreature = (g: Group) => /\bCreature\b/.test(sideOf(g).typeLine);

/** Una parola chiave sta in una riga di sole parole chiave: «Flying, haste». */
const has = (g: Group, keyword: string) =>
  new RegExp(`^(?:[\\w ]+, )*${keyword}\\b`, "im").test(sideOf(g).text);

/** L'uso piu' frequente: tapparlo, consumarlo o niente, come per gli emblemi. */
export function mainUse(g: Group): "tap" | "spend" | null {
  if (isCreature(g)) return "tap";
  const { text } = sideOf(g);
  if (/sacrifice this/i.test(text)) return "spend";
  return text.includes("{T}") ? "tap" : null;
}

/** I gruppi diventati uguali tornano insieme; quelli senza piu' token escono dal campo. */
function tidy(groups: Group[]): Group[] {
  const found = new Map<string, Group>();
  for (const g of groups) {
    if (countOf(g) <= 0) continue;
    const key = keyOf(g);
    const same = found.get(key);
    found.set(
      key,
      same
        ? {
            ...same,
            ready: same.ready + g.ready,
            fresh: same.fresh + g.fresh,
            tapped: same.tapped + g.tapped,
          }
        : g
    );
  }
  return [...found.values()];
}

/** Muore chi resta senza costituzione; non chi e' stampato 0/0, che aspetta i suoi segnalini. */
const survives = (g: Group) => {
  const printed = numbersOf(sideOf(g).stats);
  return !isCreature(g) || !printed || printed[1] <= 0 || printed[1] + g.plus + g.bonus > 0;
};

export function addToken(board: Board, token: Token, count = 1, isCopy = false): Board {
  const entering: Group = {
    token,
    isCopy,
    side: 0,
    ready: 0,
    fresh: 0,
    tapped: 0,
    plus: 0,
    other: 0,
    bonus: 0,
  };
  entering[has(entering, "haste") ? "ready" : "fresh"] = count;
  return { ...board, groups: tidy([...board.groups, entering]) };
}

/** Stacca `count` token dal gruppo, nell'ordine degli stati dato, e li cambia: `change` rende cio' che ne resta. */
function edit(
  board: Board,
  key: string,
  count: number,
  order: State[],
  change: (piece: Group) => Group[]
): Board {
  return {
    ...board,
    groups: tidy(
      board.groups.flatMap((g) => {
        if (keyOf(g) !== key) return g;
        const rest = { ...g };
        const piece = { ...g, ready: 0, fresh: 0, tapped: 0 };
        let left = count;
        for (const state of order) {
          const taken = Math.min(left, rest[state]);
          rest[state] -= taken;
          piece[state] += taken;
          left -= taken;
        }
        return [rest, ...change(piece)];
      })
    ),
  };
}

export const tapTokens = (board: Board, key: string, count: number) =>
  edit(board, key, count, ["ready", "fresh"], (g) => [
    { ...g, ready: 0, fresh: 0, tapped: g.ready + g.fresh },
  ]);

export const untapTokens = (board: Board, key: string, count: number) =>
  edit(board, key, count, ["tapped"], (g) => [{ ...g, ready: g.tapped, tapped: 0 }]);

/** Di solito muore chi ha attaccato e si consuma cio' che e' ancora stappato. */
export function removeTokens(board: Board, key: string, count: number): Board {
  const group = board.groups.find((g) => keyOf(g) === key);
  const order: State[] =
    group && isCreature(group) ? ["tapped", "fresh", "ready"] : ["ready", "fresh", "tapped"];
  return edit(board, key, count, order, () => []);
}

/** Altri token uguali, segnalini esclusi: una copia non li ha. */
export function duplicateTokens(board: Board, key: string, count: number): Board {
  const group = board.groups.find((g) => keyOf(g) === key);
  if (!group) return board;
  const state = has(group, "haste") ? "ready" : "fresh";
  const copy = { ...group, ready: 0, fresh: 0, tapped: 0, plus: 0, other: 0, bonus: 0 };
  return { ...board, groups: tidy([...board.groups, { ...copy, [state]: count }]) };
}

type Marks = Partial<Pick<Group, "plus" | "other" | "side">>;

/** Segnalini o faccia di `count` token. Rende anche la chiave del loro nuovo gruppo. */
export function markTokens(board: Board, key: string, count: number, marks: Marks) {
  const group = board.groups.find((g) => keyOf(g) === key);
  if (!group) return { board, key };
  const mark = (g: Group) => ({ ...g, ...marks });
  return {
    board: edit(board, key, count, ["ready", "fresh", "tapped"], (g) => [mark(g)].filter(survives)),
    key: keyOf(mark(group)),
  };
}

/** Tutte le creature insieme: con segnalini, o fino a fine turno. */
export const strengthenAll = (board: Board, by: Partial<Pick<Group, "plus" | "bonus">>): Board => ({
  ...board,
  groups: tidy(
    board.groups
      .map((g) =>
        isCreature(g)
          ? { ...g, plus: g.plus + (by.plus ?? 0), bonus: g.bonus + (by.bonus ?? 0) }
          : g
      )
      .filter(survives)
  ),
});

const canAttack = (g: Group) => isCreature(g) && !has(g, "defender");

/** Attaccano tutte le creature pronte; con cautela restano stappate. */
export const attack = (board: Board): Board => ({
  ...board,
  groups: board.groups.map((g) =>
    canAttack(g) && !has(g, "vigilance") ? { ...g, ready: 0, tapped: g.tapped + g.ready } : g
  ),
});

export const endTurn = (board: Board): Board => ({
  ...board,
  ended: true,
  groups: tidy(board.groups.map((g) => ({ ...g, bonus: 0 })).filter(survives)),
});

export const newTurn = (board: Board): Board => ({
  ...board,
  ended: false,
  groups: board.groups.map((g) => ({ ...g, ready: countOf(g), fresh: 0, tapped: 0 })),
});

/** `power`: forza di chi puo' attaccare ora. `isMore`: alcune hanno forza variabile, che non si conta. */
export function summaryOf(board: Board) {
  const sum = { count: 0, ready: 0, power: 0, isMore: false };
  for (const g of board.groups) {
    sum.count += countOf(g);
    if (!canAttack(g) || !g.ready) continue;
    sum.ready += g.ready;
    const numbers = numbersOf(statsOf(g));
    if (numbers) sum.power += g.ready * Math.max(0, numbers[0]);
    else sum.isMore = true;
  }
  return sum;
}

function numbersOf(stats: string): [number, number] | null {
  const found = /^(-?\d+)\/(-?\d+)$/.exec(stats);
  return found && [Number(found[1]), Number(found[2])];
}

/** Forza e costituzione con segnalini e bonus; quelle variabili («*») restano come stampate. */
export function statsOf(group: Group): string {
  const { stats } = sideOf(group);
  const numbers = numbersOf(stats);
  return numbers ? numbers.map((n) => n + group.plus + group.bonus).join("/") : stats;
}

/** I token non sono stampati in italiano: per cercarli, i nomi piu' comuni si traducono. */
const ITALIAN: Record<string, string> = {
  angelo: "angel",
  bestia: "beast",
  cavaliere: "knight",
  cibo: "food",
  cinghiale: "boar",
  copia: "copy",
  costrutto: "construct",
  demone: "demon",
  diavolo: "devil",
  dinosauro: "dinosaur",
  drago: "dragon",
  elementale: "elemental",
  elfo: "elf",
  emblema: "emblem",
  gatto: "cat",
  gigante: "giant",
  guerriero: "warrior",
  idra: "hydra",
  indizio: "clue",
  insetto: "insect",
  lupo: "wolf",
  mappa: "map",
  orso: "bear",
  pianta: "plant",
  pirata: "pirate",
  ragno: "spider",
  ratto: "rat",
  sangue: "blood",
  scoiattolo: "squirrel",
  serpente: "snake",
  soldato: "soldier",
  spirito: "spirit",
  squalo: "shark",
  tesoro: "treasure",
  tritone: "merfolk",
  uccello: "bird",
  umano: "human",
  vampiro: "vampire",
};

export const searchWords = (text: string): string[] =>
  text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => ITALIAN[word.toLowerCase()] ?? word);
