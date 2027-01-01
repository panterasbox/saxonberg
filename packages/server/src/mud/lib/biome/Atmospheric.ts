/**
 * AtmosphericMixin — atmospheric-state surface for `Location` and
 * `Vessel` host classes.
 *
 * Composing this mixin says: "this scope (room or vessel) can carry
 * a biome reference plus per-field atmospheric overrides." Reads
 * dispatch through `BiomeApi.resolve*For` which walks outward
 * through containment ancestors, then the spatial zone, then the
 * root universe biome — the first override found at any layer
 * terminates the walk. Pure containers (Box, Backpack, treasure
 * chest) do NOT compose this mixin and are skipped by the walk.
 *
 * **Sparse storage.** Five room-scope `null`-defaulted fields plus
 * five `Record<string, V>` per-Detail maps (one per atmospheric
 * field). A vessel with no overrides pays the cost of five `null`
 * slots + five empty maps and otherwise resolves identically to a
 * scope that doesn't compose the mixin (the chain walks straight
 * through to the outer container).
 *
 * **Detail overrides** mirror Tangible's prefix-walk pattern: a
 * `hearth.embers` query checks `hearth.embers` first, then
 * `hearth`, then the room/biome/zone/universe chain. Longest-prefix
 * first per `Material.getMaterial`.
 *
 * **Per-field invariants on setters.** Each Quantity-typed setter
 * type-checks the runtime unit and throws TypeError on mismatch —
 * no normalize-at-save hook. Matches `Material.density`'s shape.
 *
 * **Biome reference** is an identity ref: `_biomePath` carries a templatePath
 * string; `getBiome()` re-resolves on each call via
 * `BiomeApi.findByPath` (HMR-safe).
 */

import { SecurityApi } from '../../api/security';
import { ExecutionContextApi } from '../../api/execution-context';
import { DocumentNotResidentError } from '../errors';
import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Containable } from '../spatial/Containable';
import type Place from '../stuff/Place';
import { Quantity } from '../quantity';
import type { Unit } from '../quantity';
import { QuantityMarshaller } from '../../platform/idea/persistence/QuantityMarshaller';
import { BiomeApi } from '../../api/biome';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { AddressApi } from '../../api/address';
import type Locality from '../../platform/idea/Locality';
import type Biome from './Biome';
import {
  DEFAULT_CLIMATE_SITE,
  type ClimateSite,
  type WeatherPin,
} from '../weather/WeatherType';
import { ZoneApi } from '../../api/zone';

import type Material from '../material/Material';
import type { Concentrate } from '../bulk/Concentration';
import type { Evaporation } from '../material/Evaporation';
import type {
  Enclosed,
  EnclosureSpec,
  EnclosureDefaults,
  EnclosurePartSpec,
  RoofSpec,
  ResolvedLayer,
  ResolvedEnclosure,
} from '../spatial/Enclosed';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { WorldClockApi } from '../../api/worldclock';
import { WeatherApi } from '../../api/weather';
import { TemplatePaths } from '../paths';
import { Decay } from '../Decay';
import { Piecewise, TrajectoryLog, type Breakpoint } from '../Trajectory';
import { NavigationApi } from '../../api/navigation';
import { Exposure, type Face } from '../spatial/Exposure';
import type { RoomHeatExchange } from '../thermal/RoomHeatExchange';
import { CelestialApi } from '../../api/celestial';
import type Exit from '../boundary/Exit';
import type Structure from '../structure/Structure';
import { Placements } from '../spatial/Placement';
import { MaterialApi } from '../../api/material';

export interface Atmospheric {
  /** Days since `atS` this place's air crossed freezing; 0 indoors. */
  freezeThawDaysSince(atS: number): number;
  // ---------- biome reference ----------

  /** Resolve the host's authored biome, or `null` when no override. */
  getBiome(): Biome | null;
  /** Set the host's authored biome reference. */
  setBiome(value: Biome | null): void;

  // ---------- atmospheric fields ----------

  /**
   * Resolve the temperature at this scope (optionally narrowed by a
   * `detailKey`). Routes through `BiomeApi.resolveTemperatureFor`,
   * which walks innermost-container-outward then biome / zone /
   * universe.
   */
  getTemperature(detailKey?: string): Promise<Quantity<'K'>>;
  /**
   * Override the temperature at the room/vessel scope or at a
   * specific `detailKey`. `null` clears the override (the next read
   * falls through to the chain).
   */
  setTemperature(value: Quantity<'K'> | null, detailKey?: string): void;

  getPressure(detailKey?: string): Promise<Quantity<'Pa'>>;
  setPressure(value: Quantity<'Pa'> | null, detailKey?: string): void;

  getHumidity(detailKey?: string): Promise<Quantity<'%'>>;
  setHumidity(value: Quantity<'%'> | null, detailKey?: string): void;

  getWind(detailKey?: string): Promise<Quantity<'m/s'>>;
  setWind(value: Quantity<'m/s'> | null, detailKey?: string): void;

  getGravity(detailKey?: string): Promise<Quantity<'m/s²'>>;
  setGravity(value: Quantity<'m/s²'> | null, detailKey?: string): void;
  /**
   * ⭐ Gravity here NOW, synchronously (size and carrying D6): the scope's
   * own override when it has one, else the last resolution of
   * {@link getGravity} — standard gravity until the first resolution lands
   * (a read in the first instant after boot weighs things as on Earth).
   * `getGravity` stays the authoritative async read.
   */
  gravityNow(): Quantity<'m/s²'>;

  getAtmosphere(detailKey?: string): Promise<string>;
  setAtmosphere(value: string | null, detailKey?: string): void;
  /**
   * ⚠ The scope's **own** atmosphere override, read synchronously, or
   * `null` when it declares none. NOT the resolved answer — see the
   * implementation for why the propagation walks are stuck with this
   * one and what it costs.
   */
  getInlineAtmosphere(): string | null;
  /** Whether this scope's own override is a vacuum. */
  atmosphereBlocks(): boolean;

  // ---------- what the medium CARRIES (the fire build) ----------

  /**
   * ⭐⭐ What is IN the medium here, resolved outward — a list of
   * `{type: <Material template path>, amount: <liters per liter>}`.
   *
   * The identity tag (`getAtmosphere`) says what the medium IS; this
   * says what it carries beside the air. Reading it reconciles the
   * decay first, so a room that has been left alone has already
   * aired out by the time anyone looks.
   */
  getAtmosphereContents(): Concentrate[];
  /**
   * Put `liters` of a substance into this scope's medium. Returns the
   * liters actually accepted — zero for a scope with no derivable
   * volume (a plain `Location`) and zero when open to the
   * sky, because the sky is where it goes.
   */
  addAtmosphereContent(materialPath: string, liters: number): number;
  /** Take `liters` of a substance out of the medium; returns what was there. */
  drawAtmosphereContent(materialPath: string, liters: number): number;
  /**
   * Write through a DERIVED standing amount (the mine's firedamp): a
   * fraction some other mechanism recomputes every read. Standing
   * amounts never decay — the thing feeding them is still feeding them.
   */
  setAtmosphereStanding(materialPath: string, fraction: number): void;
  /** Decay the accumulated contents forward to now (reconcile-on-read). */
  reconcileAtmosphereContents(): void;
  /** Air changes per hour — `Infinity` under the sky. */
  airChangesPerHour(): number;
  /**
   * ⭐ The air in here as an {@link Evaporation} — humidity, wind,
   * temperature, by the biome chain (`BiomeApi.airFor`). The place's to
   * say: a wet thing dries by it (`Wet`, B56), and asking the place keeps
   * the biome reads out of a mixin every Thing composes.
   */
  getAir(): Evaporation;
  /** The share of this scope's medium that is still plain medium. */
  airShare(): number;

  // ---------- weather pin (scope tier) ----------

  /**
   * The scope-tier authored weather pin (weather Wave 2). `{ type, mode }`
   * or `null`. Sits beside the `_temperature`/`_atmosphere` overrides — an
   * authored room that is *always* raining, overriding the procgen field
   * (and any Locality pin) within this single scope. Read by the weather
   * resolve's upward walk.
   */
  getWeatherPin(): WeatherPin | null;
  setWeatherPin(value: WeatherPin | null): void;

  // ---------- the weather locality memo (SYNC) ----------

  /**
   * The `Locality` whose weather governs this scope, **synchronously**, or
   * `null` when none covers it (or when nothing has looked yet).
   *
   * ⭐⭐ **Why this exists, and why it is a memo.** Resolving which
   * locality covers a scope is an *address walk* — asynchronous. Weather
   * itself is pure and sync (`WeatherApi.weatherAt`,
   * `segmentsBetween`), so the only thing standing between a
   * reconcile-on-read gauge and the real weather is the walk. So the walk
   * runs **once**, off the read path, and the identity is remembered; the
   * *state* — what the weather actually was — is derived live from it on
   * every read. This is `Soil._rainLocalityPath`'s shape one mixin over.
   *
   * ⚠ **Deliberately NOT persisted, and that is the difference from
   * Soil.** Soil persists its memo and holds a tri-state because a *rain
   * backlog* rides beside it: an unresolved ref must not advance the
   * stamp, or the ground silently credits zero rain for the window it was
   * blind. Nothing integrates a backlog off *this* one — every consumer
   * asks "what is the air doing right now" — so an unresolved read simply
   * misses the weather deviation for that one read and heals on the next.
   * Persisting it would buy nothing and claim a durability the answer does
   * not have (a scope can be moved).
   */
  weatherLocality(): Locality | null;

  /**
   * Run (or join) the address walk that resolves {@link weatherLocality}.
   * Coalescing: a second caller awaits the first walk rather than starting
   * a second, so `await scope.resolveWeatherLocality()` means the memo is
   * resolved when it returns, whichever call did the work.
   */
  resolveWeatherLocality(): Promise<void>;

  /**
   * Whether {@link weatherLocality} has an ANSWER (a Locality, or none)
   * rather than not having looked yet — the difference a reader that
   * memoizes must not blur (a floor's snow).
   */
  isWeatherLocalityResolved(): boolean;

  /**
   * ⚠⚠ **Forget the memoized locality — my address changed.**
   *
   * The memo above resolves ONCE and is right for a room, which never
   * moves. An `ExitableVessel` is a place that goes places: a coach that
   * leaves one locality for the next would otherwise keep reporting the
   * first one's weather forever, having correctly resolved it at a stop
   * it is no longer at.
   *
   * Public on the mixin because the memo is the mixin's private state.
   * A `Location` never calls it; `ExitableVessel.onMoved` does.
   */
  resetWeatherLocality(): void;

  /**
   * ⭐ **Where on the world this place is** — the four climate levers
   * (`ZoneApi.climateSiteFor`), memoized SYNC for the readers that cannot
   * await: the evaporation air, a floor's snow, the vision walk's sky.
   *
   * The {@link weatherLocality} memo's shape exactly, and its caveat:
   * until the first walk lands this answers the realm default
   * (`DEFAULT_CLIMATE_SITE`) and kicks the walk, so one sync read after a
   * cold clone can see 42° at a polar place and heals on the next. The
   * async readers (`resolveTemperatureFor`, the Reading verbs) await
   * {@link resolveClimateSite} first, so a verb never sees the default.
   * Not persisted, for the same reason the locality memo is not.
   */
  climateSite(): ClimateSite;

  /** Run (or join) the zone walk behind {@link climateSite}. Coalescing. */
  resolveClimateSite(): Promise<void>;

  /** Forget the memoized site — my place changed (`ExitableVessel.onMoved`). */
  resetClimateSite(): void;

  /** Whether {@link climateSite} has resolved (vs. answering the default). */
  isClimateSiteResolved(): boolean;

  // ---------- derived geometry ----------

  /**
   * Atmospheric-bearing volume of this scope, in m³. Concrete
   * subclasses derive from their topology (`Location` from
   * cube `cellSize³`, `SphericalLocation` from `(4/3)πr³`). The
   * default is `null` — a scope with no derivable volume.
   */
  getVolume(): Quantity<'m³'> | null;

  /**
   * Floor-to-ceiling vertical extent, in m. `Location`
   * returns `cellSize`; `SphericalLocation` returns the inscribed
   * cube's side (`2r/√3`). Default is `null`.
   */
  getCeilingHeight(): Quantity<'m'> | null;

  // ---------- storage — public so BiomeApi's chain walker can read ----------
  // These are the bag of per-host state the chain walker consults.
  // `BiomeApi` is the only external reader; in-class code reads
  // `this._x` directly. Per CLAUDE.md "Inter-Stuff Contract" the
  // chain-walker reach is the API-layer carve-out (same shape as
  // applier's reflection into persistent fields).

  _biomePath: string | null;
  _temperature: Quantity<'K'> | null;
  _pressure: Quantity<'Pa'> | null;
  _humidity: Quantity<'%'> | null;
  _wind: Quantity<'m/s'> | null;
  _gravity: Quantity<'m/s²'> | null;
  _atmosphere: string | null;
  _atmosphereContents: Concentrate[];
  _atmosphereStanding: Concentrate[];
  _atmosphereContentsStamp: number;
  _atmosphereStandingSuppressed: Record<string, number>;
  _detailTemperatures: Record<string, Quantity<'K'>>;
  _detailPressures: Record<string, Quantity<'Pa'>>;
  _detailHumidities: Record<string, Quantity<'%'>>;
  _detailWinds: Record<string, Quantity<'m/s'>>;
  _detailGravities: Record<string, Quantity<'m/s²'>>;
  _detailAtmospheres: Record<string, string>;
  _weatherPin: WeatherPin | null;

  // ---------- the envelope (envelope build, D3b) ----------

  /**
   * ⭐⭐ Does this scope hold a state different from its outside?
   *
   * True when it has a volume to hold air in, it authors no own
   * `_temperature` (an authored override is the bespoke case and wins
   * outright), and it is not open to the sky (a yard IS the outside).
   * Inert everywhere else with no guard needed: a plain
   * `Location` have no volume, so the geometry answers.
   */
  /** What this scope's row says it is built of — raw, or `null`. */
  getEnclosure(): EnclosurePartSpec | null;
  setEnclosure(value: EnclosurePartSpec | null): void;
  /** What a scope of this KIND is built of when its row says nothing. */
  enclosureDefaults(): EnclosureDefaults | 'none';
  /** What this scope's row says is over it — raw, or `null`. */
  getRoof(): RoofSpec | null;
  setRoof(value: RoofSpec | null): void;
  /** What is over a scope of this KIND; `null` = undeclared. */
  roofDefaults(): RoofSpec | null;
  /**
   * ⭐ The walls and the roof as resolved, with the legacy biome
   * discriminator answering for a scope whose roof is undeclared.
   */
  construction(): Construction;
  /** ⭐⭐ What is over and around this place — see {@link Exposure}. */
  exposure(): Exposure;
  /** ⭐ The sun through a transparent face, W, at game-time `atS`. */
  solarGainW(atS: number): number;
  /** ⭐ What this scope would settle at for a given outside, at `atS`. */
  envelopeSteadyStateK(outsideK: number, atS: number): number | null;

  /**
   * ⭐ The heat flowing INTO this scope, W, were its air at `interiorK` at
   * game-time `atS`, with nothing driving it: the fabric and the open
   * doors from outside, and the occupants' and neighbors' budget. What a
   * thermostat must remove to hold `interiorK` — `ClimateControlMixin`'s
   * duty reads it (power-utility D5). Negative: the scope is losing heat.
   * `null` when no envelope applies.
   */
  envelopeLeakW(interiorK: number, atS: number): number | null;

  envelopeApplies(): boolean;

  /**
   * Integrate the envelope forward to now. Sync, reconcile-on-read, and
   * **no far-past guard** — a room left overnight IS cold in the
   * morning, which is the opposite of a body, whose absence is a
   * logout rather than a fact about the world.
   */
  reconcileEnvelope(): void;

  /**
   * ⭐ This scope's air temperature over `[fromS, toS]` as a trajectory —
   * what a body inside drifts toward (a {@link TemperatureTrajectory}
   * publisher). Reconstructed from the envelope's breakpoint ring.
   */
  temperatureTrajectory(fromS: number, toS: number): Piecewise;

  /**
   * ⭐ `@hook` A driven heat term (W) folded into the envelope budget, at
   * the current interior temperature and the segment's supply state; `0`
   * unless a cooler/heater drives this scope (`ClimateControlMixin`).
   */
  envelopeDriveW(interiorK: number, powered: boolean): number;

  /** ⭐ The setpoint a driven scope clamps toward, else `null`. */
  climateSetpointK(): number | null;

  /**
   * ⭐⭐ The temperature this scope would settle at for a given outside,
   * at `atS` — THE steady-state formula the envelope integrates toward
   * (storage-and-ice D5): `(U·T_out + ΣfixedW + driveW + ΣG·anchor) /
   * (U + ΣG)` over its occupants' {@link RoomHeatExchange}s, clamped by a
   * driven scope's setpoint. `null` when no envelope applies.
   */
  envelopeSteadyStateK(outsideK: number, atS: number): number | null;

  /**
   * The scope's own temperature (K), or `null` when no envelope
   * applies or its outside was never seeded. Sync: the thermal
   * reconcile reads it on the hot path.
   */
  envelopeTemperatureSync(): number | null;

  /** How many exterior openings currently stand open. */
  openExteriorOpenings(): number;

  /** The room's temperature as last integrated, WITHOUT integrating. */
  envelopeTemperatureLast(): number | null;
  /** ⭐ How much warmer what stands in this room keeps it, K, or `null` (cast-in-winter W2). */
  occupantWarmingK(): number | null;

  /**
   * ⭐ **This space's own air, synchronously, in K** — the authored
   * override when a row states one (a cellar at 279 K, a cave), else
   * the last integrated envelope, else `null` for a space that simply
   * takes the chain's word for it.
   *
   * A getter over the two fields that already exist, so a reader can
   * ask *how cold is it in here* without reaching into
   * `_temperature` — which is a field, and fields are not the
   * contract between Stuff. Sync because the archetype read and the
   * thermal reconcile both ask on a hot path.
   */
  getOwnTemperatureK(): number | null;

  /** Why the room is the temperature it is — what `feel` says out loud. */
  envelopeCause(): {
    insideK: number;
    outsideK: number;
    heatInputW: number;
    openings: number;
    enclosureMaterialPath: string;
    hottestSource: string | null;
    /** The sun through its transparent faces right now, W. */
    solarW: number;
    /** The warmest enclosed neighbor warmer than this room. */
    warmestNeighbor: string | null;
  } | null;

  /** The room's heat-loss coefficient and heat capacity, or `null`. */
  envelopeCoefficients(): {
    uWperK: number;
    capacityJPerK: number;
    enclosure: ResolvedEnclosure;
  } | null;

  /** The room's total heat-loss coefficient, W/K (0 when none applies). */
  envelopeUWperK(): number;

  /** The Material path the envelope resolved to — what `feel` names. */
  envelopeEnclosureMaterialPath(): string;

  /** Runtime state — see the mixin. */
  envelopeTemperatureK: number | null;
  envelopeClockStamp: number;
  envelopeOutsideK: number | null;
  /**
   * ⭐ Hand the envelope the OUTSIDE as a function of game time (water-supply
   * D11), stamped at the async resolve when the outside is the weather's —
   * so an unwatched gap integrates the night's curve, not the read's noon.
   * `null` = the outside is an authored constant (a mine's rock).
   */
  setEnvelopeOutsideCurve(curve: ((atS: number) => number) | null): void;
}

/**
 * ⭐ A scope's two parts, resolved. `declared` is false when the ROOF came
 * from neither the row nor the class hook — the legacy biome
 * discriminator answered, and the scope is an interior `lint:biome-sky`
 * still counts (or an outdoor row, which is never debt).
 */
export interface Construction {
  walls: ResolvedEnclosure;
  roof: ResolvedEnclosure;
  declared: boolean;
}

/**
 * What the fabric ladder resolved to, cached transiently on the host.
 * Every number is read off a `Material` row; none of it is authored as
 * an effect.
 */

export function AtmosphericMixin<
  TBase extends MixinConstructor<Stuff>,
>(Base: TBase) {
  return class AtmosphericMixin extends Base
    implements Atmospheric, Enclosed {
    static _mixinName = 'AtmosphericMixin';

    /**
     * Field-marshaller bindings for the five Quantity-typed bulk
     * fields. The per-detail maps round-trip via standard JSON
     * (`Quantity.toJSON` / `fromJSON`) — `Record<string, Quantity<U>>`
     * serializes natively without a map marshaller.
     */
    static fieldMeta: FieldMeta = {
      _biomePath: { persistent: true, authorable: true, authorPicker: 'Biome', ref: 'identity:constituent' },
      _temperature: { persistent: true, marshaller: QuantityMarshaller.pathFor('K'), authorable: true },
      _pressure: { persistent: true, marshaller: QuantityMarshaller.pathFor('Pa'), authorable: true },
      _humidity: { persistent: true, marshaller: QuantityMarshaller.pathFor('%'), authorable: true },
      _wind: { persistent: true, marshaller: QuantityMarshaller.pathFor('m/s'), authorable: true },
      _gravity: { persistent: true, marshaller: QuantityMarshaller.pathFor('m/s²'), authorable: true },
      _atmosphere: { persistent: true, authorable: true },
      _atmosphereContents: { persistent: true, runtimeState: true },
      _atmosphereStanding: { persistent: true, runtimeState: true },
      _atmosphereContentsStamp: { persistent: true, runtimeState: true, clock: 's' },
      _atmosphereStandingSuppressed: { persistent: true, runtimeState: true },
      _detailTemperatures: { persistent: true, authorable: true },
      _detailPressures: { persistent: true, authorable: true },
      _detailHumidities: { persistent: true, authorable: true },
      _detailWinds: { persistent: true, authorable: true },
      _detailGravities: { persistent: true, authorable: true },
      _detailAtmospheres: { persistent: true, authorable: true },
      _weatherPin: { persistent: true, authorable: true },
      enclosure: { persistent: true, authorable: true, ref: 'identity:constituent' },
      roof: { persistent: true, authorable: true, ref: 'identity:constituent' },
      envelopeTemperatureK: { persistent: true, runtimeState: true },
      envelopeClockStamp: { persistent: true, runtimeState: true, clock: 's' },
      envelopeOutsideK: { persistent: true, runtimeState: true },
      envelopeLog: { persistent: true, runtimeState: true },
    };

    // ---------- storage ----------

    /** Authored biome reference (identity ref, a path string). */
    public _biomePath: string | null = null;
    /** Local room-scope temperature override; `null` falls through the chain. */
    public _temperature: Quantity<'K'> | null = null;
    /** Local room-scope pressure override; `null` falls through the chain. */
    public _pressure: Quantity<'Pa'> | null = null;
    /** Local room-scope humidity override; `null` falls through the chain. */
    public _humidity: Quantity<'%'> | null = null;
    /** Local room-scope wind override; `null` falls through the chain. */
    public _wind: Quantity<'m/s'> | null = null;
    /** Local room-scope gravity override; `null` falls through the chain. */
    public _gravity: Quantity<'m/s²'> | null = null;
    /** Local room-scope atmosphere override; `null` falls through the chain. */
    public _atmosphere: string | null = null;

    /**
     * ⭐ What this scope's medium carries, as liters per liter. Keyed by
     * **Material template path** — never a kernel tag, so a pack adds a
     * gas by adding a material row.
     */
    public _atmosphereContents: Concentrate[] = [];
    /**
     * ⭐ The restore door for what the air carries (D18, the `setCoats`
     * precedent): every material it cites loads with the room, so a read of
     * the air (smell, humidity) can peek its rows and never loads one.
     * `undefined` when all are live — the runtime case, where the act that
     * put it there loaded the row.
     */
    public set_atmosphereContents(value: Concentrate[] | null): Promise<void> | undefined {
      this._atmosphereContents = Array.isArray(value) ? value : [];
      return MaterialApi.materials().ensureCited(this._atmosphereContents.map((c) => c.type));
    }

    /** Derived standing amounts (a seam's write-through); never decay. */
    public _atmosphereStanding: Concentrate[] = [];
    /**
     * The restore door for the standing gases, the twin of
     * {@link set_atmosphereContents}: a mine's firedamp (`Working` writes it)
     * persists here, and every reader of the air (the ignition check, the
     * smell, a reading) peeks its material. ⚠ Before 2026-12-06 there was no
     * door (soak lane census), so after a restart the gas was cold until
     * something else loaded it, and a firedamp check could skip silently.
     */
    public set_atmosphereStanding(value: Concentrate[] | null): Promise<void> | undefined {
      this._atmosphereStanding = Array.isArray(value) ? value : [];
      return MaterialApi.materials().ensureCited(this._atmosphereStanding.map((c) => c.type));
    }
    /**
     * Game-time (s) of the last contents decay. ⚠ `-1` is unseeded, NOT
     * `0`: game-time zero is a legal instant — it is the first instant of
     * a fresh world — and a `0` sentinel makes the decay silently never
     * run there, because every read re-seeds the stamp it is comparing
     * against. The shipped `Burner` fuel clock has the same `0` sentinel
     * and the same latent hole; this one is written right.
     */
    public _atmosphereContentsStamp = UNSTAMPED;
    /** Per-material game-time (s) a drawn-off standing amount ramps back by. */
    public _atmosphereStandingSuppressed: Record<string, number> = {};

    /** Per-detail temperature overrides. */
    public _detailTemperatures: Record<string, Quantity<'K'>> = {};
    /** Per-detail pressure overrides. */
    public _detailPressures: Record<string, Quantity<'Pa'>> = {};
    /** Per-detail humidity overrides. */
    public _detailHumidities: Record<string, Quantity<'%'>> = {};
    /** Per-detail wind overrides. */
    public _detailWinds: Record<string, Quantity<'m/s'>> = {};
    /** Per-detail gravity overrides. */
    public _detailGravities: Record<string, Quantity<'m/s²'>> = {};
    /** Per-detail atmosphere overrides. */
    public _detailAtmospheres: Record<string, string> = {};

    /** Scope-tier authored weather pin (`{type,mode}` or null). */
    public _weatherPin: WeatherPin | null = null;

    // ---------- the envelope (D3b) ----------

    /** The scope's own air temperature (K); `null` until first seeded. */
    public envelopeTemperatureK: number | null = null;
    /** Game-time (s) of the last envelope integration; 0 = unseeded. */
    public envelopeClockStamp = 0;
    /** What it is drifting TOWARD (K) — stamped at the async resolve. */
    public envelopeOutsideK: number | null = null;
    /**
     * ⭐ The outside as a function of game time, when it is the weather's
     * (water-supply D11). Transient: re-stamped at every async resolve; a
     * room never resolved since boot integrates against the scalar.
     */
    private _envelopeOutsideCurve: ((atS: number) => number) | null = null;

    public setEnvelopeOutsideCurve(curve: ((atS: number) => number) | null): void {
      this._envelopeOutsideCurve = curve;
    }
    /**
     * ⭐ The scope air's breakpoint ring, backing
     * {@link temperatureTrajectory}. Runtime state like the envelope
     * scalars (a reboot loses the history — plan F2).
     */
    public envelopeLog: Breakpoint[] = [];
    /**
     * The resolved fabric, cached transiently. A convenience, not a
     * necessity: the material lookup is a sync registry read, so a cold
     * cache costs one lookup rather than correctness.
     */
    private _resolvedEnclosure: ResolvedEnclosure | null = null;

    /**
     * What this place says it is built of, without authoring anything
     * else. `null` — the ordinary case — falls through to
     * {@link enclosureDefaults}.
     */
    protected enclosure: EnclosurePartSpec | null = null;

    /**
     * What this place says is over it — one layer, a list outermost
     * first, or `none`. `null` — today's ordinary case — is UNDECLARED:
     * the legacy biome discriminator answers (see {@link construction}).
     * Authored-only: never runtime state.
     */
    protected roof: RoofSpec | null = null;

    /** Transient: the resolved roof. */
    private _resolvedRoof: ResolvedEnclosure | null = null;
    /** Transient: the last {@link exposure}, and what it was built against. */
    private _exposure: Exposure | null = null;
    private _exposureKey = '';
    private _exposureHead = '';
    private _exposureCheckedMs = 0;

    /** ⭐ The RAW authored form — a contract with the repair build. */
    public getEnclosure(): EnclosurePartSpec | null {
      return this.enclosure;
    }
    public setEnclosure(value: EnclosurePartSpec | null): void {
      this.enclosure = value;
      this._resolvedEnclosure = null;
      this._resolvedRoof = null;
      this._exposure = null;
    }

    /** ⭐ The RAW authored form — a contract with the repair build. */
    public getRoof(): RoofSpec | null {
      return this.roof;
    }
    public setRoof(value: RoofSpec | null): void {
      this.roof = value;
      this._resolvedRoof = null;
      this._exposure = null;
    }

    /**
     * What is over a scope of this KIND when its row says nothing.
     * `null` here: a `Location` that authors no `roof:` is undeclared.
     *
     * @hook A `Vessel` answers its own material when it declares an
     *   interior, and `'none'` when it does not.
     */
    public roofDefaults(): RoofSpec | null {
      return null;
    }

    /**
     * ⭐ A roof of what this place is walled in — its authored wall layers,
     * or the class's wall default when it authors none. What a ROOM's
     * `roofDefaults()` answers (`Room`, `PersistentRoom`): the answer the
     * legacy biome reading gave every interior, said by the class.
     */
    protected roofOverWalls(): RoofSpec {
      const walls = this.getEnclosure();
      return walls === null || walls === 'none' ? {} : walls;
    }

    /**
     * What a scope of this KIND is built of, when its row says nothing.
     *
     * @hook Override where the class knows its own construction — a
     *   cellar cut into rock, a glasshouse, a tent, a ship's hull, or a
     *   `Vessel`, which IS matter and answers with its own material.
     *   The row still wins: a `fabric:` on the row beats this, and this
     *   beats the universe default.
     */
    public enclosureDefaults(): EnclosureDefaults | 'none' {
      return {
        materialPath: BiomeApi.defaultEnclosureMaterial(),
        thicknessM: envelopeDial(
          AppSettingKeys.enclosureDefaultThicknessM,
          0.3,
        ),
      };
    }
    /**
     * ⚠⚠ **Reentry guard, and it is load-bearing.**
     *
     * `reconcileEnvelope` walks the room's contents asking each
     * `SpaceHeating` source for its output. `spaceHeatOutputW()` asks
     * `isLit()`, which runs `reconcileBurnerFuel()`, whose burnout
     * edge calls `restampHeated()` → `ThermalMixin.restamp()` →
     * `effectiveAmbient()` → `BiomeApi.resolveTemperatureFor(container)`
     * → **this room's envelope again**.
     *
     * `ThermalMixin` has had `_thermalReconciling` for exactly this
     * reason; the envelope needed its own. Found by the drive, as a
     * `feel` in the cookhouse that never answered — thirty seconds of
     * a socket going round a ring of four subsystems, each of which is
     * individually correct.
     */
    private _envelopeReconciling = false;

    // ---------- biome reference ----------

    /**
     * The biome this place cites — loaded with the place (`_biomePath` is a
     * constituent; its parents load by `extends:`). Read cold, it throws
     * naming the path (load-on-use W7): a place under a biome nothing
     * loaded is an engine defect, never a place with no sky.
     */
    public getBiome(): Biome | null {
      if (this._biomePath === null) return null;
      const biome = BiomeApi.findByPath(this._biomePath);
      if (!biome) throw new DocumentNotResidentError('biome', this._biomePath);
      return biome;
    }

    public setBiome(value: Biome | null): void {
      if (value === null) {
        this._biomePath = null;
        return;
      }
      const path = value.getTemplatePath();
      this._biomePath = path ?? null;
    }

    // ---------- temperature ----------

    public async getTemperature(detailKey?: string): Promise<Quantity<'K'>> {
      const self = this as unknown as Stuff;
      return BiomeApi.resolveTemperatureFor(self, detailKey);
    }
    public setTemperature(
      value: Quantity<'K'> | null,
      detailKey?: string,
    ): void {
      if (detailKey !== undefined) {
        if (value === null) {
          delete this._detailTemperatures[detailKey];
          return;
        }
        assertQuantity(value, 'K', 'temperature');
        this._detailTemperatures[detailKey] = value;
        return;
      }
      if (value === null) {
        this._temperature = null;
        this.restampThermalContents();
        return;
      }
      assertQuantity(value, 'K', 'temperature');
      this._temperature = value;
      // Ambient shift in place (Step 1.6 trigger 2): fan-out a re-stamp
      // over the scope's Thermal contents so each freezes-and-continues
      // toward the new ambient. Load-bearing under the cached-ambient
      // model — with no lazy read, nothing would otherwise pick the
      // change up. Room-scope only; per-detail shifts are rare and the
      // detail-keyed contents aren't enumerable here.
      this.restampThermalContents();
    }

    /**
     * ⭐ What is IN this scope's air — the things a heat source, a
     * re-stamp fan-out and the envelope's heat sum walk.
     *
     * The default is the host's contents when it is a `Container` (every
     * `Location` and `Vessel`), and nothing otherwise. The widening to
     * `MixinConstructor<Stuff>` is a claim about every Atmospheric
     * composer — none may assume `getContents()` on `this` — and this is
     * the one seam that says where a scope's occupants are.
     *
     * @hook Override where the class's air is a PLACEMENT rather than a
     *   containment (none ships: `Chamber` is a Container since size and
     *   carrying W9, so its occupants are its contents). Never branch on
     *   `isPlacing` here: the class whose air is a placement is the class
     *   that says so.
     */
    protected occupants(): readonly Stuff[] {
      const self = this as unknown as Stuff;
      const here = MixinApi.isContainer(self) ? self.getContents() : [];
      const o = this._occupancyEdge;
      if (o === null) return here;
      return o.kind === 'arriving' ? here.filter((s) => s !== o.thing) : [...here, o.thing];
    }

    /**
     * ⭐ An arrival or a departure that exchanges heat with the room is a
     * BREAKPOINT (cast-in-winter D5): the room is brought current up to now
     * with the occupants it had DURING the gap — the arrival excluded, the
     * departure still counted — so a byre warms from the moment the herd
     * comes in, not from whenever it is next read. Transient.
     */
    private _occupancyEdge: { kind: 'arriving' | 'leaving'; thing: Stuff } | null = null;

    /** Reconcile up to now over an occupancy edge (D5); a no-op for what exchanges no heat. */
    private reconcileAcrossEdge(kind: 'arriving' | 'leaving', thing: Stuff): void {
      const ex = (thing as unknown as { roomHeatExchange?: unknown }).roomHeatExchange;
      if (typeof ex !== 'function') return;
      if (!this.envelopeApplies() || this._envelopeReconciling) return;
      this._occupancyEdge = { kind, thing };
      try {
        this.reconcileEnvelope();
      } finally {
        this._occupancyEdge = null;
      }
    }

    public onContainableAdded(thing: Stuff & Containable, from?: Stuff | null): void {
      const sup = (Base.prototype as { onContainableAdded?: (t: Stuff & Containable, f?: Stuff | null) => void }).onContainableAdded;
      if (typeof sup === 'function') sup.call(this, thing, from);
      this.reconcileAcrossEdge('arriving', thing);
      // ⭐ Somebody watching arrived (cast-in-winter D9): everyone already
      // here is brought current — the honest state the physics puts them
      // in — and starts what it runs while watched.
      const arrival = thing as unknown as Stuff;
      if (MixinApi.isSensor(arrival) && MixinApi.isHasInteractive(arrival) && arrival.hasLiveSession()) {
        for (const occupant of this.occupants()) {
          // A body, not every thing: a chair has nothing to bring current.
          if (occupant === arrival || !MixinApi.isAttended(occupant)) continue;
          occupant.comeIntoView();
        }
      }
    }

    public onContainableRemoved(thing: Stuff & Containable, to?: Stuff | null): void {
      const sup = (Base.prototype as { onContainableRemoved?: (t: Stuff & Containable, d?: Stuff | null) => void }).onContainableRemoved;
      if (typeof sup === 'function') sup.call(this, thing, to);
      this.reconcileAcrossEdge('leaving', thing);
    }

    /**
     * Fire a re-stamp on every Thermal object directly contained in this
     * scope. Fire-and-forget (the setter is sync; `restamp` is async).
     * A thermal-listens-to-biome witness, not a dependency the other way.
     */
    private restampThermalContents(): void {
      for (const content of this.occupants()) {
        if (MixinApi.isThermal(content)) {
          void content.restamp();
        }
      }
    }

    // ---------- pressure ----------

    public async getPressure(detailKey?: string): Promise<Quantity<'Pa'>> {
      const self = this as unknown as Stuff;
      return BiomeApi.resolvePressureFor(self, detailKey);
    }
    public setPressure(value: Quantity<'Pa'> | null, detailKey?: string): void {
      if (detailKey !== undefined) {
        if (value === null) {
          delete this._detailPressures[detailKey];
          return;
        }
        assertQuantity(value, 'Pa', 'pressure');
        this._detailPressures[detailKey] = value;
        return;
      }
      if (value === null) {
        this._pressure = null;
        return;
      }
      assertQuantity(value, 'Pa', 'pressure');
      this._pressure = value;
    }

    // ---------- humidity ----------

    public async getHumidity(detailKey?: string): Promise<Quantity<'%'>> {
      const self = this as unknown as Stuff;
      return BiomeApi.resolveHumidityFor(self, detailKey);
    }
    public setHumidity(value: Quantity<'%'> | null, detailKey?: string): void {
      if (detailKey !== undefined) {
        if (value === null) {
          delete this._detailHumidities[detailKey];
          return;
        }
        assertQuantity(value, '%', 'humidity');
        this._detailHumidities[detailKey] = value;
        return;
      }
      if (value === null) {
        this._humidity = null;
        return;
      }
      assertQuantity(value, '%', 'humidity');
      this._humidity = value;
    }

    // ---------- wind ----------

    public async getWind(detailKey?: string): Promise<Quantity<'m/s'>> {
      const self = this as unknown as Stuff;
      return BiomeApi.resolveWindFor(self, detailKey);
    }
    public setWind(value: Quantity<'m/s'> | null, detailKey?: string): void {
      if (detailKey !== undefined) {
        if (value === null) {
          delete this._detailWinds[detailKey];
          return;
        }
        assertQuantity(value, 'm/s', 'wind');
        this._detailWinds[detailKey] = value;
        return;
      }
      if (value === null) {
        this._wind = null;
        return;
      }
      assertQuantity(value, 'm/s', 'wind');
      this._wind = value;
    }

    // ---------- gravity ----------

    public async getGravity(detailKey?: string): Promise<Quantity<'m/s²'>> {
      const self = this as unknown as Stuff;
      return BiomeApi.resolveGravityFor(self, detailKey);
    }
    public setGravity(
      value: Quantity<'m/s²'> | null,
      detailKey?: string,
    ): void {
      if (detailKey !== undefined) {
        if (value === null) {
          delete this._detailGravities[detailKey];
          return;
        }
        assertQuantity(value, 'm/s²', 'gravity');
        this._detailGravities[detailKey] = value;
        return;
      }
      if (value === null) {
        this._gravity = null;
        this._gravityMemo = null;
      } else {
        assertQuantity(value, 'm/s²', 'gravity');
        this._gravity = value;
        this._gravityMemo = value.rawValue();
      }
      // ⭐ Pressed in, or it leaves (D5): what is not held drifts the moment
      // nothing presses it — every container here, one level down.
      this.reconcilePressingHere();
    }

    /** The memo {@link gravityNow} reads; `null` = not resolved yet. */
    private _gravityMemo: number | null = null;
    private _gravityResolving = false;

    public gravityNow(): Quantity<'m/s²'> {
      if (this._gravity !== null) return this._gravity;
      if (this._gravityMemo === null) this.resolveGravityMemo();
      return Quantity.of(this._gravityMemo ?? STANDARD_GRAVITY_MS2, 'm/s²');
    }

    /** Resolve the chain once, in the background; the memo answers meanwhile. */
    private resolveGravityMemo(): void {
      if (this._gravityResolving) return;
      this._gravityResolving = true;
      this.getGravity()
        .then((g) => {
          this._gravityMemo = g.rawValue();
        })
        .catch(() => {
          /* no chain yet (a unit world): standard gravity stands */
        })
        .finally(() => {
          this._gravityResolving = false;
        });
    }

    /**
     * Ask this scope (when it holds things) and every container it holds to
     * settle what is no longer pressed in. Synchronous; a refusal to move
     * leaves a thing where it is.
     */
    private reconcilePressingHere(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isContainer(self)) return;
      try {
        self.reconcilePressing();
        for (const c of self.getContents()) {
          if (MixinApi.isContainer(c)) c.reconcilePressing();
        }
      } catch (err) {
        console.warn('Atmospheric.setGravity: pressing failed:', err);
      }
    }

    // ---------- atmosphere ----------

    /**
     * ⚠⚠ **The scope's own override, synchronously — and deliberately
     * NOT the resolved atmosphere.**
     *
     * `getAtmosphere` walks outward through `BiomeApi` and is
     * therefore **async**, while the three propagation walks that need
     * this are synchronous all the way up to `signalAt` returning a
     * `Light`. So they read the raw field, and the honest consequence
     * — recorded here rather than in three copies of the same comment
     * — is that **a biome-default vacuum room does not block sound or
     * smell**: a whistle carries through it. Only a room with
     * `atmosphere: vacuum` authored on itself blocks.
     *
     * Closing that gap means making the whole acoustic walk async,
     * which is a shared change across all three modalities and is
     * deferred. What is NOT deferred is having one copy of it: this
     * method replaces three identical private `inlineAtmosphere`
     * helpers (`HearingModality`, `SmellModality`, `AudienceGather`),
     * where the v1 limitation was annotated "shared verbatim" in two
     * of them — a comment admitting the duplication while making
     * another copy of it.
     */
    public getInlineAtmosphere(): string | null {
      const atmos = this._atmosphere;
      return typeof atmos === 'string' && atmos.length > 0 ? atmos : null;
    }

    public atmosphereBlocks(): boolean {
      return this.getInlineAtmosphere() === 'vacuum';
    }

    public async getAtmosphere(detailKey?: string): Promise<string> {
      const self = this as unknown as Stuff;
      return BiomeApi.resolveAtmosphereFor(self, detailKey);
    }
    /**
     * ⚠ **Fails loud on an unknown tag.** The four per-tag tables in
     * `BiomeLogic` are the medium's physics, and `densityOf` /
     * `conductivityOf` / `breathableOf` all THROW on a tag they do not
     * know — so a row authoring `atmosphere: mythium` used to install
     * fine and then take the thermal read down at the first person who
     * walked in. The applier does not catch a setter's throw, so the
     * row now fails its own hydration and the pack install names it.
     */
    public setAtmosphere(value: string | null, detailKey?: string): void {
      if (value !== null && !BiomeApi.isKnownAtmosphere(value)) {
        throw new TypeError(
          `setAtmosphere: unknown atmosphere tag '${value}'. The medium's ` +
            `physics (density, conductivity, breathability, contaminant) is ` +
            `a closed per-tag table in BiomeLogic; add the tag there, or ` +
            `author what the air CARRIES as a material instead.`,
        );
      }
      if (detailKey !== undefined) {
        if (value === null) {
          delete this._detailAtmospheres[detailKey];
          return;
        }
        this._detailAtmospheres[detailKey] = value;
        return;
      }
      const changed = this._atmosphere !== value;
      this._atmosphere = value;
      // ⭐⭐ The air changed: tell whoever is breathing it (respiration-slate
      // § 2, decided; organism-biology D17). Every respiring occupant one
      // containment level deep reassesses — fire-and-forget, each caught,
      // the `onMoved` shape. Not a scheduler, not a poll: a room whose air
      // never changes costs nothing.
      if (changed) this.tellTheBreathers();
    }

    /** Each respiring occupant reassesses its breath (D17); a failure is said, never thrown. */
    private tellTheBreathers(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isContainer(self)) return;
      for (const occupant of self.getContents()) {
        if (!MixinApi.isRespiration(occupant)) continue;
        void occupant.reassess().catch((err: unknown) => {
          console.error(`Atmospheric: ${occupant.getPresentation()} could not reassess its breath`, err);
        });
      }
    }

    // ---------- what the medium carries (the fire build) ----------

    public getAtmosphereContents(): Concentrate[] {
      const self = this as unknown as Stuff;
      return BiomeApi.resolveAtmosphereContentsFor(self);
    }

    /**
     * ⭐ The volume this scope's medium occupies, in liters, or `null`
     * when it has none. The SAME discriminator the envelope uses
     * (`getVolume()`): a plain `Location` derives no
     * volume, so nothing accumulates in them — an off-stage parking
     * room is not a place, and the geometry already says so.
     */
    private mediumLiters(): number | null {
      const v = this.getVolume();
      if (v === null) return null;
      const m3 = v.rawValue();
      return m3 > 0 ? m3 * 1000 : null;
    }

    public addAtmosphereContent(materialPath: string, liters: number): number {
      if (!(liters > 0)) return 0;
      const volumeL = this.mediumLiters();
      if (volumeL === null) return 0;
      // Open to the sky: it goes up, and that is the whole lesson of
      // running a fire outdoors. An open top or no walls holds nothing:
      // it is the outside air.
      if (!this.exposure().holdsAir()) return 0;
      this.reconcileAtmosphereContents();
      const headroom = Math.max(0, 1 - this.contentsSum());
      const wanted = liters / volumeL;
      const applied = Math.min(wanted, headroom);
      if (!(applied > 0)) return 0;
      const existing = this._atmosphereContents.find(
        (c) => c.type === materialPath,
      );
      if (existing) existing.amount += applied;
      else this._atmosphereContents.push({ type: materialPath, amount: applied });
      return applied * volumeL;
    }

    public drawAtmosphereContent(materialPath: string, liters: number): number {
      const volumeL = this.mediumLiters();
      if (volumeL === null || !(liters > 0)) return 0;
      this.reconcileAtmosphereContents();
      let remaining = liters / volumeL;
      let taken = 0;
      const accumulated = this._atmosphereContents.find(
        (c) => c.type === materialPath,
      );
      if (accumulated) {
        const t = Math.min(accumulated.amount, remaining);
        accumulated.amount -= t;
        remaining -= t;
        taken += t;
      }
      const standing = this._atmosphereStanding.find(
        (c) => c.type === materialPath,
      );
      if (standing && remaining > 0) {
        const t = Math.min(standing.amount, remaining);
        standing.amount -= t;
        taken += t;
        // A drawn-off standing amount is suppressed and ramps back —
        // the reservoir is still there, the heading in front of you is
        // not full of it any more.
        const now = atmosphereNowSeconds();
        if (now !== null) this._atmosphereStandingSuppressed[materialPath] = now;
      }
      this._atmosphereContents = this._atmosphereContents.filter(
        (c) => c.amount > CONTENT_EPSILON,
      );
      return taken * volumeL;
    }

    public setAtmosphereStanding(materialPath: string, fraction: number): void {
      if (this.mediumLiters() === null) return;
      const wanted = Math.max(0, Math.min(1, fraction));
      const scaled = wanted * this.standingRamp(materialPath);
      const existing = this._atmosphereStanding.find(
        (c) => c.type === materialPath,
      );
      if (scaled <= CONTENT_EPSILON) {
        if (existing) {
          this._atmosphereStanding = this._atmosphereStanding.filter(
            (c) => c.type !== materialPath,
          );
        }
        return;
      }
      if (existing) existing.amount = scaled;
      else this._atmosphereStanding.push({ type: materialPath, amount: scaled });
    }

    /**
     * How much of a standing amount is back, 0..1 — a linear ramp over
     * `atmosphere.standingRebuildS` since it was last drawn off.
     */
    private standingRamp(materialPath: string): number {
      const drawnAt = this._atmosphereStandingSuppressed[materialPath];
      if (drawnAt === undefined) return 1;
      const now = atmosphereNowSeconds();
      if (now === null) return 1;
      const window = envelopeDial(
        AppSettingKeys.atmosphereStandingRebuildS,
        7200,
      );
      if (!(window > 0)) return 1;
      const elapsed = now - drawnAt;
      if (elapsed <= 0) return 0;
      if (elapsed >= window) {
        delete this._atmosphereStandingSuppressed[materialPath];
        return 1;
      }
      return elapsed / window;
    }

    /** Everything the medium carries, accumulated + standing, as a fraction. */
    private contentsSum(): number {
      let sum = 0;
      for (const c of this._atmosphereContents) sum += Math.max(0, c.amount);
      for (const c of this._atmosphereStanding) sum += Math.max(0, c.amount);
      return sum;
    }

    public reconcileAtmosphereContents(): void {
      // ⭐ A walk holding the world still reads the air AS BANKED (D18): the
      // smell fold reads every room it passes and must write none of them.
      if (ExecutionContextApi.worldHeldStill) return;
      const now = atmosphereNowSeconds();
      if (now === null) return;
      if (this._atmosphereContentsStamp === UNSTAMPED) {
        this._atmosphereContentsStamp = now;
        return;
      }
      const elapsed = now - this._atmosphereContentsStamp;
      if (elapsed <= 0) return;
      this._atmosphereContentsStamp = now;
      if (this._atmosphereContents.length === 0) return;
      const ach = this.airChangesPerHour();
      if (!Number.isFinite(ach)) {
        this._atmosphereContents = [];
        return;
      }
      if (!(ach > 0)) return;
      // Exponential: one air change replaces 1/e of what is in here.
      const factor = Math.exp(-(ach * elapsed) / 3600);
      for (const c of this._atmosphereContents) c.amount *= factor;
      this._atmosphereContents = this._atmosphereContents.filter(
        (c) => c.amount > CONTENT_EPSILON,
      );
    }

    /**
     * ⭐⭐ **Air changes per hour, derived from the enclosure** — the
     * replacement for the authored `'air'` Reserve, which was on eight
     * rows and inert on four of them.
     *
     * Under the sky it is `Infinity`: nothing accumulates outdoors.
     * Otherwise each exterior opening is worth `achPerOpening`, each
     * open INTERIOR opening a quarter of that, and a shut box still
     * leaks at `achLeak` — so a sealed cellar smothers a fire slowly
     * and a room with the door open never does.
     *
     * ⚠ Interior openings count here and NOT in `openExteriorOpenings`
     * (the envelope's, which is deliberately room-to-outside only). A
     * room's air mixes with the next room's long before its heat does.
     */
    public getAir(): Evaporation {
      return BiomeApi.airFor(this as unknown as Stuff);
    }

    public airChangesPerHour(): number {
      // ⭐ An awning or a lavoir does not hold gas like a shut room.
      if (!this.exposure().holdsAir()) return Infinity;
      const { exterior, interior } = this.openingsByKind();
      const perOpening = envelopeDial(AppSettingKeys.fireAirAchPerOpening, 4);
      const perInterior = envelopeDial(AppSettingKeys.fireAirAchInterior, 1);
      const leak = envelopeDial(AppSettingKeys.fireAirAchLeak, 0.1);
      return exterior * perOpening + interior * perInterior + leak;
    }

    /**
     * The open doorways out of here, split by whether the far side is
     * outside this scope's envelope.
     */
    private openingsByKind(): { exterior: number; interior: number } {
      const self = this as unknown as Stuff;
      if (!MixinApi.isExitable(self)) return { exterior: 0, interior: 0 };
      let exterior = 0;
      let interior = 0;
      // ⭐ The five guards are `ExitableMixin.getObviousNeighbors`'
      // now — this file's own comment said they were copied from the
      // light walk, which is the whole argument for not having a copy.
      // `open`: an opening is a doorway you can stand in, so a way with
      // a door counts when the door is open (a window never does).
      for (const { dest } of self.getObviousNeighbors({ through: 'open' })) {
        if (this.isThreshold(dest)) exterior += 1;
        else interior += 1;
      }
      // ⭐ Onto a place that does not stand, this place's own building says:
      // a way to one of its rooms is inside it, and any other leaves it. A
      // place in no building cannot say, and counts no opening there.
      const { structure } = this.exposure();
      if (structure !== null) {
        for (const exit of self.getUnstoodWays({ through: 'open' })) {
          if (structure.hasMember(exit.getDestinationTemplatePath()!)) interior += 1;
          else exterior += 1;
        }
      }
      return { exterior, interior };
    }

    public airShare(): number {
      const self = this as unknown as Stuff;
      return BiomeApi.airShareOf(
        BiomeApi.resolveAtmosphereContentsFor(self),
      );
    }

    // ---------- weather pin (scope tier) ----------

    public getWeatherPin(): WeatherPin | null {
      return this._weatherPin;
    }
    public setWeatherPin(value: WeatherPin | null): void {
      SecurityApi.assertNotFromEval(
        'setWeatherPin',
        'testharness weather-pin <kind>',
      );
      this._weatherPin = value;
    }

    // ────────────────── the envelope (envelope build) ──────────────────
    // ---------- the envelope (D3b) ----------

    /**
     * ⭐⭐ Does this scope hold a state different from its outside?
     *
     * Three conditions, and every one of them is the geometry or the
     * author answering rather than a guard:
     *
     *  - **It has a volume.** A plain `Location` derives nothing, so it
     *    returns `null` and gets no envelope — the geometry says so, with
     *    no special case anywhere.
     *  - **It authors no own `_temperature`.** That is the EXCEPTION
     *    mechanism (a cellar, a cave — somewhere the same all year) and
     *    it wins outright. `lint:envelope` keeps a curated list of every
     *    row that uses it, with a reason each.
     *  - **It is not open to the sky.** A yard IS the outside; giving it
     *    an envelope would have it drift toward itself.
     */
    public envelopeApplies(): boolean {
      if (this.getVolume() === null) return false;
      if (this._temperature !== null) return false;
      return this.exposure().holdsAir();
    }

    /**
     * ⭐ How many exterior openings stand open right now.
     *
     * An obvious exit whose destination is open to the sky, and which
     * is either doorless or has its door open. ⚠ Interior openings
     * count for NOTHING: this build narrows thermal.md's ventilation
     * non-goal to **room-to-outside only**, and rooms still do not mix
     * air with each other as a general mechanism.
     */
    public openExteriorOpenings(): number {
      return this.openingsByKind().exterior;
    }

    /**
     * ⭐⭐⭐ **Is the far side of this doorway OUTSIDE my envelope?** —
     * the threshold test, named, because it is a threshold test.
     *
     * Today's answer is *the far side is open to the sky*, and it is the
     * only answer available: **there is no structure tier**, so a
     * controlled atmosphere starts and stops at one room and "outside"
     * can only mean "outdoors". It is right for every shipped case — a
     * shop onto a street, a stockroom behind a shop — and
     * `structure-slate` names the two it gets wrong:
     *
     *  - a **glazed atrium** is indoors, so this reads its doorways as
     *    interior while the building really does leak into it;
     *  - conversely a `SkyExposedBiome` atrium *inside* a building reads
     *    as outdoors, so every door onto it leaks the whole building to
     *    a room that is under a roof;
     *  - a door between two **terraced** buildings reads as interior
     *    when it is a party threshold.
     *
     * ⭐ The principled form is the slate's, and it is one line:
     * `structureOf(this) !== structureOf(far)`. **This method is the
     * attach point** — a structure tier replaces its body and nothing
     * else in the envelope changes.
     *
     * @hook Override where a class knows its own boundary before the
     *   tier exists. Keep it CHEAP: `openExteriorOpenings` calls it once
     *   per obvious exit on a read that sits on the thermal hot path.
     */
    protected isThreshold(far: Stuff): boolean {
      // ⭐ The far side holds no air of its own — a street, a yard, an
      // awning. An enclosed neighbor is interior whether or not it is
      // of the same structure (a party threshold couples nothing yet).
      const e = BiomeApi.exposureOf(far);
      return e === null ? false : !e.holdsAir();
    }

    /**
     * Resolve what this place is built of — **two rungs, and the second
     * always answers**:
     *
     *   1. the scope's own `fabric:` spec;
     *   2. its class's {@link enclosureDefaults} hook, whose terminal here
     *      is the universe default (the root biome's `_enclosureMaterial`), and which
     *      a `Vessel` overrides with its own material because it IS
     *      matter.
     *
     * ⚠⚠ It was four rungs reached through a cast until review
     * (2026-09-24). Two of them — the `Location`'s spec and the
     * `Vessel`'s material — were only optional *because the members sat
     * on hosts this mixin composes inside of*, so it could not see them.
     * Moving the fabric onto the mixin that consumes it made rung 3 a
     * `Vessel` override and rung 4 the hook's own terminal, and the
     * three `?.` reaches went with them. ⭐ The tell was the cast: a
     * mixin narrowing its own `this` is the host being wrong.
     *
     * ⚠ A material whose row authors no `thermalConductivity` reads
     * **zero**, which is an infinite insulator — silently. That is why
     * `lint:envelope` clause (b) refuses a `fabric.material` naming a
     * row that does not conduct, and why the floor here is a small
     * positive number rather than the raw read.
     */
    public resolveEnclosure(): ResolvedEnclosure {
      if (this._resolvedEnclosure !== null) return this._resolvedEnclosure;
      const resolved = this.resolvePart(
        this.getEnclosure(),
        this.enclosureDefaults(),
      );
      this._resolvedEnclosure = resolved;
      return resolved;
    }

    /**
     * Resolve one part — a single layer, a list outermost first, or
     * `none` — falling back to `defaults` for anything a layer leaves
     * out. ⭐ The flat fields describe the INNERMOST layer.
     */
    private resolvePart(
      spec: EnclosurePartSpec | null,
      defaults: EnclosureDefaults | 'none',
    ): ResolvedEnclosure {
      const base =
        defaults === 'none' ? AtmosphericMixin.universeEnclosure() : defaults;
      const effective: EnclosurePartSpec =
        spec ?? (defaults === 'none' ? 'none' : {});
      if (effective === 'none') {
        const skin = AtmosphericMixin.resolveLayer({}, base);
        return {
          ...skin,
          layers: [],
          none: true,
          resistanceM2KW: 0,
          transmittance: 1,
        };
      }
      const specs: readonly EnclosureSpec[] = Array.isArray(effective)
        ? effective
        : [effective as EnclosureSpec];
      const layers = (specs.length > 0 ? specs : [{}]).map((l) =>
        AtmosphericMixin.resolveLayer(l, base),
      );
      const inner = layers[layers.length - 1] as ResolvedLayer;
      return {
        ...inner,
        layers,
        none: false,
        resistanceM2KW: layers.reduce((r, l) => r + l.thicknessM / l.kWmK, 0),
        transmittance: layers.reduce((t, l) => t * l.transmittance, 1),
      };
    }

    /** One layer off its `Material` row. */
    private static resolveLayer(
      spec: EnclosureSpec,
      defaults: EnclosureDefaults,
    ): ResolvedLayer {
      const materialPath = spec.material ?? defaults.materialPath;
      const authored =
        typeof spec.thicknessM === 'number'
          ? spec.thicknessM
          : defaults.thicknessM;
      const thicknessM = authored > 0 ? authored : 0.3;
      // Every layer's material loads with what names it (load-on-use W8): an
      // authored layer is a constituent of the place, the default is the
      // root biome's, a class's own is its row's field — cold is loud.
      const material = materialPath ? MaterialApi.materials().need(materialPath) : null;
      // ⭐ Beer–Lambert (D5): e^(−α·t); a material with no α is opaque.
      const alpha =
        material !== null && MixinApi.hasOptics(material)
          ? material.getLightAbsorption()?.rawValue()
          : undefined;
      return {
        kWmK: Math.max(material?.getThermalConductivity().rawValue() ?? 0, 0.02),
        rhoKgM3: material?.getDensity().rawValue() || 2000,
        cJkgK: material?.getSpecificHeat().rawValue() || 900,
        thicknessM,
        materialPath,
        transmittance:
          typeof alpha === 'number' && alpha >= 0 ? Math.exp(-alpha * thicknessM) : 0,
      };
    }

    /** The universe default — what a part with nothing authored is made of. */
    private static universeEnclosure(): EnclosureDefaults {
      return {
        materialPath: BiomeApi.defaultEnclosureMaterial(),
        thicknessM: envelopeDial(
          AppSettingKeys.enclosureDefaultThicknessM,
          0.3,
        ),
      };
    }

    /** The roof as declared: row → class hook → `null` (undeclared). */
    private resolveDeclaredRoof(): ResolvedEnclosure | null {
      if (this._resolvedRoof !== null) return this._resolvedRoof;
      const spec = this.getRoof() ?? this.roofDefaults();
      if (spec === null) return null;
      this._resolvedRoof = this.resolvePart(spec, this.enclosureDefaults());
      return this._resolvedRoof;
    }

    /**
     * ⭐⭐ The walls and the roof as they stand — and, for a place whose
     * roof is UNDECLARED, the legacy answer exactly as the biome gave it:
     * a sky biome is open (no roof, and no walls unless the row authors
     * them), anything else is its walls' material on five faces.
     *
     * ⚠ The legacy branch is the counted transition (`lint:biome-sky`):
     * at ceiling zero both `Location` defaults become `none` and it goes.
     */
    public construction(): Construction {
      const declaredRoof = this.resolveDeclaredRoof();
      const walls = this.resolveEnclosure();
      if (declaredRoof !== null) {
        return { walls, roof: declaredRoof, declared: true };
      }
      if (AtmosphericMixin.legacySky(this as unknown as Stuff)) {
        const none = this.resolvePart('none', 'none');
        return {
          walls: this.getEnclosure() === null ? none : walls,
          roof: none,
          declared: false,
        };
      }
      const roof = walls.none
        ? this.resolvePart(null, AtmosphericMixin.universeEnclosure())
        : walls;
      return { walls, roof, declared: false };
    }

    /**
     * ⭐⭐⭐ **What is over and around this place** — the one rule, applied
     * once: *a face is exterior unless the space across it is an enclosed
     * place of the same structure.* See {@link Exposure}.
     *
     * Cached transiently and rebuilt when the structure this place
     * belongs to, or which of its neighbors stand, change: a structure stands
     * up asynchronously after its rooms, and a memo taken before it stood
     * would say *no structure* forever (the Floor snow precedent — re-run
     * until the place answers). Door state is never cached; it is read
     * live.
     */
    public exposure(): Exposure {
      const self = this as unknown as Stuff;
      // A place is asked (a keyed room's structure is its warren's); a
      // vessel by its own name.
      const path = self.getDurableHandle() ?? self.getTemplatePath();
      let structure: Structure | null = null;
      try {
        // A place asks its own warren first (a holding's keyed rooms);
        // anything else is found by its path, as before.
        structure = self.isPlace()
          ? (self as unknown as Place).structureNow()
          : path && !path.includes('#')
            ? NavigationApi.structureAtNow(path)
            : null;
      } catch {
        structure = null;
      }
      // ⚠ An UNDECLARED place's answer is its biome's, and a biome
      // resolves after the room materializes (the Floor snow lesson) — so
      // the legacy bit is part of the key, re-read every call.
      let head = structure?.stuffId ?? '';
      if (this.resolveDeclaredRoof() === null) {
        head += AtmosphericMixin.legacySky(self) ? '|sky' : '|in';
      }
      // ⚠⚠ The hot path (found by the first wire run): the envelope's gate,
      // the air changes and every threshold test ask this, many times per
      // command. The structure and the legacy bit are cheap and read every
      // call; resolving the NEIGHBORS (a pass over the exits, each one's
      // destination resolved) is not, so it is re-checked at most once a
      // real second — a neighbor that loads or an exit that opens shows
      // up within the second, which no reader can tell from immediately.
      const nowMs = Date.now();
      if (
        this._exposure !== null &&
        this._exposureHead === head &&
        nowMs - this._exposureCheckedMs < 1000
      ) {
        return this._exposure;
      }
      const neighbors = MixinApi.isExitable(self)
        ? self.getObviousNeighbors({ through: 'all' })
        : [];
      const unstood = structure !== null && MixinApi.isExitable(self) ? self.getUnstoodWays({ through: 'all' }) : [];
      let key = head;
      for (const n of neighbors) key += `|${(n.dest as Stuff).stuffId}`;
      for (const way of unstood) key += `|${way.getDestinationTemplatePath()}`;
      this._exposureCheckedMs = nowMs;
      this._exposureHead = head;
      if (this._exposure !== null && this._exposureKey === key) {
        return this._exposure;
      }
      // The chain may have changed under it (a structure stood up, a biome
      // resolved): gravity is re-resolved, the last answer standing meanwhile.
      if (this._gravityMemo !== null) this.resolveGravityMemo();
      const built = this.buildExposure(path, structure, neighbors, unstood);
      this._exposure = built;
      this._exposureKey = key;
      return built;
    }

    private buildExposure(
      path: string | null,
      structure: Structure | null,
      neighbors: ReadonlyArray<{ exit: Exit; dest: Stuff }>,
      unstood: readonly Exit[],
    ): Exposure {
      const self = this as unknown as Stuff;
      const own = this.construction();
      const volume = this.getVolume()?.rawValue() ?? 0;
      const side = volume > 0 ? Math.cbrt(volume) : 0;
      const faceArea = side * side;

      const level =
        structure !== null && path !== null ? structure.levelOf(path) : null;
      const enclosed = (m: Stuff): boolean => {
        if (!MixinApi.isAtmospheric(m)) return false;
        const c = m.construction();
        return !c.walls.none || !c.roof.none;
      };

      // ── the top ──
      let top: 'open' | 'roof' | 'ceiling' = own.roof.none ? 'open' : 'roof';
      if (structure !== null && level !== null) {
        for (const above of structure.levelsStandingOn(level.key)) {
          if (structure.membersOf(above.key).some(enclosed)) {
            top = 'ceiling';
            break;
          }
        }
      }

      // ── the walls: openings are exits ──
      const walls: Face[] = [];
      const seen = new Set<string>();
      let openSides = 0;
      let wallsShared = 0;
      for (const { exit, dest } of neighbors) {
        const vertical = AtmosphericMixin.isVertical(exit.getDirection());
        const destPath = dest.getIdentityPath();
        const sameStructure =
          structure !== null &&
          ((destPath !== null && structure.hasMember(destPath)) ||
            (MixinApi.isWarrenMember(dest) && dest.getWarren()?.structureOf(dest) === structure));
        if (sameStructure && enclosed(dest)) {
          if (seen.has(dest.stuffId)) continue;
          seen.add(dest.stuffId);
          walls.push({
            material: own.walls.none ? null : own.walls,
            areaM2: faceArea,
            exterior: false,
            neighbor: dest,
            exit,
          });
          if (!vertical) wallsShared += 1;
          continue;
        }
        if (vertical || exit.getBoundary() !== null) continue;
        // ⚠ A doorless exit to another ENCLOSED place is not an opening:
        // the face stays a solid exterior wall, as it always has.
        // ⚠ Only a DECLARED place has open sides: an undeclared interior
        // keeps today's one material on five faces (its doorway is the
        // shipped `U_open` term, never a missing wall).
        if (!own.declared) continue;
        if (!MixinApi.isAtmospheric(dest) || !enclosed(dest)) openSides += 1;
      }
      // ⭐ A far place that does not stand is not asked: this place's own
      // building knows its rooms by path. One of them is across a shared
      // wall, with nobody there to trade heat with; anything else is not part
      // of the building, and a doorless way to it is an open side. (`unstood`
      // is empty for a place in no building: a solid wall, as it always was.)
      for (const exit of unstood) {
        const farPath = exit.getDestinationTemplatePath()!;
        const vertical = AtmosphericMixin.isVertical(exit.getDirection());
        if (structure?.hasMember(farPath)) {
          if (seen.has(farPath)) continue;
          seen.add(farPath);
          walls.push({
            material: own.walls.none ? null : own.walls,
            areaM2: faceArea,
            exterior: false,
            exit,
          });
          if (!vertical) wallsShared += 1;
        } else if (!vertical && exit.getBoundary() === null && own.declared) {
          openSides += 1;
        }
      }
      wallsShared = Math.min(wallsShared, 4);
      openSides = Math.min(openSides, 4 - wallsShared);
      if (!own.walls.none) {
        const exteriorWalls = 4 - wallsShared - openSides;
        for (let i = 0; i < exteriorWalls; i++) {
          walls.push({ material: own.walls, areaM2: faceArea, exterior: true });
        }
      }

      // ── the floor ──
      let floorIsRoofOf: Stuff | null = null;
      let onGrade: boolean;
      if (structure !== null) {
        onGrade = level === null || !level.on;
        if (level?.on) {
          const below = structure.membersOf(level.on);
          floorIsRoofOf =
            below.find((b) => neighbors.some((n) => n.dest === b)) ??
            below[0] ??
            null;
        }
      } else {
        const coords = (self as unknown as {
          getCoordinates?: () => readonly number[] | null;
        }).getCoordinates?.();
        onGrade = top === 'open' || (coords != null && (coords[2] ?? 0) < 0);
      }

      return new Exposure({
        structure,
        level: level?.key ?? null,
        declared: own.declared,
        top,
        roof:
          top === 'roof'
            ? { material: own.roof, areaM2: faceArea, exterior: true }
            : null,
        walls,
        wallsNone: own.walls.none,
        openSides,
        onGrade,
        floorIsRoofOf,
        openOpenings: () => this.openExteriorOpenings(),
        sideWeight: envelopeDial(AppSettingKeys.lightSolarSideWeight, 0.25),
      });
    }

    /** The legacy biome discriminator, guarded (no biome reads `false`). */
    private static legacySky(scope: Stuff): boolean {
      try {
        return BiomeApi.isSkyExposed(scope);
      } catch {
        return false;
      }
    }

    /** An exit up or down a level couples, but consumes no wall. */
    private static isVertical(direction: string): boolean {
      return direction === 'up' || direction === 'down';
    }

    /**
     * ⭐⭐ Integrate the envelope forward to now.
     *
     * `T ← Decay.toward(T, T_ss, elapsed, C/U)` — exact for
     * piecewise-constant inputs, the same shape `ThermalMixin` uses on
     * a body, with:
     *
     *  - `U_fabric = (k / t) × A`, `A = 5 · extent²` — the walls and the
     *    roof of a cube cell. Masonry 0.6/0.3 m gives 2 W/m²K; timber
     *    0.12/0.15 gives 0.8; an iron sheet 80/0.005 gives 16 000, and a
     *    tin shed IS the street, honestly and without a special case.
     *  - `U_open = openingUPerM3 × V × n` — an open door is the inside
     *    air leaving, not conduction, so it scales with volume.
     *  - `C = C_air + ρ·c·A·activeDepth` — the SKIN of the fabric that
     *    answers within the hour. The stone holding the day is literally
     *    this term.
     *  - `P = Σ spaceHeatOutputW()` over `SpaceHeating` contents — a
     *    hearth, never a forge. A forge heats what you put IN it, and
     *    that rule is kept by composition rather than by asking "is this
     *    a forge".
     *
     * ⚠ **No far-past guard, deliberately.** `ThermalMixin` drops a long
     * gap because a body's absence is a logout; a ROOM's absence is a
     * fact about the world, and a room left overnight is cold in the
     * morning. The cost is that a hearth which burnt out mid-gap
     * over-credits the room for one read — bounded, self-correcting on
     * the next, and noted in thermal.md.
     */
    public reconcileEnvelope(): void {
      if (this._envelopeReconciling) return;
      if (!this.envelopeApplies()) return;
      const outside = this.envelopeOutsideK;
      if (outside === null) return;

      const now = envelopeNowSeconds();
      if (now === null) return;
      if (this.envelopeTemperatureK === null) {
        this.envelopeTemperatureK = outside;
      }
      if (this.envelopeClockStamp === 0) {
        this.envelopeClockStamp = now;
        return;
      }
      const elapsed = now - this.envelopeClockStamp;
      this.envelopeClockStamp = now;
      if (elapsed <= 0) return;

      const coeff = this.envelopeCoefficients();
      if (coeff === null) return;

      this._envelopeReconciling = true;
      try {
        const self = this as unknown as Stuff;
        // ⭐ The occupants' exchanges (storage-and-ice D5: fires push, cold
        // stock pulls) and the room's own (rubber: the sun through glass,
        // the rooms of the same building) are ONE budget, read per piece.
        const ring = new TrajectoryLog(this.envelopeLog);
        const startStamp = now - elapsed;

        // Integrate one segment of the gap under a fixed supply state,
        // recording a breakpoint so bodies can read the curve back.
        // ⭐ (rubber build) A room with a transparent exterior face follows
        // the sun: the segment is split into pieces no longer than a game
        // hour, each with the sun at its midpoint. Every opaque room has no
        // solar term and integrates the segment whole, exactly as before.
        const solar = this.hasSolarFaces();
        // ⭐⭐ (water-supply D11) …and every room whose outside is the
        // WEATHER follows the outside's curve the same way: a scullery read
        // at noon after a frost night must have been at the frost, or no
        // pipe in it ever froze. The outside is sampled at each piece's
        // midpoint (the sun's rule), capped at the same piece count; an
        // authored constant outside integrates the segment whole, as before.
        const curve = this._envelopeOutsideCurve;
        const maxPieces = Math.max(
          1,
          Math.floor(envelopeDial(AppSettingKeys.envelopeSolarSegmentsMax, 48)),
        );
        const integrateSegment = (
          powered: boolean,
          segStartS: number,
          segDur: number,
        ): void => {
          const pieces = solar || curve !== null
            ? Math.min(maxPieces, Math.max(1, Math.ceil(segDur / 3600)))
            : 1;
          const pieceS = segDur / pieces;
          for (let i = 0; i < pieces; i++) {
            const pieceStartS = segStartS + i * pieceS;
            // ⭐ A driven term — a cooler/heater the scope hosts
            // (`ClimateControlMixin` answers a negative capacity while
            // supplied and above setpoint; the base is 0). Folded into the
            // heat budget so the envelope needs no second time constant.
            const driveW = this.envelopeDriveW(
              this.envelopeTemperatureK as number,
              powered,
            );
            const budget = this.envelopeBudgetAt(pieceStartS + pieceS / 2);
            const conductanceWperK = coeff.uWperK + budget.conductanceWperK;
            // Coupled to nothing that has resolved yet: hold, do not drift.
            if (!(conductanceWperK > 0)) continue;
            const outsideHere = curve !== null ? curve(pieceStartS + pieceS / 2) : outside;
            const steadyState = this.envelopeSteadyStateFrom(outsideHere, coeff.uWperK, budget, driveW);
            const pieceTau = coeff.capacityJPerK / conductanceWperK;
            ring.record(
              pieceStartS,
              this.envelopeTemperatureK as number,
              steadyState,
              pieceTau,
            );
            this.envelopeTemperatureK = Decay.toward(
              this.envelopeTemperatureK as number,
              steadyState,
              pieceS,
              pieceTau,
            );
          }
        };

        // ⭐ If the scope draws a supply that can be cut (a `ColdStore` /
        // `ColdRoom`), segment the gap by the supply's 0/1 trajectory — so
        // the warm-up that began at the cut and the pull-down that began at
        // the splice are separate closed-form stretches, even if nobody
        // observed the gap. A plain room has no supply and integrates once.
        const supply = poweredTrajectoryOf(self, startStamp, now);
        if (supply !== null) {
          for (const st of supply.stretches) {
            const segDur = st.toS - st.fromS;
            if (!(segDur > 0)) continue;
            const powered = (st.startValue + st.target) / 2 > 0.5;
            integrateSegment(powered, st.fromS, segDur);
          }
        } else {
          integrateSegment(false, startStamp, elapsed);
        }
      } finally {
        this._envelopeReconciling = false;
      }
    }

    /**
     * ⭐ What this room is exchanging heat with besides its outside and
     * its occupants, at game-time `atS` — each a {@link RoomHeatExchange}
     * term: the sun through a transparent face (D6). Neighbors of the
     * same building join in W3.
     */
    protected envelopeExchanges(atS: number): RoomHeatExchange[] {
      const out: RoomHeatExchange[] = [];
      const solarW = this.solarGainW(atS);
      if (solarW > 0) out.push({ fixedW: solarW, conductanceWperK: 0, anchorK: 0 });
      // ⭐⭐ (D7) The rooms of one building share heat through their
      // interior faces: each neighbor is a conductance to its LAST
      // integrated temperature — read, never integrated here, so the
      // coupling is bounded and recursion-free. A neighbor that has never
      // resolved contributes nothing (adiabatic, not exterior).
      for (const face of this.exposure().interiorFaces()) {
        const n = face.neighbor;
        if (!n || !MixinApi.isAtmospheric(n)) continue;
        const anchorK = n.envelopeTemperatureLast();
        if (anchorK === null) continue;
        const g = this.interiorConductanceWperK(face, n);
        if (g > 0) out.push({ fixedW: 0, conductanceWperK: g, anchorK });
      }
      return out;
    }

    /**
     * ⭐ **Shut ⇒ conduction, open ⇒ flow** (D7), and SYMMETRIC, so heat
     * is conserved between the two rooms: each side computes the same
     * number from the same two rows.
     *
     *  - a doored exit whose door is shut couples by conduction through
     *    the party wall — both places' own walls back to back, in series
     *    with the films: `A / (R_this + R_far + R_films)`;
     *  - a doorless exit or an open door couples by air exchange at the
     *    open-opening flow constant: `openingUPerM3 · min(V_this, V_far)` —
     *    the inside air moving, which is why the loft warms within the hour
     *    and a shut door between them makes it an afternoon.
     */
    private interiorConductanceWperK(face: Face, n: Stuff & Atmospheric): number {
      const vThis = this.getVolume()?.rawValue() ?? 0;
      const vFar = n.getVolume()?.rawValue() ?? 0;
      if (!(vThis > 0) || !(vFar > 0)) return 0;
      // An open doorway mixes the air; a shut door — or glass — conducts.
      const boundary = face.exit?.getBoundary() ?? null;
      const open = boundary === null || (boundary.isOpen() && boundary.passesBodiesWhenOpen());
      if (open) {
        return envelopeDial(AppSettingKeys.envelopeOpeningUPerM3, 6) * Math.min(vThis, vFar);
      }
      const side = Math.cbrt(Math.min(vThis, vFar));
      const area = side * side;
      const rFilms = envelopeDial(AppSettingKeys.envelopeSurfaceResistanceM2KPerW, 0.17);
      const rThis = this.construction().walls.resistanceM2KW;
      const rFar = n.construction().walls.resistanceM2KW;
      return area / (rThis + rFar + rFilms);
    }

    /**
     * The warmest enclosed neighbor of the same building, when it is
     * warmer than this room — what `feel` names as the warmth's source.
     */
    private warmestNeighbor(insideK: number): string | null {
      let best: string | null = null;
      let bestK = insideK + 0.5;
      for (const face of this.exposure().interiorFaces()) {
        const n = face.neighbor;
        if (!n || !MixinApi.isAtmospheric(n)) continue;
        const k = n.envelopeTemperatureLast();
        if (k === null || k <= bestK) continue;
        bestK = k;
        best = n.getPresentation();
      }
      return best;
    }

    /** Σ T·A·w over the transparent exterior faces; 0 when there are none. */
    private solarAperture(): number {
      const e = this.exposure();
      if (!e.declared) return 0;
      let a = 0;
      if (e.top === 'roof' && e.roof) a += e.faceTransmittance(e.roof) * e.roof.areaM2;
      const side = envelopeDial(AppSettingKeys.lightSolarSideWeight, 0.25);
      for (const w of e.walls) {
        if (!w.exterior || w.material === null) continue;
        a += side * e.faceTransmittance(w) * w.areaM2;
      }
      return a;
    }

    /** Does the sun reach this room's air through any face? */
    private hasSolarFaces(): boolean {
      return this.solarAperture() > 0;
    }

    /**
     * ⭐⭐ **The sun through a transparent face, in W, at game-time `atS`**
     * (rubber build): `I_noon · skyFactor(t) · weatherDim · Σ T·A·w`.
     * The sky factor is the light walk's own curve; the dim is the scope's
     * cached cloud factor; `I_noon` is the one calibration dial. 0 for
     * every room with no transparent exterior face.
     */
    public solarGainW(atS: number): number {
      const aperture = this.solarAperture();
      if (!(aperture > 0)) return 0;
      const irradiance = envelopeDial(AppSettingKeys.lightSolarNoonIrradianceWm2, 700);
      let sky = 0;
      try {
        sky = CelestialApi.skyFactorAt(atS, this.climateSite().latitudeDeg);
      } catch {
        sky = 0;
      }
      const self = this as unknown as Stuff;
      const dim = MixinApi.isAmbientLit(self) ? self.getWeatherDimFactor() : 1;
      return irradiance * sky * dim * aperture;
    }

    /**
     * ⭐ `@hook` **A driven heat term folded into the envelope's budget**,
     * in watts, evaluated at the current interior temperature. The base is
     * `0` — most scopes drive nothing. `ClimateControlMixin` overrides it
     * to `-coolingCapacityW` while supplied and above setpoint (a cooler),
     * or a positive value (a heater). Kept a hook so the envelope reads a
     * driven term without knowing the class that supplies it.
     *
     * @hook Override on a scope that actively drives its own air. Default
     *   returns 0. `powered` is the supply state for the segment being
     *   integrated (so a cut gap drives nothing even if the appliance is
     *   live now).
     */
    public envelopeDriveW(_interiorK: number, _powered: boolean): number {
      return 0;
    }

    /**
     * ⭐⭐ **THE steady state** (storage-and-ice D5) — see the interface.
     * One formula, two callers: the envelope's own integration and a
     * store integrating its stock across a gap nobody watched, which asks
     * the room what it would have settled at under each segment's outside.
     */
    public envelopeSteadyStateK(outsideK: number, atS: number): number | null {
      if (!this.envelopeApplies()) return null;
      const coeff = this.envelopeCoefficients();
      if (coeff === null) return null;
      const self = this as unknown as Stuff;
      const supply = poweredTrajectoryOf(self, atS, atS + 1);
      const powered =
        supply !== null &&
        supply.stretches.some((st) => (st.startValue + st.target) / 2 > 0.5);
      const driveW = this.envelopeDriveW(this.envelopeTemperatureK ?? outsideK, powered);
      return this.envelopeSteadyStateFrom(
        outsideK,
        coeff.uWperK,
        this.envelopeBudgetAt(atS),
        driveW,
      );
    }

    /** See the interface: the undriven heat in at `interiorK`, W. */
    public envelopeLeakW(interiorK: number, atS: number): number | null {
      if (!this.envelopeApplies()) return null;
      const outside = this.envelopeOutsideK;
      const coeff = this.envelopeCoefficients();
      if (outside === null || coeff === null) return null;
      const curve = this._envelopeOutsideCurve;
      const outsideHere = curve !== null ? curve(atS) : outside;
      const budget = this.envelopeBudgetAt(atS);
      return (
        coeff.uWperK * (outsideHere - interiorK) +
        budget.fixedW +
        budget.conductanceWperK * (budget.anchorK - interiorK)
      );
    }

    /**
     * ⭐ **How much warmer what stands in this room keeps it**, K, at its
     * steady state now: the occupants' heat (people, beasts, a fire, cold
     * stock pulling the other way) against the same room empty. `null`
     * where no envelope applies. A read: `analyze rooms` words it
     * (cast-in-winter W2).
     */
    public occupantWarmingK(): number | null {
      if (!this.envelopeApplies()) return null;
      const outside = this.envelopeOutsideK;
      const coeff = this.envelopeCoefficients();
      const now = envelopeNowSeconds();
      if (outside === null || coeff === null || now === null) return null;
      const withThem = this.envelopeSteadyStateFrom(outside, coeff.uWperK, this.envelopeBudgetAt(now), 0);
      let fixedW = 0;
      let g = 0;
      let gAnchor = 0;
      for (const x of this.envelopeExchanges(now)) {
        if (Number.isFinite(x.fixedW)) fixedW += x.fixedW;
        if (Number.isFinite(x.conductanceWperK) && x.conductanceWperK > 0) {
          g += x.conductanceWperK;
          gAnchor += x.conductanceWperK * x.anchorK;
        }
      }
      const empty = this.envelopeSteadyStateFrom(
        outside,
        coeff.uWperK,
        { fixedW, conductanceWperK: g, anchorK: g > 0 ? gAnchor / g : 0 },
        0,
      );
      return withThem - empty;
    }

    /**
     * The closed form itself, clamped by a driven scope's setpoint: a
     * thermostat does not sail past its dial — a cooling drive clamps the
     * steady state from below, a heating drive from above.
     */
    private envelopeSteadyStateFrom(
      outsideK: number,
      uWperK: number,
      budget: RoomHeatExchange,
      driveW: number,
    ): number {
      const g = budget.conductanceWperK;
      let steadyState =
        (uWperK * outsideK + budget.fixedW + driveW + g * budget.anchorK) / (uWperK + g);
      const setpoint = this.climateSetpointK();
      if (setpoint !== null) {
        if (driveW < 0 && steadyState < setpoint) steadyState = setpoint;
        if (driveW > 0 && steadyState > setpoint) steadyState = setpoint;
      }
      return steadyState;
    }

    /**
     * Σ over the occupants that exchange heat with this room (read BY
     * SHAPE — `roomHeatExchange()`): the fixed power in, the total
     * conductance, and that conductance's weighted anchor.
     */
    private envelopeHeatBudget(): RoomHeatExchange {
      let fixedW = 0;
      let g = 0;
      let gAnchor = 0;
      for (const occupant of this.occupants()) {
        const ex = (occupant as unknown as { roomHeatExchange?(): RoomHeatExchange })
          .roomHeatExchange;
        if (typeof ex !== 'function') continue;
        const x = ex.call(occupant);
        if (Number.isFinite(x.fixedW)) fixedW += x.fixedW;
        if (Number.isFinite(x.conductanceWperK) && x.conductanceWperK > 0) {
          g += x.conductanceWperK;
          gAnchor += x.conductanceWperK * x.anchorK;
        }
      }
      return { fixedW, conductanceWperK: g, anchorK: g > 0 ? gAnchor / g : 0 };
    }

    /**
     * ⭐⭐ The room's WHOLE heat budget at game-time `atS`: its occupants'
     * exchanges ({@link envelopeHeatBudget} — storage-and-ice D5) summed
     * with the room's own ({@link envelopeExchanges} — rubber: the sun
     * through a transparent face, the rooms of the same building through
     * an interior face). One {@link RoomHeatExchange}, so ONE closed form
     * ({@link envelopeSteadyStateFrom}) serves both builds' terms.
     */
    private envelopeBudgetAt(atS: number): RoomHeatExchange {
      const own = this.envelopeHeatBudget();
      let fixedW = own.fixedW;
      let g = own.conductanceWperK;
      let gAnchor = own.conductanceWperK * own.anchorK;
      for (const x of this.envelopeExchanges(atS)) {
        if (Number.isFinite(x.fixedW)) fixedW += x.fixedW;
        if (Number.isFinite(x.conductanceWperK) && x.conductanceWperK > 0) {
          g += x.conductanceWperK;
          gAnchor += x.conductanceWperK * x.anchorK;
        }
      }
      return { fixedW, conductanceWperK: g, anchorK: g > 0 ? gAnchor / g : 0 };
    }

    /**
     * ⭐ The setpoint a driven scope clamps toward, or `null` when the
     * scope drives nothing. Base returns `null`; `ClimateControlMixin`
     * answers its `setpointK`. Read only to stop a cooler undershooting.
     */
    public climateSetpointK(): number | null {
      return null;
    }

    /**
     * ⭐ This scope's air temperature over `[fromS, toS]`, as a
     * {@link Piecewise} — a {@link TemperatureTrajectory} publisher. A
     * body inside reads this and drifts toward the MOVING air rather than
     * its endpoint. Brings the envelope current first (records the
     * segment), then windows the ring; an authored `_temperature` is a
     * constant, and a scope with no envelope answers a flat line at its
     * own temperature.
     */
    public temperatureTrajectory(fromS: number, toS: number): Piecewise {
      const authored = this.getOwnTemperatureK();
      const flat = (v: number): Piecewise =>
        new Piecewise([{ fromS, toS, startValue: v, target: v, tau: 0 }]);
      // An authored `_temperature`, or no envelope at all (no volume /
      // sky-exposed), is a constant — `envelopeApplies()` already folds
      // the authored-override case.
      if (!this.envelopeApplies()) {
        return flat(authored ?? this.envelopeTemperatureLast() ?? 293);
      }
      // ⚠ A plain room must NOT re-integrate on a body's peek (the scalar
      // pull reads `envelopeTemperatureLast()`, not `...Sync()`, so a peek
      // never advances the scope's clock). But a DRIVEN scope (a ColdStore
      // whose supply can be cut) must be brought current so its cut history
      // is in the ring — one reconcile, segmented by the supply, reconstructs
      // the whole outage even if nobody watched it. The discriminator is the
      // supply: a plain room has none.
      if (poweredTrajectoryOf(this as unknown as Stuff, fromS, toS) !== null) {
        this.envelopeTemperatureSync();
      }
      const fallback = this.envelopeTemperatureLast() ?? authored ?? 293;
      return new TrajectoryLog(this.envelopeLog).window(fromS, toS, fallback);
    }

    /**
     * The room's heat-loss coefficient and heat capacity.
     *
     * ⭐ Extracted so the integration and the PROVENANCE `feel` reads
     * cannot come apart: one arithmetic, two callers. A second copy of
     * this formula would be a room whose stated reason disagreed with
     * its own temperature, which is the exact failure the cause line
     * exists to make visible.
     */
    /**
     * ⭐⭐⭐ **How much of this envelope faces outside**, in m².
     *
     * Today: a cube of this volume, four walls and a roof — the floor is
     * the ground and does not leak. ⚠⚠ And it is **five faces
     * unconditionally**, for every room, whether or not any of them is
     * actually on the outside, because with no structure tier there is
     * nothing to ask. Two things follow that a reader should know are
     * consequences rather than decisions:
     *
     *  - a corridor buried in the middle of a building pays the same
     *    loss to the weather as its shopfront;
     *  - ⚠ **subdividing therefore makes a building colder.** One hall
     *    of volume V exposes `5V^⅔`; the same hall cut in two exposes
     *    `6.3V^⅔`. Adding an interior wall should not add heat loss.
     *
     * ⭐ **This method is the attach point.** A structure tier answers
     * it with the faces that are genuinely on a threshold, and the
     * integration, the cause line and the `feel` read all follow without
     * touching the arithmetic — which is the whole reason it is a method
     * and not two lines inside {@link envelopeCoefficients}.
     *
     * @hook Override where a class knows its own exposure. ⭐ The first
     *   honest candidate is a **buried** room: `SealedCellar` is cut
     *   into rock and exposes no wall to the air at all, and its
     *   steadiness today comes from a meter of granite rather than from
     *   the burial that is the real reason. Deliberately NOT changed
     *   here — it would move a shipped temperature the drive asserts on.
     */
    protected envelopeExposedAreaM2(volumeM3: number): number {
      // ⭐ The construction answers it now (rubber build): the exterior
      // walls and the roof when it is one. A place in no structure is
      // five faces, exactly as before; a member's faces onto an enclosed
      // member are interior and lose nothing to the weather.
      const area = this.exposure().exteriorAreaM2();
      if (area > 0 || this.getVolume() !== null) return area;
      const side = Math.cbrt(volumeM3);
      return 5 * side * side;
    }

    public envelopeCoefficients(): {
      uWperK: number;
      capacityJPerK: number;
      enclosure: ResolvedEnclosure;
    } | null {
      const volQ = this.getVolume();
      const volume = volQ ? volQ.rawValue() : 0;
      if (!(volume > 0)) return null;
      const area = this.envelopeExposedAreaM2(volume);
      // ⭐ A room with no exterior face at all (every side a member of its
      // building, a ceiling over it) still has an envelope: it exchanges
      // heat with its neighbors (D7), never with the weather.
      const coupled = this.exposure().interiorFaces().length > 0;
      if (!(area > 0) && !coupled) return null;

      const enclosure = this.resolveEnclosure();
      // ⭐⭐ **Conduction through the wall IN SERIES with the air films
      // either side of it.** A wall's resistance is not only its own:
      // still air clings to both faces and carries about
      // 0.17 m²K/W between them, which is the standard building-physics
      // figure and the reason a real stone wall is not the catastrophe
      // its raw conductivity suggests.
      //
      // ⚠ The plan's formula was `U = (k/t)·A` with no films, and it
      // does not survive contact with the shipped material rows: real
      // granite is 2.9 W/(m·K), not the 0.6 of brick masonry the worked
      // numbers assumed, so a 3 m stone cell came out at 435 W/K — a
      // hearth would lift it three degrees — and an iron sheet came out
      // at SIXTEEN THOUSAND, which is not a number about anything. With
      // the films the same shed is ~265 W/K: genuinely bad, which is
      // true, rather than infinitely bad, which is not.
      const rFilms = envelopeDial(
        AppSettingKeys.envelopeSurfaceResistanceM2KPerW,
        0.17,
      );
      // ⭐ Layers in series (D1a): Σ t/k, then the films. One layer is
      // exactly today's t/k.
      const rWall = enclosure.resistanceM2KW + rFilms;
      const uFabric = area / rWall;
      const uOpen =
        envelopeDial(AppSettingKeys.envelopeOpeningUPerM3, 6) *
        volume *
        this.openExteriorOpenings();
      const uWperK = uFabric + uOpen;
      if (!(uWperK > 0) && !coupled) return null;

      const activeDepth = envelopeDial(
        AppSettingKeys.envelopeActiveDepthM,
        0.01,
      );
      // Air (ρ·c ≈ 1.2 × 1005) plus the responsive skin of the fabric.
      const capacityJPerK =
        1.2 * 1005 * volume +
        enclosure.rhoKgM3 * enclosure.cJkgK * area * activeDepth;
      if (!(capacityJPerK > 0)) return null;
      return { uWperK, capacityJPerK, enclosure };
    }

    /** The room's total heat-loss coefficient, W/K (0 when none applies). */
    public envelopeUWperK(): number {
      return this.envelopeCoefficients()?.uWperK ?? 0;
    }

    /** The Material path the envelope resolved to — what `feel` names. */
    public envelopeEnclosureMaterialPath(): string {
      return this.resolveEnclosure().materialPath;
    }

    /**
     * ⭐ **Why this room is the temperature it is**, synchronously, as
     * last integrated — the read `feel` turns into a sentence.
     *
     * Lives here rather than in the controller for two reasons, and the
     * second is the one that matters: a controller walking a room's
     * contents to work out what is burning in it is a controller
     * re-deriving what the room already knows (`lint:controller-resolution`
     * fails it by shape, and is right to), and a second copy of that
     * walk is a room whose stated reason could disagree with its own
     * temperature.
     */
    public envelopeCause(): {
      insideK: number;
      outsideK: number;
      heatInputW: number;
      openings: number;
      enclosureMaterialPath: string;
      hottestSource: string | null;
      solarW: number;
      warmestNeighbor: string | null;
    } | null {
      const inside = this.envelopeTemperatureLast();
      const outsideK = this.envelopeOutsideK;
      if (inside === null || outsideK === null) return null;

      let heatInputW = 0;
      let hottestSource: string | null = null;
      let hottestW = 0;
      for (const occupant of this.occupants()) {
        if (!MixinApi.isSpaceHeating(occupant)) continue;
        const w = occupant.spaceHeatOutputW();
        heatInputW += w;
        if (w > hottestW) {
          hottestW = w;
          hottestSource = (occupant as unknown as Stuff).getPresentation();
        }
      }
      return {
        insideK: inside,
        outsideK,
        heatInputW,
        openings: this.openExteriorOpenings(),
        enclosureMaterialPath: this.envelopeEnclosureMaterialPath(),
        hottestSource,
        solarW: (() => {
          try {
            return this.solarGainW(WorldClockApi.getNow().rawValue());
          } catch {
            return 0;
          }
        })(),
        warmestNeighbor: this.warmestNeighbor(inside),
      };
    }

    /**
     * The scope's own temperature (K), reconciled, or `null` when no
     * envelope applies or its outside was never seeded. Sync, because
     * the thermal reconcile reads it on every vitals poll.
     */
    public envelopeTemperatureSync(): number | null {
      if (!this.envelopeApplies()) return null;
      if (this.envelopeOutsideK === null) return null;
      this.reconcileEnvelope();
      return this.envelopeTemperatureK;
    }

    /**
     * ⭐⭐ The room's temperature **as last integrated**, without
     * integrating. For readers that are inside the room.
     *
     * ⚠⚠ **The room integrates itself; bodies READ it.** A body's
     * reconcile calling `envelopeTemperatureSync()` closes a ring: the
     * room's integration walks its contents, lighting a fire restamps
     * every Thermal body standing in it, a restamp resolves the room's
     * temperature, and round it goes. Four subsystems, each
     * individually correct, and a `feel` in a cookhouse with a lit
     * hearth that never answered — found by the drive.
     *
     * Reading the last value costs a body nothing in accuracy: the room
     * re-integrates whenever anything resolves its temperature, which
     * includes every `feel`, every `measure`, and the body's own
     * re-stamp path one level up.
     */
    public envelopeTemperatureLast(): number | null {
      if (!this.envelopeApplies()) return null;
      if (this.envelopeOutsideK === null) return null;
      return this.envelopeTemperatureK;
    }

    /** See the interface docstring — authored first, else integrated. */
    public getOwnTemperatureK(): number | null {
      const authored = this._temperature;
      if (authored !== null) return authored.rawValue();
      return this.envelopeTemperatureLast();
    }


    // ──────── the weather locality cache (extraction build) ─────────
    // ⭐ Disjoint from the envelope block above: that one integrates a
    // temperature, this one memoizes WHOSE weather it is. They landed at
    // the same insertion point on two branches, which is the whole of
    // why this was a 460-line conflict and none of it was a real one.
    // ---------- the weather locality memo ----------

    /**
     * Template path of the covering `Locality`, or `null` for a scope that
     * resolves none. Not persisted — see {@link Atmospheric.weatherLocality}.
     */
    private _weatherLocalityPath: string | null = null;

    /**
     * Whether the walk has ever completed. Distinct from
     * `_weatherLocalityPath === null`, because a cellar legitimately
     * resolves NO locality and must be told apart from a scope that has
     * not looked yet — the difference between an answer and an absence.
     */
    private _weatherLocalityResolved = false;

    /**
     * The in-flight walk. Holding the **promise** rather than a boolean is
     * what makes a second caller coalesce onto the first instead of
     * returning from a walk that has not finished.
     */
    private _weatherLocalityPromise: Promise<void> | null = null;

    /**
     * ⚠ Bumped by {@link resetWeatherLocality}. A walk that started
     * before a reset must not land its stale answer on top of it —
     * `walkWeatherLocality` captures this and writes only if it still
     * matches. Without it, a vessel that moves mid-walk memoizes the
     * locality it just LEFT, permanently, and nothing ever looks again.
     */
    private _weatherLocalityGeneration = 0;

    public resetWeatherLocality(): void {
      this._weatherLocalityGeneration += 1;
      this._weatherLocalityPath = null;
      this._weatherLocalityResolved = false;
    }

    public weatherLocality(): Locality | null {
      if (!this._weatherLocalityResolved) {
        // Kick the walk and answer "not yet". The next read has it.
        void this.resolveWeatherLocality();
        return null;
      }
      if (this._weatherLocalityPath === null) return null;
      return (
        StuffApi.findByTemplatePath<Locality>(this._weatherLocalityPath) ?? null
      );
    }

    public isWeatherLocalityResolved(): boolean {
      return this._weatherLocalityResolved;
    }

    public resolveWeatherLocality(): Promise<void> {
      const inFlight = this._weatherLocalityPromise;
      if (inFlight !== null) return inFlight;
      const started = this.walkWeatherLocality();
      this._weatherLocalityPromise = started;
      return started;
    }

    /** The walk itself; {@link resolveWeatherLocality} owns the coalescing. */
    private async walkWeatherLocality(): Promise<void> {
      const generation = this._weatherLocalityGeneration;
      try {
        const self = this as unknown as Stuff;
        const locality = await AddressApi.resolveLocalityFor(self);
        // A reset landed while we were walking: the answer is about an
        // address this scope no longer has. Drop it; the reset already
        // left the memo unresolved, so the next read walks again.
        if (generation !== this._weatherLocalityGeneration) return;
        this._weatherLocalityPath = locality?.getTemplatePath() ?? null;
        this._weatherLocalityResolved = true;
      } catch {
        // A failed walk stays UNRESOLVED rather than resolving to nothing,
        // so a later read tries again instead of reading flat forever.
      } finally {
        this._weatherLocalityPromise = null;
      }
    }

    // ---------- the climate site memo (climate build) ----------
    // The weather-locality trio above, field for field: the site is
    // WHERE the place is, the locality is WHOSE weather it has.

    private _climateSite: ClimateSite | null = null;
    private _climateSitePromise: Promise<void> | null = null;
    private _climateSiteGeneration = 0;

    /**
     * ⭐ How many days since `atS` this place's air crossed freezing
     * (ceramics S2) — `0` for a place that holds its own air (a heap kept
     * indoors stops counting). What weathers a clay heap. ⚠ Not what bursts
     * green ware: a piece reads its OWN temperature trajectory crossing
     * freezing while it is wet (`GreenwareMixin.reconcileGreen`), because a
     * dry piece in the same frost is fine (review R2-B5).
     */
    public freezeThawDaysSince(atS: number): number {
      if (this.exposure().holdsAir()) return 0;
      if (!WeatherApi.isActive()) return 0;
      const now = WorldClockApi.getNow().rawValue();
      if (!(now > atS)) return 0;
      return WeatherApi.freezeThawDaysAt(
        this.climateSite(),
        this.weatherLocality(),
        Quantity.of(atS, 's'),
        Quantity.of(now, 's'),
      );
    }

    public climateSite(): ClimateSite {
      if (this._climateSite === null) {
        void this.resolveClimateSite();
        return DEFAULT_CLIMATE_SITE;
      }
      return this._climateSite;
    }

    public isClimateSiteResolved(): boolean {
      return this._climateSite !== null;
    }

    public resolveClimateSite(): Promise<void> {
      if (this._climateSite !== null) return Promise.resolve();
      const inFlight = this._climateSitePromise;
      if (inFlight !== null) return inFlight;
      const started = this.walkClimateSite();
      this._climateSitePromise = started;
      return started;
    }

    public resetClimateSite(): void {
      this._climateSiteGeneration += 1;
      this._climateSite = null;
    }

    /** The walk itself; {@link resolveClimateSite} owns the coalescing. */
    private async walkClimateSite(): Promise<void> {
      const generation = this._climateSiteGeneration;
      try {
        const self = this as unknown as Stuff;
        const site = await ZoneApi.climateSiteFor(self);
        if (generation !== this._climateSiteGeneration) return;
        this._climateSite = site;
      } catch {
        // Unresolved stays unresolved: the next read walks again.
      } finally {
        this._climateSitePromise = null;
      }
    }

    // ---------- derived geometry (null defaults; concrete subclasses override) ----------

    public getVolume(): Quantity<'m³'> | null {
      return null;
    }

    public getCeilingHeight(): Quantity<'m'> | null {
      return null;
    }
  };
}

/** Standard gravity, m/s² — what {@link Atmospheric.gravityNow} reads before the chain resolves. */
const STANDARD_GRAVITY_MS2 = 9.81;

/** Below this fraction a content is gone — the air has cleared. */
const CONTENT_EPSILON = 1e-6;

/** The never-reconciled stamp. ⚠ Not `0` — see `_atmosphereContentsStamp`. */
const UNSTAMPED = -1;

/** In-session game-time (seconds), or null when no world clock runs. */
function atmosphereNowSeconds(): number | null {
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
    return null;
  }
  return WorldClockApi.getNow().rawValue();
}

/**
 * Strict-on-unit guard. Setters that receive a Quantity with the
 * wrong unit throw a clear TypeError rather than corrupting state.
 * Mirrors `Material.density`'s shape.
 */
function assertQuantity<U extends Unit>(
  value: unknown,
  expectedUnit: U,
  fieldName: string,
): void {
  if (
    !(value instanceof Quantity) ||
    (value as Quantity<Unit>).unit !== expectedUnit
  ) {
    const actualUnit =
      value instanceof Quantity
        ? `Quantity<'${(value as Quantity<Unit>).unit}'>`
        : typeof value;
    throw new TypeError(
      `AtmosphericMixin.set${capitalize(fieldName)} expects ` +
        `Quantity<'${expectedUnit}'> | null; got ${actualUnit}`,
    );
  }
}

function capitalize(s: string): string {
  return s.length === 0 ? s : s[0]!.toUpperCase() + s.substring(1);
}

/**
 * Game-time now, or `null` when no world clock is registered. The
 * `burnerNowSeconds` shape: without the registry the envelope simply
 * does not integrate, which is the right degradation for a unit fixture
 * and for the window before boot finishes.
 */
function envelopeNowSeconds(): number | null {
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
    return null;
  }
  return WorldClockApi.getNow().rawValue();
}

/**
 * ⭐ The supply trajectory of a scope that draws one (a `Powered` host), or
 * `null` for a plain room. The kernel envelope cannot import the energy
 * pack; `PoweredMixin` is the kernel protocol its `GridPoweredMixin` composes.
 */
function poweredTrajectoryOf(
  host: Stuff,
  fromS: number,
  toS: number,
): Piecewise | null {
  return MixinApi.isPowered(host) ? host.poweredTrajectory(fromS, toS) : null;
}

/** Numeric AppSetting read with a seeded-literal fallback (pre-warm safe). */
function envelopeDial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw == null || raw === '') return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

