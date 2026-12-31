# Lazy places — a place that makes its neighbors

> **Status: UNBUILT** — requirements drafted 2026-12-31 (`lazy-places-requirements.md`).
> **Left:** all of it.
> **Size:** a build.
>
> **Maturity:** designed · 2026-12-31

`Exitable._applyExitSpec` awaits `StuffApi.singleton(spec.destination)` for every authored exit (since `b9afbaa13b`, 2026-05-22), so
making one place makes everything it connects to. Measured in `spike/test-load`, `test-load-findings.md`.

**Order.** No game code until two things are on master: the American-spelling rename (!957), then the move of every pack to
`content/`, `documents/` and `source/`. The move changes how a pack is read from disk, so the unchanged-install part is planned last.

## Reuse ledger for the plan

| concept needed | what already does it | reuse or generalize |
|---|---|---|
| an exit whose far side waits | `Exit.setDestination` by path + `resolveDestination()`; `peekDestination()` | reuse: the plain `Exit` can already hold a path |
| an exit to a row that does not exist | `_installUnbuiltExit` + `DiagnosticApi` | reuse; the trigger becomes a row check, not a failed make |
| does the row exist, without making it | the resident `content` cache (a miss is an answer) | reuse |
| the zone speaking for a room as it loads | `LocationZoneMixin.addLocation` → `standUpAttached`, `lookOutFrom` (kicked, not awaited) | keep; beside it, one declared field on the zone for what it keeps, awaited with the zone chain |
| who is around a zone | `ZoneApi.getEnclosingZone`, which loads the parent only when a field is looked up | generalize: the chain to the root stands with the place |
| which neighbors stand | `getObviousNeighbours` skips one that is not loaded | keep; only a light read may fetch, and it must be awaited before the sync walk |
| how far a sense reaches | `MAX_HOPS` in `lib/perception/Modality` | reuse as the one bound |
| the world's shape without loading it | `location_graph`, `Traversal` | reuse for the map, routes and edge truth |
| do not fill what will be restored | `clearSeededContents` (fills, then destroys) | replace |
| has a pack changed | `pack_installs`, the `sourcePack` stamps | generalize |
| waiting for places at start | `StuffApi.settled`, `AppBootstrap.placesStood` | reuse |

**The zone chain today.** `resolveZoneForPath` loads a place's own zone with it; the parent loads only when `lookupField` walks up. In a
live-style restart `/world/eternal-city`, `/world/lounge` and `/world/saxonberg` each took 2 to 3 ms, and there is no `/world` row above
them. ⚠ A zone that loads content of its own on the way up must not wait on the place being made: `addLocation` starts its stand-ups
without waiting because waiting deadlocked a ship on her sea.

## Where the census starts

Reads that throw or go quiet when the far side is not loaded, counted 2026-12-31 outside tests:
`getDestination()` in 21 files (`Expanse`, `Exitable`, `Ship`, `FerryExit`, `Working`, `VisionModality`, `CallController`,
`CourseController`, `LocomotionLogic`, `FireLogic`, `CommandLogic`, `KeptDoor`, `AshoreExit`, `Beast`, `Location`, `Cartographer`,
`homes`, `follows`, `ColumnExit`, `MineWarren`, `Hive`); `peekDestination()` in 13; `getObviousNeighbours` in `Atmospheric`,
`AudienceGather`, `Line`, `ModerationLogic`, `PullController` and the hearing, smell and vision modalities. Not yet looked at: the
inverse wiring and the edge check at install, shared doors, travel consoles, and whatever reads `findByTemplatePath(place)`.

⚠ **The trap:** a rule of *bring what is around every body* brings the neighbors' staff, then their neighbors: the same chain
again. Nothing is brought for a body; an act fetches what its own answer needs.

**What stands a workplace today.** `EmploymentLogic.runTick` passes over the businesses already loaded; a loaded one brings its
station. In a live-style restart three are: `/world/lounge/idea/business` (a boot entry) and, before the entries, the Post's and the
studio's, read by something not yet traced. The boot entry becomes the lounge's ZONE, which keeps its bar. `test-fixtures` has 38
entries of its own: each to be judged the same way, by what its drives need.

**The zone's line** is content, case by case (owner, 2026-12-31), never a default. `/world/eternal-city`,
`/world/lounge` and `/world/saxonberg` are one zone each, with no zone per shop, so such a line would name the place somebody came in at.
