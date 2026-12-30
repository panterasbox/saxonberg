# The class cleanup — logic back on the class it belongs to (slate)

> **Status: PARTIAL** — `Avatar`'s session, its person half and `Mobile`'s crossing are done (sweep-1 !914, sweep-2 !937) → [connection.md](../../subsystems/connection.md) § The socket and the session are two mixins
> **Left:** the shell's verbs and settings, and three undecided members, on `Avatar` · the engaged mode, the boundary and authoring verbs on `Mobile` · which other classes the owner counts; the umbrella is [platform-shape-slate](platform-shape-slate.md) § Sweep-5
> **Maturity:** sketched · 2026-12-24 (survey below)
> **Size:** a tail, inside sweep-5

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
- ✅ **Arrival presentation** (sweep-2): `autoLookOnArrival` is `FocusedMixin`'s. `autoIntroduceOnArrival` **stays on
  `Mobile`**: its second half is the ROOM answering an arrival, and an NPC's arrival is one too. The
  `movement.arrivalCommand` declaration stays, because `settings list` groups by the declaring class.
- **The verbs and settings it affords** (`go`, the paces, `open`/`close`/`lock`/`unlock`, `goto`, `teleport`, the
  direction aliases, `movement.defaultMode`). Afforded by whatever moves — probably right, but `open`/`close`/`lock`
  and `goto` are not movement.
- **The timed crossing** (`Exit.crossingRealS`) is held by `LocomotionControllerBase.cross`, not the act: moving
  it into `go` would time every NPC errand, follow and Journey leg over a column band, reach or ferry (a behavior
  change), and its IO (the hands slot, *You swim down.*, the busy refusal) is a controller's. A decision for the
  owner: should an NPC's swim down take real seconds?
- ✅ **The hook probes** are gone (sweep-2): `Exitable` and `Mobile` ship defaults, every crossing's far side speaks the
  protocol, and one that does not is a content error.

## Survey (2026-12-24, sweep-2)

### Avatar — members by where they belong

⭐ **What sweep-2 did with this table** (2026-12-24 to 12-29; the rows are the survey as it was). The connection's row is
done, but parking stays on the `Avatar` family (a shade can cross into a circle) and the autosave is `PrimaryAvatar`'s. The
person's row is done, but two of it stay on `Avatar`, each for a reason that still holds: **the body verbs** (on `Character` they
would join every NPC's own affordances) and **`applyStartLocation`** (an NPC is placed by its place's `cast:`, so it would hand
every NPC row a second way to be placed). Of the shell's row only `teachOnce` moved, to `EnvironmentMixin`: moving the reference
verbs or the reader settings re-orders lists and headings a player reads.

| destination | ≈ lines | members |
|---|---|---|
| **the connection, split** — the socket half to `HasInteractive`, the played-body half to a new **`PlayerMixin`** (owner, 12-24) | 1,190 | `enter` and its ten steps, `announceSessionPresence`, `onLinkdead`, the drop grace (`bookDropGrace`/`dropGrace`/`clearDropGrace`), `sessionActive`/`hasLiveSession`, `leaveIntent`, the sign-out hold and retire, `claimForLogin`, `retireIfSessionless`, `commandsInFlight` + its `executeCommand` override, `lastSeen`/`markSeen`, `leftAtS`/`wakeFromAbsence` (the trigger only — the night is `Character.sleepThroughAbsence`), autosave, `sendMessage`/`handleMessage`/`handleEnvelope` (**duplicated** in `Login`), `getRoutingRules`, parked + its `isConnected`/`canEvict` overrides |
| **the shell** (author / workspace / focused) | 135 | the reference verbs in `commandContributions`, the reader settings (`hints.*`, `spoiler.appetite`), `teachOnce` |
| **the person** (Character / Respiration / Contacts / Comms) | 175 | `onRestored`'s ambient refresh, `reconcileSleep`'s linkdead freeze, `settleToLeaving`, `holdIfInWater`, `filterMessage` + `ignoresSpeakerOf`, `applyStartLocation`, the body verbs (`analyze` `measure` `readings` `sample` `fit`) |
| **stays** — the body of record | 620 | composition, identity (`playerId`, `getIdentityPath`, template prefix), the account (`user`, `getAccountSubjects`, `isGuest`), `onCreate`/`save`, `recordFirstArrival`, `mortalArc`, fork/merge slices, maps |
| unclear | 130 | `setClientState` (AetherHost's only), `installDefaultLoadout` (guest = identity, line = `HasLine`), `subscribableFields` (a Standing mixin only if a second host needs it) |

⚠ **Found:** `Avatar.onDestruct` never chains `super`, and `callDestructHook` (`api/stuff.ts`) calls only the outermost
override by a `typeof` probe — so `ContactsMixin` and `EmployedMixin` teardown never ran on a player (#265's cause; the
sign-out wage settle). ✅ Fixed in sweep-2; `lint:hook-chains` holds it.

### Mobile — the "left" items

- **Engaged mode** (47 lines, `isEngagedIn` dead) → a locomotion mixin.
- **Verbs** — `open`/`close`/`lock`/`unlock` (boundary), `goto` (authoring). Moving them changes who has them: a
  product question.

## Open

- Which other classes the owner counts as polluted. Ask; don't infer.
- Whether an NPC's crossing over a timed way (a column band, a ferry) should take its real seconds (§ 2).
- A census of each class's members against its header sentence (the survey this slate needs before it is a build).
