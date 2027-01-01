/**
 * Opening — one advertised vacancy: *this house, this seat, this many
 * places, and what it asks of you.*
 *
 * A named value object (the `Money` / `Charge` / `Position` precedent):
 * plain data plus the two words the world says out loud. Nothing stores
 * it — an opening is **derived**, `headcount − holders`, so nothing can
 * decrement it wrong and a `quit` reopens a seat by arithmetic rather
 * than by remembering to.
 *
 * ⭐ The two renderings are here rather than in a controller because both
 * the SIGN (a room's `look`) and the REFUSAL (`apply`) must say the same
 * thing in the same words. A criterion a player is refused on and cannot
 * read beforehand is the *bare COUNT* failure with a different mask.
 */

import { Position } from './Position';
import { CompetenceBand } from '../advancement/CompetenceBand';
import { GrammarApi } from '../../api/grammar';

/** How a seat that is not hired on the spot is applied for (see {@link Opening.via}). */
export type OpeningVia = { kind: 'ads'; ads: readonly string[] } | { kind: 'guild'; guild: string };

export class Opening {
  /**
   * ⚠ A public constructor rather than the `Position.of` / `Money.of`
   * idiom: `lint:lib-statics` is a ratchet and its population may not
   * grow while the value-object-statics sweep runs. A construction
   * static would be one more to un-hide later, for nothing — an
   * `Opening` has no coercion to do, so `new` says everything `of`
   * would.
   */
  public constructor(
    /** The advertising organization's durable path. */
    public readonly organizationPath: string,
    /** The seat, whole. */
    public readonly position: Position,
    /** How many places are unfilled — always ≥ 1 for a live Opening. */
    public readonly open: number,
    /** A label for the house, for prose. Empty when unknown. */
    public readonly houseLabel: string = '',
    /**
     * ⭐ How the seat is applied for when not on the spot (hiring W2): the
     * titles of the ads it is applied for through (a reviewed seat — the
     * ads that list it back), or the guild whose members it hires. `null`
     * = hires on the spot.
     */
    public readonly via: OpeningVia | null = null,
    /** Can the house pay an hour of it? One that cannot says so, and offers nobody the job. */
    public readonly paid: boolean = true,
  ) {}

  /** What the sign, `job ads` and a refused applicant read of a seat there is no money for. */
  public static readonly NOT_HIRING = 'Not hiring: the coffers are empty.';

  /** Is the seat applied for through an ad that lists it (a reviewed seat with an ad)? */
  public isThroughAd(): boolean {
    return this.via?.kind === 'ads' && this.via.ads.length > 0;
  }

  /**
   * How the seat is filled, in the words `job ads` and the sign share:
   * *hires on the spot*, *hires members of the Moderators' Guild*, or
   * *apply through "Shop hands"*.
   */
  public howFilled(): string {
    const via = this.via;
    if (via === null) return 'hires on the spot';
    if (via.kind === 'guild') return `hires members of ${via.guild}`;
    if (via.ads.length === 0) return 'reviewed';
    const quoted = via.ads.map((t) => `"${t}"`);
    const last = quoted.pop()!;
    return `apply through ${quoted.length > 0 ? `${quoted.join(', ')} or ${last}` : last}`;
  }

  /**
   * What the seat asks, in words — *two completed gigs*, *a competent
   * hand at tailoring*, or *no prerequisite*. ⚠ Both criteria read
   * together when both are authored, because a refusal names one number
   * at a time but the SIGN must not hide the second one.
   */
  public wants(): string {
    const r = this.position.requires;
    if (!r) return 'no prerequisite';
    const parts: string[] = [];
    if (r.gigs != null && r.gigs > 0) {
      parts.push(
        r.gigs === 1
          ? 'one completed gig'
          : `${GrammarApi.inWords(r.gigs)} completed gigs`,
      );
    }
    if (r.discipline) {
      const band = r.band ?? CompetenceBand.FLOOR;
      parts.push(`a ${band} hand at ${r.discipline}`);
    }
    return parts.length === 0 ? 'no prerequisite' : parts.join(' and ');
  }

  /** The sign's line: *HELP WANTED — a hand, four zorkmids a game-hour; two completed gigs asked.* */
  public describe(): string {
    if (!this.paid) return Opening.NOT_HIRING;
    const what = this.position.noun ?? this.position.key;
    const terms = this.position.payPhrase();
    const pay = terms ? `, ${terms}` : '';
    const asks = this.wants();
    const plural = this.open > 1 ? ` (${String(this.open)} places)` : '';
    // ⭐ A seat that is not hired on the spot says how it IS filled — the
    // ad to apply through, or the guild it hires from (hiring W2). An
    // on-the-spot card reads exactly as it always has.
    const how = this.via === null ? '' : `; ${this.howFilled()}`;
    return `HELP WANTED — ${what}${pay}${plural}; ${asks === 'no prerequisite' ? 'no prerequisite' : `${asks} asked`}${how}.`;
  }

}
