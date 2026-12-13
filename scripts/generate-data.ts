/**
 * Generates the three CSV files of INVENTED data for the pilates studio, with
 * defects injected on purpose, plus the ground truth used later to check
 * whether identity resolution got it right.
 *
 *   npm run data:generate
 *
 * Deterministic (fixed seed): always produces exactly the same files.
 * All names, emails and phone numbers are fictional. Emails use the reserved
 * domains example.com / example.org / example.net.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { stringify } from "csv-stringify/sync";

// ---------- reproducible randomness ----------
let seed = 20261213;
function rnd() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
const chance = (p: number) => rnd() < p;
function shuffle<T>(a: T[]) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// "Today" for the data. Fixed so it is reproducible; if you record the video
// weeks later, regenerate with that day's date:  DATA_TODAY=2027-01-20 npm run data:generate
const TODAY = new Date(`${process.env.DATA_TODAY ?? "2026-12-13"}T12:00:00Z`);
const DAY = 86400000;
const daysAgo = (d: number) => new Date(TODAY.getTime() - d * DAY);

// ---------- vocabulary ----------
const FIRST = ["María","Lucía","Paula","Laura","Marta","Elena","Carmen","Sara","Ana","Irene","Cristina","Andrea","Raquel","Nuria","Beatriz","Patricia","Silvia","Alba","Claudia","Inés","Julia","Noelia","Rocío","Sofía","Teresa","Victoria","Ainhoa","Begoña","Celia","Diana","Esther","Gema","Helena","Isabel","Lorena","Mónica","Natalia","Olga","Pilar","Rebeca","Sonia","Verónica","Yolanda","Álvaro","Javier","Pablo","Sergio","Daniel","Jorge","Íñigo","Rubén","Andrés","Óscar","Adrián"];
const LAST = ["García","Fernández","González","Rodríguez","López","Martínez","Sánchez","Pérez","Gómez","Martín","Jiménez","Ruiz","Hernández","Díaz","Moreno","Muñoz","Álvarez","Romero","Alonso","Gutiérrez","Navarro","Torres","Domínguez","Vázquez","Ramos","Gil","Ramírez","Serrano","Blanco","Molina","Morales","Suárez","Ortega","Delgado","Castro","Ortiz","Rubio","Marín","Sanz","Núñez","Iglesias","Medina","Garrido","Cortés","Castillo","Santos","Lozano","Guerrero","Cano","Prieto","Méndez","Cruz","Calvo","Gallego","Vidal","León","Herrera","Peña","Flores","Cabrera"];
const CITIES = ["Pozuelo de Alarcón","Pozuelo de Alarcón","Pozuelo de Alarcón","Majadahonda","Las Rozas","Boadilla del Monte","Madrid","Aravaca"];
const DOMAINS = ["example.com","example.org","example.net"];
const CLASS_TYPES = ["reformer","reformer","reformer","mat","mat","barre","prenatal"];
const INSTRUCTORS = ["Bea","Marcos","Lidia","Carla"];
const HOURS = [8, 9, 10, 13, 18, 19, 20];
const PACKS = [
  { product: "5-class pack", amount: 75 },
  { product: "10-class pack", amount: 140 },
  { product: "Unlimited monthly", amount: 110 },
];
const RETAIL = [
  { product: "Grip socks", amount: 12 },
  { product: "Mat", amount: 35 },
  { product: "Resistance band", amount: 9 },
  { product: "Reusable bottle", amount: 15 },
];

// ---------- people (the truth) ----------
type Kind = "member" | "shop_only" | "prospect";
interface Person {
  key: string; kind: Kind;
  first: string; last: string; city: string;
  email: string; email2?: string; phone: string; oldPhone?: string;
  start: Date; end: Date; weekday: number; hour: number; classType: string;
  newsletter: "yes" | "no" | ""; nlDate?: Date; whatsapp: "yes" | "no";
  viaTrial: boolean; tags: string[];
}
const usedPhones = new Set<string>();
function newPhone() {
  // Invented mobiles in the 600 0xx xxx block
  let p: string;
  do { p = "6000" + String(int(0, 99999)).padStart(5, "0"); } while (usedPhones.has(p));
  usedPhones.add(p); return p;
}
const usedEmails = new Set<string>();
function strip(s: string) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
function newEmail(first: string, last: string) {
  const base = [`${strip(first)}.${strip(last)}`, `${strip(first)}${strip(last)}`, `${strip(first)[0]}${strip(last)}`, `${strip(first)}_${strip(last)}${int(70, 99)}`];
  for (let i = 0; i < 50; i++) {
    const e = `${pick(base)}${i > 3 ? i : ""}@${pick(DOMAINS)}`;
    if (!usedEmails.has(e)) { usedEmails.add(e); return e; }
  }
  throw new Error("email");
}
const people: Person[] = [];
let n = 0;
function makePerson(kind: Kind, over: Partial<Person> = {}): Person {
  const first = over.first ?? pick(FIRST), last = over.last ?? `${pick(LAST)} ${pick(LAST)}`;
  const p: Person = {
    key: `P${String(++n).padStart(4, "0")}`, kind, first, last,
    city: over.city ?? pick(CITIES),
    email: newEmail(first, last.split(" ")[0]), phone: newPhone(),
    start: daysAgo(int(20, 900)), end: TODAY, weekday: int(1, 6), hour: pick(HOURS), classType: pick(CLASS_TYPES),
    newsletter: chance(0.62) ? "yes" : chance(0.5) ? "no" : "",
    whatsapp: chance(0.7) ? "yes" : "no", viaTrial: false, tags: [], ...over,
  };
  if (p.newsletter === "yes") p.nlDate = chance(0.12) ? daysAgo(int(1500, 2600)) : p.start; // some very old consents
  people.push(p); return p;
}

// 140 customers
const members: Person[] = [];
for (let i = 0; i < 140; i++) {
  const m = makePerson("member");
  const r = rnd();
  if (r < 0.28) { m.end = daysAgo(int(150, 560)); m.start = new Date(Math.min(m.start.getTime(), m.end.getTime() - int(30, 200) * DAY)); m.tags.push("lapsed"); }
  else if (r < 0.40) { m.start = daysAgo(int(10, 55)); m.tags.push("new"); }
  members.push(m);
}
// 12 people with two emails and the same phone
for (const m of members.slice(0, 12)) { m.email2 = newEmail(m.first, m.last.split(" ")[1] ?? "x"); m.tags.push("two_emails"); }
// 2 family pairs sharing one email (mother/daughter): different people, same email
const family: Person[] = [];
for (const m of members.slice(20, 22)) {
  const kid = makePerson("member", { last: m.last, city: m.city, first: pick(["Lucía","Alba","Paula","Claudia"]) });
  usedEmails.delete(kid.email); kid.email = m.email; kid.tags.push("shared_family_email"); m.tags.push("shared_family_email");
  kid.start = daysAgo(int(30, 200)); members.push(kid); family.push(kid);
}
// 45 customers who came in through a trial class
const viaTrial = shuffle(members.slice(12)).slice(0, 45);
viaTrial.forEach((m) => (m.viaTrial = true));
// 3 of them changed mobile after the trial (same person, different phone)
for (const m of viaTrial.slice(0, 3)) { m.oldPhone = newPhone(); m.tags.push("changed_mobile"); }

// 12 shop-only buyers (they only appear in the POS)
const shopOnly = Array.from({ length: 12 }, () => makePerson("shop_only"));
// 69 prospects (trial form only)
const prospects: Person[] = [];
for (let i = 0; i < 69; i++) prospects.push(makePerson("prospect", { start: daysAgo(int(3, 700)) }));
// 3 namesakes: same name and city as a customer, but a DIFFERENT person
const nonTrial = members.filter((m) => !m.viaTrial && !m.email2);
for (const [i, twin] of prospects.slice(0, 3).entries()) {
  const m = nonTrial[i * 7];
  twin.first = m.first; twin.last = m.last; twin.city = m.city; twin.tags.push("namesake"); m.tags.push("has_namesake");
}

// ---------- formatting helpers (this is where the data gets dirty) ----------
const pad = (x: number) => String(x).padStart(2, "0");
const ddmmyyyy = (d: Date) => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
const ddmmyyyyHM = (d: Date) => `${ddmmyyyy(d)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
const isoDT = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
function messyName(p: Person) {
  const full = `${p.first} ${p.last}`;
  const r = rnd();
  if (r < 0.55) return full;
  if (r < 0.70) return full.toUpperCase();
  if (r < 0.82) return strip(full).replace(/\b\w/g, (c) => c.toUpperCase()); // accents stripped
  if (r < 0.92) return `  ${full.replace(" ", "  ")} `;                     // double spaces
  return full.toLowerCase();
}
function messyEmail(e: string) {
  const r = rnd();
  if (r < 0.6) return e;
  if (r < 0.75) return e.toUpperCase();
  if (r < 0.88) return e.charAt(0).toUpperCase() + e.slice(1) + " ";
  return ` ${e}`;
}
function messyPhone(p: string) {
  const a = p.slice(0, 3), b = p.slice(3, 6), c = p.slice(6);
  return pick([`${p}`, `${a} ${b} ${c}`, `+34 ${a} ${b} ${c}`, `+34${p}`, `0034 ${p}`, `${a}-${b.slice(0,2)}-${b.slice(2)}${c.slice(0,1)}-${c.slice(1)}`, `(+34) ${p}`]);
}
function sessionDate(p: Person) {
  const span = Math.max(1, Math.floor((p.end.getTime() - p.start.getTime()) / DAY));
  const d = new Date(p.start.getTime() + int(0, span) * DAY);
  // 70% on their preferred day/hour
  if (chance(0.7)) { const delta = (p.weekday - (d.getUTCDay() || 7) + 7) % 7; d.setTime(d.getTime() + delta * DAY); d.setUTCHours(p.hour - 1, 0, 0, 0); }
  else d.setUTCHours(pick(HOURS) - 1, pick([0, 30]), 0, 0); // UTC = Madrid time - 1 (approx.)
  if (d > TODAY) d.setTime(d.getTime() - 7 * DAY);
  return d;
}

// ---------- truth + rows ----------
interface Truth { source: string; raw_id: number; person_key: string; defects: string }
const truth: Truth[] = [];
const defects: Record<string, number> = {};
const tag = (t: string) => (defects[t] = (defects[t] ?? 0) + 1);

// --- bookings ---
type Row = Record<string, string>;
const bookings: { row: Row; person: Person; d: string[] }[] = [];
let bookingSeq = 10000;
const weights = members.map((m) => (m.tags.includes("new") ? 2 : 1 + Math.floor(rnd() * rnd() * 9)));
const target = 510;
const counts = members.map(() => 1);
let left = target - members.length;
while (left > 0) { const i = Math.floor(rnd() * members.length); if (rnd() * 10 < weights[i]) { counts[i]++; left--; } }
members.forEach((m, i) => {
  for (let k = 0; k < counts[i]; k++) {
    const d = sessionDate(m), dd: string[] = [];
    let email = m.email;
    if (m.email2 && (k % 2 === 1)) { email = m.email2; dd.push("second_email"); }
    const r: Row = {
      booking_id: `RSV-${++bookingSeq}`, client_name: messyName(m), email: messyEmail(email), phone: chance(0.93) ? messyPhone(m.phone) : "",
      city: chance(0.9) ? m.city : "", class_type: chance(0.75) ? m.classType : pick(CLASS_TYPES), session_at: ddmmyyyyHM(d),
      instructor: pick(INSTRUCTORS), status: chance(0.8) ? "attended" : chance(0.45) ? "no_show" : "cancelled",
      newsletter_opt_in: m.newsletter, opt_in_date: m.nlDate ? ddmmyyyy(m.nlDate) : "",
    };
    if (r.phone === "") dd.push("no_phone");
    bookings.push({ row: r, person: m, d: dd });
  }
});
// 15 rows without email (but with phone)
for (const x of shuffle(bookings.filter((x) => !x.person.email2 && x.person.tags.length === 0)).slice(0, 15)) { x.row.email = ""; x.row.phone = messyPhone(x.person.phone); x.d.push("empty_email"); }
// 3 rows with the phone typed into the name field
for (const x of shuffle(bookings.filter((x) => x.row.email !== "")).slice(0, 3)) { x.row.client_name = messyPhone(x.person.phone); x.d.push("phone_in_name"); }
// 2 impossible dates
for (const x of bookings.slice(200, 202)) { x.row.session_at = "31/02/2026 19:00"; x.d.push("impossible_date"); }
shuffle(bookings);
// 10 exact duplicates
for (const x of bookings.slice(0, 10)) bookings.push({ row: { ...x.row }, person: x.person, d: ["exact_duplicate"] });

// --- POS ---
const pos: { row: Row; person: Person | null; d: string[] }[] = [];
let ticket = 50000;
const buyers = shuffle(members.filter((m) => !m.tags.includes("shared_family_email") || chance(0.5))).slice(0, 78);
for (const m of buyers) {
  const nPurch = int(1, 3);
  for (let k = 0; k < nPurch && pos.length < 95; k++) {
    const b = pick(PACKS);
    const d = new Date(m.end.getTime() - int(0, Math.max(1, Math.floor((m.end.getTime() - m.start.getTime()) / DAY))) * DAY);
    d.setUTCHours(int(7, 20), int(0, 59), int(0, 59));
    const email = m.email2 && chance(0.5) ? m.email2 : m.email;
    pos.push({ row: { ticket_id: `T-${++ticket}`, customer_email: messyEmail(email), sold_at: isoDT(d), product: b.product, amount_eur: chance(0.3) ? b.amount.toFixed(2).replace(".", ",") : b.amount.toFixed(2) }, person: m, d: [] });
  }
}
// recent packs about to expire (for the replenishment segment)
for (const m of shuffle(members.filter((m) => m.end.getTime() === TODAY.getTime() && !m.tags.includes("new"))).slice(0, 25)) {
  const b = PACKS[int(0, 1)]; const d = daysAgo(b.amount === 75 ? int(25, 44) : int(70, 89)); d.setUTCHours(int(8, 19), int(0, 59), 0);
  pos.push({ row: { ticket_id: `T-${++ticket}`, customer_email: messyEmail(m.email), sold_at: isoDT(d), product: b.product, amount_eur: b.amount.toFixed(2) }, person: m, d: ["pack_about_to_expire"] });
}
while (pos.length < 128) { const m = pick(members); const r = pick(RETAIL); const d = sessionDate(m); pos.push({ row: { ticket_id: `T-${++ticket}`, customer_email: messyEmail(m.email), sold_at: isoDT(d), product: r.product, amount_eur: r.amount.toFixed(2) }, person: m, d: [] }); }
for (const s of shopOnly) for (let k = 0; k < int(1, 2); k++) {
  const r = pick(RETAIL); const d = daysAgo(int(5, 600)); d.setUTCHours(int(9, 20), int(0, 59), 0);
  pos.push({ row: { ticket_id: `T-${++ticket}`, customer_email: messyEmail(s.email), sold_at: isoDT(d), product: r.product, amount_eur: r.amount.toFixed(2) }, person: s, d: ["shop_only"] });
}
while (pos.length < 147) { const s = pick(shopOnly); const r = pick(RETAIL); const d = daysAgo(int(5, 600)); d.setUTCHours(12, 0, 0); pos.push({ row: { ticket_id: `T-${++ticket}`, customer_email: messyEmail(s.email), sold_at: isoDT(d), product: r.product, amount_eur: r.amount.toFixed(2) }, person: s, d: ["shop_only"] }); }
pos.length = 147;
// 10 sales without email (anonymous)
for (const x of shuffle(pos.filter((x) => x.person?.kind === "member" && x.d.length === 0)).slice(0, 10)) { x.row.customer_email = ""; x.d.push("empty_email"); }
shuffle(pos);
for (const x of pos.slice(0, 3)) pos.push({ row: { ...x.row }, person: x.person, d: ["exact_duplicate"] });

// --- trial form ---
const trial: { row: Row; person: Person; d: string[] }[] = [];
let lead = 700;
function trialRow(p: Person, when: Date, d: string[], phone = p.phone) {
  trial.push({ row: {
    lead_id: `L-${++lead}`, full_name: messyName(p), mobile: messyPhone(phone), city: chance(0.92) ? p.city : "",
    interest: pick(["reformer","mat","back pain","postnatal","toning","flexibility"]),
    heard_from: pick(["instagram","instagram","whatsapp","word_of_mouth","google"]), requested_on: ddmmyyyy(when), whatsapp_opt_in: p.whatsapp,
  }, person: p, d });
}
for (const m of viaTrial) trialRow(m, new Date(m.start.getTime() - int(2, 15) * DAY), m.oldPhone ? ["changed_mobile"] : [], m.oldPhone ?? m.phone);
for (const p of prospects) trialRow(p, p.start, p.tags.includes("namesake") ? ["namesake"] : []);
for (const p of prospects.slice(10, 14)) trialRow(p, new Date(p.start.getTime() + int(20, 90) * DAY > TODAY.getTime() ? p.start.getTime() : p.start.getTime() + int(20, 90) * DAY), ["second_request"]);
// 5 rows with the phone in the name field: 3 keep the mobile, 2 do not
const ph = shuffle(trial.filter((x) => x.d.length === 0 && x.person.kind === "prospect")).slice(0, 5);
ph.forEach((x, i) => { x.row.full_name = messyPhone(x.person.phone); x.d.push("phone_in_name"); if (i >= 3) { x.row.mobile = ""; x.d.push("no_mobile"); } });
shuffle(trial);
for (const x of trial.slice(0, 2)) trial.push({ row: { ...x.row }, person: x.person, d: ["exact_duplicate"] });

// ---------- write ----------
mkdirSync("data", { recursive: true });
function out(name: string, rows: { row: Row; person: Person | null; d: string[] }[], cols: string[]) {
  writeFileSync(`data/${name}.csv`, stringify(rows.map((x) => x.row), { header: true, columns: cols }));
  rows.forEach((x, i) => { truth.push({ source: name, raw_id: i + 1, person_key: x.person?.key ?? "", defects: x.d.join("|") }); x.d.forEach(tag); });
}
out("bookings", bookings, ["booking_id","client_name","email","phone","city","class_type","session_at","instructor","status","newsletter_opt_in","opt_in_date"]);
out("pos", pos, ["ticket_id","customer_email","sold_at","product","amount_eur"]);
out("trial", trial, ["lead_id","full_name","mobile","city","interest","heard_from","requested_on","whatsapp_opt_in"]);
writeFileSync("data/ground_truth.csv", stringify(truth, { header: true, columns: ["source","raw_id","person_key","defects"] }));

// ---------- summary: the list of injected defects ----------
const srcByPerson = new Map<string, Set<string>>();
for (const t of truth) if (t.person_key) { if (!srcByPerson.has(t.person_key)) srcByPerson.set(t.person_key, new Set()); srcByPerson.get(t.person_key)!.add(t.source); }
const multi = [...srcByPerson.values()].filter((s) => s.size > 1).length;
const summary = {
  rows: { bookings: bookings.length, pos: pos.length, trial: trial.length, total: bookings.length + pos.length + trial.length },
  real_people_in_data: srcByPerson.size,
  people_in_more_than_one_source: multi,
  people_with_two_emails_same_mobile: members.filter((m) => m.email2).length,
  family_members_sharing_an_email: family.length,
  namesakes_same_name_and_city: prospects.filter((p) => p.tags.includes("namesake")).length,
  customers_who_changed_mobile: viaTrial.filter((m) => m.oldPhone).length,
  defects_by_row: defects,
  date_formats: { bookings: "dd/mm/yyyy HH:MM", pos: "yyyy-mm-dd HH:MM:SS", trial: "dd/mm/yyyy" },
  amounts: "in the POS ~30% use a decimal comma (75,00) and the rest a decimal point (75.00)",
};
writeFileSync("data/defects_summary.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
