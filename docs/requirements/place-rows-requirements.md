# Place rows — construction kinds, premises, and the sky's own light — requirements

**Kind:** content
**Leads from:** content, with one small kernel change (daylight's color becomes the sky's)
**Scope estimate:** 3 waves · 8 blocking-drive steps · every pack that ships places (terminus, hearts-delight, newbie-wilds, testbed, water, the trades with premises) · one shared mechanism changes (how a sky-lit place's light gets its color), which adds a consumer census of every row that states a color

The second pass of the template taxonomy (agents → **places** → things → ideas). It is the agent-rows build
again, on the place branch. Of 350 place rows only 9 use `extends:`, and the branch carries **975 pasted
lines in 88 clusters**. The rooms of one building each restate the building's walls, roof, biome and
window; outdoor ground restates "no walls, no roof" place by place; and sky-lit rows type in the sun's
color. This build gives places the parents they are missing and arms the place branch of
`lint:row-repeats`. It also moves one fact that no room owns, the color of daylight, onto the sky.

Seeds: [row-composition-slate](../slates/tech-debt/row-composition-slate.md) § *What the agent-rows build left*
(arming `place`) · [templates.md § A row states only what is its own](../subsystems/templates.md) ·
[construction.md](../subsystems/construction.md) · [light.md](../subsystems/light.md) ·
[biome-normalization-slate](../slates/tech-debt/biome-normalization-slate.md) D2 (which decides what this build
leaves alone). Reuse ledger: row-composition-slate § *Reuse ledger for the plan (place rows, 2026-12-01)*.

## What a place row is, and what it repeats

A place row says **which place this is** (its coordinates, its address, its name and prose), **what it
is built of** (walls and roof — construction.md: owned by the place itself), **how light reaches it**
(open sky, a window, a glow, or a calibrated number), **what country it lies in** (its biome) and
**what is in it** (props, cast, details). Measured 2026-12-01, the repetition falls into five groups:

| group | pasted lines | what it is | this build |
|---|---|---|---|
| `coords`, `_address` | 257 | which place this is | per-individual: no content change |
| `_biomePath` | 222 | the biome design moves the citation to the Locality, and says indoors is never a biome | **left to the biome build**, counted in the ceiling |
| `ambientColorTemperature` | 97 | sky-lit rows type the sun's color | **the sky owns it**; sky-lit rows stop stating it |
| `ambientIntensity` | 66 | a calibration of this place's brightness | per-individual, like a thing's `mass` |
| `enclosure`, `roof`, `ambientSource: sky`, `ambientOpening`, the rest | ~330 | the building's fabric and its windows | **the missing parents** |

## What already exists

- **`extends:`** resolves at read, one parent per row, and is already used by 9 place rows (the room
  archetypes `/stuff/place/room/*`, the warming hut, the smack's three spaces).
- **`lint:row-repeats`** (agent-rows !757): arm D holds dead lines at zero tree-wide, place included. Arm P
  is armed for `agent` and *measured, not armed* for `place`. It has a per-individual field list.
- **`rows:dump --fold-defaults` and `rows:diff`** prove a re-parenting changes no effective row.
- **Construction** (construction.md): `enclosure:`/`roof:` on the place; a `Structure`/`Building` holds
  only membership and storeys; `lint:biome-sky` counts the interiors still taking their construction from
  the biome (37).
- **Light** (light.md): sky light is derived from the sun, the cloud and the construction; an authored
  `ambientIntensity` is a calibration. ⚠ **The color of sky light is not derived.** It is whatever the row
  typed, or none.
- **The biome design** (2026-11-28, D2): a Locality cites its biome; a place only as an exception;
  indoors is construction, never a biome. Not yet built, and not in flight in any worktree.
- **Builds in flight** (build-1 the-exchange, build-3 organism-sleep, build-4 hiring-mods): none touches
  place rows or light.

**Therefore what is genuinely new here is:** a handful of construction kinds in the commons, a premises
row for each building whose rooms share a fabric, the place branch's individual fields named to the gate,
and daylight's color read from the sky. Everything else is deletion.

## Goals

- **A place row states only what is its own.** A room states its name, its prose, where it is and what is
  in it; its walls, roof and windows come from its premises, and the premises' from a construction kind.
- **A second building is a row.** A new brick building under slate extends the kind and writes no
  construction line; a new room in it extends its premises and writes none either.
- **Daylight has one color, the sky's.** Every place lit by the sky, through the open air or a window,
  shows the same daylight, and no room can disagree with it.
- **Every place looks and lights as before.** Apart from the daylight color, no place's effective row
  changes, which `rows:diff` proves and the drive confirms by eye.
- **The place branch is armed.** Pasted lines on places can fall and never rise.

## Non-goals

- **`_biomePath` on places** → the biome build (biome-normalization-slate D2, D13): the citation moves to
  the Locality and `indoor/baseline` retires. A kind that carried `indoor/baseline` now would entrench what
  D2 retires. Its 222 lines stay in the ceiling and fall with that build.
- **The 37 interiors still on the legacy biome flag** (`lint:biome-sky`) → construction.md's counted
  transition. This build gives each a construction kind where the row already states its walls and roof,
  and never invents a roof a row did not have.
- **Daylight that changes color through the day** (warm at dawn and dusk, cooler under cloud) →
  light.md *Deferred*, a line added there. This build gives the sky one color.
- **A composition primitive** (several parents, mix-ins of rows) → row-composition-slate § *What a
  composition primitive would have to be*, which still waits. Two levels of single inheritance cover what
  the measurement shows.
- **The `*Location*` identifiers and the `location` StuffKind value** → place-taxonomy-slate, a separate
  mechanical rename.
- **Thing and idea passes** → the next two builds of the taxonomy.
- **New or richer place content** → nowhere, deliberately. Placeholder venues are re-parented as found.

## Placement

- **Construction kinds** live in the commons at `/stuff/place/…`, beside the room archetypes: a way of
  building is a fact about the world, true in any realm.
- **A premises row** lives with its locality, beside its rooms: the sugar house is Terminus's.
- **The sky's color** is the platform's, beside the sky's noon brightness.
- A second venue needs **zero code**: rows only.

## Collisions

- **`Building` and `Structure`** — a premises row is **not** a Structure and holds no membership. A
  Structure still says which places are one thing seen from outside; the premises row only carries what
  its rooms state alike. The word *building* is the Structure's; this build's word is **premises**.
- **The room archetypes** (`/stuff/place/room/*`) state their own sky source, window and a 5200 K color.
  They become ordinary children of a construction kind where they share one, and lose the color.
- **The bar and the lounge** state none of the repeated fields and are untouched.
- **Sky-lit rows whose stated color differs from the sky's** (5000–5800 K across Hearts Delight, the goods
  yards, Waponi Woo, Rejection) read slightly differently afterwards. That is the one intended visible
  change.
- **A premises row must never become a room you can stand in.** It is a parent, not a place on the map: it
  appears in no exit, no location graph and no `look`.
- **Gates that read a raw row** (construction's, light's, `lint:biome-sky`, `lint:light-sources`) must read
  the effective row, or a room that inherits its roof reads as having none. The agent-rows build met this
  class in five gates.

## The surface

- **The command sheet** — *none.* No verb, subcommand or option is added or changed.
- **The transcript** — unchanged for every place except the daylight's color, which `analyze light`
  reports in words (its four bands: flame · slightly yellow · near white · *cold and blue, the colour of a
  north window* from 5500 K up). In the sugar house's curing house at noon, before and after:

  ```
  > analyze light            (before: the row's own 5500 K)
  … The light is cold and blue, the colour of a north window.
  > analyze light            (after: the sky's 5800 K)
  … The light is cold and blue, the colour of a north window.
  ```

  Measured at plan time: the 83 sky-lit rows that typed a color in the same band read exactly as before;
  31 change band (mostly *near white* or *slightly yellow* → *cold and blue*: Hearts Delight, the room
  archetypes, and two hearth-lit rooms with a window — the Hearthworks cookhouse and smithy, whose typed
  fire color was standing in for a hearth). The 109 sky-lit places that typed no color gain the color line
  they lacked. At midnight every sky-lit room reads dark, as before.

- **What others see** — *none* beyond the room descriptions, which do not change.
- **Names** — *construction kind* (a way of building: walls and roof) and *premises row* (the parent of
  one building's rooms) for authors. The kinds are named for what they are built of: `open-ground`,
  `brick-and-slate`, `timber-shed`, `stone-steading`, and as the census finds more. No player sees these
  names.
- **Defaults and settings** — daylight's color is one realm setting beside the sky's noon brightness,
  defaulting to **5800 K** (what most rows already typed). A place lit by its own glow or a calibrated
  interior keeps its stated color.
- **Costs and who may** — *none.*
- **What happens on its own** — *none new.* Editing a construction kind or a premises row changes every
  room under it at go-live, which is how `extends:` already works.
- **The author's surface** — what an author writes for a new room in an existing building:

  ```yaml
  extends: /world/terminus/goods-yards/sugar-house/place/premises
  data:
    coords: { x: 1, y: 1, z: 0 }
    shortDescription: "drying loft"
    keywords: [loft, "drying loft"]
    longDescription: |
      …
  ```

  And for a new building, its premises row extends a kind and states what its rooms share (address,
  windows, its own class), and nothing about walls or roof unless it differs. `lint:row-repeats`
  names the kind to extend when a row pastes a neighbor's construction.
- **The screen** — *none.*

## Surface decisions

### Two levels: construction kind → premises → room
**Decided (lens 2).** One building's rooms share a fabric because they are one building; many
buildings share a fabric because it is the local way to build. Each fact gets its owner: the kind states
walls and roof, the premises states what its rooms share, the room states itself. A one-room building
extends the kind directly, with no premises row.

### Daylight's color is the sky's
**Decided (lens 1).** The color of daylight is derivable, so a room that claims it can be wrong and
nothing shows it. Sky-lit places stop stating it. A glow or a lamp-lit interior keeps its own color,
because that light is the place's.

### `coords`, `_address` and `ambientIntensity` are per-individual
**Decided (lens 2).** They say which place this is and how bright *this* place is; coinciding values are
coincidence, as with a thing's mass. Three premises sharing an address is the premises row's to state,
and it does.

### Biome is left alone
**Decided (lens 5: the biome design already decided it).** See *Non-goals*.

## Lens pass

1. **Pedagogy** — the daylight change is the lesson-shaped part: one sun, one color, derived rather than
   typed, so a student reading `analyze light` meets one consistent daylight. Re-parenting is invisible to
   players.
2. **Creative expression** — the ordinary case (another brick building, another room) is rows with no
   construction lines; the bespoke case (a glass roof, a cave) states its own walls and roof and
   overrides the kind. This lens decided the two levels.
3. **3a Immersion** — rooms of one building can no longer disagree about their roof, and daylight no
   longer changes color as you step from the yard into a windowed room. **3b Participation** — a player
   builder (when building ships) inherits a kind rather than copying a neighbor. That is the gap, and it is
   recorded, not designed here.
4. **Values** — none at stake. No undecidable choice.
5. **Continuity** — construction kinds are epoch-neutral facts (brick under slate in any epoch). A later
   epoch's building (steel and glass) is one more kind; the commands are the same.
6. **Economy** — none. No good is produced or consumed.
7. **Governance** — none. No person is judged.

## The drive

Every step is `instant` and `staged` (wizard setup: the clock set, a session placed). Nothing persists that
did not before, but re-parented rows are read at boot, so a restart is a step.

### Blocking drive

1. **The window-lit interior by day** (`instant`, `staged`): set the clock to noon; stand in the sugar
   house's curing house; `look`, then `analyze light`. The description reads as before; the light is
   daylight through the window, *cold and blue*, and the room is dim, not dark.
2. **Its walls and roof** (`instant`, `staged`): the curing house's effective walls and roof are brick
   under slate, as before, and rain does not reach it (a wizard read of the place's exposure).
3. **The same room at night** (`instant`, `staged`): midnight; `look` reads dark.
4. **Open ground** (`instant`, `staged`): noon at a Hearts Delight outdoor place (the farmstead yard);
   `look` reads as before; `analyze light` shows daylight at the sky's color; the yard has no walls or roof.
5. **An outdoor place at night** (`instant`, `staged`): midnight at the steading yard in the Wilds; `look`
   reads dark under the night sky.
6. **A second premises** (`instant`, `staged`): stand in a room of another rebuilt premises (a goods-yards
   or Hinkley Hills building); its walls, roof and light read as before.
7. **No parent is a place** (`instant`, `staged`): no premises row or construction kind appears as a room,
   an exit destination or on anybody's map; `route` to the rebuilt rooms still finds them.
8. **Restart** (`instant`, `staged`): restart the world; repeat steps 1, 2 and 4. They read the same.

### Soak drive

*None.* No step depends on the clock running.

## Acceptance criteria

- Every place a player can visit looks the same as before the build, and is lit the same by day and by
  night, except that daylight's color is the sky's.
- A window-lit room and the yard outside it show the same daylight color.
- No room can be found, entered or routed to that did not exist before the build.
- An author adding a room to an existing building writes no construction or window line, and the room is
  built and lit like its neighbors.
- An author pasting a neighbor's walls and roof onto a new place is told, before merge, which kind to
  extend.
- Nothing about any place changes after a restart.

## Cross-references

- [row-composition-slate](../slates/tech-debt/row-composition-slate.md) (seed; reuse ledger)
- [biome-normalization-slate](../slates/tech-debt/biome-normalization-slate.md) D2, D13 (what is left alone)
- [place-taxonomy-slate](../slates/tech-debt/place-taxonomy-slate.md) (the rename tail, separate)
- [templates.md](../subsystems/templates.md) · [construction.md](../subsystems/construction.md) ·
  [light.md](../subsystems/light.md) · [biome.md](../subsystems/biome.md)
- The agent-rows build (!757): the same pass on the agent branch, and its precedent for every gate that
  read a raw row.
