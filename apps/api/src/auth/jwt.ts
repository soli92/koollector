import { createHmac } from "node:crypto";
import jwt from "jsonwebtoken";

// Valore di apps/api/.env, versionato in un repository pubblico: vale solo in sviluppo.
const DEV_SECRET = "solo-sviluppo-locale-da-cambiare";
const EXPIRY_SECONDS = 24 * 60 * 60;

function getSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    // Nessun valore di ripiego: un segreto noto permetterebbe a chiunque di firmare sessioni valide.
    throw new Error("JWT_SECRET mancante. Impostalo in apps/api/.env.");
  }
  if (secret === DEV_SECRET && process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET e' quello di sviluppo: in produzione impostane uno segreto.");
  }
  return secret;
}

/** Da chiamare all'avvio: meglio non partire che fallire al primo login. */
export function assertJwtConfigured(): void {
  getSecret();
}

export function signToken(userId: string): { jwt: string; expiresAt: string } {
  const exp = Math.floor(Date.now() / 1000) + EXPIRY_SECONDS;
  return {
    jwt: jwt.sign({ sub: userId, exp }, getSecret()),
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifyToken(token: string): { sub: string } {
  return jwt.verify(token, getSecret()) as { sub: string };
}

/** Firma breve di un testo, legata allo scopo: non puo' valere come sessione ne' per un altro uso. */
export const seal = (purpose: string, text: string) =>
  createHmac("sha256", getSecret()).update(`${purpose}\n${text}`).digest("hex").slice(0, 16);
