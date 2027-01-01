// TestHarnessApi — test-world staging: move the clock, pin the weather.
// The thin, gated forwarding shell over TestHarnessLogic.
//
// ⛔ Scaffolding, not fiction. Nothing in the game moves the realm's
// clock or holds its weather; a test harness does, from outside the
// fiction. Every static here is `@TestOnly`, so in a world somebody
// plays in each one is a throwing stub. Two doors reach it in a test
// world — the wire harness's routes (through `backend/TestHooks`) and
// the `testharness` command — and both meet the same rules here, once.
// See docs/testing.md § The soak lane.

import type { ArchiveAct } from './archive';
import type { WeekClose } from './standing';
import type { EvictionReport } from './residency';
import { StuffApi } from './stuff';
import { HotReloadApi, type ReloadSetReport } from './hot-reload';
import { SecurityApi } from './security';
import { PersistApi } from './persist';
import { ExecutionContextApi } from './execution-context';
import { TestOnly } from '../lib/security/decorators';
import {
  TestHarnessLogic,
  type ClockJump,
  type WallJump,
  type RecountReport,
  type StageReport,
  type WeatherPinReport,
  type ShipStageSpec,
  type ShipStagePlace,
  type ShipStageReport,
  type GravityReport,
  type AfflictReport,
  type SoilReport,
  type TireReport,
  type BodyReport,
  type BodyWoundReport,
  type DaylightPinReport,
  type SpeciesReport,
  type StandingHistoryReport,
  type PurgeReport,
  type MindReport,
  type SoundReport,
  type CompetenceReport,
  type LightPinReport,
  type PalateStageReport,
  type GarmentReport,
  type HazardReport,
  type ReserveReport,
  type MeasureReport,
  type TraitReport,
  type BeatReport,
  type DyingReport,
  type SoilMoistureReport,
} from '../platform/idea/api/TestHarnessLogic';
import type { WeatherPinMode } from '../lib/weather/WeatherType';
import { fileURLToPath } from 'url';

export type {
  ClockJump,
  WallJump,
  RecountReport,
  StageReport,
  WeatherPinReport,
  ShipStageSpec,
  ShipStagePlace,
  ShipStageReport,
  GravityReport,
  AfflictReport,
  SoilReport,
  TireReport,
  BodyReport,
  BodyWoundReport,
  DaylightPinReport,
  SpeciesReport,
  StandingHistoryReport,
  PurgeReport,
  MindReport,
  SoundReport,
  CompetenceReport,
  LightPinReport,
  PalateStageReport,
  MeasureReport,
  GarmentReport,
  HazardReport,
  ReserveReport,
  TraitReport,
  BeatReport,
  DyingReport,
  SoilMoistureReport,
};

const LOGIC_PATH = '/platform/idea/api/test-harness';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/TestHarnessLogic', import.meta.url),
);

/** Resolve the HMR-able TestHarnessLogic singleton (sync). */
function logic(): TestHarnessLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'TestHarnessLogic',
      ) as typeof TestHarnessLogic | null) ?? TestHarnessLogic)(),
  );
}

export class TestHarnessApi {
  /**
   * ⛔ The line between a blocking drive and the soak lane, in game
   * seconds: one game day.
   */
  public static readonly BLOCKING_JUMP_CAP_S =
    TestHarnessLogic.BLOCKING_JUMP_CAP_S;

  /**
   * Move world-time forward by `duration`, draining every schedule the
   * skipped interval contains, then hold the clock until persistence is
   * quiet (up to four minutes) and resume it.
   *
   * ⛔ **A jump past one game day is refused before it moves anything**
   * unless `opts.soak` — the soak lane's runs set it, nothing else does
   * — with a message naming the rule and the `.soak.` fix.
   *
   * @param duration the clock's grammar (`'2 hours'`, `'1 day'`).
   */
  @TestOnly(
    'In a test world, move the clock with `testharness clock-advance ' +
      '<dur>` (or the wire harness’s advanceWorldClock). Nothing in ' +
      'the game moves the realm’s clock.',
  )
  public static advanceClock(
    duration: string,
    opts?: { soak?: boolean },
  ): Promise<ClockJump> {
    // ⭐ On a fresh ROOT, whichever door called: the jump fires every
    // schedule in the skipped interval, and inside a command's frame those
    // callbacks inherit the giver's context — anything that then waits on
    // the giver's own input chain waits behind the very command running
    // the jump (the `testharness clock-advance` drive hung exactly so). A
    // root carries no scope and no jurisdiction, which is what a GLOBAL
    // jump needs; the async body keeps it across every await.
    return ExecutionContextApi.runRoot(TestHarnessApi, 'advanceClock', () =>
      logic().advanceClock(duration, opts), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * Move the WALL clock forward by `seconds` (front-page D7) — what a real
   * deadline (the floor's windows) reads. Nothing fires, nothing is
   * replayed and the game clock does not move, so there is no cap: the
   * first read after the jump acts. Memory only.
   */
  @TestOnly(
    'In a test world, move the wall clock with `testharness wall-advance ' +
      '<dur>` (or the wire harness\u2019s advanceWallClock). Nothing in the ' +
      'game moves real time.',
  )
  public static advanceWallClock(seconds: number): WallJump {
    return logic().advanceWallClock(seconds);
  }

  /**
   * Recount the trackers named against their sources, and count
   * what a leak would show in (sweep-2 PG4): the soak's end-of-week read.
   * ⭐ It audits, so it changes nothing: a tracker found wrong stays wrong.
   */
  @TestOnly('In a test world, recount the trackers with the wire harness’s recount.')
  public static recount(names: readonly string[]): Promise<RecountReport> {
    return logic().recount(names);
  }

  /** Game-seconds now — the read half of {@link advanceClock}. */
  @TestOnly(
    'In a test world, read the clock with `testharness clock` (or the ' +
      'wire harness’s worldClockNow).',
  )
  public static clockNow(): number {
    return logic().clockNow();
  }

  /**
   * Hold the weather of the Locality covering `scope` (a place's or a
   * Locality's template path) at `type` until {@link unpinWeather} —
   * `frozen` (the default) holds it exactly, `alive` lets the grammar
   * still vary the deviation. Applied at once, as a segment boundary
   * applies the weather: rooms restamp, puddles accrue, rain wets.
   *
   * ⚠ The pin is persistent on the Locality: a drive that pins, unpins.
   */
  @TestOnly(
    'In a test world, pin the weather with `testharness weather-pin <kind> ' +
      '[--at <place>]` (or the wire harness\u2019s pinWeather).',
  )
  public static pinWeather(
    scope: string,
    type: string,
    mode: WeatherPinMode = 'frozen',
  ): Promise<WeatherPinReport> {
    return logic().pinWeather(scope, type, mode);
  }

  /**
   * Hold the outdoor AIR of the Locality covering `scope` at `airK`
   * kelvin — the climate and the weather's deviation together — or
   * release that hold with `null` (the kind pin stays). With no kind pinned
   * the sky is held `clear` as well. Applied at once.
   */
  @TestOnly('In a test world, hold the air with `testharness air-pin <K> [--at <place>]`.')
  public static pinAir(scope: string, airK: number | null): Promise<WeatherPinReport> {
    return logic().pinAir(scope, airK);
  }

  /** Release the pin {@link pinWeather} set; the procedural weather returns. */
  @TestOnly(
    'In a test world, release a pin with `testharness weather-unpin ' +
      '[--at <place>]` (or the wire harness\u2019s unpinWeather).',
  )
  public static unpinWeather(scope: string): Promise<WeatherPinReport> {
    return logic().unpinWeather(scope);
  }

  /**
   * Stage a state a drive cannot reach by playing: load the Stuff at
   * `path` (its live instance, else its singleton) and call one of its own
   * authored mutators — `set*`, `add*`, `pond`, `invalidateCache`, a house's `appoint`, a Durable's `wear` — with
   * `args`. With no `method` it is stood, and nothing more: a place nobody has
   * walked to. Outside the eval sandbox, which (rightly) will not let a
   * parcel-bound eval reach a realm-level aquifer or the catchment, nor stand a
   * place at all.
   */
  @TestOnly('In a test world, stage state with the wire harness\u2019s stage() (POST /auth/test-stage).')
  public static stage(path: string, method: string | null, args: readonly unknown[] = []): Promise<StageReport> {
    // Staging is the SYSTEM acting (call-security pass D3): it may set a
    // state on anybody's behalf, and every check it meets says so.
    return ExecutionContextApi.runAsSystem('test-stage', () => logic().stage(path, method, args));
  }

  /**
   * ⭐ Let the place at `path` go, as the residency sweep would once nobody had
   * used it for long enough (lazy places): what is in it first, then itself,
   * each by its own vetoes. `held` names the veto that kept it, and is `null`
   * when it went; what was in it may have gone either way.
   */
  @TestOnly('In a test world, let a place go with the wire harness\u2019s evict() (POST /auth/test-evict).')
  public static evict(path: string): Promise<EvictionReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'evict', () => logic().evict(path), { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ Run `fn` as `person` acting (call-security pass D15) — the honest
   * actor a unit test of a protective method needs, stated rather than
   * assumed. A root targeting `person`, tagged as its acting author, so
   * `ExecutionContextApi.getActor()` (and the author) answer `person`.
   * Replaces the hand-copied `asGiver` helpers.
   */
  @TestOnly('Tests state who acts with TestHarnessApi.actAs; in play, the actor is whoever typed the command.')
  public static actAs<T>(person: unknown, fn: () => T): T {
    return ExecutionContextApi.runRoot(person, 'actAs', () => {
      ExecutionContextApi.tagActingAuthor(person);
      return fn();
    }, { acting: { actor: person } });
  }

  /**
   * ⭐ Stage a ship — the staged twin of sailing her there:
   * `at` puts her lying at a sea's node (`{node}`) or at a citation on a
   * frame (`{frame, cite}`), cast off from any berth and with no course.
   * Her rooms and everyone in them go with her (they are hers). Named by
   * her row path.
   */
  @TestOnly(
    'In a test world, stage a ship with `testharness ship <ship> at ' +
      'node:<path>` (or the wire harness\u2019s stageShip). Nothing in the ' +
      'game puts a ship somewhere she did not sail.',
  )
  public static stageShip(handle: string, spec: ShipStageSpec): Promise<ShipStageReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'stageShip', () =>
      logic().stageShip(handle, spec), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Set a place's own gravity, m/s² (`null` clears it back to the chain):
   * the size-and-carrying drive's zero-g room. Weight follows the place
   * (D6), and whatever is no longer pressed into an open container leaves
   * it at once (D5).
   */
  @TestOnly('In a test world, set a room\u2019s gravity with `testharness gravity-set <m/s²> [--at <place>]`.')
  public static setGravity(scope: string, ms2: number | null): Promise<GravityReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'setGravity', () =>
      logic().setGravity(scope, ms2), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Put a resident character under a condition — a toxin-backed one
   * (anesthesia) dosed to its top band, any other afflicted at `stage` —
   * and read the body once, so going under happens now (its hands let go).
   */
  /**
   * ⭐ Soil a thing that keeps dirt (sleep D17): deposit `amount` of a dirt
   * kind (`sweat`, or a `/platform/dirt/…` path) on it — the staged twin of
   * nights slept unwashed in a bed.
   */
  @TestOnly('In a test world, soil a thing with `testharness soil <thing> <kind> <amount>`.')
  public static soil(thing: string, kind: string, amount: number): Promise<SoilReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'soil', () =>
      logic().soil(thing, kind, amount), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Tire a body (organism-sleep D19): set its `sleep` level to `pct`,
   * bring its sleep current — so a body whose rule is now due settles at
   * once — and ask a brained body for a beat. The `nourish` shape: one
   * staged state, no wizard verb. `body` is named as {@link bodyReport}'s.
   */
  @TestOnly('In a test world, tire a body with the wire harness\u2019s tire() (POST /auth/test-tire).')
  public static tire(body: string, pct: number): Promise<TireReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'tire', () =>
      logic().tire(body, pct), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Make a sound of a chosen level beside a body (species W3): one sound
   * event at `db`, heard by each hearer it reaches at or above that hearer's
   * own threshold — an elf hears what a human does not. `body` as
   * {@link bodyReport}'s; it is the sound's source and is not told.
   */
  @TestOnly('In a test world, make a sound with `testharness sound <dB> <words>`.')
  public static emitSound(body: string, db: number, words: string): Promise<SoundReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'emitSound', () =>
      logic().emitSound(body, db, words), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Stage a mind (mind W1): set its equanimity to a word's middle or a
   * percent, or — with no level — report it. `body` as {@link bodyReport}'s.
   */
  @TestOnly('In a test world, stage a mind with `testharness mind <body> <level>`.')
  public static setMind(body: string, level: string | null): Promise<MindReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'setMind', () =>
      logic().setMind(body, level), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Stage a body's band in one Discipline (species W5): `claim` evidence
   * at the run the band asks, as a dossier writes it at mint — the staged
   * natural historian who names what a newcomer cannot. `body` as
   * {@link bodyReport}'s.
   */
  @TestOnly('In a test world, stage a band with `testharness competence <body> <discipline> <band>`.')
  public static stageCompetence(body: string, discipline: string, band: string): Promise<CompetenceReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'stageCompetence', () =>
      logic().stageCompetence(body, discipline, band), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Pin the light band of the place a body stands in (species W5) —
   * `null` releases it. Every viewer there reads that band; the lamps and
   * the sky are untouched. `body` as {@link bodyReport}'s.
   */
  @TestOnly('In a test world, pin a place\'s light with `testharness light <band>`.')
  public static pinLight(body: string, band: string | null): Promise<LightPinReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'pinLight', () =>
      logic().pinLight(body, band), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * Seed a trait lean as authored evidence (mind W6) — a `claim` row in the
   * body's disposition ledger, the row a dossier writes at mint. The ledger's
   * own door (`seedTraitClaims`) is the body's alone; a test world stages
   * the same evidence here.
   */
  @TestOnly('In a test world, seed a lean with `testharness trait <body> <axis> <valence>`.')
  public static seedTrait(body: string, axis: string, valence: number): Promise<TraitReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'seedTrait', () =>
      logic().seedTrait(body, axis, valence), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Fire one beat of an NPC's named behavior now (culture-language W9a)
   * — the staged twin of waiting for a cadence beat, when a pool of lines
   * cannot be waited on. `behavior` is the entry's `as`, its brain's path,
   * or the brain's last segment (`idles`). `npc` as {@link bodyReport}'s.
   * Resolves when the beat is done.
   */
  @TestOnly('In a test world, fire a behavior with `testharness beat <npc> <behavior>`.')
  public static fireBehavior(npc: string, behavior: string): Promise<BeatReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'fireBehavior', () =>
      logic().fireBehavior(npc, behavior), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Read a body's own height and foot, or state them, meters — a short
   * twin, a long foot; `null` leaves a measure as it was born. `body` as
   * {@link bodyReport}'s.
   */
  @TestOnly('In a test world, measure a body with `testharness body-measure <body> [<stature> <foot>]`.')
  public static measureBody(body: string, statureM: number | null, footM: number | null): Promise<MeasureReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'measureBody', () =>
      logic().measureBody(body, statureM, footM), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ A hazard laid on the floor `body` stands on — a loose cobble, broken
   * glass — left there by `by` when one is named, as if they had let it fall.
   */
  @TestOnly('In a test world, lay a hazard with `testharness hazard <row> here [by <who>]`.')
  public static layHazard(body: string, row: string, by: string | null = null): Promise<HazardReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'layHazard', () =>
      logic().layHazard(body, row, by), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ A garment cut to a size of `body`'s own people, in their hands — a
   * loose boot, a shoe that pinches. `body` as {@link bodyReport}'s.
   */
  @TestOnly('In a test world, make a garment in a size with `testharness garment <row> <size>`.')
  public static garmentInSize(body: string, row: string, size: string): Promise<GarmentReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'garmentInSize', () =>
      logic().garmentInSize(body, row, size), { acting: { system: 'test-harness' } },
    );
  }

  /** Set one of a body's reserves to a level, % (mind W1). */
  @TestOnly('In a test world, set a reserve with `testharness pool <body> <key> <pct>`.')
  public static setReserve(body: string, key: string, pct: number): Promise<ReserveReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'setReserve', () =>
      logic().setReserve(body, key, pct), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Stage what a body has eaten: `foodId`'s mouthful
   * `times` over, spread back over `over` (`28d`; `''` for one sitting) — the
   * month a drive cannot wait for. Nothing is swallowed. `body` as
   * {@link bodyReport}'s.
   */
  @TestOnly('In a test world, stage a palate with `testharness palate-stage <body> <food> <times> [over <duration>]`.')
  public static stagePalate(body: string, foodId: string, times: number, over: string): Promise<PalateStageReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'stagePalate', () =>
      logic().stagePalate(body, foodId, times, over), { acting: { system: 'test-harness' } },
    );
  }

  @TestOnly('In a test world, afflict a body with `testharness afflict <body> <condition> [stage]`.')
  public static afflict(body: string, conditionPath: string, stage?: number): Promise<AfflictReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'afflict', () =>
      logic().afflict(body, conditionPath, stage), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Bodies are named by HANDLE (organism-biology D16), as `stage` and
   * `vanish` name theirs: `#<stuffId>` for one live instance (what the
   * `testharness` controllers pass for the body the binder resolved), a
   * template path, or a resident character's name.
   *
   * ⭐ Read one body as a drive asserts on it (organism-biology D16): its
   * stage, sex, names, conditions, wounds, core temperature, capacities and
   * lost parts — and, given `other`, whether it perceives `other`.
   */
  @TestOnly('In a test world, read a body with `testharness body <target> [perceiving <other>]`.')
  public static bodyReport(body: string, other: string | null = null): Promise<BodyReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'bodyReport', () => logic().bodyReport(body, other), { acting: { system: 'test-harness' } });
  }

  /** ⭐ Wound one part through `ConditionApi.inflict` — the channel's own fold, as in play. */
  @TestOnly('In a test world, wound a part with `testharness body-wound <target> <part> <channel> [magnitude]`.')
  public static woundBody(body: string, part: string, channel: string, magnitude: number): Promise<BodyWoundReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'woundBody', async () =>
      logic().woundBody(body, part, channel, magnitude), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Take a part off by a real avulsion at the sever severity — never a
   * woundless loss. `sealedBy` (`heat` | `corrosion`) stages the stump a
   * burn or a caustic sealed, which never regrows (organism-biology D7).
   */
  @TestOnly('In a test world, sever a part with `testharness body-sever <target> <part> [heat|corrosion]`.')
  public static severBodyPart(body: string, part: string, sealedBy: string | null = null): Promise<BodyWoundReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'severBodyPart', async () =>
      logic().severBodyPart(body, part, sealedBy), { acting: { system: 'test-harness' } },
    );
  }

  /** ⭐ Kill a body through the single death transition (`ConditionApi.die`). */
  @TestOnly('In a test world, kill a body with `testharness body-kill <target>`.')
  public static killBody(body: string): Promise<{ body: string; alive: boolean }> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'killBody', () => logic().killBody(body), { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ Put a body at a crisis's own lethal threshold (one-clock W7) —
   * `exsanguination`, `asphyxiation`, `electrocution`, `hypothermia` or `thirst` — so its
   * driver opens the dying window on the next read, and answer whether it
   * did. Never a bare dying record: first aid answers the driver.
   */
  @TestOnly('In a test world, stage a dying body with `testharness body-dying <target> <cause>`.')
  public static stageDying(body: string, cause: string): Promise<DyingReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'stageDying', () => logic().stageDying(body, cause), { acting: { system: 'test-harness' } });
  }

  /** ⭐ Set a pot's soil moisture to a fraction of what it holds (one-clock W7): a pot nobody watered. */
  @TestOnly('In a test world, dry a pot with `testharness soil-moisture <pot> <fraction>`.')
  public static setSoilMoisture(pot: string, fraction: number): Promise<SoilMoistureReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'setSoilMoisture', () =>
      logic().setSoilMoisture(pot, fraction), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Hold the length of the day at `fraction` of the rotation (`null`
   * releases it): a ewe in winter without waiting for one. ⚠ The pin is
   * the world's: whoever pins, unpins.
   */
  @TestOnly('In a test world, pin the daylength with `testharness daylight-pin <fraction>` (and `daylight-unpin`).')
  public static pinDaylight(fraction: number | null): Promise<DaylightPinReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'pinDaylight', async () => logic().pinDaylight(fraction), { acting: { system: 'test-harness' } });
  }

  /** ⭐ A staged body of another species: the species set and the mass re-seeded from it. */
  @TestOnly('In a test world, stage a body of another species with `testharness species <name> <species>`.')
  public static setSpecies(handle: string, speciesPath: string): Promise<SpeciesReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'setSpecies', () =>
      logic().setSpecies(handle, speciesPath), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ A long-lived world in one call: `count` past players with a week of
   * participation, renown and producer history, appended through the three
   * ledgers (db-performance drive 2 — what an idle world's scoring costs
   * when hundreds have played). Idempotent per subject.
   */
  @TestOnly('In a test world, stage past players with `testharness standing-history <count>`.')
  public static stageStandingHistory(count: number): Promise<StandingHistoryReport> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'stageStandingHistory', () =>
      logic().stageStandingHistory(count), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ The archive's night, now (archive W5): one copy, as 04:00 makes it,
   * taken `daysAhead` days from now (the soak drive's thirty nights, staged).
   * Answers the act, or null when copies are not configured. Never the wipe.
   */
  @TestOnly('In a test world, run the archive\'s night with `testharness archive-night [days-ahead]`.')
  public static stageArchiveNight(daysAhead = 0): Promise<ArchiveAct | null> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'stageArchiveNight', () =>
      logic().stageArchiveNight(daysAhead), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Reload one source file together with every file that imports it
   * — the follower's own act, staged: the set is read
   * by an `ImportGraph` over the source as it is now, and handed to
   * `HotReloadApi.reloadSet` under the `update` system root that gate
   * names. New objects get the new code; standing ones keep the old.
   */
  @TestOnly('In a test world, reload a file with its importers with `testharness reload-set <path>`.')
  public static async stageReloadSet(path: string): Promise<ReloadSetReport> {
    const set = await logic().reloadSetOf(path);
    return ExecutionContextApi.runRoot(null, 'system:update', () => HotReloadApi.reloadSet(set), {
      acting: { system: 'update' },
    });
  }

  /**
   * ⭐ Title drift, staged (#46): `extent`'s title moves
   * to `holder` the way a long-lived world drifts — a group as an older
   * install's `grant` would have left it (a former pack holder), a player or
   * an organization by a `transfer` (a sale). The registry's live trie is
   * not told: restart the world to read it. `holder` is `group:<path>`,
   * `player:<identity path>` or `org:<path>`.
   */
  @TestOnly('In a test world, move a title as a long-lived world drifts with `testharness title-drift <extent> <holder>`.')
  public static stageTitleDrift(extent: string, holder: string): Promise<{ extent: string; event: string }> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'stageTitleDrift', () =>
      logic().stageTitleDrift(extent, holder), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ The standing week's close, now (standing plan D10, D11): the current
   * week closes as Saturday 10:00 Pacific closes it — open buckets kept,
   * final pledges settled, merit awards minted, each author's draw line and
   * the week's `close` line written. A week closes once: a second close of
   * it does nothing.
   */
  @TestOnly('In a test world, close the standing week with `testharness close-week`.')
  public static stageCloseWeek(): Promise<WeekClose> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'stageCloseWeek', () =>
      logic().stageCloseWeek(), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Roll every open play bucket now (standing plan D8): each is kept as
   * its row and ends where it stands, so the next act opens a fresh one — a
   * drive's stand-in for ten minutes of play. Answers how many it kept.
   */
  @TestOnly('In a test world, roll the play buckets with `testharness bucket-roll`.')
  public static stageBucketRoll(): Promise<number> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'stageBucketRoll', () =>
      logic().stageBucketRoll(), { acting: { system: 'test-harness' } },
    );
  }

  /**
   * ⭐ Set a setting directly — a law-set dial included (standing plan W0's
   * owed staging path): `config` refuses a key the Compact's law sets, so a
   * drive that needs a short window (an absence, a moderation clock) stages
   * it here. Answers the value it replaced.
   */
  @TestOnly('In a test world, stage a setting with `testharness setting <key> <value>`.')
  public static stageSetting(key: string, value: string): Promise<{ before: string }> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'stageSetting', () =>
      logic().stageSetting(key, value), { acting: { system: 'test-harness' } },
    );
  }

  /** ⭐ Take a thing out of the world by id, wherever it is (a wizard's reach into a shut pack). */
  @TestOnly('In a test world, remove a thing with `testharness vanish #<id>`.')
  public static removeThing(stuffId: string): Promise<{ removed: string }> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'removeThing', () => logic().removeThing(stuffId), { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ Stage an outage (failure-model D8): the next `calls` reads or writes
   * of the records fail as a lost connection would, so a verb meets the
   * `unavailable` refusal end to end.
   */
  /**
   * ⭐ Remove what wire runs left in this world (test-world-lifecycle D4):
   * every `wire-` test character (and what it held, sat in and was paid),
   * and the strays in the scaffold. Each owner removes its own; the
   * append-only ledgers are never touched; money is retired to the reserve
   * on the record (`reserve retire`, reason `wire purge`). Returns a count per
   * category. The wire runner calls it at the start and the end of a run.
   */
  @TestOnly('In a test world, the wire runner purges its own litter (POST /auth/test-purge).')
  public static purgeTestLitter(): Promise<PurgeReport> {
    return logic().purgeTestLitter();
  }

  @TestOnly('In a test world, stage an outage with the wire harness\u2019s failDatastore() (POST /auth/test-datastore-fail).')
  public static failDatastore(calls = 1): { failing: number } {
    PersistApi.failNext(calls);
    return { failing: calls };
  }

  /**
   * ⭐ Refuse every save of a resident character's record (`on`), or stop
   * (persistence-model D10) — the staged twin of a save the database turned
   * down. Named by the character's name.
   */
  @TestOnly('In a test world, refuse a character\u2019s saves with the wire harness\u2019s failSavesOf() (POST /auth/test-save-fail).')
  public static failSavesOf(handle: string, on: boolean): Promise<{ scope: string; refusing: boolean }> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'failSavesOf', () => logic().failSavesOf(handle, on), { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ Save resident characters' records as ONE batch, as the shutdown
   * sweep does (persistence-model D10): a refused record fails alone and
   * its batch-mates are saved.
   */
  @TestOnly('In a test world, save a batch with the wire harness\u2019s saveBatch() (POST /auth/test-save).')
  public static captureBatch(handles: readonly string[]): Promise<{ captured: number; failed: number; refused: string[] }> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'captureBatch', () => logic().captureBatch(handles), { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ Write a document PAST its validator (failure-model D6) — the staged
   * twin of a bad row forced through, so the drive sees a content error
   * meet a player. Writes a declared kind's catalogue card (so a key read finds
   * it) and forgets the kind's resident copy so the next read sees it.
   */
  @TestOnly('In a test world, force a bad row with the wire harness\u2019s forceDocument() (POST /auth/test-force-document).')
  public static forceDocument(path: string, kind: string, data: Record<string, unknown>): Promise<{ path: string; kind: string }> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'forceDocument', () => logic().forceDocument(path, kind, data), { acting: { system: 'test-harness' } });
  }

  /**
   * ⭐ Write a `holder_snapshots` record AS GIVEN (money-sweep D9) — the
   * staged twin of a record the boot audit must not trust: a real record's
   * state under a second, non-resident key (the doubled snapshot, a
   * surplus), or a malformed state (the unreadable read). Upserts on
   * `(scope, owner)`.
   */
  @TestOnly('In a test world, stage a record with the wire harness\u2019s forceSnapshot() (POST /auth/test-force-snapshot).')
  public static forceSnapshot(scope: string, owner: string, state: unknown): Promise<{ scope: string; owner: string }> {
    return ExecutionContextApi.runRoot(TestHarnessApi, 'forceSnapshot', () => logic().forceSnapshot(scope, owner, state), { acting: { system: 'test-harness' } });
  }

  /** The pin on the Locality covering `scope`, if any. */
  @TestOnly('In a test world, read the pin with `testharness weather`.')
  public static weatherPinAt(scope: string): Promise<WeatherPinReport> {
    return logic().weatherPinAt(scope);
  }
}

SecurityApi.decorateApiClass(TestHarnessApi);
