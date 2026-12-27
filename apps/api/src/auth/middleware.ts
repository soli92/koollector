import type { RequestHandler } from "express";
import type { Pool } from "pg";

import { findCredential, PREFIX, type Credential } from "../graphql/credentials.js";
import { verifyToken } from "./jwt.js";

declare global {
  namespace Express {
    interface Request {
      actorUserId?: string;
      /** Al posto di actorUserId, per chi entra con una credenziale. */
      credential?: Credential;
    }
  }
}

export const authMiddleware = (pool: Pool): RequestHandler => async (req, res, next) => {
  const header = req.headers.authorization;
  if (header?.startsWith(`Bearer ${PREFIX}`)) {
    const found = await findCredential(pool, header.slice(7));
    if (found?.isSuspended) {
      res.status(503).set("Retry-After", "3600").json({
        errors: [
          {
            message: "Gli accessi esterni sono sospesi: riprovare piu' tardi. L'app funziona",
            extensions: { code: "SUSPENDED" },
          },
        ],
      });
      return;
    }
    if (found?.retryAfter) {
      res.status(429).set("Retry-After", String(found.retryAfter)).json({
        errors: [{ message: "Troppe richieste", extensions: { code: "RATE_LIMITED" } }],
      });
      return;
    }
    req.credential = found ?? undefined;
  } else if (header?.startsWith("Bearer ")) {
    try {
      const payload = verifyToken(header.slice(7));
      req.actorUserId = payload.sub;
    } catch {
      // Invalid token: resolver will reject if the operation requires auth.
    }
  }
  next();
};

export function actorFromWsParams(connectionParams: unknown): string | null {
  if (typeof connectionParams !== "object" || connectionParams === null) return null;
  const auth = (connectionParams as Record<string, unknown>).authorization;
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) return null;
  try {
    return verifyToken(auth.slice(7)).sub;
  } catch {
    return null;
  }
}
