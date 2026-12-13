/**
 * Normalización: funciones puras. Reciben el valor tal y como llegó y
 * devuelven un valor comparable, o null si no se puede usar.
 * Regla de oro: NUNCA adivinan. Si algo no se entiende, devuelven null.
 */

/** Email: quitar espacios y pasar a minúsculas. Decisión: NO quitamos los
 * puntos ni los +etiquetas de Gmail; dos direcciones distintas se tratan
 * como distintas aunque lleguen al mismo buzón. */
export function normEmail(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const e = raw.trim().toLowerCase();
  if (e === "") return null;
  // forma mínima: algo@algo.tld, sin espacios ni dos arrobas
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e)) return null;
  return e;
}

/** Móvil o fijo español: se quitan espacios, guiones, puntos y paréntesis;
 * el prefijo (+34 / 0034 / 34) se unifica a +34. Si no quedan exactamente
 * 9 cifras empezando por 6, 7, 8 o 9, devuelve null. */
export function normPhone(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let s = raw.trim();
  if (s === "") return null;
  if (/[a-z]/i.test(s)) return null;           // letras: no es un teléfono
  s = s.replace(/[\s\-.()]/g, "");
  if (s.startsWith("+34")) s = s.slice(3);
  else if (s.startsWith("0034")) s = s.slice(4);
  else if (s.startsWith("+")) return null;      // otro país: no lo inventamos
  else if (s.length === 11 && s.startsWith("34")) s = s.slice(2);
  if (!/^[6789]\d{8}$/.test(s)) return null;
  return "+34" + s;
}

/** Quita tildes y diacríticos (María -> Maria). */
export function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Nombre para COMPARAR (no para mostrar): recorta, colapsa espacios,
 * minúsculas, sin tildes. Si el campo contiene cifras (p. ej. alguien
 * escribió su teléfono en el nombre) devuelve null: no lo arreglamos. */
export function normName(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim().replace(/\s+/g, " ");
  if (s === "") return null;
  if (/\d/.test(s)) return null;
  return stripAccents(s).toLowerCase();
}

/** Nombre para MOSTRAR: recorta, colapsa espacios y pasa a "Tipo Título"
 * solo si venía todo en mayúsculas o todo en minúsculas. Conserva tildes. */
export function displayName(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim().replace(/\s+/g, " ");
  if (s === "" || /\d/.test(s)) return null;
  if (s === s.toUpperCase() || s === s.toLowerCase()) {
    return s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_m, sp, c) => sp + c.toUpperCase());
  }
  return s;
}

/** Divide un nombre completo en nombre + apellidos (primera palabra / resto). */
export function splitName(display: string | null): { first: string | null; last: string | null } {
  if (!display) return { first: null, last: null };
  const [first, ...rest] = display.split(" ");
  return { first, last: rest.length ? rest.join(" ") : null };
}

/** Ciudad para comparar. */
export function normCity(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim().replace(/\s+/g, " ");
  return s === "" ? null : stripAccents(s).toLowerCase();
}

function validDate(y: number, m: number, d: number, hh = 0, mi = 0, ss = 0): Date | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mi > 59 || ss > 59) return null;
  // Hora local de Madrid: se guarda como fecha UTC aproximando +01:00 (sin adivinar el horario de verano)
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mi, ss));
  // 31/02 no existe: Date lo convertiría en 03/03, así que lo comprobamos
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

/** Fecha en dd/mm/yyyy[ HH:MM] o yyyy-mm-dd[ HH:MM[:SS]]. Cualquier otra
 * cosa (o una fecha imposible como 31/02) devuelve null. Devuelve la hora
 * local de Madrid como cadena ISO sin zona, que Postgres interpreta en
 * Europe/Madrid. */
export function normDate(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim();
  let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/);
  if (m) {
    const dt = validDate(+m[3], +m[2], +m[1], +(m[4] ?? 0), +(m[5] ?? 0));
    return dt ? iso(dt) : null;
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    const dt = validDate(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
    return dt ? iso(dt) : null;
  }
  return null;
}
function iso(d: Date) { return d.toISOString().slice(0, 19); }

/** Importe en euros: acepta "75.00", "75,00" y "75". Rechaza "1.234,50"
 * ambiguos con más de un separador y cualquier texto. */
export function normAmount(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const s = raw.trim().replace(/\s?€$/, "");
  if (!/^\d+([.,]\d{1,2})?$/.test(s)) return null;
  return Number(s.replace(",", "."));
}

/** Sí / no de un formulario. Vacío o cualquier otra cosa = null (no es un sí). */
export function normYesNo(raw: string | null | undefined): boolean | null {
  if (raw == null) return null;
  const s = stripAccents(raw.trim().toLowerCase());
  if (["si", "s", "yes", "true", "1"].includes(s)) return true;
  if (["no", "n", "false", "0"].includes(s)) return false;
  return null;
}
