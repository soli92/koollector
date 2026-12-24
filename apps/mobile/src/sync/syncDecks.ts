import { CombinedGraphQLErrors } from "@apollo/client/errors";
import type { SQLiteDatabase } from "expo-sqlite";

import type { Session } from "../auth/storage";
import { getDb } from "../db/db";
import { isSavedDeck } from "../decks/importPackage";
import type { SavedDeck } from "../decks/store";
import { apolloClient } from "../graphql/client";
import { PULL_DECKS, SAVE_DECK } from "../graphql/sync.gql";

type RemoteDeck = { id: string; data: unknown; updatedAt: string };
type LocalDeck = { id: string; data: string; importedAt: string; deleted: number };

const CURSOR = "decksCursor";

/**
 * Manda i mazzi cambiati qui, scarica quelli cambiati altrove e li restituisce. L'ordine conta: solo dopo l'invio
 * si sa se la versione di qui e' ancora la piu' recente.
 */
export async function syncDecks(session: Session): Promise<SavedDeck[]> {
  const db = await getDb(session.user.id);
  // `no-cache`: i mazzi stanno gia' nell'archivio, una copia in memoria sarebbe solo peso.
  const options = {
    context: { headers: { authorization: `Bearer ${session.jwt}` } },
    fetchPolicy: "no-cache" as const,
  };

  const pending = await db.getAllAsync<LocalDeck>(
    "SELECT id, data, imported_at AS importedAt, deleted FROM decks WHERE pending = 1",
    []
  );
  // Uno alla volta: tutti insieme potrebbero superare il limite di 1 MB per richiesta.
  for (const deck of pending) await pushDeck(db, options, deck);

  const received: SavedDeck[] = [];
  while (true) {
    const [cursor] = await db.getAllAsync<{ value: string }>(
      "SELECT value FROM cursor_store WHERE key = ?",
      [CURSOR]
    );
    const { data } = await apolloClient.query<{
      pullDecks: { next: string; decks: RemoteDeck[] };
    }>({ query: PULL_DECKS, variables: { since: cursor?.value ?? "0" }, ...options });
    const page = data?.pullDecks;
    if (!page?.decks.length) return received;
    for (const deck of page.decks) {
      await receive(db, deck);
      if (isSavedDeck(deck.data)) received.push(deck.data);
    }
    // Solo dopo aver salvato la pagina: se l'app si chiude prima, la riscarica.
    await db.runAsync("INSERT OR REPLACE INTO cursor_store(key, value) VALUES (?, ?)", [
      CURSOR,
      page.next,
    ]);
  }
}

type Options = { context: object; fetchPolicy: "no-cache" };

async function pushDeck(db: SQLiteDatabase, options: Options, deck: LocalDeck) {
  const { id, importedAt, deleted } = deck;
  const data = deleted ? null : JSON.parse(deck.data);
  let current: RemoteDeck | null | undefined;
  try {
    const result = await apolloClient.mutate<{ saveDeck: { current: RemoteDeck | null } }>({
      mutation: SAVE_DECK,
      variables: { input: { id, data, updatedAt: importedAt } },
      ...options,
    });
    if (!result.data) throw new Error("saveDeck senza risposta");
    current = result.data.saveDeck.current;
  } catch (e) {
    // Un mazzo che il server rifiuta resta in attesa e non ferma gli altri.
    if (!isRejected(e)) throw e;
    console.warn("saveDeck", id, e.message);
    return;
  }
  // Se intanto il mazzo e' cambiato di nuovo, resta da inviare.
  await db.runAsync("UPDATE decks SET pending = 0 WHERE id = ? AND imported_at = ?", [
    id,
    importedAt,
  ]);
  if (current) await receive(db, current);
  await db.runAsync("DELETE FROM decks WHERE deleted = 1 AND pending = 0", []);
}

const isRejected = (e: unknown): e is CombinedGraphQLErrors =>
  CombinedGraphQLErrors.is(e) && e.errors.every((x) => x.extensions?.code === "BAD_USER_INPUT");

/** Non tocca un mazzo cambiato qui e non ancora inviato: lo decidera' il prossimo invio. */
async function receive(db: SQLiteDatabase, { id, data, updatedAt }: RemoteDeck) {
  if (data === null) {
    await db.runAsync("DELETE FROM decks WHERE id = ? AND pending = 0", [id]);
  } else if (isSavedDeck(data) && data.id === id) {
    await db.runAsync(
      `INSERT INTO decks(id, data, imported_at, pending) VALUES (?, ?, ?, 0)
       ON CONFLICT(id) DO UPDATE SET data = excluded.data, imported_at = excluded.imported_at, deleted = 0
       WHERE decks.pending = 0`,
      [id, JSON.stringify(data), updatedAt]
    );
  } else {
    console.warn("mazzo ricevuto non leggibile", id);
  }
}
