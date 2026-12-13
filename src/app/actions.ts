"use server";
// Actions that change data. They run on the server.
// Note: the app has no login (the brief asks for that) and the data is invented;
// in a real CRM these actions would require an authorised user.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { sanitizeCriteria } from "@/lib/segments";

/** Merges two contacts and leaves a trail: the loser points at the winner and
 * the links remember who they belonged to before (previous_contact_id). */
async function mergeContacts(loser: number, winner: number, rule: string, detail: string) {
  const db = await pool.connect();
  try {
    await db.query("begin");
    const { rows } = await db.query("select contact_id, merged_into from contact where contact_id = any($1) for update", [[loser, winner]]);
    if (rows.length !== 2 || rows.some((r) => r.merged_into) || loser === winner) throw new Error("Contacts cannot be merged");
    await db.query("update contact set merged_into = $2 where contact_id = $1", [loser, winner]);
    await db.query("update contact_source_link set previous_contact_id = contact_id, contact_id = $2 where contact_id = $1", [loser, winner]);
    await db.query("update interaction set contact_id = $2 where contact_id = $1", [loser, winner]);
    await db.query(`update contact w set
                      phone_norm = coalesce(w.phone_norm, l.phone_norm), city = coalesce(w.city, l.city),
                      consent_whatsapp = w.consent_whatsapp or (l.consent_whatsapp and l.phone_norm = w.phone_norm)
                    from contact l where w.contact_id = $2 and l.contact_id = $1`, [loser, winner]);
    await db.query("insert into contact_merge (loser_id, winner_id, rule, detail) values ($1, $2, $3, $4)", [loser, winner, rule, detail]);
    await db.query("update contact c set lifecycle_stage = p.lifecycle, acquisition_source = p.acquisition_source from contact_profile p where p.contact_id = c.contact_id and c.contact_id = $1", [winner]);
    await db.query("commit");
  } catch (e) { await db.query("rollback"); throw e; } finally { db.release(); }
}

export async function approveReview(formData: FormData) {
  const id = Number(formData.get("review_id"));
  const { rows } = await pool.query("select * from identity_review where review_id = $1 and status = 'pending'", [id]);
  const r = rows[0];
  if (!r) return;
  await mergeContacts(Number(r.new_contact_id), Number(r.candidate_contact_id), "manual_review", `Review #${id}: ${r.reason}`);
  await pool.query("update identity_review set status = 'merged', decided_at = now() where review_id = $1", [id]);
  revalidatePath("/", "layout");
}

export async function rejectReview(formData: FormData) {
  const id = Number(formData.get("review_id"));
  await pool.query("update identity_review set status = 'rejected', decided_at = now() where review_id = $1 and status = 'pending'", [id]);
  revalidatePath("/", "layout");
}

/** Undoes a merge: the losing contact comes back to life and gets its rows back. */
export async function undoMerge(formData: FormData) {
  const id = Number(formData.get("merge_id"));
  const db = await pool.connect();
  let loser = 0;
  try {
    await db.query("begin");
    const { rows } = await db.query("select * from contact_merge where merge_id = $1 and undone_at is null for update", [id]);
    const m = rows[0];
    if (!m) throw new Error("Merge not found");
    loser = Number(m.loser_id);
    await db.query("update contact set merged_into = null where contact_id = $1", [m.loser_id]);
    await db.query(`update contact_source_link set contact_id = previous_contact_id, previous_contact_id = null
                    where previous_contact_id = $1 and contact_id = $2`, [m.loser_id, m.winner_id]);
    await db.query(`update interaction i set contact_id = l.contact_id from contact_source_link l
                    where l.source_name = i.source_name and l.source_row_id = i.source_row_id and i.contact_id <> l.contact_id`);
    await db.query("update contact_merge set undone_at = now() where merge_id = $1", [id]);
    await db.query("update identity_review set status = 'pending', decided_at = null where status = 'merged' and new_contact_id = $1 and candidate_contact_id = $2", [m.loser_id, m.winner_id]);
    await db.query("commit");
  } catch (e) { await db.query("rollback"); throw e; } finally { db.release(); }
  revalidatePath("/", "layout");
  redirect(`/contacts/${loser}`);
}

export async function saveSegment(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const description = String(formData.get("description") ?? "").trim().slice(0, 500);
  const activation = String(formData.get("activation_row") ?? "").trim().slice(0, 200);
  const criteria = sanitizeCriteria(JSON.parse(String(formData.get("criteria") ?? "{}")));
  if (!name) throw new Error("The segment needs a name");
  const { rows } = await pool.query(
    "insert into segment (name, description, activation_row, criteria) values ($1, $2, $3, $4) returning segment_id",
    [name, description || null, activation || null, JSON.stringify(criteria)],
  );
  revalidatePath("/segments");
  redirect(`/segments/${rows[0].segment_id}`);
}

export async function deleteSegment(formData: FormData) {
  await pool.query("delete from segment where segment_id = $1", [Number(formData.get("segment_id"))]);
  revalidatePath("/segments");
  redirect("/segments");
}
