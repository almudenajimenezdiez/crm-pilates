/**
 * Genera los tres CSV de datos INVENTADOS del estudio de pilates, con defectos
 * inyectados a propósito, y la "verdad de referencia" (ground truth) para
 * comprobar después si la resolución de identidad acierta.
 *
 *   npm run data:generate
 *
 * Es determinista (semilla fija): siempre produce exactamente los mismos ficheros.
 * Todos los nombres, emails y teléfonos son ficticios. Los emails usan los
 * dominios reservados example.com / example.org / example.net.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { stringify } from "csv-stringify/sync";

// ---------- azar reproducible ----------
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

// "Hoy" para los datos. Fijo para que sea reproducible; si grabas el vídeo
// semanas después, regenera con la fecha del día:  DATA_TODAY=2027-01-20 npm run data:generate
const TODAY = new Date(`${process.env.DATA_TODAY ?? "2026-12-13"}T12:00:00Z`);
const DAY = 86400000;
const daysAgo = (d: number) => new Date(TODAY.getTime() - d * DAY);

// ---------- vocabulario ----------
const FIRST = ["María","Lucía","Paula","Laura","Marta","Elena","Carmen","Sara","Ana","Irene","Cristina","Andrea","Raquel","Nuria","Beatriz","Patricia","Silvia","Alba","Claudia","Inés","Julia","Noelia","Rocío","Sofía","Teresa","Victoria","Ainhoa","Begoña","Celia","Diana","Esther","Gema","Helena","Isabel","Lorena","Mónica","Natalia","Olga","Pilar","Rebeca","Sonia","Verónica","Yolanda","Álvaro","Javier","Pablo","Sergio","Daniel","Jorge","Íñigo","Rubén","Andrés","Óscar","Adrián"];
const LAST = ["García","Fernández","González","Rodríguez","López","Martínez","Sánchez","Pérez","Gómez","Martín","Jiménez","Ruiz","Hernández","Díaz","Moreno","Muñoz","Álvarez","Romero","Alonso","Gutiérrez","Navarro","Torres","Domínguez","Vázquez","Ramos","Gil","Ramírez","Serrano","Blanco","Molina","Morales","Suárez","Ortega","Delgado","Castro","Ortiz","Rubio","Marín","Sanz","Núñez","Iglesias","Medina","Garrido","Cortés","Castillo","Santos","Lozano","Guerrero","Cano","Prieto","Méndez","Cruz","Calvo","Gallego","Vidal","León","Herrera","Peña","Flores","Cabrera"];
const CITIES = ["Pozuelo de Alarcón","Pozuelo de Alarcón","Pozuelo de Alarcón","Majadahonda","Las Rozas","Boadilla del Monte","Madrid","Aravaca"];
const DOMAINS = ["example.com","example.org","example.net"];
const CLASS_TYPES = ["reformer","reformer","reformer","mat","mat","barre","prenatal"];
const INSTRUCTORS = ["Bea","Marcos","Lidia","Carla"];
const HOURS = [8, 9, 10, 13, 18, 19, 20];
const BONOS = [
  { product: "Bono 5 clases", amount: 75 },
  { product: "Bono 10 clases", amount: 140 },
  { product: "Mensualidad ilimitada", amount: 110 },
];
const RETAIL = [
  { product: "Calcetines antideslizantes", amount: 12 },
  { product: "Esterilla", amount: 35 },
  { product: "Banda elástica", amount: 9 },
  { product: "Botella reutilizable", amount: 15 },
];

// ---------- personas (la verdad) ----------
type Kind = "member" | "shop_only" | "prospect";
interface Person {
  key: string; kind: Kind;
  first: string; last: string; city: string;
  email: string; email2?: string; phone: string; oldPhone?: string;
  start: Date; end: Date; weekday: number; hour: number; classType: string;
  newsletter: "si" | "no" | ""; nlDate?: Date; whatsapp: "si" | "no";
  viaTrial: boolean; tags: string[];
}
const usedPhones = new Set<string>();
function newPhone() {
  // Móviles inventados en el bloque 600 0xx xxx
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
    newsletter: chance(0.62) ? "si" : chance(0.5) ? "no" : "",
    whatsapp: chance(0.7) ? "si" : "no", viaTrial: false, tags: [], ...over,
  };
  if (p.newsletter === "si") p.nlDate = chance(0.12) ? daysAgo(int(1500, 2600)) : p.start; // algunos consentimientos muy antiguos
  people.push(p); return p;
}

// 140 clientas
const members: Person[] = [];
for (let i = 0; i < 140; i++) {
  const m = makePerson("member");
  const r = rnd();
  if (r < 0.28) { m.end = daysAgo(int(150, 560)); m.start = new Date(Math.min(m.start.getTime(), m.end.getTime() - int(30, 200) * DAY)); m.tags.push("inactiva"); }
  else if (r < 0.40) { m.start = daysAgo(int(10, 55)); m.tags.push("nueva"); }
  members.push(m);
}
// 12 personas con dos emails y el mismo teléfono
for (const m of members.slice(0, 12)) { m.email2 = newEmail(m.first, m.last.split(" ")[1] ?? "x"); m.tags.push("dos_emails"); }
// 2 parejas familiares que comparten email (madre/hija): personas distintas, mismo email
const family: Person[] = [];
for (const m of members.slice(20, 22)) {
  const kid = makePerson("member", { last: m.last, city: m.city, first: pick(["Lucía","Alba","Paula","Claudia"]) });
  usedEmails.delete(kid.email); kid.email = m.email; kid.tags.push("email_familiar"); m.tags.push("email_familiar");
  kid.start = daysAgo(int(30, 200)); members.push(kid); family.push(kid);
}
// 45 clientas que entraron por clase de prueba
const viaTrial = shuffle(members.slice(12)).slice(0, 45);
viaTrial.forEach((m) => (m.viaTrial = true));
// 3 de ellas cambiaron de móvil después de la prueba (misma persona, teléfono distinto)
for (const m of viaTrial.slice(0, 3)) { m.oldPhone = newPhone(); m.tags.push("cambio_movil"); }

// 12 compradoras solo de tienda (solo aparecen en el TPV)
const shopOnly = Array.from({ length: 12 }, () => makePerson("shop_only"));
// 69 prospectos (solo formulario de prueba)
const prospects: Person[] = [];
for (let i = 0; i < 69; i++) prospects.push(makePerson("prospect", { start: daysAgo(int(3, 700)) }));
// 3 homónimas: mismo nombre y ciudad que una clienta, pero OTRA persona
const nonTrial = members.filter((m) => !m.viaTrial && !m.email2);
for (const [i, twin] of prospects.slice(0, 3).entries()) {
  const m = nonTrial[i * 7];
  twin.first = m.first; twin.last = m.last; twin.city = m.city; twin.tags.push("homonima"); m.tags.push("tiene_homonima");
}

// ---------- utilidades de formato (aquí se ensucian los datos) ----------
const pad = (x: number) => String(x).padStart(2, "0");
const ddmmyyyy = (d: Date) => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
const ddmmyyyyHM = (d: Date) => `${ddmmyyyy(d)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
const isoDT = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
function messyName(p: Person) {
  const full = `${p.first} ${p.last}`;
  const r = rnd();
  if (r < 0.55) return full;
  if (r < 0.70) return full.toUpperCase();
  if (r < 0.82) return strip(full).replace(/\b\w/g, (c) => c.toUpperCase()); // sin tildes
  if (r < 0.92) return `  ${full.replace(" ", "  ")} `;                     // espacios dobles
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
  // 70% en su día/hora preferidos
  if (chance(0.7)) { const delta = (p.weekday - (d.getUTCDay() || 7) + 7) % 7; d.setTime(d.getTime() + delta * DAY); d.setUTCHours(p.hour - 1, 0, 0, 0); }
  else d.setUTCHours(pick(HOURS) - 1, pick([0, 30]), 0, 0); // UTC = hora Madrid - 1 (aprox.)
  if (d > TODAY) d.setTime(d.getTime() - 7 * DAY);
  return d;
}

// ---------- truth + filas ----------
interface Truth { source: string; raw_id: number; person_key: string; defects: string }
const truth: Truth[] = [];
const defects: Record<string, number> = {};
const tag = (t: string) => (defects[t] = (defects[t] ?? 0) + 1);

// --- reservas ---
type Row = Record<string, string>;
const reservas: { row: Row; person: Person; d: string[] }[] = [];
let bookingSeq = 10000;
const weights = members.map((m) => (m.tags.includes("nueva") ? 2 : 1 + Math.floor(rnd() * rnd() * 9)));
const target = 510;
const counts = members.map(() => 1);
let left = target - members.length;
while (left > 0) { const i = Math.floor(rnd() * members.length); if (rnd() * 10 < weights[i]) { counts[i]++; left--; } }
members.forEach((m, i) => {
  for (let k = 0; k < counts[i]; k++) {
    const d = sessionDate(m), dd: string[] = [];
    let email = m.email;
    if (m.email2 && (k % 2 === 1)) { email = m.email2; dd.push("segundo_email"); }
    const r: Row = {
      booking_id: `RSV-${++bookingSeq}`, client_name: messyName(m), email: messyEmail(email), phone: chance(0.93) ? messyPhone(m.phone) : "",
      city: chance(0.9) ? m.city : "", class_type: chance(0.75) ? m.classType : pick(CLASS_TYPES), session_at: ddmmyyyyHM(d),
      instructor: pick(INSTRUCTORS), status: chance(0.8) ? "asistida" : chance(0.45) ? "no_show" : "cancelada",
      newsletter_opt_in: m.newsletter, opt_in_date: m.nlDate ? ddmmyyyy(m.nlDate) : "",
    };
    if (r.phone === "") dd.push("sin_telefono");
    reservas.push({ row: r, person: m, d: dd });
  }
});
// 15 filas sin email (pero con teléfono)
for (const x of shuffle(reservas.filter((x) => !x.person.email2 && x.person.tags.length === 0)).slice(0, 15)) { x.row.email = ""; x.row.phone = messyPhone(x.person.phone); x.d.push("email_vacio"); }
// 3 filas con el teléfono escrito en el campo nombre
for (const x of shuffle(reservas.filter((x) => x.row.email !== "")).slice(0, 3)) { x.row.client_name = messyPhone(x.person.phone); x.d.push("telefono_en_nombre"); }
// 2 fechas imposibles
for (const x of reservas.slice(200, 202)) { x.row.session_at = "31/02/2026 19:00"; x.d.push("fecha_imposible"); }
shuffle(reservas);
// 10 duplicados exactos
for (const x of reservas.slice(0, 10)) reservas.push({ row: { ...x.row }, person: x.person, d: ["duplicado_exacto"] });

// --- TPV ---
const tpv: { row: Row; person: Person | null; d: string[] }[] = [];
let ticket = 50000;
const buyers = shuffle(members.filter((m) => !m.tags.includes("email_familiar") || chance(0.5))).slice(0, 78);
for (const m of buyers) {
  const nPurch = int(1, 3);
  for (let k = 0; k < nPurch && tpv.length < 95; k++) {
    const b = pick(BONOS);
    const d = new Date(m.end.getTime() - int(0, Math.max(1, Math.floor((m.end.getTime() - m.start.getTime()) / DAY))) * DAY);
    d.setUTCHours(int(7, 20), int(0, 59), int(0, 59));
    const email = m.email2 && chance(0.5) ? m.email2 : m.email;
    tpv.push({ row: { ticket_id: `T-${++ticket}`, customer_email: messyEmail(email), sold_at: isoDT(d), product: b.product, amount_eur: chance(0.3) ? b.amount.toFixed(2).replace(".", ",") : b.amount.toFixed(2) }, person: m, d: [] });
  }
}
// bonos recientes que van a caducar (para el segmento de reposición)
for (const m of shuffle(members.filter((m) => m.end.getTime() === TODAY.getTime() && !m.tags.includes("nueva"))).slice(0, 25)) {
  const b = BONOS[int(0, 1)]; const d = daysAgo(b.amount === 75 ? int(25, 44) : int(70, 89)); d.setUTCHours(int(8, 19), int(0, 59), 0);
  tpv.push({ row: { ticket_id: `T-${++ticket}`, customer_email: messyEmail(m.email), sold_at: isoDT(d), product: b.product, amount_eur: b.amount.toFixed(2) }, person: m, d: ["bono_por_caducar"] });
}
while (tpv.length < 128) { const m = pick(members); const r = pick(RETAIL); const d = sessionDate(m); tpv.push({ row: { ticket_id: `T-${++ticket}`, customer_email: messyEmail(m.email), sold_at: isoDT(d), product: r.product, amount_eur: r.amount.toFixed(2) }, person: m, d: [] }); }
for (const s of shopOnly) for (let k = 0; k < int(1, 2); k++) {
  const r = pick(RETAIL); const d = daysAgo(int(5, 600)); d.setUTCHours(int(9, 20), int(0, 59), 0);
  tpv.push({ row: { ticket_id: `T-${++ticket}`, customer_email: messyEmail(s.email), sold_at: isoDT(d), product: r.product, amount_eur: r.amount.toFixed(2) }, person: s, d: ["solo_tienda"] });
}
while (tpv.length < 147) { const s = pick(shopOnly); const r = pick(RETAIL); const d = daysAgo(int(5, 600)); d.setUTCHours(12, 0, 0); tpv.push({ row: { ticket_id: `T-${++ticket}`, customer_email: messyEmail(s.email), sold_at: isoDT(d), product: r.product, amount_eur: r.amount.toFixed(2) }, person: s, d: ["solo_tienda"] }); }
tpv.length = 147;
// 10 ventas sin email (anónimas)
for (const x of shuffle(tpv.filter((x) => x.person?.kind === "member" && x.d.length === 0)).slice(0, 10)) { x.row.customer_email = ""; x.d.push("email_vacio"); }
shuffle(tpv);
for (const x of tpv.slice(0, 3)) tpv.push({ row: { ...x.row }, person: x.person, d: ["duplicado_exacto"] });

// --- formulario de prueba ---
const prueba: { row: Row; person: Person; d: string[] }[] = [];
let lead = 700;
function trialRow(p: Person, when: Date, d: string[], phone = p.phone) {
  prueba.push({ row: {
    lead_id: `L-${++lead}`, full_name: messyName(p), mobile: messyPhone(phone), city: chance(0.92) ? p.city : "",
    interest: pick(["reformer","mat","dolor de espalda","postparto","tonificar","flexibilidad"]),
    heard_from: pick(["instagram","instagram","whatsapp","boca_a_boca","google"]), requested_on: ddmmyyyy(when), acepta_whatsapp: p.whatsapp,
  }, person: p, d });
}
for (const m of viaTrial) trialRow(m, new Date(m.start.getTime() - int(2, 15) * DAY), m.oldPhone ? ["cambio_movil"] : [], m.oldPhone ?? m.phone);
for (const p of prospects) trialRow(p, p.start, p.tags.includes("homonima") ? ["homonima"] : []);
for (const p of prospects.slice(10, 14)) trialRow(p, new Date(p.start.getTime() + int(20, 90) * DAY > TODAY.getTime() ? p.start.getTime() : p.start.getTime() + int(20, 90) * DAY), ["segunda_solicitud"]);
// 5 filas con el teléfono en el campo nombre: 3 conservan el móvil, 2 no
const ph = shuffle(prueba.filter((x) => x.d.length === 0 && x.person.kind === "prospect")).slice(0, 5);
ph.forEach((x, i) => { x.row.full_name = messyPhone(x.person.phone); x.d.push("telefono_en_nombre"); if (i >= 3) { x.row.mobile = ""; x.d.push("sin_movil"); } });
shuffle(prueba);
for (const x of prueba.slice(0, 2)) prueba.push({ row: { ...x.row }, person: x.person, d: ["duplicado_exacto"] });

// ---------- escribir ----------
mkdirSync("data", { recursive: true });
function out(name: string, rows: { row: Row; person: Person | null; d: string[] }[], cols: string[]) {
  writeFileSync(`data/${name}.csv`, stringify(rows.map((x) => x.row), { header: true, columns: cols }));
  rows.forEach((x, i) => { truth.push({ source: name, raw_id: i + 1, person_key: x.person?.key ?? "", defects: x.d.join("|") }); x.d.forEach(tag); });
}
out("reservas", reservas, ["booking_id","client_name","email","phone","city","class_type","session_at","instructor","status","newsletter_opt_in","opt_in_date"]);
out("tpv", tpv, ["ticket_id","customer_email","sold_at","product","amount_eur"]);
out("prueba", prueba, ["lead_id","full_name","mobile","city","interest","heard_from","requested_on","acepta_whatsapp"]);
writeFileSync("data/ground_truth.csv", stringify(truth, { header: true, columns: ["source","raw_id","person_key","defects"] }));

// ---------- resumen: la lista de defectos inyectados ----------
const srcByPerson = new Map<string, Set<string>>();
for (const t of truth) if (t.person_key) { if (!srcByPerson.has(t.person_key)) srcByPerson.set(t.person_key, new Set()); srcByPerson.get(t.person_key)!.add(t.source); }
const multi = [...srcByPerson.values()].filter((s) => s.size > 1).length;
const summary = {
  filas: { reservas: reservas.length, tpv: tpv.length, prueba: prueba.length, total: reservas.length + tpv.length + prueba.length },
  personas_reales_en_los_datos: srcByPerson.size,
  personas_en_mas_de_una_fuente: multi,
  personas_con_dos_emails_mismo_movil: members.filter((m) => m.email2).length,
  parejas_que_comparten_email: family.length,
  homonimas_mismo_nombre_y_ciudad: prospects.filter((p) => p.tags.includes("homonima")).length,
  clientas_que_cambiaron_de_movil: viaTrial.filter((m) => m.oldPhone).length,
  defectos_por_fila: defects,
  formatos_fecha: { reservas: "dd/mm/yyyy HH:MM", tpv: "yyyy-mm-dd HH:MM:SS", prueba: "dd/mm/yyyy" },
  importes: "en el TPV ~30% usan coma decimal (75,00) y el resto punto (75.00)",
};
writeFileSync("data/defects_summary.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
