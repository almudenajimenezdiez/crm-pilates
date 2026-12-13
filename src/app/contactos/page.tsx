import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { q } from "@/lib/db";
import { fmtDate, fmtEur, fullName } from "@/lib/format";
import { Badge, Card, H1, Lifecycle, Loading, td, th } from "../ui";

const PAGE = 25;

export default function ContactsPage(props: PageProps<"/contactos">) {
  return (
    <>
      <H1 sub="Una fila por persona (los contactos fusionados no aparecen: viven apuntando a su superviviente). El ciclo de vida y los totales se calculan a partir de las interacciones.">
        Contactos
      </H1>
      <Suspense fallback={<Loading />}><ContactList searchParams={props.searchParams} /></Suspense>
    </>
  );
}

interface Row {
  contact_id: number; first_name: string | null; last_name: string | null; email_norm: string | null; phone_norm: string | null;
  city: string | null; lifecycle: string; consent_email: boolean; consent_whatsapp: boolean; reachable_email: boolean; reachable_whatsapp: boolean;
  last_interaction: string | null; total_spend: string; classes_total: number; sources: string; total: number;
}

async function ContactList({ searchParams }: { searchParams: PageProps<"/contactos">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const text = typeof sp.q === "string" ? sp.q.trim() : "";
  const stage = typeof sp.etapa === "string" ? sp.etapa : "";
  const page = Math.max(1, Number(sp.p) || 1);
  const rows = await q<Row>(
    `select p.contact_id, p.first_name, p.last_name, p.email_norm, p.phone_norm, p.city, p.lifecycle,
            p.consent_email, p.consent_whatsapp, p.reachable_email, p.reachable_whatsapp,
            p.last_interaction, p.total_spend, p.classes_total,
            (select string_agg(distinct l.source_name, ' · ') from contact_source_link l
               join contact c on c.contact_id = l.contact_id
              where l.contact_id = p.contact_id) as sources,
            count(*) over ()::int as total
     from contact_profile p
     where ($1 = '' or concat_ws(' ', p.first_name, p.last_name, p.email_norm, p.phone_norm, p.contact_id::text) ilike '%' || $1 || '%'
            or translate(lower(concat_ws(' ', p.first_name, p.last_name)), 'áéíóúüñ', 'aeiouun') ilike '%' || translate(lower($1), 'áéíóúüñ', 'aeiouun') || '%')
       and ($2 = '' or p.lifecycle = $2)
     order by p.last_interaction desc nulls last, p.contact_id
     limit ${PAGE} offset $3`,
    [text, stage, (page - 1) * PAGE],
  );
  const total = rows[0]?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const link = (p: number) => `/contactos?${new URLSearchParams({ ...(text && { q: text }), ...(stage && { etapa: stage }), p: String(p) })}`;

  return (
    <Card>
      <form className="mb-4 flex flex-wrap items-end gap-3" action="/contactos">
        <label className="text-sm">Buscar<br />
          <input name="q" defaultValue={text} placeholder="nombre, email, móvil o ID" className="mt-1 w-72 rounded border border-stone-300 px-2 py-1" />
        </label>
        <label className="text-sm">Ciclo de vida<br />
          <select name="etapa" defaultValue={stage} className="mt-1 rounded border border-stone-300 px-2 py-1">
            <option value="">todas</option>
            {["prospecto", "nueva", "recurrente", "inactiva"].map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <button className="rounded bg-stone-900 px-3 py-1.5 text-sm text-white">Filtrar</button>
        <span className="ml-auto text-sm text-stone-600">{total} contactos</span>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr>
            <th className={th}>ID</th><th className={th}>Persona</th><th className={th}>Ciclo</th><th className={th}>Consentimiento</th>
            <th className={th}>Fuentes</th><th className={`${th} text-right`}>Clases</th><th className={`${th} text-right`}>Gasto</th><th className={th}>Última actividad</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.contact_id} className="hover:bg-stone-50">
                <td className={`${td} tabular-nums text-stone-500`}>#{r.contact_id}</td>
                <td className={td}>
                  <Link href={`/contactos/${r.contact_id}`} className="font-medium underline-offset-2 hover:underline">{fullName(r)}</Link>
                  <div className="text-xs text-stone-500">{[r.email_norm, r.phone_norm, r.city].filter(Boolean).join(" · ")}</div>
                </td>
                <td className={td}><Lifecycle stage={r.lifecycle} /></td>
                <td className={`${td} space-x-1`}>
                  <Badge ok={r.reachable_email} title={r.consent_email ? "Consentimiento de email" : "Sin consentimiento de email"}>email</Badge>
                  <Badge ok={r.reachable_whatsapp} title={r.consent_whatsapp ? "Consentimiento de WhatsApp" : "Sin consentimiento de WhatsApp"}>WhatsApp</Badge>
                </td>
                <td className={`${td} text-xs`}>{r.sources}</td>
                <td className={`${td} text-right tabular-nums`}>{r.classes_total}</td>
                <td className={`${td} text-right tabular-nums`}>{fmtEur(r.total_spend)}</td>
                <td className={td}>{fmtDate(r.last_interaction)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex items-center gap-3 text-sm">
        {page > 1 && <Link className="underline" href={link(page - 1)}>← Anterior</Link>}
        <span className="text-stone-600">Página {page} de {pages}</span>
        {page < pages && <Link className="underline" href={link(page + 1)}>Siguiente →</Link>}
      </div>
    </Card>
  );
}
