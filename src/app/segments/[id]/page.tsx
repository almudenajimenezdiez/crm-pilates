import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { q } from "@/lib/db";
import { runSegment } from "@/lib/segment-query";
import { describeCriteria, sanitizeCriteria } from "@/lib/segments";
import { fmtDate, fmtDateTime, fmtEur, fullName } from "@/lib/format";
import { deleteSegment } from "../../actions";
import { Card, Lifecycle, Loading, td, th } from "../../ui";

export default function SegmentPage(props: PageProps<"/segments/[id]">) {
  return <Suspense fallback={<Loading />}><Segment params={props.params} /></Suspense>;
}

async function Segment({ params }: { params: PageProps<"/segments/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const [seg] = await q<{ segment_id: number; name: string; description: string | null; activation_row: string | null; criteria: unknown; created_at: string }>(
    "select * from segment where segment_id = $1", [Number(id) || 0]);
  if (!seg) notFound();
  const criteria = sanitizeCriteria(seg.criteria);
  const { rows, control, target, excluded } = await runSegment(criteria);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-semibold">{seg.name}</h1>
        <Link href="/segments" className="ml-auto text-sm underline">← Segments</Link>
      </div>
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card title="Saved definition (the rule, not the list)" className="md:col-span-2">
          {seg.activation_row && <p className="mb-2 text-sm"><b>Activation menu row:</b> {seg.activation_row}</p>}
          {seg.description && <p className="mb-2 text-sm text-stone-700">{seg.description}</p>}
          <ul className="list-disc pl-5 text-sm">{describeCriteria(criteria).map((d) => <li key={d}>{d}</li>)}</ul>
          <pre className="mt-3 overflow-x-auto rounded bg-stone-900 p-2 text-xs text-stone-100">{JSON.stringify(criteria)}</pre>
          <p className="mt-2 text-xs text-stone-500">Saved on {fmtDateTime(seg.created_at)}. Recomputed just now.</p>
        </Card>
        <Card title="Today's count">
          <div className="text-4xl font-semibold tabular-nums">{rows.length}</div>
          <ul className="mt-2 space-y-1 text-sm text-stone-600">
            {criteria.control_pct ? <li><b>{target.length}</b> receive the action · <b>{control.length}</b> control group ({criteria.control_pct}%)</li> : null}
            <li>{excluded} match the rule but have no consent on this channel: kept out.</li>
          </ul>
          <a href={`/api/segments/${seg.segment_id}/export`} className="mt-4 inline-block rounded bg-stone-900 px-3 py-1.5 text-sm text-white">Download CSV ({target.length} rows)</a>
          <p className="mt-2 text-xs text-stone-500">The CSV only carries contact_id, first name and {criteria.channel === "email" ? "email" : "mobile"}. The control group is not exported.</p>
          <form action={deleteSegment} className="mt-4"><input type="hidden" name="segment_id" value={seg.segment_id} /><button className="text-xs text-stone-500 underline">Delete segment</button></form>
        </Card>
      </div>
      <Card title={`People (${rows.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className={th}>ID</th><th className={th}>Person</th><th className={th}>Lifecycle</th><th className={`${th} text-right`}>Recency</th><th className={`${th} text-right`}>Spend</th><th className={th}>Pack expires</th><th className={th}>Group</th></tr></thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.contact_id}>
                  <td className={`${td} text-stone-500 tabular-nums`}>#{m.contact_id}</td>
                  <td className={td}><Link className="underline" href={`/contacts/${m.contact_id}`}>{fullName(m)}</Link></td>
                  <td className={td}><Lifecycle stage={m.lifecycle} /></td>
                  <td className={`${td} text-right tabular-nums`}>{m.recency_days ?? "—"} d</td>
                  <td className={`${td} text-right tabular-nums`}>{fmtEur(m.total_spend)}</td>
                  <td className={td}>{fmtDate(m.pack_expires_on)}</td>
                  <td className={td}>{control.includes(m) ? <span className="text-stone-500">control</span> : "action"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
