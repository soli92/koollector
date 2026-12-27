import type { Request as Req, RequestHandler } from "express";
import type { Pool } from "pg";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";

import { record, type Outcome } from "../graphql/audit.js";
import type { Credential } from "../graphql/credentials.js";
import { collectionHistory } from "../graphql/history.js";
import {
  CODE_MINUTES,
  confirmationCode,
  explain,
  isExpected,
  isConfirmed,
  plain,
  plan,
  readCollection,
  Refused,
  write,
  type McpContext,
  type Step,
} from "./collection.js";
import { listDecks, readDeck } from "./decks.js";
import type { Card } from "./scryfall.js";

const PAGE = 100;
const MAX_CHANGES = 50;

/** Una riga per l'agente: niente immagini ne' date, che occupano spazio e non servono. */
const brief = (c: Card) => ({
  card_id: c.cardId,
  name: c.name,
  printed_name: c.printedName ?? undefined,
  set: c.setCode ?? undefined,
  set_name: c.setName ?? undefined,
  collector_number: c.collectorNumber ?? undefined,
  lang: c.lang ?? undefined,
});
const briefStep = (s: Step) => ({ ...brief(s.card), from: s.from, to: s.to });

type Result = { content: { type: "text"; text: string }[]; isError?: boolean };

const quantity = z.number().int().min(0).max(9999).describe("Quantita' finale, non la differenza; 0 toglie la carta");

/** Uno per richiesta, con la credenziale di chi chiama: nulla resta in memoria tra una richiesta e l'altra. */
function buildServer(ctx: McpContext): McpServer {
  const { credential, pool } = ctx;
  const answer = async (tool: string, work: () => Promise<object>): Promise<Result> => {
    let text: string;
    let outcome: Outcome = "ok";
    try {
      text = JSON.stringify(await work());
    } catch (e) {
      outcome = isExpected(e) ? "refused" : "error";
      text = explain(e);
    }
    await record(pool, credential.id, `mcp:${tool}`, outcome);
    return { content: [{ type: "text", text }], ...(outcome !== "ok" && { isError: true }) };
  };
  const server = new McpServer(
    { name: "koollector", title: "Koollector", version: "1.0.0" },
    {
      instructions: `Collezione di carte Magic di una persona. Ogni riga e' una stampa; senza set l'edizione non e' stata scelta. ${
        credential.canWrite
          ? "Per modificare: preview_changes, poi mostrare le modifiche alla persona e aspettare il suo si', poi apply_changes."
          : "Questo accesso e' in sola lettura: per modificare serve un accesso creato nell'app con «Leggere e modificare»."
      }`,
    }
  );

  server.registerTool(
    "search_collection",
    {
      title: "Cerca nella collezione",
      description: `Carte possedute, per nome (anche tradotto) o edizione, ${PAGE} per volta. Senza filtri, tutta la collezione. I totali valgono per tutti i risultati.`,
      inputSchema: z.object({
        name: z.string().max(200).optional().describe("Parole del nome, in qualsiasi ordine"),
        set: z.string().max(100).optional().describe("Codice o nome dell'edizione, per esempio mh3"),
        offset: z.number().int().min(0).optional().describe("next_offset della risposta prima"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ name, set, offset = 0 }) =>
      answer("search_collection", async () => {
        const { version, cards } = await readCollection(ctx);
        const words = plain(name ?? "").split(/\s+/).filter(Boolean);
        const wanted = set && plain(set);
        const found = cards
          .filter((c) => {
            const names = plain(`${c.name} ${c.printedName ?? ""}`);
            return (
              words.every((w) => names.includes(w)) &&
              (!wanted || c.setCode === wanted || plain(c.setName ?? "").includes(wanted))
            );
          })
          .sort((a, b) => a.name.localeCompare(b.name) || a.cardId.localeCompare(b.cardId));
        const next = offset + PAGE;
        return {
          version,
          total_cards: new Set(found.map((c) => c.oracleId)).size,
          total_copies: found.reduce((n, c) => n + c.quantity, 0),
          next_offset: next < found.length ? next : null,
          cards: found.slice(offset, next).map((c) => ({ ...brief(c), quantity: c.quantity })),
        };
      })
  );

  if (credential.canReadDecks) {
    server.registerTool(
      "list_decks",
      {
        title: "Elenco dei mazzi",
        description: "I mazzi della persona, con comandante e colori. Non comprende quelli che altri condividono con lei.",
        inputSchema: z.object({}),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      () => answer("list_decks", () => listDecks(ctx))
    );
    server.registerTool(
      "get_deck",
      {
        title: "Un mazzo e le carte che mancano",
        description:
          "Le carte di un mazzo, con copie possedute e mancanti. Vale ogni stampa; le terre base non mancano mai. Una copia usata in piu' mazzi risulta posseduta in ognuno.",
        inputSchema: z.object({
          deck_id: z.string().min(1).max(200).describe("Da list_decks"),
          missing_only: z.boolean().optional().describe("Solo le carte che mancano"),
        }),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      ({ deck_id, missing_only = false }) =>
        answer("get_deck", () => readDeck(ctx, deck_id, missing_only))
    );
  }

  server.registerTool(
    "collection_changes",
    {
      title: "Modifiche alla collezione",
      description: "Che cosa e' cambiato nelle quantita', dalla modifica piu' recente, 100 per volta.",
      inputSchema: z.object({
        since_version: z
          .string()
          .regex(/^\d{1,18}$/)
          .optional()
          .describe("version di una lettura precedente: solo cio' che e' arrivato dopo"),
        before: z.string().regex(/^\d{1,18}$/).optional().describe("next_before della risposta prima"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ since_version, before }) =>
      answer("collection_changes", async () => {
        const { changes, nextBefore } = await collectionHistory(pool, credential.ownerId, { before });
        const since = BigInt(since_version ?? 0);
        const recent = changes.filter((c) => BigInt(c.id) > since);
        return {
          next_before: recent.length === changes.length ? nextBefore : null,
          changes: recent.map((c) => ({
            card_id: c.cardId,
            name: c.name,
            set_name: c.setName ?? undefined,
            collector_number: c.collectorNumber ?? undefined,
            lang: c.lang ?? undefined,
            from: c.from,
            to: c.to,
            at: c.at,
            // Il nome degli altri accessi non serve a chi legge.
            source: c.source ?? undefined,
          })),
        };
      })
  );

  if (!credential.canWrite) return server;

  server.registerTool(
    "preview_changes",
    {
      title: "Prepara le modifiche",
      description:
        "Mostra che cosa cambierebbe, senza cambiare nulla, e restituisce il codice per apply_changes. Le modifiche vanno mostrate alla persona prima di applicarle.",
      inputSchema: z.object({
        changes: z
          .array(
            z.object({
              card_id: z.uuid().optional().describe("Da search_collection: per una carta gia' posseduta"),
              set: z.string().min(1).max(10).optional().describe("Codice dell'edizione, con collector_number"),
              collector_number: z.string().min(1).max(20).optional(),
              lang: z.string().min(2).max(5).optional().describe("Lingua della stampa; se manca, en"),
              name: z
                .string()
                .min(1)
                .max(200)
                .optional()
                .describe("Da solo: carta senza edizione scelta. Con set o card_id: controprova"),
              quantity,
            })
          )
          .min(1)
          .max(MAX_CHANGES),
      }),
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    ({ changes }) =>
      answer("preview_changes", async () => {
        const steps = await plan(ctx, changes);
        if (!steps.length) return { changes: [], note: "Le quantita' sono gia' queste: niente da applicare" };
        return {
          changes: steps.map(briefStep),
          confirmation_code: confirmationCode(credential, steps),
          note: `Mostrare le modifiche alla persona e aspettare il suo si'. Il codice vale almeno ${CODE_MINUTES} minuti e solo per queste quantita'.`,
        };
      })
  );

  server.registerTool(
    "apply_changes",
    {
      title: "Applica le modifiche",
      description:
        "Cambia davvero la collezione. Solo dopo che la persona ha visto le modifiche di preview_changes e ha detto di si'. Vuole le stesse carte e quantita' e il codice dell'anteprima.",
      inputSchema: z.object({
        changes: z
          .array(z.object({ card_id: z.uuid().describe("Dall'anteprima"), quantity }))
          .min(1)
          .max(MAX_CHANGES)
          .describe("card_id e `to` di ogni riga dell'anteprima"),
        confirmation_code: z.string().max(40),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ changes, confirmation_code }) =>
      answer("apply_changes", async () => {
        const steps = await plan(ctx, changes);
        if (!steps.length) return { applied: [], note: "Le quantita' sono gia' queste" };
        if (!isConfirmed(credential, steps, confirmation_code)) {
          throw new Refused(
            "Non applicato: le modifiche non sono quelle dell'anteprima, la collezione e' cambiata nel frattempo o il codice e' scaduto. Rifare preview_changes e mostrarlo alla persona"
          );
        }
        const problems = await write(ctx, steps);
        return {
          applied: steps.map(briefStep),
          ...(problems.length && { problems }),
          note: "I telefoni la ricevono alla prossima sincronizzazione",
        };
      })
  );
  return server;
}

/** Endpoint MCP per gli agenti (docs/api/mcp.md). Chi chiama e' gia' stato riconosciuto da authMiddleware. */
export function mcpHandler(pool: Pool): RequestHandler {
  const handler = toNodeHandler(
    createMcpHandler(
      ({ authInfo }) => {
        const credential = authInfo?.extra?.credential as Credential | undefined;
        if (!credential) throw new Error("mcp senza credenziale");
        return buildServer({ pool, actorUserId: null, credential });
      },
      // Nessun avviso da inviare: un flusso aperto terrebbe solo occupata la funzione su Vercel.
      { maxSubscriptions: 0, onerror: (e) => console.error("mcp:", e.message) }
    )
  );
  return (req: Req, res, next) => {
    const { credential } = req;
    // `token` resta vuoto: il segreto non serve oltre il riconoscimento.
    const auth = { token: "", clientId: credential!.id, scopes: [], extra: { credential } };
    handler(Object.assign(req, { auth }), res, req.body).catch(next);
  };
}
