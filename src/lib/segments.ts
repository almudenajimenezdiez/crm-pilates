// Definición de un segmento: se guarda como JSON en segment.criteria.
// Ojo: NO existe un criterio de "incluir sin consentimiento". El consentimiento
// del canal se aplica siempre dentro de la función SQL segment_members().
export type Channel = "email" | "whatsapp";
export interface Criteria {
  channel: Channel;
  lifecycle?: string[];
  min_recency_days?: number;
  max_recency_days?: number;
  min_total_spend?: number;
  acquisition_source?: "reservas" | "tpv" | "prueba";
  never_bought?: boolean;
  bono_expires_within_days?: number;
  bono_expired_max_days?: number;
  top_decile?: boolean;
  preferred_class_type?: string;
  control_pct?: number; // % de grupo de control (no recibe la acción)
}

export const LIFECYCLES = ["prospecto", "nueva", "recurrente", "inactiva"] as const;
export const CLASS_TYPES = ["reformer", "mat", "barre", "prenatal"] as const;

/** Limpia lo que llega del navegador: solo pasan claves conocidas y con el tipo correcto. */
export function sanitizeCriteria(input: unknown): Criteria {
  const x = (input ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (v === "" || v == null || Number.isNaN(Number(v)) ? undefined : Math.max(0, Math.floor(Number(v))));
  const c: Criteria = { channel: x.channel === "whatsapp" ? "whatsapp" : "email" };
  if (Array.isArray(x.lifecycle)) { const l = x.lifecycle.filter((s): s is string => (LIFECYCLES as readonly string[]).includes(String(s))); if (l.length) c.lifecycle = l; }
  for (const k of ["min_recency_days", "max_recency_days", "min_total_spend", "bono_expires_within_days", "bono_expired_max_days", "control_pct"] as const) {
    const v = num(x[k]); if (v !== undefined) c[k] = k === "control_pct" ? Math.min(v, 50) : v;
  }
  if (x.acquisition_source === "reservas" || x.acquisition_source === "tpv" || x.acquisition_source === "prueba") c.acquisition_source = x.acquisition_source;
  if (x.never_bought === true) c.never_bought = true;
  if (x.top_decile === true) c.top_decile = true;
  if (typeof x.preferred_class_type === "string" && (CLASS_TYPES as readonly string[]).includes(x.preferred_class_type)) c.preferred_class_type = x.preferred_class_type;
  return c;
}

/** Grupo de control determinista: el mismo contacto cae siempre en el mismo grupo. */
export function isControl(contactId: number, pct: number | undefined) {
  if (!pct) return false;
  return (contactId * 7919) % 100 < pct;
}

export function describeCriteria(c: Criteria): string[] {
  const out: string[] = [`Canal: ${c.channel === "email" ? "email (solo con consentimiento de email)" : "WhatsApp (solo con consentimiento de WhatsApp)"}`];
  if (c.lifecycle?.length) out.push(`Ciclo de vida: ${c.lifecycle.join(", ")}`);
  if (c.min_recency_days != null) out.push(`Sin actividad desde hace ≥ ${c.min_recency_days} días`);
  if (c.max_recency_days != null) out.push(`Con actividad en los últimos ${c.max_recency_days} días`);
  if (c.min_total_spend != null) out.push(`Gasto total ≥ ${c.min_total_spend} €`);
  if (c.acquisition_source) out.push(`Captada por: ${c.acquisition_source}`);
  if (c.never_bought) out.push("Nunca ha comprado ni ido a clase");
  if (c.bono_expires_within_days != null) out.push(`Su bono caduca en los próximos ${c.bono_expires_within_days} días`);
  if (c.bono_expired_max_days != null) out.push(`Su bono caducó hace como mucho ${c.bono_expired_max_days} días`);
  if (c.top_decile) out.push("Top 10% por valor");
  if (c.preferred_class_type) out.push(`Clase preferida: ${c.preferred_class_type}`);
  if (c.control_pct) out.push(`Grupo de control: ${c.control_pct}% (no recibe la acción)`);
  return out;
}
