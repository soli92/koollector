import { GraphQLError } from "graphql";

import { isUuid } from "./access.js";
import type { Credential } from "./credentials.js";

/**
 * Controllo del contenuto di pushEvents (docs/api/credenziali-e-contratto.md). Una carta che l'archivio
 * dell'app rifiuta fermerebbe per sempre la sincronizzazione della collezione: il registro non si corregge.
 */
type Event = { entityType: string; entityId: string; op: string; payload: unknown };

const TEXTS = ["printedName", "setCode", "setName", "collectorNumber", "lang", "imageUrl"];
const MAX_TEXT = 1000;
const MAX_AHEAD_MS = 5 * 60_000;

/** Il motivo del rifiuto, oppure null. */
export function invalidEvent(event: Event, isCredential: boolean): string | null {
  if (event.entityType !== "owned_cards" || event.op !== "UPSERT") return "tipo di evento non ammesso";
  const p = event.payload as Record<string, unknown> | null;
  if (typeof p !== "object" || p === null || Array.isArray(p)) return "payload non valido";
  const { cardId, oracleId, name, quantity, updatedAt } = p;
  if (typeof cardId !== "string" || !isUuid(cardId) || cardId !== event.entityId) {
    return "cardId non valido";
  }
  if (oracleId != null && (typeof oracleId !== "string" || !isUuid(oracleId))) {
    return "oracleId non valido";
  }
  if (typeof name !== "string" || !name.trim() || name.length > 300) return "name non valido";
  if (!Number.isInteger(quantity) || Number(quantity) < 0 || Number(quantity) > 9999) {
    return "quantity non valida";
  }
  // L'app confronta le date come testo: vale un solo formato.
  const at = typeof updatedAt === "string" ? Date.parse(updatedAt) : NaN;
  if (Number.isNaN(at) || new Date(at).toISOString() !== updatedAt) return "updatedAt non valido";
  // Una data lontana vincerebbe su ogni modifica successiva. Per l'app non vale: un telefono con
  // l'orologio sbagliato perderebbe la sincronizzazione.
  if (isCredential && at > Date.now() + MAX_AHEAD_MS) return "updatedAt nel futuro";
  const wrong = TEXTS.find(
    (k) => p[k] != null && (typeof p[k] !== "string" || (p[k] as string).length > MAX_TEXT)
  );
  return wrong ? `${wrong} non valido` : null;
}

/** Una credenziale scrive solo nella sua collezione e solo se creata per farlo. */
export function requireWritable(credential: Credential, collectionIds: string[]): string {
  if (!credential.canWrite || collectionIds.some((id) => id !== credential.collectionId)) {
    throw new GraphQLError("Operazione vietata a questa credenziale", {
      extensions: { code: "FORBIDDEN" },
    });
  }
  return credential.ownerId;
}
