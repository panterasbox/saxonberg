/**
 * BulkableMixin — holds-as-attribute substrate for continuous,
 * formless, measured matter (liquid in v1).
 *
 * A `Bulkable` host carries up to two **bulk slots**, one per
 * affordance:
 *
 *   - **interior** — a vessel holds liquid (thermos, mug, urn).
 *   - **surface** — liquid pools on a surface (the floor's puddle).
 *
 * A slot is `{ material, amount }`: a Pattern-A material-path ref
 * (resolved on read, HMR-safe) plus a `Quantity<'L'>` amount. Bulk is
 * NOT a Stuff — it has no containment node; it is an attribute of the
 * holder. Matter moves between slots through the single
 * `BulkableApi.transfer` primitive; every bulk verb is a direction
 * over it.
 *
 * The two affordances are **independent of the spatial mixins**:
 * interior-bulk does not require `Container` (a fluid-only thermos
 * holds no pens); surface-bulk does not require `Placing` (the floor
 * carries a puddle without being a discrete-resting surface). Each
 * slot is gated by an authored boolean flag (`interiorBulk` /
 * `surfaceBulk` in template `data:`) so composition is explicit per
 * host — the auto-compose-on-every-Container question is deferred.
 *
 * **This mixin is NOT** discrete containment (that's `Container`), a
 * fungible-stack of discrete units (that's `Stackable`), or a lid's
 * open/close state (that's `Sealable`). The `closure` scale here is
 * the vessel's inherent construction (a steel bucket vs a steel
 * sieve), gating only the bulk domain.
 *
 * Canonical storage unit is `'L'` ({@link BULK_VOLUME_UNIT}); authored
 * or player-typed `cup` / `mL` measures convert to `L` at the
 * boundary. Capacity is interim-authored here (`interiorCapacity` /
 * `surfaceCapacity`); it folds into collision's volume-kind capacity
 * check later. An **inexhaustible** source (the coffee urn) is a
 * separate, narrow capability — `UnboundedSourceMixin`
 * (`UnboundedSource.ts`) — composed only on source fixtures; the base
 * substrate knows nothing about it.
 *
 * Operational reference: `docs/subsystems/bulk.md`. Discrete sibling:
 * `docs/subsystems/stacks.md`.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import { Mixins } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Perceptible } from '../description/Perceptible';
import { BlendIdentity } from '../craft/BlendIdentity';
import { Verdict } from '../craft/Verdict';
import { Grade } from '../craft/Grade';
import type { CommandContributions } from '../../api/command';
import { Quantity } from '../quantity';
import { QuantityMarshaller } from '../../platform/idea/persistence/QuantityMarshaller';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { PerceptionApi } from '../../api/perception';
import { ExecutionContextApi } from '../../api/execution-context';
import type { Difficulty } from '../advancement/ActSignature';
import { PourTargetMixin, type PourAnswer, type PourDone, type PourNote, type PourRequest } from './PourTarget';
import { StirTargetMixin, type StirAnswer, type StirRequest } from '../craft/StirTarget';
import { BulkableApi, type TransferAmount } from '../../api/bulk';
import { MaterialApi } from '../../api/material';
import { AppSettingKeys } from '../config/AppSettings';
import { AppApi } from '../../api/app';
import { TemplatePaths } from '../paths';
import { WorldClockApi, type ClockHandle } from '../../api/worldclock';
import { SubscriptionApi } from '../../api/subscription';
import type { SubscribableFieldDescriptor } from '../../api/subscription';
import type { AugmentOpts, MarkupAugmenter } from '../../api/mml';
import { BlendLabel } from '../metabolism/BlendLabel';
import type { TasteModality } from '../../platform/idea/modalities/TasteModality';
import type Material from '../material/Material';
import type { Tangible } from '../material/Tangible';
import type { ImpactOutcome, ImpactSpec } from '../material/Integrity';
// The `hardnessDgh` payload field is declared by WaterHardness's merge.
import type {} from '../cleanliness/WaterHardness';
import { SecurityError } from '../security/errors';
import { Placement, Placements } from '../spatial/Placement';

/**
 * Ordered liquid-retention scale on a bulk holder. The vessel retains
 * matter when its `closure` meets-or-exceeds the matter's required
 * level. v1 bulk is all liquid (requires `BulkableApi.requiredClosureFor`
 * → `'liquidTight'`), so an `open` vessel does not retain it — it drains
 * through to the surface below. `sealed` (gas) and the
 * phase→required-level mapping are defined here but unexercised until
 * gas content lands.
 */
export type ClosureLevel = 'open' | 'dryTight' | 'liquidTight' | 'sealed';

/**
 * Numeric rank for {@link ClosureLevel} comparison.
 *
 * ⭐ `dryTight` (the assembly build, D10): tight enough to keep DRY goods
 * in — flour, nails, salt — and not liquor. The slack cooper's whole
 * product: a flour barrel is made at a competence a beer cask is not, and
 * pouring beer into one is not refused, it RUNS THROUGH, which is the
 * stated reason. A rung of physics, not content: kernel-owned like the
 * rest of the ladder.
 */
export const CLOSURE_ORDER: Record<ClosureLevel, number> = {
  open: 0,
  dryTight: 1,
  liquidTight: 2,
  sealed: 3,
};

/** Which bulk slot a holder offers / a match arrived through. */
export type BulkAffordance = 'interior' | 'surface';

/**
 * Canonical storage unit for every liquid bulk amount. All amounts and
 * capacities are `Quantity<'L'>`; cross-unit measures (`cup`, `mL`)
 * convert to litres at the parse / transfer boundary.
 */
export const BULK_VOLUME_UNIT = 'L' as const;

/**
 * A **per-instance blend payload** — the identity + metabolism face of
 * a *derived mixture* held in a bulk slot (a plated stew, a mixed
 * drink): what an anonymous per-blend `Material` row would have said,
 * carried on the holding instance instead. This is what keeps the
 * material library a **fixed, curated vocabulary**: a blend's slot
 * points at one generic substance Material (physics + routing home)
 * while the payload carries the *derived* name/prose/macros — macros in
 * = macros out, computed by `CraftingLogic` from the consumed inputs,
 * never authored per dish.
 *
 * Semantics mirror a Material row exactly (per-serving amounts, tag
 * routing, per-ingest toxin doses), so every reader treats `payload ??
 * material` uniformly: the MQL bulk candidate (`look stew`), the
 * contents augmenter ("It holds …"), the NutritionLabel, and
 * metabolism's `ingest`. A slot with no payload behaves byte-identically
 * to before. Cleared whenever the slot empties; a transfer into an
 * empty slot carries a copy (blend-merging into a non-empty slot is out
 * of scope — the material-mismatch guard already declines cross-material
 * pours, and same-material pours keep the destination's payload).
 *
 * Plain JSON-able record (the `reserves` precedent) — round-trips
 * through the default applier with no marshaller.
 */
/**
 * ⭐⭐ **What a blend IS, and nothing else.** Two facts live here —
 * `recipeId` (what made it) and `makeup` (what went in) — plus
 * `cookedAtK`, which the making could not otherwise recover.
 *
 * ⚠ Other subsystems add their own carried facts by DECLARATION MERGING
 * from their own folders, which is how a value object gets the thing a
 * class gets from a mixin: `formedToxins` is declared by
 * `lib/metabolism`, `freshness` by `lib/material/Freshness`, and even
 * `makeup` itself by `lib/material/Composition`. That is why
 * `lib/bulk` imports no subsystem — continuous volume is all this file
 * knows about, and `pnpm lint:imports` is what keeps it that way.
 */
export interface BulkPayload {
  /**
   * ⭐⭐ **The recipe that made this** — and with it the blend's whole
   * identity. `name`, `appearance`, `keywords` and `discipline` were four
   * copied strings here; they are none of them functions of the
   * ingredients (you cannot get "hearty stew" out of root-vegetable plus
   * stew-meat) and none of them the Material's either, because the craft
   * sets a blend's material to a GENERIC base. **A blend has no Material
   * of its own** — but it does have a recipe, and `recipeId` is canonical
   * and unique-indexed. See `lib/craft/BlendIdentity.ts`.
   *
   * Absent on bulk that no recipe made: water in a butt, a puddle, a
   * discrete ration's shadow. Those have a Material, and every reader
   * falls back to it.
   */
  recipeId?: string;
  /**
   * ⚠⚠ **The one presentation string still carried, and the reason is a
   * boundary, not an oversight.** The blend's appearance is the RECIPE's
   * (`getOutputAppearance`), like its name and keywords — but unlike
   * those, it is rendered by `bulkContentsAugmenter` **in this file**
   * ("It holds a thick brown stew…"), and `lib/bulk` may not import
   * `lib/craft` to ask. Reaching for `BlendIdentity` here was tried: it
   * put back the exact `lib/bulk` → `lib/craft` edge the decomposition
   * exists to remove, and it was circular besides.
   *
   * ⭐ Dropping it instead was tried too, and that is the instructive
   * half: every dish silently began reading "a portion of plain cooked
   * fare" — the generic base's appearance — and **the live drive still
   * passed**, because its check was `/holds|stew/i`. An empty derivation
   * and a wrong one look identical unless the assertion names the
   * sentence.
   */
  appearance?: string;
  /**
   * ⚠⚠ Carried for the same reason as `appearance`, and learned the same
   * way: derived keywords silently broke RESOLUTION. `look stew` answered
   * *"You don't see any 'stew' here"* because the blend's keywords came
   * back as the generic base material's, and every later check in the
   * drive failed as a cascade off that one miss.
   *
   * ⭐ The lesson is about which facts a substrate may outsource. Name and
   * discipline are READ by callers and degrade gracefully if a lookup
   * misses; keywords are how the thing is FOUND, so a miss is not a
   * degraded reading, it is an object that has stopped existing.
   */
  keywords?: string[];
  /**
   * ⭐ The temperature (K) the working actually REACHED — history, not
   * composition, and the reason it must be carried. The heat-labile kill
   * depends on it: a toxin the author marked labile is destroyed once the
   * working got that hot. ⚠⚠ It used to be applied at blend time and
   * thrown away, which was only safe because the answer was frozen with
   * it; deriving the toxins without carrying the heat would bring a
   * cooked-off dose back from the dead. `0` / absent = never heated.
   */
  cookedAtK?: number;
  /*
   * ⭐⭐ **What went in, and how much** is `makeup` — mass FRACTIONS of
   * this pool by Material path, declared from `lib/material/Composition`
   * (ceramics re-plan R1-D1). It was `composition: BlendPart[]` in
   * absolute servings, and before that `parts: string[]`, *"the
   * ingredients by their Materials' display names"* — and a name is not a
   * handle. Nothing could ask a name for a taste, a toxin or a tag, so
   * every subsystem had to be handed its answer pre-computed, and the only
   * place to put those answers was this type.
   *
   * ⭐ With paths, each subsystem derives its own facts on read, in its
   * own folder. And with FRACTIONS rather than servings the record is
   * intensive like every other per-litre domain here, so it survives a
   * pour: servings were extensive, and a half pot poured off carried the
   * whole pot's dose while a top-up dropped the source's parts outright.
   * A part's mass is `fraction × litres × density`; its servings derive
   * from that (`Material.servingsOf`). See `docs/subsystems/bulk.md` §
   * `BulkPayload`.
   */

  /**
   * ⭐ Game-second the vessel's faces last gave to or took from these
   * contents (ceramics M6/M7): the lead leach, the weep through a porous
   * body, the flavor a porous face keeps. Integrated on read.
   */
  faceCheckedS?: number;

  /*
   * ⚠ These three are DATA the craft writes; the reading that uses them
   * is read by `TasteModality.flavorOf`, composed
   * on `CraftVessel`. It sat on `BulkableMixin` for one build, which put
   * a taste-palate augmenter on floors, garden beds and air tanks.
   */
}


// `via.bulk` facet — declaration-merged onto MqlMatchVia, colocated
// with the owning subsystem (mirrors `via.detailPath`).
// Compile-time only; at runtime `via.bulk` is a plain property the
// resolver and controllers read.
declare module '../../api/mql/types' {
  interface MqlMatchVia {
    /**
     * Set when a match arrived through a holder's bulk slot (the
     * `:b` transform or material-keyword resolution). The matched
     * Stuff is the holder; `affordance` tells the controller which
     * slot (`interior` vessel vs `surface` puddle).
     */
    bulk?: { affordance: BulkAffordance };
  }
}

/**
 * A live handle onto one of a holder's bulk slots. Not persistent —
 * produced on demand by {@link Bulkable.getBulk}; reads and writes the
 * host's flat slot fields. `BulkableApi.transfer` operates on these
 * handles (and accepts `null` for the discard sink — `drink`).
 */
export class BulkSlot {
  constructor(
    private readonly host: Stuff & Bulkable,
    public readonly affordance: BulkAffordance,
  ) {}

  /**
   * The holder Stuff this slot belongs to. ⚠ Not always `Bulkable`: a
   * {@link SourceSlot} is held by a PLACE (a shore draws from the water it
   * is beside, maritime revision 3), so callers narrow before asking a
   * holder anything bulk-shaped.
   */
  getHolder(): Stuff {
    return this.host;
  }

  /**
   * ⭐ The temperature, K, of what this slot would pour — the holder's
   * when it is Thermal, else `null` (no thermal coupling). A source slot
   * answers its water's.
   */
  getTemperatureK(): number | null {
    return MixinApi.isThermal(this.host) ? this.host.getTemperature().rawValue() : null;
  }

  /**
   * ⭐ Why this slot has nothing to give right now, in words — or `null`
   * (the ordinary slot: empty is just empty). A source slot says *frozen
   * from bank to bank*, *which water?*, *no water in the lamps*. A
   * controller's empty-source line prints this when there is one.
   */
  whyEmpty(): string | null {
    return this.host.bulkWhyEmpty(this.affordance);
  }

  /**
   * Wait until this slot can say what it holds. Resolved at once for a
   * vessel; a source slot reads its water (async) first; a holder that
   * learns something about its water from elsewhere (a tap from its main)
   * answers through its own `settleBulk` hook. A controller about to draw
   * awaits it.
   */
  settle(): Promise<void> {
    return this.host.settleBulk(this.affordance);
  }

  /**
   * ⭐ The water's hardness, °dH, or `null` when nobody says (cleanliness
   * D12) — what the payload carries; a source slot answers its water's.
   */
  getHardnessDgh(): number | null {
    const dgh = this.getPayload()?.hardnessDgh;
    return typeof dgh === 'number' && Number.isFinite(dgh) ? dgh : null;
  }

  /** Material-path ref (`null` ⇒ empty slot). */
  getMaterialPath(): string | null {
    return this.host.getBulkMaterialPath(this.affordance);
  }

  /** Resolve the material singleton (`null` when empty / unresolved). */
  getMaterial(): Material | null {
    return this.host.getBulkMaterial(this.affordance);
  }

  /** Current amount (always `Quantity<'L'>`; `0 L` when empty). */
  getAmount(): Quantity<'L'> {
    return this.host.getBulkAmount(this.affordance);
  }

  /**
   * ⭐ The mass this slot holds, kg — its litres at its material's
   * density, `0` when empty. What a pool's `makeup` fractions are
   * fractions OF: a part's mass is `fraction × getMassKg()`.
   */
  getMassKg(): number {
    const material = this.getMaterial();
    if (material === null) return 0;
    const kg = (this.getAmount().rawValue() * material.getDensity().rawValue()) / 1000;
    return Number.isFinite(kg) && kg > 0 ? kg : 0;
  }

  /** Authored capacity, or `null` for an uncapped slot (a puddle). */
  getCapacity(): Quantity<'L'> | null {
    return this.host.getBulkCapacity(this.affordance);
  }

  /** This slot's closure level (the holder's inherent construction). */
  getClosure(): ClosureLevel {
    return this.host.getClosure();
  }

  /**
   * Empty ⇔ no material, or a non-positive amount. Delegated to the
   * host so a capability mixin can override the policy (an
   * inexhaustible source is never empty — see `UnboundedSource.ts`).
   */
  isEmpty(): boolean {
    return this.host.isBulkEmpty(this.affordance);
  }

  /**
   * Litres available to draw FROM this slot. Host policy (the base is
   * the current amount; an inexhaustible source returns `∞`).
   */
  available(): number {
    return this.host.getBulkAvailable(this.affordance);
  }

  /**
   * Debit `litres` from this slot. Host policy (the base subtracts and
   * clears the material at zero; an inexhaustible source is a no-op).
   */
  debit(litres: number): void {
    this.host.debitBulk(this.affordance, litres);
  }

  /**
   * Litres of headroom remaining to pour INTO this slot. `∞` for an
   * uncapped slot (a puddle); otherwise `capacity − amount` (floored
   * at 0).
   */
  remaining(): number {
    const cap = this.getCapacity();
    if (cap === null) return Infinity;
    return Math.max(0, cap.rawValue() - this.getAmount().rawValue());
  }

  /** The slot's blend payload, or `null` (an un-blended substance). */
  getPayload(): BulkPayload | null {
    return this.host.getBulkPayload(this.affordance);
  }

  /**
   * ⭐ The payload that `litres` drawn from this slot RIGHT NOW would
   * carry — host policy, and for every ordinary slot it is simply
   * {@link getPayload}. A holder whose interior is not homogeneous
   * overrides it: a still yields in ordered fractions as it is drawn, so
   * what comes off in the next 0.75 L is not what the pot as a whole
   * contains.
   *
   * ⚠ It takes the litres because a draw that straddles a boundary is
   * two things at once. Without the argument a single pour started at
   * the first drop would be stamped wholly as its first fraction — 0.75 L
   * of foreshots instead of the honest 30 mL of them.
   */
  payloadForDraw(litres: number): BulkPayload | null {
    return this.host.getBulkPayloadForDraw(this.affordance, litres);
  }

  /** Set / clear the slot's blend payload (a copy is stored). */
  setPayload(payload: BulkPayload | null): void {
    this.host.setBulkPayload(this.affordance, payload);
  }

  /** Assign / clear the slot's material (writes the path on the host). */
  setMaterial(material: Material | null): void {
    this.host.setBulkMaterial(this.affordance, material);
  }

  /** Overwrite the slot's amount (canonical-unit `Quantity<'L'>`). */
  setAmount(amount: Quantity<'L'>): void {
    this.host.setBulkAmount(this.affordance, amount);
  }

  // ⚠ The spoilage gauge that rides this slot's matter is NOT here. A slot
  // stores it (`BulkPayload.freshness`) and the SPOILAGE subsystem reads
  // and writes it: `new Freshness(slot).load()` / `.stampLoad(slot, n)` /
  // `.ingestPayloadOf(slot)`. Bulk carries the field the way it carries
  // `nutrients` and `toxicity` — as data, without knowing the subsystem
  // that means something by it.
}

/** Public shape contributed by BulkableMixin. */
/** What a receiver does with a pour at a temperature (ceramics S13). */
export type PourReception = 'holds' | 'melts' | 'burns';

/** A draught from a fixed source, L: one swallow's worth (grain). */
const DRAUGHT_L = 0.25;

export interface Bulkable {
  /**
   * How much a drink takes from this when no measure is named. You finish a cup;
   * a source fixed in place (a butt, a trough, a tap) gives a draught.
   */
  drinkMeasure(): TransferAmount;
  /**
   * ⭐ Can this vessel receive a pour at `k` K — or does it melt (a tin cup
   * under molten lead) or burn (a wooden mould under bronze)? Asked by the
   * transfer of every receiving vessel before anything moves (ceramics S13).
   */
  canReceiveAtK(k: number): PourReception;
  /**
   * ⭐ The **vessel kind** — `coupe`, `can`, `keg`, `sack`. What this
   * holder IS, independent of what is in it, and the tie between an
   * empty vessel and the product that is that vessel filled.
   *
   * A coupe is a coupe whether it holds a martini or nothing: the glass
   * pool claims *any* clean empty of the right kind, the census counts
   * an emptied vessel under its kind rather than under the product it
   * used to be, and the par sheet counts glassware and kegs by it.
   * Authored on both the vessel row and every product row over it —
   * that shared string IS the relationship, since template inheritance
   * does not exist.
   */
  hasInteriorBulk(): boolean;
  /**
   * @hook ⭐ Does what drips off something standing IN this vessel run on
   * through it, to what the vessel itself drips to — rather than into its
   * interior (matter-model-overlaps D10)? `false` by default: a drip off a
   * filter in a crock lands in the crock. A mould answers `true` — its foot
   * is open, so molasses off a loaf in its cone runs into the pot beneath.
   */
  passesDripsThrough(): boolean;
  /** The interior's capacity in litres; `null` = unbounded / not authored. */
  getInteriorCapacity(): Quantity<'L'> | null;
  hasSurfaceBulk(): boolean;
  /**
   * Resolve a bulk slot handle. With no argument, returns the single
   * present slot and throws when the holder has both or neither (the
   * caller must disambiguate via `affordance`). With an argument,
   * returns that slot and throws when the holder lacks it.
   */
  getBulk(affordance?: BulkAffordance): BulkSlot;

  /**
   * ⭐ What the substance held in `affordance` answers to — the blend's
   * words (its recipe's, else its Material's) and its name; `[]` for an
   * empty or absent slot. Folded into {@link Bulkable}'s `getKeywords()`
   * (derived, never stored): `drink coffee` binds the cup because the cup
   * says it answers to `coffee` while it holds some (one-resolution slate
   * § 5 row 2). MQL attributes such a match to the slot (`via.bulk`).
   */
  getHeldKeywords(affordance: BulkAffordance): string[];

  /**
   * What `viewer` sees in a slot — the per-viewer contents phrase, or
   * `null` when there is nothing to report. The one viewer-aware read
   * on the substrate; see the implementation for why identification is
   * the case that earns it.
   */
  getContentsDescriptionFor(
    viewer: Stuff,
    affordance?: BulkAffordance,
  ): string | null;

  // Per-affordance slot state (the BulkSlot handle delegates here).
  getBulkMaterialPath(affordance: BulkAffordance): string | null;
  getBulkMaterial(affordance: BulkAffordance): Material | null;
  setBulkMaterial(affordance: BulkAffordance, material: Material | null): void;
  getBulkPayload(affordance: BulkAffordance): BulkPayload | null;
  /**
   * @hook Settle a slot before it is read — a no-op on an ordinary vessel;
   * a tap pulls its main's hardness into its payload (cleanliness D12).
   */
  settleBulk(affordance: BulkAffordance): Promise<void>;
  /**
   * @hook Why this slot has nothing to give, in words — or `null` (an
   * ordinary vessel: empty is just empty). A tap whose house is on no
   * supply says so (water-supply build). Read after `settleBulk`.
   */
  bulkWhyEmpty(affordance: BulkAffordance): string | null;
  /**
   * @hook Called by `fill` before it draws from this slot into `vessel`,
   * for `by` — a source that has to be WORKED to give (a well with no pump:
   * a bucket on a rope hauls the water up) brings it to the slot here.
   * Default: nothing to do. Read before `settleBulk`.
   */
  beforeDrawInto(affordance: BulkAffordance, vessel: Stuff, by: Stuff): Promise<void>;
  /**
   * @hook `by` has just poured `litres` OUT of this (the pour verb calls
   * it). A no-op on an ordinary vessel; a tall lye hopper splashes a
   * bare-handed pourer's face (cleanliness D23).
   */
  afterPouredOutBy(by: Stuff, litres: number): void;
  /**
   * @hook `by` has just poured `litres` INTO this (the pour verb calls it,
   * after the transfer). A no-op on an ordinary vessel; a damp sand mould
   * that blew under a hot pour throws metal at the pourer (ceramics S12).
   */
  afterPouredInBy(by: Stuff, litres: number): void;
  setBulkPayload(affordance: BulkAffordance, payload: BulkPayload | null): void;
  /**
   * Policy seam: the payload `litres` drawn now would carry. Base impl
   * returns the slot's own payload; a capability mixin whose interior
   * yields in ordered fractions overrides it. See
   * {@link BulkSlot.payloadForDraw}.
   */
  getBulkPayloadForDraw(
    affordance: BulkAffordance,
    litres: number,
  ): BulkPayload | null;
  getBulkAmount(affordance: BulkAffordance): Quantity<'L'>;
  setBulkAmount(affordance: BulkAffordance, amount: Quantity<'L'>): void;
  getBulkCapacity(affordance: BulkAffordance): Quantity<'L'> | null;
  /** Size the interior slot (a thrown pot holds what its form says). */
  setInteriorCapacity(value: Quantity<'L'> | null): void;

  // Generic slot-policy seams (the BulkSlot handle delegates here).
  // Overridable by capability mixins — `UnboundedSourceMixin` makes a
  // holder inexhaustible without the base substrate knowing the
  // concept. NOT unbounded-specific: these are the plain available /
  // empty / debit operations every slot has.
  getBulkAvailable(affordance: BulkAffordance): number;
  isBulkEmpty(affordance: BulkAffordance): boolean;
  /**
   * Does its interior hold something you could EAT — a bowl of stew, a
   * plate of roast, a pot of porridge (the blend's edibility)? What `eat`
   * asks of a vessel before serving from it.
   */
  holdsFood(): boolean;
  /**
   * @hook With no pour in it, does `viewer` find something else there, so that it is
   * not empty: the block its milk froze to. A vessel with contents of a kind of
   * its own answers for them (a pot being filled).
   */
  holdsMoreThanPour(viewer: Stuff): boolean;
  debitBulk(affordance: BulkAffordance, litres: number): void;

  /**
   * ⭐⭐ The closure it keeps: the authored one, or `open` when it is not
   * liquid-tight ({@link isLiquidTight}) — so EVERY vessel, not only a
   * cask, spills a pour it cannot hold (matter-model-overlaps D4).
   */
  getClosure(): ClosureLevel;
  setClosure(level: ClosureLevel): void;
  /**
   * ⭐⭐ The ONE leak read (matter-model-overlaps D4): litres an hour the
   * interior loses at what it holds now — its PORES (a porous body with
   * neither face sealed: `porosity × thermal.evaporation.seepLPerHourPerL ×
   * held`), its FLAWS (`Flawed.flawLeakLPerHour` at the liquid's depth,
   * `∛(held/1000)` m) and its JOINTS (`Assembled.jointLeakShare × held`).
   * `0` for a holder with no liquid in it.
   */
  leakLPerHour(): number;
  /**
   * Does it hold a liquid? The same three terms at capacity, as a share of
   * capacity an hour, at or under `faces.holdsLiquidBelowSharePerHour`.
   */
  isLiquidTight(): boolean;
  /**
   * The pressure in a GAS slot, as amount over capacity — `null` when
   * the slot holds no gas. ⭐ Derived, never stored.
   */
  getGasPressureAtm(affordance?: BulkAffordance): number | null;
  /** Would this slot hold what is in it — construction AND the lid. */
  isGasRetained(affordance?: BulkAffordance): boolean;
}

const VOLUME_MARSHALLER = QuantityMarshaller.pathFor(BULK_VOLUME_UNIT);

/** A liquid stirred, game-ms — the build's stir (`ManualBuild`'s pace). */
const STIR_LIQUID_MS = 4000;
/** A liquid stirred, metabolic watts — light work. */
const STIR_LIQUID_EFFORT_W = 150;

function assertVolume(q: Quantity<'L'>, field: string): void {
  if (!(q instanceof Quantity) || q.unit !== BULK_VOLUME_UNIT) {
    throw new TypeError(
      `BulkableMixin.${field} must be a Quantity<'${BULK_VOLUME_UNIT}'>; got ` +
        (q instanceof Quantity ? `Quantity<'${q.unit}'>` : typeof q),
    );
  }
}

export function BulkableMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  // Whether the composition beneath answers to words (decided once per
  // class, lazily — the factory runs at import).
  let inherits: boolean | undefined;
  return class BulkableMixin extends StirTargetMixin(PourTargetMixin(Base)) {
    static _mixinName = 'BulkableMixin';

    /**
     * ⭐ `stir` a holder (matter-model-overlaps D15): a LIQUID in the
     * interior is stirred in the stir's time and effort, and a Thermal
     * holder is asked whether that started anything (`noteAgitated` — a
     * supersaturated liquor nucleates). A surface slot (a floor's puddle),
     * an empty holder or one holding no liquid: `nothing-to-stir`.
     */
    public stirPlanFor(_req: StirRequest): StirAnswer {
      const self = this as unknown as Stuff;
      if (!this.interiorBulk || !(this._interiorAmount.rawValue() > 0) || !this.holdsLiquid()) {
        return { ok: false, reason: 'nothing-to-stir', facts: { vessel: self } };
      }
      return {
        ok: true,
        durationMs: STIR_LIQUID_MS,
        effortW: STIR_LIQUID_EFFORT_W,
        facts: { kind: 'liquid' },
        // ⭐ What the stir started is the phase engine's to say (D14).
        onComplete: () => ({
          ok: true,
          facts: { kind: 'liquid', started: MixinApi.isThermal(self) ? self.noteAgitated() : false },
        }),
      };
    }

    /**
     * ⭐ `pour` into a holder: a thin direction over `BulkableApi.transfer`,
     * which owns the material-compatibility check, the overflow clamp and the
     * open-vessel drain-through; what the pour credits is here because it is
     * the same act whichever controller words it. Instant: `durationMs: 0`.
     */
    public receivePour(req: PourRequest): PourAnswer {
      const target = this as unknown as Stuff;
      const { by, source } = req;
      const fromSlot = BulkableApi.slotFor(source, req.sourceVia);
      if (fromSlot === null) {
        return { ok: false, reason: 'nothing-in-source', facts: { source, target } };
      }
      const toSlot = BulkableApi.slotFor(target, req.targetVia);
      if (toSlot === null) {
        return { ok: false, reason: 'not-a-holder', facts: { source, target } };
      }
      const amount = BulkableApi.amountFromOption(req.amount, fromSlot.getMaterial(), { kind: 'all' }, req.exact === true);
      if (amount === null) return { ok: false, reason: 'not-a-measure', facts: { what: req.amount ?? '' } };
      return {
        ok: true,
        durationMs: 0,
        effortW: 0,
        facts: { kind: 'now' },
        onComplete: async () => {
          // What the mould is made of, read BEFORE the pour: a mould the pour
          // consumes is gone by the time the line is written.
          const waxMould =
            MixinApi.isMould(target) && MixinApi.isTangible(target) && target.getMaterial()?.hasTag('wax') === true;
          const result = BulkableApi.transfer(fromSlot, toSlot, amount);
          const notes: PourNote[] = [...result.notes];
          const done = (kind: PourDone['kind']): { ok: true; facts: PourDone } => ({
            ok: true,
            facts: { kind, source, target, notes },
          });
          if (result.applied > 0 && MixinApi.isBulkable(source)) {
            source.afterPouredOutBy(by, result.applied);
          }
          // ⭐⭐ (ceramics S13) The receiver did not survive the pour: its
          // melting or ignition point is below the metal's heat.
          if (result.status === 'melted') return done('melted');
          if (result.status === 'burned') return done('burned');
          if (result.applied > 0 && MixinApi.isBulkable(target) && !target.isDestroyed()) {
            target.afterPouredInBy(by, result.applied);
          }
          const credit = async (discipline: string, difficulty: Difficulty): Promise<void> => {
            try {
              if (MixinApi.isAdvancing(by)) await by.creditDeed({ discipline, difficulty, outcome: 'success' });
            } catch (err) {
              console.warn('Bulkable: recording the deed failed:', err);
            }
          };
          if (result.applied > 0) {
            // The rack credit (fermentation W7/D9): drawing off a FINISHED
            // batch is the craft's timing act.
            if (MixinApi.isMaturing(source)) {
              const phase = source.getMaturationPhase();
              if (phase === 'finished' || phase === 'turned') await credit('fermenting', 'easy');
            }
            // ⭐ The cut's credit: drawing from a RUNNING fractionating host is
            // the distiller's timing act, and the schedule names the Discipline.
            if (MixinApi.isFractionating(source)) {
              const schedule = source.isRunning() ? source.getRunSchedule() : null;
              const discipline = schedule?.getDiscipline() ?? '';
              if (discipline) await credit(discipline, 'easy');
            }
            // ⭐ The mould's credit (dairy D22): filling a mould IS the act, so
            // a row that names a Discipline credits it at the fill; a mould
            // whose pour is a DAY credits when the watch is kept (ceramics D26).
            if (MixinApi.isMould(target)) {
              if (target.getPourDurationS() > 0) {
                const started = target.watchThePour(by);
                if (started) notes.push(started);
              } else {
                const discipline = target.getMouldDiscipline();
                if (discipline) await credit(discipline, 'standard');
              }
            }
          }
          // ⭐⭐ Escape: a GAS into something that will not hold it. Not a
          // puddle and not silence — it is in the air of the room now.
          if (result.status === 'escaped') return done('escaped');
          // Drain-through: an open destination didn't retain the liquid.
          if (result.status === 'drained') return done('drained');
          if (result.applied <= 0) {
            if (result.notes.some((n) => n.kind === 'target-declined' && n.reason === 'material-mismatch')) {
              return done('mismatch');
            }
            if (result.notes.some((n) => n.kind === 'quantity-clamped-rejected')) return done('too-much');
            // ⚠ A lenient pour into a brim-full vessel also moves nothing — and
            // "nothing to pour" blamed the full flask in your hand.
            return done(fromSlot.available() > 0 && toSlot.remaining() <= 0 ? 'full' : 'nothing');
          }
          // ⭐ The pour consumed its mould — lost wax, or a sand mould broken
          // away from what set in it.
          if (target.isDestroyed()) return done(waxMould ? 'lost-wax' : 'mould-broken');
          return done('poured');
        },
      };
    }

    /** The authored keywords, then what each slot holds — see {@link Bulkable.getHeldKeywords}. */
    getKeywords(viewer?: Stuff): string[] {
      inherits ??= MixinApi.hasMixin(Base, Mixins.Perceptible) || MixinApi.hasMixin(Base, Mixins.Named);
      const out = inherits
        ? (Base.prototype as unknown as Perceptible).getKeywords.call(this, viewer)
        : [];
      const seen = new Set(out);
      for (const affordance of ['interior', 'surface'] as const) {
        for (const word of this.getHeldKeywords(affordance)) {
          if (!seen.has(word)) {
            seen.add(word);
            out.push(word);
          }
        }
      }
      return out;
    }

    /**
     * See {@link Bulkable.getHeldKeywords}.
     *
     * ⭐ A keyword read does not reconcile: reads don't write. Every scope
     * walk asks every vessel in reach what it answers to, and through the
     * slot reads that brought its seepers and its faces current — a third
     * of a crowd's allocation (controllers-are-io /finalize). What it holds
     * is what its last reconcile left, and the read that needs the amount
     * (`look`, a pour, a drink) brings it current.
     */
    public getHeldKeywords(affordance: BulkAffordance): string[] {
      const has = affordance === 'interior' ? this.hasInteriorBulk() : this.hasSurfaceBulk();
      if (!has) return [];
      this._peeking++;
      try {
        const slot = this.getBulk(affordance);
        if (slot.isEmpty()) return [];
        const material = slot.getMaterial();
        if (material === null) return [];
        // A blend's per-instance payload names the held substance (`look
        // stew` on the plated dish); an un-blended slot reads its Material.
        const payload = slot.getPayload();
        const words = [...BlendIdentity.keywordsOf(payload, material), BlendIdentity.nameOf(payload, material)];
        return [...new Set(words.map((w) => w.toLowerCase().trim()).filter((w) => w.length > 0))];
      } finally {
        this._peeking--;
      }
    }

    /**
     * The bulk verbs are **carried by the holder** (the
     * Thermometer-carries-`measure` pattern): they light up on a giver
     * whenever a Bulkable is in their inventory, among their peers, or
     * in their environment — not minted from a bespoke verb mixin.
     * Thin directions over `BulkableApi.transfer`; see
     * `obj/command/bulk/`.
     */
    static commandContributions: CommandContributions = {
      self: [],
      peers: [
        'platform/cmd/bulk/fill.yaml',
        'platform/cmd/bulk/pour.yaml',
        'platform/cmd/bulk/spill.yaml',
        'platform/cmd/bulk/drink.yaml',
        'platform/cmd/bulk/sip.yaml',
        'platform/cmd/crafting/stir.yaml',
      ],
      environment: [
        'platform/cmd/bulk/fill.yaml',
        'platform/cmd/bulk/pour.yaml',
        'platform/cmd/bulk/spill.yaml',
        'platform/cmd/bulk/drink.yaml',
        'platform/cmd/bulk/sip.yaml',
        'platform/cmd/crafting/stir.yaml',
      ],
    };

    /**
     * Compose the contained matter into the holder's long description
     * (`look thermos` → "… It holds dark coffee."). Rides the
     * same `getMarkupLong` augmenter pipeline `DetailedMixin` uses, so
     * a non-empty bulk slot's `Material.appearance` surfaces wherever a
     * host's description is rendered. The surface affordance renders as
     * a puddle (`look floor`).
     */
    static markupAugmenters: MarkupAugmenter[] = [bulkContentsAugmenter, batchVerdictAugmenter, foodStateAugmenter];

    // ---- affordance presence flags (authored per host) ----
    /**
     * Whether this host offers an interior bulk slot.
     */
    public interiorBulk: boolean = false;
    /**
     * Whether this host offers a surface bulk slot.
     */
    public surfaceBulk: boolean = false;

    // ---- interior slot ----
    /**
     * Interior material templatePath (an identity ref). `null` ⇒ empty.
     */
    public interiorMaterial: string | null = null;
    /**
     * Interior blend payload (a derived mixture's identity + macros);
     * `null` ⇒ the held substance is exactly its Material row.
     */
    public interiorPayload: BulkPayload | null = null;
    private _interiorAmount: Quantity<'L'> = Quantity.of(0, BULK_VOLUME_UNIT);
    private _interiorCapacity: Quantity<'L'> | null = null;

    // ---- surface slot ----
    /**
     * Surface material templatePath (an identity ref). `null` ⇒ empty.
     */
    public surfaceMaterial: string | null = null;
    /**
     * Surface blend payload — the interior's sibling.
     */
    public surfacePayload: BulkPayload | null = null;
    private _surfaceAmount: Quantity<'L'> = Quantity.of(0, BULK_VOLUME_UNIT);
    private _surfaceCapacity: Quantity<'L'> | null = null;

    // ---- vessel-inherent state ----
    /**
     * Liquid-retention scale; default `liquidTight`.
     */
    public closure: ClosureLevel = 'liquidTight';

    static fieldMeta: FieldMeta = {
      interiorBulk: { persistent: true, authorable: true },
      surfaceBulk: { persistent: true, authorable: true },
      interiorMaterial: { persistent: true, authorable: true, authorPicker: 'Material', ref: 'identity:constituent' },
      interiorPayload: { persistent: true, runtimeState: true },
      interiorAmount: { persistent: true, marshaller: VOLUME_MARSHALLER, runtimeState: true },
      interiorCapacity: { persistent: true, marshaller: VOLUME_MARSHALLER, authorable: true },
      surfaceMaterial: { persistent: true, authorable: true, authorPicker: 'Material', ref: 'identity:constituent' },
      surfacePayload: { persistent: true, runtimeState: true },
      surfaceAmount: { persistent: true, marshaller: VOLUME_MARSHALLER, runtimeState: true },
      surfaceCapacity: { persistent: true, marshaller: VOLUME_MARSHALLER, authorable: true },
      closure: { persistent: true, authorable: true },
      // ⭐ The one wake a leak arms (matter-model-overlaps D9), re-armed by
      // its setter on restore.
      leakWakeAtS: { persistent: true, runtimeState: true, clock: 's' },
    };

    /**
     * Live-query subscribable fields. `bulkAmount` is the interior
     * litres — what a stock sheet reads — and `setBulkAmount('interior')`
     * fires the field change, so every debit/credit/drain re-projects a
     * card that shows it. Absent (`undefined`) on a holder with no
     * interior slot, so `projectFields` omits it.
     */
    static subscribableFields: SubscribableFieldDescriptor[] = [
      {
        name: 'bulkAmount',
        read: (stuff) => {
          const host = stuff as unknown as Bulkable;
          if (!host.hasInteriorBulk()) return undefined;
          return {
            value: host.getBulkAmount('interior').rawValue(),
            unit: 'L' as const,
          };
        },
      },
    ];

    // ---- accessor pairs (strict-Quantity invariants, Pattern D) ----
    protected get interiorAmount(): Quantity<'L'> {
      return this._interiorAmount;
    }
    protected set interiorAmount(value: Quantity<'L'>) {
      assertVolume(value, 'interiorAmount');
      this._interiorAmount = value;
    }
    protected get interiorCapacity(): Quantity<'L'> | null {
      return this._interiorCapacity;
    }
    protected set interiorCapacity(value: Quantity<'L'> | null) {
      if (value === null || value === undefined) {
        this._interiorCapacity = null;
        return;
      }
      assertVolume(value, 'interiorCapacity');
      this._interiorCapacity = value;
    }
    protected get surfaceAmount(): Quantity<'L'> {
      return this._surfaceAmount;
    }
    protected set surfaceAmount(value: Quantity<'L'>) {
      assertVolume(value, 'surfaceAmount');
      this._surfaceAmount = value;
    }
    protected get surfaceCapacity(): Quantity<'L'> | null {
      return this._surfaceCapacity;
    }
    protected set surfaceCapacity(value: Quantity<'L'> | null) {
      if (value === null || value === undefined) {
        this._surfaceCapacity = null;
        return;
      }
      assertVolume(value, 'surfaceCapacity');
      this._surfaceCapacity = value;
    }

    // ---- public field accessors (applier Phase-1 dispatch) ----
    public getInteriorAmount(): Quantity<'L'> {
      return this._interiorAmount;
    }
    public setInteriorAmount(value: Quantity<'L'>): void {
      this.interiorAmount = value;
    }
    public getInteriorCapacity(): Quantity<'L'> | null {
      return this._interiorCapacity;
    }
    public setInteriorCapacity(value: Quantity<'L'> | null): void {
      this.interiorCapacity = value;
    }
    public getSurfaceAmount(): Quantity<'L'> {
      return this._surfaceAmount;
    }
    public setSurfaceAmount(value: Quantity<'L'>): void {
      this.surfaceAmount = value;
    }
    public getSurfaceCapacity(): Quantity<'L'> | null {
      return this._surfaceCapacity;
    }
    public setSurfaceCapacity(value: Quantity<'L'> | null): void {
      this.surfaceCapacity = value;
    }

    public hasInteriorBulk(): boolean {
      return this.interiorBulk;
    }
    public passesDripsThrough(): boolean {
      return false;
    }
    public hasSurfaceBulk(): boolean {
      return this.surfaceBulk;
    }

    public getClosure(): ClosureLevel {
      return this.isLiquidTight() ? this.closure : 'open';
    }

    public leakLPerHour(): number {
      if (!this.interiorBulk) return 0;
      const held = this._interiorAmount.rawValue();
      if (!(held > 0) || !this.holdsLiquid()) return 0;
      return this.leakRates(held, this.poreSharePerHour(false)).total;
    }

    public isLiquidTight(): boolean {
      if (!this.interiorBulk) return true;
      const cap = this._interiorCapacity?.rawValue() ?? 0;
      if (!(cap > 0)) return true;
      const perHour = this.leakRates(cap, this.poreSharePerHour(false)).total;
      return perHour / cap <= bulkDial(AppSettingKeys.facesHoldsLiquidBelowSharePerHour, 0.05);
    }

    /** Does the interior hold a LIQUID now (the only matter a wall leaks)? */
    private holdsLiquid(): boolean {
      const material = this.interiorMaterial ? (MaterialApi.materials().peek(this.interiorMaterial) ?? null) : null;
      return material !== null && material.hasTag('liquid');
    }

    /**
     * The pores' share of what it holds an hour: a FACED body whose wall
     * lets water through (`isPermeable` — porous, neither face sealed), by
     * its porosity — at the weep's rate onto its own outside, or the
     * filter's (`faces.filterLPerHourPerL`) when something under it takes
     * what comes through.
     */
    private poreSharePerHour(through: boolean): number {
      const self = this as unknown as Stuff;
      if (!MixinApi.isFaced(self) || !self.isPermeable()) return 0;
      const rate = through
        ? bulkDial(AppSettingKeys.facesFilterLPerHourPerL, 5)
        : bulkDial(AppSettingKeys.thermalEvaporationSeepLPerHourPerL, 0.02);
      return self.porosity() * rate;
    }

    /**
     * ⭐ The leak's three terms at `held` litres, L/h (D4): the pores and the
     * joints as shares of what it holds, the flaws by the one hole rule at
     * the liquid's depth. `pores` is what goes through the wall; the rest is
     * plain loss.
     */
    private leakRates(held: number, poreShare: number): { pores: number; plain: number; total: number } {
      const self = this as unknown as Stuff;
      const L = Math.max(0, held);
      const pores = poreShare * L;
      const flaws = MixinApi.isFlawed(self) && L > 0 ? self.flawLeakLPerHour(Math.cbrt(L / 1000), 1) : 0;
      const joints = MixinApi.isAssembled(self) ? self.jointLeakShare() * L : 0;
      const plain = flaws + joints;
      return { pores, plain, total: pores + plain };
    }

    /**
     * ⭐ The leak integrated from `held` over `hours` (D9) — midpoint steps,
     * each losing at most a fiftieth of what is left, so a read every minute
     * and one read after a day agree. At `flaws.leak.dregsL` the rest goes:
     * the vessel has run out. `untilLostL` stops the walk once that much has
     * gone (a receiver brims) and returns the hours it took.
     */
    private integrateLeak(
      held: number,
      hours: number,
      poreShare: number,
      untilLostL = Infinity,
    ): { pores: number; plain: number; hours: number; dregs: boolean } {
      const dregs = Math.max(0, bulkDial(AppSettingKeys.flawsLeakDregsL, 0.05));
      let L = Math.max(0, held);
      let t = 0;
      let pores = 0;
      let plain = 0;
      let ranOut = false;
      for (let i = 0; i < 20_000 && t < hours && L > 0 && pores + plain < untilLostL; i++) {
        const r = this.leakRates(L, poreShare);
        if (!(r.total > 0)) break;
        if (L <= dregs) {
          const share = r.pores / r.total;
          pores += L * share;
          plain += L * (1 - share);
          L = 0;
          ranOut = true;
          break;
        }
        const h = Math.min(hours - t, Math.max(1e-6, (0.02 * L) / r.total));
        const mid = this.leakRates(Math.max(0, L - (r.total * h) / 2), poreShare);
        if (!(mid.total > 0)) break;
        let dL = Math.min(L, mid.total * h);
        let dt = h;
        // Crossing the dregs inside this step: it runs out there.
        if (L - dL <= dregs) {
          dt = Math.min(h, Math.max(0, (L - dregs) / mid.total));
          dL = L;
          ranOut = true;
        }
        const share = mid.pores / mid.total;
        pores += dL * share;
        plain += dL * (1 - share);
        L -= dL;
        t += dt;
        if (ranOut) break;
      }
      return { pores, plain, hours: t, dregs: ranOut };
    }

    /**
     * ⭐ Game-seconds the leak's state next changes (D9) — it runs out, or
     * what it drips into brims — or `0` when nothing is leaking. Persisted
     * and re-armed by {@link setLeakWakeAtS}, so a restart mid-leak empties
     * on time with nobody reading it.
     */
    public leakWakeAtS = 0;
    /** The live wake — transient, re-armed by the setter. */
    private _leakWake: ClockHandle | null = null;

    /** Set (or clear, `0`) when the leak next changes state, and arm it. */
    public setLeakWakeAtS(value: number): void {
      this._leakWake?.cancel();
      this._leakWake = null;
      this.leakWakeAtS = Number.isFinite(value) && value > 0 ? value : 0;
      if (this.leakWakeAtS === 0) return;
      this._leakWake = WorldClockApi.at(
        Quantity.of(this.leakWakeAtS, 's'),
        () => {
          this._leakWake = null;
          // ⚠ Not host-bound (that subscribes to the event registry, and
          // every porous pot of water arms one): a wake on a vessel destroyed
          // since it was armed finds it gone and does nothing.
          if ((this as unknown as Stuff).isDestroyed()) return;
          this.leakWakeAtS = 0;
          this.reconcileFaceExchange();
        },
        { tag: 'leak' },
      );
    }

    /**
     * Re-derive the leak's one wake from what it holds now (D9): the moment
     * it is down to its dregs or the vessel it drips into brims, whichever
     * comes first — computed, never polled.
     */
    private armLeak(nowS: number, poreShare: number): void {
      const held = this._interiorAmount.rawValue();
      const leaking = held > 0 && this.holdsLiquid() && this.leakRates(held, poreShare).total > 0;
      if (!leaking) {
        if (this.leakWakeAtS !== 0) this.setLeakWakeAtS(0);
        return;
      }
      // What the first vessel under it can still take before it brims.
      const self = this as unknown as Stuff;
      let brimL = Infinity;
      if (MixinApi.isContainable(self)) {
        const slot = self
          .dripSlots()
          .find((s) => s.affordance === 'interior' && (s.isEmpty() || s.getMaterialPath() === this.interiorMaterial));
        if (slot !== undefined) brimL = slot.remaining();
      }
      const horizonH = 365 * 24;
      const run = this.integrateLeak(held, horizonH, poreShare, brimL);
      const untilS = Math.max(1, Math.ceil(run.hours * 3600));
      this.setLeakWakeAtS(nowS + untilS);
    }

    /**
     * ⭐ A vessel's room is its walls AND its inside (size and carrying D2):
     * the shell's matter plus `interiorCapacity`. A bulk host that is not a
     * thing (a well, a water place) has no size of its own: `null`.
     */
    public getVolumeM3(): number | null {
      const self = this as unknown as Stuff;
      if (!MixinApi.isTangible(self)) return null;
      const shell = self.getMatterVolumeM3() ?? 0;
      const inside = (this._interiorCapacity?.rawValue() ?? 0) / 1000;
      const v = shell + inside;
      return v > 0 ? v : null;
    }
    /**
     * ⚠⚠ **It took anything, and three rows paid for it.** Three vessels
     * authored `closure: none` — a sap-pan, a pail and a salt-pan, each
     * with prose meaning *no lid* — and `none` is not a `ClosureLevel`.
     * `CLOSURE_ORDER['none']` is `undefined`, the comparison yields
     * `NaN`, and `NaN < 0` is **false**, so the drain-through arm never
     * fired and all three **retained liquid as though they were
     * lidded** — including the salt-pan, whose entire mechanism is that
     * *a covered pan is a pan that does not work*.
     *
     * A throwing setter means the row fails its own hydration and the
     * pack install names it, which is the fail-loud this wants. ⭐ The
     * three rows say `open` now, which is what their prose always said.
     */
    public setClosure(level: ClosureLevel): void {
      if (!(level in CLOSURE_ORDER)) {
        throw new TypeError(
          `setClosure: '${level}' is not a closure level. The scale is a ` +
            `PHYSICS ladder — ${Object.keys(CLOSURE_ORDER).join(
              ' < ',
            )} — and content never adds a rung to it. An open-topped ` +
            `vessel is \`open\`.`,
        );
      }
      this.closure = level;
    }

    /**
     * ⭐⭐ **Pressure is a CONSEQUENCE, not a field.** A gas slot stores
     * standard litres; how much is in there is the amount, and the
     * pressure is that over the capacity. `null` when the slot holds no
     * gas.
     *
     * That is the constraint drilling imposes, satisfied up front: gas
     * is measured per volume and never as a fill fraction, so a bigger
     * vessel at the same pressure holds more and the arithmetic of
     * moving it between vessels needs no conversion anywhere.
     *
     * ⚠ One atmosphere is the ceiling this build: a gasometer and a
     * bladder are constant-pressure vessels and that is all the content
     * has. A cylinder that compresses is an authorable `maxPressureAtm`
     * later (destructive-distillation Stage A's tail).
     */
    public getGasPressureAtm(affordance?: BulkAffordance): number | null {
      const self = this as unknown as Stuff & Bulkable;
      const slot = self.getBulk(affordance);
      const material = slot.getMaterial();
      if (material === null) return null;
      if (BulkableApi.requiredClosureFor(material) !== 'sealed') {
        return null;
      }
      const capacity = slot.getCapacity();
      if (capacity === null) return null;
      const cap = capacity.rawValue();
      if (!(cap > 0)) return null;
      return slot.getAmount().rawValue() / cap;
    }

    /**
     * Would this slot HOLD what is in it — closure meets the
     * requirement, and a lid that exists is shut.
     *
     * ⭐ Two facts, deliberately: **closure is construction and the lid
     * is state** (`bulk.md`). A sealed can is gas-tight because of how
     * it was made; a sealed can standing open is a hole.
     */
    public isGasRetained(affordance?: BulkAffordance): boolean {
      const self = this as unknown as Stuff & Bulkable;
      const slot = self.getBulk(affordance);
      const material = slot.getMaterial();
      if (material === null) return true;
      const required = BulkableApi.requiredClosureFor(material);
      if (BulkableApi.compareClosure(slot.getClosure(), required) < 0) {
        return false;
      }
      // ⚠ Retained when the lid is SHUT. A host with no lid at all is
      // retained by its construction alone — which is a cylinder, and is
      // why the test is `isSealable` rather than a cast.
      return !MixinApi.isSealable(self) || !self.isOpen();
    }

    public getBulk(affordance?: BulkAffordance): BulkSlot {
      const self = this as unknown as Stuff & Bulkable;
      const present: BulkAffordance[] = [];
      if (this.interiorBulk) present.push('interior');
      if (this.surfaceBulk) present.push('surface');
      if (affordance !== undefined) {
        if (!present.includes(affordance)) {
          throw new Error(
            `BulkableMixin.getBulk: host has no '${affordance}' bulk slot`,
          );
        }
        return new BulkSlot(self, affordance);
      }
      if (present.length === 1) return new BulkSlot(self, present[0]!);
      if (present.length === 0) {
        throw new Error('BulkableMixin.getBulk: host has no bulk slot');
      }
      throw new Error(
        'BulkableMixin.getBulk: host has both interior and surface bulk; ' +
          'specify an affordance',
      );
    }

    /**
     * **What `viewer` sees in this slot** — the per-viewer contents
     * phrase, or `null` when there is nothing to report.
     *
     * Bulk prose is otherwise viewer-blind, and rightly so: a puddle of
     * water is a puddle of water to everybody. A **potion** is the case
     * that breaks it — what a draught *looks* like and what it *is* are
     * different facts, and which one you get depends on what you have
     * learned (magic-items D24/D26). Identity rides the **material**,
     * not the flask, so one identification covers every flask of that
     * substance and decanting carries the knowledge.
     *
     * So an identifiable substance routes through
     * `describeFor` — the same rendering path an
     * unidentified item on the floor uses, not a parallel one. Anything
     * else keeps the shipped convention exactly: the blend payload
     * first (a mixed drink names itself, not its base material), then
     * the material's own appearance.
     */
    public drinkMeasure(): TransferAmount {
      const self = this as unknown as Stuff;
      return MixinApi.isContainable(self) && self.isFixedInPlace()
        ? { kind: 'measure', litres: DRAUGHT_L, mode: 'lenient' }
        : { kind: 'all' };
    }

    public getContentsDescriptionFor(
      viewer: Stuff,
      affordance?: BulkAffordance,
    ): string | null {
      let slot: BulkSlot;
      try {
        slot = this.getBulk(affordance);
      } catch {
        // No slot, or both slots and no affordance named. Callers on
        // the render path ask about arbitrary targets, so the boring
        // case is silent rather than throwing.
        return null;
      }
      if (slot.isEmpty()) return null;
      const material = slot.getMaterial();
      if (!material) return null;

      if (MixinApi.isIdentifiable(material)) {
        const described = (material as unknown as Stuff).describeFor(viewer);
        if (described) return described;
      }
      // The blend's own appearance when it has one, else the matter's.
      // ⚠ Read off the payload rather than through `BlendIdentity`,
      // because `lib/bulk` may not import `lib/craft` — see the field's
      // comment for why that is a boundary and not an oversight.
      return slot.getPayload()?.appearance ?? material.getAppearance() ?? null;
    }

    public getBulkMaterialPath(affordance: BulkAffordance): string | null {
      // ⭐ Every read of the interior brings its seepers current — the empty
      // check reads the PATH first, and an empty crock under a dripping
      // filter stayed "empty" (drive C, runs 38–39).
      if (affordance === 'interior') this.reconcileSeepers();
      return affordance === 'interior'
        ? this.interiorMaterial
        : this.surfaceMaterial;
    }

    public getBulkMaterial(affordance: BulkAffordance): Material | null {
      const path = this.getBulkMaterialPath(affordance);
      if (path === null) return null;
      // A constituent of the holder (load-on-use D2 a) — cold is loud.
      return MaterialApi.materials().need(path);
    }

    public setBulkMaterial(
      affordance: BulkAffordance,
      material: Material | null,
    ): void {
      const path = material ? (material.getTemplatePath() ?? null) : null;
      if (affordance === 'interior') {
        this.interiorMaterial = path;
        // The payload describes the held matter; no matter, no payload.
        if (path === null) this.interiorPayload = null;
      } else {
        this.surfaceMaterial = path;
        if (path === null) this.surfacePayload = null;
      }
    }

    public settleBulk(_affordance: BulkAffordance): Promise<void> {
      return Promise.resolve();
    }

    public bulkWhyEmpty(_affordance: BulkAffordance): string | null {
      return null;
    }

    public beforeDrawInto(_affordance: BulkAffordance, _vessel: Stuff, _by: Stuff): Promise<void> {
      return Promise.resolve();
    }

    public afterPouredOutBy(_by: Stuff, _litres: number): void {}

    public afterPouredInBy(_by: Stuff, _litres: number): void {}

    public getBulkPayload(affordance: BulkAffordance): BulkPayload | null {
      if (affordance === 'interior') this.reconcileFaceExchange();
      return affordance === 'interior'
        ? this.interiorPayload
        : this.surfacePayload;
    }

    /**
     * ⭐ A vessel that BREAKS spills what it held onto the floor first
     * (ceramics M5) — the break itself is `IntegrityMixin`'s.
     */
    public async sufferImpact(spec: ImpactSpec): Promise<ImpactOutcome> {
      const self = this as unknown as Stuff;
      if (this.interiorBulk && MixinApi.isIntegrity(self) && self.impactVerdict(spec) === 'break') {
        const litres = this._interiorAmount.rawValue();
        const from = BulkableApi.slotFor(self, undefined);
        const floor = BulkableApi.floorSurfaceNear(self);
        if (litres > 0 && from && floor) {
          BulkableApi.transfer(from, floor, { kind: 'quantity', litres } as never);
        }
      }
      const sup = (Base.prototype as { sufferImpact?: (s: ImpactSpec) => Promise<ImpactOutcome> }).sufferImpact;
      if (typeof sup !== 'function') return { broke: false, flawed: false, pieces: null };
      return sup.call(this, spec);
    }

    public canReceiveAtK(k: number): PourReception {
      const self = this as unknown as Stuff;
      const mat = MixinApi.isTangible(self) ? self.getMaterial() : null;
      if (mat === null || !(k > 0)) return 'holds';
      const melts = MixinApi.hasFusion(mat) ? mat.getMeltingPoint().rawValue() : 0;
      if (melts > 0 && k >= melts) return 'melts';
      // The receiver's own ignition point — a soaked one catches hotter.
      const burns = MixinApi.isTangible(self) ? self.getIgnitionPointK() : 0;
      if (burns > 0 && k >= burns) return 'burns';
      return 'holds';
    }

    /** Reentry guard for the face exchange (it reads and writes the slot). */
    private _faceExchanging = false;

    /** Reads in flight that must not write — {@link getHeldKeywords}; both reconcilers stand off. */
    private _peeking = 0;

    /** When the interior last filled from empty — where an unread face clock starts. */
    private _interiorFilledAtS: number | null = null;

    /** Reentry guard for {@link reconcileSeepers} (a seep writes back into this slot). */
    private _seepersReconciling = false;

    /**
     * ⭐ Bring current whatever drips INTO this vessel — a filter set in its
     * mouth, a body standing on it, ash lying in it, a loaf in a cone on it —
     * before saying what it holds. A drip is integrated on the DRIPPER's read,
     * so a crock looked into while its filter went unread showed nothing
     * dripped in three hours (the ceramics drive C, run 37). ⭐ The same chain
     * the drip reads, from the receiver's side (matter-model-overlaps D10):
     * what stands in or on this vessel — and in an open-footed one on it —
     * whose `dripSlots()` name this interior. Load on use: the read that
     * needs the answer brings the chain current.
     */
    private reconcileSeepers(): void {
      if (this._seepersReconciling || this._peeking > 0 || ExecutionContextApi.worldHeldStill) return;
      const self = this as unknown as Stuff;
      if (!this.interiorBulk) return;
      this._seepersReconciling = true;
      try {
        const near: Stuff[] = [];
        if (MixinApi.isContainer(self)) near.push(...(self.getContents() as Stuff[]));
        // ⚠ Placement words come from a world catalogue, which a sandboxed,
        // jurisdiction-bound eval may not peek at (drive D, run 39).
        try {
          if (MixinApi.isPlacing(self)) near.push(...self.getPlaced(Placements.ON));
        } catch (err) {
          if (
              !(err instanceof SecurityError) &&
              !(err instanceof Error && err.message.startsWith('sandbox boundary denied'))
            ) {
              throw err;
            }
        }
        // An open foot hands its contents' drips on (`passesDripsThrough`).
        for (const c of [...near]) {
          if (c !== self && MixinApi.isBulkable(c) && c.passesDripsThrough() && MixinApi.isContainer(c)) {
            near.push(...(c.getContents() as Stuff[]));
          }
        }
        for (const c of near) {
          if (c === self || !MixinApi.isContainable(c)) continue;
          if (!c.dripSlots().some((s) => s.getHolder() === self && s.affordance === 'interior')) continue;
          // ⭐ A porous solid a liquid works down through into this vessel —
          // ash in a hopper, a loaf over its pot — is brought current too
          // (cordage W7: the hopper's lye is what its heaps have given up).
          if (MixinApi.isPercolating(c)) c.reconcilePercolation();
          // ⭐ A mould's spent liquor runs out into this vessel by the one drip
          // (D13) — on the MOULD's thermal read, so it is brought current here
          // too (found by the drive: a pot looked into four days after its
          // cone set held a spoonful, because nobody had read the cone).
          if (MixinApi.isMould(c) && MixinApi.isThermal(c)) c.reconcileThermal();
          // Only a FACED vessel seeps (its faces are what let a liquid through).
          if (!MixinApi.isFaced(c) || !MixinApi.isBulkable(c)) continue;
          try {
            if (c.hasInteriorBulk()) c.getBulkAmount('interior');
          } catch (err) {
            // ⚠ A read this caller may not make is not this vessel's to force:
            // a sandboxed eval looking into a pan may not peek at what stands
            // across its boundary (drive D, run 38). That seeper is brought
            // current on its own read. Anything else is a real fault.
            if (
              !(err instanceof SecurityError) &&
              !(err instanceof Error && err.message.startsWith('sandbox boundary denied'))
            ) {
              throw err;
            }
          }
        }
      } finally {
        this._seepersReconciling = false;
      }
    }

    /**
     * ⭐⭐ **What a vessel's wall does to what it holds** (ceramics M6–M8;
     * matter-model-overlaps D4, D9), integrated on read since the payload's
     * `faceCheckedS`:
     *
     *  - ⭐⭐ **the wall's exchange** — ONE call, `Faced.exchangeWith`
     *    (matter-model-overlaps D11): the leach of the inside's outermost
     *    material, the wall's own `imparts` (oak gives oak), and what an
     *    absorbent wall has learned from what it held. The slot keeps the
     *    clock and the payload; the wall decides what passes.
     *  - ⭐⭐ **the leak** — the ONE loss ({@link leakLPerHour}): through the
     *    pores (onto its own outside first — the weeping jar's film, whose
     *    evaporation cools it — or, when something under it takes what comes
     *    through, at the filter's rate, as the wall's `filteredTo`), and
     *    plainly through its flaws and its joints. Moved by the one drip
     *    (`BulkableApi.drip`), so nothing that leaks disappears. A vessel that
     *    is losing liquid arms ONE game-clock wake for the moment it runs
     *    out or what it drips into brims ({@link armLeak}).
     *
     * The exchange is a FACED vessel's; the leak is any
     * vessel's. Inert for a vessel that holds nothing; at most once a
     * game-minute.
     */
    private reconcileFaceExchange(): void {
      if (this._faceExchanging || this._peeking > 0 || ExecutionContextApi.worldHeldStill) return;
      this.reconcileSeepers();
      const self = this as unknown as Stuff;
      if (!this.interiorBulk) return;
      const faced = MixinApi.isFaced(self);
      const litres = this._interiorAmount.rawValue();
      const material = this.interiorMaterial
        ? MaterialApi.materials().peek(this.interiorMaterial) ?? null
        : null;
      if (!(litres > 0) || material === null) {
        if (this.leakWakeAtS !== 0) this.setLeakWakeAtS(0);
        return;
      }
      // ⭐ At most once a game-minute, asked BEFORE the face reads below: this
      // runs on every read of the slot (an amount, a payload, a keyword in a
      // scope walk), and those reads cost far more than the clock. Same answer
      // as the `dt` check further down, which returns for the same span.
      const checkedS = this.interiorPayload?.faceCheckedS;
      if (checkedS !== undefined) {
        const nowS = bulkNowSeconds();
        if (nowS === null || nowS - checkedS < 60) return;
      }
      // ⚠ Sparse: an exchange with nothing to do writes nothing — a glazed
      // pot of water carries no payload because of this. The wall says
      // whether it has anything to give or take.
      const walled =
        faced && self.wallExchanges({ material, litres, payload: this.interiorPayload ?? null });
      // ⭐ What comes through the wall is what the pores let through
      // (`Material.filteredTo`), whichever way it goes.
      const liquid = material.hasTag('liquid');
      const through = MixinApi.hasSolution(material) ? material.getFilteredTo() : '';
      const arrivesAs = through !== '' ? (MaterialApi.materials().peek(through) ?? null) : null;
      // ⭐⭐ (ceramics S9, W8) **Through, when there is somewhere to go.** A
      // porous body set IN or ON a vessel that will take what comes through
      // does not weep onto its own outside — the water runs through the wall
      // and drips into the vessel below, which is the whole of a ceramic
      // water filter: a free flow at `faces.filterLPerHourPerL`. The vessel
      // is the first of what is under it (`dripSlots`, D10) that holds
      // nothing else.
      const arriving = arrivesAs?.getTemplatePath() ?? this.interiorMaterial;
      const below =
        liquid &&
        faced &&
        self.isPermeable() &&
        MixinApi.isContainable(self) &&
        self
          .dripSlots()
          .some((s) => s.affordance === 'interior' && (s.isEmpty() || s.getMaterialPath() === arriving));
      const poreShare = liquid ? this.poreSharePerHour(below) : 0;
      const leaking = liquid && this.leakRates(litres, poreShare).total > 0;
      if (!walled && !leaking) {
        if (this.leakWakeAtS !== 0) this.setLeakWakeAtS(0);
        return;
      }
      const nowS = bulkNowSeconds();
      if (nowS === null) return;
      let payload: BulkPayload = { ...(this.interiorPayload ?? {}) };
      const last = payload.faceCheckedS ?? this._interiorFilledAtS ?? undefined;
      if (last === undefined) {
        payload.faceCheckedS = nowS;
        this.interiorPayload = payload;
        this._interiorFilledAtS = null;
        if (leaking) this.armLeak(nowS, poreShare);
        return;
      }
      const dt = nowS - last;
      if (!(dt >= 60)) {
        // Just filled: nothing to integrate yet, but a leak still has its wake.
        if (leaking && this.leakWakeAtS === 0) this.armLeak(nowS, poreShare);
        return;
      }
      this._faceExchanging = true;
      try {
        // ⭐⭐ The wall's one exchange (D11): it returns the new payload.
        if (walled) payload = self.exchangeWith({ material, litres, payload }, dt);
        // ⭐⭐ The leak (D9): `min(held, the leak integrated over dt)`.
        let left = litres;
        let seepL = 0;
        let plainL = 0;
        let filmTakenL = 0;
        if (leaking) {
          const lost = this.integrateLeak(litres, dt / 3600, poreShare);
          plainL = Math.min(left, lost.plain);
          const poresL = Math.min(left - plainL, lost.pores);
          if (poresL > 0 && below) {
            seepL = poresL;
          } else if (poresL > 0) {
            // ⭐ With nothing under it the weep wets the vessel's own outside
            // first — the film and its evaporation ARE the weeping jar
            // (faces.md) — and what the film cannot hold drips (D10).
            let filmL = poresL;
            if (MixinApi.isWet(self)) {
              const cap = self.waterCapacityKg();
              const density = material.getDensity().rawValue();
              const freeKg = (1 - self.getWetness()) * cap;
              filmL = cap > 0 && density > 0 ? Math.min(poresL, (Math.max(0, freeKg) / density) * 1000) : 0;
              if (filmL > 0) self.wet(((filmL / 1000) * density) / cap);
            }
            filmTakenL = filmL;
            seepL = poresL - filmL;
          }
        }
        payload.faceCheckedS = nowS;
        this.interiorPayload = payload;
        // The fill stamp is spent: from here the payload's own clock runs.
        this._interiorFilledAtS = null;
        if (left !== litres) this.interiorAmount = Quantity.of(left, BULK_VOLUME_UNIT);
        // ⚠ (#146) The film is a draw like any other — through `debitBulk`,
        // so a fractionating vessel's run counts it. Taken off the slot
        // directly, a weeping setting pan's skim pour came up short by the
        // wept litres, the run never reached its residue, and cream never
        // formed.
        if (filmTakenL > 1e-12) {
          this.debitBulk('interior', Math.min(filmTakenL, this._interiorAmount.rawValue()));
        }
        // ⭐ Through, to what is under it — the one drip (D10), a TRANSFER
        // per slot (it debits this slot itself). Through the pores what is
        // dissolved comes through, what is suspended stays, and the liquid
        // arrives as the wall's `filteredTo`; through a crack, a hole or a
        // sprung stave it runs out as it is. Last, once this slot's own reads
        // are committed, so the move sees the vessel as it now is.
        if (seepL > 1e-12) {
          BulkableApi.drip({
            from: this.getBulk('interior'),
            litres: seepL,
            via: { through: 'pores', arrivesAs },
          });
        }
        if (plainL > 1e-12) {
          BulkableApi.drip({ from: this.getBulk('interior'), litres: Math.min(plainL, this._interiorAmount.rawValue()) });
        }
        // A run-out leaves a float's crumb in the slot, never a drop to arm for.
        const crumb = this._interiorAmount.rawValue();
        if (crumb > 0 && crumb < 1e-9) this.debitBulk('interior', crumb);
        if (leaking) this.armLeak(nowS, poreShare);
      } finally {
        this._faceExchanging = false;
      }
    }

    public setBulkPayload(
      affordance: BulkAffordance,
      payload: BulkPayload | null,
    ): void {
      const copy = payload === null ? null : structuredClone(payload);
      if (affordance === 'interior') {
        this.interiorPayload = copy;
      } else {
        this.surfacePayload = copy;
      }
    }

    /**
     * The restore door for the interior payload (the applier's
     * `set<Field>`): a payload that names the recipe that made it is live
     * only when that recipe's dictionary is — the returned load is awaited
     * by the applier. Runtime writes go through `setBulkPayload`, inside an
     * act that already held the recipe.
     */
    public setInteriorPayload(payload: BulkPayload | null): Promise<void> | undefined {
      this.interiorPayload = payload;
      return restorePayload(payload);
    }

    /** The restore door for the surface payload — see {@link setInteriorPayload}. */
    public setSurfacePayload(payload: BulkPayload | null): Promise<void> | undefined {
      this.surfacePayload = payload;
      return restorePayload(payload);
    }

    /**
     * The base is the whole slot's payload: ordinary matter is
     * homogeneous, so what you draw is what is in there. Overridden by
     * `FractionatingMixin`.
     */
    public getBulkPayloadForDraw(
      affordance: BulkAffordance,
      _litres: number,
    ): BulkPayload | null {
      return this.getBulkPayload(affordance);
    }

    public getBulkAmount(affordance: BulkAffordance): Quantity<'L'> {
      if (affordance === 'interior') this.reconcileFaceExchange();
      return affordance === 'interior'
        ? this._interiorAmount
        : this._surfaceAmount;
    }

    public setBulkAmount(
      affordance: BulkAffordance,
      amount: Quantity<'L'>,
    ): void {
      if (affordance === 'interior') {
        const before = this._interiorAmount.rawValue();
        this.interiorAmount = amount;
        // ⭐ The faces start working when the liquid ARRIVES, not when somebody
        // first looks: a filter poured and left unread for three hours had
        // passed nothing, because that first read only opened the clock
        // (drive C, runs 38–40).
        if (!(before > 0) && amount.rawValue() > 0) this._interiorFilledAtS = bulkNowSeconds();
        SubscriptionApi.fireFieldChange(
          this,
          'bulkAmount',
          before,
          amount.rawValue(),
        );
      } else {
        this.surfaceAmount = amount;
      }
    }

    public getBulkCapacity(affordance: BulkAffordance): Quantity<'L'> | null {
      return affordance === 'interior'
        ? this._interiorCapacity
        : this._surfaceCapacity;
    }

    // ---- slot-policy seams (overridable by capability mixins) ----
    public getBulkAvailable(affordance: BulkAffordance): number {
      return this.getBulkAmount(affordance).rawValue();
    }

    public holdsFood(): boolean {
      if (!this.hasInteriorBulk() || this.isBulkEmpty('interior')) return false;
      return MaterialApi.blendEdibility(
        this.getBulkPayload('interior'),
        this.getBulkMaterial('interior'),
      );
    }

    public holdsMoreThanPour(viewer: Stuff): boolean {
      const self = this as unknown as Stuff;
      return MixinApi.isContainer(self) && PerceptionApi.perceived(viewer, self.getContents()).length > 0;
    }

    public isBulkEmpty(affordance: BulkAffordance): boolean {
      if (this.getBulkMaterialPath(affordance) === null) return true;
      return this.getBulkAmount(affordance).rawValue() <= 0;
    }

    public debitBulk(affordance: BulkAffordance, litres: number): void {
      const next = this.getBulkAmount(affordance).subtract(
        Quantity.of(litres, BULK_VOLUME_UNIT),
      );
      const remaining = Math.max(0, next.rawValue());
      this.setBulkAmount(affordance, Quantity.of(remaining, BULK_VOLUME_UNIT));
      if (remaining <= 0) this.setBulkMaterial(affordance, null);
    }
  };
}

/**
 * `MarkupAugmenter` for the bulk-contents description pass. Appends a
 * sentence per non-empty bulk slot: an interior slot reads "It holds
 * <contents>." and a surface slot reads "A puddle of <contents> pools
 * here." A holder with empty (or no) slots is unchanged. Module-level
 * (not an inline arrow) so it's identifiable by name in stack traces,
 * mirroring `DetailedMixin`'s `wrapDetailKeysAugmenter`.
 *
 * The phrase comes from `getContentsDescriptionFor(viewer)`, so it is
 * **per-viewer**: coffee reads as coffee to everybody, and an
 * unidentified draught reads as what it looks like until you have
 * learned it. The `viewer` parameter was always on the augmenter
 * contract; identification is the first thing that needed it.
 */
/**
 * How full a gas vessel reads, in five words and no numbers. ⭐ The bell
 * of a gasometer rides on what is in it, which is why a Victorian
 * gasworks could be read from the street.
 */
function gasLevelWord(pressure: number): string {
  if (pressure >= 0.95) return 'full to the seal';
  if (pressure >= 0.7) return 'riding high';
  if (pressure >= 0.4) return 'about half down';
  if (pressure >= 0.1) return 'low';
  return 'sitting on its seal';
}

/**
 * How full a liquid vessel reads, in words and no numbers
 * (client-surface D10) — what you see holding a bottle up to the light.
 */
function liquidLevelWord(fraction: number): string {
  if (fraction >= 0.95) return 'full';
  if (fraction >= 0.7) return 'nearly full';
  if (fraction >= 0.35) return 'about half';
  if (fraction >= 0.1) return 'a finger';
  return 'dregs';
}

/**
 * ⭐⭐ The BATCH's verdict — band word, why, and its maker as `viewer`
 * knows them — read off the interior payload (matter-model-overlaps D2),
 * on any holder: a fine gin in a plain bottle is still the distiller's
 * fine gin, whether or not the bottle was made by anybody. Says nothing of
 * the holder (a crafted vessel's own making is its own line,
 * `Crafted.renderVerdict`). Quiet when nothing graded is in it — water
 * nobody made has nothing to be judged on.
 */
function batchVerdictAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (!MixinApi.isBulkable(host) || !host.hasInteriorBulk()) return text;
  const slot = host.getBulk('interior');
  if (slot.isEmpty()) return text;
  const payload = slot.getPayload();
  const band = payload?.grade;
  if (band === undefined || !Grade.isBand(band)) return text;
  const verdict = new Verdict(Grade.of(band), payload?.maker ?? '').render(viewer, 'What is in it');
  return text && text.length > 0 ? `${text}\n\n${verdict}` : verdict;
}

/** What a burnt dish says of itself: a burnt piece's own words (`ThermalDose`), of what is in the bowl. */
const BURNT_CONTENTS = 'What is in it is burnt through, black and bitter.';

/**
 * ⭐ The food in it, as it stands: burnt, too hot to hurry, or gone cold. The
 * batch's again and nobody's vessel, and each is the food's own answer (its
 * record's, and the tongue's); a well or a tank holds no food and says nothing.
 */
function foodStateAugmenter(text: string, host: Stuff, _viewer: Stuff, opts?: AugmentOpts): string {
  if (opts?.filter && !opts.filter.includes('vision')) return text;
  if (!MixinApi.isBulkable(host) || !host.holdsFood()) return text;
  const lines: string[] = [];
  if (new BlendLabel(host.getBulkPayload('interior'), host.getBulkMaterial('interior')).isBurnt()) lines.push(BURNT_CONTENTS);
  const heat = StuffApi.findByTemplatePath<TasteModality>(TemplatePaths.tasteModality)?.heatLine(host);
  if (heat) lines.push(heat);
  if (lines.length === 0) return text;
  return text && text.length > 0 ? `${text}\n\n${lines.join(' ')}` : lines.join(' ');
}

function bulkContentsAugmenter(
  text: string,
  host: Stuff,
  viewer: Stuff,
): string {
  if (!MixinApi.isBulkable(host)) return text;
  const lines: string[] = [];
  for (const [affordance, present] of [
    ['interior', host.hasInteriorBulk()],
    ['surface', host.hasSurfaceBulk()],
  ] as [BulkAffordance, boolean][]) {
    if (!present) continue;
    const contents = host.getContentsDescriptionFor(viewer, affordance);
    if (!contents) {
      // ⭐ An empty vessel of a known kind SAYS it is empty. Without
      // this a drained can of cola still read "a can of cola … the lid
      // unbroken" off its authored row, which is a lie the moment
      // somebody drinks it. Only the interior slot, and only when the
      // row declared what kind of vessel it is.
      // ⚠ The kind is no longer Bulkable's — a puddle has volume and no
      // par key — so the substrate asks whether this host has one.
      const kind = MixinApi.isVesselKind(host) ? host.getCategory() : '';
      if (affordance === 'interior' && kind && !host.holdsMoreThanPour(viewer)) {
        // The category is a slug (`cheese-vat`); the sentence wants words
        // (found by the dairy's browser walk: "The cheese-vat is empty").
        lines.push(`The ${kind.replace(/-/g, ' ')} is empty.`);
      }
      continue;
    }
    // ⭐⭐ A GAS is read as a LEVEL, never a figure. A bell that rides
    // high and a bell on its seal are the two things a person can
    // actually see from across a yard, and the pressure is the derived
    // read behind them — so two viewers always agree and no digit
    // reaches anybody at any competence.
    const pressure = host.getGasPressureAtm(affordance);
    if (pressure !== null) {
      lines.push(`It holds ${contents}, ${gasLevelWord(pressure)}.`);
      continue;
    }
    if (affordance === 'surface') {
      lines.push(`A puddle of ${contents} pools here.`);
      continue;
    }
    // ⭐ A VESSEL says how full it is and whether it is stopped — gated on
    // the vessel kind, because Sealable composes on doors and windows too
    // and a door has no level (client-surface D10).
    const words: string[] = [];
    if (MixinApi.isVesselKind(host)) {
      const cap = host.getBulkCapacity('interior')?.rawValue() ?? 0;
      if (cap > 0) {
        words.push(liquidLevelWord(host.getBulkAmount('interior').rawValue() / cap));
      }
      if (MixinApi.isSealable(host)) words.push(host.isOpen() ? 'open' : 'sealed');
    }
    lines.push(
      words.length > 0 ? `It holds ${contents}, ${words.join(', ')}.` : `It holds ${contents}.`,
    );
  }
  if (lines.length === 0) return text;
  return `${text}\n\n${lines.join(' ')}`;
}

/** In-session game-seconds, or `null` when no world clock runs. */
function bulkNowSeconds(): number | null {
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) return null;
  return WorldClockApi.getNow().rawValue();
}

/** One numeric dial read, falling back to the literal when unseeded. */
function bulkDial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw == null || raw === '') return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * What a restored payload stands on: every material it names — its
 * makeup, what it was made from (load-on-use W8, the restore door).
 * `undefined` when nothing is cold, so the runtime case dangles no
 * promise; the load never rejects. (The recipe that made it is
 * CraftingApi's dictionary, stood at boot.)
 */
function restorePayload(payload: BulkPayload | null): Promise<void> | undefined {
  return payload ? MaterialApi.materials().ensureCitedIn(payload) : undefined;
}
