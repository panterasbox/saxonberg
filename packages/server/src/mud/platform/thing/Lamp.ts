/**
 * Lamp — a light that **burns fuel**: a lantern, a torch, an oil lamp.
 *
 * ⭐ A lamp is a small furnace with a light on it, and composing it that
 * way is the whole design. `BurnerMixin` already owns everything a
 * fuelled light needs and owns it once: the fuel that drains against
 * game time, reconcile-on-read so an unattended lamp burns down
 * correctly with nobody watching, the burnout edge that sets `lit=false`
 * and restamps, `light`/`douse` through `FireApi`, and the gate that
 * makes `getEmittedFlux()` answer zero while it is out. None of that is
 * written here.
 *
 * Composition: `Burner + LightSource + Bulkable + Thermal` over a
 * `Good`, with the parts, soot and `Adornment` (it can be hung) outside.
 * **Order is load-bearing**: `BurnerMixin` outermost of the fire mixins,
 * so its `getEmittedFlux` override wraps `LightSourceMixin`'s and a doused
 * lamp is dark.
 *
 * ## ⭐⭐ Its interior IS its tank — the one `fuelSlot()` override
 *
 * A lantern is filled, not stoked. `BurnerMixin.fuelSlot()` is a
 * protected hook that answers `null` by default — matter goes on a grate
 * — and this class answers with its own bulk interior, so `fill lantern
 * from cask` is the whole fuelling act and `stoke lantern` is refused as
 * `no-bed`.
 *
 * ⚠ It is a HOOK and not an `isBulkable` test at the call site, because
 * `trade-distilling`'s `Still` is also a `Bulkable` `Burner` and its
 * interior is the **wash**. A runtime test would have made every still
 * drink its own charge as fuel; a class-level declaration lets each
 * vessel say what it IS. The `Still` does not override it.
 *
 * ⭐ And the same override is what lets a lamp burn GAS: fill it from a
 * gasometer and it runs on coal gas, dim — because a clean flame sheds
 * little light, which is the mantle problem arriving by itself rather
 * than being authored.
 *
 * ## What this replaces
 *
 * ⚠ Until 2026-09-24 this file held a **street lamppost** — a
 * `Switchable` on a fixed `DUSK_HOUR 18 / DAWN_HOUR 6` clock schedule,
 * which no content row anywhere named and nothing could reach. The
 * envelope build retired it: a town's lamps are a **property of the
 * street** (`PublicLightingMixin`) and prose beside it, because nobody
 * binds a street lamp and minting one identical fuelled object per
 * street would be forty-one fuel reserves reconciling to produce the
 * same number. This class is the other half of that split — the light
 * somebody actually picks up, fills and runs out of.
 *
 * `ColdLight` stays for lights that burn **nothing**: the glowcap
 * jar and its fixture, which are a fungus. ⭐ And the hung lanterns that
 * were wall sconces with a switch — a storm lantern in a hut, the lamp in
 * a laundry — are `Lamp` rows since thing-rows W5: they ship full and lit
 * and burn a pint a night, and a room lit only by one is dark by morning
 * until somebody fills and lights it.
 *
 * ## Parts or one piece (repair D4, D6)
 *
 * A lantern is a tin body, a glass pane seated in it and a wick that
 * wears; a torch is one piece. One class: the family composes `Crafted`,
 * `Durable` and `Assembled` OUTSIDE the light stack (Burner stays the
 * outermost of the fire mixins), and its light comes THROUGH its facing
 * lines — a cracked pane darkens the room. ⭐ `getEmittedFlux` is the ONE
 * funnel for what a pane does to the light; a thing with no lines is
 * unchanged. (`Lantern` folded in 2026-10-17.)
 *
 * ## Heat
 *
 * A lamp's `burnTemperatureK` defaults to **330 K** — the case, not the
 * flame. That is deliberately below the 345 K scalding hook, so `get`
 * and `feel` on a lit lantern do not burn a hand. The consequence to
 * know about: the fire tick deposits toward 330 K into any `Meltable`
 * standing beside a lit lamp, which is honest at that temperature (wax
 * softens, ice melts) and is noted in `fire.md`.
 */

import Good from '../../lib/stuff/Good';
import { BulkableMixin } from '../../lib/bulk/Bulkable';
import type { BulkSlot } from '../../lib/bulk/Bulkable';
import { LightSourceMixin } from '../../lib/perception/LightSource';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { BurnerMixin } from '../../lib/fire/Burner';
import { Quantity } from '../../lib/quantity';
import { SoilableMixin, SOIL_BANDS } from '../../lib/cleanliness/Soilable';
import { MixinApi } from '../../api/mixin';
import { DurableMixin } from '../../lib/material/Durable';
import { AssembledMixin } from '../../lib/craft/Assembled';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../../lib/config/AppSettings';
import { DirtKinds } from '../../lib/cleanliness/DirtKind';
import { AdornmentMixin } from '../../lib/boundary/Adornment';

/** Numeric AppSetting read with the seeded fallback. */
function lampDial(key: string, fallback: number): number {
  try {
    const n = Number.parseFloat(AppApi.setting(key));
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Lamp dials. Playtest-tuned, not plan decisions.
 *
 * ⭐ The wick's power (`maxBurnPowerW`, on the class below) is sized so a
 * full lantern burns roughly a game night, which is what the prose below
 * has always promised: half a litre
 * of lamp oil is 410 g at 43 MJ/kg ≈ 17.6 MJ, and 300 W spends that in
 * ~16 game hours at full wick. A lamp filled at dusk is guttering by
 * dawn — which is the reason a town buys street lighting rather than
 * handing everybody a lantern.
 *
 * ⚠ The figure that matters is that it is **two orders of magnitude**
 * below a forge's 20 kW, which is what makes a lamp a lamp: the same
 * mechanism, the same verbs, one number. A candle's row drops it to 80 W
 * (the classic figure for a candle) and a torch's raises it.
 */
const LAMP = {
  /** Case temperature (K) while lit — below the scalding hook. */
  BURN_TEMPERATURE_K: 330,
} as const;

// Crafted: a fitted lantern is stamped like anything else made. Durable
// beneath Assembled: an assembly's wear has to have somewhere to go.
// ⭐ Soilable outside the parts (cleanliness D18): a smoky flame soots the
// lamp; the soot dims only the GLAZED share of what it gives
// (`getEmittedFlux`).
// ⭐ Adornment OUTERMOST (thing-rows D14): a lantern can be HUNG — on a
// hook in a hut, over a laundry's copper — and then it lives in the room's
// `getFixtures()` and lights the room fixture-side, as a wall sconce does.
// Unhung it is carried like any good. `Burner` stays the outermost FIRE
// mixin, so a doused lamp is dark however it hangs.
// mixin-order: diverges -- keeps the order its look reads in: in the
// canonical order its description lines (markupAugmenters, folded inner to
// outer) would come Bulkable, Durable, Assembled, Thermal, Burner, Soilable
// rather than Thermal, Bulkable, Burner, Durable, Assembled, Soilable. The
// tree has no one order for those lines yet; choosing one is the owner's.
const LampBase = AdornmentMixin(
  SoilableMixin(
    AssembledMixin(
      CraftedMixin(
        DurableMixin(BurnerMixin(LightSourceMixin(BulkableMixin(ThermalMixin(Good))))),
      ),
    ),
  ),
);

export default class Lamp extends LampBase {
  /**
   * ⚠ `BurnerMixin.lit` defaults **true** and `burnTemperatureK`
   * defaults to 800 K — both right for a forge and wrong for a lantern
   * on a shop shelf. A Lamp therefore ships **cold and out**, and a row
   * that wants otherwise says so.
   *
   * `lint:light-sources` clause (g) refuses a Lamp row that omits
   * `lit:` either way, so the state is never a default nobody chose.
   */
  public override lit = false;
  public override burnTemperatureK: number = LAMP.BURN_TEMPERATURE_K;
  /**
   * The wick's power at full draught (W) — see the dials above: a pint a
   * night. ⚠ A LITERAL, so `lint:light-sources` (h) reads it as the class
   * default (the hung lanterns state no power of their own).
   */
  public override maxBurnPowerW = 300;

  /**
   * ⭐⭐ **This vessel's interior is its fuel tank.** A lantern is filled
   * from a cask or a gasometer; a torch is not (it is a bundle of pitchy
   * wood, so its row seeds a `fuelBed` and leaves `interiorBulk` off).
   * The hook answers for both off the same class, which is why a torch
   * and a lantern are one class and two rows.
   */
  /**
   * ⭐ How much of the light comes out THROUGH GLASS (cleanliness D18) —
   * the share soot on the lamp can dim. A lamp whose light comes through
   * facing lines (a lantern's panes) is all glazed; a one-piece lamp — a
   * torch, a flare — has no parts and is an open flame that soots and does
   * not dim.
   */
  public glazedShare(): number {
    return this.getParts().some((l) => l.role === 'facing') ? 1 : 0;
  }

  /** ⭐ A smoky flame soots its own lamp as it burns (cleanliness D18). */
  public override exhaustTick(dtS: number): void {
    super.exhaustTick(dtS);
    if (!this.isLit() || !(dtS > 0)) return;
    const smoky = Math.max(0, 1 - this.completeness());
    if (smoky > 0) this.soil(DirtKinds.SOOT, (dtS / 3600) * 0.1 * smoky);
  }

  protected override fuelSlot(): BulkSlot | null {
    const self = this as unknown as Lamp;
    if (!MixinApi.isBulkable(self)) return null;
    if (self.getBulkCapacity('interior') === null) return null;
    return self.getBulk('interior');
  }

  /**
   * ⭐ A lamp's light comes THROUGH its facing lines (assembly D8, AC 11):
   * a failed facing line — a cracked pane — lets out a fraction of it, and
   * the room it lights is darker for it. Replace the pane and the room
   * brightens. The ONE funnel for what a pane does to the light (repair
   * P2) — a torch has no lines and is unchanged.
   *
   * ⭐ And soot on the glass dims the GLAZED share (`1 − 0.6 × band/3`);
   * `wash lamp` brings it back (cleanliness D18). Both factors multiply
   * here, in the one funnel — two overrides would leave only the last.
   */
  public override getEmittedFlux(): Quantity<'lumen'> {
    const flux = super.getEmittedFlux();
    let factor = 1;
    for (const line of this.getParts()) {
      if (line.role !== 'facing' || line.failed <= 0) continue;
      factor *= lampDial(AppSettingKeys.lampCrackedGlassFlux, 0.35);
    }
    const glazed = this.glazedShare();
    if (glazed > 0) {
      const rank = Math.max(0, SOIL_BANDS.indexOf(this.soilBand()));
      factor *= 1 - 0.6 * (rank / 3) * glazed;
    }
    return factor >= 1 ? flux : Quantity.of(flux.rawValue() * factor, 'lumen');
  }
}
