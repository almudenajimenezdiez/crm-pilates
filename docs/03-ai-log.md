# AI log

> **DRAFT. Before you hand it in, rewrite it in your own voice, with what you did yourself.** The brief allows any amount of AI, but you must declare it and be able to explain everything that was built. What is written here is what really happened while Claude built the first version. Fill in section 3 with what you change, review or fix from now on, and do not claim anything you did not do.

**Tools:** Claude (Anthropic) for the schema, the data generator, the normalisation and resolution code, the screens and the first draft of the documents. It also translated the whole project from Spanish to English.

## 1. What I asked for and got straight away

- **The normalisation functions**, with their tests. Including the ugly cases: `+34`, `0034`, dashes, a phone typed into the name field and the impossible date `31/02`. The rule "if it cannot be understood, return null" held in every one of them.
- **The SQL schema**, with the padel club's shape and this business's nouns, and the link table with `UNIQUE(source_name, source_row_id)`.
- **The deterministic data generator** with its defect list, plus a verification script that compares the CRM with the ground truth.

## 2. What it got confidently wrong and how it was caught

**The acquisition source was wrong.** Rocío Santos's record (contact 3) said *"Acquired via: POS"*, but her timeline started with a trial class request, two months before her first purchase. The code assigned acquisition to whichever row created the contact. Because the email pass runs before the mobile pass, the POS ticket (which has an email) created the contact before the trial form (which has none), even though it came later in time. It was caught by looking at a screenshot of the record, not the code. The fix was to make acquisition a derived attribute: the source of the first interaction in time, inside the `contact_profile` view. Lesson: the order of the passes is not the order of time.

**The exact-email rule merged a mother and her daughter.** "Same email = same person" is the brief's high-confidence rule, but the brief itself warns about family addresses. An exception was added: if the email matches but the name **and** the mobile differ, a separate contact is created and the pair goes to review. Verification showed that even so, one of the daughter's bookings still lands on her mother's contact, because that row had no mobile, and without a mobile there is no way to see the conflict. I document it as a known limit instead of hiding it.

**Pass 4 does not see everyone it should.** The AI said the review queue "catches the people who changed their mobile". The `verify` script said otherwise: of 6 people split across two contacts (leaving the family case aside), only 4 reach the queue. The other 2 left the city empty on the form, and the rule needs name **and** city. I left it that way on purpose, because comparing on name alone would bring in more namesakes. But the real figure is 4 out of 6, not "all of them".

**The generator lied about its own defects.** The defect list said "15 sales to shop-only customers", but the CSV had 2. The generator trimmed the POS to 147 rows *after* adding those sales, and so it swallowed them. It was caught by comparing the figure in `defects_summary.json` with what I expected. Lesson: the ground truth needs checking too.

**One quality panel query was nonsense.** The first version of the "linked rows" figure multiplied a subquery by zero and added the real count to it. It gave the right number by accident. It was rewritten as a plain `count(*)`.

## 3. What I wrote or fixed by hand

*(Fill this in yourself. Ideas: work through the review queue and decide each pair, explaining why; change a threshold, such as the 120 days for "lapsed" or the 21 days of the trigger, and justify it; adjust a text in the app; deploy and fix whatever breaks on Vercel or Supabase.)*

## 4. One thing I now understand that I did not before

*(Fill this in yourself. For example: why the email cannot be the primary key even though it looks unique, or why saving the rule instead of the list makes the count change from one day to the next.)*
