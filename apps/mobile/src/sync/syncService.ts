import { apolloClient } from "../graphql/client";
import { CREATE_COLLECTION, PUSH_EVENTS, PULL_CHANGES } from "../graphql/sync.gql";
import { randomUUID } from "expo-crypto";
import type { SQLiteDatabase } from "expo-sqlite";
import type { Session } from "../auth/storage";
import { personalCollectionId, upsertCard } from "../collection/collection";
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
        "SELECT * FROM outbox WHERE status = 'PENDING' ORDER BY rowid ASC LIMIT ?",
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

async function applyChange(db: SQLiteDatabase, change: any) {
    if (change.entityType === "owned_cards" && change.op === "UPSERT") {
        await upsertCard(db, change.collectionId, change.payload);
    }
}

/** Sincronizza la collezione personale; la prima volta la crea sul server. */
export async function syncPersonal(session: Session) {
    const userId = session.user.id;
    const collectionId = personalCollectionId(userId);
    const db = await getDb(userId);

    const known = await db.getAllAsync("SELECT 1 FROM collections WHERE id = ?", [collectionId]);
    if (!known.length) {
        const name = "La mia collezione";
        // Ripetibile: se esiste gia', creata da un altro dispositivo, il server restituisce quella.
        await apolloClient.mutate({
            mutation: CREATE_COLLECTION,
            variables: { input: { id: collectionId, name } },
            context: authContext(session),
        });
        await db.runAsync("INSERT OR IGNORE INTO collections(id, name) VALUES (?, ?)", [collectionId, name]);
    }
    return syncOnce({ session, deviceId: await getDeviceId(db), collectionIds: [collectionId] });
}

async function getDeviceId(db: SQLiteDatabase): Promise<string> {
    await db.runAsync("INSERT OR IGNORE INTO cursor_store(key, value) VALUES ('deviceId', ?)", [randomUUID()]);
    const rows = await db.getAllAsync<{ value: string }>("SELECT value FROM cursor_store WHERE key = 'deviceId'", []);
    return rows[0].value;
}

const authContext = (session: Session) => ({ headers: { authorization: `Bearer ${session.jwt}` } });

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
    const context = authContext(session);

    // 1) PUSH: a gruppi, finche' il server ne conferma. Quelli rifiutati restano in attesa.
    let pushed = 0;
    while (true) {
        const pending = await getPendingOutbox(db, 200);
        if (!pending.length) break;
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
        pushed += ackedIds.length;
        if (!ackedIds.length || pending.length < 200) break;
    }

    // 2) PULL
    let pulled = 0;
    for (const collectionId of params.collectionIds) {
        pulled += await pullCollection(db, context, deviceId, collectionId);
    }

    return { pushed, pulled };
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
