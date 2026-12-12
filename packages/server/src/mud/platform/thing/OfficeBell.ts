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
 * ⭐ **With the holder signed out, the ring is KEPT** for the SEAT — filed
 * in the platform's `OfficeBook` register under the office's key — and the
 * office's holder is told at their next sign-in (`Avatar.enter` →
 * `CompactApi.owedOfficeNotices`), whoever holds it then. It survives a
 * restart; the bell itself keeps nothing (only containers and bodies keep —
 * `lint:instanceable` invariant 15).
 *
 * `SingletonMixin(Bell)` — one row is one bell (a place's `props:` finds it).
 */

import Bell from './Bell';
import { SingletonMixin } from '../../lib/stuff/Singleton';
import { CompactApi } from '../../api/compact';
import { PlayerApi } from '../../api/player';
import { MessageApi } from '../../api/message';
import { WorldClockApi } from '../../api/worldclock';
import { StuffApi } from '../../api/stuff';
import { TemplatePaths } from '../../lib/paths';
import OfficeBook, { type OfficeRing } from '../idea/OfficeBook';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { FieldMeta } from '../../lib/mixin';

/** Which office a bell answers to. */
export interface BellAnswersTo {
  /** The office's key (`prime-minister`). */
  office: string;
}

export default class OfficeBell extends SingletonMixin(Bell) {
  static fieldMeta: FieldMeta = {
    answersTo: { persistent: true, authorable: true },
  };

  /** The office this bell answers to. Required on every row. */
  public answersTo: BellAnswersTo | null = null;

  // An office's bell hangs where the office is: fixed in place.
  public override fixedInPlace = true;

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

  /**
   * @hook Struck — the bell remembers it, as every bell does, and then
   * reaches its office's holder (D20b). The reach is asynchronous (who
   * holds the seat is), so it runs behind the strike; a failure to reach is
   * said in the log, never swallowed.
   */
  public override struck(by?: Stuff): void {
    super.struck(by);
    if (this.answersTo === null) return;
    const ring: OfficeRing = {
      by: by ? by.getPresentation() : 'someone',
      atS: WorldClockApi.getNow().rawValue(),
    };
    void this.reach(ring).catch((err: unknown) =>
      console.warn(`OfficeBell ${this.getIdentityPath() ?? '?'}: the ring did not reach the office`, err),
    );
  }

  /** Tell the signed-in holder now, or keep the ring in the office's book for their sign-in. */
  private async reach(ring: OfficeRing): Promise<void> {
    const office = this.answersTo!.office;
    const held = await CompactApi.officeHolderOf(office);
    // A vacant seat has nobody to tell: the ring is heard, not kept (P3 skip).
    if (held.kind !== 'seated') return;
    const book = await StuffApi.singleton<Stuff>(TemplatePaths.officeBook);
    if (!(book instanceof OfficeBook)) throw new Error(`OfficeBell: '${TemplatePaths.officeBook}' is not the office book`);
    const body = PlayerApi.findAvatarByPlayerId(held.holderPlayerId);
    if (body && PlayerApi.connectedAvatars().includes(body)) {
      const worded = await book.word(ring);
      MessageApi.scene(body).topic(worded.topic).toSelf(worded.line).send();
      return;
    }
    await book.keep(office, ring);
  }
}
