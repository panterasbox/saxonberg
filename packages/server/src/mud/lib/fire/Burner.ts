/**
 * BurnerMixin — a **sustained heat source**: an appliance that holds a
 * real, fuel-and-air-driven temperature while lit, then releases to
 * passive cooling embers on burnout.
 *
 * ⭐⭐⭐ **A fire is its fuel, its air and its vessel.** Heat, light and
 * exhaust are consequences of those three, and this file is where that
 * stops being a docstring. The header above has claimed *"a real,
 * fuel-and-air-driven temperature"* since it was written, and until the
 * fire build nothing in the file read either: `getHeldTemperatureK()`
 * was `burnTemperatureK × bellows` — one authored number and a boolean
 * — and the fuel was a `%` Reserve that nothing could refill, so no
 * fire in the game could run twice.
 *
 * Now:
 *
 *  - **The vessel sets the ceiling** (`burnTemperatureK`, authored, and
 *    the bellows multiplies it). A forge can get to smelting heat; a
 *    bread oven cannot, whatever you put in it.
 *  - **The fuel decides whether you reach it.** A fuel's flame
 *    temperature derives from its `heatOfCombustion` — oak ~1340 K,
 *    peat ~1275, coal ~2120, charcoal ~2250 — so the smelter's own
 *    sentence *"this fuel does not burn hot enough"* is arithmetic
 *    rather than a dial. ⭐ `heatOfCombustion` is authored on 26
 *    material rows and was read by **nothing** before this.
 *  - **Air decides how clean**, and the draught is the air control. One
 *    continuous `completeness()` drives the held temperature, the light
 *    and the exhaust together, which is why opening the vents makes a
 *    fire hotter, cleaner and *dimmer* — luminosity is incandescent
 *    soot.
 *
 * **Composed OUTSIDE `ThermalMixin`**: it overrides `getTemperature()`
 * to pin the held temperature while lit and fuelled, and delegates to
 * `super` (the passive embers) once out. The fuel drain is
 * reconcile-on-read over game-time.
 *
 * ⚠ `ReservedMixin` is NOT part of the chain any more. The `'fuel'`
 * Reserve was a percentage of nothing: it could not say what the fuel
 * WAS, so a fire could not be told what it was burning and could not be
 * given more. Fuel is a **bed** — kilograms, by material — and `stoke`
 * puts matter in it.
 *
 * See docs/subsystems/fire.md + thermal.md.
 */

import type { SmellNote } from '../perception/Smell';
import type { MixinConstructor, NestingConstructor, FieldMeta } from '../mixin';
import type { CommandContributions } from '../../api/command';
import type { MarkupAugmenter } from '../../api/mml';
import { Mml } from '../../api/mml';
import { PumpableMixin } from '../pump/Pumpable';

/** Raking a grate, real ms. */
const GRATE_RAKE_MS = 8000;
/** What raking a grate costs, W. */
const GRATE_RAKE_W = 200;
import type { Pumpable, PumpPrognosis, PumpResult } from '../pump/Pumpable';
import type { Stuff } from '../stuff/Stuff';
import type { Thermal } from '../thermal/Thermal';
import type { Container } from '../spatial/Container';
import type { Atmospheric } from '../biome/Atmospheric';
import type { BulkSlot } from '../bulk/Bulkable';
import type Material from '../material/Material';
import { ExecutionContextApi } from '../../api/execution-context';
import { Quantity } from '../quantity';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { PersistableApi } from '../../api/persistable';
import { ContainmentApi } from '../../api/containment';
import { BiomeApi } from '../../api/biome';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { WorldClockApi } from '../../api/worldclock';
import { TemplatePaths } from '../paths';
import { CallSecurity, Final, Unshadowable } from '../security/decorators';
// eslint-disable-next-line no-restricted-imports -- the F1 object face: a Burner's ignite()/douse()/advanceBurn() forward into the fire logic singleton exactly as the api/fire facade does (the Combustible/Energized precedent)
import { FireLogic } from '../../platform/idea/api/FireLogic';
import type { IgniteOutcome } from '../../api/fire';
import type { ActDone, ActOutcome, ActPlan, ActRefusal } from '../craft/ActPlan';
import type {
  IgnitePlan,
  ExtinguishPlan,
  IgniteRefusal,
  ExtinguishRefusal,
} from './Combustible';

/** Resolve the HMR-able FireLogic singleton (the combustion driver). */
function burnerFireLogic(): FireLogic {
  return StuffApi.singletonSync('/platform/idea/api/fire', () => new FireLogic());
}
import { SecurityPolicies } from '../security/SecurityPolicies';
import { DirtKinds } from '../cleanliness/DirtKind';
import { MaterialApi } from '../../api/material';

/**
 * What `s` stands in: its container, or — for a fixture, which is held in
 * its host's `getFixtures()` and has no container (a lantern hung on a
 * wall) — the host it is hung on. The one step up for a fire's air and
 * heat, so a hung lamp breathes and warms the room it hangs in.
 */
function standsIn(s: Stuff): Stuff | null {
  const up = MixinApi.isContainable(s) ? s.getContainer() : null;
  if (up !== null) return up;
  return MixinApi.isAdornment(s) ? s.getAdornedTo() : null;
}

/** Burner defaults that are not magnitudes — the rest are dials. */
const BURNER_DEFAULTS = {
  /** Far-past absence guard (game-seconds). */
  MAX_REASONABLE_GAP_SEC: 4 * 3600,
  /** Default held temperature (K) — the Campfire pin (byte-compat). */
  DEFAULT_BURN_TEMPERATURE_K: 800,
  /** Fraction of the temperature gap a lit furnace closes on a scope Meltable
   * per `heatContents` call (a lumped radiant-transfer coefficient). */
  HEAT_TRANSFER_FRACTION: 0.5,
  /** The share of a fire's power that reaches what it heats — a pot on
   * it, a loaf in it — when the row authors none (sugar D2). */
  DEFAULT_POWER_TRANSFER_FRACTION: 0.5,
} as const;

/**
 * The never-reconciled fuel-clock stamp. ⚠ Not `0`: game-time zero is a
 * legal instant (the first instant of a fresh world), and a `0` sentinel
 * makes the drain silently never run there because every read re-seeds
 * the stamp it is comparing against.
 */
const UNSTAMPED = -1;

/** The material a raked heap's alkali is counted as when the setting is
 * unread (potash D1): potassium carbonate, the commons row. */
const DEFAULT_ASH_ALKALI = '/stuff/idea/material/mineral/potash';

/**
 * Below a gram of fuel a fire is out. ⚠ Not tidiness: see the burnout
 * edge in `reconcileBurnerFuel`. Once the bed's mass stops binding
 * against `maxBurnPowerW` the power is proportional to what is left, so
 * the drain becomes exponential and approaches zero without reaching it
 * — the burnout edge would never fire and a lamp would stay faintly lit
 * forever on a milligram of oil.
 */
const FUEL_FLOOR_KG = 1e-3;

/** Where a fire's energy comes from. */
export interface FuelSource {
  /**
   * `'bed'` — matter on a grate, or a liquid/gas in this vessel's own
   * tank; it is spent and it runs out.
   *
   * `'worked'` — a conjured flame. There is no matter: the working is
   * paying for it, so there is nothing to stoke, nothing to run out,
   * **no soot** (nothing is incompletely burning) and therefore a
   * noticeably dim flame. ⭐ It still consumes the room's air and still
   * emits carbon dioxide for the power it delivers, because
   * conservation is not a thing magic is exempt from — and that is what
   * makes a worked fire in a sealed cellar as dangerous as a real one,
   * which is the honest answer the Fire school inherits.
   */
  kind: 'bed' | 'worked';
}

/** What `stoke` did, or why it would not. */
export type StokeOutcome =
  | { ok: true; kg: number; material: string }
  | {
      ok: false;
      reason: 'not-matter' | 'not-fuel' | 'too-wet' | 'bed-full' | 'no-bed';
    };

/**
 * The furnace capability surface.
 *
 * ⭐ It speaks the `pump` protocol ({@link Pumpable}) because a bellows is
 * worked by hand — but a furnace is NOT a pump: it implements the
 * protocol, never `PumpingMixin`'s capability.
 */
/**
 * A rake of the grate (`rake`, controller-liquidity W18): the ash taken
 * out, in heaps in the raker's hands — empty when there was hardly any.
 */
export type RakePlan = ActPlan<undefined, { ash: readonly Stuff[] }>;

export interface Burner extends Pumpable {
  /** Is the furnace currently alight? */
  isLit(): boolean;
  /** Fuel remaining, in **kilograms** (was a `%` of a Reserve). */
  fuelRemaining(): number;
  /** The chemical energy left in the bed, in joules. */
  fuelEnergyJ(): number;
  /**
   * @hook What `look` says of the fire, or `''`: what is burning, how, and
   * whether it is banked. A heat with no fire in it says its own.
   */
  fireLook(): string;
  /** @hook Does it want air to go on? Every fire does, a conjured one too; a heat with no fire in it does not. */
  drawsAir(): boolean;
  /** What it is burning, heaviest first. Empty when the bed is empty. */
  fuelMaterials(): Material[];
  /** What the fire gives the air, by its fuel's own `burning`; empty unlit. */
  burningNotes(): SmellNote[];
  /** The dominant fuel, or `null`. */
  fuelMaterial(): Material | null;
  /** This material's share of the bed, by mass. */
  fuelShareOf(material: Material): number;
  /** How fast it is burning right now, in watts. */
  burnPowerW(): number;
  /**
   * ⭐ The share of {@link burnPowerW} that reaches what this fire heats
   * (sugar D2): the rest goes up the flue and into the room. An open
   * kettle on a poor arch authors less; a train of pans more.
   */
  getHeatTransferFraction(): number;
  /** The watts reaching what this fire heats: power × transfer fraction. */
  deliveredPowerW(): number;
  /**
   * How completely it is burning, `0..1` — ⭐ the one number the heat,
   * the light and the exhaust all read.
   */
  completeness(): number;
  /** The ash in the grate, kg (cleanliness D24). */
  getAshKg(): number;
  /** The alkali in that ash, kg (potash D1) — the mass-weighted mix of
   * what burned, each material's `ashFraction × alkaliShare`. */
  getAshAlkaliKg(): number;
  /** Rake the grate: the ash's kg, and the grate left clean. */
  takeAsh(): number;
  /**
   * ⭐ Rake the grate (cleanliness D24, B40): the ash into the raker's hands
   * as heaps of `fire.ash.heapKg` (potash D4), MADE FROM this burner (so its
   * owner's), ash on the raker's hands, the room kept. `ash` is empty when
   * there was hardly any.
   */
  rakeGrate(raker: Stuff): Promise<{ kg: number; ash: Stuff[] }>;
  /** ⭐ `rake`: the grate raked, planned by the fire — {@link rakeGrate} at the end. */
  rakePlan(raker: Stuff): RakePlan;
  /**
   * ⭐ Mint `kg` of ash carrying `alkaliKg` of alkali as heaps of
   * `fire.ash.heapKg` (potash D3, D4) — the grate's rake and a clamp's
   * failed burn share it, so ash is the same thing whoever made it. Each
   * heap is `madeFrom` what made it and lands in `into`.
   */
  mintAshHeaps(
    kg: number,
    alkaliKg: number,
    opts: { template: string; madeFrom: Stuff[]; into: Stuff | null },
  ): Promise<Stuff[]>;
  /**
   * What the ash in the grate does to the draught, `(0, 1]` — 1 while the
   * grate is clear. A deep ash bed starves the fire of air from below, so a
   * hearth nobody rakes burns worse (cleanliness, the ash lens pass).
   */
  ashChoke(): number;
  /** The temperature (K) the furnace holds while lit + fuelled. */
  getHeldTemperatureK(): number;
  /** Is the bellows working (boosting the held temperature)? */
  isBellowsActive(): boolean;
  setBellowsActive(active: boolean): void;
  /** The bellows boost factor (1 = no bellows fitted). */
  getBellowsMultiplier(): number;
  /** The air control, `0..1`. 1 = vents wide; the floor is banked. */
  getDraught(): number;
  setDraught(value: number): void;
  /** Is the flame behind gauze — a safety lamp. */
  isFlameEnclosed(): boolean;
  /** How much of the medium here would BURN, 0..1 — the flame-cap read. */
  flammableShare(): number;
  /** Put matter in the fuel bed. */
  stoke(item: Stuff): StokeOutcome;
  /** Spend `kg` of fuel across the bed, heaviest-share first. */
  consumeFuel(kg: number): void;
  /** Reconcile the fuel drain over elapsed game-time (reconcile-on-read). */
  reconcileBurnerFuel(): void;
  /** Put this fire's exhaust for `dtS` game-seconds into its scope. */
  exhaustTick(dtS: number): void;

  // The combustion face (F1) — forwards into the FireLogic driver.
  /** Light the furnace; `{lit:false, reason}` on refusal (no fuel / lit). */
  ignite(): IgniteOutcome;
  /**
   * ⭐ `light` asks this (controller-liquidity W8): Combustible's lighting,
   * and ⭐ lighting a burner STARTS its firing — what it sets up at the
   * start (a clamp's channel, middle and skin) is fixed now, not when
   * somebody later says `fire` (ceramics drive A, run 38).
   */
  ignitePlanFor(by: Stuff): Promise<IgnitePlan>;
  /** ⭐ `douse` asks this (W8): the furnace put out and wetted. */
  extinguishPlanFor(by: Stuff): Promise<ExtinguishPlan>;
  /**
   * ⭐ The draught a named setting stands for — `wide`/`open`/`half`/`low`/
   * `banked` — or `null` for a word that is not one (controller-liquidity
   * W8: the one vocabulary `draught` and `fire --draught` read).
   */
  draughtFor(word: string): number | null;
  /**
   * ⭐ `cover` (W8): bank the fire to the banked floor (the
   * `fire.draught.banked` dial the burner reads itself); `not-lit` when it
   * is out.
   */
  bank(): BankRefusal | ActOutcome<undefined>;
  /** Put the furnace out (and wet it); returns whether it was lit. */
  douse(): boolean;
  /** Advance one burning tick (fuel drain; self-extinguish at empty). */
  advanceBurn(): void;
  /** Heat the Meltables in the furnace's scope toward the held temperature and
   * reconcile their phase — the forge-melts-an-ingot driver. */
  heatContents(): void;
  /** Re-stamp every Thermal body in the furnace's **heat scope** (what it
   * holds, what rests on it) so each re-resolves its ambient against the
   * furnace's new lit state. */
  restampHeated(): void;

  /**
   * ⭐ The heat this fire holds for ONE body in it (ceramics D3). Default:
   * the same for everything, `getHeldTemperatureK()`. A clamp answers by
   * where the brick stands in it.
   */
  heldTemperatureKFor(body: Stuff): number;
  /**
   * ⭐ What the vessel lets the fire reach, `(0, 1]` (ceramics D19): `1`
   * with no lining; `0.6 + 0.4 × health` with one — a thinning lining
   * holds less heat.
   */
  heatCeilingFactor(): number;
  /**
   * The lining's health, `0..1` — `(count − failed − (1 − condition)) ÷
   * count` over the bill's `lining` line — or `null` with no lining.
   */
  liningHealth(): number | null;
  /** Wear the lining by a hold at `heldK` for `heldS` (a firing, a smelt run). */
  wearLining(heldK: number, heldS: number): void;
  /**
   * @hook Called by `fire` as a hold begins — a clamp sets its charge into
   * its fire channels here. Default: nothing.
   */
  onFireStart(by: Stuff | null): Promise<void>;
  /**
   * The chamber's own air: litres of each VAPOR row (salt vapor, a firing's
   * tar and gas) held in it while it burns (matter-model-overlaps D16).
   */
  getChamberVapors(): Readonly<Record<string, number>>;
  /**
   * @hook ⭐ The first rungs of the one vapor route (`BiomeApi.vent`): what
   * leaves a body IN this chamber — salt thrown in at the peak, a firing's
   * tar, its gas — offered as `litres` of the vapor row; answer the litres
   * this chamber TAKES. Default: a lit chamber keeps it as its own air, all
   * but `fire.chamber.leakShare` that escapes at once; an unlit one takes
   * none. What it does not take goes on to the air of the place it stands
   * in. A retort overrides it and hands it to the receivers on its head
   * (B105).
   */
  receiveVolatiles(vaporPath: string, litres: number): number;
  /**
   * ⭐ Settle a firing: bring every body in the chamber current (each
   * reconciles its own heat-work, transitions and volatiles), let what can
   * burn here burn, and hand back the Disciplines the rungs completed —
   * the one completion `fire` and `char` share.
   */
  settleFiring(by: Stuff | null): Promise<SettledFiring>;
  /**
   * ⭐ A flame needs air (R3), from the chamber's side: while this burner
   * draws at or above `fire.air.flamingCompleteness`, anything in it hot
   * enough to catch goes onto the bed and burns. Below it, nothing catches.
   */
  catchContents(): void;

  // Authorable configuration.
  setBurnTemperatureK(value: number): void;
  setBellowsMultiplier(value: number): void;
  setMaxBurnPowerW(value: number): void;
  setHeatTransferFraction(value: number): void;
  setFuelCapacityKg(value: number): void;
  setFlameEnclosed(value: boolean): void;
  // Gated (Api) lit-state writer.
  _setLit(value: boolean): void;
}

/** What `settleFiring` hands back. */
export interface SettledFiring {
  /** The bodies still in the chamber, after it settled. */
  contents: Stuff[];
  /** Disciplines the rungs reached in this firing credit, in order. */
  disciplines: string[];
  /** Bodies that caught and went onto the bed. */
  burnt: number;
}

/**
 * ⭐⭐ **What a fire looks like, said in words a player can act on.**
 *
 * Three sentences, and each one is a reading of a derived number rather
 * than authored prose:
 *
 *  1. **What it is burning** — AC1, and the thing a `%` Reserve could
 *     never say. A mixed bed names its dominant fuel and admits the
 *     rest.
 *  2. **How it is burning** — clean and dim, or yellow and smoky. The
 *     brightness sentence is the one that teaches the draught: a player
 *     who opens the vents is TOLD the fire got dimmer, so the trade-off
 *     is legible instead of being a number in a log.
 *  3. **Whether it is banked** — because *bank it and come back* only
 *     works if coming back shows you something.
 *
 * ⚠ Filter-gated. The `fractionAugmenter` lesson: an augmenter that
 * ignores `opts.filter` appends its line to a SMELL as well as a look.
 */
function burnerAugmenter(
  text: string,
  host: Stuff,
  _viewer: Stuff,
  opts?: { filter?: readonly string[] },
): string {
  if (opts?.filter || !MixinApi.isBurner(host)) return text;
  const line = host.fireLook();
  if (!line) return text;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/** At or below this draught a fire reads as banked. */
const BANKED_LOOK_THRESHOLD = 0.1;

/**
 * ⭐ The draught ladder's words, and what each is worth — ONE vocabulary on
 * the host (controller-liquidity W8), read by `draught` and by `fire
 * --draught`. The words are the ones a person says; the fuel trade's `char
 * <n>` is where a FIGURE is worth having. ⚠ The `draught` view's words
 * mirror these keys: a word here the view does not offer is unreachable.
 */
const DRAUGHT_WORDS: Readonly<Record<string, number>> = {
  wide: 1,
  open: 1,
  half: 0.5,
  low: 0.2,
  banked: 0.05,
};

/** ⭐ The one reason `cover` refuses — `CoverController` words it. */
export type BankRefusal = ActRefusal<'not-lit'>;

// mixin-order: outside LightSourceMixin -- getEmittedFlux: this layer wraps the inner one's
// mixin-order: outside ThermalMixin -- getTemperature: this layer wraps the inner one's
export function BurnerMixin<TBase extends NestingConstructor<Stuff>>(
  Base: TBase,
) {
  // ⭐ Composes the pump PROTOCOL (`PumpableMixin`): a furnace's bellows
  // answers `pump`, and a lamp's honest `no-bellows` is this override.
  // ⭐ `rake` is the fire's own act (controller-liquidity W18 — W7c had it
  // as an arm of `sweep`): `rake hearth` takes the ash out of any fire's
  // grate — a pit, a brazier, a hearth.
  class BurnerMixin extends PumpableMixin(Base) implements Burner {
    static _mixinName = 'BurnerMixin';

    /** @hook What `look` says of the fire: what burns in it, and how. */
    public fireLook(): string {
      const lines: string[] = [];
      const materials = this.fuelMaterials();
      if (!this.isLit()) {
        lines.push(
          materials.length > 0
            ? `It is cold. There is ${materials[0]!.getName()} laid in it.`
            : 'It is cold, and the bed is empty.',
        );
        if (this.ashChoke() < 1) lines.push('The grate is deep in ash.');
      } else {
        if (materials.length === 1) {
          lines.push(`It is burning ${materials[0]!.getName()}.`);
        } else if (materials.length > 1) {
          lines.push(
            `It is burning ${materials[0]!.getName()}, with a little ` +
              `${materials[1]!.getName()}.`,
          );
        }
        const c = this.completeness();
        lines.push(
          c >= 0.85
            ? 'The flame burns clean and pale, and sheds little light.'
            : 'The flame is yellow and smoky, and lights the room.',
        );
        if (this.getDraught() <= BANKED_LOOK_THRESHOLD) {
          lines.push('It is banked down under its own ash, and will keep.');
        } else if (this.ashChoke() < 1) {
          lines.push('The grate is choked with ash, and the fire draws badly.');
        }
        // ⭐⭐⭐ **The flame cap** — the tell the canary cannot give you.
        //
        // Firedamp is breathable at the fractions that will kill you by
        // burning, so the bird sings right through it. What changes is the
        // FLAME: it stands tall and wears a pale blue cap, which is the
        // reading a Davy lamp exists to let you take safely. ⚠ It arrives at
        // a fifth of the explosive limit, because a tell that arrived at the
        // same fraction as the flash would be an epitaph rather than a
        // warning.
        if (this.flammableShare() >= burnerDial(AppSettingKeys.fireFlammableCapAt, 0.01)) {
          lines.push(
            'The flame stands tall and wears a faint blue cap above it.',
          );
        }
      }
      return lines.join(' ');
    }

    /** `rake`: the grate raked of its ash, into the raker's hands. */
    public rakePlan(raker: Stuff): RakePlan {
      return {
        ok: true,
        durationMs: GRATE_RAKE_MS,
        effortW: GRATE_RAKE_W,
        facts: undefined,
        onComplete: async () => {
          const { ash } = await this.rakeGrate(raker);
          return { ok: true, facts: { ash } };
        },
      };
    }

    static markupAugmenters: MarkupAugmenter[] = [burnerAugmenter];

    /**
     * The fire-appliance verbs are **afforded by the appliance** (the
     * Bulkable holder-carries-the-verbs pattern): a room with a furnace
     * affords lighting it, dousing it, working its bellows, and bringing
     * a workpiece to its fire (`heat` — the manual-build step; the
     * furnace is the heat instrument the way the anvil is the hammer
     * surface). The fire build shipped the ignite/douse verbs with no
     * affording source — the live-drive gap this closes.
     */
    static commandContributions: CommandContributions = {
      self: [],
      // ⭐⭐ **Lighting and putting out reach OUTWARD as well as
      // sideways** (envelope W2). `peers` is siblings-and-one-exit, and
      // a furnace standing in a room is your sibling — which is the
      // whole story for a forge, an oven and a kiln, none of which is
      // ever picked up. A **lamp in your hand** is not your sibling:
      // you are its container, so only `environment` reaches you.
      //
      // ⚠ Without this line, the moment a carriable light composed
      // `BurnerMixin` the verb would have died at the AFFORDANCE link
      // — silently, with `light lantern` answering "you don't see any
      // 'lantern' here" while the lamp sat in the player's hand and 30
      // controller tests stayed green. `ChargedMixin` (the mana wand
      // you hold) declares both buckets for exactly this reason.
      //
      // ⭐ `stoke`, `draught` and `cover` join ignite/douse in BOTH
      // buckets: feeding a lamp in your hand, opening its wick and
      // turning it down are all things you do to a light you are
      // holding, and all three would have died at the affordance link
      // in exactly the same silence.
      environment: [
        'platform/cmd/device/light.yaml',
        'platform/cmd/device/douse.yaml',
        'platform/cmd/device/stoke.yaml',
        // ⭐ `draught`'s three shapes, in the order the chain must try
        // them (controller-liquidity W7b): the fire-first set refuses a
        // bad setting rather than falling through, so it goes first.
        'platform/cmd/device/draught-fire.yaml',
        'platform/cmd/device/draught-set.yaml',
        'platform/cmd/device/draught.yaml',
        'platform/cmd/device/cover.yaml',
      ],
      peers: [
        'platform/cmd/device/light.yaml',
        'platform/cmd/device/douse.yaml',
        'platform/cmd/device/stoke.yaml',
        'platform/cmd/device/draught-fire.yaml',
        'platform/cmd/device/draught-set.yaml',
        'platform/cmd/device/draught.yaml',
        'platform/cmd/device/cover.yaml',
        // ⭐ Raking the grate (controller-liquidity W18): a fire you stand
        // at — a hearth, a pit, a brazier. Peers only: nobody rakes the
        // lamp in their hand.
        'platform/cmd/device/rake.yaml',
        'platform/cmd/device/pump.yaml',
        // ⭐ The fire is what affords heating — and with it boiling, which
        // is `heat`'s alias (a pot held at its boiling point is boiling;
        // the phase engine does the rest). The counterplay ladder's middle
        // rung hangs off this one line.
        'platform/cmd/crafting/heat.yaml',
        // ⭐ …and you warm a frozen body by it (recovery build) — the same
        // way you learn every other thing a fire is for: by standing at one.
        'platform/cmd/medical/warm.yaml',
        // ⭐⭐ …and you FIRE a loaded chamber (extraction build). The sixth
        // verb on this principle, and the one that made the principle worth
        // restating: the plan had `fire` afforded by an open working and
        // living in the quarrying trade, which would have meant a potter's
        // shed needed its own class to fire a pot. A limekiln, a bread oven,
        // a bottle kiln and a crucible furnace are one mechanism on
        // different dials, and the CHARGE decides what comes out.
        'platform/cmd/device/fire.yaml',
      ],
    };

    static fieldMeta: FieldMeta = {
      burnTemperatureK: { persistent: true, authorable: true },
      bellowsMultiplier: { persistent: true, authorable: true },
      bellowsActive: { persistent: true, runtimeState: true },
      lit: { persistent: true, runtimeState: true },
      maxBurnPowerW: { persistent: true, authorable: true },
      heatTransferFraction: { persistent: true, authorable: true },
      fuelCapacityKg: { persistent: true, authorable: true },
      fuelBed: { persistent: true, authorable: true },
      draught: { persistent: true, authorable: true },
      flameEnclosed: { persistent: true, authorable: true },
      burnerFuelClockStamp: { persistent: true, runtimeState: true, clock: 's' },
      ashKg: { persistent: true, runtimeState: true },
      chamberVapors: { persistent: true, runtimeState: true },
      ashAlkaliKg: { persistent: true, runtimeState: true },
    };

    /**
     * ⭐ The chamber's air, litres by VAPOR row (ceramics ruling B, D16):
     * salt thrown in at peak heat is salt vapor in the kiln's air, and a
     * stoneware body reaching its rung under it takes a salt-glaze coat.
     * When the fire goes out it is vented onward — up the flue to the sky,
     * or into the room when there is no flue ({@link ventChamberAir}).
     */
    public chamberVapors: Record<string, number> = {};

    public getChamberVapors(): Readonly<Record<string, number>> {
      return this.chamberVapors;
    }

    public receiveVolatiles(vaporPath: string, litres: number): number {
      if (typeof vaporPath !== 'string' || vaporPath === '' || !(litres > 0)) return 0;
      // ⭐ Only a lit chamber holds air of its own: a cold oven is a box the
      // room's air fills.
      if (!this.isLit()) return 0;
      const leak = Math.max(0, Math.min(1, burnerDial(AppSettingKeys.fireChamberLeakShare, 0.1)));
      const kept = litres * (1 - leak);
      if (!(kept > 0)) return 0;
      this.chamberVapors = {
        ...this.chamberVapors,
        [vaporPath]: (this.chamberVapors[vaporPath] ?? 0) + kept,
      };
      return kept;
    }

    /**
     * ⭐ Bring what is IN the chamber current before its air goes (the
     * {@link settleRoomAir} rule, one level in): each body reads its own heat
     * history while the chamber's air still holds what it held, so a
     * stoneware jug that reached its rung under salt vapor takes its glaze
     * even when nobody read it before the fire went out (found by the drive:
     * a firing doused before anybody looked in vented the salt first and
     * glazed nothing). Sparse: a chamber holding no air of its own reads
     * nothing.
     */
    private settleChamber(): void {
      if (Object.keys(this.chamberVapors).length === 0) return;
      const self = this as unknown as Stuff;
      if (!MixinApi.isContainer(self)) return;
      for (const c of [...self.getContents()]) {
        const body = c as unknown as Stuff;
        if (!body.isDestroyed() && MixinApi.isThermal(body)) body.getTemperature();
      }
    }

    /**
     * ⭐ The fourth rung of the vapor route (D16): the fire is out, and the
     * chamber's air goes on — up the flue to the sky when there is one (the
     * documented sink), else into the air of the place it stands in, which a
     * flueless clamp lit indoors makes you smell.
     */
    private ventChamberAir(): void {
      const held = this.chamberVapors;
      if (Object.keys(held).length === 0) return;
      this.chamberVapors = {};
      const self = this as unknown as Stuff;
      if (MixinApi.isFlued(self)) return;
      for (const [vapor, litres] of Object.entries(held)) {
        if (litres > 0) BiomeApi.vent({ from: self, material: vapor, litres });
      }
    }

    /**
     * @hook The heat this fire holds for `body`. Override where a fire is
     * hotter in one place than another (a clamp's fire channels).
     */
    public heldTemperatureKFor(_body: Stuff): number {
      return this.getHeldTemperatureK();
    }


    public heatCeilingFactor(): number {
      const h = this.liningHealth();
      return h === null ? 1 : 0.6 + 0.4 * h;
    }

    public liningHealth(): number | null {
      const self = this as unknown as Stuff;
      if (!MixinApi.isAssembled(self)) return null;
      const line = self.getLine('lining');
      if (line === null || !(line.count > 0)) return null;
      const left = line.count - line.failed - (1 - line.condition);
      return Math.max(0, Math.min(1, left / line.count));
    }

    /**
     * ⭐ A hold wears the lining (ceramics D19): `fire.lining.wearPerHour`
     * bricks' worth an hour at the lining's own limit (its material's
     * melting point), scaling as (held ÷ limit)³ — a gentle bread oven
     * barely touches its bricks, a smelting furnace eats them. Worn brick
     * by brick through the shipped `wearLine`, so a relining replaces the
     * bricks that failed.
     */
    public wearLining(heldK: number, heldS: number): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isAssembled(self) || !(heldK > 0) || !(heldS > 0)) return;
      const line = self.getLine('lining');
      if (line === null) return;
      const brick = MaterialApi.materials().peek(line.material);
      const limitK = (brick && MixinApi.hasFusion(brick) ? brick.getMeltingPoint().rawValue() : 0) || 1950;
      let units =
        burnerDial(AppSettingKeys.fireLiningWearPerHour, 0.5) *
        (heldS / 3600) *
        Math.pow(Math.min(1.5, heldK / limitK), 3);
      for (let guard = 0; units > 1e-9 && guard < 200; guard++) {
        const now = self.getLine('lining');
        if (now === null || now.failed >= now.count) break;
        const step = Math.min(units, Math.max(1e-6, now.condition));
        self.wearLine('lining', step);
        units -= step;
      }
    }

    /** @hook Called by `fire` as a hold begins. Default: nothing. */
    public async onFireStart(_by: Stuff | null): Promise<void> {
      return;
    }

    public async settleFiring(_by: Stuff | null): Promise<SettledFiring> {
      const self = this as unknown as Stuff;
      this.catchContents();
      const disciplines: string[] = [];
      const contents: Stuff[] = [];
      const beforeIds = new Set<string>();
      if (MixinApi.isContainer(self)) {
        for (const c of self.getContents()) beforeIds.add((c as unknown as Stuff).stuffId);
        // ⭐ Each body reconciles its OWN heat history — the firing decides
        // nothing about the charge. A read is the whole act.
        for (const c of [...self.getContents()]) {
          const body = c as unknown as Stuff;
          if (body.isDestroyed()) continue;
          if (MixinApi.isThermal(body)) {
            body.getTemperature();
            // A piece that vaporized (salt) left the chamber on that read.
            if (body.isDestroyed()) continue;
            for (const d of body.drainKineticCredits()) disciplines.push(d);
          }
        }
        for (const c of [...self.getContents()]) {
          const body = c as unknown as Stuff;
          if (body.isDestroyed()) continue;
          // ⭐ One level into a mould: the charge standing in it reads too.
          if (MixinApi.isMould(body) && MixinApi.isContainer(body)) {
            for (const inner of [...body.getContents()]) {
              const piece = inner as unknown as Stuff;
              if (piece.isDestroyed() || !MixinApi.isThermal(piece)) continue;
              piece.getTemperature();
              // ⚠ A piece that reached its rung in a mould was poured into
              // the cast and destructed by the read above: its credits
              // went with its record to the cast, which is drained below.
              if (piece.isDestroyed()) continue;
              for (const d of piece.drainKineticCredits()) disciplines.push(d);
            }
          }
          if (MixinApi.isThermal(body)) await body.settleKinetics();
          // The casts a rung just minted in a mould carry the credit now.
          if (MixinApi.isMould(body) && MixinApi.isContainer(body)) {
            for (const inner of body.getContents()) {
              const cast = inner as unknown as Stuff;
              if (!cast.isDestroyed() && MixinApi.isThermal(cast)) {
                for (const d of cast.drainKineticCredits()) disciplines.push(d);
              }
            }
          }
        }
        for (const c of self.getContents()) {
          const body = c as unknown as Stuff;
          if (!body.isDestroyed()) contents.push(body);
        }
      }
      return { contents, disciplines, burnt: Math.max(0, beforeIds.size - contents.length) };
    }

    public catchContents(): void {
      const self = this as unknown as Stuff;
      if (!this.lit || !MixinApi.isContainer(self)) return;
      if (this.completeness() < burnerDial(AppSettingKeys.fireAirFlamingCompleteness, 0.6)) return;
      for (const c of [...self.getContents()]) {
        const body = c as unknown as Stuff;
        if (body.isDestroyed() || !MixinApi.isTangible(body) || !MixinApi.isThermal(body)) continue;
        // A Combustible catches by its own heat-threshold path (FireLogic).
        if (MixinApi.isCombustible(body)) continue;
        const mat = body.getMaterial();
        if (mat === null) continue;
        // ⚠ The DRY ignition point, deliberately (review R2-B1, corrected):
        // a piece that has sat at this heat inside a drawing chamber has
        // driven its water off — the thermal model has no boiling plateau,
        // so its temperature overstates a wet body's and the wet penalty
        // would hold green cordwood back forever (the fuel pack's burn
        // test). The wet penalty is a POUR's: sudden heat on a cold, wet
        // receiver (`canReceiveAtK`).
        if (!MixinApi.hasCombustion(mat)) continue;
        const ignK = mat.getAutoignitionTemperature().rawValue();
        if (!(ignK > 0) || !(mat.getHeatOfCombustion().rawValue() > 0)) continue;
        if (body.getTemperature().rawValue() < ignK) continue;
        // ⭐ It is fuel now: onto the bed, where the burner's own path burns
        // it and leaves its ash in the grate. No second combustion model.
        // ⚠ Not through `stoke`'s too-wet refusal: that gate is about a
        // HAND-flame drying a sodden log, and a piece already at its
        // ignition point inside a drawing chamber has driven its water off.
        this.bedItem(body);
      }
    }

    /**
     * ⭐ The ash in the grate, kg (cleanliness D24): every kilogram of a
     * solid fuel burnt leaves its material's `ashFraction`. Raked out by
     * whoever sweeps the hearth — the first input of lye.
     */
    public ashKg = 0;
    /**
     * ⭐ The alkali in that ash, kg (potash D1): accrued beside `ashKg` from
     * each burnt material's `alkaliShare`, so the raked heap's strength is
     * the mass-weighted mix of what burned — beech strong, pine weak.
     */
    public ashAlkaliKg = 0;

    /** The ash lying in the grate, kg. */
    public getAshKg(): number {
      return this.ashKg;
    }
    public getAshAlkaliKg(): number {
      return this.ashAlkaliKg;
    }

    /** Rake the grate: the ash into the raker's hands, in heaps. */
    public async rakeGrate(raker: Stuff): Promise<{ kg: number; ash: Stuff[] }> {
      const self = this as unknown as Stuff;
      const alkaliKg = this.ashAlkaliKg;
      const kg = this.takeAsh();
      if (MixinApi.isHygienic(raker)) raker.soilFrom([{ kind: DirtKinds.ASH, amount: 0.15, where: 'hands' }]);
      if (!(kg > 0.01)) return { kg, ash: [] };
      const template = (() => {
        try {
          return AppApi.setting(AppSettingKeys.cleanlinessAshTemplate) || '/trade/fuel/thing/wood-ash';
        } catch {
          return '/trade/fuel/thing/wood-ash';
        }
      })();
      // Into the raker's hands (at their feet when they hold nothing).
      const into = MixinApi.isContainer(raker) ? raker : MixinApi.isContainable(raker) ? raker.getContainer() : null;
      // ⭐ MADE FROM this burner, so the fresh-title rule makes it the
      // burner's owner's (B40).
      const ash = await this.mintAshHeaps(kg, alkaliKg, { template, madeFrom: [self], into });
      await PersistableApi.captureHostOf(self).catch(() => {});
      return { kg, ash };
    }

    public async mintAshHeaps(
      kg: number,
      alkaliKg: number,
      opts: { template: string; madeFrom: Stuff[]; into: Stuff | null },
    ): Promise<Stuff[]> {
      if (!(kg > 0)) return [];
      const unit = Math.max(burnerDial(AppSettingKeys.fireAshHeapKg, 0.6), 0.01);
      const alkaliPath = (() => {
        try {
          return AppApi.setting(AppSettingKeys.fireAshAlkaliMaterial) || DEFAULT_ASH_ALKALI;
        } catch {
          return DEFAULT_ASH_ALKALI;
        }
      })();
      const strength = Math.min(1, Math.max(0, alkaliKg / kg));
      const heaps: Stuff[] = [];
      let left = kg;
      // ⭐ Countable heaps, the last the remainder — a dust under a hundredth
      // of a heap joins the one before it rather than becoming its own.
      while (left > 1e-9) {
        const mass = left - unit < unit * 0.01 ? left : Math.min(unit, left);
        left -= mass;
        const heap = await StuffApi.clone<Stuff>(opts.template, undefined, { madeFrom: opts.madeFrom }).catch(
          () => null,
        );
        if (!heap) break;
        if (MixinApi.isTangible(heap)) heap.setMass(Quantity.of(mass, 'kg'));
        if (MixinApi.isComposition(heap)) heap.setMakeup([{ materialPath: alkaliPath, fraction: strength }]);
        if (opts.into && MixinApi.isContainer(opts.into) && MixinApi.isContainable(heap)) {
          const into = opts.into;
          ContainmentApi.move(heap, into);
        }
        heaps.push(heap);
      }
      return heaps;
    }

    public takeAsh(): number {
      const kg = this.ashKg;
      this.ashKg = 0;
      this.ashAlkaliKg = 0;
      return kg;
    }

    /**
     * ⭐ The grate chokes. Measured against the burner's OWN capacity — a
     * great hearth holds more ash than a stove before it suffers: clear
     * below `fire.ash.chokeStartShare` of it, down to
     * `fire.ash.chokedDraught` at `fire.ash.chokeFullShare`, linear
     * between.
     */
    public ashChoke(): number {
      const cap = this.effectiveCapacityKg();
      if (!(cap > 0) || !(this.ashKg > 0)) return 1;
      const start = burnerDial(AppSettingKeys.fireAshChokeStartShare, 0.1) * cap;
      const full = burnerDial(AppSettingKeys.fireAshChokeFullShare, 0.3) * cap;
      const floor = burnerDial(AppSettingKeys.fireAshChokedDraught, 0.4);
      if (this.ashKg <= start) return 1;
      if (this.ashKg >= full || full <= start) return floor;
      const t = (this.ashKg - start) / (full - start);
      return 1 - t * (1 - floor);
    }

    /**
     * What this fire gives off besides its CO₂ and smoke, for `kg` burnt —
     * each fuel's own `combustionProducts`, by its share of the bed
     * (cleanliness D22): a lump of sulfur on the coals breathes sulfur
     * dioxide into the room.
     */
    public combustionProductsFor(kg: number): { material: string; litres: number }[] {
      if (!(kg > 0)) return [];
      const total = this.fuelRemaining();
      if (!(total > 0)) return [];
      const out: { material: string; litres: number }[] = [];
      const shares: Array<[Material, number]> = [];
      const slot = this.fuelSlot();
      if (slot !== null) {
        const m = slot.getMaterial();
        if (m) shares.push([m, 1]);
      } else {
        for (const [path, mass] of Object.entries(this.fuelBed)) {
          const m = MaterialApi.materials().peek(path);
          if (m && mass > 0) shares.push([m, mass / total]);
        }
      }
      for (const [m, share] of shares) {
        for (const p of MixinApi.hasCombustion(m) ? m.getCombustionProducts() : []) {
          out.push({ material: p.material, litres: p.litresPerKg * kg * share });
        }
      }
      return out;
    }

    /** The vessel's ceiling (K) — what it can hold, with fuel that hot. */
    public burnTemperatureK: number = BURNER_DEFAULTS.DEFAULT_BURN_TEMPERATURE_K;
    /** The temperature multiplier applied when the bellows is working. */
    public bellowsMultiplier: number = 1;
    /** Is the bellows boosting right now. */
    public bellowsActive = false;
    /** Is the furnace alight (a Campfire seed starts lit). */
    public lit = true;
    /**
     * The most power (W) this vessel can draw through itself at full
     * draught — the vessel's size, replacing `fuelBurnRatePerMin`. A
     * forge 20 kW, a hearth 6 kW, a lamp 80 W.
     */
    public maxBurnPowerW: number = 0;
    /**
     * The share of the power that reaches what is in or on this fire
     * (sugar D2) — `0..1`. See {@link Burner.getHeatTransferFraction}.
     */
    public heatTransferFraction: number =
      BURNER_DEFAULTS.DEFAULT_POWER_TRANSFER_FRACTION;
    /** How much fuel the bed holds, in kg. */
    public fuelCapacityKg: number = 0;
    /**
     * ⭐ **The fuel bed: kilograms, by Material template path.** A row
     * may seed a starting charge; `stoke` is how anybody adds more.
     */
    public fuelBed: Record<string, number> = {};

    /**
     * The restore door for the fuel bed (load-on-use W8): the bed is keyed
     * by the materials it holds, and they load with the burner.
     */
    public setFuelBed(value: Record<string, number>): Promise<void> | undefined {
      this.fuelBed = value ?? {};
      return MaterialApi.materials().ensureCited(Object.keys(this.fuelBed));
    }
    /**
     * The air control, `0..1` — a damper, a wick, a tuyère, the ash you
     * bank a hearth down under. ⭐ On the mixin because **every** fire
     * has one; no `isX` guard re-narrows the host set.
     */
    public draught: number = 1;
    /**
     * Is the flame behind gauze. `false` everywhere except the one row
     * that says otherwise — a safety lamp, which is a CONSTRUCTION fact
     * about the lamp and therefore content, not a class.
     */
    public flameEnclosed = false;
    /** Game-time (s) of the last fuel reconcile; `-1` = unseeded. */
    public burnerFuelClockStamp = UNSTAMPED;

    private get burnerHost(): Stuff & Thermal {
      return this as unknown as Stuff & Thermal;
    }

    public isLit(): boolean {
      return this.lit;
    }

    // ---------- the extension points ----------

    /**
     * ⭐ Where this fire's energy comes from. A class-level statement
     * about what the object IS, not a runtime guard.
     *
     * @hook Override to `{kind: 'worked'}` on a conjured flame. The
     *   default is the fuel bed, which is every real fire.
     */
    protected fuelSource(): FuelSource {
      return { kind: 'bed' };
    }

    /**
     * ⭐ The bulk slot that IS this vessel's fuel tank, or `null` when
     * its fuel is solid and goes on a grate.
     *
     * @hook Override on a vessel whose interior is its tank — a lantern,
     *   whose only fuelling act is `fill lantern from cask`. ⚠ A
     *   `Still` does NOT override it: a still's interior is the WASH and
     *   its fire is a firebox you stoke. That distinction is exactly why
     *   this is a hook on the class rather than an `isBulkable` test at
     *   the call site, which would have made every still's own charge
     *   into its own fuel.
     */
    protected fuelSlot(): BulkSlot | null {
      return null;
    }

    public drawsAir(): boolean {
      return true;
    }

    // ---------- the fuel ----------

    public fuelRemaining(): number {
      if (this.fuelSource().kind === 'worked') return Infinity;
      const slot = this.fuelSlot();
      if (slot !== null) {
        const litres = slot.available();
        if (!(litres > 0)) return 0;
        // ⭐ A liquid burns by its FIGURE (idea-rows D6): a tank of slip or
        // water holds no fuel, so `light` refuses it as `no-fuel` — found by
        // the idea-rows drive, where a lantern of glaze slip caught.
        const fuel = slot.getMaterial();
        if (!fuel || !MixinApi.hasCombustion(fuel) || !(fuel.getHeatOfCombustion().rawValue() > 0)) return 0;
        const density = fuel.getDensity().rawValue();
        return density > 0 ? (litres * density) / 1000 : 0;
      }
      let kg = 0;
      for (const mass of Object.values(this.fuelBed)) {
        if (mass > 0) kg += mass;
      }
      return kg;
    }

    public fuelEnergyJ(): number {
      const slot = this.fuelSlot();
      if (slot !== null) {
        const material = slot.getMaterial();
        if (!material || !MixinApi.hasCombustion(material)) return 0;
        return (
          this.fuelRemaining() * material.getHeatOfCombustion().rawValue() * 1e6
        );
      }
      let joules = 0;
      for (const [path, mass] of Object.entries(this.fuelBed)) {
        if (!(mass > 0)) continue;
        const material = MaterialApi.materials().peek(path);
        if (!material || !MixinApi.hasCombustion(material)) continue;
        joules += mass * material.getHeatOfCombustion().rawValue() * 1e6;
      }
      return joules;
    }

    public fuelMaterials(): Material[] {
      const slot = this.fuelSlot();
      if (slot !== null) {
        const material = slot.getMaterial();
        return material && this.fuelRemaining() > 0 ? [material] : [];
      }
      const out: { material: Material; mass: number }[] = [];
      for (const [path, mass] of Object.entries(this.fuelBed)) {
        if (!(mass > 0)) continue;
        const material = MaterialApi.materials().peek(path);
        if (material) out.push({ material, mass });
      }
      out.sort((a, b) => b.mass - a.mass);
      return out.map((e) => e.material);
    }

    public burningNotes(): SmellNote[] {
      if (!this.isLit()) return [];
      const slot = this.fuelSlot();
      const beds: [Material, number][] = [];
      if (slot !== null) {
        const material = slot.getMaterial();
        if (material) beds.push([material, this.fuelRemaining()]);
      } else {
        for (const [path, mass] of Object.entries(this.fuelBed)) {
          const material = MaterialApi.materials().peek(path);
          if (material && mass > 0) beds.push([material, mass]);
        }
      }
      const out: SmellNote[] = [];
      for (const [material, kg] of beds) {
        if (!MixinApi.hasCombustion(material)) continue;
        for (const tag of material.getBurning()) {
          out.push({ aroma: tag.aroma, ou: tag.strength * Math.sqrt(kg) });
        }
      }
      return out;
    }

    public fuelMaterial(): Material | null {
      return this.fuelMaterials()[0] ?? null;
    }

    /**
     * What share of the bed, by mass, is this material — ⭐ what a mixed
     * charge's imparted smoke is weighted by. Half peat and half oak
     * reads half as smoky, which is both true and the thing a maltster
     * actually controls.
     */
    public fuelShareOf(material: Material): number {
      for (const entry of this.fuelShares()) {
        if (entry.material === material) return entry.share;
        const a = entry.material.getTemplatePath();
        const b = material.getTemplatePath();
        if (a !== null && a === b) return entry.share;
      }
      return 0;
    }

    /**
     * The share of the bed each fuel holds, by mass — what a mixed
     * charge's flame temperature and imparted smoke are weighted by.
     */
    private fuelShares(): { material: Material; share: number }[] {
      const total = this.fuelRemaining();
      if (!(total > 0)) return [];
      const slot = this.fuelSlot();
      if (slot !== null) {
        const material = slot.getMaterial();
        return material ? [{ material, share: 1 }] : [];
      }
      const out: { material: Material; share: number }[] = [];
      for (const [path, mass] of Object.entries(this.fuelBed)) {
        if (!(mass > 0)) continue;
        const material = MaterialApi.materials().peek(path);
        if (material) out.push({ material, share: mass / total });
      }
      return out;
    }

    // ---------- air, power, heat, light ----------

    /**
     * The air control's effect, with the **banked floor**: you can shut
     * a fire down but you cannot shut it off. ⭐ Banking is this dial at
     * its floor and nothing else — there is no banking mechanism, which
     * is why *leave it banked and come back to it still in* is
     * arithmetic rather than a feature.
     */
    private draughtFactor(): number {
      const floor = burnerDial(AppSettingKeys.fireDraughtBanked, 0.05);
      const d = Number.isFinite(this.draught) ? this.draught : 1;
      // A choked grate takes air the vents would give (above the banked
      // floor: ash smothers a fire, it does not put it out).
      return Math.max(Math.min(1, d) * this.ashChoke(), floor);
    }

    /** The scope whose medium this fire breathes, or `null`. */
    private airScope(): (Stuff & Container & Atmospheric) | null {
      let at: Stuff | null = this as unknown as Stuff;
      let depth = 32;
      while (at !== null && depth-- > 0) {
        if (
          MixinApi.isAtmospheric(at) &&
          MixinApi.isContainer(at) &&
          (at as unknown as Atmospheric).getVolume() !== null
        ) {
          return at as unknown as Stuff & Container & Atmospheric;
        }
        at = standsIn(at);
      }
      return null;
    }

    /**
     * ⭐ How much of the medium here is something that would BURN — the
     * biggest flammable content's fraction, 0..1.
     *
     * A content is flammable when its material has a heat of combustion,
     * which is the same number that gives a fuel its flame temperature.
     * So firedamp is flammable because it is a fuel, and the `look` line
     * and the flash read one fact.
     */
    public flammableShare(): number {
      const scope = this.airScope();
      if (scope === null) return 0;
      let worst = 0;
      for (const c of BiomeApi.resolveAtmosphereContentsFor(
        scope as unknown as Stuff & Container,
      )) {
        if (!(c.amount > worst)) continue;
        const material = MaterialApi.materials().peek(c.type);
        if (!material || !MixinApi.hasCombustion(material)) continue;
        if (!(material.getHeatOfCombustion().rawValue() > 0)) continue;
        worst = c.amount;
      }
      return worst;
    }

    public completeness(): number {
      // Under the water nothing burns at all (underwater D29 seam 1).
      const medium = BiomeApi.mediumFor(this as unknown as Stuff);
      if (medium.immersed && !medium.atSurface) return 0;
      const scope = this.airScope();
      const airShare =
        scope === null
          ? 1
          : BiomeApi.airShareOf(
              BiomeApi.resolveAtmosphereContentsFor(
                scope as unknown as Stuff & Container,
              ),
            );
      const needed = burnerDial(AppSettingKeys.fireAirCompleteAirShare, 0.85);
      if (!(needed > 0)) return 1;
      // ⭐⭐ The draught and the room's air are the SAME lever from two
      // sides: a fire gets the air it is allowed to draw, and it is
      // allowed to draw what its vents admit of what is there. One
      // product, so closing the damper in a clean room and opening it
      // in a foul one starve the fire identically — which is true, and
      // is what makes AC4 (starve the draught → sooty) and AC7 (fill
      // the room → sooty) one mechanism instead of two.
      const c = (this.draughtFactor() * airShare) / needed;
      return c > 1 ? 1 : c < 0 ? 0 : c;
    }

    public burnPowerW(): number {
      const mult = this.bellowsActive ? this.bellowsMultiplier : 1;
      const ceiling =
        this.effectiveMaxPowerW() * this.draughtFactor() * mult;
      if (this.fuelSource().kind === 'worked') return ceiling;
      const kg = this.fuelRemaining();
      if (!(kg > 0)) return 0;
      // ⭐ Duration comes from MASS. A small charge in a big forge burns
      // at the charge's rate, not the forge's — which is why a heavy log
      // outlasts kindling of the same wood with no "size" field anywhere.
      const byFuel = kg * burnerDial(AppSettingKeys.firePowerPerKgW, 1500);
      return Math.min(ceiling, byFuel);
    }

    private effectiveMaxPowerW(): number {
      return this.maxBurnPowerW > 0
        ? this.maxBurnPowerW
        : burnerDial(AppSettingKeys.fireBurnerDefaultMaxPowerW, 8000);
    }

    private effectiveCapacityKg(): number {
      return this.fuelCapacityKg > 0
        ? this.fuelCapacityKg
        : burnerDial(AppSettingKeys.fireBurnerDefaultCapacityKg, 10);
    }

    /**
     * The hottest flame this bed can make, in K — derived from the
     * fuel's `heatOfCombustion`, mass-weighted across a mixed charge.
     *
     * ⭐ A linear map, and it has to be: the comparison it is ever put
     * to is *will this fuel reach this vessel's ceiling*, and the real
     * adiabatic flame temperatures of solid fuels sit in a narrow band
     * that a linear read off the one authored number reproduces to
     * within the accuracy anybody can act on. Charcoal reaches a
     * smelting furnace's 1590 K and oak does not, which is the fact the
     * metal chain already asserts in prose.
     */
    private fuelFlameK(): number {
      const shares = this.fuelShares();
      if (shares.length === 0) return 0;
      const base = burnerDial(AppSettingKeys.fireFlameBaseK, 300);
      const perMJ = burnerDial(AppSettingKeys.fireFlameKPerMJkg, 65);
      let k = 0;
      for (const { material, share } of shares) {
        k += share * (base + perMJ * (MixinApi.hasCombustion(material) ? material.getHeatOfCombustion().rawValue() : 0));
      }
      return k;
    }

    public getHeldTemperatureK(): number {
      const mult = this.bellowsActive ? this.bellowsMultiplier : 1;
      const vesselCeiling = this.burnTemperatureK * mult * this.heatCeilingFactor();
      const flame =
        this.fuelSource().kind === 'worked' ? Infinity : this.fuelFlameK();
      const reachable = flame > 0 ? Math.min(vesselCeiling, flame) : vesselCeiling;
      // Starved runs cooler — the 1000 K / 750 K continuity, made
      // continuous.
      const starved = burnerDial(
        AppSettingKeys.fireIncompleteTemperatureFactor,
        0.75,
      );
      const c = this.completeness();
      return reachable * (starved + (1 - starved) * c);
    }

    public isBellowsActive(): boolean {
      return this.bellowsActive;
    }

    /** The bellows boost factor (1 = no bellows fitted). */
    public getBellowsMultiplier(): number {
      return this.bellowsMultiplier;
    }

    public setBellowsActive(active: boolean): void {
      this.bellowsActive = active === true;
    }

    // ---------- ⭐ the bellows speaks the pump protocol ----------

    /**
     * Working the bellows, as a {@link Pumpable}: an INSTANT act
     * (`durationMs: 0`) that toggles. ⭐ The three refusals and both scenes
     * are the ones `PumpController` printed before the pump build, moved
     * here verbatim — a bellows-less, cold or unfuelled furnace declines
     * exactly as it always did (pump build AC 10).
     */
    public async planPump(_by: Stuff): Promise<PumpPrognosis> {
      const self = this as unknown as Stuff;
      if (this.bellowsMultiplier <= 1) {
        return {
          kind: 'refusal',
          reason: 'no-bellows',
          prose: Mml.compose`${Mml.thing(self)} has no bellows to work.`,
        };
      }
      if (!this.bellowsActive && (!this.isLit() || this.fuelRemaining() <= 0)) {
        return {
          kind: 'refusal',
          reason: 'not-lit',
          prose: Mml.compose`You work the bellows, but ${Mml.thing(self)} is cold — air without fire moves nothing.`,
        };
      }
      return {
        kind: 'plan',
        durationMs: 0,
        effortW: 0,
        beginSelf: null,
        beginPeers: null,
        token: !this.bellowsActive,
      };
    }

    public async completePump(by: Stuff, token: unknown): Promise<PumpResult> {
      const self = this as unknown as Stuff;
      const next = token === true;
      this.setBellowsActive(next);
      return next
        ? {
            self: Mml.compose`You lean into the bellows, and ${Mml.thing(self)} roars up white-hot.`,
            peers: Mml.compose`${Mml.actor(by)} works the bellows; ${Mml.thing(self)} roars up white-hot.`,
            litres: 0,
          }
        : {
            self: Mml.compose`You ease off the bellows, and ${Mml.thing(self)} settles back to its banked glow.`,
            peers: Mml.compose`${Mml.actor(by)} eases off the bellows of ${Mml.thing(self)}.`,
            litres: 0,
          };
    }

    public getDraught(): number {
      return this.draught;
    }

    public draughtFor(word: string): number | null {
      return DRAUGHT_WORDS[word.trim().toLowerCase()] ?? null;
    }

    public bank(): BankRefusal | ActOutcome<undefined> {
      if (!this.isLit()) return { ok: false, reason: 'not-lit' };
      this.setDraught(burnerDial(AppSettingKeys.fireDraughtBanked, 0.05));
      return { ok: true, facts: undefined };
    }

    public setDraught(value: number): void {
      if (!Number.isFinite(value)) return;
      this.settleRoomAir();
      this.draught = Math.max(0, Math.min(1, value));
      this.restampHeated();
    }

    public isFlameEnclosed(): boolean {
      return this.flameEnclosed === true;
    }

    public setBurnTemperatureK(value: number): void {
      if (Number.isFinite(value) && value >= 0) this.burnTemperatureK = value;
    }
    public setBellowsMultiplier(value: number): void {
      if (Number.isFinite(value) && value >= 1) this.bellowsMultiplier = value;
    }
    public setMaxBurnPowerW(value: number): void {
      if (Number.isFinite(value) && value >= 0) this.maxBurnPowerW = value;
    }
    public setHeatTransferFraction(value: number): void {
      if (Number.isFinite(value) && value > 0 && value <= 1) {
        this.heatTransferFraction = value;
      }
    }
    public getHeatTransferFraction(): number {
      return this.heatTransferFraction;
    }
    public deliveredPowerW(): number {
      return this.burnPowerW() * this.getHeatTransferFraction();
    }
    public setFuelCapacityKg(value: number): void {
      if (Number.isFinite(value) && value >= 0) this.fuelCapacityKg = value;
    }
    public setFlameEnclosed(value: boolean): void {
      this.flameEnclosed = value === true;
    }

    /**
     * ⭐⭐ **Luminosity is incandescent soot.**
     *
     * A clean flame is nearly invisible and a sooty one is bright, so
     * one draught dial drives heat, light and exhaust in three
     * directions at once: open the vents and the fire runs hotter,
     * cleaner and *dimmer*; shut them and it cools, smokes and glares.
     * That is why a gas lamp is disappointing until somebody invents a
     * mantle, and the fire build gets the mantle problem for free rather
     * than authoring it.
     *
     * Two floors, because sootiness is a property of the FUEL and not of
     * the draught alone:
     *
     *  - a **solid or liquid** fuel's flame is a cloud of particles and
     *    is luminous even when it is burning well (`sootyFloor`);
     *  - a **gas**, and a worked flame with no matter in it at all,
     *    burns clean and dim (`cleanFloor`).
     *
     * ⚠ The other three lit-gates in the tree stay where they are:
     * `ColdLight`/`SconceLamp` is a switch and a place's own wired lights
     * read its premises' supply (`LightingMixin`, alpha-places W10). Folding
     * them in here would be a mixin on the wrong host —
     * a glowcap jar is a fungus, not a fire.
     */
    getEmittedFlux(): Quantity<'lumen'> {
      this.reconcileBurnerFuel();
      if (!this.lit || !(this.fuelRemaining() > 0)) {
        return Quantity.of(0, 'lumen');
      }
      // `super.getEmittedFlux` is unavailable to the type system here —
      // the base is `MixinConstructor<Stuff>`, and tightening it to
      // require `LightSource` would refuse a furnace that is not one.
      // The prototype read is the same lookup `super` would do, and it
      // follows the chain, so a base that inherits the method still
      // answers.
      const base = Base.prototype as {
        getEmittedFlux?: () => Quantity<'lumen'>;
      };
      const ceiling = base.getEmittedFlux
        ? base.getEmittedFlux.call(this).rawValue()
        : 0;
      if (!(ceiling > 0)) return Quantity.of(0, 'lumen');

      const floor = this.luminosityFloor();
      const c = this.completeness();
      const lum = floor + (1 - floor) * (1 - c);
      // ⭐ And a banked fire is EMBERS, not a dim bonfire: how much light
      // there is also depends on how much fire there is.
      const full =
        this.effectiveMaxPowerW() *
        burnerDial(AppSettingKeys.fireLightFullSizeFraction, 0.25);
      const size = full > 0 ? Math.min(1, this.burnPowerW() / full) : 1;
      return Quantity.of(ceiling * lum * size, 'lumen');
    }

    /** How luminous this fuel's flame is at its cleanest. */
    private luminosityFloor(): number {
      const clean = burnerDial(AppSettingKeys.fireLightCleanFloor, 0.15);
      if (this.fuelSource().kind === 'worked') return clean;
      const material = this.fuelMaterial();
      if (material === null) return clean;
      return isGasMaterial(material)
        ? clean
        : burnerDial(AppSettingKeys.fireLightSootyFloor, 0.6);
    }

    // Pinned hot while lit + fuelled; passive embers otherwise.
    getTemperature(): Quantity<'K'> {
      this.reconcileBurnerFuel();
      if (this.lit && this.fuelRemaining() > 0) {
        return Quantity.of(this.getHeldTemperatureK(), 'K');
      }
      // Through the base's prototype: `NestingConstructor` types `super` as
      // the constraint, which declares no temperature (Thermal's, beneath).
      return (Base.prototype as { getTemperature(): Quantity<'K'> }).getTemperature.call(this);
    }

    // ---------- stoking ----------

    /**
     * ⭐⭐ **Put matter in the fire** — the act no fire in this game
     * could accept before, which is why none of them could run twice.
     *
     * The item is consumed into the bed by its own mass and material, so
     * what the fire is burning is a fact about what somebody put in it.
     * Three refusals, each of which is the object answering for itself:
     * a stone has no heat of combustion, a sodden turf carries its own
     * water, and a full bed is full.
     */
    public stoke(item: Stuff): StokeOutcome {
      if (this.fuelSlot() !== null) return { ok: false, reason: 'no-bed' };
      if (this.fuelSource().kind === 'worked') {
        return { ok: false, reason: 'no-bed' };
      }
      if (!MixinApi.isTangible(item)) return { ok: false, reason: 'not-matter' };
      const material = item.getMaterial();
      if (!material || !MixinApi.hasCombustion(material)) return { ok: false, reason: 'not-fuel' };
      if (!(material.getHeatOfCombustion().rawValue() > 0)) {
        return { ok: false, reason: 'not-fuel' };
      }
      if (burnerFireLogic().tooWetToCatch(item)) {
        return { ok: false, reason: 'too-wet' };
      }
      return this.bedItem(item);
    }

    /** Lay a piece of fuel matter on the bed — `stoke` past its wet gate. */
    private bedItem(item: Stuff): StokeOutcome {
      if (!MixinApi.isTangible(item)) return { ok: false, reason: 'not-matter' };
      const material = item.getMaterial();
      if (!material) return { ok: false, reason: 'not-fuel' };
      const kg = item.getMass().rawValue();
      if (!(kg > 0)) return { ok: false, reason: 'not-matter' };
      if (this.fuelRemaining() + kg > this.effectiveCapacityKg()) {
        return { ok: false, reason: 'bed-full' };
      }
      const path = material.getTemplatePath();
      if (path === null) return { ok: false, reason: 'not-fuel' };
      this.reconcileBurnerFuel();
      this.fuelBed[path] = (this.fuelBed[path] ?? 0) + kg;
      StuffApi.destruct(item);
      this.restampHeated();
      return { ok: true, kg, material: material.getName() };
    }

    /** Spend what is left. The dregs are not worth tracking. */
    private clearFuelBed(): void {
      const slot = this.fuelSlot();
      if (slot !== null) {
        const left = slot.available();
        if (left > 0) slot.debit(left);
        return;
      }
      this.fuelBed = {};
    }

    public consumeFuel(kg: number): void {
      if (!(kg > 0)) return;
      const slot = this.fuelSlot();
      if (slot !== null) {
        const density = slot.getMaterial()?.getDensity().rawValue() ?? 0;
        if (density > 0) slot.debit((kg * 1000) / density);
        return;
      }
      const total = this.fuelRemaining();
      if (!(total > 0)) return;
      const fraction = Math.min(1, kg / total);
      for (const path of Object.keys(this.fuelBed)) {
        const mass = this.fuelBed[path] ?? 0;
        // ⭐ What burns leaves its ash in the grate (cleanliness D24).
        const material = MaterialApi.materials().peek(path);
        const ash = material && MixinApi.hasCombustion(material) ? material.getAshFraction() : 0;
        if (ash > 0) {
          this.ashKg += mass * fraction * ash;
          // ⭐ …and the alkali in it, by the same material (potash D1).
          this.ashAlkaliKg += mass * fraction * ash * (material && MixinApi.hasCombustion(material) ? material.getAlkaliShare() : 0);
        }
        const left = mass - mass * fraction;
        if (left > 1e-9) this.fuelBed[path] = left;
        else delete this.fuelBed[path];
      }
    }

    public reconcileBurnerFuel(): void {
      // ⭐ A read never writes (crowded-rooms): inside a walk that holds the
      // world still — the light walk asks every source for its flux — the
      // fuel is read as it stands and the burn is left to the next ordinary
      // read, which catches up from the unchanged stamp. Without this a lit
      // lamp turned every light read into a `bulkAmount` write (found by the
      // test-world-lifecycle drive: `douse lamp` / `analyze light`).
      if (ExecutionContextApi.worldHeldStill) return;
      const now = burnerNowSeconds();
      if (now === null) return;
      if (this.burnerFuelClockStamp === UNSTAMPED) {
        this.burnerFuelClockStamp = now;
        return;
      }
      const elapsed = now - this.burnerFuelClockStamp;
      if (elapsed <= 0 || elapsed > BURNER_DEFAULTS.MAX_REASONABLE_GAP_SEC) {
        this.burnerFuelClockStamp = now;
        return;
      }
      this.burnerFuelClockStamp = now;
      if (!this.lit) return;
      if (this.fuelSource().kind === 'worked') return;
      if (!(this.fuelRemaining() > 0)) return;
      const kg = this.kgBurntOver(elapsed);
      if (kg > 0) this.consumeFuel(kg);
      // ⭐⭐ The guttering tail, and it needs a floor. Below the point
      // where `maxBurnPowerW` stops binding, the power is proportional to
      // the mass left — so the drain becomes exponential and the bed
      // approaches zero without ever reaching it. The burnout edge would
      // never fire, and a lamp would stay faintly lit forever on a
      // milligram of oil. ⚠ Found by a test that expected a lamp to be
      // out after eighteen game hours and found 29 g left.
      if (this.fuelRemaining() < FUEL_FLOOR_KG) this.clearFuelBed();
      if (!(this.fuelRemaining() > 0)) {
        // Burnout edge — release the pin at the held temperature, go dark.
        this.burnerHost.setContentsTemperature(this.getHeldTemperatureK());
        this._goOut();
      }
    }

    /**
     * The mass this fire spends over `dtS` game-seconds: its power
     * divided by the energy density of what it is burning. ⭐ Energy in,
     * mass out — the thing a `%`/minute rate could never express.
     */
    private kgBurntOver(dtS: number): number {
      if (!(dtS > 0)) return 0;
      const joules = this.burnPowerW() * dtS;
      if (!(joules > 0)) return 0;
      const shares = this.fuelShares();
      let mjPerKg = 0;
      for (const { material, share } of shares) {
        mjPerKg += share * (MixinApi.hasCombustion(material) ? material.getHeatOfCombustion().rawValue() : 0);
      }
      if (!(mjPerKg > 0)) return 0;
      return Math.min(this.fuelRemaining(), joules / (mjPerKg * 1e6));
    }

    public exhaustTick(dtS: number): void {
      if (!this.lit || !(dtS > 0)) return;
      const scope = this.airScope();
      if (scope === null) return;
      const c = this.completeness();
      const complete = c >= 1;
      if (this.fuelSource().kind === 'worked') {
        // ⭐ No matter, so no soot — but the power still has to come out
        // of the room's air, which is why a worked fire smothers too.
        const kgEquivalent =
          (this.burnPowerW() * dtS) /
          (burnerDial(AppSettingKeys.fireWorkedFlameMJPerKg, 16) * 1e6);
        burnerFireLogic().emitExhaust(
          scope as unknown as Stuff & Container,
          kgEquivalent,
          true,
        );
        return;
      }
      const kg = this.kgBurntOver(dtS);
      if (kg > 0) {
        burnerFireLogic().emitExhaust(
          scope as unknown as Stuff & Container,
          kg,
          complete,
          this.combustionProductsFor(kg),
        );
      }
    }

    public heatContents(): void {
      if (!this.lit || this.fuelRemaining() <= 0) return;
      const held = this.getHeldTemperatureK();
      const scope = standsIn(this as unknown as Stuff);
      if (scope === null || !MixinApi.isContainer(scope)) return;
      for (const occ of (scope as Stuff & Container).getContents()) {
        const s = occ as unknown as Stuff;
        if (s === (this as unknown as Stuff) || s.isDestroyed()) continue;
        if (!MixinApi.isThermal(s) || !MixinApi.isMeltable(s)) continue;
        const temp = s.getTemperature().rawValue();
        if (temp >= held) continue; // already at the furnace's heat
        const mat = MixinApi.isTangible(s) ? s.getMaterial() : null;
        const massKg = (s as unknown as { getMass(): Quantity<'kg'> })
          .getMass()
          .rawValue();
        let c = mat ? mat.getSpecificHeat().rawValue() : 0;
        if (c <= 0) c = 4186;
        const joules =
          (held - temp) * massKg * c * BURNER_DEFAULTS.HEAT_TRANSFER_FRACTION;
        s.depositHeat(joules);
        if (MixinApi.isThermal(s)) s.reconcilePhase();
      }
    }

    /**
     * The furnace's **heat scope** — what it holds (a `Container`
     * furnace: an oven chamber) and what is placed on it (a `Placing`
     * furnace: a pot on a campfire). Distinct from `heatContents`'
     * scope, which is the furnace's room SIBLINGS: that is radiant
     * transfer to a workpiece brought near a forge, and it is a
     * different mechanism from being inside the fire.
     */
    public restampHeated(): void {
      const self = this as unknown as Stuff;
      const heated: (Stuff & Thermal)[] = [];
      if (MixinApi.isContainer(self)) {
        for (const occ of self.getContents()) {
          const s = occ as unknown as Stuff;
          if (s !== self && !s.isDestroyed() && MixinApi.isThermal(s)) {
            heated.push(s);
          }
        }
      }
      if (MixinApi.isPlacing(self)) {
        for (const occ of self.getPlaced()) {
          const s = occ as unknown as Stuff;
          if (s !== self && !s.isDestroyed() && MixinApi.isThermal(s)) {
            heated.push(s);
          }
        }
      }
      for (const body of heated) void body.restamp();
    }

    /**
     * ⭐⭐ Bring the room's air CURRENT before this fire's output changes.
     * A room's envelope integrates lazily, on read, with the heaters as
     * they are at the read — so a stove lit just now was credited for
     * every hour since anybody last read the room. Live (rubber browser
     * drive): a stove lit in a cold glasshouse, and the tree tapped a
     * moment later said *"It has gone too warm"* — the hours nobody
     * watched had been billed at the stove's full output. Settling first
     * closes the gap at the OLD output, so the change bills only forward.
     * A no-op for a fire that does not warm the room (a forge).
     */
    private settleRoomAir(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isSpaceHeating(self)) return;
      const room = standsIn(self);
      if (room && MixinApi.isAtmospheric(room)) room.reconcileEnvelope();
    }

    /**
     * The one place lit state goes false from inside this class — so
     * the burnout edge and `_setLit(false)` restamp identically. ⚠ The
     * burnout edge wrote `this.lit = false` directly before, and
     * therefore skipped a restamp path its sibling ran.
     */
    private _goOut(): void {
      this.settleChamber();
      this.settleRoomAir();
      this.lit = false;
      this.ventChamberAir();
      this.restampHeated();
    }

    @CallSecurity(SecurityPolicies.ApiOnly)
    @Final
    @Unshadowable
    public _setLit(value: boolean): void {
      if (this.lit && value !== true) this.settleChamber();
      this.settleRoomAir();
      this.lit = value === true;
      if (!this.lit) this.ventChamberAir();
      // ⭐ The eighth re-stamp trigger class (the `Atmospheric
      // .setTemperature` fan-out shape): lighting or dousing changes
      // the ambient of everything the furnace heats, and the cached
      // ambient has no lazy re-resolve.
      this.restampHeated();
    }

    // -------- the combustion face (forwards into FireLogic) --------

    /** Light the furnace (the `light` verb's appliance arm). Sealed —
     * the combustion driver is the one writer of lit state. */
    @Final
    @Unshadowable
    public ignite(): IgniteOutcome {
      return burnerFireLogic().ignite(this as unknown as Stuff);
    }

    /** Put the furnace out (and wet it); returns whether it was lit. */
    @Final
    @Unshadowable
    public douse(): boolean {
      return burnerFireLogic().douse(this as unknown as Stuff);
    }

    public async ignitePlanFor(by: Stuff): Promise<IgnitePlan> {
      return this.instantFirePlan<IgniteRefusal>(async () => {
        const out = this.ignite();
        if (!out.lit) return { ok: false, reason: out.reason ?? 'not-flammable' };
        await this.onFireStart(by);
        return { ok: true, facts: undefined };
      });
    }

    public async extinguishPlanFor(_by: Stuff): Promise<ExtinguishPlan> {
      // Read now as well as at completion (the fire may have gone out
      // between): a fire that is out is not doused.
      const burning = this.isLit();
      return this.instantFirePlan<ExtinguishRefusal>(() =>
        burning && this.douse() ? { ok: true, facts: undefined } : { ok: false, reason: 'not-burning' },
      );
    }

    /** An instant act at the fire: no time, no effort, its verdict at completion. */
    private instantFirePlan<X extends ActRefusal<string>>(
      run: () => ActDone<undefined, X> | Promise<ActDone<undefined, X>>,
    ): ActPlan<undefined, undefined, X> {
      return { ok: true, durationMs: 0, effortW: 0, facts: undefined, onComplete: run };
    }

    /** Advance one burning tick (fuel drain; self-extinguish at empty). */
    @Final
    @Unshadowable
    public advanceBurn(): void {
      burnerFireLogic().advance(this as unknown as Stuff);
    }
  }

  return BurnerMixin;
}

/**
 * Is this material a gas where anybody is standing? ⭐ Derived from the
 * boiling point against the standard ambient — there is no `phase`
 * field, and phase stays a consequence of the material and the place.
 */
function isGasMaterial(material: Material): boolean {
  if (!MixinApi.hasVolatility(material)) return false;
  const bp = material.getBoilingPoint().rawValue();
  if (!(bp > 0)) return false;
  return bp <= burnerDial(AppSettingKeys.atmosphereStandardK, 293);
}

/** One numeric dial read, falling back to the literal when unseeded. */
function burnerDial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw == null || raw === '') return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/** In-session game-time (seconds), or null when no world clock runs. */
function burnerNowSeconds(): number | null {
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
    return null;
  }
  return WorldClockApi.getNow().rawValue();
}
