# Núcleo Pilates · CRM

**CRM en vivo:** `https://TU-PROYECTO.vercel.app` (sin login) · **Datos:** 100 % inventados

## El negocio y el problema

Núcleo Pilates es un estudio boutique de pilates reformer y mat en Pozuelo de Alarcón, con 4 instructoras y unas 150 alumnas activas. La misma alumna aparece en tres sistemas que no se hablan entre sí:

| Fuente | Qué guarda | Cómo identifica a la persona |
|---|---|---|
| App de reservas | Cada clase reservada | Nombre, email, móvil |
| TPV de recepción | Cada bono o producto vendido | Solo email (a veces vacío o distinto) |
| Formulario de clase de prueba (Instagram/WhatsApp) | Cada solicitud de clase de prueba | Nombre y móvil, **sin email** |

El estudio cree que tiene 790 "clientes" (filas). En realidad son **227 personas**. Sin una ficha única no sabe a quién se le acaba el bono esta semana, quién vino a la clase de prueba y nunca volvió, ni a quién puede escribir legalmente. Este CRM junta las tres fuentes bajo un identificador propio (`contact_id`), guarda por qué decidió que dos filas son la misma persona y deja fuera de toda audiencia a quien no ha dado su consentimiento.

## El modelo en un dibujo

```
src_reservas ─┐
src_tpv ──────┼─► contact_source_link ──► contact ◄── interaction
src_prueba ───┘   (qué fila → qué persona,   │ ▲
                   con qué regla)             │ └─ merged_into (el ID fusionado apunta al superviviente)
segment (regla en JSON) ──► segment_members() ──► lista viva, siempre filtrada por consentimiento
```

Detalle completo: [docs/01-modelo-de-datos.md](docs/01-modelo-de-datos.md)

## La regla de identidad, en cinco líneas

1. **Mismo email normalizado:** es la misma persona y se fusiona. Si el nombre y el móvil son distintos, es un email familiar: no se fusiona y pasa a revisión.
2. **Sin email, mismo móvil que un único contacto:** se fusiona.
3. **Mismo móvil en dos contactos con emails distintos:** se fusionan y se marcan. El contacto perdedor queda apuntando al ganador.
4. **Mismo nombre y misma ciudad, sin nada más en común:** no se fusiona. Va a una cola para que decida una persona.
5. **Nada coincide:** contacto nuevo, y se cuenta.

**Recuentos reales (790 filas):** 15 duplicados exactos · **611 por email** (2 de ellas eran emails familiares y no se fusionaron) · **53 por móvil** · **21 marcadas por móvil compartido** (11 fusiones) · **6 en revisión** · **72 sin coincidencia** · **12 sin resolver**.

Comprobado contra la verdad de referencia del generador (`npm run verify`): hay 221 personas reales y el CRM crea 227 contactos. 7 personas quedan partidas en dos contactos (5 de ellas ya están en la cola de revisión) y 1 contacto junta por error a madre e hija.

## Las seis cifras de calidad (en vivo en `/calidad`)

| Cifra | Valor | Qué debería hacer el estudio |
|---|---|---|
| Contactos con email utilizable | 152 de 227 (67,0 %) | Pedir el email en la primera visita a quien vino por la clase de prueba |
| Contactos con consentimiento | 150 de 227 (66,1 %) | Recoger el consentimiento en recepción al vender el bono |
| Duplicados encontrados y unificados | 551 de 778 filas (70,8 %) | Dejar de contar clientes por filas |
| Filas de origen sin resolver | 12 de 790 (1,5 %) | Que el TPV no acepte tickets sin email ni móvil |
| Sin interacción en 24 meses | 3 de 227 (1,3 %) | Última campaña de reactivación y, después, purgar |
| No contactables por ningún canal | 77 de 227 (33,9 %) | Re-permiso a quien tiene email pero no consentimiento |

## Activación

Hay dos segmentos que funcionan: **conversión de la clase de prueba** (53 personas, WhatsApp) y **reactivación tras 9 meses sin venir** (23 personas, email). Hay además un trigger, **bono a punto de caducar**, con un 20 % de grupo de control. Todo está en [docs/02-plan-de-activacion.md](docs/02-plan-de-activacion.md).

## Qué construiría después

1. Un formulario de recepción que capture email y consentimiento al vender el bono. Ataca a la vez las cifras 1, 2 y 4.
2. Fusión asistida en la cola de revisión, comparando además el día y la hora habituales de clase.
3. Envío real de los segmentos y medición frente al grupo de control.

## Cómo está hecho

Next.js + TypeScript + Tailwind · Postgres en Supabase · desplegado en Vercel. Para reproducirlo, sigue [docs/05-despliegue.md](docs/05-despliegue.md) y ejecuta `npm run pipeline` (esquema → carga → resolución → segmentos → verificación). Los tests de normalización se lanzan con `npm test`. Las herramientas de IA usadas y cómo se usaron están en [docs/03-ai-log.md](docs/03-ai-log.md).
