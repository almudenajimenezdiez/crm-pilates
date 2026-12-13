# Defectos inyectados a propósito (verdad de referencia)

Generados por `scripts/generate-data.ts`, que es determinista: con la misma semilla salen siempre los mismos datos. Los recuentos exactos se calculan al generar y están en `defects_summary.json`. La persona real de cada fila está en `ground_truth.csv`, que **no** se carga en la base de datos y solo lo usa `npm run verify`.

| Fichero | Filas | Formato de fecha | Identificadores |
|---|---|---|---|
| reservas.csv | 520 | dd/mm/yyyy HH:MM | nombre, email, móvil |
| tpv.csv | 150 | yyyy-mm-dd HH:MM:SS | solo email |
| prueba.csv | 120 | dd/mm/yyyy | nombre, móvil (sin email) |

- **223 personas reales**, de las que **90 aparecen en más de una fuente**, escritas de forma distinta: "María López" / "MARÍA LÓPEZ" / "Maria Lopez" / espacios dobles; emails en mayúsculas o con espacios; móviles como `600 123 456`, `+34600123456`, `0034 …`, `600-12-34-56` o `(+34) …`.
- **12 personas usan dos emails con el mismo móvil** (19 reservas hechas con el segundo email).
- **2 parejas madre/hija comparten email**, con nombres y móviles distintos.
- **3 homónimas**: una prospecta con el mismo nombre y ciudad que una clienta, pero que es otra persona.
- **3 clientas cambiaron de móvil** entre la clase de prueba y la primera reserva.
- **25 filas con el email vacío**: 15 reservas (tienen móvil) y 10 tickets del TPV (sin ningún otro dato).
- **43 reservas sin móvil.**
- **8 filas con el teléfono escrito en el campo nombre**: 3 reservas y 5 formularios, y 2 de esos formularios además no tienen móvil.
- **2 fechas imposibles** (`31/02/2026`).
- **15 duplicados exactos**: 10 en reservas, 3 en el TPV y 2 en prueba.
- **4 prospectas pidieron la clase de prueba dos veces.**
- **19 ventas de clientas que solo compran en tienda** (solo aparecen en el TPV).
- **25 bonos comprados hace poco y a punto de caducar**, para el trigger de reposición.
- En el TPV, alrededor del 30 % de los importes usan coma decimal (`75,00`) y el resto punto (`75.00`).
