# Guion del vídeo (3 minutos)

Graba la pantalla con la web publicada en Vercel (no la de localhost). Ensáyalo una vez. El punto 3 lo tienes que decir **sin el código abierto**.

## 1 · El negocio y el problema (0:00–0:20)

*Pantalla: Inicio.*

"Núcleo Pilates es un estudio de pilates con tres sistemas que no se hablan: la app de reservas, el TPV de recepción y el formulario de clase de prueba de Instagram. Tiene 790 filas de 'clientes', pero son 227 personas. Sin una ficha única no sabe a quién se le acaba el bono ni a quién puede escribir legalmente."

## 2 · Una persona, tres fuentes (0:20–1:10)

*Pantalla: Contactos → busca un contacto con las tres fuentes. Por ejemplo, el #3; para encontrar otros, en la ficha mira "Fuentes: prueba · reservas · tpv".*

- "Este es su `contact_id`. Lo crea el CRM y no es ni su email ni su móvil."
- Señala el historial: "Clase de prueba en julio, que vino del formulario y no tenía email. Compras del TPV, que solo traen email. Y sus reservas. Todo en una línea."
- Señala la tabla de filas de origen: "Cada fila como llegó: el nombre en mayúsculas, el email con espacios, el móvil con +34 o con guiones. Y al lado, la pasada y el método que la unieron. Así puedo contestar dentro de seis semanas por qué creo que son la misma persona."
- Señala el consentimiento: "Sí a email desde tal fecha, que vino de la app; sí a WhatsApp, que vino del formulario."

## 3 · La regla de identidad, de memoria (1:10–2:10)

*Pantalla: Calidad de datos, en la tabla de pasadas. Dilo con tus palabras:*

"Primero normalizo: email en minúsculas y sin espacios, móvil a +34 y nueve cifras, nombre sin tildes solo para comparar. Si algo no se entiende, se queda en null; no adivino.

Luego cinco pasadas, de la señal más fuerte a la más débil:

1. Mismo email: se fusiona. 611 filas.
2. Sin email, mismo móvil que un único contacto: se fusiona. 53 filas.
3. El mismo móvil en dos contactos con emails distintos, como una alumna que usa el email del trabajo y el personal: se fusionan, pero se marcan. 11 fusiones.
4. Mismo nombre y misma ciudad sin nada más en común: **no** se fusiona. Va a esta cola y lo decide una persona.
5. El resto: contacto nuevo.

¿Qué me niego a fusionar? Por nombre. De las 6 parejas de la cola, 2 son homónimas: dos Celias Hernández Cortés distintas en Pozuelo. Fusionar por nombre habría fallado una de cada tres veces. Y tampoco fusiono a una madre y una hija que comparten email cuando el nombre y el móvil no cuadran."

*(Opcional, si vas bien de tiempo: pulsa "Son personas distintas" en una pareja de homónimas.)*

## 4 · Una cifra de calidad y qué hacer (2:10–2:50)

*Pantalla: las seis cifras.*

"Un 33,9 % de los contactos, 77 de 227, no se pueden contactar por ningún canal. Y 12 tickets del TPV no tienen ni email ni móvil. La recomendación es barata: que recepción pida email y consentimiento al vender el bono. Eso sube a la vez la primera, la segunda y la cuarta cifra."

## Cierre (2:50–3:00)

*Pantalla: Segmentos → "Trigger: bono a punto de caducar".*

"Y esto es lo que el estudio puede hacer el lunes: 12 alumnas a las que se les acaba el bono, 2 de ellas en grupo de control. Guardo la regla, no la lista: mañana el número será otro."
