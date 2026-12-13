/**
 * Normalisation: pure functions. They take the value exactly as it arrived
 * and return a comparable value, or null if it cannot be used.
 * Golden rule: they NEVER guess. If something cannot be understood, null.
 */

/** Email: trim and lowercase. Decision: we do NOT strip Gmail dots or
 * +tags; two different addresses are treated as different even if they
 * reach the same inbox. */
export function normEmail(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const e = raw.trim().toLowerCase();
  if (e === "") return null;
  // minimal shape: something@something.tld, no spaces, no double @
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e)) return null;
  return e;
}

/** Spanish mobile or landline: strip spaces, dashes, dots and brackets;
 * the country prefix (+34 / 0034 / 34) is unified to +34. If exactly 9
 * digits starting with 6, 7, 8 or 9 do not remain, returns null. */
export function normPhone(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let s = raw.trim();
  if (s === "") return null;
  if (/[a-z]/i.test(s)) return null;           // letters: not a phone number
  s = s.replace(/[\s\-.()]/g, "");
  if (s.startsWith("+34")) s = s.slice(3);
  else if (s.startsWith("0034")) s = s.slice(4);
  else if (s.startsWith("+")) return null;      // another country: we do not invent it
  else if (s.length === 11 && s.startsWith("34")) s = s.slice(2);
  if (!/^[6789]\d{8}$/.test(s)) return null;
  return "+34" + s;
}

/** Strips accents and diacritics (María -> Maria). */
export function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Name for COMPARISON (not for display): trim, collapse spaces,
 * lowercase, no accents. If the field contains digits (e.g. someone typed
 * their phone into the name field) returns null: we do not fix it. */
export function normName(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim().replace(/\s+/g, " ");
  if (s === "") return null;
  if (/\d/.test(s)) return null;
  return stripAccents(s).toLowerCase();
}

/** Name for DISPLAY: trim, collapse spaces, and Title Case only if it
 * arrived all upper case or all lower case. Keeps accents. */
export function displayName(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim().replace(/\s+/g, " ");
  if (s === "" || /\d/.test(s)) return null;
  if (s === s.toUpperCase() || s === s.toLowerCase()) {
    return s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_m, sp, c) => sp + c.toUpperCase());
  }
  return s;
}

/** Splits a full name into first name + surnames (first word / rest). */
export function splitName(display: string | null): { first: string | null; last: string | null } {
  if (!display) return { first: null, last: null };
  const [first, ...rest] = display.split(" ");
  return { first, last: rest.length ? rest.join(" ") : null };
}

/** City for comparison. */
export function normCity(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim().replace(/\s+/g, " ");
  return s === "" ? null : stripAccents(s).toLowerCase();
}

function validDate(y: number, m: number, d: number, hh = 0, mi = 0, ss = 0): Date | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mi > 59 || ss > 59) return null;
  // Madrid local time, held in a UTC Date object only as a container (no time zone guessing)
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mi, ss));
  // 31/02 does not exist: Date would roll it over to 03/03, so we check
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

/** Date in dd/mm/yyyy[ HH:MM] or yyyy-mm-dd[ HH:MM[:SS]]. Anything else
 * (or an impossible date such as 31/02) returns null. Returns Madrid local
 * time as an ISO string without zone, which Postgres reads as Europe/Madrid. */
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

/** Amount in euros: accepts "75.00", "75,00" and "75". Rejects ambiguous
 * "1.234,50" with more than one separator, and any text. */
export function normAmount(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const s = raw.trim().replace(/\s?€$/, "");
  if (!/^\d+([.,]\d{1,2})?$/.test(s)) return null;
  return Number(s.replace(",", "."));
}

/** Yes / no from a form (English or Spanish). Empty or anything else = null (not a yes). */
export function normYesNo(raw: string | null | undefined): boolean | null {
  if (raw == null) return null;
  const s = stripAccents(raw.trim().toLowerCase());
  if (["yes", "y", "si", "s", "true", "1"].includes(s)) return true;
  if (["no", "n", "false", "0"].includes(s)) return false;
  return null;
}
