-- Data quality panel: the six numbers. Copy of src/lib/quality.ts, to run by hand in the SQL Editor.

-- Contacts with a usable email
-- Caps every email audience the studio will ever build.
select count(*) filter (where has_usable_email) as n, count(*) as d from contact_profile;

-- Contacts with consent (email or WhatsApp)
-- Caps it again, and legally this one is the real ceiling.
select count(*) filter (where consent_email or consent_whatsapp) as n, count(*) as d from contact_profile;

-- Duplicates found and merged
-- What the CRM bought on day one: rows that were someone we already knew.
select (select count(*) from contact_source_link) - (select count(*) from contact_profile) as n,
                 (select count(*) from contact_source_link) as d;

-- Source rows left unresolved
-- What still cannot be attributed to anyone, stated honestly.
select ((select count(*) from src_bookings) + (select count(*) from src_pos) + (select count(*) from src_trial))
                 - (select count(*) from contact_source_link) as n,
                 (select count(*) from src_bookings) + (select count(*) from src_pos) + (select count(*) from src_trial) as d;

-- Contacts with no interaction in 24 months
-- The stale base.
select count(*) filter (where last_interaction is null or last_interaction < now() - interval '24 months') as n,
                 count(*) as d from contact_profile;

-- Contacts reachable on no channel
-- The ones the studio pays to store and cannot use.
select count(*) filter (where not reachable_email and not reachable_whatsapp) as n, count(*) as d from contact_profile;

