-- =====================================================================
--  CRM Estudio de Pilates "Núcleo Pilates" · esquema completo
--  Se ejecuta entero en el SQL Editor de Supabase (o con npm run db:schema).
--  Es re-ejecutable: borra y vuelve a crear todo.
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
drop table if exists src_reservas cascade;
drop table if exists src_tpv cascade;
drop table if exists src_prueba cascade;

-- ---------------------------------------------------------------------
-- 1. FUENTES EN BRUTO. Tal y como llegan. Todo texto, nunca se limpian.
--    raw_id es la posición de la fila en el CSV: identifica la fila aunque
--    el id del sistema origen venga repetido (duplicados exactos).
-- ---------------------------------------------------------------------

-- App de reservas de clases (email + teléfono + nombre)
create table src_reservas (
  raw_id            integer primary key,
  booking_id        text,
  client_name       text,
  email             text,
  phone             text,
  city              text,
  class_type        text,   -- reformer | mat | barre | prenatal
  session_at        text,   -- dd/mm/yyyy HH:MM
  instructor        text,
  status            text,   -- asistida | no_show | cancelada
  newsletter_opt_in text,   -- si | no | vacío
  opt_in_date       text,   -- dd/mm/yyyy
  loaded_at         timestamptz default now()
);

-- TPV de recepción: bonos y productos (solo email, sin nombre ni teléfono)
create table src_tpv (
  raw_id         integer primary key,
  ticket_id      text,
  customer_email text,
  sold_at        text,      -- yyyy-mm-dd HH:MM:SS
  product        text,
  amount_eur     text,
  loaded_at      timestamptz default now()
);

-- Formulario "clase de prueba" (Instagram / WhatsApp): SIN email
create table src_prueba (
  raw_id          integer primary key,
  lead_id         text,
  full_name       text,
  mobile          text,
  city            text,
  interest        text,
  heard_from      text,     -- instagram | whatsapp | boca_a_boca | google
  requested_on    text,     -- dd/mm/yyyy
  acepta_whatsapp text,     -- si | no
  loaded_at       timestamptz default now()
);

-- ---------------------------------------------------------------------
-- 2. LA PERSONA. Una fila por ser humano (clienta o prospecto).
--    contact_id lo genera el CRM y nunca cambia. El email y el teléfono
--    son atributos para encontrar a alguien, no su clave.
-- ---------------------------------------------------------------------
create table contact (
  contact_id               bigserial primary key,
  email_norm               text unique,          -- email normalizado (el tecleado se queda en la fuente)
  phone_norm               text,                 -- +34XXXXXXXXX
  first_name               text,
  last_name                text,
  name_norm                text,                 -- solo para comparar
  city                     text,
  lifecycle_stage          text not null default 'prospecto',  -- calculado, ver contact_profile
  acquisition_source       text not null,        -- fuente donde apareció por primera vez
  consent_email            boolean not null default false,
  consent_email_date       date,
  consent_email_source     text,
  consent_whatsapp         boolean not null default false,
  consent_whatsapp_date    date,
  consent_whatsapp_source  text,
  merged_into              bigint references contact(contact_id),  -- si se fusionó, apunta al superviviente
  created_at               timestamptz default now()
);
create index contact_phone_idx on contact(phone_norm) where merged_into is null;
create index contact_name_idx  on contact(name_norm, city) where merged_into is null;

-- ---------------------------------------------------------------------
-- 3. TABLA DE ENLACE. Qué fila de qué fuente se convirtió en qué persona,
--    y por qué regla. Sin fila de enlace no hay fusión.
-- ---------------------------------------------------------------------
create table contact_source_link (
  link_id             bigserial primary key,
  contact_id          bigint not null references contact(contact_id),
  source_name         text not null,          -- reservas | tpv | prueba
  source_row_id       integer not null,       -- raw_id de la fuente
  match_pass          smallint not null,      -- 1..5
  match_method        text not null,
  match_score         numeric not null,
  flagged             boolean not null default false,  -- pasada 3: fusionado pero marcado
  previous_contact_id bigint references contact(contact_id), -- para deshacer una fusión
  created_at          timestamptz default now(),
  unique (source_name, source_row_id)         -- una fila de fuente -> como mucho una persona
);
create index link_contact_idx on contact_source_link(contact_id);

-- Registro de fusiones: hace que cada fusión sea reversible
create table contact_merge (
  merge_id   bigserial primary key,
  loser_id   bigint not null references contact(contact_id),
  winner_id  bigint not null references contact(contact_id),
  rule       text not null,
  detail     text,
  merged_at  timestamptz default now(),
  undone_at  timestamptz
);

-- Cola de revisión (pasada 4): mismo nombre + misma ciudad, nada en común.
-- NO se fusiona automáticamente: lo decide una persona.
create table identity_review (
  review_id            bigserial primary key,
  source_name          text not null,
  source_row_id        integer not null,
  new_contact_id       bigint not null references contact(contact_id),
  candidate_contact_id bigint not null references contact(contact_id),
  reason               text not null,
  status               text not null default 'pendiente', -- pendiente | fusionado | descartado
  decided_at           timestamptz,
  unique (source_name, source_row_id, candidate_contact_id)
);

-- ---------------------------------------------------------------------
-- 4. LO QUE PASA. Muchas filas por persona, cada una con fecha.
-- ---------------------------------------------------------------------
create table interaction (
  interaction_id bigserial primary key,
  contact_id     bigint not null references contact(contact_id),
  occurred_at    timestamptz not null,
  type           text not null,   -- clase | no_show | cancelacion | compra | solicitud_prueba
  class_type     text,
  product        text,
  amount_eur     numeric,
  channel        text,            -- app | recepcion | instagram | whatsapp | ...
  source_name    text not null,
  source_row_id  integer not null,
  unique (source_name, source_row_id)
);
create index interaction_contact_idx on interaction(contact_id, occurred_at desc);

-- ---------------------------------------------------------------------
-- 5. SEGMENTOS. Se guarda la DEFINICIÓN (criterios en JSON), no las filas.
-- ---------------------------------------------------------------------
create table segment (
  segment_id     bigserial primary key,
  name           text not null,
  description    text,
  activation_row text,            -- fila del menú de activación del brief
  criteria       jsonb not null,
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);

-- Cada ejecución del proceso de resolución guarda sus recuentos
create table resolution_run (
  run_id      bigserial primary key,
  started_at  timestamptz default now(),
  counts      jsonb not null
);

-- ---------------------------------------------------------------------
-- 6. ATRIBUTOS DERIVADOS. Se calculan, nunca se teclean.
-- ---------------------------------------------------------------------
create view contact_profile with (security_invoker = true) as
with i as (
  select
    contact_id,
    min(occurred_at)                                             as first_seen,
    max(occurred_at)                                             as last_interaction,
    max(occurred_at) filter (where type in ('clase','compra'))   as last_activity,
    count(*) filter (where type = 'clase')                       as classes_total,
    count(*) filter (where type = 'clase'
                     and occurred_at >= now() - interval '90 days') as classes_90d,
    count(*) filter (where type = 'no_show')                     as no_shows,
    count(*) filter (where type = 'compra')                      as purchases,
    coalesce(sum(amount_eur) filter (where type = 'compra'), 0)  as total_spend,
    max(occurred_at) filter (where type = 'compra' and product ilike 'bono%') as last_bono_at,
    count(*) filter (where type = 'solicitud_prueba')            as trial_requests
  from interaction
  group by contact_id
),
last_bono as (
  select distinct on (contact_id) contact_id, product as last_bono_product
  from interaction
  where type = 'compra' and product ilike 'bono%'
  order by contact_id, occurred_at desc
),
pref as (
  select distinct on (contact_id) contact_id,
         class_type as preferred_class_type
  from interaction where type = 'clase'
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
  from interaction where type = 'clase'
  group by 1, 2, 3
  order by contact_id, count(*) desc, 2, 3
),
base as (
  select
    c.contact_id, c.first_name, c.last_name, c.email_norm, c.phone_norm, c.city,
    -- captación = fuente de la primera interacción en el tiempo (calculado)
    coalesce(fs.first_source, c.acquisition_source) as acquisition_source, c.consent_email, c.consent_email_date, c.consent_email_source,
    c.consent_whatsapp, c.consent_whatsapp_date, c.consent_whatsapp_source, c.created_at,
    i.first_seen, i.last_interaction, i.last_activity,
    coalesce(i.classes_total, 0)  as classes_total,
    coalesce(i.classes_90d, 0)    as classes_90d,
    coalesce(i.no_shows, 0)       as no_shows,
    coalesce(i.purchases, 0)      as purchases,
    coalesce(i.total_spend, 0)    as total_spend,
    coalesce(i.trial_requests, 0) as trial_requests,
    i.last_bono_at, lb.last_bono_product,
    -- caducidad estimada del bono: 5 clases = 45 días, 10 clases = 90 días, mensual = 30 días
    (i.last_bono_at + case
        when lb.last_bono_product ilike '%mensual%' then interval '30 days'
        when lb.last_bono_product ilike '%10%'      then interval '90 days'
        else interval '45 days' end)::date as bono_expires_on,
    (current_date - i.last_interaction::date) as recency_days,
    p.preferred_class_type, s.preferred_weekday, s.preferred_hour,
    (c.email_norm is not null)                                       as has_usable_email,
    (c.consent_email and c.email_norm is not null)                   as reachable_email,
    (c.consent_whatsapp and c.phone_norm is not null)                as reachable_whatsapp
  from contact c
  left join i         on i.contact_id  = c.contact_id
  left join last_bono lb on lb.contact_id = c.contact_id
  left join pref p    on p.contact_id  = c.contact_id
  left join slot s    on s.contact_id  = c.contact_id
  left join first_src fs on fs.contact_id = c.contact_id
  where c.merged_into is null
)
select base.*,
  case
    when classes_total = 0 and purchases = 0                         then 'prospecto'
    when last_activity < now() - interval '120 days'                 then 'inactiva'
    when purchases >= 2 or classes_total >= 8                        then 'recurrente'
    else 'nueva'
  end as lifecycle,
  ntile(10) over (order by total_spend desc, classes_total desc) as value_decile
from base;

-- ---------------------------------------------------------------------
-- 7. SEGMENTOS COMO REGLAS. La función recibe los criterios y devuelve la
--    lista viva. El consentimiento NO es un criterio: se aplica siempre,
--    aquí abajo, para el canal del segmento. No hay forma de saltárselo
--    desde la interfaz.
--
--    Criterios admitidos (todos opcionales salvo channel):
--      channel                 'email' | 'whatsapp'   (por defecto email)
--      lifecycle               ["prospecto","nueva","recurrente","inactiva"]
--      min_recency_days        sin interacción desde hace al menos N días
--      max_recency_days        con interacción en los últimos N días
--      min_total_spend         gasto total >= X €
--      acquisition_source      "reservas" | "tpv" | "prueba"
--      never_bought            true -> nunca ha comprado ni ido a clase
--      bono_expires_within_days  su bono caduca en los próximos N días
--      bono_expired_max_days     su bono caducó hace como mucho N días
--      top_decile              true -> decil 1 por valor
--      preferred_class_type    "reformer" | "mat" | "barre" | "prenatal"
-- ---------------------------------------------------------------------
-- segment_rule: SOLO los criterios del usuario. Es interna: la app nunca la
-- llama directamente, solo a través de las dos funciones de abajo.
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
    and (criteria->>'bono_expires_within_days' is null
           or p.bono_expires_on between current_date
                                    and current_date + (criteria->>'bono_expires_within_days')::int)
    and (criteria->>'bono_expired_max_days' is null
           or p.bono_expires_on between current_date - (criteria->>'bono_expired_max_days')::int
                                    and current_date)
    and (coalesce((criteria->>'top_decile')::boolean, false) = false or p.value_decile = 1)
    and (criteria->>'preferred_class_type' is null or p.preferred_class_type = criteria->>'preferred_class_type')
$$;

-- segment_members: la ÚNICA forma de obtener personas de un segmento.
-- El consentimiento del canal se aplica aquí, al fondo, siempre.
create function segment_members(criteria jsonb)
returns setof contact_profile
language sql stable as $$
  select r.* from segment_rule(criteria) r
  where case coalesce(criteria->>'channel', 'email')
          when 'whatsapp' then r.reachable_whatsapp
          else r.reachable_email
        end
$$;

-- Solo un NÚMERO: cuántas cumplen la regla pero se quedan fuera por no tener
-- consentimiento (o identificador) en ese canal. Nunca devuelve personas.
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
-- 8. PANEL DE CALIDAD. Seis números, cada uno con su denominador.
-- ---------------------------------------------------------------------
create view data_quality with (security_invoker = true) as
with tot as (select count(*)::numeric as contacts from contact_profile),
src as (
  select (select count(*) from src_reservas) + (select count(*) from src_tpv)
       + (select count(*) from src_prueba) as source_rows
)
select
  (select contacts from tot)                                                          as total_contacts,
  (select source_rows from src)                                                       as total_source_rows,
  (select count(*) from contact_profile where has_usable_email)                       as with_email,
  (select count(*) from contact_profile where consent_email or consent_whatsapp)      as with_consent,
  (select count(*) from contact_profile where reachable_email)                        as with_email_consent,
  (select count(*) from contact_merge where undone_at is null)                         as merges,
  (select count(*) from contact_source_link)                                          as linked_rows,
  (select source_rows from src) - (select count(*) from contact_source_link)          as unresolved_rows,
  (select count(*) from contact_profile
     where last_interaction is null or last_interaction < now() - interval '24 months') as stale_24m,
  (select count(*) from contact_profile
     where not reachable_email and not reachable_whatsapp)                            as unreachable;

-- ---------------------------------------------------------------------
-- 9. SEGURIDAD. RLS activado y SIN políticas: la clave anon (pública) no
--    puede leer nada. La app solo accede desde el servidor.
-- ---------------------------------------------------------------------
alter table src_reservas        enable row level security;
alter table src_tpv             enable row level security;
alter table src_prueba          enable row level security;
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
