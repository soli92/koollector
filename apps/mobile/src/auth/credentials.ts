import { CombinedGraphQLErrors } from "@apollo/client/errors";

import { apolloClient } from "../graphql/client";
import { API_CREDENTIALS, CREATE_API_CREDENTIAL, REVOKE_API_CREDENTIAL } from "../graphql/sync.gql";
import { t } from "../i18n/t";
import { onlineError } from "./expired";
import type { Session } from "./storage";

/** Accesso alla collezione, dato a un programma o a un assistente. */
export type Credential = {
  id: string;
  name: string;
  /** Puo' anche cambiare le quantita'. */
  canWrite: boolean;
  /** Legge anche i mazzi del titolare. */
  canReadDecks: boolean;
  expiresAt: string;
  lastUsedAt: string | null;
  /** Uso anomalo negli ultimi 7 giorni: troppe richieste, oppure molte rifiutate. */
  limitedAt: string | null;
  refusedAt: string | null;
};

const options = (session: Session) => ({
  context: { headers: { authorization: `Bearer ${session.jwt}` } },
  fetchPolicy: "no-cache" as const,
});

export async function listCredentials(session: Session): Promise<Credential[]> {
  const { data } = await apolloClient.query<{ apiCredentials: Credential[] }>({
    query: API_CREDENTIALS,
    ...options(session),
  });
  return data!.apiCredentials;
}

/** Restituisce il codice, che non si puo' rileggere in seguito e non va salvato sul dispositivo. */
export async function createCredential(
  session: Session,
  name: string,
  access: Pick<Credential, "canWrite" | "canReadDecks">
): Promise<string> {
  const { data } = await apolloClient.mutate<{ createApiCredential: { secret: string } }>({
    mutation: CREATE_API_CREDENTIAL,
    variables: { name, ...access },
    ...options(session),
  });
  return data!.createApiCredential.secret;
}

export async function revokeCredential(session: Session, id: string): Promise<void> {
  await apolloClient.mutate({
    mutation: REVOKE_API_CREDENTIAL,
    variables: { id },
    ...options(session),
  });
}

export function credentialError(e: unknown): string {
  const code = CombinedGraphQLErrors.is(e) ? e.errors[0]?.extensions?.code : undefined;
  return code === "TOO_MANY_CREDENTIALS"
    ? t`Hai già 10 accessi. Revocane qualcuno e riprova.`
    : onlineError(e);
}
