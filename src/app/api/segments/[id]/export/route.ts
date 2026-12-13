// Exporta el segmento a CSV con lo MÍNIMO que necesita la campaña:
// ID del CRM (para medir resultados), nombre de pila (para saludar) y la
// dirección del canal. Nada de gasto, historial, ciudad ni el otro canal.
// El grupo de control NO se exporta (no debe recibir la acción).
import { stringify } from "csv-stringify/sync";
import { q } from "@/lib/db";
import { runSegment } from "@/lib/segment-query";
import { sanitizeCriteria } from "@/lib/segments";

export async function GET(_req: Request, ctx: RouteContext<"/api/segments/[id]/export">) {
  const { id } = await ctx.params;
  const [seg] = await q<{ name: string; criteria: unknown }>("select name, criteria from segment where segment_id = $1", [Number(id)]);
  if (!seg) return new Response("Segmento no encontrado", { status: 404 });
  const criteria = sanitizeCriteria(seg.criteria);
  const { target } = await runSegment(criteria);
  const rows = target.map((m) => ({
    contact_id: m.contact_id,
    nombre: m.first_name ?? "",
    [criteria.channel === "email" ? "email" : "movil"]: criteria.channel === "email" ? m.email_norm : m.phone_norm,
  }));
  const csv = stringify(rows, { header: true, columns: ["contact_id", "nombre", criteria.channel === "email" ? "email" : "movil"] });
  const file = `segmento-${id}-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${file}"` } });
}
