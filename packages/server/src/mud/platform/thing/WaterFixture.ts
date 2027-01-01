/**
 * WaterFixture — plumbed water you can work at: a wash basin, a tap, a
 * standpipe. Its matter is water, it is the thing that affords `wash`, and
 * ⭐⭐ **it gives what its SUPPLY gives, and nothing from nowhere**
 * (water-supply build, D2 — the resolution itself is `SuppliedMixin`'s
 * since sanitation N5, shared with a toilet's cistern): a fixture resolves its premises (the room it
 * stands in — a keyed holding room by its persistence key), asks the parcel
 * registry where that premises takes its water (`ParcelApi.waterOf`), loads
 * that supply on use, and reads it. A premises that cites nothing reads
 * `unplumbed`. An author marks a fixture that IS a source (a leat, a pond, a
 * spring trough) `natural: true`; a fixture plumbed to a NAMED source keeps
 * `suppliedBy`.
 *
 * ⚠ **Fail closed.** Before its supply resolves a fixture reports empty and
 * says nothing; it never runs endlessly because a main was not loaded (the
 * fail-open warn it replaces). Every draw verb awaits `settleBulk` first, so
 * the resolve happens on the async path that is already there.
 *
 * ⭐ **Pressure is head** (D4): the supply's water surface against this
 * outlet's own height — its room's zone elevation plus its level. No head
 * and nothing comes; little head and a draw gives a trickle.
 *
 * ⭐ **Composition: `ThermalMixin(BulkableMixin(Thing))` — its own stack,
 * not {@link UnboundedReceptacle}'s.** (`UnboundedSourceMixin` came off in
 * the water-supply build: it claimed every fixture is endless.) It used to extend
 * that class, which sits on `Receptacle`, which since the base-class
 * narrowing sits on `Good`. A standpipe is plumbed into the ground: it is
 * nobody's chattel and you cannot hide it, and the constructor below has
 * been saying exactly that with `fixedInPlace` since a live drive walked out
 * of Dave's Bar carrying the wash basin. The three mixins it actually wants
 * are the three it now names; `UnboundedReceptacle`'s own two rows — the
 * coffee urn and the formless vessel — stay movable, which is right.
 *
 * ⚠ **`wash` was on `UnboundedReceptacle` itself, which is a different
 * fact.** That class says only *inexhaustible liquid source* — and its
 * other shipped row is the demo's **coffee urn**, which offered you a
 * verb for washing a glass in the coffee. "Afford statically, decline
 * diegetically" does not cover this: that rule is about a thing which
 * legitimately affords a verb being temporarily unable (a broken anvil
 * still hammers when mended). An urn is not a degraded basin.
 *
 * ⚠⚠ **And it was in the wrong bucket, so it reached nobody.**
 * `environment` grants OUTWARD to the containers ABOVE a thing — which
 * is why a rock in a bag in your pack still hands you `throw`. A basin
 * stands in the room as the player's SIBLING, not their ancestor, and
 * nobody carries a basin. So `wash` was afforded to no one, anywhere it
 * shipped: the bar basin, the tap, the standpipe, the dorm tap. The
 * sideways bucket is `peers`, and no test had ever asserted that a
 * person standing at a basin could actually see the verb.
 *
 * The controller stays more permissive than the affordance, deliberately:
 * `WashController` accepts **any** reachable bulk holder whose matter is
 * water, a carried jug included. What the fixture provides is
 * DISCOVERABILITY — you learn `wash` by standing at a sink — while what
 * makes it work is water in reach. A static cannot read a holder's
 * contents, and should not: that is the state-dependent affordance the
 * `InstanceContributor` seam used to express, and it was deleted for
 * good reasons (see command-routing.md).
 */

import Thing from '../../lib/stuff/Thing';
import { BulkableMixin } from '../../lib/bulk/Bulkable';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { SwitchableMixin } from '../../lib/boundary/Switchable';
import type { CommandContributions } from '../../api/command';
import type { FieldMeta } from '../../lib/mixin';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { BulkAffordance } from '../../lib/bulk/Bulkable';
import type { MarkupAugmenter } from '../../api/mml';
import type Material from '../../lib/material/Material';
import { ParcelApi } from '../../api/parcel';
import { WorldClockApi } from '../../api/worldclock';
import { WaterHardness } from '../../lib/cleanliness/WaterHardness';
import type WaterHose from './WaterHose';
import { SuppliedMixin } from '../../lib/supply/Supplied';
import '../../lib/supply/WaterChemistry';
import { WaterDrawableMixin } from '../../lib/bulk/WaterDrawable';
import {
  SUPPLY_STATE_GLOSS,
  type SupplyReporting,
  type SupplyServing,
  type SupplyState,
} from '../../lib/supply/SupplyState';
import { MaterialApi } from '../../api/material';

/**
 * ⭐ *The water is soft.* (cleanliness D12) — what a hand at the basin
 * feels, said with the shipped river's own rule. Nothing when unknown.
 */
function hardnessAugmenter(text: string, host: Stuff): string {
  if (!(host instanceof WaterFixture)) return text;
  const dgh = host.getWaterHardnessDgh();
  if (dgh === null) return text;
  return `${text}\n\nThe water is ${new WaterHardness(dgh).word()}.`;
}

/**
 * ⭐ Says why nothing comes out of a tap whose supply is not delivering — in
 * the shipped vocabulary's own gloss, so a player who has learned what
 * *shut off* means at one tap has learned it at every tap. A weak tap says
 * it runs weak.
 */
function supplyAugmenter(text: string, host: Stuff): string {
  if (!(host instanceof WaterFixture)) return text;
  const state = host.supplyStateNow();
  if (state !== null) {
    return `${text}\n\nNothing comes out of it: ${SUPPLY_STATE_GLOSS[state]}.`;
  }
  if (host.runsWeak()) return `${text}\n\nIt runs weak — a thin stream.`;
  return text;
}


// The same order `Receptacle` uses, and for the same reason: Thermal outer
// of Bulkable, so a holder's heat capacity derives from what is in it.
/** What a tap delivers, clean and fouled. */
const PLAIN_WATER_PATH = '/nature/idea/material/bulk/water';
const FOULED_WATER_PATH = '/system/water/idea/material/bulk/fouled-water';

// ⭐ A piped outlet has a VALVE (the browser walk: the public health
// officer had no way to take a fouled standpipe out of service). `switch
// standpipe off` shuts it; it reads `off` in the shipped vocabulary.
// ⭐ Supplied (sanitation N5): the premises, the supply it cites, the head
// and the pipe — the same resolution a toilet's cistern draws through.
const WaterFixtureBase = WaterDrawableMixin(
  ThermalMixin(
    SwitchableMixin(
      SuppliedMixin(
        BulkableMixin(Thing),
      ),
    ),
  ),
);

export default class WaterFixture
  extends WaterFixtureBase
  implements SupplyServing, SupplyReporting
{
  /**
   * ⭐ How hard this fixture's water is when it is its own source (a well, a
   * spring) — `null` when it does not say. A fixture on a supply answers the
   * supply's (cleanliness D12).
   */
  protected hardnessDgh: number | null = null;

  static fieldMeta: FieldMeta = {
    hardnessDgh: { persistent: true, authorable: true },
  };

  static markupAugmenters: MarkupAugmenter[] = [supplyAugmenter, hardnessAugmenter];

  // ⭐ Plumbed in. A live drive walked out of Dave's Bar carrying the
  // wash basin — 30 kg is well inside a person's lift, so encumbrance
  // was never going to stop it, and nothing else did either. What
  // stops you is that it is connected to the water, which is exactly
  // what `fixedInPlace` says: no agent pockets it, while a remodel or
  // a `place` still moves it.
  public override fixedInPlace = true;

  constructor() {
    super();
    // Its valve stands open until somebody shuts it.
    this.setOn(true);
  }

  /** A coupled hose's sprinkler is brought current whenever this outlet is. */
  protected override async onSupplySettled(): Promise<void> {
    await super.onSupplySettled();
    await this.settleHoses();
  }

  /** Hoses screwed onto this outlet — runtime, as their couplings are. */
  private _hoses = new Set<WaterHose>();

  /** A hose's own act: it is screwed onto this outlet, or off it. */
  public coupleHose(hose: WaterHose, on: boolean): void {
    if (on) this._hoses.add(hose);
    else this._hoses.delete(hose);
  }

  /**
   * ⭐ A sprinkler on a hose from here draws on this outlet's supply: bring
   * it current whenever this outlet is (a draw, a fill, `analyze water`), so
   * the supply never reads as if it had not run (the live walk: a tank read
   * full under a sprinkler nobody's bed had asked about).
   */
  private async settleHoses(): Promise<void> {
    if (this._hoses.size === 0) return;
    const nowS = WorldClockApi.getNow().rawValue();
    for (const hose of [...this._hoses]) {
      if ((hose as unknown as Stuff).isDestroyed() || hose.getOutlet() !== (this as unknown as WaterFixture)) {
        this._hoses.delete(hose);
        continue;
      }
      await hose.getSprinkler()?.settleIrrigation(nowS);
    }
  }

  // ---------- the six-and-one words ----------

  /**
   * Why this fixture gives nothing, or `null` — ⭐ the valve first: a shut
   * outlet gives nothing, whatever its supply. Then the supply's words.
   */
  public override supplyStateNow(): SupplyState | null {
    if (this.isNatural()) return null;
    if (!this.isOn()) return 'off';
    return super.supplyStateNow();
  }

  /**
   * ⭐ Settle the water before it is read: resolve the supply and the head,
   * then pull the supply's hardness — its source's — into the fixture's own
   * water, so a pail filled here and carried away is soft or hard as the
   * tap is (cleanliness D12).
   */
  public override async settleBulk(affordance: BulkAffordance): Promise<void> {
    await super.settleBulk(affordance);
    if (affordance !== 'interior') return;
    await this.ensureSupply();
    const supply = this.currentSupply();
    // ⭐ The supply's whole chemistry where it says (water-supply D8) — so a
    // pail from this tap carries the main's acidity and salt as well as its
    // hardness — else its hardness alone, else this fixture's own.
    const chemistry = supply ? await supply.readWaterChemistry().catch(() => null) : null;
    const fromSupply =
      chemistry?.hardnessDgh ??
      (supply ? await supply.readWaterHardnessDgh().catch(() => null) : null);
    const dgh = fromSupply ?? this.hardnessDgh;
    // ⭐ A fouled supply delivers fouled water — the material whose dose is
    // the dysentery — and clean water again once it clears.
    if (chemistry !== null && chemistry.fouled !== undefined && !this.isNatural()) {
      const want = chemistry.fouled ? FOULED_WATER_PATH : PLAIN_WATER_PATH;
      if (this.getBulkMaterialPath('interior') !== want) {
        // The settle names the water, and loads it (load-on-use D2 c).
        this.setBulkMaterial('interior', await MaterialApi.materials().ensure(want));
      }
    }
    // ⭐ What stood in the room's pipe since the last draw comes out first
    // (D8/D10): a lead run in soft acid water has leached into it overnight.
    const run = supply !== null ? this.pipeRunFor() : null;
    const standing = run?.standingWater(chemistry) ?? null;
    if (dgh === null && chemistry === null && standing === null) return;
    this.setBulkPayload('interior', {
      ...(this.getBulkPayload('interior') ?? {}),
      ...(dgh !== null ? { hardnessDgh: dgh } : {}),
      ...(chemistry !== null ? { pH: chemistry.pH, salinityPpt: chemistry.salinityPpt } : {}),
      ...(standing?.dissolvedToxins ? { dissolvedToxins: standing.dissolvedToxins } : {}),
    });
  }

  /** The water's hardness as last settled, or `null`. */
  public getWaterHardnessDgh(): number | null {
    const dgh = this.getBulkPayload('interior')?.hardnessDgh;
    return typeof dgh === 'number' ? dgh : this.hardnessDgh;
  }

  public override getBulkAvailable(affordance: BulkAffordance): number {
    if (affordance !== 'interior') return super.getBulkAvailable(affordance);
    if (this.getBulkMaterialPath('interior') === null) return 0;
    return this.supplyAvailableL();
  }

  public override isBulkEmpty(affordance: BulkAffordance): boolean {
    if (affordance !== 'interior') return super.isBulkEmpty(affordance);
    return this.getBulkAvailable('interior') <= 0;
  }

  /** ⭐ A draw takes from the SUPPLY — a store's level falls; a main's does not. */
  public override debitBulk(affordance: BulkAffordance, liters: number): void {
    if (affordance !== 'interior') {
      super.debitBulk(affordance, liters);
      return;
    }
    if (this.isNatural()) return;
    this.currentSupply()?.drawL(liters);
    // The draw flushed the pipe: fresh water stands in it now.
    if (liters > 0) this.runOf()?.flush();
  }

  /** ⭐ Why `fill` got nothing here, in the tap's own words. */
  public override bulkWhyEmpty(affordance: BulkAffordance): string | null {
    if (affordance !== 'interior') return super.bulkWhyEmpty(affordance);
    const state = this.supplyStateNow();
    if (state === 'unplumbed' && this.resolvedSupply() !== null) {
      // ⭐ On a supply, but the pipe in this room is missing or failed (the
      // browser walk: a burst scullery pipe read "this house isn't on any
      // supply" in a house that was).
      const run = this.runOf();
      return run === null
        ? 'Nothing comes out — no pipe brings water into this room.'
        : `Nothing comes out — the pipe is ${run.stateWords()}.`;
    }
    if (state === 'unplumbed') {
      const premises = this.resolvePremisesPath();
      const residential =
        premises !== null && ParcelApi.landUseOf(premises) === 'residential';
      return residential
        ? "Nothing comes out — this house isn't on any supply."
        : "Nothing comes out — this place isn't on any supply.";
    }
    const head = this.supplyHeadOverM();
    if (state === 'dry' && head !== null && head <= 0) {
      return 'Nothing comes out — the water stands below here.';
    }
    if (state !== null) return `Nothing comes out: ${SUPPLY_STATE_GLOSS[state]}.`;
    return null;
  }

  /** Sideways: anyone in the room with the basin can wash at it. */
  static commandContributions: CommandContributions = {
    peers: [
      // The valve: anybody at the outlet can shut it or open it.
      'platform/cmd/device/switch.yaml',
      'platform/cmd/crafting/wash.yaml',
      // ⭐ You learn `rinse` the same way you learn `wash`: by standing
      // at water. A separate verb rather than a second `wash` stanza —
      // `wash`'s arg is a CRAFTED thing, and widening it to also accept a
      // body would delete a check (see `RinseController`'s header).
      'platform/cmd/medical/rinse.yaml',
      // ⭐ …and you cool a burn at water the same way (recovery build).
      'platform/cmd/medical/cool.yaml',
      // ⭐ …and you wash your hands clean at it — bare `wash` (recovery
      // build, D10). Handwashing folded into `wash` rather than a
      // separate `scrub`: it has no object arg (the hands are your own
      // body), so nothing was widened. `rinse` stays separate because it
      // takes a body ARG.
    ],
  };
}
