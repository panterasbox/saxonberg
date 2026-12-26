/**
 * SlottedMixin — host capability: "I expose slots that things can occupy."
 *
 * The substrate underneath embodiment, posture, conveyance, and (post-
 * retrofit) Adornable. A Slotted host exposes a *slot universe* — a set
 * of named occupancy positions, each with a `SlotSpec` describing what
 * an occupant must compose, capacity, posture decoration, and an
 * optional user-facing detail keyword.
 *
 * Composition constraint: composes on `Stuff`. (No `Container` prereq —
 * a chair is `Slotted` without holding contents; a body is `Slotted`
 * without holding contents in the chair sense.)
 *
 * The slot universe surface (`getSlotNames`, `getSlotSpec`) is
 * **overridable**. Default impl reads `staticSlots` (Pattern A);
 * `BodyPlanSlotsMixin` overrides to derive from species → bodyPlan
 * (Pattern B); `AdornableMixin` overrides to derive from live fixture
 * keying (Pattern C). Consumers only ever call the methods.
 *
 * Runtime occupancy (`slots: Map<string, Set<…>>`) is **not persisted**.
 * The world re-inits on hydrate; slot maps come up empty. Players
 * re-wear / re-wield / re-mount each session.
 */

import type { MixinConstructor, MixinName, FieldMeta } from '../mixin';
import { Final, Unshadowable } from '../security/decorators';
import { Mixins } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Slottable } from './Slottable';
import type { Wearable } from './Wearable';
import type { Graded } from '../craft/Graded';
import { GRADE_BANDS } from '../craft/Grade';
import type { Durable } from '../material/Durable';
import type { Branded } from '../corpo/Branded';
import { MixinApi } from '../../api/mixin';
import { ContainmentApi } from '../../api/containment';
import type { Containable } from '../spatial/Containable';
import type { Container } from '../spatial/Container';
import { PlacementOffers } from '../spatial/PlacementOffers';
import { PerceptionApi } from '../../api/perception';
import { SpeciesApi } from '../../api/species';
import type { MarkupAugmenter } from '../../api/mml';
import {
  SubscriptionApi,
  REF_FIELDS,
  type SubscribableFieldDescriptor,
} from '../../api/subscription';
import { Impression, type ImpressionClause } from './Impression';
import { Quantity } from '../quantity';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import type BodyPlan from '../../platform/idea/species/BodyPlan';
import type {
  CaptureContext,
  SlottedSlice,
} from '../persistence/PersistenceSlice';

/**
 * Sentinel for unbounded-capacity slots. JSON/BSON-safe substitute for
 * `Infinity` (which doesn't round-trip through persistence). The floor's
 * `ground:1` slot uses this so multiple actors can share it.
 */
export const UNBOUNDED_CAPACITY: number = Number.MAX_SAFE_INTEGER;

/**
 * Per-slot declaration. Flat record — round-trips through the default
 * applier with no custom marshaller.
 *
 * - `name` — canonical internal slot name (e.g., `'hand:left'`,
 *   `'sit:1'`). Colon-positional per decision #5.
 * - `accepts` — a `Mixins` registry constant naming the mixin an
 *   occupant must compose. Validated at `setStaticSlots` time.
 * - `capacity` — max simultaneous occupants. Default 1. Use
 *   `UNBOUNDED_CAPACITY` for unbounded.
 * - `postures` — slot-side decoration; consumed by Postured / verbs.
 *   Plain strings; no substrate-level validation (typo'd values
 *   surface at use time).
 * - `userFacingDetail` — keyword on the host's DetailedMixin map that
 *   targets this slot via MQL (`mount back`, `sit seat`).
 * - `bodyPart` — the anatomical part (a `body.*` key, Vitals) this slot
 *   *attaches at*. Losing the part disables the slot (coarse, in
 *   `canOccupy`). OPTIONAL: non-anatomical affordances (a cranial
 *   implant bay, a saddle surface, a future magic aura) omit it — the
 *   slot is its own axis that *references* anatomy where it has a home,
 *   not a thing anatomy owns. See docs/subsystems/vitals.md.
 * - `covers` — anatomical parts an occupant of this slot *covers*
 *   (`body.*` keys). The coverage relation — for armor mitigation,
 *   hit-location, "the wound is hidden under the coat". One slot may
 *   cover many parts. ⚠ The "declared seam; no consumer" note this
 *   carried was already false when it was written — `covers` has four
 *   live readers through `BodyPlan.getSlotsCovering`, and it is what the
 *   covering-stack fold walks to decide what a blow goes through.
 */
export interface SlotSpec {
  name: string;
  accepts: string;
  capacity?: number;
  postures?: string[];
  userFacingDetail?: string;
  bodyPart?: string;
  covers?: string[];
}

/**
 * Public shape provided by SlottedMixin.
 */
/**
 * The outcome of {@link Slotted.tryReleaseFromSlots}. `dumpedTau` is set
 * only on a refusal, and is what the refusal cost the holder.
 */
export type SlotReleaseResult =
  | { readonly released: true; readonly vacated: number }
  | { readonly released: false; readonly dumpedTau: number };

/** Slot resolution query — by Detail keyword or by accepted-mixin. */
export type SlotResolutionQuery = { detail: string } | { accepts: string };

export interface Slotted {
  // Slot universe — overridable. Default reads `staticSlots`.
  getSlotNames(): readonly string[];
  getSlotSpec(name: string): SlotSpec | null;
  /**
   * ⭐ A slot in a person's words — `hand:right` is *right hand*, `back` is
   * *back*. The `<part>:<side>` authoring shape reads side first.
   */
  slotWord(slot: string): string;

  // Static-slots authoring surface (default-impl backing).
  getStaticSlots(): readonly SlotSpec[];
  setStaticSlots(value: SlotSpec[]): void;

  // Runtime occupancy.
  /**
   * Convenience for the common single-capacity case: returns the sole
   * occupant or null. Throws if the slot has multiple occupants.
   */
  getOccupant(slot: string): (Stuff & Slottable) | null;
  getOccupants(slot: string): ReadonlySet<Stuff & Slottable>;
  getAllOccupants(): ReadonlyMap<string, ReadonlySet<Stuff & Slottable>>;
  getOccupantCount(slot: string): number;
  isSlotOccupied(slot: string): boolean;
  isSlotFull(slot: string): boolean;

  canOccupy(candidate: Stuff & Slottable, slot: string): boolean;
  /**
   * ⭐ The open slot `item` fits, when `word` (the typed preposition, if any)
   * can mean a slot, or null: *a slot is more specific than a container*. A
   * BODY never answers — `wear` and `wield` own body slots, and `put shirt in
   * bob` must never dress somebody.
   */
  openSlotFor(item: Stuff, word?: string): string | null;
  /**
   * ⭐ Seat `item`: contents FIRST, then the slot — the slot is occupancy, and
   * containment is where the part physically is. The host must be a Container.
   */
  seatInSlot(item: Stuff & Containable & Slottable, slot: string): void;
  /**
   * ⭐ **The explicit "occupy these slots" act** (size and carrying W8;
   * finalize R4): seat `item` across `slots` at once (a two-handed grip, a
   * garment's whole claim, a mule's pack saddle). It MOVES then OCCUPIES —
   * `ContainmentApi.move(item, this)` first (contents are where the thing
   * physically is), then every slot, all or none (`occupyAll`). A thing that
   * already occupies slots on this host comes out of them first (a held
   * coat put on, a sword moved to the hand it is wielded in). A claim that
   * will not seat leaves nothing behind: the old slots are taken again, the
   * thing goes back where it came from, and the claim's error is thrown.
   * Unlike `move(item, body)`, which the body ROUTES, this names the slots.
   */
  seatInSlots(item: Stuff & Containable & Slottable, slots: readonly string[]): void;
  /**
   * Is `item` being seated on this host right now (between its arrival in
   * the contents and its slot claim)? A body's arrival rule reads it: a
   * thing on its way into a slot is not loose. Runtime only.
   */
  isSeating(item: Stuff): boolean;
  /** Why `candidate` may not occupy `slot`, in the host's words, or `null`. */
  canOccupyReason(candidate: Stuff & Slottable, slot: string): string | null;


  /**
   * **Take `item` off this body entirely** — every slot it occupies, as
   * one decision.
   *
   * `{ released: false }` ⇒ the item refuses and NOTHING was vacated;
   * `{ released: true, vacated }` ⇒ it came off, `vacated` counting the
   * slots freed (0 when it was not in any, which is not a failure —
   * the caller decides whether "you aren't wearing that" matters).
   *
   * This exists because *leaving a body* is one event that several
   * verbs perform — `remove`, `unwield`, and every verb that moves an
   * item out of your inventory (`drop`, `give`, `put`). Before it, only
   * the first two vacated slots at all, so **dropping a wielded item
   * left a phantom occupant**: the sword was on the floor and the hand
   * stayed full forever. That was a live bug for all equipment, and it
   * was also the escape hatch that made the cursed-release gate
   * decorative — you could not unwield a cursed wand, but you could
   * drop it.
   *
   * The refusal is the occupant's to make (`Blessable.tryRelease` — the
   * `canEvict` shape: the engine asks, the object answers, default
   * permit), and it is **all-or-nothing** across the item's slots so a
   * two-handed cursed thing can never end up half off.
   */
  tryReleaseFromSlots(item: Stuff & Slottable): SlotReleaseResult;

  /**
   * Place `candidate` in `slot`. Throws on programmatic violation
   * (unknown slot, full, double-occupy, type mismatch).
   */
  /** `restoring`: re-seat what was already worn — fit only, no body-state gate. */
  occupy(candidate: Stuff & Slottable, slot: string, opts?: { readonly restoring?: boolean }): void;

  /**
   * Remove a SPECIFIC candidate from the slot's occupant set; returns
   * the candidate or null if it wasn't present. Throws on unknown slot.
   */
  vacate(slot: string, candidate: Stuff & Slottable): (Stuff & Slottable) | null;
  occupyAll(
    candidate: Stuff & Slottable,
    slots: readonly string[],
    opts?: { readonly restoring?: boolean },
  ): void;
  findOpenSlotFor(candidate: Stuff & Slottable): string | null;
  resolveSlot(by: SlotResolutionQuery): string | null;
  walkOccupants(
    visit: (
      host: Stuff & Slotted,
      slot: string,
      occupant: Stuff & Slottable,
    ) => void,
  ): void;
  vacateAll(
    candidate: Stuff & Slottable,
    slots: readonly string[]
  ): readonly ((Stuff & Slottable) | null)[];

  /**
   * Convenience for single-capacity slots — vacates the sole occupant.
   * Throws if the slot is unknown OR has multiple occupants.
   */
  vacateSole(slot: string): (Stuff & Slottable) | null;
}

/**
 * Validate a `SlotSpec[]` against the Mixins registry and uniqueness
 * constraints. Throws on first violation, naming the offending spec.
 */
function validateSlotSpecs(specs: SlotSpec[]): void {
  const validMixinNames = new Set<string>(Object.values(Mixins));
  const seenNames = new Set<string>();
  const seenDetails = new Set<string>();
  for (const spec of specs) {
    if (!spec.name || typeof spec.name !== 'string') {
      throw new Error(
        `SlotSpec missing 'name' (got ${JSON.stringify(spec)})`
      );
    }
    if (seenNames.has(spec.name)) {
      throw new Error(
        `SlotSpec duplicate slot name '${spec.name}'`
      );
    }
    seenNames.add(spec.name);
    if (!spec.accepts || typeof spec.accepts !== 'string') {
      throw new Error(
        `SlotSpec '${spec.name}' missing 'accepts'`
      );
    }
    if (!validMixinNames.has(spec.accepts)) {
      throw new Error(
        `SlotSpec '${spec.name}' has unknown 'accepts' mixin name: ` +
        `'${spec.accepts}' (not in Mixins registry)`
      );
    }
    if (spec.userFacingDetail) {
      if (seenDetails.has(spec.userFacingDetail)) {
        throw new Error(
          `SlotSpec '${spec.name}' duplicates userFacingDetail ` +
          `'${spec.userFacingDetail}' (must be unique per host)`
        );
      }
      seenDetails.add(spec.userFacingDetail);
    }
  }
}


// mixin-order: outside ContainableMixin, SlottableMixin -- cleanupOnDestruct: the framework walks this layer first
export function SlottedMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase
) {
  // Declared-then-returned (the Meltable shape) so method decorators
  // are legal — a class EXPRESSION cannot carry them.
  class SlottedMixin extends Base {
    static _mixinName = 'SlottedMixin';
    static fieldMeta: FieldMeta = {
      staticSlots: { persistent: true, authorable: true },
    };


    /**
     * Authoring data — only used by the default `getSlotNames` /
     * `getSlotSpec` implementation. Hosts that override the universe
     * surface (BodyPlanSlots, Adornable) leave this empty.
     */
    public staticSlots: SlotSpec[] = [];

    /**
     * Live runtime occupancy. Direct refs (proxy framework intercepts
     * on use). Each slot's value is the set of current occupants;
     * empty set when unoccupied. Not in `persistentFields` — starts
     * empty on clone / hydrate.
     */
    protected slots: Map<string, Set<Stuff & Slottable>> = new Map();

    public getStaticSlots(): readonly SlotSpec[] {
      return this.staticSlots;
    }

    public setStaticSlots(value: SlotSpec[]): void {
      validateSlotSpecs(value);
      this.staticSlots = value;
    }

    public getSlotNames(): readonly string[] {
      return this.staticSlots.map(s => s.name);
    }

    public getSlotSpec(name: string): SlotSpec | null {
      return this.staticSlots.find(s => s.name === name) ?? null;
    }

    public slotWord(slot: string): string {
      const at = slot.indexOf(':');
      return at < 0 ? slot : `${slot.slice(at + 1)} ${slot.slice(0, at)}`;
    }

    public getOccupants(slot: string): ReadonlySet<Stuff & Slottable> {
      const set = this.slots.get(slot);
      if (set) return set;
      return EMPTY_SET;
    }

    public getAllOccupants(): ReadonlyMap<string, ReadonlySet<Stuff & Slottable>> {
      // Build a map keyed by every known slot name (including empty
      // ones, so callers can iterate a stable universe).
      const out = new Map<string, ReadonlySet<Stuff & Slottable>>();
      for (const name of this.getSlotNames()) {
        out.set(name, this.slots.get(name) ?? EMPTY_SET);
      }
      return out;
    }

    public getOccupantCount(slot: string): number {
      return this.slots.get(slot)?.size ?? 0;
    }

    public isSlotOccupied(slot: string): boolean {
      return this.getOccupantCount(slot) > 0;
    }

    public isSlotFull(slot: string): boolean {
      const spec = this.getSlotSpec(slot);
      if (!spec) return false;
      const cap = spec.capacity ?? 1;
      return this.getOccupantCount(slot) >= cap;
    }

    public getOccupant(slot: string): (Stuff & Slottable) | null {
      const set = this.slots.get(slot);
      if (!set || set.size === 0) return null;
      if (set.size > 1) {
        throw new Error(
          `Slotted.getOccupant('${slot}'): slot has ${set.size} occupants ` +
          `— use getOccupants() for multi-capacity slots`
        );
      }
      return set.values().next().value as Stuff & Slottable;
    }


    /**
     * ⭐ Why `candidate` may not occupy `slot`, in the host's own words, or
     * `null` when the host has nothing to say (the posture transfer then
     * says the slot is occupied). A water surface answers *"there is
     * nothing here to stand on but water"* — the refusal belongs to the
     * thing that refuses (storage-and-ice D12).
     *
     * @hook Override beside `canOccupy` on a host whose refusal is a fact
     *   about the host. Default `null`.
     */
    public canOccupyReason(_candidate: Stuff & Slottable, _slot: string): string | null {
      return null;
    }

    public openSlotFor(item: Stuff, word?: string): string | null {
      const host = this as unknown as Stuff & Slotted;
      // ⭐ A body that can dress itself is not `put` into (that is `wear`);
      // one that cannot — a mule, a hog: no hands — takes its tack by `put`
      // (size and carrying D-W10-8).
      const dressesItself = MixinApi.isVitals(host) && (!MixinApi.isAttired(host) || host.handSlots().length > 0);
      if (dressesItself || !MixinApi.isSlottable(item)) return null;
      // Tack goes ON a beast (`put saddle on mule`); any other slot host
      // takes the word its interior takes.
      const beast = MixinApi.isVitals(host);
      if (beast ? word !== undefined && word !== 'on' : !new PlacementOffers(host).admitsSlot(word)) return null;
      // ⭐ A posture-bearing slot (a bench's seat, the handcart's `bed`) is
      // where a BODY sits or lies — the posture verbs fill it, never `put`.
      // Since a hand holds any good (size and carrying W7-f) every good is
      // slottable, so a ration put in the handcart took its bed (the drive,
      // step 18). Only a body that takes postures is offered one here.
      const postured = MixinApi.isPosed(item);
      const plan = SpeciesApi.tryGetBodyPlanPath(host) ?? '';
      for (const name of this.getSlotNames()) {
        if (this.isSlotFull(name)) continue;
        if (!postured && (this.getSlotSpec(name)?.postures?.length ?? 0) > 0) continue;
        // Tack goes on by the slots it claims on this body; what claims none
        // (a horseshoe) is nailed on, never put there.
        if (beast && MixinApi.isWearable(item) && !item.getSlotClaim(plan).includes(name)) continue;
        if (this.canOccupy(item, name)) return name;
      }
      return null;
    }

    public seatInSlot(item: Stuff & Containable & Slottable, slot: string): void {
      this.seatInSlots(item, [slot]);
    }

    /**
     * The things being seated right now (size and carrying W8) — marked for
     * the move's duration so a body's arrival rule (`Creature.arrivalFor`)
     * sees a thing on its way into a slot, not a loose one. A rack's mark
     * is read by nobody. Runtime only.
     */
    private _seating = new Set<string>();

    public seatInSlots(item: Stuff & Containable & Slottable, slots: readonly string[]): void {
      // ⭐ Contents first, then the slots: the move lands it in the
      // contents a moment before the claim, under the mark.
      const id = item.stuffId;
      const had = this._seating.has(id);
      const self = this as unknown as Stuff & Container;
      const from = item.getContainer();
      // Out of any slot it holds on this host first (finalize R6): the slots
      // it moves to are named, and its old ones are taken again on a refusal.
      const prior = [...this.getAllOccupants()].filter(([, occ]) => occ.has(item)).map(([slot]) => slot);
      for (const slot of prior) this.vacate(slot, item);
      this._seating.add(id);
      try {
        ContainmentApi.move(item, self);
        try {
          if (slots.length === 1) this.occupy(item, slots[0]!);
          else this.occupyAll(item, slots);
        } catch (err) {
          for (const slot of prior) this.occupy(item, slot, { restoring: true });
          // A claim that will not seat leaves nothing loose behind: back
          // where it came from (a fresh thing, nowhere), then the throw.
          if (from !== self && item.getContainer() === self && !item.isDestroyed()) {
            try {
              ContainmentApi.move(item, from);
            } catch (back) {
              // ⚠ Not swallowed (finalize A6, P3): the claim failed AND the
              // put-back failed, so the thing is loose on this body. Both are
              // said, the claim's error first (it is the cause).
              throw new Error(
                `seatInSlots: ${item.stuffId} would not seat (${err instanceof Error ? err.message : String(err)}), ` +
                  `and would not go back where it came from (${back instanceof Error ? back.message : String(back)})`,
                { cause: err },
              );
            }
          }
          throw err;
        }
      } finally {
        if (!had) this._seating.delete(id);
      }
    }

    public isSeating(item: Stuff): boolean {
      return this._seating.has(item.stuffId);
    }

    public canOccupy(candidate: Stuff & Slottable, slot: string): boolean {
      const spec = this.getSlotSpec(slot);
      if (!spec) return false;
      // Part 0 — anatomy + trauma gate (coarse, Vitals substrate). A slot
      // whose `bodyPart` is gone (missing) or fractured above the impair
      // threshold is disabled. No-op unless the host composes VitalsMixin
      // AND the gating part is actually missing / fractured, so intact
      // bodies behave exactly as before. `isVitals` narrows the host so
      // the calls are type-checked (no duck-typing cast).
      const host = this as unknown as Stuff;
      if (
        MixinApi.isVitals(host) &&
        (host.isSlotDisabledByAnatomy(slot) ||
          host.isSlotImpairedByCondition(slot))
      ) {
        return false;
      }
      // Part 0.5 — folded gate. A folded Foldable host refuses its
      // posture-bearing slots: you can't sit on a folded chair. No-op
      // unless the host composes FoldableMixin AND is currently folded
      // AND the slot is posture-bearing, so ordinary slots and unfolded
      // hosts behave exactly as before.
      if (
        MixinApi.isFoldable(host) &&
        host.isFolded() &&
        (spec.postures?.length ?? 0) > 0
      ) {
        return false;
      }
      // Part 0.6 — carried gate (sleep D16). Nobody sits or lies on what
      // they are carrying: a posture-bearing slot on a host that is on a
      // body (held, worn, packed) refuses, exactly as a folded one does —
      // a bedroll is unrolled on the ground, not slept on in your arms.
      if ((spec.postures?.length ?? 0) > 0 && this.isOnABody()) return false;
      return this.fitsSlotSpec(candidate, slot);
    }

    /** Is this host carried — somewhere up its containment, a body? */
    private isOnABody(): boolean {
      const self = this as unknown as Stuff;
      let at: Stuff | null = MixinApi.isContainable(self) ? (self.getContainer() as Stuff | null) : null;
      for (let i = 0; at !== null && i < 16; i++) {
        if (at.isAgent()) return true;
        at = MixinApi.isContainable(at) ? (at.getContainer() as Stuff | null) : null;
      }
      return false;
    }

    /**
     * Parts 1–2 of {@link canOccupy} — does the candidate FIT the slot, by
     * the slot's `accepts` and its own per-slot test — without Part 0's
     * question of whether the body can put something there NOW (a missing,
     * fractured or burned part; a folded chair). A restore asks only this:
     * what was already worn is re-seated, not put on again (found by the
     * material decomposition's restart drive — a burned head refused the
     * implant it already carried, and the login failed).
     */
    private fitsSlotSpec(candidate: Stuff & Slottable, slot: string): boolean {
      const spec = this.getSlotSpec(slot);
      if (!spec) return false;
      // ⭐ A carrier's hand closes on any slottable thing (size and carrying
      // W7): its `accepts` and the thing's claim say where `wield`/`wear`
      // put it, not what a hand may hold — the grip decides
      // (`Carrying.handsFor`).
      const host = this as unknown as Stuff;
      if (MixinApi.isAttired(host) && host.handSlots().includes(slot)) return true;
      // Part 1 — slot-side mixin check. `accepts` is validated to be
      // a Mixins-registry value at setStaticSlots() time; safe cast.
      if (!MixinApi.hasMixin(candidate, spec.accepts as MixinName)) {
        return false;
      }
      // Part 2 — candidate's per-slot test. SlottableMixin provides
      // a default `() => true`; Wearable / Wieldable override.
      return candidate.fitsSlot(this as unknown as Stuff & Slotted, slot);
    }

    public occupy(
      candidate: Stuff & Slottable,
      slot: string,
      opts?: { readonly restoring?: boolean },
    ): void {
      if (!this.getSlotNames().includes(slot)) {
        throw new Error(
          `Slotted.occupy: unknown slot '${slot}' on host`
        );
      }
      const set = this.slots.get(slot) ?? new Set<Stuff & Slottable>();
      if (set.has(candidate)) {
        throw new Error(
          `Slotted.occupy: candidate already in slot '${slot}'`
        );
      }
      const spec = this.getSlotSpec(slot);
      const cap = spec?.capacity ?? 1;
      if (set.size >= cap) {
        throw new Error(
          `Slotted.occupy: slot '${slot}' is full (capacity ${cap})`
        );
      }
      const fits = opts?.restoring
        ? this.fitsSlotSpec(candidate, slot)
        : this.canOccupy(candidate, slot);
      if (!fits) {
        throw new Error(
          `Slotted.occupy: candidate does not fit slot '${slot}' ` +
          `(accepts '${spec?.accepts ?? '?'}')`
        );
      }
      set.add(candidate);
      this.slots.set(slot, set);
      // The candidate's back-reference, before any witness runs: a
      // witness that asks `getOccupiedHost()` must see the claim it is
      // being told about.
      candidate._noteOccupied(this as unknown as Stuff & Slotted, slot);
      // Synchronous slot-claim witness — the symmetric twin of
      // `onSlotReleased`, declared as an optional method on Slottable.
      // v1 consumer: PosedMixin records WHICH host's posture slot a body
      // is in, so "you wake where you slept" survives a logout (D10).
      if (candidate.onSlotOccupied) {
        candidate.onSlotOccupied(this as unknown as Stuff & Slotted, slot);
      }
      // Arming witness (combat's instrument seam): a CombatReactive
      // occupant hears its slot claim land, once per slot — through ALL
      // three arming paths (SlotApi.occupyAll, combat's grip swap,
      // persistence restore). Canonical @hook contract lives on
      // CombatReactiveMixin.onWielded. The typeof guard: the marker
      // narrowing walks attached shadows, but only a host-defined
      // method is dispatchable (a shadow reshapes hooks, never adds).
      if (
        MixinApi.isCombatReactive(candidate) &&
        typeof candidate.onWielded === 'function'
      ) {
        // Guarded (the combat engine's guardedHook posture, kept local —
        // Slotted stays free of combat imports): a throwing witness body
        // warns and is skipped, never aborts the slot claim.
        try {
          candidate.onWielded(this as unknown as Stuff & Slotted, slot);
        } catch (err) {
          console.warn('Slotted: onWielded threw — skipped', err);
        }
      }
      this.fireOccupancyChange();
    }

    public vacate(
      slot: string,
      candidate: Stuff & Slottable
    ): (Stuff & Slottable) | null {
      if (!this.getSlotNames().includes(slot)) {
        throw new Error(
          `Slotted.vacate: unknown slot '${slot}' on host`
        );
      }
      const set = this.slots.get(slot);
      if (!set || !set.has(candidate)) return null;
      set.delete(candidate);
      if (set.size === 0) this.slots.delete(slot);
      // The back-reference drops with the forward map, before the
      // witnesses — the same ordering the claim uses.
      candidate._noteReleased(this as unknown as Stuff & Slotted, slot);
      // Synchronous slot-release witness — declared as an optional
      // method on the Slottable interface. v1 consumer: Mobile clears
      // engagedMode for passthrough modes when the vacated host is
      // its conveyance (rider dismounting, driver leaving a cart).
      if (candidate.onSlotReleased) {
        candidate.onSlotReleased(this as unknown as Stuff & Slotted, slot);
      }
      // Combat witness second (generic witness first — the documented
      // order). Canonical @hook contract on CombatReactiveMixin.onUnwielded.
      if (
        MixinApi.isCombatReactive(candidate) &&
        typeof candidate.onUnwielded === 'function'
      ) {
        // Guarded — a throwing witness never aborts the slot release.
        try {
          candidate.onUnwielded(this as unknown as Stuff & Slotted, slot);
        } catch (err) {
          console.warn('Slotted: onUnwielded threw — skipped', err);
        }
      }
      this.fireOccupancyChange();
      return candidate;
    }

    /**
     * Vacate `candidate` from each of `slots`, returning the per-slot
     * results in order (the D5 vanguard of the Slot OO sweep — was
     * `SlotApi.vacateAll`; the host owns its slots).
     */
    public vacateAll(
      candidate: Stuff & Slottable,
      slots: readonly string[]
    ): readonly ((Stuff & Slottable) | null)[] {
      return slots.map((slot) => this.vacate(slot, candidate));
    }

    /**
     * Multi-slot claim (transactional; was `SlotApi.occupyAll` — the
     * OO sweep). Either every slot is claimed or none — no partial
     * occupancy. Throws on validation failure identifying which slot
     * blocked it, rolling back partial occupancies first. Sealed —
     * the method owns the atomicity invariant. Ungated: the callers
     * are the embodiment/conveyance verbs and mixin cleanup paths —
     * a trusted relationship.
     */
    @Final
    @Unshadowable
    public occupyAll(
      candidate: Stuff & Slottable,
      slots: readonly string[],
      opts?: { readonly restoring?: boolean },
    ): void {
      const claimed: string[] = [];
      try {
        for (const slot of slots) {
          this.occupy(candidate, slot, opts);
          claimed.push(slot);
        }
      } catch (err) {
        // Rollback in reverse order.
        for (let i = claimed.length - 1; i >= 0; i--) {
          try {
            const sl = claimed[i];
            if (sl) this.vacate(sl, candidate);
          } catch {
            // Swallow rollback failures — the original error is the
            // one the caller cares about.
          }
        }
        throw err;
      }
    }

    /**
     * Find an empty slot on this host that the candidate fits, or
     * null. Single-slot only — multi-slot Wearable/Wieldable claims
     * consult `getSlotClaim()` and call `occupyAll`.
     */
    public findOpenSlotFor(candidate: Stuff & Slottable): string | null {
      for (const name of this.getSlotNames()) {
        if (this.isSlotFull(name)) continue;
        if (this.canOccupy(candidate, name)) return name;
      }
      return null;
    }

    /**
     * Slot resolution by Detail keyword OR by accepted-mixin. Used by
     * every slot-bearing verb (mount, sit X, wield X, …) to map an MQL
     * resolution to a slot.
     */
    public resolveSlot(by: SlotResolutionQuery): string | null {
      if ('detail' in by) {
        const detail = by.detail;
        for (const name of this.getSlotNames()) {
          const spec = this.getSlotSpec(name);
          if (spec?.userFacingDetail === detail) return name;
        }
        return null;
      }
      const accepts = by.accepts;
      for (const name of this.getSlotNames()) {
        const spec = this.getSlotSpec(name);
        if (spec?.accepts === accepts) return name;
      }
      return null;
    }

    /**
     * Walk this host's slot map and recurse into any Slotted occupant.
     * Visitor fires **once per unique occupant**. Depth-first; a cycle
     * guard skips re-walked hosts. Used by Mobile.traverse for the
     * conveyance ripple.
     */
    public walkOccupants(
      visit: (
        host: Stuff & Slotted,
        slot: string,
        occupant: Stuff & Slottable,
      ) => void,
    ): void {
      const visitedHosts = new Set<Stuff & Slotted>();
      const visitedOccupants = new Set<Stuff & Slottable>();
      const walk = (host: Stuff & Slotted): void => {
        if (visitedHosts.has(host)) return;
        visitedHosts.add(host);
        for (const [slotName, occupants] of host
          .getAllOccupants()
          .entries()) {
          for (const occupant of occupants) {
            if (visitedOccupants.has(occupant)) continue;
            visitedOccupants.add(occupant);
            visit(host, slotName, occupant);
            if (MixinApi.isSlotted(occupant)) {
              walk(occupant);
            }
          }
        }
      };
      walk(this as unknown as Stuff & Slotted);
    }

    public tryReleaseFromSlots(
      item: Stuff & Slottable,
    ): SlotReleaseResult {
      const self = this as unknown as Stuff & Slotted;
      const occupied = this.getSlotNames().filter((slot) =>
        this.getOccupants(slot).has(item),
      );
      // Not on the body at all — nothing to refuse and nothing to free.
      if (occupied.length === 0) return { released: true, vacated: 0 };

      // Ask the occupant. `MixinApi` rather than an import: the slot
      // substrate must not depend on the magic tree, and asking through
      // the narrowing predicate keeps the direction right — a slot knows
      // that occupants may refuse, not what a curse is.
      if (MixinApi.isBlessable(item)) {
        const refusal = item.tryRelease(self);
        if (refusal) {
          // All-or-nothing: nothing has been vacated yet, so a
          // two-handed cursed thing cannot end up half off.
          return { released: false, dumpedTau: refusal.dumpedTau };
        }
      }

      let vacated = 0;
      for (const slot of occupied) {
        if (this.vacate(slot, item)) vacated++;
      }
      return { released: true, vacated };
    }

    public vacateSole(slot: string): (Stuff & Slottable) | null {
      if (!this.getSlotNames().includes(slot)) {
        throw new Error(
          `Slotted.vacateSole: unknown slot '${slot}' on host`
        );
      }
      const set = this.slots.get(slot);
      if (!set || set.size === 0) return null;
      if (set.size > 1) {
        throw new Error(
          `Slotted.vacateSole('${slot}'): slot has ${set.size} occupants ` +
          `— use vacate(slot, candidate) for multi-capacity slots`
        );
      }
      const sole = set.values().next().value as Stuff & Slottable;
      set.delete(sole);
      this.slots.delete(slot);
      // Same witness fires from the single-occupant convenience path.
      if (sole.onSlotReleased) {
        sole.onSlotReleased(this as unknown as Stuff & Slotted, slot);
      }
      // Combat witness second (generic witness first — the documented
      // order). Canonical @hook contract on CombatReactiveMixin.onUnwielded.
      if (
        MixinApi.isCombatReactive(sole) &&
        typeof sole.onUnwielded === 'function'
      ) {
        // Guarded — a throwing witness never aborts the slot release.
        try {
          sole.onUnwielded(this as unknown as Stuff & Slotted, slot);
        } catch (err) {
          console.warn('Slotted: onUnwielded threw — skipped', err);
        }
      }
      this.fireOccupancyChange();
      return sole;
    }

    /**
     * Poke the subscription substrate after an occupancy change. The
     * substrate matches on `(KIND, 'field', 'occupants')` and re-projects the
     * host, so the values carried are documentation-only — which is why
     * they are deliberately unequal rather than a real before/after
     * count (`fireFieldChange` suppresses an `Object.is` no-op).
     */
    private fireOccupancyChange(): void {
      SubscriptionApi.fireFieldChange(
        this as unknown as Stuff,
        'occupants',
        null,
        this.slots.size,
      );
    }

    /**
     * R2.4 framework cleanup on the holder side. When a Slotted
     * host destructs, actively vacate every occupied slot via the
     * canonical `Slotted.vacate(slot, candidate)` chokepoint so
     * the held side's witness chain (`onSlotReleased`, posture
     * transitions, `onUnwielded`, …) fires. A naked
     * `slots.clear()` would leave occupants with a stale
     * `getOccupiedHost()` until lazy self-heal and would skip the
     * witness traffic.
     *
     * Walk order: for a Container+Slotted+Containable host
     * (avatar with a Wieldable in hand), the Container cleanup
     * (most-derived) evacuates contents first, then THIS step
     * vacates slots. A wielded sword that's also in the avatar's
     * contents ends up in the outer container (via Container
     * cleanup) AND cleanly unwielded (via this step).
     *
     * Iteration safety: snapshot the (host, slot, candidate)
     * tuples first because `host.vacate` mutates the live map.
     */
    /**
     * Persistence-spine capture hook (see
     * [docs/subsystems/persistence.md]). Serializes the worn/equipped
     * occupancy by **position**: each occupant that is also one of the
     * host's captured contents (a worn Wearable in the avatar's inventory)
     * is recorded as its container-slice index plus the slot names it
     * claims (a Wearable may claim several). Non-content occupants (a rider
     * on a mount, a sitter on a chair — not in the host's contents) resolve
     * to index -1 and are skipped: they are separate entities, not this
     * host's persistent gear. Restore re-wears via `SlotApi.occupyAll`,
     * centralized in `PersistableLogic` (it needs the restored-contents
     * array), so there is no paired `hydrateSlice` here.
     */
    static captureSlice(
      host: Stuff,
      ctx: CaptureContext,
    ): SlottedSlice {
      const slotted = host as Stuff & Slotted;
      const byItem = new Map<Stuff & Slottable, string[]>();
      for (const [slotName, occupants] of slotted.getAllOccupants()) {
        for (const occupant of occupants) {
          const list = byItem.get(occupant) ?? [];
          list.push(slotName);
          byItem.set(occupant, list);
        }
      }
      const worn: Array<{ index: number; slots: string[] }> = [];
      for (const [item, slots] of byItem) {
        const index = ctx.indexOf(item);
        if (index >= 0) worn.push({ index, slots });
      }
      return { worn };
    }

    static cleanupOnDestruct(stuff: Stuff): void {
      const host = stuff as Stuff & Slotted;
      const snapshot: Array<[string, Stuff & Slottable]> = [];
      for (const [slotName, occupants] of host.getAllOccupants().entries()) {
        for (const occupant of occupants) {
          snapshot.push([slotName, occupant]);
        }
      }
      for (const [slotName, occupant] of snapshot) {
        try {
          host.vacate(slotName, occupant);
        } catch (err) {
          console.error(
            `SlottedMixin.cleanupOnDestruct: failed to vacate ` +
              `${occupant.stuffId} from ${host.stuffId}.${slotName}`,
            err
          );
        }
      }
    }
  }
  return SlottedMixin;
}

const EMPTY_SET: ReadonlySet<Stuff & Slottable> = new Set();
