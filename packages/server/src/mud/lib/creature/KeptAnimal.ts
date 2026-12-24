/**
 * KeptAnimal — ⭐⭐ **an animal kept for itself.**
 *
 * The one class an individual kept animal is cloned from: the cat on the
 * lane, the collie on the farm, the canary down the pit. Not a *kind* of
 * animal — a *rung*. What separates it from the `Creature` it extends is
 * not biology but that somebody could come to care about this particular
 * one, and the world is willing to remember which one it was.
 *
 * ⭐ Why a class and not a bag of mixins per row: eleven layers in a
 * fixed order is exactly what a concrete `platform/` class is for, and
 * the acceptance criterion *"a second companion species is two rows and
 * no code"* needs something for those rows to name.
 *
 * ⚠ Why the **kernel** and not a pack: its three composers — the commons'
 * cat, ranching's collie, mining's canary — have no common pack
 * ancestor, which is the standing test for kernel substrate.
 *
 * The stack, outer → inner, and what each earns its place with:
 *
 * ```
 * Persistable   once kept (it chose somebody) it keeps itself — a body
 *   Behaved     it decides things: follows · feeds · homes
 *     Bonded    the bond, the home, the verbs           ⟵ the point
 *       Status  legible attention ("watching the stock")
 *       BeliefStore  its opinion of you — the bond's first factor
 *       Handling     how tractable it is — the second       ⟵ SIBLINGS
 *         Named      ⭐ a pet HAS a name
 *           Actor  it moves, it notices you leave, it can be engaged,
 *                    it perceives — and it fights back
 *             Creature
 * ```
 *
 * ⭐⭐ **`Engaged`, `Mobile` and `Sensor` used to be composed right here,
 * by hand**, with the comments *"brain slot contention"*, *"it can walk:
 * follows / homes need this"* and *"witness triggers — it notices you
 * leave"*. They were on `Character` too, for people. Two composition
 * sites of the same mixins is the shape that says the host is one level
 * up: the base-class narrowing (2026-09-30) put them on
 * `lib/creature/Actor` — *a body that acts* — and this class is the
 * third consumer, which is the threshold the project's own rule names.
 *
 * ⭐ The cat, the collie, the canary and the fish GAIN `Combatant` and
 * `Perception` in the move and lose nothing. A cat that can fight back
 * is right: `AttackController` already gated its target on
 * `Vitals && Engaged`, so they could always be attacked — what they
 * lacked was the half that answers.
 *
 * ⚠ `BeliefStore` and `Handling` are composed **side by side**, never
 * nested: `BondedMixin` narrows to both with `MixinApi` rather than
 * demanding them in its base constraint, so a host that forgets one
 * degrades to "no bond" instead of failing to compile somewhere
 * unhelpful.
 *
 * ⚠ `Persistable` OUTSIDE `Behaved` is safe and deliberate:
 * `Persistable.onCreate` only chains, `Behaved.onCreate` chains
 * *then* wires, so the single call the clone pipeline makes reaches
 * both.
 *
 * ⭐⭐ **`NamedMixin` is composed here, explicitly** — and that is the
 * right cost. The presentation build took `Named` off `Creature` (a body
 * is not a somebody) and put `Perceptible` on it (every body is
 * addressable by keyword). So a wolf is *a rangy grey wolf* and can
 * never be anything else, while a class that can hold a proper name has
 * to say so. **Naming the cat is the moment it stops being *a* cat**, and
 * the composition is where that claim lives.
 *
 * ⚠ `PerceptibleMixin` is NOT composed here — it arrives from `Creature`
 * and declaring it twice would double its `fieldMeta`.
 *
 * What it deliberately does **not** compose: `Vocal`, `Soul`, `Caster`,
 * `Persona`, `Advancement`. An animal does not speak, cast, hold a job
 * or carry a transcript — which is the whole objection to building this
 * on `Character`.
 */

import { Actor } from './Actor';
import { NamedMixin } from '../description/Named';
import { HandlingMixin } from '../husbandry/Handling';
import { BeliefStoreMixin } from '../belief/BeliefStore';
import { StatusMixin } from '../status/Status';
import { BondedMixin } from '../husbandry/Bonded';
import { BehavedMixin } from '../behavior/Behaved';
import { PersistableMixin } from '../persistence/Persistable';
import { ChattelMixin } from '../chattel/Chattel';
import { BrandedMixin } from '../corpo/Branded';
import { PersistableApi } from '../../api/persistable';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import type { FieldMeta } from '../mixin';
import { EquanimityMixin } from '../mind/Equanimity';

// The body's layers named as one stack so inference does not collapse
// across this many nested factories in one expression (the PlantPot
// lesson).
const KeptAnimalBody = NamedMixin(
  HandlingMixin(
    EquanimityMixin(
      BeliefStoreMixin(Actor),
    ),
  ),
);

// ⭐ `BrandedMixin` INSIDE `Persistable`, for the reason above it: the
// outermost layer is `Persistable` on purpose (`pinsResidency`), so
// anything added goes within it.
//
// It lived on `Creature` until the base-class narrowing build, where it
// also marked every player, Cast member, Extra, ShadeAvatar and corpse. A mark
// says *whose work, or whose herd, this is* — which is true of a kept
// animal and of ranching's `Livestock` (which composes it itself: it
// extends `Creature`, not this class), and is not true of a person.
//
// ⭐⭐ `ChattelMixin` beside `Branded`, and it came off `Creature` in the
// same wave and for the same reason. Per-instance ownership with chain of
// title is what D22 and D98 wanted, and it is true of an animal somebody
// keeps — a stolen one keeps its provenance and cannot be sold cleanly.
// It was NOT true of the player Avatar, the Cast member, the Extra, the
// ShadeAvatar and the Corpse that also descend from `Creature`. A person is
// nobody's property.
// mixin-order: diverges -- a subclass cannot reorder its base: KeptAnimalBody
// already composes Equanimity, so this stack's Behaved outside Equanimity
// (comeIntoView) stands until the base takes the mixin itself.
const KeptAnimalBase = PersistableMixin(
  ChattelMixin(
    BrandedMixin(
      BehavedMixin(
        BondedMixin(StatusMixin(KeptAnimalBody)),
      ),
    ),
  ),
);

export class KeptAnimal extends KeptAnimalBase {
  static fieldMeta: FieldMeta = {
    housetrained: { persistent: true, authorable: true },
  };

  /**
   * ⭐ **Housetrained** (sanitation F6) — this animal holds it rather than
   * going where it stands, and its business happens off stage. Authored on
   * the row (Pilot's), `false` for every other kept animal: litter, walks
   * and the training itself are the pets build's.
   */
  protected housetrained = false;

  /** @see housetrained */
  public setHousetrained(value: boolean): void {
    if (typeof value !== 'boolean') throw new TypeError(`KeptAnimal.setHousetrained: expected a boolean, got ${JSON.stringify(value)}`);
    this.housetrained = value;
  }

  /** @see housetrained */
  public isHousetrained(): boolean {
    return this.housetrained;
  }

  /** A housetrained animal holds it, as a person does (sanitation N1). */
  protected override holdsIt(): boolean {
    return this.housetrained;
  }

  /**
   * ⭐ …and goes OFF STAGE (sanitation D28, pulled forward to W2): once it
   * really needs to, its business happens unseen — no deposit, no limit.
   * Walks and litter are the pets build's.
   */
  protected override onMetabolismReconciled(): void {
    // Before the body's own reading, so a housetrained animal is never woken
    // by it or held to the limit.
    if (this.housetrained && this.producesWaste()) {
      const band = this.urgeBand();
      if (band === 'need' || band === 'now') this.emptyUnseen();
    }
    super.onMetabolismReconciled();
  }

  /**
   * ⭐ A kept animal **pins**: once named, it is stood up at boot and at
   * its owner's login without anybody asking for it, because everything
   * that makes it a pet rather than a chair is something it *does* while
   * nobody is looking — wanders, comes to a door, gets fed by a
   * neighbour, starves in front of somebody instead of retroactively.
   * Reconcile-on-read keeps its clocks honest; only residency lets it
   * emit. The unnamed animal never reaches the roll (no row, no key).
   *
   * On the class, not on `Bonded`: `Persistable` is the outermost layer,
   * so a mixin further in could not override its default.
   */
  public override pinsResidency(): boolean {
    return true;
  }

  /**
   * ⭐⭐ A kept animal keeps itself; a stray keeps nothing (persistence-model
   * D8). Kept is the bond's own fact (`isKept` — it followed somebody it is
   * bonded to, or earned a home), never its name.
   */
  public override shouldPersist(): boolean {
    // ⭐ …or it carries its explicit key: the key is minted when it becomes
    // kept (`keepSelf`), and a body stood back up by its key (the pin roll)
    // is NOT kept until its record restores — asking `isKept` alone opted it
    // out of its own restore, and it came back a nameless stray standing
    // nowhere (found by the organism-sleep drive's restart).
    return super.shouldPersist() && (this.isKept() || this.isPersistenceKeyExplicit());
  }

  /**
   * ⭐ A kept animal's record follows it: it captures when it changes place,
   * so the pin roll stands it up where it now is (the write the chattel
   * `place` made before, persistence-model D8). Fire-and-forget; a failure
   * is said.
   */
  public onMoved(from: (Stuff & Container) | null, to: (Stuff & Container) | null): void {
    super.onMoved?.(from, to);
    if (to === null || !this.isKept() || !this.isPersistenceKeyExplicit()) return;
    void PersistableApi.capture(this as unknown as Stuff).catch((err: unknown) =>
      console.warn('KeptAnimal: capturing after a move failed:', err),
    );
  }
}

export default KeptAnimal;
