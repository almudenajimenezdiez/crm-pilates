// Exports the segment to CSV with the MINIMUM a campaign needs:
// CRM ID (to measure results), first name (to greet) and the channel
// address. No spend, history, city or other channel.
// The control group is NOT exported (it must not receive the action).
import { stringify } from "csv-stringify/sync";
import { q } from "@/lib/db";
import { runSegment } from "@/lib/segment-query";
import { sanitizeCriteria } from "@/lib/segments";

export async function GET(_req: Request, ctx: RouteContext<"/api/segments/[id]/export">) {
  const { id } = await ctx.params;
  const [seg] = await q<{ name: string; criteria: unknown }>("select name, criteria from segment where segment_id = $1", [Number(id)]);
  if (!seg) return new Response("Segment not found", { status: 404 });
  const criteria = sanitizeCriteria(seg.criteria);
  const { target } = await runSegment(criteria);
  const rows = target.map((m) => ({
    contact_id: m.contact_id,
    first_name: m.first_name ?? "",
    [criteria.channel === "email" ? "email" : "mobile"]: criteria.channel === "email" ? m.email_norm : m.phone_norm,
  }));
  const csv = stringify(rows, { header: true, columns: ["contact_id", "first_name", criteria.channel === "email" ? "email" : "mobile"] });
  const file = `segment-${id}-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${file}"` } });
}
