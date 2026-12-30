/**
 * FreshnessMixin — the cross-cutting **spoilage** gauge.
 *
 * Any physical object can go off. What is stored is not "freshness" but
 * its cause: a **microbial load** in `[0, 1]`, the fraction of the
 * spoilage flora's carrying capacity that has actually grown. The band a
 * player reads (`fresh` / `tainted` / `spoiled` / `rotten`), the smell on
 * a `look`, and the ptomaine dose an ingest folds in are all *derived*
 * from that one number — nobody authors "this stew is off".
 *
 * **The rate law is real microbiology, not a decay timer.** Growth is
 * logistic from an inoculum, with the specific growth rate answering to
 * the three things that actually govern a food's shelf life:
 *
 *   `μ = μ_max · f_T(T) · f_aw(a_w) · f_pH(pH)`
 *
 *   - **`f_T`** is Arrhenius over the food's own tabulated activation
 *     energy (`Material.spoilActivationEnergy`, J/mol): warm food spoils
 *     faster, and *how much* faster is a property of the food. Below
 *     freezing the water is not liquid and growth stops (`f_T = 0`) — a
 *     pause, not a reset, which is why a thawed thing resumes where it
 *     left off. Above the kill temperature the population **dies**
 *     exponentially instead of growing: that is what cooking does.
 *   - **`f_aw`** is the water-activity term. Below the floor
 *     (`freshness.awFloor`, ≈ 0.60) nothing grows at all, which is the
 *     whole reason salt, sugar, honey and spirits keep: they are
 *     shelf-stable *by physics*, with no shelf-stable flag anywhere.
 *
 *   - **`f_pH`** is acid (food-and-drink D34): full at pH 6 and above, a
 *     straight line down to {@link MaterialApi.acidTerm}'s floor. That is why a
 *     vinegar pickle keeps, with no pickled flag anywhere. ⚠ It never reaches
 *     nothing: molds and yeasts live where the bacteria cannot, or a lemon
 *     would be good for ever.
 *
 * ⭐ And one share over the whole: a raw bulb, tuber or root is alive and
 * asleep in its skin, a plant's own store for the winter, and little gets in
 * (`MaterialLogic`'s `WINTER_STORES`). The row says which it is by the part of
 * the plant it came from, and cooking it ends that.
 *
 * ⚠ **Narrow, not universal — and this docstring said the opposite until
 * 2026-09-04.** It claimed the mixin "composes onto every `Thing` (beside
 * `WetMixin`)", which was true of an earlier draft and false of the
 * shipped code: it composes on **`Provision` and only `Provision`**
 * (`platform/thing/Provision.ts`), the one class in the library that is
 * food by name. Composing it wide put five spoilage methods on the
 * documented author surface of a rock, a lantern and a pair of socks,
 * against `callable == visible == cared-about`.
 *
 * The wide version was not arbitrary — perishability really is a property
 * of the **Material**, not the class, so "compose everywhere and let inert
 * materials no-op" reads correct. What it costs is the author surface, and
 * `pnpm lint:perishable` is what buys the narrowing back: it fails CI on
 * any row whose Material tabulates a non-zero `spoilActivationEnergy` but
 * whose class does not reach this mixin. Without that gate the narrowing
 * would fail the way this codebase fails worst — **silently**, with a
 * perishable material that simply never rots and nothing anywhere to say
 * so. See `scripts/check-perishable.ts`.
 *
 * Storage is sparse in the `WetMixin` shape regardless: two scalar fields
 * at their `0` defaults until something actually spoils.
 *
 * **Two divergences from `WetMixin`, both deliberate:**
 *
 *   1. **No far-past guard** (none anywhere now: sleep D14); food rots
 *      over the *whole* absence.
 *      Coming back to a week-old stew is the point.
 *   2. **No linkdead freeze.** An item has no `Interactive`, and a
 *      carried ration does not stop rotting because its owner dropped
 *      link.
 *
 * The same arithmetic serves a discrete item (this mixin's own fields)
 * and a bulk blend (`BulkPayload.freshness`, reconciled through its
 * holder) — the model on `MaterialApi` holds it once so the two can never drift.
 *
 * See [docs/subsystems/spoilage.md].
 */

import type { Containable } from '../spatial/Containable';
import type { SmellNote } from '../perception/Smell';
import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type Material from './Material';
import type { Pinch } from '../craft/Pinch';
import type { BulkPayload, BulkSlot } from '../bulk/Bulkable';
import { Moisture, type WaterState } from './Moisture';
import { Contamination, type PathogenLoads } from './Contaminable';
import type { CompositionEntry } from './Mixture';
import { BlendLabel } from '../metabolism/BlendLabel';
import { MixinApi } from '../../api/mixin';
import { MaterialApi } from '../../api/material';
import { StuffApi } from '../../api/stuff';
import { ScheduleApi } from '../../api/schedule';
import { PersistableApi } from '../../api/persistable';
import { PerceptionApi } from '../../api/perception';
import { WorldClockApi } from '../../api/worldclock';
import type { Container } from '../spatial/Container';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { TemplatePaths } from '../paths';
import type { MarkupAugmenter } from '../../api/mml';
import { DirtKinds } from '../cleanliness/DirtKind';

/** The player-facing spoilage band (presentation, never a raw number). */
export type FreshnessBand = 'fresh' | 'tainted' | 'spoiled' | 'rotten';

/** Seeded-literal fallbacks — pre-warm / test safe. */
const FRESHNESS_DEFAULTS = {
  /** Midpoint samples per trajectory stretch when integrating over a gap. */
  SUB_STEPS: 8,
} as const;

/** The toxin a spoiled ingest carries — the shipped `ptomaine` Condition. */
/** Numeric AppSetting read, falling back to the seeded literal. */
function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/**
 * The sense spoilage's sentence answers to. A nose reads rot through the one
 * smell model, {@link Fresh.rotNote}, so it reaches the next room like any
 * other smell.
 */
const FRESHNESS_CHANNELS: readonly string[] = ['vision'];

/** The player-facing phrase for a non-fresh band (never `fresh`). */
const FRESHNESS_PHRASE: Record<Exclude<FreshnessBand, 'fresh'>, string> = {
  tainted: 'It looks a little off.',
  spoiled: 'It has gone bad.',
  rotten: 'It is rotten, crawling and foul.',
};

/**
 * Rot's strength by band, in OU of one kilogram. ⚠ Each band is well past the
 * last, so a rotten thing reads through a wall and a tainted one barely does.
 */
const ROT_OU: Record<Exclude<FreshnessBand, 'fresh'>, number> = {
  tainted: 30,
  spoiled: 300,
  rotten: 3000,
};

/** The aroma rot reads as: a document in the commons, by path. */
const ROT_AROMA = '/base-library/aromas/living/rot';

function rotNoteFor(band: FreshnessBand): SmellNote | null {
  return band === 'fresh' ? null : { aroma: ROT_AROMA, ou: ROT_OU[band] };
}

/**
 * Append a spoilage band line to a host's long description — band only,
 * never a raw number (the banding-is-presentation rule). A fresh (or
 * inert) object says nothing. Reads through the reconcile-on-read getter,
 * so a thing that has sat for a week reads truthfully the moment it is
 * looked at.
 */
function freshnessAugmenter(
  text: string,
  host: Stuff,
  _viewer: Stuff,
  opts?: { filter?: readonly string[] },
): string {
  // You SEE that something has turned here; a nose reads it as a source.
  // A per-call filter not naming vision is a different sense asking, and
  // gets nothing. (No filter at all is the gestalt read: the band belongs
  // there.)
  if (opts?.filter && !opts.filter.some((c) => FRESHNESS_CHANNELS.includes(c))) {
    return text;
  }
  if (!MixinApi.isFresh(host)) return text;
  // A destroyed host is an inert proxy whose every call no-ops to
  // `undefined` — and a thing that no longer exists has no smell. (The eaten
  // ration is the live case: the scene renders after the item is consumed.)
  if (host.isDestroyed()) return text;
  const band = (host as unknown as Fresh).getFreshnessBand();
  const line = band === 'fresh' ? undefined : FRESHNESS_PHRASE[band];
  if (!line) return text;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/**
 * A bulk slot's spoilage gauge.
 *
 * A discrete item carries the gauge on its own fields ({@link
 * FreshnessMixin}); a blend carries it on `BulkPayload.freshness` and
 * reconciles through the vessel that holds it. Both run the ONE model on
 * `MaterialApi` (`advanceSpoilage`, `freshnessBandFor`, `withSpoilageDose`
 * …; sweep-2 D14 moved it there from this class's statics), so a bowl of
 * stew and the roast it was made from can never age by different rules.
 *
 * ⚠ **Impure on purpose.** The methods read and write a `BulkSlot`'s
 * payload. They live here rather than on `BulkSlot`: they are spoilage
 * POLICY — when to seed a gauge, how to reconcile it, what dose an ingest
 * carries — and `lib/bulk` should carry the `freshness` field the way it
 * carries `nutrients` and `toxicity`: as data, without importing the
 * subsystem that means something by it.
 */
/**
 * ⭐ **Spoilage's own field on the blend payload, declared here.** The
 * gauge has to hang on something per-instance, and the payload is that
 * something — but the payload's own module has no business knowing what
 * a microbial load is. Declared from the folder that owns it.
 */
declare module '../bulk/Bulkable' {
  interface BulkPayload {
    /** Microbial load + the game-time it was last reconciled. */
    freshness?: { load: number; stamp: number };
  }
}

export class Freshness {
  /**
   * A gauge bound to the slot it measures. ⭐ The model lives on
   * `MaterialApi` (pure, shared); the READS and WRITES of one slot's
   * payload live on an instance of this.
   *
   * ⚠ Deliberately NOT methods on `BulkSlot`: `bulk.md` has the bulk
   * substrate carry only what subsystems declare onto `BulkPayload`, so
   * the slot must not learn what spoilage is. Spoilage holding a
   * reference to a slot keeps that direction intact while putting the
   * verb on an object.
   */
  constructor(private readonly slot: BulkSlot) {}


  /**
   * A blend's microbial load, **reconciled on read** against the holder's
   * temperature — the bulk half of the gauge, twin of
   * `FreshnessMixin.getMicrobialLoad()`.
   *
   * `0` for a slot holding nothing, or matter that tabulates no
   * activation energy. ⭐ **Lazy seed:** a slot holding matter that CAN
   * spoil gets a gauge the first time anybody asks, and nothing else
   * does — that is the sparse-storage rule, and it is why a keg of ale, a
   * tap of water and an air tank stay two flat fields forever. The shadow
   * payload written at that moment mirrors the Material field for field,
   * so every `payload ?? material` reader is unaffected by its arrival.
   *
   * The write-back is why a read mutates: the gauge is lazy exactly like
   * the discrete one, and a stew nobody looks at for a week integrates
   * the whole week the moment somebody does.
   */
  load(): number {
    const payload = this.slot.getPayload();
    const gauge = payload?.freshness;
    if (!gauge) {
      if (this.slot.isEmpty()) return 0;
      const mat = this.slot.getMaterial();
      if (!MaterialApi.isPerishable(mat)) return 0;
      const seedAt = Freshness.nowSeconds();
      if (seedAt === null) return 0;
      this.slot.setPayload({
        ...(payload ?? {}),
        freshness: { load: 0, stamp: seedAt },
      });
      return 0;
    }
    const nowS = Freshness.nowSeconds();
    if (nowS === null) return gauge.load;
    // ⭐ A live ferment holds the gauge (D2): the stamp moves and the load
    // does not, so a release never bills the held span.
    if (gauge.stamp === 0 || nowS <= gauge.stamp || heldBy(this.slot.getHolder())) {
      this.slot.setPayload({ ...payload, freshness: { ...gauge, stamp: nowS } });
      return gauge.load;
    }
    // ⚠ The water state FIRST, and reconciled: a blend that has been
    // rehydrating in a damp cellar spoils at the a_w it has NOW, and
    // `Moisture.stateFor` may rewrite the payload — so read it before the
    // freshness write, or the write below stamps over it.
    const water = new Moisture(this.slot).state();
    const load = advanceFreshnessOverHost(
      this.slot.getHolder(),
      gauge.load,
      gauge.stamp,
      nowS,
      this.slot.getMaterial(),
      water,
      new BlendLabel(this.slot.getPayload(), this.slot.getMaterial()).ph(),
    );
    this.slot.setPayload({
      ...this.slot.getPayload(),
      freshness: { load, stamp: nowS },
    });
    return load;
  }

  /**
   * ⭐ What this slot's matter tells a NOSE or an EYE about its spoilage —
   * the band phrase the discrete gauge speaks, or `null` (fresh, inert,
   * or a sense spoilage does not answer to). Found by the dairy drive: a
   * jug of milk a day in the warm said nothing to `smell`, because the
   * band line was spoken only by discrete food, never by what a vessel
   * holds.
   */
  senseLine(filter?: readonly string[]): string | null {
    if (filter && !filter.some((c) => FRESHNESS_CHANNELS.includes(c))) return null;
    if (this.slot.isEmpty()) return null;
    const band = MaterialApi.freshnessBandFor(this.load());
    return band === 'fresh' ? null : FRESHNESS_PHRASE[band];
  }

  /** What this slot's rot gives a nose, per kilogram; `null` when fresh. */
  rotNote(): SmellNote | null {
    if (this.slot.isEmpty()) return null;
    return rotNoteFor(MaterialApi.freshnessBandFor(this.load()));
  }

  /**
   * Stamp a blend's microbial load outright — the cook's kill step and
   * the pour's blend. Writes the shadow payload if the slot had none, so
   * a fill can say "this came out of the pot sterile" in one call. A slot
   * holding nothing has no matter to be a gauge OF, so that is a no-op.
   */
  stampLoad(load: number): void {
    const material = this.slot.getMaterial();
    if (material === null) return;
    const payload = this.slot.getPayload() ?? {};
    const nowS = Freshness.nowSeconds() ?? 0;
    const clamped = load < 0 ? 0 : load > 1 ? 1 : load;
    this.slot.setPayload({ ...payload, freshness: { load: clamped, stamp: nowS } });
  }

  /**
   * ⭐ A pinch goes into the `kg` of food here: what the seasoning was steeped in,
   * and how far gone it was. ⚠ Before the pinch joins the makeup
   * (`Pinch.stirInto`): what lives here is brought up to now as what it was.
   */
  steepIn(pinch: Pinch, kg: number): void {
    const load = this.load();
    const held = this.slot.getPayload() ?? {};
    const { formedToxins: _f, dissolvedToxins: _t, dissolvedAromatics: _a, ...rest } = held;
    this.slot.setPayload({
      ...rest,
      ...pinch.steeped(held, this.slot.getAmount().rawValue(), kg, held.maker ?? ''),
    });
    if (load > 0 || pinch.load() > 0) this.stampLoad(MaterialApi.blendSpoilageLoads(load, kg, pinch.load(), pinch.kg));
  }

  /**
   * The payload an ingest from this slot should carry — the stored one
   * with the spoilage dose its (reconciled) load has earned folded in.
   * The one seam `drink` / `sip` / `eat` read, so a spoiled pot poisons
   * through every route into a mouth without any of them knowing the word.
   */
  ingestPayload(): BulkPayload | null {
    // ⚠ The load FIRST: reading it reconciles (and may seed) the payload,
    // so reading the payload before it would hand back a stale copy.
    const load = new Freshness(this.slot).load();
    // ⚠⚠ The silent half, reconciled the same way and folded the same
    // way. `Contamination.withLoads` also deposits any formed toxin an
    // intoxicating population has made, which is the arm that needs no
    // in-host machinery at all.
    const pathogens = new Contamination(this.slot).loads();
    const withDose = MaterialApi.withSpoilageDose(
      this.slot.getPayload(),
      this.slot.getMaterial(),
      load,
    );
    return Contamination.withLoads(withDose, pathogens);
  }

  /**
   * Game-seconds now, or `null` when no world clock (pre-boot / tests).
   *
   * @internal the clock read `Contaminable` reaches through this module: it
   * cannot import `api/worldclock` itself without breaking the module load
   * order (sweep-2 D44); the read belongs on `WorldClockApi`.
   */
  static nowSeconds(): number | null {
    if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
      return null;
    }
    return WorldClockApi.getNow().rawValue();
  }
}

/**
 * ⭐ **A host whose own population is the flora.** A vessel holding a
 * working culture, or a cheese whose rind is ripening, is not spoiling:
 * the culture out-competes the spoilage organisms for as long as it
 * works. `Freshness` asks the holder (a bulk slot) or the host (a
 * discrete good) through this declared shape, and a host that does not
 * answer is simply not held. ⚠ Contamination is NEVER held — a raw-milk
 * cheese keeps its pathogens, which is the point of pasteurizing.
 */
export interface SpoilageHolding {
  /** True while this host's own working flora holds spoilage off. */
  holdsSpoilage(): boolean;
}

/**
 * Whether a holder answers the {@link SpoilageHolding} shape and is holding
 * now — duck-probed (the `LightFilter` precedent), so nothing composes a
 * marker. A module function, not a class static, for the
 * `lint:lib-statics` ceiling.
 */
function heldBy(host: Stuff | null): boolean {
  if (host === null) return false;
  const probe = host as unknown as Partial<SpoilageHolding>;
  return typeof probe.holdsSpoilage === 'function' && probe.holdsSpoilage();
}

/**
 * ⭐ Advance a microbial load across `[stampS, nowS]`, integrating over the
 * host's TEMPERATURE TRAJECTORY instead of sampling its endpoint. The
 * logistic (and the thermal-death exponential) are multiplicative in the
 * odds, so folding `MaterialApi.advanceSpoilage` across the trajectory's midpoint
 * samples is EXACT for a piecewise-constant rate and convergent for the
 * true μ(T(t)) curve — the fridge that warmed during an outage and
 * re-cooled is spoiled on its real curve, not its endpoint.
 *
 * A Thermal host publishes the curve (`temperatureTrajectory`); a
 * non-Thermal host has one ambient, so a single `advance` is exact. Not a
 * class static — the `lint:lib-statics` ratchet is at its ceiling, and this
 * is the module's own fold, consumed by the mixin reconcile and the slot
 * gauge.
 */
function advanceFreshnessOverHost(
  host: Stuff | null,
  load: number,
  stampS: number,
  nowS: number,
  material: Material | null,
  water: WaterState | null,
  ph: number,
): number {
  // ⭐ Light-strike (D8): sampled ONCE per reconcile, not integrated across
  // the gap — a stated fidelity limit (a bottle carried sun → cellar ages at
  // the cellar's light for the whole stretch; see spoilage.md). The same
  // extra rate is applied to every thermal sub-step below.
  const extra =
    lightStrikeRatePerHour(host, material) + pestRatePerHour(host, material);
  if (host !== null && MixinApi.isThermal(host)) {
    const pw = host.temperatureTrajectory(stampS, nowS);
    let l = load;
    for (const s of pw.samples(FRESHNESS_DEFAULTS.SUB_STEPS)) {
      l = MaterialApi.advanceSpoilage(l, s.durationS, material, s.value, water, extra, ph);
    }
    return l;
  }
  const tempK = MaterialApi.hostTemperatureK(host);
  return MaterialApi.advanceSpoilage(load, nowS - stampS, material, tempK, water, extra, ph);
}

/**
 * ⭐ The photochemical spoilage rate (per hour) a light-sensitive material
 * accrues in its holder's light — the glass build's light-strike (D8).
 * Zero unless the material is tagged `light-sensitive` AND the holder
 * answers the {@link LightFilter} shape (`lightTransmittance(): Colour`,
 * duck-probed — a holder that does not answer is opaque, the honest
 * default for a keg). The rate is
 *
 *   `ratePerHour × min(lux / referenceLux, 1) × blueTransmittance`
 *
 * — photochemistry lives in the blue, which is why a brown bottle (low
 * blue) protects and a clear one does not, derivably. A module function,
 * not a class static, because the `lint:lib-statics` ratchet is at its
 * ceiling (the `advanceFreshnessOverHost` precedent).
 */
function lightStrikeRatePerHour(
  host: Stuff | null,
  material: Material | null,
): number {
  if (host === null || material === null) return 0;
  if (!material.hasTag('light-sensitive')) return 0;
  // The LightFilter shape, duck-probed (the TravelNode precedent).
  const filter = host as unknown as { lightTransmittance?: () => { b: number } };
  if (typeof filter.lightTransmittance !== 'function') return 0;
  const blue = filter.lightTransmittance().b;
  if (!(blue > 0)) return 0;
  const scope = lightScopeOf(host);
  if (scope === null) return 0;
  let lux = 0;
  try {
    const vision = PerceptionApi.modalityByName('vision');
    const light = vision.signalAt(scope) as {
      intensity: { rawValue(): number };
    } | null;
    lux = light ? light.intensity.rawValue() : 0;
  } catch {
    return 0;
  }
  if (!(lux > 0)) return 0;
  const ratePerHour = dial(AppSettingKeys.freshnessLightStrikeRatePerHour, 30);
  const refLux = dial(AppSettingKeys.freshnessLightStrikeReferenceLux, 50000);
  return ratePerHour * Math.min(lux / refLux, 1) * blue;
}

/**
 * ⭐ The rate (per hour) pests add to an open food lying in a room whose
 * floor has them (cleanliness D17) — a derived threshold, never a field:
 * the floor answers `hasPests()` from its crumbs and the open food in the
 * room, and sweeping up makes this zero. Only food lying loose in the ROOM
 * is reached; a loaf in a crock or a sack is not. Sampled once per
 * reconcile, like light-strike. A module function for the
 * `lint:lib-statics` ceiling (the `lightStrikeRatePerHour` precedent).
 */
function pestRatePerHour(host: Stuff | null, material: Material | null): number {
  if (host === null || material === null) return 0;
  const room = lightScopeOf(host);
  if (room === null || !MixinApi.isAdornable(room)) return 0;
  const floor = room.getFloor() as unknown as Stuff | null;
  if (floor === null || !MixinApi.isFloor(floor) || !floor.hasPests()) return 0;
  return dial(AppSettingKeys.cleanlinessPestsRatePerHour, 0.1);
}

/** The container scope whose light reaches the holder, or null. */
function lightScopeOf(host: Stuff): (Stuff & Container) | null {
  if (!MixinApi.isContainable(host)) return null;
  const where = host.getContainer();
  return where !== null && MixinApi.isContainer(where)
    ? (where as unknown as Stuff & Container)
    : null;
}

/**
 * ⭐ What a food holds that is no part of its makeup: the poison its spoiling
 * formed, what was dissolved in what it was made of, the smoke of the fire it
 * was cured over, and the heat it was worked at. In a pool's own words
 * (`BulkPayload`), so a loaf and the dough it came from say it alike.
 */
export type ImpartedMatter = Pick<
  BulkPayload,
  'formedToxins' | 'dissolvedToxins' | 'dissolvedAromatics' | 'cookedAtK' | 'startedOn'
>;

export interface Fresh {
  /** Current microbial load `[0, 1]` (reconciles on read). */
  getMicrobialLoad(): number;
  /** Current banded freshness (presentation). */
  getFreshnessBand(): FreshnessBand;
  /** What its rot gives a nose, per kilogram; `null` when fresh. */
  rotNote(): SmellNote | null;
  /** ⭐ How acid it is, by what it is made of ({@link BlendLabel.ph}). */
  getPh(): number;
  /** Whether this host's matter can spoil at all (a tabulated `Ea`). */
  isPerishable(): boolean;
  /** Reconcile the elapsed growth / die-off (sync). */
  reconcileFreshness(): void;
  /** Everything about this item that must reach a mouth. See the impl. */
  ingestPayload(): BulkPayload | null;
  /** ⭐ What is in it that no ingredient names ({@link ImpartedMatter}). */
  getImparted(): Readonly<ImpartedMatter>;
  /**
   * Write that outright: the making's (`Batch.intoPiece`). An empty record is none.
   * `poured` is for a food that set out of a pour (a block of frozen milk): what was
   * true of it there that a piece has no word for, kept until it melts.
   */
  setImparted(value: Readonly<ImpartedMatter> | null, poured?: Readonly<BulkPayload>): void;
  /** A pinch goes into the `kg` it weighs: {@link Freshness.steepIn}, for a piece. */
  steepIn(pinch: Pinch, kg: number): void;
  /** What it was as a pour; `null` for what never was one. */
  getPoured(): Readonly<BulkPayload> | null;
  /**
   * Set the load outright and re-stamp — the cook's kill step, and the
   * test seam. Not the growth path: growth only ever happens in the
   * reconcile.
   */
  setMicrobialLoad(load: number): void;

  // Public so the applier can reflect into them; in-class code reads them
  // directly. Not the inter-Stuff contract (that's the method surface).
  _microbialLoad: number;
  freshnessClockStamp: number;
  rottenSince: number;
  imparted: (ImpartedMatter & { poured?: BulkPayload }) | null;
}

export function FreshnessMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  return class FreshnessMixin extends Base implements Fresh {
    static _mixinName = 'FreshnessMixin';

    static fieldMeta: FieldMeta = {
      _microbialLoad: { persistent: true },
      freshnessClockStamp: { persistent: true, clock: 's' },
      rottenSince: { persistent: true, runtimeState: true, clock: 's' },
      imparted: { persistent: true, runtimeState: true },
    };

    /** Derived spoilage band line appended to the host's long description. */
    static markupAugmenters: MarkupAugmenter[] = [freshnessAugmenter];

    /** Microbial load `[0, 1]`; `0` = untouched (the sparse default). */
    public _microbialLoad = 0;
    /** Game-seconds stamp of the last reconcile; `0` = never touched. */
    public freshnessClockStamp = 0;
    /** Game-seconds it first read ROTTEN; `0` = it has not. */
    public rottenSince = 0;
    /** See {@link ImpartedMatter}; `null` = nothing (the sparse default). */
    public imparted: (ImpartedMatter & { poured?: BulkPayload }) | null = null;

    /** Reentry guard — a reconcile must never recurse through a read. */
    private _reconcilingFreshness = false;

    // ---------- reads ----------

    public getMicrobialLoad(): number {
      if (!this._reconcilingFreshness) this.reconcileFreshness();
      return clamp01(this._microbialLoad);
    }

    /**
     * ⚠⚠ **The discrete arm of the ingest bridge — every route from a
     * solid item into a body passes through here.**
     *
     * A dish carries its per-instance facts on a stored `BulkPayload`
     * and {@link Freshness.ingestPayloadOf} hands them over whole. A
     * discrete item has no payload at all: its facts live on its own
     * mixins, and the payload is SYNTHESIZED here so that a bowl of stew
     * and the roast it came from poison — and attribute — by identical
     * arithmetic.
     *
     * ⚠ Anything a discrete item knows that must reach the mouth has to
     * be copied across this line, and a fact that isn't fails **silently
     * and completely**: the suite stays green, the food is bad, the
     * eater is fine. Everything a pool's payload says is said here: what it
     * is made of (⭐ always: a plain cut of meat is itself, whole, so no
     * reader needs an arm for food with no parts), the spoilage dose and
     * the pathogens, the mark (maker, grade, recipe, when, from what), what
     * the heat did, the cure, and what the making put in it ({@link
     * ImpartedMatter}: smoke, and a poison formed before it was baked). (The food's MASS, which the makeup's
     * servings are read against, is the caller's to pass with the ingest —
     * it is the host's, not the payload's.)
     *
     * ⭐ It lives on the FOOD rather than in a controller because there
     * is now more than one mouth: a person eats, and an animal is fed.
     * Two copies of this would diverge in exactly the way the warning
     * above describes, and nothing would notice.
     */
    public ingestPayload(): BulkPayload | null {
      const self = this as unknown as Stuff;
      // ⭐ Its heat first: a cut on a spit has gone on cooking since anybody
      // looked, and what that did to it is in the makeup read below.
      if (MixinApi.isThermal(self)) self.getTemperature();
      const material = MixinApi.isTangible(self) ? self.getMaterial() : null;
      if (!material) return null;
      const record: BulkPayload = {
        ...this.getImparted(),
        makeup: MaterialApi.makeupOf(
          material,
          this.ownMakeup(),
        ),
      };
      if (MixinApi.isGraded(self)) record.grade = self.getGrade().getBand();
      if (MixinApi.isCrafted(self)) {
        if (self.getMaker()) record.maker = self.getMaker();
        if (self.getRecipe()) record.recipeId = self.getRecipe();
        if (self.getCraftedAt() > 0) record.craftedAt = self.getCraftedAt();
        if (self.getMadeFrom()) record.madeFrom = self.getMadeFrom();
      }
      const dose = this.doseRecord();
      if (dose) record.dose = dose;
      if (MixinApi.isMoist(self)) {
        const water = self.getWaterState();
        if (water.moisture < 1 || water.solute > 0) record.water = { ...water };
      }
      return Contamination.withLoads(
        MaterialApi.withSpoilageDose(record, material, this.getMicrobialLoad()),
        this.caughtLoads(),
      );
    }

    /** @hook What it records of its own parts; none for matter that is one thing (a hide). */
    protected ownMakeup(): readonly CompositionEntry[] | undefined {
      return undefined;
    }

    /** @hook How long it has been at the heat, for a thing that keeps count of it. */
    protected doseRecord(): BulkPayload['dose'] {
      return undefined;
    }

    /** @hook What it caught from what touched it, for a thing that can. */
    protected caughtLoads(): PathogenLoads {
      return {};
    }

    public getImparted(): Readonly<ImpartedMatter> {
      const { poured: _poured, ...held } = this.imparted ?? {};
      return held;
    }

    public getPoured(): Readonly<BulkPayload> | null {
      return this.imparted?.poured ?? null;
    }

    public steepIn(pinch: Pinch, kg: number): void {
      const self = this as unknown as Stuff;
      const load = this.getMicrobialLoad();
      const held = this.getImparted();
      const { formedToxins: _f, dissolvedToxins: _t, dissolvedAromatics: _a, ...rest } = held;
      const litres = (MixinApi.isTangible(self) ? self.getMaterial()?.litresIn(kg) : undefined) ?? kg;
      const cook = MixinApi.isCrafted(self) ? self.getMaker() : '';
      this.setImparted({ ...rest, ...pinch.steeped(held, litres, kg, cook) });
      if (load > 0 || pinch.load() > 0) {
        this.setMicrobialLoad(MaterialApi.blendSpoilageLoads(load, kg, pinch.load(), pinch.kg));
      }
    }

    public setImparted(value: Readonly<ImpartedMatter> | null, poured?: Readonly<BulkPayload>): void {
      const was = poured ?? this.imparted?.poured;
      const kept: ImpartedMatter & { poured?: BulkPayload } = was ? { poured: { ...was } } : {};
      if (value?.formedToxins?.length) kept.formedToxins = value.formedToxins.map((t) => ({ ...t }));
      if (value?.dissolvedToxins?.length) kept.dissolvedToxins = value.dissolvedToxins.map((t) => ({ ...t }));
      if (value?.dissolvedAromatics?.length) {
        kept.dissolvedAromatics = value.dissolvedAromatics.map((t) => ({ ...t }));
      }
      if ((value?.cookedAtK ?? 0) > 0) kept.cookedAtK = value!.cookedAtK;
      if (value?.startedOn) kept.startedOn = true;
      this.imparted = Object.keys(kept).length > 0 ? kept : null;
    }

    public rotNote(): SmellNote | null {
      return rotNoteFor(this.getFreshnessBand());
    }

    public getFreshnessBand(): FreshnessBand {
      return MaterialApi.freshnessBandFor(this.getMicrobialLoad());
    }

    public getPh(): number {
      const material = this.freshnessMaterial();
      return new BlendLabel({ makeup: MaterialApi.makeupOf(material, this.ownMakeup()) }, material).ph();
    }

    public isPerishable(): boolean {
      const mat = this.freshnessMaterial();
      return mat !== null && MixinApi.hasPerishability(mat) && mat.getSpoilActivationEnergy().rawValue() > 0;
    }

    // ---------- writes ----------

    public setMicrobialLoad(load: number): void {
      if (!Number.isFinite(load)) return;
      this._microbialLoad = clamp01(load);
      const nowS = Freshness.nowSeconds();
      if (nowS !== null) this.freshnessClockStamp = nowS;
    }

    // ---------- reconcile-on-read ----------

    /**
     * Grow (or kill off) the load over elapsed game-time since the last
     * reconcile. ⚠ Deliberately **no far-past guard** and **no linkdead
     * freeze** — food rots over the whole absence, which is the difference
     * between a spoilage gauge and a wetness one.
     */
    public reconcileFreshness(): void {
      // ⭐ Out of the story is out of time (cast-in-winter D7): a read while
      // this is nowhere integrates nothing and leaves the stamp alone — the
      // move's walker shifts it by the whole absence on the way back. (A
      // read that integrated here would bill the absence the shift cannot
      // undo: the drive's clerk lost a night's satiation to it.)
      if (MixinApi.isContainable(this as unknown as Stuff) && (this as unknown as Stuff & Containable).awayFromStorySinceS() > 0) return;
      if (this._reconcilingFreshness) return;

      // ⭐⭐ **Inertness is checked BEFORE the clock, and that ordering IS
      // the sparse-storage guarantee.** Perishability is a property of the
      // MATERIAL, not the class, so even on `Provision` — the food class —
      // a host can be made of something that never rots, and the gauge has
      // to cost nothing when it is.
      //
      // ⚠ The cost of getting this order wrong was invisible and real. It
      // read the clock and STAMPED it first, so the first `look` at an
      // anvil, a lantern or a chair wrote a non-default
      // `freshnessClockStamp` into that object's snapshot — for matter
      // that can never rot. "Two scalar fields at their defaults" was true
      // only until somebody looked at the thing. Inert matter now reads
      // and writes NOTHING.
      const material = this.freshnessMaterial();
      if (!MaterialApi.isPerishable(material)) return;

      const nowS = Freshness.nowSeconds();
      if (nowS === null) return;

      // First touch: seed the stamp; integrate nothing from epoch.
      if (this.freshnessClockStamp === 0) {
        this.freshnessClockStamp = nowS;
        return;
      }

      const elapsed = nowS - this.freshnessClockStamp;
      if (elapsed <= 0 || heldBy(this as unknown as Stuff)) {
        this.freshnessClockStamp = nowS;
        return;
      }

      this._reconcilingFreshness = true;
      try {
        const self = this as unknown as Stuff;
        this._microbialLoad = advanceFreshnessOverHost(
          self,
          this._microbialLoad,
          this.freshnessClockStamp,
          nowS,
          material,
          MixinApi.isMoist(self) ? self.getWaterState() : null,
          this.getPh(),
        );
        this.freshnessClockStamp = nowS;
        this.rotAwayIfLong(nowS);
      } finally {
        this._reconcilingFreshness = false;
      }
    }

    /**
     * ⭐ Food left rotten long enough ROTS AWAY (cleanliness, review): loose
     * in a room for `freshness.rotAwayAfterS` past going rotten, it is
     * gone, and what is left of it is crumbs on the floor — debris the
     * broom takes to the midden, and the pests come for until it does. In a
     * pot, a pack or a hand it waits (only what is lying about rots away).
     */
    private rotAwayIfLong(nowS: number): void {
      if (this.getFreshnessBand() !== 'rotten') {
        this.rottenSince = 0;
        return;
      }
      if (this.rottenSince === 0) {
        this.rottenSince = nowS;
        return;
      }
      const after = dial(AppSettingKeys.freshnessRotAwayAfterS, 3 * 24 * 3600);
      if (nowS - this.rottenSince < after) return;
      const self = this as unknown as Stuff;
      const room = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (!room || !room.isPlace()) return;
      // Deferred: a read (a `look` walking the room) must not destroy what
      // it is iterating.
      ScheduleApi.schedule(0, () => {
        if (self.isDestroyed()) return;
        const floor = MixinApi.isAdornable(room) ? (room.getFloor() as unknown as Stuff | null) : null;
        const kg = MixinApi.isTangible(self) ? self.getMass().rawValue() : 0.2;
        if (floor && MixinApi.isSoilable(floor)) floor.soil(DirtKinds.CRUMBS, Math.min(1, kg * 0.5));
        void (async () => {
          await StuffApi.destruct(self);
          await PersistableApi.captureHostOf(room).catch(() => {});
        })();
      });
    }

    /** The Material whose constants govern this host's spoilage. */
    private freshnessMaterial(): Material | null {
      const self = this as unknown as Stuff;
      return MixinApi.isTangible(self) ? self.getMaterial() : null;
    }
  };
}
