# Activation plan

All three audiences are stored as **rules**, in the `segment` table with their criteria as JSON. They are recomputed every time they are opened at `/segments`. Channel consent **is not a criterion**: the SQL function `segment_members()` always applies it, at the bottom of the query, and there is no way to bypass it from the interface. The figures are from 13/12/2026 and will change, because the lists are live.

---

## Segment 1 · Trial class conversion

**Row of the brief's activation menu:** *Prospect with consent who never bought → conversion sequence.*

| | |
|---|---|
| Rule | `{"channel":"whatsapp","lifecycle":["prospect"],"never_bought":true,"acquisition_source":"trial"}` |
| Who enters | People who asked for a trial class, accepted WhatsApp messages and have never bought or attended a paid class |
| Today | **53 people** (another 21 match the rule but did not accept WhatsApp or have no valid mobile, so they are kept out) |
| Channel | WhatsApp, because it is the only contact detail they left |
| Action | A message from the instructor 3 days after the trial, offering a **3-class welcome pack at a reduced price**. This is the only audience where a discount is justified, because they are not paying anything yet |
| Export | `contact_id, first_name, mobile`. Nothing else |

## Segment 2 · Reactivation after 9 months away

**Row of the brief's activation menu:** *Consented, no interaction in nine months → reactivation.*

| | |
|---|---|
| Rule | `{"channel":"email","lifecycle":["lapsed"],"min_recency_days":270}` |
| Who enters | Former clients with email consent and 270 or more days without a class or a purchase |
| Today | **23 people** (another 16 match the rule but have no email consent, so they are kept out) |
| Action | 2 emails, 10 days apart: "We've kept your spot in your Tuesday 7 pm class". The day and time come from their preferred slot, which the CRM computes |
| Stop and suppression | If they neither open nor book after the second email, they leave this sequence for 12 months. If they unsubscribe, consent = false |
| Export | `contact_id, first_name, email` |

## Trigger (journey) · Class pack about to expire

**Row of the brief's activation menu:** *Bought a product with a known replacement cycle → replenishment reminder.* In a pilates studio this is the easiest sale there is: the pack expires no matter what.

| | |
|---|---|
| **Event that starts it** | The estimated expiry date of the client's last class pack (purchase + 45 days for the 5-class pack, + 90 for the 10-class pack, + 30 for unlimited monthly) falls within the next 21 days. Evaluated daily |
| **Who enters** | Any contact with email consent whose last pack expires in ≤ 21 days. Rule: `{"channel":"email","pack_expires_within_days":21,"control_pct":20}` |
| **Who is excluded** | No email consent (always filtered by the database). Anyone who already bought a newer pack (they drop out on their own, because the expiry date becomes the new pack's). Anyone who got this same reminder in the last 30 days (this rule would apply at send time; I did not build it because the project sends nothing) |
| **Control group** | 20% of those who enter, chosen deterministically from `contact_id`: the same contact always lands in the same group. It **does not receive the reminder** and is not exported. It is 20% rather than 10% because the base is small: with 10%, today's control group would be empty |
| Today | **12 people**: 10 receive the reminder and 2 are in the control group. Another 13 match the rule but have no consent |
| Action | Email "You have X days left on your pack: renew and book your usual slot". No discount |
| **How we would know it worked** | Pack repurchase rate in the following 21 days, reminded group versus control group. If there is no difference, the reminder adds nothing and is switched off. With such a small volume, several months have to accumulate before drawing a conclusion |

## Why the export carries so little

The CSV only carries `contact_id` (to match results back later), the first name (to greet) and the channel address. No spend, history, city or other channel. A sending tool needs nothing more, and every extra column is personal data leaving the CRM for no reason. The count on the download button matches the number of rows in the CSV.
