/**
 * NewsKind — one kind of news (the inbox build, D5, D6): a mention, a bill,
 * a case. The value read from a `news` document a pack ships at
 * `<root>/news/<name>`: whose it is, how it reaches somebody playing until
 * they choose otherwise, the reason rows that word it, and the code that may
 * file it.
 *
 * A named value object (the `Notice` shape). `SocialLogic` reads the row at
 * every filing and asks this value; it decides nothing about who is told.
 */

/** Whose news it is: one character's, or the account's. */
export type NewsScope = 'character' | 'account';

/** How news reaches somebody playing: a line and a pop-up, a line, or nothing until they look. */
export type NewsLevel = 'toast' | 'line' | 'quiet';

/** How the sign-in screen gives it: each entry's own line, or a count of them. */
export type NewsAtArrival = 'line' | 'count';

const SCOPES: readonly NewsScope[] = ['character', 'account'];
const LEVELS: readonly NewsLevel[] = ['toast', 'line', 'quiet'];
const AT_ARRIVAL: readonly NewsAtArrival[] = ['line', 'count'];

/** A module id, spelled whole: never a glob, or a row could admit a whole tree. */
const MODULE_ID = /^\/[A-Za-z0-9_./-]+(#[A-Za-z0-9_]+)?$/;

/** The directory a pack ships its kinds in. */
const NEWS_DIR = '/news/';

export class NewsKind {
  private readonly name: string;
  private readonly scope: NewsScope;
  private readonly level: NewsLevel;
  private readonly atArrival: NewsAtArrival;
  /** One of it and several, for a kind the screen counts (`mention`, `mentions`). */
  private readonly counts: readonly string[];
  private readonly atDoor: boolean;
  private readonly order: number;
  private readonly words: readonly string[];
  private readonly producers: readonly string[];

  /** Read a row's data. Throws naming what is wrong with it. */
  constructor(private readonly path: string, data: Record<string, unknown>) {
    if (!path.includes(NEWS_DIR)) throw new Error(`news '${path}': a kind of news lies in a news folder`);
    const oneOf = <T extends string>(field: string, choices: readonly T[]): T => {
      const v = data[field];
      if (!(choices as readonly unknown[]).includes(v)) {
        throw new Error(`news '${path}': ${field} '${String(v)}' is not one of ${choices.join(' | ')}`);
      }
      return v as T;
    };
    const strings = (field: string): readonly string[] => {
      const v = data[field] ?? [];
      if (!Array.isArray(v) || !v.every((x): x is string => typeof x === 'string' && x !== '')) {
        throw new Error(`news '${path}': ${field} must list words`);
      }
      return v;
    };
    if (typeof data.name !== 'string' || data.name === '') throw new Error(`news '${path}': no name`);
    this.name = data.name;
    this.scope = oneOf('scope', SCOPES);
    this.level = oneOf('default', LEVELS);
    this.atArrival = oneOf('atArrival', AT_ARRIVAL);
    this.counts = strings('counted');
    if (this.atArrival === 'count' ? this.counts.length !== 2 : this.counts.length !== 0) {
      throw new Error(`news '${path}': counted lists the words for one and for several, on a kind the sign-in screen counts`);
    }
    const order = data.order ?? Number.MAX_SAFE_INTEGER;
    if (typeof order !== 'number') throw new Error(`news '${path}': order is a number`);
    this.order = order;
    if (data.atDoor !== undefined && typeof data.atDoor !== 'boolean') throw new Error(`news '${path}': atDoor is true or false`);
    this.atDoor = data.atDoor === true;
    this.words = strings('words');
    this.producers = strings('producers');
    const glob = this.producers.find((p) => !MODULE_ID.test(p));
    if (glob !== undefined) throw new Error(`news '${path}': producer '${glob}' is not a module's own id`);
  }

  /** The row's path: what an entry stores as its kind. */
  getPath(): string {
    return this.path;
  }

  /** The word a person types for it (`notify level bills …`). */
  getName(): string {
    return this.name;
  }

  /** Its place in `notify`'s list; one that states none comes last. */
  getOrder(): number {
    return this.order;
  }

  getScope(): NewsScope {
    return this.scope;
  }

  /** How it reaches somebody playing until they choose. */
  getDefault(): NewsLevel {
    return this.level;
  }

  getAtArrival(): NewsAtArrival {
    return this.atArrival;
  }

  /** Is somebody whose account is held at the door still told of it? */
  isToldAtDoor(): boolean {
    return this.atDoor;
  }

  /** `n` of them in the sign-in screen's words (`2 mentions`), or nothing for none. */
  counted(n: number): string {
    return n === 0 ? '' : `${n} ${this.counts[n === 1 ? 0 : 1] ?? this.name}`;
  }

  /** May an entry of this kind be worded by the reason row `code`? */
  isWordedBy(code: string): boolean {
    return this.words.includes(code);
  }

  /** Every reason row it may be worded by. */
  getWords(): readonly string[] {
    return this.words;
  }

  /**
   * ⭐ The producers this row may name: those under the row's own root. The
   * platform's rows also name the kernel's `/lib/`. One that lies elsewhere
   * is somebody else's code, and is left out however it was written.
   */
  getProducers(): readonly string[] {
    const root = this.path.slice(0, this.path.lastIndexOf(NEWS_DIR));
    return this.producers.filter(
      (p) => p.startsWith(`${root}/`) || (root === '/platform' && p.startsWith('/lib/')),
    );
  }
}
