import type { Session } from "../auth/storage";
import { getDb } from "../db/db";
import { isSavedDeck } from "../decks/importPackage";
import type { SavedDeck } from "../decks/store";
import { apolloClient } from "../graphql/client";
import { SHARED_DECK, SHARED_DECKS } from "../graphql/sync.gql";

type Entry = { id: string; ownerName: string | null; version: string };

/**
 * Allinea i mazzi condivisi a quelli del server: toglie quelli che non si possono piu' vedere e
 * scarica solo quelli cambiati, che restituisce.
 */
export async function syncShared(session: Session): Promise<SavedDeck[]> {
  const db = await getDb(session.user.id);
  const options = {
    context: { headers: { authorization: `Bearer ${session.jwt}` } },
    fetchPolicy: "no-cache" as const,
  };
  const { data } = await apolloClient.query<{ sharedDecks: Entry[] }>({
    query: SHARED_DECKS,
    ...options,
  });
  if (!data) throw new Error("sharedDecks senza risposta");
  const entries = data.sharedDecks;
  await db.runAsync("DELETE FROM shared_decks WHERE id NOT IN (SELECT value FROM json_each(?))", [
    JSON.stringify(entries.map((e) => e.id)),
  ]);

  const saved = await db.getAllAsync<{ id: string; version: string }>(
    "SELECT id, version FROM shared_decks",
    []
  );
  const versions = new Map(saved.map((s) => [s.id, s.version]));
  const received: SavedDeck[] = [];
  for (const { id, ownerName, version } of entries) {
    if (versions.get(id) === version) continue;
    const { data: answer } = await apolloClient.query<{
      sharedDeck: { version: string; data: unknown } | null;
    }>({ query: SHARED_DECK, variables: { id }, ...options });
    const deck = answer?.sharedDeck;
    if (!deck) continue; // tolto nel frattempo: sparira' alla prossima sincronizzazione
    if (!isSavedDeck(deck.data)) {
      console.warn("mazzo condiviso non leggibile", id);
      continue;
    }
    await db.runAsync(
      "INSERT OR REPLACE INTO shared_decks(id, owner_name, version, data) VALUES (?, ?, ?, ?)",
      [id, ownerName, deck.version, JSON.stringify(deck.data)]
    );
    received.push(deck.data);
  }
  return received;
}
