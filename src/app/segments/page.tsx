import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { q } from "@/lib/db";
import { runSegment } from "@/lib/segment-query";
import { describeCriteria, sanitizeCriteria } from "@/lib/segments";
import { Card, H1, Loading, td, th } from "../ui";
import { Builder } from "./Builder";

export default function SegmentsPage() {
  return (
    <>
      <H1 sub="A segment is a rule that returns a live list, not a frozen file. Change a criterion and the count changes immediately; save the definition and reopening it recomputes it on today's data.">
        Segments
      </H1>
      <Card title="Saved segments" className="mb-6">
        <Suspense fallback={<Loading />}><Saved /></Suspense>
      </Card>
      <Card title="New segment"><Builder /></Card>
    </>
  );
}

async function Saved() {
  await connection();
  const segs = await q<{ segment_id: number; name: string; activation_row: string | null; criteria: unknown; updated_at: string }>("select * from segment order by segment_id");
  const counts = await Promise.all(segs.map((s) => runSegment(sanitizeCriteria(s.criteria))));
  if (!segs.length) return <p className="text-sm text-stone-500">No saved segments yet.</p>;
  return (
    <table className="w-full text-sm">
      <thead><tr><th className={th}>Segment</th><th className={th}>Activation row</th><th className={th}>Rule</th><th className={`${th} text-right`}>People today</th></tr></thead>
      <tbody>
        {segs.map((s, i) => (
          <tr key={s.segment_id}>
            <td className={td}><Link className="font-medium underline" href={`/segments/${s.segment_id}`}>{s.name}</Link></td>
            <td className={td}>{s.activation_row ?? "—"}</td>
            <td className={`${td} text-xs text-stone-600`}>{describeCriteria(sanitizeCriteria(s.criteria)).join(" · ")}</td>
            <td className={`${td} text-right text-lg font-semibold tabular-nums`}>{counts[i].rows.length}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
