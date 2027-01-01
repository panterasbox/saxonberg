/**
 * Hive — ⭐⭐ **a colony in a box, and the box is why it is a `Vessel`.**
 *
 * What a winter costs a colony is decided by the wall it is living
 * behind, so the hive needs a volume, an area and a conductivity — which
 * is precisely `AtmosphericMixin`'s envelope arithmetic, the same one the
 * buildings use. A thick-walled box needs less honey than a thin one for
 * no reason other than physics, and the epoch ladder (skep → thin box →
 * thick box) is therefore two numbers on a row.
 *
 * ⚠⚠ **`AtmosphericMixin` is composed HERE, not inherited.** It sat on
 * `Vessel` when this build was planned and the base-class narrowing moved
 * it onto `ExitableVessel` in between, on the argument that *inside is
 * something you can only BE for a vessel you can go into* — thirty-seven
 * rows had claimed their own weather and not one authored a field. A hive
 * is the honest counter-case: you cannot go inside it, and the interior
 * climate is the entire mechanism. So the hive makes the claim itself
 * rather than every bag inheriting it, which is a better arrangement than
 * the plan's and costs three small overrides.
 *
 * It is **not** a `Livestock` (a Creature with a body plan, vitals, flesh
 * and a herd behind it — a colony has none of those) and **not** a
 * `Location` (you do not walk into it). When it is occupied it *is* the
 * colony you keep; when it is not, it is a box, and `getSpecies()`
 * answering `null` is what makes the taps go quiet without a guard.
 */

import { Traversal } from '@saxonberg/server/mud/lib/place/Traversal';
import type Exit from '@saxonberg/server/mud/lib/boundary/Exit';
import { Vessel } from '@saxonberg/server/mud/lib/stuff/Vessel';
import { AtmosphericMixin } from '@saxonberg/server/mud/lib/biome/Atmospheric';
import { DetailedMixin } from '@saxonberg/server/mud/lib/description/Detailed';
import { SealableMixin } from '@saxonberg/server/mud/lib/spatial/Sealable';
import { OrganismMixin } from '@saxonberg/server/mud/lib/species/Organism';
import { HandlingMixin } from '@saxonberg/server/mud/lib/husbandry/Handling';
import { ProducingMixin } from '@saxonberg/server/mud/lib/husbandry/Producing';
import type { TapTake } from '@saxonberg/server/mud/lib/husbandry/Producing';
import type { WorkDifficulty } from '@saxonberg/server/mud/lib/ground/Workable';
import { SplittableMixin, type Splittable } from '@saxonberg/server/mud/lib/ground/Splittable';
import type {
  TapClosedReason,
  TapSpec,
} from '@saxonberg/server/mud/lib/species/Species';
import { Template } from '@saxonberg/server/mud/lib/stuff/Template';
import { HandledMixin } from '@saxonberg/content-trade-ranching/source/lib/Handled';
import type { HandleReport } from '@saxonberg/content-trade-ranching/source/lib/Handled';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { Mml } from '@saxonberg/server/mud/api/mml';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';
import type { CommandContributions } from '@saxonberg/server/mud/api/command';
import type { EnclosureDefaults, RoofSpec } from '@saxonberg/server/mud/lib/spatial/Enclosed';
import type { VetoResult } from '@saxonberg/server/mud/lib/errors';
import type {
  SplitBegin,
  SplitDone,
  SplitRefusal,
  WorkLanding,
  WorkPlan,
} from '@saxonberg/server/mud/lib/ground/Workable';
import type { ActDone } from '@saxonberg/server/mud/lib/craft/ActPlan';
import type { Tooled } from '@saxonberg/server/mud/lib/craft/Tool';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import type { CompositionEntry } from '@saxonberg/server/mud/lib/material/Material';
import Tract from '@saxonberg/content-trade-farming/source/place/Tract';
import { ColonyMixin, APICULTURE } from '../lib/Colony';
import type { Colonial } from '../lib/Colony';
import HiveBox from './HiveBox';

/**
 * ⭐ Composition order, and every step of it is load-bearing:
 *
 *  - `OrganismMixin` INSIDE `ColonyMixin`, because the colony's species
 *    is what its taps and handling range are read from;
 *  - `ProducingMixin` OUTSIDE `ColonyMixin`, so `taps()` sees the
 *    vacant-box `getSpecies()` override and an empty hive accrues nothing;
 *  - `HandledMixin` and `HandlingMixin` side by side, never nested —
 *    nesting factories collapses TypeScript's inference through the chain.
 */
// mixin-order: diverges -- keeps the order its look reads in: in the
// canonical order its description lines (markupAugmenters, folded inner to
// outer) would come Detailed, Organism, Sealable rather than Detailed,
// Sealable, Organism. The tree has no one order for those lines yet; choosing
// one is the owner's.
const HiveBase = SplittableMixin(HandledMixin(
  HandlingMixin(
    ProducingMixin(
      ColonyMixin(
        OrganismMixin(SealableMixin(AtmosphericMixin(DetailedMixin(Vessel)))),
      ),
    ),
  ),
));

/**
 * The topic every scene this trade sends rides on — an act somebody
 * performed, which is what working a hive is. ⚠ `Scene.send()` THROWS
 * without one.
 */
const APICULTURE_TOPIC = 'act.deed';

/** Meters of wall a hive box has when its row does not say. */
const HIVE_WALL_M = 0.019;

/**
 * How far the forage walk will follow exits before giving up, however
 * cheap the edges are. ⚠ A cap on HOPS as well as on minutes, because a
 * warren of one-minute doorways would otherwise walk the whole realm.
 */
const FORAGE_HOP_CAP = 12;

/** One location's worth of what a colony can work. */
interface ForageCensus {
  /** Clover-equivalent m² of bloom, by the Material or crop it belongs to. */
  sources: Map<string, number>;
  totalM2: number;
  /** How many colonies are working this range, this one included. */
  hives: number;
  /** Flowering plants found, for the pollination push to pay back. */
  flowering: Stuff[];
  /** Game-seconds the census was taken. */
  stamp: number;
}

export default class Hive extends HiveBase implements Splittable {
  /**
   * ⭐ `rob` is the trade's one verb and the hive is what affords it.
   * It does NOT afford `milk` or `shear`: those live on `Livestock`, and
   * a hive offering them so a controller could decline them is the
   * re-narrowing tell.
   */
  static commandContributions: CommandContributions = {
    self: [],
    peers: [
      'trade/apiculture/cmd/apiculture/rob.yaml',
      // ⚠⚠ **`split` has to be AFFORDED, and the plan said it did not.**
      // The reachability table read *"none needed — `requires: any`"*,
      // which confuses the arg GATE with the affordance: `split.yaml`
      // gates nothing, and `trade-quarrying`'s `Block` is the only thing
      // in the game that offers the verb, from its own class static. So
      // implementing `Splittable` bought the hive nothing at all until
      // this line — `split hive` answered `unknown-verb`, which is the
      // affordance link failing closed and silent, and the drive is the
      // only instrument that reads it.
      'platform/cmd/ground/split.yaml',
    ],
    environment: [],
  };

  static fieldMeta: FieldMeta = {
    broodVolumeM3: { persistent: true, authorable: true },
    broodCombKg: { persistent: true, authorable: true },
    superCapacityKg: { persistent: true, authorable: true },
    combDrawn: { persistent: true, authorable: true },
  };

  /** Cubic meters of the brood box itself, before any super. */
  public broodVolumeM3 = 0.045;

  /** Kilograms of comb the brood box holds. */
  public broodCombKg = 8;

  /**
   * ⭐ **How much one `rob` takes** — a box-worth, not everything. This
   * is the number that makes AC 8's choice a choice: you rob again to
   * take more, and you stop to leave them some, and nothing warns you
   * either way.
   */
  public superCapacityKg = 12;

  /**
   * How much comb is drawn out and ready to fill, `[0, 1]`. Crushing
   * takes it away (you destroyed the comb to get the honey); spinning
   * gives it back. That difference IS the choice between the two
   * recipes, expressed as state rather than as a rule.
   */
  public combDrawn = 1;

  // ---------- the box ----------

  /** Every `HiveBox` in the hive — the supers. */
  private boxes(): HiveBox[] {
    const out: HiveBox[] = [];
    for (const item of this.getContents()) {
      if (item instanceof HiveBox) out.push(item);
    }
    return out;
  }

  /**
   * The interior, in m³ — the brood box plus every super in it. ⭐ Supers
   * are ordinary contents, so `put super in hive` is the supering act and
   * there is no verb for it.
   */
  public override getVolume(): Quantity<'m³'> | null {
    let v = this.broodVolumeM3;
    for (const box of this.boxes()) v += box.getVolumeM3();
    return v > 0 ? Quantity.of(v, 'm³') : null;
  }

  /** Kilograms of comb there is room for, brood box plus supers. */
  public combCapacityKg(): number {
    let kg = this.broodCombKg;
    for (const box of this.boxes()) kg += box.getCombCapacityKg();
    return kg;
  }

  /**
   * ⭐ **A hive is made of whatever it is made of**, and the thickness is
   * the wall of a box. A row that authors `enclosure:` wins outright;
   * this is the honest fallback so a hive with no enclosure authored
   * still computes a real winter rather than granite's.
   */
  public override enclosureDefaults(): EnclosureDefaults | 'none' {
    const material = this.getMaterial();
    const path = material?.getTemplatePath() ?? null;
    if (path === null) return super.enclosureDefaults();
    return { materialPath: path, thicknessM: HIVE_WALL_M };
  }

  /**
   * ⭐ A hive has a lid: it is roofed by its own material, like its walls,
   * and never asks the apiary's sky.
   */
  public override roofDefaults(): RoofSpec | null {
    const path = this.getMaterial()?.getTemplatePath() ?? null;
    if (path === null) return {};
    return { material: path, thicknessM: HIVE_WALL_M };
  }

  // ---------- the stores the colony lives on ----------

  /**
   * ⭐ **The stores ARE the tap.** There is no second honey number: what
   * is standing in the `honey` tap is what the colony has to eat, which
   * is why honey needs no tap-window rule and why robbing in autumn is
   * the same act as taking the winter away.
   */
  protected override storesKg(): number {
    return this.tapState['honey']?.standing ?? 0;
  }

  protected override storesCapacityKg(): number {
    return this.combCapacityKg();
  }

  /** Spend stores: the winter burn, written straight onto the tap. */
  protected override consumeStores(kg: number): void {
    const state = this.tapState['honey'];
    if (!state) return;
    this.tapState = {
      ...this.tapState,
      honey: { ...state, standing: Math.max(0, state.standing - kg) },
    };
  }

  /** What the box leaks, W/K — the envelope arithmetic, unmodified. */
  protected override lossCoefficientWperK(): number {
    return this.envelopeCoefficients()?.uWperK ?? 0;
  }

  // ---------- what it gives ----------

  /**
   * ⭐⭐ **The colony's condition term, and it is not a reserve.**
   *
   * ```
   * factor = strength × forage × (0.5 + 0.5 × combDrawn)
   * ```
   *
   * ⚠ `ProducingMixin`'s default returns **1 flat** for a host with no
   * `flesh` reserve, which would make an empty box a faucet. A `flesh`
   * reserve was rejected rather than added: it would make the colony a
   * body with fat cover, which a colony is not. This is the honest term —
   * how many of them there are, how much there is to work, and whether
   * there is comb to put it in.
   */
  public override productionFactor(): number {
    this.reconcileColony();
    const strength = this.strength;
    if (strength <= 0) return 0;
    const drawn = clamp01(this.combDrawn);
    return clamp01(strength * this.colonyForageFactor() * (0.5 + 0.5 * drawn));
  }

  /**
   * ⭐ **One box-worth per rob**, against the mixin's take-everything.
   * Robbing takes the comb with the honey, so the drawn comb goes too:
   * that is what makes crushing and spinning genuinely different (AC 11)
   * and it is state, not a rule.
   */
  public override takeFrom(key: string): TapTake {
    if (key !== 'honey') return super.takeFrom(key);
    this.reconcileProduction();
    const state = this.tapState['honey'];
    if (!state || state.standing <= 0) return { units: 0, worst: 1 };
    const taken = Math.min(state.standing, this.superCapacityKg);
    this.tapState = {
      ...this.tapState,
      honey: {
        ...state,
        standing: state.standing - taken,
        lastTaken: state.lastTaken,
      },
    };
    this.combDrawn = 0;
    // ⚠ A partial take, so the clutch/brood state a full take would
    // clear is deliberately left alone — honey authors no
    // `broodAfterDays` and `worst` is a `continuous` record, so neither
    // applies to a hive. `worst: 1` is "no quality record", not "best".
    return { units: taken, worst: 1 };
  }

  /* ──────────────── the tap, in the hive's voice ──────────────── */

  /**
   * ⚠ Apiculture, not stockmanship. ⭐ The old `TapController.discipline()`
   * hook is gone: the HOST names the Discipline on the result, so a
   * kernel controller credits a trade's competence without knowing the
   * trade exists.
   */
  public override tapCredit(
    _key: string,
  ): { discipline: string; difficulty: WorkDifficulty } | null {
    return { discipline: APICULTURE, difficulty: 'standard' };
  }

  /**
   * ⭐⭐ **The window is the forage**, which is the `biome` kind's whole
   * point: a colony's supply is somebody else's land, so what decides
   * whether there is anything to take is what is in bloom within range —
   * not a calendar the hive carries.
   */
  public override biomeWindowOpen(): boolean {
    return this.forageCensus().totalM2 > 0;
  }

  /**
   * ⭐ **Comb, by the frame.** The take is a mass, and what arrives is
   * that many one-kilo frames rather than one absurd slab — because the
   * next thing that happens to comb is a recipe with an item slot in it,
   * and a recipe counts inputs.
   *
   * ⭐⭐ **And what the bees foraged rides the comb.** `Comb` is a
   * `Provision`, so it composes `CompositionMixin`; the crafting core
   * already folds an item input's makeup into a bulk output's payload, and `taste`, the label and the tags all derive from that on
   * read. So clover honey and cherry-blossom honey are different honey
   * with **no row written for either**, and nothing in the recipes knows
   * there is more than one kind.
   *
   * ⚠ This was `RobController.mint` until the taps build. It moved
   * because the controller had to stash the target on itself in an
   * `execute` override to reach the forage at all — a controller holding
   * state about its subject is the tell that the behavior belongs on the
   * subject.
   */
  protected override async mintTake(
    tap: TapSpec,
    take: TapTake,
    by: Stuff,
    _shape: 'mass' | 'count',
  ): Promise<Stuff[]> {
    const makeup = await this.combMakeup();
    const perFrame = 1;
    const frames = Math.max(1, Math.ceil(take.units / perFrame));
    const made: Stuff[] = [];
    for (let i = 0; i < frames; i++) {
      const mass = Math.min(perFrame, take.units - i * perFrame);
      let comb: Stuff;
      try {
        // Made FROM the hive: the comb is the hive's owner's.
        comb = await StuffApi.clone<Stuff>(tap.yieldRow, undefined, {
          madeFrom: this as unknown as Stuff,
        });
      } catch {
        return made;
      }
      // ⭐ `setMass` is `TangibleMixin`'s, and the predicate says so —
      // an optional call would have swallowed a comb row that forgot to
      // be matter.
      if (MixinApi.isTangible(comb)) {
        comb.setMass(Quantity.of(Math.round(mass * 100) / 100, 'kg'));
      }
      if (makeup.length > 0 && MixinApi.isComposition(comb)) {
        comb.setMakeup(makeup);
      }
      if (MixinApi.isContainer(by) && MixinApi.isContainable(comb)) {
        ContainmentApi.move(comb, by);
      }
      made.push(comb);
    }
    return made;
  }

  /**
   * Resolve the hive's forage census into a blend.
   *
   * ⭐ The sward's nectar is a Material path already; a plant's key is
   * its CROP template, which has to be read for the material the crop is
   * made of. One await, where awaiting is allowed — the census itself is
   * sync because it runs inside a reconcile.
   */
  private async combMakeup(): Promise<CompositionEntry[]> {
    const out: CompositionEntry[] = [];
    for (const { path, share } of this.forageComposition()) {
      const fraction = Math.round(share * 100) / 100;
      if (fraction <= 0) continue;
      let materialPath = path;
      if (!path.includes('/idea/material/')) {
        materialPath = (await this.materialOf(path)) ?? '';
        if (materialPath === '') continue;
      }
      out.push({ materialPath, fraction });
    }
    return out;
  }

  /** The Material a crop template is made of, or `null`. */
  private async materialOf(cropPath: string): Promise<string | null> {
    try {
      const template = await Template.findByPath(cropPath);
      const data = template?.data as Record<string, unknown> | undefined;
      const material = data?._materialPath;
      return typeof material === 'string' ? material : null;
    } catch {
      return null;
    }
  }

  // ---------- what goes in it ----------

  /**
   * ⚠ **A hive is not a cupboard.** It takes bees, boxes, frames and
   * comb, and refuses everything else — not out of tidiness but because
   * a hive with a lantern in it is a hive somebody used as a shelf, and
   * the refusal is where the object says what it is for.
   */
  public canAddContainable(thing: Stuff): VetoResult {
    if (MixinApi.hasMixin(thing.constructor as never, 'ColonyMixin' as never)) {
      if (this.strength > 0) {
        return { ok: false, reason: 'There are bees in it already.' };
      }
      return { ok: true };
    }
    if (thing instanceof HiveBox) return { ok: true };
    const path = thing.getTemplatePath() ?? '';
    if (path.startsWith('/trade/apiculture/thing/')) return { ok: true };
    return { ok: false, reason: 'A hive is not a cupboard.' };
  }

  /**
   * ⭐⭐ **Installing a colony is the platform's `put`.** A nucleus you
   * bought, a swarm you caught and a split you made are the same object,
   * and all three go in the same way. The Thing is consumed: the bees are
   * the hive's now, and leaving an empty husk of a nuc behind would be a
   * second object claiming to be the same colony.
   */
  public onContainableAdded(thing: Stuff): void {
    if (MixinApi.hasMixin(thing.constructor as never, 'ColonyMixin' as never)) {
      this.adoptColony(thing);
      return;
    }
    const path = thing.getTemplatePath() ?? '';
    if (path === '/trade/apiculture/thing/drawn-comb') {
      // Spun comb going back in is comb they do not have to draw again.
      this.combDrawn = 1;
      void StuffApi.destruct(thing);
    }
  }

  /** Take the loose colony's state into the box, then consume it. */
  private adoptColony(thing: Stuff): void {
    // ⚠ The caller has already proved `ColonyMixin`, so these reads are
    // NOT optional — an optional call here would have answered 0 and
    // `false` for a colony that was simply missing a method, installing
    // a dead hive and saying nothing.
    const loose = thing as unknown as Colonial;
    this.strength = clamp01(loose.getStrength());
    this.hasQueen = loose.hasLiveQueen();
    this.pollenKg = loose.getPollenKg();
    this.queenlessSince = this.hasQueen ? 0 : this.nowGameSeconds() ?? 0;
    // `handling` is `HandlingMixin`'s own field, and this is the host
    // writing its own state at install — the temper of the bees you put
    // in is the temper of the hive.
    // ⭐ `getHandling` is `HandlingMixin`'s, not the colony's, so it is
    // narrowed separately — a loose swarm need not carry a temper.
    this.handling = clamp01(
      MixinApi.isHandling(thing) ? thing.getHandling() : 0.4,
    );
    this.setLifecycleState('alive');
    this._lastEvent = '';
    this.starvingSince = 0;
    this.consumeAfterMove(thing);
  }

  /**
   * ⚠⚠ **Destruct AFTER the move, never inside it.**
   *
   * `onContainableAdded` fires from inside `ContainmentApi.move`, and
   * destroying the thing the chokepoint is still mid-move on threw a
   * `controller-error` out of `put` in a booted world — while the unit
   * test, whose nucleus is a hand-built fixture rather than a
   * chattel-stamped clone, passed happily. The plan said so in as many
   * words (*"after the hook returns — never inside the move"*) and it
   * still took the drive to catch.
   *
   * A microtask rather than a timer: `ScheduleApi` is for game-time, and
   * this is "one turn of the event loop later", which is the smallest
   * deferral that lets the move finish.
   */
  private consumeAfterMove(thing: Stuff): void {
    void Promise.resolve()
      .then(() => StuffApi.destruct(thing))
      .catch(() => {
        // A husk that outlives its colony is untidy and harmless; it is
        // not worth failing an install over.
      });
  }

  // ---------- the lid ----------

  /**
   * ⭐ **Opening a hive is the platform's `open`, and the bees answer.**
   *
   * ⚠ Hydration goes through `setOpen`, not `open()`, so a hive that was
   * left open before a restart does not sting whoever logs in next.
   */
  public override open(): void {
    super.open();
    const actor = ExecutionContextApi.getActingAuthor() as Stuff | null;
    if (!actor) return;
    const report = this.disturb(actor);
    if (!report.prelude) return;
    // ⚠⚠ **`.topic()` is REQUIRED before `.send()`** — `Scene.send()`
    // throws `'Scene.send() requires a topic'` without one, and this
    // send had none. The first time anybody opened a hive that actually
    // had bees in it, `open` answered `controller-error`.
    //
    // ⭐⭐ And **not one unit test could see it**, because every one of
    // them mocks `MessageApi.scene`. An empty hive stings nobody, so the
    // scene is never composed and the throw never fires — it took a
    // drive against a DIRTY world, where the previous run's occupied
    // hive was still standing in the close, to open one with bees in it.
    // `act.deed` is the topic: this is something somebody did.
    MessageApi.scene(actor)
      .topic(APICULTURE_TOPIC)
      .toSelf(report.prelude.self)
      .toPeers(report.prelude.peers)
      .send();
  }

  // ---------- what your hands tell you ----------

  /**
   * ⭐⭐ **The reading is BANDS, all the way down — and that is AC 2.**
   *
   * A hive gives you no number and there is nothing to palpate. What you
   * get is what a beekeeper actually gets: the traffic at the door, the
   * heft of the box when you tip it, whether there is brood in a tight
   * pattern, the temper, and whether anything has happened since last
   * time. `HandledMixin`'s default — a flesh score out of a hundred and a
   * hand down the spine — is true of a mammal and false of this, which
   * is exactly why the act moved onto the animal.
   */
  public override workedOver(actor: Stuff): HandleReport {
    const sting = this.disturb(actor);
    const strength = this.getStrength();
    const traffic =
      strength <= 0
        ? 'Nothing at the door at all.'
        : strength < 0.25
          ? 'A trickle at the door, and not much of one.'
          : strength < 0.6
            ? 'Steady traffic in and out of the entrance.'
            : 'Bees stacked up on the board, coming and going three deep.';
    const fill = this.combCapacityKg() > 0
      ? this.storesKg() / this.combCapacityKg()
      : 0;
    const heft =
      fill < 0.15
        ? 'It lifts like an empty box.'
        : fill < 0.5
          ? 'Heavier than it looks.'
          : fill < 0.85
            ? 'You can only just tip it.'
            : 'You cannot shift it; it is full to the walls.';
    const brood =
      strength <= 0
        ? ''
        : this.hasLiveQueen()
          ? strength > 0.5
            ? ' Brood in a tight pattern across the middle frames.'
            : ' Brood, but spotty.'
          : ' No brood, and no queen to be found.';
    const event = this.eventPhrase();
    this.handle(1);
    return {
      prelude: sting.prelude,
      self: Mml.compose`${traffic} ${heft}${brood} ${this.handlingPhrase()}.${event}${this.crowdingPhrase()}`,
      peers: Mml.compose`${Mml.actor(actor)} works quietly over an open hive.`,
      difficulty: this.getHandling() < 0.35 ? 'hard' : 'standard',
      discipline: APICULTURE,
    };
  }

  /** What has happened to this colony lately, in one sentence. */
  private eventPhrase(): string {
    switch (this.getLastEvent()) {
      case 'swarmed':
        return ' They have swarmed — half of them are gone.';
      case 'absconded':
        return ' They have gone. The box is empty and there is nothing dead in it.';
      case 'starved':
        return ' They starved. What is left is a floor of dead bees.';
      case 'requeened':
        return ' There is a new queen laying.';
      default:
        return '';
    }
  }

  /**
   * ⭐ What a frame pulled out of THIS hive shows — the one sentence
   * `Frame` exists for. *Comb tells you brood.*
   */
  public frameReading(): string {
    this.reconcileColony();
    if (this.strength <= 0) {
      return 'The comb on it is old and empty, and there is nothing working it.';
    }
    const fill = this.combCapacityKg() > 0
      ? this.storesKg() / this.combCapacityKg()
      : 0;
    if (this.hasQueen && this.strength > 0.4 && fill < 0.6) {
      return 'Brood across the middle of it in a tight oval, with a rim of stores above.';
    }
    if (fill >= 0.6) {
      return 'Capped over corner to corner, pale wax, heavy as a paving slab.';
    }
    if (!this.hasQueen) {
      return 'Bees on it, but no eggs and no grubs anywhere in the cells.';
    }
    return 'Drawn comb, patchy, with bees working at the edges of it.';
  }

  // ---------- splitting ----------

  // ⭐⭐ A split is the platform's `split`: `Splittable`'s mandate is *divide
  // an oversized or aggregated thing into usable units*, and a strong colony
  // is exactly that — too much of it in one box. The hive composes
  // `SplittableMixin` (controllers-are-io D8a; it used to duck-type a
  // marker). ⚠ The only acquisition that costs something you already have:
  // the parent goes back to 60 % and the daughter has no queen until she
  // raises one.
  public override async planWork(
    by: Stuff,
    _tool: (Stuff & Tooled) | null,
    _what: string | null,
  ): Promise<WorkPlan<SplitBegin, SplitDone, SplitRefusal> | SplitRefusal> {
    await this.rangeStood();
    this.reconcileColony();
    if (this.strength <= 0) return { ok: false, reason: 'no-colony' };
    if (!this.hasQueen) return { ok: false, reason: 'no-queen' };
    if (this.strength < 0.6) return { ok: false, reason: 'too-weak' };
    const durationMs = 20 * 60 * 1000;
    return {
      ok: true,
      durationMs,
      effortW: MixinApi.isExerting(by) ? by.wattsForFeltCost(6, durationMs / 1000) : 0,
      facts: { kind: 'colony' },
      onComplete: () => this.completeSplit(by),
    };
  }

  /** The split lands: the parent goes back to 60 %, the daughter is queenless. */
  private async completeSplit(by: Stuff): Promise<ActDone<SplitDone & WorkLanding, SplitRefusal>> {
    this.reconcileColony();
    const taken = this.strength * 0.4;
    if (taken <= 0) return { ok: false, reason: 'no-colony' };
    this.strength = this.strength * 0.6;
    let made: Stuff | null = null;
    try {
      made = await StuffApi.clone<Stuff>('/trade/apiculture/thing/nuc', undefined, {
        madeFrom: this as unknown as Stuff,
      });
    } catch {
      made = null;
    }
    if (made) {
      // ⚠ Through a METHOD, not three field writes: the colony's state
      // fields are public for the applier, and the inter-stuff contract
      // is methods. ⭐ The nuc comes out QUEENLESS by construction —
      // `seedFromSplit` takes no queen argument, because they raise their
      // own in about three weeks and that is the real cost of a split.
      const half = made as unknown as Colonial;
      half.seedFromSplit(taken, this.nowGameSeconds() ?? 0);
      if (MixinApi.isContainer(by)) {
        ContainmentApi.move(made as Stuff & Containable, by as Stuff & Container);
      }
    }
    return {
      ok: true,
      facts: { kind: 'colony', credit: { discipline: APICULTURE, difficulty: 'standard' } },
    };
  }

  // ---------- the range ----------

  /** The range being stood, so two readers stand it once. */
  private standingRange: Promise<void> | null = null;
  /** Ways in range whose far side would not be made: no edge, as ever. */
  private lostWays: Set<Exit> = new Set();

  /**
   * ⭐ The ways in range to a place nobody has stood, as far as the census
   * will walk: bees work fields whether or not anybody has walked them.
   */
  private waysNotStanding(): Exit[] {
    const start = (this as unknown as Stuff & Containable).getContainer();
    if (start === null) return [];
    const rangeMinutes = this.dial('apiculture.forageRangeMinutes', 40);
    const defaultEdge = this.dial('apiculture.defaultEdgeMinutes', 5);
    const waiting: Exit[] = [];
    // The places the census will reach, in the order it will reach them: one
    // that does not stand takes its turn, so nothing past the cap is stood.
    const turns = new Set<string>([start.stuffId]);
    const walk = new Traversal<Stuff, void, number>({
      order: 'breadth-first',
      keyOf: (at) => at.stuffId,
      neighbors: (at) => this.placesFrom(at, defaultEdge),
      bound: { nodes: FORAGE_HOP_CAP },
      descend: (minutes, leg) => flownTo(minutes, leg.minutes ?? defaultEdge, rangeMinutes),
      enter: (at, _depth, minutes) => {
        if (!MixinApi.isExitable(at)) return undefined;
        const unstood = at.getUnstoodWays({ through: 'all' });
        for (const way of at.getObviousExits()) {
          if (flownTo(minutes, minutesOf(way, defaultEdge), rangeMinutes) === null) continue;
          const waits = unstood.includes(way) && !this.lostWays.has(way);
          const turn = waits ? way.getDestinationTemplatePath() : way.peekDestination()?.stuffId;
          if (turn == null || turns.has(turn)) continue;
          if (turns.size >= FORAGE_HOP_CAP) break;
          turns.add(turn);
          if (waits) waiting.push(way);
        }
        return undefined;
      },
      fold: () => undefined,
    });
    walk.walk(start, { carry: 0 });
    return waiting;
  }

  /** ⭐ Every place in range stands, for somebody at the hive. */
  private rangeStood(): Promise<void> {
    this.standingRange ??= this.standRange().finally(() => {
      this.standingRange = null;
    });
    return this.standingRange;
  }

  private async standRange(): Promise<void> {
    this.lostWays.clear(); // each time somebody asks, a way that failed is tried again
    for (let ways = this.waysNotStanding(); ways.length > 0; ways = this.waysNotStanding()) {
      await Promise.all(
        ways.map((way) =>
          way.resolveDestination().catch((err: unknown) =>
            console.warn(`Hive: '${way.getDestinationTemplatePath()}', in range, did not stand:`, err),
          ),
        ),
      );
      for (const way of ways) if (way.peekDestination() === null) this.lostWays.add(way);
    }
  }

  /**
   * ⭐ Is the whole range standing, so the time gone by can be reckoned? A
   * reader that finds it is not sets it standing and reckons nothing: the
   * colony's clocks wait where they are, and the next read pays the whole
   * stretch. Reckoned against half a landscape, a colony would starve beside
   * a field in flower because nobody had walked it.
   */
  private rangeKnown(): boolean {
    if (this.strength <= 0 || this.freshCensus() !== null || this.waysNotStanding().length === 0) return true;
    this.rangeStood().catch((err: unknown) => console.warn('Hive: its range did not stand:', err));
    return false;
  }

  /** See {@link rangeKnown}. */
  public override reconcileColony(): void {
    if (this.rangeKnown()) super.reconcileColony();
  }

  /** See {@link rangeKnown}. */
  public override reconcileProduction(): void {
    if (this.rangeKnown()) super.reconcileProduction();
  }

  /** ⭐ A rob's window is the bloom in range, so the range stands with the air. */
  public override async bringTapAirCurrent(): Promise<void> {
    await this.rangeStood();
    await super.bringTapAirCurrent();
  }

  /** The census if it is under an hour old. */
  private freshCensus(): ForageCensus | null {
    const nowS = this.nowGameSeconds();
    const kept = this._forage;
    return kept !== null && nowS !== null && nowS - kept.stamp < 3600 ? kept : null;
  }

  /** What one leg from `at` reaches, and what it costs a bee. */
  private placesFrom(at: Stuff, defaultEdge: number): Array<{ node: Stuff; minutes: number }> {
    if (!MixinApi.isExitable(at)) return [];
    return at.getObviousExits().flatMap((way) => {
      const node = way.peekDestination();
      return node === null ? [] : [{ node, minutes: minutesOf(way, defaultEdge) }];
    });
  }

  /** The last census, or `null`. Recomputed when it goes stale. */
  private _forage: ForageCensus | null = null;

  /**
   * ⭐⭐ **What this colony can actually find, and it is a read of the
   * LANDSCAPE rather than a number on the hive.**
   *
   * A bounded breadth-first walk **over exits**, not containers: bees fly
   * out of a hive and across the ground, so the walk is the one a
   * traveler makes, priced in minutes, stopping at about an hour's
   * flight. Every read on it is sync — this runs inside
   * `reconcileColony`, which must never await.
   *
   * What it counts, in clover-equivalent square meters:
   *
   *   - a **sward** contributes `inFlowerFraction() × swardAreaM2()`,
   *     which is the field's own answer (the sward knows when it blooms;
   *     the hive asks);
   *   - every **flowering plant** contributes a flat patch's worth,
   *     including the plants seated in a bed one level down;
   *   - and it counts **every colony on the range, itself included**,
   *     which is the whole of crowding (AC 13): nobody is told, nothing
   *     adjudicates, and the second beekeeper finds out by looking at
   *     their own bees.
   *
   * ⚠ An exit whose destination does not resolve is not an edge. A
   * deferred destination, a reaped room and a broken clone must not take
   * a colony's forage down with them. ⭐ One that merely does not stand yet is
   * stood first, by {@link rangeStood}: this read takes the landscape it finds.
   */
  public forageCensus(): ForageCensus {
    const nowS = this.nowGameSeconds();
    const fresh = this.freshCensus();
    if (fresh !== null) return fresh;

    const sources = new Map<string, number>();
    const flowering: Stuff[] = [];
    let hives = 0;
    const perPlant = this.dial('apiculture.bloomM2PerPlant', 6);
    const rangeMinutes = this.dial('apiculture.forageRangeMinutes', 40);
    const defaultEdge = this.dial('apiculture.defaultEdgeMinutes', 5);

    const start = (this as unknown as Stuff & Containable).getContainer();

    // ⭐ One traversal, or none (`docs/lint-family.md`
    // § `lint:graph-walks`). What stayed here is everything that makes
    // this a FORAGE census rather than a reach: the sward under the
    // ground, the one level into a bed, the rival-colony count, and
    // both of today's cost inequalities.
    //
    // ⚠⚠ This walk keeps its OWN neighbor reader and must: it admits
    // a destination that is not a `Container`, which
    // `ExitableMixin.getObviousNeighbors` refuses. A bee flying into
    // a room-shaped nothing contributes no bloom but still spends a
    // hop, and spends it at the right distance — routing this through
    // the shared guards would quietly change the radius.
    //
    // ⚠ Plain breadth-first, so `minutes` is FIRST-DISCOVERED and not
    // cheapest. Unchanged, deliberately: the skeleton offers
    // `cheapest-first` and taking it would change every radius in the
    // apiary.
    const walk = new Traversal<Stuff, void, number>({
      order: 'breadth-first',
      keyOf: (at) => at.stuffId,
      neighbors: (at) => this.placesFrom(at, defaultEdge),
      // `FORAGE_HOP_CAP` counts DEQUEUED unique nodes, which is what
      // the skeleton's node budget counts.
      bound: { nodes: FORAGE_HOP_CAP },
      // Both inequalities, exactly as they were: a patch at or past the
      // range stops expanding, and a leg that would cross the range is
      // refused rather than clamped.
      descend: (minutes, leg) => flownTo(minutes, leg.minutes ?? defaultEdge, rangeMinutes),
      fold: (at) => {
        // The sward under this patch of ground: a tract's grass is its
        // marked fields' (tracts build D24), each in flower by its own
        // clover and the tract's season.
        if (at instanceof Tract) {
          let m2 = 0;
          for (const field of at.getFields()) {
            m2 += field.inFlowerFraction() * field.swardAreaM2();
          }
          if (m2 > 0) {
            const key = '/trade/apiculture/idea/material/clover-nectar';
            sources.set(key, (sources.get(key) ?? 0) + m2);
          }
        }

        if (!MixinApi.isContainer(at)) return;
        for (const item of at.getContents()) {
          this.countBloom(item, sources, flowering, perPlant);
          // One level into a bed: a plant seated in a garden bed is a
          // content of a content, and a bee does not care.
          if (MixinApi.isCultivable(item)) {
            for (const plant of item.getPlants()) {
              this.countBloom(
                plant as unknown as Stuff,
                sources,
                flowering,
                perPlant,
              );
            }
          }
          if (
            MixinApi.hasMixin(item.constructor as never, 'ColonyMixin' as never)
          ) {
            // ⚠ `hasMixin` is the only narrowing a pack has for its OWN
            // mixin — `MixinApi.isX` predicates are kernel source and
            // `Mixins` is a kernel const — so the cast is to the pack's
            // own `Colonial` interface, and the call is NOT optional:
            // `hasMixin` already proved it is there.
            const other = item as unknown as Colonial;
            if (other.getStrength() > 0) hives += 1;
          }
        }
      },
    });
    if (start !== null) walk.walk(start, { carry: 0 });

    let totalM2 = 0;
    for (const v of sources.values()) totalM2 += v;
    const census: ForageCensus = {
      sources,
      totalM2,
      hives: Math.max(1, hives),
      flowering,
      stamp: nowS ?? 0,
    };
    this._forage = census;
    return census;
  }

  /** Add one flowering plant's patch to the census, if it is in flower. */
  private countBloom(
    item: Stuff,
    sources: Map<string, number>,
    flowering: Stuff[],
    perPlant: number,
  ): void {
    if (!MixinApi.isGrowing(item)) return;
    let inFlower = false;
    try {
      inFlower = item.isFlowering();
    } catch {
      return;
    }
    if (!inFlower) return;
    flowering.push(item);
    // ⭐ The crop's own template is the key, resolved to its material at
    // rob time — so cherry-blossom honey is cherry-blossom honey with no
    // row written about bees anywhere in trade-farming.
    const key = item.getHarvestTemplatePath() ?? 'bloom';
    sources.set(key, (sources.get(key) ?? 0) + perPlant);
  }

  /**
   * ⭐⭐ **How good the forage is, and it is a SHARE rather than a total.**
   *
   * `totalM2 / (perHive × hives)` — so two hives on one valley's bloom
   * each get half a living, and nothing anywhere tells either keeper
   * that. That is AC 13: the lesson is that a range is finite and
   * somebody else is on it, and a gauge saying *"forage 47 %"* would
   * replace the lesson with a number.
   */
  protected override colonyForageFactor(): number {
    const census = this.forageCensus();
    const perHive = this.dial('apiculture.forageM2PerHive', 600);
    if (perHive <= 0) return 0;
    return clamp01(census.totalM2 / (perHive * census.hives));
  }

  /**
   * ⭐⭐ **The hive pays the land back, and asks nobody's permission.**
   *
   * Every flowering plant on the range gets pollinated in proportion to
   * how long the window was and how well the colony is doing. The plant
   * does not know bees exist — it exposes `pollinate(share)` and this is
   * the thing that pushes — so a grower whose trees set a full crop
   * benefits from a keeper who put a box over the wall, and neither of
   * them had to agree to anything. That asymmetry IS the trade.
   */
  protected override repayForage(days: number): void {
    if (days <= 0) return;
    const census = this.forageCensus();
    if (census.flowering.length === 0) return;
    const share =
      this.dial('apiculture.pollinationPerHiveDay', 0.08) *
      days *
      this.colonyForageFactor();
    if (!(share > 0)) return;
    for (const plant of census.flowering) {
      if (!MixinApi.isGrowing(plant)) continue;
      try {
        plant.pollinate(share);
      } catch {
        // A plant that refuses a push is a plant; it is not an error.
      }
    }
  }

  /**
   * ⭐⭐ **What a crowded range feels like — in words, with no number and
   * no appeal.** The second beekeeper in the valley finds out that
   * somebody else's bees are on the same bloom, and nothing adjudicates
   * it: that is the lesson (AC 13), and a gauge would delete it.
   */
  protected crowdingPhrase(): string {
    const census = this.forageCensus();
    const perHive = this.dial('apiculture.forageM2PerHive', 600);
    if (census.hives <= 1) return '';
    if (census.totalM2 >= perHive * census.hives) return '';
    return (
      ' And bees from another stand are working the same bloom — the flow ' +
      'is thinner than the flowers would give one hive.'
    );
  }

  /**
   * ⭐ What the bees brought in, as Material paths against their share.
   * `RobController` stamps this onto every frame of comb it mints, and
   * the recipes carry it into the jar — so honey tastes of where it came
   * from with nothing authored about any particular honey.
   */
  public forageComposition(): Array<{ path: string; share: number }> {
    const census = this.forageCensus();
    if (census.totalM2 <= 0) return [];
    const out: Array<{ path: string; share: number }> = [];
    for (const [path, m2] of census.sources) {
      out.push({ path, share: m2 / census.totalM2 });
    }
    return out;
  }
}

/** Minutes out after one more leg, or `null` when it would pass the range. */
function flownTo(minutes: number, leg: number, rangeMinutes: number): number | null {
  const next = minutes + leg;
  return minutes >= rangeMinutes || next > rangeMinutes ? null : next;
}

/** What a way costs a bee, in minutes. */
function minutesOf(way: Exit, defaultEdge: number): number {
  const cost = way.getEdgeMinutes() ?? defaultEdge;
  return cost > 0 ? cost : defaultEdge;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
