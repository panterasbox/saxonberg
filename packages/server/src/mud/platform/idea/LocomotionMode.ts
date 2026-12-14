/**
 * LocomotionMode — singleton Idea describing one mode of locomotion.
 *
 * One canonical instance per templatePath at `/platform/idea/LocomotionMode/<name>`.
 * Shipped modes: walk, sneak, run, stoop, crawl, climb, swim, fly, ride,
 * drive, wheeled, sailed, aerial.
 *
 * Mode references on actors / exits / drivables are STRINGS (the
 * templatePath); resolution via `LocomotionApi.modeOf(path)` returns
 * this singleton. See ref-shapes identity refs (string-by-path).
 *
 * Two parallel vocabularies coexist:
 *   - Full templatePath (`/platform/idea/LocomotionMode/walk`) — what
 *     `_engagedModePath` / `_vehicularModePath` / `setTemplatePath`
 *     store.
 *   - Short name (`walk`) — what `Exit.media` (via mode-medium lookup),
 *     `BodyPlan.locomotionModes`, `LocomotionMode.requiresBodyPlanMode`,
 *     and Mml prose use. The short name lives on `name` and is read
 *     via `getName()`.
 *
 * `LocomotionApi.modeOf` accepts either form ergonomically.
 */

import { Idea } from '../../lib/stuff/Idea';
import { SingletonMixin } from '../../lib/stuff/Singleton';
import type { FieldMeta } from '../../lib/mixin';

import type { BoundaryRole } from '../../lib/security/BoundaryRole';
export type NoiseLevel = 'silent' | 'quiet' | 'normal' | 'loud';

/**
 * Body-shape profile, used by future height-keyed traps and visual
 * detection / silhouette modeling.
 *
 *   - `prone`      — body flat on the ground (crawl-style).
 *   - `crouched`   — between upright and prone (sneak-style).
 *   - `upright`    — vertical body axis (walking, standing, climbing
 *                    a wall face).
 *   - `horizontal` — body flat OFF the ground (swimming at the surface,
 *                    flying with wings spread). Distinct from `prone`
 *                    because a tripwire at ankle height misses a
 *                    swimming fish but might catch a crawler — the
 *                    body is at a different height even though both
 *                    are flat.
 *   - `varied`     — context-dependent. The mode doesn't determine a
 *                    single profile; consumers query per-actor /
 *                    per-host data (a climbing actor's profile varies
 *                    by the Climbable axis they engage; a vehicle's
 *                    profile varies by its specific design).
 */
export type BodyProfile =
  | 'prone'
  | 'crouched'
  | 'upright'
  | 'horizontal'
  | 'varied';

/**
 * ⭐ How tall a body stands in each profile, as a share of its stature
 * (size and carrying D19) — what `Creature.envelope` reads. `prone` is
 * hands and knees (a 1.75 m body crawls at 0.7 m, under the 0.8 m
 * crawlway), and a swimmer (`horizontal`) is a crawler's height, so an
 * underwater squeeze measures like a crawlway. `varied` (a climb, whose
 * body follows the face) is read as upright.
 */
export const BODY_PROFILE_HEIGHT: Readonly<Record<BodyProfile, number>> = {
  upright: 1.0,
  crouched: 0.6,
  prone: 0.4,
  horizontal: 0.4,
  varied: 1.0,
};

export type GroundContact = 'none' | 'partial' | 'full';

const NOISE_LEVELS: readonly NoiseLevel[] = [
  'silent',
  'quiet',
  'normal',
  'loud',
];

const BODY_PROFILES: readonly BodyProfile[] = [
  'prone',
  'crouched',
  'upright',
  'horizontal',
  'varied',
];

const GROUND_CONTACTS: readonly GroundContact[] = ['none', 'partial', 'full'];

// ⭐⭐ **NOT `PropertiedMixin`, and it was here until the base-class
// narrowing (2026-09-30).** `Propertied` is a per-INSTANCE bag of
// runtime state — a quest flag, a buff, a circle membership — and this
// class is a `Singleton`: one instance for the whole world, shared by
// every holder of the thing it describes. A prop set on `oak` would be
// a prop on every oak there has ever been, which is not a per-instance
// store; it is a global with extra steps.
//
// ⭐ The tell was already written down. `race.md:280-290` records that
// it was composed for *"per-material damage resistance as
// content-defined prop keys … accessors removed until combat lands"* —
// and when combat landed, materials-response shipped resistance as
// FIRST-CLASS FIELDS instead. The mixin outlived the design that asked
// for it by two builds.
//
// ⚠ Verified empty, not merely unauthored: every `setProp` / `getProp`
// / `initProp` / `maskProp` receiver in the tree is a person
// (`BankingLogic`), an actor (`Climbable`/`Flyable`/`Swimmable`), a
// slot occupant (`Drivable`) or `EventRegistry` itself. None is a
// reference singleton.
export class LocomotionMode extends SingletonMixin(Idea) {
  /**
   * how bodies move — read to answer whether you can walk at all.
   *
   * See `lib/security/BoundaryRole.ts` — this replaces a
   * hand-maintained list in `api/security.ts` /
   * `BootstrapManager`, and `lint:boundary-roles` holds the
   * `commons` census at its measured ceiling.
   */
  static boundaryRole: BoundaryRole = 'commons';

  /** Short name (e.g. `'walk'`). The full templatePath is `/platform/idea/LocomotionMode/<name>`. */
  protected name: string = '';

  /** Relative-speed multiplier vs. baseline walking. */
  protected speed: number = 1.0;

  protected noiseLevel: NoiseLevel = 'normal';
  protected bodyProfile: BodyProfile = 'upright';
  protected groundContact: GroundContact = 'full';

  /**
   * Short names from `BodyPlan.locomotionModes` that the actor's body
   * plan must include (any-of semantics). Empty array means no
   * body-plan requirement.
   */
  protected requiresBodyPlanMode: string[] = [];

  /** Postures the actor must currently hold. Empty means no posture gate. */
  protected requiresPosture: string[] = [];

  /** Forward-looking knob for stamina / movement-point consumers. */
  protected costMultiplier: number = 1.0;

  /**
   * True for passthrough modes (ride / drive): the actor's engagement
   * doesn't traverse on its own — the conveyance host does.
   */
  protected passthrough: boolean = false;

  /**
   * For passthrough modes: the `Mixins`-registry mixin name a slot-host
   * must compose to be a valid conveyance for this mode. `'MountableMixin'`
   * for ride, `'DrivableMixin'` for drive. `null` for non-passthrough
   * modes.
   */
  protected conveyanceMixin: string | null = null;

  /**
   * For non-passthrough modes (climb / swim / fly): the `Mixins`-registry
   * enablement mixin name a host in the actor's scope must compose for
   * this mode to engage. `null` means no enablement-scope check (walk-shaped).
   *
   * Symmetric with `conveyanceMixin` on the passthrough side: both are
   * author-data on the template, read by `LocomotionApi` via
   * `getEnablementMixin()` / `getConveyanceMixin()` rather than switching
   * on the mode name.
   */
  protected enablementMixin: string | null = null;

  /**
   * Locomotion medium — the surface / element a mode consumes (e.g.
   * `'ground'`, `'water'`, `'air'`, `'vertical'`). Exits declare which
   * media they admit via `Exit.media`; `Exit.allowsMode(name)` resolves
   * the mode and matches its medium against the exit's set. Grouping by
   * medium lets a corridor admit walk + run + crawl + sneak with a
   * single `media: ['ground']` rather than enumerating every mode.
   *
   * `null` for passthrough modes (ride / drive) — those don't consume a
   * medium directly; the conveyance host does, and the host's medium
   * applies via `resolveHostMode`.
   *
   * Open vocabulary (not enum-bounded) so content authors can introduce
   * new media without a substrate edit (`'plasma'`, `'web'`, etc.).
   */
  protected medium: string | null = null;

  /**
   * ⭐ How many free hands the mode takes (size and carrying D20): a climb
   * takes both, a swim is a kick and takes none. Default `0`. The mode gate
   * refuses `hands-needed`, naming what you hold, when you have fewer free.
   */
  protected hands: number = 0;

  /**
   * ⭐ The word a bystander reads for a body moving this way (alpha-places
   * W9): *Wren* ***walks*** *north.*, *runs*, *swims*. Third person,
   * present. Every shipped mode row states its own; a species may give its
   * own verb for a mode (`Species.movementVerbs` — a snake slithers).
   */
  protected verb: string = '';

  /**
   * ⚠ **Deliberately untagged.** `speed`, `noiseLevel` and
   * `costMultiplier` are numbers, and the sweep that collapsed
   * `Material`'s and `Biome`'s stopped here on purpose.
   *
   * A locomotion mode is **the player's own control surface**, not a
   * fact about the world: `sneak` and `run` are things they do. Hiding
   * how your own legs work is user-hostile, and it teaches nothing —
   * a player learns sneaking is slower by sneaking, in one move.
   *
   * The rule the sweep settled on: collapse what the WORLD measures,
   * never what the PLAYER operates. `CombatFormation`'s roles and
   * coup rights are untagged for the same reason.
   */
  static fieldMeta: FieldMeta = {
    name: { persistent: true },
    speed: { persistent: true },
    noiseLevel: { persistent: true },
    bodyProfile: { persistent: true },
    groundContact: { persistent: true },
    requiresBodyPlanMode: { persistent: true },
    requiresPosture: { persistent: true },
    costMultiplier: { persistent: true },
    passthrough: { persistent: true },
    conveyanceMixin: { persistent: true },
    enablementMixin: { persistent: true },
    medium: { persistent: true },
    hands: { persistent: true },
    verb: { persistent: true },
    refusals: { persistent: true },
  };

  /**
   * ⭐ How this mode words its own refusals, by gate (navigation-server
   * D8): *"You're not mounted."*, *"There's nothing to climb {dir}."* The
   * model words what the model decided, so a way's verdict and trying it
   * say the same sentence; a gate the mode does not word keeps the gate's.
   */
  protected refusals: Record<string, string> = {};

  public setRefusals(value: Record<string, string> | null): void {
    this.refusals = value && typeof value === 'object' ? { ...value } : {};
  }

  /** This mode's words for `gate`, with `{dir}` the way; `null` when it has none. */
  public refusalFor(gate: string, direction: string): string | null {
    const words = this.refusals[gate];
    return typeof words === 'string' ? words.replace(/\{dir\}/g, direction) : null;
  }

  public getName(): string {
    return this.name;
  }

  /**
   * The bystander's verb for this mode (*walks*). ⚠ Throws for a mode row
   * that states none — a mode a pack adds says how it reads, never a
   * quiet default.
   */
  public getVerb(): string {
    if (this.verb === '') {
      throw new Error(`LocomotionMode '${this.name}' states no verb — its row must say how a bystander reads it`);
    }
    return this.verb;
  }
  public setVerb(value: string): void {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new TypeError(`LocomotionMode.setVerb: a non-empty word, got ${String(value)}`);
    }
    this.verb = value.trim();
  }
  public setName(value: string): void {
    this.name = value;
  }

  public getSpeed(): number {
    return this.speed;
  }
  public setSpeed(value: number): void {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(
        `LocomotionMode.setSpeed: must be a finite positive number; got ${value}`
      );
    }
    this.speed = value;
  }

  public getNoiseLevel(): NoiseLevel {
    return this.noiseLevel;
  }
  public setNoiseLevel(value: NoiseLevel): void {
    if (!NOISE_LEVELS.includes(value)) {
      throw new TypeError(
        `LocomotionMode.setNoiseLevel: invalid value '${value}'; ` +
          `expected one of ${NOISE_LEVELS.join(', ')}`
      );
    }
    this.noiseLevel = value;
  }

  public getBodyProfile(): BodyProfile {
    return this.bodyProfile;
  }
  public setBodyProfile(value: BodyProfile): void {
    if (!BODY_PROFILES.includes(value)) {
      throw new TypeError(
        `LocomotionMode.setBodyProfile: invalid value '${value}'; ` +
          `expected one of ${BODY_PROFILES.join(', ')}`
      );
    }
    this.bodyProfile = value;
  }

  public getGroundContact(): GroundContact {
    return this.groundContact;
  }
  public setGroundContact(value: GroundContact): void {
    if (!GROUND_CONTACTS.includes(value)) {
      throw new TypeError(
        `LocomotionMode.setGroundContact: invalid value '${value}'; ` +
          `expected one of ${GROUND_CONTACTS.join(', ')}`
      );
    }
    this.groundContact = value;
  }

  public getRequiresBodyPlanMode(): readonly string[] {
    return this.requiresBodyPlanMode;
  }
  public setRequiresBodyPlanMode(value: string[]): void {
    assertUniqueNonEmpty(value, 'setRequiresBodyPlanMode');
    this.requiresBodyPlanMode = value;
  }

  public getRequiresPosture(): readonly string[] {
    return this.requiresPosture;
  }
  public setRequiresPosture(value: string[]): void {
    assertUniqueNonEmpty(value, 'setRequiresPosture');
    this.requiresPosture = value;
  }

  public getCostMultiplier(): number {
    return this.costMultiplier;
  }
  public setCostMultiplier(value: number): void {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(
        `LocomotionMode.setCostMultiplier: must be a finite positive ` +
          `number; got ${value}`
      );
    }
    this.costMultiplier = value;
  }

  public getPassthrough(): boolean {
    return this.passthrough;
  }
  public setPassthrough(value: boolean): void {
    this.passthrough = value;
  }

  public getConveyanceMixin(): string | null {
    return this.conveyanceMixin;
  }
  public setConveyanceMixin(value: string | null): void {
    this.conveyanceMixin = value;
  }

  public getEnablementMixin(): string | null {
    return this.enablementMixin;
  }
  public setEnablementMixin(value: string | null): void {
    this.enablementMixin = value;
  }

  public getHands(): number {
    return this.hands;
  }
  public setHands(value: number): void {
    if (!Number.isInteger(value) || value < 0) {
      throw new RangeError(
        `LocomotionMode.setHands: must be a whole number of hands, 0 or more; got ${value}`,
      );
    }
    this.hands = value;
  }

  /** How tall a body stands moving this way, as a share of its stature. */
  public getProfileHeight(): number {
    return BODY_PROFILE_HEIGHT[this.bodyProfile];
  }

  public getMedium(): string | null {
    return this.medium;
  }
  public setMedium(value: string | null): void {
    if (value !== null) {
      if (typeof value !== 'string' || value.length === 0) {
        throw new TypeError(
          'LocomotionMode.setMedium: must be null or a non-empty string',
        );
      }
    }
    this.medium = value;
  }
}

function assertUniqueNonEmpty(value: string[], where: string): void {
  const seen = new Set<string>();
  for (const v of value) {
    if (typeof v !== 'string' || v.length === 0) {
      throw new TypeError(
        `LocomotionMode.${where}: entries must be non-empty strings`
      );
    }
    if (seen.has(v)) {
      throw new TypeError(
        `LocomotionMode.${where}: duplicate entry '${v}'`
      );
    }
    seen.add(v);
  }
}
