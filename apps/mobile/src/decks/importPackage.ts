import type { Deck, DeckCard, SavedDeck } from "./store";
import { t } from "../i18n/t";

export const FORMAT_VERSION = 1;

type Package = { ok: true; decks: SavedDeck[] } | { ok: false; error: string };

/** Il pacchetto entra intero o per niente: un mazzo sbagliato lo fa rifiutare, con il motivo. */
export function parsePackage(text: string): Package {
  try {
    return { ok: true, decks: read(text) };
  } catch (e) {
    if (e instanceof PackageError) return { ok: false, error: e.message };
    throw e;
  }
}

class PackageError extends Error {}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new PackageError(message);
}

type Shape = Record<string, unknown>;
const isObject = (v: unknown): v is Shape =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown) => typeof v === "string";
const isNumber = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const isTexts = (v: unknown) => Array.isArray(v) && v.every(isText);

function read(text: string): SavedDeck[] {
  let file: unknown;
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    file = null;
  }
  check(
    isObject(file) && "formatVersion" in file,
    t`Questo file non è un pacchetto di mazzi. Serve il file JSON preparato dalla factory.`
  );
  check(
    file.formatVersion === FORMAT_VERSION,
    t`Il pacchetto ha un formato che questa versione dell’app non conosce. Aggiorna l’app e riprova.`
  );
  const { decks, carte } = file;
  check(Array.isArray(decks) && decks.length > 0, t`Nel pacchetto non c’è nessun mazzo.`);
  check(isObject(carte), t`Nel pacchetto mancano i dati delle carte.`);
  const read = decks.map((d) => readDeck(d, carte));
  check(new Set(read.map((d) => d.id)).size === read.length, t`Lo stesso mazzo compare due volte.`);
  return read;
}

function readDeck(deck: unknown, carte: Shape): SavedDeck {
  check(
    isObject(deck) && isText(deck.id) && deck.id && isText(deck.nome) && deck.nome,
    t`Un mazzo del pacchetto è senza nome.`
  );
  const { nome, commander, tinta, lista, ix } = deck;
  const valid = (condition: unknown) =>
    check(condition, t`I dati del mazzo «${nome}» sono incompleti.`);
  valid(isText(deck.data) && [deck.tot, deck.terre, deck.creature, deck.media].every(isNumber));
  valid(isObject(commander) && isText(commander.nome) && isText(commander.cardId));
  valid(isObject(tinta) && [tinta.h, tinta.k, tinta.s].every(isNumber));
  valid(isTexts(deck.ci) && isObject(ix) && Object.values(ix).every(isText));
  valid(Array.isArray(lista) && lista.length > 0 && lista.every(isLine));
  for (const [key, isValid] of Object.entries(OPTIONAL)) {
    valid(deck[key] === undefined || deck[key] === null || isValid(deck[key]));
  }

  const { lista: lines, ix: names, commander: leader, tot } = deck as Deck;
  const count = lines.reduce((sum, l) => sum + l.quantita, 0);
  check(count === tot, t`Il mazzo «${nome}» dichiara ${tot} carte, ma la lista ne ha ${count}.`);

  const cards: Record<string, DeckCard> = {};
  for (const id of new Set([leader.cardId, ...lines.map((l) => l.cardId)])) {
    valid(isCard(carte[id]));
    cards[id] = carte[id] as DeckCard;
  }
  // Le carte citate solo nei testi: se manca una, il testo si legge lo stesso.
  for (const id of Object.values(names)) if (isCard(carte[id])) cards[id] = carte[id] as DeckCard;
  return { ...(deck as Deck), carte: cards };
}

const isLine = (l: unknown) =>
  isObject(l) &&
  [l.nome, l.sezione, l.cardId].every(isText) &&
  Number.isInteger(l.quantita) &&
  (l.quantita as number) > 0;

const isCard = (c: unknown) =>
  isObject(c) &&
  [c.nome, c.tipo, c.costo, c.img].every(isText) &&
  isNumber(c.mv) &&
  (c.oracleId === null || isText(c.oracleId));

const rows =
  (...fields: string[]) =>
  (v: unknown) =>
    Array.isArray(v) && v.every((row) => isObject(row) && fields.every((f) => isText(row[f])));

/** Parti che un report puo' non avere. Se ci sono, devono avere la forma che le schermate leggono. */
const OPTIONAL: Record<string, (v: unknown) => boolean> = {
  gc: isTexts,
  bracket: (v) => isObject(v) && isText(v.valore) && isText(v.nota),
  ventaglio: isTexts,
  intro: isText,
  pro: isTexts,
  contro: isTexts,
  rubrica: rows("voce", "giudizio", "nota"),
  lavori: rows("priorita", "titolo", "testo"),
  scambi: rows("esce", "entra", "fiducia", "motivo"),
  effetto: rows("voce", "prima", "dopo"),
  pari: isTexts,
  scartate: isTexts,
  desideri: rows("nome", "motivo"),
  confronto: rows("titolo", "testo"),
  fonti: rows("percorso", "descrizione"),
  limiti: isText,
};

/** Un mazzo arrivato dal server ha gia' le sue carte: si controlla come quelli di un pacchetto. */
export function isSavedDeck(value: unknown): value is SavedDeck {
  try {
    check(isObject(value) && isObject(value.carte), t`Mancano le carte.`);
    readDeck(value, value.carte);
    return true;
  } catch (e) {
    if (e instanceof PackageError) return false;
    throw e;
  }
}

export type DeckChange = {
  deck: SavedDeck;
  status: "new" | "updated" | "same";
  /** Il mazzo gia' salvato viene da un report piu' recente di quello nel file. */
  isOlder: boolean;
};

export function compareDecks(saved: (SavedDeck | null)[], incoming: SavedDeck[]): DeckChange[] {
  const before = new Map(saved.flatMap((d) => (d ? [[d.id, d] as const] : [])));
  return incoming.map((deck) => {
    const old = before.get(deck.id);
    const status = !old ? "new" : JSON.stringify(old) === JSON.stringify(deck) ? "same" : "updated";
    return { deck, status, isOlder: old !== undefined && old.data > deck.data };
  });
}

/** Nomi delle carte che la factory non ha riconosciuto. */
export const unknownCards = (decks: SavedDeck[]) => [
  ...new Set(
    decks.flatMap((d) =>
      d.lista.filter((l) => d.carte[l.cardId].oracleId === null).map((l) => l.nome)
    )
  ),
];
