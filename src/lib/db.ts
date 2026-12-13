// Database access from the SERVER ONLY. "server-only" makes the build fail
// if any browser component tries to import this file, so the connection
// string never reaches a visitor.
import "server-only";
import { Pool } from "pg";

const globalForPool = globalThis as unknown as { pgPool?: Pool };

function makePool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is missing (on Vercel: Settings → Environment Variables, then redeploy)");
  const local = /localhost|127\.0\.0\.1|host=\/tmp/.test(url);
  const pool = new Pool({ connectionString: url, max: 3, ssl: local ? false : { rejectUnauthorized: false } });
  return pool;
}

export const pool = globalForPool.pgPool ?? makePool();
if (process.env.NODE_ENV !== "production") globalForPool.pgPool = pool;

export async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool.query(sql, params);
  return res.rows as T[];
}
