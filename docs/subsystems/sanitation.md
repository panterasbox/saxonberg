# Sanitation — the body's output, the places it goes, and who keeps them

Every body that eats and drinks fills, and says so in words; `relieve`
empties it into a **sink** — a toilet that flushes down its premises'
drain, a vessel, or the floor where you stand. Where it goes is a fact
about the place (its title claim cites a drain), and whether the place is
kept is a fact about its people: the dirt remembers who left it, the
holder's house rules say what a place is expected to be left in (its
**norm**), and the commons tropes read who left
a place worse than they found it, who cleaned up after somebody else, and
whose unwashed hands an illness came from.

⭐⭐ **The act is one short verb; the lesson is everything around it.** A
trip to the restroom is a sentence and a flush. What the build models is
the plumbing behind the wall (the premises' sink, the reclaimer on the
mana line, the Wharfside outfall and the river below it), the supplies
somebody has to buy and carry, the toilet that wears and the plumber who
mends it, and the seat somebody is paid to keep.

Built by the sanitation build (2026-12, plan and requirements retired at
its merge). It reversed a standing decision — *characters do not excrete*
(metabolism § Deliberately not modeled, furnishing's bathroom row).

## The body fills

`EliminationMixin` (`lib/metabolism/Elimination.ts`), on `Creature`, outer
of `Metabolic` — no second clock: it rides the metabolic slices.

- **Stocks are fields in physical units, not reserves** — `bladderL`,
  `bowelKg`, `bowelWaterL`, `gutTransitKg`, `urgentDwellS`, on the body's
  snapshot (`holder_snapshots`). Capacity scales with mass: bladder 0.5 L,
  bowel 0.4 kg at 70 kg; both clamp at capacity (the limit is a dwell, not
  an overflow).
- **The fill** — the bladder takes the kidney's share (0.7) of the basal
  hydration drain, halved asleep and falling linearly to zero under 30 %
  hydration; the water a full hydration reserve could not hold; and a
  diuretic's draw (0.01 L per gram of alcohol, 0.004 L per caffeine point,
  taken out of `hydration`). Beer reaches the urge before water. Two trips
  at *could* in 8.5 game hours (a two-hour session at 4.25×) on an ordinary
  day is pinned by a unit test.
- **Fiber is derived** — residue = ingested mass − the row's water, carb,
  sugar, fat and protein (amounts per kg); it enters `gutTransitKg` and
  moves to the bowel as the stomach empties. Bread and prunes go more than
  milk of the same mass. `vomit()` clears the transit.
- **Who** — `WasteMixin` (`lib/species/Waste.ts`) is the species
  capability, composed by `Animal` (the `SleepMixin` shape). A shade, a
  construct and a corpse produce nothing: `producesWaste()` is the species,
  a living body, and the switch `body.relief.mode` (`on` | `off`). Off, or
  not a producer, `relieve` answers *You don't do that.*
- **The urge in words** — `urgeBand()`: `none · could · need · now` at
  40 / 70 / 90 % (dials under `body.relief.*`, `settings/body/body.yaml`);
  a cramping gut reads `now`. The ladder is `ExertingMixin`'s third
  (`BodyState.relief`): *You could use a restroom.* / *You really need to
  go.* / *You need to go now.*, said once per band; the BODY shelf row
  carries the word *restroom*, never a number. A night's logout comes back
  at no more than *could* (D121: the first beat after it retells the urge).
- **The mind** — `EquanimityMixin.mindThrottle()` slows recovery at
  `need` (×0.9) and `now` (×0.75) (`mind.urgeNeedRecovery`,
  `mind.urgeNowRecovery`).
- **Sleep** — a rising need wakes a sleeper (`WakeCause` `'need'`): *You
  wake. You need to go now.*
- **The limit** — the dwell accrues only awake at `now` and fires
  `loseControl()` at `body.relief.holdH` (18 game hours): once, the
  underlayer (what the legs wear) and the floor soiled, marked as an
  accident (nobody's fault), one line to the room. Asleep it holds still.
- **`emptyUnseen()`** — stocks to zero with no deposit: an NPC back from off
  stage, a housetrained animal, a staged feed (`TestHooks.nourishCharacter`).

## `relieve`

View `platform/content/platform/cmd/bulk/relieve.yaml` (`category: bulk`,
beside `vomit` — where matter leaves a body); controller
`platform/idea/cmd/bulk/RelieveController.ts`, pure IO:
`excretionPlanFor()` → `this.refuse(context, answer)` or the act, worded by
the reason rows under `platform/content/reasons/relief/`.

⭐ **One decision, on the body** — `excretionPlanFor({ where, only })`
(async): not a producer → `does-not`;
nothing due → `not-due`; `here` → the floor; `in <vessel>` → the vessel (the
bowel only into an open one of at least `body.relief.potLitres`, else
`wont-do`; holding anything but its own kind → `not-empty`; full →
`vessel-full`); bare → a `Toilet` in the body's own container, else
`use-stall` when the place holds a `Booth` with a toilet, else the
premises' amenity answer (below). `--bladder` / `--bowel` go with one. Instant.

`excrete(plan)` empties, hands one `WasteLoad` to the sink, spends four
sheets of paper from a holder in reach for a bowel movement (none → *There's
no paper.* and dirtier hands), leaves a small deposit on each hand carrying
the load's pathogens, and says the urine line — *pale* above 60 %
hydration, *yellow* 30–60, *dark* below — when the bladder emptied.

## Sinks — the `WasteSink` protocol

`lib/supply/WasteSink.ts`: `serves(premises)`, `sinkState(): SupplyState |
null`, `takeWaste(load)` — `WaterSupply` reversed. `WasteLoad` carries
`urineL`, `solidsKg`, `waterL` and `carrying` (`CarriedLoads`,
`lib/cleanliness/CarriedLoads.ts`: organism → load, whose it was, the act).
Three implementers:

- **`Conduit`** (the water pack's, `content/water/src/thing/Conduit.ts`), a
  disposal main: a flush joins a stock in transit released as a first-order
  decay over the sewer's mean transit (an hour), so `dischargeLoad()` rises
  with each flush and is back at the row's standing discharge within hours.
  Runtime only — nothing is persisted per use; a restart loses at most a few
  hours of sewage in transit. The river below reads it through
  `WatercourseCatalogue.contaminationAt` (organic dirt survives 0.55 a reach,
  diluted by the flow). Every Terminus district and Hinkley Hills drain to
  the Wharfside city outfall.
- **`Midden`** (`platform/thing/Midden.ts`) makes compost.
- **`Reclaimer`** (arcana, `content/arcana/src/thing/Reclaimer.ts`) — the
  lounge's: `ManaPowered` on the lounge's mana main, it returns the water
  (flush, urine, the bowel's) to the cistern and unmakes the solids at a
  price derived from rows — dry mass × the `waste` material's specific heat
  × the rise to its ashing temperature ÷ 0.85, at 1 kJ a τ. The main shut,
  it takes nothing (`sinkState`), and the toilet won't flush.

⭐ **The drain is a premises citation.** `wasteSink: <path> | none` on a
title claim, read by `ParcelApi.wasteOf` (the twin of `waterOf` /
`powerOf`); the toilet names no sink. The citation is re-checked at the act.

## The water closet

- **`Toilet`** (`platform/thing/Toilet.ts`) — a bowl on a drain, a `Thing`
  (fixed), `Soilable`, `Durable` through `Assembled`, `Supplied`
  (`lib/supply/Supplied.ts`, moved out of `WaterFixture`: its premises'
  supply). `flushWith()`: not broken → premises → `wasteOf` → the sink,
  which must serve the premises and be able to now → the flush water →
  `takeWaste` → wear. Any failure keeps the load in the **bowl** — a site
  with dirt on it and a name (an unflushed bowl smells, `look toilet` reads
  *It holds … waste.*); the next good flush takes it. A full bowl is an
  outcome at the act, not a plan refusal. Ordinary use leaves a little film
  on the toilet and its floor with no name (wear is nobody's).
- **Wear** — 0.01 a flush, in the part the row's bill names `role: wear`:
  the **leather valve**. Worn to 0.3 it won't flush (*It is broken.*) while
  the leather is still there to mend; `repair toilet` under `plumbing`
  (trade-plumbing's `water-closet` recipe) with a mending kit and leather
  stock mends the valve, never the porcelain. Wear survives a restart.
- **`Basin`** (`platform/thing/Basin.ts`) = `Soilable(WaterFixture)`: a hand
  wash leaves a film. Somebody else's untold dirt on it is found by the next
  one who washes there (`noteFoundBy`, as a toilet's bowl by its next user). A bare `wash` uses the nearest soap in reach and says
  *, with soap*; soap is spent by mass (`consumesPerWash`), about thirty
  washes a bar.

## The enclosure

- **`Booth`** (`platform/thing/Booth.ts`, kernel) — a one-person
  enclosure: `Fixture(Sealable(ExitableVessel))`. `canEnter`
  refuses a second agent; a shut booth is the room's for light and smell,
  never for sound (the flush is overheard, *uses the toilet* is not).
  `go stall` takes a free one. `TpaBooth` is `Singleton(Booth)`.
- **`Stall`** (generic-objects, `content/generic-objects/src/thing/Stall.ts`)
  = `Props(Lockable(Booth))`: an inside latch; `out` from a latched stall
  unlatches. There is no `wash` inside (no water).
- **A dropped body stays put.** A dropped connection is nothing special in a
  stall or a drop-in: the body stays where it stands, as anywhere else (the
  owner, 2026-12-23 — a `Vacating` protocol that walked it out was deleted in
  review as an antipattern dressed as a pattern). An occupied stall is the
  premises' to deal with — the house's key, the constabulary (`mod eject`),
  and in time the player's own setting for what their body does on a drop:
  [bathroom-slate § Occupied stalls](../slates/world/bathroom-slate.md).

## The drop-in door

A café's *door marked RESTROOM* is a way whose far side is minted per
door (generic-objects): the kind row `/stuff/idea/exits/restroom-door`
on `DropInDoor` (the premises names it as where you go from the place — an
`amenitiesAt:` entry on its title claim, `{ restroom: { via: restroom } }` —
and the way carries no such word); with no destination it mints through
`DropInWarren` (`Singleton(ZoneMinting(CirculationWarren))`) one
`DropInRoom` — *A small, clean restroom: a toilet, a basin under a mirror, a
light. The only way is out.* — on its host's premises, lit, with a worked
floor. One occupant (*The restroom is occupied.*); the last one out destroys
the copy, so the next gets a clean room. A destination-less `exits:` entry
goes through `applyExits`.

## The amenity answer — the premises' word

Where a body's need is met is a fact about the **premises**, so it is
cited on the title claim beside its water and its drain (review R1d, the
owner: *"the amenities thing is also specific to like certain places
only"*): `amenities:` for the premises as a whole — `{ restroom: none | {
elsewhere: "<a sentence>", at?: <its place> } }` — and `amenitiesAt:` for one
place of it, keyed by the place's template path — `{ restroom: { via: <its
exits: entry> } }` for a restroom door, or its own `none`/elsewhere. Both
ride `ParcelRecord` (`lib/parcel/Amenity.ts` holds the closed word list —
`restroom` today — and the checked record; `PackLogic` checks a manifest's,
and a place key must lie under the claim's extent).

`ParcelApi.amenityOf(premises, need, place?)` — `wasteOf`'s twin, paths in,
`SecurityPolicies.Public` — walks the covering row and each `parentParcel`
above it: the first row with an `amenitiesAt` entry for the place gives its
`via` and, when it says so, its `none`/elsewhere; else the first row whose
own `amenities` says answers. A `none` names the first elsewhere above it as
the nearest; nothing anywhere is `unanswered`. It returns `{ via, answer }`
and resolves no way: `EliminationMixin.noToiletHere` asks with the room's
`premisesPath()` and template path, takes `room.getExit(via)` while it stands
built → *The restroom's through that door.*, and otherwise words the answer —
*There's no restroom here. The restroom is downstairs.* (an elsewhere), or
*There's no restroom here. The nearest is the public convenience on the
market square.* and the backticked way to go anyway (a `none` and its
nearest). ⚠ The door is the place's entry, never the way's word: an `amenity`
field on `Exit` answered *no* on every way but one kind row (!918). A grant
fills a row that says nothing of amenities and never overwrites one.

Shipped: the lounge's claim (*The restroom is downstairs.*, `at` the
restroom), the general store's (the convenience as the elsewhere; the shop
floor `none`), and the market's `amenitiesAt` for the café (`via: restroom`)
and the Sump's bar (`via: east`).

⭐ **`lint:restrooms`** (`scripts/check-restrooms.ts`, a ratchet, ceiling
143) reads the manifests: an indoor place row answers when an `amenitiesAt`
entry names its path (a `via` must name one of the row's own `exits:`
entries), when the longest-prefix claim over its path or a parent parcel
above declares `amenities.restroom`, or when it is born with a toilet.

## The commons — norms, `leftBy`, beats and tropes

- **Norms are house rules** (review R1a, the owner: *"Norm on every Zone
  feels off"*). A norm is a typed clause of a provision in the holder's
  house rules (`law` documents at `<extent>/law/`, `process: proprietary`):
  `enforcement: norm` and `norm: { <subject>: <value>, …, at?: <a path under
  the extent> }` (`NormClause`, `lib/governance/Law.ts`). The law reads what
  is the law's: the citation, `at`, a non-`norm` enforcement, a
  non-proprietary instrument and an `at` past the extent are refused by
  citation. `LawCatalogue.normAt(subject, paths)` walks the covering parcel
  and its parents; the longest `at` wins, the nearer parcel first; a write to a
  `law` document goes live at `DocumentLogic`'s funnel. Shipped: Dave's Bar
  2.4 (*Staff wash their hands before they serve.*, `at` the bar), the
  lounge's 3.1 (*Leave the restroom as clean as you found it.*, `upkeep:
  clean`), and *House Rules of the Sump* (*Nobody here minds the state of
  the restroom.*, `upkeep: soiled`, at `/world/terminus/law/`), and the
  example of `footwear: off`, the towpath cottage's (*Shoes off at the door,
  please.*, same place).
- ⭐⭐ **What a house rule can speak of is declared by whoever can judge it**
  (the owner, 2026-12-27: the law does not know what a shoe is). No
  governance code names a subject. Four ship: `UPKEEP` (`Soilable.ts`, one of
  the soil bands), `STAFF_WASH` and `FOOTWEAR` (`Hygiene.ts`), and
  `TABLE_SETTING` (`lib/craft/PlaceSetting.ts`: the word a table is laid to
  when nobody says one).
  **To add one**, in the kernel or in a pack's `src/`, export a
  `NormSubject` (`lib/governance/NormSubject.ts`) beside the mixin that
  judges it, and read it there:

  ```ts
  export const WEAPONS = new NormSubject<WeaponsRule | null>('weapons', {
    unstated: null,                                  // what silence means
    legal: `is one of ${WEAPONS_RULES.join(' · ')}`, // ends "norm weapons …" in `errors`
    read: (stated) => WEAPONS_RULES.find((r) => r === stated), // undefined = refused; may be async (a row's name)
  });
  const rule = await new Commons(place).rule(WEAPONS); // WeaponsRule | null
  ```

  That is all of it: a holder may now write `norm: { weapons: checked }`.
  Write it as one `export const … = new NormSubject` — it is found by reading
  the source (`SourceTreeApi.declared`: the kernel and every discovered pack),
  so it does not matter which module loads first. A subject nobody declares
  (a pack this server does not ship, a word misspelled) and a value its judge cannot read
  are each said once in `errors` and count for nothing; the document's other
  rules stand.
- ⭐ **Shoes at the door** (`footwear`): a person who comes in where a rule
  speaks of shoes raises `entered-shod` or `entered-unshod` (v5), between the
  guest and whoever holds the place's title (`Commons.holder()`: a person, an
  organization's proprietor, else the institution). Asked at the crossing
  (`HygieneMixin.noteEntered`), in memory after an extent's first read. A
  sock is no shoe; a hoof has none to take off; the holder at home is nobody's
  guest. Nobody is refused, and it reads the PLACE's rule, never a culture.
- **The commons is a value** — `new Commons(place)`
  (`lib/cleanliness/Commons.ts`), built where it is read: `surfaces()` (the
  floor, what stands there, what stands in a stall), `upkeep()` (the house
  rule, else *marked* where the place holds a toilet, else nothing — the one
  default), `rule(subject)` (what the house rules say on
  any subject, in its own type), `band()` (the worst kept surface), `past()`,
  `holdsBasin()`. No place class carries a norm. The engine never refuses on
  one; the Sump is `soiled`, so the same unflushed stall plays nothing there.
- **Dirt remembers who left it** — `SoilableMixin.leftBy` (`site|kind` →
  the identity path and an `accident` mark) beside `deposits`, persisted
  with them; a wash, sweep or flush that takes the deposit takes the name. A
  soap wash leaves residue, so a name goes with the last of its dirt.
- **Beats v3** (`lib/narrative/Beat.ts`): `soil`, `tidy`, `trace`, all
  non-durable, raised by the one object whose state holds both people —
  `SoilableMixin.noteFoundBy(finder)` (asked by the crossing of the arrival
  floor that remembers somebody, by a booth on entry, and by a toilet or a
  basin at its next use — R1c, basins 2026-12-23; it reads its own place's rules only when somebody else's
  untold dirt is on it), its cleaners (`tidy`),
  `HygieneMixin.noteLeftUnwashed(placeLeft)` (asked by the crossing for a
  body leaving with its own dirt on its hands; a place with a basin, then its
  upkeep; witnesses from `PerceptionApi.witnessesOf`),
  `EmployedMixin.judgeShift()` and `VitalsMixin` at symptom onset (`trace`).
  Seven seats on `NarrativeApi.occurred`. See [narrative.md](./narrative.md).
- **The tropes** — nine rows for seven tropes in `morality-commons`
  (seven in `tropes/commons/`, *Typhoid Mary* and *Fouling* beside the
  roster's others): *Leaving It for the Next Person*, *Cleaning Up After
  Someone Else*, *Covering for Someone*, *Just Doing the Job* / *Letting It
  Go*, *Didn't Wash Your Hands* (and *…on the Job*, doubled), *Typhoid
  Mary*, *Fouling Someone's Doorstep* (a `relieve here` in another player's
  home is shipped `harm`, unconsented). Third-person tellings over role
  names; the place and the organism are beat params (`{{ place }}`,
  `{{ organism }}`), never literal in a row.
- **The trace** — `CarriedLoads` ride waste → hands (`carried` on
  `SoilableMixin`) → food (`HygieneMixin.handInoculum()`) → the eater (the
  affliction's `carriedFrom`); at symptom onset `trace` is raised once.
  Hands that come up clean carry nothing.

## The keepers

- **The cleaner seat** — a position on Dave's Bar (`panterasbox-lounge`,
  `world/lounge/idea/business.yaml`): one place, `wageRate: 1`,
  `keeps: [/world/lounge/place/restroom]` (`PositionData.keeps`, see
  [employment.md](./employment.md)), duty `/lib/behavior/tidies`. There is
  no player opening (the owner, 2026-12-25: *"I don't think we need a
  cleaner for the bar, Stew will take care of that"* — front-page D82); the
  shift is judged at an NPC's shift end (or a holder's `clock off`) against
  the norm.
- **Stew** (`/world/lounge/agent/stew`, a `Cast` on *Constructa sapiens*)
  holds the one place, round the clock. A made body runs on no food and
  keeps no heat (`Organism.isMadeBody()`). He introduces himself to nobody,
  so a stranger reads *Steward 6*.
- **`tidies`** (`lib/behavior/tidies.ts`) — walks the seat's round
  (`round: [south, down, up, north]`, ten minutes where nothing is due),
  standing down while another holder of the seat is on shift. In each room
  it does what is due through the objects' own methods and says the
  approved line: washes what is past the norm (*mops the restroom floor.*),
  refills an empty holder or dish from the back bar (*restocks the paper.*),
  collects the house's empty glasses, carries anything else loose to the
  lost-and-found box (*carries a wool scarf to the lost-and-found box.*),
  and notes a broken toilet once (*notes the toilet is broken and tells
  Dave.*). It picks up only what its hands hold; a refused step is skipped.
  ⚠ Restocking soap and washing a basin or toilet are silent (no approved
  line).
- **NPCs go too** — `fends` gains `relief` (wanted at `need`, pressing at
  `now`): the errand steps away, goes, washes by its work's norm
  (`staffWash`), and comes back (*steps away.* / *comes back.*).
- **Animals** go where they stand (manure, and soil's organic matter on
  ground); a `housetrained` `KeptAnimal` (Pilot) empties unseen.

## The lounge

`/world/lounge/place/restroom` — a kept `PersistentHall` one level below the
host (`down` / `up`; the lounge's look: *Stairs lead down to the
restroom.*), three stalls (each a toilet and a paper holder born with a
roll), two basins with soap dishes, the reclaimer; its floor a worked one.
The lounge rooms stand in their pocket's air (`/world/lounge/idea/biome`,
299 K). Supplies are on the bar's par sheet (`parLines` `toilet-paper`, 600
sheets, and `soap`, 4 bars, from Market Street's restaurant supply): the
head bartender's `restocks` posts the order, a runner buys and
sets it on the receiving bench, and the rail fills. A paper roll is a stack
of 200 sheets, sold by the sheet.

## Lost and found

`/world/lounge/thing/lost-and-found`, a `Locker` at the bar. Stew checks
things in for their chattel owner; the owner takes one back with `get
<thing> from box`, and anyone else is refused *That isn't yours.* — the
veto is the Locker's (`HeldGoodsMixin.canRemoveContainable`, reason
`custody/not-yours`), and a refused `get` says its reason once.

## Gates

`lint:restrooms` (above). Tests: `Elimination.test`, `Toilet.test`,
`Booth.test`, the drop-in's, `Amenity` + `ParcelRegistry` (§ `amenityOf`),
`LawCatalogue.norms`, `Commons`, `Beat.test` (v3), the trope
rows', `tidies`, `Metabolic.construct.test`. Drives:
`packages/wire/tests/sanitation.dirty.wire.test.ts` (48 blocking steps; step 32 retired),
`sanitation.soak.dirty.wire.test.ts` (six spans, the soak lane's),
`e2e/tests/sanitation-walk.spec.ts`.

## Not built (seams)

The wash's begin line for a fixed thing (*You take a toilet to a
washbasin.*) is the carried-thing line; `wash toilet` takes the film, never
the kept bowl (the next flush does); no laundry; public indecency on a
street is a law not yet written.

## A kitchen's bin, and the keeper's other seat (food-and-drink W18)

- A **`KitchenBin`** is a midden indoors: it takes food in any state, poured or whole, and the paper it came
  in, rots it down, and is not picked up. A midden takes only what is refuse already (`Midden.heaps`, the one thing it overrides).
- **Stew holds two seats**, cleaner and cook ([behavior.md](./behavior.md) § `caters`). The restroom comes first.
- `Commons.washWater(by)` is the place's own water as a wash takes it, for every keeper.
