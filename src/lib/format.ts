export const fmtDate = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Europe/Madrid" }) : "—";
export const fmtDateTime = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }) : "—";
export const fmtEur = (n: number | string | null | undefined) =>
  n == null ? "—" : Number(n).toLocaleString("en-GB", { style: "currency", currency: "EUR" });
export const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toLocaleString("en-GB", { maximumFractionDigits: 1 })}%` : "—");
export const WEEKDAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const fullName = (c: { first_name?: string | null; last_name?: string | null; email_norm?: string | null; phone_norm?: string | null }) =>
  [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email_norm || c.phone_norm || "(no name)";
