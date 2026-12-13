# Cómo ponerlo en marcha (Supabase + GitHub + Vercel)

Todo es gratis y no pide tarjeta. Calcula unos 30 minutos.

## 1. Cuentas
Crea una cuenta en **GitHub**, **Supabase** y **Vercel**. En Supabase y Vercel entra con "Continue with GitHub", así solo tienes una contraseña.

## 2. Base de datos en Supabase
1. En Supabase, crea un proyecto nuevo (*New project*). Elige la región **West EU (Ireland)** o la más cercana. Guarda la contraseña de la base de datos.
2. Pulsa **Connect** (arriba). Copia dos cadenas de conexión y sustituye `[YOUR-PASSWORD]` por tu contraseña en las dos:
   - **Session pooler** (puerto 5432): la usarán los scripts que ejecutas desde tu ordenador.
   - **Transaction pooler** (puerto 6543): la usará Vercel.
3. En tu ordenador, dentro de la carpeta del proyecto, crea un fichero `.env.local` con esta línea:
   ```
   DATABASE_URL=postgresql://postgres.xxxx:TU-CONTRASEÑA@aws-0-eu-west-1.pooler.supabase.com:5432/postgres
   ```
   Este fichero **nunca** se sube a GitHub (`.gitignore` ya lo excluye).
4. Ejecuta:
   ```
   npm install
   npm test              # tests de normalización
   npm run pipeline      # crea las tablas, carga los CSV, resuelve identidades, crea los segmentos y verifica
   ```
   Al terminar tienes que ver *"src_reservas: 520 filas cargadas"* y el informe de verificación. En Supabase, en el **Table Editor**, verás las tablas con datos.

   Si prefieres hacerlo con clics, pega `supabase/schema.sql` en el **SQL Editor** y pulsa Run. Después ejecuta `npm run data:load`, `npm run resolve` y `npm run seed:segments`.

**Seguridad:** el esquema activa Row Level Security en todas las tablas **sin ninguna política**. Así, la clave pública `anon` de Supabase no puede leer nada. La web solo lee la base de datos desde el servidor, con `DATABASE_URL`, que nunca llega al navegador (`src/lib/db.ts` importa `server-only`).

## 3. Código en GitHub
Crea un repositorio **público** vacío en GitHub, llamado por ejemplo `crm-pilates`. Después, desde la carpeta del proyecto:
```
git remote add origin https://github.com/TU-USUARIO/crm-pilates.git
git push -u origin main
```
El historial de commits ya muestra la construcción paso a paso.

## 4. Web en Vercel
1. En Vercel, ve a **Add New → Project** e importa el repositorio.
2. Antes de pulsar Deploy, abre **Environment Variables** y añade `DATABASE_URL` con la cadena del **Transaction pooler** (puerto 6543).
3. Pulsa Deploy. En un minuto tendrás una dirección `https://….vercel.app`.
4. Si cambias una variable más adelante, hay que volver a desplegar (Deployments → ⋯ → Redeploy).

## 5. Antes de entregar
- [ ] Abre la URL en el móvil, en una ventana privada.
- [ ] Recorre las 4 pantallas (Contactos, una ficha, Segmentos y Calidad) en la web publicada, no en localhost.
- [ ] Guarda un segmento, reábrelo y descarga el CSV. El número de filas debe coincidir con el del botón.
- [ ] Pon la URL real en la primera línea del `README.md`.
- [ ] Rellena las secciones 3 y 4 de `docs/03-ai-log.md`.
- [ ] Graba el vídeo siguiendo `docs/04-guion-video.md`.

## Si grabas el vídeo semanas después
Los datos se generaron con "hoy" = 13/12/2026, y las listas están vivas: con el tiempo, menos bonos estarán a punto de caducar. Para regenerarlos con la fecha del día:
```
DATA_TODAY=2027-01-20 npm run data:generate && npm run pipeline
```
(En Windows, con PowerShell: `$env:DATA_TODAY="2027-01-20"; npm run data:generate; npm run pipeline`.) Después haz commit de los CSV nuevos. Las cifras cambiarán un poco. Actualiza las del README y los documentos con las que muestren `/calidad` y `npm run verify`.
