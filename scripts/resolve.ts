/**
 * IDENTITY RESOLUTION · npm run resolve
 *
 * Reads the three sources, normalises them (writing nothing back) and decides
 * which rows are the same person, in passes, strongest signal first:
 *
 *   0  Exact duplicate of another row in the same source -> same contact, not an interaction
 *   1  Identical normalised email                         -> high confidence, merge
 *   2  No email, identical normalised mobile (1 contact)  -> high confidence, merge
 *   3  Same mobile on contacts with different emails      -> medium, merge and FLAG
 *   4  Same name + same city, nothing else in common      -> low: do NOT merge, review queue
 *   5  Nothing matches                                    -> own contact (and counted)
 *
 * Rules: a row resolved in an earlier pass is never reconsidered; every
 * resolution writes a contact_source_link row; idempotent (running it twice
 * creates nothing new).
 */
import type { Client } from "pg";
import { connect } from "./db";
import { normEmail, normPhone, normName, displayName, splitName, normCity, normDate, normAmount, normYesNo } from "../src/lib/normalize";

type Source = "bookings" | "pos" | "trial";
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
  for (const r of (await db.query("select * from src_bookings order by raw_id")).rows)
    add("bookings", r, { email: r.email, phone: r.phone, name: r.client_name, city: r.city, date: r.session_at });
  for (const r of (await db.query("select * from src_pos order by raw_id")).rows)
    add("pos", r, { email: r.customer_email, date: r.sold_at });
  for (const r of (await db.query("select * from src_trial order by raw_id")).rows)
    add("trial", r, { phone: r.mobile, name: r.full_name, city: r.city, date: r.requested_on });
  return out;
}

async function main() {
  const db = await connect();
  await db.query("begin");
  await db.query("lock table contact, contact_source_link in exclusive mode");

  const recs = await loadRecords(db);
  inc("source_rows", recs.length);

  // --- nulls per field: they are findings, so they are stored ---
  const nulls: Record<string, number> = {};
  for (const r of recs) {
    const hasField = (f: string) => r.raw[f] != null && r.raw[f].trim() !== "";
    const chk = (field: string, rawField: string, val: unknown) => { if (hasField(rawField) && val == null) nulls[`${r.source}.${rawField}`] = (nulls[`${r.source}.${rawField}`] ?? 0) + 1; };
    if (r.source === "bookings") { chk("email", "email", r.email); chk("phone", "phone", r.phone); chk("name", "client_name", r.name); chk("date", "session_at", r.date); }
    if (r.source === "pos") { chk("email", "customer_email", r.email); chk("date", "sold_at", r.date); chk("amount", "amount_eur", normAmount(r.raw.amount_eur)); }
    if (r.source === "trial") { chk("phone", "mobile", r.phone); chk("name", "full_name", r.name); chk("date", "requested_on", r.date); }
    const emptyKey = (f: string) => { if (!hasField(f)) nulls[`${r.source}.${f} (empty)`] = (nulls[`${r.source}.${f} (empty)`] ?? 0) + 1; };
    if (r.source === "bookings") ["email", "phone"].forEach(emptyKey);
    if (r.source === "pos") emptyKey("customer_email");
    if (r.source === "trial") emptyKey("mobile");
  }

  // --- current state (to be idempotent) ---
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
    inc(`pass_${pass}`);
  };

  // Order: by date (first appearance in time)
  const pending = recs.filter((r) => !links.has(r.key))
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.source.localeCompare(b.source) || a.raw_id - b.raw_id);
  inc("already_resolved", recs.length - pending.length);

  // --- Pass 0: exact duplicates within the same source ---
  const firstByHash = new Map<string, Rec>();
  for (const r of [...recs].sort((a, b) => a.raw_id - b.raw_id)) { const h = r.source + r.hash; if (!firstByHash.has(h)) firstByHash.set(h, r); }
  const dups = pending.filter((r) => firstByHash.get(r.source + r.hash) !== r);
  let todo = pending.filter((r) => firstByHash.get(r.source + r.hash) === r);

  // --- Pass 1: exact email ---
  const emailIdx = byEmail();
  const sharedEmail = new Map<string, number>();
  for (const [k, l] of links) if (l.method.startsWith("shared_email")) {
    const r = recs.find((x) => x.key === k); if (r) sharedEmail.set(`${r.email}|${r.phone}`, l.contactId);
  }
  for (const r of todo.filter((r) => r.email)) {
    const existing = emailIdx.get(r.email!);
    if (existing == null) { const c = newContact(r); emailIdx.set(r.email!, c.id); link(r, c.id, 1, "email_exact (new contact)", 1); continue; }
    const c = contacts.get(live(existing))!;
    const firstName = (n: string | null) => n?.split(" ")[0] ?? null;
    if (r.name && c.nameNorm && r.phone && c.phone && firstName(r.name) !== firstName(c.nameNorm) && r.phone !== c.phone) {
      // Same email but different name AND different mobile: another person sharing
      // the email (mother/daughter). NOT merged: separate contact, without a primary
      // email (it already belongs to the first one), and into the review queue.
      const sharedKey = `${r.email}|${r.phone}`;
      const prevShared = sharedEmail.get(sharedKey);
      if (prevShared != null) { link(r, prevShared, 1, "shared_email (same mobile)", 0.9, true); continue; }
      const nc = newContact({ ...r, email: null }); sharedEmail.set(sharedKey, nc.id);
      link(r, nc.id, 1, "shared_email (separate contact)", 0.5, true);
      reviews.push({ key: r.key, newId: nc.id, candId: c.id, reason: `Same email as ${c.first ?? ""} ${c.last ?? ""} but a different name (${r.display}) and a different mobile: shared family email? Not merged` });
      inc("pass_1_shared_email");
    } else { link(r, c.id, 1, "email_exact", 1); enrich(c, r); }
  }
  todo = todo.filter((r) => !links.has(r.key));

  // --- Pass 2: no email, exact mobile against ONE single contact ---
  const phoneIdx = () => { const m = new Map<string, number[]>(); for (const c of contacts.values()) if (!c.mergedInto && c.phone) m.set(c.phone, [...(m.get(c.phone) ?? []), c.id]); return m; };
  let pIdx = phoneIdx();
  const deferred: Rec[] = [];
  for (const r of todo.filter((r) => !r.email && r.phone)) {
    const ids = pIdx.get(r.phone!) ?? [];
    if (ids.length === 1) { link(r, ids[0], 2, "mobile_exact", 0.95); enrich(contacts.get(ids[0])!, r); }
    else if (ids.length > 1) deferred.push(r);
  }
  todo = todo.filter((r) => !links.has(r.key));

  // --- Pass 3: same mobile, different emails -> merge and flag ---
  pIdx = phoneIdx();
  // a merge someone undid by hand is not redone
  const undone = new Set((await db.query("select loser_id, winner_id from contact_merge where undone_at is not null")).rows
    .map((m) => [Number(m.loser_id), Number(m.winner_id)].sort((a, b) => a - b).join("-")));
  for (const [phone, all] of pIdx) {
    const ids = all.filter((id) => !all.some((o) => o !== id && undone.has([id, o].sort((a, b) => a - b).join("-"))));
    if (ids.length < 2) continue;
    const emails = new Set(ids.map((id) => contacts.get(id)!.email));
    if (emails.size < 2) continue;
    const [winner, ...losers] = [...ids].sort((a, b) => a - b); // the oldest survives
    for (const loser of losers) {
      const lc = contacts.get(loser)!; lc.mergedInto = winner; lc.dirty = true;
      merges.push({ loser, winner, rule: "pass_3_shared_mobile", detail: `Same mobile ${phone}; emails ${lc.email} and ${contacts.get(winner)!.email}` });
      for (const [k, l] of links) if (l.contactId === loser) {
        if (!l.isNew) inc("pass_1_reassigned_by_3"); // already counted in an earlier run
        l.prev = loser; l.contactId = winner; l.pass = 3; l.method = "shared_mobile_different_emails"; l.score = 0.8; l.flagged = true; l.dirty = true;
        inc("pass_3"); counts[`pass_1`] -= l.isNew ? 1 : 0; void k;
      }
    }
    inc("pass_3_contacts_merged", losers.length);
  }
  for (const r of deferred) { const id = live(pIdx.get(r.phone!)![0]); link(r, id, 3, "shared_mobile_different_emails", 0.8, true); }
  todo = todo.filter((r) => !links.has(r.key));

  // --- Pass 4: same name + same city, no email or mobile in common -> review queue ---
  const nameCityIdx = new Map<string, number>();
  for (const c of contacts.values()) if (!c.mergedInto && c.nameNorm && c.city) nameCityIdx.set(`${c.nameNorm}|${normCity(c.city)}`, c.id);
  const queued: { r: Rec; candId: number }[] = [];
  for (const r of todo) {
    if (!r.name || !r.cityNorm) continue;
    const cand = nameCityIdx.get(`${r.name}|${r.cityNorm}`);
    if (cand != null) queued.push({ r, candId: cand });
  }

  // --- Pass 5: nothing matches -> own contact. Pass-4 rows also get their
  //     own contact (they are NOT merged) and stay in the queue. ---
  const newByPhone = new Map<string, number>();
  for (const r of todo) {
    const q = queued.find((x) => x.r === r);
    if (!r.email && !r.phone && !r.name) { inc("no_identifier"); continue; } // nobody to attribute it to
    if (r.phone && newByPhone.has(r.phone)) { link(r, newByPhone.get(r.phone)!, 5, "mobile_exact (another new row)", 0.95); continue; }
    const c = newContact(r);
    if (r.phone) newByPhone.set(r.phone, c.id);
    if (q) {
      link(r, c.id, 4, "name_city (pending review)", 0.4);
      const cc = contacts.get(q.candId)!;
      reviews.push({ key: r.key, newId: c.id, candId: q.candId, reason: `Same name and city as ${cc.first ?? ""} ${cc.last ?? ""} (${cc.city}); no email or mobile in common` });
    } else link(r, c.id, 5, "no_match (new contact)", 1);
  }

  // --- Exact duplicates: go to the same contact as their original ---
  for (const r of dups) {
    const orig = links.get(firstByHash.get(r.source + r.hash)!.key);
    if (orig) link(r, orig.contactId, 0, "exact_duplicate", 1); else inc("no_identifier");
  }

  // ================= WRITE =================
  const newC = [...contacts.values()].filter((c) => c.isNew);
  const dirtyC = [...contacts.values()].filter((c) => !c.isNew && c.dirty);
  const toRow = (c: Contact) => ({ contact_id: c.id, email_norm: c.email, phone_norm: c.phone, first_name: c.first, last_name: c.last, name_norm: c.nameNorm, city: c.city, acquisition_source: c.acq, merged_into: c.mergedInto });
  // first without merged_into (the FK points at contacts inserted in the same batch)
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

  // --- Interactions: one per resolved source row (no duplicates, valid date) ---
  const inter: Record<string, unknown>[] = [];
  let badDates = 0;
  for (const r of recs) {
    const l = links.get(r.key);
    if (!l || l.pass === 0) continue;
    if (!r.date) { badDates++; continue; }
    const base = { contact_id: l.contactId, occurred_at: r.date, source_name: r.source, source_row_id: r.raw_id };
    if (r.source === "bookings") {
      const st = r.raw.status?.trim().toLowerCase();
      inter.push({ ...base, type: st === "attended" ? "class" : st === "no_show" ? "no_show" : "cancellation", class_type: r.raw.class_type?.trim().toLowerCase() || null, channel: "app" });
    } else if (r.source === "pos") {
      inter.push({ ...base, type: "purchase", product: r.raw.product?.trim() || null, amount_eur: normAmount(r.raw.amount_eur), channel: "front_desk" });
    } else {
      inter.push({ ...base, type: "trial_request", product: r.raw.interest?.trim() || null, channel: r.raw.heard_from?.trim().toLowerCase() || null });
    }
  }
  counts["interactions_without_valid_date"] = badDates;
  await db.query(`insert into interaction (contact_id, occurred_at, type, class_type, product, amount_eur, channel, source_name, source_row_id)
                  select contact_id, occurred_at, type, class_type, product, amount_eur, channel, source_name, source_row_id
                  from json_populate_recordset(null::interaction, $1::json)
                  on conflict (source_name, source_row_id) do nothing`, [JSON.stringify(inter)]);
  // if a merge moved the row to another contact, the interaction follows it
  await db.query(`update interaction i set contact_id = l.contact_id from contact_source_link l
                  where l.source_name = i.source_name and l.source_row_id = i.source_row_id and i.contact_id <> l.contact_id`);

  // --- Consent: fully recomputed from the sources on every run ---
  // Email: the booking app (newsletter). The latest explicit value counts, and
  // only if that row's email is the contact's primary email.
  // WhatsApp: the trial form ("whatsapp_opt_in"), only if the mobile matches.
  const consent = new Map<number, { e?: { v: boolean; d: string | null; at: string }; w?: { v: boolean; d: string | null; at: string } }>();
  for (const r of recs) {
    const l = links.get(r.key); if (!l) continue;
    const c = contacts.get(live(l.contactId))!;
    const cur = consent.get(c.id) ?? {};
    const at = r.date ?? "0000";
    if (r.source === "bookings" && r.email && r.email === c.email) {
      const v = normYesNo(r.raw.newsletter_opt_in);
      if (v != null && (!cur.e || at >= cur.e.at)) cur.e = { v, d: normDate(r.raw.opt_in_date)?.slice(0, 10) ?? null, at };
    }
    if (r.source === "trial" && r.phone && r.phone === c.phone) {
      const v = normYesNo(r.raw.whatsapp_opt_in);
      if (v != null && (!cur.w || at >= cur.w.at)) cur.w = { v, d: r.date?.slice(0, 10) ?? null, at };
    }
    consent.set(c.id, cur);
  }
  const consentRows = [...consent.entries()].map(([id, x]) => ({
    contact_id: id,
    consent_email: x.e?.v ?? false, consent_email_date: x.e?.v ? x.e.d : null, consent_email_source: x.e?.v ? "bookings.newsletter_opt_in" : null,
    consent_whatsapp: x.w?.v ?? false, consent_whatsapp_date: x.w?.v ? x.w.d : null, consent_whatsapp_source: x.w?.v ? "trial.whatsapp_opt_in" : null,
  }));
  await db.query(`update contact c set consent_email = x.consent_email, consent_email_date = x.consent_email_date, consent_email_source = x.consent_email_source,
                    consent_whatsapp = x.consent_whatsapp, consent_whatsapp_date = x.consent_whatsapp_date, consent_whatsapp_source = x.consent_whatsapp_source
                  from json_populate_recordset(null::contact, $1::json) x where x.contact_id = c.contact_id`, [JSON.stringify(consentRows)]);

  // --- Lifecycle and acquisition source: computed in the contact_profile view and copied here ---
  await db.query(`update contact c set lifecycle_stage = p.lifecycle, acquisition_source = p.acquisition_source
                  from contact_profile p where p.contact_id = c.contact_id
                    and (c.lifecycle_stage <> p.lifecycle or c.acquisition_source <> p.acquisition_source)`);

  // --- Totals for this run ---
  const totals = (await db.query(`select
      (select count(*) from contact where merged_into is null)::int as active_contacts,
      (select count(*) from contact where merged_into is not null)::int as merged_contacts,
      (select count(*) from contact_source_link)::int as linked_rows,
      (select count(*) from identity_review where status = 'pending')::int as pending_review,
      (select json_object_agg(match_pass, n) from (select match_pass, count(*)::int n from contact_source_link group by 1 order by 1) t) as links_by_pass`)).rows[0];
  const result = { run: counts, totals, nulls_by_field: nulls };
  await db.query("insert into resolution_run (counts) values ($1)", [JSON.stringify(result)]);
  await db.query("commit");
  console.log(JSON.stringify(result, null, 2));
  await db.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
