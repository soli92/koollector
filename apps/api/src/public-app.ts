import { ApolloServer } from "@apollo/server";
import { expressMiddleware } from "@as-integrations/express5";
import cors from "cors";
import express, { type Express, type RequestHandler } from "express";
import type { Pool } from "pg";

import { authMiddleware } from "./auth/middleware.js";
import { auditPlugin } from "./graphql/audit.js";
import type { GqlContext } from "./graphql/resolvers.js";
import { resolvers } from "./graphql/resolvers.js";
import { typeDefs } from "./graphql/typeDefs.js";
import { invitePage } from "./invite-page.js";
import { deleteAccountPage, privacyPage } from "./legal-pages.js";
import { mcpHandler } from "./mcp/server.js";
import { buildAuthRouter } from "./routes/auth.js";

const requireSession: RequestHandler = (req, res, next) => {
  if (req.actorUserId || req.credential) return next();
  res.status(401).json({
    errors: [{ message: "Unauthenticated", extensions: { code: "UNAUTHENTICATED" } }],
  });
};

/** Gli agenti entrano solo con una credenziale: una sessione dell'app aprirebbe piu' del necessario. */
const requireCredential: RequestHandler = (req, res, next) => {
  if (req.credential) return next();
  res.status(401).set("WWW-Authenticate", "Bearer").json({ error: "Unauthenticated" });
};

/** API pubblicata online: accesso e sincronizzazione. Senza WebSocket, che su Vercel non sono disponibili. */
export function createPublicApp(pool: Pool): Express {
  const app = express();
  app.disable("x-powered-by");

  app.get("/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok" });
    } catch (err) {
      console.error("health:", err);
      res.status(503).json({ status: "database unavailable" });
    }
  });

  app.get("/invito", invitePage);
  app.get("/privacy", privacyPage);
  app.get("/elimina-account", deleteAccountPage);

  // Dal browser risponde solo ai siti elencati; l'app sul telefono non ne ha bisogno.
  const webOrigins = (process.env.WEB_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.use(
    ["/auth", "/graphql"],
    cors({
      origin: webOrigins,
      methods: ["POST"],
      allowedHeaders: ["content-type", "authorization"],
      maxAge: 86400,
    })
  );

  app.use("/auth", express.json({ limit: "16kb" }), buildAuthRouter(pool));

  app.use(
    "/mcp",
    authMiddleware(pool),
    requireCredential,
    express.json({ limit: "100kb" }),
    mcpHandler(pool)
  );

  const apollo = new ApolloServer<GqlContext>({
    typeDefs,
    resolvers,
    plugins: [auditPlugin],
    introspection: false,
    includeStacktraceInErrorResponses: false,
    // Le query dell'app stanno sotto i 100 token: oltre, qualcuno ripete la stessa operazione molte volte.
    parseOptions: { maxTokens: 300 },
    formatError: (formatted, error) => {
      if (formatted.extensions?.code !== "INTERNAL_SERVER_ERROR") return formatted;
      console.error("graphql:", error);
      return { message: "Internal error", extensions: { code: "INTERNAL_SERVER_ERROR" } };
    },
  });
  // Avvio senza await: in una funzione serverless l'app va esportata subito; le richieste attendono.
  apollo.startInBackgroundHandlingStartupErrorsByLoggingAndFailingAllRequests();

  // La sessione si controlla prima di leggere il corpo della richiesta.
  app.use(
    "/graphql",
    authMiddleware(pool),
    requireSession,
    express.json({ limit: "1mb" }),
    expressMiddleware(apollo, {
      context: async ({ req }) => ({
        pool,
        actorUserId: req.actorUserId ?? null,
        credential: req.credential,
      }),
    })
  );

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  return app;
}
