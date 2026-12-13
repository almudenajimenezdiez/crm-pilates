// Postgres (Supabase) connection for the load and resolution scripts.
// Reads DATABASE_URL from .env.local (never pushed to GitHub).
import { config } from "dotenv";
import { Client } from "pg";

config({ path: ".env.local" });

export async function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is missing from .env.local (Supabase → Connect → Session pooler connection string)");
  const client = new Client({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1|host=\/tmp/.test(url) ? false : { rejectUnauthorized: false },
  });
  await client.connect();
  await client.query("set time zone 'Europe/Madrid'");
  return client;
}
