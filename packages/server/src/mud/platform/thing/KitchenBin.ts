/**
 * KitchenBin — ⭐ **a midden indoors** (food-and-drink W18): it takes what a kitchen
 * throws out, food in any state and the paper it came in, and rots it down as a
 * heap does. A yard's midden takes only what is refuse already.
 */

import Midden from './Midden';
import type Material from '../../lib/material/Material';
import type { Stuff } from '../../lib/stuff/Stuff';
import { Mml } from '../../api/mml';

export default class KitchenBin extends Midden {
  protected override heaps(m: Material, how: 'poured' | 'thrown'): boolean {
    return super.heaps(m, how) || m.hasTag('food') || (how === 'thrown' && m.hasTag('paper'));
  }

  /** In a bin, and no word of a field. */
  public override thrownLines(name: string, who: Stuff): { self: Mml; peers: Mml } {
    const it = this.presentationPhrase().definite();
    return {
      self: Mml.compose`You throw ${name} in ${it}.`,
      peers: Mml.compose`${Mml.actor(who)} throws ${name} in ${it}.`,
    };
  }
}
