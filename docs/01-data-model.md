# Data model and identity rule

## What a customer is for this business

For Núcleo Pilates a customer is **a person**: the client, or the prospect who has not bought yet. Not a household and not a company. If a mother and her daughter both attend, they are two people, even when they share an email. Prospects and customers live in the same table, `contact`, and are told apart by their lifecycle, not by being kept in separate tables.

## Diagram

```
 ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
 │ src_bookings │  │   src_pos    │  │  src_trial   │   SOURCES: as they arrived, never cleaned
 │ raw_id (PK)  │  │ raw_id (PK)  │  │ raw_id (PK)  │   raw_id = row number; the source system's id
 │ booking_id   │  │ ticket_id    │  │ lead_id      │   (booking_id…) may be repeated
 │ email, phone │  │ customer_    │  │ full_name,   │
 │ client_name  │  │ email        │  │ mobile, city │
 └──────┬───────┘  └──────┬───────┘  └──────┬───────┘
        └────────(source_name, source_row_id)┘
                          │ 1 row → 0..1 link
                          ▼
              ┌────────────────────────┐
              │  contact_source_link   │  LINK: the decision, recorded
              │ link_id (PK)           │  match_pass, match_method, match_score,
              │ contact_id (FK)        │  flagged, previous_contact_id
              │ UNIQUE(source_name,    │
              │        source_row_id)  │
              └───────────┬────────────┘
                          │ N : 1
                          ▼
 ┌──────────────┐   ┌────────────────────────┐   ┌────────────────┐
 │ interaction  │N:1│        contact         │1:N│ contact_merge  │  (added)
 │ contact_id FK├──►│ contact_id (PK, CRM)   │◄──┤ loser, winner  │
 │ occurred_at  │   │ email_norm (UNIQUE)    │   └────────────────┘
 │ type, amount │   │ phone_norm, name_norm  │   ┌────────────────┐
 │ UNIQUE(src,  │   │ lifecycle_stage        │◄──┤identity_review │  (added)
 │   row)       │   │ consent_email/_whatsapp│   │ new, candidate │
 └──────────────┘   │ + date + source        │   └────────────────┘
                    │ merged_into (FK self)  │
                    └────────────────────────┘
 ┌──────────────────────────┐
 │ segment                  │  criteria (JSON) → segment_members(criteria) → live list
 └──────────────────────────┘
```

## Tables, keys and cardinality

| Table | One row is | Primary key | Relationships |
|---|---|---|---|
| `src_bookings` | one class booking, as it arrived | `raw_id` | 0..1 link |
| `src_pos` | one front-desk ticket | `raw_id` | 0..1 link |
| `src_trial` | one trial class request | `raw_id` | 0..1 link |
| `contact` | one person, customer or prospect | `contact_id` (minted by the CRM) | 1:N links, 1:N interactions, `merged_into` → contact |
| `contact_source_link` | one source row resolved into one person | `link_id`, unique `(source_name, source_row_id)` | N:1 contact |
| `interaction` | one class, no-show, cancellation, purchase or trial request | `interaction_id`, unique `(source_name, source_row_id)` | N:1 contact |
| `segment` | one audience rule | `segment_id` | — |
| `contact_merge` *(added)* | one merge | `merge_id` | loser/winner → contact |
| `identity_review` *(added)* | one doubtful pair waiting for a human decision | `review_id` | new/candidate → contact |

**Why I added two tables.** `contact_merge` stores every merge with its rule and date, which is why any merge can be undone with one button. `identity_review` exists because pass 4 does not merge: someone has to decide, and that decision has to be recorded too.

**The pilates-specific layer** (derived attributes in the `contact_profile` view, never typed in by hand): recency, total classes and classes in the last 90 days, no-shows, total spend, value decile, preferred class type, usual day and hour, last class pack and its **estimated expiry date** (5-class pack = 45 days, 10-class pack = 90 days, unlimited monthly = 30 days). The lifecycle is derived as well: *prospect* (never took a class or bought), *lapsed* (no class or purchase in 120 days), *repeat* (2 or more purchases, or 8 or more classes) and *new* (everyone else).

**Sensitive data that is NOT used.** The trial form asks about the person's interest ("back pain", "postnatal"). That is close to health data, so it is only kept as the text of the interaction and is never used for segmentation.

## The identifier

`contact_id` is a number the CRM mints when a person first appears. It belongs to no source system and never changes. Email and mobile are attributes used to find someone, not their key. The data shows why:

- 12 clients use two different emails with the same mobile.
- 2 mother-and-daughter pairs share one email.
- The trial form carries no email at all.

When two contacts turn out to be the same person, the loser **is not deleted**: it keeps `merged_into` pointing at the winner. Anyone opening `/contacts/<old id>` is taken to the survivor. The links keep `previous_contact_id`, which is what makes the merge reversible.

## Normalisation (`src/lib/normalize.ts`, with tests)

- **Email:** trimmed and lowercased. Decision: Gmail dots and +tags are not stripped.
- **Mobile:** spaces, dashes and brackets are stripped; +34, 0034 and 34 are unified as `+34XXXXXXXXX`. If 9 digits starting with 6, 7, 8 or 9 do not remain, the result is null.
- **Name:** no accents, lowercase, spaces collapsed, for comparison only. If it contains digits (someone typed their phone into the name field), the result is null.
- **Dates:** both `dd/mm/yyyy` and `yyyy-mm-dd` are accepted. An impossible date (31/02) gives null.
- **Amounts:** both `75,00` and `75.00` are accepted.
- **General rule:** nothing is guessed. There are 2 impossible dates, 8 phones typed into the name field and 2 forms with neither name nor mobile, and all of them stay null and are counted.

## The identity rule (`scripts/resolve.ts`) and its counts

| Pass | Rule | Confidence | Action | Rows |
|---|---|---|---|---|
| 0 | Exact duplicate of another row in the same source | — | Same contact as the original, no interaction created | 15 |
| 1 | Identical normalised email | High | Automatic merge (if name **and** mobile differ: shared family email, separate contact, sent to review) | 611 (2 shared) |
| 2 | No email: mobile identical to exactly one contact | High | Automatic merge | 53 |
| 3 | Same mobile on contacts with different emails | Medium | Merged and flagged (`flagged`) | 21 rows, 11 merges |
| 4 | Same name + same city, no email or mobile in common | Low | **Not merged**: own contact + review queue | 6 |
| 5 | Nothing matches | — | Own contact | 72 |
| — | No usable identifier at all | — | Unresolved | 12 |
| | **Total** | | | **790** |

How it runs:

- Passes run in order, and a row already resolved is never looked at again.
- Every resolution writes its link row.
- The routine is **idempotent**: the second run reports "778 already resolved, 0 new".
- A merge that was undone by hand is not redone.

## Is it right? Comparison with the ground truth (`npm run verify`)

The data generator records which real person every row belongs to (`data/ground_truth.csv`). That file is never loaded into the database.

- **221 resolvable real people, 227 contacts in the CRM.**
- **7 people split across two contacts:**
  - 3 changed their mobile between the trial class and their first booking, and another 3 never left a mobile in the booking app. Pass 4 catches those cases… **except 2 trial forms where the city was left empty**, which never reach the review queue.
  - 1 is the daughter in a shared family email.
- **1 contact joins two people:** one booking the daughter made with her mother's email and **no mobile**. Without a mobile there is no way to see the conflict.
- **Pass 4 was checked against data:** of the 6 pairs in review, 4 are the same person and 2 are namesakes. Merging on name automatically would have been wrong 1 time in 3.
