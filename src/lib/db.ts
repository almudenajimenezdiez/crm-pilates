// Acceso a la base de datos SOLO desde el servidor. "server-only" hace que
// el build falle si algún componente del navegador intenta importarlo, así
// la cadena de conexión nunca llega al visitante.
import "server-only";
import { Pool } from "pg";

const globalForPool = globalThis as unknown as { pgPool?: Pool };

function makePool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta la variable DATABASE_URL (en Vercel: Settings → Environment Variables, y redeploy)");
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
