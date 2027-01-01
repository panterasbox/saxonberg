// TestHarnessLogic — test-world staging, behind TestHarnessApi.
//
// The one implementation behind both doors that move the world for a
// test: the wire harness's routes (`/auth/test-clock`, through
// `TestHooks`) and the in-world `testharness` command. Every static on
// the face is `@TestOnly`, so outside a test world none of this is
// reachable at all. See docs/testing.md § The soak lane.

import type { ArchiveAct } from '../../../api/archive';
import { isAbsolute, resolve } from 'path';
import { ImportGraph } from '../../../lib/update/ImportGraph';
import type { WeekClose } from '../../../api/standing';
import { SLEEP_RESERVE_KEY } from '../../../lib/reserve/Reserved';
import type { HeatBudgetReport } from '../../../lib/thermal/ThermalRegulation';
import { Mixins } from '../../../lib/mixin';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { WorldClockApi } from '../../../api/worldclock';
import { TrackedApi, type TrackedAudit } from '../../../api/tracked';
import type WorldClockRegistry from '../registry/WorldClockRegistry';
import { CardApi } from '../../../api/card';
import type EventSubscriptions from '../EventSubscriptions';
import type LocationGraphRegistry from '../registry/LocationGraphRegistry';
import DispositionEntry from '../../../lib/trait/DispositionEntry';
import { DISPOSITION_AXES } from '../../../lib/trait/Disposition';
import { PersistApi } from '../../../api/persist';
import { DocumentApi } from '../../../api/document';
import { CraftingApi } from '../../../api/crafting';
import { StoredDocument } from '../../../lib/document/StoredDocument';
import { ResidencyApi, type EvictionReport } from '../../../api/residency';
import { StuffApi } from '../../../api/stuff';
import { ExpanseApi } from '../../../api/expanse';
import { AddressApi } from '../../../api/address';
import { WeatherApi } from '../../../api/weather';
import { MixinApi } from '../../../api/mixin';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import { GrammarApi } from '../../../api/grammar';
import { ContainmentApi } from '../../../api/containment';
import { PersistableApi } from '../../../api/persistable';
import { GovernmentApi } from '../../../api/government';
import { PlayerApi } from '../../../api/player';
import { RenownApi } from '../../../api/renown';
import { Quantity } from '../../../lib/quantity';
import { BankingApi } from '../../../api/banking';
import { ParcelApi } from '../../../api/parcel';
import { ParcelRecord, type ParcelOwner } from '../../../lib/parcel/ParcelRecord';
import { ParcelEvent } from '../../../lib/parcel/ParcelEvent';
import { Money } from '../../../lib/banking/Money';
import { Collections } from '../../../lib/persistence/Collections';
import { User } from '../../../lib/identity/User';
import { AccountLink } from '../../../lib/identity/AccountLink';
import { Refusal } from '../../../lib/errors';
import { PersistedRecord } from '../../../lib/persistence/PersistedRecord';
import type { ContentEntry, MixinSlice } from '../../../lib/persistence/PersistenceSlice';
import Condition, { HARM_DEFAULTS, type Trauma, type AfflictionRecord, type SustainedShock } from '../Condition';
import { THERMAL_DEFAULTS } from '../../../lib/thermal/Thermal';
import { METABOLIC_DEFAULTS } from '../../../lib/metabolism/Metabolic';
import { RESPIRATION_DEFAULTS } from '../../../lib/respiration/Respiration';
import { SOIL_MOISTURE_RESERVE_KEY } from '../../../lib/husbandry/Soil';
import { TemplatePaths } from '../../../lib/paths';
import { ConditionApi, type InflictSpec, type InflictOutcome } from '../../../api/condition';
import { PerceptionApi } from '../../../api/perception';
import { CelestialApi } from '../../../api/celestial';
import { BODY_CAPACITIES } from '../../../lib/vitals/BodyCapacity';
import { CHANNELS, type Channel } from '../../../lib/material/Channel';
import type { Vitals } from '../../../lib/vitals/Vitals';
import Species from '../../../lib/species/Species';
import ShipRegister from '../ShipRegister';
import Ship from '../Ship';
import ExpanseNode from '../ExpanseNode';
import { Expanse } from '../../../lib/expanse/Expanse';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { FramePos } from '../../../lib/expanse/Frame';
import { AccessApi } from '../../../api/access';
import { Competence } from '../../../lib/advancement/Competence';
import { COMPETENCE_BANDS, type CompetenceBandName } from '../../../lib/advancement/CompetenceBand';
import { Exercise } from '../../../lib/advancement/Exercise';
import { LIGHT_BANDS, type LightBand } from '../../../lib/perception/Light';
import type { VisionModality } from '../modalities/VisionModality';
import {
  WEATHER_PROFILES,
  type WeatherPinMode,
  type WeatherPin,
  type WeatherType,
} from '../../../lib/weather/WeatherType';

/**
 * What a wire purge removed (test-world-lifecycle D4) — every category and
 * its count, so the harness can print it and a drive can assert on it.
 */
export interface PurgeReport {
  /** Test characters removed (profile + user + body + per-player rows). */
  characters: number;
  /** Things destructed: what the bodies carried, and the strays in the scaffold. */
  things: number;
  /** Committee and group member rows removed. */
  seats: number;
  /** Offices a purged character held, vacated. */
  offices: number;
  /** Business seats vacated. */
  appointments: number;
  /** Accounts whose balance was retired to the reserve. */
  accounts: number;
  /** Minor units retired to the reserve (`reserve retire`, reason `wire purge`). */
  sunkMinor: number;
  /** Titles under the scaffold handed back to the fixture pack's claim. */
  titles: number;
  /** Per-player rows deleted (snapshots, frames, transcripts, beliefs, dispositions). */
  documents: number;
  /** What was found and left, with why. */
  skipped: string[];
}

/** The handle shape the wire harness mints (`uniqueHandle`). */
const WIRE_HANDLE = /^wire-/;
/** The synthetic domain the test-auth seam issues. */
const TEST_EMAIL = /@e2e\.local$/i;
/**
 * Named survivors — `founder` above all (the deploy credential's account: it holds the Prime Minister's seat).
 * The same list `scripts/purge-test-characters.ts` keeps for the browser tests.
 */
const NEVER_PURGE = new Set(['founder', 'dev', 'default', 'altplayer', 'walker', 'smith', 'smith2', 'diag', 'speaker']);
/** The fixture pack: its rows are the scaffold, and its claims take back what a test held. */
const FIXTURE_PACK = 'test-fixtures';
const SCAFFOLD_ROOT = '/world/testbed';
/** The fixture pack's title claims, longest first: an extent goes back to the group that claims it. */
const SCAFFOLD_CLAIMS: ReadonlyArray<{ extent: string; group: string }> = [
  { extent: '/world/testbed/annex', group: '/world/terminus/groups/testbed-annex' },
  { extent: '/world/testbed', group: '/world/terminus/groups/testbed' },
];

const TestHarnessApiCallers = SecurityPolicies.FromModule(
  '/api/test-harness#TestHarnessApi',
);

/**
 * What `stage` may call: the mutators a row authors (`set*`), the
 * additive ones (`add*`, `pond`), a cache drop so a read sees what
 * was staged, and a house's `appoint` — a seat a drive's character must
 * hold that no player path reaches (eternal-city W6: the bar's buying
 * seat, for a trade buyer), and a Durable's `wear` — an assembly's wear
 * lands on the part its bill says wears (a toilet's flush valve), which no
 * setter reaches: `setCondition` lowers the whole's own gauge, which a
 * sound mend of the part never restores (sanitation D112). Never an
 * arbitrary method — the seam stages STATE.
 */
const STAGEABLE_METHOD = /^(set[A-Z]\w*|add[A-Z]\w*|pond|invalidateCache|appoint|wear)$/;

/** What `testharness stage` did. */
export interface StageReport {
  path: string;
  /** Null when it was only stood. */
  method: string | null;
  /** The method's return, JSON-safe (`null` for none). */
  result: unknown;
}

/** What a clock jump reports. */
export interface ClockJump {
  /** Game-seconds before the jump. */
  readonly before: number;
  /** Game-seconds after it (the clock is held while the world settles). */
  readonly after: number;
  /** Real milliseconds the world took to catch up. */
  readonly settledMs: number;
  /** False when the backlog was still draining at the timeout. */
  readonly quiet: boolean;
}

/** What a wall-clock jump reports (front-page D7): the real instant either side, epoch ms. */
/** The trackers asked for, recounted, and what stands beside them (sweep-2 PG4). */
export interface RecountReport {
  readonly trackers: readonly TrackedAudit[];
  /** Asked for, and read by nobody since the boot: they keep nothing yet. */
  readonly unread: readonly string[];
  /** What a leak would show in: schedules, feeds of cards, event subscriptions, objects. */
  readonly standing: { readonly schedules: number; readonly feeds: number; readonly subscriptions: number; readonly objects: number };
}

export interface WallJump {
  readonly before: number;
  readonly after: number;
}

/** What a weather pin (or its release) reports. */
export interface WeatherPinReport {
  /** The Locality pinned — the one covering the scope asked for. */
  readonly locality: string;
  /** The pin now on it, or null once released. */
  readonly pin: { type: WeatherType; mode: WeatherPinMode; airK?: number } | null;
}

/**
 * Where a staged ship is put: a node of a sea by its path —
 * she lies at it — or a citation on a frame (`{frame, cite}`: the river's
 * `estuary-1.2`, the chart's `lat,lon` or a node path).
 */
export type ShipStagePlace = { node: string } | { frame: string; cite: string };

/** How a ship is staged. */
export interface ShipStageSpec {
  /** Where she lies — a sea's node or a citation on a frame. */
  at?: ShipStagePlace;
  /**
   * ⭐ The band her hull READS once staged: `sound · weathered · worn ·
   * shabby · dilapidated` — after any `sleptDays`, which she weathered
   * into it through.
   */
  hull?: string;
  /** Liters in her bilge, as staged (before any `sleptDays` fill it further). */
  bilgeL?: number;
  /**
   * ⭐ Game-days she has lain unattended: her bilge has filled over
   * them at every band her hull weathered through. With `hull`, the hull
   * reads that band now; without, she has aged that long too.
   */
  sleptDays?: number;
  /**
   * ⭐ Her bilge to her deck, and the water decides: in deep water her
   * settling window opens — everyone aboard is told, and has their acts —
   * and with nobody aboard she goes down at once; at a mud berth she settles
   * onto the bottom. Applied after the rest of the spec.
   */
  settling?: boolean;
  /**
   * The government whose register a ship named by her NAME is looked up in
   * (`flag terminus-city`) — the City of Terminus by default. A register
   * is reached from the government that keeps it; none is searched.
   */
  flag?: string;
}

/** The register a ship named by name is staged out of, unless the spec names another. */
const DEFAULT_STAGE_FLAG = 'terminus-city';

/** Where in each band a staged hull is put — the band's middle, so a minute's clock does not tip it. */
const STAGED_CONDITION: Record<string, number> = {
  sound: 1,
  weathered: 0.8,
  worn: 0.6,
  shabby: 0.375,
  dilapidated: 0.1,
};

/** What staging a ship reports. */
export interface ShipStageReport {
  /** The ship staged, by row path. */
  readonly ship: string;
  /** The frame she is on now, by path, and where on it. */
  readonly frame: string;
  readonly at: FramePos | null;
  /**
   * The zone her deck stands in, by identity — her copy of her kind's zone
   * (zone-instancing D11/D12) — or null when her rooms are not standing.
   */
  readonly zone?: string | null;
}

/** What `testharness gravity-set` did (size and carrying drive 19). */
export interface GravityReport {
  /** The place, by template path. */
  readonly place: string;
  /** Its own override now, m/s² — null when it inherits. */
  readonly own: number | null;
  /** What it reads now (the override, else the resolved chain). */
  readonly now: number;
}

/** What `testharness tire` left (organism-sleep D19): the body, its sleep
 * level, and whether it fell asleep on the reconcile. */
export interface TireReport {
  readonly body: string;
  readonly sleepPct: number;
  readonly asleep: boolean;
}

/** What `testharness soil` did (sleep D17). */
export interface SoilReport {
  readonly thing: string;
  readonly kind: string;
  /** The thing's soil band after the deposit. */
  readonly band: string;
}

/** What `testharness afflict` did (size and carrying drive 15). */
export interface AfflictReport {
  readonly character: string;
  readonly condition: string;
  /** How the body reads after it: conscious, unconscious or dead. */
  readonly consciousness: string;
}

/**
 * What `testharness body` reads (organism-biology D16): the body of one
 * individual as a drive needs to assert on it — its stage, sex and names,
 * the conditions it carries, its core temperature, what it can still do,
 * the parts it has lost, and (with `perceiving`) whether it perceives
 * another.
 */
export interface BodyReport {
  readonly body: string;
  /** The body's runtime id — a drive's handle for `#<id>` and an eval (mind W6). */
  readonly id: string;
  readonly species: string | null;
  readonly stage: string | null;
  readonly sex: string | null;
  readonly alive: boolean;
  readonly keywords: readonly string[];
  readonly conditions: readonly { templatePath: string; stage: number }[];
  readonly traumas: readonly { type: string; site: string; severity: number; mechanism: string | null }[];
  readonly coreK: number | null;
  /** The body's insulation as it stands, clo (worn + its own coat at fill). */
  readonly clo: number | null;
  readonly capacities: Readonly<Record<string, string>>;
  readonly missing: readonly string[];
  readonly massKg: number | null;
  /** ⭐ How well it rests where it is (sleep D9): the quality and its reasons. */
  readonly rest: { quality: number; reasons: readonly string[]; on: string | null } | null;
  /** The `sleep` reserve, % (sleep D7) — null on a body that carries none. */
  readonly sleepPct: number | null;
  /**
   * ⭐ The mind (mind W1): its level and word, and what its readers read —
   * the fight's edge (the `composure` input to sharpness), mana's recovery
   * factor and how much longer a long act takes. Null on a body with no mind.
   */
  readonly mind?: { pct: number; band: string; edge: number; mana: number; stretch: number; fainted: boolean } | null;
  /** ⭐ The heat budget as it stands (cast-in-winter W1): air, clo, watts made and lost, regime. */
  readonly budget?: HeatBudgetReport | null;
  /**
   * ⭐ What it holds to void (sanitation W10): the bladder (L), the bowel
   * (kg), the urge's band and whether its kind voids at all. Null on a body
   * with no elimination.
   */
  readonly elimination?: { bladderL: number; bowelKg: number; urge: string; producesWaste: boolean } | null;
  /** ⭐ Satiation and hydration as they stand, % of capacity (sanitation W10: #317, #364). */
  readonly reserves?: Readonly<Record<string, number>>;
  /** Present iff `perceiving` was named: does this body perceive it? */
  readonly perceives?: boolean;
}

/** What `testharness sound` made heard (species W3). */
export interface SoundReport {
  /** The place it sounded in. */
  readonly place: string;
  /** Its level at the source, dB. */
  readonly db: number;
  /** What it was, as the room heard it. */
  readonly heard: string;
}

/** What `testharness competence` staged (species W5). */
export interface CompetenceReport {
  readonly body: string;
  readonly discipline: string;
  /** The band the evidence was staged to (a body already higher reads higher). */
  readonly band: string;
}

/** What `testharness light` pinned (species W5). */
export interface LightPinReport {
  readonly place: string;
  /** The band pinned; `null` once released. */
  readonly band: string | null;
}

/** What `testharness mind` staged or read (mind W1). */
export interface MindReport {
  readonly body: string;
  /** The level, % — null on a body with no mind. */
  readonly pct: number | null;
  readonly band: string;
}

/** What `testharness palate-stage` taught: one food, so often, over so long. */
export interface PalateStageReport {
  readonly body: string;
  readonly food: string;
  readonly times: number;
  readonly over: string;
}

/** What `testharness pool` set (mind W1). */
export interface ReserveReport {
  readonly body: string;
  readonly key: string;
  readonly pct: number;
}

/** What `testharness hazard` laid: one hazard on the floor, and who it says left it. */
export interface HazardReport {
  readonly id: string;
  readonly hazard: string;
  readonly leftBy: string | null;
}

/** What `testharness garment` made: one piece, in one size of a people. */
export interface GarmentReport {
  readonly id: string;
  readonly garment: string;
  readonly size: string;
  readonly people: string;
}

/** What `testharness body-measure` read, or left: one body's own size. */
export interface MeasureReport {
  readonly body: string;
  /** Its height and foot, meters; `null` where there is none to read. */
  readonly statureM: number | null;
  readonly footM: number | null;
  readonly massKg: number | null;
}

/** What `testharness beat` fired (culture-language W9a). */
export interface BeatReport {
  readonly npc: string;
  /** The entry that ran: its `as`, else its brain's path. */
  readonly behavior: string;
}

/** What `testharness trait` seeded (mind W6). */
export interface TraitReport {
  readonly body: string;
  readonly axis: string;
  readonly valence: number;
  /** The lean's band now (`unformed` · `defined` · `entrenched`). */
  readonly band: string;
}

/** What a `testharness body-wound` / `body-sever` landed. */
export interface BodyWoundReport {
  readonly body: string;
  readonly site: string;
  readonly type: string;
  readonly severity: number;
  readonly afflicted: boolean;
  readonly missing: readonly string[];
}

/**
 * What `testharness body-dying` staged (one-clock W7): the crisis asked
 * for, and whether the body's own driver opened its dying window — the
 * window's cause as the body reads it (`dehydration` for `thirst`) and the
 * game seconds left in it.
 */
export interface DyingReport {
  readonly body: string;
  readonly asked: string;
  readonly dying: boolean;
  readonly cause: string | null;
  /** Whole game seconds left in the window, or null when none is open. */
  readonly remainingS: number | null;
}

/** What `testharness soil-moisture` set (one-clock W7). */
export interface SoilMoistureReport {
  readonly pot: string;
  /** The root zone's moisture as a fraction after the stage. */
  readonly fraction: number;
  /** The same, as a percent to one decimal — what the verb says. */
  readonly pct: number;
}

/**
 * The crises `testharness body-dying` stages, each at its own driver's
 * lethal threshold (see {@link TestHarnessLogic.stageDying}).
 */
const DYING_CAUSES = ['exsanguination', 'asphyxiation', 'electrocution', 'hypothermia', 'thirst'] as const;

/** Where a staged bleed is cut: a limb first, then any outside part. */
const BLEED_SITES = ['body.arm.left', 'body.arm.right', 'body.leg.left', 'body.leg.right'] as const;

/** A laceration's energy for a staged bleed — the sleep drive's cut, through a sleeve. */
const STAGED_BLEED_ENERGY = 4;

/** What `testharness daylight-pin` / `daylight-unpin` left. */
export interface DaylightPinReport {
  readonly pin: number | null;
  /** How many living bodies read their seasons under the new day (the fan-out). */
  readonly bodies: number;
}

/** What `testharness standing-history` did (db-performance drive 2). */
export interface StandingHistoryReport {
  /** Past players with history after the stage. */
  readonly subjects: number;
  /** Event rows the stage asked the three ledgers to append. */
  readonly rows: number;
}

/** The identity prefix the staged past players share. */
const PAST_PLAYER_PREFIX = '/platform/agent/Avatar/dbp-past-';
/** How many subjects are staged at once (the pool, less headroom). */
const STAGE_HISTORY_CONCURRENCY = 8;
const DAY_MS = 86_400_000;

/** What `testharness species` did (size and carrying drive 7). */
export interface SpeciesReport {
  readonly character: string;
  readonly species: string;
  /** The body's mass after the change, kg. */
  readonly massKg: number;
}

/**
 * @internal — the logic singleton behind `TestHarnessApi`. Registers at
 * `/platform/idea/api/test-harness`; methods admit only the
 * `TestHarnessApi` face.
 */
export class TestHarnessLogic extends ApiLogic {
  /**
   * ⛔ The line between a blocking drive and the soak lane: one game
   * day. A jump past it is a SPAN step (docs/workflow.md § No merge
   * waits on the clock), refused here unless the caller is a soak run.
   */
  public static readonly BLOCKING_JUMP_CAP_S = 86_400;

  /** See {@link TestHarnessApi.advanceClock}. */
  @CallSecurity(TestHarnessApiCallers)
  public async advanceClock(
    duration: string,
    opts?: { soak?: boolean },
  ): Promise<ClockJump> {
    // ⭐ Refused BEFORE the jump, by the clock's own parser, so the
    // grammar and the line are the same for every door.
    const seconds = WorldClockApi.durationSeconds(duration);
    if (seconds > TestHarnessLogic.BLOCKING_JUMP_CAP_S && !opts?.soak) {
      const days = (seconds / 86_400).toFixed(1);
      throw new Error(
        `test clock: a jump of '${duration}' (${days} game days) is a SPAN ` +
          `step and cannot run in a blocking drive — the line is one game ` +
          `day (docs/workflow.md § No merge waits on the clock). Move the ` +
          `step to a .soak. file (<feature>.soak.wire.test.ts, run by ` +
          '`pnpm wire:soak`), or shorten it to a day or less.',
      );
    }
    // (On a fresh ROOT — TestHarnessApi.advanceClock opens it.)
    const before = WorldClockApi.getNow().rawValue();
    WorldClockApi.advance(duration);
    const after = WorldClockApi.getNow().rawValue();
    console.info(
      `TestHarness: advanced world-time '${duration}' ` +
        `(${Math.round(before)}s → ${Math.round(after)}s)`,
    );
    // ⭐ The jump returns when the world has caught up with it (river D46,
    // pass 17): everything the skipped interval fired queues its reads and
    // writes behind the pool, and a drive that jumps again before they land
    // stacks one jump's backlog on the next — ~21,000 queries at 12 s each,
    // and the process grew until the box went down.
    const t0 = Date.now();
    // ⭐ The clock is HELD while it settles: the world runs at its scale
    // in real time, so a minute's wait would land the jump many game
    // minutes past where the drive asked (pass 18: a quarter of an hour's
    // jump landed past the boat it was for). Held, nothing new fires and
    // the jump lands exactly. Never left held: resumed whatever happens.
    const held = !WorldClockApi.isPaused();
    if (held) WorldClockApi.pause();
    let quiet = false;
    try {
      // Under the wire client's 300 s header timeout, so a slow drain
      // reports rather than drops.
      quiet = await PersistApi.whenQuiet(500, 240_000);
    } finally {
      if (held) WorldClockApi.resume();
    }
    const settledMs = Date.now() - t0;
    console.info(
      `TestHarness: the jump settled in ${settledMs} ms` +
        (quiet
          ? ''
          : ' — NOT quiet at the timeout; the backlog is still draining'),
    );
    return { before, after, settledMs, quiet };
  }

  /** See {@link TestHarnessApi.clockNow}. */
  @CallSecurity(TestHarnessApiCallers)
  public clockNow(): number {
    return WorldClockApi.getNow().rawValue();
  }

  /**
   * See {@link TestHarnessApi.advanceWallClock}. ⭐ No cap (front-page D7):
   * a wall jump fires nothing and replays nothing — the game clock stays
   * where it is, and a real deadline acts at the first read after it.
   */
  @CallSecurity(TestHarnessApiCallers)
  public advanceWallClock(seconds: number): WallJump {
    if (!Number.isFinite(seconds) || seconds <= 0) {
      throw new Error(`test wall clock: a jump is a positive number of seconds (got ${seconds})`);
    }
    const before = WorldClockApi.wallNowMs();
    WorldClockApi.advanceWall(seconds * 1000);
    return { before, after: WorldClockApi.wallNowMs() };
  }

  /** See {@link TestHarnessApi.recount}. */
  @CallSecurity(TestHarnessApiCallers)
  public async recount(names: readonly string[]): Promise<RecountReport> {
    const trackers: TrackedAudit[] = [];
    const unread: string[] = [];
    for (const name of names) {
      const audit = await TrackedApi.auditNamed(name);
      if (audit === null) unread.push(name);
      else trackers.push(audit);
    }
    const clock = StuffApi.findByTemplatePath<WorldClockRegistry>(TemplatePaths.worldClockRegistry);
    const events = StuffApi.findByTemplatePath<EventSubscriptions>('/platform/idea/EventSubscriptions');
    return {
      trackers,
      unread,
      standing: {
        schedules: clock?.scheduleCount() ?? 0,
        feeds: CardApi.feedCount(),
        subscriptions: events?.subscriptionCount() ?? 0,
        objects: StuffApi.getObjectCount(),
      },
    };
  }

  /** See {@link TestHarnessApi.pinWeather}. */
  @CallSecurity(TestHarnessApiCallers)
  public async pinWeather(
    scope: string,
    type: string,
    mode: WeatherPinMode = 'frozen',
  ): Promise<WeatherPinReport> {
    // A kind is real iff the weather model has a profile for it — the
    // table the grammar itself runs on, not a second list kept here.
    if (!Object.prototype.hasOwnProperty.call(WEATHER_PROFILES, type)) {
      throw new Error(
        `testharness weather: '${type}' is not a weather kind — the model ` +
          `knows ${Object.keys(WEATHER_PROFILES).join(', ')}`,
      );
    }
    // An air pin outlives a change of kind: only `weather-unpin` drops it.
    const airK = (await this.localityOf(scope)).getWeatherPin()?.airK;
    return this.setPin(scope, { type: type as WeatherType, mode, ...(airK !== undefined ? { airK } : {}) });
  }

  /** See {@link TestHarnessApi.pinAir}. */
  @CallSecurity(TestHarnessApiCallers)
  public async pinAir(scope: string, airK: number | null): Promise<WeatherPinReport> {
    if (airK !== null && !(Number.isFinite(airK) && airK > 150 && airK < 360)) {
      throw new Error(`testharness air-pin: ${airK} K is not an air temperature (150–360 K)`);
    }
    const current = (await this.localityOf(scope)).getWeatherPin();
    const { airK: _old, ...kind } = current ?? { type: 'clear' as WeatherType, mode: 'frozen' as WeatherPinMode };
    return this.setPin(scope, airK === null ? kind : { ...kind, airK });
  }

  /** See {@link TestHarnessApi.unpinWeather}. */
  @CallSecurity(TestHarnessApiCallers)
  public async unpinWeather(scope: string): Promise<WeatherPinReport> {
    return this.setPin(scope, null);
  }

  /** See {@link TestHarnessApi.setGravity}. */
  @CallSecurity(TestHarnessApiCallers)
  public async setGravity(scope: string, ms2: number | null): Promise<GravityReport> {
    if (ms2 !== null && !(Number.isFinite(ms2) && ms2 >= 0)) {
      throw new Error(`testharness gravity-set: a value in m/s² (0 or more), or \`clear\` (got ${ms2})`);
    }
    const place = await StuffApi.singleton<Stuff>(scope).catch(() => null);
    if (place === null || place.isDestroyed()) throw new Error(`testharness gravity-set: nothing loads at '${scope}'`);
    if (!MixinApi.isAtmospheric(place)) throw new Error(`testharness gravity-set: '${scope}' has no gravity of its own`);
    // The place's own authored override — what a row's `gravity:` sets —
    // so what it presses and what it weighs follow at once (D5, D6).
    place.setGravity(ms2 === null ? null : Quantity.of(ms2, 'm/s²'));
    return {
      place: place.getTemplatePath() ?? scope,
      own: ms2,
      now: place.gravityNow().rawValue(),
    };
  }

  /** See {@link TestHarnessApi.stageTitleDrift}. */
  @CallSecurity(TestHarnessApiCallers)
  public async stageTitleDrift(extent: string, holder: string): Promise<{ extent: string; event: string }> {
    const m = /^(group|player|org):(.+)$/.exec(holder);
    if (!extent.startsWith('/') || !m) {
      throw new Error(
        'testharness title-drift <extent> <holder> — the holder is group:<path>, player:<path> or org:<path>',
      );
    }
    const owner: ParcelOwner =
      m[1] === 'group'
        ? { kind: 'group', path: m[2]! }
        : { kind: m[1] === 'player' ? 'player' : 'organization', templatePath: m[2]! };
    const record = await ParcelRecord.findByExtent(extent);
    if (!record) throw new Error(`testharness title-drift: no title at ${extent}`);
    const from = record.getOwner();
    await record.writeOwner(owner);
    // A group is left as an older install's grant would have left it; anyone
    // else came by a sale.
    const event = new ParcelEvent();
    event.extent = extent;
    event.event = owner.kind === 'group' ? 'grant' : 'transfer';
    event.from = owner.kind === 'group' ? null : from;
    event.to = owner;
    event.at = Date.now();
    await event.save();
    return { extent, event: event.event };
  }

  /** See {@link TestHarnessApi.stageArchiveNight}: one copy, dated `daysAhead` days from now. */
  @CallSecurity(TestHarnessApiCallers)
  public async stageArchiveNight(daysAhead: number): Promise<ArchiveAct | null> {
    if (!(Number.isInteger(daysAhead) && daysAhead >= 0 && daysAhead <= 400)) {
      throw new Error(`testharness archive-night: days ahead is a whole number from 0 to 400 (got ${daysAhead})`);
    }
    const { ArchiveApi } = await import('../../../api/archive');
    return ArchiveApi.copy({ at: Date.now() + daysAhead * DAY_MS });
  }

  /** See {@link TestHarnessApi.stageCloseWeek}: the current standing week, closed now. */
  @CallSecurity(TestHarnessApiCallers)
  public async stageCloseWeek(): Promise<WeekClose> {
    const { StandingApi } = await import('../../../api/standing');
    const { AppApi } = await import('../../../api/app');
    const { AppSettingKeys } = await import('../../../lib/config/AppSettings');
    const { StandingWeek } = await import('../../../lib/standing/StandingWeek');
    const week = new StandingWeek(AppApi.setting(AppSettingKeys.standingWeekOpens) ?? null).weekOf(WorldClockApi.wallNowMs());
    if (!week) throw new Error('testharness close-week: no law names the standing week (Standing Act A.1)');
    return StandingApi.closeWeek(week.name);
  }

  /** See {@link TestHarnessApi.stageBucketRoll}. */
  @CallSecurity(TestHarnessApiCallers)
  public async stageBucketRoll(): Promise<number> {
    const { StandingApi } = await import('../../../api/standing');
    return StandingApi.rollPlay();
  }

  /** See {@link TestHarnessApi.stageSetting}. */
  @CallSecurity(TestHarnessApiCallers)
  public async stageSetting(key: string, value: string): Promise<{ before: string }> {
    if (!/^[A-Za-z][\w.-]*$/.test(key)) throw new Error(`testharness setting: '${key}' is not a setting key`);
    const { AppApi } = await import('../../../api/app');
    return AppApi.stageSetting(key, value);
  }

  /**
   * See {@link TestHarnessApi.stageReloadSet}: the reload set of one source
   * file — the file and every file that imports it, by an
   * {@link ImportGraph} over the kernel's `src/` and every pack's `source/`
   * read now. `path` is absolute or relative to the repository. ⛔ Refuses
   * a set that reaches an Api, backend or services file (none of them is
   * reloadable) or more than 40 dependents (the reload set's bound) — a test
   * world's tool, not the follower's classifier.
   */
  @CallSecurity(TestHarnessApiCallers)
  public async reloadSetOf(path: string): Promise<string[]> {
    // The follower's own scan: one reading of the source tree.
    const { MasterFollower } = await import('../../../../backend/MasterFollower');
    const { sources, layout, repoRoot: repo } = MasterFollower.get().scanSources();
    const file = isAbsolute(path) ? path : resolve(repo, path);
    if (!sources.has(file)) {
      throw new Error(`testharness reload-set: ${path} is not a source file of the server or a pack`);
    }
    const graph = new ImportGraph(sources, layout);
    const dependents = graph.dependentsOf([file]);
    if (dependents.size > 40) {
      throw new Error(`testharness reload-set: ${path} reaches ${dependents.size} files (40 at most)`);
    }
    const set = [file, ...dependents];
    const unreloadable = set.filter((f) => /\/mud\/api\/|\/src\/backend\/|\/src\/services\//.test(f));
    if (unreloadable.length > 0) {
      throw new Error(`testharness reload-set: ${path} reaches ${unreloadable.map((f) => f.slice(repo.length + 1)).join(', ')}`);
    }
    return set;
  }

  /**
   * See {@link TestHarnessApi.stageStandingHistory}. For each of `count`
   * past players (`/platform/agent/Avatar/dbp-past-<i>`, nobody's body),
   * append three renown receptions through renown's own door, spread over
   * the past week. Idempotent: a subject that already has its three
   * receptions gets no more. (Play and Make are standing-ledger lines now —
   * standing plan W1 — so there is no participation or producer log to
   * stage.)
   */
  @CallSecurity(TestHarnessApiCallers)
  public async stageStandingHistory(count: number): Promise<StandingHistoryReport> {
    if (!(Number.isInteger(count) && count > 0 && count <= 5000)) {
      throw new Error(`testharness standing-history: a count is a whole number from 1 to 5000 (got ${count})`);
    }
    const now = Date.now();
    const gameNow = WorldClockApi.getNow().rawValue();
    let rows = 0;
    const one = async (i: number): Promise<void> => {
      const subject = `${PAST_PLAYER_PREFIX}${i}`;
      // A test world's staging reads a past player's log (privacy-holes W4):
      // the world's read, and only the count leaves.
      const have = await AccessApi.asWorld('test-harness', async () =>
        (await RenownApi.eventsFor(subject)).filter((e) => e.kind === 'reception').length,
      );
      for (let d = have + 1; d <= 3; d++) {
        await RenownApi.append({
          subject,
          source: `${PAST_PLAYER_PREFIX}${(i + 1) % count}`,
          kind: 'reception',
          at: gameNow - d * 2 * 86_400,
          realAt: now - d * 2 * DAY_MS,
        });
        rows++;
      }
    };
    let next = 0;
    const worker = async (): Promise<void> => {
      while (next < count) await one(next++);
    };
    await Promise.all(Array.from({ length: Math.min(STAGE_HISTORY_CONCURRENCY, count) }, worker));
    return { subjects: count, rows };
  }

  /**
   * See {@link TestHarnessApi.afflict}. A condition with a toxin behind it
   * (anesthesia) is DOSED — its stage is a live read of the burden, so an
   * affliction record alone would be read back to nothing — to its top
   * band; any other is afflicted at `stage`. The body is then read once, so
   * whatever going under does (its hands let go, D13) happens now.
   */
  @CallSecurity(TestHarnessApiCallers)
  public async afflict(handle0: string, conditionPath: string, asked?: number): Promise<AfflictReport> {
    const stage = asked ?? 1;
    // The stage is the logic's to judge, not the verb's (lint:controller-decisions).
    // ⭐ Stage 0 RELIEVES (organism-biology D16): the staged twin of a
    // condition's clearing, so a drive can take a cow out of milk.
    if (!(Number.isFinite(stage) && stage >= 0)) throw new Error(`testharness afflict: a stage is a number, 0 to relieve (got ${stage})`);
    const body = await this.bodyByHandle(handle0, 'afflict');
    const handle = body.getPresentation();
    const row = await StuffApi.singleton<Stuff>(conditionPath).catch(() => null);
    if (!(row instanceof Condition)) throw new Error(`testharness afflict: '${conditionPath}' is not a condition`);
    if (!MixinApi.isVitals(body)) throw new Error(`testharness afflict: '${handle}' has no vitals`);
    if (stage === 0) {
      for (const c of [...body.getConditions()]) {
        if (c.kind === 'affliction' && c.templatePath === conditionPath) body.relieve(c);
      }
      return { character: handle, condition: conditionPath, consciousness: body.getConsciousness() };
    }
    const toxin = row.getToxinBehavior();
    if (toxin !== null && MixinApi.isMetabolic(body)) {
      // Bring the body current FIRST, or the dose is cleared at once by the
      // reconcile of every minute since its last read (the drive's first
      // staging read back `conscious`).
      body.getConsciousness();
      // Past the top band, and enough over it to hold for a game hour at
      // the row's clearance — long enough to be searched.
      const top = Math.max(0, ...toxin.bands.map((b) => b.threshold));
      const at = (): number =>
        body
          .getConditions()
          .reduce((n, c) => (c.kind === 'affliction' && c.templatePath === conditionPath ? Math.max(n, c.stage) : n), 0);
      if (asked === undefined && !toxin.storeRaw) {
        body.introduceToxin(toxin.toxinType, top * 1.5 + toxin.clearanceRate * 60);
      } else {
        // ⭐ An asked-for stage (or a store-raw toxin — alcohol stores
        // GRAMS against bands read in BAC, so no threshold is a dose) is
        // reached by dosing in small steps until the body reads it (found
        // by the pain drive: alcohol staged at 0).
        const target = asked ?? Math.max(1, ...toxin.bands.map((b) => b.severity));
        const step = toxin.storeRaw ? 2 : Math.max(top, 1) / 20;
        for (let i = 0; i < 500 && at() < target; i++) body.introduceToxin(toxin.toxinType, step);
      }
      if (!body.getConditions().some((c) => c.kind === 'affliction' && c.templatePath === conditionPath)) {
        body.afflict({ kind: 'affliction', templatePath: conditionPath, stage, elapsed: 0 });
      }
    } else if (row.getPathogenBehavior()?.reach === 'infect' && MixinApi.isMetabolic(body)) {
      // ⭐ An infection is a LOAD in the body, not a bare record (sanitation
      // W10): an affliction with no `pathogenLoad` cleared at the next read,
      // so the staged twin takes the organism in as a meal would, at the
      // load a contaminating event deposits — its incubation still runs.
      body.getConsciousness();
      const organism = conditionPath.slice(conditionPath.lastIndexOf('/') + 1);
      body.takeInPathogens({ [organism]: 1 });
    } else {
      body.afflict({ kind: 'affliction', templatePath: conditionPath, stage, elapsed: 0 });
    }
    return {
      character: handle,
      condition: conditionPath,
      consciousness: body.getConsciousness(),
    };
  }

  /** See {@link TestHarnessApi.bodyReport}. */
  @CallSecurity(TestHarnessApiCallers)
  public async bodyReport(handle: string, otherHandle: string | null): Promise<BodyReport> {
    const body = await this.bodyByHandle(handle, 'body');
    const other = otherHandle === null ? null : await this.bodyByHandle(otherHandle, 'body');
    const organism = MixinApi.isOrganism(body) ? body : null;
    const vitals = MixinApi.isVitals(body) ? body : null;
    const capacities: Record<string, string> = {};
    if (vitals) for (const k of BODY_CAPACITIES) capacities[k] = vitals.capacity(k);
    let coreK: number | null = null;
    let clo: number | null = null;
    if (vitals && MixinApi.isThermalRegulation(body)) {
      coreK = vitals.getVitalSign('coreTemperature').rawValue();
      clo = Math.round(body.insulationClo() * 1000) / 1000;
    }
    const conditions = (vitals?.getConditions() ?? [])
      .filter((c): c is AfflictionRecord => c.kind === 'affliction')
      .map((c) => ({ templatePath: c.templatePath, stage: c.stage }));
    const traumas = (vitals?.getConditions() ?? [])
      .filter((c): c is Trauma => c.kind === 'trauma')
      .map((t) => ({ type: t.type, site: t.site, severity: t.severity, mechanism: t.mechanism ?? null }));
    const report: BodyReport = {
      body: body.getPresentation(),
      id: body.stuffId,
      species: organism?.getSpecies()?.getTemplatePath() ?? null,
      stage: organism?.getLifeStage() ?? null,
      sex: organism?.getSex() ?? null,
      alive: organism?.isAlive() ?? false,
      keywords: MixinApi.isPerceptible(body) ? [...body.getKeywords()] : [],
      conditions,
      traumas,
      coreK,
      clo,
      capacities,
      missing: vitals?.getMissingParts().map((p) => p.key) ?? [],
      massKg: MixinApi.isTangible(body) ? body.getMass().rawValue() : null,
      rest: vitals
        ? (() => {
            const r = vitals.restRead();
            return { quality: Math.round(r.quality * 1000) / 1000, reasons: r.reasons, on: r.host?.getPresentation() ?? null };
          })()
        : null,
      // ⭐ Through the body's own sleep read (organism-sleep D19): never
      // `getReserve`, which reconciles an animal's metabolism (R2).
      sleepPct: MixinApi.isSleepRegulation(body)
        ? (() => {
            const pct = body.sleepLevelPct();
            return pct === null ? null : Math.round(pct * 10) / 10;
          })()
        : null,
      budget: MixinApi.isThermalRegulation(body) ? body.heatBudget() : null,
      mind: MixinApi.isEquanimity(body) && body.hasMind()
        ? (() => {
            const band = body.equanimityBand();
            return {
              pct: Math.round((body.equanimityLevelPct() ?? 0) * 10) / 10,
              band,
              edge: body.equanimityFactor('sharpness'),
              mana: body.equanimityFactor('mana'),
              stretch: body.longActStretch(),
              fainted: body.isFainted(),
            };
          })()
        : null,
      elimination: MixinApi.isElimination(body)
        ? {
            bladderL: Math.round(body.getBladderL() * 1000) / 1000,
            bowelKg: Math.round(body.getBowelKg() * 1000) / 1000,
            urge: body.urgeBand(),
            producesWaste: body.producesWaste(),
          }
        : null,
      reserves: MixinApi.isReserved(body)
        ? (() => {
            const out: Record<string, number> = {};
            for (const key of ['satiation', 'hydration']) {
              const r = body.getReserve(key);
              const cap = r?.capacity.rawValue() ?? 0;
              if (r && cap > 0) out[key] = Math.round((r.current.rawValue() / cap) * 1000) / 10;
            }
            return out;
          })()
        : {},
    };
    if (other === null) return report;
    return { ...report, perceives: PerceptionApi.perceives(body, other) };
  }

  /** See {@link TestHarnessApi.tire}. */
  @CallSecurity(TestHarnessApiCallers)
  public async tire(handle: string, pct: number): Promise<TireReport> {
    const body = await this.bodyByHandle(handle, 'tire');
    const living =
      MixinApi.isSleepRegulation(body) && MixinApi.isOrganism(body) && MixinApi.isReserved(body) && MixinApi.isVitals(body);
    if (!living) throw new Error(`testharness tire: '${body.getPresentation()}' is not a living body`);
    if (!(Number.isFinite(pct) && pct >= 0 && pct <= 100)) {
      throw new Error(`testharness tire: a level is a percent from 0 to 100 (got ${pct})`);
    }
    await body.ensureSpecies();
    const now = body.sleepLevelPct();
    if (now === null) throw new Error(`testharness tire: '${body.getPresentation()}' carries no sleep reserve`);
    body.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(pct - now, '%'));
    // The staged level voids an awake body's alarm, which was foretold from
    // the level it replaces: the read below settles the rule at once (D5).
    if (!body.isSleeping()) body.setSleepNextAtS(0);
    const after = body.sleepLevelPct() ?? pct;
    if (MixinApi.isBehaved(body)) body.requestBeat();
    return { body: body.getPresentation(), sleepPct: Math.round(after * 10) / 10, asleep: body.isSleeping() };
  }

  /**
   * See {@link TestHarnessApi.emitSound}. One sound event at `db` beside the
   * body `handle` names, through the same audible gather every sound rides:
   * each hearer — this room and the rooms the sound reaches — hears it if it
   * ARRIVES at or above its own threshold (its kind's hearing, species D8).
   * The body it sounds beside is its source and is not told.
   */
  @CallSecurity(TestHarnessApiCallers)
  public async emitSound(handle: string, db: number, words: string): Promise<SoundReport> {
    if (!(Number.isFinite(db) && db <= 194)) {
      throw new Error(`testharness sound: a level in dB, 194 at most (got ${db})`);
    }
    const noun = GrammarApi.withoutArticle(words);
    if (noun === '') throw new Error('testharness sound: say what the sound is (`sound 5 dropped pin`)');
    const source = await this.bodyByHandle(handle, 'sound');
    const place = MixinApi.isContainable(source) ? source.getEnclosingPlace() : null;
    if (!place) throw new Error(`testharness sound: '${source.getPresentation()}' is not anywhere`);
    const heard = `${GrammarApi.articleFor(noun)} ${noun}`;
    MessageApi.scene(source)
      .topic('sense.surroundings')
      .modality('hearing')
      .meta({ acousticDb: db })
      .toAudible(Mml.compose`${GrammarApi.cap(heard)}.`, { descriptor: noun })
      .send();
    return { place: place.getPresentation(), db, heard };
  }

  /**
   * See {@link TestHarnessApi.stageCompetence}. Evidence in one
   * Discipline at the run its band asks (`Competence.seedRunFor`), recorded
   * through the exercise door as deeds (only a dossier writes `claim` rows)
   * and appended to whatever the body has. The band reported is the one
   * staged: reading the body's own band back would be a world read of a
   * private competence, which a staging tool has no need of.
   */
  @CallSecurity(TestHarnessApiCallers)
  public async stageCompetence(handle: string, discipline: string, band: string): Promise<CompetenceReport> {
    const body = await this.bodyByHandle(handle, 'competence');
    if (!MixinApi.isAdvancing(body)) throw new Error(`testharness competence: '${body.getPresentation()}' keeps no competence`);
    if (!(COMPETENCE_BANDS as readonly string[]).includes(band)) {
      throw new Error(`testharness competence: a band is ${COMPETENCE_BANDS.join(', ')} (got '${band}')`);
    }
    const run = Competence.seedRunFor(band as CompetenceBandName);
    if (!run) throw new Error(`testharness competence: no run of evidence reaches ${band}`);
    const exercise = Exercise.from('/platform/idea/cmd/system/testharness/TestHarnessCompetenceController', { discipline, difficulty: run.difficulty });
    if (exercise === null) throw new Error('testharness competence: name a Discipline');
    for (let i = 0; i < run.count; i++) await body.recordExercise(exercise, { outcome: 'success' });
    return { body: body.getPresentation(), discipline, band };
  }

  /**
   * See {@link TestHarnessApi.pinLight}. Every viewer in the place the body
   * stands in reads `band` until released — the lamps and the sky are not
   * touched.
   */
  @CallSecurity(TestHarnessApiCallers)
  public async pinLight(handle: string, band: string | null): Promise<LightPinReport> {
    const body = await this.bodyByHandle(handle, 'light');
    const place = MixinApi.isContainable(body) ? body.getEnclosingPlace() : null;
    if (!place) throw new Error(`testharness light: '${body.getPresentation()}' is not anywhere`);
    if (band !== null && !(LIGHT_BANDS as readonly string[]).includes(band)) {
      throw new Error(`testharness light: a band is ${LIGHT_BANDS.join(', ')} or clear (got '${band}')`);
    }
    const vision = PerceptionApi.modalityByName('vision') as VisionModality;
    vision.pinBand(place, band as LightBand | null);
    return { place: place.getPresentation(), band };
  }

  /** See {@link TestHarnessApi.setMind}. */
  @CallSecurity(TestHarnessApiCallers)
  public async setMind(handle: string, level: string | null): Promise<MindReport> {
    const body = await this.bodyByHandle(handle, 'mind');
    if (!MixinApi.isEquanimity(body)) throw new Error(`testharness mind: '${body.getPresentation()}' is not a mind`);
    if (MixinApi.isOrganism(body)) await body.ensureSpecies();
    if (!body.hasMind()) return { body: body.getPresentation(), pct: null, band: 'steady' };
    if (level !== null && level !== '') {
      // A word stages its middle; a number is the level itself.
      const WORD_PCT: Record<string, number> = { steady: 100, unsettled: 62, frayed: 37, ragged: 12 };
      const pct = level in WORD_PCT ? WORD_PCT[level]! : Number(level);
      if (!(Number.isFinite(pct) && pct >= 0 && pct <= 100)) {
        throw new Error(`testharness mind: a level is steady, unsettled, frayed, ragged or 0–100 (got '${level}')`);
      }
      body.setEquanimityPct(pct);
    }
    return {
      body: body.getPresentation(),
      pct: Math.round((body.equanimityLevelPct() ?? 0) * 10) / 10,
      band: body.equanimityBand(),
    };
  }

  /** See {@link TestHarnessApi.seedTrait}. */
  @CallSecurity(TestHarnessApiCallers)
  public async seedTrait(handle: string, axis: string, valence: number): Promise<TraitReport> {
    const body = await this.bodyByHandle(handle, 'trait');
    if (!MixinApi.isDispositioned(body)) throw new Error(`testharness trait: '${body.getPresentation()}' has no traits`);
    if (!DISPOSITION_AXES.some((a) => a.key === axis)) {
      throw new Error(`testharness trait: '${axis}' is not an axis — ${DISPOSITION_AXES.map((a) => a.key).join(', ')}`);
    }
    if (!(Number.isFinite(valence) && valence !== 0 && Math.abs(valence) <= 100)) {
      throw new Error(`testharness trait: a valence is a signed number up to 100 (got ${valence})`);
    }
    const owner = body.getIdentityPath();
    if (!owner) throw new Error(`testharness trait: '${body.getPresentation()}' has no durable identity`);
    const entry = new DispositionEntry();
    entry.owner = owner;
    entry.kind = 'claim';
    entry.when = WorldClockApi.getNow().rawValue();
    entry.disposition = axis;
    entry.valence = valence;
    entry.archetype = 'test-harness';
    await entry.save();
    const est = await body.traitPosition(axis);
    return { body: body.getPresentation(), axis, valence, band: est.band };
  }

  /**
   * See {@link TestHarnessApi.fireBehavior}. The word names an entry of the
   * NPC's behaviors by its `as`, its brain's path, or its brain's last
   * segment (`idles` for `/lib/behavior/idles`); two entries sharing a last
   * segment must be named by `as` or path. The beat runs through the host's
   * own `fireBeat` — the timer's path, gates and all — and this resolves
   * when it is done.
   */
  @CallSecurity(TestHarnessApiCallers)
  public async fireBehavior(handle: string, word: string): Promise<BeatReport> {
    const npc = await this.bodyByHandle(handle, 'beat');
    if (!MixinApi.isBehaved(npc)) {
      throw new Error(`testharness beat: '${npc.getPresentation()}' has no behaviors`);
    }
    const specs = npc.getBehaviors();
    const keyOf = (s: { as?: string; brain: string }): string => s.as || s.brain;
    const leafOf = (s: { brain: string }): string => s.brain.slice(s.brain.lastIndexOf('/') + 1);
    let hits = specs.filter((s) => keyOf(s) === word || s.brain === word);
    if (hits.length === 0) hits = specs.filter((s) => leafOf(s) === word);
    const named = specs.map((s) => (s.as ? `${s.as} (${leafOf(s)})` : leafOf(s))).join(', ') || 'none';
    if (hits.length === 0) {
      throw new Error(`testharness beat: '${npc.getPresentation()}' has no behavior '${word}' — ${named}`);
    }
    const keys = [...new Set(hits.map(keyOf))];
    if (keys.length > 1) {
      throw new Error(`testharness beat: '${word}' names ${keys.join(' and ')} — name one`);
    }
    const key = keys[0]!;
    const fired = await npc.fireBeat(key);
    if (!fired) {
      throw new Error(`testharness beat: ${npc.getPresentation()}'s ${key} is not running`);
    }
    return { npc: npc.getPresentation(), behavior: key };
  }

  /** See {@link TestHarnessApi.setReserve}. */
  @CallSecurity(TestHarnessApiCallers)
  public async setReserve(handle: string, key: string, pct: number): Promise<ReserveReport> {
    const body = await this.bodyByHandle(handle, 'reserve');
    if (!MixinApi.isReserved(body)) throw new Error(`testharness pool: '${body.getPresentation()}' carries no reserves`);
    if (!(Number.isFinite(pct) && pct >= 0 && pct <= 100)) {
      throw new Error(`testharness pool: a level is a percent from 0 to 100 (got ${pct})`);
    }
    const r = body.getReserve(key);
    if (!r) throw new Error(`testharness pool: '${body.getPresentation()}' carries no '${key}' reserve`);
    const cap = r.capacity.rawValue();
    const target = (cap * pct) / 100;
    body.adjustReserve(key, Quantity.of(target - r.current.rawValue(), r.current.unit));
    if (MixinApi.isExerting(body)) body.noteBodyState();
    return { body: body.getPresentation(), key, pct };
  }

  /** See {@link TestHarnessApi.stagePalate}. */
  @CallSecurity(TestHarnessApiCallers)
  public async stagePalate(handle: string, foodId: string, times: number, over: string): Promise<PalateStageReport> {
    const body = await this.bodyByHandle(handle, 'palate-stage');
    if (!MixinApi.isPalate(body)) throw new Error(`testharness palate-stage: '${body.getPresentation()}' has no palate`);
    const food = StuffApi.findById(foodId.replace(/^#/, ''));
    if (!food) throw new Error('testharness palate-stage: name a food in reach');
    if (!(Number.isInteger(times) && times > 0 && times <= 400)) {
      throw new Error(`testharness palate-stage: say how many times, 1 to 400 (got ${times})`);
    }
    const span = over === '' ? 0 : WorldClockApi.durationSeconds(over);
    const now = WorldClockApi.getNow().rawValue();
    await body.settleMouthful(food);
    // The last of them is now, and the rest are spread back over the span.
    for (let i = times - 1; i >= 0; i--) body.takeMouthful(food, { at: now - (span * i) / times });
    return { body: body.getPresentation(), food: food.getPresentation(), times, over: over || 'one sitting' };
  }

  /**
   * See {@link TestHarnessApi.measureBody}: a stated size, and the mass
   * re-seeded from it (`setSpecies`'s rule).
   */
  @CallSecurity(TestHarnessApiCallers)
  public async measureBody(handle: string, statureM: number | null, footM: number | null): Promise<MeasureReport> {
    const body = await this.bodyByHandle(handle, 'body-measure');
    if (!MixinApi.isOrganism(body)) throw new Error(`testharness body-measure: '${body.getPresentation()}' is not a body`);
    if (footM !== null) body.setBornFoot(footM);
    if (statureM !== null) {
      body.setBornStature(statureM);
      if (MixinApi.isTangible(body)) body.setMass(Quantity.of(0, 'kg'));
    }
    return {
      body: body.getPresentation(),
      statureM: body.bornMeasure('stature'),
      footM: body.bornMeasure('foot'),
      massKg: MixinApi.isTangible(body) ? body.getMass().rawValue() : null,
    };
  }

  /** See {@link TestHarnessApi.layHazard}. */
  @CallSecurity(TestHarnessApiCallers)
  public async layHazard(handle: string, row: string, by: string | null): Promise<HazardReport> {
    const body = await this.bodyByHandle(handle, 'hazard');
    const place = MixinApi.isContainable(body) ? body.getContainer() : null;
    if (place === null) throw new Error(`testharness hazard: '${body.getPresentation()}' stands nowhere to lay it`);
    const leaver = by === null ? null : (await this.bodyByHandle(by, 'hazard')).getIdentityPath();
    const hazard = await StuffApi.clone<Stuff>(row);
    if (!MixinApi.isHazard(hazard) || !MixinApi.isContainable(hazard)) {
      StuffApi.destruct(hazard);
      throw new Error(`testharness hazard: '${row}' is no hazard`);
    }
    if (leaver !== null) hazard.setPlacedBy(leaver);
    ContainmentApi.move(hazard, place);
    return { id: hazard.stuffId, hazard: hazard.getPresentation(), leftBy: leaver };
  }

  /** See {@link TestHarnessApi.garmentInSize}. */
  @CallSecurity(TestHarnessApiCallers)
  public async garmentInSize(handle: string, row: string, size: string): Promise<GarmentReport> {
    const body = await this.bodyByHandle(handle, 'garment');
    const people = MixinApi.isOrganism(body) ? body.getSpeciesPath() : null;
    if (people === null || !MixinApi.isContainer(body)) throw new Error(`testharness garment: '${body.getPresentation()}' is nobody to make it for`);
    const garment = await StuffApi.clone<Stuff>(row);
    if (!MixinApi.isWearable(garment) || !MixinApi.isContainable(garment)) {
      StuffApi.destruct(garment);
      throw new Error(`testharness garment: '${row}' is nothing to wear`);
    }
    await garment.cutToBand(people, size);
    ContainmentApi.move(garment, body);
    return { id: garment.stuffId, garment: garment.getPresentation(), size, people };
  }

  /** See {@link TestHarnessApi.woundBody}. */
  @CallSecurity(TestHarnessApiCallers)
  public async woundBody(handle: string, part: string, channel: string, magnitude: number): Promise<BodyWoundReport> {
    const body = await this.bodyByHandle(handle, 'body-wound');
    if (!MixinApi.isVitals(body)) throw new Error(`testharness body-wound: '${body.getPresentation()}' has no vitals`);
    if (!(Number.isFinite(magnitude) && magnitude > 0)) {
      throw new Error(`testharness body-wound: a magnitude is a number above 0 (got ${magnitude})`);
    }
    if (body.getPart(part) === null) {
      throw new Error(`testharness body-wound: '${body.getPresentation()}' has no part '${part}'`);
    }
    if (!(CHANNELS as readonly string[]).includes(channel)) {
      throw new Error(`testharness body-wound: '${channel}' is not a channel — ${CHANNELS.join(', ')}`);
    }
    const c = channel as Channel;
    const spec: InflictSpec =
      c === 'shock'
        ? { mechanism: 'shock', site: part, current: Quantity.of(magnitude, 'A') }
        : c === 'corrosion'
          ? { mechanism: 'corrosion', site: part, energy: magnitude, corrosiveTo: [], bare: true }
          : { mechanism: c, site: part, energy: magnitude };
    const out = ConditionApi.inflict(body, spec);
    return this.woundReport(body, out);
  }

  /**
   * See {@link TestHarnessApi.severBodyPart}: the REAL avulsion — a
   * `tearing` insult at the sever severity, so the wound, the sever and
   * whatever a sever does in play all happen. Never a woundless loss.
   */
  @CallSecurity(TestHarnessApiCallers)
  public async severBodyPart(handle: string, part: string, sealedByWord: string | null = null): Promise<BodyWoundReport> {
    // ⭐ What sealed the stump is the logic's to judge, not the controller's
    // (one act per controller): `heat` or `corrosion`, else a usage error.
    if (sealedByWord !== null && sealedByWord !== 'heat' && sealedByWord !== 'corrosion') {
      throw new Error('testharness body-sever: a stump is sealed by `heat` or `corrosion`');
    }
    const sealedBy: 'heat' | 'corrosion' | null = sealedByWord;
    const body = await this.bodyByHandle(handle, 'body-sever');
    if (!MixinApi.isVitals(body)) throw new Error(`testharness body-sever: '${body.getPresentation()}' has no vitals`);
    const p = body.getPart(part);
    if (p === null) throw new Error(`testharness body-sever: '${body.getPresentation()}' has no part '${part}'`);
    if (!p.severable) throw new Error(`testharness body-sever: '${part}' is not a part that comes off`);
    const energy = HARM_DEFAULTS.SEVER_SEVERITY / HARM_DEFAULTS.SEVERITY_PER_ENERGY;
    if (sealedBy !== null) {
      // ⭐ A sealed stump (D7): a burn at the site, and the part taken with
      // its seal recorded (heat or a caustic) — it never regrows.
      const out = ConditionApi.inflict(body, { mechanism: 'heat', site: part, energy });
      body.severPart(part, { sealed: sealedBy });
      return this.woundReport(body, out);
    }
    const out = ConditionApi.inflict(body, { mechanism: 'tearing', site: part, energy });
    return this.woundReport(body, out);
  }

  /** See {@link TestHarnessApi.killBody}: the single death transition. */
  @CallSecurity(TestHarnessApiCallers)
  public async killBody(handle: string): Promise<{ body: string; alive: boolean }> {
    const body = await this.bodyByHandle(handle, 'body-kill');
    if (!MixinApi.isOrganism(body)) throw new Error(`testharness body-kill: '${body.getPresentation()}' is not a living thing`);
    const name = body.getPresentation();
    await ConditionApi.die(body, 'staged');
    return { body: name, alive: body.isAlive() };
  }

  /**
   * See {@link TestHarnessApi.stageDying}. ⭐ The body is put at its
   * DRIVER's own lethal threshold through the body's public surface and then
   * read, so the window opens through the driver exactly as in play — never
   * a bare `beginDying`, which would stage a record no driver stands behind
   * (and no first aid could honestly answer):
   *
   * - `exsanguination` — a bleeding laceration on an outside part (the
   *   channel's own fold, as `body-wound`) and blood at its survivable floor;
   * - `electrocution` — a shock record on the body and the heart at its
   *   floor (no live source: the circuit is open, so nothing drives the
   *   heart further down and a rescue holds);
   * - `hypothermia` — the core under its floor and the cold dwell spent,
   *   brought through one regulation step;
   * - `thirst` — hydration at zero and the dehydration dwell spent, brought
   *   through one metabolism step (the window's cause is the cascade's
   *   effect, `dehydration`).
   *
   * - `asphyxiation` — the blood at the anoxia floor and the anoxia cascade
   *   run for its whole lethal dwell, through the breath's one staging door
   *   (`Respiration.stageAnoxia`, one-clock W4): the drain tick is the only
   *   other way in, and a body in air never runs it.
   */
  @CallSecurity(TestHarnessApiCallers)
  public async stageDying(handle: string, asked: string): Promise<DyingReport> {
    if (!(DYING_CAUSES as readonly string[]).includes(asked)) {
      throw new Error(`testharness body-dying: '${asked}' is not a crisis — ${DYING_CAUSES.join(', ')}`);
    }
    const body = await this.bodyByHandle(handle, 'body-dying');
    const name = body.getPresentation();
    if (!MixinApi.isVitals(body) || !MixinApi.isOrganism(body) || !body.isLivingBody()) {
      throw new Error(`testharness body-dying: '${name}' is not a living body`);
    }
    await body.ensureSpecies();
    const nowS = WorldClockApi.getNow().rawValue();
    switch (asked) {
      case 'exsanguination': {
        const plan = body.getBody();
        const outside = (key: string): boolean => {
          const p = body.getPart(key);
          return p !== null && !p.missing && !(plan?.isInterior(key) ?? false);
        };
        const site =
          BLEED_SITES.find(outside) ??
          body.getParts().find((p) => p.parent !== null && outside(p.key))?.key;
        if (site === undefined) throw new Error(`testharness body-dying: '${name}' has no outside part to bleed from`);
        const out = ConditionApi.inflict(body, { mechanism: 'edge', site, energy: STAGED_BLEED_ENERGY });
        if (out.trauma.bleeding !== true) {
          throw new Error(`testharness body-dying: the cut at ${out.trauma.site} on '${name}' does not bleed`);
        }
        body.setVitalSign('bloodVolume', Quantity.of(body.getVitalBand('bloodVolume').survivableMin, 'L'));
        break;
      }
      case 'asphyxiation': {
        if (!MixinApi.isRespiration(body) || !body.isRespiring()) {
          throw new Error(`testharness body-dying: '${name}' does not breathe`);
        }
        body.stageAnoxia(RESPIRATION_DEFAULTS.ANOXIA_LETHAL_SEC);
        break;
      }
      case 'electrocution': {
        const site = body.getPart('body.torso') ? 'body.torso' : (body.getParts()[0]?.key ?? 'body');
        const shock: SustainedShock = { kind: 'shock', current: 0.1, sites: [site] };
        body.afflict(shock);
        body.setVitalSign('heartRate', Quantity.of(body.getVitalBand('heartRate').survivableMin, 'bpm'));
        break;
      }
      case 'hypothermia': {
        if (!MixinApi.isThermalRegulation(body)) {
          throw new Error(`testharness body-dying: '${name}' keeps no core temperature`);
        }
        // Bring the body current first, so the step below integrates one
        // regulation gap and no more.
        body.reconcileThermalRegulation();
        const floor = body.getVitalBand('coreTemperature').survivableMin;
        body.setVitalSign('coreTemperature', Quantity.of(floor - 6, 'K'));
        this.restageAffliction(body, TemplatePaths.thermalHypothermia, THERMAL_DEFAULTS.THERMAL_LETHAL_SEC);
        body.setThermalRegStamp(Math.max(0, nowS - THERMAL_DEFAULTS.REG_MIN_GAP_SEC));
        body.reconcileThermalRegulation();
        break;
      }
      case 'thirst': {
        if (!MixinApi.isMetabolic(body) || !MixinApi.isReserved(body)) {
          throw new Error(`testharness body-dying: '${name}' does not drink`);
        }
        body.reconcileMetabolism();
        const r = body.getReserve('hydration');
        if (!r) throw new Error(`testharness body-dying: '${name}' carries no 'hydration' reserve`);
        body.adjustReserve('hydration', Quantity.of(-r.current.rawValue(), r.current.unit));
        this.restageAffliction(body, TemplatePaths.metabolismDehydration, 0, METABOLIC_DEFAULTS.DEHYDRATION_LETHAL_SEC);
        body.setMetabolicClockStamp(Math.max(0, nowS - METABOLIC_DEFAULTS.STEP_SEC));
        body.reconcileMetabolism();
        break;
      }
    }
    const dying = body.isDying();
    const left = body.getDyingRemainingSec();
    return {
      body: name,
      asked,
      dying,
      cause: body.getDyingCause(),
      remainingS: left === null ? null : Math.round(left),
    };
  }

  /** Replace the body's `path` affliction with one whose dwell is `elapsedS`, or `atFloorSec` for hunger's and thirst's (a driver's lethal accrual). */
  private restageAffliction(body: Stuff & Vitals, path: string, elapsedS: number, atFloorSec?: number): void {
    for (const c of [...body.getConditions()]) {
      if (c.kind === 'affliction' && c.templatePath === path) body.relieve(c);
    }
    body.afflict({ kind: 'affliction', templatePath: path, stage: 0, elapsed: elapsedS, ...(atFloorSec === undefined ? {} : { atFloorSec }) });
  }

  /**
   * See {@link TestHarnessApi.setSoilMoisture}: the pot's soil brought
   * current, then its moisture reserve set to `fraction` of what it holds —
   * the staged twin of a pot nobody watered.
   */
  @CallSecurity(TestHarnessApiCallers)
  public async setSoilMoisture(handle: string, fraction: number): Promise<SoilMoistureReport> {
    if (!(Number.isFinite(fraction) && fraction >= 0 && fraction <= 1)) {
      throw new Error(`testharness soil-moisture: a fraction is a number from 0 to 1 (got ${fraction})`);
    }
    const pot = await this.bodyByHandle(handle, 'soil-moisture');
    const name = pot.getPresentation();
    if (!MixinApi.isSoil(pot) || !MixinApi.isReserved(pot)) {
      throw new Error(`testharness soil-moisture: '${name}' holds no soil`);
    }
    pot.reconcileSoil();
    const r = pot.getReserve(SOIL_MOISTURE_RESERVE_KEY);
    if (!r) throw new Error(`testharness soil-moisture: '${name}' keeps no moisture`);
    const target = r.capacity.rawValue() * fraction;
    pot.adjustReserve(SOIL_MOISTURE_RESERVE_KEY, Quantity.of(target - r.current.rawValue(), r.current.unit));
    const now = pot.soilMoistureFraction() ?? fraction;
    return { pot: name, fraction: now, pct: Math.round(now * 1000) / 10 };
  }

  /** See {@link TestHarnessApi.pinDaylight}. */
  @CallSecurity(TestHarnessApiCallers)
  public pinDaylight(fraction: number | null): DaylightPinReport {
    if (fraction !== null && !(Number.isFinite(fraction) && fraction >= 0 && fraction <= 1)) {
      throw new Error(`testharness daylight-pin: a fraction of the day that is light, 0 to 1 (got ${fraction})`);
    }
    CelestialApi.pinDaylightFraction(fraction);
    // ⭐ A pin is a setter and fans out (organism-biology D9), the way a
    // weather pin is applied at once: every living body brings its core
    // current and reads its seasons under the new day — the den, the rut,
    // the milk — with no clock advanced and nobody looking.
    let bodies = 0;
    for (const o of StuffApi.findByMixin(Mixins.Vitals)) {
      if (!MixinApi.isVitals(o) || !MixinApi.isOrganism(o) || !o.isLivingBody()) continue;
      if (MixinApi.isThermalRegulation(o)) o.reconcileThermalRegulation();
      o.reconcilePhenology();
      bodies++;
    }
    return { pin: fraction, bodies };
  }

  private woundReport(body: Stuff & Vitals, out: InflictOutcome): BodyWoundReport {
    return {
      body: body.getPresentation(),
      site: out.trauma.site,
      type: out.trauma.type,
      severity: out.trauma.severity,
      afflicted: out.afflicted,
      missing: body.getMissingParts().map((p) => p.key),
    };
  }

  /**
   * See {@link TestHarnessApi.setSpecies}: a staged body of another kind —
   * the species set and the mass re-seeded from it (the frame the species
   * gives; `Creature.getMass` seeds a zero mass on its next read).
   */
  @CallSecurity(TestHarnessApiCallers)
  public async setSpecies(handle: string, speciesPath: string): Promise<SpeciesReport> {
    const body = await this.bodyByHandle(handle, 'species');
    const species = await StuffApi.singleton<Stuff>(speciesPath).catch(() => null);
    if (!(species instanceof Species)) throw new Error(`testharness species: '${speciesPath}' is not a species`);
    if (!MixinApi.isOrganism(body) || !MixinApi.isTangible(body)) {
      throw new Error(`testharness species: '${handle}' is not a body`);
    }
    // What the new shape has nowhere to wear lies at its feet.
    const keeps = new Set(species.bodyFor()?.getSlots().map((s) => s.name) ?? []);
    const at = MixinApi.isContainable(body) ? body.getContainer() : null;
    for (const [slot, worn] of MixinApi.isSlotted(body) ? [...body.getAllOccupants()] : []) {
      if (keeps.has(slot)) continue;
      for (const thing of [...worn]) {
        if (MixinApi.isSlotted(body)) body.vacate(slot, thing);
        if (at !== null && MixinApi.isContainable(thing)) ContainmentApi.move(thing, at);
      }
    }
    body.setSpecies(species);
    body.setMass(Quantity.of(0, 'kg'));
    return {
      character: handle,
      species: speciesPath,
      massKg: body.getMass().rawValue(),
    };
  }

  /**
   * See {@link TestHarnessApi.removeThing}: a thing taken out of the world
   * by id wherever it is — a wizard reaching into a character's shut pack
   * (size and carrying drive, step 14). The thing is destructed.
   */
  @CallSecurity(TestHarnessApiCallers)
  public async removeThing(stuffId: string): Promise<{ removed: string }> {
    const id = stuffId.replace(/^#/, '');
    const thing = StuffApi.findById(id);
    if (!thing || thing.isDestroyed()) throw new Error(`testharness remove: nothing has the id '${id}'`);
    // A person's body is ended with `testharness body-kill`; an animal a
    // drive cloned (a cat, a wolf) is litter it may take out (#348).
    if (thing.isAgent() && (!MixinApi.isOrganism(thing) || thing.isPerson())) {
      throw new Error('testharness remove: a person is not a thing to remove — end a body with `testharness body-kill`');
    }
    const name = thing.getPresentation();
    await StuffApi.destruct(thing);
    return { removed: name };
  }

  /** See {@link TestHarnessApi.evict}. */
  @CallSecurity(TestHarnessApiCallers)
  public async evict(path: string): Promise<EvictionReport> {
    return ResidencyApi.evictNow(path);
  }

  /** See {@link TestHarnessApi.forceDocument}. */
  @CallSecurity(TestHarnessApiCallers)
  public async forceDocument(path: string, kind: string, data: Record<string, unknown>): Promise<{ path: string; kind: string }> {
    const doc = (await StoredDocument.findByPath(path)) ?? new StoredDocument();
    doc.path = path;
    doc.kind = kind;
    doc.data = data;
    // The catalogue card is derived, never validated: a declared kind's keys
    // are written so a key read (`findByKey`) finds the forced row — the
    // goal's last-month twin (broadcast D8) is a range over one of them.
    const declared = DocumentApi.kinds().byName(kind);
    doc.keys = declared ? declared.cardOf(path, data) : {};
    await doc.save();
    DocumentApi.catalogueFor(kind)?.forget([path]);
    TrackedApi.kindWritten(kind);
    // ⚠ Recipes are read through a warmed dictionary with no per-path
    // forget: re-warm it, as a recipe go-live would.
    if (kind === 'recipe') await CraftingApi.recipes().warm();
    return { path, kind };
  }

  /** See {@link TestHarnessApi.forceSnapshot}. */
  @CallSecurity(TestHarnessApiCallers)
  public async forceSnapshot(scope: string, owner: string, state: unknown): Promise<{ scope: string; owner: string }> {
    const record = (await PersistedRecord.findByScopeAndOwner(scope, owner)) ?? new PersistedRecord();
    record.scope = scope;
    record.owner = owner;
    // As given — a malformed state is the point of the unreadable stage.
    record.state = state as Record<string, MixinSlice>;
    record.writtenAt = Date.now();
    await record.save();
    return { scope, owner };
  }

  /** See {@link TestHarnessApi.soil}. */
  @CallSecurity(TestHarnessApiCallers)
  public async soil(handle: string, kindWord: string, amount: number): Promise<SoilReport> {
    if (!(Number.isFinite(amount) && amount >= 0)) throw new Error(`testharness soil: an amount is a load, 0 to clean it off (got ${amount})`);
    const thing = await this.bodyByHandle(handle, 'soil');
    if (!MixinApi.isSoilable(thing)) throw new Error(`testharness soil: '${thing.getPresentation()}' keeps no dirt`);
    const kind = kindWord.startsWith('/') ? kindWord : `/platform/dirt/${kindWord}`;
    // 0 cleans that kind off everywhere (the staged twin of a wash): a
    // drive's bed keeps last run's sweat in the worktree's database.
    // `all` with 0 cleans every kind (the room's floor collects mud and blood).
    if (amount === 0) {
      for (const site of thing.soilSites()) {
        for (const k of kindWord === 'all' ? thing.soilKinds(site) : [kind]) thing.removeSoil(k, 1, site);
      }
    } else {
      if (kindWord === 'all') throw new Error('testharness soil: `all` only cleans (amount 0)');
      thing.soil(kind, amount, null);
    }
    return { thing: thing.getPresentation(), kind, band: thing.soilBand() };
  }

  /**
   * A body by handle (organism-biology D16): `#<stuffId>` for one live
   * instance, a `/`-path for a template's live instance, else a resident
   * character's name.
   *
   * ⭐ By a path, the place its row is written into stands first (lazy places):
   * a person in a room's `cast:` is made as that room is, and loading him by
   * his own path while the room does not stand made a second one, nowhere.
   */
  private async bodyByHandle(handle: string, verb: string): Promise<Stuff> {
    if (handle.startsWith('#')) {
      const hit = StuffApi.findById(handle.slice(1));
      if (!hit || hit.isDestroyed()) throw new Error(`testharness ${verb}: nothing has the id '${handle.slice(1)}'`);
      return hit;
    }
    if (handle.startsWith('/')) {
      if (StuffApi.findByIdentityPath(handle).length === 0) {
        const graph = StuffApi.findByTemplatePath<LocationGraphRegistry>('/platform/idea/registry/LocationGraphRegistry');
        const place = (await graph?.writtenInto(handle)) ?? null;
        if (place !== null) await StuffApi.singleton(place);
      }
      const hit = await StuffApi.singleton<Stuff>(handle).catch(() => null);
      if (!hit || hit.isDestroyed()) throw new Error(`testharness ${verb}: nothing loads at '${handle}'`);
      return hit;
    }
    return this.residentCharacter(handle, verb);
  }

  /** See {@link TestHarnessApi.failSavesOf}. */
  @CallSecurity(TestHarnessApiCallers)
  public async failSavesOf(handle: string, on: boolean): Promise<{ scope: string; refusing: boolean }> {
    const body = this.residentCharacter(handle, 'save-fail');
    const scope = body.getIdentityPath();
    if (!scope) throw new Error(`testharness save-fail: '${handle}' has no record`);
    PersistableApi.refuseSavesOf(scope, on);
    return { scope, refusing: on };
  }

  /** See {@link TestHarnessApi.captureBatch}. */
  @CallSecurity(TestHarnessApiCallers)
  public async captureBatch(handles: readonly string[]): Promise<{ captured: number; failed: number; refused: string[] }> {
    const bodies = handles.map((h) => this.residentCharacter(h, 'save'));
    const r = await PersistableApi.captureBatch(bodies);
    return { captured: r.captured, failed: r.failed, refused: r.refused };
  }

  /** A resident character by name — what the staging verbs act on. */
  private residentCharacter(handle: string, verb: string): Stuff {
    const avatar = PlayerApi.findAvatarByName(handle);
    if (!avatar) throw new Error(`testharness ${verb}: no resident character named '${handle}'`);
    return avatar as unknown as Stuff;
  }

  /** See {@link TestHarnessApi.stage}. */
  @CallSecurity(TestHarnessApiCallers)
  public async stage(
    path: string,
    method: string | null,
    args: readonly unknown[],
  ): Promise<StageReport> {
    if (method !== null && !STAGEABLE_METHOD.test(method)) {
      throw new Error(
        `testharness stage: '${method}' is not a mutator a row authors — ` +
          `stage calls set*/add*/pond/invalidateCache/appoint/wear only`,
      );
    }
    // `#<stuffId>` names ONE live instance (aether-devices: a phone in a
    // pocket is one of many of its kind, so a path cannot address it);
    // otherwise `singleton` is the get-or-create — the live instance when
    // one stands.
    const target = path.startsWith('#')
      ? (StuffApi.findById(path.slice(1)) ?? null)
      : await StuffApi.singleton<Stuff>(path).catch(() => null);
    if (target === null || target.isDestroyed()) {
      throw new Error(`testharness stage: nothing loads at '${path}'`);
    }
    if (method === null) {
      // Whoever is due in a place is there before the drive reads it, as for a look.
      const zone = target.isPlace() ? target.getZone() : null;
      if (target.isPlace() && zone !== null && MixinApi.isLocationZone(zone)) await zone.attachedStood(target);
      return { path, method, result: null };
    }
    const fn = (target as unknown as Record<string, unknown>)[method];
    if (typeof fn !== 'function') {
      throw new Error(`testharness stage: '${path}' has no method '${method}'`);
    }
    // ⭐ An argument `{ "$stuff": "<id>" }` is the live object of that id — a
    // setter that takes a PERSON (`setRegard(subject, n)`) can be staged
    // over the wire, which carries only JSON (tropes drive).
    // ⭐ And `{ "$character": "<name>" }` is a resident character by name —
    // a drive knows its handle, never its body's id (eternal-city W6).
    const resolved = args.map((a) => {
      const named = a && typeof a === 'object' ? (a as { $character?: unknown }).$character : undefined;
      if (typeof named === 'string') return this.residentCharacter(named, 'stage');
      const id = a && typeof a === 'object' ? (a as { $stuff?: unknown }).$stuff : undefined;
      if (typeof id !== 'string') return a;
      const stuff = StuffApi.findById(id) ?? null;
      if (stuff === null) throw new Error(`testharness stage: no live object '${id}' for an argument`);
      return stuff;
    });
    const result: unknown = await (fn as (...a: unknown[]) => unknown).apply(target, resolved);
    return {
      path,
      method,
      result: result === undefined ? null : JSON.parse(JSON.stringify(result) ?? 'null'),
    };
  }

  /** See {@link TestHarnessApi.weatherPinAt}. */
  @CallSecurity(TestHarnessApiCallers)
  public async weatherPinAt(scope: string): Promise<WeatherPinReport> {
    const locality = await this.localityOf(scope);
    const pin = locality.getWeatherPin();
    return {
      locality: locality.getTemplatePath() ?? '?',
      pin: pin ? { type: pin.type, mode: pin.mode, ...(pin.airK !== undefined ? { airK: pin.airK } : {}) } : null,
    };
  }

  /** See {@link TestHarnessApi.stageShip}. */
  @CallSecurity(TestHarnessApiCallers)
  public async stageShip(handle: string, spec: ShipStageSpec): Promise<ShipStageReport> {
    // ⭐ A ship is named by her handle — her identity: minted
    // `<kind>/<serial>` for a ship of a kind, her row for
    // an authored ship — and stood up if she sleeps.
    // ⭐ Or by her NAME in a register (no leading `/`) — a drive knows
    // the name it gave her at `buy`, never the serial she was minted with.
    // The name is read in ONE register — the government's the spec names
    // (Terminus by default), reached from that government.
    if (!handle.startsWith('/')) {
      const flag = spec.flag ?? DEFAULT_STAGE_FLAG;
      const path = GovernmentApi.getGovernment(flag)?.shipRegister;
      const reg = path ? await StuffApi.singleton<Stuff>(path).catch(() => null) : null;
      if (!(reg instanceof ShipRegister)) throw new Error(`testharness ship: ${flag} keeps no register of ships`);
      const entry = await reg.entryNamed(handle);
      if (entry === null) throw new Error(`testharness ship: the register of ${flag} has no ship named '${handle}'`);
      handle = entry.key;
    }
    const found = await ExpanseApi.standUpCraft(handle).catch(() => null);
    if (!(found instanceof Ship)) {
      throw new Error(`testharness ship: '${handle}' is not a ship (name her by her name, her row path, or a ship of a kind by her identity)`);
    }
    const ship = found;
    const wear = spec.hull !== undefined || spec.bilgeL !== undefined || spec.sleptDays !== undefined;
    const settle = spec.settling === true;
    if (!spec.at && !wear && !settle) {
      // ⭐ Nothing to change: she is stood up where she lies, with her rooms
      // (zone-instancing D12 — every ship's rooms are a copy she stands, so
      // a drive opening a session in one stands HER first).
      const deck = await ship.watchRoom();
      return {
        ship: ship.getDurableHandle() ?? handle,
        frame: ship.getExpanse() ?? '',
        at: this.lyingAt(ship),
        zone: deck?.getZone()?.getIdentityPath() ?? null,
      };
    }
    const nowS = WorldClockApi.getNow().rawValue();
    let framePath = ship.getExpanse() ?? '';
    let pos: FramePos | null = null;
    if (spec.at) {
      const placed = await this.placeFor(spec.at);
      framePath = placed.framePath;
      pos = placed.pos;
      // Staged, she leaves her berth and any course she held: she is put down
      // where the drive says, lying there, with nothing about her else changed.
      if (ship.isMoored()) await ship.castOff();
      if (ship.getCourse() !== null) await ship.anchorHere();
      ship.placeAt(pos, nowS, framePath);
      const frame = await ship.liveFrame();
      frame?.adopt(ship as never);
    }
    if (wear) await this.stageWear(ship, spec, nowS);
    if (settle) {
      ship.stageBilge(ship.bilgeCapacityL(), nowS);
      await ship.reconcileBilge(); // the water decides: settling, settled or gone
    }
    await PersistableApi.capture(ship as unknown as Stuff);
    console.info(`TestHarness: staged ${ship.getTemplatePath()} on ${framePath}`);
    return { ship: ship.getDurableHandle() ?? handle, frame: framePath, at: pos ?? this.lyingAt(ship) };
  }

  /**
   * ⭐ Her hull, her bilge and her sleep: the bilge is first brought up
   * to now as she stood; the hull is put in its band; then the bilge's stamp
   * is moved back `sleptDays`, so the next read fills her over every band
   * her hull's line passed through on the way to where it is now. (With no
   * `hull`, her hull ages the same days — at its bare rate.)
   */
  private async stageWear(ship: Ship, spec: ShipStageSpec, nowS: number): Promise<void> {
    await ship.reconcileBilge();
    const days = spec.sleptDays ?? 0;
    if (!(days >= 0) || !Number.isFinite(days)) throw new Error(`testharness ship: slept wants days (got ${spec.sleptDays})`);
    const sleptS = days * 86_400;
    if (spec.hull !== undefined) {
      const c = STAGED_CONDITION[spec.hull];
      if (c === undefined) {
        throw new Error(`testharness ship: hull wants a band — ${Object.keys(STAGED_CONDITION).join(', ')} (got '${spec.hull}')`);
      }
      ship.stageHull(c, nowS);
    } else if (sleptS > 0) {
      const line = ship.hullTrajectory();
      const was = line.stampS > 0 ? line.condition : 1;
      ship.stageHull(was - line.perSecond * sleptS, nowS);
    }
    if (spec.bilgeL !== undefined && !(spec.bilgeL >= 0)) {
      throw new Error(`testharness ship: bilge wants liters (got ${spec.bilgeL})`);
    }
    if (spec.hull !== undefined && sleptS > 0) {
      // ⭐ Her hull was staged in its band NOW,
      // so the line read backwards from now is SOUNDER the further back it
      // goes — a 60-day sleep "through every band" leaked like a sound hull
      // and her well was dry. Staged hull and staged sleep mean: she lay
      // that long leaking at the band she reads.
      const leak = (await ship.bilgeState()).leakLps;
      const base = spec.bilgeL ?? ship.bilgeNowL();
      ship.stageBilge(Math.min(ship.bilgeCapacityL(), base + leak * sleptS), nowS);
    } else {
      ship.stageBilge(spec.bilgeL ?? ship.bilgeNowL(), nowS - sleptS);
    }
    await ship.reconcileBilge();
    await PersistableApi.capture(ship as unknown as Stuff);
  }

  /** Where she lies now, for the report when she was not moved. */
  private lyingAt(ship: Ship): FramePos | null {
    const line = ship.getLinePosition();
    if (line !== null) return { frame: 'line', at: line } as FramePos;
    const chart = ship.getExpansePosition();
    return chart === null ? null : ({ frame: 'chart', at: chart } as FramePos);
  }

  /** The frame and position a stage place names — or a throw in words. */
  private async placeFor(at: ShipStagePlace): Promise<{ framePath: string; pos: FramePos }> {
    if ('node' in at) {
      const node = await StuffApi.singleton<Stuff>(at.node).catch(() => null);
      if (!(node instanceof ExpanseNode)) throw new Error(`testharness ship: '${at.node}' is not a node of any sea`);
      const sea = node.getFrame();
      const where = node.getExpansePosition();
      if (sea === null || where === null) throw new Error(`testharness ship: the node '${at.node}' is on no chart`);
      return { framePath: sea.getTemplatePath() ?? '', pos: { frame: 'chart', at: where } };
    }
    const frame = await StuffApi.singleton<Stuff>(at.frame).catch(() => null);
    if (frame instanceof Expanse) await frame.nodes();
    const pos = frame instanceof Expanse
      ? frame.siteOf(at.cite)
      : frame !== null && MixinApi.isLineFrame(frame)
        ? await frame.locate(at.cite).then((p) => (p === null ? null : ({ frame: 'line', at: p }) as FramePos))
        : null;
    if (pos === null) throw new Error(`testharness ship: '${at.cite}' is no place on '${at.frame}'`);
    return { framePath: at.frame, pos };
  }

  // The Locality-tier pin: the only tier the precipitation integral and
  // the snow walk read (weather.md § The coexistence resolve), so a pinned
  // `snow` lies on the ground and freezes the mere, not just a word.
  private async setPin(
    scope: string,
    pin: WeatherPin | null,
  ): Promise<WeatherPinReport> {
    const locality = await this.localityOf(scope);
    locality.setWeatherPin(pin);
    const where = locality.getTemplatePath() ?? '?';
    console.info(
      `TestHarness: weather ${pin ? `pinned ${pin.type} (${pin.mode})${pin.airK !== undefined ? ` air ${pin.airK} K` : ''}` : 'unpinned'} at ${where}`,
    );
    // ⭐ Applied NOW, as a segment boundary applies the weather: every
    // occupied room restamps its ambient, puddles accrue, and rain wets
    // whoever is out in it — not at the next boundary, hours away.
    await WeatherApi.onBoundary();
    return { locality: where, pin };
  }

  /**
   * See {@link TestHarnessApi.purgeTestLitter}: remove what wire runs left
   * in this world (test-world-lifecycle D4). Test litter is a Google link whose
   * name starts `wire-` AND whose email ends `@e2e.local` — never a named
   * survivor. Each is closed by `PlayerApi.closeAccounts` (front-page D15 —
   * the sequence that lived here): seats, offices and business appointments
   * vacated, every balance retired to the reserve (D10), titles up the tree,
   * the body and what it carries destructed, then the per-player rows, the
   * account and its links. The append-only ledgers are never touched. Then the scaffold: strays in its places
   * (anything not an authored prop, cast member or connected body) are
   * destructed, and the balances its rows hold are retired.
   */
  @CallSecurity(TestHarnessApiCallers)
  public async purgeTestLitter(): Promise<PurgeReport> {
    const report: PurgeReport = {
      characters: 0, things: 0, seats: 0, offices: 0, appointments: 0,
      accounts: 0, sunkMinor: 0, titles: 0, documents: 0, skipped: [],
    };
    const profiles = (await AccountLink.find<AccountLink>({ provider: 'google' })).filter(
      (p) => !NEVER_PURGE.has(p.displayName) && WIRE_HANDLE.test(p.displayName) && TEST_EMAIL.test(p.handle),
    );
    const connected = new Set(PlayerApi.connectedAvatars().map((a) => a.getIdentityPath()));

    // ⭐ The selection is the purge's; the closing is the account's own
    // sequence (`PlayerApi.closeAccounts`, front-page D15). A test account
    // still connected is skipped here, never closed under a live drive.
    const doomed: string[] = [];
    const doomedKeys = new Set<string>();
    for (const profile of profiles) {
      const owner = profile.userId ? await User.findById<User>(profile.userId) : null;
      const keys = (owner?.playerIds ?? []).map((pid) => `/platform/agent/Avatar/${pid}`);
      if (keys.some((k) => connected.has(k))) {
        report.skipped.push(`${profile.displayName} (connected)`);
        continue;
      }
      if (profile.userId) doomed.push(profile.userId);
      for (const k of keys) doomedKeys.add(k);
    }
    // Scaffold titles go back to the pack's claim (the scaffold's own rule,
    // kept here); any other title passes up the tree in the closing.
    const held: string[] = [];
    for (const templatePath of doomedKeys) held.push(...(await ParcelApi.extentsOwnedBy({ kind: 'player', templatePath })));
    for (const extent of held) {
      const claim = SCAFFOLD_CLAIMS.find((c) => extent === c.extent || extent.startsWith(`${c.extent}/`));
      if (!claim) continue;
      await ParcelApi.transfer(extent, { kind: 'group', path: claim.group });
      report.titles++;
    }
    const closed = await PlayerApi.closeAccounts(doomed, 'wire purge');
    report.characters += closed.accounts;
    report.things += closed.things;
    report.seats += closed.seats;
    report.offices += closed.offices;
    report.appointments += closed.appointments;
    report.accounts += closed.balances;
    report.sunkMinor += closed.sunkMinor;
    report.titles += closed.titles;
    report.documents += closed.documents;
    report.skipped.push(...closed.skipped);
    await this.resetKeptCompactCharacters(connected);

    await this.sweepScaffold(report, connected);
    return report;
  }

  /**
   * A KEPT test account (`founder`, `dev`, … — never purged) that a drive
   * moved to another Compact character goes back to its first
   * (front-page-sources W7): the Prime Minister's seat, held by rule, follows
   * that account's Compact character, so a later drive playing `founder`
   * would otherwise find itself unseated. A
   * connected account is left alone. The row is written; a resident body's
   * own account pointer is not (the seats read the row).
   */
  private async resetKeptCompactCharacters(connected: Set<string | null>): Promise<void> {
    const kept = (await AccountLink.find<AccountLink>({ provider: 'google' })).filter(
      (p) => NEVER_PURGE.has(p.displayName) && TEST_EMAIL.test(p.handle),
    );
    for (const link of kept) {
      const user = link.userId ? await User.findById<User>(link.userId) : null;
      if (!user) continue;
      const first = user.playerIds[0];
      if (first === undefined || user.compactCharacterId() === first) continue;
      if (user.playerIds.some((pid) => connected.has(`/platform/agent/Avatar/${pid}`))) continue;
      user.setCompactCharacter(first);
      await user.save();
      console.info(`TestHarness: purge returned a kept account's Compact character to its first`);
    }
  }

  /** Retire every balance an owner holds to the reserve (D10), reason `wire purge`. */
  private async retireAccountsOf(ownerKey: string, report: PurgeReport): Promise<void> {
    for (const accountId of await BankingApi.accountIdsOf(ownerKey)) {
      const minor = BankingApi.balanceOf(accountId).minor;
      if (minor <= 0) continue;
      try {
        await BankingApi.retire(accountId, Money.of(minor, BankingApi.balanceOf(accountId).currency), 'wire purge');
        report.accounts++;
        report.sunkMinor += minor;
      } catch (err) {
        if (!(err instanceof Refusal)) throw err;
        report.skipped.push(`${accountId}: ${err.reason}`);
      }
    }
  }

  /**
   * The scaffold's own litter: in every place the fixture pack ships that is
   * loaded, destruct what is neither one of its authored `props:` / `cast:`
   * nor a connected body; then retire what every scaffold row's accounts
   * hold (the shop's takings, the venue's float, the staff's wages). The
   * places come from the pack's own rows, never a world scan (P7).
   */
  private async sweepScaffold(report: PurgeReport, connected: Set<string | null>): Promise<void> {
    const rows = (await PersistApi.find(Collections.Content, { sourcePack: FIXTURE_PACK })) as Array<{
      path?: string;
      data?: { props?: unknown[]; cast?: unknown[] };
    }>;
    // ⭐ A testbed PERSON is cast somewhere in the scaffold and walks about
    // it — to drink at the works, to sleep at the shaft foot — so where
    // one is found is no test of litter (the organism-sleep drive: a purge
    // destroyed the three sleepers it found at the works basin).
    const castAnywhere = new Set(
      rows.flatMap((r) => (r.data?.cast ?? []).map((e) =>
        typeof e === 'string' ? e : String((e as { template?: unknown }).template ?? ''),
      )),
    );
    for (const row of rows) {
      if (!row.path || !row.path.startsWith(SCAFFOLD_ROOT)) continue;
      await this.retireAccountsOf(row.path, report);
      // Only a PLACE is swept — a row under a `place/` segment (the
      // pack's convention). Every other row (an NPC a drive clones, a thing)
      // may have many instances and is no host here. ⚠ Not "a row with
      // props or cast": the approach authors neither, and its strays were
      // never swept (the indifference drive's reuse pass).
      if (!/\/place\//.test(row.path)) continue;
      const place = StuffApi.findByTemplatePath(row.path);
      if (!place || !MixinApi.isContainer(place)) continue;
      const authored = new Set(
        [...(row.data?.props ?? []), ...(row.data?.cast ?? [])].map((e) =>
          typeof e === 'string' ? e : String((e as { template?: unknown }).template ?? ''),
        ),
      );
      for (const thing of [...place.getContents()]) {
        if (thing.isDestroyed()) continue;
        if (authored.has(thing.getTemplatePath() ?? '')) continue;
        if (castAnywhere.has(thing.getTemplatePath() ?? '')) continue;
        if (PlayerApi.isAvatarStuff(thing)) {
          if (!connected.has(thing.getIdentityPath())) report.skipped.push(`${thing.getPresentation()} (a body in ${row.path})`);
          continue;
        }
        await StuffApi.destruct(thing);
        report.things++;
      }
    }
  }

  private async localityOf(scope: string) {
    const stuff = StuffApi.findByTemplatePath(scope);
    if (!stuff) {
      throw new Error(`testharness weather: nothing is loaded at '${scope}'`);
    }
    const locality = await AddressApi.resolveLocalityFor(stuff);
    if (!locality) {
      throw new Error(
        `testharness weather: no Locality covers '${scope}' — the weather ` +
          'there is the global field',
      );
    }
    return locality;
  }
}
