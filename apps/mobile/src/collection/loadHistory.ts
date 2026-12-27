import { apolloClient } from "../graphql/client";
import { COLLECTION_HISTORY } from "../graphql/sync.gql";
import type { Session } from "../auth/storage";
import type { Change } from "./history";

/** Le modifiche arrivate online, dalla piu' recente. `before`: nextBefore della pagina prima. */
export async function loadHistory(
  session: Session,
  oracleId: string | undefined,
  before: string | null
): Promise<{ nextBefore: string | null; changes: Change[] }> {
  const { data } = await apolloClient.query<{
    collectionHistory: { nextBefore: string | null; changes: Change[] };
  }>({
    query: COLLECTION_HISTORY,
    variables: { before, oracleId },
    context: { headers: { authorization: `Bearer ${session.jwt}` } },
    fetchPolicy: "no-cache",
  });
  return data!.collectionHistory;
}
