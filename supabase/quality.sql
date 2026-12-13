-- Panel de calidad: las seis cifras. Copia de src/lib/quality.ts para ejecutarlas a mano en el SQL Editor.

-- Contactos con email utilizable
-- Es el techo de cualquier audiencia de email que se construya.
select count(*) filter (where has_usable_email) as n, count(*) as d from contact_profile;

-- Contactos con consentimiento (email o WhatsApp)
-- Lo vuelve a limitar, y legalmente este es el techo real.
select count(*) filter (where consent_email or consent_whatsapp) as n, count(*) as d from contact_profile;

-- Duplicados encontrados y unificados
-- Lo que el CRM aporta el primer día: filas que eran alguien que ya conocíamos.
select (select count(*) from contact_source_link) - (select count(*) from contact_profile) as n,
                 (select count(*) from contact_source_link) as d;

-- Filas de origen sin resolver
-- Lo que todavía no se puede atribuir a nadie, dicho con honestidad.
select ((select count(*) from src_reservas) + (select count(*) from src_tpv) + (select count(*) from src_prueba))
                 - (select count(*) from contact_source_link) as n,
                 (select count(*) from src_reservas) + (select count(*) from src_tpv) + (select count(*) from src_prueba) as d;

-- Contactos sin interacción en 24 meses
-- La base dormida.
select count(*) filter (where last_interaction is null or last_interaction < now() - interval '24 months') as n,
                 count(*) as d from contact_profile;

-- Contactos no contactables por ningún canal
-- Los que se guardan y no se pueden usar.
select count(*) filter (where not reachable_email and not reachable_whatsapp) as n, count(*) as d from contact_profile;

