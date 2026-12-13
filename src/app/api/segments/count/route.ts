// Recuento en vivo mientras se cambian los criterios (antes de exportar nada).
import { runSegment } from "@/lib/segment-query";
import { sanitizeCriteria } from "@/lib/segments";

export async function POST(req: Request) {
  const criteria = sanitizeCriteria(await req.json().catch(() => ({})));
  const { rows, control, target, excluded } = await runSegment(criteria);
  return Response.json({ count: rows.length, target: target.length, control: control.length, excluded });
}
