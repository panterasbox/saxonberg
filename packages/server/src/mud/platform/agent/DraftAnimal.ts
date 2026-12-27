/**
 * DraftAnimal — **a beast kept in the shafts: it pulls, and it can be
 * ridden.**
 *
 * Composition: `Persistable(Mountable(Hauler(Beast)))`.
 *
 * ⚠⚠ **It replaces `platform/agent/HaulingCreature`, which was
 * `Mountable(Character)` — a horse that was a
 * PERSON.** That class's own docstring stated the reason in the repo's
 * words: *"The cart-pulling capability itself comes from `Character`
 * (which composes `HaulerMixin` — every PC and NPC-character can hitch a
 * cart)"*, and *"A non-ridden draft animal (an ox you lead) is just a
 * `Character` with a draft-mass body plan."* ⭐ **A class reaching for a
 * whole rung to get one mixin is this project's documented
 * mixin-on-the-wrong-host tell**, and the cost was that a pit pony
 * composed `CasterMixin` and `EmployedMixin`.
 *
 * `HaulingCreature` was deleted rather than renamed: its name claimed
 * the one thing it did not provide.
 *
 * ## Why each mixin sits exactly here
 *
 * - **`Hauler` here, and on `Character`, and on neither rung between.**
 *   ⚠ `hitch.yaml:35` gates its target on `HaulerMixin` — it is the
 *   ONLY reader (zero `MixinApi.isHauler` narrowings, zero affordance
 *   statics), so that arg gate is the whole of its reachability. On
 *   `Actor` the binder would accept `hitch cart to canary` and the
 *   refusal would move from an honest gate to breakaway physics. Every
 *   person self-hauls; a draft animal hauls; a wolf does not.
 * - **`Mountable` here, not on `Beast`.** Composing it MINTS a mount
 *   slot (`Mountable.ts:5-8`), so a `Beast` that carried it would let
 *   the binder accept `mount wolf`.
 * - **Not `KeptAnimal`.** No bond, no name, no residency pin — and
 *   `lint:kept-animals` direction 2 fails a `Bonded` class whose species
 *   authors no `biddability`.
 * - **Kernel, not pack.** Its two consumers are in `transport` and
 *   `trade-mining`, which have no common pack ancestor —
 *   `CLAUDE.md § Module Categories`: *substrate goes to the KERNEL when
 *   its composers have no common pack ancestor.* The same reason
 *   `HaulingCreature` was kernel.
 * - **No `Chattel`, no `Branded`** — filed as the owner's call (E11 of
 *   the Agent plan). D2's definition (bought, lent, stolen, with a chain
 *   of title) says a horse is the paradigm case; D2's shipped host list
 *   says the animal rungs are `KeptAnimal` and `Livestock` and nothing
 *   else. Two lines if the answer is yes, and `Creature.chattel.test.ts`
 *   is the test that changes.
 *
 * - ⭐ **`Persistable` outermost — it remembers what it carries.** A draft
 *   animal is `cast:` (persistence.md § *Props and cast*): never a room's
 *   content, re-minted from its row when its room is restored. Before
 *   this, everything a player put ON it — the pack saddle, the panniers
 *   and what was in them, the yard's own props until somebody tacked the
 *   mule — went with the old instance and was in nobody's record (the
 *   size-and-carrying drive: *"a cast mule loses its tack across a
 *   restart"*). Capture the host, not the thing: the beast keeps its own
 *   record, keyed by its row (cast is one-per-path — `reseedCast`
 *   conserves by path), captured at shutdown like every host and
 *   restored at its re-mint through its hydration source — the
 *   `Stockpile` / `MarketStalls` shape. The room still never carries it.
 *
 * ⭐ **A second draft animal is a ROW** — a species, a mass, a brain. An
 * ox you lead but do not ride has no row today and gets no class until
 * it does.
 */

import Beast from './Beast';
import { HaulerMixin } from '../../lib/slot/Hauler';
import { CarryingMixin } from '../../lib/slot/Carrying';
import { MountableMixin } from '../../lib/slot/Mountable';
import { PersistableMixin } from '../../lib/persistence/Persistable';
import { PersistableApi } from '../../api/persistable';
import type {
  HydrationSource,
  HydrateOutcome,
} from '../../lib/persistence/PersistenceSlice';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { FieldMeta } from '../../lib/mixin';
import type { Slottable } from '../../lib/slot/Slottable';
import type { Containable } from '../../lib/spatial/Containable';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import type Exit from '../../lib/boundary/Exit';
import type { TraversalGuard } from '../../lib/boundary/Exit';

// ⭐ It carries (size and carrying W8): no hands, a pack saddle with
// `from` — panniers hang, and tack handed to it is put on.
const DraftAnimalBase = PersistableMixin(MountableMixin(HaulerMixin(CarryingMixin(Beast))));

export class DraftAnimal extends DraftAnimalBase {
  /**
   * What the world remembered about this beast — its tack and its load.
   * `required: false`: an unreachable store is a recorded skip (every test
   * run), and the beast still stands, fresh from its row.
   */
  static hydrationSource: HydrationSource = {
    name: 'holder_snapshots',
    required: false,
  };

  static fieldMeta: FieldMeta = {
    shod: { persistent: true, authorable: true, authorPicker: 'Template', ref: 'identity:relation' },
    _wasShod: { persistent: true, runtimeState: true },
  };

  /** The row of the shoe this beast stands in, one to a hoof; `''`: it goes unshod. */
  public shod = '';

  /** It has been shod as its row says; what it threw since stays thrown. */
  public _wasShod = false;

  /** Shod as its row says, once in its life. */
  private async shoeAsBorn(): Promise<void> {
    if (this._wasShod || this.shod === '') return;
    await this.ensureSpecies();
    const shoes: (Stuff & Slottable & Containable)[] = [];
    for (const _hoof of this.bareHooves()) {
      const shoe = await StuffApi.clone<Stuff>(this.shod);
      if (!MixinApi.isWearable(shoe) || !MixinApi.isSlottable(shoe) || !MixinApi.isContainable(shoe)) {
        StuffApi.destruct(shoe);
        throw new Error(`DraftAnimal.shod: '${this.shod}' is nothing a hoof takes`);
      }
      shoes.push(shoe);
    }
    this.shoeAll(shoes);
    this._wasShod = true;
  }

  /**
   * ⭐ Its record first, its shoes after: a shoe on a hoof the record means to
   * fill refuses the whole record, and only the record knows it was shod
   * before. With no record to read, it is as its row says, shoes and all.
   */
  static async hydrateFromSource(host: Stuff): Promise<HydrateOutcome> {
    const outcome = await DraftAnimal.rememberedOnto(host);
    if (host instanceof DraftAnimal) await host.shoeAsBorn();
    return outcome;
  }

  private static async rememberedOnto(host: Stuff): Promise<HydrateOutcome> {
    try {
      // ⭐ Its plan first: worn tack re-seats into the slots the species
      // names, and a body whose plan is not known is not judged.
      if (host instanceof DraftAnimal) await host.ensureSpecies();
      await PersistableApi.materialize(host);
      return { status: 'hydrated' };
    } catch (err) {
      // ⚠ Never throw: a throw unregisters the half-built beast.
      return { status: 'unreachable', reason: String(err) };
    }
  }

  /**
   * ⭐ Never lies down in harness (organism-sleep D11): not while hitched
   * to a cart or with somebody on its back. A standing kind dozes in the
   * shafts; a lying kind stays awake.
   */
  public override mayLieDown(): boolean {
    if (this.isHitched() || this.getMountOccupant() !== null) return false;
    return super.mayLieDown();
  }

  /**
   * @hook ⭐ **Made to go, it wakes first** (organism-sleep finalize). It
   * may doze on its feet in the shafts or under a rider (D11), but nothing
   * pulls or carries asleep: when it is made to cross — ridden, driven, led
   * — it wakes (`disturbed`: *"the horse wakes"*), then goes. Here, on the
   * class that owns the harness, so no caller asks what it is moving. Its
   * balk at a floor that will not bear it (`Beast`) still has its say.
   */
  public override beforeTraverse(via: Exit): TraversalGuard {
    if (this.isSleeping() && this.getConsciousness() === 'asleep') this.wake('disturbed');
    return super.beforeTraverse(via);
  }
}

export default DraftAnimal;
