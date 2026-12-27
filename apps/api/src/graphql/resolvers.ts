import type { Pool } from "pg";
import { GraphQLError } from "graphql";
import GraphQLJSON from "graphql-type-json";

import { pullDecks, saveDeck, type SaveDeckInput } from "./decks.js";
import {
  acceptDeckInvite,
  createDeckInvite,
  deckInvite,
  deckShares,
  endDeckShare,
  sharedDeck,
  sharedDecks,
} from "./shares.js";
import {
  collectionCards,
  createCredential,
  listCredentials,
  revokeCredential,
  type Credential,
} from "./credentials.js";
import { collectionHistory } from "./history.js";
import { invalidEvent, requireWritable } from "./events.js";
import { forbidden, isUuid, requireCollectionAccess } from "./access.js";

export type GqlContext = { pool: Pool; actorUserId: string | null; credential?: Credential };

const unauthenticated = () =>
  new GraphQLError("Unauthenticated", { extensions: { code: "UNAUTHENTICATED" } });

/** Serve una sessione dell'app: una credenziale puo' solo leggere la collezione e, se ne ha il permesso, pushEvents. */
function requireAuth(ctx: GqlContext): string {
  if (ctx.credential) {
    throw new GraphQLError("Operazione vietata a una credenziale", {
      extensions: { code: "FORBIDDEN" },
    });
  }
  if (!ctx.actorUserId) throw unauthenticated();
  return ctx.actorUserId;
}

/** Dati non validi del singolo evento (classi SQLSTATE 22 e 23): gli altri eventi del gruppo restano buoni. */
function isInvalidData(e: unknown): e is Error {
  const code = (e as { code?: unknown } | null)?.code;
  return e instanceof Error && typeof code === "string" && /^2[23]/.test(code);
}

/** Chiave arbitraria del lock che mette in fila le scritture su `changes`. */
const CHANGES_LOCK = 7_265_001;

/** L'app ne invia 200 per volta: di piu' terrebbero in attesa le scritture degli altri. */
const MAX_EVENTS = 500;

type PushEventInput = {
  eventId: string;
  collectionId: string;
  entityType: string;
  entityId: string;
  op: string;
  payload: unknown;
  clientTs: string;
  actorUserId: string; // ignored after auth — value comes from verified JWT context
};

export const resolvers = {
  JSON: GraphQLJSON,

  Query: {
    pullDecks: (_: unknown, args: { since: string }, ctx: GqlContext) =>
      pullDecks(ctx.pool, requireAuth(ctx), args.since),

    deckInvite: (_: unknown, args: { token: string }, ctx: GqlContext) =>
      deckInvite(ctx.pool, requireAuth(ctx), args.token),
    deckShares: (_: unknown, args: { deckId: string }, ctx: GqlContext) =>
      deckShares(ctx.pool, requireAuth(ctx), args.deckId),
    sharedDecks: (_: unknown, __: unknown, ctx: GqlContext) =>
      sharedDecks(ctx.pool, requireAuth(ctx)),
    sharedDeck: (_: unknown, args: { id: string }, ctx: GqlContext) =>
      sharedDeck(ctx.pool, requireAuth(ctx), args.id),

    apiCredentials: (_: unknown, __: unknown, ctx: GqlContext) =>
      listCredentials(ctx.pool, requireAuth(ctx)),
    collectionCards: (_: unknown, args: { after?: string | null }, ctx: GqlContext) => {
      if (ctx.credential) return collectionCards(ctx.pool, ctx.credential, args.after);
      const userId = requireAuth(ctx);
      return collectionCards(ctx.pool, { ownerId: userId, collectionId: userId }, args.after);
    },

    collectionHistory: (
      _: unknown,
      args: { before?: string | null; oracleId?: string | null },
      ctx: GqlContext
    ) => collectionHistory(ctx.pool, requireAuth(ctx), args),

    health: async (_: unknown, __: unknown, ctx: GqlContext) => {
      await ctx.pool.query("SELECT 1");
      return "ok";
    },

    pullChanges: async (
      _: unknown,
      args: {
        input: {
          deviceId: string;
          sinceCursor: string;
          collectionIds: string[];
        };
      },
      ctx: GqlContext
    ) => {
      const actorUserId = requireAuth(ctx);

      const { sinceCursor, collectionIds } = args.input;
      const sinceStr = sinceCursor?.trim() || "0";
      try {
        BigInt(sinceStr);
      } catch {
        throw new Error("sinceCursor non numerico");
      }

      if (!collectionIds.length) {
        return { nextCursor: sinceStr, changes: [] as unknown[] };
      }
      await requireCollectionAccess(ctx.pool, actorUserId, collectionIds, "read");

      const result = await ctx.pool.query<{
        cursor: string;
        collection_id: string;
        entity_type: string;
        entity_id: string;
        op: string;
        payload: unknown;
        server_ts: Date;
      }>(
        `SELECT cursor::text AS cursor, collection_id::text, entity_type, entity_id::text, op, payload, server_ts
         FROM changes
         WHERE cursor > $1::bigint AND collection_id = ANY($2::uuid[])
         ORDER BY changes.cursor ASC -- non l'alias "cursor", che e' testo: "10" verrebbe prima di "9"
         LIMIT 200`,
        [sinceStr, collectionIds]
      );

      const rows = result.rows;
      const nextCursor =
        rows.length > 0 ? rows[rows.length - 1].cursor : sinceStr;

      return {
        nextCursor,
        changes: rows.map((r: (typeof rows)[number]) => ({
          collectionId: r.collection_id,
          entityType: r.entity_type,
          entityId: r.entity_id,
          op: r.op,
          payload: r.payload,
          serverTs: r.server_ts.toISOString(),
          serverCursor: r.cursor,
        })),
      };
    },
  },

  Mutation: {
    saveDeck: (_: unknown, args: { input: SaveDeckInput }, ctx: GqlContext) =>
      saveDeck(ctx.pool, requireAuth(ctx), args.input),

    createDeckInvite: (_: unknown, args: { deckId: string }, ctx: GqlContext) =>
      createDeckInvite(ctx.pool, requireAuth(ctx), args.deckId),
    acceptDeckInvite: (_: unknown, args: { token: string }, ctx: GqlContext) =>
      acceptDeckInvite(ctx.pool, requireAuth(ctx), args.token),
    endDeckShare: (_: unknown, args: { id: string }, ctx: GqlContext) =>
      endDeckShare(ctx.pool, requireAuth(ctx), args.id),

    createApiCredential: (
      _: unknown,
      args: { name: string; canWrite?: boolean | null; canReadDecks?: boolean | null },
      ctx: GqlContext
    ) =>
      createCredential(ctx.pool, requireAuth(ctx), args.name, {
        canWrite: args.canWrite === true,
        canReadDecks: args.canReadDecks === true,
      }),
    revokeApiCredential: (_: unknown, args: { id: string }, ctx: GqlContext) =>
      revokeCredential(ctx.pool, requireAuth(ctx), args.id),

    deleteAccount: async (_: unknown, __: unknown, ctx: GqlContext) => {
      // Ripetere la richiesta dopo una risposta persa non e' un errore: l'account non c'e' piu'.
      await ctx.pool.query("SELECT delete_account($1::uuid)", [requireAuth(ctx)]);
      return true;
    },

    /** L'ID lo genera l'app, che lavora anche senza rete: ripetere la richiesta non crea doppioni. */
    createCollection: async (
      _: unknown,
      args: { input: { id: string; name: string } },
      ctx: GqlContext
    ) => {
      const actorUserId = requireAuth(ctx);
      const { id } = args.input;
      const name = args.input.name.trim();
      if (!isUuid(id) || !name || name.length > 200) {
        throw new GraphQLError("Servono un ID UUID e un nome da 1 a 200 caratteri", {
          extensions: { code: "BAD_USER_INPUT" },
        });
      }

      // Una sola istruzione: la collezione non puo' esistere senza il suo proprietario.
      // La collezione personale ha l'ID del suo utente: nessun altro puo' crearla al suo posto.
      const created = await ctx.pool.query<{ id: string; name: string }>(
        `WITH c AS (
           INSERT INTO collections (id, name, created_by_user_id)
           SELECT $1::uuid, $2, $3::uuid
           WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = $1::uuid AND id <> $3::uuid)
             -- Un dispositivo rimasto connesso non deve ricreare i dati di un account eliminato.
             AND EXISTS (SELECT 1 FROM users WHERE id = $3::uuid FOR KEY SHARE)
           ON CONFLICT (id) DO NOTHING
           RETURNING id, name, created_by_user_id
         ), m AS (
           INSERT INTO collection_members (collection_id, user_id, role)
           SELECT id, created_by_user_id, 'owner' FROM c
         )
         SELECT id::text, name FROM c`,
        [id, name, actorUserId]
      );
      if (created.rows[0]) return created.rows[0];

      const existing = await ctx.pool.query<{ id: string; name: string }>(
        `SELECT c.id::text, c.name
         FROM collections c
         JOIN collection_members m ON m.collection_id = c.id AND m.user_id = $2::uuid
         WHERE c.id = $1::uuid AND m.role = 'owner'`,
        [id, actorUserId]
      );
      if (existing.rows[0]) return existing.rows[0];
      const user = await ctx.pool.query("SELECT 1 FROM users WHERE id = $1::uuid", [actorUserId]);
      throw user.rowCount ? forbidden([id]) : unauthenticated();
    },

    pushEvents: async (
      _: unknown,
      args: { input: { deviceId: string; events: PushEventInput[] } },
      ctx: GqlContext
    ) => {
      const { events } = args.input;
      const collectionIds = events.map((ev) => ev.collectionId);
      const actorUserId = ctx.credential
        ? requireWritable(ctx.credential, collectionIds)
        : requireAuth(ctx);
      // Per una credenziale il dispositivo e' lei stessa: cosi' il registro dice chi ha scritto.
      const deviceId = ctx.credential?.id ?? args.input.deviceId;
      if (events.length > MAX_EVENTS) {
        throw new GraphQLError(`Al massimo ${MAX_EVENTS} eventi per richiesta`, {
          extensions: { code: "BAD_USER_INPUT" },
        });
      }
      const acks: { eventId: string; status: string; reason?: string }[] = [];

      const client = await ctx.pool.connect();
      try {
        await client.query("BEGIN");
        await requireCollectionAccess(client, actorUserId, collectionIds, "write");
        // Il cursore e' assegnato all'inserimento ma visibile solo dopo il commit: con due scritture
        // contemporanee un numero piu' basso apparirebbe dopo uno piu' alto, e chi ha gia' scaricato
        // quello alto non lo vedrebbe mai. In fila, i cursori diventano visibili in ordine.
        // Il lock vale per tutte le collezioni perche' pullChanges ne legge piu' d'una con un solo cursore.
        await client.query("SELECT pg_advisory_xact_lock($1)", [CHANGES_LOCK]);

        for (const ev of events) {
          const reason = invalidEvent(ev, !!ctx.credential);
          if (reason) {
            acks.push({ eventId: ev.eventId, status: "FAILED", reason });
            continue;
          }
          // Senza SAVEPOINT un evento non valido annulla l'intera transazione,
          // compresi gli eventi gia' confermati nella risposta.
          await client.query("SAVEPOINT ev");
          try {
            const ins = await client.query(
              `INSERT INTO sync_events (event_id, device_id, actor_user_id, collection_id)
               VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid)
               ON CONFLICT (event_id) DO NOTHING
               RETURNING event_id`,
              [ev.eventId, deviceId, actorUserId, ev.collectionId]
            );

            if (ins.rowCount === 0) {
              // E' un nuovo invio solo se l'evento registrato e' dello stesso utente e della stessa collezione.
              const same = await client.query(
                `SELECT 1 FROM sync_events
                 WHERE event_id = $1::uuid AND actor_user_id = $2::uuid AND collection_id = $3::uuid`,
                [ev.eventId, actorUserId, ev.collectionId]
              );
              acks.push(
                same.rowCount
                  ? { eventId: ev.eventId, status: "ACKED", reason: "duplicate" }
                  : { eventId: ev.eventId, status: "FAILED", reason: "eventId gia' usato" }
              );
            } else {
              await client.query(
                `INSERT INTO changes (collection_id, entity_type, entity_id, op, payload, source_event_id)
                 VALUES ($1::uuid, $2, $3::uuid, $4, $5::jsonb, $6::uuid)`,
                [
                  ev.collectionId,
                  ev.entityType,
                  ev.entityId,
                  ev.op,
                  // pg convertirebbe gli array in array SQL e lascerebbe le stringhe senza virgolette.
                  ev.payload == null ? null : JSON.stringify(ev.payload),
                  ev.eventId,
                ]
              );
              acks.push({ eventId: ev.eventId, status: "ACKED" });
            }
            await client.query("RELEASE SAVEPOINT ev");
          } catch (e) {
            // Database irraggiungibile, deadlock e simili: fallisce tutta la richiesta e l'app riprova.
            if (!isInvalidData(e)) throw e;
            await client.query("ROLLBACK TO SAVEPOINT ev");
            acks.push({
              eventId: ev.eventId,
              status: "FAILED",
              reason: e.message.slice(0, 500),
            });
          }
        }

        // Solo le collezioni della richiesta: il massimo globale rivelerebbe l'attivita' altrui.
        const max = await client.query<{ m: string }>(
          `SELECT COALESCE(MAX(cursor), 0)::text AS m FROM changes
           WHERE collection_id = ANY($1::uuid[])`,
          [collectionIds]
        );
        await client.query("COMMIT");
        return { serverCursor: max.rows[0]?.m ?? "0", acks };
      } catch (e) {
        // Se la connessione e' caduta anche ROLLBACK fallisce: conta l'errore originale.
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  },

  Subscription: {
    ping: {
      subscribe: async function* () {
        while (true) {
          await new Promise((r) => setTimeout(r, 2000));
          yield { ping: "pong" };
        }
      },
    },
  },
};
