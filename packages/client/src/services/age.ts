/**
 * age — the front door's age question, answered in the browser (front-page
 * D12).
 *
 * The question is a year and a month. With only those, **someone born in this
 * month 13 years ago counts as under 13 until the month ends**: the months
 * since the birth month are `(y_now − y) × 12 + m_now − m`, and only more than
 * 156 (13 × 12) is 13 or older.
 *
 * ⭐ Nothing is sent to a server from here. The answer is remembered in this
 * browser so a return is not asked again: `"ok"` (13 or older) or `"under"` —
 * and an under-13 answer is final, the panel shows the refusal with no way
 * back. An account keeps only its own mark, set by the sign-in that carries
 * `over13=1` (D13) or by `POST /auth/age` (D14).
 */

/** What this browser remembers of the answer. */
export type AgeAnswer = "ok" | "under";

const AGE_KEY = "saxonberg.age";

/** Months a birth in `year`/`month` (0-based) is before `now`'s month. Pure. */
export function monthsSince(year: number, month: number, now: Date): number {
  return (now.getFullYear() - year) * 12 + now.getMonth() - month;
}

/** Whether a birth in `year`/`month` (0-based) is 13 or older at `now` (D12: > 156 months). */
export function isThirteenOrOlder(year: number, month: number, now: Date = new Date()): boolean {
  return monthsSince(year, month, now) > 156;
}

/** The years the question offers, newest first (this year back to 1920, as drawn). */
export function birthYears(now: Date = new Date()): number[] {
  const out: number[] = [];
  for (let y = now.getFullYear(); y >= 1920; y--) out.push(y);
  return out;
}

/** The months the question offers, January first. */
export const BIRTH_MONTHS: readonly string[] = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** The answer this browser remembers, or null (never asked, or storage blocked). */
export function rememberedAge(): AgeAnswer | null {
  try {
    const v = window.localStorage.getItem(AGE_KEY);
    return v === "ok" || v === "under" ? v : null;
  } catch {
    return null;
  }
}

/**
 * Remember an answer. ⚠ An `"under"` is never overwritten by a later `"ok"`:
 * the refusal has no way back.
 */
export function rememberAge(answer: AgeAnswer): void {
  try {
    if (window.localStorage.getItem(AGE_KEY) === "under") return;
    window.localStorage.setItem(AGE_KEY, answer);
  } catch {
    // Storage blocked: the question is simply asked again next time.
  }
}
