import express, { type Express } from "express";
import type { Pool } from "pg";

import { buildAuthRouter } from "./routes/auth.js";

/**
 * API pubblicata online: solo registrazione e accesso.
 * GraphQL resta fuori finche' i resolver non verificano l'appartenenza alle collezioni (US-002).
 */
export function createPublicApp(pool: Pool): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "16kb" }));

  app.get("/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok" });
    } catch (err) {
      console.error("health:", err);
      res.status(503).json({ status: "database unavailable" });
    }
  });

  app.use("/auth", buildAuthRouter(pool));
  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  return app;
}
