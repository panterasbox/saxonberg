/**
 * Crawl — the lower third's crawl, chosen and aged (broadcast D6): which
 * lines a pass carries, in what order, and which may not come back yet.
 *
 * ⭐ **Three lifetimes.**
 *   - The streamer's own and preset lines lead every pass and never age;
 *     the door line closes every pass. They are the only lines that
 *     return inside the window.
 *   - A STANDING line (people, work, court, a poll) is gathered fresh each
 *     pass while it is true and, once shown, sits out the window.
 *   - An EVENT line (a welcome, a verdict, a follow) is offered once,
 *     shows once and is gone — or leaves unshown after one window, stale.
 *
 * Follows waiting at a pass leave as ONE line (the caller words it from
 * the names: *"BlueHeron and 4 others are following — …"*). A pass with
 * nothing fresh carries the streamer's lines and the door — less, never
 * padded with a repeat or an invented line.
 *
 * Pure: no Api, no timer, time is a parameter; the words are the caller's.
 * The memory is the process's (a restart forgets what was shown).
 *
 * @internal
 */

import type { StreamCrawlLine, StreamCrawlSource } from '@saxonberg/types';
import { STREAM_CRAWL_SOURCES } from '@saxonberg/types';

/** A line the caller offers, keyed so it is told apart from its neighbors. */
export interface CrawlCandidate {
  /** Unique within its lifetime (`people`, `work:<gig>`, `arrival:<player>`). */
  key: string;
  source: StreamCrawlSource;
  text: string;
}

/** A follow waiting for the next pass. */
export interface CrawlFollow {
  /** The supporter — one follow per key. */
  key: string;
  /** The character's name when linked, else the platform name. */
  name: string;
}

/** What one pass is given. */
export interface CrawlPassInput {
  /** The streamer's own and preset lines, in the order set (`own`/`preset` sources). */
  own: StreamCrawlLine[];
  /** The standing lines true now. */
  standing: CrawlCandidate[];
  /** The door line; null when it cannot be worded. */
  door: string | null;
  /** Words the follows waiting at this pass as one line. */
  wordFollows: (names: string[]) => string;
}

/** The order sources take within a pass (own · preset · … · door). */
const ORDER = new Map(STREAM_CRAWL_SOURCES.map((s, i) => [s, i]));

/** One broadcaster's crawl. @internal */
export class Crawl {
  /** When each standing or event line last showed, by key. */
  private shownAt = new Map<string, number>();
  /** Event lines offered and not yet shown, with when they were offered. */
  private events: Array<CrawlCandidate & { offeredAt: number }> = [];
  /** Follows offered since the last pass. */
  private follows: Array<CrawlFollow & { offeredAt: number }> = [];

  constructor(private readonly windowMs: number) {
    if (!(windowMs > 0)) throw new Error('Crawl: the window must be positive');
  }

  /**
   * Offer an event line. A key already waiting, or shown inside the
   * window, is not offered twice.
   */
  public offer(line: CrawlCandidate, at: number): void {
    this.forget(at);
    if (this.shownAt.has(line.key) || this.events.some((e) => e.key === line.key)) return;
    this.events.push({ ...line, offeredAt: at });
  }

  /** Offer a follow; it rides the next pass, collapsed with the others. */
  public offerFollow(follow: CrawlFollow, at: number): void {
    this.forget(at);
    if (this.follows.some((f) => f.key === follow.key)) return;
    this.follows.push({ ...follow, offeredAt: at });
  }

  /** The event lines waiting now (unaged — `rodney ticker` lists them). */
  public waiting(at: number): StreamCrawlLine[] {
    this.forget(at);
    return this.events.map((e) => ({ source: e.source, text: e.text }));
  }

  /** The names of the follows waiting now. */
  public waitingFollows(at: number): string[] {
    this.forget(at);
    return this.follows.map((f) => f.name);
  }

  /** One pass at `at`: the lines it carries, in order, and their aging. */
  public pass(at: number, input: CrawlPassInput): StreamCrawlLine[] {
    this.forget(at);
    const fresh: StreamCrawlLine[] = [];
    for (const c of input.standing) {
      if (this.shownAt.has(c.key) || fresh.some((f) => f.text === c.text && f.source === c.source)) continue;
      this.shownAt.set(c.key, at);
      fresh.push({ source: c.source, text: c.text });
    }
    for (const e of this.events) {
      this.shownAt.set(e.key, at);
      fresh.push({ source: e.source, text: e.text });
    }
    this.events = [];
    if (this.follows.length > 0) {
      fresh.push({ source: 'follows', text: input.wordFollows(this.follows.map((f) => f.name)) });
      this.follows = [];
    }
    // A stable sort keeps the order lines were given within one source.
    fresh.sort((a, b) => (ORDER.get(a.source) ?? 0) - (ORDER.get(b.source) ?? 0));
    const own = [...input.own].sort((a, b) => (ORDER.get(a.source) ?? 0) - (ORDER.get(b.source) ?? 0));
    const lines = [...own, ...fresh];
    if (input.door !== null) lines.push({ source: 'door', text: input.door });
    return lines;
  }

  /** Drop what the window has outlived: shown keys that may return, stale events. */
  private forget(at: number): void {
    const edge = at - this.windowMs;
    for (const [key, t] of this.shownAt) if (t <= edge) this.shownAt.delete(key);
    this.events = this.events.filter((e) => e.offeredAt > edge);
    this.follows = this.follows.filter((f) => f.offeredAt > edge);
  }
}
