# Footing — the step, the fall, and what the ground does to a foot

A body that goes under its own power puts something down on something: a shoe's sole or its own, on a floor with
whatever lies on it. `FootingMixin` (`lib/ground/Footing.ts`) is that, on `Creature`, for feet and hooves alike.

- What a floor is made of: [ground.md](./ground.md). What a hazard is: [hazard.md](./hazard.md).
- How a shoe fits: [embodiment.md](./embodiment.md) § *Sizes, shoes and socks*.
- The injuries (`sprain`, `blister`, a cut, a frozen foot): [harm.md](./harm.md).

⭐⭐ **Nothing here is rolled.** The same body crossing the same ground the same way always does the same thing,
and every term is something it could have read first. ⛔ And a place that lists no hazard trips nobody: footing is
never on the floor itself.

## The sole

`soleAt(foot)` is what comes down: the outermost thing worn there, else the foot's own outside (its integument), or
for a made body what its kind is made of. It answers a material, the shoe if there is one, the shoe's `tread`
(studs, hobnails; 1 for a plain sole) and how whole it is. What a body stands on is `Body.standingParts()`: the last
part below each limb that serves locomotion.

⭐ **Grip is a material's** (`SolidityMixin.grip`, dry and wet), and a pair's is the geometric mean
(`gripAgainst`), times the tread. Rubber holds wet stone and flat iron does not, and nothing says so but their own
rows.

## The step

A hazard with `standing: true` waits in the place. It states:

| Field | What it says |
|---|---|
| `underfoot` | how it takes a foot: `catch` (a toe on it) · `slick` (nothing to hold) · `''` (what its delivery does: glass) |
| `difficulty` | the care that clears it, `1` being a sober walk by day in shoes that fit. On a slick one, the difficulty for a foot that holds nothing; what the sole holds comes off it |
| `whenGround` | `wet` or `frozen`: it is there only while the floor is, read off the floor; unstated, always. Absent it is neither armed nor perceived |

`stepClears(hazard, mode)` is care against difficulty. Care starts at 1 and

| loses for | gains for |
|---|---|
| a loose shoe (`footing.looseCost`) | a pace under a walk (`footing.slowGain`) |
| a pace over a walk (`footing.paceCost`) | a hazard seen coming: found before, or made out now in light enough to see by (`footing.seenGain`) |
| the dark, by the light band (`footing.darkCost`) | |
| drink (`footing.drinkCostPerBac`) | |
| the load, by its burden band (`footing.loadCost`), weighed last and only when it could decide | |

Only a body in its own gait steps: a rider, a swimmer and a body thrown through a way do not, and what stands on a
shelf is not underfoot. One step is one fall.

## The fall

`takeFall(hazard, mode)` is the one fall, a trap's `trip` included: the hands let go and what they held goes
flying, the body lies down, and the foot is bruised, or at a run turned (`sprain`, which no boot stops). A body on
more than two feet scrambles up again and drops nothing. The room sees either: *catches a foot on a loose cobble and
goes sprawling*, or *Iffy's feet go out from under her on the wet stone*, and after it what she lets go of.

## What somebody left

A brittle thing breaks into its material's `brokenTemplate`; when that is a hazard
(`Shards`: sherds, broken glass) it remembers what it was and who let it fall (`ImpactSpec.by` → `leftBy`). A
bare foot is cut on it and a sole as hard as shoe leather or stout cloth turns it. The cut writes one `harm`
row, unconsented, whose `leftOn` says whether the floor was a kept one. ⛔ `placedBy` is `neverAuthored`: the
applier refuses a row that states it, `leftBy` is the broken thing's to say and names whoever is acting or nobody,
and `setPlacedBy` is the trap kit's, for whoever sets it — nobody can be framed for a harm by a line of YAML.

⭐ **Whoever last let it go is who left it.** Lifted, or put away in something, glass is nobody's leavings; back on a
floor it is whoever's hands or bag it came out of (a crate's: whoever is acting), dropped, thrown, tipped or fallen.
One witness says so, `Shards.onMoved`, which every movement passes and only the movement primitive may call; no verb
does. Glass that breaks where it stands, is authored there or comes back with its floor keeps what it had.

Beside the harm, the two beats `hazard-left` and `tripped` ([narrative.md](./narrative.md)) and the careless-host
trope. A sharp edge asks `footOpenToEdge()`: hardness times how whole the sole is, against
`footing.soleTurnsHardness`, so a worn-through canvas shoe lets the glass in and a sock turns nothing.

## The tread

`tread(floor, distanceM, mode)` runs after every crossing a body makes under its own power, beside `exertTraverse`
(`LocomotionLogic.engageAround`), on the floor of the place it came into and over that place's linear extent. A
rider, a body something else moves and a swimmer never tread. ⭐ Everything is **per meter**: no draw, no clock at the
step, and a line is told once, when its state begins.

| on the foot | what happens |
|---|---|
| a shoe | rough ground wears it (`Durable.wear`, so a resoled boot's *wear* part) by `meters × roughness ÷ (hardness × footing.soleLifeM)`; worn through, it lets the ground in |
| a shoe that pinches | `rub.heel` fills by `tightness × meters`; at 1 both heels blister. A pair that says nothing of its fit rubs nothing, so nobody blisters in what they were issued |
| a soft bare sole | `rub.sole` fills on rough ground, less what the `callus` reserve takes; at 1 the soles are raw |
| any bare sole | a mire to the ankle, waste, and a filthy floor's dirt (`Floor.foulBareFeetOf`, never more than a share of what lies there); ice and snow ache at once and freeze a foot in `footing.chillM`: *Your feet have gone numb and white.*, as the frostbite lands and not again while it lasts. Nothing worn lets the cold through, however thin |

⭐ **A pair of shoes wears as one thing.** It has no left and no right: canvas has one gauge, and a pair with a bill keeps
its two soles on one line (`sole`, count 2), which knows how many have failed and not which. So its wearer is told, once and
nobody else, *Your canvas shoes have worn through.*, or of the first sole to go, *One of the soles of your leather boots has
worn through.*; again only after a mend. A horseshoe says neither: it is thrown.

`Floor.roughness()` is the ground kind's share (rock and loose stone 1, paving and slab 0.4, the rest none) by how
hard its material is, and nothing under snow or ice. **Who:** a person with a body that feels (`isBarefoot`); an animal's
sole, a scale and a hoof are made for the ground, read off the foot's own outside (`footing.naturalSoleHardness`), and a made
body has no feeling foot.

It keeps the day's distance too (`walkedTodayM`), which a smartwatch reads.

⭐⭐ **A body's own sole is one rule** (`NaturalSole`): a stock, in percent, that walking bare moves off where it rests,
and that time brings back by half of what is between, every so many days (`Footing.restFeet`, off the metabolism
slice, which also eases the rubs — so an absence changes nothing). There are two kinds, and a body has the reserve only
once the ground has changed it:

| | rests at | walking bare | comes back |
|---|---|---|---|
| skin (`callus`) | 0, soft | grows it | in a shoe, by `footing.callusHalfLifeDays` |
| horn (`horn`) | 100, whole | wears it | whatever is under it, by `footing.hornHalfLifeDays` |

⭐ **The callus** is installed at a soft-soled person's first bare step. From `footing.callusHardAt` a sole takes any ground. An NPC who comes into the world
barefoot (`costume:` with the shoes removed) starts at 100 (`hardenSoles`).

`look` says *You are barefoot* to anybody (`Creature.soilLookLine`, beside the dirt), and the blisters, the raw soles
and *hard as leather* to yourself alone.

### Shoes at a door

`isShod()` is `true` in shoes, `false` in socks or bare, and `null` for a body nothing made for a foot goes on. A
house rule about footwear reads it and refuses nobody. The subject is `FOOTWEAR`, declared beside the body that notices
(`HygieneMixin.noteEntered`); the law knows it only as a word ([sanitation.md](./sanitation.md) § *The commons* says how
to declare another).

## Hooves

⭐ **A hoof is a body module with a slot of its own** ([race.md](./race.md)): a body has one wherever its body has the
module, and `Body.hoofKind()` names it (`hoof`; `cloven-hoof`, which takes a two-piece shoe). Hooves close the slots over the feet they stand in for, so a centaur and a satyr have nowhere
to put a pair of boots, no foot to measure and no shoe size.

| on hard ground | what happens |
|---|---|
| a bare hoof | its horn wears by distance (`footing.hornM`). At `footing.hornShortAt` the hooves are *worn short* and the first bare one bruises: `goLame` |
| a shod one | the shoe takes it (`Wearable.treadOn`). A `Horseshoe` works loose, no two hooves alike; from half its hold it is loose (which costs care, as any loose shoe does), and at the end it comes off: it lies on the floor, and the hoof bruises |

⭐ **A thrown shoe is remembered by the body, not guessed from a bare hoof** (`thrownFrom`, by slot, kept over a restart).
`Footing.shoeOff(slot, thrown)` is told of every shoe that comes off, by the ground or by a hand, and only the ground's
is kept. `look` says *She has thrown a shoe.* (`hasThrownShoe`) while that hoof is bare and another is still shod; a hoof never shod, or
bared by hand, says nothing.

A shoe is nailed on by hand, `fit horseshoe to <body>` with something that strikes in reach, or by a farrier, `order
shoeing for <body>`: every hoof trimmed and sound and every loose shoe set fast (`Footing.tendFeet`), and a new one
made for each bare hoof, when the shop has the iron for all of them (`CraftRequest.enoughFor`), else none. ⭐⭐ **On
whom:** your own hooves, and a beast's that is yours or nobody's (`Attired.mayBeFittedBy`, the name stamped on it). Never
another person's, whoever pays (*They'd have to order it themselves.*), and never somebody else's beast (*That isn't
yours.*). What comes off goes to the owner of
the body, never to whoever took it off: your hands for you and your beast, the floor beside her for a beast that is
nobody's. ⭐ **Whose is what:** which hoof wants a shoe is what the body has on (`Attired.footSlotFor`: a
bare one first, near fore first, then the loosest; `reseat` puts it there, for whoever is acting, and answers what came off); how a shoe wears,
holds and comes off is the shoe's own (`Wearable.treadOn`, `fitOn`), so the kernel names no horseshoe; the horn, the
bruise and the lameness are the footing's. Iron, studs, the two-piece shoe, the recipe and the slate's `shoeing` service are
the smithing trade's.

⚠ A horse is shod if its row says so (`DraftAnimal.shod`). The shipped working horses are not: a day's work on
paving never wears an unshod hoof short.

## Authoring a place's footing

- List the hazards in the place's `props:`. The commons (`/platform/thing/footing/`) has a loose cobble, a curb, a root,
  a step down, wet stone and ice; a place that is worse or kinder extends one and states its `difficulty`.
- ⭐ **Say it so it can be read first.** `look floor` says what lies there, while it lies there; a hazard nobody could
  have read is a trap.
- ⛔ A hazard states what it is, never where hazards come from. Nothing here makes one appear on a schedule, and
  nothing in the game yet says *put traps in this extent by this rule*: that is a question about the world, undesigned.
- A `difficulty` that the worst issued pair clears at a walk in the dark is a street's. Over 1 it puts a sober walker
  down by day.

⭐ **The launch world lists no hazard**, pinned beside the content (`test-fixtures/source/launch/__tests__/footing.test.ts`):
not the lounge or Dave's Bar, not Market Street, not Saxonberg. Glass on a floor there is glass somebody dropped, and it
is on their record; any issued shoe turns it. The testbed's cobbled yard is where the footing rows are used.

## Dials

`footing.*`, in the platform pack's `documents/settings/body/footing.settings.yaml`, each with what it comes to in meters or
steps, and read at use.

## Cost

Every own-power crossing of every body runs `tread` once and `stepClears` once for each hazard in the place, so each
reads what is on the foot once and asks the rest only of what is there. A shoe's pinch is measured when what is on
the foot, its cut or the foot itself changes. `Mobile.crossing.bench.test.ts` and `Wearable.fit.bench.test.ts`
(`pnpm test:gym`) print the cost.

## Staging it in a drive

| state | how |
|---|---|
| a body's height and foot | `testharness body-measure <body> <stature> <foot>`, or the wire harness's `measure` |
| a garment of a size, in hand | `testharness garment <row> <size>` |
| a hazard at a spot, and who left it | `testharness hazard <row> here [by <who>]` |
| calluses | `testharness pool me callus <n>`, after one bare step (which installs the reserve) |
| wet, ice | `testharness weather-pin` and `air-pin`; the ground follows when the weather next turns, inside six hours |
| the dark | `testharness light` |
| a shoe about to be thrown | its `setSeat`, through an `eval` on the testbed |
