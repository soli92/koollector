import jwt from "jsonwebtoken";

const EXPIRY_SECONDS = 24 * 60 * 60;

function getSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    // Nessun valore di ripiego: un segreto noto permetterebbe a chiunque di firmare sessioni valide.
    throw new Error("JWT_SECRET mancante. Impostalo in apps/api/.env (vedi .env.example).");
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
