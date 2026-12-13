// Tests de las funciones de normalización:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { normEmail, normPhone, normName, displayName, normDate, normAmount, normYesNo } from "./normalize";

test("email: recorta y pasa a minúsculas", () => {
  assert.equal(normEmail("  Maria.Lopez@EXAMPLE.com "), "maria.lopez@example.com");
  assert.equal(normEmail("ana+pilates@example.org"), "ana+pilates@example.org"); // +etiqueta se conserva (decisión)
});
test("email: vacío o roto devuelve null", () => {
  assert.equal(normEmail(""), null);
  assert.equal(normEmail("   "), null);
  assert.equal(normEmail("maria@@example.com"), null);
  assert.equal(normEmail("maria example.com"), null);
});

test("teléfono: todos los formatos españoles acaban igual", () => {
  for (const p of ["600123456", "600 123 456", "+34 600 123 456", "+34600123456", "0034 600123456", "600-12-34-56", "(+34) 600123456", "34600123456"]) {
    assert.equal(normPhone(p), "+34600123456", p);
  }
});
test("teléfono: lo que no es un móvil español devuelve null", () => {
  assert.equal(normPhone(""), null);
  assert.equal(normPhone("60012345"), null);          // 8 cifras
  assert.equal(normPhone("+44 7700 900123"), null);   // otro país: no se inventa
  assert.equal(normPhone("María López"), null);
  assert.equal(normPhone("500123456"), null);         // no empieza por 6/7/8/9
});

test("nombre: comparable sin tildes ni mayúsculas ni espacios dobles", () => {
  assert.equal(normName("María López"), "maria lopez");
  assert.equal(normName("MARÍA LÓPEZ"), "maria lopez");
  assert.equal(normName("  maria   lopez "), "maria lopez");
});
test("nombre: un teléfono en el campo nombre NO se convierte en nada", () => {
  assert.equal(normName("600 123 456"), null);
  assert.equal(normName(""), null);
  assert.equal(displayName("+34 600123456"), null);
});
test("nombre para mostrar: arregla TODO MAYÚSCULAS pero conserva tildes", () => {
  assert.equal(displayName("MARÍA LÓPEZ GARCÍA"), "María López García");
  assert.equal(displayName("  Íñigo  Ruiz "), "Íñigo Ruiz");
});

test("fechas: los dos formatos dan la misma fecha", () => {
  assert.equal(normDate("05/03/2026"), "2026-03-05T00:00:00");
  assert.equal(normDate("2026-03-05"), "2026-03-05T00:00:00");
  assert.equal(normDate("05/03/2026 19:30"), "2026-03-05T19:30:00");
  assert.equal(normDate("2026-03-05 19:30:12"), "2026-03-05T19:30:12");
});
test("fechas: imposibles o ambiguas devuelven null", () => {
  assert.equal(normDate("31/02/2026 19:00"), null);
  assert.equal(normDate("5/3/26"), null);
  assert.equal(normDate("ayer"), null);
  assert.equal(normDate(""), null);
});

test("importes: coma o punto decimal", () => {
  assert.equal(normAmount("75,00"), 75);
  assert.equal(normAmount("140.00"), 140);
  assert.equal(normAmount("12"), 12);
  assert.equal(normAmount("1.234,50"), null);
  assert.equal(normAmount("gratis"), null);
});

test("sí/no: vacío no es un sí", () => {
  assert.equal(normYesNo("Sí"), true);
  assert.equal(normYesNo("no"), false);
  assert.equal(normYesNo(""), null);
  assert.equal(normYesNo("quizá"), null);
});
