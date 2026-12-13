import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { q } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtEur, fullName, WEEKDAYS } from "@/lib/format";
import { SOURCE_LABEL } from "@/lib/segments";
import { undoMerge } from "../../actions";
import { ReviewButtons } from "../../components/ReviewButtons";
import { Badge, Card, Lifecycle, Loading, td, th } from "../../ui";

export default function ContactPage(props: PageProps<"/contacts/[id]">) {
  return <Suspense fallback={<Loading />}><Contact params={props.params} searchParams={props.searchParams} /></Suspense>;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function Contact({ params, searchParams }: { params: PageProps<"/contacts/[id]">["params"]; searchParams: PageProps<"/contacts/[id]">["searchParams"] }) {
  await connection();
  const { id: raw } = await params;
  const sp = await searchParams;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const [c] = await q<any>("select *, (consent_email_date < current_date - interval '3 years') as old_consent from contact where contact_id = $1", [id]);
  if (!c) notFound();
  if (c.merged_into) redirect(`/contacts/${c.merged_into}?from=${id}`); // a dead ID still resolves

  const [p] = await q<any>("select * from contact_profile where contact_id = $1", [id]);
  const timeline = await q<any>("select * from interaction where contact_id = $1 order by occurred_at desc", [id]);
  const sources = await q<any>(`
    select l.*, coalesce(r.booking_id, t.ticket_id, pr.lead_id) as source_key,
           coalesce(r.client_name, pr.full_name) as raw_name, coalesce(r.email, t.customer_email) as raw_email,
           coalesce(r.phone, pr.mobile) as raw_phone, coalesce(r.city, pr.city) as raw_city,
           coalesce(r.session_at, t.sold_at, pr.requested_on) as raw_date
    from contact_source_link l
    left join src_bookings r on l.source_name = 'bookings' and r.raw_id = l.source_row_id
    left join src_pos t      on l.source_name = 'pos'      and t.raw_id = l.source_row_id
    left join src_trial pr   on l.source_name = 'trial'   and pr.raw_id = l.source_row_id
    where l.contact_id = $1 order by l.source_name, l.source_row_id`, [id]);
  const merges = await q<any>("select * from contact_merge where (winner_id = $1 or loser_id = $1) order by merged_at desc", [id]);
  const reviews = await q<any>("select * from identity_review where (new_contact_id = $1 or candidate_contact_id = $1) and status = 'pending'", [id]);
  const bySource = sources.reduce((m: Record<string, number>, s: any) => ({ ...m, [s.source_name]: (m[s.source_name] ?? 0) + 1 }), {});

  return (
    <>
      {sp.from && <p className="mb-4 rounded border border-amber-200 bg-amber-50 p-2 text-sm">Contact #{String(sp.from)} was merged into this one. Its ID still works and brings you here.</p>}
      <div className="mb-6 flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-semibold">{fullName(c)}</h1>
        <span className="text-stone-500 tabular-nums">contact_id #{c.contact_id}</span>
        <Lifecycle stage={p.lifecycle} />
        <Link href="/contacts" className="ml-auto text-sm underline">← Contacts</Link>
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card title="Golden record">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-stone-500">Email</dt><dd>{c.email_norm ?? "—"}</dd>
            <dt className="text-stone-500">Mobile</dt><dd>{c.phone_norm ?? "—"}</dd>
            <dt className="text-stone-500">City</dt><dd>{c.city ?? "—"}</dd>
            <dt className="text-stone-500">Acquired via</dt><dd>{SOURCE_LABEL[p.acquisition_source] ?? p.acquisition_source}</dd>
            <dt className="text-stone-500">Sources</dt><dd>{Object.entries(bySource).map(([k, v]) => `${k} (${v})`).join(" · ")}</dd>
          </dl>
        </Card>
        <Card title="Consent">
          <div className="space-y-2 text-sm">
            <div><Badge ok={p.reachable_email}>email</Badge>{" "}
              {c.consent_email ? <>yes · {fmtDate(c.consent_email_date)} · <span className="text-stone-500">{c.consent_email_source}</span></> : "not on record"}
              {c.consent_email && c.old_consent && <div className="text-xs text-amber-700">Consent older than 3 years: candidate for re-permission</div>}
            </div>
            <div><Badge ok={p.reachable_whatsapp}>WhatsApp</Badge>{" "}
              {c.consent_whatsapp ? <>yes · {fmtDate(c.consent_whatsapp_date)} · <span className="text-stone-500">{c.consent_whatsapp_source}</span></> : "not on record"}
            </div>
            <p className="text-xs text-stone-500">Without consent on a channel, this contact enters no audience on that channel.</p>
          </div>
        </Card>
        <Card title="Derived attributes">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-stone-500">Recency</dt><dd>{p.recency_days != null ? `${p.recency_days} days` : "—"}</dd>
            <dt className="text-stone-500">Classes</dt><dd>{p.classes_total} total · {p.classes_90d} in 90 days · {p.no_shows} no-show</dd>
            <dt className="text-stone-500">Purchases</dt><dd>{p.purchases} · {fmtEur(p.total_spend)} · decile {p.value_decile}</dd>
            <dt className="text-stone-500">Prefers</dt><dd>{p.preferred_class_type ?? "—"}{p.preferred_weekday ? ` · ${WEEKDAYS[p.preferred_weekday]} ${p.preferred_hour}:00` : ""}</dd>
            <dt className="text-stone-500">Last pack</dt><dd>{p.last_pack_product ? `${p.last_pack_product} · ${fmtDate(p.last_pack_at)}` : "—"}</dd>
            <dt className="text-stone-500">Expires</dt><dd>{fmtDate(p.pack_expires_on)}</dd>
          </dl>
        </Card>
      </div>

      {reviews.length > 0 && (
        <Card title="Pending review" className="mb-6 border-amber-300">
          {reviews.map((r: any) => (
            <div key={r.review_id} className="flex flex-wrap items-center gap-3 text-sm">
              <span>{r.reason}. Possibly the same person: <Link className="underline" href={`/contacts/${r.new_contact_id === id ? r.candidate_contact_id : r.new_contact_id}`}>#{r.new_contact_id === id ? r.candidate_contact_id : r.new_contact_id}</Link></span>
              <ReviewButtons reviewId={r.review_id} />
            </div>
          ))}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card title={`Timeline (${timeline.length} interactions, all three sources on one line)`}>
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
            {timeline.length === 0 && <li className="text-stone-500">No interactions with a valid date.</li>}
          </ol>
        </Card>

        <Card title="Source rows resolved into this contact (exactly as they arrived)">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr><th className={th}>Source</th><th className={th}>Row</th><th className={th}>Name</th><th className={th}>Email</th><th className={th}>Mobile</th><th className={th}>Pass · method</th></tr></thead>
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
                      {s.flagged && <div className="text-amber-700">flagged</div>}
                      {s.previous_contact_id && <div className="text-stone-500">previously #{s.previous_contact_id}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {merges.length > 0 && (
        <Card title="Merges" className="mt-6">
          <ul className="space-y-2 text-sm">
            {merges.map((m: any) => (
              <li key={m.merge_id} className="flex flex-wrap items-center gap-3">
                <span>#{m.loser_id} → #{m.winner_id} · {m.rule} · {fmtDateTime(m.merged_at)} · <span className="text-stone-500">{m.detail}</span></span>
                {m.undone_at ? <span className="text-stone-500">undone on {fmtDateTime(m.undone_at)}</span> : (
                  <form action={undoMerge}><input type="hidden" name="merge_id" value={m.merge_id} /><button className="rounded border border-stone-300 px-2 py-0.5 text-xs hover:bg-stone-100">Undo merge</button></form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

const LABEL: Record<string, string> = { class: "Class", no_show: "No-show", cancellation: "Cancelled", purchase: "Purchase", trial_request: "Requested a trial class" };

