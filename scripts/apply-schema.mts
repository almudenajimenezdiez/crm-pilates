// Crea (o recrea) todas las tablas, vistas y funciones:  npm run db:schema
// Equivale a pegar supabase/schema.sql en el SQL Editor de Supabase.
import { readFileSync } from "node:fs";
import { connect } from "./db";

const db = await connect();
await db.query(readFileSync("supabase/schema.sql", "utf8"));
console.log("Esquema aplicado.");
await db.end();
