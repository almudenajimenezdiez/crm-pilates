// Creates the activation-plan segments (if they do not exist yet):  npm run seed:segments
import { connect } from "./db";

const SEGMENTS = [
  {
    name: "Conversion: trial without purchase",
    activation_row: "Prospect with consent who never bought",
    description: "Came to (or asked for) a trial class, accepted WhatsApp and never bought. The only audience where a discount is justified.",
    criteria: { channel: "whatsapp", lifecycle: ["prospect"], never_bought: true, acquisition_source: "trial" },
  },
  {
    name: "Reactivation: 9 months away",
    activation_row: "Consented, no interaction in nine months",
    description: "Customers with email consent and 270+ days without a class or a purchase. A sequence with a defined stop and suppression of whoever ignores it.",
    criteria: { channel: "email", lifecycle: ["lapsed"], min_recency_days: 270 },
  },
  {
    name: "Trigger: class pack about to expire",
    activation_row: "Bought a product with a known replacement cycle",
    description: "Their last class pack expires in the next 21 days. Renewal reminder. 20% control group to measure whether the reminder works.",
    criteria: { channel: "email", pack_expires_within_days: 21, control_pct: 20 },
  },
];

const db = await connect();
for (const s of SEGMENTS) {
  const { rowCount } = await db.query("select 1 from segment where name = $1", [s.name]);
  if (rowCount) { console.log(`already exists: ${s.name}`); continue; }
  await db.query("insert into segment (name, description, activation_row, criteria) values ($1, $2, $3, $4)", [s.name, s.description, s.activation_row, JSON.stringify(s.criteria)]);
  console.log(`created: ${s.name}`);
}
await db.end();
