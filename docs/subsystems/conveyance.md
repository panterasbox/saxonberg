# Conveyance

`Mountable` and `Drivable` mixins; the `mount` / `dismount` verbs;
the conveyance ripple in `Mobile.traverse` (the bare crossing) that takes
occupants along when their host moves. ⭐ A rider's `ride <dir>` is its
MOUNT's act (`LocomotionApi.go` — passthrough), whose crossing carries the
rider through (#375).

## The Cast

| Name | Location | Role |
|---|---|---|
| `Mountable` | `lib/slot/Mountable.ts` | Single mount slot occupant can ride |
| `Drivable` | `lib/slot/Drivable.ts` | Has a controller slot (driver position) |
| `SeatedDrivableMixin` | `lib/slot/SeatedDrivable.ts` | Sibling override — controller slot lives on a Containable seat |
| `SlotRef` | `lib/slot/Drivable.ts` | Internal `(host, slotName)` pair; not inter-Stuff contract |

Both compose on `Stuff & Slotted`. `SeatedDrivableMixin` composes
on `Stuff & Drivable & Container`.

## Mountable

Persistent: `mountSlot: string` — defaults to `'mount:1'`. A horse
may use `'back:1'` resolved from its bodyPlan.

Public surface:

- `getMountSlot()` / `setMountSlot(value)` — accessor pair.
- `isMounted()` — slot occupancy.
- `getMountOccupant()` — the rider (or null).

The mount slot itself is registered on the Slotted substrate
(static or body-plan-driven). Mountable doesn't add the slot — it
points at it.

## Drivable

Public surface (interface):

- `isDriven(): boolean`
- `getDriver(): (Stuff & Slottable) | null`
- `getVehicularMode() / setVehicularMode(LocomotionMode | null)` —
  identity ref (path-by-string) for the `LocomotionMode` this
  conveyance engages when driven. Authoring is required:
  `LocomotionApi.resolveHostMode` throws on a driven host with `null`
  vehicularMode rather than silently walk-traversing. See
  [locomotion.md](./locomotion.md#drivablevehicularmode--fail-loud).

The slot-resolution logic is a `protected resolveControllerSlot(): SlotRef`
extension method on the class — not part of the public Drivable
interface (TypeScript interfaces can't declare protected members).

The default `DrivableMixin.resolveControllerSlot` returns
`{ host: this, name: this.controllerSlot }`. `SeatedDrivableMixin`
overrides to find a `role: 'driver'` Containable in the host's
contents.

The field accessor pair `getControllerSlot(): string` /
`setControllerSlot(value)` exists for the persistent-field surface
and is intentionally distinct from the protected
`resolveControllerSlot()` method (they used to share a name; the
collision has been resolved per resolved-decision #4).

The default `controllerSlot` is `'driver:1'` (changed from `'mount:1'`
during the locomotion build to avoid colliding with
`Mountable.mountSlot`'s default for hosts that compose both).

## Vehicle design space coverage

| Vehicle | Pattern | v1 |
|---|---|---|
| Horse, bicycle, motorcycle, magic carpet | Default DrivableMixin (no override) | ✓ |
| Two-seater car, sedan, bus | `SeatedDrivableMixin` override | ✓ |
| Carriage with driver-on-box | Override variant (driver platform is an Adornment) | ✓ |
| Pillion motorcycle | Override + sibling Mountable slot | ✓ |
| Tank, helicopter, sailboat (multi-controller) | `controllerSlot` plural | ✗ — own slate |
| Sailboat with crew (multi-actor coordination) | Beyond Drivable | ✗ |
| Rickshaw, palanquin (driver external) | Different mixin | ✗ |

## Conveyance ripple

Lives in `Mobile.traverse` (not in Mountable / Drivable). After
`ContainmentApi.move(mover, destination)` (and before the party's one
arrival line — *Wren rides north on a gray mule, leading a pack mule.*,
[messaging.md § Movement lines](./messaging.md#movement-lines--built-from-the-move)),
the host walks the immediate level of its own slot map and ripples
each occupant according to its capability:

```ts
if (MixinApi.isSlotted(mover)) {
  const seen = new Set<Stuff>();
  for (const [, occupants] of mover.getAllOccupants().entries()) {
    for (const occupant of occupants) {
      if (seen.has(occupant)) continue;
      seen.add(occupant);
      if (MixinApi.isContainable(occupant) && occupant.getContainer() === mover) {
        continue; // carried, not ridden — it moved with the mover already
      }
      if (MixinApi.isMobile(occupant) && MixinApi.isContainable(occupant)) {
        // the bare crossing: no act, no line of its own
        const rode = await occupant.traverse(exit, mode, { silent: true });
        // a rider whose way vetoes is left behind (logged, never thrown)
      } else if (MixinApi.isContainable(occupant)) {
        ContainmentApi.move(occupant, destination);
      }
    }
  }
}
```

**Mobile vs. inert occupants.** A rider on a horse is itself a
`Mobile` — the bare crossing `traverse(exit, mode, { silent: true })` runs
the way's own `canTraverse` and the rider's own hooks and look — no act (no
cascade, no flee, no `canExit`, no exertion; the mount's act passed those)
and no line of its own: the host's one line names the rider (*Joe rides in
from the west on a bay horse.*) — and, because
`traverse` runs the same ripple, recursively ripples whatever the
rider has in its own slots (so the saddle-on-horse-with-rider-and-
backpack chain just works without an explicit recursion here).
Inert occupants (a saddlebag fixture, a crash-test dummy strapped
to a bicycle) fall back to `ContainmentApi.move` so they ride
along silently — the container model.

⚠⚠ **Carried, not ridden (fixed 2026-09-17).** An occupant that stands
OUTSIDE the mover rides the ripple; an occupant INSIDE it — worn or
wielded gear, which is in the mover's own contents AND a slot (the
worn/wielded contract) — moved with the mover already and is skipped.
Before the skip, both ripples moved every occupant into the destination
*room*: every character left its cranial aether implant on the floor of
every room it walked into, and a worn coat or a wielded sword would have
gone the same way. The existing "worn gear comes along" test used a pack
that was contents but no slot occupant, so it never saw it; the pets
drive did, by walking a character around and looking at the floor.
`teleport`'s ripple carries the same rule.

**Veto handling.** If a rider's `canTraverse` veto throws, the
ripple swallows the error and the rider stays behind. The host's
traverse never aborts because of a rider's refusal.

**Once-per-occupant within a host.** The local `seen` set
deduplicates a Wearable claiming two slots on the same mover
(boots on foot:left + foot:right ripple once).

**Cycle guard.** The recursive depth is bounded by `traverse`'s
own per-call cost; the slot-occupancy graph is a forest in practice
(a Stuff belongs to one host-of-hosts chain at a time). Saddle-on-
saddle abuse would surface as an excessively deep call stack —
the explicit depth limit was dropped along with the recursive walker
because the per-host single-level walk has nowhere to recurse into
that `traverse()` doesn't itself bound.

**Ride-vs-walk message distinction.** v1 produces the same "arrives
from the west" message regardless of how the occupant got there.
Mode-specific phrasing ("rides" / "walks" / "rolls") consumes
`LocomotionApi.emissionAt(mover)` — the substrate is in place; the
narration polish lands separately.

**Slot-release witness clears engagement.** When a rider dismounts
(`Slotted.vacate` on the mount slot), the `Slottable.onSlotReleased`
witness fires synchronously and `Mobile.onSlotReleased` clears the
rider's `engagedMode` when the vacated host composes the engaged
mode's `conveyanceMixin`. The witness invocation lives inside
`Slotted.vacate` itself so direct callers like
`DismountController.execute` also trigger it. See
[locomotion.md](./locomotion.md#slot-release-witness).

## Verbs

| Verb | Action |
|---|---|
| `mount <X>` | `transferOccupancy` from any current posture-bearing slot to `X.mountSlot`; set `Postures.Mounted` |
| `dismount` | Vacate the mount slot the actor occupies; set `Postures.Stand` |

⚠⚠ **`dismount` was afforded by nothing until the reachability sweep: you
could get on a horse and never get off it.** `MountableMixin` confers
`mount` and `ride` on its `peers` — and its own comment records that pair
being found the same way, in the nutrition-fitness drive — but nothing
conferred the way back off.

⭐ `dismount` belongs to **`PosedMixin.self`**, not to `Mountable`, and
the reason is a fact about the mechanism rather than a preference: the
state it reads is the RIDER's. `requiresMounted` gates on
`giver.getPosture() !== Postures.Mounted`, so you dismount a horse that
has walked out from under you, and a body that is mounted can always try
to stop being — exactly as a body that is sitting can always try to
`stand`. It sits beside `lie`/`sit`/`stand`/`kneel`, which were
themselves afforded by nothing until a browser walk found them.
⭐ **`drive` is afforded by `DrivableMixin`** (`environment` + `peers` —
a vehicle you are aboard is your container), and the collision that held
it back is adjudicated, not deferred. The mining view used to claim
`drive` too (driving a drift) at the **same arity**, so `requires:` could
not separate them at shape and only affordance ORDER would have decided
which one a miner got; the reachability sweep conferred one side, the
full suite refused it, and the sweep reverted rather than adjudicate by
first-come. The ladder (`command-spec.md § When both are bodily acts`)
then resolved it, rungs 2 and 3 agreeing: the vehicle is the generative
primitive and keeps the plain word, and the miner's verb is `drift`, the
trade's term of art (`trade/mining/cmd/mining/drift.yaml`,
`DriftController` — the file and class renamed to match in
controllers-are-io D20). `trade-mining`'s acts test asserts one claimant
each.

`mount horse` finds the horse's mountSlot; `mount back` resolves
`back` as a Detail keyword via the § 5.5 Detail-targeted pathway.

## Haulage — pulling a cart

The **inverse** of conveyance: instead of the actor riding *in* the host,
a wheeled `Vessel` (a cart) follows the actor on the ground while staying
a room object. The cost model — the `draftFactor` term folded into
encumbrance, and the move-time gates — lives in
[encumbrance.md § Haulage](./encumbrance.md#haulage--the-cart-the-draft-term);
this is the **relationship**: the coupling, the tow, and the verbs.

**Two mixins** (`lib/slot/`, the conveyance family):

| Name | Role |
|---|---|
| `HaulableMixin` | Cart side, on `Vessel`. Carries `draftFactor` / `handedness` / `passageMode` (the `wheeled` default), `getDraftLoad()`, and the `_hauledBy` back-ref. |
| `HaulerMixin` | Hauler side. Holds the `_hauling` live ref; `hitch` / `unhitch` / `getHauledCart` / `isHitched` / `getHaulDraft`. |

**The coupling is a Pattern-B live ref** — a symmetric **R2.2** pair
(`hauler._hauling` ↔ `cart._hauledBy`) with an **R2.3** self-heal getter
on each side; `hitch`/`unhitch` keep both sides atomic, and either
side's `onDestruct` clears the back-ref. The ref is runtime-only (a
reloaded hauler wakes unhitched). See [ref-shapes.md](../ref-shapes.md).

**Where the capability lands.** `HaulerMixin` composes on **`Character`**
(every PC + NPC-character can pull a cart) and, since the base-class
narrowing (2026-09-30), a second time on **`platform/agent/DraftAnimal`**
— **not** on `Creature`, and ⚠⚠ **not on the `Actor` rung between
them either.** Three answers to *can this pull a cart* — every person,
a draft animal, not a wolf — is exactly why it cannot live on one shared
rung. ⭐ And the reason it matters is that `hitch.yaml:35` gates its
target on this mixin and is its **only** reader (zero `MixinApi.isHauler`
narrowings, zero affordance statics): put it on `Actor` and the binder
accepts `hitch cart to canary`, moving the refusal from an honest arg
gate to breakaway physics on a hill.

The cart side is the kernel `Cart` (`platform/thing/Cart`, `Haulable(Postured(Slotted(Sealable(Vessel))))`); transport's `HaulageRig` extends it (thing-rows W7), so a wagon is a cart the road and a bulk hold were added to.

⚠ Draft beasts used **`HaulingCreature`** =
`MountableMixin(PostRegistration(Character))` — *"a rideable creature
that inherits hauling from `Character`"*, which is a class reaching for
the whole PERSON rung to get one mixin. The cost was that the draft
horse and the pit pony composed `CasterMixin`, `MemorizedMixin`,
`EmployedMixin` and `PersonaMixin`: a pony that could cast a spell and
hold a job. It is **`platform/agent/DraftAnimal` = `Mountable(Hauler(
Beast))`** now, `HaulingCreature` is deleted, and a second draft animal
is a ROW.

⭐ **A draft animal sleeps in harness on its feet, and wakes to go**
(organism-sleep; [sleep.md § The rule](./sleep.md)). Hitched or mounted,
`DraftAnimal.mayLieDown()` answers false, so a kind that sleeps standing
(horse, mule, pony) dozes in the shafts or under a rider and a lying kind
stays awake (a hitched ox). Nothing pulls or carries asleep:
`DraftAnimal.beforeTraverse` wakes a dozing animal (`disturbed`) before a
ridden, driven or led crossing (each is the animal's own act, `go`) — on the class that owns the harness, so no
caller asks what it is moving — then its balk has its say. Unhitched and
weary, it lies down.

**The tow** rides the **conveyance ripple region of `Mobile.traverse`**
(alongside the slot-occupant ripple, but keyed separately — the cart is a
room object, not a slot occupant): after the mover moves, if it
`isHauling`, its cart is `ContainmentApi.move`d to the destination,
carrying its cargo as a unit. No encumbrance is read here — the raw move
stays encumbrance-free.

**Animal-hauling composes cleanly** because the three couplings are
orthogonal axes: `player —(mount slot)→ horse —(hauling ref)→ cart
—(container)→ cargo`. You mount the horse (existing mount slot); the horse
hitches the cart (`hitch <cart> to <horse>`); the horse bears the draft on
*its* gauge, you bear nothing. When the **horse** traverses, the ripple
carries you and the tow carries the cart.

> **Ridden-gate seam.** The move-time gates (terrain / breakaway) fire on
> the **host's own act** (`go(horse, …)`; the horse is the hauler +
> traverser). A rider-issued `ride <dir>` does *not* reach the haulage
> gate — `exit.canTraverse` rejects passthrough modes at the media gate
> first (a pre-existing locomotion limitation; see
> [locomotion.md](./locomotion.md)). Wiring the gate into ride/drive
> dispatch waits on that fix; the tow and the host-side gate are correct
> and tested.

### Haulage verbs

| Verb | Action |
|---|---|
| `hitch <cart>` | The giver becomes the hauler (self-haul). ⭐ **The handles take hands** (size and carrying D18): `hitch` refuses `hands-on-cart` when `Carrying.freeHands()` is fewer than the cart's `handedness` (`need = min(handedness, handSlots)`), and while hitched `freeHands()` is reduced by it — `get`, `ready` and `wield` say *"Your hands are on the handcart — `unhitch` it first."* |
| `hitch <cart> to <mount>` | Harness a draft creature (`HaulerMixin`) as the hauler instead; the rider's hands stay free. |
| `unhitch [target]` | Bare = release the giver's own cart; `unhitch <mount>` / `<cart>` releases that one. |

Hitching never fails on weight (you can always grab a handle); the cost
surfaces at move time. Validators `mustBeHaulable` / `mustBeHauler`.

### Driving takes hands; a cart's bed is a seat; a tarp shuts it

- **Driving** (size and carrying D18): `Drivable.getDriveHands()` is a
  hauled host's `handedness`, else the authorable `driveHands` (default
  2 — reins; a tiller 1); `driveRefusal` gates the drive in
  `LocomotionLogic.canTraverseExit` after enablement.
- **Riding in a cart is sitting in it** (D38): a `bed` posture slot on
  `Cart` and `HaulageRig` rows (`sit in cart`, `lie in cart`);
  the rider is in the cart's contents, fits by the cart's tape measure,
  adds to the draft, and is carried by the tow. See
  [posture.md](./posture.md).
- **The tarp** rides `close`/`open`, not `cover` (that is the fire's
  banking verb): a cart is `Sealable`, starts open, and `canClose` only
  when a cover lies in it (`Haulable.coverFor()` — a `sheet`-shaped
  textile, the `/trade/textiles/thing/tarpaulin` row). Shut, it is an
  opaque holder: what is in it is not seen ([perception.md](./perception.md)).
- **A cart's box** is measured against a `wheeled` way's clearance
  (`cart-too-big`, [size.md](./size.md)).

### Leading an animal

Leading is not haulage — the animal walks its own way. `tie rope to
mule` resolves to the animal's **halter** (the lead lookup in `Rope` —
the first worn `Tieable`; `/trade/tanning/thing/Halter` =
`Tieable(Garment)` on `collar`): the rope hangs `from` the halter and
its free end goes into a free hand of the leader; no halter → `no-halter`,
no free hand → `hands-full`, and nothing moved.
In `Mobile.crossExit`'s conveyance region, beside the tow, each held line
end whose far end is on a handless or haltered body in the same place
(`Mobile.ledAnimals`) is led: the animal's own `canTraverse` is asked
first and its refusal refuses the leader (*"The pack mule won't follow
you: its canvas panniers won't go through — take them off first."*),
then it follows by its OWN act, `LocomotionApi.go(animal, exit, undefined,
{ silent: true })` — every gate, its flee and its exertion, no line of its
own: the leader's line says it (*…, leading a pack mule.*). A `canid` dog, whose mouth is
a hand, is led on its collar. The rope's length is not modeled across
rooms. See [carrying.md](./carrying.md).

## What v1 doesn't cover

- **Multi-controller vehicles** (tank, helicopter, sailboat) —
  `controllerSlot` is scalar; plural ships when shared-control
  arrives.
- **Driver-external vehicles** (rickshaw, palanquin, dog sled) —
  driver isn't IN the conveyance; needs a different mixin.
- **Multi-actor coordination** (sailboat with crew) — beyond
  Drivable; activity-slate territory.

### `teleport` ripples what is on you and refuses what you are attached to

**The rule** (logistics D14, shipped 2026-09-03; surfaced 2026-07-31 by
the "can freight ride the TPA?" question — see
[freight-slate](../slates/trades/freight-slate.md) § *The TPA
question*):

> **Teleport ripples what is *on* you and refuses what you are
> *attached to* — and says why.**

Three parts, all in `Mobile`:

| | |
|---|---|
| **contents come along** | worn gear and a carried pack are *inside* the mover, so the move carries them — otherwise teleport would strip the traveller |
| **slot occupants ripple** | a mount teleporting brings its rider. The `traverse` ripple's own shape: walk the immediate slot level, `seen`-deduped, `ContainmentApi.move` each occupant |
| ⭐ **couplings SEVER** | a **hitched** hauler and a **mounted** rider are coupled by a live-ref pair, not by containment, so the move cannot carry them. `Mobile.teleport` slips the coupling through `unhitch` / `Slotted.vacate` — both ends together — and announces it |

⚠⚠ It USED to refuse: `Mobile.teleport` threw `TeleportRefused` and
three verbs pre-checked a `teleportBlockedBy()` predicate. That was
correct about the data and wrong about the world — it made the spell
feel broken rather than the wagon feel heavy, and ⭐ *"you cannot
teleport while holding a rope"* is not a rule anybody would write on
purpose. The predicate, the error class and every pre-check are gone.

⭐ **You go; what you were attached to does not.** The wagon stands
where it stood and is not lost — a parked vehicle vetoes residency
eviction — and both sides are told, because a player who teleports away
from their cart and is not told has been robbed by a mechanic.

**Silent failure was the part that got killed.** Before this,
`Mobile.teleport` was a bare `ContainmentApi.move` plus narration: the
rider arrived and the horse was simply gone, with nothing said.

Note that this is a *ripple* defect only — it is **not** what keeps
vehicles off the TPA network. Two independent gates already do that:
`teleport` is verb-gated `requiresAnimate`, and travel clearance lives
in an **aether-hosted** wallet a vehicle cannot host
([fasttravel.md](./fasttravel.md) § *Identity-bound clearance*).

## Cross-references

- [slot.md](./slot.md) — substrate, Detail-targeted resolution.
- [posture.md](./posture.md) — `Postures.Mounted` integration.
- [spatial.md](./spatial.md) — `Mobile.traverse` integration.

## History — size and carrying (2026-11-12)

`39d4ba23e..50f562ed4`. Hitching and driving read the hauler's hands; a
cart's bed became a posture seat and a tarp can shut it; leading an
animal by its halter joined `crossExit` beside the tow.
