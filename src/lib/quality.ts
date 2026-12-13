// The six numbers of the data quality panel. Each one is a SQL query that
// returns the figure (n) and its denominator (d). The same SQL lives in
// supabase/quality.sql so it can be run by hand in Supabase.
export const QUALITY = [
  {
    key: "email",
    title: "Contacts with a usable email",
    why: "Caps every email audience the studio will ever build.",
    action: "People who only came through the trial class have no email: ask for it at their first visit in exchange for something (e.g. online booking).",
    sql: `select count(*) filter (where has_usable_email) as n, count(*) as d from contact_profile`,
  },
  {
    key: "consent",
    title: "Contacts with consent (email or WhatsApp)",
    why: "Caps it again, and legally this one is the real ceiling.",
    action: "Collect consent at the front desk when selling a class pack; today the POS does not collect it.",
    sql: `select count(*) filter (where consent_email or consent_whatsapp) as n, count(*) as d from contact_profile`,
  },
  {
    key: "dups",
    title: "Duplicates found and merged",
    why: "What the CRM bought on day one: rows that were someone we already knew.",
    action: "Stop counting \"customers\" by rows: the real number of people is the number of contacts.",
    sql: `select (select count(*) from contact_source_link) - (select count(*) from contact_profile) as n,
                 (select count(*) from contact_source_link) as d`,
  },
  {
    key: "unresolved",
    title: "Source rows left unresolved",
    why: "What still cannot be attributed to anyone, stated honestly.",
    action: "Almost all are POS sales without an email: the front desk should ask for an email (or mobile) on every ticket.",
    sql: `select ((select count(*) from src_bookings) + (select count(*) from src_pos) + (select count(*) from src_trial))
                 - (select count(*) from contact_source_link) as n,
                 (select count(*) from src_bookings) + (select count(*) from src_pos) + (select count(*) from src_trial) as d`,
  },
  {
    key: "stale",
    title: "Contacts with no interaction in 24 months",
    why: "The stale base.",
    action: "One last reactivation campaign with an end date; whoever does not respond leaves the audiences.",
    sql: `select count(*) filter (where last_interaction is null or last_interaction < now() - interval '24 months') as n,
                 count(*) as d from contact_profile`,
  },
  {
    key: "unreachable",
    title: "Contacts reachable on no channel",
    why: "The ones the studio pays to store and cannot use.",
    action: "Re-permission whoever has an email but no consent, and decide whether the rest are worth keeping.",
    sql: `select count(*) filter (where not reachable_email and not reachable_whatsapp) as n, count(*) as d from contact_profile`,
  },
] as const;
