# River

How water that *goes somewhere* is lived in: a river is a **line** you are
carried along, the water around you is a **moving place**, and boats, ships,
ferries and the sea all follow one rule about what is tracked. Built by the
river build (MR !464, `build/river`, 2026-10-21 → 10-23; the plan and its
drive record are in that MR's history — retired at the sweep). The hydrology underneath — flow, snowpack, navigability, rights —
is [watershed.md](./watershed.md); the water column and the breath model are
[underwater.md](./underwater.md); the sea's chart is [expanse.md](./expanse.md).

## ⭐ The one rule

**Only places are tracked; a thing is wherever its place is.** A swimmer is
in a patch of water; a canoe is a thing in that patch; a ship is a
`Structure` whose position is a variable. Nothing is "on the overworld"
except places — and a river's places are either *authored* (a quay, a
gorge room, a landing) or *derived* by the river's warren from the line.

## The line (`RiverLine`, water pack `lib/`)

A watercourse row authors **control points** (nodes with km from the mouth
and elevation, a falls' drop, widths) plus `source`, `mouth`, `bed`, banks,
`stretches:` overrides, named `bends:`, authored `hazards:` and the `places:`
that stand on it. The catalogue compiles each into a `RiverLine` — a value
object, memoized — that derives everything else:

- **positions**: `{ course, km, across }` — km from the mouth, meters from
  river left. The citation grammar is `course:node[±km][,side]`; a positive
  offset is **downstream**.
- **stretches** (`course:N`): the step–pool distribution puts the drop in
  riffles and rapids and leaves pools between; a seeded meander gives bends
  an outside; banks (bar · shelving · steep · undercut · wall · place) with
  their current and depth fractions; snag `obstruction` on wooded bends.
- **hazards** with a side (strainers on wooded outsides, hydraulics below
  weirs, undercuts), **eddies** and **collection points** (where a bar
  catches what floats).

`riverStateAt(pos, nowS)` reads the water at a position: flow from the
watershed integral, width, Manning's normal depth for the stretch's bed and
gradient, the current by continuity, margins slower and shallower than the
channel, the tide's stream near the mouth, temperature by source kind
(`melt` pulled cold, `spring` near the ground's), roughness, oxygen. The
line is a **frame**: the kernel's `LineFrame` mixin is the protocol a moving
place and a ship read it through, without importing the water pack.

⭐ **Below the tide's reach the river is the sea's** (harbors P10). Manning's
normal depth over a 160 m estuary is half a meter — no ship could ever have
reached a quay inside the bar. A node at the sea's level (`elevation: 0`)
that authors `meanDepthM` is a drowned valley: its stretches read the
authored bed (or the normal depth, whichever is deeper) with **the tide's
level on top**, so the water at the mouth and at the quays rises and falls
twice a day (the Kestrel's estuary: 2.8 m on the mean, 3.9 m in the channel,
about 2.0 m at a spring low and 5.9 m at a spring high). `barWaterAt(course,
nowS)` reads it in the channel at the mouth for `LineFrame.barWater` — the
bar's window a ship's draft is read against. A river that authors no
estuary depth is unchanged. A place on `places:` whose `frameSite` authors
`landing: false` compiles as a `site` — on the line, never a landing
(`landingNamed`/`landingNear`/a passage skip it) — and `landingNamed` reads
`town quay` as `town-quay`.

## How anything moves — the trajectory (W9–W12)

A moving thing — a ship, a river patch, a timetabled ferry, one day a
floe — moves along a `Trajectory` (`lib/expanse/Trajectory.ts`): legs
(`glide`, `hold`, `jump`) from a position to a position over game time, in
a frame that may change between legs, and marks (named moments whose
`phase` is STATE). `MovingMixin` holds it — persisted iff somebody touched
it, the world's own re-derived by its planner — reads the mover's position
and phase off it, and tells whoever is aboard in chunks, per viewer
(`moving.tellWindowMs`). Fast and slow are the same object: a riffle run is
many short legs, a spring breakup a few long ones with phases. A ship's
course is the trajectory her frame plans (the line's passage, the chart's
drift through bands); a river patch's is a glide to its next event.

## The moving place (`ReachWarren`)

ONE singleton for the realm. Its members:

- **Patches** — the water within hail of somebody, carried by the current.
  Minted when something goes into the river between authored places; each
  holds ONE game-clock event (`Drift`) — the next stretch boundary, place,
  fixed place within hail, or the river's end, capped — merged when two
  come within hail, split when a swimmer strokes out of one, handed into an
  authored place at its upstream end, reaped when empty. Never persisted.
- **Stops** — a patch that has stopped: a bar, the shallows, the bed under a
  pool, the bank you got out on. Persisted by `(row, key)` with the key their
  position, kept while anything is in them — so a sword on the bed is there
  after a restart, once.
- **Bank patches** — the bank you walk along (`walk-up` / `walk-down`).

⭐ **Zones never change at runtime (D38):** every member has its own moving
zone instance minted from its kind row and reaped with it; the zone answers
elevation, address and climate from the frame position. ⭐ That zone is a
COPY of its kind's zone row (zone-instancing D13 — `ReachZone`/`SeaZone`
are `MovingZoneMixin(MintedZone)`, minted by the warren's `wakeCopyZone`,
`zoneNaming: under-row`, `joins: frame`, never recorded in the location
graph). **The copy stands before the place, and the place is cloned INTO
it** (`zoneFrom: <copy>/<row leaf>`; a stop through
`PersistableApi.standUpKeyed(…, { zoneFrom })`): a place cloned first
resolved to the kind's ROW once the row was resident, and the row refuses
a room — the harbors drive found it as `launch` refused at sea.

**Ways are worked out when taken** (`ReachExit`, never mapped): `left` /
`right` (the bank decides — a wall or steep bank refuses; a margin racing
faster than you swim carries you past), `upstream` / `downstream` (a
stroke's worth, 1.1 hails), a branch at a junction, an authored place
within hail, `down` to the bed. A bank's `river` way in is installed the
first time a place sited on the river is used.

⭐ **The water is told by its character, not its steps** (the browser
walk). A step–pool reach changes every few tens of meters, so a body or a
ship told stretch by stretch got a line every few seconds. A swimmer's
patch tells dangerous water (a rapid, the falls, a gorge) and a new bend
always, quiet water at most once in `water.river.tellQuietGameMinutes` (5)
and never the same water twice running (`ReachPatch.worthTelling`); the
roar of white water ahead rides the patch's own teller, so it is heard
before the water it warns of, and is news once a while. A ship's watch
(`changesAlong`) tells one or two changes as they come, more as one line
for the reach — *she runs down a stair of pools and white water* — and a
named bend and snags once, as she comes into them. The patch's own read
names **the last place you came by** and how far back upstream it is.

⭐ **Sited on the line, not "a bank" on a shore** (W13): a quay, a towpath
or a landing composes `FrameSitedMixin` (kernel) beside `ShoreMixin` and
authors `frameSite: { frame: /stuff/idea/Watercourse/kestrel, cite:
"confluence+0.1,left", span, name }` — the citation in the river's OWN
grammar (left and right are the line's words), read only by the frame
(`Frame.siteOf`); the river is told the place stands there on first use
(`Frame.onSiteStood` → the warren's bank way). `ShoreMixin` is only
*beside a named water*, true of a mere's shore, a beach or a deck alike; a
beach on the sea's chart would cite a node or a lat/lon in the same field.

## Bodies in moving water

⭐ **Moving water is chosen, not defaulted** (W14). Still water — a pool, a
mere, a cistern, a tidal basin that only rises and falls — has no current
at all, not a current of nought. Water that moves composes
`MovingWaterMixin` (kernel): `currentFor`, `roughnessFor`, `sweep`, and
`standsOnArrival` (you do not find your feet in it — standing is your own
act). The river's places (`RiverPlace`, `ReachPatch`, `ReachStop`) compose
it under the water pack's `RiverWaterMixin`, so an author picking a class
picks still or moving, and a player meets it: `measure current` in a pool
says there is no running water. Only a moving source's read carries a
current (`MovingWaterRead`). The sea patch is still water until the sea's
set is brought to it.


- **The current is felt every beat** (`Respiration.treadBeat`): holding
  station costs drag `½ρC_dAv³`; not holding, you are swept; rough water
  takes a share of the store; the **feet-first float** (`lie` in a patch)
  halves both.
- **Fords read the body** (`FordExit`): over your head (0.85 × stature) is
  a swim, refused; depth × speed past what your stature and mass stand
  against sweeps you, handed into the river at the ford.
- **Entrapment** is the river's floor's (`ReachFloor.occupy` — a floor, a Thing in the place): taking your feet in a
  riffle or rapid over rock or gravel at ≥ 1 m/s jams a foot; `pull <person>`
  frees it.
- **Standing and swimming** (the drive found this): finding your feet in the
  shallows drops the swim mode for walk (`WaterSurface.occupy`, the mirror of
  `giveWay`), and a place whose depth changes under you reconciles who it
  bears — a patch drifting into a deep pool lets you go.
- **Under the ice** (D16): a patch in a stretch frozen over has the sheet
  over your head (`WaterPlace.headOutAt` → false): no air, no way up, until
  the drift brings you out into open water.
- **The disconnect delivery** (D15): a linkdead body is delivered to the
  first spot downstream that holds it, alive. A corpse floats again at the
  `decomposed` stage and fetches up on a bar.
- **Rescue**: from the bank (a line thrown, `pull line`; running the bank),
  by wading in, or by hand — `pull <someone>` from the bank, from a boat
  floating in that water, or beside them in it (where it holds their head
  up). ⭐ Pulling something out by hand is **the water's act**
  (`WaterPlace.pullOut`, review): a body is not `Pullable` — that protocol
  is a thing on the end of a line, and in cordage's world the line is the
  rope. The water finds the load by what the puller knows it as, gates it on
  the puller's strain ceiling against its mass (half for a swimmer who helps;
  a horse wants a rope), and a player awake and free in the water shakes off
  a hand that is not their party's — pinned, drowning, senseless or
  linkdead, anybody may. A hand and a line land the same way
  (`WaterPlace.deliverOut`): whatever hold the water had lets go.

## Small craft (transport pack)

A `Boat` is a **thing in a water place**: never positioned, never voyaging,
its zone null for life (every boat row is a transport **kind** row; a census
test refuses a venue's). It carries what drives it:

- **`paddle`** — the one new verb — starts `Propel` on the paddler's hands:
  `v = ∛(P·η·crew / (½ρC_dA))` against the hull, the current added or taken,
  `--inside` the slack of the bend, `--hard` a burst. A pole needs a bottom
  it can reach and is strongest in the shallows. Each 1.1 hails of way moves
  her into the water the warren names — the same water a swimmer's stroke
  reaches. A wave over her freeboard swamps her; `pull boat` rights her,
  and you get back in from the water with `swim <boat>` — afloat, her way in
  admits the water as well as a bank (`ExitableVessel.entryMediaIn`, a hook
  whose default is walk-only: a cart is not boarded by swimming).
- ⭐⭐ **Snags hole a paddled boat too** (matter-model-overlaps D7): before a
  stroke takes her into the next water, `Propel` asks the ONE snag rule a
  ship's passage asks — `WatercourseCatalogue.snagVerdict({ obstruction,
  sogMps, nowS })`, lifted out of `planPassage` — of the stretch she enters
  (`ReachWarren.riverAt` now answers its `obstruction`, seeded per bend).
  Choked and met faster than the eye reads the water: `seen` by day (she is
  held off it, the paddling ends with the snag words) or `struck` by night
  (she goes in and `Boat.enterReach` — the boat meeting the reach herself — writes the `holed` flaw, tells everyone
  aboard, and the paddling ends). Lying in a choked reach she may paddle
  out — only what she enters is asked. She is bailed and `repair`ed
  ([ship.md](./ship.md) § Boats).
- **Under sail**: `course` from a tiller (a `Helm`) in a boat with a sail
  part — the wind drives `Propel`, a third of its speed, nobody tires;
  refused becalmed or on water narrower than three hull lengths.
- **The killick** affords `anchor`: it holds in slack water (the boat's spot
  becomes a stop) and drags in quick. The boat lets it go
  (`Anchoring.anchorPlanFor`, the protocol a ship answers `anchor` through
  too). ⚠ An affordance from something in the boat
  beside you survives the boat being carried (the browser walk found
  `anchor` gone once she was launched — a moving container dropped what its
  insides afforded each other).
- **Lining**: throw a boat's bow line (`/platform/thing/bow-line`) to somebody on the bank; as they walk
  the bank the boat comes along beside them.
- `launch` / `recover` ask the water that answers them — the kernel
  protocol `LaunchableMixin` (`launchPlaceFor` / `recoverPlaceFor`,
  controller-liquidity W8), composed by the water mod's river and sea
  warrens: a bank's edge, a ship's side on a river or at sea. The boat
  narrows on `MixinApi.isLaunchable`, never on the water mod's classes.

⭐ **Who may import whom (W16 — no duck typing).** A mod imports, typed,
only the mods it declares as dependencies; anything else crosses through
a kernel protocol. `transport` depends on `water` (a boat floats on water;
water never needs boats), so the boat, `paddle`, `launch`, `recover` and
the ice crossing type the warrens and the catalogue. The water reaches the
boat through **`SmallCraftMixin`** (freeboard, capsize, her kedge, her
anchor, her sail — also what the kernel's `course` and `anchor` ask), a
bow line through **`TetherEndMixin`** (the kernel `LineEnd` — the bow line is a `Rope` since cordage; it was the *painter* until paint gave that word to the house painter), and a bell
through **`RingableMixin`** (the kernel's `Bell` — the ferry bells, since
thing-rows W7 — and diving's `SignalBell` over it, what the ferryman listens for; it also composes `AudibleMixin`,
so `ring` sounds it from the bell itself — review R2-D4). The ford and the ferry read the river through `LineFrame`.

## Ships on a river

A ship (`Ship`, kernel; a **`Steamer`** when a fire drives her — her fuel, her bunker, `burnFor` — so a sailing ship has no firebox, W14) is positioned on a chart **or** on a line, never
both — and talks to either through one `Frame` ([expanse.md](./expanse.md)
§ The voyage): the line implements it in `LineFrameMixin` (`planCourse` is
the passage, `craftPositionAt` reads it, `watchCraft` tells the stretches,
throws the wake and comes to the stop). On a river, `course` takes a direction, a landing by name, `bar`, or
`slow`; the river **plans the passage** (`LineFrame.planPassage`) and the
plan rides the persisted course: `[km, atS]` per stretch and the stop it
will come to — landing · aground (her laden draft against this month's
channel depth) · holed (a choked snag stretch at more speed than the eye can
read — `snagVerdict`, the one snag rule; a holed ship carries a `holed`
FLAW and refuses a course until `repair` patches it, [ship.md](./ship.md))
· stemmed · falls (the head of navigation) · mouth. Refused before she
moves: a landing past a falls, a bend too tight for her length, a reach too
narrow for her beam. The watch (ten game minutes) tells what changed in the
water, burns her cordwood (an empty bunker and the river has her), throws a
wake that swamps small boats within hail at speed, and acts on the stop.
Off the ground: the water rising, lightening her, or kedging with the
`Capstan` to a boat held by its killick. At the mouth she leaves the line
for the sea's chart; at a node that names a river (`ExpanseNode.river`),
`course <river>` takes her in. While anybody who went over her side is still
in the water her `course` waits; `--leaving-them` sails and records an
`abandonment` accountability row.

**Alongside a landing** (D18; harbors P4): a ship whose passage ends at a
landing makes fast there — her lines' ends round the landing's bollards
and a way aboard named for her (`go ostrander`, a `BerthExit`) put on it
— and casts off when she next sails; nothing on the landing is authored
but the bollard. Her deck's `ashore` leads to the landing she is made
fast at, else the one within 60 m (`ALONGSIDE_M`). A river keeps the
craft it has adopted (`LineFrameMixin.adopt`), so a landing's first use
can ask them whether one lies made fast there, and it also reads the
landing's `berth-roll` document (`lyingHere()` → `DocumentApi.berthRollOf`)
to stand up a ship of a kind that lies there asleep. The landing's `look` says
who is alongside. See [expanse.md § Exits](./expanse.md) and
[ship.md](./ship.md).

## Ferries

A crossing is an exit kind (`FerryExit`, transport) on each landing, one
conditional edge the route planner costs and flags. Passable when the ferry
lies at this landing, the river is under the ferryman's threshold, and the
fare is paid to the house — a fare that does not clear refuses the
crossing in the row's own words and nobody poles on (money-sweep #278; it
used to be swallowed and the ride given free). The **glide**: whoever poles (the ferryman on
shift, or you) holds her bow upstream at the angle their `navigation`
decides; a hand who knows lands at the far landing, one who does not lands
downstream with the ferry. A **cable ferry** (`tethered:` a `FerryCable`)
is driven by the current itself and never drifts. The ferryman's `ferries`
brain answers the bell on the far landing (a `Bell` remembers when it
was rung; it rings in the air, from where it hangs) and refuses at high water with a shout. Nesbit's ferry crosses
the Kestrel below the confluence.

⭐ **To a timetable** (W12): a crossing may name a `service` — a
`FerryService` row (transport), a moving thing whose day is planned as a
trajectory from its authored `timetable` (departures, crossing minutes, the
run back, a boarding window, a season). Its phases are state: `on-call`,
`boarding:<landing>`, `crossing`, `alongside:<landing>`. In the timetable's
hours a passenger boards only when boarding is called at that landing and
is told the next boat otherwise; the house's ferryman is never held to it,
and his brain brings her over as soon as she is WANTED at the other landing
— boarding called there, or its next departure within a crossing and the
boarding window (`FerryService.wantedAt`; waiting for boarding to open was
too late, a ten-minute window being about two real minutes at 4.25×) — and takes her
across at the departure. Out of its hours and season the service is on call and the
bell rules. Nesbit's market boat runs at six and seven from the towpath; a
second timetabled ferry is a second row.

## The sea, brought into line (`SeaWarren`)

Water at sea exists only beside a ship that has **stopped**: a `SeaPatch`
(positioned on the chart, its own `SeaZone`) budded where she lies, shared
by ships stopped within hail, reaped when empty. Her boat is launched into
it; `side` (an authored way on the deck) goes over into it; a way named for
her goes back up; under way she is alongside nothing. In the water beside
her, where-you-are names her.

⭐ **Why the water is the sea's and not the ship's** (ships slate,
2026-10-19): a water room that belonged to a ship would have to answer which
side of her it lay on, and two ships stopped together would each own a
different water. The patch is keyed to the SPOT, within hail
(`expanse.hailRangeM`, 100 m — `MovingPlace.hailRangeM`), so ships stopped
near each other share one water, their boats row between them, and a
rendezvous is ordinary co-presence. The way up onto a deck is named for her
(`SeaWarren.wireDeck`), so two ships in one patch are two ways, no prompt.
The patches do not drift: a hove-to ship's set, and her water with her, is
still the ships slate's.

## Readings

`measure current` (the current log), `measure temperature` of the water at
a water place or a shore's cited water, `measure depth` on a river (the lead
at your position; the bottom's character for a competent hand), `look
river` in words. Every reading names a stretch, never a fix — on a river you
always know where you are.

## Not built (recorded for later)

The pilot's charted claims on stretch ids; `hail` afforded by a landing;
`paddle <ship>` at sea; sea patches drifting with the set; a frozen river's
places taking the ice-sheet floor, and the hole; lining from an authored
bank place.

**Seen by the browser walk, not fixed:** the ferryman fetches a ferry left
on the far bank (after a restart) by walking the `across` way — over the
river; `You walk across` then `You leave across` doubles a crossing's move
line; the city quay's own stretch is snag-choked, so a `course` at speed
from the quay is refused by day (`slow` works); A1's first `measure current`
after a season jump can outlast 30 s.

## History

- **2026-10-21 → 10-23, MR !464 (`build/river`).** Built W0–W5 to the plan;
  review reshaped it in W7–W16: one `Frame` for chart and line, the
  trajectory (`MovingMixin`), `FrameSitedMixin` for a place sited on a
  frame, `MovingWaterMixin`/`Steamer` chosen rather than widened onto
  `WaterPlace`/`Ship`, places-not-rooms (`SeaPatch`, `ReachFloor`), and no
  duck typing (`SmallCraft`/`TetherEnd`/`Ringable`; transport declares
  water). The browser walk at finalize found eight defects the wire drive
  could not — see the bullets above and the commits `walk(river): …`.
- **Harbors (2026-10/11, MR !511).** The estuary below the tide's reach
  reads the sea's level (P10), `frameSite.landing: false` sites, and ships
  made fast alongside a landing. Review round 1 put a landing's list of
  who lies there into a `berth-roll` document each ship writes for herself
  (the `BerthRoll` Idea was deleted). The boat's *painter* row became
  `/platform/thing/bow-line` when paint merged (`5cfd1a5db`).

- **2026-11-20 — matter-model overlaps (MR !644).** The snag rule was lifted
  out of `plotPassage` into `WatercourseCatalogue.snagVerdict`; `riverAt`
  reports the stretch's `obstruction`, and `Propel` asks the rule for the
  stretch a stroke enters, so a paddled boat is held off by day and holed by
  night.
