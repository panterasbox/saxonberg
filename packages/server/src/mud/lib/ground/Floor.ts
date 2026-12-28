/**
 * FloorMixin — *this Thing is the ground you stand on.*
 *
 * The ground build's whole capability, on one host. Before it, `Floor` was
 * a bare composition (`Bulkable + Postured + Slotted + Adornment +
 * Detailed + Visible + Thing`) with **zero defaults**: no slot, no
 * material, and no answer to *what am I standing on*. Six rows existed,
 * five of them repeating the same slot block by hand, none of them
 * authoring a material — so `ElectricityLogic.floorConducts`, which reads
 * `floor.getMaterial()`, had been dead since the day it shipped.
 *
 * What composing this adds:
 *
 * - **`ground` and `floor` as keywords, by construction.** ⚠⚠ This is the
 *   one that mends the defect that opened the cycle, and it has to be here
 *   rather than on a row. The MQL scope walk pools a thing's own
 *   `perceivedKeywordsFor` → `getKeywords()`, and `DetailedMixin.getKeywords`
 *   folds in a detail by its id `[id]` and **nothing from its authored `keywords:`**.
 *   So `default-floor`'s detail listing `ground` was dead text, and
 *   attaching that row to every room in the game would still have left
 *   bare `sit` broken. The union is on the class, where a row cannot
 *   forget it — belt and braces with `lint:ground` clause (d), which also
 *   makes every row say it out loud.
 * - **One canonical posture slot** when a row authors none, so `sit`,
 *   `lie` and `kneel` work on any floor rather than the five that happened
 *   to repeat the block. An author who wants *stand only* still authors
 *   `staticSlots` and is obeyed.
 * - **The material ladder** (`resolveUnderfoot`), five rungs, authored
 *   first, resolved once at attach and stamped — because every reader of a
 *   floor's material is synchronous and rung 3 is not.
 * - **The derived kind** (`getGroundKind`), `f(materialClass, onGrade,
 *   worked, standingWater)` over `GROUND_KIND_FOLD`. ⭐ Never authored:
 *   two rooms paved in the same stone read the same without anybody having
 *   chosen anything, which is the `set-paving` half of AC 17.
 * - **One sentence on `look`** (the `Stand.ts` augmenter shape).
 *
 * ## Host placement
 *
 * `platform/thing/Floor` only, outermost over its stack. Nothing else
 * composes it today; a vehicle deck or a raft would compose it
 * deliberately, with `onGrade: false`. ⭐ The test the plan set: no guard
 * anywhere re-narrows who composes this. The three resolvers **select** a
 * floor among a room's fixtures — that is selection within a set, not a
 * host-set narrowing — and if `ensureFloor` ever needs
 * `if (!(room instanceof Location))` the mechanism is on the
 * wrong class.
 */

import { StuffApi } from '../../api/stuff';
import { ContainmentApi } from '../../api/containment';
import { PersistableApi } from '../../api/persistable';
import { AppApi } from '../../api/app';
import { BiomeApi } from '../../api/biome';
import { AddressApi } from '../../api/address';
import { MixinApi } from '../../api/mixin';
import { WeatherApi } from '../../api/weather';
import { WorldClockApi } from '../../api/worldclock';
import { Quantity } from '../quantity';
import { WEATHER_DEFAULTS } from '../weather/WeatherType';
import { AppSettingKeys } from '../config/AppSettings';
import { Mixins, type NestingConstructor, type FieldMeta } from '../mixin';
import { UNBOUNDED_CAPACITY, type SlotSpec } from '../slot/Slotted';
import { Postures } from '../slot/Postured';
import type { MarkupAugmenter } from '../../api/mml';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import type Material from '../material/Material';
import type { Tangible } from '../material/Tangible';
import type { Bulkable } from '../bulk/Bulkable';
import type { Adornment } from '../boundary/Adornment';
import type { Adornable } from '../boundary/Adornable';
import type { Slotted } from '../slot/Slotted';
import type { Visible } from '../description/Visible';
import type { Perceptible } from '../description/Perceptible';
import type { Postured } from '../slot/Postured';
import type { GroundSource } from './GroundSource';
import {
  GROUND_CLASS_PRECEDENCE,
  GROUND_KIND_FOLD,
  GROUND_KIND_PHRASES,
  GROUND_TAG_CLASSES,
  type GroundKind,
  type GroundMaterialClass,
} from './GroundKind';
import CartesianZone from '../../platform/idea/zone/CartesianZone';
import { SweepableMixin, type SweepPlan, type SweepRefusal, type SweepRequest } from '../cleanliness/Sweepable';

/** A floor's sweep with a broom, real ms; bare hands take three times as long. */
const FLOOR_SWEEP_MS = 8000;
/** What sweeping a floor costs, W. */
const FLOOR_SWEEP_W = 250;
import { DirtKinds } from '../cleanliness/DirtKind';
import { MaterialApi } from '../../api/material';
import { PerceptionApi } from '../../api/perception';

const FLOOR_MIXIN = 'FloorMixin';

/** How a floor is kept, in the words a householder uses (cleanliness D15). */
export type CleaningMethod =
  | 'strew and sweep'
  | 'scrub'
  | 'scrub or sand'
  | 'scrape';

/**
 * ⭐ EXHAUSTIVE over the ground kinds — `Record<GroundKind, …>`, so tsc
 * fails the day an eleventh kind lands unmapped (storage-and-ice's `ice`:
 * *snow is scraped, not swept*).
 */
const CLEANING_METHODS: Record<GroundKind, CleaningMethod> = {
  rock: 'scrub',
  'set-paving': 'scrub',
  slab: 'scrub',
  earth: 'strew and sweep',
  mire: 'strew and sweep',
  'beaten-floor': 'strew and sweep',
  loose: 'strew and sweep',
  boards: 'scrub or sand',
  plate: 'scrub',
  contrived: 'scrub',
  ice: 'scrape',
};

/** The debris kinds a floor gathers and a sweep takes up (D15, D17). */
const DEBRIS_KINDS: ReadonlySet<string> = new Set([DirtKinds.CRUMBS, DirtKinds.MANURE, DirtKinds.SOOT, DirtKinds.ASH, DirtKinds.FLOUR]);

/** The films a strewn absorbent drinks up, swept with it (D15). */
const ABSORBED_KINDS: ReadonlySet<string> = new Set([DirtKinds.BLOOD, DirtKinds.GREASE, DirtKinds.MILK]);

/** What a bare foot picks up wherever it lies, on a clean floor or not. */
const WASTE_KINDS: ReadonlySet<string> = new Set([DirtKinds.MANURE, DirtKinds.FECES, DirtKinds.URINE]);

/** How sharp each kind of ground is to walk on, were it hard; exhaustive over the kinds. */
const ROUGHNESS: Record<GroundKind, number> = {
  rock: 1,
  loose: 1,
  'set-paving': 0.4,
  slab: 0.4,
  earth: 0,
  mire: 0,
  'beaten-floor': 0,
  boards: 0,
  plate: 0,
  contrived: 0,
  ice: 0,
};

/** Hardness from which ground is as rough as its kind: brick and every stone are; sand and chalk are not. */
const ROUGH_AT_MPA = 40;

/** Kilograms in a heap per unit of load swept (D15). */
const SWEPT_KG_PER_LOAD = 2;

/** Manure a stalled head drops on the byre floor per day (D20). */
const MANURE_PER_HEAD_DAY = 0.15;

/**
 * ⭐ How deep the snow lies, as a body standing in it would say it. A TS
 * union, never a runtime list — the bands are thresholds on a derived
 * depth (`climate.snow.bandM.*`), not a vocabulary anything authors.
 */
export type SnowBand = 'none' | 'dusting' | 'ankle-deep' | 'knee-deep' | 'deep';

/** The overlay sentence per band — exhaustive, so a new band cannot go unsaid. */
const SNOW_PHRASES: Record<SnowBand, string> = {
  none: '',
  dusting: 'A dusting of snow lies over it.',
  'ankle-deep': 'Snow lies ankle-deep.',
  'knee-deep': 'Snow lies knee-deep; walking is work.',
  deep: 'Snow lies deep here, and whatever is under it is under it.',
};

/** Numeric AppSetting with a seeded literal (the kernel snows with no settings document). */
function snowDial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/** A depth in metres, banded. */
function snowBandOf(depthM: number): SnowBand {
  if (depthM >= snowDial(AppSettingKeys.climateSnowBandDeepM, 1.0)) return 'deep';
  if (depthM >= snowDial(AppSettingKeys.climateSnowBandKneeM, 0.5)) return 'knee-deep';
  if (depthM >= snowDial(AppSettingKeys.climateSnowBandAnkleM, 0.15)) return 'ankle-deep';
  if (depthM >= snowDial(AppSettingKeys.climateSnowBandDustingM, 0.02)) return 'dusting';
  return 'none';
}

/**
 * Which rung of the ladder answered. Reported by `getUnderfootRung()` and
 * by the census, so *how* a floor got its material is always readable.
 *
 * 1 the row's own `_materialPath` · 2 the Location's `floor.material` ·
 * 3 the ground beneath (a `GroundSource`) · 4 the room-kind default ·
 * 5 the plain default. `null` = never resolved.
 */
export type UnderfootRung = 1 | 2 | 3 | 4 | 5;

/** The two words every floor answers to, whatever its row says. */
export const FLOOR_KEYWORDS: readonly string[] = ['floor', 'ground'];

/**
 * The one canonical posture-bearing slot, used when a row authors no
 * `staticSlots`. Shape pinned by `lib/slot/__tests__/Floor.test.ts`, which
 * is the five rows' hand-repeated block.
 */
export const CANONICAL_GROUND_SLOT: SlotSpec = Object.freeze({
  name: 'ground:1',
  accepts: Mixins.Slottable,
  capacity: UNBOUNDED_CAPACITY,
  postures: [Postures.Sit, Postures.Lie, Postures.Kneel, Postures.Stand],
  userFacingDetail: 'floor',
});

/** Public shape added by FloorMixin. */
export interface Floor {
  /**
   * The authored tri-state. `null` means *derive it* — which is the
   * default, and the reason an author almost never touches this.
   */
  getOnGrade(): boolean | null;
  setOnGrade(value: boolean | null): void;
  /**
   * ⭐ Does the ground continue beneath this floor? Resolved: the authored
   * answer when there is one, else derived from the room.
   *
   * ⚠ This is **not** *is there a floor here* — that is the room's
   * question (`Location.ensureFloor` / `noDefaultFloor`), and conflating
   * the two is what would floor a mid-air room. `onGrade` is only ever
   * asked of a floor that already exists.
   */
  isOnGrade(): boolean;
  /** Has somebody dressed, laid or rammed this? */
  isWorked(): boolean;
  setWorked(value: boolean): void;
  /** What you are standing on, as one of the ten closed words. */
  getGroundKind(): GroundKind;
  /**
   * ⭐ Does this floor take soil — tracked mud, spilled blood, crumbs?
   * ONE predicate, no class check: `!supportIsSlotted()`. Mud is not
   * tracked onto a mere and blood does not pool on a sheet of ice.
   */
  takesSoil(): boolean;
  /**
   * What is laid over this floor, and is what you see and sit on instead of
   * it (*cushions*, rushes, a carpet), or `''` for a bare one.
   */
  getCovering(): string;
  setCovering(value: string): void;
  /** Dirt does not stay on this floor (the row's word). */
  isSoilShedding(): boolean;
  setShedsSoil(value: boolean): void;
  /**
   * ⭐ A mover arrives (cleanliness D15): this floor takes
   * `cleanliness.traffic.trackIn` of what is on the mover's feet — and the
   * feet lose it. A shop floor soils with what its customers bring in; a
   * dry paved town brings in little.
   */
  receiveTraffic(mover: Stuff): void;
  /**
   * A mover crosses this floor: wet ground (`mire`, wet earth, wet loose
   * stuff) puts mud on the feet. Standing water on paving wets and never
   * muds. Nothing at all off a floor that does not take soil.
   */
  soilFeetOf(mover: Stuff): void;
  /**
   * ⭐ How much this ground takes off what walks on it, `0..1`: sharp gravel
   * and living rock most, laid paving less, by how hard the stuff is. Earth,
   * boards and plate take nothing, and neither does ground under snow or ice.
   */
  roughness(): number;
  /** Is it ice, or under snow or a skin of ice — cold to a bare foot? */
  isIcyUnderfoot(): boolean;
  /**
   * What a BARE foot takes from here beside what every foot does
   * ({@link soilFeetOf}): a mire to the ankle, waste, and the dirt of a
   * floor that has gone filthy — up to a share of what lies here.
   */
  foulBareFeetOf(mover: Stuff): void;
  /**
   * ⭐ How this floor is kept clean, by what it IS (cleanliness D15) —
   * earth and loose stuff are strewn and swept, paving and slab scrubbed,
   * boards scrubbed or sanded, ice kept by nobody. Exhaustive over the
   * ground kinds, so a new kind cannot go unanswered.
   */
  cleaningMethod(): CleaningMethod;
  /** What is strewn on it — rushes, sawdust — or `null`. */
  getStrewn(): { materialPath: string; kg: number } | null;
  /**
   * Strew `kg` of an absorbent over it. Refused on a floor that takes no
   * soil. Returns whether it took.
   */
  strew(materialPath: string, kg: number): boolean;
  /**
   * ⭐ Strew a carried `item` over the floor (cleanliness D15) — the whole
   * act: it must be dry and loose and soak things up (`granular` +
   * `absorbent`); the floor must take it; the item is used up and the kept
   * room recorded. The verb only words the outcome.
   */
  strewWith(item: Stuff): Promise<{ ok: true; name: string } | { ok: false; reason: 'not-absorbent' | 'floor-refuses' }>;
  /** Take up what is strewn (the sweep does). */
  takeStrewn(): { materialPath: string; kg: number } | null;
  /**
   * ⭐ The byre's stalls (cleanliness D20) — the ONE calendar accrual in
   * the build, declared on the row (`stalls: { herdbook }`): the floor
   * fouls by the animal-day while the herd is kept here. Reconciled on
   * read, following the authored reference to the book.
   */
  reconcileStalls(): void;
  /** Debris on it AND open food in the room — the pests come (D17). */
  hasPests(): boolean;
  /**
   * ⭐ SWEEP it (cleanliness D15): take up what a broom takes — on a floor
   * kept by strewing and sweeping, everything on it and the old strewing;
   * on a scrubbed floor, the debris and whatever the strewing soaked up;
   * and the dust out of the air. Returns the kilograms taken up and the
   * kinds by load, for the heap; the floor is that much cleaner. `by` —
   * the sweeper (sanitation D17: what they take up that somebody else left
   * is a `tidy`).
   */
  sweepUp(by?: Stuff | null): { kg: number; kinds: Record<string, number> };
  /**
   * ⭐ The whole sweep (cleanliness D15): take it up, put the heap
   * (`getSweepsInto`) in the sweeper's hands, keep the room. `heap` is
   * `null` when there was nothing worth the name.
   */
  sweepInto(sweeper: Stuff): Promise<{ kg: number; kinds: Record<string, number>; heap: Stuff | null }>;
  /** The row a sweep heaps what it takes into (`sweepsInto`). */
  getSweepsInto(): string;
  /**
   * Standing water in the surface slot. Read for exactly one kind
   * (`mire`); public because the puddle summary and the conduction walk
   * both already ask the same question their own way.
   */
  hasStandingWater(): boolean;
  /** The material path the ladder stamped, or `null`. */
  getUnderfootMaterialPath(): string | null;
  /** Which rung answered, or `null` if the ladder has not run. */
  getUnderfootRung(): UnderfootRung | null;
  /**
   * Run the ladder and stamp the result. Async because rung 3 reads a
   * zone field; idempotent-by-overwrite, so a quarry whose floor changes
   * as it is dug calls it again.
   */
  resolveUnderfoot(): Promise<void>;
  /** The one derived sentence `look` appends, or `null` when it has none. */
  groundPhrase(): string | null;
  /**
   * ⭐ Metres of snow lying on this floor (the climate build). Derived on
   * read from the weather the place has had — `WeatherApi.snowCoverAt`,
   * the same function the river's snowpack reads — and memoised per
   * weather segment. `0` indoors, off grade, with weather inactive, or
   * while the place's site is still resolving (that answer is NOT
   * memoised, so the next read has the real one).
   */
  getSnowDepthM(): number;
  /** The depth, as a body standing in it would put it. */
  getSnowBand(): SnowBand;
  /** Whether the snow lying here is older than the walk-back bound. */
  isSnowPerennial(): boolean;
  /** The overlay sentence for the snow, or `null` when none lies. */
  snowPhrase(): string | null;
  /**
   * ⭐ What lies underfoot here that `viewer` can make out before it bites, a
   * sentence each: the loose cobble, the broken bottle. `leftOnly` — only what
   * lies in pieces, which is what a look round the place says.
   */
  underfootLines(viewer: Stuff, leftOnly?: boolean): string[];
  /**
   * ⭐ Standing water here with the air at or below freezing — the
   * puddle's FROZEN read (the climate build, D7). A read, not a state:
   * the floor is a fixture with no thermal mass of its own, so it is not
   * `Thermal`, and the water in its surface slot is frozen exactly when
   * the air over it says so.
   */
  isFrozenOver(): boolean;

  // ── support (storage-and-ice D12) ──
  /**
   * ⭐ Does this floor hold `loadKg` up? Base `true`: ordinary ground
   * bears anything. A water surface answers `false`; an ice sheet answers
   * by its thickness.
   */
  bears(loadKg: number): boolean;
  /**
   * Is standing on this floor a SLOT you hold (`ground:1`), rather than
   * the free posture? Base `false` — on ordinary ground, being in the room
   * is being on its ground. On water it is the whole question: whoever
   * the floor is not supporting is IN the water.
   */
  supportIsSlotted(): boolean;
  /** Is `occupant` held up by this floor (it holds the floor's ground slot)? */
  supports(occupant: Stuff): boolean;
  /** What this floor must bear to hold `occupant`: its body and all it carries, kg. */
  supportLoadKgOf(occupant: Stuff): number;
  /** Square metres of open water in this floor (0 on ordinary ground). */
  openWaterAreaM2(): number;
  /**
   * Drop `occupant` into the water this floor stops bearing (or that they
   * chose to go into, when `deliberate`). Base: nothing happens — ordinary
   * ground never gives way. Returns whether it did.
   */
  giveWay(occupant: Stuff, deliberate?: boolean): boolean;
  /** Give way under everyone the floor no longer bears. Base: nothing. */
  reconcileSupport(): void;
}

/**
 * ⭐ **What a floor IS, as a type** — the capability plus the stack it
 * requires. `Adornable.getFloor()` promises one of these, so the three
 * resolvers, `ensureFloor` and every test read `getKeywords()`,
 * `getAcceptedPostures()` and `getShort()` off it without re-casting what
 * the narrowing already established.
 */
export type FloorThing = Stuff &
  Floor &
  Adornment &
  Tangible &
  Bulkable &
  Slotted &
  Postured &
  Visible &
  Perceptible;

/**
 * What a `FloorMixin` host wants from the Location it is attached to.
 * Duck-typed rather than imported: `Location` gains these in W2, and the
 * floor has to work attached to anything Adornable (an `ExitableVessel`
 * deck, a future conveyance) without claiming they are Locations.
 */
interface FloorHost {
  getFloorSpec?(): { material?: string; onGrade?: boolean; worked?: boolean } | null;
  floorDefaults?(onGrade: boolean): { worked: boolean; materialPath: string };
  getZone?(): { lookupField<T>(field: string): Promise<T | null> } | null;
  getCoordinates?(): [number, number, number];
  getAddress?(): string | null;
}

/** Read a dial, falling back to a literal. The `WeatherLogic` shape. */
function dialStr(key: string, fallback: string): string {
  try {
    const raw = AppApi.setting(key);
    return raw == null || raw === '' ? fallback : raw;
  } catch {
    return fallback;
  }
}

/** Read a dial with no honest literal fallback. */
function dialStrOrNull(key: string): string | null {
  try {
    const raw = AppApi.setting(key);
    return raw == null || raw === '' ? null : raw;
  } catch {
    return null;
  }
}

/**
 * Classify a material's tags into one of the five recognised classes.
 * `null` when nothing matches — which folds to `contrived`.
 */
function classifyTags(tags: readonly string[]): GroundMaterialClass | null {
  const found = new Set<GroundMaterialClass>();
  for (const tag of tags) {
    const cls = GROUND_TAG_CLASSES[tag.toLowerCase()];
    if (cls) found.add(cls);
  }
  for (const cls of GROUND_CLASS_PRECEDENCE) {
    if (found.has(cls)) return cls;
  }
  return null;
}

/**
 * Append the floor's reading to its long description on `look`. Sync,
 * reads only the host's own fields plus its material; no memo, no
 * registry. The `standAugmenter` shape.
 */
function floorAugmenter(text: string, host: Stuff, _viewer: Stuff): string {
  if (!MixinApi.isActive(host, FLOOR_MIXIN)) return text;
  const floor = host as unknown as Floor;
  // ⭐ Snow knee-deep and over MASKS the ground: whatever it is made of,
  // nobody standing here can see it (the snow augmenter says what is).
  const band = floor.getSnowBand();
  if (band === 'knee-deep' || band === 'deep') return text;
  const line = floor.groundPhrase();
  if (!line) return text;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/**
 * The snow lying on the floor, appended after the ground sentence — an
 * OVERLAY, never a ground kind (the ten words stay closed: snow is on the
 * ground, not what the ground is).
 */
function snowAugmenter(text: string, host: Stuff, _viewer: Stuff): string {
  if (!MixinApi.isActive(host, FLOOR_MIXIN)) return text;
  const floor = host as unknown as Floor;
  const lines = [
    floor.isFrozenOver() ? 'A skin of ice lies on the standing water.' : null,
    floor.snowPhrase(),
  ].filter((l): l is string => l !== null);
  if (lines.length === 0) return text;
  const line = lines.join(' ');
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/** The hazards lying on this floor, as `look floor` tells them. */
function underfootAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (!MixinApi.isFloor(host)) return text;
  const lines = host.underfootLines(viewer);
  if (lines.length === 0) return text;
  const line = lines.join(' ');
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

// mixin-order: outside SlottedMixin -- getSlotNames, getSlotSpec: this layer wraps the inner one's
// mixin-order: outside BulkableMixin -- getKeywords: this layer wraps the inner one's
export function FloorMixin<
  TBase extends NestingConstructor<
    Stuff & Tangible & Slotted & Bulkable & Adornment & Visible
  >,
>(Base: TBase) {
  // Declared-then-returned (the Slotted / Stand shape).
  // ⭐ A floor is swept (`SweepableMixin`, controller-liquidity W7c): `sweep`
  // asks it the plan; what a broom takes up is the floor's `sweepInto`.
  class FloorMixin extends SweepableMixin(Base) implements Floor {
    static _mixinName = FLOOR_MIXIN;

    /**
     * @hook ⭐ `sweep`: a broom does it properly; bare hands take three
     * times as long. A floor that takes no soil has nothing a broom could
     * take up.
     */
    public override sweepPlanFor(req: SweepRequest): SweepPlan | SweepRefusal | null {
      if (!this.takesSoil()) return { ok: false, reason: 'nothing-to-sweep' };
      return {
        ok: true,
        durationMs: FLOOR_SWEEP_MS * (req.broom ? 1 : 3),
        effortW: FLOOR_SWEEP_W,
        facts: { tool: req.broom ? 'broom' : 'hands' },
        onComplete: async () => {
          const { kg, kinds, heap } = await this.sweepInto(req.actor);
          if (heap !== null && MixinApi.isAdvancing(req.actor)) {
            // The deed `analyze cleanliness` reads (B57).
            void req.actor.creditDeed({ discipline: 'domestic-services', difficulty: 'easy', outcome: 'success' });
          }
          // Nothing worth a heap is nothing taken up (a heap is minted past 0.01 kg).
          return { ok: true, facts: { kg: heap === null ? 0 : kg, kinds, taken: heap === null ? [] : [heap] } };
        },
      };
    }

    /** The derived reading, rendered into the host's `look`. */
    static markupAugmenters: MarkupAugmenter[] = [floorAugmenter, snowAugmenter, underfootAugmenter];

    static fieldMeta: FieldMeta = {
      onGrade: { persistent: true, authorable: true },
      worked: { persistent: true, authorable: true },
      strewn: { persistent: true, runtimeState: true },
      stalls: { persistent: true, authorable: true },
      stallsStamp: { persistent: true, runtimeState: true, clock: 's' },
      sweepsInto: { persistent: true, authorable: true },
      covering: { persistent: true, authorable: true },
      shedsSoil: { persistent: true, authorable: true },
    };

    /**
     * ⭐ What is laid over the ground here, as a sentence says it: *cushions*
     * (food-and-drink D65). It is what you look at and what you sit on, so the
     * ground's own sentence is masked under it, as it is under deep snow.
     */
    public covering = '';

    public getCovering(): string {
      return this.covering;
    }

    public setCovering(value: string): void {
      this.covering = String(value ?? '').trim();
    }

    /**
     * ⭐ Crumbs and mud do not stay on it (food-and-drink D65): the lounge's
     * cushions, while nobody can launder them. What is dropped here is not
     * dirt, and lies where it fell.
     */
    public shedsSoil = false;

    public isSoilShedding(): boolean {
      return this.shedsSoil;
    }

    public setShedsSoil(value: boolean): void {
      this.shedsSoil = value === true;
    }

    /**
     * ⭐ What a sweep of THIS floor heaps up (cleanliness D20) — sweepings
     * by default; a byre floor authors its muck heap (manure).
     */
    public sweepsInto = '/stuff/thing/sweepings';

    public getSweepsInto(): string {
      return this.sweepsInto;
    }

    public async sweepInto(
      sweeper: Stuff,
    ): Promise<{ kg: number; kinds: Record<string, number>; heap: Stuff | null }> {
      const { kg, kinds } = this.sweepUp(sweeper);
      await PersistableApi.captureHostOf(this as unknown as Stuff).catch(() => {});
      if (!(kg > 0.01)) return { kg, kinds, heap: null };
      const heap = await StuffApi.clone<Stuff>(this.getSweepsInto()).catch(() => null);
      if (!heap) return { kg, kinds, heap: null };
      if (MixinApi.isTangible(heap)) heap.setMass(Quantity.of(kg, 'kg'));
      // Into the sweeper's hands (at their feet when they hold nothing).
      const where = MixinApi.isContainer(sweeper) ? sweeper : MixinApi.isContainable(sweeper) ? sweeper.getContainer() : null;
      if (where && MixinApi.isContainer(where) && MixinApi.isContainable(heap)) {
        ContainmentApi.move(heap, where);
      }
      return { kg, kinds, heap };
    }

    public sweepUp(by: Stuff | null = null): { kg: number; kinds: Record<string, number> } {
      this.reconcileStalls();
      const self = this as unknown as Stuff;
      const kinds: Record<string, number> = {};
      let load = 0;
      const strewing = this.cleaningMethod() === 'strew and sweep';
      if (MixinApi.isSoilable(self)) {
        for (const kind of self.soilKinds('')) {
          const absorbed = this.strewn !== null && ABSORBED_KINDS.has(kind);
          if (!strewing && !DEBRIS_KINDS.has(kind) && !absorbed) continue;
          const got = self.removeSoil(kind, 1, '', by);
          if (got > 0) {
            kinds[kind] = got;
            load += got;
          }
        }
      }
      // ⭐ The dust in the air comes down onto the broom (D22).
      const room = this.hostOf() as unknown as Stuff | null;
      if (room && MixinApi.isAtmospheric(room)) {
        for (const c of BiomeApi.resolveAtmosphereContentsFor(room)) {
          const m = MaterialApi.materials().peek(c.type);
          if (!m?.hasTag('dust')) continue;
          room.drawAtmosphereContent(c.type, Infinity);
          const dust = c.type.split('/').pop() ?? 'dust';
          kinds[dust] = (kinds[dust] ?? 0) + 0.05;
          load += 0.05;
        }
      }
      const strewn = this.takeStrewn();
      return { kg: load * SWEPT_KG_PER_LOAD + (strewn?.kg ?? 0), kinds };
    }

    /** What is strewn on the floor (cleanliness D15), or `null`. */
    public strewn: { materialPath: string; kg: number } | null = null;

    /** The restore door for what is strewn (load-on-use W8): its material loads with the floor. */
    public setStrewn(value: { materialPath: string; kg: number } | null): Promise<void> | undefined {
      this.strewn = value ?? null;
      return MaterialApi.materials().ensureCited([this.strewn?.materialPath]);
    }
    /** ⭐ A byre's stalls: the herd book whose head foul it (D20). */
    public stalls: { herdbook: string } | null = null;
    /** Game-seconds the stalls were last reconciled; `0` = never. */
    public stallsStamp = 0;

    /**
     * Tri-state. `null` (the default) means *derive from the room* — see
     * `isOnGrade`. An author who knows better (a cottage's earth floor in
     * a building that sits on grade) writes `true` and is obeyed.
     */
    public onGrade: boolean | null = null;

    /** Dressed, laid or rammed by somebody. Default: no. */
    public worked: boolean = false;

    /**
     * Where the ladder landed. ⚠ Runtime-only and deliberately NOT in
     * `fieldMeta`: `AdornableMixin.captureSlice` captures no fixture
     * state at all, so there is nothing to persist into — and a stamp
     * that survived a restart would be a stale answer about ground that
     * may have been dug since.
     */
    private underfootMaterialPath: string | null = null;
    private underfootRung: UnderfootRung | null = null;

    // ───────────────────────── the two fields ─────────────────────────

    /**
     * The Adornable this floor is attached to — the room, in every case
     * that exists today. Narrowed locally rather than declared on the
     * base constraint: the convention is `MixinApi.isX` at the call site
     * (CLAUDE.md § Go Through the API Layer), and it keeps the mixin
     * composable over anything that happens to be an Adornment.
     */
    private hostOf(): (Stuff & Adornable) | null {
      const self = this as unknown as Stuff;
      if (!MixinApi.isAdornment(self)) return null;
      return self.getAdornedTo();
    }

    public getOnGrade(): boolean | null {
      return this.onGrade;
    }

    public setOnGrade(value: boolean | null): void {
      this.onGrade = value;
    }

    public isWorked(): boolean {
      return this.worked;
    }

    public setWorked(value: boolean): void {
      this.worked = value;
    }

    /**
     * ⭐ D8: on grade iff the room is sky-exposed **or** sits below datum.
     * A street and a field are on grade; a mine gallery and a cellar are
     * on grade; an indoor ground-floor room, an upper storey, a holodeck
     * circle and the Lounge are not.
     *
     * An unattached floor answers `false` — it is not anywhere, so
     * nothing continues beneath it.
     */
    public isOnGrade(): boolean {
      if (this.onGrade !== null) return this.onGrade;
      const host = this.hostOf();
      if (!host) return false;
      // ⭐ A storey standing on another (a roof terrace) has the roof of
      // the place below for a floor: nothing continues beneath it. The
      // ONLY change the construction makes here — every other floor keeps
      // the derivation below byte-for-byte.
      try {
        if (BiomeApi.exposureOf(host as unknown as Stuff)?.floorIsRoofOf) return false;
      } catch {
        // no exposure — fall through to the shipped derivation
      }
      try {
        if (BiomeApi.isSkyExposed(host as unknown as Stuff & Container)) {
          return true;
        }
      } catch {
        // No biome resolves (the Lounge) — `isSkyExposed` answers false
        // by design, and a throw here is the same answer.
      }
      const coords = (host as unknown as FloorHost).getCoordinates?.();
      if (coords && coords[2] < 0) return true;
      return false;
    }

    // ───────────────────────── the material ───────────────────────────

    public getUnderfootMaterialPath(): string | null {
      return this.underfootMaterialPath;
    }

    public getUnderfootRung(): UnderfootRung | null {
      return this.underfootRung;
    }

    /**
     * Authored first, then whatever the ladder stamped. ⭐ Overriding the
     * read rather than writing `_materialPath` is what lets every shipped
     * consumer of a floor's material — `floorConducts`, the puddle
     * summary, `materials-response`, the augmenter — see the honest
     * answer with no new call, while `_materialPath` stays purely the
     * author's field.
     */
    public getMaterial(detailKey?: string): Material | null {
      const own = super.getMaterial(detailKey);
      if (own) return own;
      if (!this.underfootMaterialPath) return null;
      // Stamped by `resolveUnderfoot`, which loads it (load-on-use W8).
      return MaterialApi.materials().need(this.underfootMaterialPath);
    }

    /**
     * The five-rung ladder, run once at attach (`Location.ensureFloor`)
     * and again whenever the ground under a floor changes.
     *
     *   1. the row's authored `_materialPath` — always wins;
     *   2. the Location's `floor.material`;
     *   3. **if on grade** — the ground beneath, through a `GroundSource`;
     *   4. the room-kind default (`Location.floorDefaults()`);
     *   5. the plain default (the indoor dial).
     *
     * ⚠ Written to load **nothing**: no `find`, no `hydrate`, no roster
     * warm. That is deliberate and load-bearing — the hydration slate is
     * running a census-and-ratchet on `onCreate` bodies that load
     * state, and `ensureFloor` must never match it. It constructs a
     * companion object and resolves a citation; if a later edit pulls a
     * `findByTemplatePath` into the hook's body, that ratchet's number
     * moves and this decision is void.
     */
    public async resolveUnderfoot(): Promise<void> {
      await this.climbLadder();
      // ⭐ The stamped material loads with the floor (load-on-use D2 a):
      // every reader of a floor's material is synchronous, and rungs 2, 4
      // and 5 stamp a PATH nothing else loads — a room's
      // `floor: { material }` was read cold by the first `look` or `go`
      // that asked (zone-instancing drive: `go hesper` at the estuary
      // mouth, tidal mud).
      if (this.underfootMaterialPath) {
        await MaterialApi.materials().ensureCited([this.underfootMaterialPath]);
      }
    }

    /** The five rungs, stamped (see {@link resolveUnderfoot}). */
    private async climbLadder(): Promise<void> {
      // Rung 1 — the author's own field. Nothing to stamp: `getMaterial`
      // already prefers it, and stamping would shadow a later edit.
      if (super.getMaterial()) {
        this.underfootMaterialPath = null;
        this.underfootRung = 1;
        return;
      }

      const host = this.hostOf() as unknown as FloorHost | null;

      // Rung 2 — the Location's own `floor:` spec.
      const spec = host?.getFloorSpec?.() ?? null;
      if (spec?.material) {
        this.underfootMaterialPath = spec.material;
        this.underfootRung = 2;
        return;
      }

      // Rung 3 — the ground beneath. Only asked when on grade.
      if (host && this.isOnGrade()) {
        const beneath = await this.groundBeneath(host);
        if (beneath) {
          this.underfootMaterialPath = beneath;
          this.underfootRung = 3;
          return;
        }
      }

      // Rung 4 — the room-kind default.
      // ⚠⚠ `isOnGrade()` MUST be passed: `floorDefaults` keys the indoor vs
      // outdoor material on it, and calling it bare made every on-grade
      // room whose rung 3 found nothing read as BOARDS instead of loam —
      // a whole class of outdoor rooms silently floored wrong. Caught by
      // `Floor.test.ts`'s "a citation naming nothing resolvable" case.
      const defaults = host?.floorDefaults?.(this.isOnGrade());
      if (defaults?.materialPath) {
        this.underfootMaterialPath = defaults.materialPath;
        this.underfootRung = 4;
        return;
      }

      // Rung 5 — the plain default. A plain floor is a board floor.
      this.underfootMaterialPath = dialStr(
        AppSettingKeys.groundFloorIndoorMaterialPath,
        '/stuff/idea/material/wood/oak'
      );
      this.underfootRung = 5;
    }

    /**
     * Rung 3, resolved. The zone's `groundCharacter` citation first (the
     * top band is what you are standing on), then its `deposit` citation,
     * then the realm's default source. Each is asked through
     * `GroundSourceMixin`; with the ground pack absent none of them
     * resolves and this answers `null`, which is the honest degradation.
     */
    private async groundBeneath(host: FloorHost): Promise<string | null> {
      const zone = host.getZone?.() ?? null;
      const cell = host.getCoordinates?.() ?? [0, 0, 0];
      const size = zone instanceof CartesianZone ? zone.getCellSize() : 1;
      const spot: readonly [number, number] = [cell[0] * size, cell[1] * size];
      const zM = cell[2] * size;
      const address = await this.addressOf(host);

      const cited: (string | null)[] = [];
      if (zone) {
        cited.push(await zone.lookupField<string>('groundCharacter'));
        cited.push(await zone.lookupField<string>('deposit'));
      }
      cited.push(dialStrOrNull(AppSettingKeys.groundDefaultSourcePath));

      for (const path of cited) {
        if (!path) continue;
        const source = StuffApi.findByTemplatePath<Stuff>(path);
        if (!source || !MixinApi.isGroundSource(source)) continue;
        const answer = (source as Stuff & GroundSource).groundMaterialAt(
          spot,
          zM,
          address
        );
        if (answer) return answer;
      }
      return null;
    }

    /**
     * The address that crosses the seam — the covering Locality's, so a
     * deposit answers the floor exactly what it answers the mine (which
     * seeds on `resolveLocalityFor(...)`.getAddress()). Falls back to the
     * host's own address, then the empty string.
     */
    private async addressOf(host: FloorHost): Promise<string> {
      try {
        const locality = await AddressApi.resolveLocalityFor(
          this.hostOf() as unknown as Stuff & Container
        );
        const addr = locality?.getAddress?.();
        if (addr) return addr;
      } catch {
        // No address registry / no covering locality — fall through.
      }
      return host.getAddress?.() ?? '';
    }

    // ────────────────────────── the kind ──────────────────────────────

    /**
     * The fold, over `GROUND_KIND_FOLD`. First rule whose every stated
     * condition holds wins; `contrived` when none does, which is the
     * honest answer for an invented material and not an error.
     */
    public getGroundKind(): GroundKind {
      const material = this.getMaterial();
      const materialClass = material
        ? classifyTags(material.getTags())
        : null;
      if (materialClass === null) return 'contrived';

      const onGrade = this.isOnGrade();
      const worked = this.isWorked();
      const standingWater = this.hasStandingWater();

      for (const rule of GROUND_KIND_FOLD) {
        if (rule.materialClass !== materialClass) continue;
        if (rule.onGrade !== undefined && rule.onGrade !== onGrade) continue;
        if (rule.worked !== undefined && rule.worked !== worked) continue;
        if (
          rule.standingWater !== undefined &&
          rule.standingWater !== standingWater
        ) {
          continue;
        }
        return rule.kind;
      }
      return 'contrived';
    }

    public takesSoil(): boolean {
      return !this.shedsSoil && !this.supportIsSlotted();
    }

    public cleaningMethod(): CleaningMethod {
      return CLEANING_METHODS[this.getGroundKind()];
    }

    public getStrewn(): { materialPath: string; kg: number } | null {
      return this.strewn ? { ...this.strewn } : null;
    }

    public strew(materialPath: string, kg: number): boolean {
      if (!this.takesSoil() || !(kg > 0) || !materialPath) return false;
      const prior = this.strewn;
      this.strewn =
        prior && prior.materialPath === materialPath
          ? { materialPath, kg: prior.kg + kg }
          : { materialPath, kg: (prior?.kg ?? 0) + kg };
      return true;
    }

    public async strewWith(
      item: Stuff,
    ): Promise<{ ok: true; name: string } | { ok: false; reason: 'not-absorbent' | 'floor-refuses' }> {
      const m = MixinApi.isTangible(item) ? item.getMaterial() : null;
      if (!m || !m.hasTag('granular') || !m.hasTag('absorbent')) {
        return { ok: false, reason: 'not-absorbent' };
      }
      const kg = MixinApi.isTangible(item) ? item.getMass().rawValue() : 1;
      if (!this.strew(m.getTemplatePath() ?? '', kg)) return { ok: false, reason: 'floor-refuses' };
      const name = item.getPresentation();
      await StuffApi.destruct(item);
      // ⚠ Not awaited (found by the drive, B35): the act answers now; the
      // kept room's snapshot lands when it lands.
      void PersistableApi.captureHostOf(this as unknown as Stuff).catch(() => {});
      return { ok: true, name };
    }

    public takeStrewn(): { materialPath: string; kg: number } | null {
      const s = this.strewn;
      this.strewn = null;
      return s;
    }

    /**
     * ⭐ The row's `stalls` (the applier's `set<Field>`), and the clock
     * starts with it — found by the drive: stamped only at the first READ,
     * a fresh world's byre began fouling from the first look rather than
     * from when the herd was there.
     */
    public setStalls(value: { herdbook: string } | null): void {
      this.stalls = value;
      if (value && this.stallsStamp === 0) {
        try {
          this.stallsStamp = WorldClockApi.getNow().rawValue();
        } catch {
          // No clock yet (a bare construction): the first read stamps.
        }
      }
    }

    public reconcileStalls(): void {
      if (!this.stalls) return;
      const self = this as unknown as Stuff;
      let now = 0;
      try {
        now = WorldClockApi.getNow().rawValue();
      } catch {
        return;
      }
      if (this.stallsStamp === 0 || now <= this.stallsStamp) {
        this.stallsStamp = now;
        return;
      }
      const days = (now - this.stallsStamp) / 86_400;
      this.stallsStamp = now;
      // ⭐ Load on use: the authored reference, never a search.
      const book = StuffApi.findByTemplatePath<Stuff & { getTally?: () => number }>(
        this.stalls.herdbook,
      );
      const head = typeof book?.getTally === 'function' ? book.getTally() : 0;
      if (head > 0 && days > 0 && MixinApi.isSoilable(self)) {
        self.soil(DirtKinds.MANURE, head * days * MANURE_PER_HEAD_DAY);
      }
    }

    public hasPests(): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isSoilable(self)) return false;
      let debris = 0;
      for (const kind of self.soilKinds('')) {
        if (DEBRIS_KINDS.has(kind)) debris += self.soilLoad(kind, '');
      }
      if (debris < snowDial(AppSettingKeys.cleanlinessPestsDebrisAt, 0.4)) return false;
      const room = this.hostOf() as unknown as Stuff | null;
      if (!room || !MixinApi.isContainer(room)) return false;
      return room.getContents().some((c) => MixinApi.isFresh(c));
    }

    public receiveTraffic(mover: Stuff): void {
      const self = this as unknown as Stuff;
      if (!this.takesSoil() || !MixinApi.isSoilable(self)) return;
      if (!MixinApi.isAttired(mover)) return;
      const feet = mover.footSites();
      if (feet.length === 0) return;
      const share = snowDial(AppSettingKeys.cleanlinessTrafficTrackIn, 0.2);
      const carried = new Map<string, number>();
      const seen = new Set<Stuff>();
      for (const foot of feet) {
        const layer = mover.outermostAt(foot);
        const holder: Stuff = layer ?? mover;
        const site = layer ? '' : foot;
        if (layer) {
          if (seen.has(layer)) continue;
          seen.add(layer);
        }
        if (!MixinApi.isSoilable(holder)) continue;
        for (const kind of holder.soilKinds(site)) {
          const moved = holder.removeSoil(kind, share, site);
          if (moved > 0) carried.set(kind, (carried.get(kind) ?? 0) + moved);
        }
      }
      for (const [kind, amount] of carried) self.soil(kind, amount, null, '');
    }

    public soilFeetOf(mover: Stuff): void {
      if (!this.takesSoil() || !MixinApi.isHygienic(mover)) return;
      const kind = this.getGroundKind();
      const self = this as unknown as Stuff;
      const wet =
        this.hasStandingWater() ||
        (MixinApi.isWet(self) && self.getWetness() >= 0.3);
      let amount = 0;
      if (kind === 'mire') amount = 0.2;
      else if ((kind === 'earth' || kind === 'loose') && wet) amount = 0.1;
      if (amount <= 0) return;
      mover.soilFrom([{ kind: DirtKinds.MUD, amount, where: 'feet' }]);
    }

    public roughness(): number {
      const share = ROUGHNESS[this.getGroundKind()];
      if (share === 0) return 0;
      const material = this.getMaterial();
      const hardness = material !== null && MixinApi.hasSolidity(material) ? material.getHardness().rawValue() : 0;
      const rough = share * Math.min(1, hardness / ROUGH_AT_MPA);
      // Snow and ice lie over whatever is under them.
      return rough > 0 && !this.isFrozenOver() && this.getSnowBand() === 'none' ? rough : 0;
    }

    public isIcyUnderfoot(): boolean {
      return this.getGroundKind() === 'ice' || this.isFrozenOver() || this.getSnowBand() !== 'none';
    }

    public foulBareFeetOf(mover: Stuff): void {
      const self = this as unknown as Stuff;
      if (!this.takesSoil() || !MixinApi.isHygienic(mover) || !MixinApi.isSoilable(mover)) return;
      const foul = new Map<string, number>();
      if (this.getGroundKind() === 'mire' && !this.isFrozenOver()) foul.set(DirtKinds.MUD, 1);
      if (MixinApi.isSoilable(self)) {
        const filthy = self.soilBand('') === 'soiled' || self.soilBand('') === 'filthy';
        const share = snowDial(AppSettingKeys.footingFilthShare, 0.5);
        for (const kind of self.soilKinds('')) {
          if (!filthy && !WASTE_KINDS.has(kind)) continue;
          foul.set(kind, Math.max(foul.get(kind) ?? 0, self.soilLoad(kind, '') * share));
        }
      }
      if (foul.size === 0) return;
      // ⭐ Up to its share of what lies here, never more for walking it twice:
      // so feet carry a floor's dirt about and never multiply it.
      const [foot] = mover.footSites();
      if (foot === undefined) return;
      mover.soilFrom(
        [...foul]
          .map(([kind, load]) => ({ kind, amount: load - mover.soilLoad(kind, foot), where: 'feet' as const }))
          .filter((s) => s.amount > 0),
      );
    }

    /**
     * Is there standing water in the floor's surface slot? Read for
     * exactly one kind (`mire`) — the heath floor is peat that the storm
     * fills, so it is earth in a dry spell and mire in the rain, which is
     * the truth its own row already describes in prose.
     */
    public hasStandingWater(): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isBulkable(self) || !self.hasSurfaceBulk()) return false;
      return !self.getBulk('surface').isEmpty();
    }

    // ───────────────────── support (storage-and-ice D12) ─────────────────────

    /** Ordinary ground bears anything (a water surface says otherwise). */
    public bears(_loadKg: number): boolean {
      return true;
    }

    /** On ordinary ground, standing is the free posture — not a slot you hold. */
    public supportIsSlotted(): boolean {
      return false;
    }

    public supports(occupant: Stuff): boolean {
      if (!MixinApi.isSlottable(occupant)) return false;
      try {
        return occupant.getOccupiedHost() === (this as unknown as Stuff);
      } catch {
        // Occupying slots on two hosts (a rider and a saddle) is not
        // standing on this floor.
        return false;
      }
    }

    public supportLoadKgOf(occupant: Stuff): number {
      let kg = MixinApi.isTangible(occupant) ? occupant.getMass().rawValue() : 0;
      if (MixinApi.isContainer(occupant)) {
        for (const c of occupant.getDeepContents()) {
          if (MixinApi.isTangible(c)) kg += c.getMass().rawValue();
        }
      }
      return kg;
    }

    /** Ordinary ground has no open water in it. */
    public openWaterAreaM2(): number {
      return 0;
    }

    /** Ordinary ground never gives way. */
    public giveWay(_occupant: Stuff, _deliberate = false): boolean {
      return false;
    }

    /** Nothing to reconcile on ground that bears everything. */
    public reconcileSupport(): void {}

    /**
     * The one sentence `look floor` appends — *"It is granite, set as
     * paving."* `null` when the floor has no material at all, because a
     * sentence naming nothing is worse than no sentence.
     */
    public groundPhrase(): string | null {
      // What is laid over it is what anybody sees.
      if (this.covering !== '') return null;
      const material = this.getMaterial();
      if (!material) return null;
      const name = material.getAppearance() || material.getName();
      if (!name) return null;
      return `It is ${name}, ${GROUND_KIND_PHRASES[this.getGroundKind()]}.`;
    }

    // ──────────────────────────── snow ────────────────────────────────

    public isFrozenOver(): boolean {
      if (!this.hasStandingWater()) return false;
      const host = this.hostOf();
      if (host === null || !MixinApi.isContainer(host as unknown as Stuff)) {
        return false;
      }
      // The sync air over the place — the climate under the sky, the
      // envelope indoors — the same reading `feel` resolves.
      const airK = BiomeApi.airFor(host as unknown as Stuff & Container).tempK;
      return airK <= snowDial(AppSettingKeys.waterFreezeK, 273.15);
    }

    /**
     * Per-weather-segment memo of the snow read (the `FordExit` idiom):
     * the weather is piecewise-constant over a segment, so the segment
     * index is a key whose invalidation is by construction. Runtime-only.
     */
    private _snowSegment: number | null = null;
    private _snowDepthM = 0;
    private _snowPerennial = false;

    public getSnowDepthM(): number {
      this.refreshSnow();
      return this._snowDepthM;
    }

    public getSnowBand(): SnowBand {
      return snowBandOf(this.getSnowDepthM());
    }

    public isSnowPerennial(): boolean {
      this.refreshSnow();
      return this._snowPerennial;
    }

    public underfootLines(viewer: Stuff, leftOnly = false): string[] {
      const place = this.hostOf() as unknown as Stuff | null;
      if (place === null || !MixinApi.isContainer(place)) return [];
      const lines: string[] = [];
      for (const thing of place.getContents() as readonly Stuff[]) {
        if (!MixinApi.isHazard(thing) || !thing.isStanding()) continue;
        if (MixinApi.isContainable(thing) && thing.getPlacement() !== null) continue;
        if (!PerceptionApi.perceives(viewer, thing)) continue;
        const line = thing.lyingLine() ?? (leftOnly || !MixinApi.isVisible(thing) ? '' : thing.getLong().trim());
        if (line !== '' && !lines.includes(line)) lines.push(line);
      }
      return lines;
    }

    public snowPhrase(): string | null {
      const band = this.getSnowBand();
      if (band === 'none') return null;
      return this._snowPerennial
        ? `${SNOW_PHRASES[band]} It has not gone in years.`
        : SNOW_PHRASES[band];
    }

    /**
     * Recompute the snow when the segment has turned. The gate is a fact
     * about the floor's PLACE — on grade, under the sky — never a class
     * test: an indoor floor answers 0 because nothing falls on it.
     */
    private refreshSnow(): void {
      if (!WeatherApi.isActive()) {
        this._snowDepthM = 0;
        this._snowPerennial = false;
        return;
      }
      let nowS: number;
      try {
        nowS = WorldClockApi.getNow().rawValue();
      } catch {
        return;
      }
      const segment = Math.floor(nowS / WEATHER_DEFAULTS.SEGMENT_LENGTH_S);
      if (segment === this._snowSegment) return;

      const host = this.hostOf();
      const place = host as unknown as Stuff & Container;
      let sky = false;
      try {
        sky = host !== null && (BiomeApi.exposureOf(place)?.rainReaches() ?? false);
      } catch {
        sky = false;
      }
      // ⚠ Not memoised (found by the climate drive): the first read of a
      // floor happens as its room MATERIALIZES, before the room's biome
      // resolves, so "not under the sky" was cached for a whole six-hour
      // segment and a snowfield read bare. The check is two cheap sync
      // walks; it re-runs each read until the place answers.
      if (host === null || !sky || !this.isOnGrade()) {
        this._snowDepthM = 0;
        this._snowPerennial = false;
        return;
      }
      if (!MixinApi.isAtmospheric(place)) return;
      // ⚠ Unresolved place: answer 0 and do NOT memoise, so the read after
      // the walks land has the real depth (the soil tri-state's lesson —
      // unknown must never be cached as bare).
      if (!place.isClimateSiteResolved() || !place.isWeatherLocalityResolved()) {
        void place.resolveClimateSite();
        void place.resolveWeatherLocality();
        this._snowDepthM = 0;
        this._snowPerennial = false;
        return;
      }
      const cover = WeatherApi.snowCoverAt(
        place.climateSite(),
        place.weatherLocality(),
        Quantity.of(nowS, 's'),
      );
      this._snowDepthM = cover.depthM;
      this._snowPerennial = cover.perennial;
      this._snowSegment = segment;
    }

    // ──────────────────── keywords and the slot ───────────────────────

    /**
     * ⚠⚠ `floor` and `ground`, always. See the header: the scope walk
     * pools `getKeywords()` and a detail's authored keyword list is never
     * consulted, so this is the only place the words can live where a row
     * cannot forget them.
     */
    public getKeywords(viewer?: Stuff): string[] {
      // Through the base's prototype: `NestingConstructor` types `super` as
      // the constraint, which declares no keywords (Perceptible's, beneath).
      const own = (Base.prototype as { getKeywords(viewer?: Stuff): string[] }).getKeywords.call(this, viewer);
      const seen = new Set(own.map((k: string) => k.toLowerCase()));
      const out = [...own];
      for (const word of FLOOR_KEYWORDS) {
        if (!seen.has(word)) out.push(word);
      }
      return out;
    }

    /**
     * The canonical posture slot when a row authors none. Five of the six
     * shipped rows repeat this block by hand and one (`forge-floor`)
     * forgot it entirely, which is why it could be poured on but not sat
     * on. A row that authors `staticSlots` is obeyed exactly — including
     * a row that wants *stand only*.
     */
    public getSlotNames(): readonly string[] {
      const authored = super.getSlotNames();
      if (authored.length > 0) return authored;
      return [CANONICAL_GROUND_SLOT.name];
    }

    public getSlotSpec(name: string): SlotSpec | null {
      const authored = super.getSlotSpec(name);
      if (authored) return authored;
      if (super.getSlotNames().length > 0) return null;
      return name === CANONICAL_GROUND_SLOT.name
        ? CANONICAL_GROUND_SLOT
        : null;
    }
  }
  return FloorMixin;
}
