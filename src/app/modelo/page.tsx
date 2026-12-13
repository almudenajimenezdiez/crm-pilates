import { Suspense } from "react";
import { Card, H1, Loading } from "../ui";
import { IdentityRule } from "../components/IdentityRule";

const TABLES = [
  { name: "src_reservas", kind: "Fuente (bruta)", row: "Una reserva de clase, tal cual llegó", keys: "raw_id (fila) · booking_id (de la app)", fields: "client_name, email, phone, city, class_type, session_at, status, newsletter_opt_in" },
  { name: "src_tpv", kind: "Fuente (bruta)", row: "Un ticket de recepción", keys: "raw_id · ticket_id", fields: "customer_email, sold_at, product, amount_eur (sin nombre ni móvil)" },
  { name: "src_prueba", kind: "Fuente (bruta)", row: "Una solicitud de clase de prueba", keys: "raw_id · lead_id", fields: "full_name, mobile, city, interest, heard_from, acepta_whatsapp (sin email)" },
  { name: "contact", kind: "Persona", row: "Una persona: clienta o prospecto", keys: "contact_id (lo genera el CRM) · merged_into → contact", fields: "email_norm, phone_norm, nombre, ciudad, lifecycle_stage, consentimiento email/WhatsApp con fecha y fuente" },
  { name: "contact_source_link", kind: "Enlace", row: "Una fila de fuente resuelta en una persona", keys: "link_id · contact_id → contact · único (source_name, source_row_id)", fields: "match_pass, match_method, match_score, flagged, previous_contact_id" },
  { name: "interaction", kind: "Lo que pasa", row: "Una clase, un no-show, una compra o una solicitud", keys: "interaction_id · contact_id → contact", fields: "occurred_at, type, class_type, product, amount_eur, channel, fuente" },
  { name: "segment", kind: "Activación", row: "Una regla de audiencia", keys: "segment_id", fields: "name, activation_row, criteria (JSON)" },
  { name: "contact_merge", kind: "Añadida", row: "Una fusión (para poder deshacerla)", keys: "loser_id, winner_id → contact", fields: "rule, detail, merged_at, undone_at" },
  { name: "identity_review", kind: "Añadida", row: "Una pareja dudosa para que decida una persona", keys: "new_contact_id, candidate_contact_id → contact", fields: "reason, status (pendiente | fusionado | descartado)" },
];

export default function ModelPage() {
  return (
    <>
      <H1 sub="Misma forma que el ejemplo del club de pádel, con los sustantivos de un estudio de pilates. Dos tablas añadidas (fusiones y cola de revisión) para que cada fusión sea reversible y ninguna fusión dudosa ocurra sola.">Modelo de datos y regla de identidad</H1>
      <Card title="Cómo se conectan" className="mb-6">
        <pre className="overflow-x-auto text-xs leading-5">{`  src_reservas ─┐
  src_tpv ───────┼──(source_name, source_row_id)──► contact_source_link ──N:1──► contact ◄──N:1── interaction
  src_prueba ────┘          1 fila → como mucho 1 persona                         │  ▲
                                                                                  │  └── merged_into (el ID muerto apunta al superviviente)
                                                         contact_merge, identity_review ──► contact
  segment.criteria (JSON) ──► segment_members() ──► lista viva de contact (con consentimiento del canal)`}</pre>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          <li>Una persona tiene muchas interacciones; cada interacción pertenece a exactamente una persona.</li>
          <li>Una persona tiene muchos enlaces; cada fila de fuente se resuelve en como mucho una persona.</li>
          <li>Las fuentes nunca apuntan a una persona directamente: solo a través del enlace, porque unirlas es una decisión y las decisiones se registran.</li>
          <li>El email, el móvil y los IDs de cada sistema son atributos para encontrar a alguien. La clave es contact_id.</li>
          <li>Al fusionar, el contacto perdedor no se borra: queda con merged_into apuntando al ganador, así cualquier cosa que use el ID viejo sigue funcionando y la fusión se puede deshacer.</li>
        </ul>
      </Card>
      <Card title="Tablas" className="mb-6">
        <div className="grid gap-3 md:grid-cols-3">
          {TABLES.map((t) => (
            <div key={t.name} className="rounded border border-stone-200 p-3 text-sm">
              <div className="flex items-baseline justify-between"><code className="font-semibold">{t.name}</code><span className="text-xs text-stone-500">{t.kind}</span></div>
              <p className="mt-1">{t.row}</p>
              <p className="mt-1 text-xs text-stone-600"><b>Claves:</b> {t.keys}</p>
              <p className="text-xs text-stone-600"><b>Campos:</b> {t.fields}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Regla de identidad y recuentos reales">
        <Suspense fallback={<Loading />}><IdentityRule /></Suspense>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          <li>Normalización antes de comparar: email en minúsculas y sin espacios (no se quitan puntos ni +etiquetas); móvil a +34XXXXXXXXX; nombre sin tildes ni mayúsculas solo para comparar; dos formatos de fecha a una fecha real. Lo que no se entiende queda en null.</li>
          <li>Las pasadas van en orden y una fila resuelta no se vuelve a mirar. El proceso es idempotente: ejecutarlo dos veces no crea nada nuevo.</li>
          <li>Lo que la regla se niega a hacer: fusionar por nombre (hay homónimas reales en los datos) y fusionar dos personas que comparten email cuando nombre y móvil no cuadran (madre e hija).</li>
        </ul>
      </Card>
    </>
  );
}
