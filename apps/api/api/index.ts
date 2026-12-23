// Punto d'ingresso per Vercel. In locale si usa src/index.ts (`npm run dev:api`).
import { assertJwtConfigured } from "../src/auth/jwt.js";
import { getPool } from "../src/db.js";
import { createPublicApp } from "../src/public-app.js";

assertJwtConfigured();

export default createPublicApp(getPool());
