# Modelo de datos y regla de identidad

## Qué es un cliente para este negocio

Para Núcleo Pilates un cliente es **una persona**: la alumna, o la prospecta que todavía no ha comprado. No es un hogar ni una empresa. Si una madre y una hija van al estudio, son dos personas, aunque compartan email. Las prospectas y las clientas viven en la misma tabla, `contact`, y las distingue el ciclo de vida, no estar en tablas separadas.

## Diagrama

```
 ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
 │ src_reservas │  │   src_tpv    │  │  src_prueba  │   FUENTES: tal cual llegan, nunca se limpian
 │ raw_id (PK)  │  │ raw_id (PK)  │  │ raw_id (PK)  │   raw_id = nº de fila; el id del sistema origen
 │ booking_id   │  │ ticket_id    │  │ lead_id      │   (booking_id…) puede venir repetido
 │ email, phone │  │ customer_    │  │ full_name,   │
 │ client_name  │  │ email        │  │ mobile, city │
 └──────┬───────┘  └──────┬───────┘  └──────┬───────┘
        └────────(source_name, source_row_id)┘
                          │ 1 fila → 0..1 enlace
                          ▼
              ┌────────────────────────┐
              │  contact_source_link   │  ENLACE: la decisión, registrada
              │ link_id (PK)           │  match_pass, match_method, match_score,
              │ contact_id (FK)        │  flagged, previous_contact_id
              │ UNIQUE(source_name,    │
              │        source_row_id)  │
              └───────────┬────────────┘
                          │ N : 1
                          ▼
 ┌──────────────┐  ┌────────────────────────┐  ┌────────────────┐
 │ interaction  │N:1│        contact         │1:N│ contact_merge  │  (añadida)
 │ contact_id FK├──►│ contact_id (PK, CRM)   │◄──┤ loser, winner  │
 │ occurred_at  │   │ email_norm (UNIQUE)    │   └────────────────┘
 │ type, amount │   │ phone_norm, name_norm  │   ┌────────────────┐
 │ UNIQUE(src,  │   │ lifecycle_stage        │◄──┤identity_review │  (añadida)
 │   row)       │   │ consent_email/_whatsapp│   │ new, candidate │
 └──────────────┘   │ + fecha + fuente       │   └────────────────┘
                    │ merged_into (FK self)  │
                    └────────────────────────┘
 ┌──────────────────────────┐
 │ segment                  │  criteria (JSON) → segment_members(criteria) → lista viva
 └──────────────────────────┘
```

## Tablas, claves y cardinalidad

| Tabla | Una fila es | Clave primaria | Relaciones |
|---|---|---|---|
| `src_reservas` | una reserva de clase tal cual llegó | `raw_id` | 0..1 enlace |
| `src_tpv` | un ticket de recepción | `raw_id` | 0..1 enlace |
| `src_prueba` | una solicitud de clase de prueba | `raw_id` | 0..1 enlace |
| `contact` | una persona, clienta o prospecta | `contact_id` (lo genera el CRM) | 1:N enlaces, 1:N interacciones, `merged_into` → contact |
| `contact_source_link` | una fila de fuente resuelta en una persona | `link_id`, único `(source_name, source_row_id)` | N:1 contact |
| `interaction` | una clase, un no-show, una cancelación, una compra o una solicitud de prueba | `interaction_id`, único `(source_name, source_row_id)` | N:1 contact |
| `segment` | una regla de audiencia | `segment_id` | — |
| `contact_merge` *(añadida)* | una fusión | `merge_id` | loser/winner → contact |
| `identity_review` *(añadida)* | una pareja dudosa pendiente de decisión humana | `review_id` | new/candidate → contact |

**Por qué añadí dos tablas.** `contact_merge` guarda cada fusión con su regla y su fecha, y por eso cualquier fusión se puede deshacer con un botón. `identity_review` existe porque la pasada 4 no fusiona: alguien tiene que decidir, y esa decisión también tiene que quedar registrada.

**La capa propia del pilates** (atributos calculados en la vista `contact_profile`, nunca escritos a mano): recencia, clases totales y de los últimos 90 días, no-shows, gasto total, decil de valor, clase preferida, día y hora habituales, último bono y su **fecha estimada de caducidad** (bono de 5 clases = 45 días, bono de 10 = 90 días, mensualidad = 30 días). El ciclo de vida también se calcula: *prospecto* (nunca ha ido a clase ni ha comprado), *inactiva* (sin clase ni compra en 120 días), *recurrente* (2 o más compras, u 8 o más clases) y *nueva* (el resto).

**Dato sensible que NO se guarda.** El formulario de prueba pregunta el interés ("dolor de espalda", "postparto"). Es casi un dato de salud, así que solo se guarda como texto de la interacción y nunca se usa para segmentar.

## El identificador

`contact_id` es un número que genera el CRM cuando una persona aparece por primera vez. No pertenece a ningún sistema de origen y no cambia nunca. El email y el móvil son atributos que sirven para encontrar a alguien, no su clave. En los datos se ve por qué:

- 12 alumnas usan dos emails distintos con el mismo móvil.
- 2 parejas de madre e hija comparten un mismo email.
- El formulario de prueba no trae email.

Cuando dos contactos resultan ser la misma persona, el perdedor **no se borra**: queda con `merged_into` apuntando al ganador. Si alguien abre `/contactos/<id viejo>`, la app le lleva al superviviente. Los enlaces guardan `previous_contact_id`, y eso es lo que permite deshacer la fusión.

## Normalización (`src/lib/normalize.ts`, con tests)

- **Email:** se recorta y se pasa a minúsculas. Decisión: no se quitan los puntos ni las +etiquetas de Gmail.
- **Móvil:** se quitan espacios, guiones y paréntesis; +34, 0034 y 34 se unifican en `+34XXXXXXXXX`. Si no quedan 9 cifras que empiecen por 6, 7, 8 o 9, el resultado es null.
- **Nombre:** sin tildes, en minúsculas y con los espacios colapsados, solo para comparar. Si contiene cifras (alguien escribió su teléfono en el nombre), el resultado es null.
- **Fechas:** se aceptan `dd/mm/yyyy` y `yyyy-mm-dd`. Una fecha imposible (31/02) da null.
- **Importes:** se aceptan `75,00` y `75.00`.
- **Regla general:** nunca se adivina. Hay 2 fechas imposibles, 8 teléfonos escritos en el campo nombre y 2 formularios sin nombre ni móvil, y todos quedan en null y se cuentan.

## La regla de identidad (`scripts/resolve.ts`) y sus recuentos

| Pasada | Regla | Confianza | Acción | Filas |
|---|---|---|---|---|
| 0 | Duplicado exacto de otra fila de la misma fuente | — | Mismo contacto que el original, sin crear interacción | 15 |
| 1 | Email normalizado idéntico | Alta | Fusión automática (si nombre **y** móvil difieren: email familiar, contacto aparte y a revisión) | 611 (2 familiares) |
| 2 | Sin email: móvil idéntico al de un único contacto | Alta | Fusión automática | 53 |
| 3 | Mismo móvil en contactos con emails distintos | Media | Se fusiona y se marca (`flagged`) | 21 filas, 11 fusiones |
| 4 | Mismo nombre + misma ciudad, sin email ni móvil en común | Baja | **No se fusiona**: contacto propio + cola de revisión | 6 |
| 5 | Nada coincide | — | Contacto propio | 72 |
| — | Sin ningún identificador usable | — | Sin resolver | 12 |
| | **Total** | | | **790** |

Reglas de funcionamiento:

- Las pasadas van en orden y una fila ya resuelta no se vuelve a mirar.
- Cada resolución escribe su fila de enlace.
- El proceso es **idempotente**: la segunda ejecución da "778 ya resueltas, 0 nuevas".
- Una fusión que se ha deshecho a mano no se vuelve a hacer.

## ¿Acierta? Comparación con la verdad de referencia (`npm run verify`)

El generador de datos guarda a qué persona real pertenece cada fila (`data/ground_truth.csv`). Ese fichero no se carga nunca en la base de datos.

- **221 personas reales resolubles, 227 contactos en el CRM.**
- **7 personas partidas en dos contactos:**
  - 3 cambiaron de móvil entre la clase de prueba y la primera reserva, y otras 3 nunca dejaron el móvil en la app. Esos casos los atrapa la pasada 4… **salvo 2 formularios en los que la ciudad venía vacía**, que nunca llegan a la cola de revisión.
  - 1 es la hija de un email familiar.
- **1 contacto junta a dos personas:** una reserva de la hija hecha con el email de la madre y **sin móvil**. Sin móvil no hay forma de ver el conflicto.
- **La pasada 4 se ha comprobado con datos:** de las 6 parejas en revisión, 4 son la misma persona y 2 son homónimas. Fusionar por nombre automáticamente habría fallado 1 de cada 3 veces.
