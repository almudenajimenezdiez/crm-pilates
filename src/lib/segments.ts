// A segment definition: stored as JSON in segment.criteria.
// Note: there is NO "include people without consent" criterion. Channel
// consent is always applied inside the SQL function segment_members().
export type Channel = "email" | "whatsapp";
export interface Criteria {
  channel: Channel;
  lifecycle?: string[];
  min_recency_days?: number;
  max_recency_days?: number;
  min_total_spend?: number;
  acquisition_source?: "bookings" | "pos" | "trial";
  never_bought?: boolean;
  pack_expires_within_days?: number;
  pack_expired_max_days?: number;
  top_decile?: boolean;
  preferred_class_type?: string;
  control_pct?: number; // % control group (does not receive the action)
}

export const LIFECYCLES = ["prospect", "new", "repeat", "lapsed"] as const;
export const CLASS_TYPES = ["reformer", "mat", "barre", "prenatal"] as const;

/** Cleans whatever comes from the browser: only known keys with the right type get through. */
export function sanitizeCriteria(input: unknown): Criteria {
  const x = (input ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (v === "" || v == null || Number.isNaN(Number(v)) ? undefined : Math.max(0, Math.floor(Number(v))));
  const c: Criteria = { channel: x.channel === "whatsapp" ? "whatsapp" : "email" };
  if (Array.isArray(x.lifecycle)) { const l = x.lifecycle.filter((s): s is string => (LIFECYCLES as readonly string[]).includes(String(s))); if (l.length) c.lifecycle = l; }
  for (const k of ["min_recency_days", "max_recency_days", "min_total_spend", "pack_expires_within_days", "pack_expired_max_days", "control_pct"] as const) {
    const v = num(x[k]); if (v !== undefined) c[k] = k === "control_pct" ? Math.min(v, 50) : v;
  }
  if (x.acquisition_source === "bookings" || x.acquisition_source === "pos" || x.acquisition_source === "trial") c.acquisition_source = x.acquisition_source;
  if (x.never_bought === true) c.never_bought = true;
  if (x.top_decile === true) c.top_decile = true;
  if (typeof x.preferred_class_type === "string" && (CLASS_TYPES as readonly string[]).includes(x.preferred_class_type)) c.preferred_class_type = x.preferred_class_type;
  return c;
}

/** Deterministic control group: the same contact always lands in the same group. */
export function isControl(contactId: number, pct: number | undefined) {
  if (!pct) return false;
  return (contactId * 7919) % 100 < pct;
}

export const SOURCE_LABEL: Record<string, string> = { bookings: "booking app", pos: "front-desk POS", trial: "trial class form" };

export function describeCriteria(c: Criteria): string[] {
  const out: string[] = [`Channel: ${c.channel === "email" ? "email (email consent only)" : "WhatsApp (WhatsApp consent only)"}`];
  if (c.lifecycle?.length) out.push(`Lifecycle: ${c.lifecycle.join(", ")}`);
  if (c.min_recency_days != null) out.push(`No activity for ≥ ${c.min_recency_days} days`);
  if (c.max_recency_days != null) out.push(`Some activity in the last ${c.max_recency_days} days`);
  if (c.min_total_spend != null) out.push(`Total spend ≥ €${c.min_total_spend}`);
  if (c.acquisition_source) out.push(`Acquired through: ${SOURCE_LABEL[c.acquisition_source]}`);
  if (c.never_bought) out.push("Never bought and never took a class");
  if (c.pack_expires_within_days != null) out.push(`Class pack expires in the next ${c.pack_expires_within_days} days`);
  if (c.pack_expired_max_days != null) out.push(`Class pack expired at most ${c.pack_expired_max_days} days ago`);
  if (c.top_decile) out.push("Top 10% by value");
  if (c.preferred_class_type) out.push(`Preferred class: ${c.preferred_class_type}`);
  if (c.control_pct) out.push(`Control group: ${c.control_pct}% (does not receive the action)`);
  return out;
}
