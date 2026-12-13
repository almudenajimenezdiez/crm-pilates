# Getting it running (Supabase + GitHub + Vercel)

Everything is free and no credit card is needed. Allow about 30 minutes.

## 1. Accounts
Create accounts on **GitHub**, **Supabase** and **Vercel**. On Supabase and Vercel, sign in with "Continue with GitHub" so there is only one password.

## 2. Database on Supabase
1. On Supabase, create a new project (*New project*). Pick the **West EU (Ireland)** region, or the closest one. Save the database password.
2. Click **Connect** (at the top). Copy two connection strings and replace `[YOUR-PASSWORD]` with your password in both:
   - **Session pooler** (port 5432): used by the scripts you run on your own computer.
   - **Transaction pooler** (port 6543): used by Vercel.
3. On your computer, inside the project folder, create a file called `.env.local` with this line:
   ```
   DATABASE_URL=postgresql://postgres.xxxx:YOUR-PASSWORD@aws-0-eu-west-1.pooler.supabase.com:5432/postgres
   ```
   This file is **never** pushed to GitHub (`.gitignore` already excludes it).
4. Run:
   ```
   npm install
   npm test              # normalisation tests
   npm run pipeline      # creates the tables, loads the CSVs, resolves identities, creates the segments and verifies
   ```
   At the end you should see *"src_bookings: 520 rows loaded"* and the verification report. In Supabase's **Table Editor** you will see the tables with data.

   If you prefer clicking: paste `supabase/schema.sql` into the **SQL Editor** and press Run. Then run `npm run data:load`, `npm run resolve` and `npm run seed:segments`.

**Security:** the schema turns on Row Level Security on every table **with no policies at all**. That way Supabase's public `anon` key cannot read anything. The site only reads the database from the server, through `DATABASE_URL`, which never reaches the browser (`src/lib/db.ts` imports `server-only`).

## 3. Code on GitHub
The repository already exists: `almudenajimenezdiez/crm-pilates`. It was created **private**, and the brief asks for it to be public. To change that: Settings → General → "Danger Zone" at the bottom → Change visibility → Public. The commit history already shows the build step by step.

## 4. Site on Vercel
1. On Vercel, go to **Add New → Project** and import the repository.
2. Before clicking Deploy, open **Environment Variables** and add `DATABASE_URL` with the **Transaction pooler** string (port 6543).
3. Click Deploy. A minute later you will have a `https://….vercel.app` address.
4. If you change a variable later, you need to deploy again (Deployments → ⋯ → Redeploy).

## 5. Before you hand in
- [ ] Open the URL on your phone, in a private window.
- [ ] Click through the 4 screens (Contacts, one record, Segments and Data quality) on the live site, not on localhost.
- [ ] Save a segment, reopen it and download the CSV. The number of rows must match the one on the button.
- [ ] Put the real URL on the first line of `README.md`.
- [ ] Fill in sections 3 and 4 of `docs/03-ai-log.md`.
- [ ] Record the video following `docs/04-video-script.md`.

## If you record the video weeks later
The data was generated with "today" = 13/12/2026, and the lists are live: as time passes, fewer packs will be about to expire. To regenerate it with that day's date:
```
DATA_TODAY=2027-01-20 npm run data:generate && npm run pipeline
```
(On Windows, in PowerShell: `$env:DATA_TODAY="2027-01-20"; npm run data:generate; npm run pipeline`.) Then commit the new CSVs. The figures will shift a little. Update the ones in the README and the documents with what `/quality` and `npm run verify` show.
