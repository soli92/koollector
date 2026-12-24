import { Router } from "express";
import type { Pool } from "pg";
import {
  ProviderNotConfiguredError,
  verifyAppleToken,
  verifyGoogleToken,
  type ProviderProfile,
} from "../auth/providers.js";
import { signToken } from "../auth/jwt.js";

const verifiers = new Map<string, (idToken: string) => Promise<ProviderProfile>>([
  ["google", verifyGoogleToken],
  ["apple", verifyAppleToken],
]);

type UserRow = { id: string; display_name: string; email: string; created: boolean };

/**
 * Registrazione e accesso sono la stessa chiamata: il primo ingresso con un account
 * Google crea l'utente (`created: true`), i successivi ne aggiornano nome ed email.
 * Con `renew` l'utente deve esistere gia': un telefono rimasto connesso rinnova la sessione da solo,
 * e non deve ricreare un account eliminato altrove.
 */
export function buildAuthRouter(pool: Pool): Router {
  const router = Router();

  router.post("/exchange", async (req, res) => {
    const { provider, idToken, renew } = (req.body ?? {}) as Record<string, unknown>;

    if (typeof provider !== "string" || typeof idToken !== "string" || !provider || !idToken) {
      res.status(400).json({ error: "provider and idToken are required" });
      return;
    }

    const verify = verifiers.get(provider);
    if (!verify) {
      res.status(400).json({ error: `Unsupported provider: ${provider}` });
      return;
    }

    let profile: ProviderProfile;
    try {
      profile = await verify(idToken);
    } catch (err) {
      console.warn(`auth/exchange ${provider}:`, err instanceof Error ? err.message.slice(0, 80) : "errore");
      if (err instanceof ProviderNotConfiguredError) {
        res.status(503).json({ error: "Provider not configured" });
      } else {
        res.status(401).json({ error: "Invalid or expired provider token" });
      }
      return;
    }

    try {
      if (renew === true) {
        const known = await pool.query(
          "SELECT 1 FROM users WHERE provider = $1 AND provider_id = $2",
          [provider, profile.providerId]
        );
        if (!known.rowCount) {
          res.status(404).json({ error: "Account not found" });
          return;
        }
      }
      // Il predicato WHERE serve a Postgres per riconoscere l'indice parziale idx_users_provider_id.
      // xmax = 0 solo sulle righe appena inserite: distingue la registrazione dall'accesso.
      const result = await pool.query<UserRow>(
        `INSERT INTO users (id, display_name, email, provider, provider_id)
         VALUES (gen_random_uuid(), $1, $2, $3, $4)
         ON CONFLICT (provider, provider_id) WHERE provider IS NOT NULL DO UPDATE
           SET display_name = EXCLUDED.display_name,
               email        = EXCLUDED.email
         RETURNING id, display_name, email, (xmax = 0) AS created`,
        [profile.displayName, profile.email, provider, profile.providerId]
      );

      const user = result.rows[0];
      res.json({
        ...signToken(user.id),
        userId: user.id,
        created: user.created,
        user: { id: user.id, displayName: user.display_name, email: user.email },
      });
    } catch (err) {
      console.error("auth/exchange:", err);
      res.status(500).json({ error: "Internal error" });
    }
  });

  return router;
}
