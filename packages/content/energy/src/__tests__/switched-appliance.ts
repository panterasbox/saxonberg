/**
 * Test seam: a switched grid appliance — the generic load the meter, the
 * ledger and the settle are tested over. It has the shape the retired
 * `ElectricLight` had (switched on → it wants power, and a flipped switch
 * tells the meter), with no light: a fixed light is a property of the place
 * now (alpha-places W10), and these tests are about a load, not a lamp.
 */

import Thing from '@saxonberg/server/mud/lib/stuff/Thing';
import { SwitchableMixin } from '@saxonberg/server/mud/lib/boundary/Switchable';
import { GridPoweredMixin } from '../lib/GridPowered';

export default class SwitchedAppliance extends GridPoweredMixin(
  SwitchableMixin(Thing),
) {
  /** @hook It wants power while it is switched on. */
  public override wantsPower(): boolean {
    return this.isOn();
  }

  /** A flipped switch changes what the premises draws: the meter is told. */
  public override setOn(value: boolean): void {
    super.setOn(value);
    this.postDraw();
  }
}
