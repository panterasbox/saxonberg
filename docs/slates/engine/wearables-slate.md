# Wearables slate — sizes, footing, bare feet, the watch on your wrist

> **Status: PARTIAL** — the wearables build (MR !933, 2026-12) shipped all five parts: bodies of their own size, sizes,
> shoes made to a foot and shoeing ([embodiment.md](../../subsystems/embodiment.md) § *Fit*,
> [retail.md](../../subsystems/retail.md) § *Made to order*); the step, the fall, the bare foot, calluses and hooves
> ([footing.md](../../subsystems/footing.md)); wristwatch, smartwatch, the drift and the winding, timers, alarms and
> reminders ([timepieces.md](../../subsystems/timepieces.md)); shoes at the door
> ([sanitation.md](../../subsystems/sanitation.md) § *The commons*).
> **Left:** anywhere outside the testbed to meet it (a cobbler, a shop with sizes, watches) · ground too hot for a bare
> foot · nails and splinters · a loose shoe that comes off in a fall · a sole that sounds like what it is · who makes and
> sells timepieces · what the second worn-through sole says
> **Size:** a tail

## What is still unbuilt

- **The launch world has none of the shops.** At alpha everyone is issued clothes that fit, nobody sells a size, and no
  place has a cobbler, a farrier or a watch: the owner's rulings (*"no cobbler"*; *"no watches for alpha just put them in
  the test fixtures for now"*). The working examples stand in the testbed (`/world/testbed/cobbler`,
  `/world/testbed/thing/timepiece/`), and a town that wants one copies the rows. No launch place lists a hazard either.
- **Hot ground.** Ice and snow go through a bare foot; sun-baked plate and sand do not yet.
- **What else pierces.** Broken glass and sherds cut. A dropped nail, a splintered board and a thorn do not; each is a
  brittle or sharp thing that remembers who left it, as `Shards` does.
- **A loose shoe can come off** in a fall (the owner's W2), and stays on today.
- **A sole's sound.** A bare foot is a band quieter; hobnails and iron on paving ring no louder than canvas. Nothing
  listens yet anyway ([cover-and-concealment-slate](./cover-and-concealment-slate.md)).
- **The second sole.** A pair with soles of its own says when the first wears through; when the second goes, only `look`
  says so.
- **The trade.** Who makes, mends and sells a watch, and what a smartwatch costs its maker →
  [horology-slate](./horology-slate.md).
- **More on the wrist.** `measure body` gives the heart, warmth, drink, sleep, calm and the day's distance. Wind,
  muscle and calluses are kept by the body too, and by the platform's own rule (*any measurement it makes of you is one
  you can read*) belong there: each is a `Reading` row.

## Moved to the slate that owns it

Real parents → [lineage](../society/lineage-slate.md) · message modes, earbuds, the small screen →
[aether-devices](./aether-devices-slate.md) · the reference chain and the Discipline → [horology](./horology-slate.md) ·
trimming, tack, the horse trade → [horsemanship](./horsemanship-slate.md) · a people who go barefoot →
[culture](../world/culture-slate.md) · leather to cut → [textiles](../trades/textiles-slate.md) · foot washing →
[laundry](../trades/laundry-slate.md) · hazards by a rule, a spawned animal's size →
[spawn-distribution](./spawn-distribution-slate.md) · whether a sprain limps → [recovery](./recovery-slate.md) · house
rules written and told in the game, negligence → [law-owed-code](../society/law-owed-code-slate.md) · service kinds from a
pack → [api-normalization](../tech-debt/api-normalization-slate.md) § 8.16

## Rulings that bind whoever builds on it

- ⛔ **A trip is never rolled**, and never comes from nothing: the hazard could have been read first.
- ⛔ **Hazards are authored; none by default.** Nothing makes one appear.
- **No size choice at character creation** (owner): size is inherited, and rerolled with the parents.
- **Sizes are a row** (a size chart), relative to a people; which sizes a shop stocks is the shopkeeper's.
- **Shoes off is the place's rule, and refuses nobody.** No kernel code reads a person's culture.
- **A smartwatch's readings are its wearer's alone**, equanimity's number among them.
