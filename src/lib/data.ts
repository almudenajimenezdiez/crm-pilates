import "server-only";
import { q } from "./db";

export interface RunCounts {
  ejecucion: Record<string, number>;
  totales: { contactos_activos: number; contactos_fusionados: number; filas_enlazadas: number; en_revision: number; enlaces_por_pasada: Record<string, number> };
  nulos_por_campo: Record<string, number>;
}

/** Recuentos por pasada, leídos de los enlaces reales (no de un texto fijo). */
export async function passCounts() {
  const rows = await q<{ match_pass: number; n: number; flagged: number }>(
    `select match_pass, count(*)::int n, count(*) filter (where flagged)::int flagged
     from contact_source_link group by 1 order by 1`);
  const total = await q<{ n: number }>(
    `select ((select count(*) from src_reservas) + (select count(*) from src_tpv) + (select count(*) from src_prueba))::int n`);
  const by = Object.fromEntries(rows.map((r) => [r.match_pass, r]));
  const linked = rows.reduce((s, r) => s + r.n, 0);
  return { by, total: total[0].n, linked, unresolved: total[0].n - linked };
}

export async function lastRun() {
  const r = await q<{ started_at: string; counts: RunCounts }>("select started_at, counts from resolution_run order by run_id desc limit 1");
  return r[0] ?? null;
}
