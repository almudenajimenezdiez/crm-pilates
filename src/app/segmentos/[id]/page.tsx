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

export default function SegmentPage(props: PageProps<"/segmentos/[id]">) {
  return <Suspense fallback={<Loading />}><Segment params={props.params} /></Suspense>;
}

async function Segment({ params }: { params: PageProps<"/segmentos/[id]">["params"] }) {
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
        <Link href="/segmentos" className="ml-auto text-sm underline">← Segmentos</Link>
      </div>
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card title="Definición guardada (la regla, no la lista)" className="md:col-span-2">
          {seg.activation_row && <p className="mb-2 text-sm"><b>Fila del menú de activación:</b> {seg.activation_row}</p>}
          {seg.description && <p className="mb-2 text-sm text-stone-700">{seg.description}</p>}
          <ul className="list-disc pl-5 text-sm">{describeCriteria(criteria).map((d) => <li key={d}>{d}</li>)}</ul>
          <pre className="mt-3 overflow-x-auto rounded bg-stone-900 p-2 text-xs text-stone-100">{JSON.stringify(criteria)}</pre>
          <p className="mt-2 text-xs text-stone-500">Guardado el {fmtDateTime(seg.created_at)}. Recalculado ahora.</p>
        </Card>
        <Card title="Recuento de hoy">
          <div className="text-4xl font-semibold tabular-nums">{rows.length}</div>
          <ul className="mt-2 space-y-1 text-sm text-stone-600">
            {criteria.control_pct ? <li><b>{target.length}</b> reciben la acción · <b>{control.length}</b> grupo de control ({criteria.control_pct}%)</li> : null}
            <li>{excluded} cumplen la regla pero no tienen consentimiento en este canal: fuera.</li>
          </ul>
          <a href={`/api/segments/${seg.segment_id}/export`} className="mt-4 inline-block rounded bg-stone-900 px-3 py-1.5 text-sm text-white">Descargar CSV ({target.length} filas)</a>
          <p className="mt-2 text-xs text-stone-500">El CSV solo lleva contact_id, nombre de pila y {criteria.channel === "email" ? "email" : "móvil"}. El grupo de control no se exporta.</p>
          <form action={deleteSegment} className="mt-4"><input type="hidden" name="segment_id" value={seg.segment_id} /><button className="text-xs text-stone-500 underline">Borrar segmento</button></form>
        </Card>
      </div>
      <Card title={`Personas (${rows.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className={th}>ID</th><th className={th}>Persona</th><th className={th}>Ciclo</th><th className={`${th} text-right`}>Recencia</th><th className={`${th} text-right`}>Gasto</th><th className={th}>Bono caduca</th><th className={th}>Grupo</th></tr></thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.contact_id}>
                  <td className={`${td} text-stone-500 tabular-nums`}>#{m.contact_id}</td>
                  <td className={td}><Link className="underline" href={`/contactos/${m.contact_id}`}>{fullName(m)}</Link></td>
                  <td className={td}><Lifecycle stage={m.lifecycle} /></td>
                  <td className={`${td} text-right tabular-nums`}>{m.recency_days ?? "—"} d</td>
                  <td className={`${td} text-right tabular-nums`}>{fmtEur(m.total_spend)}</td>
                  <td className={td}>{fmtDate(m.bono_expires_on)}</td>
                  <td className={td}>{control.includes(m) ? <span className="text-stone-500">control</span> : "acción"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
