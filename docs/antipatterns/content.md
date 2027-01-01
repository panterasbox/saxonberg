# Antipatterns — Layer: content

Read when authoring rows, templates, rooms or a pack. Highest priority first. Each entry's fields and the organizing principle: [antipatterns.md](../antipatterns.md).

## A Row Key the Hydrator Never Writes
> **ap** · reach `layer:content` · guard `judgment` · caught `drive` · live
> **Rule:** Don't author a data: key that names no persistent field (material: vs _materialPath) — the Hydrator silently skips it.

**ANTIPATTERN**: authoring a `data:` key that names no persistent field
of the row's class — `material:` where the field is `_materialPath`.

The Hydrator iterates the class's `fieldMeta` and reads `data[field]`
for each; a key it does not iterate is not an error, not a warning, and
not a field. **49 rows across eight packs** authored `material:` and had
no material: the barn's wheat was "not grain" at the mill, a loaf had
nothing to eat, a plant was made of nothing, and `lint:perishable` —
which reads `_materialPath` — had 28 fewer rows to look at than the
world contained. Found the day a drive typed `mill wheat` at a sack.

⚠ There is no gate for this yet — a key is only wrong relative to a
class's composed `fieldMeta`, which is a runtime fact the textual gates
cannot see. The install step could validate `data:` keys against
`describeClass`; until it does, **`_materialPath`** is the field, and a
row test that pins `.material` is pinning a dead key.

## A static exit whose destination is a SHARED room template
> **ap** · reach `layer:content` · guard `judgment` · caught `drive` · live
> **Rule:** Don't author a static exit to a template cloned per instance — the minting provisioner installs a deferred exit per instance.

An `exits:` entry names a template path, and the engine resolves it with
`StuffApi.singleton` — which **creates the template as a live place** if
nothing is there. That is correct for a singleton room and quietly wrong
for a template that exists to be cloned per instance.

Hinkley Lane authored `north -> /world/…/hinkley-hills/yard`, the shared
template every sold lot's yard is minted from. Walking north stood the
*template* up as an unowned yard on nobody's lot, that any player could
enter and cultivate — and it then collided with the minted per-lot
identities at the singleton guard. No unit test could see it: the exit
map was correct, the destination resolved, the room described itself.

It was also never expressible. A subdivision has N lots and N rooms, and
no one static exit can mean "yours".

### BAD (one authored edge, N possible destinations)

```yaml
# lane.yaml — names the template every lot clones from
exits:
  north:
    destination: /world/terminus/hinkley-hills/yard
```

### GOOD (the provisioner installs one deferred edge per instance)

```typescript
// PlatWarren.ensureGate — hung as lots sell, re-hung at boot from the
// title registry, directioned by the lot's own leaf.
const gate = StuffApi.createSync(
  () => new LotGateExit(street, this, lotExtent, direction),
);
await street.addExit(gate);
```

`DeferredDestinationExit` is the base — the destination faults in on
traversal, so a street with a dozen sold lots materializes no rooms until
someone walks through a gate. `DormDoor` is the shipped precedent.

**The tell:** if a room's template is cloned more than once, nothing may
author a static exit *to* it. Ask "how many live rooms could this edge
mean?" — if the answer is not exactly one, the edge belongs to whatever
mints the instances.

## Two things in one room answering to one word
> **ap** · reach `layer:content` · guard `judgment` · caught `drive` · live
> **Rule:** Don't let two objects in a room claim one keyword (substring match) — one word, one owner; object owns doing, detail owns looking.

`look rail` at Dave's Bar returned the bar STOOLS. `look tap` returned
the neon signs. In both cases the room card's own button — labeled "the
back-bar", labeled "a beer tap" — sent the command that produced
something else.

⭐ **Keywords are human-usable tokens for a command-line interpreter, and
a word three fixtures claim is not a token — it is a prompt generator.**
Five fixtures in one small room were fighting over `bar`, `rail`,
`shelf`, `taps` and `handle`, which are exactly the words a drinker
types. Measured before the cut:

```
look tap   -> 3 matches: a beer tap, a water tap, the bar
look rail  -> 3 matches: the back-bar, the well, the bar
```

### The rule: one word, one owner — and the owner is what the build calls it

`rail` is the back-bar because that is what `house stock` reports, what
the restocks beat shelves onto, and what the room's own prose means by
"the rail is stocked by BUYING". Pick the owner from the language the
rest of the system already uses, not from what reads nicely on the row.

### The corollary: the object owns DOING, the detail owns LOOKING

A room detail and a real object often describe the same thing — the bar
counter is an object AND a `slab` detail; the teller counter is an object
AND part of the `vault` detail. Both claimed `counter` / `till` /
`grille`.

Split them by what the word is *for*: the object keeps the words you act
with (`bar`, `counter`, `till`), the detail keeps the words you look
closely with (`slab`, `woodwork`, `scars`, `sunrise`).

### ⚠⚠ Matching is SUBSTRING containment, so a keyword claims every word inside it

`scope-walk.ts` scores with `keywords.some(kw => kw.includes(query))`.
Not equality, not prefix. So:

- `speed-rail` answers to `rail` — and so does `speedrail`. Removing the
  hyphen fixes nothing; the string has to stop containing the word.
- `back-bar` answers to `bar`. `ice-bin` answers to `ice` and `bin`.
  `wash-basin` answers to `wash`.
- ⚠ And the nonsense case, found in the shipped bar: **`look ice` matches
  the JUICER**, because "ju-*ice*-r" contains it. So does
  `juice-bottle`. No content edit can fix that one — it is the matcher's
  rule, and it is worth revisiting (a prefix match would keep `juic` →
  juicer while dropping `ice` → juicer).

### What to leave alone

Multiplicity is not collision. Twelve coupes all answering `coupe` is the
glass pool working, and the disambiguation prompt is the correct answer
to "which one". Likewise a station hall with a departures board and a job
board: two real boards, one honest question.

### Finding them

A sweep over every room's `details` keywords against the keywords of the
rows its `props`/`adornments` name, comparing by substring, found
every instance in the shipped world in one pass. ⚠ It only sees the YAML
half — a class that sets its keywords in a constructor (`Tap.ts`) is
invisible to it, which is an argument for a real lint rather than a
one-off script.

## A second object answering to a keyword something in the room already claims
> **ap** · reach `layer:content` · guard `judgment` · caught `drive` · live
> **Rule:** Don't place a second object answering a keyword already claimed in the room — the disambiguation prompt stalls the session.

**Wrong** — two things in one room answer to `hearth`:

```yaml
# the oven row, shipped
keywords: [clay, oven, hearth, furnace]
# …and a Hearth placed in the same room's props:
keywords: [hearth, fire, fireplace, grate, hob]
```

**Right** — put it in a room where the word is unclaimed, or give the
newcomer a name of its own.

⭐ **Why it matters more than it looks.** `light hearth` becomes
ambiguous, the binder raises a disambiguation prompt, and until somebody
answers it **the session answers nothing else**. Over a socket that is
indistinguishable from a deadlock, and it cost three drive runs and two
(correct, unnecessary) reentry guards before a ten-second unit test
said *the engine is fine, look at the content* (2026-09-24).

⚠ A player hits it identically. It is not a test artifact.

**The diagnostic lesson, which generalizes past keywords:** a session
that stops answering is not evidence of a deadlock — it is evidence that
**something is waiting**, and a prompt is the cheapest thing that waits.
Check for an unanswered prompt before you go looking for a cycle, and
reproduce in a unit test early: a unit test that *passes* is the fastest
way to be told you are chasing the wrong subsystem.

## A holder's prose describing an occupant that can be REMOVED
> **ap** · reach `layer:content` · guard `judgment` · caught `drive` · live
> **Rule:** Don't let a holder's prose describe an occupant a player can get — describe only what stays true; the occupant describes itself.

**Wrong** — the well's authored prose describes the pump set in it:

```yaml
# village-well.yaml — and the pump is a thing in `props:`
longDescription: >-
  A ring of dressed slate … and a cast-iron pump bolted to a post over
  the hole. Its handle is worn bright where the hands go.
```

`get pump from well`, and the well still describes a pump with a bright
handle, over a contents list that is empty. The deep well did the mirror
image: *"the iron of it is gone"* printed directly above *"In it: a force
pump"* once a player set one there.

**Right** — the holder's prose says only what stays true whatever is in
it (*"a stout post over the hole, bolted for a pump"*), the occupant
describes itself, and `look` lists the contents. ⭐ The test: **if a
player can `get` it, the container's prose may not mention it.** A
fixture that cannot be removed (the intake pump: 1,200 kg, fixed in
place) may be described freely.

⚠ No suite can see it — every assertion passes, because each sentence is
individually true at boot. A browser walk found it (the pump build,
2026-10-10). The same build's rooms had it too: the pithead yard said *"a
pump stands over the village well."*

## Moving a whole VERB to a pack when only the network is the pack's
> **ap** · reach `layer:content` · guard `judgment` · caught `review` · live
> **Rule:** Don't move a verb to a pack when the kernel owns some forks — keep the verb, delegate the pack's forks via a declared interface.

The pack cut asks *what is content?* — and a verb that only a pack's
content can service looks like an easy answer. It usually is. The trap is
a verb with **several forks, only some of which the pack services**.

### BAD

```
packages/content/tpa/source/idea/cmd/movement/TeleportController.ts
packages/content/tpa/documents/cmd/movement/teleport.command-view.yaml
```

`teleport` had four forks. Two were the *network's* (the departures
board, the fare-and-clearance ride). Two were the **kernel's**: free
movement inside an extent you hold authorial title over, and the anchored
spell any caster can pay for. Moving the file moved all four — so on a
platform-only boot nobody could teleport at all, including the people
whose entitlement had nothing to do with the Teleport Authority. *You
must not need the TPA to teleport.*

⭐ **The tell is a kernel file naming a pack path.** `AuthorMixin` was
left contributing `system/tpa/cmd/movement/teleport.yaml` — a kernel
mixin pointing at a view that does not exist unless a pack is installed.
`lint:gates` does not catch it (a view path is not a gate string) and
nothing else did either; the shipped kernel simply lost a capability. If
the kernel has to name your pack to keep working, the cut is wrong.

### GOOD (the verb stays; the pack answers a declared shape)

```ts
// lib/travel/TravelNode.ts — the kernel declares what it will talk to
export interface TravelNode {
  renderDepartures(viewer: Stuff & Sensor): Promise<string>;
  ride(traveler: Stuff, spec: TravelRideSpec): Promise<TravelRideOutcome>;
}
```

The verb keeps the forks that are the kernel's and delegates the two that
are the network's to whatever answers `TravelNode` — found structurally
by the verb itself, so neither side imports the other. A refusal of
`route-not-found` **falls through** to the spell: a terminal is a
convenience, not a permission.

⭐⭐ **The test: delete the pack and the verb must still do something
CORRECT**, not merely fail politely. If it must, the *capability* is the
kernel's and only an *implementation* is the pack's. When the capability
itself is the pack's — `hew`, `smelt`, `garnish` — the verb goes with it,
and that remains the ordinary case.

Decided 2026-09-03 (the TPA reform sweep), after the build shipped the
wrong cut and it was caught in review. See
[content-packs.md](../subsystems/content-packs.md) § How a kernel VERB
reaches pack behavior.

---

## A pack subclass for a field the kernel already models
> **ap** · reach `layer:content` · guard `judgment` · caught `review` · live
> **Rule:** Don't ship a pack subclass just to carry a field — add an opaque kernel field when it is a fact about the kernel object.

A pack **cannot add a field to a kernel class**, and the failure is
silent: `fieldMeta` is what the Hydrator reflects through, so an
undeclared key in `data:` is discarded and the object comes up as though
the author had written nothing. The reflex is to ship a subclass.

### BAD

```ts
// trade-mining/source/idea/MineZone.ts — a CartesianZone that carries `deposit`
export default class MineZone extends CartesianZone { /* one field */ }
```

That works, and then the zone covering a whole TOWN has to be classed
`MineZone` — asserting *this town is a mine*, when Rejection is the town,
the Ferrow is the orebody and the diggings are the workings on it.

### GOOD (a kernel field holding an opaque citation)

```ts
// lib/zone/SpatialZone.ts
static fieldMeta = { /* … */ deposit: { persistent: true, authorable: true } };
```

⭐ **Ask what the field is a fact ABOUT.** A deposit is a property of the
ground, exactly as `elevation` is; the kernel carries the citation string
and never interprets it, so it never imports the pack — the same contract
`Locality._reach` uses for a watercourse. Ship the subclass only when the
CLASS is genuinely yours.

Decided 2026-09-02 (the metal chain sweep), after `build/water` settled
the same shape twice.

---

## A self-referential DETAIL that shadows its own object
> **ap** · reach `layer:content` · guard `lint:ground` · caught `commit` · live
> **Rule:** Don't author a detail named after its own host (floor on a Floor) — it shadows the object; details are for sub-features.

A `Detailed` host authoring a detail whose id is the host's own name —
`floor` on a Floor, `door` on a Door — makes the detail win the MQL
resolve, and **a detail's description renders without the host's
`markupAugmenters`**. Everything the host derives about itself
disappears at exactly the spot a player looks for it.

### BAD

```yaml
class: /platform/thing/Floor
data:
  keywords: [floor, ground]
  details:
    floor:                       # ⚠ the host is already called `floor`
      description: A featureless plain floor.
```

`look floor` binds the DETAIL. The floor's own derived sentence — *"It
is granite, set as paving."* — is never rendered.

### GOOD

```yaml
data:
  keywords: [floor, ground]      # the OBJECT answers to its own name
  details:
    track:                       # a real sub-feature, which is what details are FOR
      description: A pale diagonal worn across the flags.
```

⭐ The self-detail was a workaround from when a floor was not addressable
by its own name; the class-level keyword union retired the need for it
and left it actively harmful. Found 2026-09-24 by the ground build's
drive, and gated by `lint:ground` clause (f).

---

## A cartesian location that authors no `coords`
> **ap** · reach `layer:content` · guard `lint:locations` · caught `commit` · live
> **Rule:** Don't ship a cartesian location without coords — it joins no zone; give it a zone and coords, never delete the coords.

`Location.setCoords` is the **only** path by which an authored
row joins a zone. A cartesian row with no `coords:` is therefore not
sitting at the origin — **it is in no grid at all**, and it silently
inherits nothing a zone carries: no `address` and so no Locality, no
`atmosphere.*` override, no celestial profile, no `stocks`, no `deposit`.

Nothing throws. Nothing logs. Sixteen rooms shipped that way — every
trade floor in the repo — and all of them read as fine, because nothing
they had lost had been asked for yet.

> **Every location plots on some coordinate system.** The only exemption
> is a position a warren or floorplan assigns at runtime.

⚠ And the fix is a zone, never fewer coords. An earlier revision of
`lint:locations`' own failure message advised *"delete the coords rather
than inventing a zone for one room"*; that advice was taken and it was
backwards — deleting them does not unbreak the room, it un-houses it.

Enforced by `pnpm lint:locations` (`unplottedLocations`), whose exemption
list is the two rosters a reviewer already reads.

## Copying a Neighbor Row's Lines
> **ap** · reach `layer:content` · guard `lint:row-repeats` · caught `commit` · live
> **Rule:** Don't start a row by pasting a neighbor's — extend the kind, state only what differs, and choose name, species, words and dossier for this one.

**Don't:** start a new NPC, animal or thing by pasting a neighbor's row and
editing the name. The copy carries every line the neighbor never needed —
its `register: indefinite` (the engine default), its `lifecycleState: alive`
(the kind's), a `class:` equal to its parent's — and teaches the next
author to copy them too. Before the agent-rows build, **1,196** rows stated
`register: indefinite` and **148** agent rows stated `lifecycleState:
alive`; ninety-six people were `homo sapiens` because test content stood up
one species everywhere, and that repetition read like a pattern.

**Do:** extend the kind (`/platform/agent/person`, `/platform/agent/animal`, or a
kind under them), state only what differs, and choose the per-individual
fields — name, species, words, the dossier — for this one. A value you are
about to write on a third row belongs on a parent. `lint:row-repeats`
refuses a dead line (arm D, at zero; `--fix` deletes it) and counts pasted
lines on the agent branch (arm P, a ratchet). See
[templates.md § A row states only what is its own](../subsystems/templates.md).
