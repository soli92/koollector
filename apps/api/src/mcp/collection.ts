import { randomUUID } from "node:crypto";
import { GraphQLError } from "graphql";

import { seal } from "../auth/jwt.js";
import { collectionCards, type Credential } from "../graphql/credentials.js";
import { resolvers, type GqlContext } from "../graphql/resolvers.js";
import { findByIds, findByName, findPrint, ScryfallError, withoutEdition, type Card } from "./scryfall.js";

/** Un errore da mostrare all'agente cosi' com'e'. */
export class Refused extends Error {}

export type Owned = Card & { quantity: number; updatedAt?: string | null };
export type McpContext = GqlContext & { credential: Credential };

/** Tutta la collezione, della stessa versione: se cambia durante la lettura si ricomincia. */
export async function readCollection({ pool, credential }: McpContext) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let page = await collectionCards(pool, credential, null);
    const { version } = page;
    const cards = [...page.cards];
    while (page.nextAfter && page.version === version) {
      page = await collectionCards(pool, credential, page.nextAfter);
      cards.push(...page.cards);
    }
    if (page.version === version) return { version, cards: cards as Owned[] };
  }
  throw new Refused("La collezione sta cambiando: riprovare tra un minuto");
}

/** Minuscole e senza accenti. */
export const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export type Request = {
  card_id?: string;
  name?: string;
  set?: string;
  collector_number?: string;
  lang?: string;
  quantity: number;
};
export type Step = { card: Card; from: number; to: number; updatedAt?: string | null };

const labelOf = (r: Request) =>
  r.name ?? (r.set ? `${r.set} ${r.collector_number ?? ""}`.trim() : (r.card_id ?? "?"));

async function resolve(r: Request): Promise<Card | null> {
  if (r.set && r.collector_number) {
    return findPrint(r.set.toLowerCase(), r.collector_number, (r.lang ?? "en").toLowerCase());
  }
  const card = await findByName(r.name!);
  return card && withoutEdition(card);
}

/** Che cosa cambierebbe adesso. Le quantita' gia' giuste non ci sono; un dubbio su una carta ferma tutto. */
export async function plan(ctx: McpContext, requests: Request[]): Promise<Step[]> {
  const { cards } = await readCollection(ctx);
  const owned = new Map(cards.map((c) => [c.cardId, c]));
  const ids = requests.flatMap((r) => (r.card_id ? [r.card_id.toLowerCase()] : []));
  const missing = [...new Set(ids.filter((id) => !owned.has(id)))];
  const known = missing.length ? await findByIds(missing) : new Map<string, Card>();

  const problems: string[] = [];
  const steps = new Map<string, Step>();
  for (const r of requests) {
    const label = labelOf(r);
    let card: Card | null | undefined;
    if (r.card_id) {
      const id = r.card_id.toLowerCase();
      card = owned.get(id) ?? known.get(id);
    } else if (r.set ? r.collector_number : r.name) {
      card = await resolve(r);
    } else {
      problems.push(`${label}: indicare card_id, oppure set e collector_number, oppure name`);
      continue;
    }
    if (!card) {
      problems.push(`${label}: carta non trovata`);
      continue;
    }
    // Un numero sbagliato indicherebbe un'altra carta: il nome fa da controprova.
    if (r.name && (r.card_id || r.set)) {
      const names = [card.name, card.printedName ?? ""].flatMap((n) => [n, ...n.split(" // ")]);
      if (!names.map(plain).includes(plain(r.name))) {
        problems.push(`${label}: l'edizione indicata e' di «${card.name}»`);
        continue;
      }
    }
    if (steps.has(card.cardId)) {
      problems.push(`${label}: indicata due volte`);
      continue;
    }
    const before = owned.get(card.cardId);
    steps.set(card.cardId, {
      card: before ?? card,
      from: before?.quantity ?? 0,
      to: r.quantity,
      updatedAt: before?.updatedAt,
    });
  }
  if (problems.length) throw new Refused(`Nessuna modifica preparata.\n${problems.join("\n")}`);
  return [...steps.values()].filter((s) => s.from !== s.to);
}

export const CODE_MINUTES = 15;

/**
 * Lega la conferma a chi chiede, alle carte e alle quantita' di prima e di dopo: se una cambia, il codice
 * non vale piu'. Cosi' non serve conservare nulla sul server. Vale da 15 a 30 minuti.
 */
function codeOf(credential: Credential, steps: Step[], ago = 0): string {
  const period = Math.floor(Date.now() / (CODE_MINUTES * 60_000)) - ago;
  const rows = steps.map((s) => [s.card.cardId, s.from, s.to].join(" ")).sort();
  return seal("mcp-confirm", [credential.id, period, ...rows].join("\n"));
}

export const confirmationCode = (credential: Credential, steps: Step[]) => codeOf(credential, steps);

export const isConfirmed = (credential: Credential, steps: Step[], code: string) =>
  [0, 1].some((ago) => codeOf(credential, steps, ago) === code.trim().toLowerCase());

/** Scrive con pushEvents, che controlla permesso e contenuto. Restituisce i rifiuti e le carte non risultate. */
export async function write(ctx: McpContext, steps: Step[]): Promise<string[]> {
  const { collectionId } = ctx.credential;
  const events = steps.map(({ card, to, updatedAt }) => {
    // La data supera quella della riga letta, altrimenti l'app ignorerebbe la modifica.
    const last = updatedAt ? Date.parse(updatedAt) + 1 : 0;
    const at = new Date(Math.max(Date.now(), last || 0)).toISOString();
    const { cardId, oracleId, name, printedName, setCode, setName, collectorNumber, lang, imageUrl } = card;
    return {
      eventId: randomUUID(),
      collectionId,
      entityType: "owned_cards",
      entityId: cardId,
      op: "UPSERT",
      payload: {
        cardId, oracleId, name, printedName, setCode, setName, collectorNumber, lang, imageUrl,
        quantity: to,
        updatedAt: at,
      },
      clientTs: at,
      actorUserId: "",
    };
  });
  const input = { deviceId: ctx.credential.id, events };
  const { acks } = await resolvers.Mutation.pushEvents(undefined, { input }, ctx);
  const failed = new Map(
    acks.flatMap((a, i) => (a.status === "ACKED" ? [] : [[steps[i].card.cardId, a.reason ?? "rifiutata"]]))
  );
  // Accettata non vuol dire valida: una modifica con data piu' recente, fatta altrove, vince.
  const now = new Map((await readCollection(ctx)).cards.map((c) => [c.cardId, c.quantity]));
  return steps.flatMap(({ card, to }) => {
    const reason = failed.get(card.cardId);
    if (reason) return [`${card.name}: ${reason}`];
    const quantity = now.get(card.cardId) ?? 0;
    return quantity === to ? [] : [`${card.name}: risultano ${quantity} copie invece di ${to}`];
  });
}

/** Dipende dalla richiesta, non da un guasto. */
export const isExpected = (e: unknown): e is Error =>
  e instanceof Refused || e instanceof ScryfallError || e instanceof GraphQLError;

/** Il testo di un errore per l'agente: niente dettagli del database. */
export function explain(e: unknown): string {
  if (isExpected(e)) return e.message;
  console.error("mcp:", e);
  return "Errore interno: riprovare tra poco";
}
