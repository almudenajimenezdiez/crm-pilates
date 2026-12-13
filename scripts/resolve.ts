/**
 * RESOLUCIÓN DE IDENTIDAD · npm run resolve
 *
 * Lee las tres fuentes, normaliza (sin escribir nada en ellas) y decide qué
 * filas son la misma persona, en pasadas, de la señal más fuerte a la más débil:
 *
 *   0  Duplicado exacto de otra fila de la misma fuente -> mismo contacto, no cuenta como interacción
 *   1  Email normalizado idéntico                       -> alta confianza, se fusiona
 *   2  Sin email, móvil normalizado idéntico (1 contacto) -> alta confianza, se fusiona
 *   3  Mismo móvil en contactos con emails distintos    -> confianza media, se fusiona y se MARCA
 *   4  Mismo nombre + misma ciudad, nada más en común   -> baja: NO se fusiona, va a la cola de revisión
 *   5  Nada coincide                                    -> contacto propio (y se cuenta)
 *
 * Reglas: una fila resuelta en una pasada no se vuelve a mirar; cada
 * resolución escribe una fila en contact_source_link; es idempotente
 * (ejecutarlo dos veces no crea nada nuevo).
 */
import type { Client } from "pg";
import { connect } from "./db";
import { normEmail, normPhone, normName, displayName, splitName, normCity, normDate, normAmount, normYesNo } from "../src/lib/normalize";

type Source = "reservas" | "tpv" | "prueba";
interface Rec {
  source: Source; raw_id: number; key: string;
  email: string | null; phone: string | null; name: string | null; display: string | null;
  city: string | null; cityNorm: string | null; date: string | null; hash: string;
  raw: Record<string, string>;
}
interface Contact {
  id: number; email: string | null; phone: string | null; first: string | null; last: string | null;
  nameNorm: string | null; city: string | null; acq: string; mergedInto: number | null; isNew: boolean; dirty: boolean;
}
interface Link { contactId: number; pass: number; method: string; score: number; flagged: boolean; prev: number | null; isNew: boolean; dirty: boolean }

const counts: Record<string, number> = {};
const inc = (k: string, n = 1) => (counts[k] = (counts[k] ?? 0) + n);

async function loadRecords(db: Client): Promise<Rec[]> {
  const out: Rec[] = [];
  const add = (source: Source, r: Record<string, string>, f: { email?: string; phone?: string; name?: string; city?: string; date?: string }) => {
    const { raw_id, loaded_at, ...rest } = r as Record<string, string> & { loaded_at: string };
    void loaded_at;
    const name = f.name ?? null;
    out.push({
      source, raw_id: Number(raw_id), key: `${source}:${raw_id}`,
      email: normEmail(f.email), phone: normPhone(f.phone), name: normName(name), display: displayName(name),
      city: f.city?.trim() || null, cityNorm: normCity(f.city), date: normDate(f.date),
      hash: JSON.stringify(rest), raw: r,
    });
  };
  for (const r of (await db.query("select * from src_reservas order by raw_id")).rows)
    add("reservas", r, { email: r.email, phone: r.phone, name: r.client_name, city: r.city, date: r.session_at });
  for (const r of (await db.query("select * from src_tpv order by raw_id")).rows)
    add("tpv", r, { email: r.customer_email, date: r.sold_at });
  for (const r of (await db.query("select * from src_prueba order by raw_id")).rows)
    add("prueba", r, { phone: r.mobile, name: r.full_name, city: r.city, date: r.requested_on });
  return out;
}

async function main() {
  const db = await connect();
  await db.query("begin");
  await db.query("lock table contact, contact_source_link in exclusive mode");

  const recs = await loadRecords(db);
  inc("filas_fuente", recs.length);

  // --- nulos por campo: son hallazgos, se guardan ---
  const nulls: Record<string, number> = {};
  for (const r of recs) {
    const hasField = (f: string) => r.raw[f] != null && r.raw[f].trim() !== "";
    const chk = (field: string, rawField: string, val: unknown) => { if (hasField(rawField) && val == null) nulls[`${r.source}.${rawField}`] = (nulls[`${r.source}.${rawField}`] ?? 0) + 1; };
    if (r.source === "reservas") { chk("email", "email", r.email); chk("phone", "phone", r.phone); chk("name", "client_name", r.name); chk("date", "session_at", r.date); }
    if (r.source === "tpv") { chk("email", "customer_email", r.email); chk("date", "sold_at", r.date); chk("amount", "amount_eur", normAmount(r.raw.amount_eur)); }
    if (r.source === "prueba") { chk("phone", "mobile", r.phone); chk("name", "full_name", r.name); chk("date", "requested_on", r.date); }
    const emptyKey = (f: string) => { if (!hasField(f)) nulls[`${r.source}.${f} (vacío)`] = (nulls[`${r.source}.${f} (vacío)`] ?? 0) + 1; };
    if (r.source === "reservas") ["email", "phone"].forEach(emptyKey);
    if (r.source === "tpv") emptyKey("customer_email");
    if (r.source === "prueba") emptyKey("mobile");
  }

  // --- estado actual (para ser idempotente) ---
  const contacts = new Map<number, Contact>();
  for (const c of (await db.query("select * from contact")).rows)
    contacts.set(Number(c.contact_id), { id: Number(c.contact_id), email: c.email_norm, phone: c.phone_norm, first: c.first_name, last: c.last_name, nameNorm: c.name_norm, city: c.city, acq: c.acquisition_source, mergedInto: c.merged_into ? Number(c.merged_into) : null, isNew: false, dirty: false });
  const links = new Map<string, Link>();
  for (const l of (await db.query("select * from contact_source_link")).rows)
    links.set(`${l.source_name}:${l.source_row_id}`, { contactId: Number(l.contact_id), pass: l.match_pass, method: l.match_method, score: Number(l.match_score), flagged: l.flagged, prev: l.previous_contact_id ? Number(l.previous_contact_id) : null, isNew: false, dirty: false });
  let nextId = Math.max(0, ...contacts.keys()) + 1;
  const merges: { loser: number; winner: number; rule: string; detail: string }[] = [];
  const reviews: { key: string; newId: number; candId: number; reason: string }[] = [];

  const live = (id: number): number => { let c = contacts.get(id)!; while (c.mergedInto) c = contacts.get(c.mergedInto)!; return c.id; };
  const byEmail = () => { const m = new Map<string, number>(); for (const c of contacts.values()) if (c.email) m.set(c.email, c.id); return m; };
  const enrich = (c: Contact, r: Rec) => {
    let ch = false;
    if (!c.phone && r.phone) { c.phone = r.phone; ch = true; }
    if (!c.nameNorm && r.name) { const s = splitName(r.display); c.first = s.first; c.last = s.last; c.nameNorm = r.name; ch = true; }
    if (!c.city && r.city) { c.city = r.city; ch = true; }
    if (ch) c.dirty = true;
  };
  const newContact = (r: Rec): Contact => {
    const s = splitName(r.display);
    const c: Contact = { id: nextId++, email: r.email, phone: r.phone, first: s.first, last: s.last, nameNorm: r.name, city: r.city, acq: r.source, mergedInto: null, isNew: true, dirty: true };
    contacts.set(c.id, c); return c;
  };
  const link = (r: Rec, contactId: number, pass: number, method: string, score: number, flagged = false) => {
    links.set(r.key, { contactId, pass, method, score, flagged, prev: null, isNew: true, dirty: true });
    inc(`pasada_${pass}`);
  };

  // Orden: por fecha (la primera aparición en el tiempo decide la fuente de captación)
  const pending = recs.filter((r) => !links.has(r.key))
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.source.localeCompare(b.source) || a.raw_id - b.raw_id);
  inc("ya_resueltas_antes", recs.length - pending.length);

  // --- Pasada 0: duplicados exactos dentro de la misma fuente ---
  const firstByHash = new Map<string, Rec>();
  for (const r of [...recs].sort((a, b) => a.raw_id - b.raw_id)) { const h = r.source + r.hash; if (!firstByHash.has(h)) firstByHash.set(h, r); }
  const dups = pending.filter((r) => firstByHash.get(r.source + r.hash) !== r);
  let todo = pending.filter((r) => firstByHash.get(r.source + r.hash) === r);

  // --- Pasada 1: email exacto ---
  const emailIdx = byEmail();
  const sharedEmail = new Map<string, number>();
  for (const [k, l] of links) if (l.method.startsWith("email_compartido")) {
    const r = recs.find((x) => x.key === k); if (r) sharedEmail.set(`${r.email}|${r.phone}`, l.contactId);
  }
  for (const r of todo.filter((r) => r.email)) {
    const existing = emailIdx.get(r.email!);
    if (existing == null) { const c = newContact(r); emailIdx.set(r.email!, c.id); link(r, c.id, 1, "email_exacto (nuevo contacto)", 1); continue; }
    const c = contacts.get(live(existing))!;
    // ¿email familiar? mismo email pero nombre Y móvil distintos -> se fusiona (regla) pero se marca y se manda a revisar
    const firstName = (n: string | null) => n?.split(" ")[0] ?? null;
    if (r.name && c.nameNorm && r.phone && c.phone && firstName(r.name) !== firstName(c.nameNorm) && r.phone !== c.phone) {
      // Mismo email pero nombre Y móvil distintos: es otra persona que comparte el
      // email (madre/hija). NO se fusiona: contacto aparte, sin email principal
      // (el email ya pertenece a la primera), y a la cola de revisión.
      const sharedKey = `${r.email}|${r.phone}`;
      const prevShared = sharedEmail.get(sharedKey);
      if (prevShared != null) { link(r, prevShared, 1, "email_compartido (mismo móvil)", 0.9, true); continue; }
      const nc = newContact({ ...r, email: null }); sharedEmail.set(sharedKey, nc.id);
      link(r, nc.id, 1, "email_compartido (contacto separado)", 0.5, true);
      reviews.push({ key: r.key, newId: nc.id, candId: c.id, reason: `Mismo email que ${c.first ?? ""} ${c.last ?? ""} pero otro nombre (${r.display}) y otro móvil: ¿email familiar? No se ha fusionado` });
      inc("pasada_1_email_compartido");
    } else { link(r, c.id, 1, "email_exacto", 1); enrich(c, r); }
  }
  todo = todo.filter((r) => !links.has(r.key));

  // --- Pasada 2: sin email, móvil exacto contra UN solo contacto ---
  const phoneIdx = () => { const m = new Map<string, number[]>(); for (const c of contacts.values()) if (!c.mergedInto && c.phone) m.set(c.phone, [...(m.get(c.phone) ?? []), c.id]); return m; };
  let pIdx = phoneIdx();
  const deferred: Rec[] = [];
  for (const r of todo.filter((r) => !r.email && r.phone)) {
    const ids = pIdx.get(r.phone!) ?? [];
    if (ids.length === 1) { link(r, ids[0], 2, "movil_exacto", 0.95); enrich(contacts.get(ids[0])!, r); }
    else if (ids.length > 1) deferred.push(r);
  }
  todo = todo.filter((r) => !links.has(r.key));

  // --- Pasada 3: mismo móvil, emails distintos -> fusionar y marcar ---
  pIdx = phoneIdx();
  // una fusión que alguien deshizo a mano no se vuelve a hacer
  const undone = new Set((await db.query("select loser_id, winner_id from contact_merge where undone_at is not null")).rows
    .map((m) => [Number(m.loser_id), Number(m.winner_id)].sort((a, b) => a - b).join("-")));
  for (const [phone, all] of pIdx) {
    const ids = all.filter((id) => !all.some((o) => o !== id && undone.has([id, o].sort((a, b) => a - b).join("-"))));
    if (ids.length < 2) continue;
    const emails = new Set(ids.map((id) => contacts.get(id)!.email));
    if (emails.size < 2) continue;
    const [winner, ...losers] = [...ids].sort((a, b) => a - b); // sobrevive el más antiguo
    for (const loser of losers) {
      const lc = contacts.get(loser)!; lc.mergedInto = winner; lc.dirty = true;
      merges.push({ loser, winner, rule: "pasada_3_movil_compartido", detail: `Mismo móvil ${phone}; emails ${lc.email} y ${contacts.get(winner)!.email}` });
      for (const [k, l] of links) if (l.contactId === loser) {
        if (!l.isNew) inc("pasada_1_reasignadas_por_3"); // ya estaban contadas en una ejecución anterior
        l.prev = loser; l.contactId = winner; l.pass = 3; l.method = "movil_compartido_emails_distintos"; l.score = 0.8; l.flagged = true; l.dirty = true;
        inc("pasada_3"); counts[`pasada_1`] -= l.isNew ? 1 : 0; void k;
      }
    }
    inc("pasada_3_contactos_fusionados", losers.length);
  }
  for (const r of deferred) { const id = live(pIdx.get(r.phone!)![0]); link(r, id, 3, "movil_compartido_emails_distintos", 0.8, true); }
  todo = todo.filter((r) => !links.has(r.key));

  // --- Pasada 4: mismo nombre + misma ciudad, sin email ni móvil en común -> cola de revisión ---
  const nameCityIdx = new Map<string, number>();
  for (const c of contacts.values()) if (!c.mergedInto && c.nameNorm && c.city) nameCityIdx.set(`${c.nameNorm}|${normCity(c.city)}`, c.id);
  const queued: { r: Rec; candId: number }[] = [];
  for (const r of todo) {
    if (!r.name || !r.cityNorm) continue;
    const cand = nameCityIdx.get(`${r.name}|${r.cityNorm}`);
    if (cand != null) queued.push({ r, candId: cand });
  }

  // --- Pasada 5: nada coincide -> contacto propio. Las de la pasada 4 también
  //     reciben contacto propio (NO se fusionan) y quedan en la cola. ---
  const newByPhone = new Map<string, number>();
  for (const r of todo) {
    const q = queued.find((x) => x.r === r);
    if (!r.email && !r.phone && !r.name) { inc("sin_identificador"); continue; } // no hay a quién atribuirla
    if (r.phone && newByPhone.has(r.phone)) { link(r, newByPhone.get(r.phone)!, 5, "movil_exacto (otra fila nueva)", 0.95); continue; }
    const c = newContact(r);
    if (r.phone) newByPhone.set(r.phone, c.id);
    if (q) {
      link(r, c.id, 4, "nombre_ciudad (pendiente de revisión)", 0.4);
      const cc = contacts.get(q.candId)!;
      reviews.push({ key: r.key, newId: c.id, candId: q.candId, reason: `Mismo nombre y ciudad que ${cc.first ?? ""} ${cc.last ?? ""} (${cc.city}); ni email ni móvil en común` });
    } else link(r, c.id, 5, "sin_coincidencia (nuevo contacto)", 1);
  }

  // --- Duplicados exactos: van al mismo contacto que su original ---
  for (const r of dups) {
    const orig = links.get(firstByHash.get(r.source + r.hash)!.key);
    if (orig) link(r, orig.contactId, 0, "duplicado_exacto", 1); else inc("sin_identificador");
  }

  // ================= ESCRITURA =================
  const newC = [...contacts.values()].filter((c) => c.isNew);
  const dirtyC = [...contacts.values()].filter((c) => !c.isNew && c.dirty);
  const toRow = (c: Contact) => ({ contact_id: c.id, email_norm: c.email, phone_norm: c.phone, first_name: c.first, last_name: c.last, name_norm: c.nameNorm, city: c.city, acquisition_source: c.acq, merged_into: c.mergedInto });
  // primero sin merged_into (la FK apunta a contactos que se insertan en la misma tanda)
  await db.query(`insert into contact (contact_id, email_norm, phone_norm, first_name, last_name, name_norm, city, acquisition_source)
                  select contact_id, email_norm, phone_norm, first_name, last_name, name_norm, city, acquisition_source
                  from json_populate_recordset(null::contact, $1::json)`, [JSON.stringify(newC.map(toRow))]);
  await db.query(`update contact c set phone_norm = x.phone_norm, first_name = x.first_name, last_name = x.last_name, name_norm = x.name_norm, city = x.city, merged_into = x.merged_into
                  from json_populate_recordset(null::contact, $1::json) x where x.contact_id = c.contact_id`,
                 [JSON.stringify([...newC, ...dirtyC].map(toRow))]);
  await db.query(`select setval('contact_contact_id_seq', greatest((select max(contact_id) from contact), 1))`);

  const linkRows = [...links.entries()].filter(([, l]) => l.dirty).map(([k, l]) => {
    const [source_name, id] = k.split(":");
    return { contact_id: l.contactId, source_name, source_row_id: Number(id), match_pass: l.pass, match_method: l.method, match_score: l.score, flagged: l.flagged, previous_contact_id: l.prev };
  });
  await db.query(`insert into contact_source_link (contact_id, source_name, source_row_id, match_pass, match_method, match_score, flagged, previous_contact_id)
                  select contact_id, source_name, source_row_id, match_pass, match_method, match_score, flagged, previous_contact_id
                  from json_populate_recordset(null::contact_source_link, $1::json)
                  on conflict (source_name, source_row_id) do update set contact_id = excluded.contact_id, match_pass = excluded.match_pass,
                    match_method = excluded.match_method, match_score = excluded.match_score, flagged = excluded.flagged, previous_contact_id = excluded.previous_contact_id`,
                 [JSON.stringify(linkRows)]);
  for (const m of merges)
    await db.query("insert into contact_merge (loser_id, winner_id, rule, detail) values ($1, $2, $3, $4)", [m.loser, m.winner, m.rule, m.detail]);
  for (const rv of reviews) {
    const [source_name, id] = rv.key.split(":");
    await db.query(`insert into identity_review (source_name, source_row_id, new_contact_id, candidate_contact_id, reason)
                    values ($1, $2, $3, $4, $5) on conflict do nothing`, [source_name, Number(id), rv.newId, rv.candId, rv.reason]);
  }

  // --- Interacciones: una por fila de fuente resuelta (no duplicados, fecha válida) ---
  const inter: Record<string, unknown>[] = [];
  let badDates = 0;
  for (const r of recs) {
    const l = links.get(r.key);
    if (!l || l.pass === 0) continue;
    if (!r.date) { badDates++; continue; }
    const base = { contact_id: l.contactId, occurred_at: r.date, source_name: r.source, source_row_id: r.raw_id };
    if (r.source === "reservas") {
      const st = r.raw.status?.trim().toLowerCase();
      inter.push({ ...base, type: st === "asistida" ? "clase" : st === "no_show" ? "no_show" : "cancelacion", class_type: r.raw.class_type?.trim().toLowerCase() || null, channel: "app" });
    } else if (r.source === "tpv") {
      inter.push({ ...base, type: "compra", product: r.raw.product?.trim() || null, amount_eur: normAmount(r.raw.amount_eur), channel: "recepcion" });
    } else {
      inter.push({ ...base, type: "solicitud_prueba", product: r.raw.interest?.trim() || null, channel: r.raw.heard_from?.trim().toLowerCase() || null });
    }
  }
  counts["interacciones_sin_fecha_valida"] = badDates;
  await db.query(`insert into interaction (contact_id, occurred_at, type, class_type, product, amount_eur, channel, source_name, source_row_id)
                  select contact_id, occurred_at, type, class_type, product, amount_eur, channel, source_name, source_row_id
                  from json_populate_recordset(null::interaction, $1::json)
                  on conflict (source_name, source_row_id) do nothing`, [JSON.stringify(inter)]);
  // si una fusión movió la fila a otro contacto, la interacción la sigue
  await db.query(`update interaction i set contact_id = l.contact_id from contact_source_link l
                  where l.source_name = i.source_name and l.source_row_id = i.source_row_id and i.contact_id <> l.contact_id`);

  // --- Consentimiento: se recalcula entero desde las fuentes en cada ejecución ---
  // Email: la app de reservas (newsletter). Vale el último valor explícito y solo
  // si el email de esa fila es el email principal del contacto.
  // WhatsApp: el formulario de prueba ("acepta_whatsapp"), solo si el móvil coincide.
  const consent = new Map<number, { e?: { v: boolean; d: string | null; at: string }; w?: { v: boolean; d: string | null; at: string } }>();
  for (const r of recs) {
    const l = links.get(r.key); if (!l) continue;
    const c = contacts.get(live(l.contactId))!;
    const cur = consent.get(c.id) ?? {};
    const at = r.date ?? "0000";
    if (r.source === "reservas" && r.email && r.email === c.email) {
      const v = normYesNo(r.raw.newsletter_opt_in);
      if (v != null && (!cur.e || at >= cur.e.at)) cur.e = { v, d: normDate(r.raw.opt_in_date)?.slice(0, 10) ?? null, at };
    }
    if (r.source === "prueba" && r.phone && r.phone === c.phone) {
      const v = normYesNo(r.raw.acepta_whatsapp);
      if (v != null && (!cur.w || at >= cur.w.at)) cur.w = { v, d: r.date?.slice(0, 10) ?? null, at };
    }
    consent.set(c.id, cur);
  }
  const consentRows = [...consent.entries()].map(([id, x]) => ({
    contact_id: id,
    consent_email: x.e?.v ?? false, consent_email_date: x.e?.v ? x.e.d : null, consent_email_source: x.e?.v ? "reservas.newsletter_opt_in" : null,
    consent_whatsapp: x.w?.v ?? false, consent_whatsapp_date: x.w?.v ? x.w.d : null, consent_whatsapp_source: x.w?.v ? "prueba.acepta_whatsapp" : null,
  }));
  await db.query(`update contact c set consent_email = x.consent_email, consent_email_date = x.consent_email_date, consent_email_source = x.consent_email_source,
                    consent_whatsapp = x.consent_whatsapp, consent_whatsapp_date = x.consent_whatsapp_date, consent_whatsapp_source = x.consent_whatsapp_source
                  from json_populate_recordset(null::contact, $1::json) x where x.contact_id = c.contact_id`, [JSON.stringify(consentRows)]);

  // --- Ciclo de vida y fuente de captación: se calculan en la vista contact_profile y se copian aquí ---
  await db.query(`update contact c set lifecycle_stage = p.lifecycle, acquisition_source = p.acquisition_source
                  from contact_profile p where p.contact_id = c.contact_id
                    and (c.lifecycle_stage <> p.lifecycle or c.acquisition_source <> p.acquisition_source)`);

  // --- Totales de esta ejecución ---
  const totals = (await db.query(`select
      (select count(*) from contact where merged_into is null)::int as contactos_activos,
      (select count(*) from contact where merged_into is not null)::int as contactos_fusionados,
      (select count(*) from contact_source_link)::int as filas_enlazadas,
      (select count(*) from identity_review where status = 'pendiente')::int as en_revision,
      (select json_object_agg(match_pass, n) from (select match_pass, count(*)::int n from contact_source_link group by 1 order by 1) t) as enlaces_por_pasada`)).rows[0];
  const result = { ejecucion: counts, totales: totals, nulos_por_campo: nulls };
  await db.query("insert into resolution_run (counts) values ($1)", [JSON.stringify(result)]);
  await db.query("commit");
  console.log(JSON.stringify(result, null, 2));
  await db.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
