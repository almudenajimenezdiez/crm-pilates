/**
 * Compara el resultado de la resolución con la verdad de referencia
 * (data/ground_truth.csv, que sale del generador y NUNCA se carga en la base).
 *   npm run verify
 * Responde: ¿cuántas personas reales hay?, ¿cuántos contactos ha creado el CRM?,
 * ¿a quién ha partido en dos (falta fusionar)? ¿a quién ha juntado por error?
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { connect } from "./db";

const truth: { source: string; raw_id: string; person_key: string; defects: string }[] =
  parse(readFileSync("data/ground_truth.csv", "utf8"), { columns: true });
const db = await connect();
const { rows } = await db.query(`
  with recursive live(contact_id, root) as (
    select contact_id, contact_id from contact where merged_into is null
    union all select c.contact_id, l.root from contact c join live l on c.merged_into = l.contact_id)
  select l.source_name, l.source_row_id, live.root as contact_id, l.match_pass, l.match_method
  from contact_source_link l join live on live.contact_id = l.contact_id`);
const reviews = (await db.query("select new_contact_id, candidate_contact_id from identity_review where status = 'pendiente'")).rows;
await db.end();

const crm = new Map<string, { contact: number; pass: number; method: string }>();
for (const r of rows) crm.set(`${r.source_name}:${r.source_row_id}`, { contact: Number(r.contact_id), pass: r.match_pass, method: r.match_method });

const personToContacts = new Map<string, Set<number>>();
const contactToPersons = new Map<number, Set<string>>();
let unresolvedWithPerson = 0, unresolvedAnon = 0;
for (const t of truth) {
  const c = crm.get(`${t.source}:${t.raw_id}`);
  if (!c) { if (t.person_key) unresolvedWithPerson++; else unresolvedAnon++; continue; }
  if (!t.person_key) continue;
  if (!personToContacts.has(t.person_key)) personToContacts.set(t.person_key, new Set());
  personToContacts.get(t.person_key)!.add(c.contact);
  if (!contactToPersons.has(c.contact)) contactToPersons.set(c.contact, new Set());
  contactToPersons.get(c.contact)!.add(t.person_key);
}
const split = [...personToContacts.entries()].filter(([, s]) => s.size > 1);
const wrong = [...contactToPersons.entries()].filter(([, s]) => s.size > 1);
// ¿la cola de revisión cubre los casos partidos?
const reviewPairs = new Set(reviews.map((r) => [Number(r.new_contact_id), Number(r.candidate_contact_id)].sort().join("-")));
const splitCovered = split.filter(([, s]) => { const a = [...s].sort(); return reviewPairs.has(`${a[0]}-${a[1]}`); }).length;
const why = (p: string) => [...new Set(truth.filter((t) => t.person_key === p).flatMap((t) => t.defects.split("|")).filter(Boolean))].join(", ");

const report = {
  personas_reales: personToContacts.size,
  contactos_del_crm: new Set([...crm.values()].map((c) => c.contact)).size,
  personas_partidas_en_varios_contactos: split.length,
  de_ellas_detectadas_en_la_cola_de_revision: splitCovered,
  contactos_que_juntan_a_varias_personas: wrong.length,
  filas_sin_resolver_de_una_persona_real: unresolvedWithPerson,
  filas_sin_resolver_anonimas: unresolvedAnon,
  detalle_partidas: split.map(([p, s]) => ({ persona: p, contactos: [...s], defectos: why(p) })),
  detalle_juntadas: wrong.map(([c, s]) => ({ contacto: c, personas: [...s], defectos: [...s].map(why) })),
};
writeFileSync("data/verify_report.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
