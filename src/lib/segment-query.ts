import "server-only";
import { q } from "./db";
import { Criteria, isControl } from "./segments";

export interface Member { contact_id: number; first_name: string | null; last_name: string | null; email_norm: string | null; phone_norm: string | null; lifecycle: string; recency_days: number | null; total_spend: string; bono_expires_on: string | null }

/** Ejecuta la regla. El filtro de consentimiento vive dentro de segment_members() en SQL. */
export async function runSegment(c: Criteria) {
  const rows = await q<Member>(
    `select contact_id, first_name, last_name, email_norm, phone_norm, lifecycle, recency_days, total_spend, bono_expires_on
     from segment_members($1::jsonb) order by contact_id`, [JSON.stringify(c)]);
  const control = rows.filter((r) => isControl(r.contact_id, c.control_pct));
  const target = rows.filter((r) => !isControl(r.contact_id, c.control_pct));
  const [{ n }] = await q<{ n: number }>("select segment_excluded_by_consent($1::jsonb) as n", [JSON.stringify(c)]);
  return { rows, control, target, excluded: n };
}
