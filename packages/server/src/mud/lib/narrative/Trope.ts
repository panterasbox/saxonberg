/**
 * ⭐⭐ **A trope** — one small story people keep finding themselves in, with a
 * choice in it, and the ways it comes out (*The Promise*: you keep it, you
 * break it, you keep it late). The value read from a `trope` document
 * (`<root>/<act>/tropes/<word>`).
 *
 * How it came out is an {@link Ending}. One the game can see is matched by
 * `NarrativeLogic`; one it cannot is written down all the same. A trope with
 * none the game can see is an ordinary trope.
 *
 * It names both the acts it pulls between and is filed under one of them, so
 * somebody looking from either side finds it. A text says which it tells by its
 * word, the leaf of its path (`tells: the-promise`).
 *
 * A document, not an Idea (P10): nothing writes a trope at runtime. A malformed
 * one throws here, naming the field, so neither the installer nor a save stores
 * it. ⛔ The kernel ships none — every trope is a pack's reading
 * (`morality-commons`), so a world with no roster characterizes nobody.
 */
import { DetectedEnding, Ending } from './Ending';

const KEYS: readonly string[] = ['name', 'happens', 'acts', 'involved', 'heard', 'choice', 'endings', 'manners', 'keywords'];

export class Trope {
  /** The document it was read from. */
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
  readonly endings: readonly Ending[];
  /**
   * Its author says it is manners: something the game notices with nothing at
   * stake. There is no choice in it, so it comes out one way, and what the
   * others say of a choice (what happens, the acts, who, where, what) it has
   * none of. Matched and paid as any other is.
   */
  readonly manners: boolean;

  constructor(data: Record<string, unknown>, path: string) {
    const bad = (why: string): never => {
      throw new TypeError(`trope '${path}': ${why}`);
    };
    const words = (v: unknown, field: string): string =>
      typeof v === 'string' && v.trim() !== '' ? v.trim() : bad(`${field} must be words`);
    const list = (v: unknown, field: string): string[] =>
      Array.isArray(v) && v.length > 0 ? v.map((w) => words(w, `each of ${field}`)) : bad(`${field} must list at least one`);
    for (const key of Object.keys(data)) if (!KEYS.includes(key)) bad(`unknown key '${key}' (${KEYS.join(', ')})`);
    if (data.manners !== undefined && typeof data.manners !== 'boolean') bad('manners must be true or false');
    this.path = path;
    this.name = words(data.name, 'name');
    this.manners = data.manners === true;
    if (this.manners) {
      const said = ['happens', 'acts', 'involved', 'heard', 'choice'].find((field) => data[field] !== undefined);
      if (said !== undefined) bad(`it is manners, with no choice in it, and says '${said}'`);
    }
    this.happens = this.manners ? '' : words(data.happens, 'happens');
    this.acts = Object.freeze(this.manners ? [] : list(data.acts, 'acts'));
    if (!this.manners && (this.acts.length !== 2 || this.acts[0] === this.acts[1])) bad('acts are the two it pulls between');
    this.involved = Object.freeze(this.manners ? [] : list(data.involved, 'involved'));
    this.heard = Object.freeze(this.manners ? [] : list(data.heard, 'heard'));
    this.choice = this.manners ? '' : words(data.choice, 'choice');
    if (!Array.isArray(data.endings) || data.endings.length === 0) bad('endings must list at least one');
    const own = this.manners ? this.name : null;
    this.endings = Object.freeze((data.endings as unknown[]).map((raw, i): Ending => {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return bad(`ending ${i + 1} must be a map`);
      const ending = raw as Record<string, unknown>;
      const at = `trope '${path}': ending ${i + 1}`;
      return ending.key === undefined ? Object.freeze(new Ending(ending, at, own)) : new DetectedEnding(ending, this, at, own);
    }));
    const keys = this.detected().map((e) => e.key);
    const twice = keys.find((key, i) => keys.indexOf(key) !== i);
    if (twice !== undefined) bad(`two endings have the key '${twice}'`);
    if (this.manners && (this.endings.length !== 1 || keys.length !== 1)) bad('it is manners, so it has one ending, and the game sees it');
    Object.freeze(this);
  }

  /** The endings the game can see. */
  detected(): readonly DetectedEnding[] {
    return this.endings.filter((e): e is DetectedEnding => e instanceof DetectedEnding);
  }
}
