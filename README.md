# Núcleo Pilates · CRM

**Live CRM:** `https://YOUR-PROJECT.vercel.app` (no login) · **Data:** 100% invented

## The business and the problem

Núcleo Pilates is a boutique reformer and mat pilates studio in Pozuelo de Alarcón (Madrid), with 4 instructors and about 150 active clients. The same client shows up in three systems that do not talk to each other:

| Source | What it records | How it identifies the person |
|---|---|---|
| Booking app | Every class booked | Name, email, mobile |
| Front-desk POS | Every class pack or product sold | Email only (sometimes empty or different) |
| Trial class form (Instagram/WhatsApp) | Every trial class request | Name and mobile, **no email** |

The studio believes it has 790 "customers" (rows). In fact they are **227 people**. Without a single record it cannot tell whose class pack runs out this week, who came to a trial class and never came back, or whom it may legally contact. This CRM joins the three sources under its own identifier (`contact_id`), records why it decided two rows are the same person, and keeps anyone without consent out of every audience.

## The model in one picture

```
src_bookings ─┐
src_pos ──────┼─► contact_source_link ──► contact ◄── interaction
src_trial ────┘   (which row → which person,  │ ▲
                   by which rule)             │ └─ merged_into (a merged ID points at the survivor)
segment (rule as JSON) ──► segment_members() ──► live list, always filtered by consent
```

Full detail: [docs/01-data-model.md](docs/01-data-model.md)

## The identity rule in five lines

1. **Same normalised email:** same person, merged. If the name and the mobile both differ, it is a shared family email: not merged, sent to review.
2. **No email, same mobile as exactly one contact:** merged.
3. **Same mobile on two contacts with different emails:** merged and flagged. The losing contact stays, pointing at the winner.
4. **Same name and same city, nothing else in common:** not merged. Goes to a queue for a human to decide.
5. **Nothing matches:** new contact, and counted.

**Real counts (790 rows):** 15 exact duplicates · **611 on email** (2 of them shared family emails, not merged) · **53 on mobile** · **21 flagged on a shared mobile** (11 merges) · **6 queued for review** · **72 with no match** · **12 unresolved**.

Checked against the generator's ground truth (`npm run verify`): there are 221 real people and the CRM creates 227 contacts. 7 people remain split across two contacts (5 of them are already in the review queue), and 1 contact wrongly joins a mother and her daughter.

## The six quality numbers (live at `/quality`)

| Number | Value | What the studio should do |
|---|---|---|
| Contacts with a usable email | 152 of 227 (67.0%) | Ask trial-class visitors for their email at their first visit |
| Contacts with consent | 150 of 227 (66.1%) | Collect consent at the front desk when selling a class pack |
| Duplicates found and merged | 551 of 778 rows (70.8%) | Stop counting customers by rows |
| Source rows left unresolved | 12 of 790 (1.5%) | Make the POS refuse tickets with neither email nor mobile |
| No interaction in 24 months | 3 of 227 (1.3%) | One last reactivation campaign, then purge |
| Reachable on no channel | 77 of 227 (33.9%) | Re-permission whoever has an email but no consent |

## Activation

Two segments work end to end: **trial class conversion** (53 people, WhatsApp) and **reactivation after 9 months away** (23 people, email). There is also a trigger, **class pack about to expire**, with a 20% control group. All of it is in [docs/02-activation-plan.md](docs/02-activation-plan.md).

## What I would build next

1. A front-desk form that captures email and consent when a class pack is sold. It improves numbers 1, 2 and 4 at once.
2. Assisted merging in the review queue that also compares the usual class day and time.
3. Actually sending the segments and measuring them against the control group.

## How it is built

Next.js + TypeScript + Tailwind · Postgres on Supabase · deployed on Vercel. To reproduce it, follow [docs/05-deployment.md](docs/05-deployment.md) and run `npm run pipeline` (schema → load → resolve → segments → verify). The normalisation tests run with `npm test`. The AI tools used, and how they were used, are in [docs/03-ai-log.md](docs/03-ai-log.md).
