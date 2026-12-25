/**
 * Bonded — ⭐⭐ **an animal that can be won over, and whose opinion of you
 * is its own.**
 *
 * The bond is not a new number. It is the product of two things that
 * already shipped, and saying so is the whole design:
 *
 * ```
 *   bondWith(you) = (its REGARD for you / 100) × its HANDLING
 *                    └ the belief store ┘        └ the temperament axis ┘
 * ```
 *
 * ⭐ **Regard is the memory of you; handling is how tractable it is.**
 * Regard does *not* decay — an animal that loved you remembers it — and
 * handling does, to a species floor. So an animal you abandon and come
 * back to has not forgotten you and is *harder to work with*: **it
 * becomes difficult, not feral.** That asymmetry is why cooling needed no
 * mechanism of its own; it was already in the tree, in the right shape,
 * on the wrong side of an unbuilt bond.
 *
 * ⚠ **It requires `BeliefStoreMixin` and `HandlingMixin` beneath it**,
 * composed as SIBLINGS on the same host and never nested inside each
 * other (the `Handled`/`Handling` lesson: nesting one mixin in another
 * makes the inner one's absence a type error at a site that cannot
 * explain itself). It narrows to both with `MixinApi` inside, so a host
 * that composes it without them degrades to "no bond" rather than
 * throwing.
 *
 * ⚠⚠ **Not on `Creature`.** A wolf must be able to *not apply*: the
 * species dials are nullable precisely so that "not in this conversation"
 * is a state an author can express, and putting the bond on every body
 * would make every body bondable and the dials decorative.
 *
 * What it adds beyond the arithmetic: where home is and how home moves
 * (a place identity, three fed days), whether it is waiting where you
 * left it, who it has followed home, the five verbs it affords, and the
 * bearing line a viewer reads on `look`.
 */

import { WorldClockApi } from '../../api/worldclock';
import { ExecutionContextApi } from '../../api/execution-context';
import { NarrativeApi } from '../../api/narrative';
import type { MixinConstructor, FieldMeta } from '../mixin';
import { NameTakingMixin } from '../description/NameTaking';
import type { EvictionContext, Stuff } from '../stuff/Stuff';
import type { VetoResult } from '../errors';
import { MixinApi } from '../../api/mixin';
import { AccessApi } from '../../api/access';
import type { FeedingStyle } from '../species/Tractability';
import type { MarkupAugmenter } from '../../api/mml';
import type { CommandContributions } from '../../api/command';
import { BulkableApi } from '../../api/bulk';
import { StuffApi } from '../../api/stuff';
import { PersistableApi } from '../../api/persistable';
import { PlayerApi } from '../../api/player';
import { SecurityApi } from '../../api/security';
import { MessageApi } from '../../api/message';
import type { Named, NameRefusal, NameTaken } from '../description/Named';
import { METABOLIC_DEFAULTS } from '../metabolism/Metabolic';

/**
 * ⭐ The dials, as documented module constants rather than fields.
 *
 * They are the build's opinion about pacing, not the author's about a
 * species — the species dials (`handlingRange`, `biddability`) are the
 * per-animal knobs, and these are the shape of the curve they ride.
 * Promoting one to a field is how a slate turns into a settings sprawl.
 */
/** Handling band at or above which a hand is permitted at all. */
export const TOUCH_BAND = 'wary';
/** Bond at or above which an animal will follow you out of a room. */
export const FOLLOW_BOND = 0.5;
/** Bond at or above which an animal may be named — it has chosen you. */
export const NAME_BOND = 0.6;
/** Regard credited for food taken from the hand — the strongest ordinary act. */
export const HAND_FEED_REGARD = 10;
/**
 * ⭐ Food from a bowl credits NOBODY. Filling a dish is care and it keeps
 * the animal alive and it moves where home is — but it is not a
 * relationship, and an animal cannot tell whose hand filled it. The one
 * thing you cannot delegate is attention.
 */
export const FEEDER_REGARD = 0;
/** Distinct game days of feeding in one room before home moves there. */
export const HOME_DAYS = 3;
/**
 * Satiation at or above which an animal is in surplus and turns food
 * down. Mirrors `METABOLIC_DEFAULTS.FLESH_SURPLUS_AT` — the level above
 * which intake is genuinely surplus rather than maintenance.
 */
export const SURPLUS_SATIATION = 70;
/**
 * How many places back an animal remembers. ⚠ A cap, not a tuning knob:
 * unbounded memory would make a week-lost animal better at getting home
 * than one that stepped out this morning.
 */
export const TRAIL_LENGTH = 16;

/**
 * ⭐⭐ **What a meal you did not hand over is worth.**
 *
 * Quality for the `handle` curve when an animal eats from a bowl or off
 * the ground — a quarter of what a hand is worth, and **no regard at
 * all**.
 *
 * The asymmetry IS the design. Feeding an animal makes it less **afraid**
 * of you; it does not make it **fond** of you. Those are the bond's two
 * factors and they are earned differently: proximity and routine buy
 * tractability, only a hand buys affection. So *the floor stays delegable
 * and the bond does not* — a friend who keeps the dish filled while you
 * are away keeps your cat alive and approachable and wins none of it.
 *
 * ⚠⚠ **Without this rung the ladder had no bottom.** The cat ships at
 * `handling 0.25` (flighty); `pet` refuses below `wary` (0.40); `offer`
 * below the band set the food down and returned before crediting
 * anything; and `KeptAnimal` composes no `HandledMixin`, so ranching's
 * `handle` verb cannot reach it. Handling could only DECAY. **The cat was
 * untameable** — the one thing the build exists for — and every suite was
 * green, because the collie ships at 0.55 and was already over the line.
 */
export const FEED_HANDLING_QUALITY = 0.25;
/**
 * Satiation below which an animal is HUNGRY enough to ask — to go to
 * whoever is present and make it known. Below `SURPLUS_SATIATION` it
 * will eat; below this it will beg.
 */
export const HUNGRY_SATIATION = 40;
/**
 * The regard at which an animal treats a person as KNOWN — a wary one will
 * eat with them in the room, take from their hand, come to them. One
 * hand-feed while hungry, or two while half-full.
 */
export const TRUSTED_REGARD = 10;
/**
 * How long a held-out hand takes before a cautious animal comes to it. The
 * offer is an engagement on the OFFERER for this long: keep still, and it
 * comes; move, and it does not.
 */
export const APPROACH_MS = 6_000;
/**
 * ⭐ Satiation an UNKEPT animal is born at. A stray is thin because it is
 * hungry; a body seeded at full and then guarded from ever reconciling
 * (the `feeds` brain's guard — an unstamped animal reads no metabolism
 * while nothing is there to eat) would be a thin cat that never wants a
 * meal, and the ladder's bottom rung — leave food, step back, it eats —
 * would never be reachable on the lane. `reserves` is engine-written, so
 * the row cannot say this; the class does. A kept animal restores its
 * own reserves from its record over this.
 */
export const BORN_HUNGRY_SATIATION = 30;
/** One mouthful, shared with the `eat` verb so a meal is a meal. */
const EAT_PORTION_LITRES = METABOLIC_DEFAULTS.EAT_PORTION_LITRES;

/**
 * ⭐⭐ **How keen a nose has to be to catch what is wrong with food.**
 *
 * Contaminated food is the SILENT population: nothing renders it,
 * nothing smells of it to a person, and a spoiled thing and a poisoned
 * thing look identical. An animal's nose is the one instrument in the
 * game that reads it — and only some animals, only some of the time.
 *
 * ⚠ `dull` never catches it, at any load. That is the design: a dog
 * eating something that will hurt it is a thing that happens, and the
 * refusal and the acceptance must be indistinguishable to the person
 * holding it out. **You never learn whether it refused because it
 * wasn't hungry or because it knew.**
 */
const NOSE_THRESHOLD: Record<string, number | null> = {
  keen: 0.1,
  normal: 0.35,
  dull: null,
  none: null,
};

/**
 * Why an animal did not eat. ⚠ Every one of these renders as the SAME
 * behaviour to the player — the reason is for the code, never the prose.
 */
export type FoodRefusal = 'not-edible' | 'not-hungry' | 'turned' | 'sensed-bad';

/**
 * ⭐⭐ **How an animal answers a held-out hand** — the appraisal, and it is
 * a closed vocabulary of things it DOES, not a number. Deterministic from
 * two things the engine already measures (its handling band, its regard
 * for this person) and the species' feeding rungs; never a roll.
 *
 * - `hand` — takes it from your hand, now.
 * - `approach` — comes to you if you hold still (`APPROACH_MS`); the
 *   taming scene, and the rung every kept animal was tamed on.
 * - `after-you-go` — you set it down; it eats when nobody it distrusts
 *   is standing over it.
 *
 * Whether it would eat the food AT ALL is `wouldEat`'s — a separate
 * question with a separate one-sentence answer, so a refusal never
 * says which.
 */
export type OfferRung = 'hand' | 'approach' | 'after-you-go';

/** The three sentences an animal's bearing says toward the viewer. */
const BOND_PHRASE = {
  off: 'It moves off as you look at it.',
  holds: 'It holds its ground and watches you.',
  comes: 'It comes to you.',
} as const;

/**
 * The bearing line: how this animal is with people, and how it is with
 * YOU. ⭐ Band words and no number — a keeper reads an animal, they do
 * not read a stat, and the second sentence is per-viewer because the
 * whole point is that it feels differently about different people.
 */
function bondAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (!MixinApi.isBonded(host) || host.isDestroyed()) return text;
  const lines: string[] = [];
  if (MixinApi.isHandling(host)) lines.push(host.handlingPhrase());
  const asking = host.askingOf();
  if (asking && !asking.isDestroyed()) {
    lines.push(
      asking === viewer
        ? 'It is at your feet, looking up at you.'
        : `It is at ${asking.getPresentation()}'s feet, looking up.`,
    );
  }
  if (viewer) {
    const bond = host.bondWith(viewer);
    lines.push(
      bond >= FOLLOW_BOND
        ? BOND_PHRASE.comes
        : bond >= 0.15
          ? BOND_PHRASE.holds
          : BOND_PHRASE.off,
    );
  }
  if (!lines.length) return text;
  const line = lines.join(' ');
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

export interface Bonded {
  /**
   * ⭐ `person` pets it (tropes D21/W4): it is handled, it is off duty if it
   * was told to stay, and the matcher hears comfort given. What petting
   * means to the animal is a trope's reading (*Pet the Dog*). Gated on the
   * bond by the caller; `person` must be the one acting.
   */
  pettedBy(person: Stuff): void;
  /** `[0,1]` — regard × handling. See the class doc. */
  bondWith(person: Stuff): number;
  /** Would it do what `person` asks? Deterministic; never a roll. */
  wouldComply(person: Stuff): boolean;
  /** Where it goes when nobody is keeping it — a place identity. */
  getHome(): string;
  setHome(value: string): void;
  /** Is it holding position where it was told to? */
  isWaiting(): boolean;
  setWaiting(value: boolean): void;
  /** Identity paths of people it has followed home at least once. */
  getFollowedKeys(): readonly string[];
  /** Record that `person` was followed home — the naming gate. */
  rememberFollowed(person: Stuff): void;
  /** Credit a meal eaten in `placeId` toward moving home there. */
  creditHomeCandidate(placeId: string, gameDay: number): void;
  /** The place key a container is known by as a home — see {@link Bonded.homeKeyOf}. */
  homeKeyOf(container: Stuff): string;
  /** ⭐ The naming gate: has it chosen `person`? Either route home counts. */
  hasChosen(person: Stuff): boolean;
  /** The places it has been since it was last home, oldest first. */
  getTrail(): readonly string[];
  /** Note where it is now. Revisiting a remembered place rewinds to it. */
  rememberPlace(placeId: string): void;
  /** Is `food` food at all to it? A fact of the material, anybody's to know. */
  canEat(food: Stuff): boolean;
  /**
   * Would it eat `food` now? ⚠ A boolean on purpose (controller-liquidity
   * C49): WHY it would not is the animal's and never leaves it — a
   * not-hungry dog and one that smelled the rot look the same.
   */
  wouldEat(food: Stuff): boolean;
  /** Eat it. Credits `offerer` when it came from a hand. */
  eatFood(food: Stuff, offerer: Stuff | null): Promise<boolean>;
  /** Does this animal's species feed by `style`? */
  feedsBy(style: FeedingStyle): boolean;
  /** Will it take food from a held-out hand — the `hand` rung, or the `surface` one. */
  takesFromHand(): boolean;
  /** How it answers `person`'s held-out hand. See {@link OfferRung}. */
  offerRung(person: Stuff): OfferRung;
  /** Is it hungry enough to ask? (`HUNGRY_SATIATION`) */
  isHungry(): boolean;
  /**
   * Would it eat off the ground with these people in the room? A steady
   * animal eats in front of anyone; a wary one only among people it knows.
   */
  feelsSafeToEatAmong(present: readonly Stuff[]): boolean;
  /** Who it is currently asking for food, if anyone. Transient. */
  askingOf(): Stuff | null;
  /** Set (or clear) who it is asking. Returns true if that CHANGED. */
  setAskingOf(person: Stuff | null): boolean;
}

export function BondedMixin<TBase extends MixinConstructor>(Base: TBase) {
  class BondedMixin extends NameTakingMixin(Base) implements Bonded {
    static _mixinName = 'BondedMixin';

    /** The bearing line a viewer reads on `look`. */
    static markupAugmenters: MarkupAugmenter[] = [bondAugmenter];

    /**
     * ⭐⭐ The verbs are afforded by the ANIMAL, to whoever is standing
     * beside it — a static on the mixin, so `KeptAnimal` and ranching's
     * `WorkingAnimal` both confer them and neither shadows the other.
     * ⚠ A row's `commandContributions:` is dead silently; this is the
     * live seam.
     */
    static commandContributions: CommandContributions = {
      peers: [
        'platform/cmd/social/people/pet.yaml',
        'platform/cmd/social/speech/call.yaml',
        'platform/cmd/social/people/stay.yaml',
        'platform/cmd/social/people/name.yaml',
        'platform/cmd/inventory/offer.yaml',
      ],
    };

    static fieldMeta: FieldMeta = {
      home: { persistent: true, authorable: true },
      trail: { persistent: true },
      waiting: { persistent: true },
      followedKeys: { persistent: true },
      homeCandidate: { persistent: true },
      homeCandidateDays: { persistent: true },
      homeCandidateLastDay: { persistent: true },
      homeEarnedDay: { persistent: true },
    };

    /** Where it returns to. A `PersistableApi.placeIdOf` string. */
    public home = '';
    /**
     * ⭐⭐ **How it knows the way back** — the places it has been since it
     * was last home, oldest first, so `trail[0]` is the closest thing to
     * home it remembers.
     *
     * This is memory, not navigation, and the difference is the whole
     * point: **an animal finds its way home because it knows the way.**
     * A graph search would hand a cat carried across the city an optimal
     * route through streets it has never seen, which is a satnav rather
     * than a cat — and it would quietly make *lost* impossible.
     */
    public trail: string[] = [];
    /** Told to stay: `follows` and `homes` both honour it. */
    public waiting = false;
    /** Who it has followed home — the gate on being allowed to name it. */
    public followedKeys: string[] = [];
    /** Who it is asking for food. Transient — a live ref, never persisted. */
    private _askingOf: Stuff | null = null;
    /** The room it is being fed in, and how many distinct days so far. */
    public homeCandidate = '';
    public homeCandidateDays = 0;
    public homeCandidateLastDay = -1;
    /**
     * The game day `home` last MOVED by being fed there — `-1` while home
     * is only the seeded birthplace. ⭐ The second naming gate (fishing
     * D10): an animal that cannot follow you home can still choose you
     * by being kept — and `home !== ''` alone cannot mean that, because
     * every animal is born with one.
     */
    public homeEarnedDay = -1;

    public bondWith(person: Stuff): number {
      const self = this as unknown as Stuff;
      if (!person) return 0;
      if (!MixinApi.isBeliefStore(self) || !MixinApi.isHandling(self)) return 0;
      const regard = self.regardFor(person);
      // ⚠ Only affection counts toward a bond. An animal that dislikes
      // you is not "negatively bonded" — it is unbonded, and the verbs
      // that gate on the bond must refuse identically either way.
      const affection = regard <= 0 ? 0 : Math.min(1, regard / 100);
      return affection * self.getHandling();
    }

    /**
     * ⭐ Deterministic, and that is a rule rather than a convenience:
     * `docs/uncertainty.md` bans **resolutional** randomness — you may
     * roll to decide what the world IS, never what your action DID. If
     * calling the cat were a dice roll, the player would learn nothing
     * about the cat by calling it.
     *
     * A cat at `biddability 0.1` never reaches the threshold however
     * devoted it is; a collie at `0.9` complies once well bonded. ⚠ A
     * species that declares no biddability is not askable at all —
     * absent is *not in this conversation*, not "average".
     */
    public wouldComply(person: Stuff): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return false;
      const species = self.getSpecies();
      const biddability = MixinApi.hasTractability(species) ? species.getBiddability(self.getVariant()) : null;
      if (biddability === null || biddability === undefined) return false;
      return biddability * this.bondWith(person) >= 0.5;
    }

    /**
     * ⭐ **Home is seeded from where it was born**, once, and only when
     * nothing authored one. A stray's home is the lane it appeared on;
     * the collie's is the farm. After that it moves only by being fed
     * somewhere else for days — see {@link creditHomeCandidate}.
     *
     * ⚠ Chains super first: `Behaved.onCreate` wires the brains, and
     * a brain that fires before home exists would read `''` and treat the
     * animal as having nowhere to go.
     */
    public async onCreate(context?: unknown): Promise<void> {
      await super.onCreate(context);
      const self = this as unknown as Stuff;
      // ⭐ The SPECIES WARM left this hook 2026-10-01, and the reasoning
      // is the hydration build's central one: warming a shared, lazily
      // loaded reference row is not hydration. It is kind B — somebody
      // ELSE's row, read by path, idempotent, with no capture side and
      // nothing remembered about this instance. `SpeciesApi.preloadAnatomy`
      // already had nine callers doing exactly that beside the reads that
      // need it, and this was the tenth pretending to be a lifecycle.
      //
      // ⚠ It is now called by each verb and brain that is about to read a
      // dial (`offer`, `call`, `stay`, `pet`, the `feeds` brain) — the
      // nine-caller precedent. The hazard it was added for is real and
      // unchanged: `getSpecies()` is a live-only lookup, so an unwarmed
      // read answers ABSENT, and absent means *not in this conversation* —
      // a refusal shape that passes every refusal-shaped assertion. Found
      // live: `offer` to a cat answered `no-hand-rung`.
      // Born hungry, if nobody keeps it yet (`BORN_HUNGRY_SATIATION`). A
      // restore overwrites this from the record, so a kept animal comes
      // back as fed as it was.
      if (
        MixinApi.isReserved(self) &&
        !(MixinApi.isChattel(self) && self.isStamped())
      ) {
        const satiation = self.getReserve('satiation');
        if (satiation) {
          const level = satiation.current.rawValue();
          if (level > BORN_HUNGRY_SATIATION) {
            self.adjustReserve(
              'satiation',
              satiation.current.scale((BORN_HUNGRY_SATIATION - level) / level),
            );
          }
        }
      }
      if (this.home) return;
      if (!MixinApi.isContainable(self)) return;
      const room = self.getContainer();
      if (!room) return;
      this.home = this.homeKeyOf(room);
    }

    /**
     * ⭐ Whether this animal's species has a given feeding rung — the
     * hand, the ground, or a kind of vessel. ⚠ `false` for a species
     * declaring none: absent is *not in this conversation*, the same
     * rule the other two dials follow.
     */
    public feedsBy(style: FeedingStyle): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return false;
      const species = self.getSpecies();
      return MixinApi.hasTractability(species) && species.feedsBy(style);
    }

    /**
     * See {@link OfferRung}. The two factors are the bond's two factors:
     * handling says how it is with PEOPLE, regard says how it is with
     * YOU — and each can stand in for the other one rung. A steady animal
     * takes from any hand; a wary one from a hand it knows; a flighty one
     * comes to a hand it knows if that hand keeps still. Somebody who has
     * made it ill (regard below zero) is a stranger again, whatever the
     * band. Species-shaped through `handlingRange`: a canary's ceiling
     * never reaches `steady`, and a species with no `hand` rung answers
     * `after-you-go` to everyone — a hopper bird does not eat from hands.
     */
    /**
     * ⭐ The hand rung, or the water's version of it: a fish that comes
     * up to the surface for what a hand drops is taking from the hand
     * as surely as a cat is. `surface` is a rung and not a vessel kind,
     * so nothing about feeders changes.
     */
    public takesFromHand(): boolean {
      return this.feedsBy('hand') || this.feedsBy('surface');
    }

    public offerRung(person: Stuff): OfferRung {
      const self = this as unknown as Stuff;
      if (!this.takesFromHand()) return 'after-you-go';
      if (!MixinApi.isHandling(self)) return 'after-you-go';
      const regard = MixinApi.isBeliefStore(self) ? self.regardFor(person) : 0;
      if (regard < 0) return 'after-you-go';
      const known = regard >= TRUSTED_REGARD;
      if (self.handlingAtLeast('steady')) return 'hand';
      if (self.handlingAtLeast('wary')) return known ? 'hand' : 'approach';
      if (self.handlingAtLeast('flighty') && known) return 'approach';
      return 'after-you-go';
    }

    public isHungry(): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isReserved(self)) return false;
      const satiation = self.getReserve('satiation');
      return !!satiation && satiation.current.rawValue() < HUNGRY_SATIATION;
    }

    /** `[0,1]` — how far below surplus it is, read BEFORE a meal lands. */
    private needDeficit(): number {
      const self = this as unknown as Stuff;
      if (!MixinApi.isReserved(self)) return 1;
      const satiation = self.getReserve('satiation');
      if (!satiation) return 1;
      const level = satiation.current.rawValue();
      return Math.max(0, Math.min(1, (SURPLUS_SATIATION - level) / SURPLUS_SATIATION));
    }

    /**
     * ⭐ The step-back rule, as a mechanism rather than a sentence. "It
     * waits until you step back" was prose over a brain that ate on
     * cadence with you standing over it. Now: below `steady`, it eats off
     * the ground only when every person in the room is one it knows.
     */
    public feelsSafeToEatAmong(present: readonly Stuff[]): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isHandling(self) || self.handlingAtLeast('steady')) {
        return true;
      }
      if (!MixinApi.isBeliefStore(self)) return present.length === 0;
      return present.every((p) => self.regardFor(p) >= TRUSTED_REGARD);
    }

    public askingOf(): Stuff | null {
      if (this._askingOf?.isDestroyed()) this._askingOf = null;
      return this._askingOf;
    }

    public setAskingOf(person: Stuff | null): boolean {
      const before = this.askingOf();
      if (before === person) return false;
      this._askingOf = person;
      return true;
    }

    public getTrail(): readonly string[] {
      return this.trail;
    }

    /**
     * Note where it is standing.
     *
     * ⭐ Revisiting a remembered place **rewinds** the trail to it rather
     * than appending — walk in a circle and the loop is forgotten,
     * because you did not really go anywhere. Arriving home clears it
     * outright: there is nothing to find your way back from.
     *
     * ⚠ Capped. A memory that grew without bound would make an animal
     * that has wandered for a week better at getting home than one that
     * stepped out this morning, which is backwards.
     */
    public rememberPlace(placeId: string): void {
      if (!placeId) return;
      if (placeId === this.home) {
        this.trail = [];
        return;
      }
      const seen = this.trail.indexOf(placeId);
      if (seen >= 0) {
        this.trail = this.trail.slice(0, seen + 1);
        return;
      }
      this.trail = [...this.trail, placeId].slice(-TRAIL_LENGTH);
    }

    public getHome(): string {
      return this.home;
    }
    public setHome(value: string): void {
      this.home = value;
    }
    public isWaiting(): boolean {
      return this.waiting;
    }
    /** See {@link Bonded.pettedBy}. */
    public pettedBy(person: Stuff): void {
      AccessApi.requireActor(person);
      const self = this as unknown as Stuff;
      if (MixinApi.isHandling(self)) self.handle(0.5);
      // Being greeted releases a stay: you came back, so it is off duty.
      this.setWaiting(false);
      this.provided(person, 'comfort', false, this.needDeficit());
    }

    /**
     * ⭐ Hand the matcher the care it was given (tropes D13: `provide`) —
     * not durable in build 1; a trope may only close on it.
     */
    private provided(provider: Stuff, kind: 'food' | 'comfort', sickened: boolean, need: number): void {
      const providerId = provider.getIdentityPath();
      const selfId = (this as unknown as Stuff).getIdentityPath();
      if (!providerId || !selfId) return;
      const act = ExecutionContextApi.getCurrentAct();
      NarrativeApi.occurred(
        Object.freeze({
          beat: 'provide',
          roles: Object.freeze({ provider: providerId, provided: selfId }),
          params: Object.freeze({ kind, sickened, need }),
          witnesses: [],
          actId: act?.actId ?? '',
          causeId: act?.causeId ?? null,
          at: WorldClockApi.getNow().rawValue(),
          where: null,
          durable: false,
        }),
      ).catch((err: unknown) => console.error('narrative: a provide was not read', err));
    }

    public setWaiting(value: boolean): void {
      this.waiting = value;
    }
    public getFollowedKeys(): readonly string[] {
      return this.followedKeys;
    }

    /**
     * ⭐⭐ **Is this animal KEPT?** (persistence-model D8) — it has followed
     * somebody it is bonded to, or earned a home. Derived, never stamped: a
     * kept animal is a body that keeps itself, named or not. Bonding is the
     * animal's own act, not a wand.
     */
    public isKept(): boolean {
      return this.followedKeys.length > 0 || this.homeEarnedDay >= 0;
    }

    /**
     * ⭐ Start this animal's own record at the moment it becomes kept
     * (persistence-model D8): mint its explicit key and capture it. A no-op
     * when it is not kept, or already has its key. Fire-and-forget at the
     * transition; a failed capture is said.
     */
    public keepSelf(): void {
      const self = this as unknown as Stuff;
      if (!this.isKept() || !MixinApi.isPersistable(self) || self.isPersistenceKeyExplicit()) return;
      // ⭐ Minted under the cast line it was staged for, when it has one, so
      // its pinned record says which line it stands in for and that line
      // mints no second stray (`Persistable.setCastLine`; matched by the
      // staging walk, `Template._stageEntries`).
      const line = self.getCastLine();
      self.setPersistenceKey(line ? `cast:${line}#${SecurityApi.uuid()}` : SecurityApi.uuid(), true);
      void PersistableApi.capture(self).catch((err: unknown) =>
        console.warn('Bonded: the first capture of a kept animal failed:', err),
      );
    }

    public rememberFollowed(person: Stuff): void {
      const key = person.getIdentityPath();
      if (!key || this.followedKeys.includes(key)) return;
      this.followedKeys = [...this.followedKeys, key];
      this.keepSelf();
    }

    /**
     * ⭐ **Home moves where it is fed and kept** — three *distinct* game
     * days in one place, not three meals. You cannot move an animal's
     * home by standing there with a sack; you move it by being where it
     * lives, for days.
     */
    public creditHomeCandidate(placeId: string, gameDay: number): void {
      if (!placeId) return;
      if (this.homeCandidate !== placeId) {
        this.homeCandidate = placeId;
        this.homeCandidateDays = 1;
        this.homeCandidateLastDay = gameDay;
        return;
      }
      if (gameDay === this.homeCandidateLastDay) return;
      this.homeCandidateLastDay = gameDay;
      this.homeCandidateDays += 1;
      if (this.homeCandidateDays >= HOME_DAYS) {
        this.home = placeId;
        this.homeEarnedDay = gameDay;
        this.homeCandidate = '';
        this.homeCandidateDays = 0;
        this.homeCandidateLastDay = -1;
        this.keepSelf();
      }
    }

    /**
     * ⭐ The key a container is known by as a home. A room is its place
     * id (`PersistableApi.placeIdOf`). A **stamped chattel** — the bowl
     * a fish lives in — is its chattel id, because an unminted Thing's
     * place id is its template path and every fish bowl would be one
     * home. An unstamped vessel falls back to the place id.
     */
    public homeKeyOf(container: Stuff): string {
      if (MixinApi.isChattel(container) && container.isStamped()) {
        return `chattel:${container.getChattelId()}`;
      }
      return PersistableApi.placeIdOf(container);
    }

    /**
     * ⭐⭐ **Has it chosen `person`?** The naming gate, in one place so
     * `name` and anything after it agree. Two routes, either suffices
     * beside the bond: it has **followed** `person` home, or its home
     * was **earned** — fed in one place for `HOME_DAYS` distinct days —
     * and it is there now. The second is the only route an animal that
     * cannot walk has; ⚠ it widens the cat's gate too, honestly: a stray
     * fed at one door three days running has chosen it.
     */
    /**
     * ⭐ An animal may be named only by somebody it has CHOSEN (pets), and
     * only while it has no name — the bond rule, held by the animal now
     * rather than by the `name` verb (ceramics W2).
     */
    public canBeNamedBy(handPath: string, by?: Stuff | null): boolean {
      if (super.canBeNamedBy(handPath, by)) return true;
      if (!by || !handPath) return false;
      const named = this as unknown as { getName?(): string };
      if (typeof named.getName === 'function' && named.getName() !== '') return false;
      return this.hasChosen(by);
    }

    /**
     * ⭐⭐ An animal's naming (pets; moved off the `name` verb,
     * controller-liquidity W8): the name (public to everybody from here),
     * the title and chain of title (⚠ and so the metabolic clock starts
     * integrating its owner's absences — *yes iff somebody owns it*), and
     * every witness who can perceive it learning the name (the `introduce`
     * shape — a neighbour can return it). Every refusal before any write.
     * ⭐ Naming confers NO persistence (persistence-model D8 — the "wand"
     * objection): a kept animal already keeps itself, because it chose
     * somebody; the name is captured with it.
     */
    public async takeName(
      name: string,
      by: Stuff,
    ): Promise<NameRefusal | NameTaken> {
      AccessApi.requireActor(by);
      const self = this as unknown as Stuff & Named;
      const wanted = name.trim();
      if (!wanted) return { ok: false, reason: 'no-name-given' };
      if (self.getName()) return { ok: false, reason: 'already-named' };
      // ⚠ Every gate, one answer: the bond, the following, the earned home.
      if (!this.canBeNamedBy(by.getIdentityPath() ?? '', by)) {
        return { ok: false, reason: 'not-chosen' };
      }
      // ⚠ Partial name defence — a connected player's name may not be
      // taken. The live-`Cast` half wants a name index nobody has built;
      // the naming slate owns the real defence (Defence B).
      const clash = PlayerApi.connectedAvatars().some(
        (a) => (a.getName() ?? '').toLowerCase() === wanted.toLowerCase(),
      );
      if (clash) return { ok: false, reason: 'name-taken' };

      // ── the naming, in order ──
      self.setName(wanted);
      if (MixinApi.isChattel(self)) await self.stampChattel(by);
      this.keepSelf();
      if (MixinApi.isPersistable(self) && self.isPersistenceKeyExplicit()) await PersistableApi.capture(self);
      // ⭐ Witnessed: everybody who can PERCEIVE it learns the name — the
      // same set a scene reaches (never the room's crockery).
      const room = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (room) {
        for (const witness of MessageApi.getSensors(room)) {
          if (witness.stuffId === self.stuffId) continue;
          if (MixinApi.isBeliefStore(witness)) witness.learnIdentityOf(self, wanted);
        }
      }
      return { ok: true, facts: { promoted: true } };
    }

    public hasChosen(person: Stuff): boolean {
      const self = this as unknown as Stuff;
      if (this.bondWith(person) < NAME_BOND) return false;
      const key = person.getIdentityPath() ?? '';
      if (key && this.followedKeys.includes(key)) return true;
      if (this.homeEarnedDay < 0) return false;
      if (!MixinApi.isContainable(self)) return false;
      const here = self.getContainer();
      return !!here && this.home === this.homeKeyOf(here);
    }

    /**
     * ⭐⭐ **Whether this animal will eat that, and why not.**
     *
     * Lives on the animal because the decision is the animal's, and
     * because the verb (`offer`) and the beat (`feeds`) must reach the
     * identical answer — a hand-fed scrap and a bowl-fed one are refused
     * on exactly the same terms, or the player learns to launder food
     * through a dish.
     *
     * Four refusals, in the order a body applies them:
     *
     *  1. **not edible** — no material, or a material nothing eats;
     *  2. **not hungry** — it is in surplus, and an animal in surplus
     *     sniffs and walks off;
     *  3. **turned** — the spoilage band is past `fresh`. This one it
     *     can smell, and so can you;
     *  4. **sensed bad** — the SILENT population, caught only by a nose
     *     keen enough. ⚠ And the refusal sentence is the same as (2)
     *     and (3), so the animal never tells you what it knows.
     */
    public canEat(food: Stuff): boolean {
      const material = MixinApi.isTangible(food) ? food.getMaterial() : null;
      return !!material && MixinApi.hasEdibility(material);
    }

    public wouldEat(food: Stuff): boolean {
      return this.foodRefusal(food) === null;
    }

    /** Why it would not eat `food` — the animal's own, never surface. */
    private foodRefusal(food: Stuff): FoodRefusal | null {
      const self = this as unknown as Stuff;
      if (!this.canEat(food)) return 'not-edible';

      if (MixinApi.isReserved(self)) {
        // ⚠ The surplus line, not "full": an animal in maintenance is
        // eating what it needs and will still take a scrap. Refusing at
        // anything less would make a well-kept animal untreatable.
        const satiation = self.getReserve('satiation');
        if (satiation && satiation.current.rawValue() >= SURPLUS_SATIATION) {
          return 'not-hungry';
        }
      }

      if (MixinApi.isFresh(food) && food.getFreshnessBand() !== 'fresh') {
        return 'turned';
      }

      if (MixinApi.isContaminable(food) && MixinApi.isOrganism(self)) {
        const species = self.getSpecies();
        // A kind with no `smell` channel smells nothing (species D8).
        const senses = MixinApi.hasSenses(species) ? species : null;
        const acuity = senses && !senses.hasSense('smell') ? 'none' : (senses?.senseProfile('smell')?.acuity ?? 'normal');
        const threshold = NOSE_THRESHOLD[acuity] ?? null;
        if (threshold !== null) {
          const loads = Object.values(food.getPathogenLoads());
          if (loads.some((v) => (v ?? 0) > threshold)) return 'sensed-bad';
        }
      }
      return null;
    }

    /**
     * ⭐⭐ **Eat it — and decide what that was worth to whoever offered.**
     *
     * The ingest goes through the same bridge a person's meal does
     * (`Fresh.ingestPayload`), so an animal is poisoned by identical
     * arithmetic and harm from a meal names the same maker.
     *
     * ⭐ **The regard arithmetic is the design in three constants.**
     * Food from a HAND is the strongest ordinary act there is
     * (`HAND_FEED_REGARD`). Food from a BOWL credits **nobody**
     * (`FEEDER_REGARD = 0`) — filling a dish is care, it keeps the
     * animal alive, it moves where home is, and it is not a
     * relationship, because an animal cannot tell whose hand filled it.
     * *The one thing you cannot delegate is attention.*
     *
     * ⚠ And food from your hand that made it ill costs nearly three
     * times what feeding earns. Trust is cheaper to lose than to build,
     * and the animal has no way to know you did not mean it.
     */
    public async eatFood(food: Stuff, offerer: Stuff | null): Promise<boolean> {
      const self = this as unknown as Stuff;
      const material = MixinApi.isTangible(food) ? food.getMaterial() : null;
      if (!material) return false;
      const payload = MixinApi.isFresh(food) ? food.ingestPayload() : null;
      // Read the need BEFORE the meal lands — what it was worth, not what
      // is left.
      const deficit = this.needDeficit();
      const accepted = BulkableApi.ingestSolid(
        self,
        material,
        EAT_PORTION_LITRES,
        payload,
        MixinApi.isTangible(food) ? food.getMass().rawValue() : undefined,
      );
      if (accepted < EAT_PORTION_LITRES - 1e-9) return false;

      // ⭐ Need paces the bond. What a meal from your hand is worth is how
      // much it was NEEDED: a starving animal gives the whole of
      // `HAND_FEED_REGARD`, one nearly full gives almost nothing — so
      // affection cannot be farmed faster than the animal gets hungry,
      // which is the relationship running at ITS pace. Being made ill is
      // not hunger-weighted; that costs the same however hungry it was.
      if (offerer && MixinApi.isBeliefStore(self)) {
        // ⚠ Whether it HARMS is read from the food, before it is gone.
        const harmful =
          MixinApi.isContaminable(food) &&
          Object.values(food.getPathogenLoads()).some((v) => (v ?? 0) > 0);
        // ⭐ The bond is the meal's MECHANICS (tropes D27): a hungry animal
        // fed from your hand is closer to you, by need. Being made ill by it
        // is a reading (*The Bad Meal*), so that half is the matcher's.
        if (!harmful) self.adjustRegard(offerer, Math.round(HAND_FEED_REGARD * deficit));
        this.provided(offerer, 'food', harmful, deficit);
        if (MixinApi.isHandling(self)) self.handle(0.5);
      } else if (MixinApi.isHandling(self)) {
        // ⭐ A meal nobody handed over: it gets a little less afraid of
        // people and no fonder of anybody. The ladder's bottom rung —
        // without it nothing ever climbs from `flighty` to a hand.
        self.handle(FEED_HANDLING_QUALITY);
      }
      // ⚠ (#147) It ate ONE portion: that much comes off the food, and only
      // food no bigger than a portion is gone. A hungry farm dog at a
      // carcass took one bite and destroyed the whole 60 kg body.
      if (MixinApi.isTangible(food)) {
        const portionKg = (EAT_PORTION_LITRES / 1000) * material.getDensity().rawValue();
        await food.takeBite(portionKg);
      } else {
        await StuffApi.destruct(food);
      }
      return true;
    }

    /**
     * ⚠ A KEPT animal is not a cold object (persistence-model D8): it keeps
     * itself, and nothing yet reloads an unloaded one where it was left
     * (that is the eager-residency slate's). A name confers nothing — a
     * named stray is as evictable as any other.
     *
     * ⚠ (#156) This answered a bare boolean, and the residency sweep reads
     * `.ok`: `undefined` read as a veto, so no bonded animal — kept or
     * stray — was ever evicted, and the layers beneath (it never chained)
     * were never asked. It answers the contract now, and chains.
     */
    public canEvict(context: EvictionContext): VetoResult {
      const self = this as unknown as Stuff;
      const alive = MixinApi.isOrganism(self)
        ? self.getLifecycleState() !== 'dead'
        : true;
      if (this.isKept() && alive) return { ok: false, reason: 'a kept animal keeps itself' };
      return (super.canEvict as (c: EvictionContext) => VetoResult)(context);
    }
  }
  return BondedMixin;
}
