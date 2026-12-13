// Crea los segmentos del plan de activación (si no existen):  npm run seed:segments
import { connect } from "./db";

const SEGMENTS = [
  {
    name: "Conversión: prueba sin compra",
    activation_row: "Prospecto con consentimiento que nunca compró",
    description: "Vinieron (o pidieron) clase de prueba, aceptaron WhatsApp y nunca compraron. La única audiencia donde un descuento está justificado.",
    criteria: { channel: "whatsapp", lifecycle: ["prospecto"], never_bought: true, acquisition_source: "prueba" },
  },
  {
    name: "Reactivación: 9 meses sin venir",
    activation_row: "Con consentimiento, sin interacción en nueve meses",
    description: "Alumnas con consentimiento de email que llevan 270 días o más sin clase ni compra. Una secuencia con fin y supresión de quien no responda.",
    criteria: { channel: "email", lifecycle: ["inactiva"], min_recency_days: 270 },
  },
  {
    name: "Trigger: bono a punto de caducar",
    activation_row: "Producto con ciclo de reposición conocido",
    description: "Su último bono caduca en los próximos 21 días. Recordatorio de renovación. 20% de grupo de control para medir si el aviso funciona.",
    criteria: { channel: "email", bono_expires_within_days: 21, control_pct: 20 },
  },
];

const db = await connect();
for (const s of SEGMENTS) {
  const { rowCount } = await db.query("select 1 from segment where name = $1", [s.name]);
  if (rowCount) { console.log(`ya existe: ${s.name}`); continue; }
  await db.query("insert into segment (name, description, activation_row, criteria) values ($1, $2, $3, $4)", [s.name, s.description, s.activation_row, JSON.stringify(s.criteria)]);
  console.log(`creado: ${s.name}`);
}
await db.end();
