# The class cleanup — logic back on the class it belongs to (slate)

> **Status: IN BUILD** — the umbrella is [platform-shape-slate](platform-shape-slate.md); sweep-2 (build-4) takes Avatar's session half and Mobile's hook probes + arrival presentation.
> **Maturity:** sketched · 2026-12-24 (survey below)
> **Size:** a build per class, or one sweep once the survey says how much moves

The owner's own pass, done later: classes and mixins that collected logic that isn't theirs, and the move of that
logic to the class or mixin whose header it fits (review question P13). The owner (2026-12-22, sweep-1 review of !914):
*"this would be something like our avatar cleanup where we move logic into the right class. mobilemixin is something
that needs to be looked at it sounds pretty bloated and doing too much."*

## 1. `Avatar`

The owner, 2026-12-18 (paths !905 review): *"even connection specific stuff should be on HasInteractive probably not
avatar but I plan to do a pass on all of avatar later among some other things that have gotten polluted."*

- Connection-only members go to `HasInteractive`.
- Authoring, home and workspace go to the shell mixins (`AuthorMixin` / `WorkspaceMixin`). `getHomePath` and the
  authoring members moved there in !905.
- Body or person state goes to `Character` / `Creature`.

The earlier layering is in [avatar-family-slate](../engine/avatar-family-slate.md) (Part 4, Sequencing 9).

## 2. `MobileMixin` (`lib/spatial/Mobile.ts`)

The contract is two things: **a Mobile thing passes through an exit** (`traverse`) and **a Mobile thing jumps to a
place** (`teleport`). Neither says who is acting. The owner: *"there's no such thing as 'teleporting through an
exit'."*

**Done (#375, in !914 sweep-1):**
- `Mobile.traverse(exit, mode?, opts?)` is the bare crossing: the way's `canTraverse`, `applyTraversal`, the far
  side's `canEnter`, the move, the lines, the ripple, the witnesses, the arrival look. `opts` are its WORDS
  (`silent` · `cause` · `by`), the same shape as `teleport`'s.
- The act moved to the locomotion layer: `LocomotionApi.go(body, exit, mode?, words?)` (on `LocomotionLogic`) —
  the cascade, `beforeTraverse`, passthrough (the mount's own act), engagement + exertion, the source's `canExit`,
  then `traverse`. `traverseWithDefault` retired into it (mode defaults to the body's own).
- `TraverseOptions.carriedBy` and `inParty` retired: a rider and a body the water or a fight moves are the bare
  crossing; a led animal is its own act, `silent`.
- `canExit` is the act's (a body leaving of its own accord); `Exitable` has a default (yes) and `Mobile` a default
  `beforeTraverse` (nothing to say), so the act calls both without a probe.

**Left on `Mobile`, for the survey:**
- **The engaged mode** (`_engagedModePath`, `getEngagedMode`/`setEngagedMode`/`isEngagedIn`, `onSlotReleased`'s
  clear). It is locomotion state, but its readers are spread (the water's `canExit`, `engageAround`, `emissionAt`,
  `resolveHostMode`, the posture witness chain) and no existing host composes locomotion without `Mobile`; moving
  it means a new mixin. Not a clean move in a sweep.
- **Arrival presentation** (`autoLookOnArrival`, `autoIntroduceOnArrival`, the `movement.arrivalCommand` setting).
  A focused command giver's concern, not a mover's; its callers are `traverse`, `teleport` and `goto -l`. Its
  natural home (`Focused` / the shell body) is the Avatar pass's.
- **The verbs and settings it affords** (`go`, the paces, `open`/`close`/`lock`/`unlock`, `goto`, `teleport`, the
  direction aliases, `movement.defaultMode`). Afforded by whatever moves — probably right, but `open`/`close`/`lock`
  and `goto` are not movement.
- **The timed crossing** (`Exit.crossingRealS`) is held by `LocomotionControllerBase.cross`, not the act: moving
  it into `go` would time every NPC errand, follow and Journey leg over a column band, reach or ferry (a behavior
  change), and its IO (the hands slot, *You swim down.*, the busy refusal) is a controller's. A decision for the
  owner: should an NPC's swim down take real seconds?
- **The hook probes** `crossExit` still makes (`callTraverseHook` for `canEnter`, `onExited`, `onEntered`,
  `onTraversed` — a `typeof fn` probe the duck-typing gate does not see). The `canExit`/`beforeTraverse` defaults
  are the recipe for the rest.

## Survey (2026-12-24, sweep-2)

### Avatar — members by where they belong

| destination | ≈ lines | members |
|---|---|---|
| **the connection, split** — the socket half to `HasInteractive`, the played-body half to a new **`PlayerMixin`** (owner, 12-24) | 1,190 | `enter` and its ten steps, `announceSessionPresence`, `onLinkdead`, the drop grace (`bookDropGrace`/`dropGrace`/`clearDropGrace`), `sessionActive`/`hasLiveSession`, `leaveIntent`, the sign-out hold and retire, `claimForLogin`, `retireIfSessionless`, `commandsInFlight` + its `executeCommand` override, `lastSeen`/`markSeen`, `leftAtS`/`wakeFromAbsence` (the trigger only — the night is `Character.sleepThroughAbsence`), autosave, `sendMessage`/`handleMessage`/`handleEnvelope` (**duplicated** in `Login`), `getRoutingRules`, parked + its `isConnected`/`canEvict` overrides |
| **the shell** (author / workspace / focused) | 135 | the reference verbs in `commandContributions`, the reader settings (`hints.*`, `spoiler.appetite`), `teachOnce` |
| **the person** (Character / Respiration / Contacts / Comms) | 175 | `onRestored`'s ambient refresh, `reconcileSleep`'s linkdead freeze, `settleToLeaving`, `holdIfInWater`, `filterMessage` + `ignoresSpeakerOf`, `applyStartLocation`, the body verbs (`analyze` `measure` `readings` `sample` `fit`) |
| **stays** — the body of record | 620 | composition, identity (`playerId`, `getIdentityPath`, template prefix), the account (`user`, `getAccountSubjects`, `isGuest`), `onCreate`/`save`, `recordFirstArrival`, `mortalArc`, fork/merge slices, maps |
| unclear | 130 | `setClientState` (AetherHost's only), `installDefaultLoadout` (guest = identity, line = `HasLine`), `subscribableFields` (a Standing mixin only if a second host needs it) |

⚠ **Found:** `Avatar.onDestruct` never chains `super`, and `callDestructHook` (`api/stuff.ts`) calls only the outermost
override by a `typeof` probe — so `ContactsMixin` and `EmployedMixin` teardown never ran on a player (#265's cause; the
sign-out wage settle). Fixed in sweep-2.

### Mobile — the "left" items

- **Engaged mode** (47 lines, `isEngagedIn` dead) → a locomotion mixin. Not in sweep-2.
- **Arrival presentation** (`autoLookOnArrival`, `autoIntroduceOnArrival`, `movement.arrivalCommand`, ~105 lines) →
  the focused shell. In sweep-2.
- **Verbs** — `open`/`close`/`lock`/`unlock` (boundary), `goto` (authoring). Moving them changes who has them: a
  product question. Not in sweep-2.
- **Hook probes** (`callTraverseHook`, four uses) → protocol defaults that refuse. In sweep-2.

## Reuse ledger for the plan (sweep-2)

| concept | already doing it | reuse / generalize |
|---|---|---|
| who is online | `PlayerLogic.avatarsByPlayerId` filtered on `isConnected()`; `PresenceLogic.online`; `ConnectionLogic`'s socket map; `Avatar.isConnected` (+ parked) | **generalize** one tracked set inside the existing presence/player logic — no new Api, no new collection |
| session events | `PlayerLoggedIn` / `Reconnected` / `Disconnected` / `LoggedOut` and their six listeners | **reuse**; add the second-connection edge to the same vocabulary |
| a roster kept by events | `EmploymentLogic.employeesOf` + `noteEmployments` | **reuse** the shape; make it remove stale entries |
| the session's life | `HasInteractive` (connection state, `onLinkdead?`, `canEvict`) | **generalize** — the Avatar session half moves here |
| destruct hooks | `callDestructHook` (`typeof` probe) | **replace** with a chain every override joins |
| `@internal` statics' homes | `CombatLogic`, `ContractLogic`, `BankingLogic`, `ArchiveLogic`, `CraftingLogic`, `MaterialCatalogue`, `BulkableLogic`, trade-ranching's `HerdRegistry` | **reuse**; ThermalDose and Freshness have no logic home — the plan decides between an existing logic (`CraftingLogic`/`MaterialLogic`) and a new one, and says which |

## Open

- Which other classes the owner counts as polluted. Ask; don't infer.
- Whether an NPC's crossing over a timed way (a column band, a ferry) should take its real seconds (§ 2).
- A census of each class's members against its header sentence (the survey this slate needs before it is a build).
