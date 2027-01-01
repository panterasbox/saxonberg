// LocomotionLogic — the hot-reloadable logic singleton behind
// LocomotionApi. (Doc comment lives on the class declaration below so
// @internal lands on the reflection TypeDoc emits, not on the module.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Containable } from '../../../lib/spatial/Containable';
import type { Mobile, TraverseOptions as CrossingWords } from '../../../lib/spatial/Mobile';
import type Exit from '../../../lib/boundary/Exit';
import type { TraversalGuard, TraverseOptions } from '../../../lib/boundary/Exit';
import { LocomotionMode } from '../LocomotionMode';
import type { Enablement } from '../../../lib/locomotion/Enablement';
import { StuffApi } from '../../../api/stuff';
import { BiomeApi } from '../../../api/biome';
import { MixinApi } from '../../../api/mixin';
import { SpeciesApi } from '../../../api/species';
import { GrammarApi } from '../../../api/grammar';
import type { MixinName } from '../../../lib/mixin';
import { LOAD_BEARING_DEFAULTS } from '../../../lib/encumbrance/LoadBearing';
import { Postures } from '../../../lib/slot/Postured';
import type { EmissionData } from '../../../api/locomotion';
import type { NoiseLevel } from '../LocomotionMode';
import { AccessApi } from '../../../api/access';
import { CompetenceBand, type CompetenceBandName } from '../../../lib/advancement/CompetenceBand';
import type { Move } from '../../../lib/locomotion/Move';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import { ProseApi } from '../../../api/prose';
import { NavigationApi } from '../../../api/navigation';
import { SchedulerApi } from '../../../api/scheduler';
import { CommandApi } from '../../../api/command';
import type { ExerciseActivity } from '../../../lib/activity/Engaged';
import { Exercise } from '../../../lib/advancement/Exercise';

/** Hard depth cap for the passthrough chain walk; matches the conveyance ripple. */
const MAX_PASSTHROUGH_DEPTH = 16;

/** One band louder (size and carrying D36): what clanking gear does to a mode. */
const LOUDER: Record<NoiseLevel, NoiseLevel> = {
  silent: 'quiet',
  quiet: 'normal',
  normal: 'loud',
  loud: 'loud',
};

/** One band quieter: what a bare foot does to a mode. */
const QUIETER: Record<NoiseLevel, NoiseLevel> = {
  silent: 'silent',
  quiet: 'silent',
  normal: 'quiet',
  loud: 'normal',
};

/** How far one crossing is in a place that has no size of its own, meters. */
const NOMINAL_STEP_M = 3;

const LocomotionApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/locomotion#LocomotionApi'),
  SecurityPolicies.SelfOnly
);

/**
 * LocomotionLogic — the hot-reloadable logic singleton behind
 * {@link LocomotionApi}.
 *
 * Holds mode resolution, eligibility predicates, enablement walks,
 * passthrough-chain resolution, emission resolution, and the
 * engageAround / isTransientEngagement framework-internal helpers.
 * Lives at `/platform/idea/api/locomotion`; `LocomotionApi`'s statics forward
 * here via `StuffApi.singletonSync`. `dest /platform/idea/api/locomotion` reloads
 * it (see hot-reload.md for the in-game demo).
 *
 * All inputs that reference a mode by name accept either the short
 * name (`'walk'`) or the full templatePath (`/platform/idea/LocomotionMode/walk`).
 * Internally the logic normalizes to the full path via the
 * module-private `toModePath` free function so the singleton-cache
 * lookup uses the canonical key.
 *
 * Gating (the guts-variant recipe): every public method carries
 * `AnyOf(FromModule('/api/locomotion#LocomotionApi'), SelfOnly)`.
 * `FromModule` admits the Api facade; `SelfOnly` admits the many
 * intra-singleton `this.x()` self-calls (the caller and target are
 * both this singleton). Stateless helpers are module-private free
 * functions — off-class, ungated, un-callable from outside, and (since
 * `#`-private instance methods don't work through the call-security
 * proxy) the only correct home for them.
 *
 * @internal
 */
@Unshadowable
export class LocomotionLogic extends ApiLogic {
  // ── mode resolution ──────────────────────────────────────────────

  // ── enablement validators ────────────────────────────────────────

  /** See {@link LocomotionApi.assertEnablementAxes}. */
  @CallSecurity(LocomotionApiCallers)
  public assertEnablementAxes(value: string[], where: string): void {
    const seen = new Set<string>();
    for (const v of value) {
      if (typeof v !== 'string' || v.length === 0) {
        throw new TypeError(`${where}: entries must be non-empty strings`);
      }
      if (seen.has(v)) {
        throw new TypeError(`${where}: duplicate entry '${v}'`);
      }
      seen.add(v);
    }
  }

  /** See {@link LocomotionApi.assertEnablementDifficulty}. */
  @CallSecurity(LocomotionApiCallers)
  public assertEnablementDifficulty(
    value: number | null,
    where: string,
  ): void {
    if (value === null) return;
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(
        `${where}: must be null or a finite positive number; got ${value}`,
      );
    }
  }

  // ── mode resolution ──────────────────────────────────────────────

  /** See {@link LocomotionApi.modeOf}. */
  @CallSecurity(LocomotionApiCallers)
  public modeOf(nameOrPath: string): LocomotionMode | null {
    const path = toModePath(nameOrPath);
    return StuffApi.findByTemplatePath<LocomotionMode>(path) ?? null;
  }

  /** See {@link LocomotionApi.modeOfOrThrow}. */
  @CallSecurity(LocomotionApiCallers)
  public modeOfOrThrow(nameOrPath: string): LocomotionMode {
    const mode = this.modeOf(nameOrPath);
    if (!mode) {
      throw new Error(
        `LocomotionMode not loaded: ${toModePath(nameOrPath)}`,
      );
    }
    return mode;
  }

  /** See {@link LocomotionApi.loadMode}. */
  @CallSecurity(LocomotionApiCallers)
  public async loadMode(nameOrPath: string): Promise<LocomotionMode> {
    const path = toModePath(nameOrPath);
    return await StuffApi.singleton<LocomotionMode>(path);
  }

  /** See {@link LocomotionApi.preloadActorAnatomy}. */
  @CallSecurity(LocomotionApiCallers)
  public async preloadActorAnatomy(actor: Stuff): Promise<void> {
    // Thin delegate — kept as a locomotion-domain entry point but the
    // anatomy-load itself lives on `SpeciesApi.preloadAnatomy` (the
    // home where species + clade + body plan are the substrate it
    // serves). Sense / ESP validators call `SpeciesApi.preloadAnatomy`
    // directly; locomotion verbs still go through here so the
    // `loadMode` / `preloadActorAnatomy` pairing at locomotion entry
    // points reads cleanly.
    await SpeciesApi.preloadAnatomy(actor);
  }

  /** See {@link LocomotionApi.allModes}. */
  @CallSecurity(LocomotionApiCallers)
  public allModes(): readonly LocomotionMode[] {
    // ⭐ The cheapest rung that answers it. Every mode is declared under
    // ONE branch of the platform pack, so the registry's existing path
    // index already knows them — no world walk, and no new index for a
    // roster that is eleven rows. `instanceof` still narrows, so a
    // stray row under the branch cannot widen the vocabulary.
    return StuffApi.findByPathGlob('/platform/idea/LocomotionMode/*').filter(
      (s): s is LocomotionMode => s instanceof LocomotionMode,
    );
  }

  /** See {@link LocomotionApi.resolveHostMode}. */
  @CallSecurity(LocomotionApiCallers)
  public resolveHostMode(host: Stuff & Mobile): LocomotionMode {
    const engaged = host.getEngagedMode();
    if (engaged) return engaged;
    if (MixinApi.isDrivable(host)) {
      const veh = host.getVehicularMode();
      if (veh) return veh;
      throw new Error(
        `LocomotionApi.resolveHostMode: Drivable host ${host.stuffId} has ` +
          `no vehicularMode authored — set one via setVehicularMode at ` +
          `template-time (e.g., wheeled for carts, sailed for boats)`,
      );
    }
    return this.modeOfOrThrow('walk');
  }

  // ── eligibility predicates ───────────────────────────────────────

  /** See {@link LocomotionApi.bodyPlanAllows}. */
  @CallSecurity(LocomotionApiCallers)
  public bodyPlanAllows(actor: Stuff, mode: LocomotionMode): boolean {
    const required = mode.getRequiresBodyPlanMode();
    if (required.length === 0) return true;
    // Non-Organism actors have no body-plan to consult. The body-plan
    // gate exists to model anatomy constraints (sessile plants can't
    // walk, fish can't fly, etc.); something without a body-plan
    // (vehicle, abstract entity, test fixture Mobile) is outside that
    // model — treat it as "no anatomy constraint applies" rather than
    // a blanket reject. The plan's Q12.3 sessile-plant case stays
    // covered: sessile plants ARE organisms with an empty
    // locomotionModes list.
    if (!MixinApi.isOrganism(actor)) return true;
    // ⭐ The same rule one step in: an organism with NO body plan (no
    // species, or a species with none) has no anatomy to constrain it
    // either. Only a plan that exists and lacks the mode refuses — the
    // sessile plant. This became load-bearing when the act (`go`, once
    // `Mobile.traverse`) took over the cascade: a player always passed through it, but an
    // NPC brain never did, and a species-less NPC would otherwise stop
    // walking silently. Anatomy is preloaded first, so "no plan" here is
    // a body that has none, not a cold cache.
    const body = actor.getBody();
    if (!body) return true;
    const planModes = body.gaits();
    return required.some((m) => planModes.includes(m));
  }

  /** See {@link LocomotionApi.postureAllows}. */
  @CallSecurity(LocomotionApiCallers)
  public postureAllows(actor: Stuff, mode: LocomotionMode): boolean {
    const required = mode.getRequiresPosture();
    if (required.length === 0) return true;
    const posture = MixinApi.isPosed(actor)
      ? actor.getPosture()
      : Postures.Stand;
    return required.includes(posture);
  }

  /** See {@link LocomotionApi.canEngage}. */
  @CallSecurity(LocomotionApiCallers)
  public canEngage(actor: Stuff, mode: LocomotionMode): boolean {
    return (
      this.bodyPlanAllows(actor, mode) && this.postureAllows(actor, mode)
    );
  }

  /** See {@link LocomotionApi.canTraverseExit}. */
  @CallSecurity(LocomotionApiCallers)
  public async canTraverseExit(
    actor: Stuff & Containable,
    exit: Exit,
    mode: LocomotionMode,
    direction: string,
    opts?: TraverseOptions,
  ): Promise<TraversalGuard> {
    // ⭐ The model words every refusal (navigation-server D8): the mode's own
    // words for a gate, else the gate's — so the way's verdict and trying it
    // print the same sentence, and the controller only prints it.
    const guard = await this.cascade(actor, exit, mode, direction, opts);
    if (guard.ok || guard.gate === undefined) return guard;
    const own = mode.refusalFor(guard.gate, direction);
    return own !== null ? { ...guard, reason: own } : guard;
  }

  /** See {@link LocomotionApi.bodyRefusals}. */
  @CallSecurity(LocomotionApiCallers)
  public bodyRefusals(actor: Stuff, mode: LocomotionMode): string[] {
    const refusals: TraversalGuard[] = [];
    if (!this.bodyPlanAllows(actor, mode)) {
      refusals.push({ ok: false, gate: 'bodyPlan', reason: `Your body can't ${mode.getName()}.` });
    }
    if (!this.postureAllows(actor, mode)) {
      refusals.push({ ok: false, gate: 'posture', reason: `You can't ${mode.getName()} from this posture.` });
    }
    for (const g of [this.handsGate(actor, mode), this.awkwardGate(actor, mode)]) {
      if (g !== null) refusals.push(g);
    }
    // On land the load refuses every way; in water only the way up (that one
    // is the way's, and stays on its verdict).
    if (mode.getMedium() !== 'water' && MixinApi.isLoadBearing(actor)
      && actor.getLoadRatio() >= LOAD_BEARING_DEFAULTS.HEAVY_LOAD_THRESHOLD) {
      refusals.push({ ok: false, gate: 'encumbrance', reason: `You're carrying too much to ${mode.getName()}.` });
    }
    // The same words `canTraverseExit` gives: the mode's own, else the gate's.
    return refusals.map((g) => mode.refusalFor(g.gate ?? '', '') ?? g.reason ?? '').filter((r) => r.length > 0);
  }

  /** The gates `go` runs, in order — see {@link canTraverseExit}. */
  private async cascade(
    actor: Stuff & Containable,
    exit: Exit,
    mode: LocomotionMode,
    direction: string,
    opts?: TraverseOptions,
  ): Promise<TraversalGuard> {
    if (!this.bodyPlanAllows(actor, mode)) {
      return {
        ok: false,
        gate: 'bodyPlan',
        mode: mode.getName(),
        reason: `Your body can't ${mode.getName()}.`,
      };
    }
    if (!this.postureAllows(actor, mode)) {
      return {
        ok: false,
        gate: 'posture',
        mode: mode.getName(),
        reason: `You can't ${mode.getName()} from this posture.`,
      };
    }
    const hands = this.handsGate(actor, mode);
    if (hands !== null) return hands;
    const awkward = this.awkwardGate(actor, mode);
    if (awkward !== null) return awkward;
    // ⭐ A rider passes no way of its own: the way is asked of what carries it,
    // in the mode THAT goes by. No way takes a mode called `ride`. With nothing
    // carrying it, the conveyance gate below says so.
    const carrier = mode.getPassthrough() ? this.findConveyanceHost(actor, mode) : null;
    const asked = async (way: Exit): Promise<TraversalGuard> =>
      carrier !== null && MixinApi.isContainable(carrier) && MixinApi.isMobile(carrier)
        ? way.canTraverse(carrier, this.resolveHostMode(carrier).getName(), opts)
        : mode.getPassthrough()
          ? { ok: true as const }
          : way.canTraverse(actor, mode.getName(), opts);
    const exitGuard = await asked(exit);
    if (!exitGuard.ok) return exitGuard;
    // ⭐ A held lead brings its animal (size and carrying D18) — and the
    // animal's own refusal stops you: the panniers that will not fit the
    // door keep the leader on this side too. In the cascade (navigation-
    // server D8), so a probe and a crossing refuse alike, in the same words.
    if (MixinApi.isCarrying(actor)) {
      for (const animal of actor.ledAnimals()) {
        if (!MixinApi.isContainable(animal)) continue;
        const theirs = await exit.canTraverse(animal, this.defaultModeFor(animal), opts);
        if (!theirs.ok) {
          return {
            ...theirs,
            reason: `${GrammarApi.cap(animal.getPresentation())} won't follow you: ${
              typeof theirs.context?.['about'] === 'string' ? theirs.context['about'] : (theirs.reason ?? 'it balks.')
            }`,
          };
        }
      }
    }
    // ⭐ The act stands the far side before it judges it (lazy places D9):
    // everything below — and the mover's own say after the cascade — reads
    // it. A probe makes nothing, and reads it when it stands. A rider with
    // nothing carrying it is going nowhere.
    const taken = !opts?.probe && exit.hasSpatialDestination() && (carrier !== null || !mode.getPassthrough());
    const beyond = taken ? await exit.resolveDestination() : exit.peekDestination();
    // ⭐ Only now can the two places be held against each other. A way that
    // was not true to them is a wall or unbuilt from here on, and says so.
    const source = exit.getSource() as Stuff | null;
    if (taken && source !== null && MixinApi.isExitable(source) && !(await source.judgeWay(exit))) {
      const now = await asked(source.getExit(direction) ?? exit);
      if (!now.ok) return now;
    }
    const deep = this.overYourHead(actor, beyond, mode);
    if (deep !== null) return deep;
    let enablement = this.checkEnablement(actor, mode, direction);
    // ⭐ The far side: an exit whose DESTINATION is the medium (the
    // strand's east into the pool) admits the mode — you swim INTO the
    // water, so the water is what you swim in. Only the place itself
    // counts, never its contents: a ladder at the foot of a shaft does
    // not make the top climbable.
    if (!enablement.ok && enablement.gate === 'enablement') {
      const far = await this.farSideEnablement(actor, exit, mode, direction, opts);
      if (far !== null) enablement = far;
    }
    if (!enablement.ok) return enablement;
    // ⭐ Driving takes the hands the controls take (size and carrying D18).
    const host = enablement.host ?? null;
    if (host !== null && MixinApi.isDrivable(host)) {
      const no = host.driveRefusal(actor);
      if (no !== null) {
        const held = MixinApi.isCarrying(actor)
          ? actor.heldThings().map((t) => t.presentationPhrase().indefinite())
          : [];
        const need = no.hands >= 2 ? 'both hands' : 'a free hand';
        return {
          ok: false,
          gate: 'handsNeeded',
          mode: mode.getName(),
          reason: held.length > 0
            ? `Driving ${host.presentationPhrase().definite()} takes ${need} — you're holding ${GrammarApi.joinList(held)}.`
            : `Driving ${host.presentationPhrase().definite()} takes ${need}.`,
          context: { hands: no.hands },
        };
      }
    }
    // ⭐ Load on use (size and carrying drive, step 18): the cart's passage
    // mode (`wheeled`) is read synchronously by name, and nothing had stood
    // its row up — every hitched cart was refused "You can't drag the cart
    // that way" at every door, and never met a door's SIZE.
    if (MixinApi.isHauling(actor) && actor.isHitched()) {
      const cart = actor.getHauledCart();
      // ⚠ A cart naming a passage mode with no row is an authored reference
      // that points nowhere (finalize A6, P3): said to the author, and the
      // haulage gate below refuses the way as it would any unloaded mode.
      if (cart !== null) {
        await this.loadMode(cart.getPassageModeName()).catch(async (err: unknown) => {
          const { DiagnosticApi } = await import('../../../api/diagnostics');
          await DiagnosticApi.record({
            path: cart.getTemplatePath() ?? cart.stuffId,
            severity: 'error',
            message:
              `passage mode '${cart.getPassageModeName()}' would not load — ` +
              `${err instanceof Error ? err.message : String(err)}`,
          });
        });
      }
    }
    const haul = this.checkHaulage(actor, exit, mode);
    // ⭐ The host rides the ok guard to the crossing (cordage D11).
    return haul.ok && enablement.host ? { ...haul, host: enablement.host } : haul;
  }

  /**
   * ⭐ A mode that takes hands (a climb takes both — size and carrying
   * D20) refuses a body with fewer free, naming what it holds. A body with
   * fewer hands than the mode asks gives all it has: the plan said it can
   * move this way at all. ⚠ Free hands are `Carrying.freeHands` — W4
   * subtracts a hitched cart's.
   */
  private handsGate(actor: Stuff, mode: LocomotionMode): TraversalGuard | null {
    const wanted = mode.getHands();
    if (wanted <= 0 || !MixinApi.isCarrying(actor)) return null;
    const need = Math.min(wanted, actor.handSlots().length);
    if (actor.freeHands() >= need) return null;
    const held = actor.heldThings().map((t) => t.presentationPhrase().indefinite());
    const verb = mode.getName();
    const hands = need >= 2 ? 'both hands' : 'a free hand';
    return {
      ok: false,
      gate: 'handsNeeded',
      mode: verb,
      reason: held.length > 0
        ? `You need ${hands} to ${verb} — you're holding ${GrammarApi.joinList(held)}.`
        : `You need ${hands} to ${verb}.`,
      context: { hands: need, free: actor.freeHands() },
    };
  }

  /**
   * ⭐ An awkward held load limits running (size and carrying D35): a
   * thing longer than you are tall, or awkward past
   * `LOAD_BEARING_DEFAULTS.RUN_AWKWARD_FACTOR`, refuses `run` naming it — you
   * walk the pole. Walking and sneaking are not gated.
   */
  private awkwardGate(actor: Stuff, mode: LocomotionMode): TraversalGuard | null {
    if (mode.getName() !== 'run' || !MixinApi.isLoadBearing(actor) || !MixinApi.isAttired(actor)) return null;
    const stature = MixinApi.isPosed(actor) ? actor.getStature() : null;
    for (const held of actor.heldThings()) {
      const longest = MixinApi.isShaped(held) ? held.getDimensions()?.longest() ?? 0 : 0;
      const tooLong = stature !== null && stature > 0 && longest > stature * LOAD_BEARING_DEFAULTS.RUN_AWKWARD;
      if (!tooLong && actor.awkwardnessOf(held) <= LOAD_BEARING_DEFAULTS.RUN_AWKWARD_FACTOR) continue;
      return {
        ok: false,
        gate: 'awkwardLoad',
        mode: 'run',
        reason: `You can't run with ${held.presentationPhrase().definite()} — it's too awkward to carry at a run. Walk it.`,
        context: { held: held.stuffId },
      };
    }
    return null;
  }

  /**
   * ⭐ You do not WALK into water over your head (underwater D29 seam 10):
   * a ground mode into a water place whose water is deeper than wading is
   * refused, in the water's words — swim in, or go down to it. A frozen
   * water is the floor's question (the ice bears you or breaks).
   */
  private overYourHead(actor: Stuff, dest: Stuff | null, mode: LocomotionMode): TraversalGuard | null {
    if (mode.getMedium() !== 'ground') return null;
    if (!dest || !MixinApi.isWaterPlace(dest)) return null;
    // ⭐ Over YOUR head (size and carrying D22): by the body's stature.
    if (dest.stateFor(actor) !== 'swimming') return null;
    return {
      ok: false,
      gate: 'blocked',
      mode: mode.getName(),
      reason: 'You would be in over your head there; swim, or go down to it.',
    };
  }

  /**
   * The enablement gate answered by the exit's destination, when the
   * destination itself composes the mode's enablement mixin; `null` when
   * it does not (or cannot be resolved), so the near side's refusal
   * stands.
   */
  private async farSideEnablement(
    actor: Stuff & Containable,
    exit: Exit,
    mode: LocomotionMode,
    direction: string,
    opts?: TraverseOptions,
  ): Promise<TraversalGuard | null> {
    const mixinName = mode.getEnablementMixin();
    if (!mixinName || mode.getPassthrough()) return null;
    let dest: Stuff | null;
    if (opts?.probe) {
      // ⭐ A probe makes nothing (navigation-server D8). A far side that does
      // not stand is not asked: a way whose own `media:` takes a swimmer is
      // one to try, and trying is what finds the water, or none.
      dest = exit.peekDestination();
      if (dest === null) {
        return mode.getMedium() === 'water' && exit.getMedia().includes('water') ? { ok: true } : null;
      }
    } else {
      try {
        dest = await exit.resolveDestination();
      } catch {
        return null;
      }
    }
    const host = asEnablement(dest, mixinName);
    if (!host || !host.canEngageAxis(direction)) return null;
    return engageHost(actor, mode, host, direction);
  }

  /**
   * Haulage gate — refuses a move when the traverser's hitched cart can't
   * follow. The hauler is the **actual traverser** (`actor`): a person
   * pulling a handcart, or — for a ridden move — the conveyance host (the
   * horse), whose own act is gated with its own mode (a rider hauls
   * nothing, so the gate that fires for a ridden move is the host's,
   * where the host IS the actor). Two
   * sub-gates:
   *   - **terrain** — the cart's passage mode (`wheeled`) must be admitted
   *     by the exit's `media`, AND the exit must be wheel-passable (the
   *     stairs residue). The ladder / ford / air case is refused for free
   *     by `exitAllowsMode` (wheeled's medium is `ground`).
   *   - **breakaway** — the cart's draft load must not exceed the hauler's
   *     strain ceiling ("the cart won't budge"). Exhaustion shaves the
   *     ceiling (via the endurance margin), so a tiring hauler can hit it.
   * This is the veto layer explicitly allowed to read encumbrance; the raw
   * move (`Mobile.traverse`) stays encumbrance-free.
   */
  private checkHaulage(
    actor: Stuff & Containable,
    exit: Exit,
    mode: LocomotionMode,
  ): TraversalGuard {
    if (!MixinApi.isHauling(actor) || !actor.isHitched()) {
      return { ok: true };
    }
    const hauledCart = actor.getHauledCart();
    if (!hauledCart) return { ok: true };

    const passage = hauledCart.getPassageMode();
    const passable =
      passage !== null && exit.allowsMode(passage.getName());
    if (!passable || !exit.isWheelPassable()) {
      return {
        ok: false,
        gate: 'terrain',
        mode: mode.getName(),
        reason: `You can't drag the cart that way.`,
      };
    }

    if (MixinApi.isLoadBearing(actor)) {
      const draft = hauledCart.getDraftLoad().rawValue();
      const ceiling = actor.getStrainCeiling().rawValue();
      if (draft > ceiling) {
        return {
          ok: false,
          gate: 'breakaway',
          mode: mode.getName(),
          reason: `The cart won't budge.`,
        };
      }
    }
    return { ok: true };
  }

  // ── enablement walk ──────────────────────────────────────────────

  /** See {@link LocomotionApi.checkEnablement}. */
  @CallSecurity(LocomotionApiCallers)
  public checkEnablement(
    actor: Stuff & Containable,
    mode: LocomotionMode,
    direction: string,
  ): TraversalGuard {
    if (mode.getPassthrough()) {
      return checkConveyance(actor, mode);
    }
    const mixinName = mode.getEnablementMixin();
    if (!mixinName) return { ok: true };
    return checkEnablementScope(actor, mode, direction, mixinName);
  }

  // ── passthrough chain ────────────────────────────────────────────

  /** See {@link LocomotionApi.findConveyanceHost}. */
  @CallSecurity(LocomotionApiCallers)
  public findConveyanceHost(
    actor: Stuff,
    mode: LocomotionMode,
  ): Stuff | null {
    if (!mode.getPassthrough()) {
      throw new Error(
        `LocomotionApi.findConveyanceHost: '${mode.getName()}' is not a ` +
          `passthrough mode (programmatic misuse)`,
      );
    }
    if (!MixinApi.isSlottable(actor)) return null;
    const mixinName = mode.getConveyanceMixin();
    if (!mixinName) return null;
    const occupied = actor.occupiedSlots();
    for (const [host] of occupied.entries()) {
      if (MixinApi.hasMixin(host, mixinName as MixinName)) return host;
    }
    return null;
  }

  /** See {@link LocomotionApi.emissionAt}. */
  @CallSecurity(LocomotionApiCallers)
  public emissionAt(mover: Stuff): EmissionData | null {
    if (!MixinApi.isMobile(mover)) return null;
    const chain: Stuff[] = [];
    let cursor: Stuff & Mobile = mover;
    let mode = cursor.getEngagedMode();
    let guard = MAX_PASSTHROUGH_DEPTH;
    while (mode && mode.getPassthrough() && guard-- > 0) {
      chain.push(cursor);
      const host = this.findConveyanceHost(cursor, mode);
      if (!host || !MixinApi.isMobile(host)) return null;
      cursor = host;
      mode = cursor.getEngagedMode() ?? this.resolveHostMode(cursor);
    }
    if (!mode) return null;
    // ⭐ Loose, clanking gear is noise (size and carrying D36): a sword on a
    // belt or a lantern in hand lifts the mode one band — what sneak's
    // detection edge and stealth's attention already read.
    const clanks = MixinApi.isCarrying(mover) ? mover.gearNoise() : 0;
    // …and a bare foot takes a band off again: a boot knocks, a sole does not.
    const geared = clanks === 1 ? LOUDER[mode.getNoiseLevel()] : mode.getNoiseLevel();
    const bare = chain.length === 0 && MixinApi.isFooting(mover) && mover.isBarefoot();
    return {
      modeName: mode.getName(),
      noiseLevel: bare ? QUIETER[geared] : geared,
      bodyProfile: mode.getBodyProfile(),
      groundContact: mode.getGroundContact(),
      resolvedHostChain: chain,
    };
  }

  // ── eligibility queries ──────────────────────────────────────────

  /** See {@link LocomotionApi.eligibleModes}. */
  @CallSecurity(LocomotionApiCallers)
  public eligibleModes(actor: Stuff): readonly LocomotionMode[] {
    return this.allModes().filter((mode) => this.canEngage(actor, mode));
  }

  // ── engaged-mode introspection (untyped-safe) ────────────────────

  // ── engagement lifecycle ─────────────────────────────────────────

  /** See {@link LocomotionApi.engageAround}. */
  @CallSecurity(LocomotionApiCallers)
  public async engageAround(
    actor: Stuff & Mobile,
    mode: LocomotionMode,
    exit: Exit,
    action: () => Promise<TraversalGuard>,
  ): Promise<TraversalGuard> {
    actor.setEngagedMode(mode);
    try {
      const result = await action();
      // A refused crossing moved nothing and costs nothing.
      if (!result.ok) return result;
      // ⭐ The traverse is an EXERTION — fires only after a *successful*
      // self-powered crossing. The act (`go`) calls this for every one — a
      // player's `go`, an NPC brain, a Journey leg — so a body tires
      // whatever initiated the step: a walk costs nothing, a run or a climb
      // costs its excess, a load raises the power. A carried rider (the
      // bare `traverse`, no act) and a passthrough rider (its mount acts
      // instead) never reach here, and neither does a `forceMove` — the
      // walked-vs-rode exclusion stays structural. The mixin owns the
      // dials; a logic singleton holds none.
      if (MixinApi.isExerting(actor)) {
        actor.exertTraverse(mode);
      }
      // ⭐ What the ground it came over does to its feet, and to what is on
      // them: the same crossings, for the same reason. A body whose crossing
      // took it out of the world (the wardrobe's door) stands on nothing.
      const place = MixinApi.isContainable(actor) ? actor.getContainer() : null;
      if (place && MixinApi.isFooting(actor) && MixinApi.isAdornable(place)) {
        const floor = place.getFloor();
        const across = place.isPlace() ? place.getLinearExtent() : null;
        if (floor) actor.tread(floor, across ?? NOMINAL_STEP_M, mode);
      }
      // Wound limp — a severity-gated endurance drain from a locomotor
      // laceration/avulsion, composed at the same universal self-powered
      // chokepoint (conveyance riders + raw/forceMove skip it structurally,
      // exactly as with the encumbrance drain). Cheap sync narrowed read;
      // a no-op for an unwounded / non-Vitals actor.
      if (MixinApi.isVitals(actor)) {
        actor.drainForLimp();
      }
      return result;
    } finally {
      if (this.isTransientEngagement(mode, exit)) {
        actor.setEngagedMode(null);
      }
    }
  }

  /** See {@link LocomotionApi.isTransientEngagement}. */
  @CallSecurity(LocomotionApiCallers)
  public isTransientEngagement(mode: LocomotionMode, exit: Exit): boolean {
    if (mode.getPassthrough()) return false;
    const mixinName = mode.getEnablementMixin();
    if (!mixinName) return true;
    const dest = exit.getDestination();
    if (MixinApi.hasMixin(dest, mixinName as MixinName)) return false;
    if (MixinApi.isContainer(dest)) {
      for (const item of dest.getContents()) {
        if (MixinApi.hasMixin(item, mixinName as MixinName)) return false;
      }
    }
    return true;
  }

  // ── default-mode resolution ──────────────────────────────────────

  /** See {@link LocomotionApi.waterBand}. */
  @CallSecurity(LocomotionApiCallers)
  public async waterBand(body: Stuff, discipline: 'swimming' | 'diving'): Promise<CompetenceBandName> {
    if (!MixinApi.isAdvancing(body)) return CompetenceBand.FLOOR;
    // ⭐ The body's own physics, read as the world: what leaves is the band
    // its float, stroke and tread run on, kept on the body itself.
    return AccessApi.asWorld('body', () => body.competenceBandFor(discipline));
  }

  /** See {@link LocomotionApi.defaultModeFor}. */
  @CallSecurity(LocomotionApiCallers)
  public defaultModeFor(actor: Stuff): string {
    // The care↔speed pace (Phase 5) rides this same setting: a player sets
    // `movement.defaultMode sneak`/`run` for a standing pace, exactly as
    // they'd default to any locomotion mode. No separate `movement.pace`
    // knob — it was redundant with this one.
    const explicit = MixinApi.isEnvironment(actor)
      ? actor.getOwnSetting<string>('movement.defaultMode')
      : undefined;
    if (explicit) return explicit;
    if (MixinApi.isOrganism(actor)) {
      const planDefault =
        actor.getSpecies()?.getBodyPlan()?.getDefaultLocomotionMode();
      if (planDefault) return planDefault;
    }
    return 'walk';
  }

  // ── movement lines (alpha-places W9) ─────────────────────────────

  /** See {@link LocomotionApi.announceDeparture}. */
  @CallSecurity(LocomotionApiCallers)
  public announceDeparture(move: Move): void {
    const party = partyOf(move, this);
    const scene = MessageApi.scene(party.subject).topic('act.move');
    if (MixinApi.isContainable(party.subject) && party.subject.getContainer() !== null) {
      scene.toPeers(lineFor('out', move, party, this));
    }
    // The mover's own line rides the departure when there was a room to
    // leave; with nowhere to leave, the arrival says it.
    if (move.cause.self !== undefined && move.from !== null && MixinApi.isSensor(move.mover)) {
      scene.toSelf(move.cause.self);
    }
    scene.send();
  }

  /** See {@link LocomotionApi.announceArrival}. */
  @CallSecurity(LocomotionApiCallers)
  public announceArrival(move: Move): void {
    const party = partyOf(move, this);
    const scene = MessageApi.scene(party.subject).topic('act.move');
    // ⭐ The pace it came at (organism-sleep D10): a light sleeper wakes to it.
    if (move.mode !== null) scene.meta({ pace: move.mode });
    if (move.to !== null && MixinApi.isContainable(party.subject) && party.subject.getContainer() !== null) {
      scene.toPeers(lineFor('in', move, party, this));
    }
    if (move.cause.self !== undefined && move.from === null && MixinApi.isSensor(move.mover)) {
      scene.toSelf(move.cause.self);
    }
    scene.send();
  }

  // ── the act ──────────────────────────────────────────────────────

  /** See {@link LocomotionApi.go}. */
  @CallSecurity(LocomotionApiCallers)
  public async go(
    actor: Stuff & Mobile & Containable,
    exit: Exit,
    mode?: string,
    words?: CrossingWords,
  ): Promise<TraversalGuard> {
    const modeName = mode ?? this.defaultModeFor(actor);
    await this.preloadActorAnatomy(actor);
    const engaged = await this.loadMode(modeName);
    // 1. the body × mode × way cascade.
    const guard = await this.canTraverseExit(actor, exit, engaged, exit.getDirection());
    if (!guard.ok) return guard;

    // 2. the mover's say — may act and refuse (the flee's parting shot).
    const before = actor.beforeTraverse(exit);
    if (!before.ok) {
      // A sync hook hands its refusal over unworded; its row words it here.
      const worded =
        before.reason === undefined && before.refusal
          ? await CommandApi.wordReason(before.refusal.reason, before.refusal.facts)
          : null;
      return { mode: modeName, ...before, ...(worded ? { reason: worded.line.toString() } : {}) };
    }

    // 3. passthrough — a rider's crossing is its mount's own act; the
    //    mount's ripple carries the rider through.
    if (engaged.getPassthrough()) {
      const host = this.findConveyanceHost(actor, engaged);
      if (!host || !MixinApi.isMobile(host) || !MixinApi.isContainable(host)) {
        return {
          ok: false,
          gate: 'noConveyance',
          mode: modeName,
          reason: engaged.refusalFor('noConveyance', exit.getDirection()) ?? `You're not ${modeName}ing anything.`,
        };
      }
      return this.go(host, exit, this.resolveHostMode(host).getName());
    }

    // ⭐ The host that enabled it hears of the crossing after the move and
    // its witnesses (cordage D11): a rope at the lip takes its wear here.
    const enabler = guard.host;
    // The work under way HERE, read before the crossing — after it the body
    // may stand in another scope (a sandbox circle), past a boundary.
    const working = MixinApi.isEngaged(actor)
      ? actor.getEngagements().filter((e) => (e as Partial<ExerciseActivity>).exercise instanceof Exercise)
      : [];
    // 4. engaged in the mode, exerted for it — around the crossing.
    const result = await this.engageAround(actor, engaged, exit, async () => {
      // 5. the place's say on a body leaving of its own accord (the water's
      //    *swim for it*) — read under the engaged mode, so here.
      const source = actor.getContainer();
      if (source !== null && MixinApi.isExitable(source)) {
        const out = source.canExit(actor, exit);
        if (!out.ok) return { ok: false, gate: 'veto', mode: modeName, reason: out.reason };
      }
      // ⭐ A meal is left at the table, where the people it was eaten with see
      // it left: said before the crossing, not in the next room.
      if (MixinApi.isEngaged(actor)) {
        SchedulerApi.cancelByPredicate(actor, (e) => e.interruptibleBy.has('preconditions-changed'), 'preconditions-changed');
      }
      // 6. the bare crossing.
      const crossed = await actor.traverse(exit, modeName, words);
      if (crossed.ok && enabler) await enabler.afterEnabledTraverse(actor, exit.getDirection(), exit);
      return crossed;
    });
    // ⭐ Work is done where it was begun (tropes D10): a worker who walks
    // off leaves it — its preconditions changed by their own act, so the
    // scheduler records it as walked away from. No work under way, nothing.
    if (result.ok) {
      for (const e of working) SchedulerApi.cancel(e, 'preconditions-changed');
    }
    return result;
  }
}

// ── module-private helpers (stateless; off-class so un-callable from
//    outside the module — see the class docstring) ─────────────────

/** Short name → full path; full path passes through. */
function toModePath(nameOrPath: string): string {
  if (nameOrPath.startsWith('/')) return nameOrPath;
  return `/platform/idea/LocomotionMode/${nameOrPath}`;
}

function checkEnablementScope(
  actor: Stuff & Containable,
  mode: LocomotionMode,
  direction: string,
  mixinName: string,
): TraversalGuard {
  const host = findEnablementHost(actor, mixinName, direction);
  if (!host) {
    return {
      ok: false,
      gate: 'enablement',
      mode: mode.getName(),
      reason: `There's no way to ${mode.getName()} ${direction}.`,
      context: { missing: mixinName },
    };
  }
  return engageHost(actor, mode, host, direction);
}

/** Whether `actor` may engage `mode` on the enablement `host` it found. */
function engageHost(
  actor: Stuff & Containable,
  mode: LocomotionMode,
  host: Stuff & Enablement,
  direction: string,
): TraversalGuard {
  if (!host.canBeEngagedBy(actor)) {
    return {
      ok: false,
      gate: 'capability',
      mode: mode.getName(),
      reason: `That's too hard for you.`,
      context: { difficulty: host.getDifficulty() },
    };
  }
  // Load-aware veto — an overloaded body can't engage climb/swim/fly
  // (the modes with an `enablementMixin`, the only ones this scope
  // runs for; walk has no enablement mixin so it is never gated). This
  // is *alongside* the capability check (placed after it so a too-hard
  // host still reports the difficulty reason first if both fail), and
  // lives at this LocomotionApi layer rather than `Mobile.traverse` —
  // a raw/dev traverse skips the veto entirely (the agnostic-substrate
  // guarantee). Open seam: relocate to `ExitableMixin`/boundary if
  // desired — the predicate moves unchanged.
  // ⭐ In the water the load is what the water does not hold up (the
  // underwater review): a diver's air bags lift, a weight belt still
  // pulls — the dry mass would refuse a swim the water makes easy.
  const inWater = mode.getMedium() === 'water' ? waterDensityKgM3() : undefined;
  // ⭐ …and in the water weight refuses only the way UP (found by the
  // underwater browser walk, twice: a diver in a belt with a stone was told
  // "carrying too much to swim" going down, and a diver in the hard-hat
  // suit could not get into the water at all). Weight sinks you; what it
  // takes from you is rising — the column's own gate and this one.
  if (inWater !== undefined && direction !== 'up') return { ok: true, host };
  const loadRatio = MixinApi.isLoadBearing(actor) ? actor.getLoadRatio(inWater) : 0;
  if (loadRatio >= LOAD_BEARING_DEFAULTS.HEAVY_LOAD_THRESHOLD) {
    return {
      ok: false,
      gate: 'encumbrance',
      mode: mode.getName(),
      reason: `You're carrying too much to ${mode.getName()}.`,
      context: { loadRatio },
    };
  }
  return { ok: true, host };
}

/**
 * Generic scope walk: find any host in the actor's container (or any
 * Containable inside that container) that composes `mixinName` and
 * accepts `direction`. No mode name appears — dispatch is by mixin
 * registry constant, per the substrate-uniform shape.
 */
function findEnablementHost(
  actor: Stuff & Containable,
  mixinName: string,
  direction: string,
): (Stuff & Enablement) | null {
  const container = actor.getContainer();
  if (!container) return null;
  const candidates: Stuff[] = [container];
  if (MixinApi.isContainer(container)) {
    for (const item of container.getContents()) candidates.push(item);
  }
  for (const c of candidates) {
    const enablement = asEnablement(c, mixinName);
    if (enablement && enablement.canEngageAxis(direction)) {
      return enablement;
    }
  }
  return null;
}

/**
 * Runtime-checked narrow from `Stuff` to `Stuff & Enablement`.
 * The runtime check is `MixinApi.hasMixin(c, mixinName)`; the cast
 * is safe by construction because the only mixin names passed here
 * come from `LocomotionMode.getEnablementMixin()` — a field whose
 * values are guaranteed (by spec) to name mixins that implement the
 * `Enablement` interface (Climbable / Swimmable / Flyable today;
 * future enablement mixins must as well).
 *
 * Cast on `mixinName`: the stored value is plain `string`, but
 * `MixinName` is a union of registry-branded literals. Casting to
 * the union is the conventional way to bridge that gap; the runtime
 * check still rejects strings that don't name a real mixin.
 */
function asEnablement(
  c: Stuff,
  mixinName: string,
): (Stuff & Enablement) | null {
  if (!MixinApi.hasMixin(c, mixinName as MixinName)) return null;
  return c as Stuff & Enablement;
}

// Passthrough conveyance check (ride / drive).
function checkConveyance(actor: Stuff, mode: LocomotionMode): TraversalGuard {
  const conveyance = mode.getConveyanceMixin();
  if (!conveyance) return { ok: true };
  if (!MixinApi.isSlottable(actor)) {
    return {
      ok: false,
      gate: 'noConveyance',
      mode: mode.getName(),
      reason: `You're not ${mode.getName()}ing anything.`,
    };
  }
  const occupied = actor.occupiedSlots();
  for (const [host] of occupied.entries()) {
    if (MixinApi.hasMixin(host, conveyance as MixinName)) return { ok: true };
  }
  return {
    ok: false,
    gate: 'noConveyance',
    mode: mode.getName(),
    reason: `You're not ${mode.getName()}ing anything.`,
  };
}

/** The water's density, kg/m³ (fresh, when the biome cannot say). */
function waterDensityKgM3(): number {
  try {
    return BiomeApi.densityOf('water').rawValue() || 1000;
  } catch {
    return 1000;
  }
}


/* ── movement lines (alpha-places W9) ─────────────────────────────── */

/**
 * Who a move's line names, and what it carries along: a mount's rider is
 * the subject (*Wren rides north on a gray mule*), and everything that
 * moves WITH the body is one clause — what it rides, pushes or pulls,
 * carries as a body, and leads. One line for the whole party.
 */
interface Party {
  subject: Stuff;
  /** The mode whose verb the line says (a rider's `ride`), or `null` for the move's. */
  verbMode: string | null;
  /** The clause, its own leading punctuation included (`, leading a pack mule`), or `''`. */
  with: Mml | string;
}

function partyOf(move: Move, logic: LocomotionLogic): Party {
  const mover = move.mover;
  if (move.kind !== 'way') {
    // ⭐ A jump carries only what stays coupled through it: a cart that
    // rode the plate with its hauler (the TPA's `hauling: carry`). One
    // severed by the jump is already uncoupled and says its own line.
    const cart = MixinApi.isHauling(mover) ? mover.getHauledCart() : null;
    return { subject: mover, verbMode: null, with: cart === null ? '' : Mml.compose`, with ${Mml.thing(cart)}` };
  }
  let subject: Stuff = mover;
  let verbMode: string | null = null;
  const clauses: Mml[] = [];
  // Riders: a Mobile body in one of the mover's slots and not inside it
  // (worn and wielded gear is inside its wearer).
  const riders: Stuff[] = [];
  if (MixinApi.isSlotted(mover)) {
    const seen = new Set<Stuff>();
    for (const [, occupants] of mover.getAllOccupants().entries()) {
      for (const occupant of occupants) {
        if (seen.has(occupant)) continue;
        seen.add(occupant);
        if (!MixinApi.isMobile(occupant) || !MixinApi.isContainable(occupant)) continue;
        if ((occupant.getContainer() as Stuff | null) === (mover as Stuff)) continue;
        riders.push(occupant);
      }
    }
  }
  const first = riders[0];
  if (first !== undefined) {
    subject = first;
    const engaged = MixinApi.isMobile(first) ? first.getEngagedMode() : null;
    verbMode = engaged !== null && engaged.getPassthrough() ? engaged.getName() : 'ride';
    const others = riders.slice(1).map((r) => Mml.actor(r));
    clauses.push(
      others.length === 0
        ? Mml.compose` ${MixinApi.isMountable(mover) ? 'on' : 'in'} ${Mml.actor(mover)}`
        : Mml.compose` ${MixinApi.isMountable(mover) ? 'on' : 'in'} ${Mml.actor(mover)} with ${joinMml(others)}`,
    );
  }
  // The cart: a body's own hands push it; a beast under a rider pulls it.
  if (MixinApi.isHauling(mover)) {
    const cart = mover.getHauledCart();
    if (cart !== null) {
      clauses.push(Mml.compose`, ${subject === mover ? 'pushing' : 'pulling'} ${Mml.thing(cart)}`);
    }
  }
  // What the subject's hands hold: on hands and knees it all goes ahead of
  // them; upright, only a body is said (*carrying Sasha*).
  if (MixinApi.isCarrying(subject)) {
    const held = subject.heldThings();
    const prone = move.mode !== null && logic.modeOf(move.mode)?.getBodyProfile() === 'prone';
    if (prone && held.length > 0) {
      clauses.push(Mml.compose`, pushing ${joinMml(held.map((t) => Mml.thing(t)))} ahead`);
    } else {
      const bodies = held.filter((t) => MixinApi.isOrganism(t));
      if (bodies.length > 0) clauses.push(Mml.compose`, carrying ${joinMml(bodies.map(nameOf))}`);
    }
  }
  // The led: the subject's leads, and a beast's own when it is not the subject
  // — only those standing where the subject stands (an animal that failed to
  // follow stays behind, and the arrival line does not name it).
  const led = new Set<Stuff>();
  const where = MixinApi.isContainable(subject) ? subject.getContainer() : null;
  for (const body of [subject, mover]) {
    if (!MixinApi.isCarrying(body)) continue;
    for (const a of body.ledAnimals()) {
      if (MixinApi.isContainable(a) && a.getContainer() === where) led.add(a);
    }
  }
  if (led.size > 0) clauses.push(Mml.compose`, leading ${joinMml([...led].map(nameOf))}`);
  return { subject, verbMode, with: clauses.length === 0 ? '' : joinPlain(clauses) };
}

/** A body by its viewer-bound name; a thing by its own. */
function nameOf(stuff: Stuff): Mml {
  return stuff.isAgent() ? Mml.actor(stuff) : Mml.thing(stuff);
}

/** `a`, `a and b`, `a, b, and c` — over viewer-bound fragments. */
function joinMml(items: readonly Mml[]): Mml {
  if (items.length <= 1) return items[0] ?? Mml.text('');
  if (items.length === 2) return Mml.compose`${items[0]} and ${items[1]}`;
  const head = items.slice(0, -1).reduce((acc, item) => Mml.compose`${acc}, ${item}`);
  return Mml.compose`${head}, and ${items[items.length - 1]}`;
}

/** Fragments one after another, each bringing its own punctuation. */
function joinPlain(items: readonly Mml[]): Mml {
  return items.reduce((acc, item) => Mml.compose`${acc}${item}`);
}

/**
 * The line one side of a move reads. The CAUSE, then the WAY, then the
 * PLACE (a way move only), else the derived default; the verb is the
 * mover's KIND's word for the mode, else the mode's own.
 */
function lineFor(side: 'out' | 'in', move: Move, party: Party, logic: LocomotionLogic): Mml {
  const way = move.way;
  const template =
    move.cause[side] ??
    (way !== null ? (side === 'out' ? way.getMessageOut() : way.getMessageIn()) : null) ??
    (way !== null ? placeWords(side, move) : null) ??
    DEFAULT_LINES[move.kind][side];
  const direction = way?.getDirection() ?? '';
  const wayBack = way !== null ? (way.getInverse()?.getDirection() ?? NavigationApi.invertDirection(direction)) : undefined;
  return ProseApi.format(template, {
    mover: Mml.actor(party.subject),
    verb: verbFor(party, move, logic),
    direction: direction === '' ? '' : Mml.direction(direction),
    way: way === null ? '' : side === 'out' ? towardPhrase(direction) : fromPhrase(wayBack),
    with: party.with,
    by: move.by === null ? '' : Mml.actor(move.by),
  });
}

/** The room's own words for a body leaving or arriving by a way. */
function placeWords(side: 'out' | 'in', move: Move): string | null {
  const place = side === 'out' ? move.from : move.to;
  if (place === null || !MixinApi.isExitable(place)) return null;
  return side === 'out' ? place.getMessageOut() : place.getMessageIn();
}

/**
 * The derived default, by how the body got there. ⭐ An errand is never
 * *vanishes*: the world skipped a walk, it did not do magic.
 */
const DEFAULT_LINES: Record<Move['kind'], Record<'out' | 'in', string>> = {
  way: {
    out: '{{ mover }} {{ verb }} {{ way }}{{ with }}.',
    in: '{{ mover }} {{ verb }} in{% if way != "" %} {{ way }}{% endif %}{{ with }}.',
  },
  jump: { out: '{{ mover }} is gone{{ with }}.', in: '{{ mover }} is suddenly here{{ with }}.' },
  errand: { out: '{{ mover }} leaves.', in: '{{ mover }} arrives.' },
};

/**
 * The verb: the subject's kind's own word for the mode (a snake slithers),
 * else the mode's. A mode no row has stood up reads *goes* — the plain verb
 * of moving, never a guessed inflection.
 */
function verbFor(party: Party, move: Move, logic: LocomotionLogic): string {
  const name =
    party.verbMode ??
    move.mode ??
    (move.kind === 'way' ? logic.defaultModeFor(party.subject) : null);
  if (name === null) return 'goes';
  const mode = logic.modeOf(name);
  if (mode === null) return 'goes';
  const species = MixinApi.isOrganism(party.subject) ? party.subject.getSpecies() : null;
  if (!MixinApi.hasGait(species)) return mode.getVerb();
  return species.movementVerbFor(mode.getName()) ?? mode.getVerb();
}

/**
 * Ways named by an adverb, not a place: *walks downstream*, never "to the
 * downstream" (the river's browser walk).
 */
const ADVERB_WAYS: ReadonlySet<string> = new Set(['upstream', 'downstream', 'across', 'ashore', 'aboard', 'overboard']);

/**
 * ⭐ The way a body leaves, as a phrase: a compass point, `up`, `down`,
 * `in`, `out` and an adverb way bare (*walks north*, *climbs up*); any
 * other way by name (*walks to the gate*).
 */
function towardPhrase(direction: string): Mml {
  if (
    (NavigationApi.cardinalDirections() as readonly string[]).includes(direction) ||
    direction === 'in' ||
    direction === 'out' ||
    ADVERB_WAYS.has(direction)
  ) {
    return Mml.direction(direction);
  }
  return Mml.compose`to the ${Mml.direction(direction)}`;
}

/**
 * Where an arrival came from, given the way BACK: back up means it came
 * *from above*, not "from the up". A way back in or out, or none, says
 * nothing (*walks in*).
 */
function fromPhrase(wayBack: string | undefined): Mml | string {
  switch (wayBack) {
    case undefined:
    case 'in':
    case 'out':
      return '';
    case 'up':
      return Mml.compose`from above`;
    case 'down':
      return Mml.compose`from below`;
    default:
      return ADVERB_WAYS.has(wayBack)
        ? Mml.compose`from ${Mml.direction(wayBack)}`
        : Mml.compose`from the ${Mml.direction(wayBack)}`;
  }
}
