/**
 * Situation — a trope before anybody has done anything: a place people keep
 * finding themselves in, with a choice in it, and the ways it comes out. The
 * value read from a `situation` document (`<root>/<act>/situations/<leaf>`).
 *
 * ⭐ It is for whoever writes, and for whoever wonders what their own chronicle
 * reminds them of. An ending the game can see names the `trope` that sees it
 * ({@link Trope}); one it cannot is written down all the same, because it can
 * still be told. ⛔ Nothing is matched, paid or recorded by a situation: only a
 * trope is.
 *
 * It names both the acts it pulls between and is filed under one of them, so
 * somebody looking from either side finds it.
 *
 * A malformed shape throws here, naming the field, so neither the installer nor
 * a save stores one.
 */

/** Which way an ending leans, as an author marked it. Nothing reads it yet. */
export type EndingMark = 'owes' | 'leans to the rule' | 'leans to the person';

const ENDING_MARKS: readonly EndingMark[] = ['owes', 'leans to the rule', 'leans to the person'];

/** One way a situation comes out. */
export interface SituationEnding {
  readonly name: string;
  /** The key of the trope that sees it, or null when no game could. */
  readonly trope: string | null;
  readonly mark: EndingMark | null;
}

const KEYS: readonly string[] = ['name', 'happens', 'acts', 'involved', 'heard', 'choice', 'endings', 'keywords'];
const ENDING_KEYS: readonly string[] = ['name', 'trope', 'mark'];

export class Situation {
  readonly path: string;
  readonly name: string;
  /** What happens, before anybody chooses. */
  readonly happens: string;
  /** The two acts it pulls between (*keep or break*). */
  readonly acts: readonly string[];
  /** Who is in it. */
  readonly involved: readonly string[];
  /** Where it was told before. */
  readonly heard: readonly string[];
  /** What somebody has to decide. */
  readonly choice: string;
  readonly endings: readonly SituationEnding[];

  constructor(data: Record<string, unknown>, path: string) {
    const bad = (why: string): never => {
      throw new TypeError(`situation '${path}': ${why}`);
    };
    const words = (v: unknown, field: string): string =>
      typeof v === 'string' && v.trim() !== '' ? v.trim() : bad(`${field} must be words`);
    const list = (v: unknown, field: string): string[] =>
      Array.isArray(v) && v.length > 0 ? v.map((w) => words(w, `each of ${field}`)) : bad(`${field} must list at least one`);
    const only = (of: object, allowed: readonly string[], where: string): void => {
      for (const key of Object.keys(of)) if (!allowed.includes(key)) bad(`${where}unknown key '${key}' (${allowed.join(', ')})`);
    };
    only(data, KEYS, '');
    this.path = path;
    this.name = words(data.name, 'name');
    this.happens = words(data.happens, 'happens');
    this.acts = Object.freeze(list(data.acts, 'acts'));
    if (this.acts.length !== 2 || this.acts[0] === this.acts[1]) bad('acts are the two it pulls between');
    this.involved = Object.freeze(list(data.involved, 'involved'));
    this.heard = Object.freeze(list(data.heard, 'heard'));
    this.choice = words(data.choice, 'choice');
    if (!Array.isArray(data.endings) || data.endings.length === 0) bad('endings must list at least one');
    const seen = new Set<string>();
    this.endings = Object.freeze((data.endings as unknown[]).map((raw, i): SituationEnding => {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return bad(`ending ${i + 1} must be a map: ${ENDING_KEYS.join(', ')}`);
      const e = raw as Record<string, unknown>;
      only(e, ENDING_KEYS, `ending ${i + 1}: `);
      const trope = e.trope === undefined ? null : words(e.trope, `ending ${i + 1}: trope`);
      if (trope !== null && seen.has(trope)) bad(`two endings name the trope '${trope}'`);
      if (trope !== null) seen.add(trope);
      if (e.mark !== undefined && !ENDING_MARKS.includes(e.mark as EndingMark)) {
        bad(`ending ${i + 1}: mark '${String(e.mark)}' is not one of ${ENDING_MARKS.join(', ')}`);
      }
      return Object.freeze({ name: words(e.name, `ending ${i + 1}: name`), trope, mark: (e.mark as EndingMark | undefined) ?? null });
    }));
    Object.freeze(this);
  }

  /** Whether any of `tropes`, by key, is one of the ways this comes out. */
  endsIn(tropes: ReadonlySet<string>): boolean {
    return this.endings.some((e) => e.trope !== null && tropes.has(e.trope));
  }
}
