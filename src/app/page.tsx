import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { q } from "@/lib/db";
import { Card, H1, Loading } from "./ui";
import { IdentityRule } from "./components/IdentityRule";

export default function Home() {
  return (
    <>
      <H1 sub="Estudio boutique de pilates reformer y mat en Pozuelo de Alarcón, 4 instructoras, ~150 alumnas activas.">
        Núcleo Pilates · una sola ficha por alumna
      </H1>

      <Card title="Por qué este estudio necesita una única fuente de verdad" className="mb-6">
        <p className="leading-relaxed text-stone-800">
          Hoy la misma alumna vive en tres sitios que no se hablan: la app de reservas (donde reserva con su email y su
          móvil), el TPV de recepción (donde compra el bono y solo deja el email, a veces otro distinto) y el formulario de
          clase de prueba de Instagram y WhatsApp (donde solo deja nombre y móvil). El estudio cree que tiene más de 700
          &quot;clientes&quot; y no sabe cuántas personas son en realidad, ni a quién se le acaba el bono esta semana, ni cuántas
          de las que vinieron a la clase de prueba nunca volvieron, ni a quién puede escribir legalmente. Sin una ficha única
          por persona no puede recordar a una alumna que renueve antes de que caduque su bono (la venta más fácil que tiene),
          no puede recuperar a las que dejaron de venir y no puede convertir a las que probaron una vez. El CRM junta las tres
          fuentes bajo un identificador propio, guarda por qué decidió que dos filas son la misma persona, y deja fuera de
          cualquier audiencia a quien no ha dado su consentimiento.
        </p>
      </Card>

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card title="Fuente 1 · App de reservas"><p className="text-sm">Cada reserva de clase. Trae nombre, <b>email</b>, <b>móvil</b>, ciudad, tipo de clase, fecha (dd/mm/yyyy) y consentimiento de newsletter.</p></Card>
        <Card title="Fuente 2 · TPV de recepción"><p className="text-sm">Cada ticket: bonos y productos. Solo trae <b>email</b> (a veces vacío). Ni nombre ni móvil. Fechas yyyy-mm-dd.</p></Card>
        <Card title="Fuente 3 · Clase de prueba"><p className="text-sm">Formulario de Instagram/WhatsApp. Trae nombre, <b>móvil</b> y ciudad, <b>sin email</b>. Aquí entran los prospectos y su permiso de WhatsApp.</p></Card>
      </div>

      <Card title="La regla de identidad (se aplica en este orden)" className="mb-6">
        <Suspense fallback={<Loading />}><IdentityRule /></Suspense>
        <p className="mt-3 text-sm text-stone-600">Cada decisión queda escrita en la tabla de enlace con su pasada y su método. Detalle en <Link className="underline" href="/modelo">Modelo y regla</Link>.</p>
      </Card>

      <Suspense fallback={<Loading />}><Headline /></Suspense>
    </>
  );
}

async function Headline() {
  await connection();
  const [r] = await q<{ rows: number; people: number; reach: number }>(`select
    ((select count(*) from src_reservas) + (select count(*) from src_tpv) + (select count(*) from src_prueba))::int as rows,
    (select count(*) from contact_profile)::int as people,
    (select count(*) from contact_profile where reachable_email or reachable_whatsapp)::int as reach`);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card><div className="text-3xl font-semibold tabular-nums">{r.rows}</div><div className="text-sm text-stone-600">filas en las tres fuentes</div></Card>
      <Card><div className="text-3xl font-semibold tabular-nums">{r.people}</div><div className="text-sm text-stone-600">personas distintas tras resolver la identidad</div></Card>
      <Card><div className="text-3xl font-semibold tabular-nums">{r.reach}</div><div className="text-sm text-stone-600">personas a las que se puede escribir legalmente por algún canal</div></Card>
    </div>
  );
}
