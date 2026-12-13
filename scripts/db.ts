// Conexión a Postgres (Supabase) para los scripts de carga y resolución.
// Lee DATABASE_URL de .env.local (nunca se sube a GitHub).
import { config } from "dotenv";
import { Client } from "pg";

config({ path: ".env.local" });

export async function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL en .env.local (Supabase → Project Settings → Database → Connection string)");
  const client = new Client({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1|host=\/tmp/.test(url) ? false : { rejectUnauthorized: false },
  });
  await client.connect();
  await client.query("set time zone 'Europe/Madrid'");
  return client;
}
