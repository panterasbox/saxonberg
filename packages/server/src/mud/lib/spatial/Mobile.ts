/**
 * MobileMixin — locomotion for creatures and vehicles.
 *
 * Mobile owns movement messaging. The mover composes the Scene at
 * `act.move` (when an Exit is in hand) or
 * `act.move` (no exit). Scene.send() auto-stamps
 * `commandId` / `causingCommandId` from the active ExecutionContext,
 * so a `go north` command and any aftermath the mover triggers all
 * carry the same attribution.
 *
 * Optional override hooks let game content tailor the message bodies
 * without rewriting the full announcement:
 *
 *   - `Exit.messageOut` / `Exit.messageIn` (Liquid template with
 *     `{{ mover }}` available) — simplest path, applies to a single exit.
 *   - `Exitable.getDepartureMessage?(mover, exit)` /
 *     `Exitable.getArrivalMessage?(mover, exit)` returning
 *     `{ self?, peers? }` — fine-grained, per-location overrides.
 *   - `Container.getTeleportOutMessage?(mover)` /
 *     `Container.getTeleportInMessage?(mover)` returning
 *     `{ self?, peers? }` — used when there is no Exit (teleport, admin
 *     placement).
 *
 * Resolution precedence: messageOut/messageIn → location hook → Mobile
 * defaults. Anything missing in a hook's return falls back to Mobile's
 * default for that audience.
 *
 * Base-class constraint: the Base must already produce
 * `Stuff & Containable` instances. A mobile thing that cannot be
 * contained is nonsensical.
 */

import { SchedulerApi } from '../../api/scheduler';
import type { ExerciseActivity } from '../activity/Engaged';
import { Exercise } from '../advancement/Exercise';
import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from './Container';
import type { Containable } from './Containable';
import type { VetoResult } from '../errors';
import type { EntryVeto } from '../boundary/Exitable';
import type Exit from '../boundary/Exit';
import type { TraversalGuard } from '../boundary/Exit';
import type { Slotted } from '../slot/Slotted';
import type { LocomotionMode } from '../../platform/idea/LocomotionMode';
import { MixinApi } from '../../api/mixin';
import { PerceptionApi } from '../../api/perception';
import { ContainmentApi } from '../../api/containment';
import { MessageApi } from '../../api/message';
import type { Soul } from '../social/Soul';
import { Mml } from '../../api/mml';
import { ProseApi } from '../../api/prose';
import { NavigationApi } from '../../api/navigation';
import { CommandApi, type CommandContributions } from '../../api/command';
import type { DefaultAliasEntry } from '../shell/Alias';
import { LocomotionApi } from '../../api/locomotion';
import { GrammarApi } from '../../api/grammar';
import type { CommandGiver } from '../command/CommandGiver';
import type Interactive from '../../platform/idea/Interactive';
import {
  SettingTypes,
  type SettingsSchemaEntry,
} from '../shell/Environment';
import { ShellApi } from '../../api/shell';

/**
 * Public shape provided by MobileMixin.
 *
 * Witness hooks (optional methods) — fire from `Mobile.traverse`
 * around the inner `ContainmentApi.move`. The Containable/Container
 * hooks fire from inside that move; the traversal hooks here add the
 * exit-aware layer on top.
 */
/** Options for {@link Mobile.traverse}. */
export interface TraverseOptions {
  /**
   * The conveyance ripple's: this mover is being carried by `carriedBy`
   * (a rider on its mount), so it is not walking — no gate cascade, no
   * `beforeTraverse`, no exertion.
   */
  carriedBy?: Stuff;
}

export interface Mobile {
  /** The one authoritative crossing; a refusal is returned, never thrown. */
  traverse(exit: Exit, mode: string, opts?: TraverseOptions): Promise<TraversalGuard>;
  teleport(destination: Stuff & Container, opts?: TeleportOptions): void;
  announceDeparture(from: Stuff & Container, exit?: Exit): void;
  /** `mode` — the pace it came at, stamped on the scene (`meta.pace`):
   * a light sleeper wakes to it (organism-sleep D10). None wakes nobody. */
  announceArrival(to: Stuff & Container, exit?: Exit, mode?: string): void;
  /**
   * Fire `look` on this mover as a forced command. Used by the
   * traversal pipeline (after a successful move) and by the goto
   * verb's raw-move fallback (`-l` flag re-fires this when
   * Mobile.teleport's polished path was bypassed). No-op for
   * movers that aren't CommandGivers — scripted NPCs can move
   * without auto-sensing. Errors are swallowed: a flaky sense
   * shouldn't fail the movement.
   *
   * Switched from `look` to `sense` by the senses build so the
   * mover perceives the new room across every channel they possess
   * (vision, hearing, smell, touch, taste) without typing five
   * commands. Vision-only rooms render identically because the
   * augmenter's filter ∩ sensorium = vision for any room with no
   * `<sense>` regions authored.
   */
  autoLookOnArrival(interactive?: Interactive): Promise<void>;
  autoIntroduceOnArrival(): void;

  /**
   * The mover's own say, after the gates pass and before anything moves
   * — a witness that may ACT and refuse (combat's flee takes its parting
   * shot here). A mixin implementing it chains the inner one first.
   * Not called for a carried rider.
   */
  beforeTraverse?(via: Exit): TraversalGuard;
  /** Fired after the mover has crossed `via`. */
  onTraversed?(via: Exit): void;

  /**
   * Resolve the actor's currently-engaged `LocomotionMode` (the
   * persisted singleton-by-path). `null` when the actor is not engaged
   * in any mode. The backing storage is `_engagedModePath: string |
   * null` — a runtime-only field (NOT in `persistentFields`); a fresh
   * actor / a reloaded actor wakes up unengaged.
   */
  getEngagedMode(): LocomotionMode | null;

  /**
   * Set the engaged mode by reference. Stores the mode's
   * templatePath; `null` clears.
   */
  setEngagedMode(mode: LocomotionMode | null): void;

  /**
   * Predicate that accepts either the LocomotionMode singleton OR a
   * short-name / full-path string. Compares against the stored
   * templatePath.
   */
  isEngagedIn(mode: LocomotionMode | string): boolean;

  /**
   * Witness invoked by `Slotted.vacate` when this actor releases
   * occupancy on `host`'s slot. v1: clears `engagedMode` when the
   * mode is passthrough and the vacated host composes the mode's
   * `conveyanceMixin`. A dismounting rider's engagement clears
   * automatically without any controller-side bookkeeping.
   */
  onSlotReleased(host: Stuff & Slotted, slotName: string): void;
}

/**
 * Options for `teleport`. Default is to narrate; pass `silent: true`
 * for paths that intentionally suppress narration (login spawn, admin
 * placement).
 */
export interface TeleportOptions {
  silent?: boolean;
  /**
   * ⭐ The one line the MOVER reads for this jump, in place of the
   * out-and-in pair (`teleportOutSelf` / `teleportInSelf`) — a caller that
   * knows what the jump was (a terminal's chime) words it. Peers on both
   * sides read what they read without it. Ignored when `silent`.
   */
  narration?: Mml;
}


/**
 * Bodies returned by movement-message resolution. Either or both may
 * be absent — Mobile fills in defaults for any audience the resolver
 * skipped.
 */
export interface MovementBodies {
  self?: Mml;
  peers?: Mml;
}

/**
 * Optional hook on a source/destination location. Implementations
 * decide how to render movement for that specific space. Anything
 * they don't supply gets Mobile's default.
 */
export interface MovementHookProvider {
  getDepartureMessage?(mover: Stuff, exit: Exit): MovementBodies;
  getArrivalMessage?(mover: Stuff, exit: Exit): MovementBodies;
  getTeleportOutMessage?(mover: Stuff): MovementBodies;
  getTeleportInMessage?(mover: Stuff): MovementBodies;
}

export function MobileMixin<TBase extends MixinConstructor<Stuff & Containable>>(Base: TBase) {
  return class MobileMixin extends Base {
    static _mixinName = 'MobileMixin';

    /**
     * Backing storage for `engagedMode`. Runtime-only — deliberately
     * NOT in `persistentFields`. A reloaded actor wakes up unengaged
     * (players re-engage each session); the mode singleton itself
     * persists by templatePath via the standard singleton cache.
     */
    private _engagedModePath: string | null = null;

    public getEngagedMode(): LocomotionMode | null {
      if (this._engagedModePath === null) return null;
      return LocomotionApi.modeOf(this._engagedModePath);
    }

    public setEngagedMode(mode: LocomotionMode | null): void {
      this._engagedModePath =
        mode === null ? null : (mode.getTemplatePath() ?? null);
    }

    public isEngagedIn(mode: LocomotionMode | string): boolean {
      if (this._engagedModePath === null) return false;
      if (typeof mode === 'string') {
        if (mode === this._engagedModePath) return true;
        const resolved = LocomotionApi.modeOf(this._engagedModePath);
        return resolved?.getName() === mode;
      }
      return this._engagedModePath === (mode.getTemplatePath() ?? null);
    }

    /**
     * ⚠ **Super-chain first.** `onSlotReleased` is an optional witness that
     * MORE THAN ONE composed layer implements — `PosedMixin` uses it to
     * forget which host's posture slot a body was resting in. A mixin
     * static/method does not merge: whichever layer is composed OUTERMOST
     * wins, and `MobileMixin` (in `Character`) is outside `PosedMixin` (in
     * `Creature`). Without this call, standing up left the sleeper still
     * recorded as occupying the bed — captured as `posture: stand` with a
     * live `restingOnPath`, which is contradictory. Found by driving the
     * world, not by a test.
     *
     * The same hazard applies to any future implementor: **call `super`.**
     */
    public onSlotReleased(host: Stuff & Slotted, slotName: string): void {
      const parent = (
        Base.prototype as { onSlotReleased?: (h: Stuff & Slotted, s: string) => void }
      ).onSlotReleased;
      if (typeof parent === 'function') parent.call(this, host, slotName);
      const mode = this.getEngagedMode();
      if (!mode || !mode.getPassthrough()) return;
      const conveyance = mode.getConveyanceMixin();
      if (conveyance && MixinApi.hasMixin(host, conveyance as never)) {
        this.setEngagedMode(null);
      }
    }

    /**
     * Commands the mover itself supplies — locomotion and door
     * interaction. Anything with MobileMixin (Avatar today; NPCs,
     * vehicles in future) automatically gains `go`, `open`, and
     * `close`.
     */
    static commandContributions: CommandContributions = {
      self: [
        'platform/cmd/movement/go.yaml',
        'platform/cmd/movement/sneak.yaml',
        'platform/cmd/movement/run.yaml',
        // ⭐⭐ `walk` — **the third ground pace, and it was afforded by
        // nothing.** `locomotion.md:39-41` calls sneak/walk/run *"the
        // three ground paces"*; two of the three were here and the
        // middle one was not, so a player who followed `sneak.yaml`'s
        // own advice (`set movement.defaultMode sneak`) had no verb to
        // walk a single exit back. `walk.yaml`'s mode row carries
        // `enablementMixin: null` — nothing gates it, nothing conferred
        // it, and `go` was the only way out.
        'platform/cmd/movement/walk.yaml',
        // ⭐ How a body gets through an opening is a mode (size and carrying
        // D20): under a low lintel, on hands and knees. Anybody whose plan
        // lists them may use them anywhere, so the mover confers them.
        'platform/cmd/movement/stoop.yaml',
        'platform/cmd/movement/crawl.yaml',
        'platform/cmd/boundary/open.yaml',
        'platform/cmd/boundary/close.yaml',
        // ⭐⭐ `lock`/`unlock` — **beside open/close, because they are the
        // same gesture at the same object.** Held unafforded by the
        // reachability sweep on purpose: the mixin they targeted was a
        // bolt with no key, so conferring them would have let anybody
        // lock a university's gate. `lib/boundary/Lockable.ts` carries
        // the keyway now and the controllers ask it for a key, so the
        // refusal is diegetic (*you have no key that fits*) rather than
        // *I don't understand 'lock'*.
        'platform/cmd/boundary/lock.yaml',
        'platform/cmd/boundary/unlock.yaml',
        'platform/cmd/author/goto.yaml',
        // ⭐ `teleport` is a MOVEMENT verb and the KERNEL's. Its two
        // universal forks — free movement inside an extent you hold,
        // and the anchored working — depend on no content pack, so it
        // is afforded here beside `go` and `goto` rather than by a
        // travel node. A node adds the ride and the board; it does not
        // grant the verb.
        'platform/cmd/movement/teleport.yaml',
        // The board read and the hop are two shapes of `teleport` (W7a).
        'platform/cmd/movement/teleport-destination.yaml',
      ],
      peers: [],
      environment: [],
    };

    /**
     * Default aliases for the 10 canonical cardinal directions
     * (`NavigationApi.cardinalDirections()`) plus their conventional
     * single/double-letter abbreviations. Every entry expands to
     * `go <the same word>` — `n` is `go n`, never a rewrite to `go
     * north`: the north exit answers to `n` because its own keywords say
     * so (`Exit.getKeywords`, derived and named there). It dispatches
     * through `GoController` and
     * resolves the actor's currently-engaged locomotion mode at run
     * time — so `n` does the right thing whether the actor is
     * walking, swimming, or climbing.
     *
     * Composed onto any host that also composes `AliasMixin` (the
     * collector walks the mixin chain). Hosts without alias support
     * pay no cost. Player-set aliases on the same name win.
     *
     * The cockpit's `<exit>` click emits the full `go <dir>` form
     * for pedagogy; these aliases give keyboard users the short
     * forms they expect from MUD muscle memory.
     */
    static defaultAliases: DefaultAliasEntry[] = [
      { name: 'n', body: 'go n' },
      { name: 'north', body: 'go north' },
      { name: 's', body: 'go s' },
      { name: 'south', body: 'go south' },
      { name: 'e', body: 'go e' },
      { name: 'east', body: 'go east' },
      { name: 'w', body: 'go w' },
      { name: 'west', body: 'go west' },
      { name: 'ne', body: 'go ne' },
      { name: 'northeast', body: 'go northeast' },
      { name: 'nw', body: 'go nw' },
      { name: 'northwest', body: 'go northwest' },
      { name: 'se', body: 'go se' },
      { name: 'southeast', body: 'go southeast' },
      { name: 'sw', body: 'go sw' },
      { name: 'southwest', body: 'go southwest' },
      { name: 'u', body: 'go u' },
      { name: 'up', body: 'go up' },
      { name: 'd', body: 'go d' },
      { name: 'down', body: 'go down' },
      // ⭐ A query alias (naming overhaul D-B7): `here` typed into a slot
      // is `~here`, the place you stand in. Removable: `alias unset --query here`.
      { name: 'here', body: '~here', at: 'query', description: 'The place you stand in' },
    ];

    /**
     * Movement-message templates. Schema-defaulted; player-overridable
     * via the `settings` command on Avatars (which compose
     * EnvironmentMixin); NPCs render at the schema default through
     * `resolveSetting`'s non-Environment fallback. Liquid syntax —
     * see `docs/subsystems/prose.md`.
     */
    static settings: SettingsSchemaEntry[] = [
      {
        key: 'movement.defaultMode',
        type: SettingTypes.String,
        default: 'walk',
        description:
          'Default locomotion mode the `go` command dispatches under ' +
          'when no explicit mode is given — your standing pace. Set it to ' +
          '`sneak` (slow and careful, notices more — avoids traps a ' +
          'careless walk springs), `run` (fast and careless — springs ' +
          'traps a walk avoids), or any locomotion mode. Explicit verbs ' +
          '(`sneak`, `run`, `climb`, …) override per-call.',
      },
      {
        key: 'movement.arrivalCommand',
        type: SettingTypes.String,
        default: 'look',
        description:
          'The command run for you each time you arrive somewhere — what ' +
          'you see of a place by default. `look` (the default), anything ' +
          'else you would type, or empty for nothing. It echoes like any ' +
          'command you run.',
      },
      {
        key: 'messages.movement.departSelf',
        type: SettingTypes.String,
        default: 'You leave {{ toward }}.',
        description: 'Message you see when you leave a room.',
      },
      {
        key: 'messages.movement.departPeers',
        type: SettingTypes.String,
        default: '{{ mover }} leaves {{ toward }}.',
        description: 'Message peers see when you leave a room.',
      },
      {
        key: 'messages.movement.arriveSelf',
        type: SettingTypes.String,
        default:
          'You arrive{% if from %} {{ from }}{% endif %}.',
        description: 'Message you see when arriving in a room.',
      },
      {
        key: 'messages.movement.arrivePeers',
        type: SettingTypes.String,
        default:
          '{{ mover }} arrives{% if from %} {{ from }}{% endif %}.',
        description: 'Message peers see when you arrive in a room.',
      },
      {
        key: 'messages.movement.teleportOutSelf',
        type: SettingTypes.String,
        default: 'The world dissolves around you.',
        description: 'Message you see when teleporting out.',
      },
      {
        key: 'messages.movement.teleportOutPeers',
        type: SettingTypes.String,
        default: '{{ mover }} vanishes.',
        description: 'Message peers see when you teleport out.',
      },
      {
        key: 'messages.movement.teleportInSelf',
        type: SettingTypes.String,
        default: 'You materialize.',
        description: 'Message you see when teleporting in.',
      },
      {
        key: 'messages.movement.teleportInPeers',
        type: SettingTypes.String,
        default: '{{ mover }} appears out of nowhere.',
        description: 'Message peers see when you teleport in.',
      },
      {
        // ⭐ Teach once (alpha-places D8): the first ride through a TPA
        // terminal says what happened, in full; every ride after is the
        // console's chime. Here because the jump is a body's movement and
        // every moving body with settings keeps it — a person and an NPC
        // alike. The ride reads and writes it.
        key: 'hints.tpa-jump',
        type: SettingTypes.Boolean,
        default: false,
        lifetime: 'persistent',
        description:
          'Whether you have ridden a Teleport Authority terminal before. ' +
          'The first ride is described in full; every ride after is the ' +
          "console's chime. `settings unset hints.tpa-jump` to read the " +
          'first one again.',
      },
    ];

    /**
     * ⭐⭐ Traverse an `Exit` — **the one authoritative crossing.** Every
     * mover goes through here: a player's `go`, an NPC brain, a
     * `Journey` leg, a rider carried by its mount. Callers decide WHICH
     * exit and WHICH mode; this decides WHETHER, and does it.
     *
     * The sequence, in order (each step's refusal is RETURNED, never
     * thrown — a refused crossing is an answer, not an error):
     *
     *   1. **gate** — the locomotion cascade (`LocomotionApi
     *      .canTraverseExit`: body plan, posture, the exit's own
     *      `canTraverse` — async, so a ford reads its river and an ice
     *      crossing its sheet right here — enablement, haulage).
     *   2. **the mover's say** — `beforeTraverse(via)`, a witness that may
     *      act and refuse: combat's flee (a parting shot, a pin that
     *      holds you) is the first implementer.
     *   3. **passthrough** — a ride/drive mode hands the crossing to the
     *      conveyance host, which runs its own steps 1–7 under its mode.
     *   4. **engage** — a self-powered crossing runs inside
     *      `LocomotionApi.engageAround` (engaged mode, exertion, limp).
     *   5. **apply** — `exit.applyTraversal`: an exit that handles the
     *      crossing itself (the wardrobe) takes it here.
     *   6. **the places' say** — `canExit` on the source, `canEnter` on
     *      the destination.
     *   7. **the move** — announce, `ContainmentApi.move`, the conveyance
     *      ripple and the tow, then the `on*` witnesses, hazards,
     *      concealment and the arrival sense.
     *
     * `carriedBy` is the conveyance ripple's: a rider moved by its mount
     * skips the cascade and 2–4 (it is carried, not walking), keeping only the exit's own
     * `canTraverse` under the host's mode.
     */
    async traverse(
      this: Stuff & Containable & Mobile,
      exit: Exit,
      mode: string,
      opts?: TraverseOptions,
    ): Promise<TraversalGuard> {
      if (opts?.carriedBy) {
        const guard = await exit.canTraverse(this, mode);
        if (!guard.ok) return guard;
        return crossExit(this, exit, mode);
      }

      await LocomotionApi.preloadActorAnatomy(this);
      const engaged = await LocomotionApi.loadMode(mode);
      const guard = await LocomotionApi.canTraverseExit(
        this,
        exit,
        engaged,
        exit.getDirection(),
      );
      if (!guard.ok) return guard;

      const before = callTraverseHook<TraversalGuard>(this, 'beforeTraverse', [exit]);
      if (before && !before.ok) {
        // A sync hook hands its refusal over unworded; its row words it here.
        const worded =
          before.reason === undefined && before.refusal
            ? await CommandApi.wordReason(before.refusal.reason, before.refusal.facts)
            : null;
        return { mode, ...before, ...(worded ? { reason: worded.line.toString() } : {}) };
      }

      if (engaged.getPassthrough()) {
        const host = LocomotionApi.findConveyanceHost(this, engaged);
        if (!host || !MixinApi.isMobile(host) || !MixinApi.isContainable(host)) {
          return {
            ok: false,
            gate: 'noConveyance',
            mode,
            reason: engaged.refusalFor('noConveyance', exit.getDirection()) ?? `You're not ${mode}ing anything.`,
          };
        }
        return host.traverse(exit, LocomotionApi.resolveHostMode(host).getName());
      }

      // ⭐ The host that enabled it hears of the crossing after the move and
      // its witnesses (cordage D11): a rope at the lip takes its wear here.
      const host = guard.host;
      // The work under way HERE, read before the crossing — after it the body
      // may stand in another scope (a sandbox circle), past a boundary.
      const working = MixinApi.isEngaged(this)
        ? this.getEngagements().filter((e) => (e as Partial<ExerciseActivity>).exercise instanceof Exercise)
        : [];
      const result = await LocomotionApi.engageAround(this, engaged, exit, async () => {
        const crossed = await crossExit(this, exit, mode);
        if (crossed.ok && host) await host.afterEnabledTraverse(this, exit.getDirection(), exit);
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

    /**
     * Instantly move to a container. Default: narrate departure (if
     * the mover had a previous environment) and arrival. Pass
     * `{ silent: true }` to suppress both.
     *
     * `silent: true` is what Login spawning uses — newly-cloned
     * avatars shouldn't be announced as "vanishing" from nowhere or
     * "appearing out of thin air" before a player has even seen the
     * location.
     */
    teleport(destination: Stuff & Container, opts?: TeleportOptions): void {
      const silent = opts?.silent ?? false;
      const self = this as unknown as Stuff;
      /*
       * ⭐⭐ **Coupling does not BLOCK a teleport; it is severed by one.**
       *
       * A hitched hauler and a mounted rider are both *coupled*, and a
       * silent one-sided move would leave the coupling dangling at one
       * end and lying at the other. The first fix was to refuse the
       * teleport outright — which is correct about the data and wrong
       * about the world: it makes the spell feel broken rather than
       * making the wagon feel heavy, and *"you cannot teleport while
       * holding a rope"* is not a rule anybody would write on purpose.
       *
       * ⭐ What actually happens is the honest thing: **you go, and what
       * you were attached to does not.** The hitch slips and the wagon
       * stands where it stood; you leave the saddle behind. Freight
       * still does not teleport — the cost surface is untouched — and
       * nothing is lost, because a parked vehicle vetoes residency
       * eviction (`VehicularMixin`), so it is there when you walk back.
       *
       * ⚠ It is ANNOUNCED, on both sides. A player who teleports away
       * from their wagon and is not told has been robbed by a mechanic;
       * one who is told has made a choice.
       */
      const detached = detachForTeleport(self);
      const previous = (this as unknown as Containable).getContainer();
      if (!silent && previous && detached) {
        // ⚠⚠ `toSelf` THROWS for a non-Sensor actor, and a teleporting
        // mover need not be one — a cart shunted by a script is Mobile
        // and senses nothing. This is the third time this build has hit
        // that edge, so it is guarded rather than assumed: the room is
        // always told, and the mover is told if it can hear.
        const scene = MessageApi.scene(self)
          .topic('act.move')
          .toPeers(Mml.compose`${Mml.actor(self)} slips free of ${detached}.`);
        if (MixinApi.isSensor(self)) {
          scene.toSelf(
            Mml.text(
              `\nYou slip free of ${detached}, and it stays where it stands.\n`,
            ),
          );
        }
        scene.send();
      }
      // ⭐ A narrated jump: the mover reads the caller's one line, said
      // with the departure (or with the arrival when there was nowhere to
      // leave), and neither default self line; the peers' lines stand.
      const narration = opts?.narration;
      if (!silent && previous) {
        const bodies = this.resolveDepartureMessage(previous, undefined);
        this.dispatchMovementScene(narration ? { ...bodies, self: narration } : bodies);
      }
      ContainmentApi.move(this as unknown as Stuff & Containable, destination);
      // D14 — ripple what is ON you. The `traverse` ripple's own shape:
      // walk the immediate slot level, `seen`-deduped, and carry each
      // occupant. Worn gear and a pack are contents and came along with
      // the move itself; a mount's rider and a saddlebag are slot
      // occupants and would otherwise have been left standing.
      if (MixinApi.isSlotted(self)) {
        const seen = new Set<Stuff>();
        for (const [, occupants] of self.getAllOccupants().entries()) {
          for (const occupant of occupants) {
            if (seen.has(occupant)) continue;
            seen.add(occupant);
            // ⚠ Same rule as `traverse`: an occupant already INSIDE the
            // mover is worn or wielded and has moved already.
            if (
              MixinApi.isContainable(occupant) &&
              occupant.getContainer() !== (self as unknown as Stuff)
            ) {
              ContainmentApi.move(occupant, destination);
            }
          }
        }
      }
      if (!silent) {
        const bodies = this.resolveArrivalMessage(destination, undefined);
        const self = narration ? (previous ? undefined : narration) : bodies.self;
        this.dispatchMovementScene({ ...bodies, self });
        // Auto-sense on arrival, same as `traverse`. Fire-and-forget
        // because `teleport` keeps a synchronous signature; failures
        // in the sense (rare — same room rendering) are swallowed.
        void this.autoLookOnArrival().catch(() => {});
        this.autoIntroduceOnArrival();
      }
      if (MixinApi.isSaxonbergClient(self)) self.refreshDisplays();
    }

    /**
     * Compose and dispatch the departure scene. Mover is the Scene
     * actor; `from` is mover's current environment for the duration
     * of this call.
     */
    announceDeparture(from: Stuff & Container, exit?: Exit): void {
      const bodies = this.resolveDepartureMessage(from, exit);
      this.dispatchMovementScene(bodies, exit);
    }

    /**
     * Compose and dispatch the arrival scene. Mover has just been
     * moved into `to` — its environment is now `to`.
     */
    announceArrival(to: Stuff & Container, exit?: Exit, mode?: string): void {
      const bodies = this.resolveArrivalMessage(to, exit);
      this.dispatchMovementScene(bodies, exit, mode);
    }

    /**
     * Fire `sense` on this mover as a forced command. Used after a
     * successful traversal to render the new room, and by the goto
     * verb's raw-move fallback (`-l` flag) when Mobile.teleport's
     * polished path was bypassed.
     *
     * Switched from `look` to `sense` by the senses build so the
     * mover perceives the new room across every channel they
     * possess (vision, hearing, smell, touch, taste) without
     * typing five commands. Existing vision-only rooms render
     * identically because the augmenter's filter ∩ sensorium =
     * vision for any room with no `<sense>` regions authored.
     *
     * No-op for movers that aren't CommandGivers — scripted NPCs
     * can move without auto-sensing. Errors are swallowed: a flaky
     * sense shouldn't fail the movement; the mover already received
     * an arrival narration from `announceArrival`, so the
     * auto-sense is additive context.
     *
     * Resets focus to "here" first when the mover is Focused —
     * bare `sense` is `default: "$focus"`, so without the reset the
     * auto-sense would carry stale drilled focus from the prior
     * room into the new one (typical case: focus was on `widget`,
     * the player walks into a room with no widget, the auto-sense
     * comes up empty).
     */
    async autoLookOnArrival(interactive?: Interactive): Promise<void> {
      const self = this as unknown as Stuff;
      if (!MixinApi.isCommandGiver(self)) return;
      if (MixinApi.isFocused(self)) self.clearFocus();
      try {
        // ⭐ `look`, not `sense` (client-surface D10, #52): arriving shows
        // the room exactly as `look` does — band, notices, presence, the
        // card — so the first view of a place and every later one agree.
        // The connection that is entering, when there is one: the card
        // belongs on THAT session, not the player's first.
        // ⭐ The player's own choice (`movement.arrivalCommand`, default
        // `look`); empty runs nothing. It is a command they chose, so it
        // echoes like one (owner, 2026-11-08).
        const command = (
          ShellApi.resolveSetting<string>(self, 'movement.arrivalCommand') ?? 'look'
        ).trim();
        if (command.length === 0) return;
        await self.forceCommand(command, interactive ? { interactive } : {});
      } catch {
        // Swallow — see jsdoc.
      }
    }

    /**
     * Auto-introduce on arrival — the **player half** of the
     * auto-introduce feature (social NPCs use the `introduces` brain;
     * they have no settings store). A mover who opted in
     * (`social.autoIntroduce`) names themselves to a room that doesn't
     * already know them; any present opted-in occupant likewise
     * introduces to the newcomer. Real recognition via
     * `SoulMixin.introduceSelf`. Best-effort — never breaks movement.
     */
    autoIntroduceOnArrival(): void {
      const self = this as unknown as Stuff;
      const env = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (!env || !MixinApi.isContainer(env)) return;
      const others = [...env.getContents()].filter(
        (o) => o.stuffId !== self.stuffId,
      );
      if (others.length === 0) return;
      const wants = (s: Stuff): s is Stuff & Soul =>
        MixinApi.isSoul(s) &&
        ShellApi.resolveSetting<boolean>(s, 'social.autoIntroduce') === true;
      try {
        // Mover introduces to the room (if anyone here doesn't know them).
        if (
          wants(self) &&
          others.some(
            (o) => !(MixinApi.isBeliefStore(o) && o.recognizes(self)),
          )
        ) {
          self.introduceSelf();
        }
        // Opted-in occupants introduce themselves to the newcomer.
        for (const o of others) {
          if (
            wants(o) &&
            !(MixinApi.isBeliefStore(self) && self.recognizes(o))
          ) {
            o.introduceSelf();
          }
        }
      } catch {
        // Best-effort — a failed introduce must not break movement.
      }
    }

    /**
     * Departure-message resolver. Override in subclasses to change
     * the precedence chain or inject defaults; per-location overrides
     * should go on the location via `getDepartureMessage`.
     */
    protected resolveDepartureMessage(
      from: Stuff & Container,
      exit?: Exit
    ): MovementBodies {
      const self = this as unknown as Stuff;

      // 1. Custom messageOut on the Exit.
      const messageOut = exit?.getMessageOut();
      if (exit && messageOut) {
        // ⭐ The authored line is what OTHERS see ("walker goes down
        // through the water"); the mover is told in the second person,
        // as by every other way (the underwater browser walk: the mover
        // read their own move as a stranger's). `{{ direction }}` is the
        // way taken.
        const fragment = ProseApi.format(messageOut, {
          mover: Mml.actor(self),
          direction: exit.getDirection(),
        });
        return { self: this.defaultDepartureSelf(exit), peers: fragment };
      }

      // 2. Per-location hook with an Exit in hand.
      const fromHook = (from as MovementHookProvider).getDepartureMessage;
      if (exit && typeof fromHook === 'function') {
        const result = fromHook.call(from, self, exit);
        return {
          self: result.self ?? this.defaultDepartureSelf(exit),
          peers: result.peers ?? this.defaultDeparturePeers(exit),
        };
      }

      // 3. Per-location hook for a teleport-out (no Exit).
      const teleportHook = (from as MovementHookProvider).getTeleportOutMessage;
      if (!exit && typeof teleportHook === 'function') {
        const result = teleportHook.call(from, self);
        return {
          self: result.self ?? this.defaultTeleportOutSelf(),
          peers: result.peers ?? this.defaultTeleportOutPeers(),
        };
      }

      // 4. Mobile defaults.
      return {
        self: exit
          ? this.defaultDepartureSelf(exit)
          : this.defaultTeleportOutSelf(),
        peers: exit
          ? this.defaultDeparturePeers(exit)
          : this.defaultTeleportOutPeers(),
      };
    }

    /**
     * Arrival-message resolver. Mirrors `resolveDepartureMessage`.
     */
    protected resolveArrivalMessage(
      to: Stuff & Container,
      exit?: Exit
    ): MovementBodies {
      const self = this as unknown as Stuff;

      const messageIn = exit?.getMessageIn();
      if (exit && messageIn) {
        const fragment = ProseApi.format(messageIn, {
          mover: Mml.actor(self),
          direction: exit.getDirection(),
        });
        return { self: this.defaultArrivalSelf(exit), peers: fragment };
      }

      const toHook = (to as MovementHookProvider).getArrivalMessage;
      if (exit && typeof toHook === 'function') {
        const result = toHook.call(to, self, exit);
        return {
          self: result.self ?? this.defaultArrivalSelf(exit),
          peers: result.peers ?? this.defaultArrivalPeers(exit),
        };
      }

      const teleportHook = (to as MovementHookProvider).getTeleportInMessage;
      if (!exit && typeof teleportHook === 'function') {
        const result = teleportHook.call(to, self);
        return {
          self: result.self ?? this.defaultTeleportInSelf(),
          peers: result.peers ?? this.defaultTeleportInPeers(),
        };
      }

      return {
        self: exit
          ? this.defaultArrivalSelf(exit)
          : this.defaultTeleportInSelf(),
        peers: exit
          ? this.defaultArrivalPeers(exit)
          : this.defaultTeleportInPeers(),
      };
    }

    /**
     * Build the Scene at the right topic and dispatch self + peers
     * frames. Mobile is constrained to Containable bases, so toPeers
     * is always the right broadcast scope (see Vessel rule §7.3 —
     * Containable wins).
     */
    protected dispatchMovementScene(
      bodies: MovementBodies,
      exit?: Exit,
      pace?: string,
    ): void {
      const self = this as unknown as Stuff;
      const topic = exit
        ? 'act.move'
        : 'act.move';
      const scene = MessageApi.scene(self).topic(topic);
      if (pace !== undefined) scene.meta({ pace });

      // toSelf only when the mover is actually a Sensor — a future
      // vehicle that carries passengers might not be.
      if (MixinApi.isSensor(self) && bodies.self) {
        scene.toSelf(bodies.self);
      }
      if (bodies.peers) {
        scene.toPeers(bodies.peers);
      }
      scene.send();
    }

    // ───────── Default body factories ─────────

    protected defaultDepartureSelf(exit: Exit): Mml {
      const tpl = ShellApi.resolveSetting<string>(
        this as unknown as Stuff,
        'messages.movement.departSelf',
      ) ?? '';
      const d = exit.getDirection();
      return ProseApi.format(tpl, { direction: Mml.direction(d), toward: towardPhrase(d) });
    }

    protected defaultDeparturePeers(exit: Exit): Mml {
      const tpl = ShellApi.resolveSetting<string>(
        this as unknown as Stuff,
        'messages.movement.departPeers',
      ) ?? '';
      return ProseApi.format(tpl, {
        mover: Mml.actor(this as unknown as Stuff),
        direction: Mml.direction(exit.getDirection()),
        toward: towardPhrase(exit.getDirection()),
      });
    }

    protected defaultArrivalSelf(exit: Exit): Mml {
      const tpl = ShellApi.resolveSetting<string>(
        this as unknown as Stuff,
        'messages.movement.arriveSelf',
      ) ?? '';
      const dir = arriveDirection(exit);
      return ProseApi.format(
        tpl,
        dir ? { direction: Mml.direction(dir), from: fromPhrase(dir) } : {},
      );
    }

    protected defaultArrivalPeers(exit: Exit): Mml {
      const tpl = ShellApi.resolveSetting<string>(
        this as unknown as Stuff,
        'messages.movement.arrivePeers',
      ) ?? '';
      const dir = arriveDirection(exit);
      const ctx: Record<string, Mml> = {
        mover: Mml.actor(this as unknown as Stuff),
      };
      if (dir) {
        ctx.direction = Mml.direction(dir);
        ctx.from = fromPhrase(dir);
      }
      return ProseApi.format(tpl, ctx);
    }

    protected defaultTeleportOutSelf(): Mml {
      const tpl = ShellApi.resolveSetting<string>(
        this as unknown as Stuff,
        'messages.movement.teleportOutSelf',
      ) ?? '';
      return ProseApi.format(tpl, {});
    }

    protected defaultTeleportOutPeers(): Mml {
      const tpl = ShellApi.resolveSetting<string>(
        this as unknown as Stuff,
        'messages.movement.teleportOutPeers',
      ) ?? '';
      return ProseApi.format(tpl, { mover: Mml.actor(this as unknown as Stuff) });
    }

    protected defaultTeleportInSelf(): Mml {
      const tpl = ShellApi.resolveSetting<string>(
        this as unknown as Stuff,
        'messages.movement.teleportInSelf',
      ) ?? '';
      return ProseApi.format(tpl, {});
    }

    protected defaultTeleportInPeers(): Mml {
      const tpl = ShellApi.resolveSetting<string>(
        this as unknown as Stuff,
        'messages.movement.teleportInPeers',
      ) ?? '';
      return ProseApi.format(tpl, { mover: Mml.actor(this as unknown as Stuff) });
    }
  };
}

/**
 * Resolve the inbound direction for an arrival message. Prefers an
 * explicit `inverse.direction` on the Exit when set; otherwise asks
 * NavigationApi for the canonical inversion of the outbound direction.
 * Returns `undefined` when the topology has no inverse — the bland
 * arrival message is used in that case.
 */
/**
 * Ways named by an adverb, not a place: *You leave downstream*, never
 * "to the downstream" (the river's browser walk).
 */
const ADVERB_WAYS: ReadonlySet<string> = new Set(['upstream', 'downstream', 'across', 'ashore', 'aboard', 'overboard']);

/**
 * ⭐ The way a mover leaves, as a phrase: *to the north*, but *up* and
 * *down* — "You leave to the down" was what a ladder said (found driving
 * the rubber build's flooded substation in a browser).
 */
function towardPhrase(direction: string): Mml {
  if (direction === 'up' || direction === 'down' || direction === 'in' || direction === 'out' || ADVERB_WAYS.has(direction)) {
    return Mml.direction(direction);
  }
  return Mml.compose`to the ${Mml.direction(direction)}`;
}

/**
 * Where an arrival came from, given the way BACK (the inverse exit's
 * direction): back up means you came *from above*, not "from the up".
 */
function fromPhrase(wayBack: string): Mml {
  switch (wayBack) {
    case 'up':
      return Mml.compose`from above`;
    case 'down':
      return Mml.compose`from below`;
    case 'out':
      return Mml.compose`from outside`;
    case 'in':
      return Mml.compose`from inside`;
    default:
      return ADVERB_WAYS.has(wayBack)
        ? Mml.compose`from ${Mml.direction(wayBack)}`
        : Mml.compose`from the ${Mml.direction(wayBack)}`;
  }
}

function arriveDirection(exit: Exit): string | undefined {
  return exit.getInverse()?.getDirection() ?? NavigationApi.invertDirection(exit.getDirection());
}

/**
 * Optional-method dispatcher — uses `typeof === 'function'` so a
 * shadow defining the hook participates without a `MixinApi.hasMixin`
 * pre-check on the host. Mirrors the `MovementHookProvider` precedent
 * already in this file.
 */
/**
 * Steps 5–7 of {@link Mobile.traverse} — apply, the places' vetoes, the
 * move. Module-private so nothing can reach the move without the gates:
 * the only callers are `traverse` itself (inside its engagement) and the
 * carried branch.
 */
/**
 * ⭐ On hands and knees, what you hold goes ahead of you (size and carrying
 * D19/D21): a body moving `prone` with things in its hands is told it
 * pushes them along, and so is the room. Narration, not a verb.
 */
function pushAhead(mover: Stuff & Containable & Mobile, mode: string): void {
  if (LocomotionApi.modeOf(mode)?.getBodyProfile() !== 'prone') return;
  if (!MixinApi.isCarrying(mover)) return;
  const held = mover.heldThings();
  if (held.length === 0) return;
  const words = GrammarApi.joinList(held.map((t) => t.presentationPhrase().definite()));
  const scene = MessageApi.scene(mover)
    .topic('act.move')
    .toPeers(Mml.compose`${Mml.actor(mover)} pushes ${words} ahead.`);
  if (MixinApi.isSensor(mover)) scene.toSelf(Mml.compose`You push ${words} ahead of you.`);
  scene.send();
}

async function crossExit(
  mover: Stuff & Containable & Mobile,
  exit: Exit,
  mode: string,
): Promise<TraversalGuard> {
  // Traversal-application seam (sandbox Decision H): an exit
  // subclass may fully handle the traversal (the wardrobe passage
  // runs the wire-body crossing — nothing material traverses).
  // Consulted BEFORE destination resolution / announcements: a
  // handled traversal has no destination to resolve and no
  // departure to announce (the body stays where it is).
  if (await exit.applyTraversal(mover)) return { ok: true };

  const source = exit.getSource();
  // Lazy-resolve the destination via the singleton cache. For Exits
  // authored with a live ref this is a no-op; for path-only exits
  // it routes through `StuffApi.singleton(path)` which clones if
  // needed.
  const destination = await exit.resolveDestination();

  // Traversal-time fallback for the mutual-exit invariant. Fires
  // only when the source has at least one exit still awaiting
  // verification — typically a neighbor that hadn't loaded when
  // the source's onCreate verifier ran. Settled exits are
  // tracked individually and don't trigger this re-check.
  if (MixinApi.isExitable(source) && source.hasPendingVerification()) {
    source.verifyOutboundExits();
  }

  // ⭐ A held lead's animal is gated in the cascade (`canTraverseExit`,
  // navigation-server D8), so a probe and a crossing refuse alike. Who is
  // led is read here, before anything moves, so they follow below.
  const led = MixinApi.isCarrying(mover) ? mover.ledAnimals() : [];

  // The place-side vetoes: may this mover leave the source, enter the
  // destination? (The mover's own say was `beforeTraverse`, earlier.)
  if (MixinApi.isExitable(source)) {
    const out = vetoGuard(callTraverseHook(source, 'canExit', [mover, exit]), mode);
    if (!out.ok) return out;
  }
  if (MixinApi.isExitable(destination)) {
    const into = await entryGuard(callTraverseHook<EntryVeto>(destination, 'canEnter', [mover, exit]), mode);
    if (!into.ok) return into;
  }

  mover.announceDeparture(source, exit);
  pushAhead(mover, mode);
  ContainmentApi.move(mover, destination);
  mover.announceArrival(destination, exit, mode);

  // Conveyance ripple: anything occupying a slot on the mover
  // (rider in mount:1, saddle on horse with rider, etc.) moves
  // with the host.
  //
  // Mobile occupants `traverse(exit, mode)` so they announce their
  // own arrival ("Joe arrives from the west") and run their normal
  // traversal hooks — and recursively ripple THEIR own slot
  // occupants. The ride/walk message distinction lives in the
  // future locomotion-plurality slate; for v1 the rider produces
  // the same exit message as a normal traverser. A veto on the
  // rider's canTraverse leaves them behind silently rather than
  // tanking the host's traverse.
  //
  // Non-Mobile occupants (a saddlebag fixture, an immobile crash
  // test dummy on a bicycle) fall back to ContainmentApi.move,
  // which carries them silently — the container model.
  //
  // Walk only the immediate level of the mover's slots; nested
  // ripple lives inside the occupant's own traverse() call.
  //
  // ⚠⚠ Only an occupant that stands OUTSIDE the mover rides the
  // ripple. Worn and wielded gear — a cranial implant, a coat, a
  // sword — is in the mover's own contents AND its slot (the
  // worn/wielded contract), and came along with the move itself;
  // rippling it too moved it out of the wearer and into the
  // destination ROOM. Found live: every character left its aether
  // implant on the floor of every room it walked into.
  if (MixinApi.isSlotted(mover)) {
    const seen = new Set<Stuff>();
    for (const [, occupants] of mover.getAllOccupants().entries()) {
      for (const occupant of occupants) {
        if (seen.has(occupant)) continue;
        seen.add(occupant);
        if (
          MixinApi.isContainable(occupant) &&
          occupant.getContainer() === (mover as unknown as Stuff)
        ) {
          continue; // carried, not ridden
        }
        if (MixinApi.isMobile(occupant) && MixinApi.isContainable(occupant)) {
          // Carried, not self-powered: no gate cascade, no flee, no
          // exertion — the host already passed all three.
          const rode = await occupant
            .traverse(exit, mode, { carriedBy: mover })
            .catch((err: Error) => ({ ok: false, reason: err.message }));
          if (!rode.ok) {
            console.warn(
              `conveyance ripple: rider ${occupant.stuffId} ` +
              `failed to traverse with host ${mover.stuffId}: ${rode.reason ?? '?'}`
            );
          }
        } else if (MixinApi.isContainable(occupant)) {
          ContainmentApi.move(occupant, destination);
        }
      }
    }
  }

  // Tow a hitched cart along. The hauler is the mover that actually
  // traverses — for a ridden move that's the conveyance host (the
  // horse), so the cart follows the horse, not the rider. The cart is
  // a room object (not a slot occupant), so this is its own seam, not
  // the slot ripple above; its cargo rides inside it as a unit. No
  // encumbrance is read here — the draft term lives in LoadBearing and
  // the breakaway/terrain gates in LocomotionApi; the raw move stays
  // encumbrance-free.
  if (MixinApi.isHauling(mover)) {
    const hauledCart = mover.getHauledCart();
    if (hauledCart && MixinApi.isContainable(hauledCart)) {
      ContainmentApi.move(hauledCart, destination);
    }
  }

  // ⭐ The led animals follow, each crossing on its own legs — its own
  // announcements, its own hooks, its rope with it. One that cannot now
  // (a gate that changed since the pre-check) stays, and says nothing.
  for (const animal of led) {
    if (!MixinApi.isMobile(animal) || !MixinApi.isContainable(animal)) continue;
    const went = await LocomotionApi.traverseWithDefault(animal, exit).catch(
      (err: Error) => ({ ok: false as const, reason: err.message }),
    );
    if (!went.ok) {
      console.warn(`lead: ${animal.stuffId} did not follow ${mover.stuffId}: ${went.reason ?? '?'}`);
    }
  }

  // Post-move traversal notifications.
  if (MixinApi.isExitable(source)) {
    callTraverseHook(source, 'onExited', [mover, exit]);
  }
  if (MixinApi.isExitable(destination)) {
    callTraverseHook(destination, 'onEntered', [mover, exit]);
  }
  callTraverseHook(mover, 'onTraversed', [exit]);

  // ⭐ (cleanliness D15) Feet carry the ground. Wet earth where you were
  // muddies them; the floor you arrive on takes a share of what is on
  // them. A shop floor soils with what its customers bring in, by this
  // alone — the floor is a fixture and is asked directly, never searched.
  const fromFloor = (MixinApi.isAdornable(source) ? source.getFloor() : null) as Stuff | null;
  if (fromFloor && MixinApi.isFloor(fromFloor)) fromFloor.soilFeetOf(mover);
  const toFloor = (MixinApi.isAdornable(destination) ? destination.getFloor() : null) as Stuff | null;
  if (toFloor && MixinApi.isFloor(toFloor)) toFloor.receiveTraffic(mover);

  // Hazard trigger — the generalization of the lounge glass alley's
  // `onEntered` (that class is retired; this is what replaced it). A trap is
  // self-resolving: each armed traversal-hazard the mover just met
  // (the destination if it's a hazard host, its deployable hazard
  // contents, or the traversed exit itself) decides for itself whether
  // to spring (`resolveTraversal` avoids it when the mover discovered
  // or perceives it, or flies/swims over a ground hazard). Reaching the
  // trap through its `resolveTraversal` *method* honors the inter-Stuff
  // methods-only contract. Fires on walked/ridden/conveyed entry only —
  // teleport arrival uses `autoLookOnArrival`, a different path.
  const hazardSeen = new Set<Stuff>();
  const considerHazard = (cand: Stuff): void => {
    if (hazardSeen.has(cand)) return;
    hazardSeen.add(cand);
    if (MixinApi.isHazard(cand)) cand.resolveTraversal(mover, mode);
  };
  considerHazard(destination as unknown as Stuff);
  if (MixinApi.isContainer(destination)) {
    for (const item of destination.getContents()) {
      considerHazard(item as unknown as Stuff);
    }
  }
  considerHazard(exit as unknown as Stuff);

  // Motion degrades concealment — the observer-side of the care↔speed
  // axis (the shipped `movement.attention.*` self-side's sibling). A
  // hiding mover who crosses gives themselves away by their pace:
  // `sneak` holds, `walk` degrades a band, `run` breaks hiding outright
  // (`movement.concealment.*` → `PerceptionApi.motionExposure`). Applied
  // to the mover's own hidden state (persistent until they re-hide), so
  // the shipped perceive gate resolves the newly-exposed mover
  // per-observer for free.
  if (MixinApi.isHiding(mover) && mover.isHiding()) {
    mover.degradeHide(PerceptionApi.motionExposure(mode));
  }

  // Auto-sense on arrival. Fired through the dispatcher so the
  // resulting Command frame is tagged `forced: true` and `sense`'s
  // `updates_focus: extend` re-anchors the mover's focus chain
  // for the new room (the `clearFocus()` call inside
  // `autoLookOnArrival` resets the chain to "here" first, so
  // extend simply produces "here" again — focus is well-defined
  // on arrival).
  await mover.autoLookOnArrival();
  mover.autoIntroduceOnArrival();
  // The display you can see shows X — and the one you left, no
  // longer. One hook, both directions; the viewer owns its own
  // client state, so the viewer is who re-syncs it (display.md).
  const self: Stuff = mover;
  if (MixinApi.isSaxonbergClient(self)) self.refreshDisplays();
  return { ok: true };
}

function callTraverseHook<T>(
  obj: object,
  name: string,
  args: unknown[]
): T | undefined {
  const fn = (obj as Record<string, unknown>)[name];
  if (typeof fn !== 'function') return undefined;
  return (fn as (...a: unknown[]) => T).apply(obj, args);
}

/**
 * A place's `canEnter` as the crossing's refusal: a worded veto as
 * {@link vetoGuard}, a refusal worded by its row here (the hook is sync).
 */
async function entryGuard(result: EntryVeto | undefined, mode: string): Promise<TraversalGuard> {
  if (!result || result.ok) return { ok: true };
  if (result.reason !== undefined) return vetoGuard(result, mode);
  const worded = await CommandApi.wordReason(result.refusal.reason, result.refusal.facts);
  return {
    ok: false,
    gate: 'veto',
    mode,
    refusal: result.refusal,
    ...(worded ? { reason: worded.line.toString() } : {}),
  };
}

/** A witness's `VetoResult` as the crossing's refusal; `ok` when it said nothing. */
function vetoGuard(result: VetoResult | undefined, mode: string): TraversalGuard {
  if (!result || result.ok) return { ok: true };
  return { ok: false, gate: 'veto', mode, reason: result.reason };
}



/**
 * Sever whatever `mover` is coupled to, and name it for the prose.
 * `null` when it was coupled to nothing.
 *
 * ⭐ Both couplings are one-per-mover by construction — you pull one
 * cart and you sit in one seat — so this severs at most one thing and
 * has one name to report.
 *
 * ⚠ It severs from the MOVER's side only. A cart that is being pulled
 * and a seat that is occupied both keep their own state through their
 * own chokepoints (`unhitch`, `Slotted.vacate`), which is what stops
 * this leaving a half-broken coupling — the exact failure the refusal
 * was protecting against.
 */
function detachForTeleport(mover: Stuff): string | null {
  if (MixinApi.isHauling(mover) && mover.isHitched()) {
    const cart = mover.getHauledCart();
    const name = cart ? cart.getPresentation() : 'the cart';
    if (cart) mover.slipFrom(cart);
    return name;
  }
  // The cart side: a Mobile cart (a boat hauled out) leaves its hauler.
  if (MixinApi.isHaulable(mover)) {
    const hauler = mover.slipHitch();
    if (hauler !== null) return hauler;
  }
  if (MixinApi.isSlottable(mover)) {
    // ⚠ A mover can hold several slots on ONE host (a rider in a seat
    // that also claims a stirrup), so vacate every slot that host holds
    // — the `Slottable` teardown's own shape. One host, one name.
    for (const [host, slotNames] of mover.occupiedSlots().entries()) {
      const name = host.getPresentation();
      for (const slotName of slotNames) host.vacate(slotName, mover);
      return name;
    }
  }
  return null;
}
