# Sandbox (the holodeck)

The containment substrate + the wire-body crossing that make **"every
durable mutation is either governed or discarded"** true in code, and
give every maker an anything-goes workshop over the wire namespaces
(`/home/<playerId>`, `/studio/<groupId>`). Doctrine, walks, and the
build's decision record live in the slate/plan/requirements while the
build is in flight; this doc is the durable audit record and grows the
shipped mechanism wave by wave.

Governing invariant, restated once: enforcement is **taint, not stack
inspection** — circle scope is ambient state minted only at execution
roots; purity holds by induction (one O(1) check per proxy dispatch,
one policy lookup per PM write).

## Doctrine — two channels, two gates

> ⭐⭐ **Read alongside [lens #33 · Rules](../lenses/33-rules.md)**, which
> reframes the circle as the place where **rules** are suspended rather
> than merely where damage is contained: *the sandbox suspends every rule
> except the ones that make suspension affordable — and those are
> **Tier A***, specifically **A9** (content-write never grants code
> execution) and **A14** (the symmetric boundary). Same construct as the
> eternity clauses, one scale down.
>
> ⚠⚠ It also records the limit of the drafting story, from the *one
> honest edge* below: the circle is a **drafting chamber for content** and
> only a **rehearsal room for code.** A player cannot draft a mechanism in
> a circle and petition to have it published — so **the foundational
> rules have no legislature**, Tier B being amendable by whoever ships the
> code with a merge request as the ratifying act. Whether that should
> change is that entry's open ask.


Every durable mutation is either governed (the published field — real,
lawful, accountable, with receipts) or discarded (the wire — real while
inside, void at the boundary). Cheating on the governed channel is
possible but criminal: it happens in a jurisdiction that can see it,
prove it, and prosecute it. Cheating on the sandbox channel is
**structurally impossible, not administratively forbidden** — safety
never depends on trusting the actor, so it holds for wizards, guests,
and by accident alike.

The sandbox opens exactly one of the platform's two orthogonal gates:
the release/balance gate (unreleased content genuinely *works* inside;
rollback contains the leak) — never the code-trust gate (TS stays
wizard-gated everywhere, sandbox included; `isolated-vm` is the
deferred floor under a deliberately evasive wizard, roadmap Framework
13). Mutation-prohibition was rejected as the safety mechanism: a dead
sandbox proves nothing, so safety comes from restore-to-baseline (the
room layer, below), not from refusing to let things happen.

## The scope taint

- **Scope value** = the circle's parcel path (`/home/<playerId>` /
  `/studio/<groupId>`); `'*'` (`OMNI_SCOPE`) is the system sentinel;
  `null` is ordinary field work. Scope is NEVER an API parameter — it
  rides the frame-0 root's metadata (`ExecutionContextApi.
  getCircleScope()`, one ALS load + constant index, no walk).
- **Minting**: `runRoot`/`runRootGuarded` take an optional trailing
  `{circleScope, jurisdictionBound}`; `establishCircleScope(scope)` is
  the set-once command-boundary seam (throws on re-establish — a circle
  frame under a field root is a contradiction). Both are gated by the
  existing frame-mutator allowlist.
- **Receiver stamp**: `Stuff.#circleScope` (hard-private, the `#zone`
  shape) — `getCircleScope()` public read, `setCircleScope` gated
  `ApiOnly`, `_stampCircleScope` the caller-allowlisted mint seam.
  `StuffApi`'s register chokepoints stamp newborns from the minting
  context's scope (omni and null leave the slot null — system-minted
  objects are field objects). That single line is the induction.
- **Wire classification** is a zone FIELD, not a class or prefix list:
  the `/home` (and later `/studio`) seed declares `wire: true`; every
  descendant inherits it through the shipped `Zone.lookupField` walk.

## The write-path policy table (VERIFIED 2026-07-30)

Verified writer-by-writer against the live tree (every collection's
writers, gameplay reachability, and unique indexes audited).

The **authored** copy is each collection's `sandbox:` field in
`packages/server/src/schema/<collection>.yaml`, and the argument for the
verb it carries is that doc's `invariants` — which is where to read it
and where to change it. The **enforced** copy is `COLLECTION_POLICIES` in
`mud/lib/persistence/CollectionPolicy.ts`, ⚠ **generated** from those
docs by `pnpm gen:schema`; `Record<Collections, …>` makes totality a
**compile error** (a new collection cannot ship without a policy row),
and `pnpm lint:schema` fails if the generated table and the docs
disagree. An unclassified string collection written from circle context
fails closed at runtime.

⚠ The table below is a THIRD copy, kept by review rather than by a gate.
It is the reading view — the four verbs side by side, which no
per-collection file can show. When it disagrees with the schema docs,
the docs are right.

| Verb | Collections | Disposition from circle context |
|---|---|---|
| **STAMP** | `bank_ledger`, `transcripts`, `renown_events`, `consumer_events`, `disposition_events` | Write proceeds with `circleScope` stamped; field reads exclude; circle reads compose global ∪ own-scope; exit/sweeper discards. The material gameplay ledgers — the game genuinely runs, then reverts. |
| **PASS (mark)** | `chronicles`, `beliefs`, `authoring_events`, `accountability_events`, `diagnostics` | Identity-real; persists with the epistemic wire mark (`circleScope` recorded, never filtered). What happened to *you* stays yours; readers may lens the mark. |
| **PASS (unmarked)** | `domain`, `documents`, `holder_snapshots`, `wiki`, `wiki_revisions` | Authored truth + the mechanism's own stores — the deliberate save is the product. |
| **SHADOW (skip)** | `bank_accounts`, `bank_supply`, `renown`, `consumer`, `producer` | Rebuildable caches: the terminal cache write silently no-ops from circle context; in-circle reads derive from events (banking: the per-scope overlay). Overlay mode is the labeled attach point and is **not built** — no collection may select it, and both ends refuse it (below). |

> ✅ **`mode: 'overlay'` REFUSES, at both ends** (fixed 2026-09-30,
> ahead of the build that will implement it —
> [avatar-family-slate](../slates/engine/avatar-family-slate.md) § Sequencing 1).
> `SchemaDoc.#parseSandbox` rejects a schema doc that selects it, so the
> failure lands on the author at `gen:schema` / `lint:schema` time; and
> all three `PersistenceManager` write paths — `dispatchSave`,
> `dispatchDelete`, `deleteMany` — throw
> `SandboxOverlayUnimplementedError` as the fail-closed backstop.
>
> ⚠⚠ **What it did before, because the shape is the lesson.** It was a
> value in the `CollectionPolicy` union that nothing selected and nothing
> implemented, and **every write path `break`'d past it into the real
> write**: `dispatchSave` wrote a field row unstamped, `dispatchDelete`
> deleted a real row, and `deleteMany` ran with the caller's unscoped
> filter. Reads were *consistent* with those unstamped writes
> (`SHADOW_COLLECTIONS` derives from the verb), which is what made it
> invisible — **a collection set to overlay behaved as PASS, with delete
> powers, silently.**
>
> ⚠ Note the contrast, which is why this shipped on its own: an
> *unclassified* collection already threw, under a comment reading
> *"silence would be an escape hatch"* — and the
> classified-but-unimplemented mode walked straight past that instinct.
> ⭐⭐ **A switch that is total over the VERB is not total over the
> POLICY.** Same shape as `discardScopeImpl`'s claim that it is *"total by
> construction: the collection list derives from the policy table"* when
> **it derives from one verb** — and the same shape as an enumerated lint
> roster that reads as derived. That one is still open, and is harmless
> only while no collection selects overlay, which is now enforced rather
> than merely true.
>
> ⭐⭐ **And it now has a first consumer.** The slate argues overlay is
> **two** modes — `copy` (eager copy at the crossing; plain
> `{circleScope}` reads; no identity key, no aggregation) and `through`
> (read-through, needing a declared identity key and tombstones) — because
> **stamp unions and overlay must override**, which Mongo cannot express in
> one `find`. ⭐ The copy hook already exists: the **park capture**
> (`SandboxLogic:379`, `actor.save()` after the vessel is minted) already
> writes the real snapshot row at the moment of crossing, for exactly
> copy-on-enter's stated reason.
| **REFUSE** | everything else (identity/auth, title registries `parcels`/`chattel` + event chains, `contracts`, `votes`/`ballots`, `groups`/`channels`/`parties`/forums, `bulletins`, `office_holders`, `app_settings`, `world_state`, `producer_events`) | Throws `SandboxWriteRefusedError`. Field-real state a sandbox session may not mutate. |

Audit notes that changed the provisional classification:

- **`blueprints` → REFUSE** (was provisional PASS; the collection itself
  retired at paths W1 — blueprints are derived in memory and the curated
  ones are `blueprint` documents, which the document gate refuses): the dedup path
  *overwrites* an existing global catalogue row's name/metadata on a
  signature hit — field-visible mutation, not an append. CMS publish is
  unaffected: `CmsSession` resolves the acting avatar to the registered
  **field** body (a parked avatar keeps the registry slot), so CMS work
  stays field-scoped even mid-visit.
- **`wiki` / `wiki_revisions` → PASS (unmarked)** (was provisional
  REFUSE): the wiki is **authored truth and a communications surface**,
  so it belongs beside `domain`, not in the fail-closed set. An article
  cannot affect advancement, cannot mint anything, and cannot be spent —
  it is people writing to each other, and there is no conflict to
  contain. It is also strictly LESS powerful than `domain`: a circle
  session that may edit a room template has no business being refused an
  encyclopedia edit *about* one.

  ⚠ The provisional REFUSE reasoned from "field-visible content, like
  `blueprints`" — but that is not what put `blueprints` in the refuse
  set. `blueprints` is refused because its dedup path **overwrites an
  existing global row's identity fields on a signature hit**: a
  field-visible mutation of somebody else's row that nobody requested.
  A wiki edit is the opposite — a deliberate, attributed, append-only
  act by someone the protection ladder already authorized. "Field
  -visible" is not the criterion; `domain` is field-visible and passes.

  Neither other verb fits. **STAMP would be actively harmful**: a scoped
  page reverting on circle exit is a page an author watched themselves
  write and then lose, and its scoped revision rows would collide with
  the unique `{pageId, rev}` index. The epistemic **mark** is for "what
  happened to *you*"; an article is not a personal record.

  Authorization is unaffected — `WikiRegistry`'s protection ladder
  resolves through `AccessApi`, which is circle-independent, so a circle
  confers no editing right its occupant did not already hold. PASS is
  index-neutral by the rules below (no read injection, no index change),
  so nothing else in this table moves.

- `media_assets` (REFUSE, its sole writer the offline CLI) is gone (images
  W1): an image is an `illustration` document, filed only by its transport.
- **`contacts`** has no collection — mixin state; it travels as a
  fork/merge slice (Decision Q), not through this table.
- `title subdivide` carries only `requiresAnimate` and writes both `domain`
  and `parcels` — the REFUSE row on `parcels` is what contains it
  in-circle.

⚠⚠ **And neither verb could be SAID until the reachability sweep.** Both
views and both controllers shipped and no `commandContributions` static
named either file, so the whole mechanism above was reachable only from
code: `subdivide` answered *"I don't understand 'subdivide'."* They are
`title subdivide` and `title transfer` now (controllers-are-io W8), afforded by
`PersonaMixin.self`, universally, on `title`'s own doctrine — *your
own holdings are a self-read, and the gate is the authority, not the
affordance* — and `AccessApi.can` in the controllers is what refuses. See
[parcel.md](./parcel.md).

## Read filters, discard, indexes

- **STAMP reads**: field context gets the residual
  `circleScope: {$exists: false}` (existing indexes still drive; the
  predicate filters residue — the recorded deliberate trade); circle
  context gets `$or: [{$exists:false}, {circleScope: scope}]`.
- **SHADOW reads**: both contexts get the field-side residual filter
  (defensive — no scoped row should ever exist there).
- **PASS/REFUSE reads**: zero injection, ever (the checkable inertness
  criterion).
- **Scoped deletes**: a circle may delete only rows carrying its own
  scope on STAMP collections (the terminal filter composes
  `circleScope`); `deleteMany` reserves the hook slot but skips per-id
  around-delete hooks (bulk maintenance has no per-doc identity).
- **Discard** = `deleteMany({circleScope: scope})` per STAMP collection
  (+ cancel scoped schedule/clock handles + drop the banking overlay).
  The **orphan sweeper** (`sandbox.sweeper.intervalMs`, residency-style
  real-time cadence) discards scoped rows for any scope with no live
  session — after a restart that is all of them, correct by doctrine.
- **Indexes**: partial `{circleScope: 1}`
  (`partialFilterExpression: {$exists: true}`) on the five STAMP
  collections. Partial beats sparse (same storage win, clearer
  semantics). No index changes on PASS collections (the wire mark is
  unindexed). **No per-session collections, ever** (Atlas ~500-cap);
  the policy table's shape leaves no code path that names a dynamic
  collection.

## The roots table (VERIFIED 2026-07-30)

21 production `runRoot`/`runRootGuarded` sites; the frame-mutator
allowlist is the hard bound. Scope source kinds: (a) Interactive
principal, (b) propagated-from-registration, (c) NPC/host residence,
(d) system-omni, (e) session principal.

| Root site | Kind | Scope handling |
|---|---|---|
| `backend/inbound/command.ts` `executeCommand` | (a) | `establishCircleScope(giver.getCircleScope())` after the holder resolves — the command boundary seam |
| `backend/CmsSession.ts` | (e) | establishes the acting avatar's stamped scope beside `tagActingAuthor` (resolves to the field body — see PASS note above) |
| `backend/Backend.ts` connect/disconnect/message roots | (a)/(e) | unscoped (field) — the nested command root carries the scope |
| `backend/Backend.ts` OAuth verify / test-auth / link/unlink | pre-principal (the audit's sixth kind: anonymous account operation) | unscoped — account ops are field work by construction |
| `backend/{Twitch,Kick,Youtube}RelayReader.ts` (4 sites) | (d) | plant `OMNI_SCOPE` |
| `mud/api/schedule.ts` `planRun` (2 shapes) | (b) | birth scope captured at schedule time, re-planted on the fresh root (the `causingCommandId` precedent); per-scope handle index serves reap |
| `mud/platform/idea/registry/WorldClockRegistry.ts` heartbeat + hostDestroyed | (d), **multi-tenant** | heartbeat root is omni; each *scoped* schedule's callback is re-rooted per-fire under its birth scope (`Schedule.birthScope`), so the shared maintenance root never launders a circle continuation |
| `mud/platform/idea/registry/SchedulerRegistry.ts` emission/completion | (a)/(c) | root planted with the engagement **actor's** stamped scope |
| `mud/platform/idea/registry/SchedulerRegistry.ts` hostDestroyed | (d) | omni (termination is system work) |
| `mud/lib/command/CommandGiver.ts` `executeAsyncBody` | (a) | inherits the command root's established scope (same tree) |
| `mud/platform/idea/api/ProvenanceLogic.ts`, `mud/api/diagnostics.ts`, `mud/api/script.ts`, `mud/lib/npc/DialogueConversation.ts`, `mud/lib/craft/ManualBuildStep.ts`, `mud/lib/behavior/crossing-ritual.ts` | (b)/(c) | nested under scoped roots or re-planted via ScheduleApi — inherit correctly |

Boot/seeding runs with **no root at all** (no ALS store) — reads as
null scope, which PM treats as field/system default; nothing to plant.

## Exempt-singleton classification (VERIFIED 2026-07-30)

- **`ApiLogic` subclasses (85)**: 74 pure forwarding shells
  (stateless); 11 hold instance state, all classified **scope-aware**
  (boot-only latches/handles, playerId-keyed registries, cadence
  limiters, wizard-gated memos). `ApiLogic` carries the
  `isBoundaryExempt` flag (Decision J).
- **Non-Logic singletons**: each **declares** `static boundaryRole`
  (`infrastructure` for the registries, `commons` for the seeded
  catalogues); anything unmarked and unscoped is subject to the
  ordinary compare (fails closed). ⚠ These were twenty-seven
  template-path strings in an allowlist until 2026-10-06 — see
  **The boundary role** below.

**Needs-a-guard set** (mutation methods reachable from gameplay that
would write field-visible shared state; each gets the two-line scope
check + deny-receipt in the boundary wave):

| Holder | Guarded mutators | Why |
|---|---|---|
| `SoulCatalogue` | `mint`, `edit`, `delete` | flat-global emote verb/alias namespace, author-reachable |
| `SubjectCatalogue` | `makeSubject`, `makeThreadSubject`, `deleteSubject`, `renameSubject` | flat-global title namespace (forums/chat spine) |
| `ChannelCatalogue` | `createPlayerChannel`, `createBoundChannel`, `attachChatToSubject`, `promoteAdHocToManaged`, `renamePlayerChannel`, `disbandPlayerChannel` | global channel-name namespace |
| `AddressRegistry` | `registerLocality` (via `Locality.onCreate`) | any circle-cloned Locality would self-insert into the shared address trie |
| `SchedulerRegistry` | the `activityRegistry` capture-at-start write in `start` | free-string type→class dispatch index; a circle activity class must not re-point field dispatch |
| `ParcelRegistry` | trie writers (`subdivide`/`transfer`/`grantUse`/`revokeUse`/`retire`) | live coverage trie beside the REFUSE'd rows |
| `HotReloadApi` | `reload`/`unload` | path-keyed global class registry (wizard-gated, but a circle wizard's reload is field-visible) |

Scope-aware (no guard): `ReactionRegistry` (commandId/place/channel
keyed + GC'd), `MqlSubscriptionRegistry` (Interactive-keyed),
`EventSubscriptions` (bounded, name-keyed), `ChattelRegistry` (minted
unique ids; rows REFUSE'd anyway), `PlayerApi` registry
(playerId-keyed), `ConnectionManager` (socket-keyed, privileged
layer), `WorldClockRegistry` schedules (host-keyed + birth-scoped),
`OfficeRegistry`/`GroupRegistry` (boot-only). Watch-list (derived
caches whose input is the template tree — inherit the tree's
containment): `EmploymentLogic.operatorIndex`,
`ScriptLogic.RESOLVE_CACHE`, the `CorpoCatalogue`
template-scan cache.

**Exempt bases and the framework method set (as built).** Two base
classes register via `_registerBoundaryExemptBase` at boot wiring:
`ApiLogic` (Decision J) and **`Interactive`** — the connection
transport is out-of-world plumbing; sockets attach to holders on
either side of the boundary and no domain state rides an Interactive's
surface. `/platform/idea/registry/EventRegistry` joined the enumerated path allowlist
(the event bus is framework infrastructure). A fixed
**framework-method set** is boundary-exempt on any receiver — the
identity primitives (`isDestroyed`/`toString`/`getTemplatePath`/
`getCircleScope`/`getIdentityPath`/`getPlayerId`/`getPresentation`)
plus the `HasInteractive` connection seam (`getHolder`/`setHolder`/
`addInteractive`/… /`onLinkdead`/`onLinkRestored`) — the crossing
itself moves Interactives between a field body and a circle vessel.
This is NOT a read allowlist: it is the same fixed set the
destroyed-object guard exempts, grown by the transport seam, and it
answers only "what is this / who holds the socket."

### ⭐⭐⭐ The boundary role — declared, not enumerated

Class-level exemption is **one static on the class**, walked up the
prototype chain like `_mixinName` and `identityNamespace`:

```ts
static boundaryRole: BoundaryRole = 'commons';
```

| role | the claim it makes | members |
|---|---|---|
| `place` | *I am where my path says, or where my `jurisdictionHost()` is.* **The default — nothing declares it.** | rooms, goods, bodies, **exits** |
| `commons` | *Nobody holds title to me as a thing; I am shared vocabulary every body reads.* | `Species` `BodyPlan` `Clade` `LocomotionMode` `Material` `Modality` `Condition` `Zone` `Locality` `Reading` + the seeded catalogues and the two generated projections |
| `infrastructure` | *I am not a world object at all.* | `ApiLogic` `Interactive` `TemplateApplier` `WikiRenderer` + the registries and subscription sources that are plumbing |

⚠⚠ **This replaced thirty-nine hand-maintained entries** — twelve
`SecurityApi._registerBoundaryExemptBase(...)` calls planted from
`BootstrapManager`, and twenty-seven template-path strings inside
`security.ts` — and by their own comments **every one was added after a
verb died in production**: *"the wire body was refused `go` as 'not
currently animate', then refused again on its clade's rank"* · *"`eval`
in-circle died on `lookupField`"* · *"every clone inside a circle
silently skipped its content step"* · *"every one of these was a verb
that simply died inside a circle — `help`, `spells`, `recipes`/`craft`,
`studio`, `competence`, `government`. A player standing in their own
circle could not read the rulebook."*

⭐ The path list even carried its own excuse: *"enumerated here because
each is a singleton rather than a class of many."* A static reads the
same whether there is one instance or a thousand; the list existed
because there was no declaration to make.

#### ⛔ Why DECLARED and not derived

The reference tier was justified by a three-limb prose test. All three
were checked against the code, and none is a usable predicate:

| limb | verdict |
|---|---|
| *seeded* | true, and says nothing — half the world is seeded. |
| *never mutated at runtime* | **not derivable.** `Material` declares **32** public `set*` methods, because the `TemplateApplier` dispatches through them. Every authored reference class needs setters. |
| *the PM policy table REFUSEs writes to their rows* | ⛔ **FALSE, and struck.** `Collections.Content` is `sandbox: pass`, deliberately: *"authored truth … the parcel-title gate is what governs that — not the circle."* The exemption never widened reads only. |

A fourth candidate — *nobody can hold title to it*,
`ParcelApi.ownerOf(path) === null` — is false too: `/platform` and
`/stuff` are both claimed extents.

⭐⭐ **So membership is a JUDGMENT**, and the design puts the judgment
where it is visible rather than pretending a predicate exists. What is
derived is the *behavior* (one read site), the *totality*, and the
*growth*: `lint:boundary-roles` holds today's `commons` count as a
measured ceiling and refuses a padded one, so widening the boundary is
a visible reviewed act instead of a line in a boot function. The gate
also asserts that no central list comes back — the lists were not
wrong, they were **unbounded**.

⚠ The review criterion, in one line: *would minting a per-parcel copy
of this be absurd?* A Terminus `iron` and a Hinkley `iron` would fork a
closed vocabulary; a Terminus **torch** would not — which is why a
torch is `place` and takes its jurisdiction from the room it sits in.

⛔ **A thing with real runtime state is not `commons`, however
shared** — and the water pack is the worked example of the split.
`Watercourse` holds authored topology only, so it declares `commons`; a
river's *state* lives elsewhere (flow derived, storage on a
`StorageNode`, which is a `Thing` in a place and therefore `place`).
**Split the record from the state and each half gets an honest role.**

⛔ ⚠ **And a question this doc floated for one round does not exist**:
*"what is the jurisdiction of a thing that spans parcels?"* Nothing
spans parcels — `ParcelRegistry`'s coverage index is a `PathTrie` and
`ownerOf` is **longest-prefix**, so every path resolves to exactly one
holder by construction. A Watercourse is in no parcel at all rather
than in two: it has no location, and a parcel CITES a reach
(`parcels.reach`) rather than containing a river.

### The reference-data tier, and why it exists at all

These are commons: shared, seeded vocabulary rather than world state.

They are not a convenience. A body inside a circle that cannot read
its own species is not animate: it can't walk, act, or leave (the
first vessel was refused `go` as "not currently animate", then refused
again on its clade's rank). `Zone` is the same problem one level up: a
zone is the template tree's *classification* of a path, and wire-ness
itself is a Zone field, so un-exempt, code inside a circle cannot even
ask whether it is inside a circle. `PersistentHydrator` is exempt for
the same shape of reason — hydrators are stateless engine singletons
used as pure functions BY the clone pipeline, and without the
exemption every clone inside a circle silently skipped hydration, so
the vessel minted with no default loadout.

**The rule of thumb**: keep it to genuine vocabulary. Anything a
player can change is world state and does not belong here.

### ⭐⭐ Sorting a new holder — it says what it is, or the build stops

Unmarked fails closed, which is safe and silent: twelve registries and
catalogues were built that way, and each took verbs out of every circle.
`lint:boundary-roles` now refuses a registry, a catalogue, a subscription
source, a standings singleton or a pack's ledger that does not state its role
**in its own body**, `place` included. The questions, in order:

1. **Can anything a player types change it?** No → `commons`. This raises the
   ceiling, so it needs the owner's word.
2. **Is it engine plumbing** — one connection's own cards or subscriptions, a
   stateless renderer — that no act writes the world through? →
   `infrastructure`. (`WikiRegistry` is here because a wiki edit made in a
   circle IS a real edit, by the policy table.)
3. **Anything else is live** → `place`. A circle reads it through
   `SecurityApi.projectAcross` where a verb needs the answer; it never writes.

| holder | what it holds | role | why nothing comes out |
|---|---|---|---|
| `ArchetypeCatalogue` `LawCatalogue` `ProviderCatalogue` | documents, indexed | `commons` | the index is rebuilt from the saved documents alone |
| `AuthorshipProjection` `BooksProjection` | a generated file, read once | `commons` | nothing in the game writes it |
| `ReadingCatalogue`, `Reading` | the channels the packs ship | `commons` | a reading keeps nothing; what it reads is still guarded |
| `CardRegistry` `ForumSubscriptionRegistry` | one connection's cards and lists | `infrastructure` | memory, dropped with the socket, never saved |
| `WikiRegistry` | the wiki's service and an index of its pages | `infrastructure` | an edit is meant to be real |
| `LocationGraphRegistry` | the map of the world | `place` | read through `NavigationLogic.onRecord`; its writes stay refused |
| `LedgerStandings` | everybody's standing, folded in memory | `place` | read across; a line is saved before it is folded, and the save is refused |
| `LaborStandings` `RenownStandings` | boot wiring | `place` | nothing asks them anything |
| `ShipRegister` and the packs' registries, ledgers and lanes | real ships, herds, holes, waters, meters | `place` | they save documents, which a circle MAY write — opening one would let it |

### ⭐⭐⭐ Memory that is kept later is the leak the policy table cannot see

The table guards a **save**, at the moment of the save. A bucket, a batch or a
folded figure is filled now and kept, or simply read, from the field later,
where nothing refuses it. Each of these did:

| memory | what came out | what holds it now |
|---|---|---|
| the play bucket (`LaborLogic`) | a circle's play, as an account's | a circle's root is declined (W8) |
| the renown pass (`RenownLogic.recompute`) | a trope fired inside asked for a pass, which scored the circle's own rows into the standings everybody reads, and took the list of whom to score with it | no pass runs inside; the field's next one owes it |
| the reception window | hearing somebody inside held the pair out of the field's count for a game day | the window is the circle's own |
| the competence figures (`DerivedStandingCache`) | an hour's practice inside stayed on the card and in every sync read of a skill | a circle has its own figures, dropped with the body |
| the account object | naming another Compact character: the save was refused and the pointer had already moved | the guard stands before the change |
| a singleton first asked for inside | the world's one instance was stamped the circle's, and refused to everybody outside until a restart | a singleton is stamped by its path (`StuffApi`); only the stamp differs — whoever asked is still acting, and still inside, so one the boundary keeps from a circle is refused and not made (sweep-2 D208) |

⭐ So for a new act that remembers something: **ask what saves it later, and
from where.** Refuse before the memory moves, never at the save.

### ⭐⭐ The jurisdiction host — *whose place am I in?*

A governed `eval --parcel <extent>` asks of each receiver: *are you
inside the extent I hold title to?* Three ways in:

1. **your own path** is under the bound (`getIdentityPath()`);
2. **your HOST** is, transitively — `Stuff.jurisdictionHost()`;
3. **you are newborn** — unstamped and unhosted, minted by this run.

⚠⚠ Rung 2 hardcoded `getContainer()` until 2026-10-06, and that is what
made **an exit unreachable**. An inline exit is a clone of its
exit-KIND row, so the path it answers to is
`/platform/idea/exits/passage` — the kernel, not the world — and a room
does not *contain* its exits, it holds a `direction → exit` map. Rule 1
said no, rule 2 had nothing to walk, rule 3 did not apply (it is
stamped), so **a governed eval was refused on every exit of every room
inside its own extent** — `getDoor()` included, so not even a read.
Found by a browser drive; a chair in the same room was fine, because
containment caught it.

⭐ The fix is **not an exit carve-out**. An exit is not an exception to
containment; it is a Stuff whose host is reached by a different method.
`jurisdictionHost()` defaults to `getContainer()` and `Exit` overrides
it with `getSource()`, so containment becomes *one instance* of hosting
and the security layer knows nothing about exits.

⚠ **The source, never the destination.** An exit has two ends and the
far one may sit in somebody else's extent; the source means *you own
the door on your side of the wall*, and keeps the hook from becoming a
way to reach into a neighboring parcel. It is the same end
`getDiscoveryKey` already keys on.

⚠ A host that throws is treated as absent — one rung of an
authorization decision must fail **closed**, not propagate.

**Transport writes are INBOUND-only.** The connection lifecycle splits
in two. Its reads (`getHolder`, `getInteractives`, `isConnected`,
`isLinkdead`, `isParked`) are symmetric — the delivery redirect asks
questions in both directions. Its **writes** (`setHolder`,
`add`/`removeInteractive`, `onConnectionAttached`/`Detached`,
`onLinkdead`, `onLinkRestored`, and `setLeaveIntent` — the close code
`onLinkdead` consumes) are exempt only when the context is
FIELD and the receiver is circle-scoped: the engine reaching *into* a
circle, which the crossing genuinely needs (a socket closes in field
context while its holder is a vessel). ⚠ `setLeaveIntent` was missing
until test-world-lifecycle (2026-11-20): a body that disconnected INSIDE a
circle threw an uncaught SecurityError out of the socket's close handler
and exited the server — found by the first drive that could reach a
circle door from the test scaffold.

The reverse is never needed and was a hole. These are `@hook` methods —
public and deliberately **ungateable**, since a subclass's
`super.onLinkdead()` is author code, so no `@CallSecurity` can sit on
one — and `PlayerMixin.onLinkdead` has a real body: it emits presence,
saves, and destructs a guest outright. A symmetric exemption therefore
let content standing inside a circle call `someFieldAvatar.onLinkdead()`
and force any of that on the far side. (Public ungated hooks were
always callable by same-scope content; what the symmetric exemption
added was the crossing.) Direction is decided by the SCOPES, not the
caller, so circle→field and circle-A→circle-B both stay denied —
pinned by `transport.escape.test.ts`.

**Both lists are CI-checked** (`pnpm lint:boundary`). The base-class
exemptions are typechecked for free; the path strings were not, so a
renamed singleton could silently change the security surface. The
script also asserts the symmetric and inbound-only method sets stay
disjoint, since the symmetric check short-circuits and an entry in both
would quietly restore the hole.

## ⭐ The vocabulary: sandbox · circle · wire

Three words were doing overlapping work. They sort cleanly, and the
avatar-family build made the code match:

| word | what it actually names | where it belongs |
|---|---|---|
| **sandbox** | the FEATURE — `SandboxApi`, `SandboxLogic`, `SandboxAvatar`, `SandboxCrossingExit`, this doc, the policy table, `platform/agent/sandbox/` | **the code** |
| **circle** | the SCOPE — `circleScope`, `discardScope`, the namespace | the persistence seam |
| **wire** | the fiction a player meets at the door | **the fiction, and nowhere else in code** |

⚠⚠ **Why `WireBody` was renamed `SandboxAvatar`.** In this repo *wire*
means three different things: the protocol and the whole
`packages/wire` test package (the dominant meaning), this subsystem's
fiction, and the epistemic mark on a `pass(mark)` row. So `WireBody`
reads, to anyone who has not read this doc, as *the body on the
websocket* — which is every body. The class already lived in
`platform/agent/sandbox/` and already wrote `circleScope`; the name
was the last thing still saying "wire".

⭐ **The fiction does not change.** The crossing still says *"step
onto the wire"*, and that is good prose — players never read a class
name. `CircleAvatar` was considered and rejected for a subtler reason:
*circle* names **the fence, not the workshop**.

## The crossing (as built)

- **⭐⭐ The identity thread, and where it actually lives (2026-10-05).**
  A wire body IS the player while they are in the circle: every
  identity-keyed reader — the belief viewer key, the chronicle, the
  transcript, grants, chattel stamps, the snapshot owner — must
  attribute in-circle acts to the person. That works because
  **`lib/character/Avatar` overrides `getIdentityPath()` for the whole
  family, in one place**, deriving from `playerId`; the shade relies on
  exactly the same inheritance. `SandboxAvatar` overrides nothing of
  its own, and a comment there says so, because its absence reads as a
  bug.

  ⚠⚠ **What was wrong until 2026-10-05**: the wire body was ALSO cloned
  with `asIdentityPath: <the player's identity>`. That is a raw stamp,
  and the registry's index keys on `identity ?? templatePath` — so the
  wire body was *filed under the player's own identity*, which is the
  one thing `Stuff.getIdentityPath`'s docblock forbids (*"a wire body
  must never index under the identity it projects"*). With a circle
  open, the wire body and the parked field body shared one exact
  bucket, and `findByTemplatePath('/platform/agent/Avatar/<pid>')` threw
  *expected singleton, found 2* for that player mid-visit. The mint no
  longer stamps; the inherited method was always what the ledgers read,
  which is why removing the stamp needed nothing to land first.

- **Fork/merge**: `ForkableMixin` (`lib/persistence/Forkable.ts`) —
  per-layer `forkSlice_<Name>()` / `mergeSlice_<Name>(slice)` by
  method-name convention; surfaced on `PersistableApi.
  forkRuntimeState/mergeRuntimeState` (no new facade). First slices:
  `Presentation` (Avatar name parts; fork-only) and `Contacts`
  (epistemic; the ONE entry on the sandbox merge allowlist). ⭐ Among the
  slices are a person's lists and credentials, so
  `collectForkSlices` answers the engine, the host itself and, for an app,
  the line it is on, and nobody else.

  Three more landed from the browser pass, all fork-only: `Embodiment`
  (species + lifecycle — without it the vessel has no body plan, so the
  implant never slots and the player cannot speak), `ClientState`
  (cockpit layout, theme, per-bar input modes) and `Environment` /
  `Alias` (the settings keyspace, per-character verb aliases). The last
  three are the player's **shell** — how they like to look at the game
  and how they like to type. The Exchange build added `Line` (fork-only):
  the character's installed apps and aether credentials, so a wire body
  runs the same apps and holds the same keychain, and nothing it installs
  or is issued comes back out. "Baseline body" was taken too literally:
  it means no gear and no chattel, not a stranger's defaults. The CMS
  button made it obvious, crossing an author correctly and dumping them
  out of the builder layout they were working in. The
  collect phase runs under an omni sub-root inside `PersistableLogic`
  (the fork deliberately spans the boundary); apply runs in the
  circle root so followers and state land circle-stamped. Shadows opt
  in via `describeFork(): (() => Shadow) | null` — a factory the
  framework constructs in-scope and attaches to the fork only.
- **Channel-subscription travel** (the plan's third slice) was
  replaced by **active-body delivery redirect**, which is strictly
  less machinery: subscriptions and rules stay on the registry
  (field) avatar and nothing needs restoring at exit.

  Where the redirect happens moved during the live pass. It is at the
  **delivery seam only** — `Avatar.handleMessage`/`handleEnvelope`
  resolve their sockets through a module-private `forwardingTargets`,
  which hands back the live vessel's Interactives while the body is
  parked. Everything upstream of that keeps naming the FIELD avatar:

    - `ChannelCatalogue.audienceFor` returns registry avatars. A
      recipient is also the *viewer* every per-recipient MML name is
      lensed for, so putting the vessel in the audience makes a
      field-context render read circle-resident perception state,
      which the boundary denies — one person stepping into a circle
      killed the channel post for **everyone**.
    - The `online` MQL provider (`api/mql/online-wire.ts`) walks
      Interactive → holder → back to the holder's field identity, for
      the same reason plus one more: a field-context resolve must not
      touch a circle-scoped object at all, since the scope-walk's own
      reads deny before any filtering could happen.
    - `Avatar.isConnected()` reports the vessel's connectivity while
      parked. Sockets live on the vessel, so the inherited answer is
      `false`, and every consumer of it — `who`, the `online` scope
      that `dm` resolves against, the presence roster, notify —
      reads that as *offline*. Stepping into your own circle made you
      unreachable to the whole world, the precise opposite of "the
      wire is unsurveillable, not unreachable."

  Read side and write side are twins: `isConnected` answers *is this
  person reachable*, `forwardingTargets` answers *through which
  sockets*. Both keep the field body as the stable identity everyone
  addresses.
- **Parking (Decision P)**: `Avatar.parked` — presence emit
  suppressed in `onLinkdead`, `canEvict` veto while parked, captured
  at park (best-effort, loud on failure — the autosave posture).
  `SandboxAvatar.onLinkdead` routes to the session machinery: bare drop →
  grace timer (`sandbox.session.graceMs`); leave-intent → exit
  choreography first, then the ordinary logout against the PARKED
  body. `Login.playCharacter` asks `SandboxApi.reconnect` before the
  field handoff — inside grace you land on the same vessel, in the
  circle.
- ⭐⭐ **Nobody is left between the two bodies** (sweep-2 D209). The crossing is on
  file from its first step (a second window is refused, and the circle is not closed
  under somebody on their way in), and the vessel is filed before the first socket
  moves, so a sign-out or a drop during the welcome finds whose it is. Gone before
  the sockets moved: the entry is called off, the vessel reaped, the body unparked.
  On the way out every step runs whatever became of the one before (`always`), and a
  failure is a diagnostic. A field body nobody is on when the crossing ends answers
  then, as a drop or a sign-out: `onLinkdead` says nothing for a parked body.
  ⭐ A circle on its way out is waited for and never joined (D236): its rows go by
  scope, so whoever enters meanwhile gets the next session, opened when they are gone.
- **What the way out leans on (sweep-2 W8, #378).** The play log declines a
  circle's root ([influence.md](./influence.md)); the location graph's READS go
  through `projectAcross` in `NavigationLogic` (its writes stay denied from a
  circle); and the line that ends the vessel (`go out`) is answered on the
  body it leaves the player on.
- **What a player types in there (sweep-2 review, #378).** Everything they
  ask is answered: `look`, `who`, `map`, `help`, `which`, `score`,
  `standing`, `analyze` and the rest, read across where the answer stands in
  the field. What would change the world outside is refused with one line,
  *That belongs to the world outside this circle. Step out to do it.*
  (`reasons/sandbox/inside-circle`): `CommandLogic.reportFailure` words the
  boundary's denial and a refused collection's write that way, so no verb
  needs a line of its own and nobody reads a security error. The receipt
  still says which walk reached across. `packages/wire/tests/circle.dirty`
  types it all, and looks for what it left behind.
- **Whose account the body is.** `SandboxAvatar.getUser()` answers the
  account of the line driving it. While it answered nobody, moderation keyed
  the body as a guest and **a mute did not hold in a circle**, from where a
  channel line reaches everybody.
- **Whom you met in there you have met.** `beliefs` is `pass`, and both bodies
  keep one record; the field body read it before the crossing, so on the way
  out it reads it again (`BeliefStore.rereadBeliefs`).
- **Death inside**: `SandboxApi.respawnWireBody` — reap + re-mint at
  the entry room, parked body untouched; a direct witness call, no
  new global event.

## The door, the aperture, the harness (as built)

- **Traversal seam (Decision H)**: `Exit.applyTraversal(mover)` — an
  `@hook` an exit subclass overrides to fully apply the traversal
  (`true` = handled; nothing resolves, announces, or moves).
  `Mobile.traverse` (the bare crossing) consults it after the way's own
  `canTraverse` — and, for a body acting under its own power, after the
  act's gates and the mover's `beforeTraverse` (`LocomotionApi.go`) —
  BEFORE destination resolution (a crossing has no destination and no
  departure — the body stays put). ⚠ It only CROSSES; it decides nothing
  (see [locomotion.md § Two calls: the act and the
  crossing](./locomotion.md#-two-calls-the-act-locomotionapigo-and-the-crossing-mobiletraverse)).
- **`SandboxCrossingExit`**: `enter` direction runs the full door gate
  in its async `canTraverse` — person-shape checks, then the authority
  read for this mover (own circle always yours, else title holder or
  `ParcelApi.hasUseGrant`), refusing in the door's own words — then
  `applyTraversal` → `SandboxApi.enter`. (Until the
  traversal refactor the authority check ran inside `applyTraversal`
  and THREW, after every gate had passed.) `return` direction is always
  open and runs `SandboxApi.exit`.
- **`SandboxCrossing`** (`lib/sandbox/`): the door's MECHANISM —
  Thing-tier, chattel-identified, two persistent fields
  (`linkedSandboxPath`, an identity ref, `''` = unlinked; and
  `passageDirection`, the exit label it installs). `onMoved` re-seats
  the passage (the door is wherever the fixture is). Guest access rides
  the shipped parcel grant surface — `revokeUse` carries a direct
  sandbox witness that exits a revoked guest mid-visit.

  **A wardrobe is a skin, not the class.** `/platform/thing/sandbox/wardrobe` is a
  template row over that mechanism; a turbolift, a mirror, a drafting
  table are sibling ROWS — prose, keywords, and `passageDirection` —
  never new classes. That is why the exit label is a field: the class
  used to hardcode `'wardrobe'`, so a turbolift would have installed an
  exit called "wardrobe". Nothing skin-specific belongs in `lib/`.

  **The public-booth rule.** What a door does on first entry turns on
  **ownership**, not on who got there first:

    - *Owned* (chattel-stamped — someone bought or crafted it): the
      first entry links the door to its OWNER's circle, permanently.
      That is what makes "sell empty" work — the buyer's first entry
      links *their* circle — and it is why a visitor in your hall can't
      re-point your wardrobe at their own space by beating you to it.
    - *Unowned* (a fixture standing in a commons — the wire alcove, a
      library, a campus nook): it NEVER links. Every enterer goes to
      their own circle. Character creation is already the grant
      (`selfHomeOwnerOf`), so the honest behavior for a door nobody
      owns is "this opens onto yours" — a phone booth, not a claim.

  **Recursion refuses in prose.** A wardrobe cloned inside a circle is
  the obvious thing to try, and stepping into it is correctly refused —
  but the refusal belongs in `canTraverse`, where it renders as a
  closed door, not in `SandboxApi.enter`, whose throw reached the
  player as "Something went wrong in GoController".

  Destroy follows from the same split. A *linked* door is the mouth of
  one named circle, so `onDestruct` reaps its occupants via
  `closeSession` (each exits to their parked avatar) and orphans the
  zone — re-bindable, since doors are concurrent. A *public booth*
  names no scope and therefore has no session to close: the way out is
  the circle's own `out` passage, which the booth never owned, so
  destroying it strands nobody and is a true non-event.
- **Circle materialization**: lazy, under the circle-scoped root — the
  `CircleFloor` entry room + the `out` passage + every
  Location-classed authored template under the circle's namespace
  ("exit restores the baseline" = re-materialization). Cold circles
  cull under shipped residency; nothing new.
- **The seeding aperture (Decision L)**: `SandboxApi.seedCopy` —
  in-circle context required; ownership = chattel title
  (identity-keyed) or own-body-carried; the capture is a read of
  persistent instance fields under a system sub-root (never
  `_chattelId` — the copy is fresh and unowned); the mint runs in the
  ambient circle context, so the copy is circle-born. Player surface:
  the `clone` verb's instance-source branch (`--instance` forces the
  live seed, `--fresh` forces template-fresh, `--count <n>` caps at
  20). Zero new verbs — `title transfer --group` (the consent-leg collapse
  for group recipients) and `eval --parcel` are the only other verb
  touches.
- **Jurisdiction-targeted eval (Decision K)**: `eval [--parcel <path>]`
  defaults to `/home/<self>`; NO unscoped form exists. The gate is
  authority over the parcel (owner-kind dispatch); the singleton mints
  at `<parcel>/_eval` (addressable provenance). Wire parcels
  quarantine via `SandboxApi.runScoped`; field parcels govern via
  `runGoverned` — the root carries `jurisdictionBound`, and the
  dispatch check (one combined frame-0 read) denies any receiver
  outside the extent while in-extent writes are real and receipted
  (`recordAuthoring` + a mudlog line). `isWizard` is required for
  every mode — jurisdiction gates *where*, never *whether*.

  Three things the live pass forced into the shape:

    1. **The scratch's whole life runs inside the jurisdiction root**,
       not just the run. The boundary is symmetric, so a scratch minted
       field-side and run circle-side dies on the *second*
       `eval <code>` in the same jurisdiction — the field-context
       destruct of the previous, now circle-scoped, scratch is denied.
       Keeping mint + lookup + run in one root also means the scratch a
       wire jurisdiction leaves behind dies with the circle, which is
       what "quarantined" is supposed to mean.
    2. **Only the player's code goes in there.** Naming the targets and
       reporting the results happen outside, in the caller's own
       context: inside a wire root the controller is standing in the
       circle, so `target.getPresentation()`, `this.tell(...)`, and even
       `this._formatResult(...)` are cross-boundary dispatches against
       a field-resident receiver. The plain field `eval` was dying
       writing its OWN output line, not running anyone's code.
    3. **Wire-ness resolves through `ZoneApi.resolveEnclosingZoneForPath`**,
       not `resolveZoneForPath`. `/home` and `/studio` are non-SPATIAL
       zones, so the spatial resolver walks straight past them and
       answers `null` — which reads as "not wire" and sends quarantined
       code down the *governed* path.

  **The extent test asks LOCATION, not lineage.** The first cut resolved
  "is this receiver inside the bound?" by requiring the receiver's own
  `templatePath` to sit under the parcel. But a template path is *clone
  lineage*: an avatar's is `/platform/agent/Avatar/<id>` and a cloned corpse's is
  `/platform/thing/issued/Corpse`, wherever either happens to be standing. So a
  governed eval was denied the one receiver it most obviously covers —
  the wizard's own body, in the parcel they hold title to — and every
  runtime instance besides. Worse, the eval scratch is minted and *then*
  stamped, so at the instant of the stamp it had no path at all and
  `eval <code>` could not execute a single statement in a field
  jurisdiction. A field receiver is now in-jurisdiction three ways:

    1. **content of the place** — its own path is at or under the bound
       (segment-wise, so `/world/lounge` does not swallow
       `/world/loungewear`);
    2. **standing in the place** — an enclosure up its containment chain
       is. O(depth), and only ever walked on the governed branch, which
       no ordinary dispatch reaches;
    3. **nowhere yet** — unstamped *and* unplaced, i.e. minted by this
       very run, which has no prior existence for a jurisdiction to
       protect.

  Pinned by `api/__tests__/sandbox.jurisdiction.test.ts`, which is also
  the first test over this branch at all — the reason it shipped able to
  touch almost nothing.

  The scratch mint itself lives behind `ScriptApi.mintEvalScratch`. Its
  identity stamp (`setTemplatePath`, so MQL's path atom can address the
  scratch) is `ApiOnly`-gated, and `EvalController` is a controller —
  it was calling the setter directly, so **every** `eval <code>` died
  on the gate, in the field as well as in a circle.
- **One honest edge**: the circle contains new content at new paths —
  it does not contain edits to *published* source. Saving a change to a
  published brain/class changes the live engine's code globally (the
  working tree *is* the live server —
  [git-workflow.md](./git-workflow.md)'s snapshot-and-push finding); the
  holodeck lets you *exercise* the edit safely, but the edit itself is a
  field act on the governed channel, contained by receipts and review,
  not by the circle. Draft overlays are the containment story for
  content; for code it's git + the wizard axis.
- **The CMS button rides the command bus** — it has no endpoint of its
  own. "Test in holodeck" sends `go wardrobe` over the game tab's
  existing socket, the same way the forum cards' buttons dispatch
  commands, and the ordinary refusal comes back in-fiction when the
  author isn't standing at a door.

  The build originally shipped `POST /api/sandbox/test-session` →
  `SandboxApi.launchTestSession(actor)`; both are **deleted**. The
  method was `enter` under another name (its options bag, reserved for
  a draft-overlay compose, was never read), and the name asserted
  something the model denies: there is no act of *launching* a session.
  A session is bookkeeping that exists BECAUSE a body is on the far
  side of a door — crossing the threshold is the whole of it, minting
  the vessel and moving the Interactive are consequences, and the last
  occupant walking out ends it. `closeSession` is likewise an internal
  consequence, never a verb.

  The one capability the endpoint really had was operating the door for
  a body that isn't standing at one. If that is ever wanted, it is a
  *command* — the bus is the only way in, and a doorless crossing is a
  design decision about the fiction, not a REST route.
- **The browser battery** (`e2e/tests/sandbox.spec.ts`, 14 specs): the
  crossing as a player meets it, through the real client — walk in and
  out; circle-born clutter does not follow you out; a dropped
  connection resumes inside the grace window; a message reaches IN;
  the vessel can speak OUT (the implant floor is slotted, not just
  carried); `who` survives the crossing; a message out lands exactly
  once; `goto` will not walk a real body in; the rulebook verbs
  (`help`/`spells`/`recipes`/`studio`/`competence`/`government`/
  `committee`) all answer from inside; a nested wardrobe refuses in
  prose; you are still the registered body after a round trip; your
  shell (layout, settings, aliases) crosses with you. Two of those are
  blunt on purpose — "nothing threw, nothing
  was denied" is the invariant that actually regressed, and a
  per-verb assertion on output would drift with the content. Assertions target the
  **location card heading**, never the message feed — the feed is
  append-only scrollback, so a room name from three commands ago is
  still on screen and a "did we move?" assertion against it passes
  without anyone moving. For the same reason, a delivered-message
  assertion matches the rendered `[Global] …` line rather than the bare
  phrase: the command echo carries the phrase too.
- **The escape battery** (`pnpm test:escape`,
  `lib/sandbox/__tests__/escape/`): dispatch, durable-write, deferred,
  comms, subscriptions, lookup, singleton, shadow, eval, crossing +
  the named round-trip acceptance test — the permanent regression
  net, one adversarial file per reach-walk channel.

## Comm-seam inventory (VERIFIED 2026-07-30)

- **The delivery chokepoint holds**: `onMessage/
  sendEnvelope` → `MessageLogic` → `recipient.onMessage/onEnvelope` is
  the ONLY in-world caller pair of the Sensor pipeline. The frame body
  is **rendered MML string, materialized per-recipient at compose
  time**; `payload` carries `StuffRef` snapshots (`{stuffId,
  displayName}`), never live refs. That is what producers write; what
  holds the message-delivery allowlist (`onMessage`/`filterMessage`/
  `handleMessage` + envelope trio) to it is the plain copy below.
- **Recipient resolution to repoint at the active body** (Decision N,
  comms are seamless): a `dm` to somebody by name, the
  channel fan-out (`ChannelCatalogue.audienceFor`, the channel's own members
  who are tuned in) and the presence relay
  (`SocialLogic.relayPresence` → `PlayerApi.connectedAvatars()`)
  read the **slot-holding** bodies, among them the parked (connectionless)
  one — each resolves identity→active body to deliver.
  ⭐ **Who is online is tracked across the boundary** (sweep-2 W7): the parked
  body of record is the one online, and whether it is is the wire body's
  answer — so `SandboxLogic` (`tellParkedBody`), which alone knows which body
  is worn, tells it at the crossing, at a drop in there and at a return
  (`Avatar.noticePlayerElsewhere`). `ConnectionLogic.OCCUPIED` holds the wire
  body's room as `here` and the parked body's as `away`; the ticks are given
  field places only, residency the circles' too. Room-scoped `Vocal`/Audible speech
  needs no change (geography, not policy).
- ⭐⭐ **A line is handled where its receiver is.** Taking a line in is not a read: it
  runs an NPC's brains, the record layer's write and an author's `filterMessage`
  shadow. So `filterMessage` / `handleMessage` (and the envelope pair), dispatched
  from across the boundary, run under a fresh root in the **receiver's own scope**
  (the field's, or its circle's), never the sender's and never omni; who is acting
  carries on. The gate does it itself (`SecurityApi`, *the receiver's half*), and:
  - **what crosses is plain data, both ways**: the frame goes in, and what a filter
    hands back comes out, as the JSON a client would be sent, made on the side it is
    leaving, so nothing on it runs on the far side. A same-side line is handed over
    as it is and costs nothing;
  - **where a body stands is no class's and no shadow's to say** (`getCircleScope` is
    `@Final @Unshadowable`). ⚠ Code in a circle that holds one of its own objects can
    still assign over the method on it, and have that object's handling run in the
    field; closing that needs the gate to read the hard-private slot itself;
  - `onMessage` / `onEnvelope` are the sender's hop and take no shadow; renown's
    reception, counted by the utterance, is told from there.
- ⭐ **`SecurityApi.atReceiver` is the same seam for what is done to a person beside
  the line**: an entry filed for them (`SocialLogic`, in the field, where the body of
  record is), the card and the counts of somebody inside, whom `reply` answers, and an
  author's say in how a body is named (`getPresentationMml`, of which only the text
  comes back). It reads the scope off the receiver and is refused from any file but
  the few that tell. ⛔ **Never put it, or `projectAcross`, behind a method that takes
  the function to run**: a method can be called by whoever finds the object, and lends
  them the file's name and reach. A module function is not reachable.
- `projectAcross` stays for a genuine read: a block, a level, whether the line can be
  shown, a name. ⚠ **It is still omni, and what it reads can be authored**: a shadow on
  `getPresentation`, or an override of any other read asked through it, runs with the
  boundary open (older than this seam). Rooting every projection in its subject's own
  scope is the general cure, and a build of its own. ⚠ Older doors of the forbidden
  shape remain too: `RecognitionLogic.inFrame` lends the logic's name (a render opens no
  frame a gate could ask for), `NavigationLogic.onRecord` runs with the boundary open,
  `FloorLogic.asWorld` as the floor.
- A person inside a circle is asked by the body they left, which answers for them and
  passes on what it is sent; the worn body is asked for its connections and its own
  subscriptions.
- ⚠ **A plain line on a channel, typed inside, still does not leave**: a post
  introduces its speaker to each reader (`AcquaintanceMixin.introduceOnChannel`), which
  teaches a body outside, and the belief write is denied on purpose. It needs a ruling.
  A circle body has no tuner ([aether-devices.md](./aether-devices.md)), so only
  somebody who makes a phone in there meets it.
- **`EventApi.emit`**: listeners run one microtask later but INHERIT
  the emitter's full frame stack (`run`, not `runRoot`) — so a
  circle-context emit's listeners run under circle scope and Layers
  2/4 cover their effects. Recorded as verified, not seamed.

## Unique-index / conservation interactions

- `holder_snapshots {scope, owner}` unique: circle hosts key by their
  own `(scope, key)` identity — distinct from any field host, no
  collision; wire bodies never persist (`shouldPersist() → false`).
- All other unique keys live on REFUSE or SHADOW(skip) collections, so
  **no unique index gains `circleScope` in this build** (the overlay
  spec documents the requirement if a row ever flips).
- **Conservation is scope-aware at the `postTransaction` chokepoint**:
  a circle transaction writes stamped ledger rows but never touches
  `bank_accounts`/`bank_supply` — deltas ride the per-scope in-memory
  **balance overlay** (`balanceMinor = warm cache + scoped delta`),
  cleared at reap. Field supply recompute reads are field-filtered by
  the PM injection, so the headline provably excludes scoped rows.
- Standings caches (`renown`/`consumer`/`producer`) recompute from
  field context (schedule callbacks carry null birth scope), so the
  event-read filter excludes scoped rows automatically — field
  conservation with zero reader changes. The in-circle derive-on-read
  branch lands with the round-trip wave.

## The read aperture (`SecurityApi.projectAcross`)

The layers contain durable **mutation**. They are symmetric about
dispatch, though, and that symmetry breaks a whole family of read-only
work the moment two people stand on opposite sides of a circle:

| Surface | What it was doing | Symptom |
|---|---|---|
| `describeFor*` / `perceivedKeywords` | name a person for a viewer | `who` from inside died on `getDisguise()`; a channel post from the field died naming its in-circle recipient |
| `PerceptionApi.sensorium` / `canPerceive` | delivery sense-gate: can this recipient perceive the frame? | `chat` from inside died on the recipient's `getSpecies()` |
| `SocialApi.statusOf` / `composeRow` | compose a roster row | `who` from inside died on `getEngagements()` |

Every one of those is a **projection of a person**: read-only, mutates
nothing, and yields text or a display row — which is exactly what the
doctrine already lets through ("the payload is rendered MML — nothing
but text crosses"). So they route through one seam:

```ts
SecurityApi.projectAcross(a, b, fn, principal)
```

which runs `fn` under an omni root **iff** `a` and `b` are on opposite
sides (`b === undefined` compares against the ambient context, for the
single-subject forms). Same-side calls — every look, every act line, the
whole hot path — take the identity branch and see no widening at all.

Two things the shape had to get right:

- **It lives on the boundary, not in each facade.** There is one policy
  — *naming, sensing and status are projections, not mutations* — and it
  is stated once, beside the check it relaxes.
- **The root is planted AS the calling facade**, which is why
  `principal` exists. A fresh root discards the frame that identified
  the caller, so the logic singleton's own
  `FromModule('/api/<x>#<X>Api')` gate would otherwise refuse its own
  facade. The aperture changes the SCOPE, never the principal.

It is not a general hatch: callers hand over the two principals, so the
omni root only ever wraps a projection the boundary was about to be
asked about anyway. Anything that writes stays on the ordinary path and
stays denied.

**A projection is the unit, not a call.** The first instinct — add the
denied method to the exempt-method set — is wrong, and wrong in a way
that looks right twice before it stops working. An exempt method that
dispatches on `this` re-enters the proxy, and the inner hop is a fresh
boundary check with the same cross-scope context, so the denial just
moves down one frame: `getPresentation` (exempt) → `getDisguise`
(exempt it too) → `getAllOccupants` (…and again). `getPresentation`
therefore wraps its own BODY in the aperture rather than sitting on a
list, which makes the exemption transitive for exactly the span it
covers and no further. `salientFeatures` is the same
shape (it walks worn coverings) and gets the same treatment.

The exempt-method set stays for genuine LEAVES — `isDestroyed`,
`getTemplatePath`, the `HasInteractive` transport seam — methods that
answer from their own fields without dispatching further.

**The reference-catalogue tier.** Alongside the exempt BASES there is
an enumerated list of seeded singletons — `HelpCatalogue`,
`SpellCatalogue`, `RecipeCatalogue`, `BlueprintCatalogue`,
`DisciplineCatalogue`, `GovernmentCatalogue`, beside the pre-existing
`SoulCatalogue` / `CorpoCatalogue` / … Each is
authored content the engine reads to answer "what exists in the
world", never player-mutable at runtime, REFUSE'd at the PM layer
besides. They are enumerated rather than based because each is a
singleton rather than a class of many.

Every one was a verb that simply died inside a circle — `help`,
`spells`, `recipes`, `studio`, `competence`, `government`. A player
standing in their own circle could not read the rulebook. Worth
restating the rule when adding to this list: **genuine vocabulary
only**; anything a player can change is world state and belongs on the
ordinary path.

**Identity, not object, is the unit of a person.** Once the audience is
the field avatar and the speaker may be a vessel, `a === speaker` stops
meaning "the same human being" — a player posting from inside their own
circle received their own message twice, once as "You" and once as a
stranger. The channel fan-out excludes by `getIdentityPath()`. Expect
this class of bug anywhere a comparison means *person* rather than
*object*.

## Shared circles — guests and the group cell

No home-to-home trust extension exists, by decision: two private
universes with a trust protocol between them is heavy machinery for
what "stand in one circle together" gets free. **Guests** enter *your*
circle — symmetric rollback (the boundary binds host and guest alike),
access-controlled by your parcel's grant surface (`revokeUse` exits a
guest mid-visit, above). **The group cell** is a circle whose parcel is
group-titled under `/studio/<groupId>` — provisioned by a governance
act (`title subdivide` + `title transfer --group` over the group-owned `/studio`
parcel), never self-serve: personal space is a right (character
creation is the grant), group space is a grant. This is where
committee/team content stages before publication.

## What the live pass turned up outside the sandbox

The browser + WebSocket pass through the wardrobe found several defects
that predate this build and are not sandbox-specific. They are recorded
here because the crossing is what made them visible, and because two of
them are fixed on this branch.

**Fixed here, because the sandbox couldn't work around them:**

- **`eval <code>` was dead engine-wide.** `EvalController` stamped its
  scratch singleton by calling the `ApiOnly`-gated
  `Stuff.setTemplatePath` directly, from a controller. Fixed by adding
  `ScriptApi.mintEvalScratch` (see above). The `#templatePath` doc
  comment had named this exact case for a long time — "Api code that
  wants MQL path-atom addressability for an ad-hoc runtime singleton,
  e.g. `EvalScript` stamping `/home/<id>/_eval`" — there just was no Api
  to be called from.
- **The third `clone` of any template died on its own access check.**
  `CloneController` resolved a representative live instance for the
  access slice-walk with `StuffApi.findByTemplatePath`, the singleton
  form, which throws once two instances share a path — the ordinary
  state after cloning the same template twice. Now
  `findAllByTemplatePath(path)[0]`.
- **The residency presence walk aborted at the first circle
  occupant.** The sweep runs from a field root and reads each
  connected holder's room; a wire body is circle-resident, so the read
  denied — and the deny is not caught per-holder, it aborts the whole
  walk. One player stepping into their own circle silently turned off
  residency keep-alive for the entire world. Residency spans the
  boundary by definition (it keeps alive whatever is in use, on either
  side), so the walk goes through `projectAcross` per holder — narrow
  as the reach, and it no longer takes everyone else down with it.
- **Zone `data` never reached the instance.** `Zone.persistentFields`
  was `[]` and `seeds/home.yaml` named no `hydratorClass`, so a seeded
  `wire: true` sat in the row and never applied. Both fixed; `/home` now
  mirrors `/studio`. **Deploy step** (historical — the seeder is gone): `SeederManager` was insert-only, so
  an existing environment kept its stale `/home` row — delete
  `domain { path: '/home' }` once and restart to re-seed. Same for
  `/world/lounge/place/wire-alcove` and `/platform/place/sandbox/CircleFloor` if they
  were seeded before the light fixtures landed.

- **A crossing exit is not a spatial exit.** The wardrobe passage
  advertises a `destinationPath` (`/home/<id>`, or bare `/home` while
  unlinked) purely as presentation — it names the wire in the exit
  listing. But anything that walks the exit GRAPH structurally rather
  than traversing it will resolve that path and land on the HomeZone
  *Idea*, which is not a Container: `loc.getContents is not a
  function`, and `look` dies for everyone in the room. `Exit` gained
  `hasSpatialDestination()` (`@hook`, default true) for exit subclasses
  whose `applyTraversal` handles the move itself; the vision flux walk
  is the first consumer and skips them.

  Worth flagging for whoever wires the next graph-walker: **sound,
  pathfinding, and `reachable` have the same shape** and want the same
  check. This one only surfaced because the two rooms this build adds
  ship lights — before that, no room in the world computed light at
  all, so nothing ever followed an exit out of the alcove. A latent bug
  that a feature made reachable is the normal way this goes.

**Known residuals, accepted for this build:**

- ✅ *Denial prose was security-error-shaped* — closed by the sweep-2
  review: one reason row words every one of them (above).
- **A circle's body carries no phone**, so the wallet, the forums and a direct
  message answer *Nothing you carry reaches your line* in there: the shipped
  refusal. Whether it should carry one is the owner's question (sweep-2 D182).
- **A guest cannot be let in.** A linked door asks `hasUseGrant` with the
  mover's `getTemplatePath()`, which every player shares, and no verb files
  a grant; so a personal circle has never held two people outside a test.

**Reported, not fixed (they would change the world, not the sandbox):**

- **Unlit rooms make their occupants unnameable** — reported here, and
  **fixed on master by the husbandry build**, which composed
  `AmbientLitMixin` onto `Location` itself. Worth keeping the causal
  chain written down, because it is not obvious: a Location with no
  light computes `pitch-black`; at that band `VisionModality.canSee`
  fails; `describeFor` then falls back to "someone" /
  "something" for every occupant. A dark room does not merely read as
  dark — nobody in it can be named, told apart, or addressed, so
  `dm <name>` cannot resolve a target at all.

  Both rooms this build adds author `ambientIntensity` directly (40 for
  the alcove, 60 for the circle floor), which is the shipped
  convention. They briefly carried light-source FIXTURES instead, when
  that was the only mechanism available; both were converted at the
  merge. The fixture version was worse in two specific ways worth
  remembering: a `ColdLight` is a **Thing**, so the first passer-by
  could pocket the alcove's lighting and leave it dark for everyone
  after them; and the circle floor's "sourceless glow" listed itself in
  the room's contents and was minted circle-born in every circle, to
  model light that the fiction explicitly says has no source — which is
  what an ambient value already means.
- **MQL subscription re-resolve reaches the other way**, from a circle
  root against field deps (`mql.reresolve` diagnostics). It degrades
  gracefully — the re-resolve drops what it can't read — but it is
  noise in `sandbox.boundary` and wants the same treatment as the
  residency walk below.

**Debuggability**: the boundary deny receipt now carries a stack,
captured synchronously before the async receipt body. The `caller` line
names the principal, but the boundary's hard cases are precisely the
ones where the principal is a framework frame (`<unresolved>`) and the
only useful question is *which walk reached across*.

## Death inside a circle (2026-07-31)

Replaces the old `SandboxApi.respawnWireBody` bullet — that method had no
production caller and its behavior (re-mint a fresh vessel, leave the
player inside) is now wrong. It is deleted.

A vessel's death is **real inside the circle and discarded with it**, which
is the point of a holodeck and what lets an author test a lethal trap on
themselves. The body leaves a **circle-scoped corpse** (born in the circle,
reaped with it) and the player is **ejected** to the parked field body. No
shade, no arc, no snapshot — minting a real body from inside a circle is
exactly the boundary this subsystem exists to hold. The discriminator is
the receiver's circle stamp, not `instanceof SandboxAvatar`.

If the **field** body dies while its player is parked here, exit composes
with no extra plumbing: a parked avatar still reads as connected, so the
death split ran normally and left a shade in the registry slot. The player
exits as a shade.

**The crossing, run backwards.** [mortality.md](./mortality.md) reuses
`ForkableMixin` in the opposite direction: the sandbox forks the *person*
out of a body and discards the body; death forks the *body* out of a person
and discards their claim on it. The new **material** slice family
(`Vitals`, `Trauma`, `CauseOfDeath`, `Anatomy`) is fork-only, and the
absence of a `mergeSlice_` for it is what makes a corpse un-reanimatable by
protocol rather than by policy.

**One PASS(mark) consumer now lenses the mark.** `deriveBlame` ignores
circle-marked `accountability_events` rows: without that, anyone who could
open a circle could stage a killing and mint a real crime row against a
real identity. The writes are unchanged and still ride the policy table —
the fix is in the consumer, where derive-on-read re-legislates every row
without rewriting one.

## The accountability row is now actually WRITTEN (2026-09)

`sandbox.md` has classed `accountability_events` **PASS (mark)** since
the policy table was written — *"Identity-real … what happened to **you**
stays yours"* — and `deriveBlame` has carried a circle filter so nobody
can *"stage a killing and mint a real crime row against a real
identity."* Two things were wrong with that, and the identity build (MR
!248) fixed both:

1. ⚠⚠ **`ConditionApi.die` RETURNED before the ledger write on the circle
   path.** An in-circle death wrote **no row at all**, so the one thing
   the PASS(mark) classification promises to keep was the one thing
   dropped. The append is hoisted above the circle branch; the mark is
   stamped by the persistence layer from the ambient context, and
   `deriveBlame` is what refuses to convict on it — recorded, and
   structurally incapable of being evidence.
2. ⚠ **The rows were keyed on the VESSEL.** A `SandboxAvatar` is stamped
   `/platform/agent/Avatar/<id>/wire` while *projecting* the player's
   real identity, and the ledger keyed on `getTemplatePath()`. So an
   in-circle harm filed under a key no reader ever asks about.

⭐ **Together these are what make the circle filter load-bearing.** It
had never been exercised by a row it could match, because no in-circle
row was ever keyed on a real identity. It is now, and there is a test
that stages the killing end to end: the row files under the real
identity, the same row convicts on the field, and convicts nobody in the
circle.

