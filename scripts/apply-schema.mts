// Creates (or recreates) every table, view and function:  npm run db:schema
// Same as pasting supabase/schema.sql into the Supabase SQL Editor.
import { readFileSync } from "node:fs";
import { connect } from "./db";

const db = await connect();
await db.query(readFileSync("supabase/schema.sql", "utf8"));
console.log("Schema applied.");
await db.end();
