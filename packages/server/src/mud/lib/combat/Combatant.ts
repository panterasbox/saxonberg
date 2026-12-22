/**
 * CombatantMixin — the capability "I can fight" (composed on `Character`).
 *
 * Carries **no** transient fight state — poise, tempo, and flags all live
 * on the {@link CombatSession}, never on the `Creature` (they evaporate at
 * session end). What lives here is durable and small:
 *
 *   - the combat verb affordances (`attack` / `status` / `yield` plus the
 *     demonstrative gambits `strike` / `disarm` / `subdue` / `shove`),
 *     contributed statically and gated at **attempt-time** by
 *     `CombatApi.eligibilityFor` (the terminal-only build needs only the
 *     attempt-time reject; the client-card "menu greys itself" defers with
 *     the card);
 *   - the **innate attack** hook: a species-declared natural weapon
 *     (`naturalAttackChannel`, e.g. a wolf's `point` bite). Humanoids
 *     leave it empty — fisticuffs / grapple depth is deferred in
 *     materials-response-slate — so a disarmed or impaired-limb humanoid
 *     genuinely *loses* `strike`, while a natural-weapon beast keeps it;
 *   - a `look` extension: a banded, perception-safe combat-state line
 *     appended to the host's long description while a fight is live.
 *
 * See docs/subsystems/combat.md.
 */

import type { ReadyRefusal } from '../slot/Carrying';
import type { MixinConstructor, FieldMeta } from "../mixin";
import type { ActOutcome, ActRefusal } from "../craft/ActPlan";
import type { CommandContributions } from "../../api/command";
import type { MarkupAugmenter } from "../../api/mml";
import type { Stuff } from "../stuff/Stuff";
import type Exit from "../boundary/Exit";
import type { TraversalGuard } from "../boundary/Exit";
import type { Channel } from "../material/Channel";
import type { CombatHookContext } from "./CombatHookContext";
import { CHANNELS } from "../material/Channel";
import { CombatApi } from "../../api/combat";
import {
  SettingTypes,
  type SettingsSchemaEntry,
} from "../shell/Environment";
import { LETHALITIES, STOP_CONDITIONS } from "./CombatTerms";
import { StuffApi } from "../../api/stuff";
import { BulkableApi } from "../../api/bulk";
import { ConditionApi } from "../../api/condition";
import { ThrownLanding, type ThrownOutcome } from "../material/ThrownLanding";
import { MixinApi } from "../../api/mixin";
import { CompetenceBand } from "../advancement/CompetenceBand";
import type { MoraleBand } from "./Morale";
import type { Outcome, Subcheck } from "../advancement/ActSignature";
import type {
  InitiateResult,
  CombatAssessResult,
  FormationStanding,
  RangeStanding,
  GambitEligibility,
} from "../../api/combat";
import type { TermsProposal } from "./CombatTerms";
import type { RangeState } from "./CombatGraph";
import type { CombatInfluence, InfluenceResult } from "./CombatInfluence";
// eslint-disable-next-line no-restricted-imports -- the G1 combatant face: a combatant's fight verbs forward into the combat logic singleton exactly as the api/combat facade does (the Combustible/Energized precedent)
import { CombatLogic } from "../../platform/idea/api/CombatLogic";

/**
 * Where a thrown thing lands on a body, first match wins. Torso first because
 * it is the biggest target and the one a thrower actually aims at; head and
 * limbs are the fallbacks for anatomies that lack one. A body with none of these
 * takes no wound — the graceful no-op, not an error.
 */
const IMPACT_SITES = ["body.torso", "body.head", "body.arm.right"] as const;

/**
 * ⭐ Why defending did not happen (controller-liquidity W7c) — the `defend`
 * verb words each. `cannot-cover` / `cannot-interpose` carry the engine's
 * own reason token (`why`) for the note.
 */
export type DefendRefusal =
  | ActRefusal<"not-in-combat">
  | ActRefusal<"cannot-cover", { why: string }>
  | ActRefusal<"ally-not-fighting">
  | ActRefusal<"ally-not-pressed">
  | ActRefusal<"busy-elsewhere">
  | ActRefusal<"cannot-interpose", { why: string }>;

/** What defending came to: covered up, a coup stayed, or interposed for `target`. */
export type DefendOutcome =
  | ActOutcome<{ kind: "cover" }>
  | ActOutcome<{ kind: "stayed"; target: Stuff }>
  | ActOutcome<{ kind: "interposed"; target: Stuff }>
  | DefendRefusal;

/** Public method surface for CombatantMixin. */
/**
 * Where a hand act in a fight sends its thing (size and carrying D-W10-5):
 * a holder it goes into, `'unfasten'` (opening or shutting a holder or a
 * buttoned chamber), or `'take-off'` (a worn pack coming off). Absent: the
 * thing comes to hand.
 */
export type HandActDestination = Stuff | 'unfasten' | 'take-off';

export interface Combatant {
  /** The act's (`LocomotionApi.go`) mover witness: walking out of a fight is fleeing it. */
  beforeTraverse(via: Exit): TraversalGuard;
  /**
   * ⭐ Deliver `item` at `target` (controllers-are-io D10): the arrival (the
   * delivery profile, one injury through `inflict`). A thing has mass and it
   * arrives; that is true of a rock, a chair and a flask alike. What then
   * becomes of the thing is its own (`ThrownLanding`).
   */
  deliverThrown(item: Stuff, target: Stuff): Promise<ThrownOutcome>;
  // The combatant face (G1) — forwards into CombatLogic.
  initiateCombat(
    target: Stuff,
    overrides?: { lethal?: boolean; to?: string },
    negotiate?: (
      target: Stuff,
      mine: TermsProposal,
    ) => Promise<boolean | null | "cancelled">,
  ): Promise<InitiateResult>;
  queueGambit(gambitKey: string): GambitEligibility;
  gambitEligibility(gambitKey: string): GambitEligibility;
  yieldFight(): boolean;
  intervene(target: Stuff): boolean;
  defendAlly(ally: Stuff): { ok: boolean; reason?: string };
  /**
   * ⭐ `defend [<target>]` — one act (controller-liquidity W7c): the
   * fighter decides what defending comes to. With nobody named it covers up
   * (the self-defensive gambit); named, a killing stroke poised over (or
   * by) them is stayed, else the fighter interposes for them.
   */
  defend(target: Stuff | null): DefendOutcome;
  disengage(): { ok: boolean; message?: string };
  bumRush(direction: string): Promise<{ ok: boolean; reason?: string }>;
  offerBreak(): { ok: boolean; reason?: string; broke: boolean };
  /**
   * Begin a guarded switch to `target` — guard down, no instrument, for
   * `opts.seconds` (default the `combat.switch.seconds` dial). ⭐ Any item,
   * not only a weapon (size and carrying D16): `Carrying.ready` passes the
   * two halves its holders cost, and a thing that is not a weapon never
   * becomes the instrument when it comes to hand.
   */
  beginWeaponSwitch(target: Stuff): { ok: boolean; reason?: string };
  /**
   * ⭐ Begin a hand act as the switch's guarded beat (size and carrying
   * D-W10-5): guard down, no instrument, for `seconds`; `land` runs at the
   * beat's end. Refused `already-switching` while a beat is live, and
   * `not-in-combat` outside a session (a caller asks only inside one).
   */
  beginHandAct(seconds: number, land: (abandoned?: boolean) => void): { ok: boolean; reason?: string };
  /** ⭐ What a hand act with `item` costs in a fight, in seconds, by its holder (`to`: see {@link HandActDestination}). */
  handActSeconds(item: Stuff, to?: HandActDestination): number;
  /** `words`: why not, in the carrier's own words, when a carry rule refused it. */
  drawSidearm(): { ok: boolean; reason?: string; refusal?: ReadyRefusal };
  resolveThrown(
    target: Stuff,
    contents: Parameters<CombatLogic["resolveThrown"]>[2],
    splash: readonly Stuff[],
  ): ReturnType<CombatLogic["resolveThrown"]>;
  /**
   * Resolve a SHOT's arrival — the launcher's twin of
   * {@link resolveThrown}. Separate because a throw derives its speed
   * from a dial (an arm is an arm) while a shot reads the launcher's
   * muzzle speed and the projectile's mass and calibre.
   */
  resolveShot(
    target: Stuff,
    shot: Parameters<CombatLogic["resolveShot"]>[2],
  ): ReturnType<CombatLogic["resolveShot"]>;
  orderCoup(): { ok: boolean; reason?: string };
  influenceCombat(instruction: CombatInfluence): InfluenceResult;
  assessCombat(target: Stuff): CombatAssessResult;
  perceiveCombat(): CombatAssessResult;
  rangeStanding(): RangeStanding | null;
  formationStanding(): FormationStanding;
  bandTo(other: Stuff): RangeState | null;
  mayDeliverTo(
    primary: Stuff,
    splash: readonly Stuff[],
  ): { ok: true } | { ok: false; refusedBy: Stuff };
  splashSet(): Stuff[];
  visibleArmsFor(viewer: Stuff, attention?: number): Stuff[];

  /** The legacy single-attack innate channel, or null (no natural
   * weapon — disarm/impair removes `strike`). The engine prefers the
   * species-level `Species.naturalAttacks[]` vocabulary when that list
   * is non-empty; this is its byte-preserving one-entry fallback. */
  getNaturalAttackChannel(): Channel | null;
  /** The authored standing lethality posture (`''` = none authored). The
   * consent handshake reads this so an NPC can declare it fights to the
   * death — NPCs aren't `Environment`s and so can't carry the player-side
   * `combat.lethality` *setting*. */
  getStandingLethality(): string;
  /** The authored standing stop-condition posture (`''` = none). */
  getStandingStopCondition(): string;
  /** This fighter's live morale band, or null out of combat. */
  moraleBand(): MoraleBand | null;
  /**
   * ⭐ What leaving the fight would cost — how many foes take a parting
   * shot, and the refusal when you cannot break away; `null` out of combat.
   * A fact about YOU, the same whichever way you leave by.
   */
  leavingTheFight(): { foes: number; breakaway: string | null } | null;
  /**
   * The live combat-state line as `viewer` reads it, or null out of
   * combat: poise through the fog of the VIEWER's sharpness — a
   * participant's own, a bystander's at the untrained floor
   * (client-surface D3). Flags and `down` are visible acts and pass as is.
   */
  combatStateLineFor(viewer: Stuff): string | null;

  // The participant hook terminals (the combat hook grammar — every
  // combatant, player or NPC, hears the same lifecycle moments). The
  // interface members carry the projected `@hook` contracts (an
  // interface reflects into the author surface; a mixin factory's
  // returned class does not) — the mixin's method TSDoc below is the
  // in-editor twin. Every body: synchronous, deterministic, cheap;
  // consequences through the ctx queue; shadowable by design.

  /**
   * This combatant entered a combat session — at open (initiator then
   * defender, before the venue's `onCombatOpened`) or at join (the
   * joiner). Determinism contract: synchronous, deterministic, cheap.
   * Shadowable by design.
   *
   * @hook Invoked by the combat engine at `openSessionImpl`'s and
   * `joinImpl`'s success tails. Compose via
   * `super.onSessionEntered(ctx)`.
   */
  onSessionEntered(ctx: CombatHookContext): void;
  /**
   * This combatant's composure for the fight — `g(composure)` in
   * `Sharpness`, read once at the fight's start and memoized with the rest.
   * `1` unless something composed outside says otherwise (a mind: mind D15).
   *
   * @hook Invoked by the combat engine when it resolves a combatant's
   * sharpness. Override to compute; compose via `super.fightComposure()`
   * multiplicatively. Terminal returns 1.
   */
  fightComposure(): number;
  /**
   * One of this combatant's exchanges fully resolved (`ctx.outcome`
   * set; once per exchange, actor-first then target, riposte included
   * in its parent's dispatch). Determinism contract: synchronous,
   * deterministic, cheap. Shadowable by design.
   *
   * @hook Invoked by the combat engine (`witnessExchange`) at the tail
   * of every outcome case in `resolveExchange`. Compose via
   * `super.onExchangeResolved(ctx)`.
   */
  onExchangeResolved(ctx: CombatHookContext): void;
  /**
   * This combatant's poise band changed over a beat — the per-beat
   * **net** transition, fired in roster order. Determinism contract:
   * synchronous, deterministic, cheap. Shadowable by design.
   *
   * @hook Invoked by the combat engine at the tail of `advanceImpl`,
   * after the poise tick loop. Compose via
   * `super.onPoiseBandChanged(ctx)`.
   */
  onPoiseBandChanged(ctx: CombatHookContext): void;
  /**
   * This combatant went down — the poise-contest loss OR the attrition
   * stamp. Determinism contract: synchronous, deterministic, cheap.
   * Shadowable by design.
   *
   * @hook Invoked by the combat engine at both `down = true` sites
   * (`handleDown`; `checkVitalsResolution`'s unconscious path), after
   * the stamp. Compose via `super.onDowned(ctx)`.
   */
  onDowned(ctx: CombatHookContext): void;
  /**
   * This combatant is the named victim of a resolving fight
   * (`ctx.resolution` says how). States still live. Determinism
   * contract: synchronous, deterministic, cheap. Shadowable by design.
   *
   * @hook Invoked by the combat engine in `endWith`, after
   * `narrateResolution` and before `session.resolve`. Compose via
   * `super.onDefeated(ctx)`.
   */
  onDefeated(ctx: CombatHookContext): void;
  /**
   * The victor-side twin: this combatant is the named killer/winner
   * (contest, or `lastStruckBy` for an attrition death; a draw fires
   * nothing). Determinism contract: synchronous, deterministic, cheap.
   * Shadowable by design.
   *
   * @hook Invoked by the combat engine in `endWith`, immediately after
   * the victim's `onDefeated`, before `session.resolve`. Compose via
   * `super.onDefeatedFoe(ctx)`.
   */
  onDefeatedFoe(ctx: CombatHookContext): void;
  /**
   * A coup this combatant is party to (executioner or victim) has
   * begun — the telegraph moment. The session's states have dissolved:
   * `ctx.actorState`/`targetState` are null here. Determinism
   * contract: synchronous, deterministic, cheap. Shadowable by design.
   *
   * @hook Invoked by the combat engine in `startCoup`, only after a
   * successful scheduler start — executioner first, then victim.
   * Compose via `super.onCoupBegun(ctx)`.
   */
  onCoupBegun(ctx: CombatHookContext): void;
}

export function CombatantMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class CombatantMixin extends Base implements Combatant {
    static _mixinName = "CombatantMixin";
    static fieldMeta: FieldMeta = {
      naturalAttackChannel: { persistent: true, authorable: true },
      standingLethality: { persistent: true, authorable: true },
      standingStopCondition: { persistent: true, authorable: true },
    };

    /**
     * The **legacy single-attack fallback** — the innate attack channel:
     * `edge` (claws), `point` (bite/horn), `blunt` (hooves/fists). Empty
     * = no natural weapon. The richer authoring surface is the
     * species-level `Species.naturalAttacks[]` vocabulary (multi-attack
     * beat-keyed rotation + profile hints); when THAT list is empty the
     * engine synthesizes this channel as a one-entry `{key: 'natural'}`
     * list, byte-preserving pre-vocabulary behavior. Kept as the simple
     * one-channel surface (field and behavior unchanged).
     */
    public naturalAttackChannel: string = "";

    /**
     * The authored **standing combat posture** — the terms this
     * combatant brings to a fight, read by the consent handshake. The
     * player-side surface is the `combat.lethality` / `combat.stopCondition`
     * *settings* (below), but those only resolve for `Environment` hosts;
     * an NPC isn't an Environment, so a duelist authors its posture here
     * instead (`'lethal'` / `'death'`). Empty = no authored posture (the
     * frictionless non-lethal default).
     */
    public standingLethality: string = "";
    public standingStopCondition: string = "";

    getStandingLethality(): string {
      return this.standingLethality;
    }
    getStandingStopCondition(): string {
      return this.standingStopCondition;
    }

    getNaturalAttackChannel(): Channel | null {
      const c = this.naturalAttackChannel;
      return c && (CHANNELS as readonly string[]).includes(c)
        ? (c as Channel)
        : null;
    }

    /* ── the participant hook terminals (the combat hook grammar) ──
     *
     * Every hook body is bound by the determinism contract: synchronous,
     * deterministic, cheap — no `await`, no wall-clock, no randomness,
     * bounded work per beat. Consequences on others go through the
     * {@link CombatHookContext} queue (never a gated Api from the hook
     * frame); self-state mutation is sanctioned. All hooks are
     * **shadowable by design** — a temporary effect attaches a shadow
     * over the method; detach ends the effect. Never `@Final` /
     * `@Unshadowable` here.
     */

    /**
     * This combatant entered a combat session — at open (initiator then
     * defender, before the venue's `onCombatOpened`) or at join (the
     * joiner). `ctx.target` pairs the entrant with the foe its
     * participation began against.
     *
     * Determinism contract: synchronous, deterministic, cheap.
     *
     * @hook Invoked by the combat engine at `openSessionImpl`'s success
     * tail and `joinImpl`'s success tail. Override to react (a fear aura
     * afflicts through the ctx); compose via
     * `super.onSessionEntered(ctx)`. No-op terminal. Shadowable by
     * design.
     */
    onSessionEntered(_ctx: CombatHookContext): void {
      // no-op terminal — overriders compose via super
    }

    /**
     * `g(composure)` for this fight — `1`, the terminal (see the interface).
     *
     * @hook Override to compute; compose via `super.fightComposure()`.
     */
    fightComposure(): number {
      return 1;
    }

    /**
     * One of this combatant's exchanges fully resolved (`ctx.outcome`
     * set; riposte included in its parent exchange's dispatch — the
     * witness fires once per exchange, actor-first then target).
     *
     * Determinism contract: synchronous, deterministic, cheap.
     *
     * @hook Invoked by the combat engine (`witnessExchange`) at the tail
     * of every outcome case in `resolveExchange`. Override to react;
     * compose via `super.onExchangeResolved(ctx)`. No-op terminal.
     * Shadowable by design.
     */
    onExchangeResolved(_ctx: CombatHookContext): void {
      // no-op terminal — overriders compose via super
    }

    /**
     * This combatant's poise band changed over a beat — the **per-beat
     * net transition** (beat-top snapshot vs post-tick band; one
     * comparison per combatant per beat, fired in roster order, never
     * the reach sort).
     *
     * Determinism contract: synchronous, deterministic, cheap.
     *
     * @hook Invoked by the combat engine at the tail of `advanceImpl`,
     * after the poise tick loop. Override to react; compose via
     * `super.onPoiseBandChanged(ctx)`. No-op terminal. Shadowable by
     * design.
     */
    onPoiseBandChanged(_ctx: CombatHookContext): void {
      // no-op terminal — overriders compose via super
    }

    /**
     * This combatant went down — the poise-contest loss OR the attrition
     * (bled-to-unconscious) stamp, right after `down = true`.
     *
     * Determinism contract: synchronous, deterministic, cheap.
     *
     * @hook Invoked by the combat engine at both `down = true` sites
     * (`handleDown` before the terms branch; the `checkVitalsResolution`
     * unconscious path). Override to react; compose via
     * `super.onDowned(ctx)`. No-op terminal. Shadowable by design.
     */
    onDowned(_ctx: CombatHookContext): void {
      // no-op terminal — overriders compose via super
    }

    /**
     * This combatant is the named victim of a resolving fight
     * (`ctx.resolution` carries how it ended). Fires while the session's
     * states are still live — before `session.resolve` dissolves them.
     *
     * Determinism contract: synchronous, deterministic, cheap.
     *
     * @hook Invoked by the combat engine in `endWith`, after
     * `narrateResolution` and before `session.resolve`. Override to
     * react; **compose via `super.onDefeated(ctx)` or the loser's
     * transcript is never written.** Shadowable by design.
     */
    onDefeated(ctx: CombatHookContext): void {
      creditFightOutcome(this as unknown as Stuff, ctx, false);
    }

    /**
     * The victor-side twin: this combatant is the named killer/winner of
     * a resolving fight (named by the contest or, for an attrition
     * death, by the `lastStruckBy` killing edge — a draw names none and
     * fires nothing). On-kill dynamics (heal-on-fell,
     * chronicle-adjacent gear) live here.
     *
     * Determinism contract: synchronous, deterministic, cheap.
     *
     * @hook Invoked by the combat engine in `endWith`, immediately after
     * the victim's `onDefeated` and before `session.resolve` (states
     * still live). Override to react; **compose via
     * `super.onDefeatedFoe(ctx)` or the winner's transcript is never
     * written.** Shadowable by design.
     */
    onDefeatedFoe(ctx: CombatHookContext): void {
      creditFightOutcome(this as unknown as Stuff, ctx, true);
    }

    /**
     * A coup this combatant is party to (executioner or victim) has
     * begun — the telegraph moment, after the coup activity started.
     * The resolved session's states have already dissolved:
     * `ctx.actorState`/`ctx.targetState` are null here.
     *
     * Determinism contract: synchronous, deterministic, cheap.
     *
     * @hook Invoked by the combat engine in `startCoup`, only after a
     * successful scheduler start, alongside `narrateCoupTelegraph` —
     * executioner first, then victim. Override to react; compose via
     * `super.onCoupBegun(ctx)`. No-op terminal. Shadowable by design.
     */
    onCoupBegun(_ctx: CombatHookContext): void {
      // no-op terminal — overriders compose via super
    }

    /**
     * Combat affordances — two verbs: `attack <target>` opens a fight,
     * and `fight` handles everything inside one (the read, the gambits,
     * yield) via subcommands. The gambit subcommands reject at
     * attempt-time when not in combat or when the instrument/limb is
     * unavailable (`CombatApi.eligibilityFor`).
     */
    static commandContributions: CommandContributions = {
      self: [
        "platform/cmd/combat/attack.yaml",
        "platform/cmd/combat/fight.yaml",
        "platform/cmd/combat/intervene.yaml",
        "platform/cmd/combat/defend.yaml",
      ],
      peers: [],
      environment: [],
    };

    /**
     * A character's **standing combat posture** — the terms they bring to
     * every fight, which pre-answer the consent handshake. `AttackController`
     * reads these to build each side's proposal: when the two sides agree
     * on lethality the fight folds silently; when they conflict a live
     * defender is prompted, and an NPC has its terms imposed. So a duelist
     * who declares `combat.lethality lethal` **consents** to a lethal
     * challenge (no crime); a townsperson at the non-lethal default does
     * not (the imposed-terms crime path).
     */
    static settings: SettingsSchemaEntry[] = [
      {
        key: "combat.lethality",
        type: SettingTypes.Enum,
        enumValues: [...LETHALITIES],
        default: "non-lethal",
        description:
          "Your standing lethality — the terms you bring to a fight. " +
          "`non-lethal` (a bout) or `lethal` (you fight to wound and, " +
          "if it comes to it, to kill). Matching lethality opens a fight " +
          "silently; a mismatch prompts (or imposes on an NPC).",
      },
      {
        key: "combat.stopCondition",
        type: SettingTypes.Enum,
        enumValues: [...STOP_CONDITIONS],
        default: "yield",
        description:
          "How far your standing terms carry a fight: `first-blood`, " +
          "`yield`, `incapacitation`, or `death`. The two sides fold to " +
          "the milder of their stop-conditions.",
      },
    ];

    static markupAugmenters: MarkupAugmenter[] = [combatStateAugmenter];

    // ------ the combatant face (G1) — forwards into CombatLogic ------
    // Ungated forwards; the logic's per-method gates admit the acting
    // instance (FromMixin self-subject), and the poise/tempo writers
    // stay inside the logic behind the session machinery.

    /** Open (or negotiate into) a fight with `target` — the one copy of
     * the attack/throw routing. */
    public initiateCombat(
      target: Stuff,
      overrides?: { lethal?: boolean; to?: string },
      negotiate?: (
        target: Stuff,
        mine: TermsProposal,
      ) => Promise<boolean | null | "cancelled">,
    ): Promise<InitiateResult> {
      return combatLogic().initiate(
        this as unknown as Stuff,
        target,
        overrides,
        negotiate,
      );
    }

    /** Set the intent for the next exchange (non-blocking). */
    public queueGambit(gambitKey: string): GambitEligibility {
      return combatLogic().queueGambit(this as unknown as Stuff, gambitKey);
    }

    /** Attempt-time eligibility for a gambit (capability + band + parts). */
    public gambitEligibility(gambitKey: string): GambitEligibility {
      return combatLogic().eligibilityFor(this as unknown as Stuff, gambitKey);
    }

    /**
     * ⭐ This fighter's live **morale band** (`resolute | shaken |
     * breaking`), or null out of combat — a derived read over state the
     * session already keeps, never a stored gauge.
     *
     * ⚠ Reading it does not act on it. A brain reads this and decides; a
     * player reads it through `assess` and decides. The engine models the
     * stakes; the choice stays theirs.
     */
    public moraleBand(): MoraleBand | null {
      return combatLogic().moraleBand(this as unknown as Stuff);
    }

    /** See {@link Combatant.leavingTheFight}. */
    public leavingTheFight(): { foes: number; breakaway: string | null } | null {
      return combatLogic().leavingTheFight(this as unknown as Stuff);
    }

    public combatStateLineFor(viewer: Stuff): string | null {
      return combatLogic().combatStateLineFor(this as unknown as Stuff, viewer);
    }

    /** Yield — resolves the fight in the opponent's favour. */
    public yieldFight(): boolean {
      return combatLogic().yieldFight(this as unknown as Stuff);
    }

    /** Interrupt a live coup aimed at `target`. */
    public intervene(target: Stuff): boolean {
      return combatLogic().intervene(this as unknown as Stuff, target);
    }

    /** Interpose — pull an ally's threat edge onto yourself. */
    public defendAlly(ally: Stuff): { ok: boolean; reason?: string } {
      return combatLogic().defendAlly(this as unknown as Stuff, ally);
    }

    public defend(target: Stuff | null): DefendOutcome {
      if (target === null) {
        const elig = this.queueGambit("defend");
        if (elig.ok) return { ok: true, facts: { kind: "cover" } };
        return elig.reason === "not-in-combat"
          ? { ok: false, reason: "not-in-combat" }
          : { ok: false, reason: "cannot-cover", facts: { why: elig.reason ?? "ineligible" } };
      }
      if (this.intervene(target)) return { ok: true, facts: { kind: "stayed", target } };
      const res = this.defendAlly(target);
      if (res.ok) return { ok: true, facts: { kind: "interposed", target } };
      switch (res.reason) {
        case "ally-not-fighting":
        case "ally-not-pressed":
        case "busy-elsewhere":
          return { ok: false, reason: res.reason };
        default:
          return { ok: false, reason: "cannot-interpose", facts: { why: res.reason ?? "failed" } };
      }
    }

    /** Leave the fight — an opposed-lite break with a parting shot. */
    public disengage(): { ok: boolean; message?: string } {
      return combatLogic().disengage(this as unknown as Stuff);
    }

    /**
     * @hook The act's (`LocomotionApi.go`) mover witness: walking out of a fight IS
     * fleeing it. Runs after the crossing's gates have passed — you do
     * not take a parting shot for a wall — and before anything moves; a
     * pin that holds you refuses the crossing. A no-op when not
     * fighting. Chains any inner `beforeTraverse` first.
     */
    public beforeTraverse(via: Exit): TraversalGuard {
      const inner = (Base.prototype as {
        beforeTraverse?: (v: Exit) => TraversalGuard;
      }).beforeTraverse;
      if (typeof inner === "function") {
        const said = inner.call(this, via);
        if (!said.ok) return said;
      }
      const broke = this.disengage();
      return broke.ok
        ? { ok: true }
        : {
            ok: false,
            gate: "breakaway",
            reason: broke.message ?? "You can't break away!",
          };
    }

    /** `fight rush <direction>` — throw a grappled foe through an exit. */
    public bumRush(
      direction: string,
    ): Promise<{ ok: boolean; reason?: string }> {
      return combatLogic().bumRush(this as unknown as Stuff, direction);
    }

    /** Offer a clean break (both sides disengage on acceptance). */
    public offerBreak(): { ok: boolean; reason?: string; broke: boolean } {
      return combatLogic().offerBreak(this as unknown as Stuff);
    }

    /** Begin a guarded weapon switch against `target`. */
    public beginWeaponSwitch(target: Stuff): { ok: boolean; reason?: string } {
      return combatLogic().beginSwitch(this as unknown as Stuff, target);
    }

    /** See {@link Combatant.beginHandAct}. */
    public beginHandAct(seconds: number, land: (abandoned?: boolean) => void): { ok: boolean; reason?: string } {
      return combatLogic().beginHandAct(this as unknown as Stuff, seconds, land);
    }

    /** See {@link Combatant.handActSeconds}. */
    public handActSeconds(item: Stuff, to?: HandActDestination): number {
      return combatLogic().handActSeconds(this as unknown as Stuff, item, to);
    }

    /** Fast-draw a sheathed/carried backup weapon. */
    public drawSidearm(): { ok: boolean; reason?: string; refusal?: ReadyRefusal } {
      return combatLogic().drawSidearm(this as unknown as Stuff);
    }

    /** Resolve a thrown delivery at `target` (aim × answer placement). */
    public resolveShot(
      target: Stuff,
      shot: Parameters<CombatLogic["resolveShot"]>[2],
    ): ReturnType<CombatLogic["resolveShot"]> {
      return combatLogic().resolveShot(this as unknown as Stuff, target, shot);
    }

    /** See {@link Combatant.deliverThrown}. */
    public async deliverThrown(item: Stuff, target: Stuff): Promise<ThrownOutcome> {
      const slot = BulkableApi.slotFor(item, undefined);
      const material = slot?.getMaterial() ?? null;
      const litres = slot?.getAmount().rawValue() ?? 0;
      // The VESSEL's own Material — what the flask is made of, not what it
      // holds. A mass that will not read is 0, which lands the arrival under
      // the inert floor rather than inventing a weight.
      const vessel = MixinApi.isTangible(item) ? item.getMaterial() : null;
      const massKg = MixinApi.isTangible(item) ? item.getMass().rawValue() : 0;
      const plan = combatLogic().resolveThrown(
        this as unknown as Stuff,
        target,
        {
          litres,
          massKg,
          brittle: vessel?.hasTag("brittle") ?? false,
          hardness: vessel
            ? MixinApi.hasSolidity(vessel)
              ? vessel.getHardness().rawValue()
              : 0
            : undefined,
        },
        CombatApi.splashSetFor(target),
      );
      // ⭐ Every arrival puts the thing somewhere (C50): wide or struck, it
      // comes to rest by the target; shattered, it is gone.
      const landing = new ThrownLanding(item, target, plan);
      if (plan.placement === "miss") {
        landing.settle();
        return { arrived: "wide" };
      }
      // ── The KINETIC half. `null` back is the honest no-op: too little
      // energy to matter (a thrown coin) or no matching anatomy. The
      // materials-response grid decides what the energy actually costs.
      const site = MixinApi.isVitals(target)
        ? (IMPACT_SITES.find((key) => target.getPart(key) != null) ?? null)
        : null;
      const spec = site === null ? null : plan.profile.toInflictSpec(site);
      if (spec !== null) ConditionApi.inflict(target, spec);

      // ⭐ What becomes of the thing is the thing's: no dynamics here.
      if (!plan.profile.canShatter()) {
        landing.settle();
        return { arrived: "hit" };
      }
      return landing.land();
    }

    public resolveThrown(
      target: Stuff,
      contents: Parameters<CombatLogic["resolveThrown"]>[2],
      splash: readonly Stuff[],
    ): ReturnType<CombatLogic["resolveThrown"]> {
      return combatLogic().resolveThrown(
        this as unknown as Stuff,
        target,
        contents,
        splash,
      );
    }

    /** The captain's execution directive (`fight finish`). */
    public orderCoup(): { ok: boolean; reason?: string } {
      return combatLogic().orderCoup(this as unknown as Stuff);
    }

    /** Apply a wizard-authored combat influence instruction. */
    public influenceCombat(instruction: CombatInfluence): InfluenceResult {
      return combatLogic().influence(this as unknown as Stuff, instruction);
    }

    /** The costed read of `target`'s combat state (spends an exchange). */
    public assessCombat(target: Stuff): CombatAssessResult {
      return combatLogic().assess(this as unknown as Stuff, target);
    }

    /** The free `fight` status read of your own fight. */
    public perceiveCombat(): CombatAssessResult {
      return combatLogic().perceive(this as unknown as Stuff);
    }

    /** Range standing against the live foe, or null outside a fight. */
    public rangeStanding(): RangeStanding | null {
      return combatLogic().rangeStanding(this as unknown as Stuff);
    }

    /** Your own formation standing (the enemy's is not readable). */
    public formationStanding(): FormationStanding {
      return combatLogic().formationStandingOf(this as unknown as Stuff);
    }

    /** The range band between this combatant and `other` (null = not
     * co-present). */
    public bandTo(other: Stuff): RangeState | null {
      return combatLogic().bandBetween(this as unknown as Stuff, other);
    }

    /** May this thrower deliver to `primary` (+ splash) — the consent
     * gate on area delivery. */
    public mayDeliverTo(
      primary: Stuff,
      splash: readonly Stuff[],
    ): { ok: true } | { ok: false; refusedBy: Stuff } {
      return combatLogic().mayDeliverTo(this as unknown as Stuff, primary, splash);
    }

    /** The relationship-derived splash set around this target. */
    public splashSet(): Stuff[] {
      return combatLogic().splashSetFor(this as unknown as Stuff);
    }

    /** The weapons `viewer` can SEE on this combatant (the doorman's
     * read — wielded always; sheathed only when perceived). */
    public visibleArmsFor(viewer: Stuff, attention?: number): Stuff[] {
      return combatLogic().visibleArms(
        viewer,
        this as unknown as Stuff,
        attention,
      );
    }
  };
}

/** Resolve the HMR-able CombatLogic singleton (the fight engine). */
function combatLogic(): CombatLogic {
  return StuffApi.singletonSync(
    "/platform/idea/api/combat",
    () => new CombatLogic(),
  );
}

/**
 * Append a banded combat-state line to a combatant's long description
 * while a fight is live. Bands only (the condition-band doctrine) —
 * poise is already banded and flags are boolean, so nothing leaks a
 * scalar. Server-authoritative; the client never receives hidden state.
 */
function combatStateAugmenter(
  text: string,
  host: Stuff,
  viewer: Stuff,
): string {
  // ⛔ Never the TRUE band (client-surface W0): a look at a fighter reads
  // through the same fog as the fight's narration.
  if (!MixinApi.isCombatant(host)) return text;
  const line = host.combatStateLineFor(viewer);
  if (!line) return text;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/**
 * ⭐⭐ **Winning pays; losing costs — once per fight, in the Disciplines
 * you actually used.**
 *
 * This is the answer to *"what does the game record when a fight ends?"*,
 * and until now the answer was **nothing**. The engine minted a row per
 * *exchange*, so twenty rows drowned the verdict — a loser who won eight
 * of twenty exchanges netted *up*, and the one thing the player
 * experienced (*I lost that fight*) was the one thing the ledger never
 * said. The loser was never credited with anything at resolution, and
 * difficulty was never derived from who they were fighting.
 *
 * The signature written here:
 *
 * - **Disciplines** — everything in `exercised`: `melee-combat` always,
 *   plus what the weapons actually held during the fight declared, plus
 *   `unarmed` for an innate exchange. What the fight cost or paid you is
 *   what you *did*, never what you were carrying at the end.
 * - **Difficulty** — `CompetenceBand.difficultyAgainst(mine, theirs)`
 *   over the two `contestBand`s. Beating somebody two rungs above you is
 *   `formidable` and teaches a great deal; losing to them is
 *   unsurprising and, by the estimator's above-band rule, costs nothing
 *   at all. ⭐ For a **beast** the opponent's band comes from its BODY,
 *   so being mauled by a wolf is a story rather than a career setback.
 * - **Outcome** — `success` for the winner; for the loser `partial` when
 *   they took at least half the exchanges they were in (a close loss is
 *   not the same evidence as a rout) and `failure` otherwise.
 *
 * ⚠ **Brains bank nothing** (`brainPath` set) — the shipped parity rule.
 * An `Extra` shares one identity across every instance, so crediting one
 * would make "the wolves of this wood" a single learner. That is a real
 * design; it is not this one.
 *
 * ⚠ A `draw` names neither side, so `endWith` fires neither hook and
 * backing down records nothing — which is the meet-or-defy table's
 * answer, not an omission.
 *
 * Fire-and-forget: advancement never blocks the resolution.
 */
function creditFightOutcome(
  self: Stuff,
  ctx: CombatHookContext,
  won: boolean,
): void {
  const mine = won ? ctx.actorState : ctx.targetState;
  const theirs = won ? ctx.targetState : ctx.actorState;
  if (!mine) return;
  if (mine.brainPath) return; // brains bank nothing
  if (!MixinApi.isAdvancing(self)) return;
  const difficulty = CompetenceBand.difficultyAgainst(
    mine.contestBand,
    theirs?.contestBand ?? mine.contestBand,
  );
  const fought = mine.exchangesWon + mine.exchangesLost;
  const outcome: Outcome = won
    ? "success"
    : fought > 0 && mine.exchangesWon * 2 >= fought
      ? "partial"
      : "failure";
  const discipline: Subcheck[] = [];
  for (const d of mine.exercised) discipline.push({ discipline: d, difficulty, outcome });
  if (discipline.length === 0) return;
  void self.creditSignature({ discipline }).catch(() => {});
}
