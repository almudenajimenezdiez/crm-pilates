# Plan de activación

Las tres audiencias están guardadas como **reglas**, en la tabla `segment` y con sus criterios en JSON. Se recalculan cada vez que se abren en `/segmentos`. El consentimiento del canal **no es un criterio**: lo aplica siempre la función SQL `segment_members()`, al final de la consulta, y desde la interfaz no hay forma de saltárselo. Las cifras son del 13/12/2026 y cambiarán, porque las listas están vivas.

---

## Segmento 1 · Conversión de la clase de prueba

**Fila del menú de activación del brief:** *Prospect with consent who never bought → conversion sequence.*

| | |
|---|---|
| Regla | `{"channel":"whatsapp","lifecycle":["prospecto"],"never_bought":true,"acquisition_source":"prueba"}` |
| Quién entra | Personas que pidieron una clase de prueba, aceptaron recibir WhatsApp y nunca han comprado ni han ido a una clase de pago |
| Hoy | **53 personas** (otras 21 cumplen la regla pero no aceptaron WhatsApp o no tienen móvil válido, así que quedan fuera) |
| Canal | WhatsApp, porque es el único dato de contacto que dejaron |
| Acción | Mensaje de la instructora a los 3 días de la prueba con un **bono de bienvenida de 3 clases a precio reducido**. Es la única audiencia donde un descuento está justificado, porque todavía no pagan nada |
| Exportación | `contact_id, nombre, movil`. Nada más |

## Segmento 2 · Reactivación tras 9 meses sin venir

**Fila del menú de activación del brief:** *Consented, no interaction in nine months → reactivation.*

| | |
|---|---|
| Regla | `{"channel":"email","lifecycle":["inactiva"],"min_recency_days":270}` |
| Quién entra | Exalumnas con consentimiento de email que llevan 270 días o más sin clase ni compra |
| Hoy | **23 personas** (otras 16 cumplen la regla pero no tienen consentimiento de email, así que quedan fuera) |
| Acción | 2 emails con 10 días de separación: "Te guardamos sitio en tu clase de los martes a las 19:00". El día y la hora salen de su franja preferida, que el CRM calcula |
| Parada y supresión | Si no abre ni reserva tras el segundo email, sale de esta secuencia durante 12 meses. Si se da de baja, consentimiento = false |
| Exportación | `contact_id, nombre, email` |

## Trigger (journey) · Bono a punto de caducar

**Fila del menú de activación del brief:** *Bought a product with a known replacement cycle → replenishment reminder.* En un estudio de pilates es la venta más fácil que hay: el bono caduca sí o sí.

| | |
|---|---|
| **Evento que lo inicia** | La fecha estimada de caducidad de su último bono (compra + 45 días para el de 5 clases, + 90 para el de 10, + 30 para la mensualidad) entra en los próximos 21 días. Se evalúa cada día |
| **Quién entra** | Cualquier contacto con consentimiento de email cuyo último bono caduque en ≤ 21 días. Regla: `{"channel":"email","bono_expires_within_days":21,"control_pct":20}` |
| **Quién queda excluido** | Sin consentimiento de email (lo filtra siempre la base de datos). Quien ya compró un bono más reciente (desaparece solo, porque la fecha de caducidad pasa a ser la del bono nuevo). Quien recibió este mismo aviso en los últimos 30 días (esta regla se aplicaría en el envío: no la he construido porque el proyecto no envía nada) |
| **Grupo de control** | El 20 % de los que entran, elegido de forma determinista por `contact_id`: el mismo contacto cae siempre en el mismo grupo. **No recibe el aviso** y no se exporta. Es un 20 % y no un 10 % porque la base es pequeña: con un 10 % el grupo de control hoy estaría vacío |
| Hoy | **12 personas**: 10 reciben el aviso y 2 van al grupo de control. Otras 13 cumplen la regla pero no tienen consentimiento |
| Acción | Email "Te quedan X días de bono: renueva y reserva tu franja de siempre". Sin descuento |
| **Cómo sabríamos que funciona** | Tasa de recompra de bono en los 21 días siguientes, en el grupo que recibe el aviso frente al grupo de control. Si no hay diferencia, el aviso no aporta nada y se apaga. Con un volumen tan pequeño hay que acumular varios meses antes de concluir |

## Por qué la exportación lleva tan poco

El CSV lleva solo `contact_id` (para cruzar los resultados después), el nombre de pila (para saludar) y la dirección del canal. No lleva el gasto, el historial, la ciudad ni el otro canal. A una herramienta de envío no le hace falta nada más, y cada columna de más es un dato personal que sale del CRM sin motivo. El recuento del botón de descarga coincide con el número de filas del CSV.
