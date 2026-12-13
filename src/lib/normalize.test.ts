// Tests for the normalisation functions:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { normEmail, normPhone, normName, displayName, normDate, normAmount, normYesNo } from "./normalize";

test("email: trims and lowercases", () => {
  assert.equal(normEmail("  Maria.Lopez@EXAMPLE.com "), "maria.lopez@example.com");
  assert.equal(normEmail("ana+pilates@example.org"), "ana+pilates@example.org"); // +tag is kept (decision)
});
test("email: empty or broken returns null", () => {
  assert.equal(normEmail(""), null);
  assert.equal(normEmail("   "), null);
  assert.equal(normEmail("maria@@example.com"), null);
  assert.equal(normEmail("maria example.com"), null);
});

test("phone: every Spanish format ends up the same", () => {
  for (const p of ["600123456", "600 123 456", "+34 600 123 456", "+34600123456", "0034 600123456", "600-12-34-56", "(+34) 600123456", "34600123456"]) {
    assert.equal(normPhone(p), "+34600123456", p);
  }
});
test("phone: anything that is not a Spanish mobile returns null", () => {
  assert.equal(normPhone(""), null);
  assert.equal(normPhone("60012345"), null);          // 8 digits
  assert.equal(normPhone("+44 7700 900123"), null);   // another country: not invented
  assert.equal(normPhone("María López"), null);
  assert.equal(normPhone("500123456"), null);         // does not start with 6/7/8/9
});

test("name: comparable without accents, capitals or double spaces", () => {
  assert.equal(normName("María López"), "maria lopez");
  assert.equal(normName("MARÍA LÓPEZ"), "maria lopez");
  assert.equal(normName("  maria   lopez "), "maria lopez");
});
test("name: a phone typed into the name field does NOT become anything", () => {
  assert.equal(normName("600 123 456"), null);
  assert.equal(normName(""), null);
  assert.equal(displayName("+34 600123456"), null);
});
test("display name: fixes ALL CAPS but keeps accents", () => {
  assert.equal(displayName("MARÍA LÓPEZ GARCÍA"), "María López García");
  assert.equal(displayName("  Íñigo  Ruiz "), "Íñigo Ruiz");
});

test("dates: both formats give the same date", () => {
  assert.equal(normDate("05/03/2026"), "2026-03-05T00:00:00");
  assert.equal(normDate("2026-03-05"), "2026-03-05T00:00:00");
  assert.equal(normDate("05/03/2026 19:30"), "2026-03-05T19:30:00");
  assert.equal(normDate("2026-03-05 19:30:12"), "2026-03-05T19:30:12");
});
test("dates: impossible or ambiguous ones return null", () => {
  assert.equal(normDate("31/02/2026 19:00"), null);
  assert.equal(normDate("5/3/26"), null);
  assert.equal(normDate("yesterday"), null);
  assert.equal(normDate(""), null);
});

test("amounts: decimal comma or point", () => {
  assert.equal(normAmount("75,00"), 75);
  assert.equal(normAmount("140.00"), 140);
  assert.equal(normAmount("12"), 12);
  assert.equal(normAmount("1.234,50"), null);
  assert.equal(normAmount("free"), null);
});

test("yes/no: empty is not a yes", () => {
  assert.equal(normYesNo("Yes"), true);
  assert.equal(normYesNo("Sí"), true);
  assert.equal(normYesNo("no"), false);
  assert.equal(normYesNo(""), null);
  assert.equal(normYesNo("maybe"), null);
});
