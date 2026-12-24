import { CombinedGraphQLErrors } from "@apollo/client/errors";

import type { Session } from "../auth/storage";
import { API_URL } from "../config";
import { getDb } from "../db/db";
import { apolloClient } from "../graphql/client";
import {
  ACCEPT_DECK_INVITE,
  CREATE_DECK_INVITE,
  DECK_INVITE,
  DECK_SHARES,
  END_DECK_SHARE,
} from "../graphql/sync.gql";
import { t } from "../i18n/t";

export type DeckShare = {
  id: string;
  /** false: invito mandato e non ancora accettato. */
  accepted: boolean;
  memberName: string | null;
  expiresAt: string;
};

export type DeckInvite = { deckName: string; ownerName: string | null };

const options = (session: Session) => ({
  context: { headers: { authorization: `Bearer ${session.jwt}` } },
  fetchPolicy: "no-cache" as const,
});

/** Crea un invito e ne restituisce il link, che non si puo' rileggere in seguito. */
export async function createInvite(session: Session, deckId: string): Promise<string> {
  const { data } = await apolloClient.mutate<{ createDeckInvite: { token: string } }>({
    mutation: CREATE_DECK_INVITE,
    variables: { deckId },
    ...options(session),
  });
  return `${API_URL}/invito#${data!.createDeckInvite.token}`;
}

export async function listShares(session: Session, deckId: string): Promise<DeckShare[]> {
  const { data } = await apolloClient.query<{ deckShares: DeckShare[] }>({
    query: DECK_SHARES,
    variables: { deckId },
    ...options(session),
  });
  return data!.deckShares;
}

export async function endShare(session: Session, id: string): Promise<void> {
  await apolloClient.mutate({
    mutation: END_DECK_SHARE,
    variables: { id },
    ...options(session),
  });
}

/** Rinuncia a un mazzo ricevuto, che sparisce subito anche da qui. */
export async function leaveShared(session: Session, id: string): Promise<void> {
  await endShare(session, id);
  const db = await getDb(session.user.id);
  await db.runAsync("DELETE FROM shared_decks WHERE id = ?", [id]);
}

export async function readInvite(session: Session, token: string): Promise<DeckInvite> {
  const { data } = await apolloClient.query<{ deckInvite: DeckInvite }>({
    query: DECK_INVITE,
    variables: { token },
    ...options(session),
  });
  return data!.deckInvite;
}

export async function acceptInvite(session: Session, token: string): Promise<string> {
  const { data } = await apolloClient.mutate<{ acceptDeckInvite: string }>({
    mutation: ACCEPT_DECK_INVITE,
    variables: { token },
    ...options(session),
  });
  return data!.acceptDeckInvite;
}

const MESSAGES: Record<string, string> = {
  INVITE_NOT_VALID: t`Questo invito non vale più: può essere scaduto, annullato o già usato da un’altra persona. Chiedine uno nuovo a chi te lo ha mandato.`,
  OWN_DECK: t`Questo mazzo è tuo: l’invito serve alle altre persone.`,
  DECK_NOT_FOUND: t`Il mazzo non è ancora online. Aspetta la fine della sincronizzazione e riprova.`,
  TOO_MANY_SHARES: t`Questo mazzo ha già 50 inviti. Annullane qualcuno e riprova.`,
};

export function sharingError(e: unknown): string {
  const code = CombinedGraphQLErrors.is(e) ? e.errors[0]?.extensions?.code : undefined;
  return MESSAGES[String(code)] ?? t`Operazione non riuscita. Controlla la connessione e riprova.`;
}
