/**
 * CushionedFloor — ⭐ **a floor laid to live on** (food-and-drink D65): rugs over
 * rugs and cushions over those. The cushions are what you see and what you sit
 * on, so the ground beneath says nothing of itself, as it says nothing under deep
 * snow; and crumbs and mud do not stay on it. What is dropped here lies where it
 * fell, and is not dirt.
 *
 * How well it rests a body is the row's (`restQuality`), as any floor's is.
 */

import Floor from './Floor';
import { Postures, type PostureAnswer } from '../../lib/slot/Postured';
import type { Stuff } from '../../lib/stuff/Stuff';

export default class CushionedFloor extends Floor {
  public override takesSoil(): boolean {
    return false;
  }

  public override groundPhrase(): string | null {
    return null;
  }

  /** @hook You sit down on the cushions, and `sit` says so. */
  public override async acceptPosture(actor: Stuff, posture: string): Promise<PostureAnswer> {
    if (posture !== Postures.Sit) return super.acceptPosture(actor, posture);
    return { ok: true, facts: { as: 'rest', on: this.getPresentation() } };
  }
}
