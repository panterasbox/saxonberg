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
import { ExecutionContextApi } from '../../api/execution-context';
import { CallSecurity } from '../../lib/security/decorators';
import { FromContainmentApi } from '../../lib/spatial/Containable';
import type { Container } from '../../lib/spatial/Container';
import type { ImpactOutcome } from '../../lib/material/Integrity';
import type { Stuff } from '../../lib/stuff/Stuff';

const ShardsBase = HazardMixin(Scrap);

/** The person something in `from` was on; when it was on nobody, whoever is acting. */
function letGoBy(from: Stuff & Container): Stuff | null {
  let up: Stuff | null = from;
  while (up !== null && !up.isAgent()) up = MixinApi.isContainable(up) ? up.getContainer() : null;
  // A beast answers for nothing: whoever made it, does.
  if (up !== null && (!MixinApi.isOrganism(up) || up.isPerson())) return up;
  return ExecutionContextApi.getActor() as Stuff | null;
}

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

  /** Already in pieces: letting them fall breaks nothing. */
  public override async fallOnto(_place: Stuff, _by: Stuff | null = null): Promise<ImpactOutcome | null> {
    return null;
  }

  /**
   * ⭐ Whoever last let them go is who left them. Lifted, or put away in
   * something, they are nobody's leavings; back on a floor they are whoever's
   * hands or bag they came out of, however that was done. Left where they
   * broke or were made, they are as they were.
   */
  @CallSecurity(FromContainmentApi)
  public onMoved(from: (Stuff & Container) | null, to: (Stuff & Container) | null): void {
    if (from === null || to === null) return;
    if (!to.isPlace()) this.placedBy = '';
    else if (!from.isPlace()) this.placedBy = letGoBy(from)?.getIdentityPath() ?? '';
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
