# Video script (3 minutes)

Record your screen with the site published on Vercel (not localhost). Rehearse it once. Point 3 has to be said **with the code closed**.

## 1 · The business and the problem (0:00–0:20)

*Screen: Home.*

"Núcleo Pilates is a pilates studio with three systems that do not talk to each other: the booking app, the front-desk till and the trial class form on Instagram. It has 790 rows of 'customers', but they are 227 people. Without one record per person it does not know whose class pack is running out, or whom it may legally contact."

## 2 · One person, three sources (0:20–1:10)

*Screen: Contacts → open a contact with all three sources. For example #3; to find others, look for "Sources: bookings · pos · trial" on the record.*

- "This is her `contact_id`. The CRM mints it, and it is neither her email nor her mobile."
- Point at the timeline: "A trial class request, which came from the form and had no email. Purchases from the till, which only carry an email. And her bookings. All on one line."
- Point at the source rows table: "Every row as it arrived: the name in capitals, the email with stray spaces, the mobile with +34 or with dashes. And next to it, the pass and the method that joined it. That is how, six weeks from now, I can still answer why I think these are the same person."
- Point at consent: "Yes to email since this date, from the booking app; yes to WhatsApp, from the trial form."

## 3 · The identity rule, from memory (1:10–2:10)

*Screen: Data quality, on the passes table. Say it in your own words:*

"First I normalise: email lowercased and trimmed, mobile to +34 and nine digits, name without accents, for comparison only. If something cannot be understood it stays null; I do not guess.

Then five passes, strongest signal first:

1. Same email: merged. 611 rows.
2. No email, same mobile as exactly one contact: merged. 53 rows.
3. The same mobile on two contacts with different emails, like a client who uses her work email and her personal one: merged, but flagged. 11 merges.
4. Same name and same city with nothing else in common: **not** merged. It goes to this queue and a person decides.
5. Everything else: a new contact.

What do I refuse to merge? On name. Of the 6 pairs in the queue, 2 are namesakes: two different Celia Hernández Cortés in Pozuelo. Merging on name would have been wrong one time in three. And I do not merge a mother and daughter who share an email when the name and the mobile do not match."

*(Optional, if you have time: click "Different people" on a namesake pair.)*

## 4 · One quality number and what to do about it (2:10–2:50)

*Screen: the six numbers.*

"33.9% of contacts, 77 out of 227, cannot be reached on any channel. And 12 till tickets have neither an email nor a mobile. The recommendation is cheap: the front desk should ask for an email and consent when selling a class pack. That moves the first, second and fourth numbers at once."

## Close (2:50–3:00)

*Screen: Segments → "Trigger: class pack about to expire".*

"And this is what the studio can do on Monday: 12 clients whose pack is about to run out, 2 of them in a control group. I save the rule, not the list: tomorrow the number will be different."
