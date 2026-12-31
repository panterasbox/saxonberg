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
| the zone speaking for a room as it loads | `LocationZoneMixin.addLocation` → `standUpAttached`, `lookOutFrom` (kicked, not awaited) | generalize into one hook the zone answers; an arrival awaits it |
| who is around a zone | the `Zone` ancestor walk (`lookupField`) | reuse for *the nearest zone first, then those around it* |
| which neighbors stand | `getObviousNeighbours` skips one that is not loaded | generalize: an async *bring what is in reach* before the sync walks |
| how far a sense reaches | `MAX_HOPS` in `lib/perception/Modality` | reuse as the one bound |
| the world's shape without loading it | `location_graph`, `Traversal` | reuse for the map, routes and edge truth |
| do not fill what will be restored | `clearSeededContents` (fills, then destroys) | replace |
| has a pack changed | `pack_installs`, the `sourcePack` stamps | generalize |
| waiting for places at start | `StuffApi.settled`, `AppBootstrap.placesStood` | reuse |

## Where the census starts

Reads that throw or go quiet when the far side is not loaded, counted 2026-12-31 outside tests:
`getDestination()` in 21 files (`Expanse`, `Exitable`, `Ship`, `FerryExit`, `Working`, `VisionModality`, `CallController`,
`CourseController`, `LocomotionLogic`, `FireLogic`, `CommandLogic`, `KeptDoor`, `AshoreExit`, `Beast`, `Location`, `Cartographer`,
`homes`, `follows`, `ColumnExit`, `MineWarren`, `Hive`); `peekDestination()` in 13; `getObviousNeighbours` in `Atmospheric`,
`AudienceGather`, `Line`, `ModerationLogic`, `PullController` and the hearing, smell and vision modalities. Not yet looked at: the
inverse wiring and the edge check at install, shared doors, travel consoles, and whatever reads `findByTemplatePath(place)`.

⚠ **The trap:** a rule of *bring what is around every body* brings the neighbors' staff, then their neighbors: the same chain
again. The bound belongs to somebody
coming in, and the zone answers it once.

⚠ **Which zones there are.** 102 rows are `CartesianZone` and 9 `FolderZone` (a namespace, no rooms). `/world/eternal-city`,
`/world/lounge` and `/world/saxonberg` are one zone each, with no zone per shop, so the zone's line is keyed by the place somebody
came in at. Splitting a zone moves its grid and its cardinal exits, so it is not a cheap way out.
