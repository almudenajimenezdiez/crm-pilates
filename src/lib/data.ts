import "server-only";
import { q } from "./db";

export interface RunCounts {
  run: Record<string, number>;
  totals: { active_contacts: number; merged_contacts: number; linked_rows: number; pending_review: number; links_by_pass: Record<string, number> };
  nulls_by_field: Record<string, number>;
}

/** Counts per pass, read from the real links (not from fixed text). */
export async function passCounts() {
  const rows = await q<{ match_pass: number; n: number; flagged: number }>(
    `select match_pass, count(*)::int n, count(*) filter (where flagged)::int flagged
     from contact_source_link group by 1 order by 1`);
  const total = await q<{ n: number }>(
    `select ((select count(*) from src_bookings) + (select count(*) from src_pos) + (select count(*) from src_trial))::int n`);
  const by = Object.fromEntries(rows.map((r) => [r.match_pass, r]));
  const linked = rows.reduce((s, r) => s + r.n, 0);
  return { by, total: total[0].n, linked, unresolved: total[0].n - linked };
}

export async function lastRun() {
  const r = await q<{ started_at: string; counts: RunCounts }>("select started_at, counts from resolution_run order by run_id desc limit 1");
  return r[0] ?? null;
}
