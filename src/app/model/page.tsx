import { Suspense } from "react";
import { Card, H1, Loading } from "../ui";
import { IdentityRule } from "../components/IdentityRule";

const TABLES = [
  { name: "src_bookings", kind: "Source (raw)", row: "One class booking, as it arrived", keys: "raw_id (row) · booking_id (from the app)", fields: "client_name, email, phone, city, class_type, session_at, status, newsletter_opt_in" },
  { name: "src_pos", kind: "Source (raw)", row: "One front-desk ticket", keys: "raw_id · ticket_id", fields: "customer_email, sold_at, product, amount_eur (no name, no mobile)" },
  { name: "src_trial", kind: "Source (raw)", row: "One trial class request", keys: "raw_id · lead_id", fields: "full_name, mobile, city, interest, heard_from, whatsapp_opt_in (no email)" },
  { name: "contact", kind: "Person", row: "One person: customer or prospect", keys: "contact_id (minted by the CRM) · merged_into → contact", fields: "email_norm, phone_norm, name, city, lifecycle_stage, email/WhatsApp consent with date and source" },
  { name: "contact_source_link", kind: "Link", row: "One source row resolved into one person", keys: "link_id · contact_id → contact · unique (source_name, source_row_id)", fields: "match_pass, match_method, match_score, flagged, previous_contact_id" },
  { name: "interaction", kind: "Things that happen", row: "One class, no-show, purchase or trial request", keys: "interaction_id · contact_id → contact", fields: "occurred_at, type, class_type, product, amount_eur, channel, source" },
  { name: "segment", kind: "Activation", row: "One audience rule", keys: "segment_id", fields: "name, activation_row, criteria (JSON)" },
  { name: "contact_merge", kind: "Added", row: "One merge (so it can be undone)", keys: "loser_id, winner_id → contact", fields: "rule, detail, merged_at, undone_at" },
  { name: "identity_review", kind: "Added", row: "One doubtful pair for a human to decide", keys: "new_contact_id, candidate_contact_id → contact", fields: "reason, status (pending | merged | rejected)" },
];

export default function ModelPage() {
  return (
    <>
      <H1 sub="Same shape as the padel club example, with a pilates studio's nouns. Two added tables (merges and review queue) so that every merge is reversible and no doubtful merge happens on its own.">Data model and identity rule</H1>
      <Card title="How they connect" className="mb-6">
        <pre className="overflow-x-auto text-xs leading-5">{`  src_bookings ─┐
  src_pos ───────┼──(source_name, source_row_id)──► contact_source_link ──N:1──► contact ◄──N:1── interaction
  src_trial ─────┘          1 row → at most 1 person                              │  ▲
                                                                                  │  └── merged_into (the dead ID points at the survivor)
                                                         contact_merge, identity_review ──► contact
  segment.criteria (JSON) ──► segment_members() ──► live list of contacts (with channel consent)`}</pre>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          <li>One person has many interactions; each interaction belongs to exactly one person.</li>
          <li>One person has many links; each source row resolves to at most one person.</li>
          <li>Sources never point at a person directly, only through the link table, because joining them is a decision and decisions get recorded.</li>
          <li>Email, mobile and each system&apos;s own IDs are attributes used to find someone. The key is contact_id.</li>
          <li>When merging, the losing contact is not deleted: it keeps merged_into pointing at the winner, so anything using the old ID still works and the merge can be undone.</li>
        </ul>
      </Card>
      <Card title="Tables" className="mb-6">
        <div className="grid gap-3 md:grid-cols-3">
          {TABLES.map((t) => (
            <div key={t.name} className="rounded border border-stone-200 p-3 text-sm">
              <div className="flex items-baseline justify-between"><code className="font-semibold">{t.name}</code><span className="text-xs text-stone-500">{t.kind}</span></div>
              <p className="mt-1">{t.row}</p>
              <p className="mt-1 text-xs text-stone-600"><b>Keys:</b> {t.keys}</p>
              <p className="text-xs text-stone-600"><b>Fields:</b> {t.fields}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Identity rule and real counts">
        <Suspense fallback={<Loading />}><IdentityRule /></Suspense>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          <li>Normalisation before comparing: email lowercased and trimmed (Gmail dots and +tags are kept); mobile to +34XXXXXXXXX; name without accents or capitals, for comparison only; two date formats into one real date. Anything that cannot be understood stays null.</li>
          <li>Passes run in order and a resolved row is never reconsidered. The routine is idempotent: running it twice creates nothing new.</li>
          <li>What the rule refuses to do: merge on name (there are real namesakes in the data), and merge two people who share an email when name and mobile do not match (mother and daughter).</li>
        </ul>
      </Card>
    </>
  );
}
