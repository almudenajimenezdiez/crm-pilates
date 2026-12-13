/**
 * Carga los tres CSV de /data en las tablas de fuente, TAL CUAL llegan.
 *   npm run data:load
 * No limpia nada: la limpieza ocurre al pasar al registro de oro (resolve.ts).
 * Si una tabla ya tiene filas no la toca (así se puede ejecutar dos veces).
 */
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { connect } from "./db";

const SOURCES: { table: string; file: string; cols: string[] }[] = [
  { table: "src_reservas", file: "data/reservas.csv", cols: ["booking_id","client_name","email","phone","city","class_type","session_at","instructor","status","newsletter_opt_in","opt_in_date"] },
  { table: "src_tpv",      file: "data/tpv.csv",      cols: ["ticket_id","customer_email","sold_at","product","amount_eur"] },
  { table: "src_prueba",   file: "data/prueba.csv",   cols: ["lead_id","full_name","mobile","city","interest","heard_from","requested_on","acepta_whatsapp"] },
];

const db = await connect();
for (const s of SOURCES) {
  const { rows } = await db.query(`select count(*)::int as n from ${s.table}`);
  if (rows[0].n > 0) { console.log(`${s.table}: ya tiene ${rows[0].n} filas, no se recarga`); continue; }
  // trim: false -> los espacios sobrantes se conservan, son parte de lo que llegó
  const records: Record<string, string>[] = parse(readFileSync(s.file, "utf8"), { columns: true, trim: false, skip_empty_lines: true });
  const withId = records.map((r, i) => ({ raw_id: i + 1, ...r }));
  await db.query(
    `insert into ${s.table} (raw_id, ${s.cols.join(", ")})
     select raw_id, ${s.cols.join(", ")} from json_populate_recordset(null::${s.table}, $1::json)`,
    [JSON.stringify(withId)],
  );
  console.log(`${s.table}: ${withId.length} filas cargadas`);
}
await db.end();
