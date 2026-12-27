import { CombinedGraphQLErrors, ServerError } from "@apollo/client/errors";

import { t } from "../i18n/t";

export class SessionExpiredError extends Error {}

/** Il motivo di un'operazione online non riuscita, quando non ce n'e' uno piu' preciso. */
export function onlineError(e: unknown): string {
  const isExpired =
    e instanceof SessionExpiredError ||
    (ServerError.is(e) && e.statusCode === 401) ||
    (CombinedGraphQLErrors.is(e) && e.errors[0]?.extensions?.code === "UNAUTHENTICATED");
  return isExpired
    ? t`Accesso scaduto: torna al Profilo, rientra con Google e riprova.`
    : t`Operazione non riuscita. Controlla la connessione e riprova.`;
}
