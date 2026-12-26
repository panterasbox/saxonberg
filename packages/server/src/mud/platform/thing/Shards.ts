/**
 * Shards — what a broken bottle or a broken bowl leaves on the floor:
 * `HazardMixin(Scrap)`, a heap by mass like any scrap, and a hazard for as
 * long as it lies there. A bare foot is cut on it and a sole turns it.
 *
 * ⭐ It remembers what it was and who let it fall, so a look says *a broken
 * bottle* and a cut is on the record of whoever left it. Two people's glass is
 * never one heap.
 */

import Scrap from './Scrap';
import { HazardMixin } from '../../lib/hazard/Hazard';
import { MixinApi } from '../../api/mixin';
import type { FieldMeta } from '../../lib/mixin';
import type { ImpactOutcome } from '../../lib/material/Integrity';
import type { Stuff } from '../../lib/stuff/Stuff';

const ShardsBase = HazardMixin(Scrap);

export default class Shards extends ShardsBase {
  static fieldMeta: FieldMeta = {
    brokenFrom: { persistent: true, authorable: true, stackIdentity: true },
  };

  /** What it was before it broke, a bare noun (*bottle*); `''` when nobody can say. */
  public brokenFrom = '';

  public getBrokenFrom(): string {
    return this.brokenFrom;
  }
  public setBrokenFrom(noun: string): void {
    this.brokenFrom = noun.trim();
  }

  protected override rememberWhole(whole: Stuff): void {
    this.setBrokenFrom(whole.presentationPhrase().bare());
  }

  /** Pieces that are only sometimes there are part of the floor: nobody pockets them. */
  public override isFixedInPlace(): boolean {
    return super.isFixedInPlace() || this.getPresence() !== null;
  }

  /** Already in pieces: dropping them breaks nothing, and leaves them where you did. */
  public override async fallOnto(_place: Stuff, by: Stuff | null = null): Promise<ImpactOutcome | null> {
    if (by !== null) this.leftBy(null, by);
    return null;
  }

  /** *broken glass* — by what it is made of. */
  public override underfootName(): string {
    const material = this.getMaterial();
    return material === null ? super.underfootName() : `broken ${material.getName()}`;
  }

  public override lyingLine(): string | null {
    if (this.brokenFrom === '') return null;
    const place = this.getContainer() as Stuff | null;
    const floor = place !== null && MixinApi.isAdornable(place) ? place.getFloor() : null;
    return `A broken ${this.brokenFrom} lies in pieces on the ${floor?.isOnGrade() === true ? 'ground' : 'floor'}.`;
  }
}
