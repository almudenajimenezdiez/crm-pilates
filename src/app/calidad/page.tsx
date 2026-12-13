import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { q } from "@/lib/db";
import { lastRun } from "@/lib/data";
import { QUALITY } from "@/lib/quality";
import { fmtDateTime, pct } from "@/lib/format";
import { Card, H1, Loading, td, th } from "../ui";
import { IdentityRule } from "../components/IdentityRule";
import { ReviewButtons } from "../components/ReviewButtons";

export default function QualityPage() {
  return (
    <>
      <H1 sub="Seis cifras calculadas en directo contra la base de datos. Cada una con su denominador y con la consulta SQL que la produce.">Calidad de datos</H1>
      <Suspense fallback={<Loading />}><Numbers /></Suspense>
      <Card title="Resolución de identidad: filas por pasada" className="my-6">
        <Suspense fallback={<Loading />}><IdentityRule /></Suspense>
      </Card>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card title="Cola de revisión (pasada 4 y emails compartidos)"><Suspense fallback={<Loading />}><Reviews /></Suspense></Card>
        <Card title="Valores que la normalización no pudo usar"><Suspense fallback={<Loading />}><Nulls /></Suspense></Card>
      </div>
    </>
  );
}

async function Numbers() {
  await connection();
  const results = await Promise.all(QUALITY.map((m) => q<{ n: string; d: string }>(m.sql).then((r) => ({ n: Number(r[0].n), d: Number(r[0].d) }))));
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {QUALITY.map((m, i) => (
        <Card key={m.key}>
          <div className="text-sm font-medium text-stone-600">{m.title}</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tabular-nums">{results[i].n}</span>
            <span className="text-stone-500 tabular-nums">de {results[i].d}</span>
            <span className="ml-auto text-xl font-semibold tabular-nums">{pct(results[i].n, results[i].d)}</span>
          </div>
          <p className="mt-2 text-sm text-stone-700">{m.why}</p>
          <p className="mt-1 text-sm"><b>Qué hacer:</b> {m.action}</p>
          <details className="mt-2 text-xs"><summary className="cursor-pointer text-stone-500">SQL</summary><pre className="mt-1 overflow-x-auto rounded bg-stone-900 p-2 text-stone-100">{m.sql}</pre></details>
        </Card>
      ))}
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function Reviews() {
  await connection();
  const rows = await q<any>(`select r.*, n.first_name nf, n.last_name nl, c.first_name cf, c.last_name cl
    from identity_review r join contact n on n.contact_id = r.new_contact_id join contact c on c.contact_id = r.candidate_contact_id
    order by r.status = 'pendiente' desc, r.review_id`);
  const pending = rows.filter((r: any) => r.status === "pendiente").length;
  return (
    <>
      <p className="mb-3 text-sm text-stone-600">{pending} pendientes de {rows.length}. Estas parejas NO se fusionan solas: fusionar por nombre destruye datos (hay homónimas).</p>
      <table className="w-full text-sm">
        <thead><tr><th className={th}>Contacto nuevo</th><th className={th}>Posible misma persona</th><th className={th}>Motivo</th><th className={th}>Decisión</th></tr></thead>
        <tbody>
          {rows.map((r: any) => (
            <tr key={r.review_id}>
              <td className={td}><Link className="underline" href={`/contactos/${r.new_contact_id}`}>#{r.new_contact_id} {r.nf} {r.nl}</Link></td>
              <td className={td}><Link className="underline" href={`/contactos/${r.candidate_contact_id}`}>#{r.candidate_contact_id} {r.cf} {r.cl}</Link></td>
              <td className={`${td} text-xs text-stone-600`}>{r.reason}</td>
              <td className={td}>{r.status === "pendiente" ? <ReviewButtons reviewId={r.review_id} /> : <span className="text-stone-500">{r.status}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

async function Nulls() {
  await connection();
  const run = await lastRun();
  if (!run) return <p className="text-sm text-stone-500">Aún no se ha ejecutado la resolución.</p>;
  return (
    <>
      <p className="mb-2 text-xs text-stone-500">Última ejecución: {fmtDateTime(run.started_at)}. Un valor que no se entiende se queda en null: no se adivina.</p>
      <table className="w-full text-sm"><tbody>
        {Object.entries(run.counts.nulos_por_campo).map(([k, v]) => (
          <tr key={k}><td className={td}>{k}</td><td className={`${td} text-right tabular-nums`}>{v}</td></tr>
        ))}
        <tr><td className={td}>Interacciones descartadas por fecha imposible</td><td className={`${td} text-right tabular-nums`}>{run.counts.ejecucion.interacciones_sin_fecha_valida ?? 0}</td></tr>
      </tbody></table>
    </>
  );
}
