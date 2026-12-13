/**
 * Compares the resolution result with the ground truth
 * (data/ground_truth.csv, produced by the generator and NEVER loaded into the database).
 *   npm run verify
 * Answers: how many real people are there? how many contacts did the CRM create?
 * who was split in two (a missed merge)? who was joined by mistake?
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
const reviews = (await db.query("select new_contact_id, candidate_contact_id from identity_review where status = 'pending'")).rows;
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
// does the review queue cover the split cases?
const reviewPairs = new Set(reviews.map((r) => [Number(r.new_contact_id), Number(r.candidate_contact_id)].sort().join("-")));
const splitCovered = split.filter(([, s]) => { const a = [...s].sort(); return reviewPairs.has(`${a[0]}-${a[1]}`); }).length;
const why = (p: string) => [...new Set(truth.filter((t) => t.person_key === p).flatMap((t) => t.defects.split("|")).filter(Boolean))].join(", ");

const report = {
  real_people: personToContacts.size,
  crm_contacts: new Set([...crm.values()].map((c) => c.contact)).size,
  people_split_across_contacts: split.length,
  of_which_caught_by_review_queue: splitCovered,
  contacts_joining_several_people: wrong.length,
  unresolved_rows_of_a_real_person: unresolvedWithPerson,
  unresolved_anonymous_rows: unresolvedAnon,
  split_detail: split.map(([p, s]) => ({ person: p, contacts: [...s], defects: why(p) })),
  joined_detail: wrong.map(([c, s]) => ({ contact: c, people: [...s], defects: [...s].map(why) })),
};
writeFileSync("data/verify_report.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
