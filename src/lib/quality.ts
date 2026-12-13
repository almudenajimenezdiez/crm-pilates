// Las seis cifras del panel de calidad. Cada una es una consulta SQL que
// devuelve el número (n) y su denominador (d). La misma SQL está en
// supabase/quality.sql para ejecutarla a mano en Supabase.
export const QUALITY = [
  {
    key: "email",
    title: "Contactos con email utilizable",
    why: "Es el techo de cualquier audiencia de email que se construya.",
    action: "Las que solo vinieron por la clase de prueba no tienen email: pedirlo en la primera visita a cambio de algo (p. ej. reservar online).",
    sql: `select count(*) filter (where has_usable_email) as n, count(*) as d from contact_profile`,
  },
  {
    key: "consent",
    title: "Contactos con consentimiento (email o WhatsApp)",
    why: "Lo vuelve a limitar, y legalmente este es el techo real.",
    action: "Pedir el consentimiento en recepción al comprar el bono, que hoy no lo recoge.",
    sql: `select count(*) filter (where consent_email or consent_whatsapp) as n, count(*) as d from contact_profile`,
  },
  {
    key: "dups",
    title: "Duplicados encontrados y unificados",
    why: "Lo que el CRM aporta el primer día: filas que eran alguien que ya conocíamos.",
    action: "Dejar de contar \"clientes\" por filas: la cifra real de personas es la de contactos.",
    sql: `select (select count(*) from contact_source_link) - (select count(*) from contact_profile) as n,
                 (select count(*) from contact_source_link) as d`,
  },
  {
    key: "unresolved",
    title: "Filas de origen sin resolver",
    why: "Lo que todavía no se puede atribuir a nadie, dicho con honestidad.",
    action: "Casi todas son ventas del TPV sin email: que recepción pida el email (o el móvil) en cada ticket.",
    sql: `select ((select count(*) from src_reservas) + (select count(*) from src_tpv) + (select count(*) from src_prueba))
                 - (select count(*) from contact_source_link) as n,
                 (select count(*) from src_reservas) + (select count(*) from src_tpv) + (select count(*) from src_prueba) as d`,
  },
  {
    key: "stale",
    title: "Contactos sin interacción en 24 meses",
    why: "La base dormida.",
    action: "Una última campaña de reactivación con fecha de fin; quien no responda sale de las audiencias.",
    sql: `select count(*) filter (where last_interaction is null or last_interaction < now() - interval '24 months') as n,
                 count(*) as d from contact_profile`,
  },
  {
    key: "unreachable",
    title: "Contactos no contactables por ningún canal",
    why: "Los que se guardan y no se pueden usar.",
    action: "Re-permiso a quien tiene email pero no consentimiento, y revisar si merece la pena conservar al resto.",
    sql: `select count(*) filter (where not reachable_email and not reachable_whatsapp) as n, count(*) as d from contact_profile`,
  },
] as const;
