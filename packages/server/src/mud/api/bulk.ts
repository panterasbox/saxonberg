/**
 * BulkableApi — the single `transfer` primitive over the bulk
 * substrate ({@link BulkableMixin}). Sibling of {@link StackableApi}:
 * stack moves discrete fungible units, bulk moves continuous measured
 * matter. Every bulk verb (`fill` / `pour` / `spill` / `drink` /
 * `sip`) is a thin direction over `transfer`.
 *
 * `transfer` is the verb-facing dispatch surface — the bulk analog of
 * `StackableApi.applyQuantity` (not of `split` / `merge`): it owns the
 * clamp, the material-compatibility check, the closure / drain-through
 * cascade, and the structured-notes envelope, and every bulk verb is a
 * thin direction over it. Like `applyQuantity`, it is ungated so the
 * controllers can call it directly; the raw slot writes it composes
 * (`BulkSlot.setAmount` / `setMaterial`) are the low-level primitives,
 * mirroring `Stackable.setQuantity`. Programmatic-contract violations
 * throw; user-input failures (clamp, material mismatch, empty source)
 * ride the notes, reusing stack's canonical `@saxonberg/types` note
 * kinds (no new kinds).
 *
 * Thin, security-gated forwarding shell: the logic lives in the
 * hot-reloadable {@link BulkableLogic} singleton at `/platform/idea/api/bulk`,
 * reached synchronously via `StuffApi.singletonSync`.
 * `dest /platform/idea/api/bulk` reloads it.
 *
 * Operational reference: `docs/subsystems/bulk.md`.
 */

import type { ApiNeed } from './security';
import type {
  EmptyResultNote,
  QuantityClampedNote,
  QuantityClampedRejectedNote,
  TargetDeclinedNote,
} from '@saxonberg/types';
import type { Stuff } from '../lib/stuff/Stuff';
import type {
  BulkSlot,
  BulkAffordance,
  BulkPayload,
  ClosureLevel,
} from '../lib/bulk/Bulkable';
import type Material from '../lib/material/Material';
import type { MqlQuantity, MqlMatchVia } from './mql';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { BulkableLogic } from '../platform/idea/api/BulkableLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import PumpMechanismCatalogue from '../platform/idea/catalogue/PumpMechanismCatalogue';
import MaturationProfileCatalogue from '../platform/idea/catalogue/MaturationProfileCatalogue';
import FractionScheduleCatalogue from '../platform/idea/catalogue/FractionScheduleCatalogue';

/**
 * The note kinds `transfer` ever emits — reused from stack's set.
 * Controllers forward `result.notes` straight into `ctx.note(...)`.
 */
export type BulkNote =
  | EmptyResultNote
  | QuantityClampedNote
  | QuantityClampedRejectedNote
  | TargetDeclinedNote;

/**
 * How much matter to move.
 *
 *   - `{ kind: 'all' }` — the whole of the source slot (`drink`,
 *     `spill`). No clamp note; you get what's there.
 *   - `{ kind: 'measure'; litres; mode }` — a specific volume in the
 *     canonical unit (`fill`-to-capacity, `sip`, `pour 2 cups`). When
 *     it overflows the source or destination, `mode` decides:
 *     `'strict'` rejects entirely (`quantity-clamped-rejected`),
 *     `'lenient'` moves what fits (`quantity-clamped`).
 */
export type TransferAmount =
  | { kind: 'all' }
  | { kind: 'measure'; litres: number; mode: 'strict' | 'lenient' };

/**
 * ⭐ HOW the matter moves, when it is not simply poured.
 *
 *   - `{ through: 'pores' }` — through a porous wall (a ceramic water
 *     filter): what is DISSOLVED passes (toxins, aromas, solids, salt), what
 *     is SUSPENDED stays behind (the microbial load, pathogens, blood), and
 *     the liquid may arrive as a different material (`arrivesAs` — the
 *     wall's `Material.filteredTo`: fouled river water comes through as
 *     water). Everything else is the ordinary pour.
 *   - `{ through: 'set' }` — out of a setting solid (a mould's drainings:
 *     whey off the curd in a hoop, molasses out of a sugar cone) — the
 *     inverse of `'pores'`: what a filter holds back, a set lets through.
 *     The SUSPENDED passes (the microbial load and pathogens, at the pool's
 *     concentration — a population lives in the liquid phase too, which is
 *     why a crock of whey is a living starter), the DISSOLVED passes
 *     (toxins, aromas, hardness), and so does whose it is and who made it.
 *     The pool's IDENTITY does not (its recipe, makeup, appearance, age,
 *     grade and treatment are the solid's), nor its water state or its
 *     dissolved-solids strength — the set is what took those out — so the
 *     drainings arrive as `arrivesAs`, whole, at that material's own.
 */
export type TransferVia = {
  through: 'pores' | 'set';
  arrivesAs?: Material | null;
  /**
   * The batch grade what arrives carries as its own (`payload.grade`). A
   * set's drainings fall a band under their pool (`Mould`); a top-up still
   * takes the lower of this and what the receiver held.
   */
  grade?: BulkPayload['grade'];
};

/**
 * ⭐⭐ What drips (matter-model-overlaps D10) — ONE value, two shapes:
 *
 *   - `{ from, litres, via? }` — liquid leaving a vessel's slot (a weep, a
 *     filter's flow, a mould's drainings, a spent pan's liquor);
 *   - `{ off, material, litres, payload }` — liquid a SOLID gives up (lye out
 *     of a watered heap of ash, molasses out of a clayed loaf, a burst run's
 *     water) — there is no slot behind it.
 *
 * No caller says where it goes: `drip` asks the source (`dripSlots`).
 */
export type DripMatter =
  | { from: BulkSlot; litres: number; via?: TransferVia; off?: never }
  | { off: Stuff; material: Material; litres: number; payload: BulkPayload | null; from?: never };

/** What came of a drip. */
export interface DripResult {
  /** Litres that left the source — caught, wetted into, or soaked away. */
  drained: number;
  /** Litres caught in a slot (a vessel, or the floor's puddle). */
  caught: number;
  /** The non-vessel the source was in, wetted on the way down, or `null`. */
  wetted: Stuff | null;
  /** Litres that soaked into the ground: the floor held another liquid. */
  soaked: number;
  /**
   * Litres that ran away with nothing under the source at all — no vessel
   * and no floor up its chain (a band of water, the void): lost into it.
   */
  lost: number;
  /** What each transfer filed. */
  notes: BulkNote[];
}

/**
 * Outcome of a `transfer`. `status`:
 *   - `'declined'` — nothing moved (empty source, material mismatch,
 *     strict shortfall).
 *   - `'partial'` — some but not all of a measure moved (lenient clamp).
 *   - `'drained'` — an `open` destination didn't retain the liquid; it
 *     drained through to the floor's surface puddle.
 * Absent on a clean full transfer.
 */
/**
 * How a transfer ended. ⭐ `'escaped'` is the fire build's: a GAS poured
 * into something that will not hold it is gone into the air of the room
 * — not retained, not a floor puddle, and not silently lost.
 */
/**
 * `melted` / `burned` (ceramics S13): the receiver could not survive the
 * pour — its melting or ignition point is below the pour's temperature —
 * so the pour went to the floor and the receiver is gone.
 */
export type TransferStatus = 'partial' | 'declined' | 'drained' | 'escaped' | 'melted' | 'burned';

export interface TransferResult {
  /** Litres actually moved into the final destination. */
  applied: number;
  status?: TransferStatus;
  notes: BulkNote[];
}

const LOGIC_PATH = '/platform/idea/api/bulk';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/BulkableLogic', import.meta.url)
);

/** Resolve the HMR-able BulkableLogic singleton (sync). */
function logic(): BulkableLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'BulkableLogic'
      ) as typeof BulkableLogic | null) ?? BulkableLogic)()
  );
}

export class BulkableApi {
  /**
   * ⭐ What this Api's reads stand on — every maturation profile and fraction
   * schedule (a vessel's charge is matched to one by a sync tag read), stood
   * by the boot routine, so no vessel readies them.
   */
  static readonly needs: readonly ApiNeed[] = [
    () => BulkableApi.maturationProfiles().ensureAll(),
    () => BulkableApi.fractionSchedules().ensureAll(),
  ];

  /**
   * ⭐ The pump mechanisms — how a displacement machine moves its fluid
   * (`suction` pulls and so meets the atmosphere's wall; `force` pushes),
   * any pack's `content/pump-mechanisms/`, served by
   * {@link PumpMechanismCatalogue}. A pump's `mechanism` setter loads its
   * own; the pumping reads it resident.
   */
  public static pumpMechanisms(): PumpMechanismCatalogue {
    return StuffApi.singletonSync(
      '/platform/idea/catalogue/PumpMechanismCatalogue',
      () => new PumpMechanismCatalogue(),
    );
  }

  /**
   * ⭐ The maturation profiles — how a must ripens, a wheel cures, a bed
   * malts — any pack's `content/maturation-profiles/`, served by
   * {@link MaturationProfileCatalogue}. A `MaturingMixin` host loads the
   * kind in `onCreate` and holds its profile's PATH.
   */
  public static maturationProfiles(): MaturationProfileCatalogue {
    return StuffApi.singletonSync('/platform/idea/catalogue/MaturationProfileCatalogue', () => new MaturationProfileCatalogue());
  }

  /**
   * ⭐ The fraction schedules — how a still's run or a column divides —
   * any pack's `content/fraction-schedules/`, served by
   * {@link FractionScheduleCatalogue}. A `FractionatingMixin` host loads
   * the kind in `onCreate` and holds its schedule's PATH.
   */
  public static fractionSchedules(): FractionScheduleCatalogue {
    return StuffApi.singletonSync('/platform/idea/catalogue/FractionScheduleCatalogue', () => new FractionScheduleCatalogue());
  }

  /**
   * Resolve a holder's bulk slot handle for a verb. Pass the bound
   * argument's `via` (`model.field.via`) — HOW it was named: its
   * `bulk.affordance` (set by the `:b` transform or material-keyword
   * resolution) picks the slot; absent, the holder's single present slot
   * is used. Returns `null` when the
   * holder isn't Bulkable or the slot can't be resolved (ambiguous /
   * missing) — the controller renders the player-facing decline.
   *
   * ⭐ A shore (a place beside a named water, maritime revision 3) is no
   * vessel but answers too: it reads the same `via` for the feature the
   * player named, and gives that water (or its one water) as a source
   * slot that never runs dry and, when it cannot give, says why in
   * `whyEmpty()`. Bulk never learns what a feature is — it hands the
   * `via` on.
   */
  static slotFor(holder: Stuff, via?: MqlMatchVia): BulkSlot | null {
    return logic().slotFor(holder, via);
  }

  /**
   * Sign-only comparison of two closure levels by rank — same shape
   * as `Array.prototype.sort`'s comparator. Negative when `a` is the
   * looser closure.
   */
  static compareClosure(a: ClosureLevel, b: ClosureLevel): number {
    return logic().compareClosure(a, b);
  }

  /**
   * The closure level a contained `material` requires to be retained.
   * v1: every bulk material is liquid → `'liquidTight'`. The gas /
   * granular branches are the documented extension point.
   */
  static requiredClosureFor(material: Material | null): ClosureLevel {
    return logic().requiredClosureFor(material);
  }

  /**
   * ⭐⭐ **Fold the per-litre payload domains of two bodies of matter** —
   * `from` at `fromL` litres joining `to` at `toL` litres. Returns a new
   * payload based on `to` with the dissolved toxin dose and the dissolved
   * aromatics blended by volume; every other field is `to`'s, untouched.
   *
   * ⭐ **One fold, three call sites**, which is the point of it existing:
   *
   *   - a **pour** (`transfer` step 5) — the shipped behaviour;
   *   - a **recipe's bulk output** (`CraftingLogic.applyBulkOutput`) —
   *     which carried NO input payload before this, so a vatting recipe
   *     **laundered the dose**: two badly-cut bottles blended came out
   *     clean. That is the defect that made this a shared seam rather
   *     than a second copy of the arithmetic;
   *   - a **grind** (`MillController.fill`), which dropped the source
   *     sack's payload on the floor, so smoke in a peated malt vanished
   *     at the millstones.
   *
   * ⚠ It folds **only** what is a pure function of two payloads and two
   * volumes. Freshness, water activity, pathogens and blood blend on a
   * pour too, but each needs slot or host context (a vessel's surface
   * load, a holder's temperature) and stays in `transfer`.
   */
  static blendPayloads(
    from: BulkPayload | null,
    fromL: number,
    to: BulkPayload | null,
    toL: number,
  ): BulkPayload {
    return logic().blendPayloads(from, fromL, to, toL);
  }

  /**
   * Hand consumed matter to an actor's `ingest` seam (a `Creature`
   * method; v1 no-op). Used by `drink` / `sip`. Duck-typed so a
   * non-Creature giver can't crash the verb; `null` material is a
   * no-op. The bridge lives in the Api layer so both verbs route
   * through one place. `hostKg` is the mass of what it was drawn from,
   * read BEFORE the draw (`BulkSlot.getMassKg`) — what a blend's makeup
   * is read against.
   */
  static ingest(
    actor: Stuff,
    material: Material | null,
    litres: number,
    payload: BulkPayload | null = null,
    hostKg?: number,
  ): void {
    logic().ingest(actor, material, litres, payload, hostKg);
  }

  /**
   * Solid analog of {@link ingest} — the `eat` bridge. Routes the
   * consumed solid through the same `Creature.ingest` seam with the
   * `'solid'` phase so it fills the digestion buffer's solid
   * sub-volume. Returns the litres the body actually accepted (the
   * digestion-buffer cap may refuse the excess of an over-full
   * stomach), so `eat` can hold to the partial-transfer contract; a
   * non-Creature giver or `null` material accepts nothing.
   */
  static ingestSolid(
    actor: Stuff,
    material: Material | null,
    litres: number,
    payload: BulkPayload | null = null,
    hostKg?: number,
  ): number {
    return logic().ingestSolid(actor, material, litres, payload, hostKg);
  }

  /**
   * Translate an MQL quantity hint into a {@link TransferAmount}. A
   * `'measure'` converts to canonical litres (via the unit
   * converters); a missing hint or `'all'` yields the verb's
   * `fallback` (`drink`/`spill` pass `{ kind: 'all' }`, `fill` passes
   * its capacity target). A `'count'` is meaningless for bulk and
   * falls back too.
   */
  /**
   * **A `--amount` option → a transfer amount.** `100ml`, `2cups`,
   * `0.5L` — anything `Quantity.parse` accepts, converted to litres at
   * this boundary.
   *
   * An option rather than an inline measure because the command
   * shape-matcher only extracts a leading quantity for GREEDY PLURAL
   * args (`drop 5 coin` works; `pour 2 cups urn into mug` never has).
   * Teaching it the singular case means guessing whether leading tokens
   * are an amount or part of the noun, in the one component every verb
   * depends on. An option is unambiguous by construction and already
   * parses on any arg shape.
   *
   * Unparseable input returns `fallback` rather than throwing; the
   * caller reports the miss, because silently taking everything when a
   * player asked for a sip is the worse surprise.
   *
   * `exact` is the `--exact` flag: **all of it or none.** The substrate
   * has always had the strict/lenient split (`TransferAmount.mode`) and
   * nothing player-facing could reach it — lenient moves what fits,
   * strict refuses a short pour outright.
   */
  static amountFromOption(
    raw: string | undefined,
    fallback: TransferAmount,
    exact = false,
  ): TransferAmount {
    return logic().amountFromOption(raw, fallback, exact);
  }

  static amountFromQuantity(
    quantity: MqlQuantity | undefined,
    fallback: TransferAmount,
  ): TransferAmount {
    return logic().amountFromQuantity(quantity, fallback);
  }

  /**
   * Move matter from one bulk slot to another (or to a discard sink,
   * `to === null`, for `drink`).
   *
   * Pipeline:
   *   1. Empty / unresolved source → `empty-result`, declined.
   *   2. Material compatibility on `to` — a non-empty destination must
   *      hold the same material → `target-declined { material-mismatch }`.
   *   3. Closure on an `interior` `to` — if its closure can't retain
   *      the matter, drain through to the floor's surface puddle (one
   *      level of redirection, not recursive).
   *   4. Clamp `applied = min(requested, from.available(),
   *      to.remaining())`; strict shortfall rejects, lenient clamps.
   *   5. Apply: debit the source (skipped for an unbounded source),
   *      credit the destination (adopting the material when it was
   *      empty); a `null` sink just discards. A fresh fill (empty
   *      destination) also carries the batch's identity: a Graded
   *      source stamps the destination's grade band, and a Crafted
   *      source stamps the maker's mark too (the fermentation grade
   *      seam — a bottle filled from a `fine` batch is `fine`, and
   *      attributable).
   *
   * `via` — see {@link TransferVia}: a filter's seep is a transfer through
   * pores and a mould's drainings a transfer through the set, never a
   * second hand-rolled move.
   */
  static transfer(
    from: BulkSlot,
    to: BulkSlot | null,
    amount: TransferAmount,
    via?: TransferVia,
  ): TransferResult {
    return logic().transfer(from, to, amount, via);
  }

  /**
   * ⭐⭐ **The one drip** (matter-model-overlaps D10): liquid leaving
   * something runs to what is under it. The SOURCE says where
   * (`Containable.dripSlots` — the vessel it is in, then the one it stands
   * on, then the floor); this fills each in order by {@link transfer},
   * skips a vessel already holding a different liquid, and puts the rest
   * on the floor. Inside something that is not a vessel (a jug in a pack)
   * that thing is wetted first, up to what it can hold, and the rest runs
   * on to the floor. A floor already holding a different liquid takes
   * none: the rest soaks into the ground, said on the result. With
   * nowhere at all it throws `DetachedError`.
   */
  static drip(matter: DripMatter): DripResult {
    return logic().drip(matter);
  }

  /**
   * A one-line room-view summary of any puddle pooling on `location`'s
   * floor — e.g. "A puddle of clear water pools on the floor." Returns
   * `null` when the location has no floor or the floor's surface slot
   * is empty. Consumed by `LookController` so a spill surfaces in the
   * bare `look` (the floor's own `look floor` description carries the
   * puddle too, via the Bulkable markup augmenter).
   */
  static floorPuddleSummary(location: Stuff): string | null {
    return logic().floorPuddleSummary(location);
  }

  /**
   * Find the surface-bulk slot of the floor in `near`'s location — the
   * drain target for the `spill` verb and the open-vessel drain-through
   * cascade. Returns `null` when the location has no floor (the
   * defensive no-floor case).
   */
  static floorSurfaceNear(near: Stuff): BulkSlot | null {
    return logic().floorSurfaceNear(near);
  }
}

SecurityApi.decorateApiClass(BulkableApi);
