/**
 * OfficeBell — ⭐ **a bell that reaches an office** (alpha-places D20b,
 * ruled F4): *RING, AND A PERSON WILL ANSWER.* Struck, it sounds as every
 * bell sounds (`Bell` — its note, carried to the rooms beside), and it tells
 * whoever holds the office it answers to, wherever they are: *Someone rang
 * at your office — Wren, at 14:02.* (the `bell-rang` row).
 *
 * It answers to the SEAT, never a person (the Offices Act): the holder is
 * asked at the moment it rings (`CompactApi.officeHolderOf`). A vacant seat
 * has nobody to tell, and the ring is only heard.
 *
 * ⭐ **With the holder signed out, the ring is KEPT** — in the bell's own
 * `unanswered: { by, atS }[]` — and handed over, worded and then cleared,
 * by {@link OfficeBell.owedNotices} for their next sign-in.
 *
 * ⚠⚠ **Open, for the owner (alpha-places W4):** two halves of D20b are not
 * built. (1) The plan's `PersistableMixin(SingletonMixin(Bell))` is refused
 * by `lint:instanceable` invariant 15 — *only containers and bodies keep;
 * history goes to a ledger* — so `unanswered` is held in memory and does
 * not survive a restart. (2) Nothing at sign-in asks the bell: the shipped
 * owed-notices path (`Avatar.enter`) has no way to reach a bell from an
 * office without a search, a new listener, or a new field on the office
 * row. Both wait on one decision — where an office's owed notices live.
 *
 * `SingletonMixin(Bell)` — one row is one bell (a place's `props:` finds it).
 */

import Bell from './Bell';
import { SingletonMixin } from '../../lib/stuff/Singleton';
import { CompactApi } from '../../api/compact';
import { PlayerApi } from '../../api/player';
import { CommandApi } from '../../api/command';
import { MessageApi } from '../../api/message';
import { WorldClockApi } from '../../api/worldclock';
import { DefaultCalendar } from '../../lib/time/DefaultCalendar';
import { Quantity } from '../../lib/quantity';
import { Mml } from '../../api/mml';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { FieldMeta } from '../../lib/mixin';

/** Which office a bell answers to. */
export interface BellAnswersTo {
  /** The office's key (`prime-minister`). */
  office: string;
}

/** A ring kept for an absent holder: who rang (as they were named), and when (game seconds). */
export interface UnansweredRing {
  by: string;
  atS: number;
}

export default class OfficeBell extends SingletonMixin(Bell) {
  static fieldMeta: FieldMeta = {
    answersTo: { persistent: true, authorable: true },
  };

  /** The office this bell answers to. Required on every row. */
  public answersTo: BellAnswersTo | null = null;

  /** Rings kept for a holder who was signed out (runtime only — see the header). */
  private unanswered: UnansweredRing[] = [];

  public getAnswersTo(): BellAnswersTo | null {
    return this.answersTo;
  }

  /** The applier's Phase-1 setter: `{ office }`, required (P3). */
  public setAnswersTo(value: unknown): void {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError(`OfficeBell.answersTo must be { office }, got ${JSON.stringify(value)}`);
    }
    const raw = value as Record<string, unknown>;
    for (const k of Object.keys(raw)) {
      if (k !== 'office') throw new TypeError(`OfficeBell.answersTo: unknown key '${k}' (known: office)`);
    }
    if (typeof raw['office'] !== 'string' || raw['office'] === '') {
      throw new TypeError('OfficeBell.answersTo.office must be an office key');
    }
    this.answersTo = { office: raw['office'] };
  }

  /** The rings waiting for the holder's next sign-in, oldest first. */
  public getUnanswered(): readonly UnansweredRing[] {
    return this.unanswered;
  }

  /**
   * @hook Struck — the bell remembers it, as every bell does, and then
   * reaches its office's holder (D20b). The reach is asynchronous (who
   * holds the seat is), so it runs behind the strike; a failure to reach is
   * said in the log, never swallowed.
   */
  public override struck(by?: Stuff): void {
    super.struck(by);
    if (this.answersTo === null) return;
    const ring: UnansweredRing = {
      by: by ? by.getPresentation() : 'someone',
      atS: WorldClockApi.getNow().rawValue(),
    };
    void this.reach(ring).catch((err: unknown) =>
      console.warn(`OfficeBell ${this.getIdentityPath() ?? '?'}: the ring did not reach the office`, err),
    );
  }

  /**
   * ⭐ The rings kept for `playerId`, worded, and then cleared — for their
   * sign-in. Empty unless `playerId` holds the office now: a ring is the
   * SEAT's, so a holder who has since left it is owed nothing, and the next
   * holder is told what rang while the seat was theirs to answer.
   */
  public async owedNotices(playerId: string): Promise<Mml[]> {
    if (this.answersTo === null || this.unanswered.length === 0) return [];
    const held = await CompactApi.officeHolderOf(this.answersTo.office);
    if (held.kind !== 'seated' || held.holderPlayerId !== playerId) return [];
    const out: Mml[] = [];
    for (const ring of this.unanswered) out.push((await this.word(ring)).line);
    this.unanswered = [];
    return out;
  }

  /** Tell the signed-in holder now, or keep the ring for their sign-in. */
  private async reach(ring: UnansweredRing): Promise<void> {
    const held = await CompactApi.officeHolderOf(this.answersTo!.office);
    // A vacant seat has nobody to tell: the ring is heard, not delivered (P3 skip).
    if (held.kind !== 'seated') return;
    const body = PlayerApi.findAvatarByPlayerId(held.holderPlayerId);
    if (body && PlayerApi.connectedAvatars().includes(body)) {
      const worded = await this.word(ring);
      MessageApi.scene(body).topic(worded.topic).toSelf(worded.line).send();
      return;
    }
    this.unanswered = [...this.unanswered, ring];
  }

  /** The `bell-rang` row's line for one ring (P3: a row that will not word is a defect). */
  private async word(ring: UnansweredRing): Promise<{ line: Mml; topic: string }> {
    const at = DefaultCalendar.singleton().formatDate(Quantity.of(ring.atS, 's'), '{hh}:{mm}');
    const worded = await CommandApi.wordReason('bell-rang', { who: ring.by, at });
    if (worded === null) throw new Error("OfficeBell: the 'bell-rang' row did not word");
    return worded;
  }
}
