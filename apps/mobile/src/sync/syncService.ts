import { apolloClient } from "../graphql/client";
import { PUSH_EVENTS, PULL_CHANGES } from "../graphql/sync.gql";
import type { SQLiteDatabase } from "expo-sqlite";
import type { Session } from "../auth/storage";
import { getDb } from "../db/db";

// Un cursore per collezione: con uno solo, una collezione aggiunta dopo partirebbe
// dal punto raggiunto dalle altre e il suo storico non verrebbe mai scaricato.
const cursorKey = (collectionId: string) => `serverCursor:${collectionId}`;

async function getCursor(db: SQLiteDatabase, collectionId: string): Promise<string> {
    const rows = await db.getAllAsync<{ value: string }>(
        "SELECT value FROM cursor_store WHERE key = ?",
        [cursorKey(collectionId)]
    );
    return rows[0]?.value ?? "0";
}

async function setCursor(db: SQLiteDatabase, collectionId: string, value: string) {
    await db.runAsync(
        "INSERT INTO cursor_store(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        [cursorKey(collectionId), value]
    );
}

// helper: prendi batch outbox pending
async function getPendingOutbox(db: SQLiteDatabase, limit = 100) {
    return db.getAllAsync<any>(
        "SELECT * FROM outbox WHERE status = 'PENDING' ORDER BY created_at ASC LIMIT ?",
        [limit]
    );
}

async function markAcked(db: SQLiteDatabase, ids: string[]) {
    if (!ids.length) return;
    // semplice: aggiorna uno per uno (puoi ottimizzare dopo)
    for (const id of ids) {
        await db.runAsync("UPDATE outbox SET status='ACKED' WHERE id=?", [id]);
    }
}

// APPLY changes (LWW su updated_at)
async function applyChange(db: SQLiteDatabase, change: any) {

    // Esempio per entity_type "owned_cards" (adatta quando aggiungi le tabelle dominio)
    if (change.entityType === "owned_cards" && change.op === "UPSERT") {
        const payload = change.payload; // object
        // LWW: aggiorna solo se incoming.updatedAt >= local.updatedAt
        // Qui assumiamo una tabella owned_cards locale con campo updated_at.
        await db.runAsync(
            `
      INSERT INTO owned_cards(id, card_id, owner_user_id, quantity, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        card_id=excluded.card_id,
        owner_user_id=excluded.owner_user_id,
        quantity=excluded.quantity,
        updated_at=excluded.updated_at
      WHERE owned_cards.updated_at < excluded.updated_at
      `,
            [payload.id, payload.cardId, payload.ownerUserId, payload.quantity, payload.updatedAt]
        );
    }

    if (change.entityType === "owned_cards" && change.op === "DELETE") {
        await db.runAsync("DELETE FROM owned_cards WHERE id = ?", [change.entityId]);
    }
}

/**
 * Archivio e token vengono dalla stessa sessione, fissata all'inizio: se nel frattempo si cambia
 * account, le modifiche di uno non partono a nome dell'altro.
 */
export async function syncOnce(params: {
    session: Session;
    deviceId: string;
    collectionIds: string[];
}) {
    const { session, deviceId } = params;
    const db = await getDb(session.user.id);
    const context = { headers: { authorization: `Bearer ${session.jwt}` } };

    // 1) PUSH
    const pending = await getPendingOutbox(db, 200);

    if (pending.length) {
        const events = pending.map((row) => ({
            eventId: row.id,
            collectionId: row.collection_id,
            entityType: row.entity_type,
            entityId: row.entity_id,
            op: row.op,
            payload: row.payload_json ? JSON.parse(row.payload_json) : null,
            clientTs: row.updated_at,
            actorUserId: session.user.id,
        }));

        const pushRes = await apolloClient.mutate<any>({
            mutation: PUSH_EVENTS,
            variables: { input: { deviceId, events } },
            context,
        });

        const acks = pushRes.data?.pushEvents?.acks ?? [];
        const ackedIds = acks.filter((a: any) => a.status === "ACKED").map((a: any) => a.eventId);
        await markAcked(db, ackedIds);
    }

    // 2) PULL
    let pulled = 0;
    for (const collectionId of params.collectionIds) {
        pulled += await pullCollection(db, context, deviceId, collectionId);
    }

    return { pushed: pending.length, pulled };
}

/** Il server risponde a pagine: continua finche' non arriva una pagina vuota. */
async function pullCollection(
    db: SQLiteDatabase,
    context: { headers: { authorization: string } },
    deviceId: string,
    collectionId: string
): Promise<number> {
    let pulled = 0;
    while (true) {
        const sinceCursor = await getCursor(db, collectionId);
        const res = await apolloClient.query<any>({
            query: PULL_CHANGES,
            variables: { input: { deviceId, sinceCursor, collectionIds: [collectionId] } },
            fetchPolicy: "network-only",
            context,
        });
        const { changes = [], nextCursor } = res.data?.pullChanges ?? {};
        if (!changes.length) return pulled;

        for (const ch of changes) {
            await applyChange(db, ch);
        }
        // Solo dopo aver applicato la pagina: se l'app si chiude prima, la riscarica.
        await setCursor(db, collectionId, nextCursor);
        pulled += changes.length;
    }
}

export async function enqueueOutbox(userId: string, op: {
    id: string;
    entityType: string;
    entityId: string;
    collectionId: string;
    operation: "UPSERT" | "DELETE";
    payload?: any;
    updatedAt: string;
}) {
    const db = await getDb(userId);
    await db.runAsync(
        `INSERT INTO outbox(id, entity_type, entity_id, collection_id, op, payload_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
            op.id,
            op.entityType,
            op.entityId,
            op.collectionId,
            op.operation,
            op.payload ? JSON.stringify(op.payload) : null,
            op.updatedAt,
        ]
    );
}
