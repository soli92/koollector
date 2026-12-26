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

/** Token uguali in campo: stessa faccia e stessi segnalini. */
export type Group = {
  id: string;
  token: Token;
  isCopy: boolean;
  side: number;
  count: number;
  tapped: number;
  /** Segnalini +1/+1 su ognuno; sotto zero sono −1/−1. */
  plus: number;
  /** Altri segnalini su ognuno, per esempio fedelta'. */
  other: number;
};

export type Board = { deckId: string | null; groups: Group[] };

export const EMPTY_BOARD: Board = { deckId: null, groups: [] };

/** Il token che diventa la copia di qualcos'altro. */
export const isCopyToken = (token: Token) => token.sides[0].name === "Copy";

export const sideOf = ({ token, side }: Group) =>
  token.sides[side] ?? token.sides[0];

/** Entra in campo: si unisce ai token uguali che non hanno segnalini. */
export function addToken(
  board: Board,
  token: Token,
  id: string,
  isCopy = false,
): Board {
  const same = board.groups.find(
    (g) =>
      g.token.oracleId === token.oracleId &&
      g.isCopy === isCopy &&
      g.side === 0 &&
      g.plus === 0 &&
      g.other === 0,
  );
  if (same) return changeGroup(board, same.id, { count: same.count + 1 });
  const group = {
    id,
    token,
    isCopy,
    side: 0,
    count: 1,
    tapped: 0,
    plus: 0,
    other: 0,
  };
  return { ...board, groups: [...board.groups, group] };
}

/** Un gruppo senza piu' token esce dal campo. */
export function changeGroup(
  board: Board,
  id: string,
  part: Partial<Group>,
): Board {
  return {
    ...board,
    groups: board.groups.flatMap((g) => {
      if (g.id !== id) return g;
      const next = { ...g, ...part };
      if (next.count <= 0) return [];
      next.tapped = Math.min(Math.max(0, next.tapped), next.count);
      next.other = Math.max(0, next.other);
      return next;
    }),
  };
}

/** Stacca un token dal gruppo, per esempio per dargli un segnalino. Prende prima uno stappato. */
export function splitGroup(board: Board, id: string, newId: string): Board {
  return {
    ...board,
    groups: board.groups.flatMap((g) => {
      if (g.id !== id || g.count < 2) return g;
      const tapped = g.tapped === g.count ? 1 : 0;
      return [
        { ...g, count: g.count - 1, tapped: g.tapped - tapped },
        { ...g, id: newId, count: 1, tapped },
      ];
    }),
  };
}

export const untapAll = (board: Board): Board => ({
  ...board,
  groups: board.groups.map((g) => ({ ...g, tapped: 0 })),
});

/** Forza e costituzione con i segnalini; quelle variabili («*») restano come stampate. */
export function statsOf(group: Group): string {
  const { stats } = sideOf(group);
  const numbers = /^(-?\d+)\/(-?\d+)$/.exec(stats);
  if (!numbers) return stats;
  return `${Number(numbers[1]) + group.plus}/${Number(numbers[2]) + group.plus}`;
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
