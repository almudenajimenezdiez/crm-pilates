# AI log

> **BORRADOR. Antes de entregar, reescríbelo con tu voz y con lo que tú hayas hecho.** El brief permite usar toda la IA que quieras, pero exige declararla y poder explicar todo lo construido. Lo que pone aquí es lo que pasó de verdad mientras Claude construía la primera versión. Completa la sección 3 con lo que tú cambies, revises o arregles a partir de ahora, y no te atribuyas nada que no hayas hecho.

**Herramientas:** Claude (Anthropic) para el esquema, el generador de datos, el código de normalización y resolución, las pantallas y el primer borrador de los documentos.

## 1. Lo que pedí y salió bien a la primera

- **Las funciones de normalización**, con sus tests. Incluye los casos feos: `+34`, `0034`, guiones, un teléfono escrito en el campo nombre y la fecha imposible `31/02`. La regla "si no se entiende, devuelve null" se respetó en todas.
- **El esquema SQL** con la forma del club de pádel cambiando los sustantivos, y la tabla de enlace con `UNIQUE(source_name, source_row_id)`.
- **El generador de datos deterministas** con su lista de defectos, y un script de verificación que compara el CRM con la verdad de referencia.

## 2. Lo que se equivocó con total seguridad y cómo se notó

**La fuente de captación estaba mal.** La ficha de Rocío Santos (contacto 3) decía *"Captada por: tpv"*, pero su historial empezaba con una solicitud de clase de prueba, dos meses antes que la primera compra. El código asignaba la captación a la fila que creaba el contacto. Como la pasada de email va antes que la de móvil, el ticket del TPV (que tiene email) creaba el contacto antes que el formulario de prueba (que no tiene email), aunque fuese posterior en el tiempo. Lo detecté mirando la captura de la ficha, no el código. El arreglo fue convertir la captación en un atributo calculado: la fuente de la primera interacción en el tiempo, dentro de la vista `contact_profile`. Lección: el orden de las pasadas no es el orden del tiempo.

**La regla de email exacto fusionaba a madre e hija.** "Mismo email = misma persona" es la regla de alta confianza del brief, pero el propio brief avisa del email familiar. Se añadió una excepción: si coincide el email pero el nombre **y** el móvil son distintos, se crea un contacto aparte y la pareja va a revisión. La verificación demostró que aun así una reserva de la hija se cuela en el contacto de la madre, porque esa fila no tenía móvil y sin móvil no hay forma de ver el conflicto. Lo dejo documentado como límite conocido en lugar de esconderlo.

**La pasada 4 no ve a todas las que debería.** La IA dijo que la cola de revisión "atrapa a las personas que cambiaron de móvil". El script `verify` dijo otra cosa: de 6 personas partidas en dos contactos (sin contar el caso familiar), solo 4 llegan a la cola. Las otras 2 habían dejado la ciudad vacía en el formulario, y la regla exige nombre **y** ciudad. Lo dejo así a propósito, porque comparar solo por nombre traería más homónimas. Pero la cifra real es 4 de 6, no "todas".

**El generador mentía sobre sus propios defectos.** La lista de defectos decía "15 ventas de clientas que solo compran en tienda", pero en el CSV había 2. El generador recortaba el TPV a 147 filas *después* de añadir esas ventas, y se las comía. Se vio al comparar la cifra de `defects_summary.json` con lo que esperaba. Lección: la verdad de referencia también hay que comprobarla.

**Una consulta del panel de calidad era una expresión absurda.** La primera versión de la cifra "filas enlazadas" multiplicaba una subconsulta por cero y le sumaba el recuento real. Daba el número bueno por casualidad. Se reescribió como un `count(*)` simple.

## 3. Lo que he escrito o arreglado yo a mano

*(Rellénalo tú. Ideas: revisar la cola de revisión y decidir cada pareja explicando por qué; cambiar un umbral, como los 120 días de "inactiva" o los 21 días del trigger, y justificarlo; ajustar un texto de la app; desplegar y arreglar lo que falle en Vercel o Supabase.)*

## 4. Algo que ahora entiendo y antes no

*(Rellénalo tú. Por ejemplo: por qué el email no puede ser la clave primaria aunque parezca único, o por qué guardar la regla y no la lista hace que el recuento cambie de un día para otro.)*
