import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { q } from "@/lib/db";
import { Card, H1, Loading } from "./ui";
import { IdentityRule } from "./components/IdentityRule";

export default function Home() {
  return (
    <>
      <H1 sub="Boutique reformer and mat pilates studio in Pozuelo de Alarcón (Madrid), 4 instructors, ~150 active clients.">
        Núcleo Pilates · one record per client
      </H1>

      <Card title="Why this studio needs a single source of truth" className="mb-6">
        <p className="leading-relaxed text-stone-800">
          Today the same client lives in three places that do not talk to each other: the booking app (where she books with
          her email and mobile), the front-desk point of sale (where she buys her class pack and leaves only an email, sometimes
          a different one) and the trial-class form on Instagram and WhatsApp (where she leaves only a name and a mobile). The
          studio thinks it has more than 700 &quot;customers&quot; and does not know how many people that really is, whose class
          pack runs out this week, how many of the people who came to a trial class never came back, or whom it may legally
          contact. Without one record per person it cannot remind a client to renew before her pack expires (the easiest sale it
          has), cannot win back the ones who stopped coming and cannot convert the ones who tried once. The CRM joins the three
          sources under its own identifier, records why it decided two rows are the same person, and keeps anyone who has not
          given consent out of every audience.
        </p>
      </Card>

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card title="Source 1 · Booking app"><p className="text-sm">Every class booking. Carries name, <b>email</b>, <b>mobile</b>, city, class type, date (dd/mm/yyyy) and newsletter consent.</p></Card>
        <Card title="Source 2 · Front-desk POS"><p className="text-sm">Every ticket: class packs and products. Carries only an <b>email</b> (sometimes empty). No name, no mobile. Dates in yyyy-mm-dd.</p></Card>
        <Card title="Source 3 · Trial class form"><p className="text-sm">Instagram/WhatsApp form. Carries name, <b>mobile</b> and city, <b>no email</b>. This is where prospects and their WhatsApp permission come in.</p></Card>
      </div>

      <Card title="The identity rule (applied in this order)" className="mb-6">
        <Suspense fallback={<Loading />}><IdentityRule /></Suspense>
        <p className="mt-3 text-sm text-stone-600">Every decision is written to the link table with its pass and method. Details in <Link className="underline" href="/model">Model &amp; rule</Link>.</p>
      </Card>

      <Suspense fallback={<Loading />}><Headline /></Suspense>
    </>
  );
}

async function Headline() {
  await connection();
  const [r] = await q<{ rows: number; people: number; reach: number }>(`select
    ((select count(*) from src_bookings) + (select count(*) from src_pos) + (select count(*) from src_trial))::int as rows,
    (select count(*) from contact_profile)::int as people,
    (select count(*) from contact_profile where reachable_email or reachable_whatsapp)::int as reach`);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card><div className="text-3xl font-semibold tabular-nums">{r.rows}</div><div className="text-sm text-stone-600">rows across the three sources</div></Card>
      <Card><div className="text-3xl font-semibold tabular-nums">{r.people}</div><div className="text-sm text-stone-600">distinct people after identity resolution</div></Card>
      <Card><div className="text-3xl font-semibold tabular-nums">{r.reach}</div><div className="text-sm text-stone-600">people the studio may legally contact on some channel</div></Card>
    </div>
  );
}
