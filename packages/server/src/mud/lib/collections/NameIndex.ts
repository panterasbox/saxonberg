/**
 * NameIndex — ⭐ **the holder's side of the one naming rule**: a collection
 * players name things out of, kept so that a name costs what shares its first
 * letter and never the collection.
 *
 * `GrammarApi.nameAmong` decides what a phrase names among the entries it is
 * handed. A holder that hands it everything pays for everything at every
 * command. By its rule each word said must begin a word of the entry, so the
 * entries with a word beginning like the last word said are all it could pick
 * (an article or an ordinal only ever stands first, and a plural begins as its
 * singular does). This keeps entries under those letters and hands over that
 * bucket. The answer is the rule's own, a tie in the collection's order.
 *
 * Storage only, beside `TrackedIndex` and `DeadlineQueue`: the owner says what a
 * member answers to, and says it again when that changes.
 */

import { GrammarApi, type NameAnswer, type NameEntry } from '../../api/grammar';
import { TrackedIndex } from './TrackedIndex';

export class NameIndex<T> {
  #byLetter = new TrackedIndex<T>();
  #entryOf = new Map<T, NameEntry<T>>();
  /** Every title in the collection's order: what a miss offers. Replaced at a change, never changed. */
  #titles: readonly string[] = [];
  #members: readonly T[] = [];
  #compare: (a: T, b: T) => number;

  /** `compare` is the collection's order: a tie, and an ordinal, count in it. It reads what does not change while a member is held. */
  constructor(compare: (a: T, b: T) => number) {
    this.#compare = compare;
  }

  /** `entry.value` answers to `entry.keywords`, and to nothing it answered to before. */
  public set(entry: NameEntry<T>): void {
    this.drop(entry.value);
    const at = this.#placeOf(entry.value);
    this.#members = spliced(this.#members, at, 0, entry.value);
    this.#titles = spliced(this.#titles, at, 0, entry.title);
    this.#hold(entry);
  }

  /** `member` answers to nothing. */
  public drop(member: T): void {
    if (!this.#entryOf.delete(member)) return;
    this.#byLetter.drop(member);
    let at = this.#placeOf(member) - 1;
    while (at >= 0 && this.#members[at] !== member) at--;
    // Not where the order puts it: what it is ordered by changed while it was held. It answers to nothing either way.
    if (at < 0) return;
    this.#members = spliced(this.#members, at, 1);
    this.#titles = spliced(this.#titles, at, 1);
  }

  /** Exactly `entries`, in place of whatever was held: a load. */
  public replaceWith(entries: readonly NameEntry<T>[]): void {
    this.#byLetter.clear();
    this.#entryOf.clear();
    const ordered = [...entries].sort((a, b) => this.#compare(a.value, b.value));
    this.#members = ordered.map((e) => e.value);
    this.#titles = ordered.map((e) => e.title);
    for (const entry of ordered) this.#hold(entry);
  }

  /**
   * What `text` names, by {@link GrammarApi.nameAmong}. `among` narrows who
   * may be named; a miss among them offers nothing, since only the asker knows
   * who they are.
   */
  public named(text: string, among?: (member: T) => boolean): NameAnswer<T> {
    const letter = lastLetterOf(text);
    const pool = [...this.#byLetter.members(letter)]
      .filter((m) => among === undefined || among(m))
      .sort(this.#compare)
      .map((m) => this.#entryOf.get(m)!);
    const answer = GrammarApi.nameAmong(text, pool);
    return answer.kind === 'none' ? { kind: 'none', offered: among === undefined ? this.#titles : [] } : answer;
  }

  #hold(entry: NameEntry<T>): void {
    this.#entryOf.set(entry.value, entry);
    const letters = entry.keywords.flatMap((k) => k.split(/\s+/)).map((w) => w.charAt(0)).filter((c) => c !== '');
    this.#byLetter.set(entry.value, [...new Set(letters)]);
  }

  /** Where `member` goes in the order: after everything not later than it. */
  #placeOf(member: T): number {
    let lo = 0;
    let hi = this.#members.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.#compare(this.#members[mid]!, member) <= 0) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
}

/** `list` with `gone` taken out at `at` and `put` in their place; `list` itself is never changed. */
function spliced<E>(list: readonly E[], at: number, gone: number, ...put: E[]): readonly E[] {
  return [...list.slice(0, at), ...put, ...list.slice(at + gone)];
}

/** The first letter of the last word said, its quotes off. */
function lastLetterOf(text: string): string {
  const typed = text.trim().toLowerCase();
  const said = (/^"(.*)"$/.exec(typed) ?? /^'(.*)'$/.exec(typed))?.[1] ?? typed;
  return (said.trim().split(/\s+/).at(-1) ?? '').charAt(0);
}
