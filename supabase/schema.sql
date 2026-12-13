-- =====================================================================
--  "Núcleo Pilates" studio CRM · full schema
--  Run it whole in the Supabase SQL Editor (or with npm run db:schema).
--  Re-runnable: drops and recreates everything.
-- =====================================================================

drop view  if exists data_quality cascade;
drop view  if exists contact_profile cascade;
drop function if exists segment_members(jsonb) cascade;
drop function if exists segment_excluded_by_consent(jsonb) cascade;
drop function if exists segment_rule(jsonb) cascade;
drop table if exists segment cascade;
drop table if exists identity_review cascade;
drop table if exists contact_merge cascade;
drop table if exists interaction cascade;
drop table if exists contact_source_link cascade;
drop table if exists contact cascade;
drop table if exists resolution_run cascade;
drop table if exists src_bookings cascade;
drop table if exists src_pos cascade;
drop table if exists src_trial cascade;

-- ---------------------------------------------------------------------
-- 1. RAW SOURCES. Exactly as they arrived. All text, never cleaned.
--    raw_id is the row's position in the CSV: it identifies the row even
--    when the source system's own id is repeated (exact duplicates).
-- ---------------------------------------------------------------------

-- Class booking app (email + phone + name)
create table src_bookings (
  raw_id            integer primary key,
  booking_id        text,
  client_name       text,
  email             text,
  phone             text,
  city              text,
  class_type        text,   -- reformer | mat | barre | prenatal
  session_at        text,   -- dd/mm/yyyy HH:MM
  instructor        text,
  status            text,   -- attended | no_show | cancelled
  newsletter_opt_in text,   -- yes | no | empty
  opt_in_date       text,   -- dd/mm/yyyy
  loaded_at         timestamptz default now()
);

-- Front-desk point of sale: class packs and products (email only, no name, no phone)
create table src_pos (
  raw_id         integer primary key,
  ticket_id      text,
  customer_email text,
  sold_at        text,      -- yyyy-mm-dd HH:MM:SS
  product        text,
  amount_eur     text,
  loaded_at      timestamptz default now()
);

-- "Trial class" form (Instagram / WhatsApp): NO email
create table src_trial (
  raw_id          integer primary key,
  lead_id         text,
  full_name       text,
  mobile          text,
  city            text,
  interest        text,
  heard_from      text,     -- instagram | whatsapp | word_of_mouth | google
  requested_on    text,     -- dd/mm/yyyy
  whatsapp_opt_in text,     -- yes | no
  loaded_at       timestamptz default now()
);

-- ---------------------------------------------------------------------
-- 2. THE PERSON. One row per human (customer or prospect).
--    contact_id is minted by the CRM and never changes. Email and phone
--    are attributes used to find someone, not their key.
-- ---------------------------------------------------------------------
create table contact (
  contact_id               bigserial primary key,
  email_norm               text unique,          -- normalised email (the typed one stays in the source)
  phone_norm               text,                 -- +34XXXXXXXXX
  first_name               text,
  last_name                text,
  name_norm                text,                 -- for comparison only
  city                     text,
  lifecycle_stage          text not null default 'prospect',  -- derived, see contact_profile
  acquisition_source       text not null,        -- source of the first interaction in time
  consent_email            boolean not null default false,
  consent_email_date       date,
  consent_email_source     text,
  consent_whatsapp         boolean not null default false,
  consent_whatsapp_date    date,
  consent_whatsapp_source  text,
  merged_into              bigint references contact(contact_id),  -- if merged, points at the survivor
  created_at               timestamptz default now()
);
create index contact_phone_idx on contact(phone_norm) where merged_into is null;
create index contact_name_idx  on contact(name_norm, city) where merged_into is null;

-- ---------------------------------------------------------------------
-- 3. LINK TABLE. Which row of which source became which person, and by
--    which rule. No link row, no merge.
-- ---------------------------------------------------------------------
create table contact_source_link (
  link_id             bigserial primary key,
  contact_id          bigint not null references contact(contact_id),
  source_name         text not null,          -- bookings | pos | trial
  source_row_id       integer not null,       -- raw_id in the source table
  match_pass          smallint not null,      -- 0..5
  match_method        text not null,
  match_score         numeric not null,
  flagged             boolean not null default false,  -- pass 3: merged but flagged
  previous_contact_id bigint references contact(contact_id), -- to undo a merge
  created_at          timestamptz default now(),
  unique (source_name, source_row_id)         -- one source row -> at most one person
);
create index link_contact_idx on contact_source_link(contact_id);

-- Merge log: makes every merge reversible
create table contact_merge (
  merge_id   bigserial primary key,
  loser_id   bigint not null references contact(contact_id),
  winner_id  bigint not null references contact(contact_id),
  rule       text not null,
  detail     text,
  merged_at  timestamptz default now(),
  undone_at  timestamptz
);

-- Review queue (pass 4): same name + same city, nothing else in common.
-- NOT merged automatically: a human decides.
create table identity_review (
  review_id            bigserial primary key,
  source_name          text not null,
  source_row_id        integer not null,
  new_contact_id       bigint not null references contact(contact_id),
  candidate_contact_id bigint not null references contact(contact_id),
  reason               text not null,
  status               text not null default 'pending', -- pending | merged | rejected
  decided_at           timestamptz,
  unique (source_name, source_row_id, candidate_contact_id)
);

-- ---------------------------------------------------------------------
-- 4. THINGS THAT HAPPEN. Many rows per person, each with a date.
-- ---------------------------------------------------------------------
create table interaction (
  interaction_id bigserial primary key,
  contact_id     bigint not null references contact(contact_id),
  occurred_at    timestamptz not null,
  type           text not null,   -- class | no_show | cancellation | purchase | trial_request
  class_type     text,
  product        text,
  amount_eur     numeric,
  channel        text,            -- app | front_desk | instagram | whatsapp | ...
  source_name    text not null,
  source_row_id  integer not null,
  unique (source_name, source_row_id)
);
create index interaction_contact_idx on interaction(contact_id, occurred_at desc);

-- ---------------------------------------------------------------------
-- 5. SEGMENTS. The DEFINITION is stored (criteria as JSON), not the rows.
-- ---------------------------------------------------------------------
create table segment (
  segment_id     bigserial primary key,
  name           text not null,
  description    text,
  activation_row text,            -- row of the brief's activation menu
  criteria       jsonb not null,
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);

-- Every run of the resolution routine stores its counts
create table resolution_run (
  run_id      bigserial primary key,
  started_at  timestamptz default now(),
  counts      jsonb not null
);

-- ---------------------------------------------------------------------
-- 6. DERIVED ATTRIBUTES. Computed, never typed in by hand.
-- ---------------------------------------------------------------------
create view contact_profile with (security_invoker = true) as
with i as (
  select
    contact_id,
    min(occurred_at)                                                as first_seen,
    max(occurred_at)                                                as last_interaction,
    max(occurred_at) filter (where type in ('class','purchase'))    as last_activity,
    count(*) filter (where type = 'class')                          as classes_total,
    count(*) filter (where type = 'class'
                     and occurred_at >= now() - interval '90 days') as classes_90d,
    count(*) filter (where type = 'no_show')                        as no_shows,
    count(*) filter (where type = 'purchase')                       as purchases,
    coalesce(sum(amount_eur) filter (where type = 'purchase'), 0)   as total_spend,
    max(occurred_at) filter (where type = 'purchase'
                             and (product ilike '%pack%' or product ilike '%monthly%')) as last_pack_at,
    count(*) filter (where type = 'trial_request')                  as trial_requests
  from interaction
  group by contact_id
),
last_pack as (
  select distinct on (contact_id) contact_id, product as last_pack_product
  from interaction
  where type = 'purchase' and (product ilike '%pack%' or product ilike '%monthly%')
  order by contact_id, occurred_at desc
),
pref as (
  select distinct on (contact_id) contact_id,
         class_type as preferred_class_type
  from interaction where type = 'class'
  group by contact_id, class_type
  order by contact_id, count(*) desc, class_type
),
first_src as (
  select distinct on (contact_id) contact_id, source_name as first_source
  from interaction order by contact_id, occurred_at, interaction_id
),
slot as (
  select distinct on (contact_id) contact_id,
         extract(isodow from occurred_at at time zone 'Europe/Madrid')::int as preferred_weekday,
         extract(hour   from occurred_at at time zone 'Europe/Madrid')::int as preferred_hour,
         count(*) as slot_count
  from interaction where type = 'class'
  group by 1, 2, 3
  order by contact_id, count(*) desc, 2, 3
),
base as (
  select
    c.contact_id, c.first_name, c.last_name, c.email_norm, c.phone_norm, c.city,
    -- acquisition = source of the first interaction in time (derived)
    coalesce(fs.first_source, c.acquisition_source) as acquisition_source, c.consent_email,
    c.consent_email_date, c.consent_email_source,
    c.consent_whatsapp, c.consent_whatsapp_date, c.consent_whatsapp_source, c.created_at,
    i.first_seen, i.last_interaction, i.last_activity,
    coalesce(i.classes_total, 0)  as classes_total,
    coalesce(i.classes_90d, 0)    as classes_90d,
    coalesce(i.no_shows, 0)       as no_shows,
    coalesce(i.purchases, 0)      as purchases,
    coalesce(i.total_spend, 0)    as total_spend,
    coalesce(i.trial_requests, 0) as trial_requests,
    i.last_pack_at, lp.last_pack_product,
    -- estimated pack expiry: 5 classes = 45 days, 10 classes = 90 days, monthly = 30 days
    (i.last_pack_at + case
        when lp.last_pack_product ilike '%monthly%' then interval '30 days'
        when lp.last_pack_product ilike '%10%'      then interval '90 days'
        else interval '45 days' end)::date as pack_expires_on,
    (current_date - i.last_interaction::date) as recency_days,
    p.preferred_class_type, s.preferred_weekday, s.preferred_hour,
    (c.email_norm is not null)                                       as has_usable_email,
    (c.consent_email and c.email_norm is not null)                   as reachable_email,
    (c.consent_whatsapp and c.phone_norm is not null)                as reachable_whatsapp
  from contact c
  left join i            on i.contact_id  = c.contact_id
  left join last_pack lp on lp.contact_id = c.contact_id
  left join pref p       on p.contact_id  = c.contact_id
  left join slot s       on s.contact_id  = c.contact_id
  left join first_src fs on fs.contact_id = c.contact_id
  where c.merged_into is null
)
select base.*,
  case
    when classes_total = 0 and purchases = 0         then 'prospect'
    when last_activity < now() - interval '120 days' then 'lapsed'
    when purchases >= 2 or classes_total >= 8        then 'repeat'
    else 'new'
  end as lifecycle,
  ntile(10) over (order by total_spend desc, classes_total desc) as value_decile
from base;

-- ---------------------------------------------------------------------
-- 7. SEGMENTS AS RULES.
--    Supported criteria (all optional except channel):
--      channel                  'email' | 'whatsapp'   (defaults to email)
--      lifecycle                ["prospect","new","repeat","lapsed"]
--      min_recency_days         no interaction for at least N days
--      max_recency_days         some interaction in the last N days
--      min_total_spend          total spend >= X EUR
--      acquisition_source       "bookings" | "pos" | "trial"
--      never_bought             true -> never bought and never took a class
--      pack_expires_within_days their class pack expires in the next N days
--      pack_expired_max_days    their class pack expired at most N days ago
--      top_decile               true -> value decile 1
--      preferred_class_type     "reformer" | "mat" | "barre" | "prenatal"
-- ---------------------------------------------------------------------

-- segment_rule: ONLY the user's criteria. Internal: the app never calls it
-- directly, only through the two functions below.
create function segment_rule(criteria jsonb)
returns setof contact_profile
language sql stable as $$
  select p.*
  from contact_profile p
  where
        (criteria->'lifecycle' is null or jsonb_array_length(criteria->'lifecycle') = 0
           or p.lifecycle in (select jsonb_array_elements_text(criteria->'lifecycle')))
    and (criteria->>'min_recency_days' is null or p.recency_days >= (criteria->>'min_recency_days')::int)
    and (criteria->>'max_recency_days' is null or p.recency_days <= (criteria->>'max_recency_days')::int)
    and (criteria->>'min_total_spend' is null or p.total_spend >= (criteria->>'min_total_spend')::numeric)
    and (criteria->>'acquisition_source' is null or p.acquisition_source = criteria->>'acquisition_source')
    and (coalesce((criteria->>'never_bought')::boolean, false) = false
           or (p.purchases = 0 and p.classes_total = 0))
    and (criteria->>'pack_expires_within_days' is null
           or p.pack_expires_on between current_date
                                    and current_date + (criteria->>'pack_expires_within_days')::int)
    and (criteria->>'pack_expired_max_days' is null
           or p.pack_expires_on between current_date - (criteria->>'pack_expired_max_days')::int
                                    and current_date)
    and (coalesce((criteria->>'top_decile')::boolean, false) = false or p.value_decile = 1)
    and (criteria->>'preferred_class_type' is null or p.preferred_class_type = criteria->>'preferred_class_type')
$$;

-- segment_members: the ONLY way to get people out of a segment.
-- Channel consent is applied here, at the bottom, always.
create function segment_members(criteria jsonb)
returns setof contact_profile
language sql stable as $$
  select r.* from segment_rule(criteria) r
  where case coalesce(criteria->>'channel', 'email')
          when 'whatsapp' then r.reachable_whatsapp
          else r.reachable_email
        end
$$;

-- Only a NUMBER: how many match the rule but are kept out for lack of
-- consent (or of an address) on that channel. Never returns people.
create function segment_excluded_by_consent(criteria jsonb)
returns integer
language sql stable as $$
  select count(*)::int from segment_rule(criteria) r
  where not case coalesce(criteria->>'channel', 'email')
          when 'whatsapp' then r.reachable_whatsapp
          else r.reachable_email
        end
$$;

-- ---------------------------------------------------------------------
-- 8. SECURITY. RLS on and WITHOUT policies: the (public) anon key cannot
--    read anything. The app only reaches the database from the server.
-- ---------------------------------------------------------------------
alter table src_bookings        enable row level security;
alter table src_pos             enable row level security;
alter table src_trial           enable row level security;
alter table contact             enable row level security;
alter table contact_source_link enable row level security;
alter table contact_merge       enable row level security;
alter table identity_review     enable row level security;
alter table interaction         enable row level security;
alter table segment             enable row level security;
alter table resolution_run      enable row level security;
revoke execute on function segment_members(jsonb) from public;
revoke execute on function segment_rule(jsonb) from public;
revoke execute on function segment_excluded_by_consent(jsonb) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon;
    revoke execute on function segment_members(jsonb) from anon, authenticated;
    revoke execute on function segment_rule(jsonb) from anon, authenticated;
    revoke execute on function segment_excluded_by_consent(jsonb) from anon, authenticated;
  end if;
end $$;
