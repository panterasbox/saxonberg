/**
 * Character - Abstract base class for all sentient beings (PCs and NPCs)
 *
 * The **agency** layer on top of `Creature` (the body layer). A
 * Character is a Creature that can act: execute commands, perceive,
 * speak, move, engage, and carry a narrative/social identity. The
 * body itself — identity, species/lifecycle, sex, anatomy slots,
 * posture, description, containment, vitals, reserves — lives on
 * `Creature` (`lib/creature/Creature.ts`).
 *
 * Composition (agency, inner→outer on `Creature`):
 *   Employed + BeliefStore + Persona + Gendered + Sensor + Perceiver +
 *   Perception + Vocal + Soul + Acquaintance + Engaged + Hauler + Mobile + CommandGiver
 *
 * Commands are inherited from mixins and subclasses:
 * - ContainerMixin (on Creature) provides: inventory, get, drop
 * - PerceiverMixin provides: look / scry
 * - Avatar provides: ping, help, player (diagnostic commands)
 *
 * Key Design Points:
 * - NO stat fields in Character itself (xp, level are PC-specific, deferred)
 * - ⚠ NO name surface. `NamedMixin` is NOT on Creature (since
 *   2026-09-10): a body is not a somebody. A character that IS somebody
 *   composes it — `CastMixin` does, and so does `Avatar`.
 * - pronouns come from GenderedMixin (social presentation — Character-tier)
 * - shortDescription/longDescription come from VisibleMixin (Creature)
 * - inventory management from ContainerMixin (Creature)
 * - Message capabilities from Sensor/Vocal mixins
 * - Movement capability from MobileMixin (traverse(), teleport())
 * - Container placement from ContainableMixin (Creature)
 * - Command execution from CommandGiverMixin (executeCommand, getAvailableCommands)
 *
 * Runtime-only class (no MongoDB collection).
 */

import { Actor } from '../creature/Actor';
// ⚠ Still imported as a VALUE: `bodyAugmenter` below narrows with
// `instanceof Creature`, which is the right test there — the body line
// reads a reserve every body has, not a person's.
import { Creature } from '../creature/Creature';
import { GenderedMixin } from './Gendered';
import { PersonaMixin } from './Persona';
import { LinguistMixin } from '../culture/Linguist';
import { CarryingMixin } from '../slot/Carrying';
import { HaulerMixin } from '../slot/Hauler';
import { PerceiverMixin } from '../description/Perceiver';
import { VocalMixin } from '../message/Vocal';
import { SoulMixin } from '../social/Soul';
import { AcquaintanceMixin } from '../social/Acquaintance';
import { CommandGiverMixin } from '../command/CommandGiver';
import { AdvancementMixin } from '../advancement/Advancement';
import { CasterMixin } from '../magic/Caster';
import { MemorizedMixin } from '../magic/Memorized';
import { BeliefStoreMixin } from '../belief/BeliefStore';
import { StatusMixin } from '../status/Status';
import { EmployedMixin } from '../employment/Employed';
import { HidingMixin } from '../concealment/Hiding';
import type { FieldMeta } from '../mixin';
import type { CombatHookContext } from '../combat/CombatHookContext';
import type { Stuff } from '../stuff/Stuff';
import { DietaryMixin } from '../metabolism/Dietary';
import { DiningMixin } from '../metabolism/Dining';
import { GrammarApi } from '../../api/grammar';
import { MixinApi } from '../../api/mixin';
import { AppApi } from '../../api/app';
import { WorldClockApi } from '../../api/worldclock';
import { AppSettingKeys } from '../config/AppSettings';
import { Quantity } from '../quantity';
import { TemplatePaths } from '../paths';
import { Postures } from '../slot/Postured';
import type { RestReason, SleepAnswer, WakeCause } from '../vitals/Vitals';
import type { MarkupAugmenter } from '../../api/mml';
import type { CompetenceBandName } from '../advancement/CompetenceBand';
import { Seeded } from '../Seeded';
import { CountingActivity } from '../time/CountingActivity';
import { SchedulerApi, type StartResult } from '../../api/scheduler';

/** How far out a count in the head may be, as a share of what is counted. */
const COUNT_OUT_BY: Readonly<Record<CompetenceBandName, number>> = {
  untrained: 0.2,
  novice: 0.15,
  competent: 0.1,
  proficient: 0.06,
  expert: 0.03,
};

// Compose the PERSON mixins on top of the `Actor` rung.
//
// ⭐⭐ **Five mixins moved DOWN to `lib/creature/Actor` in the
// base-class narrowing (2026-09-30): `Sensor`, `Engaged`, `Mobile`,
// `Perception`, `Combatant`.** They are true of anything that acts, and
// composing them here made every animate body in the game reach for the
// PERSON rung to get them — which is how a pit pony came to carry
// `CasterMixin`, `EmployedMixin` and `PersonaMixin`. See `Actor.ts`
// for the three readers that were already asking the narrower question.
// ⚠ This is behaviour-identical for every person by construction: the
// same twenty mixins, five of them one rung lower.
//
// Order, for what remains:
// - PerceiverMixin owns the perception VERB surface as a separate role
//   from Sensor's "I receive scene output"; it requires Sensor in its
//   base, which `Actor` supplies. It stays here because looking,
//   scrying and locating are things a person does.
// - HaulerMixin stays on Character, and is composed a second time on
//   `platform/agent/DraftAnimal`. Position is free (it only holds the
//   hitched-cart live ref). ⚠⚠ It is deliberately NOT on `Actor`:
//   `hitch.yaml:35` gates on it, so putting it on the rung would make
//   the binder accept `hitch cart to canary` and move the refusal from
//   an honest arg gate to breakaway physics. Every person self-hauls;
//   a draft animal hauls; a wolf does not.
//   LoadBearing (on Creature) reads its draft term dynamically via
//   MixinApi.isHauling, so stack position doesn't matter.
// - LinguistMixin (culture-language D3) — the languages a person knows;
//   every person can be asked, an animal cannot (plan F1).
// - PersonaMixin + GenderedMixin (narrative + social identity) sit on the
//   person stack, above the Actor rung.
// - BeliefStoreMixin (per-viewer identity memory) reads nothing from the
//   other mixins, so position is free; composing it on the person stack
//   keeps every PC and NPC (the viewer types) carrying it.
// - EmployedMixin carries "who answers for you" (`institutionPath`) as
//   well as the employment records — the harm ledger's `killerFor` /
//   `victimFor`. On Character rather than on NPC deliberately: "every
//   attribution has a person and a party" is true of a player too, and
//   an Avatar is neither Cast nor Extra.
// - AdvancementMixin pushes competence-conferred verbs onto the giver's
//   affordance stack through CommandGiver's surface
//   (pushCommandSource/popCommandSource) — a call on the same object, so
//   the two commute.
// - CarryingMixin (size and carrying W8) is on the body: a person carries —
//   hands, pockets, a pack — and places what is moved onto them
//   (`arrivalFor`). It composes only on the classes that carry.
// - DiningMixin (food-and-drink D46) is a person at a meal: it wraps
//   `Creature`'s `EatingMixin`, so an animal eats where it stands.
// - DietaryMixin (food-and-drink D61) is what a person says they don't eat; an
//   animal's diet is its species'.
// The stack is in the canonical mixin order (cms D18): no two of these
// layers define one member, so where each sits is the order's, not a
// choice.
const CharacterBase = VocalMixin(
  StatusMixin(
    SoulMixin(
      PersonaMixin(
        PerceiverMixin(
          MemorizedMixin(
            LinguistMixin(
              HidingMixin(
                HaulerMixin(
                  GenderedMixin(
                    EmployedMixin(
                      DiningMixin(
                        DietaryMixin(
                          CommandGiverMixin(
                            CasterMixin(
                              CarryingMixin(
                                BeliefStoreMixin(
                                  AdvancementMixin(
                                    AcquaintanceMixin(Actor),
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  ),
);

/**
 * ⭐⭐ **The mirror** — the body line `look <person>` prints.
 *
 * `Creature.bodyBuildPhrase()` is flesh × lean in the person register
 * (*wiry*, *in good flesh*, *running to fat*); this appends it as one
 * sentence about a body, naming nobody. It is a static on the
 * `Character` CLASS, not on a Creature-level mixin, because
 * `getAllMarkupAugmenters` walks constructors with `hasOwnProperty` —
 * so it reaches every person (PC and NPC) and **no animal**
 * (`Livestock`, `KeptAnimal` extend `Creature`), which is exactly the
 * host set: the stockman's read on an animal is byte-identical to what
 * it was. No guard re-narrows anything.
 *
 * ⚠ One culture's vocabulary today. The cosmetics slate's *Beauty*
 * section names this as the attach point a per-culture canon replaces;
 * the shape (facts in, a described line out) does not change.
 */
function bodyAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (!(host instanceof Creature)) return text;
  if (host.isDestroyed()) return text;
  if (!host.hasReserve('flesh')) return text;
  const build = host.bodyBuildPhrase();
  const own = viewer.stuffId === host.stuffId;
  const height = heightPhrase(host, viewer, own);
  const phrase = height === null ? build : `${height}, and ${build}`;
  const line =
    height !== null && own
      ? `You are ${phrase}.`
      : `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}.`;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/**
 * *Tall for a human* — a height is a word only beside a kind, so it is said
 * only to a viewer who can tell this body's kind (the rung read): in the
 * dark, or past a mask, no height is told and no kind is given away. You
 * know what you are yourself. `null` for an ordinary height.
 */
function heightPhrase(host: Creature, viewer: Stuff, own: boolean): string | null {
  const word = host.statureWord();
  if (word === null) return null;
  if (own) {
    const name = host.getSpecies()?.getCommonNames()[0];
    return name ? `${word} for ${GrammarApi.phrase(name, 'indefinite').render()}` : null;
  }
  const read = host.rungFor(viewer);
  if (read === null || read.mistaken || read.node !== host.getSpeciesPath()) return null;
  return `${word} for ${read.phrase.render()}`;
}

/** What a night slept through an absence came to (sleep D11). */
export interface NightReport {
  /** Game seconds slept (at most one night). */
  sleptS: number;
  /** The rest read it slept at. */
  quality: number;
  reasons: RestReason[];
  /** How it is told: "You slept well." / "You slept badly — …". */
  line: string;
}

/** How a bad night's reasons are said (sleep D11 step 8). */
const REST_WORDS: Readonly<Record<RestReason, string>> = {
  ground: 'on the ground',
  soiled: 'in a soiled bed',
  armor: 'in your armor',
  wet: 'in wet clothes',
  cold: 'cold',
  hot: 'too warm',
};

/** Numeric AppSetting read, falling back to the seed (sleep dials). */
function characterDial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    // @quiet a world with no AppSettings singleton (a bare test) reads the seed.
    return fallback;
  }
}

/**
 * Character abstract class - base for all sentient beings.
 *
 * Type checking should use TypeScript's type system:
 * - `avatar instanceof Avatar` - check if player character
 * - `avatar instanceof Creature` - check if it has a body
 * - `npc instanceof NPC` - check if NPC (when we implement NPCs)
 */
export abstract class Character extends CharacterBase {
  /** The body line on `look` — see {@link bodyAugmenter}. People only. */
  static markupAugmenters: MarkupAugmenter[] = [bodyAugmenter];

  /**
   * Domicile — the address-namespace string (an identity ref) of this
   * character's home, or `null` when none was ever established. The
   * civics residency read (`GovernmentApi.residentOf`) derives the
   * character's government chain from it.
   *
   * **Persists-until-replaced is structural**: nothing ever clears this
   * field — a new home overwrites it, losing a dwelling leaves it
   * standing (homelessness is no dwelling, not no civic identity).
   * Writers are residence content (the dorm lease grant stamps it);
   * see docs/subsystems/civics.md § the domicile seam.
   */
  protected _domicileAddress: string | null = null;

  static fieldMeta: FieldMeta = {
    _domicileAddress: { persistent: true },
  };

  /**
   * ⭐⭐ **Put these garments on.** Clone each template path, move it
   * onto this body, and occupy the slots its own `slotClaim` names for
   * this body plan.
   *
   * Lives on `Character` because both rungs of person need it and
   * nothing below does — an animal is not dressed. The **field** that
   * says what an authored person wears is `NPC.wears`, because a player
   * dresses at enroll rather than by a row.
   *
   * ⚠ Why this exists at all: a naked body pays the cold branch, and
   * **no `cast:` row could author clothing** — there was no `wears:`,
   * no `worn:`, no `outfit:` on any NPC class or archetype in the tree,
   * and `props:` places onto a `Placing` host, not onto a person. So
   * every authored person in the realm was naked, and the only reason
   * it never showed is that every interior was 21 °C by decree. The
   * envelope build removes the decree.
   *
   * ⭐ It is also the recipe `TestHooks` was carrying privately to keep
   * wire characters from collapsing of cold at the seventh game hour.
   * One recipe now, in the mudlib, called by both.
   *
   * A missing or unwearable garment is SKIPPED WITH A DIAGNOSTIC on the
   * garment row's own channel: a bad path costs that garment, not the
   * character, and its author is told (P3 — never silent).
   *
   * A garment whose slots are already occupied by something this body is
   * wearing will not seat, so a second call does not stack two shirts on
   * one chest — the second shirt is destructed and reported like any
   * other garment that would not go on (callers call it once; `costume`
   * holds a once-flag for exactly this).
   */
  public async wearGarments(paths: readonly string[]): Promise<Stuff[]> {
    // ⭐ Returns what it PUT ON (agent-taxonomy N13) — a seat's kit is
    // recorded by the garments it seated, not by a second lookup.
    const worn: Stuff[] = [];
    if (paths.length === 0) return worn;
    const { StuffApi } = await import('../../api/stuff');
    const { ContainmentApi } = await import('../../api/containment');
    const self = this as unknown as Stuff;
    const bodyPlanPath = MixinApi.isOrganism(self)
      ? (self.getSpecies()?.getBodyPlanPath() ?? null)
      : null;
    for (const path of paths) {
      // ⭐ SKIP WITH A DIAGNOSTIC (P3): a garment that cannot be minted or
      // put on costs that garment — the person still enrolls or spawns —
      // and the author of the row hears about it on the row's own channel.
      // A garment that was minted but could not be put on is destructed,
      // never left in null.
      let garment: Stuff | null = null;
      try {
        garment = await StuffApi.clone(path);
        if (!MixinApi.isContainable(garment)) {
          throw new TypeError(`${path} is not containable, so it cannot be worn or carried`);
        }
        // ⭐ Issued clothes fit: cut to the wearer's nearest size BEFORE they
        // go on, unless the garment's own row says what it is cut to.
        if (MixinApi.isWearable(garment)) await garment.cutToWearer(self);
        // ⭐ Put on by its claim — a seating, said exactly (size and
        // carrying W8); what claims nothing on this body (a pouch) the body
        // places (`move`: it hangs from the belt put on before it).
        const slots = bodyPlanPath && MixinApi.isWearable(garment) ? garment.getSlotClaim(bodyPlanPath) : [];
        if (slots.length > 0 && MixinApi.isSlottable(garment)) this.seatInSlots(garment, slots);
        else ContainmentApi.move(garment, self as never);
        worn.push(garment);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        if (garment) StuffApi.destruct(garment);
        const { DiagnosticApi } = await import('../../api/diagnostics');
        void DiagnosticApi.record({
          path,
          severity: 'warning',
          message: `could not put this garment on ${self.getIdentityPath()}: ${reason}`,
        }).catch(() => {
          // A diagnostic that cannot be written must not take down the
          // person it describes (the TemplateApplier precedent).
        });
      }
    }
    return worn;
  }

  /**
   * ⭐ Count `spanS` real seconds off in your head, with nothing to time it
   * by. It is out by up to a fifth, one way or the other, and by less the
   * more this person notices (`awareness`); which way, and by how much, was
   * settled when they began. The answer is the scheduler's: whether they
   * could give their mind to it.
   */
  public async countOff(spanS: number): Promise<StartResult> {
    const band = await this.competenceBandFor('awareness');
    const nowS = Math.floor(WorldClockApi.getNow().rawValue());
    const lean = 2 * Seeded.unit(Seeded.ofString(this.bornKey()), nowS) - 1;
    const countedS = spanS * (1 + lean * COUNT_OUT_BY[band]);
    return SchedulerApi.start(new CountingActivity(this, spanS, WorldClockApi.toGameSeconds(countedS) * 1000));
  }

  public getDomicileAddress(): string | null {
    return this._domicileAddress;
  }
  public setDomicileAddress(value: string | null): void {
    if (value !== null && typeof value !== 'string') {
      throw new TypeError(
        'Character._domicileAddress must be a string or null',
      );
    }
    const trimmed = value?.trim() ?? '';
    if (trimmed.length === 0) return; // never clears — persists-until-replaced
    this._domicileAddress = trimmed;
  }

  /**
   * ⭐ A combat exchange is work. The override lives HERE, not on a
   * Creature-level mixin: `CombatantMixin` is composed outer of the
   * whole `Creature` body, so an override below it would lose to the
   * mixin's own no-op terminal. The mixin owns the dials.
   */
  override onExchangeResolved(ctx: CombatHookContext): void {
    super.onExchangeResolved(ctx);
    if (MixinApi.isExerting(this)) this.exertExchange();
  }

  // ---------- ⭐ sleep — pressure and the night (sleep D7, D11; owner 2026-11-30) ----------

  /**
   * ⭐ A person's sleep is CHOSEN (organism-sleep D4): a player's by the
   * verbs, an NPC's by its deliberation — never by the body's own rule.
   * (The `sleep` reserve itself is `Creature`'s, every body's — D1.)
   */
  public override sleepsOfItself(): boolean {
    return false;
  }

  /**
   * @hook Is this person held absent right now — here, and nobody in it?
   * Its sleep clock stands still while it is ({@link reconcileSleep}).
   * Default `false`: an NPC never is. `PlayerMixin` answers for a body whose
   * player's connection is gone.
   */
  protected isHeldAbsent(): boolean {
    return false;
  }

  /**
   * ⭐ The freeze for the sleep stock (organism-sleep D2): a held body lingers
   * but its clock is paused — re-stamp, so the away-gap never accumulates
   * (the metabolism's rule).
   */
  public override reconcileSleep(): void {
    if (this.isHeldAbsent()) {
      const now = this.metabolicNowSeconds();
      if (now !== null) this.sleepStampS = now;
      return;
    }
    super.reconcileSleep();
  }

  /**
   * @hook A restored person meets the air they are in, quilt and all, before
   * anything reads it: the seat's warmth is a runtime offset nothing has
   * re-derived yet on a body just restored.
   */
  public override async onRestored(): Promise<void> {
    await super.onRestored();
    await this.refreshAmbient();
  }

  /**
   * Bring the body's own clocks to `leftAtS`, the game second it was left
   * (sleep D11): every clock the body froze while held absent is brought to
   * now (the freeze integrates nothing), then wound back to the leaving.
   *
   * ⚠ The body's own clocks only (found by the finalize audit): what it
   * carries was never frozen (food spoiled through the window, honestly), and
   * winding it back would bill the window twice.
   */
  protected settleToLeaving(leftAtS: number): void {
    let now: number;
    try {
      now = WorldClockApi.getNow().rawValue();
    } catch {
      // @quiet no world clock (a bare test): nothing to settle.
      return;
    }
    this.reconcileMetabolism();
    this.getConsciousness();
    this.reconcileThermalRegulation();
    this.reconcileThermal();
    this.reconcileFaculty();
    if (leftAtS > 0 && leftAtS < now) this.shiftOwnClocks(leftAtS - now);
  }

  /**
   * ⭐ An NPC back from off stage slept there (owner, review of !756): its
   * time out of the story is its night. Cast-in-winter's walk has already
   * moved its clocks by the whole time away (out of time: no hunger, no
   * clock), so the night adds only the sleep: one step of a full night's
   * refill, in a bed of its own. One step, not a night of slices: every NPC
   * back on shift in a clock jump pays it (found by the finalize drive).
   *
   * @hook Invoked by `ContainmentLogic` when a body comes back into the story.
   */
  public override onReturnedToStory(awayS: number): void {
    super.onReturnedToStory(awayS);
    if (awayS > this.sleepBlipSec()) {
      this.sleepOffStage(awayS);
      // ⭐ …and went, off stage, as anyone would (sanitation N1).
      this.emptyUnseen();
    }
  }

  /**
   * ⭐ A person HOLDS it (sanitation N1): they go when they choose to, and
   * meet the limit only if they never do. An animal goes where it stands.
   */
  protected override holdsIt(): boolean {
    return true;
  }

  /** Runtime: inside the night's reconcile (sleep D11). Protected FIELD, not a
   * method: `PlayerMixin.isLinkdead` reads it, and a method call there crosses the
   * sandbox boundary on a circle body. */
  protected _inNight = false;
  /** Runtime: the death causes the night held off (sleep D11, S9). */
  private _nightHeld: string[] = [];

  /** Inside the night, harm does not wake the body (found by the finalize
   * audit): the night goes on asleep, and the return wakes it. */
  public override wake(cause: WakeCause, by?: Stuff): SleepAnswer {
    // …nor does a need (sanitation D5): the night is the absence's, and the
    // return says what the body needs.
    if (this._inNight && (cause === 'harm' || cause === 'need')) return { ok: true };
    return super.wake(cause, by);
  }

  /** Inside the night, a death is recorded and not opened (sleep S9): the
   * floor settles it, or it is reported. An absence never kills. */
  public override beginDying(cause: string, windowSec?: number, blame?: unknown): void {
    if (this._inNight) {
      if (!this._nightHeld.includes(cause)) this._nightHeld.push(cause);
      return;
    }
    super.beginDying(cause, windowSec, blame);
  }

  /** The absence under which no night is billed, game seconds (`sleep.blipSec`). */
  protected sleepBlipSec(): number {
    return characterDial(AppSettingKeys.sleepBlipSec, 3600);
  }

  /**
   * ⭐⭐ **A person away is a person asleep** (sleep D11, S8–S9) — the one
   * night, for a player signing out and an NPC off stage alike. Given the
   * game seconds `gapS` the body was away:
   *
   *  1. under the blip — nothing (`null`);
   *  2. a body that does not sleep — its clocks are out of time for the gap,
   *     nothing billed (`null`);
   *  3. else it sleeps at most ONE night (`sleep.nightSec`): its clocks are
   *     moved so each integrates that night asleep, then the time past it is
   *     basal food and water down to a floor (`drainFallow`), the floor is
   *     settled (hungry and thirsty at worst, blood above going under, a
   *     survivable core), and a death the night held off is reported if
   *     nothing settled it. The body wakes.
   *
   * Its clocks stand at the leaving (a player's record, wound to the moment it
   * left). `mendedAt` is never moved: a wound mends across the whole gap. An
   * NPC's night off stage is not this (see {@link onReturnedToStory}).
   */
  public sleepThroughAbsence(gapS: number): NightReport | null {
    if (!(gapS > this.sleepBlipSec())) return null;
    const night = Math.min(gapS, characterDial(AppSettingKeys.sleepNightSec, 28_800));
    if (!this.doesSleep()) {
      this.shiftHeldClocks(gapS);
      return null;
    }
    const posture = this.getPosture();
    if (posture === Postures.Stand || posture === Postures.Mounted) {
      // Turn in, as of when it left: a standing or mounted body lies down.
      this.vacatePostureBearingSlots();
      this.setPosture(Postures.Lie);
    }
    if (!this.isSleeping()) {
      this.afflict({ kind: 'affliction', templatePath: TemplatePaths.dormancyAsleep, stage: 0, elapsed: 0 });
    }
    this.shiftHeldClocks(gapS - night);
    this._inNight = true;
    this._nightHeld = [];
    let report: NightReport;
    try {
      this.reconcileMetabolism();
      this.getConsciousness();
      if (MixinApi.isThermalRegulation(this)) this.reconcileThermalRegulation();
      const floor = characterDial(AppSettingKeys.sleepNightFloorPct, 15);
      this.drainFallow(gapS - night, floor);
      this.settleTheFloor(floor);
      const rest = this.restRead();
      const quality = rest.quality;
      const reasons = rest.reasons;
      report = {
        sleptS: night,
        quality,
        reasons,
        line: this.nightLine(quality, reasons),
      };
    } finally {
      this._inNight = false;
    }
    this.wake('return');
    return report;
  }

  /** ⭐ The night in words: well, all right (cushions, a bedroll, straw), or badly and why. */
  private nightLine(quality: number, reasons: NightReport['reasons']): string {
    if (quality >= characterDial(AppSettingKeys.sleepGoodNight, 1.5)) return 'You slept well.';
    if (quality >= characterDial(AppSettingKeys.sleepFairNight, 1.3)) return 'You slept all right.';
    return `You slept badly — ${reasons.map((r) => REST_WORDS[r]).join(', ') || 'restlessly'}.`;
  }

  /** The floor a night leaves (sleep D11 step 7), and what it could not settle. */
  private settleTheFloor(floorPct: number): void {
    for (const key of ['satiation', 'hydration'] as const) {
      const r = this.getReserve(key);
      if (r && r.current.rawValue() < floorPct) {
        this.adjustReserve(key, Quantity.of(floorPct - r.current.rawValue(), '%'));
      }
    }
    this.clearNeglectDwell();
    const blood = this.getVitalBand('bloodVolume');
    const least = blood.baseline * characterDial(AppSettingKeys.sleepNightBloodFrac, 0.75);
    if (this.getVitalSign('bloodVolume').rawValue() < least) {
      this.setVitalSign('bloodVolume', Quantity.of(least, 'L'));
    }
    const core = this.getVitalBand('coreTemperature');
    const k = this.getVitalSign('coreTemperature').rawValue();
    const safe = Math.min(core.survivableMax - 1, Math.max(core.survivableMin + 1, k));
    if (safe !== k) this.setVitalSign('coreTemperature', Quantity.of(safe, 'K'));
    const settled = new Set(['starvation', 'dehydration', 'exsanguination', 'hypothermia', 'hyperthermia']);
    const unsettled = this._nightHeld.filter((c) => !settled.has(c));
    if (unsettled.length > 0) {
      const path = this.getIdentityPath() ?? this.stuffId;
      // Imported on use, as `Creature.onRestored` does: the Api's module
      // graph must not load ahead of the body classes.
      import('../../api/diagnostics')
        .then(({ DiagnosticApi }) =>
          DiagnosticApi.record({
            path,
            severity: 'error',
            message: `the night held off a death it cannot settle (${unsettled.join(', ')}): the body lives; the cause is still on it`,
            channel: 'content-error',
          }),
        )
        .catch((err: unknown) => console.error(`Character: the night's report failed for ${path}:`, err));
    }
  }
}
