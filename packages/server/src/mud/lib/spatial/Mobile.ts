/**
 * MobileMixin — a thing that moves: it passes through a way
 * (`traverse`) and it jumps to a place (`teleport`). Neither says who is
 * acting (#375); a body moving under its own power is the locomotion
 * layer's act, `LocomotionApi.go`, which ends in `traverse`.
 *
 * ⭐ Mobile MOVES; it does not own the movement lines (alpha-places W9).
 * A crossing and a teleport each build a `Move` and hand it to
 * `LocomotionApi.announceDeparture` / `announceArrival`, the one kernel
 * piece every mover calls — a booth, moderation, a river, a fall. The
 * mover reads no line saying that it moved: the new room's look says it.
 *
 * Base-class constraint: the Base must already produce
 * `Stuff & Containable` instances. A mobile thing that cannot be
 * contained is nonsensical.
 */

import { Mixins, type MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from './Container';
import type { Containable } from './Containable';
import type { VetoResult } from '../errors';
import type { EntryVeto } from '../boundary/Exitable';
import type Exit from '../boundary/Exit';
import type { TraversalGuard } from '../boundary/Exit';
import type { Slotted } from '../slot/Slotted';
import type { Slottable } from '../slot/Slottable';
import type { LocomotionMode } from '../../platform/idea/LocomotionMode';
import { MixinApi } from '../../api/mixin';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { PerceptionApi } from '../../api/perception';
import { ContainmentApi } from '../../api/containment';
import { MessageApi } from '../../api/message';
import type { Acquaintance } from '../social/Acquaintance';
import { Mml } from '../../api/mml';
import { CommandApi, type CommandContributions } from '../../api/command';
import type { DefaultAliasEntry } from '../shell/Alias';
import { LocomotionApi } from '../../api/locomotion';
import { Move, type MoveWords } from '../locomotion/Move';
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
/**
 * Options for {@link Mobile.traverse} — the crossing's WORDS, and nothing
 * about who is acting (the act is `LocomotionApi.go`'s). The same shape as
 * {@link TeleportOptions}' `silent` and `cause`.
 */
export interface TraverseOptions {
  /**
   * Say no line: this body is named in somebody else's (a rider in its
   * mount's, a led animal in its leader's — *Wren rides north on a gray
   * mule, leading a pack mule.*). The arrival look still runs.
   */
  silent?: boolean;
  /**
   * The crossing's own words — the CAUSE tier (`Move.cause`), for a body
   * something else moves through a way (thrown out of a fight, taken under
   * by the water). Given, the crossing is announced in them on both sides;
   * absent, the derived line (*Wren walks north.*).
   */
  cause?: MoveWords;
  /** Who moved them, for the cause's `{{ by }}`. Read only with `cause`. */
  by?: Stuff | null;
}

export interface Mobile {
  /**
   * ⭐ The bare crossing — this thing passes through `exit`. Says nothing
   * about who is acting; a refusal is returned, never thrown. A body going
   * under its own power is `LocomotionApi.go`, which ends here.
   */
  traverse(exit: Exit, mode?: string, opts?: TraverseOptions): Promise<TraversalGuard>;
  teleport(destination: Stuff & Container, opts?: TeleportOptions): void;
  /**
   * Fire `look` on this mover as a forced command. Used by the
   * traversal pipeline (after a successful move) and by the goto
   * verb's raw-move fallback (`-l` flag re-fires this when
   * Mobile.teleport's polished path was bypassed). No-op for a
   * mover with no focus (an NPC): the look's target is `$focus`, so
   * only a body that keeps one reads a look. Errors are swallowed: a
   * flaky sense shouldn't fail the movement.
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
   * The mover's own say on its own ACT (`LocomotionApi.go`), after the gates
   * pass and before anything moves — a witness that may act and refuse
   * (combat's flee takes its parting shot here). A mixin implementing it
   * chains the inner one first. Never asked of a bare crossing (a rider, a
   * thrown body): nobody there is leaving of their own accord.
   */
  beforeTraverse(via: Exit): TraversalGuard;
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
   * ⭐ An errand whose walk the world skips (an NPC sent to work, home, the
   * cellar): bystanders read *Tolla leaves.* / *Tolla arrives.*, never the
   * jump's *is gone* / *is suddenly here*.
   */
  errand?: boolean;
  /**
   * What moved them, in its own words — the CAUSE tier (`Move.cause`). A
   * terminal's first ride gives the one line the mover reads (`self`).
   * Ignored when `silent`.
   */
  cause?: MoveWords;
  /**
   * What happens to a hitched cart: `sever` (the default — the hitch
   * slips and the cart stays) or `carry` (it goes with you, still
   * hitched). Only a ride that moves the cart's place too passes `carry`
   * (eternal-city D10, the TPA's plate). A seat is severed either way.
   * A carried cart is said in the move's line (*…, with a handcart*).
   */
  hauling?: 'sever' | 'carry';
}

export function MobileMixin<TBase extends MixinConstructor<Stuff & Containable>>(Base: TBase) {
  class MobileMixin extends Base {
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
      // ⭐ `out` — the way out of anything you are inside: a booth, a stall,
      // a coach, a drop-in room (sanitation D63; the transcript's `> out`).
      { name: 'out', body: 'go out' },
      // ⭐ A query alias (naming overhaul D-B7): `here` typed into a slot
      // is `~here`, the place you stand in. Removable: `alias unset --query here`.
      { name: 'here', body: '~here', at: 'query', description: 'The place you stand in' },
    ];

    /**
     * The mover's movement settings: the standing pace and what runs on
     * arrival. Player-overridable via `settings`; NPCs read the schema
     * default through `resolveSetting`'s non-Environment fallback.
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
    ];

    /**
     * ⭐⭐ **The bare crossing: this thing passes through `exit`** (#375).
     * The Mobile contract is two things — passing through a way, and
     * jumping to a place ({@link teleport}) — and neither says who is
     * acting. A horse, a cart, a thrown body, a body the water moves: any
     * Mobile thing can be carried through a way by this alone.
     *
     * ⭐ A body going under its OWN power — `go`, an NPC's errand, a
     * Journey leg — is the ACT, `LocomotionApi.go`: the mode and the
     * body's gates against it, the mover's `beforeTraverse` (flee), a
     * mount's crossing for its rider, engagement and exertion, the place's
     * `canExit` — and then this. A caller that moves a body somebody else
     * moves (the bum-rush, the water) calls this with the caller's words.
     *
     * The sequence (each refusal RETURNED, never thrown):
     *
     *   1. **the way's say** — `exit.canTraverse` (async: a ford reads its
     *      river, a door its lock) under `mode` (default: the mover's own,
     *      `LocomotionApi.defaultModeFor`).
     *   2. **apply** — `exit.applyTraversal`: an exit that handles the
     *      crossing itself (the wardrobe) takes it here.
     *   3. **the far side's say** — `canEnter` on the destination.
     *   4. **the move** — the departure line (unless `silent`),
     *      `ContainmentApi.move`, the ripple (riders and slot occupants,
     *      the tow, the led), the arrival line (one for the whole party),
     *      then the `on*` witnesses, hazards, concealment and the arrival look.
     *
     * ⚠ **A participant contract, not a public door.** It skips every
     * gate the act runs (the fight's parting shot, a place ban, `canExit`,
     * exertion) and takes caller-written words (`cause`/`by`), so only the
     * code that legitimately moves a body is admitted: the act
     * (`LocomotionLogic`), the bum-rush (`CombatLogic`), the water moving
     * a body through its column (a `WaterPlace`), and a mover carrying
     * what rides in its slots (the ripple — the caller must be the slot
     * host of the body it carries). Anything else goes through
     * `LocomotionApi.go` (the act) or `teleport`.
     */
    @CallSecurity(SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/api/LocomotionLogic#LocomotionLogic'),
      SecurityPolicies.FromModule('/platform/idea/api/CombatLogic#CombatLogic'),
      SecurityPolicies.FromMixin(Mixins.WaterPlace),
      SecurityPolicies.FromMixin(Mixins.Mobile, {
        where: (caller, target) =>
          MixinApi.isSlottable(target as Stuff) &&
          [...(target as Stuff & Slottable).occupiedSlots().keys()].some(
            (host) => host.stuffId === (caller as Stuff).stuffId,
          ),
      }),
    ))
    async traverse(
      this: Stuff & Containable & Mobile,
      exit: Exit,
      mode?: string,
      opts?: TraverseOptions,
    ): Promise<TraversalGuard> {
      const how = mode ?? LocomotionApi.defaultModeFor(this);
      const guard = await exit.canTraverse(this, how);
      if (!guard.ok) return guard;
      return crossExit(this, exit, how, opts);
    }

    /**
     * @hook The mover's say on its own act — see {@link Mobile.beforeTraverse}.
     *   Override and chain `super.beforeTraverse(via)` (or the inner layer's)
     *   first. Default: nothing to say.
     */
    public beforeTraverse(via: Exit): TraversalGuard {
      void via;
      return { ok: true };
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
      const carry = opts?.hauling === 'carry';
      const carried =
        carry && MixinApi.isHauling(self) && self.isHitched() ? self.getHauledCart() : null;
      const detached = carried ? null : detachForTeleport(self);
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
      // ⭐ The jump's lines are built from the move (alpha-places W9): the
      // rooms read *is gone* / *is suddenly here* (or *leaves* / *arrives*
      // for an errand) unless the cause words its own; the mover reads
      // only the cause's own line — the new room's look says the rest.
      const move = new Move({
        mover: self,
        from: previous,
        to: destination,
        errand: opts?.errand === true,
        ...(opts?.cause ? { cause: opts.cause } : {}),
      });
      if (!silent && previous) LocomotionApi.announceDeparture(move);
      ContainmentApi.move(this as unknown as Stuff & Containable, destination);
      // ⭐ A carried cart goes where its hauler went, hitch standing (D10).
      if (carried && MixinApi.isContainable(carried)) {
        ContainmentApi.move(carried, destination);
      }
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
        LocomotionApi.announceArrival(move);
        // Auto-sense on arrival, same as `traverse`. Fire-and-forget
        // because `teleport` keeps a synchronous signature; failures
        // in the sense (rare — same room rendering) are swallowed.
        void this.autoLookOnArrival().catch(() => {});
        this.autoIntroduceOnArrival();
      }
      if (MixinApi.isSaxonbergClient(self)) self.refreshDisplays();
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
     * ⭐ Only a mover who READS a look gets one: a Focused command
     * giver — the player's shell body. The look's target is `$focus`,
     * so a body that keeps no focus (every NPC, `Character`-based)
     * could only decline it (`empty-result[target]` — 583 in one drive
     * world after W9 sent every errand through here); it learns where
     * it is from its brain, not a transcript. Errors are swallowed: a flaky
     * sense shouldn't fail the movement. ⭐ This look IS how the mover
     * learns where they are — no line tells them they moved (alpha-places
     * W9) — so every path that changes a player's room ends in it.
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
      if (!MixinApi.isCommandGiver(self) || !MixinApi.isFocused(self)) return;
      self.clearFocus();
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
     * `AcquaintanceMixin.introduceSelf`. Best-effort — never breaks movement.
     */
    autoIntroduceOnArrival(): void {
      const self = this as unknown as Stuff;
      const env = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (!env || !MixinApi.isContainer(env)) return;
      const others = [...env.getContents()].filter(
        (o) => o.stuffId !== self.stuffId,
      );
      if (others.length === 0) return;
      const wants = (s: Stuff): s is Stuff & Acquaintance =>
        MixinApi.isAcquaintance(s) &&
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
  }
  return MobileMixin;
}

/**
 * Steps 2–4 of {@link Mobile.traverse} — apply, the far side's veto, the
 * move. Module-private so nothing can reach the move without the way's
 * say: the only caller is `traverse`, after `exit.canTraverse`.
 */
async function crossExit(
  mover: Stuff & Containable & Mobile,
  exit: Exit,
  mode: string,
  /** The crossing's words ({@link TraverseOptions}): silent, or the cause's. */
  words?: TraverseOptions,
): Promise<TraversalGuard> {
  const spoken = words?.silent !== true;
  // Traversal-application seam (sandbox Decision H): an exit
  // subclass may fully handle the traversal (the wardrobe passage
  // runs the wire-body crossing — nothing material traverses).
  // Consulted BEFORE destination resolution / announcements: a
  // handled traversal has no destination to resolve and no
  // departure to announce (the body stays where it is).
  const source = exit.getSource();
  if (await exit.applyTraversal(mover)) {
    // ⭐ An exit that moved the body itself (swept off a ford, landed
    // downstream) said its own words; the look is still how the body
    // learns where it is (W9). A crossing that moved nobody (the wardrobe)
    // shows nothing new.
    if (spoken && (mover.getContainer() as Stuff | null) !== (source as Stuff)) await mover.autoLookOnArrival();
    return { ok: true };
  }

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

  // The far side's veto: may this thing come in (one body at a time in a
  // booth)? ⭐ The source's `canExit` is NOT asked here: it is a place's say
  // on a body LEAVING OF ITS OWN ACCORD (the water's *swim for it*), so the
  // act asks it (`LocomotionApi.go`). A body the water carries out of itself,
  // or a fight throws out, is not leaving — it is moved (#375).
  if (MixinApi.isExitable(destination)) {
    const into = await entryGuard(callTraverseHook<EntryVeto>(destination, 'canEnter', [mover, exit]), mode);
    if (!into.ok) return into;
  }

  // ⭐ One line for the whole party, built from the move (alpha-places W9):
  // the departure before anything moves, the arrival once the riders, the
  // cart and the led are all across.
  const move = spoken
    ? new Move({
      mover, from: source, to: destination, way: exit, mode,
      ...(words?.cause ? { cause: words.cause } : {}),
      ...(words?.cause && words.by ? { by: words.by } : {}),
    })
    : null;
  if (move !== null) LocomotionApi.announceDeparture(move);
  ContainmentApi.move(mover, destination);

  // Conveyance ripple: anything occupying a slot on the mover
  // (rider in mount:1, saddle on horse with rider, etc.) moves
  // with the host.
  //
  // Mobile occupants are carried through by the bare crossing (`traverse`,
  // `silent`), so they run their normal traversal hooks — and recursively ripple THEIR own slot
  // occupants — but say no line: the mount's line names its rider
  // (*Wren rides north on a gray mule*). A veto on the rider's
  // canTraverse leaves them behind silently rather than tanking the
  // host's traverse.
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
          // Carried, not self-powered: the bare crossing, no act — no gate
          // cascade, no flee, no exertion; the host's act passed all three.
          const rode = await occupant
            .traverse(exit, mode, { silent: true })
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

  // ⭐ The led animals follow, each by its OWN act (`LocomotionApi.go`) — its
  // own gates and hooks, its exertion, its rope with it — and said in the
  // leader's line (*…, leading a pack mule.*), so its crossing is `silent`.
  // One that cannot now (a gate that changed since the pre-check) stays,
  // and says nothing.
  for (const animal of led) {
    if (!MixinApi.isMobile(animal) || !MixinApi.isContainable(animal)) continue;
    const went = await LocomotionApi
      .go(animal, exit, undefined, { silent: true })
      .catch((err: Error) => ({ ok: false as const, reason: err.message }));
    if (!went.ok) {
      console.warn(`lead: ${animal.stuffId} did not follow ${mover.stuffId}: ${went.reason ?? '?'}`);
    }
  }

  if (move !== null) LocomotionApi.announceArrival(move);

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

  // ⭐ (sanitation D147) The commons, asked at the crossing with what is
  // already in hand — never a contents scan, never a place's method. The
  // floor arrived on: somebody's dirt left on it is FOUND by whoever walks
  // in (`noteFoundBy`, which reads the place's house rules only then).
  // Outside `receiveTraffic`, whose early returns are about tracking dirt
  // in, not finding it. A stall finds its own (`Booth.onEntered`); an open
  // toilet is found by its next user (`Toilet.take`, Q3).
  if (toFloor && MixinApi.isSoilable(toFloor) && toFloor.hasLeftBy()) {
    void toFloor.noteFoundBy(mover).catch((err: unknown) => console.error('commons: an arrival was not read', err));
  }
  // The body arriving, against what the house rules say of shoes.
  if (MixinApi.isHygienic(mover)) {
    void mover.noteEntered(destination).catch((err: unknown) => console.error('commons: an arrival was not read', err));
  }
  // …and the body leaving: its own restroom dirt walked out on its hands,
  // unwashed, past a basin (D157 — asked here, beside the feet, rather than
  // on the mover's `onTraversed` chain).
  if (MixinApi.isHygienic(mover) && mover.carriesOwnDirtOnHands()) {
    void mover.noteLeftUnwashed(source).catch((err: unknown) => console.error('commons: a departure was not read', err));
  }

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
  // One step, one fall: a body its own step put down meets nothing more.
  let down = false;
  const considerHazard = (cand: Stuff): void => {
    if (down || hazardSeen.has(cand)) return;
    hazardSeen.add(cand);
    if (MixinApi.isHazard(cand)) down = cand.resolveTraversal(mover, mode);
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
