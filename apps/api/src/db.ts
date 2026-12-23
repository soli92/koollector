import pg from "pg";

import { SUPABASE_CA } from "./supabase-ca.js";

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
    // Supabase usa una propria CA: indicarla rende la connessione cifrata e verificata.
    const isSupabase = new URL(url).hostname.endsWith(".supabase.com");
    pool = new Pool({
      connectionString: url,
      ...(isSupabase && { max: 3, ssl: { ca: SUPABASE_CA } }),
    });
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
