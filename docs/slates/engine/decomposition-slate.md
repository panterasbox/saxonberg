# Decomposition slate — what time and weather do to things

> **Status: PARTIAL** — designed 2026-10-18; ⭐ **authored decay SHIPPED**
> with the decomposition build (MR !690, 2026-11-28) → the reference is
> [decay.md](../../subsystems/decay.md): per-part marks by mechanism and
> band, per-material susceptibility (`DegradationMixin`), named
> `decay-environment` rows, a history folded ONCE at mint, the wire brush,
> `analyze soundness`. What is left is the clock and what slows it.
> **Left:** the live exposure clock (§ 1, § 4's remainder) · sealants and
> coats that slow decay (§ 3) · organisms and abrasion (§ 2) · frost derived
> from freeze–thaw · rubber perishing and polymer UV embrittlement · frost
> spall replaced by `maintain` · the deferred seams of § 9
> **Size:** a build
>
> ⭐ **The coat leg shipped with the paint build (MR !513):** every good's
> outside weathers on the exposure rule (`Faced.reconcileWeather` — coats
> thin at `Material.weatheringMPerGameYear` where the weather reaches them,
> nothing indoors), and a durable host's condition wears once its coat is
> gone at the host's `bareWearPerDay` — a building's dial today, `0` for a
> good. Per-material bare-body susceptibility is this build's.

## 0. The reframing (the owner, 2026-10-18)

> *"With the exception of a few processes like corpses and food, I don't
> know how much we care about procedural decomp over time. It would only
> apply to items that get persisted, and that depends on your storing them,
> which means they're not left out almost by definition… However, I do think
> content authors are going to want to author objects in various states of
> decay, and the model should be true to that."*

So the build's main job is **authored decay that is TRUE** — a rusted sword
in a barrow, a rotten door in a ruin, a waterlogged chest, a statue gone
green — and the live clock is the rule that keeps the model consistent, not
a system anyone ticks.

## 1. ⭐⭐⭐ The rule — an EXPOSURE clock **[DECIDED]**

Law 2 and the stewardship doctrine govern all of it:

> *"A shell weathers on the passage of days. **A good wears only when you
> use it**… If a durable ever loses condition to the calendar, every object a
> player owns rots while they sleep."* (holding.md, with a regression test
> pinning a durable good unchanged across a game year)
>
> *"Consequence attaches to **acts and opted-into active states**, never to
> time-passing or mere ownership… the one thing that must never be the meter
> is the player's presence."* (stewardship-doctrine.md)

> ⭐⭐ **Decomposition is an exposure clock: it starts at an act or event
> that puts a thing into an environment that attacks its material, and stops
> when the thing is taken back out.** *"The clock starts at an act, never at
> ownership."*

| case | starts it | decays? |
|---|---|---|
| your sword in your pack or on your rack | nothing — held and sheltered | **never** (Law 2's test stays green) |
| your sword left out in the rain | you left it | rusts at iron's rate in wet air |
| a ship that sank | the sinking | yes (underwater-slate § 10) |
| a tool dropped in the river | the drop | yes |
| something buried | the burial | at its burial's rate (§ 3) |
| a corpse; food | death; the catch | already this shape — **unchanged** |
| a building's fabric | — | holding's **shell** clock, a separate settled doctrine |
| an authored fixture in a place | — | part of the place's fabric: the shell's clock |

Never punished for absence or ownership; what decays is what you, or an
event, put in harm's way. ⚠ The stewardship doctrine's aggregate worry
stands (*"does your character's week feel like freedom or like errands?"*),
and the exit is always *bring it in*.

## 2. One model — susceptibility × driver **[DECIDED]**

| mechanism | attacks | driven by | already derived by |
|---|---|---|---|
| corrosion (oxidation) | metals | water + oxygen, salt accelerates; ~0 in dry air or anoxic water | wetness · dissolved oxygen (underwater § 15) · salinity |
| rot (fungi, bacteria) | wood, cloth, leather, paper | moisture above a threshold (wood above ~20 % MC), oxygen, warmth | ⭐ wood's equilibrium moisture from humidity (assembly's seasoning, `Evaporation`) |
| organisms | specific materials | shipworm (salt, warm), woodworm, moths on wool | salinity, temperature, a material tag |
| light (UV) | dyes, fibres, rubber | sun exposure | ✅ textiles' photochemical fade; sky exposure and daylight |
| ⭐ frost | porous wet stone, brick | freeze–thaw cycles while saturated | ✅ the freeze–thaw count (brickmaking § 2) |
| ⭐ abrasion | anything | windblown sand, flowing water, foot traffic | the river's current, the weather |

- ✅ **Shipped (decomposition):** each material row declares its
  susceptibility per mechanism (`degradation:`), and decay is a second
  writer of assembly's per-part condition — [decay.md](../../subsystems/decay.md).
  ⚠ *Superseded:* decay did NOT ride maturation's mechanisms or
  `MaturationClock` (temperature only); it has its own closed vocabulary and
  a closed-form fold — decay.md § History.

## 3. Slowing, reversing, reading **[DECIDED]**

- **Shelter stops the clock** (§ 1).
- ⭐ **Sealants** — underwater-slate § 8's coating layer (oil, wax, tar,
  paint, varnish) cuts exposure to water and oxygen, and **the coating itself
  decays** (its own susceptibility): repainting and re-oiling are upkeep, and
  upkeep is somebody's income (the painter).
- ✅ **Shipped (decomposition):** burial derived from a history (anoxic peat
  preserves, damp airy ground rots), material choice as susceptibility rows,
  reversal by mechanism (the wire brush; `fit`; re-dye) and reading in words
  and bands, with the blade probe (`analyze soundness`) —
  [decay.md](../../subsystems/decay.md). Frost spall replaced by `maintain`
  is still open (§ 9).

## 4. ⭐⭐⭐ Authored decay — the build's main job **[DECIDED]**

✅ **Shipped (decomposition, MR !690):** both ways to author it — the STATE
(`decay:`, by part) and the HISTORY the physics derives once at creation
(`history:` over `decay-environment` rows) — behaving, reading and
repairing through the shipped paths. See [decay.md](../../subsystems/decay.md).

**The live exposure clock** stays **the rule** (§ 1) so the model is
consistent and Law 2 safe, but it is **low priority**: built only where a
consumer needs it (a wreck found after years, a thing dropped in the river),
reconciled **once on load**, never a ticking system.

**The existing clocks stay as they are** — the corpse's postmortem and food's
spoilage are already act-started exposure clocks with shipped, tested stages;
they are recorded as the **same shape** so a later pass can unify them if a
reason appears. Deliberate decay (retting, bleaching, compost) stays on
maturation.

## 5. The lens pass (2026-10-18)

1. **Pedagogy** — corrosion needs water and oxygen and salt speeds it; rot
   needs moisture past a threshold; anoxic burial preserves; fence posts rot
   at the ground line; frost spalls wet porous stone; why oak and bronze were
   chosen.
2. **Expression** — ⭐ ruins, wrecks and archaeology whose state DERIVES from
   their history: a ten-year wreck and a hundred-year one read differently
   with no extra authoring.
3. **Immersion** — the rusted gate, the rotten jetty, a coin bright under the
   silt. **Participation** — the painter, the re-oiler, the cooper re-tarring,
   the salvor reading what survived.
4. **Values** — ⭐ Law 2 holds by construction (decay never punishes absence
   or ownership); ⚠ the aggregate-errands risk, with *bring it in* as the exit.
5. **Continuity** — tar → paint → galvanizing → cathodic protection: the
   same `coat`, the same remedy (shelter).
6. **Economy** — sealants, paint and replacement parts become recurring
   demand only for things kept exposed on purpose (boats, fences, ships,
   piers).
7. **Governance** — abandoned property decays toward the polity's question
   (salvage, escheat); nothing here judges a person.

**Altitude** — *invariant*: held and sheltered goods never decay; the clock
starts at an act. *Grain*: every material's susceptibility, the rot threshold,
the rates.

## 6. Dependencies and consumers

Writes **assembly's per-part condition**; runs on **maturation's reconcile
machinery**; keeps **Law 2's year-long regression test** green. First
consumers: authored ruins and barrows, [underwater-slate](./underwater-slate.md)
§ 10's wrecks, the river's works ([river-slate](../world/river-slate.md)), and
[brickmaking-slate](../trades/brickmaking-slate.md)'s frost (which shares the
freeze–thaw count).

## 7. Open

1. ~~The authoring syntax for a history~~ — resolved: `history: [{ in, years }]`
   over `decay-environment` documents (decay.md § Authoring).
2. Whether frost and abrasion are derived by a driver beside decay's own
   (decay's mechanism list is its own closed vocabulary now, not
   maturation's — decay.md). Frost is authored only today.
3. ~~Whether a single-material object carries condition the same way~~ —
   resolved: `Durable` holds the whole's marks; a one-piece thing is an
   `Assembly` with no bill (decay.md).

## 8. ~~Reuse ledger for the plan~~

Consumed by the decomposition build; what it reused, generalized and added
is [decay.md](../../subsystems/decay.md).

## 9. Deferred from the decomposition build (2026-11-28)

The attach points it left, and where each belongs:

- **The live exposure clock** — marks are plain records on an ordered band
  ladder; a later reconcile advances a band from the authored state, and
  `DecayEnvironment.driverFor` is the driver it would integrate. ⚠ It must
  first decide whether surroundings become `Kinetics`' third rate law (two
  material-declared rate laws sit side by side on the wood rows today).
- **Sealants and coats** — `Faced` coats are untouched; a sealant becomes a
  factor on the driver.
- **Organisms, abrasion, and the modern mechanisms** — a new mechanism is a
  ladder entry + a driver + a susceptibility key. ⚠ The lens pass (lens 5):
  rubber perishing (ozone and oxidation cracking; the rubber pack has
  shipped) and polymer UV embrittlement have no mechanism, so an
  Engine-band author cannot author a perished tire.
- **Frost derived** — `frost: {}` stands on the fired-body rows; it needs
  `perYear` and a freeze–thaw driver ([brickmaking-slate](../trades/brickmaking-slate.md)).
  ⚠ The vitrified bodies (porcelain, stoneware, clinker) author it falsely —
  `lint:material-kinds` arm (c) refuses an empty `degradation`.
- **Frost spall replaced by `maintain`.**
- **A Weapon blade as the probe; an axe that wears when it fells** —
  `handTool: cutting` reads Tool capabilities only; `fell` calls no `wear`.
- **Family parent material rows** — `degradation` is `by-key`, so a parent
  row can carry a family's figures the day the template taxonomy pass makes
  one.
- **Three staves of thirty rotted** — a mark is on the LINE (the set)
  ([assembly-slate](../trades/assembly-slate.md)).
- **Ruins, barrows, wrecks as places; the imprint a rotted thing leaves**
  (*The Dig*) — [stratigraphy-and-finds-slate](../world/stratigraphy-and-finds-slate.md).
  ⭐ A kept place already makes a find once per world (the turf bank's bog
  sword).
- **Patina, the bell's green lip, "dark from the peat"** — prose today
  ([patina-design-pack](./patina-design-pack.md)).
- **The convergence fault lines** the build logged for the Api pass —
  [api-normalization-slate](../tech-debt/api-normalization-slate.md) Part 8.
