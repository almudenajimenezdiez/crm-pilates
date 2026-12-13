/**
 * Loads the three CSV files in /data into the source tables, EXACTLY as they arrived.
 *   npm run data:load
 * Cleans nothing: cleaning happens on the way into the golden record (resolve.ts).
 * If a table already has rows it is left alone (so it can be run twice).
 */
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { connect } from "./db";

const SOURCES: { table: string; file: string; cols: string[] }[] = [
  { table: "src_bookings", file: "data/bookings.csv", cols: ["booking_id","client_name","email","phone","city","class_type","session_at","instructor","status","newsletter_opt_in","opt_in_date"] },
  { table: "src_pos",      file: "data/pos.csv",      cols: ["ticket_id","customer_email","sold_at","product","amount_eur"] },
  { table: "src_trial",    file: "data/trial.csv",   cols: ["lead_id","full_name","mobile","city","interest","heard_from","requested_on","whatsapp_opt_in"] },
];

const db = await connect();
for (const s of SOURCES) {
  const { rows } = await db.query(`select count(*)::int as n from ${s.table}`);
  if (rows[0].n > 0) { console.log(`${s.table}: already has ${rows[0].n} rows, not reloaded`); continue; }
  // trim: false -> stray spaces are kept, they are part of what arrived
  const records: Record<string, string>[] = parse(readFileSync(s.file, "utf8"), { columns: true, trim: false, skip_empty_lines: true });
  const withId = records.map((r, i) => ({ raw_id: i + 1, ...r }));
  await db.query(
    `insert into ${s.table} (raw_id, ${s.cols.join(", ")})
     select raw_id, ${s.cols.join(", ")} from json_populate_recordset(null::${s.table}, $1::json)`,
    [JSON.stringify(withId)],
  );
  console.log(`${s.table}: ${withId.length} rows loaded`);
}
await db.end();
