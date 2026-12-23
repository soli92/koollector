import pg from "pg";

const { Pool } = pg;

let pool: pg.Pool | null = null;

export function getPool(): pg.Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL?.trim();
    if (!url) {
      throw new Error(
        "DATABASE_URL mancante. Impostalo in apps/api/.env e avvia Postgres (vedi README)."
      );
    }
    // Certificato della CA del database (es. Supabase): con lui la connessione e' cifrata e verificata.
    const ca = process.env.DATABASE_CA_CERT?.trim();
    pool = new Pool({ connectionString: url, max: ca ? 3 : 10, ...(ca && { ssl: { ca } }) });
  }
  return pool;
}

export async function dbHealth(): Promise<boolean> {
  try {
    const p = getPool();
    await p.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
