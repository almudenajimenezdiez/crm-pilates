import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { q } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtEur, fullName, WEEKDAYS } from "@/lib/format";
import { undoMerge } from "../../actions";
import { ReviewButtons } from "../../components/ReviewButtons";
import { Badge, Card, Lifecycle, Loading, td, th } from "../../ui";

export default function ContactPage(props: PageProps<"/contactos/[id]">) {
  return <Suspense fallback={<Loading />}><Contact params={props.params} searchParams={props.searchParams} /></Suspense>;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function Contact({ params, searchParams }: { params: PageProps<"/contactos/[id]">["params"]; searchParams: PageProps<"/contactos/[id]">["searchParams"] }) {
  await connection();
  const { id: raw } = await params;
  const sp = await searchParams;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const [c] = await q<any>("select *, (consent_email_date < current_date - interval '3 years') as old_consent from contact where contact_id = $1", [id]);
  if (!c) notFound();
  if (c.merged_into) redirect(`/contactos/${c.merged_into}?desde=${id}`); // un ID muerto sigue resolviendo

  const [p] = await q<any>("select * from contact_profile where contact_id = $1", [id]);
  const timeline = await q<any>("select * from interaction where contact_id = $1 order by occurred_at desc", [id]);
  const sources = await q<any>(`
    select l.*, coalesce(r.booking_id, t.ticket_id, pr.lead_id) as source_key,
           coalesce(r.client_name, pr.full_name) as raw_name, coalesce(r.email, t.customer_email) as raw_email,
           coalesce(r.phone, pr.mobile) as raw_phone, coalesce(r.city, pr.city) as raw_city,
           coalesce(r.session_at, t.sold_at, pr.requested_on) as raw_date
    from contact_source_link l
    left join src_reservas r on l.source_name = 'reservas' and r.raw_id = l.source_row_id
    left join src_tpv t      on l.source_name = 'tpv'      and t.raw_id = l.source_row_id
    left join src_prueba pr  on l.source_name = 'prueba'   and pr.raw_id = l.source_row_id
    where l.contact_id = $1 order by l.source_name, l.source_row_id`, [id]);
  const merges = await q<any>("select * from contact_merge where (winner_id = $1 or loser_id = $1) order by merged_at desc", [id]);
  const reviews = await q<any>("select * from identity_review where (new_contact_id = $1 or candidate_contact_id = $1) and status = 'pendiente'", [id]);
  const bySource = sources.reduce((m: Record<string, number>, s: any) => ({ ...m, [s.source_name]: (m[s.source_name] ?? 0) + 1 }), {});

  return (
    <>
      {sp.desde && <p className="mb-4 rounded border border-amber-200 bg-amber-50 p-2 text-sm">El contacto #{String(sp.desde)} se fusionó en este. Su ID sigue funcionando y trae aquí.</p>}
      <div className="mb-6 flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-semibold">{fullName(c)}</h1>
        <span className="text-stone-500 tabular-nums">contact_id #{c.contact_id}</span>
        <Lifecycle stage={p.lifecycle} />
        <Link href="/contactos" className="ml-auto text-sm underline">← Contactos</Link>
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card title="Ficha (registro de oro)">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-stone-500">Email</dt><dd>{c.email_norm ?? "—"}</dd>
            <dt className="text-stone-500">Móvil</dt><dd>{c.phone_norm ?? "—"}</dd>
            <dt className="text-stone-500">Ciudad</dt><dd>{c.city ?? "—"}</dd>
            <dt className="text-stone-500">Captada por</dt><dd>{c.acquisition_source}</dd>
            <dt className="text-stone-500">Fuentes</dt><dd>{Object.entries(bySource).map(([k, v]) => `${k} (${v})`).join(" · ")}</dd>
          </dl>
        </Card>
        <Card title="Consentimiento">
          <div className="space-y-2 text-sm">
            <div><Badge ok={p.reachable_email}>email</Badge>{" "}
              {c.consent_email ? <>sí · {fmtDate(c.consent_email_date)} · <span className="text-stone-500">{c.consent_email_source}</span></> : "no consta"}
              {c.consent_email && c.old_consent && <div className="text-xs text-amber-700">Consentimiento de hace más de 3 años: candidata a re-permiso</div>}
            </div>
            <div><Badge ok={p.reachable_whatsapp}>WhatsApp</Badge>{" "}
              {c.consent_whatsapp ? <>sí · {fmtDate(c.consent_whatsapp_date)} · <span className="text-stone-500">{c.consent_whatsapp_source}</span></> : "no consta"}
            </div>
            <p className="text-xs text-stone-500">Sin consentimiento en un canal, este contacto no entra en ninguna audiencia de ese canal.</p>
          </div>
        </Card>
        <Card title="Atributos calculados">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-stone-500">Recencia</dt><dd>{p.recency_days != null ? `${p.recency_days} días` : "—"}</dd>
            <dt className="text-stone-500">Clases</dt><dd>{p.classes_total} en total · {p.classes_90d} en 90 días · {p.no_shows} no-show</dd>
            <dt className="text-stone-500">Compras</dt><dd>{p.purchases} · {fmtEur(p.total_spend)} · decil {p.value_decile}</dd>
            <dt className="text-stone-500">Prefiere</dt><dd>{p.preferred_class_type ?? "—"}{p.preferred_weekday ? ` · ${WEEKDAYS[p.preferred_weekday]} ${p.preferred_hour}:00` : ""}</dd>
            <dt className="text-stone-500">Último bono</dt><dd>{p.last_bono_product ? `${p.last_bono_product} · ${fmtDate(p.last_bono_at)}` : "—"}</dd>
            <dt className="text-stone-500">Caduca</dt><dd>{fmtDate(p.bono_expires_on)}</dd>
          </dl>
        </Card>
      </div>

      {reviews.length > 0 && (
        <Card title="Pendiente de revisión" className="mb-6 border-amber-300">
          {reviews.map((r: any) => (
            <div key={r.review_id} className="flex flex-wrap items-center gap-3 text-sm">
              <span>{r.reason}. Posible misma persona: <Link className="underline" href={`/contactos/${r.new_contact_id === id ? r.candidate_contact_id : r.new_contact_id}`}>#{r.new_contact_id === id ? r.candidate_contact_id : r.new_contact_id}</Link></span>
              <ReviewButtons reviewId={r.review_id} />
            </div>
          ))}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card title={`Historial (${timeline.length} interacciones, las tres fuentes en una línea)`}>
          <ol className="space-y-2 text-sm">
            {timeline.map((i: any) => (
              <li key={i.interaction_id} className="flex gap-3 border-b border-stone-100 pb-2">
                <span className="w-36 shrink-0 tabular-nums text-stone-500">{fmtDateTime(i.occurred_at)}</span>
                <span>
                  <b>{LABEL[i.type] ?? i.type}</b>
                  {i.class_type && ` · ${i.class_type}`}{i.product && ` · ${i.product}`}{i.amount_eur != null && ` · ${fmtEur(i.amount_eur)}`}
                  <span className="ml-2 rounded bg-stone-100 px-1 text-xs text-stone-500">{i.source_name}</span>
                </span>
              </li>
            ))}
            {timeline.length === 0 && <li className="text-stone-500">Sin interacciones con fecha válida.</li>}
          </ol>
        </Card>

        <Card title="Filas de origen resueltas en este contacto (tal y como llegaron)">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr><th className={th}>Fuente</th><th className={th}>Fila</th><th className={th}>Nombre</th><th className={th}>Email</th><th className={th}>Móvil</th><th className={th}>Pasada · método</th></tr></thead>
              <tbody>
                {sources.map((s: any) => (
                  <tr key={s.link_id} className={s.flagged ? "bg-amber-50" : ""}>
                    <td className={td}>{s.source_name}</td>
                    <td className={`${td} tabular-nums`}>{s.source_key}<div className="text-stone-400">{s.raw_date}</div></td>
                    <td className={`${td} whitespace-pre`}>{s.raw_name ?? "—"}</td>
                    <td className={`${td} whitespace-pre`}>{s.raw_email ?? "—"}</td>
                    <td className={td}>{s.raw_phone || "—"}</td>
                    <td className={td}>
                      <b>{s.match_pass}</b> · {s.match_method} <span className="text-stone-400">({Number(s.match_score).toFixed(2)})</span>
                      {s.flagged && <div className="text-amber-700">marcada</div>}
                      {s.previous_contact_id && <div className="text-stone-500">antes en #{s.previous_contact_id}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {merges.length > 0 && (
        <Card title="Fusiones" className="mt-6">
          <ul className="space-y-2 text-sm">
            {merges.map((m: any) => (
              <li key={m.merge_id} className="flex flex-wrap items-center gap-3">
                <span>#{m.loser_id} → #{m.winner_id} · {m.rule} · {fmtDateTime(m.merged_at)} · <span className="text-stone-500">{m.detail}</span></span>
                {m.undone_at ? <span className="text-stone-500">deshecha el {fmtDateTime(m.undone_at)}</span> : (
                  <form action={undoMerge}><input type="hidden" name="merge_id" value={m.merge_id} /><button className="rounded border border-stone-300 px-2 py-0.5 text-xs hover:bg-stone-100">Deshacer fusión</button></form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

const LABEL: Record<string, string> = { clase: "Clase", no_show: "No vino", cancelacion: "Canceló", compra: "Compra", solicitud_prueba: "Pidió clase de prueba" };

