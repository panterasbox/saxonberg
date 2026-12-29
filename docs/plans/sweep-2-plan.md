# Sweep 2 — the foundation — implementation plan

Executes [sweep-2-requirements](../requirements/sweep-2-requirements.md). **Kind:** refactor/sweep. **Lead end:**
kernel. It builds the kept-collection layer and moves every hot scan onto it, gives "who is online" one answer, splits
the player body's session into the socket (`HasInteractive`) and the played body (`PlayerMixin`), makes teardown chain,
moves seven `@internal` classes' statics home, fixes the bugs on this ground, and lands ten guards at today's
baselines. It is sweep-2 of four ([platform-shape-slate](../slates/tech-debt/platform-shape-slate.md) § 3); nothing
from sweeps 3–5 is pulled in.

Paths are relative to `packages/server/src/mud/` unless they start `packages/` or `docs/`. Line numbers are master
`b69ba52e2a`.

## Owner rulings (2026-12-24, before `/build`) — every open item closed

The owner answered *"yes to all"* to these. The requirements doc carries the product half.

| # | ruling | what the build does |
|---|---|---|
| PG1 | `recall`'s fallback is **capped at 50 results** | W10 caps both `RecordLogic` fallback reads (`:569,607`) at 50 and drops them from the allowlist |
| PG2 | pet names keep the **shipped rule** (a connected player's name is refused) | W7 reads the online set (K1); **K10 is not built**; requirements step 25 now says so |
| PG3 | **strike** the second-window event | **N6 `PlayerConnectionJoined` is not built**; `who` stays right by the direct report in `addInteractive` (D4) |
| PG4 | the soak's recount is a **`TestHooks.ts` route**, no verb | as planned |
| RQ1 | #376: fix at its cause, no code moved; stop if it needs the Growing/Soil split | as planned (W12) |
| RQ2 | the sign-out wage already settles at the drop; the destroy-path settle is the regression guard | step 10 asserted on both paths; the transcript line is struck |
| RQ3 | Mobile's hooks get **allowing** defaults; a destination that does not speak the protocol is a typed throw | D12 as written |
| H1 | autosave stays on the **primary avatar** (the body of record), not `PlayerMixin` | the autosave members land on `PrimaryAvatar`; the shade/holodeck no-op overrides are deleted |
| H2 | `parked` goes on the **primary avatar** too (only the body left behind in the holodeck is parked) | the parked members and their `isConnected`/`canEvict` overrides land on `PrimaryAvatar` |
| H3 | routing rules on `HasInteractive`; Login answers empty | as planned |
| H4 | `isHeldAbsent()` on `Character`, NPC `false` | as planned |
| H5 | entry-hook defaults on `Exitable` | as planned |
| H2′ | 2026-12-25, *"yes to all four recommendations"*: **D50 — parking stays on the whole `Avatar` family** (H2 superseded; a shade can cross into a circle) | `parked`, `isParked`, `setParked` and the `isConnected` / `canEvict` overrides stay on `Avatar`; `PlayerMixin` asks `isParked()` |
| H1′ | 2026-12-25, same words: **D51 — `world.autosave.interval` stays declared on `Avatar`** | the autosave members are `PrimaryAvatar`'s (H1); the setting's declaration and `settings list` heading do not move |
| G10′ | 2026-12-25, same words: **`lint:ceiling-rises` counts set-scans lines per (rule, verdict), not by key** — a re-keyed read is a move | D57 |
| SS′ | 2026-12-25, same words: **forums' 17 unlisted reads listed `sweep-5`**, the 2 stale `ChannelCatalogue` lines deleted, `Acquaintance.ts` takes forums' count (6) | one gate-files-only commit carrying the `Owner:` line (`cc7e8b3938`) |

## Grounding

Verified by opening the file this cycle.

**The registry.** `StuffApi.#indexes` (`api/stuff.ts:174`) holds `byId`, `byTemplatePath` (keyed on the raw identity
stamp, `:293`) and `byMixin`; only `#updateIndexes` (`:286`) writes them, from `register` (`:1482`) and `unregister`
(`:1766`). The comment at `:294–300` rules that this is *"not a bucket for a feature's slice … the start of an
ever-growing bag of indexes"*: the layer is therefore **not** more indexes inside `StuffApi`. `register` runs at
construction, **before** hydration and `onCreate` (`:1362–1363`), so a rule evaluated at register sees default field
values. Five create paths exist: `clone` (`:499`), `singleton` (`:911`), `create` (`:1165`), `createSync` (`:1218`),
`singletonSync` (`:1288`); only `create`'s tail emits `StuffCreated` (`:1375`), which has no production listener.
`RegistryWideReaders` (`:88–150`) names 15 `(template, method)` pairs; seven of them are scans this build removes.

**Destruct.** `#destructCore` (`:1698`) calls `canDestruct` and `onDestruct` through `callDestructHook`, a `typeof`
probe (`:2307`). `Stuff.onDestruct` is a no-op terminal (`lib/stuff/Stuff.ts:1582`), so the probe is not needed.
25 files override `onDestruct`; `Avatar.onDestruct` (`lib/character/Avatar.ts:2017–2043`) is the only one that never
chains. `Employed` (`lib/employment/Employed.ts:940`) and `Behaved` (`lib/behavior/Behaved.ts:436`) chain through a
`Base.prototype` probe instead of `super`. `Contacts.onDestruct` (`lib/social/Contacts.ts:411`) is correct and never
runs on a player.

**Dormancy.** Eviction is `PersistableApi.retire` → `StuffApi.destruct` (`PersistableLogic.ts:1477–1516`), with
`markForRevert()` on the retired tree. `ContainerMixin` derives "dormant" inline as *persistable with a record that
stands* (`lib/spatial/Container.ts:917–918`) and `Chattel.keepTitleThroughDestruct` (`lib/chattel/Chattel.ts:295`) is
its per-item workaround.

**State and hot reload.** `WarmedIndex` (`lib/persistence/WarmedIndex.ts`) is storage only and its header says where
state may live: *on the record class or a registry holder, never the logic singleton*. Logic singletons hold state
anyway: about 201 initialized instance fields across 52 of 87 `platform/idea/api/*Logic.ts` files, plus about 107
module-level mutable bindings (a grep estimate; W1's census is the number). `PlayerLogic.avatarsByPlayerId` /
`avatarsByUserId` (`PlayerLogic.ts:146`, and below `getAllAvatars`), `EmploymentLogic`'s business cache and roster memo (`:2612–2624`,
`:2686–2687`), `PresenceLogic`'s four subscription handles (`:225–228`), `PerceptionLogic`'s module-level modality
caches (`:614–641`) and `StandingApi.#staged` (`api/standing.ts:411`) are the ones on this ground.

**Presence.** `connectedAvatars()` (`PlayerLogic.ts:590`) filters every loaded avatar; 15 production call sites.
`SocialApi.online()` forwards to it (`PresenceLogic.ts:87,234`); 6 call sites. `getAllAvatars()` has 4 and
`getAllInteractives()` 6 outside the connection layer. A parked body answers `isConnected()` from its vessel
(`Avatar.ts:2418–2428`), and a vessel reports the real `playerId` while the field body keeps the slot
(`PlayerLogic.ts:209–232`). The slot is swapped by acts, not by lifecycle: `PrimaryAvatar.ts:111`,
`ConditionLogic.ts:781–785,1262–1265,1329`, `Avatar.ts:2038`. The residency, fire and weather ticks each walk every
interactive's holder to its room (`ResidencyLogic.ts:127`, `FireLogic.ts:407`, `WeatherLogic.ts:931,1463`); the
residency walk crosses circle boundaries with `SecurityApi.projectAcross` per holder.

**The session.** `HasInteractive` (`lib/connection/HasInteractive.ts`) already holds only the connection set, the
`prompt` verb, the `canEvict` veto, `hasLiveSession`, the portrait and `presenceStatus`. `Login` composes it
(`platform/idea/Login.ts:125`) and repeats `handleMessage`/`handleEnvelope` (`:825–835`). `SandboxAvatar` overrides
`shouldPersist`, `startAutoSave` (no-op), `announceSessionPresence` (silent) and `onLinkdead`; `ShadeAvatar` overrides
`startAutoSave` (no-op). `FocusedMixin` (`lib/command/Focused.ts`) is composed once, in `ShelledCharacter`
(`lib/shell/ShelledCharacter.ts:43`), which only `Avatar` extends.

**Mobile.** `callTraverseHook` (`lib/spatial/Mobile.ts:895`) probes `canEnter` (`:702`), `onExited` (`:809`),
`onEntered` (`:812`) and `onTraversed` (`:814`). Implementers: `canEnter` 2 (DropInRoom, Booth), `onExited` 4,
`onEntered` 6, `onTraversed` 2 mixins (Cartographer, Respiration). `canExit` already has its default on
`lib/boundary/Exitable.ts`. `autoLookOnArrival` / `autoIntroduceOnArrival` (`Mobile.ts:577,609`) return early unless
the mover is `Focused`; outside callers are `Avatar.ts:1195`, `GotoController.ts:94`, `Rope.ts:976`, `Line.ts:456`.

**Change notification.** `ContainableMixin.setContainer` (`lib/spatial/Containable.ts:498`) is the one containment
write; `move` and `placeDirect` both end in it (`ContainmentLogic.ts:201,668`). `ShadowChangedEvent`
(`lib/events/ShadowChangedEvent.ts`) is declared in six mixins' `subscribableFields` and never fired;
`ShadowApi.attach` / `detach` / `_detachAllForHost` (`api/shadow.ts:116,197,439`) are the three firing sites. The
document write funnels call `DocumentCatalogue.forget` (`DocumentLogic.ts:176,582,1463,1719`); the template-row
write funnel has no equivalent, and W1 finds it and adds the call there.

**Database.** Declared indexes (read from `packages/server/src/schema/*.yaml`): `users` `{createdAt}` only; `chattel`
and `chattel_events` none; `ballots` `{vote,voter}`, `{vote,slip}`; `contracts` no `lapsesOwed`; `chronicles`
`{owner}` only; `accountability_events` `{victim}`, `{sessionId}`; `location_graph` no `template`; `parties` already
has `{memberIds}`; `documents` has the wildcard `{kind, keys.$**}` that `DocumentApi.findKept` (`api/document.ts:544`)
reads. `FloorLogic.keptSeatHolder` (`:1612`) replays `electionsFiled` (`:1629`). `StandingApi.rollOf`
(`api/standing.ts:614`) holds logic and state on the Api and reads every `User`.

**Gates.** 144 `lint:*` scripts; `lint:family` derives the roster (`packages/server/scripts/lint-family.ts`). Ceilings
are constants whose comments carry the "stated rise" prose (`check-mixin-clusters.ts:48` = 42,
`check-lib-statics.ts:241` = 327, `check-duck-typing.ts:64` = 424, `check-mixin-shadows.ts:44` = 50).
`check-lib-statics.ts:447–450` tallies `@internal` and never adds it to the count. Allowlist files have a precedent
(`scripts/wizard-axis-allowlist.txt`). `.githooks/pre-commit` is bash and has three checks. The census's `scan.cjs`
was never committed.

**The seven `@internal` classes** (statics · production callers): `ThermalDose` 20 · CraftingLogic, Recipe;
`CombatNarration` 16 · CombatLogic; `ContractRecord` 9 · ContractLogic; `AccountBalance` 9 · BankingLogic,
CentralBank; `Freshness` 16 · BulkableLogic, CraftingLogic, Butcherable, ConsignmentShelf, Contaminable, and three
pack files (Fish, Postmortem, TransfuseController); `ArchiveEvent` 5 · ArchiveLogic; `HeadSeed` 7 · HerdRegistry,
Livestock. **No caller is author code**: every one is `lib/`, `platform/idea/` or a pack's own `src/`.

**Siblings** (`git diff --name-only origin/master...origin/build/<x>`): build/forums touches `Avatar.ts`,
`Interactive.ts`, `api/player.ts`, `PlayerLogic`, `SocialLogic`, `SubjectLogic`, `ForumsLogic`, `RecordLogic`,
`ModerationLogic`, `CompactLogic`, `FloorLogic`, `PressLogic`, `VoteLogic`, `CardRegistry`, `ReactionRegistry`,
`lib/stuff/Stuff.ts`, `check-mixin-clusters.ts`. build/front-page touches `Login.ts`, `PlayerLogic`, `BankingLogic`,
`ContractLogic`, `EmploymentLogic`, `FloorLogic`, `StandingLogic`, `api/standing.ts`, `LedgerStandings`,
`WorldClockRegistry`, `TestHarnessLogic`, `users.yaml`, `check-mixin-clusters.ts`, the wire harness and the hiring,
floor and paths drives. build/culture-language touches `Login.ts`, `Mobile.ts`, `Behaved.ts`, `Employed.ts`,
`Organization.ts`, `EmploymentLogic`, `CraftingLogic`, `SocialLogic`, `ConditionLogic`, `TestHarnessLogic`,
`check-lib-statics.ts`. **`api/stuff.ts`, `HasInteractive.ts`, `Containable.ts`, `Focused.ts`, `Exitable.ts`, every
new file and every schema doc but `users.yaml` are untouched by all three.**

## New substrate

| # | thing | category · home | ledger |
|---|---|---|---|
| N1 | `KeptIndex<M>` — key → set of members, with the reverse map | value class · `lib/collections/KeptIndex.ts` | genuinely new. Searched: `WarmedIndex` (key → one value, no reverse map), `PathTrie`, the MQL dependency index, `ParcelRegistry`'s hand maps, `employeeRosters` (the shape it generalizes; ledger row *a roster kept by events*) |
| N2 | `KeptDeadlines<M>` — a heap by deadline with removal | value class · `lib/collections/KeptDeadlines.ts` | genuinely new. Searched: `WorldClockRegistry` (min over a map, `:917,988`), `SchedulerRegistry`, `CardRegistry`, `ReactionRegistry`: no heap exists |
| N3 | `KeptApi` → `KeptLogic` → `KeptRegistry` | Api · logic singleton (`/platform/idea/api/kept`) · registry Idea (`platform/idea/registry/KeptRegistry.ts`) | genuinely new (the requirements name it so). Shape copied from `AccessApi` → `AccessLogic` → `AccessRegistry`; P19 holds: state must outlive a logic reload |
| N4 | `KeptDeclaration` | a type exported by `api/kept.ts`; each instance a `static readonly` on the class that answers the read | genuinely new. Precedent for a declared static the framework reads: `static fieldMeta`, `static cleanupOnDestruct`, `static subscribableFields` |
| N5 | `PlayerMixin` | mixin · `lib/connection/Player.ts`, `Mixins.Player` | ledger row *the session's life*, as the owner split it (12-24) |
| ~~N6~~ | ~~`Events.PlayerConnectionJoined`~~ — struck by the owner (PG3) | — | — |
| N7 | protocol defaults: `Exitable.canEnter` / `onEntered` / `onExited`, `Mobile.onTraversed`, `Stuff.canDestruct` terminal | `@hook` methods on existing hosts | reuse: the `canExit` / `beforeTraverse` / `onDestruct` recipe. Each has 2+ implementers |
| N8 | gates: `lint:set-scans` (G1+G2), `lint:logic-state` (G8), `lint:host-branches` (G4), `lint:kernel-content` (G5), `lint:hook-chains` (G7), `lint:payload-folds` (G9), `lint:ceiling-rises` (G10) | `packages/server/scripts/` | new scripts where no gate reads the shape; G3 and G6 extend `check-mixin-clusters` and `check-lib-statics` |

Nothing else is new: no document kind, no collection, no new Api beside `KeptApi`, no new module category.
`WarmedIndex` is **reused** as the layer's third storage shape.

## The surface, by kind

### The layer (D1–D6)

**Three storage shapes, three feeds, one registry.**

- **Storage** (value classes, no world knowledge): `KeptIndex` (a set is an index with one key; a count is a
  bucket's size), `KeptDeadlines`, `WarmedIndex` (key → value, unchanged).
- **Feed** — how a keeper hears a change:
  - `derived` — members are live `Stuff`. The declaration names `from` (a mixin name), a synchronous `keysOf(member)`
    that reads only the member's own state, and `reads` (the `Mixin.field` names that rule reads). The layer
    re-evaluates one member when it is told that member changed.
  - `written` — the act that changes the relation writes the entry (`KeptApi.set` / `drop`). For registries that own
    non-`Stuff` entries and for relations between identities.
  - `rows` — the keeper is derived from content. The declaration names path prefixes; a template row or document
    written or deleted under one marks the keeper stale and its next read rebuilds.
- **Lifetime** — `live` (a member that unregisters leaves) or `relation` (members are `getIdentityPath()` strings; an
  unregister of a body whose record stands is **not** a change).
- Every declaration also carries `rebuild()` (the one sanctioned full walk: first read, registry reload, audit) and
  `readers` / `writers` (call-security policies).

```ts
// api/kept.ts — call shapes only
export interface KeptDeclaration<M = unknown, V = unknown> {
  readonly name: string;                         // 'player.online'
  readonly storage: 'index' | 'deadlines' | 'values';
  readonly feed:
    | { kind: 'derived'; from: string; reads: readonly string[];
        keysOf(member: M): readonly string[] }
    | { kind: 'written' }
    | { kind: 'rows'; under: readonly string[] };
  readonly lifetime: 'live' | 'relation';
  rebuild(): KeptEntries<M, V> | Promise<KeptEntries<M, V>>;
  readonly readers: SecurityPolicy;
  readonly writers?: SecurityPolicy;
}
```

| `KeptApi` static | gate | P34 · P35 · P36 |
|---|---|---|
| `members(decl, key?)`, `countOf(decl, key?)`, `has(decl, key, member)` | `decl.readers`, checked in `KeptLogic` against the calling frame and counted per reader like `#recordRead` | the keeper's owner is the class that declares it · its feed · one bucket read |
| `value(decl, key)`; `earliest(decl)`, `due(decl, nowS)` | `decl.readers` | same |
| `set(decl, member, keys \| atS \| value)`, `drop(decl, member)` | `decl.writers` | writes |
| `touch(member)` | the member itself, `StuffApi`, `PersistableLogic`, `TemplateLogic` (participant contract: `FromMixin` with `where: caller === member`, `AnyOf` the three modules) | — |
| `forget(member, dormant)` | `FromModule('/api/stuff#StuffApi')` | — |
| `rowWritten(path)` | the template and document write funnels' modules | — |
| `audit()` | `FromModule` of `TestHarnessApi` only | recount, test worlds |

`touch` is object-first by nature (an object reporting itself, as `EmploymentApi.noteEmployments(actor)` is today);
it enters `check-object-verbs`' per-method exemptions with that reason (W11).

**The funnels** — the closed list of places that call the layer:

| change | funnel | call |
|---|---|---|
| created | the tail of all five create paths in `api/stuff.ts`, after `onCreate` | `KeptApi.touch(obj)` |
| restored | `PersistableLogic` after `onRestored` (`:1875`); `TemplateApi.restoreFromTemplate` | `touch` (the hydrator bypasses setters) |
| destroyed / unloaded | `StuffApi.unregister` (`:1766`) | `forget(obj, dormant)` |
| moved | `ContainableMixin.setContainer` | `touch(this)` |
| a declared field changed | every method that writes a field some declaration `reads` | `touch(this)` — **enforced by `lint:set-scans`** (D5) |
| a relation changed | the act | `set` / `drop` |
| content changed | document save / delete, beside `DocumentCatalogue.forget`; template save / move / delete | `rowWritten(path)` |

### Kept answers (every HOT site, and the WARM ones a shared keeper answers)

K-rows are keepers; I-rows are indexes; Q-rows are a narrower query with no keeper. "Census" numbers are the row's
line in the scan census.

| # | keeper | storage · feed · lifetime | declared on | kept by | replaces (site) | wave |
|---|---|---|---|---|---|---|
| K1 | `player.body` — player id, user id → the body of record | index · written · live | `PlayerLogic` | `registerAvatar` / `unregisterAvatar` (create, die, reembody, destruct) | `avatarsByPlayerId`, `avatarsByUserId` | W7 |
| K2 | `player.online` — keys `''` and `name:<lower>` | index · derived from `Player` · live; reads `HasInteractiveMixin.interactives`, `PlayerMixin.parked`, `NamedMixin.name` | `PlayerLogic` | connect · last drop · reconnect · sign-out · park / unpark · a vessel's connect or drop (it touches its parked body) · the slot swap | `connectedAvatars` (HOT `:592`) and its 15 callers; `online()`'s 6; `Bonded.ts:751`; `activeMemberCount`'s first half | W7 |
| K3 | `place.occupied` — room id → the bodies with a socket there | index · derived from `Player` · live; reads `interactives`, `ContainableMixin.container` | `PlayerLogic` | a body's move · connect · drop | `ResidencyLogic:127`, `FireLogic:407` (HOT), `WeatherLogic:931,1463`, `StreamLogic:2439` (HOT), ships' "is a player aboard" | W7 |
| K4 | `stream.onAir` — hosts on air; `program:` hosts | index · written · live | `StreamLogic` | the broadcast phase change; program set / cleared | `LookController:953` (HOT), `StreamLogic:2293,2378`, `CourtLogic:485` (#383-4) | W7 |
| K5 | `attendant.leased` — points with a live lease or queue; `cust:<identity>` | index · derived from `Attendant` · live | `AttendantLogic` | lease taken / dropped, queue joined / left | `AttendantLogic:107` (HOT); its `RegistryWideReaders` pair | W3 |
| K6 | `banking.branches` — corpo key → branch | index · derived from `Bank` · live | `BankingLogic` | the bank's arrival and removal | `branchOf` (#383-8) and its unrefreshed memo | W9 |
| K7 | `banking.accounts` (id → row) and `banking.accountsByOwner` (`o:<owner>`, `ob:<owner>\|<bank>`) | values + index · written | `BankingLogic` | the account row's save and removal; the warm | `indexedAccounts` (HOT `:238`); `AccountBalance`'s 9 statics | W9 |
| K8 | `employment.businesses` — `loc:<place>`, `prop:<proprietor>` | index · derived from `Business` · live; reads `operatingLocations`, `proprietor` | `EmploymentLogic` | a business created, destroyed or re-pointed | `allBusinessesImpl` (HOT `:1028`), the three cache fields, `getOperatingRevision` | W9 |
| K9 | `employment.roster` — `org`, `org#position` → identities | index · derived from `Employed` · **relation**; reads `EmployedMixin.employments` | `EmploymentLogic` | the `employments` setter (hire, fire, quit); entries leave when the record does | `employeeRosters` + `noteEmployments`; `tellAuthorities` (#383-3); `findOrganizationImpl`'s sibling pair | W9 |
| K10 | ~~`husbandry.petNames`~~ — not built (PG2: shipped rule kept) | — | — | — | — | — |
| K11 | `recipes.byCapability`, `recipes.byInput` | index · rows (the recipe folders) | `RecipeCatalogue` | the catalogue's load and any recipe row written | `recipeTaking` (#383-14), `matchBuild`'s whole-roster argument, `Billet.ts:157` | W9 |
| K12 | `schedules.byDeadline`; `byHost`, `byTag`, `byScope` | deadlines + index · written | `WorldClockRegistry` | schedule · cancel · fire · host rebased | `:917`, `:988` (HOT); `:347,359,375,1098` | W10 |
| K13 | `cards.expiry`, `reactions.expiry` | deadlines · written | `CardRegistry`, `ReactionRegistry` | opened · touched · expired | their expiry sweeps (census "every row" table) | W10 |
| K14 | `parcel.byHolder`, `parcel.byOwnerKey`, extent → bucket reverse maps | index · written | `ParcelRegistry` | grant · revoke · transfer · subdivide | `ParcelRecord.findAll` (HOT `:762`), `heldUnitOf` / `heldUnitsOf` (HOT), `extentsHeldBy` (HOT `:343`), `deindexExtent` ×4, `ParcelLogic.parcelsOn*` (#383-15) | W2 |
| K15 | `standing.roll` — `stock\|account` → member | values + index by stock · written | `StandingLogic` | the standing ledger post; an account's character list or Compact character changing | `StandingApi.rollOf` (HOT `:616`), `#staged` | W10 |
| K16 | `floor.seatHolder` — `body\|house` → identity | values · written, filled per key on first read | `FloorLogic` | the seat filled or vacated | `keptSeatHolder`'s replay in every authority check | W10 |
| K17 | `forums.openObjections` — subject → count | values · written, filled per key on first read | `ForumsLogic` | an objection posted or resolved | `readArgumentLens` (HOT `:445`) | W10 |
| K18 | `subject.byAudience` | index · rows (subject documents) | `SubjectCatalogue` | a subject saved or deleted, its readers changed | `readableImpl` (HOT `:374`) | W10 |

| # | index or query | why | site | wave |
|---|---|---|---|---|
| I1 | `users {playerIds: 1}` | five reads find one account by a character | `CompactLogic:118`, `ModerationLogic:1653,2593`, `StandingLogic:932`, `VoteLogic:494` | W10 |
| I2 | `chattel {chattelId: 1}` unique; `chattel_events {chattelId: 1}` | every release of a titled good scans | `ChattelRecord:82` | W2 |
| I3 | `ballots {voter: 1}` | the compound `{vote, voter}` cannot serve `voter` alone | `VoteLogic:583,600` | W2 |
| I4 | `contracts {lapsesOwed: 1}` | read at every sign-in | `ContractLogic:760` | W9 |
| I5 | `chronicles {where: 1}` | custody trail by place | `trade-medicine … BankReading.ts:97` | W2 |
| I6 | `accountability_events {victimFor: 1}`, `{killerFor: 1}` | an `$or` needs both branches indexed | `AccountabilityLogic:136` | W2 |
| I7 | `location_graph {template: 1}` | every non-place row save | `LocationGraphRegistry:257` | W2 |
| Q1 | `location_graph` by `identity` prefix range, scoped to the saved row's neighborhood | `identity` is indexed | `LocationGraphRegistry:993` | W2 |
| Q2 | `findKept(kind, 'state', …)` for open cases, live bills, waiting hires, open claims | the wildcard key index exists | `CourtLogic:762`, `FloorLogic:2258`, `EmploymentLogic:469`, `Store.ts:1111` | W9, W10 |
| Q3 | `ContractRecord` by `{kind: 'watch', state: 'claimed'}` | `{kind, state}` exists | the 30 s watch sweep | W9 |
| Q4 | `PartyRecord.find({memberIds})` | index exists | `PartyLogic:637` (#383-13) | W2 |
| Q5 | one folder level: a depth-bounded path range, or `limit 1` under a prefix | no subtree listing to answer "has children" | `CmsLogic:783,857`, `CdController:132` | W10 |
| Q6 | a body's own connections | the answer is on the body | `ConnectionLogic:181` `originOf` (HOT; `who` × n) | W7 |
| Q7 | `findAvatarByPlayerId` + `isConnected()` | keyed | `ContractLogic:545` (HOT), `EmploymentLogic:315`, `CourtLogic:977,991`, `FloorLogic:2136` (#383-9…12) | W7 |
| Q8 | the principal's own employments × `publishes` | the state is on the principal | `PressLogic:195` (#383-5) | W10 |
| Q9 | `EmploymentApi.rosterOf` | the organization keeps its roster | `CompactLogic:758` (#383-6) | W10 |
| Q10 | the identifiable-kind rows, seeded by the item's signature | no world walk; the same item names the same decoy | `MagicLogic:1986` (#383-7) | W3 |
| Q11 | `countDocuments` on the indexed `writtenAt` range | count, do not fetch | `PlayerLogic:306` | W7 |

**Not here, and named:** `ChannelCatalogue.audienceFor` (build/forums, !916); `RecordLogic:569,607` is capped at 50 in W10 (PG1, owner). Every
other WARM row stays on the allowlist as `sweep-5` with its census line as the reason.

**#383's four object verbs** (16–19): `Organization.label()`, `combatant.moraleBand()`, `material.servingKgOf()` /
`servingsOf()`, `member.getActivePartyPath()`; the Api statics are deleted (W9, W4).

### The five caches

| cache | refreshed by | wave |
|---|---|---|
| descriptions under a shadow | `ShadowApi.attach` / `detach` / `_detachAllForHost` fire `ShadowChangedEvent` (`EventApi.fire`, keyed to the host as the descriptors already declare) | W3 |
| perception's modality caches | deleted: by-name is a keyed `findByTemplatePath`; by-organ resolves over the seven-name vocabulary. No cache, nothing to refresh | W3 |
| the grid and drainage caches | `GridCatalogue` and `WatercourseCatalogue` declare a `rows` feed over their folders; the layer invalidates them. A pack catalogue is reached through the kernel layer, never by name (P4) | W3 |
| the online-player maps on a logic singleton | K1, K2 | W7 |
| nothing listens for creation | the create-tail funnel (D3). `Events.StuffCreated` keeps its emit; it is no longer the mechanism | W1 |
| `HasLine`'s works reference (#191) | `getWorks()`'s remaining sync readers re-find through `currentWorks` (`lib/augmentation/HasLine.ts:277–290`); the cached field goes | W3 |

### `HasInteractive` vs `PlayerMixin` vs the person, member by member

| member (in `Avatar.ts` today) | goes to | note |
|---|---|---|
| `sendMessage`, `handleMessage` delivery, `handleEnvelope` | **`HasInteractive`** | `Login.ts:825–835` deleted. The record-layer producer and the feed computation inside `Avatar.handleMessage` stay with the played body as a `PlayerMixin` override that chains |
| `getRoutingRules` | **`HasInteractive`** | P2 flag H3 |
| `isConnected`, `isLinkdead`, `prompt`, the `canEvict` veto, portrait, `presenceStatus` | stay on `HasInteractive` | |
| `hasLiveSession` | default stays on `HasInteractive`; the `sessionActive` override moves to `PlayerMixin` | |
| `enter` and its steps (`resolveArrival`, `sayArrival`, `announceFirstArrival`, `assertStartingLocation`, `armSession`, `buildWelcomePayload`, `sendWelcome`, `openSessionSubscription`, `openArrangementGuarded`, `markSessionStarted`) | **`PlayerMixin`** | |
| `announceSessionPresence`, `onLinkdead`, `bookDropGrace`, `dropGrace`, `clearDropGrace`, `dropGraceMs`, `DROP_GRACE_MS` | **`PlayerMixin`** | `SandboxAvatar`'s two overrides keep working by `super` |
| `sessionActive`, `leaveIntent` / `setLeaveIntent`, `signOutHold`, `retireSignedOutBody`, `signOutRetirement`, `signOutRecheck` + its three methods, `claimForLogin`, `retireIfSessionless`, `SIGN_OUT_RECHECK_MS` | **`PlayerMixin`** | |
| `commandsInFlight` + the `executeCommand` override | **`PlayerMixin`** | |
| `lastSeen`, `getLastSeen`, `markSeen` | **`PlayerMixin`** | persisted field; stays public for the applier |
| `leftAtS` (+ accessor, `getLeftAtS`), `wakeFromAbsence`, `_nightLine`, the `isLinkdead` in-night override | **`PlayerMixin`** | the trigger only; the night is `Character.sleepThroughAbsence` |
| autosave: `periodicSaveHandle`, `startAutoSave`, `stopAutoSave`, the `world.autosave.interval` setting | **`PrimaryAvatar`** | H1 (owner) |
| `parked`, `isParked`, `setParked`, the `isConnected` and `canEvict` overrides | **`PrimaryAvatar`** | H2 (owner) |
| `onDestruct` | split: the session half (`stopAutoSave`, `clearSignOutRecheck`, detach interactives) to `PlayerMixin`; belief flush, guest map and `unregisterAvatar` stay on `Avatar`; **both chain `super`** | #265 |
| `onRestored`'s ambient refresh | `Character.onRestored` | every person |
| `reconcileSleep`'s freeze | `Character.reconcileSleep`, asking a `Character` hook `isHeldAbsent()` (default `false`: an NPC never); `PlayerMixin` answers `isLinkdead()` | P2 flag H4 |
| `settleToLeaving` | `Character` (it reconciles the body's own clocks) | called by `PlayerMixin` at the grace's end |
| `holdIfInWater` | `RespirationMixin` (it holds a body at the surface of the water it is in) | called by `PlayerMixin.onLinkdead` |
| `filterMessage` + `ignoresSpeakerOf` | `ContactsMixin` (the ignore list is its own) and `CommsMixin` (`holdIfUnreachable` is already there), each chaining | |
| `applyStartLocation` | `Character` | NPCs spawn too |
| the body verbs in `commandContributions` (`analyze`, `measure`, `readings`, `sample`, `fit`) | `Character.commandContributions` | **only if** the affordance merge leaves NPC affordances unchanged; otherwise they stay and it is recorded (surface decision 1) |
| the reference verbs, `hints.*`, `spoiler.appetite`, `teachOnce` | `AuthorMixin` / `WorkspaceMixin` / `FocusedMixin` by each one's header sentence | setting keys unchanged |
| composition, identity, the account, `onCreate` / `save`, `recordFirstArrival`, `mortalArc`, fork/merge slices, maps | stay on `Avatar` | |
| `setClientState`, `installDefaultLoadout`, `subscribableFields` | stay (the survey's "unclear" 130 lines) | sweep-5 |

Mobile: `autoLookOnArrival`, `autoIntroduceOnArrival` and the `movement.arrivalCommand` setting move to
`FocusedMixin` with their names and the setting key unchanged; the five callers narrow with `MixinApi.isFocused`.

### Retired

`callDestructHook`; `callTraverseHook`; `PlayerLogic.avatarsByPlayerId` / `avatarsByUserId`; `EmploymentLogic`'s
`businessCache*`, `businessBy*`, `employeeRosters`, `rostersFilled`, `fillRosters`;
`BusinessMixin.getOperatingRevision`; `PerceptionLogic`'s modality caches and `_resetModalityCacheForTest`;
`StandingApi.#staged` and the body of `StandingApi.rollOf` (it forwards); the seven classes' statics; seven
`RegistryWideReaders` pairs (attendant, banking, employment ×3, press, magic) with one added (`/platform/idea/api/kept`,
`rebuild`); `MIXIN_CLUSTERS_CEILING` (replaced by the per-class baseline); `MagicApi.decoyNameFor`,
`EmploymentApi.organizationLabel`, `CombatApi.moraleBand`, `MaterialApi.servingKgOf` / `servingsOf`,
`PartyApi.activePartyOf`; `Login`'s message handlers; the local sign-out helpers in the sleep and hiring drives.

### The command layer

None. No view, verb, option or line is added. `movement.arrivalCommand`, `world.autosave.interval`,
`connection.dropGraceMs`, `hints.*` and `spoiler.appetite` keep their keys and defaults.

### Names

`Kept*` collides with nothing in `api/` or `lib/` (the existing words are `fileKept` / `listKept` / `findKept` on
`DocumentApi`, which mean *a document a kind's keeper files*; the layer's doc states the difference in its first
paragraph). `PlayerMixin` sits beside `PlayerApi` / `PlayerLogic`, which already mean the played character.
`Mixins.Player` is free.

## A shared mechanism changed — consumer census

| mechanism | readers (grep, this cycle) | drive step |
|---|---|---|
| **who is online** | `connectedAvatars`: BroadcastController, FloorLogic, CompactLogic, CourtLogic ×4, TestHarnessLogic, PlayerLogic, ContractLogic, PresenceLogic, EmploymentLogic ×2, Bonded. `online`: BroadcastFeed, WhoController, LookController, StreamLogic ×4. `getAllAvatars`: ChannelCatalogue (forums'), SocialLogic:701, PresenceLogic ×2 (broadcast fans: stay, allowlisted LEGIT), MqlGroupProvider | 1–5, 11, 12, 13, 16–18, 25, 31, 39 |
| **identity → body** | 40 files call `findAvatarBy*` / `avatarsOfUser` (12 logics, TestHooks, CmsSession, three inbound handlers, six controllers) | 6, 12, 13, 17, 22, 35 |
| **occupied rooms** | residency keep-alive and reset skip, the fire tick, the hourly weather restamp, storm strikes, the stream crawl, ships aboard | 4, 31, 38, 40; fire and weather by unit test and soak |
| **session events** | PresenceLogic `:271–283`, SocialLogic `:883–895`, `api/standing.ts:380,393`, `backend/BroadcastFeed.ts:304,317`, `backend/TwitchRelayReader.ts:104`, `AttendantLogic:68`. Emitters move from `Avatar` to `PlayerMixin` with payloads unchanged | 1, 2, 3, 5 |
| **the destruct chain** | 25 `onDestruct` overrides, every `static cleanupOnDestruct`, shadows that define the pair (dispatched by the proxy, so a direct call still reaches them) | 5, 8, 9, 10, 28 |
| **the layer's funnels** | every create (5 paths), every unregister, every restore, every `setContainer`. A class that gains `PlayerMixin` changes no walk: it stays in the same `byMixin` buckets plus one | all; cost in *Risks* |
| **`HasInteractive`'s message half** | `Login` and the three avatars; `SensorMixin` above it | 6, 7 |
| **arrival presentation** | `Mobile.traverse`, `teleport`, `GotoController`, `Rope`, `Line`, `Avatar.enter` | 30, 38 |

## Convergence and divergence

- **C1.** The layer sits beside the registry's own indexes (the type axis), `WarmedIndex`, `DocumentCatalogue.forget`
  and about ten hand-wired keepers. It reuses the first three and absorbs the hand-wired ones on this ground.
- **C2 — survivors, each with its retirement.** Six other `WarmedIndex` statics on record classes
  (`SupplyAggregate`, the standings, `AppSettings`, `WorldClockState`): sweep-5 with #286. `AddressRegistry`,
  `ChattelRegistry`, `LocationGraphRegistry`, the MQL subscription index, `Warren` members: sound keepers, enrolled
  for audit only when sweep-5 touches them. `ChannelCatalogue`'s audience set: build/forums. The 63 WARM rows not
  listed above: sweep-5, each on the allowlist. `Events.StuffCreated`: left emitting; delete in sweep-5 if still
  unread. `Chattel.keepTitleThroughDestruct`: stays (D6); `containment.ts`'s own hook probe: counted by G7, sweep-5.
  **`MqlSubscriptionApi` is not touched** and is not a second layer: it re-resolves queries, it keeps no answer.
- **C2 — the family.** One declaration type, not a keeper class per subsystem. `KeptApi` is one Api for all of them.
- **C3.** `touch` and `forget` are generic words; they are the layer's only two world-facing verbs and their
  docstrings say *re-evaluate this member* and *this member unregistered*.
- **C4.** `KeptIndex` and `WarmedIndex` will look like siblings. Intended: one holds members under keys with a
  reverse map, the other one value per key with an atomic replace.
- **C5.** Row-side answers use a database index, not a keeper, wherever one index serves (I1–I7): the database
  already keeps it.
- **C6.** For the Api pass: `PlayerApi` now fronts three keepers; `StandingApi.rollOf`'s move leaves the Api thin.

## Plan-level decisions

- **D1 — The layer is an Api, a logic singleton and a registry Idea, with value classes in `lib/collections/`.**
  Weighed: opening `StuffApi`'s indexes to declared keepers (refused by the ruling at `api/stuff.ts:294`, and it
  would put feature rules in a bootstrap Api); state on each logic (lost at reload); state on each record class
  (what `@internal` statics grew from). The registry Idea is the doctrine's own answer (`WarmedIndex` header).
- **D2 — Call security.** A read presents its declaration; `KeptLogic` checks the caller against `decl.readers`
  and counts the read per reader. `lint:gates` resolves every `(template, method)` pair in a declaration, as it does
  for `RegistryWideReaders`. A `rebuild` is the only code that may walk a whole source, under one new
  `RegistryWideReaders` pair.
- **D3 — Hot reload.** All keeper storage is held by `KeptRegistry` under the declaration's name. A reloaded logic
  finds its keeper intact and presents its fresh declaration, which replaces the stale one (rule closures included).
  A reloaded `KeptRegistry` starts empty and each keeper rebuilds on its next read. Enrollment is lazy, on first read
  (P7): no boot entry.
- **D4 — Every change reaches it, synchronously.** The layer is called directly, never through `EventApi` (which
  delivers on a microtask and would leave a stale read in the same turn). Membership is evaluated at the create
  tail, not at `register` (fields are still defaults there), and again after a restore.
- **D5 — The setter rule is a gate, not a convention.** `lint:set-scans` reads every `derived` declaration's
  `reads`, finds the class that declares each named field, and fails unless every method in that class that assigns
  or mutates it also calls `KeptApi.touch(this)`. A setter that does not fire fails at commit.
- **D6 — Eviction is not death.** A `live` keeper holds loaded objects, and an unloaded one has left the loaded
  world, which is what such a keeper means. A `relation` keeper holds identities and ignores an unregister whose
  body is **dormant**: persistable with a record that stands. That predicate is hoisted from
  `Container.ts:917–918` onto `PersistableMixin` as one method both call. No destruct marker is added.
- **D7 — Rules read the member only.** `keysOf` is synchronous, reads own state (or another keeper), and is
  evaluated under `SecurityApi.projectAcross`, as the residency walk is, so a wire body in a circle still counts.
- **D8 — `PlayerMixin` lives at `lib/connection/Player.ts`** and composes outermost on `AvatarBase`
  (`PlayerMixin(WardrobeMixin(…))`): it overrides `isConnected`, `canEvict`, `hasLiveSession`, `executeCommand`,
  `handleMessage`, `onLinkdead` and `onDestruct`, and each chains. W6a is a pure move.
- **D9 — The slot stays an act.** K1 is written by `registerAvatar` / `unregisterAvatar` with today's first-wins
  and only-the-holder-leaves rules. It is not derived from lifecycle: death and reembody swap it deliberately.
- **D10 — Teardown.** `#destructCore` calls `object.canDestruct()` and `object.onDestruct()` directly (a `@hook`
  terminal `canDestruct` joins `Stuff`). `Avatar`, `Employed` and `Behaved` chain with `super.onDestruct()`.
  `lint:hook-chains` (G7) holds `onDestruct` at zero un-chained and pins the other witness hooks at census.
- **D11 — Presence order.** The split (W6) lands before the keepers (W7), so K2 and K3 are declared once, over
  `Mixins.Player`.
- **D12 — Mobile's hooks.** `canEnter` (answers ok), `onEntered`, `onExited` (no-ops) become `@hook` defaults on
  `ExitableMixin` beside `canExit`; `onTraversed` on `MobileMixin`. W6b first censuses every exit destination; if
  each composes `Exitable`, a destination that does not is a typed throw. If one does not, the build records it and
  keeps that destination's behavior (RQ3).
- **D13 — #303: wait for your own room.** Three cuts, measured by W0's probe before any is made: (a) a body with a
  stored placement does not stand up the seed's default `startLocation` (`Avatar.ts:776`); (b)
  `restorePlacement` (`PersistableLogic.ts:383–420`) waits for the establishment of the **room it lands in**, and
  the warren's other rooms or the ship's other decks finish afterwards; (c) `enter`'s awaits that do not gate the
  first frame run after the welcome. The room itself is still fully established before the arrival look (#305's
  dark room must not come back; step 40 holds it).
- **D14 — `@internal` homes.** Constants become `static readonly` data. Computations move to: `Freshness` →
  `MaterialLogic` behind `MaterialApi` (its callers span six subsystems and three packs; only a kernel Api reaches
  them all, and the load is a property of the material). `ThermalDose` → `CraftingLogic` behind `CraftingApi` (both
  callers are crafting; sweep-4 moves the doneness block as one piece). `CombatNarration` → `CombatLogic`.
  `ContractRecord`'s finders → `ContractLogic`. `AccountBalance`'s cache → K7. `ArchiveEvent` → `ArchiveLogic`.
  `HeadSeed` → `HerdRegistry` (the pack has no logic). Never an instance method to leave the count, never a new Api.
- **D15 — Guards land before the fixes they measure**, except the two whose scripts siblings edit (G3, G6: W11).
- **D16 — #319.** A ranked vote stamps the roll it closed on. A late read computes the roll as of `closesAtS` once,
  from the standing ledger's lines up to that instant (`{stock, holder}` index), and stamps it on the vote record in
  the record's write queue (one field, P24). Every later read uses the stamp.
- **D17 — `lint:set-scans`' seed and its exemptions (build W0).** No name-based exemption from the census's § Step 3
  draft (`warm*`, `boot*`, `onDestruct`, `*ForTest`, `clearAll`): the plan's G1 says a hit passes only inside a
  declaration's `rebuild` or with a line, and a method name is a reshape away. So boot warms, teardowns and test resets
  are `LEGIT` lines, and the census's FP rows that the classifier still flags are `FP` lines with the census's reason.
  Two structural exclusions stay: a same-named forwarder (`PlayerApi.connectedAvatars` → the logic's) is the
  accessor's own tier, and `findAllByTemplatePath` / `findByPathGlob` with a literal concrete path (no `*`) is a keyed
  trie read; `all*`/`list*` needs `all`/`list` then a capital, so `allows`/`alloc` are not M3. Verdict mapping: census
  HOT → `sweep-2` (33; `ChannelCatalogue.audienceFor` is build/forums', → `sweep-5`); WARM in this plan's K/Q tables →
  `sweep-2` (34); other WARM → `sweep-5`; census FINE (narrow, bounded) → `sweep-5` with reason *bounded*. `rebuild` is
  recognized as a function named `rebuild` in an object literal carrying `storage` and `feed` (W1's declaration shape).
  Measured baselines, not FP: M1 57 · M1b 6 · M2 71 · M2c 8 · M3 26 · M4 5 · D1 36 · D2 22 · D3 9 · D4 33 · D5 1.
- **D18 — G10's edges (build W0).** Gate files are `packages/server/scripts/check-*.ts` and `*-allowlist.txt` /
  `*-baseline.txt` there; a rise is a grown `*_CEILING` or `*_BASELINE` constant, an added list line (a ` | ` line keyed
  by its first four fields, so a re-worded reason or a changed verdict is not a rise), or a grown number on a counted
  line. A file or constant that did not exist in the parent is a new gate's census, not a rise (so this wave's own
  allowlist lands with its gate). The owner line is `Owner: "<quote>"`. `SAXONBERG_ALLOW` does **not** reach the check
  (it is the escape for bulk deletion), and `lint:ceiling-rises` replays every non-merge commit since the merge base.
- **D19 — the W0 probe re-ranks D13 (build W0).** Character select after a restart is already under the 5 s target in
  both places on this box (§ W0 probe). (a) The seed's default `startLocation` is **not** stood up for a body with a
  stored placement (no `applyStartLocation` ran in either login): cut (a) has nothing to cut. (b) The only large await
  is `restorePlacement` → `CirculationWarren.admitFor` standing the dorm's warren up (1.6 s cold, 0.24 s warm), inflated
  by the boot's own place restores still running on the same loop (a potter's shop took 4.9 s beside it). A ship's
  deck costs nothing at select because every ship with a record is stood up at boot. (c) `enter` totals 0.2–0.27 s,
  its largest step the arrival look (0.12–0.14 s); nothing to move after the welcome. #68 ("Connecting…" > 20 s) is not
  this cause on this build: open → in world was 0.7–2.7 s. W8 measures again on a cold box before cutting, and its
  candidate is (b) alone.

- **D20 — the funnels' fast path is a mark on the CLASS (build W1).** Risk 1 measured real: the report through the
  three tiers is a gated static plus two proxied dispatches, and with nothing declared it cost **+10.7 µs per
  `ContainmentApi.move` (+12 %), +30.7 µs per sync create-and-destroy (+37 %), +22.9 µs per async one (+13.5 %)**
  (interleaved in one process, *Drive record § W1 cost*). Whether a class's members feed anything is a pure function
  of the class and of which declarations are enrolled, so `KeptRegistry` memoizes it ON the class (`KeptMark`, a
  symbol-keyed own property, as `MixinApi` memoizes composition) and the hot call sites read it before any gate:
  one property read for a class nothing draws from. Validity is by epoch, never by search — the registry flips its
  draw epoch when a derived declaration enrolls and both when it is destructed; a stale or absent mark sends the
  report the full way, where a fresh one is written. Weighed: a cheaper policy chain alone (a static call is still
  ~3 µs, +4 % on a move and +14 % on create); the answer cached on the logic or the Api (G8); the Api reading the
  registry directly (the tier order).
- **D21 — `audit(decl)` per keeper; reads tallied per keeper (build W1).** An `audit()` of every keeper would be the
  registry enumerating itself (an M2 line in `lint:set-scans`, a rise); the soak names the shipped declarations
  (W12). `extra` is a count, not a list, for the same reason. The read tally is `calls` + `maxReturned` per keeper,
  not per reader: attributing a reader materializes the call stack on every read, and `maxReturned` is the column
  step 11's "no per-row scan" needs.
- **D22 — names and one added static (build W1).** `KeptLogic`'s report is `report`, not `touch`:
  `Stuff.touch()` is residency's recency mark, which every proxied dispatch calls on its target, so a logic
  method named `touch` was called with no member on every call into the logic. `KeptApi.ready(decl)` is added
  (not in the table above): a `rows` keeper over documents rebuilds asynchronously, and P3 (a cold read never
  answers empty) needs a way to settle it before a synchronous read; such a read throws until then. Not
  perceivable. The template write funnel is `DomainHook` (its header: *the real template write chokepoint* —
  the pack installer bypasses `TemplateLogic`), beside `WikiApi.forgetComposers()`.
- **D23 — `lint:object-verbs` gains per-method exemptions now (build W1).** `KeptApi.touch` and `KeptApi.forget`
  are subject-first by nature (mandate b, framework lifecycle); the gate went red the moment `KeptApi` existed, so
  W11's per-method mechanism (`EXEMPT_METHODS`, `Api.method` → its mandate) lands here with these two lines only.
  `forget` is not named in the plan; it is the same shape as `touch`. The whole-Api list is untouched.
- **D24 — G8's census (build W1).** `lint:logic-state` measured **277 sites on 77 files** (75 instance fields on
  logic singletons, 68 mutable statics, 61 module `let`s, 72 module `const`s the file writes into). The plan's
  ≈201 + 107 was a grep of initialized fields; G8 counts a collection or literal only when its file writes into it
  (a vocabulary nobody writes is data), every instance of a class (`new SerialQueue()` is state), and module
  bindings in `api/*.ts` as well as statics (so moving a static to module scope is not a way past).
  `KeptApi`/`KeptLogic` hold none; one of `api/stuff.ts`'s eight is the kept funnel's wiring slot (D26).
- **D25 — the D5 clause is its own check, with no allowlist (build W1).** `touchMisses` in `check-set-scans`
  reads every `derived` declaration's `reads` (literals `'Class.field'`; a non-literal or a class that declares no
  such field fails), finds the class by name (a mixin's class expression counts), and fails every method, accessor
  or arrow property that assigns, increments, deletes from or calls a mutator on `this.<field>` without
  `KeptApi.touch(this…)`. Constructors and field initializers are exempt (the create funnel reports the newborn).
  `KeptLogic.rebuild` does the rebuild's work (works the entries into fresh storage) rather than forwarding
  `decl.rebuild()`, which `lint:thin-forwarder` refused. The `RegistryWideReaders` pair
  `('/platform/idea/api/kept', 'rebuild')` does **not** land in W1: no shipped rebuild walks the registry yet, and
  `registry-wide-readers.test.ts` holds the list at its high-water mark (13). It lands with the first declaration
  whose rebuild needs it — W3's K5, which retires the attendant pair in the same commit (net zero). The W1
  fixtures rebuild from their own populations.
- **D26 — `StuffApi` reaches `KeptApi` through a wiring seam, not an import (build W1).** A static
  `api/stuff` → `api/kept` edge reaches `KeptLogic` → `ApiLogic` → `Idea`, and `api/stuff` loads inside
  `lib/stuff/Stuff`'s own definition: four `mml.*` suites failed at import with *Class extends value undefined*. The
  fix is the registry-class-handoff precedent (`Stuff._registerRecognitionFace`): `BootstrapManager.
  installFrameworkWiring()` (which the vitest setup runs before every suite) calls
  `StuffApi._registerKeptFunnel(KeptApi)`, first wins; unset means nothing can be kept yet. It is one static field on
  `StuffApi`, counted in G8's census. Weighed: `createRequire` at first use (would load a second, unstamped copy
  of the class graph under tsx), and an Api-roster lookup by module id (a scan on every unmarked report). The
  restore funnel reports the host AS ITSELF (`ExecutionContextApi.run(host, host, …)`): a nested restore runs
  under its enclosing record's principal, so a module gate on `PersistableLogic` was the wrong question.

- **D27 — K14 is one written index over EXTENTS, plus the institutions that hold title (build W2).** The plan named
  `parcel.byHolder` and `parcel.byOwnerKey` and the reverse maps; they are one `index` keeper, `parcel.extents`
  (member = an extent; keys `''`, `owner:<key>`, `holder:<lessee>`, `reach:`, `feeder:`, `water:`), because every
  title act rewrites all of an extent's keys at once and the index's reverse map drops it from every bucket in one
  call — two keepers would be two rebuilds and two writes per act. Members are extents, not `ParcelRecord`s: the
  coverage trie keeps the live handle and the read resolves it there, so an in-memory grant change reads consistently.
  The keeper is written after each act's `save` (`transfer` wrote its owner index BEFORE the save; moved). The four
  hand maps, `deindexExtent`'s four walks and the `findAll` walks in `heldUnitOf`/`heldUnitsOf` are gone; the three
  cold-box fallback scans in `ParcelLogic.parcelsOn*` (#383-15) degrade to `[]` like `ownerOf`'s (the registry stands
  at install; `parcelsOnFeeder`/`parcelsOnWaterSource` have no production caller). `citeReach` on an
  already-covered row never re-keyed its reach (a latent gap the old comment named); it does now.
- **D28 — `extentsHeldBy` split: a person's titles by KEY, an institution's by ASKING (build W2).** Every caller but
  one asked for one owner (a player's estate, the title book, the moderation reach of one organization, the test
  purge): they read `ParcelApi.extentsOwnedBy(owner)`, one bucket (`Public` — the title register is public record).
  `AccessApi.heldExtents` reads the subject's two `player` keys (identity and self-home, `subjectOwnsAsPlayer`'s two
  stored forms) and calls `ParcelApi.institutionExtentsHeldBy(admits)` (gated to `AccessRegistry`), which asks each
  INSTITUTION holding title — group, office, organization — once, from a second written keeper,
  `parcel.institutions` (an owner whose last extent went is dropped when next read). ⚠ **Residual, named, not
  hidden:** the institution half still costs one `admits` per titled institution, not per answer. An institution's
  membership is not a key the subject carries — organization staff and an appointing authority (`entity`, `office`
  with its vacancy rule, `committee`, `owners` cap table, `account`, caretaker) resolve at the act — so a keyed answer
  needs an authority → organization index over organizations that are not loaded. The population that grows with
  players (player-held titles) is off the walk; institutions grow with law, charters and companies. `lint:set-scans`
  does not see this loop (it iterates a keeper), so it is recorded here for sweep-5, not as an allowlist line (adding
  one is a rise). `lint:api-gates`' ceiling fell 1530 → 1529 (the two new statics are gated; the old one was not).
- **D29 — Q1 is a neighborhood, not a range alone (build W2).** `checkGraph(scope)` (every content-row save, via
  `DomainHook.keepGraph`) reads the row's own nodes (`identity` or `template` equal to the path) and the nodes their
  edges name (`identity $in`) — exactly what every scoped rule consults; reachability, the one whole-graph rule, runs
  only unscoped. `nodesUnderExtent` is an `identity` range (`$gte extent/`, `$lt extent0`). `allNodes` keeps its
  callers that ARE whole-graph answers (the rebuild's generation sweep, the per-generation `graphView`, the unscoped
  check, the publish audit) and its allowlist verdict became `LEGIT` (a verdict change, not a rise, D18).
- **D30 — I2 is unique and partial (build W2).** `chattel {chattelId}` is `unique` with
  `partialFilterExpression: { chattelId: { $gt: '' } }`, so an unstamped row is never a duplicate. ⚠ The first cut
  was `$type: string`, and `explain` showed a COLLSCAN: the planner cannot see that an equality on a string implies
  its type, so that partial is never chosen for `{ chattelId: x }`. `$gt: ''` is implied by any non-empty equality. The schema
  doc's old caution (*a unique index that fails takes the boot down*) is no longer true — `createIndexes` builds each
  index in isolation — and was replaced. I3 also narrows `everCast` to `{ voter, vote: $in }`.

- **D31 — a new `KeptRegistry` retires the marks of the one before it (build W3).** K5's unit test failed only in
  the full file: `StuffApi.clearAll` drops the registry without `onDestruct`, so its epochs never went stale and a
  class it had marked quiet (`feeds = false`) skipped every later report — every later registry's derived keeper
  went unfed by that class. The registry's constructor stales the epochs of the one standing before it (a private
  static holding only the epoch pair, never the registry; `redraw` keeps it on the current draw epoch). Production
  replaces the registry only by destruct, so this is test-world hygiene that also closes a real seam.
- **D32 — the `rows` feed gains `within` (build W3).** The grid's rows are found by branch under any root
  (`findByPathInfix('/idea/grid/')`), which a prefix cannot name; `'/'` would recompile the grid on every row save.
  `within: ['/idea/grid']` is looked up by each run of the written path's segments (keyed, O(segments²), a handful).
  Not new substrate: the same index the `under` lookup uses, one more key shape. The decoy kinds use `under: ['/']`
  (an identifiable kind may sit under any root; writes are rare and the rebuild is one `findWhereDataHas`).
- **D33 — the grid and drainage keepers hold the ROWS, not the compiled form (build W3).** The compiled grid carries
  live runtime state (source handles, readings refreshed on the hour tick, mutated in place), which is no keeper's
  business. So `ROWS` is a `values` keeper whose value is the rows as read; `index()` awaits it and recompiles when
  the value is a new one (identity), while the sync reads keep serving the old compile until the new lands — no dark
  window, unlike `invalidateCache`. A row change is therefore heard at the next ASYNC read (the hour tick's dispatch
  at the latest, any `trace`/`look`/cut sooner). `invalidateCache` (HMR, staging) now recompiles the same kept rows;
  the water test that changed rows behind the funnel's back and called it was rewritten to the funnel.
- **D34 — the shadow event also carries an imposed disguise (build W3).** No production `Shadow` subclass exists, so
  firing from `ShadowApi` alone changes nothing a player sees; requirements step 32 is a disguise, which is
  `DisguisableMixin`, not a shadow. `setDisguise` fires `ShadowChangedEvent` (cause `mutate`, shadow `'disguise'`)
  keyed to the body, only when the disguise really changes (a held veil re-imposes it every reconcile). ⚠ A WORN
  hood changes the disguise through the slot substrate, which fires only the `occupants` field change — a card
  whose field filter lacks `occupants` may not re-read the name. W12's step 32 should stage the imposed (veil) path
  and check the worn one; if it is stale, that is a follow-up, recorded here, not hidden.
- **D35 — the decoy is seeded, so it changed (build W3).** Q10 picks `kinds[FNV(signature) % n]` over the
  identifiable-kind rows sorted by path (abstract rows excluded, the item's own kind stepped past). The shipped
  rule named the FIRST loaded identifiable instance's name; which decoy a given item names therefore differs from
  master — step 27 asks for exactly this (a decoy kind, the same one twice). `MagicApi.decoyNameFor` is deleted.
- **D36 — #156 makes strays evictable (build W3).** `Bonded.canEvict` answered a boolean; the sweep reads `.ok`, so
  `undefined` vetoed EVERY bonded animal, kept or stray, and the layers beneath were never asked. It answers the
  contract and chains `super`; a stray idle past the threshold is now reclaimed, as its own docstring always said.
- **D37 — `HeadSeed` → `HerdRegistry`: five public methods, two private (build W3).** `headSample`, `headFrame`,
  `fleshRatePerMin(herdFed, frame)` (the tail folded in, so the body and the tally call one rule),
  `conditionAfter`, `replayCondition`; `tailFactor` and `satiationFor` are private. The hash is the kernel's
  `Seeded.ofString` (identical FNV-1a; the pack's copy is gone). `Livestock.partitionFlesh` finds the register by
  path, keyed, and falls back to the body's own rule if it is not resident. `lint:lib-statics`' `@internal` tally
  210 → 203; the ceiling is untouched (the class was tagged).
- **D38 — ceiling falls (build W3), their own commit:** `lint:api-gates` 1529 → 1528 (`MagicApi.decoyNameFor` was
  ungated), `logic-state` `PerceptionLogic` 3 → 1 (the two modality maps), `RegistryWideReaders` high water
  13 → 12.
- **D39 — `ArchiveEvent.newest` stays, one static of five (build W4).** *(Closed: moved in W6a under G10′ — D57.)* `of` became the constructor (a Document's
  `new this()` passes nothing, so the fields are optional); `newestOf`, `newestReSplitOf` and `newestLandedCopy` are
  module functions in `ArchiveLogic`. `newest(limit)` is `find({}, {sort: {at: -1}, limit})` over the `{at: -1}`
  index — a `lint:set-scans` D1 site allowlisted `FP`. Moving it re-keys that line (file and function are the key),
  and `lint:ceiling-rises` counts a re-keyed line as an added one, which needs the owner's words. Reshaping the filter
  to slip D1 (`{kind: {$in: every kind}}`) would be the dodge. **For the owner:** approve the re-key (one line out,
  one in, same verdict) and the static moves in a gate-files-only commit.
- **D40 — `CombatNarration` is NOT moved in W4 (build W4).** Its twelve statics are called from `CombatLogic`'s
  module functions while a beat runs under the combatant's frame (scheduler engagements, the coup's scheduled
  closure), so a gated method on the logic has no caller its gate could honestly name, and a
  `FromModule('/platform/idea/api/CombatLogic')` self-gate would throw in combat paths no unit test drives. As module
  functions (the logic file's own shape, and `MaterialLogic`'s *off-class so no intra-singleton self-call trips the
  gate*) they lose the seam `CombatNarration.test.ts` (18 direct calls) and `CombatLogic.hooks.test.ts` (four
  spies) stand on. Both tests would be rewritten to observe `MessageApi.scene` / `ProseApi.format` through a driven
  beat. Weighed and left: `CombatSession` as the narrator (the fight is the thing told; a large move, not W4's).
  Carried to W9 beside `ThermalDose`, which moves the same way into `CraftingLogic`.
- **D41 — the spoilage model's names on `MaterialApi` (build W4).** On a facade with forty statics across
  subsystems, `MaterialApi.advance` and `bandFor` say nothing, so the moved statics carry their subject:
  `spoilageGrowthRate`, `advanceSpoilage`, `spoilageInoculum`, `freshnessBandFor`, `spoilageDoseFor`,
  `withSpoilageDose`, `blendSpoilageLoads`; `killTemperatureK`, `killOver`, `isPerishable`, `hostTemperatureK`
  (now `Stuff | null`: no host reads the ambient) keep theirs. Each is `@CallSecurity(SecurityPolicies.Public)` (a
  pure reading of the material and the numbers handed in). The model is module functions in `MaterialLogic` with thin
  gated methods; `materialShadow` is gone (it returned `{}`). `waterActivityOf` became the material's own read
  (`material.waterActivityOf(water)`, `Material.getWaterActivity()` answering `0` and `PerishabilityMixin` its row),
  as the serving did (D42). No caller passed the kill tuning, band edges or dose dials, so the Api takes none.
- **D44 — `Freshness.nowSeconds` stays, and `Contaminable` imports nothing new (build W4).** Measured: any new eager
  import in `lib/material/Contaminable.ts` (`api/material` or `api/worldclock`, in any order, with or without its
  old `./Freshness` edge) breaks module load for every test that boots through `test-bootstrap` (*ContainerMixin is
  not a function* at `Holder.ts`; 40 `lib/material` suites and the combat brain), while the shipped `./Freshness`
  edge is a no-op back-edge into a module already loading. So `Contaminable` reaches water activity through the
  material (D41) and the clock through `Freshness.nowSeconds()`, the one static left on `Freshness` (`@internal`,
  saying why). Its home is `WorldClockApi` (a `nowOrNull` beside `getNow`, read by ten such guards across `lib/`);
  that move needs the load-order cycle through `Contaminable` untangled first — sweep-5, with the cycle named.
- **D42 — the serving is the material's (build W4).** `Material.getServingKg()` answers `0` (nothing authored) and
  `EdibilityMixin` overrides it with its row's field, so `material.servingKgOf()` / `servingsOf(kg)` need no branch on
  whether the material is food. `MaterialApi.servingKgOf` / `servingsOf` and `CombatApi.moraleBand` are deleted
  (`combatant.moraleBand()` already existed and forwarded to the same logic method).
- **D43 — the three census gates as measured (build W4).** **G4 `lint:host-branches`** follows the plan's rule over
  the kernel's and every pack's `lib/`, plus the brief's `kind` example as a third shape (a `===` / `!==` between a
  string literal and a `.kind` / `getKind()` read rooted at `this`): **882 sites on 156 files**, the large majority
  `MixinApi.is<X>(this)` capability narrowing (a mixin reaching a peer mixin it needs) — counted, because the host
  composing the peer is the host's decision too; 7 are `Burner`'s `kind === 'worked'`, 30-odd are `instanceof` a
  `platform/` class. A branch on ANOTHER object is P11's and is not counted. **G5 `lint:kernel-content`** counts a
  material tag only in a TAG READ (an argument of a call named for tags, an array handed to one, `.includes` /
  `.has` on something named for tags): the first cut counted every literal equal to any of 476 tags and found 582,
  dominated by `'water'` the channel and `'active'` the state — a ratchet that refuses an unrelated `'light'` is
  noise. **80 sites on 33 files** (51 tags, 29 content paths, no trade name). **G9 `lint:payload-folds`** counts a
  field as folded when the pour (`blendPayloads`, `transfer`) names it OR names a class its declaring module exports
  (`new Moisture(to).stampState(…)` folds `water`): **24 of 38 fields** unfolded; prints, exits 0.
- **D45 — the delivery trio waits for the owner; the routing rules landed (build W5).** *(Closed: the owner's G10′ made the re-key a move; the trio moved in W6a — D56.)* `HasInteractive` gained
  `getRoutingRules()` answering empty (H3: `Login` keeps none; `Avatar` still reads `console.routing`).
  `sendMessage` / `handleMessage` / `handleEnvelope` did NOT move: each is a `for … of this.interactives`, which
  `lint:set-scans` flags M2c and the allowlist already holds as `FP` (*a holder's own sockets*) on
  `Avatar.sendMessage`, `Login.handleMessage`, `Login.handleEnvelope`. Moving them re-keys those three lines to
  `HasInteractiveMixin.*`, and `lint:ceiling-rises` counts a re-keyed line as an added one (D18, the D39 precedent).
  Reshaping the loop to slip the classifier would be the dodge. **For the owner:** approve the three-line re-key (same
  rule, same verdict, three out and three in); W6a then moves the trio in a gate-files commit quoting it. ⚠ **W6a
  must also reorder `Login`**: it composes `SensorMixin` OUTSIDE `HasInteractiveMixin`, so Sensor's no-op
  `handleMessage` would shadow the default the moment Login's override goes; compose Sensor inside (as `Actor` does
  for the avatar family). And a default that stamps `meta.feeds` gives Login's frames the catch-all feed, which they
  lack today: check the front door's client reads it the same before deleting Login's handlers.
- **D46 — the arrival look moved to `FocusedMixin` outright; its callers narrow now (build W5).** Keeping a no-op
  `autoLookOnArrival` on `MobileMixin` "until W6b" put one name on two mixins of every avatar, and
  `lint:mixin-shadows` went 51 / 50. So `MobileMixin`'s member and its interface line are deleted in W5 and the eight
  callers ask `MixinApi.isFocused` first (`Mobile.teleport`, `crossExit` ×2, `Line`, `Rope`, `GotoController`, the
  water pack's `ReachWarren`, the transport pack's `Boat` ×2; `Avatar.enter` is focused by construction) — W6b's
  narrowing, pulled forward. `FocusedMixin` composes over an ABSTRACT giver base (`GiverBase`, the `HasLineMixin`
  precedent), so the look calls `forceCommand` without asking whether its host gives commands (no G4 site);
  `lint:host-branches` `Mobile.ts` 8 → 7 (the two narrowings in the old look went; `teleport`'s `isFocused` is a real
  branch and is counted). Two concealment tests composed Focused UNDER `CommandGiverMixin` (never production's
  order) and were turned round. The `movement.arrivalCommand` setting is still declared in `MobileMixin`'s schema
  (W6b moves it with the schema).
- **D47 — `autoIntroduceOnArrival` stays on `MobileMixin` (build W5).** Its second half is the ROOM answering an
  arrival: an occupant who opted in (`social.autoIntroduce`) introduces themselves to whatever walks in, an NPC
  included. Moving it to `FocusedMixin` drops that for every NPC arrival, which a player would see. Requirements
  decision 1 (behavior preserved) chose; W6b must not narrow its callers.
- **D48 — `callTraverseHook` is deleted in W5, not W6b (build W5).** With D12's defaults on `ExitableMixin`
  (`canEnter` ok, `onEntered` / `onExited` nothing) and `MobileMixin.onTraversed` (nothing), the crossing asks them
  directly inside its `isExitable` branches; a destination that does not compose `Exitable` still skips them, exactly
  as today. The typed throw for such a destination waits for W6b's destination census, D12's own order.
- **D49 — G7 `lint:hook-chains` as measured (build W5).** A witness is READ from its declaration: `@hook`, a doc
  telling overrides to chain `super.<its own name>(`, and a `void` / `Promise<void>` return — so a veto
  (`canEvict`'s 88 unconditional answers, `canDestruct`, `canEnter`) is not one; a root-class declaration and an
  inert canonical default are terminals; a `Base.prototype` probe is not a chain. A hook caller binds
  `x = obj[param]`, probes `typeof x === 'function'` and calls `x` (a reflective `get${Cap}` read is not counted).
  **Baseline: 25 witnesses, 72 sites** — `onCreate` 38, `onEntered` 6, `onRestored` 5, `onExited` 4,
  `rebaseClocks` 4, `onDestruct` 3 (`Avatar`, `Employed`, `Behaved`: W6b takes it to 0), `announceSessionPresence`
  2, `comeIntoView` 2, `onLinkdead` 2, `onTraversed` 2, `onDefeated` 1, `onDefeatedFoe` 1; callers
  `ContainmentLogic` 1, `TestHarnessLogic` 1 (`stage`, the test world's by-name mutator). `callDestructHook` is gone:
  `Stuff` gained a `@hook` terminal `canDestruct()` (ok) and `#destructCore` calls both hooks directly, through the
  proxy so a shadow still answers first (D10).

- **D50 — parking stays on `Avatar` (build W6a; owner 2026-12-25, H2′).** A shade can cross into a circle — the crossing door
  refuses only a non-avatar and a guest (`SandboxCrossingExit.canTraverse`) — and `SandboxLogic.exit` unparks
  whatever body holds the slot, which is a shade when the field body died during the visit (sandbox.md, *the player
  exits as a shade*). Parking only `PrimaryAvatar` would leave a crossing shade unparked — its sockets leave, so its
  `onLinkdead` emits `PlayerDisconnected` and the drop grace retires it — and `setParked(false)` would throw on a
  returning shade. Both are behavior a player sees. **The owner kept parking on the family** (2026-12-25, *"yes to
  all four recommendations"*) rather than refuse a shade at the circle door. So `parked`, `isParked`, `setParked` and the
  `isConnected` / `canEvict` overrides stay on `Avatar` as shipped, and `PlayerMixin` asks `isParked()` (abstract).
- **D51 — `world.autosave.interval` stays declared on `Avatar` (build W6a; owner 2026-12-25, H1′).** H1's members moved
  (`startAutoSave`, `stopAutoSave`, the handle; the shade's and the circle body's no-ops deleted), but `settings list`
  groups by the DECLARING class, so moving the key re-heads its line (`Avatar:` → `PrimaryAvatar:`) and drops it from a
  shade's and a circle body's list. Not in the requirements' surface; the owner kept the declaration where it is
  (2026-12-25, same words).
- **D52 — the autosave's seam is `armSession` (build W6a).** `PrimaryAvatar.armSession` arms the timer and chains
  `super` (the shipped order: the timer first); `PrimaryAvatar.onDestruct` stops it and chains. Not a `@hook`: G7 reads
  a `@hook` that tells overrides to chain as a witness, and the mixin's own declaration is not inert. `ConditionLogic`'s
  structural `PlayerBody.stopAutoSave()` is now answered by the body of record alone; the field death path reaches no
  other (a circle body returns before it; a shade never dies again — `isLivingBody`, combat's living-victim check).
  `playerBodyOf` is a structural probe, named for sweep-5.
- **D53 — the `onDestruct` split waits for W6b (build W6a).** `PlayerMixin.onDestruct` would never run while
  `Avatar.onDestruct` does not chain, and chaining is W6b's (#265). `Avatar.onDestruct` still runs the session half
  (`clearSignOutRecheck`, protected on the mixin; the detach); W6b moves it when it adds `super.onDestruct()`.
- **D54 — `PlayerMixin`'s host is typed, and what only the family supplies is abstract (build W6a).** The base is one
  abstract construct over `ShelledCharacter & SaxonbergClient & Pick<Named, …> & Contacts & Citizen & Comms &
  SubjectSubscriber & Persistable` (the `FocusedMixin` precedent). Abstract: `getIsGuest`, `save`,
  `recordFirstArrival`, `settleToLeaving`, `holdIfInWater`, `isParked` — W6b's moves (settle → `Character`, hold →
  `Respiration`) delete two. `_leftAtS` is `protected` (settle reads it until W6b). The moved code's five host
  narrowings on `this` (`isSaxonbergClient`, `isRespiration`, `isExerting`, `isEmployed` ×2) were always true on every
  body of the family (`Creature`, `Character`, the avatar base compose them) and are gone with the type, not to slip
  G4 (`Avatar` was a class, never counted). `hasLiveSession` is `super.hasLiveSession() || sessionActive` (the same
  answer, and an override `lint:mixin-shadows` sees as a chain). `ArrivalWatching` moved to `Player.ts`.
- **D55 — `PlayerMixin` sits INSIDE `WardrobeMixin` (build W6a).** D8 said outermost; `lint:mixin-order`'s canonical
  order puts Wardrobe outside Player (the two share no member), and the pair with `HasInteractiveMixin`
  (`isLinkdead`, `hasLiveSession`) is declared on the factory (`// mixin-order: outside HasInteractiveMixin`).
- **D56 — the delivery trio on `HasInteractive`; Sensor's two delivery methods are `@hook`s (build W6a, D45 closed).**
  `sendMessage`, `handleMessage`, `handleEnvelope` are `HasInteractive`'s: each sends to the holder's own connections
  as it is — no feed stamped, so a `Login`'s frames carry none, as before. `Login`'s two handlers and `Avatar.sendMessage`
  are deleted; `Avatar.handleMessage` / `handleEnvelope` stay overrides (record, feeds, the parked redirect through
  `forwardingTargets`, which stays in `Avatar.ts` with parking, D50 — not `PrimaryAvatar`). ⚠ D45 had the order
  backwards: `lint:mixin-order`'s canonical order put Sensor OUTSIDE HasInteractive, so Sensor's no-op would have won on
  `Login`; the pair's direction is now declared on the factory (`// mixin-order: outside SensorMixin`) and `Login`
  composes Sensor inside, as `Actor` does. `HasInteractive`'s two delivery methods REPLACE Sensor's no-ops, which
  `lint:mixin-shadows` counted as two new shadows (50 → 52). Sensor's own header already calls `handleMessage` *the
  subclass-override extension point* its `onMessage` template method calls — a framework hook — so both declarations
  carry `@hook` (the gate's own exemption for a framework hook), and the count stays 50. ⚠ **For review:** if the owner
  reads that as an exemption reshape, the alternative is a ceiling rise of 2 quoting him. The three `set-scans` lines
  re-keyed to `HasInteractiveMixin.*` (M2c `FP`, a move under G10′).
- **D57 — G10′'s counting keeps D18 (build W6a).** A ` | ` line is a SITE (its first four fields) with a verdict. A site
  present before and after is never a rise (a changed verdict, D18 — the first cut of G10′ counted W2's two
  `sweep-2 → LEGIT` re-verdicts in `c484ca5ffa` as rises and the replay refused it). The sites added and deleted are
  balanced per (rule, verdict): a re-keyed read is a move; a surplus is a rise. D39's `ArchiveEvent.newest` moved the
  same way: its read is inline in `ArchiveLogic.log` (its one caller), the D1 `FP` line re-keyed; `ArchiveEvent` keeps
  no static of its five.
- **D58 — one leaving is one settle (build W6b).** Chaining `onDestruct` alone would have PAID TWICE: a player
  destroyed with the line still up asks `leaveShifts` in the detach (`onLinkdead`) and again in `EmployedMixin.onDestruct`
  in the same tick, and `EmploymentLogic.leaveShifts` skips its claim on a destroyed hand, so both settle. The host
  holds the settle under way (`Employed.leaving`, runtime) and a second ask joins it. Weighed: skipping the teardown's
  settle on a player (a branch on the host), and claiming before the house is loaded (a shift ended with no house to
  end it). Unit-tested both ways (`apply-clock`, `Avatar.teardown`).
- **D59 — a death ends the shift before the save (build W6b).** `divideBody` saved the body still on shift and only its
  destruct settled the wage. With the teardown now running on players, a dead relog — which stands the record up and
  destructs it for a shade — would have paid the whole time dead, once per login. The shift is now settled before the
  save, as a sign-out's is. ⚠ This also closes a SHIPPED double pay on the same record: re-embodied, the body came
  back on shift from before the death and its next `clock off` paid the absence. Returning from death, the hand is
  off shift, as after a sign-out (#265's listed effect, step 10's rule).
- **D60 — every crossing's far side composes `Exitable`, so D12's throw landed (build W6b).** Census: 650 authored
  `destination:` references over 30 row classes, all `Location` descendants (or a water zone's patch row); a warren's,
  berth's and ashore way's far side is a place; a vessel's *out* leads to what it stands in, and `ContainmentLogic`
  admits an exitable only into an exitable. The one place that is not (`Void`) has no way to it. `crossExit` throws a
  `ContentError` on the place the way leaves; both `isExitable(destination)` guards are gone.
- **D61 — the shell's settings and verbs stay declared where they are (build W6b).** `settings list` groups by the
  declaring class (D51's lesson), so moving `movement.arrivalCommand`, `hints.kept`, `hints.tpa.first-jump` or
  `spoiler.appetite` re-heads a line a player reads. The verb contributions have the same shape: `affordances` and
  `which me` list a body's verbs in the order its classes contribute them, `Avatar`'s first, so moving the reference
  verbs to a shell mixin re-orders both lists. Behavior preserved chose; the `Avatar` declarations carry the reason.
  Only `teachOnce` moved, to `EnvironmentMixin` (its one state is a setting that mixin stores); its two callers are
  unchanged.
- **D62 — the body verbs stay on `Avatar` (build W6b).** The table's condition fails: `commandContributions` is read off
  every class in the chain, so on `Character` the five would join every NPC's own affordances.
- **D63 — `applyStartLocation` stays on `Avatar` (build W6b).** The table's reason (*NPCs spawn too*) does not hold in the
  shipped design: no NPC row states `startLocation`, an NPC is placed by its place's `cast:`, and the instruction field
  must sit beside its applier. Moved, it would hand every NPC row a second way to be placed, with no user.
- **D64 — `filterMessage` splits by layer, and both layers say they need a listener (build W6b).** `ContactsMixin` drops
  the ignored speaker, `CommsMixin` holds what cannot be taken, `SensorMixin` gates — ignore outermost, as shipped; the
  order is declared (`// mixin-order: outside …`). `super.filterMessage` needs a base that has one, so both factories
  are bounded by `Sensing` (`Sensor.ts`); six test files whose hosts composed Contacts over no sensor compose one.
- **D65 — `isHeldAbsent` answers through the chain; `settleToLeaving(leftAtS)` takes the moment (build W6b).** `Character`
  holds the freeze and the settle, `PlayerMixin` the answer and the stamp, so `_leftAtS` is private again and
  `PlayerMixin`'s abstract members are four. `Character.onRestored` refreshes the ambient for every person, NPCs too
  (the table's row). `holdIfInWater` is `RespirationMixin`'s; its body's place is read by one helper instead of four
  copies (`lint:host-branches` 37 → 34). ⚠ The override first read as a second idea on `PlayerMixin`
  (`lint:mixin-clusters` 44 / 43, found by `test:near`): the drop's window asked the socket (`isConnected()`) where its
  own rule says *the body is still linkdead*. It asks `isLinkdead()` now, the same answer, and the count is 43.
- **D66 — the wire-field snapshot was stale since W3 and W6a (build W6b).** `wiki-spoiler-fields` still named
  `Avatar.lastSeen` / `leftAtS` (now `PlayerMixin`'s) and `HasLineMixin._works` (gone in W3); no reveal level changed.
- **D67 — #158 is the restore's frame, and it is fixed at the caller (build W6c).** Reproduced by unit test, not by the
  drive: a restore runs as the record's owning principal, so a body whose record is owned by a player ALREADY in the
  world (a draft animal on ground they hold) was refused its own replay — the issue's error to the letter, and right
  after a restart, when nobody is there to act for. `PersistableLogic` replays the record AS the body (`admitReplayed`);
  `admitWhile` is `SelfOnly` (the `FromModule` half never matched: the caller is the principal, not the logic). The
  path the issue took — a person's own titled goods, restored under a second frame — was cut by persistence-model W6
  the day before it was filed, so a player's own re-login no longer reproduces it; step 6 holds that.
- **D68 — a restore reads behind the record's own writes (build W6c).** Found on #158's ground: `retire` destructs, THEN
  writes, and a sign-in in that gap read the record a save earlier — what the player had gained since was silently
  gone. The read joins the record's queue. Unit-tested against a slow write.
- **D69 — #131: the entry is the socket's first turn (build W6c).** `play` was already a turn in the socket's lane, so a
  line after it waited; the entry itself (a guest's, a token's, the roster's) was not, and a line sent before it
  finished met no connection record, no holder, or the login screen on its way out — in a world without the fix, `play`
  and `look` sent as the socket opened were BOTH dropped, never answered. `Backend` holds the lane on
  `handleUserConnect`. The e2e specs' re-send loops (the issue's second *done when*) are W12's to remove, with the walk.
- **D70 — #64 is two sends (build W6c).** The line in every log was `play`'s own dispatch-response, sent to the login screen
  `play` had just ended: a destroyed giver is sent nothing (its response was never delivered, so nothing a client
  reads changes). And `enter` asks after each await whether the body is still there: a guest reaped mid-entry threw
  (*is not iterable*) instead of ending.
- **D71 — #48: a guest's own things go with it (build W6c).** Its reap returns what it borrowed or picked up (size-and-carrying
  D37, as shipped), then takes the rest with it, innermost first. ⚠ The requirements' *on return the gear is kept*
  cannot be more than this: a guest keeps no record, and the front door tells them so. A guest coming back on the same
  browser session is minted afresh in the same plain outfit. Parked for the owner.
- **D72 — #373: the shipped words are the `content-error` row's (build W6c).** *Something is wrong with the cabin. Whoever keeps
  it has been told.* — the one line the game has for a content fault, with the place named from its row. The body lands
  at the default start (the shipped backstop, maritime D26), the row's keeper gets a `content-error` diagnostic, and the
  line comes after the look. Only when the row STANDS and the place does not: a place no row holds is the old backstop,
  silent, and a start location no row holds still throws (a drive's typo must be loud).
- **D73 — #190: `Session.signOut()` waits on `POST /auth/test-left` (build W6c)** — the identity's body is out of the world — and
  throws, naming who, when something holds it there. The three local copies (3 s, 3 s, 8 s) are gone.
- **D74 — two gates this branch had left red (build W6c).** `lint:reason-rows` 956 / 955 was W3's own (#156's eviction reason);
  the topic catalogue's private spelling of *system singleton; never culled* now uses the shared one, back to 955.
  `lint:test-content` named a shipped place in W4's classifier fixture; it names the testbed's. `lint:silent-catch`
  fell 958 → 957.

- **D75 — the slot is a fact on the body, and K1 is kept from it (build W7).** The plan had `player.body` *written* by
  `registerAvatar` / `unregisterAvatar`; a written keeper rebuilds from its source, and the maps being retired WERE the
  source. So the two acts (D9: unchanged — first wins, only the holder gives it up) now set `Avatar.slotHeld` and K1 is
  *derived* from it: a reload of the logic or of the keepers loses nobody, and D5 holds every writer. An account's bodies
  are one bucket (`u:<account>`), so `avatarsOfUser` no longer answers nobody when the body stood up last leaves first
  (a latent hole of the two maps). `who` lists people in the order they came online: a player who dropped and returned is
  last, where they kept their place before *(restored: D88)*. `KeptIndex.set` moves only the keys that changed, so a rename keeps a place.
- **D76 — K3 is declared on `ConnectionLogic`, not `PlayerLogic` (build W7).** The fire and residency ticks load beneath the
  avatar's class; importing `PlayerApi` there broke load for `seed-repoint.test.ts` (*VisibleMixin is not a function*).
  Its keys are `here` / `away` (each also with the place's id): `here` is somebody driving a body there, `away` a parked
  body whose player is in a circle. The ticks are given field places only. ⚠ They used to read each holder's room
  bare, which the boundary refuses for a body in a circle, so one player in a circle ended the fire, weather and storm
  ticks for everybody; they no longer meet one. Residency asks for the circles' places too, as before.
- **D77 — a parked body's answer rests on the body worn, and `SandboxLogic` tells it (build W7, risk 8).** It alone knows
  which body is worn: at the crossing, a drop in there, a return and a quit it calls `Avatar.noticePlayerElsewhere`, across
  the boundary. Weighed: an "also re-ask" member on the declaration (new substrate for one consumer).
- **D78 — `KeptApi.touch` admits a thing still being made (build W7).** The D5 rule put `touch(this)` in setters that
  constructors and factories call on a raw newborn, whom the gate refused (a `Login` could not be built). An unregistered
  subject is admitted and answers nothing; its create reports it.
- **D79 — K4 is derived from the streams, and holds every one (build W7).** The stream reports its phase and program through
  one write each, and its restore. `''` is there because Court Day is told to every host with a stream, on the air or
  not, as shipped (an overlay is open before the broadcast). Whether the person is online is asked per stream read.
  Read across the boundary, because `look` in a circle asks it.
- **D80 — the country is the body's answer (build W7, Q6).** `ConnectionApi.originOf(playerId)` walked every socket for one
  holder; `HasInteractive.getConnectionCountry()` reads the body's own (a parked body the worn one's), and the static is
  gone. A guest's row now shows that guest's country: every guest has the same empty player id, so it showed the first's.
- **D81 — Q11 is two counts (build W7).** `PersistApi.count` (new; the store had none) counts the avatar rows written since
  the cutoff, and how many of the online those already are. Nothing is fetched.
- **D82 — the relays hold the subscriptions (build W7, G8).** `PresenceRelay` holds the four presence subscriptions and the
  notice's rate limiter and hands each transition to `SocialLogic.relayPresence` and `PresenceLogic.relayRoster` — both
  were the same question. The standing engine's login and sign-out subscriptions are on `LaborStandings`, not
  `LedgerStandings`: it already claims an event lock that needs the registry, which the ledger's need runs before.
- **D83 — the line that drops while its body is arriving (build W7).** Reproduced by unit test, both halves: the entry
  announced an arrival after its own drop and cancelled the held window, and the window itself refused to end a session
  that never started. `enter` now asks after each await whether anybody is still on the line, and the window ends either.
  Two neighbors on the same ground: a line that goes while the body is still being stood up was handed it anyway (nobody
  on it, for good), and a login that claimed a dropped body and never came to it left it without its window.
  ⚠ The check is a module function: a method called on a destroyed body is inert and reads as *still here*.
- **D85 — a timer calls from no logic's frame (build W7).** `occupiedPlaces` is gated to the ticks that need it, and the
  scheduled eviction sweep called it from the schedule's own closure: refused, caught, logged — residency's keep-alive
  off, with every unit test green because each spied the read. The first world boot said so. The firing goes through
  `ResidencyApi` now, as the spawn sweep's did, and a test runs the timer's own closure over a real body.
- **D86 — the sign-out line names who left (build W7).** The drive's step 5 heard *something has left the game*: the body
  is out of the world while the relay still awaits each viewer's rule, and the name was read last. Who left, as each
  viewer knows them, is read when the event is heard. A race, so how often a viewer read it varied.
- **D84 — what still reads everybody online, and why (build W7).** `who` and the roster card, the stats poll, `broadcast`, the
  presence and roster relays, the test world's purge: everybody is the answer. `court contest` asks each person online
  whether they are in the jury pool: tenure passes with time, so no event could keep it (`LEGIT`, a changed verdict).
  `tellAuthorities` waits for K9 (W9) and `committeeMembersOf` for Q9 (W10), still `sweep-2`. ⚠ **Residual, named:**
  `PlayerApi.findAvatarByName` still ranks every LOADED body by the words of its name — a fuzzy match with ties, which no
  exact key answers. It iterates a keeper, so `lint:set-scans` no longer sees it (its `sweep-5` line went stale with the
  map, as D28's did); it is sweep-5's, recorded here. A ship's "is anybody aboard" is not moved: it counts held bodies
  too, who are not online, and reads her own rooms.

- **D87 — #378: a circle's play is nobody's (build W8).** `sandbox.md`'s policy table puts every collection it does not name
  under REFUSE, and `labor_events`' own schema doc says why: *a circle's play is not the field's, and a bucket names real
  accounts*. So `LaborLogic.played` declines a circle's root before it looks for the account (the body of record's
  `getUser()`, across the boundary: that read was the refusal). ⭐ The write policy alone would not have held it: a bucket
  is memory, kept later from the field, where nothing refuses the row. No policy was widened and nothing is caught. The
  system's own root still notes (a player's act that finishes hours later). Red without the fix through the real command path.
  Two things stood behind it on the way OUT. `go` reads what the location graph has on record about the room (its registry
  stands in the field), so `NavigationLogic` asks its READS through the boundary's read aperture (`projectAcross`); its
  writes stay denied from a circle, and a test says so. And `go out` ends the body it was typed on, which since #64 (D70)
  is answered nothing: the answer goes to the body the same person is left on.
  ⚠ **Most verbs still fail in there.** Whatever opens a card (`look`, `who`, `map`, `help`, `which`, `settings list`), and
  `score`, `standing` and `analyze`: each asks a singleton that never declared its `boundaryRole` and so reads as a place
  in the field (`CardRegistry`, `ReadingCatalogue`, `LedgerStandings`…), or a Business, or the parked body. Declaring
  them widens the boundary and raises `lint:boundary-roles`' ceiling. Not done; parked.
- **D88 — `who`'s order is the slot's (build W8).** Before W7 it was the insertion order of the slot map. The body remembers when
  it took its slot (`Avatar.getSlotSince`) and `connectedAvatars` sorts the answer by it, asked from the field, because
  `who` in a circle asks it too. Weighed: filtering `player.body`'s bucket, which is in that order until the keepers reload,
  and costs every body in the world per ask.
- **D89 — the pick waited for the lobby, the corridor and the lane, and no longer does (build W8, D13b).** The probe
  (*Drive record § W8*) shows the two parts of `admitFor` that are not the player's own place: the INSTITUTION, whose
  `onCreate` stood its lobby up (or hung the gate of every lot sold) before answering, 3.5–5.4 s cold; and the holding's
  way out, which stood the corridor up and the lobby below it, 0.2–2.6 s. Now 0.2 s and 0.0–0.2 s. The way out is a
  `CirculationExit` (the base `UpstairsExit` was already a copy of; one class, one row, in the residence pack): the room
  has its `out` and its door at once, so the arrival look reads the same (#305), and what is beyond stands just after.
  ⚠ Work nobody waits for makes two askers of everything: `ensureNode`, `ensureEntry` and the entry door's mint are now
  one flight each (a unit test caught two gates hung for one lot).
- **D90 — a ship is not split (build W8).** Her deck's way down leads to a live hold, and the hold is 0.1–0.8 s of a stand of
  1.2–7.5 s; the rest is the deck itself. Cutting it would show a deck with no way below at the arrival look.
- **D91 — a sailor who signed out in the hold woke in the lounge (build W8, step 38).** A keyed room's placement recorded no
  ship, and no institution covers one, so it resolved to nothing. The placement names whose room it is, as a deck's did.
- **D92 — the five seconds are measured once the world has finished waking (build W8).** The world opens its doors with
  hundreds of kept places still coming up on the same loop: for the first minutes the loop was busy 55–95 % of every
  pick (one block of 8.6 s), and a pick made then took 2.5–24.7 s whatever it waited for. Step 38 waits for ten quick
  answers in a row, then asserts. Parked for the owner.
- **D93 — steps 38 and 40 live in `zone-instancing.dirty` (build W8).** They need a let room and a ship, which the scaffold
  has neither of, and `lint:wire-content` holds the count of drives that name placeholder content. That drive already
  stands in all three (a house, a unit, two ships) and restarts the world.
- **D94 — a house's rooms missing from `map`: not this branch's (build W8b).** `zone-instancing.dirty` step 3 is red the same way on the
  merge point with master (`1baae2c87f`, its own tree and a fresh database), where `map terminus` lists every room under
  `terminus/hills/hinkley-hills/lot-2/…`. The rooms are recorded; they are filed under the wrong Locality.
  `HoldingWarren.derivedAddressBase` makes a holding's address out of its CONTENT path, and `33c905a9a5` (row folders, 6 December)
  moved Hinkley under the district folder `hills`, so the folder became part of the address, and `terminus`, not
  `terminus/hinkley-hills`, covers it. `map` never reads `location_graph`: Q1 and I7 cannot touch it. Not fixed: a holding's
  Locality also seeds its soil (`GroundCharacter.seedFor`), so the fix changes the ground of every lot and farmstead, and
  nothing about addresses is in this build's surface. Parked for the owner (10). Steps 3 and 10 stay red until it is.
- **D95 — the acquaintance lost in `who`: nobody is lost, and not this branch's (build W8b).** The line that lost the name read *someone
  @id*; the *a human* beside it was the founder, whom P never met. P still knew them (they were listed among the people P
  recognizes). `who` names each person through the form a LOOK uses, which asks whether P could see them where they stand,
  and the step's bedroom is lit by its window: named by day, *someone* by night. Not a race, so no order of events to find.
  Proved by holding the bedroom's light: ten people met, signed out and come back there, five in the dark (*someone*, five
  of five) and five in the light (named, five of five), on the merge point and the same on this branch. Not fixed: what a list of who
  is online says of somebody you know who is standing in the dark is a product decision. Parked for the owner (11).

- **D96 — the accounts are two written keepers with one writer (build W9).** `banking.accounts` (id → balance, currency,
  standing) and `banking.accountsByOwner` (`''`, `o:`, `ob:`) on `BankingLogic`; `AccountBalance` lost its nine statics AND
  its `save` override: every row is saved by one function, `saveAccount`, which keeps both, and the audits recount it. Both
  read `bank_accounts`, as the retired warm did; a posting, its order and the chokepoint are untouched, but for one settled
  await inside the currency's section, so the first posting after a reload finds the row before the floor is read. ⚠ A
  synchronous read of a cold index THROWS (the layer's rule) where it used to answer 0: `CentralBank` stands it up before
  any content does, and only a reload of the keepers' own registry can chill it, for one read. The conservation report sums
  every account: every account is its answer.
- **D97 — a `relation` member sits where its live bodies say, together (build W9, risk 4).** K9 is the layer's first derived
  relation, and the unstamped clones of one row share an identity: one of two guards quitting would have taken the other's
  entry. `KeptLogic` asks every live body that answers to the identity; it goes with the last of them, unless that body's
  record stands. So a hand who is not loaded keeps their entry while their record does; one with no record leaves when they
  unload, as after a reload today, and the hour pass puts them back when their place does. `holdersByPosition` did not
  misread: it resolves a body, as before. An audit may count `extra` for such a keeper (W12's soak must not read that as a
  fault).
- **D98 — `buysFor` asks the houses that could be the hand's (build W9).** It took every business and was *a kept list
  walked per command*. K8 also keeps `hand:` (whom a roster names) and `headed` (an office, a seat or a committee over it,
  which is no key a person carries, so each is asked). The Prime Minister may stand in for any house and is asked of all.
  Residual, named: the `headed` houses are asked one by one, as D28's institutions are. A person with several houses now
  reads them own record first, then rostered, then owned; it was the order they had loaded in.
- **D99 — `employment.organizations`: a name is read by its first letters (build W9).** The plan's row retires
  `findOrganization`'s `RegistryWideReaders` pair and named no keeper for it. An organization sits under the first one, two
  and three letters of each word it answers to (and of their plurals) and the last part of its path; the last word typed is
  always a word of the name, so the one key read holds every answer the naming rule could give. The rule itself is
  unchanged. The labor market's three pairs and banking's one are gone: 12 → 8.
- **D100 — an authority is found from its own side (build W9).** `tellAuthorities` walked everybody online per hire. It asks
  the office, the seat's roster, the cap table, the committee or the account who they are, then asks the shipped predicate
  of each one who is on. `CompactApi.officeExercisers` is `holdsOffice`'s own walk, answered whole. A committee held by an
  organization still walks the online in `committeeMembersOf`: that is Q9, W10's.
- **D101 — Q3's filter is the clause, not the kind (build W9).** The plan said `{kind: 'watch'}`; no contract has that kind (a
  watch is a gig whose clause says so). The sweep reads `{clause.condition.template: 'watch', state: 'claimed'}` and the
  collection gained that index beside I4's `lapsesOwed`.
- **D102 — hires and receipts are carded for what is asked (build W9, Q2).** The hire's card keeps every seat it filled
  (`appointed`, `<organization>#<seat>`) beside the authorities still waiting; a receipt's keeps its store while anything is
  still claimed on it (`openAt`). ⚠ Found by `explain`: with a path beside the card's key the planner drops the card's bounds
  and reads every document of the kind (3,000 to answer 10), so `findByKey` asks the path of what the card found. Asked of
  one branch it now refuses a branch the reader may not read, as `list` does; a closed book would have read as an empty
  store. No allowlist line was added. ⚠ **Deploy:** documents outlive the nightly wipe, and a hire or a receipt filed before
  this carries no such card: an open receipt would not be found, and an old appointment would read as *before the record*.
  The box takes this with a content reset.
- **D103 — K11 is kept by the catalogue's load, not by rows (build W9).** The pack installer writes recipe documents past
  `DocumentLogic`, so a `rows` feed would miss an install; the catalogue re-reads itself after every write, install and
  strike, and that load writes both indexes. The quern, the froe, `mintFromBuild`, the generic carving and the cure read
  them. Order is the catalogue's own, as shipped. Only the archetype's industry read still walks every recipe (`sweep-5`).
- **D104 — `CombatNarration` moved as functions of `CombatLogic` (build W9, D40 closed).** Its tests came first: the nine
  behaviors are now asserted on driven beats, at what each person in the room is sent, and passed on the shipped code before
  anything moved. As functions of the file they need no gate, so nothing gates on itself. The unused `dramatic` fallback
  went with it.
- **D105 — `ThermalDose`'s arithmetic is `CraftingApi`'s (build W9).** Six gated statics (`doseOver`, `scorchOver`,
  `scorchCeilingFor`, `isScorched`, `donenessBandFor`, `defaultHoldS`); the dials and the ratio are the logic's own. The bulk
  half's `state()` and the step under it had no caller anywhere and are gone; `stampDose` stays.
- **D106 — steps 14 and 23 are `hiring.dirty`'s (build W9).** They need a rostered buyer and a second bank, which only the
  reference world has, and `lint:wire-content` holds the count of drives that name it. The mill's grain, the paint's ochre
  and the smithy's by-hand build (step 24) are `grain-chain`, `paint` and `crafting`.
- **D107 — the keepers' registry stays once a keeper has been read from the records (build W9).** D96's throw, walked reader
  by reader. The synchronous readers are `balanceOf` (some twenty callers), `canSettle`, `escrowBalanceOf`, `reconcile` and
  the preconditions inside banking's own acts. None can run cold at boot: `CentralBank` is the fifth thing the manifest
  stands, before it only an event registry, the void, the press board and the group registry; its failure stops the boot; an
  organization opens its account through reads that await; the world clock is held until the world opens. A reload of
  `BankingLogic` keeps the entries, the nightly wipe rereads them standing, and the sweeps never evict the registry. One way
  was left: `dest` of `KeptRegistry` by hand, after which every synchronous reader of the accounts, and of the parcel titles,
  threw until the rows came back. The registry now refuses that, as the other system singletons do; one that holds only
  rebuildable keepers still reloads. Amends D3.
- **D108 — a rebuild nobody awaits reports its own failure (build W9).** The server stops on an unhandled rejection. Two reads
  could start one: a cold synchronous read of a stored keeper, and the electric grid's *kick it and answer false* (W3 put an
  await in front of the compile, so its catch no longer covered the read). The second was the energy suite's exit 1. Both
  now say so in the log, and the next read starts another.
- **D109 — `economic-bootstrap.dirty`: the money is right; the drive was not (build W9).** 9 red of 14 to 2 (12 green), and each
  fault had hidden the next. In the drive: a wire query describes only what is within reach (`88178a854f`, 18 November), so it
  read every counter in another room as empty; it compared a path with what `eval` prints in quotes, so the farm hand was
  never at her post; it awaited a beat that lasts a whole walk; it counted the limes in the crate, not the crate; it expected
  a fixed ask from a shelf whose ask follows its stock; and it gave Goodkin nothing to lend, though since the alpha's faucets
  only Dave's Bar opens on an advance. In the reference world, both older than this branch: the market square's `pitches: 12`
  reached nobody (neither persistent nor an instruction), so no stall could be let; and the store's keeper takes the first
  Goodkin branch standing for hers, which here was the Eternal City's, outside what she knows, so she never asked for a loan
  (her row names her window now; that the merge point picks the same branch is read, not run). None of it is W9's, and no
  money code changed for it. *The missing balances of steps 10 and 11* were the newcomer left on the square, where there is
  no bank, by step 9's failure; with 9 green both read right. After the drive all 54 accounts equal the ledger replayed.
  **Left red, for a deferred issue:** step 6 (the store gets its loan and its stock, but the drive gives up when the pantry's
  hand is at the baths) is the drive's. Step 12's second purchase is refused after one good sale, with money in hand and two
  crates on the shelf. ⚠ Its cause is NOT known: two buyers in a row on the same world were served, the accounts agree with the
  ledger, and no W9 change touches a sale's refusals, so nothing points at the index, but whose it is is unproven.
- **D110 — K15 is an index of ledger HOLDERS, and no figure is kept (build W10a).** The plan said values per account beside an
  index by stock. A figure fades every second and an account's Compact character can change, so both would go stale with no
  event to say so. `standing.roll` keeps who has lines in a stock, whole and for the character each answers to; the roll finds
  those accounts by character (I1) and folds each figure when it is asked. Kept by a line written, an account's holders
  re-answered (a link, an unlink, a new Compact character, a login), a refold and a stage. A person's own standing reads the
  same bucket, where it used to walk every holder. Staged figures moved from `StandingApi` to the fold.
- **D111 — #319: the vote keeps the INSTANT of its roll, not the roll (build W10a; changes D16).** The substrate's own secrecy
  property (floor D30, held by a property test) is that no stored row holds a weight. `rollAt` is written once with `closedAt`;
  the rounds were already kept, so nothing reads the roll twice, and a close cut off half way is finished against the same
  instant. A stock's roll then is the ledger's lines up to that instant, folded apart and faded to it; a seat's is read off
  its appointments' dates. ⚠ Read as they are now, because nothing keeps when they changed: the half-life, an era's weight,
  which account an outside identity answers to, and a GROUP's members (parked, 13).
- **D112 — `WorldClockApi.realAt` (build W10a, not in the ledger of new substrate).** A vote closes in game time and the ledger is
  in real time, and the two are not one ratio apart: the game clock stands still while the world is down (which is exactly
  when a close is missed), and a jump passes many game seconds at once. The clock is the only thing that knows, so it says.
- **D113 — K16 is a `rows` keeper over the elections, not `written` (build W10a).** A seat's holder must hear every way a seat fills
  or empties, and the one thing they share is an election's record: *filled* by a certified election (its `seated` event filed)
  and again by a later one; *emptied* only by the record going — struck by the floor, or taken by the nightly wipe. There is no
  other way: `office assign` and `office vacate` refuse an elected seat, and no law ends one by resignation, removal or term. So
  any election written or gone makes the keeper cold and a cold read reads the elections again before it answers. The wipe takes
  documents past their store; it now tells the layer each path that went. ⚠ Found: a row written WHILE a rows keeper was
  rebuilding was lost, for the grid and the drainage too; the rebuild is stale the moment it lands now.
- **D114 — `KeptApi.settled` (build W10a).** `ready` then `value` leaves a gap a write can fall into, and the second then throws. A
  read of who holds a seat may neither be stale nor fail for that, so it is one call.
- **D115 — an election is read by its number off the same record (build W10a, Q2).** The keeper also holds each house's latest and
  latest decided election, so the one under way is one document. A bill's card gains `open` (no `enacted` and no `lapsed`
  event); a reading, a count and a chamber read the open ones. The docket lists every bill, so it still reads them all, and
  its line says so. `mine` no longer answers a position on a closed bill: the screen shows one only on an open bill.
- **D116 — Q8 and Q9 are asked of the person and of the organization (build W10a).** *May this person publish anywhere* reads their
  own records and the rosters that name them; the roster's key moved from the businesses' keeper to the organizations', which
  the purchase read uses too. *Who of the committee is signed in* reads its records, its roster and whoever could head it, then
  asks the shipped rule of each, and lists them in the order they came in, as before. The registry-wide readers fall to 7.
- **D117 — standing keeps one real clock (merge !927).** The floor's closes moved to `WorldClockApi.wallNowMs()`, which a test
  world can jump; the ledger was dated by `Date.now()`, so a roll read as of a close would have compared two clocks. Every line,
  stage, week and play bucket of standing reads `wallNowMs` now. On the box the two are one number. `rollAt` is `closesAtS * 1000`,
  never past now; a seat's dates are still game time, and each is asked for the real instant it fell at.
- **D118 — `realAt` answers on that same clock (merge !927).** An anchor keeps its instant as `wallNowMs` read it, and a wall jump is
  an anchor. Else somebody seated after a drive's jump would read as seated before the vote closed.
- **D119 — front page's three order reads live in `ContractLogic` (merge !927).** Git put them back on `ContractRecord` as statics with
  the eleven W9 had moved off it. They are the logic's own functions, beside the others, with the same indexed queries.
- **D120 — an account that closes is asked for by name (merge !927).** Its titles are `extentsOwnedBy` per character, not a walk of
  every holder (the read W2 retired); its connections end through the one `ConnectionApi.endSessions`, which takes no notice when
  there is nothing to say, instead of a second walk of every connection.
- **D121 — whether a house has asked for its opening advance is the house's (merge !927).** Front page kept a set of paths on
  `EmploymentLogic`, which a hot reload loses; the house answers `takeOpeningAsk` once a stand-up.
- **D122 — a counter's price for a piece is a method `Stock` overrides (merge !927)**, not the shelf asking whether it is a priced offer.
- **D123 — step 39's listed B was a connection the harness left open (merge !927).** The step before it timed out inside
  `Session.open`, after the socket had opened: the session was thrown away and the socket kept, so B was on the line and the list was
  right. `Session.open` closes what it cannot bring in. No hole in `player.online`.
- **D124 — a schedule is not a keeper (build W10b; changes K12's and K13's rows).** The plan put the clock's schedules, the
  card sweep and the reactions' expiry behind `KeptApi`. They are held by the registries that own them, in the same storage
  classes (`KeptDeadlines`, `KeptIndex`): the entries are that registry's own (a callback, a socket's cards), nobody else asks,
  one method writes each deadline, and through the layer's gated tiers an arm costs more than the walk it replaced, with the
  world's clock standing on a second singleton. So the layer's `deadlines` storage had no reader; it is gone, with
  `KeptApi.earliest` and `due`. Weighed: a declaration whose rebuild reads the registry back out (an audit of the registry by
  itself). The proof is the walk itself, kept in the tests.
- **D125 — two due at one second fire in the order they were registered, and that is a contract (build W10b, K12).** The walk
  sorted a list in registration order by deadline; the heap promises no order among equals, so the clock sorts by a number each
  schedule takes when it is registered. A repeating one keeps its first place, and one held for a host out of the story does too.
- **D126 — a feed of cards is looked at when one of its cards could end (build W10b, K13).** Per connection, not per card: the
  window and the keep-count are the holder's settings, read when the feed is looked at. Touching a card writes nothing. What
  brings an end nearer says so: a card opened, unpinned or out of its role, a `cards.*` setting, another holder. Cards and
  reactions count on `wallNowMs` now.
- **D127 — K17 was already kept, by forums (build W10b).** Forums' own audit put the count on each thread's root, written by the
  claim that changes it, so a second keeper by subject would hold the same number twice. What was left: the badge read every
  root of every argument board. It asks for the roots that have an open objection, by a new index. The whole-board read is the
  board being opened, and says its filter.
- **D128 — K18 keeps WHERE a subject lies, never who may read it (build W10b; changes K18's row).** By audience, the keys would
  rest on a holder, a group's members, an office, an organization's people and a setting, each with its own events, and one
  missed shows somebody a private subject or hides one of their own. A home a path lies in is the path's own fact. So the
  subjects are kept under their home, or under nobody's, by the subject documents alone, and a reader is asked about: nobody's
  ground, their own home, and the homes with a readers setting in them (`AccessRegistry`, the one writer of settings). Any other
  home is its member's alone by the read rule itself. The rule is then asked of every candidate, live, exactly as before. The
  system, and a person with a moderating seat (who may be inspecting any home), are asked about every subject.
- **D129 — a `rows` keeper may name document KINDS (build W10b).** A subject lies wherever its holder put it, so no prefix hears
  it but `/`, and that rebuilt at every draft saved. `kindWritten` is said beside every `rowWritten`, by the nightly wipe, and by
  a pack's sync, which told the kind's service and never the layer.
- **D130 — `DocumentApi.documentsIn`, `isFolder`, and a `limit` on `foldersUnder` (build W10b, Q5).** One level of a folder, whether
  a path is one, and whether a folder has any. Each is held against the read it replaced, hidden and secret folders and the
  pens' names included.
- **D131 — `recall`'s fallback (build W10b, PG1).** At most 50 and never more than the setting; newest first (the shipped read had no
  order). A page of 50 at a time, ten pages at most; a row the asker may not have is dropped before the cap. The forums' read is
  by the subjects the asker may read, so a post on a subject whose document is gone (which no command could open) is no longer
  found. ⚠ Finding nothing still makes the database read every live page of the wiki, or every post the asker may read: a part of
  a word has no index. Nothing of it comes back to the server.
- **D132 — the active members: only somebody online whose record is not yet written this session is asked about (build W10b).**
  Everybody else online has a record minutes old, which the count of recent records already holds. The body says when it has
  saved; `player.online` keeps the rest under a key of their own. ⚠ For the minutes between a nightly wipe and the next save,
  somebody online is not counted; the treasury's rule only ever buys a shortfall, so it buys it a few minutes later.
- **D133 — the moderation queue is kept; the log in a seat's reach is one page of the store's (build W10b).** The record's one writer
  opens an entry under every node that covers it and closes it when an act or a resolution refers to it. `ModerationNode` says
  its own rule from below and to the store (`coveredBy`, `storedWithin`), and one test holds the three together. No command
  reads the log by reach today; `conduct log` was already paged.
- **D134 — the drive feeds its founder (build W10b).** Milling was moved ahead of the clock (step 24) and the drink went with it, so after
  two jumps of most of a day the founder died of starvation, and a shade carried on. Nothing refused, except that a shade knows
  nobody the living body was introduced to: `house appoint <name>` answered *No such person.* (step 16), and
  `moderation-go-live.dirty`, run on the same world, was red for the same reason. The founder eats before each jump now.
  ⚠ That the dead forget who they knew is shipped, and is parked (15).

- **D135 — G4 reads the compositions (build W11).** The 883 sites were mostly a mixin telling TypeScript what every one of its hosts is.
  The call is the same text in both cases, so the line is drawn elsewhere: when every class carrying mixin M also carries X,
  `MixinApi.isX(this)` inside M separates nobody and is a narrowing. **883 → 327 sites, 157 → 93 files; 518 narrowings.** A mixin or a predicate the
  script cannot resolve is counted. Every site the header-test audit named by hand and whose subject is `this` still counts (`Stackable`
  `isGreenware`, `Soilable` `isFloor`, `Detailed` `isIdentifiable`, `Mould` `isAssembled`, `Slotted` `isVitals`, `Shore` `isFrameSited`, `Burner`'s
  `'worked'`, `ConsignmentShelf` `isAttendant`, `ManualBuild` `isTempered`), but one: `Exerting`'s `isElimination && producesWaste()`, where every host is
  the first and the question is the second, a method the host already overrides. Sampled: every twelfth of the dropped sites, 45, each read
  at its line. **Verdict on all 45: a narrowing** (the branch goes on to use the capability's own members, or answers null, zero or false for a host
  that does not exist): Colony:337 `isContainable` · ShipmentDesk:213 `isContainer` · Quenchable:126 `isTangible` · HasLine:368 `isSlotted` · Behaved:840 `isEngaged` · Bulkable:1573 `isContainable` · Hygiene:237 `isSoilable` · Comms:315 `isCitizen` · Assembled:912 `isWet` · Marked:453 `isWet` · Perceiver:497 `isContainable` · LoadBearing:376 `isContainable` · Exerting:665 `isThermalRegulation` · Fractionating:387 `isBulkable` · Floor:949 `isSoilable` · Bonded:491 `isHandling` · Bonded:816 `isReserved` · Growing:1968 `isContainable` · Plantable:157 `isTangible` · Compounding:252 `isBulkable` · Greenware:227 `isTangible` · Keen:174 `isConstructed` · Maturing:1255 `isBulkable` · Ripening:167 `isTangible` · Elimination:791 `isContainable` · Metabolic:2313 `isVitals` · Palate:392 `isReserved` · Postmortem:226 `isContainable` · Mould:1361 `isTangible` · Mould:820 `isBulkable` · Mould:983 `isWet` · Shore:432 `isExitable` · Respiration:1683 `isContainer` · Respiration:703 `isContainer` · Attired:1030 `isWet` · Carrying:430 `isVitals` · Acquaintance:261 `isBeliefStore` · Containable:583 `isContainable` · Stackable:281 `isTangible` · Thermal:1055 `isTangible` · ThermalRegulation:1362 `isWet` · Vitals:2224 `isReserved` · Vitals:3004 `isOrganism` · Vitals:3763 `isContainable` · Vitals:4685 `isOrganism`.
- **D136 — the three `host-branches` reds were narrowings (build W11).** `Behaved` (fourteen sites, eleven of them), `Persona`'s two and `Cast`'s three: every
  host carries what is asked. No code moved.
- **D137 — a turn belongs to the record, and the turn of a kept path to the store (build W11).** `Document.amend(change)` / `inTurn(work)`, and
  `DocumentApi.keptTurns(kind)`, gated to the kind's keeper. Substrate not in the ledger; it is one owner for a need several logics each kept
  a queue for. `ForumsLogic.entryWrites` and `SubjectLogic.homeWrites` are gone, `ContractLogic.papers` too, so its count is back at four with the courier
  run's queue in it. ⚠ Two filings now wait on one line where a home's key and a board's never meet. Contracts, court and the rest keep
  theirs in the baseline: sweep-5's.
- **D138 — `PackLogic` keeps its kinds and their two dir sets as one memo (build W11);** they were built from each other and dropped together.
- **D139 — `group <name>` reads the one committee the word names (build W11).** A committee is kept at `/compact/committees/<name>`, so the word's last
  segment is the record. Same answers; the pen is still asked only of the one it names. A group kept deeper under that folder, which nothing makes,
  would no longer answer to its last word.
- **D140 — what the hop found (build W11).** `lint:thin-forwarder` through an `Impl`: `NotifyPolicy.clearNotifyRule` calls its own method, `Combustible` asks its
  own matter for the wet penalty, and `FireLogic.isBurning`, `EmploymentLogic.endCover` and `Employed.endCovering` had no shipped caller and are deleted.
- **D141 — G3's groups count the stranger too (build W11).** The two-node cluster cannot see *"1 that obviously does not"*, so a public method of six
  lines or more that never touches its object, that no sibling calls and whose name no other file declares is a group of its own. 215 classes stand
  over one group (553 groups), 48 of them mixins (44 before). ⭐ Of what this build made or grew: `PlayerMixin`, `HasInteractive`,
  `CombatLogic`, `CraftingLogic` and `HerdRegistry` are one group each. `LedgerFold` had two and its staged figures left for `StagedStanding`. Six gained one
  and stay, each read: `PrimaryAvatar` (autosave beside the body of record: ruling H1), `Character` (the held-absent hook beside the night: H4),
  `KeptRegistry` (what keeps the registry itself standing), `CirculationWarren` (its ways in, driven by its subclasses), `Material` (water activity, one
  more property of a class of properties), `Business` (the opening advance asked once). `Avatar` 4 → 3, `EmploymentLogic` 4 → 3, `Persistable` 3 → 2.
- **D142 — G6 counts 144, and 39 methods had to say why (build W11).** `LIB_STATICS_CEILING` 320 → 464, its own commit with the owner's words. A public `_`
  static must carry a reasoned tag too, because the underscore takes it out of the count. Four have no honest reason and say so, owed to sweep-5:
  `EmbodyController.loadConfig`, `QueryController.ledger`, `LaneCatalogue.exitBetween`, the fixture `Realtor.offers`.
- **D143 — the cheats (build W11).** Tried on every gate; closed and pinned by fixtures: G1–G2 ten (a local name for a map, an array or `this`; a
  destructure; a cast; an index loop; a sweep destructured, held in a const or by its string key; an untyped literal passing for a declaration), G3 two
  (a read thrown away; a fall in one class paying for another), G4 seven, G5 four, G6 four (the tag; a function in a static field; a class named `…Api`
  outside `api/`; a static in a mixin factory), G7 five, G8 seven, G10 six (a sum; a second name; a rename that also raises; a list renamed; an entry, or a count,
  inside a gate's own list), `object-verbs` two, `thin-forwarder` eight. What is left is in each header and in lint-family § *The sweep-2 gates*. (The commit
  `gate(sweep-2 W11): each new gate was tried…` says 30 for its four gates; it is 26.)
- **D144 — `lint:object-verbs`' 316 lines carry their Api's surveyed reason (build W11).** The plan said 63; that was the clean-up's guess, and the gate counts
  302, then 314 with the subjects it had missed behind a local type name, `ContainmentApi.move` among them. A method written on an exempt Api since that sweep
  carries its Api's reason unexamined, and the file's head says so: sweep-5 reads them one by one.
- **D145 — the soak names the keepers, and the route takes names (build W12).** `POST /auth/test-recount { keepers }` → `KeptApi.auditNamed`,
  because the layer enumerates nothing (D21) and a pack's keeper is no import of the kernel's. A name nobody has read since the boot is answered
  *unread*, not zero. Beside it the route counts what a leak shows in: schedules, connections with a feed of cards, event subscriptions, objects. Three small
  reads (`CardApi.feedCount` and one on each of two registries), gated to `TestHarnessLogic`; substrate not in the ledger, one consumer, PG4's.
- **D146 — #379: a request starves behind the world living the skipped hours, not behind the heap (build W12).** Measured in § Drive record. The
  drain of a jump is synchronous and always was (the old walk never yielded either), and it is short: 1.0–1.1 s for six game hours, 750 fires over
  some 40 schedules, of which the heap is nothing. What holds the server is after it: every body integrates the whole gap at its first read, in one
  synchronous go, and a body in a breathing crisis replays its beats inside the drain. None of it is this branch's. No player meets it, since live hours
  pass one at a time, so the harness is what was wrong: it gave an answer 30 s in any case, and now gives three minutes for five minutes after a jump.
- **D147 — #371 is three different things (build W12).** 8: species W2 made the testbed's porter a troll, whose rest is 8–16; the step asks him at his own
  hours now. 17: the drive's `feed` waters the animals too. 11: green with no change here; the return was rewritten by the sanitation build (!918), after the issue
  was written.
- **D148 — #376: a seedling drank for a grown stem (build W12).** A labeled plant's pocket is sized to its roots and its drink was not: 0.07 L against
  0.16 L a day, so it was dry six hours after each can, and a wheat seedling watered daily in a field held at a tenth died with it. The drink from the
  pocket is by the same share of the roots now (`Plant`, one method; no part of the Growing / Soil split). The ground's own account is charged as before, at
  every stage as for a grown plant: changing that moves every pot and field, and is sweep-4's to weigh. Two halves were the drive's: six days a hair over the
  wilting point kill any stand by the sixth, which is why step 10 found its *kept* field dead; the week is dry and not lethal now, as step 10 had already learned.
- **D149 — `sleep.dirty` step 10 was the weather's (build W12).** Eight hours in a good bed make up a sleepless day only if the bed is warm. The hall's own air ran at
  3–5 °C in the red runs (`cold`: a fifth off) and the sleeper woke at 48 % and 62 % of the 70 that is rested. Step 11 pins the air and says why; step 10 does now, at 25 °C.
  Neither this branch's nor a defect of master's game. Step 17's one grace of 15 s had to be long enough for a return and short enough to wait out; there are two.
- **D150 — `court.dirty` 13 is not a bug the show would notice (build W12).** The overlay did hear that the poll ended. A poll's number is its parent's since the
  paths build, so the jury's open poll is number 1 too, and the step asked whether *any* poll 1 was still on the overlay. 11 is a heading the list no longer has, and 12 and
  16 were red because 11 stops before it ends its poll.
- **D151 — `economic-bootstrap.dirty` 6 and 12 (build W12).** 6: the pantry's floor is cold on a spring morning, so its hand walks to the baths every few minutes, and a beat fires
  only at the post: the step ran out its quarter of an hour on her walks. Both floors are pinned mild. Behind that stood a second cause: with both hands on crates the keeper packs a
  sack of coffee INTO a crate of limes (a carrier routes what it cannot hold), shelves the two as one and counts one sack for ever; the step reads the loan off the lender's book now. 12: *a second purchase
  refused* did not come back in two full runs nor in a probe. The ledger of the last one says which account was asked: three crates at 10, 11.67 and 13.33 zorkmids, every leg from the customer's own account, which held 42.50 after.
  So the accounts index (K7, D96) answered right each time. The soak lane's run of this file on master (`6d3e78cdcd`) is red at crate ONE with `no-means-of-payment`: its 7b fails first (*no free pitch*, our
  `e78bbed046`), and 7b is what gives this customer an account, so it shows nothing about ours. What W9 saw has no reason code on record, so its cause stays unknown; a refusal now fails the step with its notes.
  What was red behind it is the price index: it reads the four Market Street counters since alpha-places, so a shelf bought out in this shop moved nothing; the drive makes this shop the basket, with a dearer empty shelf; and the editor, chilled through on the open avenue, had no hands for a second edition (her place is mild now). ⚠ 12's
  last read has not been seen green: it wants a fresh world, and the record run gives it one. All the drive's, and none of it the account index's (D109's doubt).
- **D152 — the stale steps (build W12).** `platform-smoke`: Help is the Post's channel since standing W4 (the soak lane's own finding, 26 December). `moderation-go-live` 12: a catalog emote wears its sigil.
  `stream-arrival` 7: the app goes on the line, nobody is born with an implant, the desk offers its verbs in its own room only (the which audit, 23 November) and reaches an installed Rodney. #161's `pets`:
  `offer cat` offers the cat, so it asks what; the stray eats on an unwatched beat, which is two minutes and not one; the Governor's override is the Governor's.
- **D153 — #131's second half (build W12).** `sendUntil` re-sent a command until its answer showed, in 21 browser specs; it is `sendAndSee`, which sends once, and the shelf's and the walks' own loops are gone
  with it. ⭐ **And it was still being lost**, in the client: the stage shows a stand-in command bar until the server has made the terminal, whose own bar then replaces it, and when both happen in one
  commit the new bar asked for the half-typed line before the old one had left it. `shout`, sent once, never reached the server. The line is handed over in the layout phase now (`CommandBar`); its test is red on the
  code before. Browser, on a wire world, one send each: `shelf` 4 of 4, `comms` 3 of 3, `commands` 5 of 5 (two stale counts and an implant nobody is born with corrected). Red and not this: `panes` *who* (the card opens as a tab
  at that width; the command was answered) and *watch*, three of `client-surface-layout`, `mobile-chrome`'s one-pixel height. Loops that wait on the WORLD (a body dying, a hand's beat) stay.
- **D154 — `paths.dirty` 36: whoever stood outdoors through step 31's two nights (build W12).** The step moves its people in for the night, for its own earlier lesson, all but Carol, and it is Carol who is asked in 36.
  With her indoors it is green, and 18 and 19 with their two packs. *No government claims this ground* is the shipped answer on Market Street and says nothing; what was missing was the line under it. Not proven beyond
  that: her death was not caught in the act (in this run Wren, out of doors, died of the cold on the same two nights), and the line was there for her once, unsheltered, on another world. A failure says where she stood and how she was now.
- **D155 — two gates this branch had left red (build W12).** `lint:actor-claims`: W9's `buysFor` asked the Prime Minister's office of its actor in the open, beside `isProprietorOf`, which decides it. The override
  is one yes-or-no question asked in one place now (`standsInForAny`), and both ask it; `buysFor` still lists candidates and decides nothing. `lint:test-bootstrap`: a gate's own test. Neither was in a wave's list. The
  whole roster but `family` was run by name at the end of W12a, for the first time on this branch.
- **D156 — an event that names one object is sent only when somebody watches it (review).** The owner, 2026-12-27, on `ShadowChangedEvent`: *"you have no idea what kind of shadows people are
  going to build and when and where they'll be applied"*; then *"yes build it, cover both shadow and field changes"*. It belongs to the event bus: `on(kind, fn, { about })`, `watch` / `unwatch` on the handle, and a table
  of object → listeners (`lib/events/EventAudience`) owned by `EventSubscriptions`, which `fire` asks before any gate. Three kinds carry one `target` (`TargetedEvents`): field, shadow, and property, which came with it
  because nobody at all listens to it and every `setProp` paid for a full emit. `events.md` § Events that name one object has the numbers.
  ⚠ Measured both ways. Per event it pays: 20–60 µs down to 0.3–4 µs when nobody watches the object, nothing gained when somebody does, no measurable change to a re-resolve. In the live count it is small: under three field
  changes a second with six people on, no shadow event at all in ten minutes and a ten-hour jump, and 94,000 field changes in a boot (about two seconds). It is there for content nobody has written.
  ⚠ Seen on the way and not changed: a card lists a thing's shadows only for what it is open ON. A shadow put on a cup wakes the card on the cup, not the room's card that lists the cup.
- **D157 — a listener that names nothing still hears everything (review).** While a kind has one, nothing of that kind is passed over. A payload without a target goes to everybody. What is lost, and said in the docs: `history`
  and `lastPayload` of these three kinds hold only what was sent. Nobody reads either (grep, 27 December), and anybody may emit all three, so no refusal is skipped.
- **D158 — the shared read compares the bus's stamp, not the registry's own counter (review).** The registry is no longer told of every change, so its counter could not be right; `EventApi.firesOf` moves at every fire. ⭐ The
  old one was already wrong when no card was open, because the registry had no listener then: open a box, close it, put something in, open it, and the first answer could come back. The new test is red on that rule.
- **D159 — watch, then read (review).** `WhereaboutsSource` and `WhichSource` awaited their read and named what they watch afterwards, so a change to a place just walked into, inside the read, was lost, and so was
  any change during the first read. That was so before this change too. They watch first, look again after, and re-read what moved; what an opening subscription missed goes out after its snapshot. The MQL
  source reads and names in one synchronous turn. For any listener, an object named in the same turn as a fire is still told of it.
- **D160 — step 16 of the drive: the founder had starved (review; the drive's).** Not the re-open: C introduces, the founder is opened again with `startLocation`, closed and returned, and ten hours go by, and each time C is
  known by name and hired (a probe on a fresh database). On the drive's own steps the log has `[death] founder … died of starvation` inside *step 10, the death*, and from the next line on the founder sees no C: a shade
  knows nobody (parked 15, on master). D134 fed the founder before step 21's clock and not before the eleven hours of step 10; it was D, introduced again in step 15, who hid it. All three eat before each of step 10's two halves
  now, and the drive says who died where they die.
- **D161 — what the review's wire runs left red, and whose (review).** `forums` 56 of 56 and `sweep-2.dirty` 1–5, 10, its death, 12, 15, 16 and 31 green, a fresh database each. Red with D156's change and red without it, one world each:
  `which.dirty` 11 (`which` lists `recharge`, and the line does not know it) and `navigation-server-content.dirty` 15g (the pane has a horizon to the north-east, `query horizon` says *You see nothing there.*). Neither has been run on master.
  Not judged: the two steps that restart the world (`navigation-server` 17, `navigation.dirty` 20) time out at their 600 s, because on this box, at load 20, a world takes ten minutes to stand up, and what follows them in the file reads
  503. `navigation.dirty` 1 lost one answer in 30 s on a loaded box and was green the next time, with every step up to the restart.

- **D162 — the floor catches up on `AppBootstrap`'s line, not a boot entry (review; parked 13).** `FloorApi.catchUp` runs beside the money's audit: after the manifest (groups and titles stand),
  before the roster pass and the listener, under the `boot` root the audit already uses. That is the boot's own place for something done once while no person can act. No `boot:` entry: nothing stays
  resident for it. ⭐ It reads the bodies with a bill or an election UNDER WAY, off a key on the record's card, and not every body: a body with nothing open has nothing to end. A body that fails is
  said in the log and to whoever keeps it, and the first read of it tries again.
- **D163 — why it is exact (review).** Nobody joins or leaves a group while the server is down, so the roll read there is the roll at the close. What ends between the catch-up and the doors opening is
  caught by the wake it armed. A runoff or a second vote whose whole window passed during the outage closes there too, with nobody having voted in it, as a late read has always done.
- **D164 — an election's card (review; substrate not in the ledger).** Two indexed fields on the `election` kind, derived at each filing (`ElectionLedger.card`): `open`, and `people` (who stands, then who
  holds the seat). A bill has had its `open` since W10a. Without them the two new acts read every body, and `lint:set-scans` said so.
- **D165 — a closed account empties an elected seat by a RECORD (review; parked 14).** `vacated { subject, why }` on the election that filled the seat, read by K16, so a cold replay is vacant too.
  *Each chamber alone chooses its Speaker* (constitution III.5), so nominations are open again; no act words a vacated elected seat further. ⚠ Two things beside it: one who only STANDS for a seat withdraws,
  and when the vote is already open and ranks them first they are not seated (`winner-ineligible`, the shipped line). In a guild they would have been seated with no account, which is the same fault.
- **D166 — a count the departed Speaker HELD is released with the seat (review).** `chamber` says of a vacant seat that *counts certify themselves*, and nobody else could have released it until the house had
  elected again. Decided by the words already shipped. No line announces a seat falling vacant, as none does for an appointed one.
- **D167 — `who` names whom you recognize, wherever they stand (review; parked 11).** `who`, `who --friends` and the roster card (one row, `ProfileLogic.composeRow`). A stranger and anybody under a disguise
  keep the look's rules, and ⭐ the row no longer says *recognized* of somebody veiled: the card set them in the bold of an acquaintance, above the strangers. `who --here` is a look at the room and keeps the look's
  rules. `contacts` prints stored names and `chat who` the channel's, so neither had the fault. ⚠ Not changed, and the same fault in another place: the line that somebody has entered or left the game
  (*someone has entered the game*) still asks whether you could see them.
- **D168 — a shade reads the person's store; nothing is copied (review; parked 15).** `belief.md`, `mortality.md`, `sandbox.md` and the collection's own schema all say one store per identity. The code had stopped doing so on
  15 September (`36b8cb2a38`, pets): *keyed under an explicit key → its own record* was meant for a named animal, and a player's body is keyed too, under its own identity. Every player's memory went into the body's
  snapshot from then on. The rule now asks whether the key is the host's own. ⚠ So a circle's body knows whom the person knows as well, as `sandbox.md` says it does. A test pinned the wrong fact (*not key-explicit*, on a
  body `onCreate` had never run on); the new one has the key.
- **D169 — belief writes are in order per person, a read waits for them, and the last flush writes only what has not landed (review).** A death, a return and a sign-out stand up a body moments after the last one
  wrote. Two learnings of one new record in one turn also filed two rows. The old flush wrote every belief again, two trips each, at each sign-out.
- **D170 — a holding's address is its copy's zone's, and its own leaf (review; parked 10).** The copy's zone states or inherits it: `terminus/hinkley-hills/lot-2`, `terminus/hearts-delight/farmstead-1`, and for a Seznick
  House unit `terminus/mayfield-row/seznick-house/1`, as its lobby and its street already say. The Duncan Hall unit authors its own. No fallback to the path: where no zone states an address the rooms resolve as any place does.
- **D171 — an eval's turn covers its run (review; parked 12).** A turn for the mint alone still let the second destroy the first's scratch before it ran. The turns are the verb's own (`EvalController`, a `SerialQueue`, the
  tree's one ordering primitive); the mint clears whatever stands at the path, however many. ⚠ An eval whose own code runs `eval` on the same land waits for itself and ends at its time limit; nobody does (grep).
- **D172 — the two gates count what the owner allowed (review; parked 17).** `lint:host-branches` 327 → 388: 19 asks by a branch method or `isAvatarStuff`, and 42 calls of a helper beside the mixin (30 more calls ask only what
  every host answers, so they are narrowings, as W11 drew the line). The plan had said 82. `lint:kernel-content` 80 → 84, the four named. Each its own commit, gate files only.
- **D173 — what the review fixes' runs said (review, 2026-12-27; a fresh database each, port 2019).** `zone-instancing.dirty` **11 of 11**, the first run after D170: 3 and 10 green, and nothing was behind 10's check.
  `floor.dirty` **18 of 18**, 16 and the restart with a bill on the floor included. `sweep-2.dirty` end to end 30 of 32: the dead name whom they knew, and the Speaker who closes their account leaves the seat vacant and
  open. The two reds (32, 36) were the drive's: step 13 re-opens P at the market and nothing brought them back to the bank, so they had only been green in runs without step 13. P is stood in the bank first now, and 12, 13, 28, 32 and 36 are green together.
  ⭐ **What the catch-up costs a boot**: 9 and 28 ms with nothing under way; 66 and 59 ms with a bill or an election in the legislature (60 and 45 of them that body's), in boots of 241 and 157 s.
  ⚠ Not driven: a guild's vote that ENDS during an outage. The harness gives a restarted world its wall clock back only after the boot, so nothing can fall due while it is down; the unit test holds that one.
  `test:near`: 14,417 green and one red, `forums.test` *fresh counts read only the replies after each read mark*: green alone (15 of 15). It stamps a reply before the mark and one after it, and here both fell in
  one millisecond (read in the test, not staged). Nothing of the review's touches it.
  The person's store (D168) took 359 writes and 526 reads by the middle of the full run, one or two trips each, where a snapshot carried them before.
- **D174 — #378: what each undeclared holder is (review; parked 7).** Fifteen kernel holders and thirteen of the packs' said nothing to a circle. Read one by one; the table and the reasons are in `sandbox.md` (*Sorting a new holder*). Seven are
  pure reference → `commons`: `ArchetypeCatalogue`, `AuthorshipProjection`, `BooksProjection`, `LawCatalogue`, `ProviderCatalogue`, `ReadingCatalogue`, and `Reading` (the class of the rows the last one hands out: a channel keeps nothing,
  and without it `analyze` reached the roster and was refused at the row). Four are plumbing → `infrastructure`: `CardRegistry`, `ForumSubscriptionRegistry`, `WikiRegistry`, `WikiRenderer`. Everything else says `place`: the location
  graph, the three standings, `ShipRegister`, and every pack registry, ledger and lane. ⚠ The packs' save **documents**, which the policy lets a circle write, so opening one to be read would have let a circle draw down a real water.
- **D175 — `standing` is readable in a circle (review; a values call).** It is the asker's own and nothing it reads can be written from there: a ledger line is saved before it is folded, and the save is refused. The reading that keeps a circle usable.
- **D176 — the edge speaks in one line (review).** Forty verbs could meet the boundary and each would have needed its own words, so the one routine that words a caught error (`CommandLogic.reportFailure`) knows the boundary's denial and a
  refused collection's write, inside a circle only, and says the new row `inside-circle`. A name that cannot be looked up across the edge says it too (it had printed the boundary's own text). The receipts are unchanged.
- **D177 — five leaks of memory kept later (review; D87's trap).** Found by following what each opened holder's callers remember: the renown pass, the reception window, the competence figures, the account's Compact pointer, and a singleton
  first asked for inside, which was stamped the circle's and refused to the field until a restart. Each is held before the memory moves, and each has a test that is red without it. The table is in `sandbox.md`.
- **D178 — the body worn in a circle is its player's account (review).** It answered none, so moderation keyed it as a guest and an account's mute did not hold for a channel line typed in there. Read off the line driving it, which
  code in a circle could already reach.
- **D179 — whom you met in there you have met (review).** `beliefs` is `pass`, so the rows did stay; the field body had read them before the crossing and did not know. It reads them again on the way out.
- **D180 — the census could not read a double quote (review).** `AppStore`, `JointCatalogue`, `OperationCatalogue` and `ProgramCatalogue` say `"commons"` and were never counted. The gate reads both now; counting those four is a rise the owner
  was not asked for, so it names them, and a fifth is counted. ⚠ With the owner: the true count is four more than the ceiling says.
- **D181 — the notice that somebody came or went names them as `who` does (review; owner, 2026-12-27: *"yes fix the entered the game line in this MR"*).** Four lines, one relay (`SocialLogic.relayPresence`): *entered the game*, *reconnected*,
  *left the game*, *disconnected*; contacts and groups are told by the same four. None is a look at a room, so all four take D167's rule by asking the reader's own roster row. D86 stands: who left is still read before their body goes. The roster
  card's rows were already D167's. ⚠ Somebody **seen** walking in or out of a room is a different line (movement), and keeps the look's rules. The words are unchanged. ⭐ The two arrivals had the opposite fault as well: the template wrote the name with nobody
  reading, so a reader was told the given name of somebody they had never met. A stranger reads as a stranger now, on all four.
- **D182 — what the drive found standing across the edge (review).** `circle.dirty`, six steps, green on a fresh world: some seventy lines typed inside. Reads of a person or an office outside, each now through `projectAcross`: whose account a
  body of record is (the founder's body in the world ended **every** permission asked in a circle), a committee's chart, a moderation seat, the press, a stream relay, whom somebody ignores, the owner's name on a thing. ⭐ And one the other
  way: one player in a circle ended every `goto` typed outside in the boundary's own error, because a search over rows asked the circle's room for its details before dropping it. A search leaves the other side out first now.
  ⚠ A circle's body carries no phone, so the wallet, the forums and a direct message answer *Nothing you carry reaches your line* in there: the shipped refusal, and a question for the owner whether it should carry one.
- **D183 — !939's checks on this branch's paths (review).** *Rolls:* this branch reads them by three more routes than master. `seatsOf`, `seatHolders` (so the rosters, the floor's count and the vote) and the hire and its end all ask
  `keepsRoll`; `membershipsOf` finds a seat by climbing from the group, so its answer is always the organization's own, and a test says so; the K9 keeper holds employment records and K16 the winners of elections, never a group's roll, and
  `committeeMembersOf` names candidates `holdsAuthority` still decides. *Press:* the person-side `mayPublish` (Q8) says only whether you hold a position anywhere; publish, edit and retract each ask the release's own publisher. *Input:* a frame
  is judged before it takes its turn in the socket's lane, so one held for an entry was judged already. ⭐ Two ways round: `notify` ordering a rule nobody had set stored it past both limits (master's too: the limit stands where a rule is stored
  now), and a full contact list would have thrown on the way out of a circle and kept its owner in there (what does not fit is left behind).

- **D184 — a counter came back from every restart with a second shelf (the record run; on master too, fixed).** `Stock.onCreate` stocks to par, and `StuffApi.singleton` then lays the record's goods down as
  well. The greengrocer's 48 bags and jars were 96 after one restart and 144 after two, the merchant's and the grocer's the same way, and a sign-in on Market Street waited for every one of them. A counter
  whose record stands is left bare for its record now (`Stock.restart.test.ts`; `retail.md`). A shelf already doubled is not put right: the nightly wipe does that on the box.
- **D185 — the campus farm hand watered and fed nothing (the record run; on master too, fixed).** `farms` typed `water wheat at the gate end`, and a phrase has had to be quoted since controller-liquidity, so every
  line was refused (the server log says it). She quotes the field's name.
- **D186 — a second window was told as *has reconnected* (the walk; on master too, fixed).** Whoever asked to hear of arrivals read it. Step 3 says nobody is told. The wire drive passed because its second
  window came inside the notice's sixty-second cap, a moment after a real return had been told; it asks before the drop now as well. The estate's touch and the roster's delta still run for the new window.
- **D187 — a command typed over a closed line says so (the harness, `GameConnection`).** *No dispatch-response within 30 s* read alike for a world that did not answer and a line that was shut, and `hiring.dirty` lost its
  clean-up to three of them. The message names the closed connection now.
- **D188 — the person's apps hear they can be reached at the end of the entry, and after whatever changes what tunes them (merge !933).** Master put both calls on `Avatar`; the entry is `PlayerMixin.enter` here, so git kept master's whole old `enter` in the conflict and
  a plain "ours" would have lost the call: an alarm that came due while somebody was away would have waited for their next act. It is after `flushHeld`, behind the same *have they gone* question as every other await there. The `noticeTuning` override stays on `Avatar`, where the app
  host is composed. Nothing else of !933's needed a new home: the calendar's own two hooks on `Avatar` and `PrimaryAvatar` are gone with it.
- **D189 — a far side must take an entry, and three of !933's suites crossed into a bare `Place` (merge !933).** `Footing`, `Footing.tread` and the horseshoe's stood nowhere anybody can enter since D12 of this build, so twelve cases failed with the crossing's own fault. They cross into a `Location`, as `Hazard.resolve`
  does. Every place that ships is one (no content changed). The record of whose glass it was is written after a lookup, which a real floor makes a little longer: the test waits for the row.
- **D190 — a clock's waits are two, and neither is a keeper (merge !933).** An hour of the game day is `WorldClockApi.at` with the thing as host, so it is in the heap, goes with its host, and is held while a hand is off stage; two due at one second fire in the order they were set. A span is real seconds: one Node timer
  that reads the wall clock again when it wakes, which is what the floor's closes do too. ⚠ Neither hears a test world's wall jump (nor did the floor's): a timer jumped over is told at the person's next act. The thing keeps each moment itself, so a restart, a dropped line and a missed week are answered from the entry.
- **D191 — `LawCatalogue` stays `commons` (merge !933; asks D174 again).** What a house rule may speak of is now found in the source, a constant beside whoever judges it. A player types nothing that changes it: a reader passes that same constant, and the map of words is filled from source files and
  from those constants. A place's rules are still read from saved documents alone (a document written in a circle is a real one, by the policy table, and the title gate governs it). The one new writer is `PackLogic`, after an install.
- **D192 — a sold-out size is said by the row after a restart, until the shelf is next filled (merge !933 with D184).** A counter whose record stands is not stocked as it is made, so the peoples its sizes are cut for are not stood by the stocking either. Each piece names its people and brings them with it (a constituent), so
  a piece on the shelf reads and sells by size at once; a line with nothing on it lists `1, 2, 3` where it would have read `1–3`. Nothing was changed for that.
- **D193 — three gates red on !933's own code, not raised (merge !933; with the owner).** `lint:host-branches`: `LineCarrier` 2, `Footing` 6, `Attired` 2, `Battery` 1, `Timekeeping` 1 (each allowed 0), `Wearable` 3 / 2, `Organism` 4 / 3. `lint:mixin-clusters`: `SizeChart` 2 / 1, `BodyPlan` 4 / 2, `AlarmClock` 2 / 1.
  `lint:set-scans`: `LawCatalogue.subjectWords` lists its own few words for an error. None is a read a keeper answers, nor a missing declaration. Two that were are fixed: the clock's and the calendar's `onRestored` did not chain, and `CompactLogic` had two groups of this build's own making (#378), which are its file's functions now.
  `lint:set-scans` lost the tailor's line, which master's own change had emptied.
- **D194 — nobody is let in until what the boot is standing up has stood (review; parked 5, owner 2026-12-28: *"okay yeah do it"*).** The rule is the one map `StuffApi.singleton` already keeps: a singleton whose establishment is under way. `StuffApi.settled` waits for all of them and what they bring up,
  until nothing has been under way for half a second (a hand is fetched a read after his room stands). No place is named, and none is asked for that the boot had not begun: the launch world's list came to the bar, Market Street's far end, the trade court and Saxonberg's post, eight things. It runs with the world closed and
  the clock held, before the listener, after the money audit and the floor's catch-up, so nobody acts in a room half laid down.
- **D195 — two minutes at most, a constant (review).** No boot limit is a setting, so this is not one. The wait took 27 to 30 s here, 56 on a first boot under load. Past it the doors open, the log names each late place, and `errors` tells its keeper; it goes on standing up. Who reads a longer boot: the page and `/healthz` say
  *booting* as before; after a planned stop the client asks every three seconds and never gives up; after a crash its backoff ends at a minute and a half, as before, at *Reconnect*; `update.sh` waits ten minutes and only reports; the follower's rollback is of a live reload and reads no boot. ⚠ The browser specs gave a server two
  minutes to answer; five now.
- **D196 — the goods are still laid down one at a time (review).** The record's positions are how a worn or a set-down thing finds what it was on, each move answers the next, and #305 is what an overlap would reopen. With the doors held nobody waits for it, so it was not tried.
- **D197 — the testbed's mare died of thirst between two steps of !933's drive (merge !933; the drive's, not this build's).** Unwatered her water is gone in some six game hours and she is dead between the twelfth and the eighteenth (a probe, every six hours). Her hoof is staged just before the restart, at the other end of the file, and the hours
  a wet floor takes to dry vary with the weather. The file knew it once (*a mare a longer run has lost to thirst has another of the row stand in*), and no one run of it on its own branch reached that step with her alive from the start. She is watered either side of each such wait now, and before the nights. Nothing in this build touches how a body thirsts.
- **D198 — a contract's row is changed only in its own turn, and money that follows a row moves after it (review; owner 2026-12-28: *"sure do it"*).** Seven writes saved a copy read earlier. Each is red on `7333412da5` and green now: a return paid twice, a note recovered twice, a repayment undone by a sale's share or by the horizon's read (which also
  wrote a paid loan in default), a discharge and a recovery both, a claim undone as its paper was first filed, an abandoned watch put back by a sample. `claimRecord` was the pattern and still is; under it `flipRecord` is the turn without the paper, so a watch's sample does not file a gig's paper again each sweep.
- **D199 — a crash between the mark and the money leaves the money where it was (review).** The ledger has no key that says a posting was made: `txId` is minted in the posting, nothing looks one up by what it was for. So the row settles first, a posting that fails opens it again, and a process that dies between the two leaves a settled row: a returning
  member unpaid, and findable (a settled `unclaimed` row with no `reclaimed` event), or a note's balance untaken, which the escheat then passes with the rest. The other order pays twice. A reason key on `bank_ledger` would close it and is a money change of its own.
- **D200 — two lines for a saved document, on `StoredDocument` (review).** `keeperTurns` outside, `writes` inside, so the survey's certain deadlocks (a keeper filing at its own key) cannot be written. More of the store took the inner one than was asked: the plain save and `enactLaw` too, so a save of a law as a bill enacts it is refused as stale and not
  lost. `DocumentLogic` holds no state now; its first line in `DeployNeed`'s suite went to `StoredDocument`.
- **D201 — a group's turn is its own path, not its folder's (review; departs from the survey, which wrote before D200).** `/guild/moderators/members` lies under a body and an organization, whose path is a floor's and a hire's turn; a folder key would have made a roll written inside either wait for itself. A rename takes both ends' turns, in path order.
- **D202 — what each exit does (review; #392).** One funnel ends every employment, and now ends with the leaving: the last act if they were on shift, then where any hand goes off shift. A dismissal, a quit (the unpaid hand's line said first, since they are gone after it) and a vacated seat alike. A house that closes lets nobody go. The hour pass keeps asking
  where the hours of one who has gone put them, so a restart does not stand them back at the counter. A player is not moved. Such a shift is not judged (D21 of sanitation's): it did not end, it was ended.
- **D203 — `lint:turns` reads two shapes and a closed list of 30 (review).** A census and its gate together. What gets past it is in `lint-family.md`; the one that matters is a save of a found row outside its turn, which no reading of one function can tell from a new row's.
- **D204 — our client's welcome is our client's (review).** `buildWelcomePayload` is on `SaxonbergClientMixin` with the four subscriptions it opens; `Player` hands it who has joined. It is public only because one mixin cannot call another's private, and it carries what a person was told, so it admits the person alone.
- **D205 — of !933's three red gates, five files are right and the rest stay listed (review; asks D193 again).** `host-branches`: `LineCarrier`, `Battery` and `Timekeeping` answer by a hook or ask the body that wears them; `Organism` lets `Cast` say there is one of them; `Wearable` asks what cloth it is once. Left: `Footing` 5 (was 6), `Attired` 2, each
  allowed 0. `mixin-clusters` as before: `SizeChart` 2 / 1, `BodyPlan` 4 / 2, `AlarmClock` 2 / 1, properties of a row that share nothing by nature. `set-scans`: `LawCatalogue.subjectWords`, one line. A fourth, of this branch's own (D194's `StuffApi.settled` listing what is late), is gone.
- **D206 — a job that ends mid-shift pays the hours stood (review; owner 2026-12-28: *"yes pay them for the hours"*).** `house dismiss` said "and paid up to now" and nobody paid. The one ending settles that house's open shift first, by the settle a sign-out and a death use (`leaveShift`, one house's; `leaveShifts` is each of them), then ends the
  record: dismissed, quit, vacated. D58's join is by house now, so a second ending or a death on its heels waits for the same wage, and a job already ended is not ended again (before, a quit after a dismissal rewrote it). A short house owes it on its book, and the dismissal then says only "is off the books". An unpaid hand has their say before
  the record ends, and one past what they will stand has quit by it. A settle that fails leaves them on shift, as a failed `clock off` does. The drilling outfit's own settle-then-dismiss, which nothing called, is deleted, and its payday claims the shift before it pays, or a hand let go during it was paid twice.
- **D207 — a keeper belongs to the class that declares it (finalize audit 3 #1, #6).** `KeptApi` asked the declaration in the caller's hand who may read, and found the keeper by name: a made-up one opened every account, seat and roll, from `eval` in a quarantined circle too. Now the registry looks for the very object among the statics of the caller's class, files the keeper under that class's module id and its name, and judges every call by a frozen copy taken then. First come takes nothing: two modules with one name keep two collections. Only the kernel's and a shipped pack's classes may keep one (a derived keeper hears of every member in the world), and a pack's `rebuild` and `keysOf` run as the pack. `eval` does not bind the Api. Cut with it: `audit(decl)` (the harness recounts by name) and the class mark's `held` half, which no shipped keeper used and which marked an unworked class quiet. `subject.byHome` is read by the catalogue that declares it.
- **D208 — a singleton first named inside a circle takes the world's STAMP, and nothing else of the world's (audit 3 #2, audit 1 #9; corrects D179's twin in `StuffApi`).** It was stood up as the system with the omni scope, so a class the visitor wrote, or a factory they passed, ran as nobody and outside the boundary. Whoever asked is now still acting and still inside. The cost, on purpose: a singleton the boundary keeps from a circle cannot be made from there; it is refused, nothing stands, and the first ask from outside makes it. `singletonSync` is closed to `eval`.
- **D209 — nobody is left between two bodies (audit 1 #2, #5).** The crossing is on file from its first step and the vessel before the first socket moves; a sign-out, a drop or an error at any await of the way in calls the entry off, or is answered by the vessel. The way out runs every step whatever became of the last. A body nobody is on when the crossing ends answers for whoever left it: that also ends the visit nobody came back to, whose field body used to stand in the world with no window running. Friends read *disconnected* then, when the circle's ten minutes are out, and not at the drop.
- **D210 — the line is asked, not the body (audit 1 #6, #7, #8).** An entry goes on only while ITS connection is on the body. *Has reconnected* is told of the first line back since a drop that was told (`returned` on the event), which corrects D186: two windows back from one blip counted two and told nobody. A socket that closed while its account was read makes no login.
- **D211 — what is sent says no more than what is printed (audit 1 #1, #3, #4, and the family).** Changed: `score`'s card of a hooded acquaintance; the came-and-went notice; the roster's key (a veiled row's is its own, so a veiled person's coming and going sends the list afresh); every reference in a `Scene`'s payload (speech, direct messages, the rest) and in a command's notes, named to its reader; a channel line that lets people go unnamed, and its ring; the reaction tally, which carried the author's id to every reader of an `--anon` line; a platform chatter's character, told only to who knows them, and to no overlay; the `name` field anybody may subscribe to. Left as printed on purpose: a naming channel's speaker, a channel's member list, a post's author, a group message's ring, a mention's candidates. Left as it is: a body's `stuffId` in a line about somebody present is the same with a hood on; what a click needs is an id that works. The phone's line menu offers no *Tell* for somebody you cannot name.
- **D212 — a lease ends last (audit 2 #1).** Empty the unit, box the goods, clear the records, drop the shell, and only then the row its grants are on. With nobody inside no landing is asked for at all. A good whose custody could not be recorded goes back where it stood. The circle a lease let somebody into is left when the parcel is retired, as it was when the grant was revoked.
- **D213 — the wipe tells every keeper (audit 2 #3, #2; audit 3 #8, #9).** Titles and leases are read again before the packs' titles are granted, or the grant found each standing and filed nothing. A derived relation forgets the unloaded, whose records are gone. An institution granted land while the others are being asked keeps its place on the list. ⚠ `ChattelRegistry`'s index of owners is no keeper and still outlives the wipe, as on master.
- **D214 — an enactment is finished once (audit 2 #4, #5).** The bill stays on the open list until its law is written, so the boot's catch-up finds one a crash cut short, with no walk over old bills. In a tie, who left is out of it: one left standing wins, none reopens nominations.
- **D215 — documents are heard by kind, rows by path (audit 3 #7, #10, #11).** `under` and `within` are template rows; `floor.seatHolder` rests on the kind `election`, which an install reports. The two transports' own deletes report too. `settled` in the three readers that asked `ready` then `value`; six rounds at most. `amend` on a row that is gone is refused (a forum entry: *no such entry*), and files nothing.
- **D216 — the two low ones of audit 1 (#10, #11).** #10 real, fixed: a fire is kept to the end of its turn with who was told, so a listener that names the object a moment later is owed it though somebody else had named it first. #11 real as read, not changed: a guest's reap destroys an untitled thing packed in a bag of their own. Nothing on the thing says whether it was found or came in the bag (the matches of a bought box are untitled too), and setting all of it down spills what D71 keeps together. It wants a mark at the taking; the owner's to ask for.
- **D217 — a gate that reads nothing fails (finalize audit 3 #3).** `ceiling-rises --lint` said *"nothing to replay"* and passed with no merge base, which is what CI's shallow clone gave it. It fails now (no checkout, a shallow one, no base, no scripts), and CI's `lint` job clones whole and fetches master. It replays merges as well, each against what its two sides say together: a side's own rises and falls added to where both began. Asked of every gate this branch added or changed, with the tree emptied and again with the packs gone: `lib-statics`, `mixin-order`, `thin-forwarder` and (packs gone) a dozen at a ceiling of 0 passed. The readers they share refuse an empty tree, and a ceiling above its count fails in `lib-statics` too.
- **D218 — a limit is found by what it is (audit 3 #4).** Every number and every list a gate's script declares counts, however written; 125 constants that let nothing off are named, each with what it is, in `ceiling-rises-data.txt`. Naming one that was counted is a rise, a new list in a gate that stood without it is a rise unless the commit took as many out of another, and a list of what a gate looks for rises when it SHRINKS. A test reads every literal list of every `check-*.ts`. What it cannot read is made by code, and all of that is lengths and sums of counted lists. ⚠ More lists need the owner's words than did, by decision: a content row's exemption in `check-location-classes`, `INDIVIDUAL_FIELDS`, `SLEEP_MIND_VERBS`.
- **D219 — set-scans sees the copy, the late map and the whole keeper (audit 3 #5).** Also a module map called `cache`, seven more ways to walk an array, and an `all*()` asked under any name of its holder; the accessor itself is no hit any more, its callers are. Not hits, by what they are: a vocabulary written once in the source, a map a function made for itself, a drain. Fixed because they should not walk: a locality, a spell, a recipe and a reading named by a player (`NameIndex`, new substrate: `lib/collections/`, the holder's side of `nameAmong`, held to it phrase by phrase); the disciplines read off the body, which every read of anybody's bands walked and copied the whole canon for; a trade's recipes; who is online in a place; the words of the house-rule subjects (that settles !933's `LawCatalogue` line); and `settleKinetics`, where a firing waited for every casting in the world and now waits for its own. Nineteen more sites stand and need a line: left red, with the owner (the table below D227).
- **D220 — the reporting half asks for the report after the write (audit 3, *gates on paper*).** A touch before it, one that may not run when the write did, a way out between them, a write under a local name, and a write in a class that stands on the declaring one are all found. No shipped writer was wrong. The one report behind a condition is the move funnel's, whose condition is the layer's own `quietFor`.
- **D221 — a broken hook chain is counted where it is (audit 3 #12).** One line a site, the same 69; the 26 witnesses are a list checked against the tree both ways. `ceiling-rises` admits a line told apart into parts that say no more. A `super` behind an `&&`, in a `catch`, or handed to somebody else is *sometimes* now.
- **D222 — a listed static says why IT is not its first parameter's (audit 3 #13).** All 316 lines rewritten from each method's signature and doc; 71 changed mandate too. Nothing moved: the one named, `StreamApi.programGate`, is a title check. The cohesion and host-branches baselines give no reasons at all, only numbers. In set-scans fifteen reasons were not true and are.
- **D223 — a law cites code that is there (audit 3 #14).** No gate read a `deliberation`. `lint:laws` does: fifteen citations named nothing, in ten laws (`Freshness.*` and `HeadSeed` among them), all corrected.
- **D224 — dead code out (audit 3 #15).** `LaneCatalogue.allLanes`, `WatercourseCatalogue.allReaches`, `GovernmentApi.listGovernments` with its catalogue read, and four found beside them: `NavigationApi.edgesIntoUnpublished`, `ShipRegister.entries`, `SpellCatalogue.spellsAtCell`. Tests that leaned on one ask a shipped read.
- **D225 — one document write is told twice, and stays so for now (audit 3's table).** `DocumentCatalogue.forget(paths)` is awaited and re-reads what a synchronous reader will ask next; `KeptApi.kindWritten` only marks a keeper stale. One goes when the catalogues are keepers: platform-shape-slate § Sweep-5.
- **D226 — what a wage did is said by the employment Api (settles `mixin-clusters` on `Employed`, D206).** `wageLine` read nothing of the worker. Not settled, each tried again: `SizeChart`, `BodyPlan`, `AlarmClock` (properties of one row that share nothing by nature; joining them would be for the gate) and `Footing` 5, `Attired` 2 (real branches: livestock have feet and no senses, and only some bodies hold things; the honest move is four hooks on `Creature` answered by `Actor` and `Carrying`, which is sweep-5's work and not a leftover).
- **D227 — who owns what movable is read again after the wipe (D211's leftover).** The same shape as the titles, the same place, before the titles are granted. The index is read from the rows first and emptied after, as D213 did for the extents.

  Run on these (2026-12-29): `platform-smoke` 10/10 on a fresh database; `test:near` 16,292 green and one red, a stand-in D205 had left
  behind, fixed and green alone (26 of 26); every gate that reads what moved, by name: green but the three in the table.

  **With the owner, after D217–D227 — every line or number that would have to go up:**

  | gate · file | now | needed | the reason |
  |---|---|---|---|
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/api/mixin.ts \| MixinApi.declaredPackMixins \| copy of declaredMixins \| LEGIT` | every mixin the packs declare, for the help and the wiki's index of them; a copy, so nobody edits the registry |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/api/stuff.ts \| StuffApi.settled \| spread pendingSingletons \| LEGIT` | the boot waits for every place being stood up, whatever they are; empty once the world stands |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/api/AttendantLogic.ts \| AttendantLogic.runLeaseSweep \| KeptApi.members(LEASED) \| sweep-5` | every counter with somebody at it asked whether they have gone idle; keep: each lease's idle deadline (KeptDeadlines) |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/api/BankingLogic.ts \| rewarmAccounts \| KeptApi.members(ACCOUNTS_BY_OWNER) \| LEGIT` | the wipe's re-read: every account the rows no longer hold is dropped |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/api/BankingLogic.ts \| accountTotals \| KeptApi.members(ACCOUNTS_BY_OWNER) \| LEGIT` | the conservation audit sums every account |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M3 \| packages/server/src/mud/platform/idea/api/FloorLogic.ts \| FloorLogic.docket \| this.allBills() \| LEGIT` | the docket lists every bill its body has filed, the settled ones too |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M3 \| packages/server/src/mud/platform/idea/api/LocomotionLogic.ts \| LocomotionLogic.eligibleModes \| this.allModes() \| LEGIT` | each of the realm's eleven ways of going asked of one body |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/api/PlayerLogic.ts \| PlayerLogic.connectedAvatars \| KeptApi.members(ONLINE) \| FP` | ACCESSOR: everybody online is the answer; each caller has its own line |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/catalogue/HelpCatalogue.ts \| HelpCatalogue.indexSlice \| topics.values() \| LEGIT` | the help index is every topic |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/catalogue/HelpCatalogue.ts \| HelpCatalogue.search \| topics.values() \| sweep-5` | bounded: a phrase looked for in every topic's text; the topics are the content's, not the players' |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/catalogue/HelpCatalogue.ts \| HelpCatalogue.typeaheadMatch \| topics.values() \| sweep-5` | bounded: the same topics, by title and keyword, at each keystroke; keep: an index of their words |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/catalogue/HelpCatalogue.ts \| HelpCatalogue.buildIndexes \| topics.values() \| LEGIT` | the build of the indexes the reads use |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/catalogue/RecipeCatalogue.ts \| RecipeCatalogue.keepIndexes \| KeptApi.members(BY_CAPABILITY) \| LEGIT` | a load of the recipes drops every one it no longer has |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/registry/AccessRegistry.ts \| AccessRegistry.homesWithReaders \| spread sharedHomes \| LEGIT` | the homes with a readers setting are the answer, a kept handful of all the homes |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M3 \| packages/server/src/mud/platform/idea/registry/LocationGraphRegistry.ts \| LocationGraphRegistry.graphView \| this.allNodes() \| LEGIT` | the view of the whole graph, made once a generation and kept |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M3 \| packages/server/src/mud/platform/idea/registry/LocationGraphRegistry.ts \| LocationGraphRegistry.checkGraph \| this.allNodes() \| LEGIT` | the unscoped check judges the whole graph; a scoped one reads its neighborhood |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M3 \| packages/server/src/mud/platform/idea/registry/LocationGraphRegistry.ts \| LocationGraphRegistry.sweepStaleGenerations \| this.allNodes() \| LEGIT` | the rebuild deletes every node it did not write |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/registry/ParcelRegistry.ts \| ParcelRegistry.institutionExtentsHeldBy \| KeptApi.members(INSTITUTIONS) \| sweep-5` | every institution holding land asked whether it admits one person; keep: from a person's authority to the institution (platform-shape-slate) |
  | `set-scans` · `set-scans-allowlist.txt` | no line | `M2 \| packages/server/src/mud/platform/idea/registry/ParcelRegistry.ts \| ParcelRegistry.rebuildIndex \| KeptApi.members(EXTENTS) \| LEGIT` | the rebuild, at boot and after the wipe, drops every extent the rows no longer hold |
  | `mixin-clusters` · `cohesion-baseline.txt` · `packages/server/src/mud/lib/slot/SizeChart.ts#SizeChart` | 1 (no line) | 2 | what sizes there are, and which of them a shop stocks: two facts of one chart |
  | `mixin-clusters` · `packages/server/src/mud/platform/idea/species/BodyPlan.ts#BodyPlan` | 2 | 4 | a row of independent facts: its height, its size chart, its parts, its voice |
  | `mixin-clusters` · `packages/server/src/mud/platform/thing/AlarmClock.ts#AlarmClock` | 1 (no line) | 2 | when it rings, and how loud |
  | `host-branches` · `host-branches-baseline.txt` · `packages/server/src/mud/lib/ground/Footing.ts` | 0 (no line) | 5 | a fall asks whether the body holds things (1), senses (2), and is *he* or *she* (2): livestock stand on feet and do none of it |
  | `host-branches` · `packages/server/src/mud/lib/slot/Attired.ts` | 0 (no line) | 2 | whose body it is: a person's is their own, an animal's its owner's |
  | `boundary-roles` · `COMMONS_CEILING` (D180, asked before) | 59, with four named beside it | 63, and `NEVER_COUNTED` deleted | the four always were commons; the census could not read a double quote |

- **D228 — food's edits go where the code is now, not where git would put them (merge !936, early).** Taken at `f7004a0689`, on
  `build/sweep-2-food` only. Eighty-two files changed on both sides. For each, our difference over theirs was compared with our difference over
  the merge base: 63 are the same line for line, and the other 19 were done by hand. Acid is in the growth law in `MaterialLogic`, and
  `MaterialApi.acidTerm` is the one reading of it, for what spoils food and for what makes you ill. A dose no recipe judges stops at *overdone* in `CraftingLogic`. What a mint puts on
  the gauge asks two numbers of `CraftingApi` (`wantedDoseS`, `scorchedAtS`), each stating its gate.
- **D229 — a recipe is found by everything its slots ask, and a build asks with everything in it (merge !936, early; D103, K11).** `BY_INPUT` is keyed by each word of a `oneOf` and by `recipe:<word>`;
  the narrowing before `matchBuild` is the union over every contribution of its category, its tags and what it is the making of. ⚠ The merge notes ask to leave a seasoning out. At their tip a pinch is no
  contribution at all (`Builds.takePinch` puts it in the heaviest food), so there is nothing to leave out, and the build still wants a slot for each thing. `recipeTaking` with no tool (a steep) asks by what is
  steeped and no longer walks every recipe.
- **D230 — nothing of food's reaches a keeper, an event or a queue (merge !936, early).** Read for each: no targeted event is fired or heard, no saved row is written outside its writer (`Chattel.setOutBy` goes through
  `ChattelApi.release`), no private queue, no roster walk. Both new catalogues state `commons`. The names people see come from the scene and `describeFor`; `diet`'s refusal says the word that was typed. `NameIndex`
  still holds with their new plurals (*knives*, *tomatoes* begin as the singular does).
- **D231 — `Material` is left as the two builds made it (merge !936, early; the owner's to choose).** Eight members in question, two of them true of every material. The page was written for the owner, with three ways out.
- **D232 — what the gates say of food's own code is listed, not raised (merge !936, early).** In the table under *Merges from master*.

## Host placement

| thing | host | what composing it claims | hosts that answer yes |
|---|---|---|---|
| `PlayerMixin` | `Avatar` (abstract root) | every body a player wears has a session's life | 3 of 3 (primary, shade, holodeck) |
| **H1** autosave on `PlayerMixin` — **ruled: `PrimaryAvatar`** | same | every played body saves on a timer | **1 of 3** — `ShadeAvatar` and `SandboxAvatar` override `startAutoSave` to a no-op. The requirements place it here by name; the alternative is `PrimaryAvatar` |
| **H2** `parked` on `PlayerMixin` — **ruled: `PrimaryAvatar`** | same | every played body can be parked | **1 of 3 certain** (the field body); a vessel is never parked; a shade only if a shade may enter a circle |
| **H3** `getRoutingRules` on `HasInteractive` | `Avatar` family + `Login` | anything with a socket routes messages to feeds | **3 of 4 classes** — `Login` has no rules and would answer empty. The alternative is `PlayerMixin` |
| **H4** `isHeldAbsent()` on `Character` | every person | a person can be held absent | players only; every NPC answers `false`. The requirements rule this ("an NPC's linkdead freeze: never"); listed so the owner sees the share |
| **H5** `canEnter` / `onEntered` / `onExited` defaults on `Exitable` | every place and exitable vessel | a place may refuse or witness an entry | 2 / 6 / 4 implementing files of all exitable classes; same shape as the shipped `canExit` default |
| `onTraversed` default on `Mobile` | every mover | a mover witnesses its crossing | every breathing body (Respiration) and every cartographer |
| message send / handle on `HasInteractive` | 4 classes | a socket holder delivers frames to its connections | 4 of 4 (`Login` has the duplicate today) |
| arrival look / introduce on `Focused` | `ShelledCharacter` → the avatar family | a focused command giver looks when it arrives | 3 of 3 |
| `touch` in `HasInteractive`'s three mutators and `Containable.setContainer` | every socket holder; every containable | nothing: a report, not a capability. A class no declaration draws from costs one map lookup | n/a |
| `KeptDeclaration` statics | the logic, registry, catalogue or mixin that answers the read | — | — |

No guard re-narrows a host in this plan. H1–H3 are quiet-no shapes the requirements wrote down; **each is put to the
owner at the once-over, and `/build` does not start on an unanswered one.**

## Review questions

- **P1** — *New substrate*, above. Generalized and gone: the roster memo, the business cache, the avatar maps, the
  global clusters ceiling.
- **P2** — *Host placement*; five flags.
- **P3** — a non-speaking destination throws (D12); a declaration's reader that is not admitted is denied by the
  gate, never answered empty; a keeper read before its first rebuild rebuilds, it does not answer empty.
- **P4** — both hook probes are deleted; pack catalogues are invalidated through the layer's `rows` feed.
- **P5** — no controller gains a decision. `WhoController` loses its per-row origin scan to `PlayerMixin`.
- **P6** — one persisted field is added: the roll stamp on a ranked vote record (D16), collection `documents`,
  written once at close, absent on every vote that is not ranked or not yet closed; it mirrors `standing_ledger` as
  of an instant and so cannot go stale. W10 confirms both collections' `reset:` agree before writing it. No keeper
  is persisted: each rebuilds.
- **P7** — keepers enroll on first read; K16 and K17 fill one key on its first read. No boot entry is added.
- **P10** — no new metadata. **P11** — no caller branches on a destination. **P12** — `touch` / `forget` / `set` /
  `drop` name acts nothing else does; moved members keep their names. **P13** — the member table; `Avatar` gains
  nothing.
- **P16** — the gaps table at the top.
- **P17** — no new event (the owner struck `PlayerConnectionJoined`, PG3). The
  layer itself adds none: it is called directly, and the shadow fix fires an event that already exists, keyed to its
  host.
- **P18, P20** — no value moves off a row. **P19** — the Access three-tier shape is copied for its reason (D1).
  **P21** — the session is a mixin. **P22** — no shim: a stale snapshot field name is cleared by the nightly
  `holder_snapshots` wipe; W6a keeps every persisted field's name. **P23, P25, P27, P29, P31, P37** — not
  applicable: no carve-out, table, outside input, authorable substrate, person field or premises rule is added.
  **P24** — D16; `KeptApi.set` changes one entry. **P26** — no file a test builds a path to is moved; `Player.ts`
  is new. **P28** — "online" has three producers (own sockets, a connected vessel, K1's slot) and each touches K2.
  **P30** — `sendMessage` on `HasInteractive` keeps sending to every connection, as today; nothing connection-only
  is re-routed. **P32** — a restart loses every keeper; each rebuilds on first read, and step 39 reads them after
  one. **P33** — no private record is added.
- **P34–P36** — per read, in the K/I/Q tables: the declaring class is the owner, *kept by* is the event, and each
  read is one bucket or one indexed query.

## Convention conformance

American English. No new module category; `lib/collections/` already exists. Module scope declares (declarations
are `static readonly`). The import boundary: `lib/connection/Player.ts` reaches logic only through Apis. Api ↔ Logic
split kept for `KeptApi`. Inter-Stuff contract: methods only; no `#` on mixin state. Persisted fields stay public.
`Mixins.Player` is added to `lib/mixin.ts` (`lint:mixin-names`). Gates this build must pass: the whole family, and
by name `lint:gates`, `lint:world-scan`, `lint:whole-table`, `lint:object-verbs`, `lint:thin-forwarder`,
`lint:lib-statics`, `lint:mixin-clusters`, `lint:mixin-shadows`, `lint:mixin-names`, `lint:duck-typing` (falls),
`lint:schema` (after `pnpm gen:schema`), `lint:imports`, `lint:module-scope`, `lint:api-gates`,
`lint:stuff-surface`, `lint:soak-drives`, and the seven new ones.

## The ten guards

Each is census-then-ratchet with a positive fixture (the classifier is seen to find the shipped shape), a test that
asserts the invariant and never the number, and fix text that says *the owner is the object whose state changes;
name the event that keeps the read current* (lint-family ratchet lesson 5).

| G | gate | rule | baseline |
|---|---|---|---|
| G1 | `lint:set-scans` (new, TS AST) | M1 world sweeps, M1b root globs, M2 kept-map enumeration, M2c connections, M3 `all*`/`list*`, M4 array fields, as the scan census § Step 3 drafts them. A hit passes only inside a declaration's `rebuild`, or with a line in `scripts/set-scans-allowlist.txt`: `rule \| file \| enclosing function \| source \| verdict \| reason`. Keyed without line numbers. Verdicts: `LEGIT` (broadcast, boot warm, admin, reset, test, pack install), `FP`, `sweep-5`, and `sweep-2`, which the gate refuses from W11 on | per site: M1 57, M1b 6, M2 71, M2c 8, M3 31, M4 6 (re-measured in W0) |
| G2 | same script | D1 empty filter, D2 a filter whose keys start no index declared in `schema/<collection>.yaml`, D3 dynamic filter, D4 document-tree reads, D5 index-defeating regex. The script parses the schema docs itself | per site: D1 ~34, D2 23, D3 14, D4 33; D5 measured |
| G3 | `lint:mixin-clusters`, widened | the same co-use classifier over every exported class in the kernel and pack `src/`; `scripts/cohesion-baseline.txt` holds `file#Class = groups`. Unlisted means one group; a listed class may fall | per class, measured in W11 (the audit's LCOM4 found 98) |
| G4 | `lint:host-branches` (new) | inside a mixin factory's class in `lib/`: `MixinApi.is<X>(…)` or `instanceof` whose subject is `this` or an alias of it; and any `instanceof` in `lib/` whose class is imported from `platform/` (#384) | per file |
| G5 | `lint:kernel-content` (new) | string literals in kernel `lib/` equal to a material tag any shipped material row states, a `trade-*` pack name, or a path under `/trade/`, `/world/`, `/stuff/`. The vocabulary is read from the content rows at lint time | per file |
| G6 | `lint:lib-statics` | `@internal` statics count toward the ceiling; a tag is read only as `@internal — <reason>`; an unreasoned tag on a public method of a `Stuff` or mixin class fails | 327 + the tally (185 at audit), then minus the seven classes |
| G7 | `lint:hook-chains` (new) | every override of a witness `@hook` (`onDestruct`, `onCreate`, `onRestored`, `onLinkdead`, …, read from the canonical declarations) contains `super.<name>(`; a `Base.prototype` probe does not count; a `typeof x[hook] === 'function'` hook caller is counted | `onDestruct` 0; others per hook; hook callers 1 (`containment.ts`) |
| G8 | `lint:logic-state` (new) | a class extending `ApiLogic` has no mutable instance field and its file no module-level mutable binding; an `api/*.ts` class has no mutable `static`. `static readonly` declarations pass | per file (≈ 201 + 107 by grep; measured in W1) |
| G9 | `lint:payload-folds` (new) | counts `BulkPayload` fields with no arm in the pour's blend. Prints; always exits 0 until sweep-4 | count only |
| G10 | `scripts/ceiling-rises.mjs`, run by `.githooks/pre-commit`, a new `.githooks/commit-msg`, and `lint:ceiling-rises` | a **rise** is a `*_CEILING` constant whose number grew, a baseline line whose number grew, or a line added to an allowlist or baseline file. A commit with a rise may stage only gate files and must carry a line `Owner: "<quote>"`. In a merge, a value rises only if it exceeds both parents'. The lint replays the rule over every non-merge commit since the merge base, so an uninstalled hook does not dodge it | — |

Also in W11, from #383's gate-level list: `check-object-verbs` exempts per `file#method` with a reason and pins the
63 object-first statics under formerly exempt classes; `check-thin-forwarder` follows one hop into the logic and its
`Impl`; `RegistryWideReaders` is pinned at its new size. `docs/review-questions.md` P13 and B1 and the build skill's
wave doctrine gain the slate's four patterns and the owner's shape test.

## Waves

Each wave ends at one commit (plus a separate commit for any ceiling move), passes `pnpm test:near`, the touched
packs' vitest and the gates named, and is landable alone. **Stage B waves touch files a sibling build edits: before
each, fetch; if a sibling has merged, merge `origin/master` into this branch, read what it brings, and re-run
`test:near`.** Stage B is ordered least-contended first. The full suite runs once, at code-complete.

### Stage A — files no sibling touches

- **W0 — measure, and lock the door.** (a) A timing probe of character select after a restart, for a keyed warren
  room and for a ship: per-await timings through `Login.playCharacter` → `loadAvatarForUser` → `materialize` →
  `restorePlacement` → `enter`, recorded in this plan under *Drive record* (also settles #68). (b) G10.
  (c) `lint:set-scans` with G1 and G2, and the allowlist seeded from the scan census (every non-FP row, with its
  verdict). *Acceptance:* the gate fails on a fixture of each rule; a commit that raises a ceiling beside another
  file is refused.
  ✅ **Done (build W0).** Probe recorded under *Drive record § W0 probe*: both places are already under 5 s after a
  restart (dorm 2.4 s, ship 0.34 s server-side); the one large await is the warren's `admitFor` (D19). `lint:set-scans`
  (427 reads, 274 not FP) and G10 (`ceiling-rises.mjs` in both hooks + `lint:ceiling-rises`) landed with positive
  fixtures; the allowlist is seeded with the census's verdicts (D17, D18).
- **W1 — the layer.** N1–N4, the funnels in `api/stuff.ts`, `PersistableLogic`, the template and document write
  funnels and `Containable.setContainer`; the dormancy predicate on `PersistableMixin` (D6); `audit()`; the D5
  clause in `lint:set-scans`; G8 at its measured baseline; `docs/subsystems/kept-collections.md`. Unit tests: each
  storage class; each feed; a reload of a logic and of the registry; a dormant vs a destroyed member; a write that
  skips `touch` fails the gate. *Acceptance:* no keeper is declared yet and nothing reads differently.
  ✅ **Done (build W1).** `KeptApi` → `KeptLogic` → `KeptRegistry`, `KeptIndex` / `KeptDeadlines` (+ `WarmedIndex`
  for values), the funnels (five create tails, restore, go-live, unregister, `setContainer`, `DomainHook`,
  `DocumentLogic`), `PersistableMixin.hasStandingRecord()` shared with `Container`, the D5 check, G8 at 277, and
  `docs/subsystems/kept-collections.md`. The surprise was risk 1: the tiers cost 12–37 % on create and move, so the
  "one lookup" is a mark on the class read before any gate (D20); and `StuffApi` reaches the layer through a wiring
  seam (D26). No keeper is declared. World boot (twice, `platform-smoke` on 2019, 10–16 min): 9/10; the red step
  (`chat list` expects `/platform/help`) is red at the merge point by content — `saxonberg`'s help subject sits at
  `/world/saxonberg/post/channels/help` there and nothing ships `/platform/help` — so it is a stale smoke
  assertion, not W1's; no kept or security error in the server log. ⚠ **Owed to the
  `/finalize` sweep:** the CLAUDE.md map line for `kept-collections.md`.
- **W2 — the database half.** I2, I3, I5, I6, I7, Q1, Q4, K14; `pnpm gen:schema`; the sibling guard of #264
  (`ChattelLogic.handsTitle`, `:334`, admits `undefined`). *Drive:* 28, 29, 26, 33, 36.
  ✅ **Done (build W2).** Seven indexes (108 built at boot, was 101), every W2 query `explain`ed IXSCAN on the booted
  world; Q1 is the saved row's neighborhood (D29); K14 is one written index over extents plus the title-holding
  institutions (D27), and `extentsHeldBy` split into a keyed `extentsOwnedBy` and an institution walk whose residual
  is named, not hidden (D28). Surprise: a `$type` partial unique index is never chosen for an equality (D30). 18
  allowlist lines deleted, 2 re-verdicted `LEGIT`; `lint:api-gates` 1530 → 1529. World boot: 9/10 (the stale
  `/platform/help` step only).
- **W3 — caches and small keepers.** The five-cache table but the online maps; K5; Q10; #156 (`Bonded.canEvict`
  returns a `VetoResult`); `HeadSeed` → `HerdRegistry`. *Drive:* 27, 32, 25's pet half, pets.
  ✅ **Done (build W3).** K5 (`attendant.leased`, derived, the point reports its own queue/lease writes) and Q10
  (`magic.decoyKinds`, rows under `/`, seeded by the item) landed, swapping the attendant and magic
  `RegistryWideReaders` pairs for the layer's `rebuild` (13 → 12); shadows and an imposed disguise fire
  `ShadowChangedEvent`; the modality maps are gone; the grid and drainage keep their ROWS (D33, a new `within` feed,
  D32); `HasLine` re-finds the works; #156; `HeadSeed` → `HerdRegistry` (D37). Surprise: a registry dropped by
  `clearAll` left classes marked quiet forever (D31).
- **W4 — `@internal`, the uncontended four, and three census gates.** `Freshness`, `CombatNarration`,
  `ArchiveEvent` (D14); `combatant.moraleBand()` and `material.servingKgOf()`; G4, G5, G9. *Acceptance:* each moved
  static's callers compile against the Api; the three packs that call `Freshness` pass their own vitest.
  ✅ **Done (build W4), with `CombatNarration` carried to W9 (D40).** `Freshness`'s model is on `MaterialApi` →
  `MaterialLogic` (D41; `nowSeconds` stays, D44), the serving and the water activity are the material's own reads
  (D42), `ArchiveEvent` keeps only `newest` (D39, an owner call on a re-keyed allowlist line), `CombatApi.moraleBand`
  is gone for `combatant.moraleBand()`. G4 (882 / 156 files), G5 (80 / 33) and G9 (24 of 38, count only) landed with
  their baselines and fixtures (D43); `lint:lib-statics` 327 → 321, `lint:api-gates` 1528 → 1525. Surprise: a new
  import in `Contaminable.ts` broke module load for every bootstrapped suite (D44), found only by running them.
- **W5 — the socket half and teardown.** `sendMessage` / `handleMessage` / `handleEnvelope` / `getRoutingRules`
  onto `HasInteractive` with `Avatar` and `Login` still overriding (deleted in W6a); D10's direct calls in
  `#destructCore` and the `canDestruct` terminal; the arrival pair onto `Focused` with `Mobile` forwarding until
  W6b; D12's defaults on `Exitable`; G7 pinned at census.
  ✅ **Done (build W5), with the delivery trio held for the owner (D45).** `Stuff.canDestruct` terminal and direct
  destruct hooks (D10); the arrival look on `FocusedMixin` with every caller narrowed now (D46; the introduce stays,
  D47); D12's defaults on `Exitable` + `Mobile.onTraversed`, and `callTraverseHook` deleted (D48); `getRoutingRules`
  on `HasInteractive`; G7 at 72 sites (D49). Surprise: a same-name default on Mobile is a mixin shadow, so a
  "forwarding" seam was not available. World boot (`reset:db`, 2019, 10.5 min): `platform-smoke` 9/10 (the stale
  `/platform/help` step); `identity-kernel` green; `avatar-family` 6/7 — step 4 (the circle door's `cockpit` says
  *went-wrong*: `LaborLogic.played` → `accountOfBody` → `getUser()` denied across the sandbox boundary) is red on
  master in a fresh world, issue #378, and no file on that path is touched by this branch.

### Stage B — shared files

- **W6a — the session, a pure move.** `PlayerMixin` as the member table says; `Avatar` shrinks; `Login`'s handlers
  go. No behavior change. *Acceptance:* `avatar-family`, `identity-kernel`, `sleep`, `stream-arrival` wire files
  as on master; `lint:mixin-shadows` unchanged.
  ✅ **Done (build W6a, `bad16ed135`), the delivery trio still held (D45).** `PlayerMixin` (D52–D55; parking and the
  autosave setting stay on `Avatar`, D50/D51 by the owner); `Avatar.ts` 2554 → 1491. tsc clean; `mixin-shadows` 50/50,
  `reachability` / `self-contributions` unchanged. World (`reset:db`, 2019): `platform-smoke` 9/10 (the stale
  `/platform/help` step), `identity-kernel` green, `avatar-family` 5/6 (step 4, #378), `stream-arrival` 8/9 (step 7's
  `apps install … on phone` is stale since the Exchange, f9354d7b6f), `sleep` 16/20 — 15 and 16 load timeouts that pass
  alone, 19 red at the merge point too (proven: the merge point's sources, the same world; it then PASSED in the D56
  run, so it is timing — a restart under load against the one-hour blip), 10 **UNPROVEN** (red in both runs, never
  run at the merge point; it reads `cold`, which the drive's own step 11 comment names) — owed to W12 with sleep 17.
  `forums.test.ts`'s fresh-counts case is a same-millisecond flake (passes 3/3 on re-run).
  **Then the trio (D56, `c0dc17fa45`) and D39 (D57):** tsc clean; 41 suites (connection, character, message, Avatar,
  Login, archive, sandbox) green; `mixin-shadows` 50/50, `mixin-order`, `set-scans`, `hook-chains` 72 green. One world
  (`reset:db`, 2019): `avatar-family` 5/6 (#378), `identity-kernel` green, `stream-arrival` 8/9 (step 7), `sleep` 18/20
  — 10 (as above) and 12, a 30 s `look` timeout at load ~17 that passes alone (81 s). Owner rulings G10′ and SS′:
  `38e2be758e` + `6a79c5cc72` (D57), `cc7e8b3938`.
- **W6b — the person, the shell, Mobile.** Body state to `Character` / `Respiration` / `Contacts` / `Comms`; shell
  members; `callTraverseHook` deleted and the arrival pair off `Mobile`; `super.onDestruct()` in `Avatar`,
  `Employed`, `Behaved`; G7's `onDestruct` to zero. *Drive:* 9, 10, 30.
  ✅ **Done (build W6b, `c4f572c508`, `73d8adc163`, `0386fc4a53`), after the culture-language merge (§ Time to merge).** Body state,
  the message layers and `teachOnce` home (D61–D65); D12's throw (D60); every layer of a player tears down (G7's
  `onDestruct` 3 → 0). Surprise: the chain alone would have paid a leaving hand twice and a dead one for the whole
  time dead (D58, D59) — both proven by a test that fails without the fix. `Avatar.ts` 1485 → 1364, `Mobile.ts`
  898 → 911, `Player.ts` 1166 → 1183. tsc clean; 473 server suites (5 fixture files repaired), the seven packs that
  cross exits, `test:near`. World (`reset:db`, 2019): `platform-smoke` 9/10 (the stale `/platform/help` step),
  `identity-kernel` green, `avatar-family` 5/6 (step 4, #378), `hiring.dirty` 19/19, `sleep.dirty` 1–8 and 17 green,
  and `sweep-2.dirty` begun with this wave's steps — 9, 10, 10's death and 30, all green (the death step timed out
  once at 300 s under load ~26 on its clock jumps, shortened and re-run alone: 117 s). `test:near`: two reds, the
  known soak-drives and `mixin-clusters` (D65, fixed).
- **W6c — the session's bugs.** #158 (the `admitWhile` gate at `Creature.ts:849–855` against the nested owner
  frame on re-login: reproduce first), #131 (the first command, across the Login → body handoff, is held and run,
  not dropped), #64 (no send to a body destroyed during `enter`), #48 (a guest's gear returned or kept by the same
  dormancy rule a player's is, at `Avatar.onLinkdead`'s guest reap and `Container.ts:917`), #373 (a content fault at
  arrival is that room's shipped refusal plus a diagnostic), #190 (`Session.signOut()` in
  `packages/wire/src/harness/session.ts`). *Drive:* 6, 7, 8.
  ✅ **Done (build W6c, `e74c744c70`, `2c62c14e26`).** All six reproduced and fixed (D67–D73), plus one on #158's ground (D68: a
  sign-in inside a leaving's write read the record a save earlier) and two gates the branch had left red (D74). Each fix
  has a test that fails without it: ten unit tests, and steps 6, 7, 8 and a #373 step, all four red in a world booted
  without the fixes. (Step 6 is red there on #64's lines only: a player's own re-login no longer hits #158, D67.) tsc
  clean; 176 bootstrapped suites; `test:near` 1144 files green, two red: `check-soak-drives` (until W12) and a hook
  timeout at load 22 that passes alone. World (`reset:db`, 2019): `platform-smoke` 9/10 (the stale `/platform/help`
  step), `identity-kernel`, `avatar-family` 5/6 (step 4, #378), `hiring.dirty` 19/19, `sleep.dirty` 1–8 and 17,
  `sweep-2.dirty` 8/8 (step 6 re-run once: its own check compared a body's shiver beside its kit). For W7: a player whose line drops WHILE `enter` runs is marked in session after the drop (the grace
  is cancelled with nobody on the line), so the body stands until its next sign-in — found by reading, not driven;
  who-is-online's keeper hears both events in that order.
- **W7 — who is online.** K1, K2, K3, K4, Q6, Q7, Q11; every consumer in the census
  moved; `PresenceLogic`'s and `StandingApi`'s subscription handles off the singletons (held by `PresenceRelay`,
  which already arms them, and by a standings Idea); (K10 not built — PG2.) *Drive:* 1–5, 11, 31, 4, 39.
  ✅ **Done (build W7, `e6c86ffcc2`, `6fb435b4b6` + the sign-out line and the drive).** K1–K4, Q6, Q7, Q11 and every consumer (D75–D84). `lint:set-scans` lines 421 → 400, of
  them `sweep-2` 49 → 33; `lint:logic-state` baseline 275 → 263, `SocialLogic` green again. Surprise: a tick's own
  timer was refused by the gate its reads now carry (D85), seen only by booting. Each keeper's test recounts it, and fails
  with any one of its writes removed. `test:near` 1246 files: `check-soak-drives` (until W12), and two that pass alone (a
  same-millisecond forums flake, a 5 s timeout under load). World (`reset:db`, 2019): `platform-smoke` 9/10 (the stale
  `/platform/help` step), `identity-kernel` green, `avatar-family` 5/6 (step 4, #378), `stream-arrival` 8/9 (step 7),
  `forums` all green, `hiring.dirty` 19/19, `sweep-2.dirty` 13/13, `court.dirty` 14/18: 11, 12 and 16 follow from one line no
  source says any more (*Open polls:*), and 13's last check tells two polls apart by a number paths made per-parent — W10
  reads that file. ⚠ #378 is wider than its title: EVERY command inside a circle ends in an error, `go out` with it, so a
  player who steps in can leave only by signing out. Not this wave's path (`LaborLogic.played`), not fixed.
- **W8 — character select (#303, #68).** D13, in the order the probe ranks. *Acceptance:* under 5 s for both
  places on the wire box; step 40's light. *Drive:* 38, 40.
  ✅ **Done (build W8).** The cut D13b, because the pick really waited for the lobby, the corridor and the lane (D89): the
  parts that are not the player's own place went from 3.7–8.0 s cold to 0.2–0.5 s. After a restart, with the world awake:
  a dorm room 2.1–3.0 s, a Hinkley house 4.5 s, a ship's deck 1.1 s (`zone-instancing.dirty` step 11 = drive 38 and 40).
  NOT under 5 s in the first minutes after the doors open (D92, parked). #378's way out (D87), `who`'s order (D88), the
  sailor in the hold (D91). Surprise: the wave's own drive showed that most verbs still fail inside a circle.
- **W9 — work and money.** K6, K7, K8, K9, K11, I4, Q2 (hires, claims), Q3; #392 (`issueHouseCardImpl` moves below
  the terminal check at `EmploymentLogic.ts:2911`); `ThermalDose`, `ContractRecord`, `AccountBalance` statics;
  `Organization.label()`, `member.getActivePartyPath()`. *Drive:* 12, 13, 14, 21–24.
  ✅ **Done (build W9).** K6–K9, K11, I4, Q2's hires and receipts, Q3, #392 (D96–D109). The accounts are kept with one writer;
  who works where, what a house operates and what it is called are kept; a fight is told by the logic that runs it. Drive
  12, 13, 14, 21–24 green, and money and work read back after a restart. The box takes it with a database reset
  (`deploy/needs/build-sweep-2.yaml`). Surprise: a rebuild nobody awaits could stop the server (D108).
- **W10 — the realm.** I1 (merge with front-page's `users.yaml` text), K12, K13, K15 + D16 (#319), K16, K17, K18,
  Q2 (cases, bills), Q5, Q8, Q9; the moderation queue and log page in the database where the census's rows allow
  without changing the page. *Drive:* 15–20, 33–35, 37.
  ✅ **W10a, the first half, done.** I1, K15 + D16 (#319), K16, Q2, Q8, Q9 (D110–D116). `lint:set-scans`' `sweep-2` lines
  25 → 14. The account behind a character is one keyed read; a house's roll reads who is on it; a seat's holder is kept by its
  election records; open cases and open bills are found by their cards. `floor.dirty` 11/18 and `court.dirty` 14/18, red at
  exactly master's steps. The box takes it with the same database reset (a bill filed before has no `open`). W10b: K12, K13,
  K17, K18, Q5, the recall cap and the moderation pages.
  `sweep-2.dirty` on a fresh world at box load 15–26: 15, 16, 18 and 37 green, and 19 and 20 on a second one with a bare restart
  in 39's place (seated 70 % to 30 % by a roll of three, read when one was left on it); 10 and its death red on a 30 s dispatch timeout,
  and 39 with them (it expects the hand that step kills to be dead); 24 wants a world whose clock no other drive has run on.
  The merge of build/front-page (!927) moved the closes to the wall clock, as this wave's note asked: D117–D123.
  ✅ **W10b, the second half, done.** K12, K13, K17, K18, Q5, the recall cap, the active members, the moderation queue
  (D124–D134). `lint:set-scans` has no `sweep-2` line left (17 lines fewer than this half began with), and
  a clock line and a card line marked for later went with them. What is due is a heap, held to the walk it replaced by
  random schedules, line for line. Steps 33, 34 and 35 are in the drive; 24 is settled where it stands. Surprise: the founder of
  the drive starved to death half way, and everything after it was done by a shade who knew nobody (D134).
  Drives, fresh databases: `sweep-2.dirty` twice end to end, 25 of 26 each time; 16 red both times for D134's reason, green with
  the founder fed. `hiring.dirty` 21/21, `sleep.dirty` 1–8 and 17, `forums` 56/56, `blood-economy`'s window. `cms.dirty` 14/21: the
  seven want the API reference built (`pnpm docs`), which this worktree has not. `moderation-go-live.dirty`: 6 wants the
  automod dials step 37 raises (green on the world that had restarted since); 12 types `wave`, a bare word that has been no emote
  since species, so the drive is stale (W12).
- **W11 — the guards close.** G3, G6 (its re-base is its own commit, quoting the owner), the `check-object-verbs`
  and `check-thin-forwarder` changes, `RegistryWideReaders` pinned; `lint:set-scans` refuses `sweep-2` verdicts; the
  docs (P13, B1, the build skill's wave doctrine, `docs/lint-family.md` rows for the gates).
  ✅ **Done (build W11).** D135–D144. Every gate was tried as a hurried agent would try it. All but one of the reds from master are fixed in the
  code or were never branches; one waits on the owner (parked 8). Wire, a fresh database each: `forums` 56/56; `platform-smoke` 9/10
  (`chat list`, red on master); `paths.dirty` 44 of 47. Its 18 and 19 want `WIRE_EXTRA_PACKS`, which this run did not give; 36 is red on one line
  and is **owed to W12**: *government* on Market Street had no local-law line for a character who had lived through step 31's day jumps. The same
  line is there for a new character, and for one who signs out elsewhere and in again there (a probe, seven of seven), and step 40 reads it. The likely
  cause is D134's (she starved, and a shade was asked), and that is not proven. `test:near` 14,443 green, two red: `lint:soak-drives`
  (known, W12) and `lint:wire-content`, on the probe's own file, green with it gone. It took 54 min beside the drive and two sibling builds.
  ⭐ **`CLAUDE.md` is owed these lines at `/finalize`:** (a) the documentation-map line for `kept-collections.md` (W1); (b) § The lint family's
  *"`@internal` is never the answer to a ceiling … the gate now counts them"* was false from the day it was written and is true only since W11: say *every
  tagged static counts, and a tag must say why*; (c) *"48 files, one per collection"* and *"grown to 48"*: there are 43; (d) the `lint:object-verbs`
  sentence (*"drove it to 0"*) may add that each static the mandates keep has a line of its own; (e) in § Go Through the API Layer, a row: a
  queue of a logic's own to order writes to one record → `row.amend(…)` / `DocumentApi.keptTurns(kind)`; (f) in § Module Categories or the lint section, one
  sentence for the interface-shape test, pointing at lint-family; (g) in § The lint family, that a gate which reads nothing fails, and that every
  number or list in a gate's script is a limit unless `ceiling-rises-data.txt` names it (D217, D218); (h) in § Go Through the API Layer, a row: a catalogue's
  whole cache handed to `GrammarApi.nameAmong` → a `NameIndex` it keeps (D219).
- **W12 — the drive.** `packages/wire/tests/sweep-2.dirty.wire.test.ts` (blocking),
  `packages/wire/tests/sweep-2.soak.dirty.wire.test.ts` (soak, through PG4's route), the red drives (#371
  organism-sleep 8, 11, 17; #379 floor.dirty and sleep 17; #376 field-population 7, 10 per RQ1; #161 pets), and
  `e2e/tests/sweep-2-walk.spec.ts` (sign in, `who`, a second window, sign out and back). Then the full suite.
  **W12a, the code half (2026-12-27).** D145–D155; § Drive record holds the step table, the measurement of a jump and the deferred issues' texts. Fixed in the game: a labeled seedling's
  drink (#376). Everything else on the list was the drive's, or the harness's. Six of the forty steps had nobody driving them (25, 26, 27, 28, 32, 36) and are in `sweep-2.dirty`; 29's holder's
  read is in `zone-instancing.dirty`. The soak drive is written, its short part run: 22 keepers named, each equal to its recount.
  `test:near` 14,197 green of 14,220 in 75 min beside three siblings (load 15 to 34): seven tests red, one of them this wave's (the soak's read reached the card registry past its Api: fixed) and six on their
  5 s limits, all of them green alone (63 of 63). The whole gate roster by name: `lint:template-scans` alone is red (parked 8).

## Reachability wiring

No verb, affordance or argument gate is added. The two links that can fail silent here:

- **Data** — a keeper nothing feeds. Held by D5 for derived feeds, by `audit()` in the soak for written ones.
- **Load** — a keeper read before anything enrolled it. Held by D3: the first read rebuilds.

`PlayerMixin`'s affordances are the ones `Avatar.commandContributions` holds today, moved with their members;
`lint:reachability` and `lint:self-contributions` must read the same before and after W6a.

## Acceptance-criteria coverage and the drive

Pace is from the requirements. "Existing" names the shipped drive whose subject covers the step; W12 reads each file
and adds the step to `sweep-2.dirty` wherever the shipped drive does not assert it. **I did not open the drives'
step lists**; the default for any doubt is the new file.

| steps | wave | carried by |
|---|---|---|
| 1–5, 11 presence | W7 | new |
| 6, 7, 8 | W6c | new |
| 9, 10 | W6b | new; `sleep.dirty` for the off-shift return |
| 12, 13, 14 | W9 | `hiring.dirty` + new for #392 |
| 15, 16 | W10 | new |
| 17 | W7, W10 | `court.dirty` |
| 18, 19, 20 | W10 | `floor.census.dirty`, `floor.dirty`; new for 19, 20 |
| 21 | W9 | `paths.dirty` |
| 22, 23 | W9 | new |
| 24 | W9 | `grain-chain.dirty` |
| 25, 26, 27, 28, 29 | W3, W2 | `pets`; new |
| 30 | W6b | new |
| 31, 32 | W7, W3 | new |
| 33–37 | W2, W10 | new |
| 38, 39, 40 | W8, W7 | new, with `restartWorld` |
| red drives | W12 | the ten named files |

| criterion | where |
|---|---|
| every step passes through shipped verbs and lines | W12 |
| no line changes but the transcript's | W6a's pure move; PG1–PG3 hold the rest |
| character select under 5 s | W0 probe, W8 |
| `who` right and instant | W7; step 11 asserts no per-row scan by the reader counter |
| paid to the moment they left | W6b (RQ2) |
| a disguise updates watchers | W3 |
| each bug closed; hot sites gone or named | the K/I/Q tables; W11's refusal of `sweep-2` verdicts |
| each guard refuses its sin; a mixed ceiling commit is refused | W0, W1, W4, W5, W11 fixtures |

## Test and gate strategy

Unit tests: the layer (W1), each keeper against a recount, the roll as of an instant (D16), the chain
(`Contacts` and `Employed` teardown run on a destructed player), each gate's positive fixture. Only the drive can
prove: sign-in timing, the second window, re-login on one boot, the restart. Fire and weather over occupied rooms are
proved by unit test and the soak, since a blocking step cannot wait for a tick. `pnpm test` runs at code-complete
and at `/finalize` only.

## Risks and opens

1. **The funnel is on every create and every move.** A class no declaration draws from must cost one lookup. W1
   measures create and `move` cost against `call-security-performance.baseline.json`; a regression over the noise
   floor is fixed before any keeper is declared.
2. **Three siblings in the same files.** `Avatar.ts`, `PlayerLogic.ts`, `Login.ts`, `EmploymentLogic.ts`,
   `FloorLogic.ts` and `Mobile.ts` will conflict. W6a moves ~1,190 lines out of `Avatar.ts`; build/forums' edits to
   that file must be re-applied by hand to `Player.ts` if it lands after. Land W6a soon after forums merges, or ask
   the owner for the order.
3. **`PlayerMixin` under the cohesion gate.** The owner's H1/H2 rulings take the park and autosave to `PrimaryAvatar`, which removes the two likeliest outlier groups. That
   is evidence for H1 and H2, not a ceiling to raise.
4. **K9 changes what an unloaded hand reads as.** Today the roster is additive; after, a hand with no record that
   stands leaves it when it unloads and returns when its place re-creates it. This matches a logic reload today.
   `hiring.dirty` and the roster tick's unit tests hold it; if `holdersByPosition` misreads, K9 keeps such members
   and the soak's growth bound is restated.
5. **#303's cut can re-open #305** (a body entering a half-restored room). D13 keeps the landing room's full
   establishment; step 40 and `eternal-city.dirty` watch it.
6. **Unproven causes:** #158 ("unverified still reproduces"), #64, #131, #161. Each wave reproduces first and
   closes the issue as not-reproducing with the evidence if it cannot.
7. **G6's re-base** is a rise of about 185 by construction. It lands alone, quoting the owner's 12-24 ruling.
8. **Circle boundaries.** K2 and K3 evaluate across the sandbox boundary; a wrong aperture silently drops everyone
   in a circle from `who`. Step 4 and `sandbox` unit tests hold it.
9. **`CombatLogic` and `CraftingLogic` grow** by the moved statics (D14) before G3 pins them. Sweep-3 and sweep-4
   carve both.

## Parked for the owner

⭐ **Ruled 2026-12-27.** Asked: *keep the first five as built, fix the next six in this MR (with 17 raising those two baselines), and leave 1 and 6 for
later?* The owner: *"sure your reocmmen ndations are fine"*. 13 was asked by itself. Still open: 5, and 7 is another agent's in this MR.

Nothing here blocks a wave; each is built the way that keeps what a player reads today.

1. **The shell's verbs and settings (D61).** Moving the reference verbs and the four reader settings to the shell mixins
   is the class cleanup's intent, and it changes two orders and some headings a player reads (`affordances`,
   `which me`, `settings list`). Built: they stay on `Avatar` / `Mobile`. The choice: accept the changed listings, or
   give the listings an order that does not depend on the declaring class, then move them.
   ✅ **Later: sweep-5** (owner, 2026-12-27). In [platform-shape-slate](../slates/tech-debt/platform-shape-slate.md) § Sweep-5.
2. **The two `@hook` marks on `Sensor`'s delivery (D56)** — a framework hook, or a ceiling rise of two.
   ✅ **Kept as built** (owner, 2026-12-27).
3. **A hand who dies on shift comes back from death OFF shift (D59).** A player sees this, and it was not in the
   requirements' surface. It is built: the shift now ends at the death, paid to that moment, where before the body
   came back still on shift and its next `clock off` paid for the time it was dead. The hand clocks on again after
   returning. Keep it, or say what a returning hand should find.
   ✅ **Kept as built** (owner, 2026-12-27).
4. **A guest who returns (D71).** Step 8 reads *on return the gear is kept*. Nothing a guest wore is left on the floor now,
   but a guest has no record, so what comes back is a new guest in the plain outfit, not the one who left. Keeping a
   guest's gear for real means keeping a record for guests, which the front door says we do not. Built as the first.
   ✅ **Kept as built** (owner, 2026-12-27).
5. **The first minutes after a restart (D92).** Character select is under five seconds once the world has finished waking,
   and not before: the doors open while the boot is still standing the kept places up. In the test world, with every
   pack, on a busy box, that lasted some minutes. The choice: open the doors later, let those places wait their turn, or
   accept it. Nobody has measured the launch world, which is much smaller.
   ⭐ **Measured 2026-12-28 on the launch packs** (§ Drive record, *The sign-in after a restart*). The doors open 30 s into the boot, and the loop is not the trouble: it was held 0.4 s at the longest. A pick made at once
   waits for its own place to be stood up: 21 s in the lounge or on Market Street, 5 s in Saxonberg. From about 22 s after the doors every pick is under 0.7 s. With every pack the boot is long enough that
   the places stand before the doors do, and the first pick is 1.1 s. So the choice is smaller than it looked: hold the doors about twenty seconds longer (on this box), until the lounge, the bar and Market Street
   stand; or accept that the first people back wait that long; or make the laying-down quicker (deferred 14). Recommended: hold the doors, which the maintenance page already covers.
   ✅ **Built** (owner, 2026-12-28, asked *Should the server wait for those places to load before letting anyone in after a restart?*: *"okay yeah do it"*). D194 to D196, and § Drive record, *The doors held*. The first pick is 0.4 to 1.1 s in all three places, so #303 and #68 can close.
6. **Signed out in a corridor (found by W8, not fixed).** Somebody who signs out in a dorm corridor or on a minted stretch
   of a lane wakes in the lounge after a restart: the place is stood up by its institution, not by its own row, and the
   restore only knows rows. Only the reference world has such places today.
   ✅ **Later: sweep-5** (owner, 2026-12-27). In the slate, § Sweep-5.
7. **Most verbs still fail inside a circle (D87).** Walking out works again, and so do speech and the shell. `look`, `who`, `map`,
   `help`, `which`, `settings list`, `score`, `standing` and `analyze` do not. `sandbox.md` says registries declare
   `infrastructure` and catalogues `commons`; twelve singletons built since never did, and no gate asks. The fix is those
   declarations, one ceiling raised, and a gate that a new registry or catalogue must say what it is. It widens the sandbox's
   boundary, so it needs your word. #378 stays open for it.
   ✅ **Fixed** (owner, 2026-12-27: *"yes build the circle fix in this MR"*): D174–D180. The shared-class ceiling rises 52 → 59, by exactly the seven that are pure reference.
8. ✅ **Settled by the owner, 2026-12-27 (`c0aa718832`).** `lint:template-scans` lists the keeper of the cursed kinds' names (`MagicLogic`, 25 → 26); the gate is green.
9. **The broken-room line (D72).** *Something is wrong with the cabin. Whoever keeps it has been told.* The requirements asked for
   the shipped refusal without quoting one; this is the only line the game has for a content fault. Say so if another was meant.
   ✅ **Kept as built** (owner, 2026-12-27).
10. **Your house is on the wrong page of your map (D94, on master since 6 December).** The rooms of a Hinkley lot are on the map of
   the whole realm, not of Hinkley Hills, because the address is made from the content path and the path now has a district
   folder in it. A Hearts Delight farmstead's path has one too (read in the code, not walked). The fix is small: take the address of the place the holding
   stands in (its zone already states it: `terminus/hinkley-hills`) and add the lot. The delivery slate asks for the same.
   It also changes what the soil of those lots is, back to what it was before 6 December. Until then steps 3 and 10 of
   `zone-instancing.dirty` are red on that one check.
   ✅ **Fixed** (owner, 2026-12-27): D170.
11. **`who` calls somebody you know *someone* when they stand in the dark (D95, on master).** A list of who is online is not a look at
   them. Recommended: name whoever you recognize, wherever they stand, and keep the look's rules for strangers and for a
   disguise. It changes the lines a player reads, so it needs your word.
   ✅ **Fixed** (owner, 2026-12-27): D167.
12. **Two people running `eval` against the same land at the same moment break it until a reboot (build W9, on master).** The old
   scratch is destroyed, then the new one is made; two at once leave two scratches at one path, and from then on every
   `eval --parcel` there says only *Something went wrong there.* Found when a probe ran beside a drive. The fix is small
   (destroy every scratch at the path, and make one at a time), but nothing about `eval` is on this build's list.
   ✅ **Fixed** (owner, 2026-12-27): D171.
13. **A vote whose roll is a GROUP is still weighed by who is in it when it is read (#319's remaining half, build W10a).** The
   standing ledger and a seat's appointments carry dates; a group's list of members does not, so nobody can say who was in it
   at the close. The one body it touches is the Moderators' Guild. Two ways: a group keeps when each member came and went, or
   the floor sets its wake again when the world opens, so no vote closes late in the first place. The second is smaller and
   helps every body.
   ✅ **Fixed**, the second way (owner, 2026-12-27: *"yes build the startup vote count in this MR"*): D162–D164.
14. **An elected seat whose holder closes their account is held by nobody, for good (front page's account closing, on master).**
   Closing an account vacates the Compact's appointed offices, and an elected seat is not one of them: `chamber labor` then says
   *Speaker: somebody no longer on the rolls*, nobody may do what the Speaker does, and no election can open for the seat. Recommended:
   the seat falls vacant when the account closes, and the house may elect again. It is a rule about a seat, so it needs your word.
   ✅ **Fixed** (owner, 2026-12-27): D165, D166.
15. **The dead know nobody (found by W10b's drive, on master too).** A person who dies carries on as a shade who has never met anyone:
   those introduced to them are *a human* again, cannot be named in a command, and what a shade learns is not the body's when
   it comes back. A living person's memory is kept with their body's record, and a shade has none — though the shade's own
   header says beliefs carry on, because they were once kept by person. Recommended: a shade knows whom the person knew. It is a
   bug by the code's own words, and what a player reads after dying, so it is yours to schedule.
   ✅ **Fixed** (owner, 2026-12-27): D168, D169.
16. **`recall` no longer finds a post whose subject is gone (D131, W10b).** Before, somebody could find by its words a post on a subject whose
   document had been deleted, though no command could open it. Now it is not found. Recommended: keep it so. It was recorded as a decision
   and not brought to you, and it is something a player can notice.
   ✅ **Kept as built** (owner, 2026-12-27).
17. **Two gates could see more, and each needs its ceiling raised to do it (W11).** `lint:host-branches` does not count `self.isAgent()` and its like (18
   today) or a helper in the same file that asks the question (64); `lint:kernel-content` does not count a material tag held in a const
   (`LIMING_TAG`, `SLOW_AMENDMENT_TAG`, `TOILET_PAPER_TAG`, `ACTIVE_TAG`). Nothing is new: they stand today, unread. Recommended: yes to both, each in a commit
   quoting you, so that sweep-4 and sweep-5 begin with an honest number.
   ✅ **Fixed**, both ceilings raised (owner, 2026-12-27): D172.

### Deferred issues (texts, W12a) — on master too, none of them this branch's

1. **A body that slept through a clock jump lives the gap in one synchronous go.** `MetabolicMixin.reconcileMetabolism` integrates the whole gap at the first read, slice by slice, each slice
   re-reading core temperature, sleep, mood and pain: 2–10 s of a held server for one body after six game hours, dozens of bodies after a jump. Live play passes one hour at a time, so
   nobody meets it but the test worlds and the soak lane, and a player who returns to a long-unread body. Fix: read the cross-layer inputs once a slice, not once a term. (labels: `performance`, `soak`)
2. **A breathing crisis replays every beat in a jump at full price.** `respirationDrainTick` asks `organWorks` → `functionAt` → `reconcileConditions` → `restRead` each beat: 724 beats at 94 ms held the server
   for 68 s (#357 took one read out of the same beat). Coalesce the drain engagement as `coalesce` schedules are, or skip a beat whose elapsed time is under a second.
3. **`NPC.chooseFood` prices the whole counter to find a loaf.** Every good is priced (`Stock.askWith` walks the counter for each) before it is asked whether it is food: quadratic in the shelf, 74 % of
   a 15 s sample at a stocked counter. Ask the material first.
4. **A scroll of identify does nothing.** `recite` never asks what to use it on, prints *The working needs something to look at.* and spends the scroll: `MagicEffects.needsTarget` answers no for every `sense`
   effect, though `identify-item` and `misidentify` act on one thing. Found by sweep-2 step 27, which stages a cursed wand instead.
5. **A veiled person reads *an a veiled, indistinct figure*.** The three disguise phrases of `Spell/veil` carry their own article and the name adds one. The hood's phrase has none. Drop the articles from the row.
6. **A labeled plant's fate depends on how often it is looked at.** Its pocket's moisture over a window is the mean of the window's two ends, so a day read whole is wetter than the same day read
   in four. #376's fix makes it harmless for wheat; the integral is still coarse, and the ground charges a seedling a grown plant's drink. Sweep-4 (Growing / Soil).
7. **A shopkeeper loses goods inside goods.** `stocks` buys crates and sacks on one errand; with both hands full `buy` routes a sack into the crate she carries, and `goodsOn` never looks inside, so the crate
   goes on the counter with the sack in it: the house has paid for a good it cannot sell, orders another, and sells two for the price of one. Shelve what is in what she carries first, or buy no more than she can hold.
8. **`chat` failed once on a light band of `undefined`.** `ChatPostController: Quantity.compareTag: tag 'undefined' is not registered for unit 'lux'`, from `VisionModality.canSee` under a recognition read, in a
   world whose previous drive had been killed mid-run and its people purged. Not seen on a clean world. A reader or a place that was already gone is the likely half.
9. **A guest's sign-in writes a stack trace to the log every time** (`users.findById('anon:…')`: *input must be a 24 character hex string*): the standing engine asks who the account is. On master's log too.
10. **The Gazette's price index cannot move.** The basket is the four Market Street import counters (alpha-places D21), and not one of their lines prices by its shelf (`pricing: stocking`): 100, whatever is bought.
   The only counters that do are the reference world's general store (2 of 189 kinds, a quarter of a percent each when empty) and an icehouse. Either Market Street prices by its shelves, or the paper prints something else.
11. **A hungry animal of yours never comes to ask.** `feeds` answers *idle* when there is nothing to eat in reach, and since the one-beat rule (839bed9763) an idle brain is never picked, so the ask in its `act`
   is dead code: `pets-offer.dirty` 4. It wants a band for *hungry, owned, and somebody is here*, and a rule for how that stands beside going home. Read in the code; nobody has seen a cat ask since.
12. **A refusal teaches a line the game refuses.** Full hands say *Put something away (`put sickle in left pocket`)*; typed so, it answers *Too many words*. The pocket needs its quotes in the hint.
13. **A labeled plant is listed with the people.** `look` says *Here: the weathered farm hand and trial*: every organism goes on that line, and a labeled wheat is one.
14. **The bar's and the greengrocer's goods are laid down one at a time when a place wakes** (parked 5's cause): about a quarter of the loop's work meanwhile is reckoning, at each move, which commands the thing lends the room.
15. **A tooltip stays behind in the corner.** A word scrolled away under a resting pointer leaves its tip at the top left, over the account's name and menu, until something else is pointed at.
16. **After a dropped connection the transcript is blank while it retries, and the way back is the character screen again**, one click from the same place. As shipped; a person notices both.
17. **At 1440 pixels wide every card is a name in a strip.** Beside the open navigator the cards' column is under one unit, so `who`, or a look at a room, opens nothing until its name is clicked. By design (client-surface); it is a common laptop's width.
18. **The campus hand still waters nothing where anybody can hear it** (`field-population.dirty` 11, red in every soak run of it on master): with D185 her lines are no longer refused, and none was seen in the step's six minutes. Cause not known.
19. **A pointer resting on an exit as you cross into or out of your circle logs a boundary refusal** (`affordance-resolve … isExit()`). Nothing shows to the player.
20. **This box's wall clock jumps about twelve seconds forward and back every thirty** (WSL's clock and `systemd-timesyncd` both set it). A timing taken from `Date.now()` here reads phantom twelve-second stalls; the record run's use the monotonic clock.

## Deferred seams

Nothing is stubbed. Left as slates, unchanged: sweeps 3–5 in platform-shape-slate § 3; Mobile's engaged mode and
verbs in class-cleanup-slate § 2; the naming defence (PG2) in the naming slate.

## Critical files

`api/stuff.ts` (`:174–330`, `:1165–1380`, `:1482`, `:1698–1790`, `:2295–2320`) · `lib/persistence/WarmedIndex.ts` ·
`lib/connection/HasInteractive.ts` · `lib/character/Avatar.ts` · `platform/idea/Login.ts` ·
`platform/idea/api/PlayerLogic.ts` · `platform/idea/api/PresenceLogic.ts` · `platform/idea/api/EmploymentLogic.ts`
(`:2600–2720`) · `platform/idea/api/PersistableLogic.ts` (`:340–450`, `:1477–1516`) · `lib/spatial/Mobile.ts` ·
`lib/spatial/Containable.ts` (`:498`) · `lib/spatial/Container.ts` (`:905–945`) · `api/access.ts` (the three-tier
shape) · `packages/server/scripts/check-lib-statics.ts`, `check-mixin-clusters.ts`, `check-world-scan.ts`,
`check-whole-table.ts` · `.githooks/pre-commit` · `docs/audits/2026-12-24-scan-census.md` (HOT, WARM, § Step 3) ·
`docs/audits/2026-12-24-bug-triage.md` · `docs/lint-family.md` § *census, then ratchet*.

## Time to merge (updated 2026-12-24, build start)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| W0–W5 (Stage A) | — | ~9 h | ~90 min/wave, sanitation's wave times |
| W6a–W11 (Stage B) | sibling merges (forums, front-page) | ~10 h | same; W6a/W7 larger |
| W12 drive + walk | code-complete | ~1.5 h | sanitation W10a after the fix-fix-fix rule |
| lint:family at code-complete | — | 10 min | the gate table |
→ ≈ 20 h of agent time to an open MR · risks: sibling merges re-applied by hand into Player.ts (+1 h); the funnel's cost (W1) if it regresses.

**Merges from master:** 2026-12-24, W6a — build/forums (!916, `aba975efa3`), merge commit `5768fae5f4`, clean; its two
`Avatar.ts` session edits (the inbox subscription + `avatarIdentityPath` on the welcome payload, the once-per-login
inbox digest) re-applied by hand into `PlayerMixin` (+20 min incl. a tsc). ⚠ It brought two of this branch's gates in
red on forums' own code: `lint:host-branches` (`Acquaintance.ts` 6 / 4) and `lint:set-scans` (17 unlisted reads in
`ForumsLogic`, `ChannelCatalogue`, `ForumSubscriptionRegistry`, `SubjectLogic`, `SocialLogic`, `ModerationLogic`,
`RecordLogic`, `WikiRegistry`; 2 stale `ChannelCatalogue` lines) — each a ceiling move or verdict needing its caller
audit, not W6a's; left red for the orchestrator.

2026-12-25, W6b — build/culture-language (!923, `6d5a61d88e`) + docs, true ceilings from both falls (`api-gates` 1523,
`lib-statics` 320), eleven files read on both sides, no line in a wrong home (+25 min incl. a tsc and 99 suites). ⚠ It
brought three of this branch's gates in red on !923's OWN code, left red, not raised: `lint:host-branches`
(`Behaved.ts` 14 / 13, `Persona.ts` 2 / 0, `Cast.ts` 3 / 2), `lint:set-scans` (one unlisted read,
`GroupLogic.named` → `DocumentApi.listKept`, D4), `lint:logic-state` (`PackLogic.ts` 5 / 4). Culture's removed names
(`SpeciesApi.nameBanks`, `nameBanks:`, `MARK_SCRIPTS`, Mara, Sloane, Augie) are in no code of ours; every `Remy` left is
forums' example name on master too.

2026-12-26, W10a — `171b412573`, eight design and slate files (institutions, religion, narrative, the brand note). No code, no
schema and no file this branch edits; nothing to re-run. build/front-page (its own `users.yaml` text) had not merged.

2026-12-26, after W10a — build/front-page (!927, `82e7247ee0`): merge commit `fc11ababb8`, 13 conflicts and as many
quiet ones (D117–D123). What it brought: the floor on real time, one courier run a house, the staged float and opening orders, account
closing in `PlayerApi`, the age mark, public calendars, the books. Read by hand on both sides: the 52 files both had changed. Its new
writes reach the keepers through the writers W9 and W10a made: a run's escrow opens and closes through the ledger, a closing account's
hands leave the roster by `vacate`, its titles by `transfer`, its body and its line by the same slot and socket as a sign-out; the
holders its re-answers move are kept on the roll. Drives, each on a fresh database: `sweep-2.dirty` end to end 22 of 23 (24 red on a founder
who had not drunk for fifteen game hours, moved before the clock does); `floor.dirty` 17 of 18, from 11; `court.dirty` 14 of 18, the same four
as master's; `hiring.dirty` 21 of 21, `front-page.dirty` 9 of 9 and `public-calendar.dirty` green. `test:near` 13,874 green; three
time-outs, green alone. ⚠ **Owed to W12:** `floor.dirty` 16 is red on one `election` that nobody
answered in 30 s, just after a jump of a game day. Not explained. A probe asked it six times in the same state on another world, never over
0.6 s; that world's next day jump held the server for over 200 s, and one shore read in it took 7.9 s (`ShoreMixin`, #379's kind; three others
of 4–9 s stand in these runs' logs). That is a lead, not a proof. Cost: ~5 h.


2026-12-27, review — `3ce147b72a`: docs only (nine slates and the story bible), clean, no file of ours. No run for it.

2026-12-28, review — a security hotfix (!939, `9359eccfd9`): merge commit `46f9f946af`, no conflict. Nineteen files changed on both sides; each read from both diffs, and every check found standing on the path that runs here (D183): the
rolls an organization reads, the release a position may change, the house an opening advance goes to, a reissued card, a record too large to keep, sealed template values, the code tree's unserved files, and the limits on what a
caller sends. Its own tests pass here. Two ways round a limit closed, one of them master's too.

2026-12-28, review — build/wearables (!933, `edb0b5bdc8`, with its retro): merge commit `6088fe4ea7`, 5 conflicts, and 39 files changed on both sides, each read from both diffs. What git would have got wrong: the call that tells a person's apps they can be reached (D188), and a stale
line of ours that would have come back (`HasLine._works`, kept since login, which D-#191 retired). What it could not see: twelve test cases crossing into a place nobody can enter (D189). The calendar's data is the app's now, on the person's own record under `apps`: a sign-out saves it with them, a circle's
body and a shade run their own Calendar that begins by following what the person follows and has none of their dates, nothing comes back from either, and beliefs (D168) are not touched by it. The box needs a content reset for it (`deploy/needs/build-wearables.yaml`).

2026-12-29, review — build/food-and-drink (!936, still in review), EARLY, on the side branch `build/sweep-2-food` and nowhere else. ⭐ **Taken at `f7004a0689`: the next step is only what they add after
it** (`git diff f7004a0689..<their merge>`). Merge commit `0c8d45c0f7`, 17 files in conflict, 82 changed on both sides (D228–D232). What git would have left without a word, or with both sides kept: the
narrowing by the first thing in, and the index keyed by the plain one of a choice (D229); a pH the growth law never saw; three minutes at the boil still reading *burnt through* on a raw cut (our own test
pinned it, and now says both); three imports it dropped because our side had stopped needing them (`ManualBuild`, `Butcherable`, `FrozenFood`); and `wasRuined` and a second reading of *ruined* in the dose's
reconcile. **The four ⛔ of the notes below, and what holds each:** 1, `CraftingLogic.choices` (*found whichever thing goes in first*); 2, `RecipeCatalogue.kept` (*asked for by each of them*); 3,
`Freshness.ph` (a lemon with no pH handed in grows as one at 2.3); 4, `ThermalDose` (*overdone by time alone*). ⚠ One of our own gates was red on `build/sweep-2` and is not in the owner's table: `test-content`,
`kept.test.ts` naming a locality (from `5fb4bb373b`). Fixed here; the same one line is owed there.

  **What the gates say of food's own code, for the owner** (ours of the table above are unchanged):

  | gate | file | now | needed |
  |---|---|---|---|
  | `set-scans` | `lib/metabolism/Dietary.ts` `foodsMet` · `findByPathGlob` | no line | every loaded material walked for each dish somebody with a diet looks over |
  | `set-scans` | `lib/npc/Patron.ts` `theOne` · `findAllByTemplatePath` | no line | a keyed lookup, as the others listed are |
  | `boundary-roles` | `COMMONS_CEILING` | 59 | 61: `SensationCatalogue`, `PlaceSettingCatalogue`; the owner said yes to both on their side (52 → 54) |
  | `mixin-clusters` | `Pinch`, `RecipeSlot`, `Helping`, `MealEngagement`, `Midden` | 1 each | 2 each |
  | `mixin-clusters` | `Kinetics` | 1 | 3 |
  | `host-branches` | `Bulkable` 11, `ManualBuild` 11, `Thermal` 10, `Freshness` 2, `Contaminable` 1, `Posed` 0, `Dining` 0 | as given | 12, 13, 13, 4, 2, 1, 1 |
  | `kernel-content` | `Patron` 0, `Portioned` 0, `Butcherable` 2, `paths` 12 | as given | 4, 1, 3, 13 |
  | `object-verbs` | `MaterialApi.advanceMakeup` | no line | 1 |
  | `ceiling-rises` | six commits of theirs that raised a number beside other work | — | falls away when they are master's; the merge itself is not refused |

  **Run on the merged tree** (2026-12-29; code as at `06ec228f38`): typecheck of server, client and wire clean; both sides' touched suites, 4,264 server cases and 20 packs, green; `test:near` once, no world up,
  18,038 server cases and 682 in packs, none red (35 min); `gen:schema` nothing to write.

  **One world on a fresh database** (port 2019, every pack): `platform-smoke` 10 of 10, then food's blocking drive once, 33 of its 38 cases green, in 63 minutes with the boot. The five red were run again, and none is the
  merge's:

  | step | what it said | what it is |
  |---|---|---|
  | 26, a meal and bites feed alike | 1.6 and 4.5 points apart (their record: the same to two decimals, before wearables) | ⛔ theirs, the script's: two people are born of two sizes since wearables, and a body burns by its weight. Red again on a fresh world (72.4 kg and 69.8 kg: 1.11 of water, just what the weights make). Both set to 70 kg: 0.01 and 0.005 apart, green |
  | 27, a table laid | *occupied* | 26's diner was still in the chair. Green when 26 is |
  | 23, a regular's round | she yawned and went home | the world was days old: their own record has the same red and says a fresh one is wanted. Green on one |
  | beside 32, the staff's pie | nobody ate | the same. Green on a fresh world |
  | 32, two rooms, two pies | the first room's pie came and nobody read it set down | both pies came; the first, it seems, before the step began to listen. Green on a fresh world |

  So all 38 have been green here at least once: 33 in the one run, 23 · 32 and the two beside them on a second fresh world, 26 and 27 with the two diners of one weight (the script's change was not kept).

  ⚠ **For !936 while it is in review.** (1) `BankingLogic.isAnotherPersons` asks `findByTemplatePath(owner)`, which throws when two bodies wear one identity, as somebody in a circle has. Then whoever holds that person's card and
  asks a price gets an engine error in place of the refusal. Proved in a unit test (*expected singleton, found 2*), not kept. Master's rule asked `PlayerApi.isAvatarIdentityPath(owner)` first. (2) Step 26, above. Neither was changed here.

  **The held drives on the combined tree** (2026-12-29, `f4dcd04932`, fresh databases, load 2 to 14; stopped part way, when food and drink fell behind and this build went on alone). Green: `court` + `moderation-go-live` 42,
  `floor` 18, `organism-sleep` 18, `zone-instancing` 11, `paths` 48, `public-calendar` 5, `clinical-medicine` 11, `input-limits` · `avatar-family` · `forums`, `hiring` · `floor.census` · `blood-economy` · `pets.wire`.
  Red, and read:

  | drive | what it said | what it is |
  |---|---|---|
  | `field-population` 6a, and what follows it; `rubber` 12, 23 | *"seed wheat" isn't for sale here* in the general store | ⛔ food's, over an older gap. The grocery stands before the main counter in `shop-floor.yaml`, so a bare `buy` binds it, and `ForSale.sellerFor` finds the other only by `Stock.offers`, which asks a line's last path word and never a good's own keywords. `sellUnvoiced` does ask them (`resolveBuy`) |
  | `front-page` G, I | *Nothing you carry reaches your line* | the drive's: its six stood seven game hours on a winter plaza and froze |
  | `sleep` 10 | *drowsy* | the drive's: the pinned air reached the sleeper two jumps late |
  | `economic-bootstrap` 12, `field-population` 11, `pets-offer` 4 | – | as before |
  | `platform-smoke` 2 cases, `wearables` 17, `repair`, `rubber` 15 to 17 | – | not known on this tree; run on `build/sweep-2` next |

  `circle.dirty` has `diet`, `season`, `arrange` and `taste` now; ⚠ its last order of steps was not run.

  **Left for when !936 lands:** merge master and read only `f7004a0689..<their merge>`; rerun the gates; `circle.dirty` gains `diet`, `season`, `arrange` and `taste`; D67's skipped case of their step 35 (a signed-out body in the
  lounge) can be unskipped; then the held drives.

## Drive record

*(appended at build time)*

### Where each of the forty steps is driven (build W12a)

`sweep-2.dirty` is the file unless another is named; the test is found by the words given.

| step | file | test |
|---|---|---|
| 1, 2, 3, 5 | `sweep-2.dirty` | *steps 1, 2, 3, 5 — who, across a drop, a return, a second window and a sign-out* |
| 4 | `sweep-2.dirty` | *step 4 — a player in a circle is still online* |
| 6, 7, 8, 9 | `sweep-2.dirty` | *step 6*, *step 7*, *step 8*, *step 9*. ⚠ 8 as parked (4): nothing is left behind, a new guest comes back |
| 10 | `sweep-2.dirty` | *step 10*; *step 10, the death* (parked 3) |
| 11 | `sweep-2.dirty` | *step 11 — ten online* |
| 12, 13 | `sweep-2.dirty` | *step 12*, *step 13* |
| 14 | `hiring.dirty` | *step 14 — a dismissed hand leaves the room, and is dealt no house card at the next hour pass (#392)* |
| 15, 16 | `sweep-2.dirty` | *step 15*, *step 16* |
| 17 | `court.dirty` | the jury pool told and the ballot: *step 3*; Court Day and the host's overlay: *step 13*; pleading while signed out, told at sign-in: *step 7*; the clock moves: *step 9* |
| 18 | `floor.dirty`, `sweep-2.dirty` | filed, seconded, signed and told: `floor.dirty` *steps 2, 6, 8, 10*; the roll against a recount: `sweep-2.dirty` *step 18* and `floor.census.dirty` |
| 19, 20 | `sweep-2.dirty` | *steps 20, 19* (after the restart) |
| 21 | `sweep-2.dirty` | *step 21 — a watch claimed off the board* |
| 22 | `sweep-2.dirty` | *step 22* |
| 23 | `hiring.dirty` | *step 23 — a bank whose branch stands up after boot prices a transfer by its own terms* |
| 24 | `sweep-2.dirty` | *step 24*; the unnamed build is `crafting`'s |
| 25, 26, 27, 28 | `sweep-2.dirty` | *step 25* … *step 28* — **new (W12a)**: nobody drove them |
| 29 | `zone-instancing.dirty` | *6. a student let a Duncan Hall unit walks in and out*; the holder's own read is the lots' buyer typing `title` (*1.*, **new, W12a**). ⚠ `title` names lots on a plat book, never a let room, and no verb lets one but Katie's talk: what a tenant's units read as has no line to drive |
| 30, 31 | `sweep-2.dirty` | *step 30*, *step 31* |
| 32 | `sweep-2.dirty` | *step 32* — **new (W12a)**, with the push to whoever has the veiled one open |
| 33 | `sweep-2.dirty`, `blood-economy.dirty` | *step 33*; the donation window is *the ward shows the window under a dead Goodkin sign* |
| 34, 35 | `sweep-2.dirty` | *step 34*, *step 35* |
| 36 | `sweep-2.dirty` | *step 36* — **new (W12a)** |
| 37 | `sweep-2.dirty` | *step 37* |
| 38, 40 | `zone-instancing.dirty` | *11. restart: each is back in their own place in seconds, in its own light, and next door works* (D93) |
| 39 | `sweep-2.dirty` | *step 39*; the jury pool after a restart is `court.dirty` *step 16* |

### W12a: what a jump holds up (2026-12-27, build-4, wire world on 2019, every pack, local Mongo, box load 3–16)

Temporary marks in the clock (none committed): the time inside the drain, by tag; the event loop's lateness for four minutes after it; and CPU profiles
through the inspector. One world, jumps of six game hours.

| | drain (synchronous) | fired | schedules | then, until the store was quiet |
|---|---|---|---|---|
| first jumps | 1.1 s · 1.1 s | 754 · 747 | 41 · 38 | 24.7 s · 15.8 s |
| with one to four bodies whose sleep alarm fell due | 2.6 s · 11.9 s | 745 · 751 | 42 · 37 | 3.7 s · 14.2 s |
| with one body in a breathing crisis | **68.9 s** (724 beats at 94 ms) | 1,474 | 41 | **131 s** |

- After that last jump the loop was busy **234 s of the next 240**, in single blocks of up to **73 s**. A command asked then waits for the block, and `look` was not
  answered in 30 s three minutes on. That is `floor.dirty` 16's `election`, and its *over 200 s*.
- The time in those blocks: 93 % `reconcileMetabolism` (one body integrating its whole gap at once, a slice at a time, each slice asking the thermal, sleep, mind and pain layers
  again: 2–10 s a body) in one sample; 74 % `NPC.chooseFood` in another (it prices every good on a counter before asking whether the good is food, and each price
  walks the counter); 94 % the breathing beat in the drain.
- The heap: one ordered pass over about 40 schedules. The clock's own `fire:tick` is 0.6 ms a fire. Neither the heap nor the walk before it yields.
- Master's soak lane shows the same: its jumps of six hours settled in 10 s at the median and 36 s at most in the canary, 3.4 s and 100 s in the sanitation soak.


### What the record run needs (W12a → the next agent) — ✅ run, 2026-12-28, below

One world at a time, port 2019, a fresh database (`pnpm --filter @saxonberg/server reset:db`) wherever it says so. ⚠ Nothing else may open a wire file while a drive runs: every run purges the test characters at its start.

| order | drive | database | env | last seen here |
|---|---|---|---|---|
| 1 | `sweep-2.dirty` | fresh | – | its six new steps green on three worlds; not run end to end since they went in |
| 2 | `paths.dirty` | fresh | `WIRE_EXTRA_PACKS=paths-second-listing,paths-archetype-clash` | 48 of 48 |
| 3 | `court.dirty`, then on the same world `moderation-go-live.dirty` | fresh | – | 18 of 18; 12 of its first 12 with the sigils in |
| 4 | `economic-bootstrap.dirty` | fresh, and first on it | – | 1–11 green; ⚠ 12's last read not seen green |
| 5 | `floor.dirty` | fresh | – | ⚠ 16 not re-run since the harness waits after a jump |
| 6 | `organism-sleep.dirty` | fresh | – | 8 and 11 green alone; ⚠ 17 not re-run since the yard is watered |
| 7 | `field-population.dirty` | fresh | – | ⚠ not run; the fix behind its 7 has a unit test |
| 8 | `sleep.dirty` | fresh | – | 9, 10, 17 green |
| 9 | `zone-instancing.dirty` | fresh | – | 11 of 11 (review, after D170) |
| 10 | `hiring.dirty`, `floor.census.dirty`, `blood-economy.dirty`, `pets.wire`, `pets-offer.dirty`, `stream-arrival`, `platform-smoke` | any | – | `platform-smoke` 10 of 10; `pets.wire` 17 of 17; `stream-arrival` 7 green; ⚠ `pets-offer` 1's third and 4 not seen green (the wait is two beats now) |
| soak lane | `sweep-2.soak.dirty` | its own | `WIRE_SOAK=1` | its short part green, 22 keepers; the week not run |

### The record run (2026-12-28, build-4, one world at a time on 2019, every pack, local Mongo, the box quiet from 02:20: load 0.3 to 5)

⭐ **All forty steps are driven, and all forty are green**, counted in the requirements' steps. `sweep-2.dirty` ran last, end to end, on `cd6cb4ec73`; the drives before it on `8001af4f1d` to `6e80957562`, and nothing changed after a drive in code it reads.

| step | file | result | the run | commit |
|---|---|---|---|---|
| 1, 2, 3, 5 | `sweep-2.dirty`, one test | green: 3 asks before the relay's cap, too (D186) | 37 s | `cd6cb4ec73` |
| 4 | `sweep-2.dirty`; `circle.dirty` 6 of 6 | green | 29 s; 233 s | `cd6cb4ec73`; `8001af4f1d` |
| 6, 7, 8, 9 | `sweep-2.dirty` | green (8 as parked 4) | 1 to 7 s | `cd6cb4ec73` |
| 10, and the death | `sweep-2.dirty` | green | 14 s, 43 s | `cd6cb4ec73` |
| 11 | `sweep-2.dirty` | green | 28 s | `cd6cb4ec73` |
| 12, 13 | `sweep-2.dirty` | green | 13 s, 10 s | `cd6cb4ec73` |
| 14, 23 | `hiring.dirty` 21 of 21 | green | in 1,271 s | `b745a3a705` + the drive's clean-up |
| 15, 16 | `sweep-2.dirty` | green | 19 s, 8 s | `cd6cb4ec73` |
| 17 | `court.dirty` 18 of 18 | green | in 1,101 s | `8001af4f1d` |
| 18 | `floor.dirty` 18 of 18; `sweep-2.dirty`; `floor.census.dirty` 10 of 10 | green | 870 s | `8001af4f1d`; `cd6cb4ec73`; `b745a3a705` |
| 19, 20 | `sweep-2.dirty` | green | after the restart | `cd6cb4ec73` |
| 21 | `sweep-2.dirty` | green | 191 s | `cd6cb4ec73` |
| 22 | `sweep-2.dirty` | green | 21 s | `cd6cb4ec73` |
| 24 | `sweep-2.dirty` | green; the unnamed build is `crafting`'s, not run again here | 12 s | `cd6cb4ec73` |
| 25, 26, 27, 28 | `sweep-2.dirty` | green | 2 to 11 s | `cd6cb4ec73` |
| 29 | `zone-instancing.dirty` 1 and 6 | green | in 391 s | `8001af4f1d` |
| 30, 31, 32 | `sweep-2.dirty` | green | 3 s, 22 s, 8 s | `cd6cb4ec73` |
| 33 | `sweep-2.dirty`; `blood-economy.dirty` 4 of 4 | green | 1 s | `cd6cb4ec73`; `b745a3a705` |
| 34, 35, 36, 37 | `sweep-2.dirty` | green | 8 to 25 s | `cd6cb4ec73` |
| 38, 40 | `zone-instancing.dirty` 11 | green: four places back in 738 to 882 ms, the world awake 5 s after its doors | in 391 s | `8001af4f1d` |
| 39 | `sweep-2.dirty`; `court.dirty` 16 | green | 126 s | `cd6cb4ec73`; `8001af4f1d` |

| drive | result | wall | load, start → end | red, and whose |
|---|---|---|---|---|
| `court` + `moderation-go-live` | 42 of 42 | 1,101 s | 13.3 → 5.2 | |
| `economic-bootstrap` | 13 of 14 | 774 s | 0.6 → 0.7 | 12, the drive's: the editor printed no second edition; shivering at her post, she went for warmth. Standing warm she prints each beat (a probe). 6 was red in two runs of four, the bank's share of a loan staged too small; staged for the larger one now |
| `floor` | 18 of 18 | 870 s | 12.1 → 3.6 | |
| `organism-sleep` | 18 of 18 | 1,763 s | 3.6 → 2.4 | |
| `field-population` | 13 of 14 (7 and 10 green) | 1,063 s | 0.4 → 0.6 | 11, master's (deferred 18). The first run was 7 of 14: hands full, and midwinter |
| `sleep` | 19 of 20, and 19 green alone after | 1,438 s; 604 s | 2.8 → 0.6 | 19, the drive's: its sleeper had stood sixteen hours and needed a restroom, which wakes one |
| `zone-instancing` | 11 of 11 | 391 s | 0.6 → 1.3 | |
| `paths` | 48 of 48 | 674 s | 1.3 → 2.0 | |
| `circle` · `input-limits` · `avatar-family` · `forums` | 74 of 75; `circle` 6 of 6 again on its own world | 555 s; 233 s | 2.0 → 0.6 | `circle` 4, the drive's: `forums` had left a second *floor* |
| `front-page` · `public-calendar` | 9 of 9 · 5 of 5 on its own world | 541 s; 302 s | 0.6 → 2.3 | ⚠ not on one world: the first opens a vote and the second wants none |
| `hiring` · `floor.census` · `blood-economy` · `pets` · `pets-offer` | 58 of 59 | 1,271 s | 1.8 → 0.2 | `pets-offer` 4, master's (deferred 11) |
| `stream-arrival` · `platform-smoke` | 9 of 9 · 10 of 10 | in 1,833 s | 2.3 → 1.1 | ⚠ `stream-arrival` seats another Prime Minister, so nothing that needs the founder's offices runs after it: 14 reds in the group's first run |
| `sweep-2` | 32 of 32 | 924 s | 0.4 → 0.9 | |

`which.dirty` 11 and `navigation-server-content.dirty` 15g are red on master (#430, #431) and were not run. Not run again here, though the requirements name it green: `grain-chain.dirty`. The soak drive's week is the soak lane's.

**The unanswered commands.** A probe on the server's own sockets (no source changed) wrote every command in, every answer out with its socket, and when the loop was held.

| | commands | unanswered in 30 s | without a clock jump in the five minutes before |
|---|---|---|---|
| the drives for the record, 24 runs, 5.0 h of driving | 8,093 | **0** | 0 |
| the timing, probe and walk worlds | 1,082 | 1 | 1 (below) |
| master, 194 soak runs since November, 154 h of driving | not recorded | 67, or 0.43 an hour | not recorded |

- Nothing finished and was not sent, in 9,175 commands.
- The one: a `look` typed right behind `play`, seconds after a restart. It arrived, it waited its turn behind the pick, and the pick was waiting for the greengrocer's 2,160 things (D184). The loop was held 0.5 s in all. Of the 60 of master's
  timeouts that name their line, 26 are a `look`, most likely that same first one: the harness types it to learn whether the pick has landed.
- One answer took 46 s, in `sleep.dirty`, 33 s after a jump of three hours: the loop was held 43 s in two blocks. That is the jump's price (above, and #379), and the answer came.
- So `look` in `navigation.dirty` 1 is accounted for. The live count's `go west` did not come back in these runs, and its cause stays unknown.

**The sign-in after a restart.** Launch packs (71 of the 72; `docs/testing.md`'s recipe), three boots, then every pack once. *Pick* is the socket's opening to the first `look` answered, the `look` typed right behind `play`. Load 0.2 to 1.7.

| | doors open, after the boot's start | ten quick answers, after the doors |
|---|---|---|
| launch packs | 30.2 · 31.1 · 30.5 s | 0.8 · 0.8 · 0.1 s |
| every pack | 141.2 s | 0.1 s |

| pick, seconds after the doors | lounge | Market Street | Saxonberg |
|---|---|---|---|
| 0 (the first on that boot) | **21.4 s** | **21.2 s** | **5.2 s** |
| 5 to 6 | 0.6 s | 15.9 s | – |
| 15 (made at 21 to 23) | 0.3 · 0.4 · 0.4 s | 0.3 · 0.4 · 0.3 s | 0.3 · 0.4 · 0.3 s |
| 30 | 0.4 · 0.4 · 0.3 s | 0.2 · 0.4 · 0.3 s | 0.3 · 0.3 · 0.4 s |
| 60 | 0.4 · 0.4 · 0.3 s | 0.3 · 0.4 · 0.4 s | 0.4 · 0.3 · 0.4 s |
| 120 | 0.5 · 0.5 · 0.4 s | 0.4 · 0.5 · 0.5 s | 0.5 · 0.4 · 0.5 s |
| 300 | 0.5 · 0.7 · 0.4 s | 0.4 · 0.6 · 0.5 s | 0.6 · 0.4 · 0.6 s |
| every pack, 0 | 0.4 s | 1.1 s | 0.4 s |

- **Where the time goes** (temporary marks, and a CPU profile of the first minute; none committed). Not a held loop: D92's reading was a busy box's. The pick waits for its place. The boot begins to stand the bar up before the doors
  open, and its 424 kept things take about 13 s; Market Street waits for the greengrocer's 720 (48 bags and jars and what is in them), 12 to 15 s; the lounge waits for the bar, and for the terminal on whose board Market Street is.
  The goods are laid down one after another, each a clone and a move. In the profile's minute (taken before D184) the loop worked 44 s of 60 and 10 of those went on reckoning which commands each thing lends the room.
- Before D184 the same picks took 25 s after one restart, 34 after two and 55 after three.
- One pick with every pack took 3.3 s, 123 s after the doors. Not looked into.

**The kept layer's own cost** (W1's bench again, quiet box, load 1.1 to 1.4; the layer's three calls on and off in one process; two runs): create and destruct +3.4 % · −0.7 %; `createSync` +0.8 % · 0.0 %; `ContainmentApi.move` −1.3 % · +2.2 %. Nothing that can be told from noise.

**The walk** (`e2e/tests/sweep-2-walk.spec.ts`, Chromium 1680 × 950, every shot looked at): 3 of 3, the third on a fresh world.

1. *Character select, and typing in the first second*: one line, one answer; the friend reads it once.
2. *`who`*: the line and the card list both, once each, by name once they have introduced themselves.
3. *A second window*: ⛔ the friend read *has reconnected*. Fixed (D186); now nothing, at its opening or its closing.
4. *Drop and return*: *Reconnecting…*, the friend reads *disconnected*, `who` drops them; they come back at the character screen, one click from the plaza, and the friend reads *reconnected* (deferred 16).
5. *Sign out and in*: the front page, then the bank they left, with the old transcript above. A stuck tooltip can cover the menu (deferred 15).
6. *The circle*: in, `look`, `who`, `map` (*You have no maps yet*), and out, all answered in the game's own words. Home at night is dark, so the circle's card is still the last one up.
7. *`standing`* reads Make 400 after an award and a closed week; an election is stood for, closed and voted in, and the ballot says until when it can be changed.
8. *`recall`* finds what was said, for whoever heard it, and not for a stranger who asks the same.

`panes.spec` *who*: **not this build's.** Below one unit of room the cards are a strip of names (`CardArea`, unchanged here), and 1440 pixels beside the navigator is below it. Both its card tests ask at a width that holds one; 3 of 3.

`test:near` on `cd6cb4ec73`, no world up, the box quiet: 14,679 of the server's green and none red, and the nine touched packs green; 1,044 s.

### The doors held (2026-12-28, build-4, launch packs, a fresh database, three boots, twice; port 2019)

The same way as *The sign-in after a restart*. ⚠ The box was not quiet this time: other builds had it at a load of 3 to 9, where the first measurement had 1.1 to 1.7.

| | before (load 1.1 to 1.4) | after (load 3.3 to 4.8) | after (load 4.2 to 7.8) |
|---|---|---|---|
| doors open, after the boot's start | 30.2 · 31.1 · 30.5 s | 65.2 · 67.2 · 70.8 s | 78.4 · 65.2 · 62.8 s |
| of it, waiting for the places | none | 28.6 · 29.7 s (two read) | 27.2 s (one read) |
| first pick, lounge | **21.4 s** | **0.6 s** | **0.4 s** |
| first pick, Market Street | **21.2 s** | **0.5 s** | **1.1 s** |
| first pick, Saxonberg | **5.2 s** | **0.6 s** | **0.4 s** |

Each *first pick* is the first on its boot. Picks at 15 and 30 s: 0.3 to 0.6 s, and up to 1.3 at a load of 9. What stood: the bar, the lounge's terminal, Market Street's far end, the trade court and its freight console, and Saxonberg's post, studio set and console.

### After wearables and the doors: what was run again, and what is held (2026-12-28)

**Run again**, each on the database named, one world at a time on port 2019, every pack, at `74a0172958`:

| drive | database | result | wall | why it was run |
|---|---|---|---|---|
| `wearables.dirty` | fresh, three times | **every one of its 47 green, in no one run**: 46, 45, then its foot, hoof and clock steps | 1,534 s · 1,800 s · 2,335 s (load 18 to 28) | !933's own: the Clock, the timepieces, sizes, the restart. The mare died in the first two (D197) and lived in the third |
| `public-calendar.dirty` | fresh | 5 of 5 | 334 s | the calendar in the app |
| `circle.dirty` | fresh | 6 of 6 | 247 s | new lines typed inside: `calendar`, `alarm 07:00`, `stopwatch` (*Nothing you carry reaches your line*), `timer 5s` (counted in the head, in there too), `measure pulse` |
| `avatar-family` · `identity-kernel` · `platform-smoke` | the same | 17 of 17 | 159 s | the entry's tail; the Calendar and Clock on every line |
| `sanitation.dirty` 22 alone | the same | green | 142 s | the one house rule a drive reads through `LawCatalogue.normAt` |
| `sweep-2.dirty`: 1, 2, 3, 5 · 4 · 6 · 7 · 11 | fresh | green | in 367 s | sign-in, `who`, the circle |
| `sweep-2.dirty`: 10 and its death · 12 · 13 · 18 · 21 · 22 · 35 · 39 · 19, 20 | fresh | 10 of 10 | 1,088 s, at a load of 11 to 16 | the restart behind held doors, and a vote that ended with nobody there. 39 needs what 13, 21, 22 and 35 leave: two runs with fewer steps ended in it, on a session or an account nobody had opened |
| `the-exchange.wire` | fresh | 9 of 9 | 693 s | every line has two more apps |

⚠ One command went unanswered, in the third run of `wearables` (15, 16): a `walk east`, with three people walking a kilometer each at once and the box at a load of 20 to 28. By the sockets it arrived, it was answered, and the answer left 30.6 s after it, six tenths past the harness's limit; the loop had been held for some 27 of them,
in pieces of up to 6.5 s. The same step took 54 and 96 s in the two runs before, and was green. Nothing finished and was not sent.

`test:near`, no world up: 14,788 of the server's green and one red, the packs beside it green; 2,262 s at a load of 13 to 24. The red, `mql-subscription.wake-matrix` *one body walking into a room of thirty*, waits a time it takes from its own set-up; green alone (24 of 24) and in the run before it.
The suites both sides touched: 205 files, 10 cases red (D189), green since. Twenty-four packs: 2,439 green, two red (D189), green since.

With every pack the wait for the places is 5 to 9 s of a boot of 120 to 224: a potter's shop and the smithy; the rest had stood by then.

**And after the lines were put together** (D198 to D205), each on a fresh database, one world at a time on port 2019, every pack:

| drive | at | result | wall | load | what it holds up |
|---|---|---|---|---|---|
| `platform-smoke` + `hiring.dirty` | `11b7937e95`; from its restart `1be00445d9` | 31 of 31 | 3,439 s | 21 to 33 | the boot files every group; applications, decisions, a restart; 14: the dismissed dyer is gone from her vats, and her old hours do not bring her back |
| `hiring.dirty` | the commit after `1633c5ca8c` | 22 of 22 | 584 s | 5 to 14 | D206: a quit and a dismissal two hours into a shift, each landing its two hours in her account once and saying so; the dismissed dyer is paid, then gone. A first run was 20 of 22: the step appointed her again from another room, and 17 read the empty seat |
| `floor.dirty` | `1be00445d9` | 18 of 18 | 986 s | 23 → 7 | bills, elections and votes, one inside the other |
| `court.dirty` | the same | 18 of 18 | 697 s | 7 → 6 | cases, the jury's vote inside the court's turn, told at sign-in, a restart |
| `economic-bootstrap.dirty` | the same | 13 of 14 | 955 s | 6 | the Note, wages, repayments, a default, an estate escheated and reclaimed. 12 is red as before, the editor cold at her post |

⚠ A first run of the first line never opened: at a load of 22 to 32 the boot passed the harness's fifteen minutes, still standing places up; the second, at the same load, opened after some twenty. Nothing waited on itself: the three since opened in a few minutes each. The limit was forty for all four.

`test:near` of these commits, no world up: 8,184 green and two red, 1,512 s at a load of 12 to 20. One was D205's: a stand-in watch that said it was worn, on a body that did not (`LineAlert`), green since, with the real wearing beside it (`BodyReading`). The other, `requires-declaration`'s sweep of every spec, ran past its limit under load and is green alone.

⭐ **Held for after the food and drink merge** (!936 goes in first: owner, 2026-12-28, *"food and drink goes first"*). Each goes through a file !936 changes, so a run now would be run again. The files are `git diff --name-only origin/master...origin/build/food-and-drink` at `560cb06ca6`.

| held | what !933 or the merge touches in it | the !936 file it goes through |
|---|---|---|
| `sweep-2.dirty` end to end | the entry's tail, the calendar app, every step on foot | `CraftingLogic.ts`, `RecipeCatalogue.ts` (24), `Stock.ts` (22), the lounge's rows (10, 12, 13, 21), `CommandLogic.ts` |
| `court.dirty` + `moderation-go-live.dirty` | the entry's tail | `CommandLogic.ts`, `api/prompt.ts` |
| `economic-bootstrap.dirty` | sized stock, what a commission is | `Stock.ts`, `ConsignmentShelf.ts`, `commerce/PricedOffer.ts`, the greengrocer's and grocer's counters |
| `floor.dirty`, `floor.census.dirty` | `LawCatalogue` | `LawCatalogue.ts`, `governance/Law.ts` |
| `organism-sleep.dirty`, `sleep.dirty` | a body's own size and mass, `Vitals`, sleep's runs | `Character.ts` (the night's line), `Vitals.ts`, `ThermalRegulation.ts`, `behavior/fends.ts` |
| `field-population.dirty` | the livestock's size and hooves, footing on every crossing | `trade-farming` (323 files), `trade-ranching`, `husbandry/Bonded.ts` |
| `zone-instancing.dirty` | footing on every crossing, a restart behind held doors | `stuff/Template.ts`, `spatial/Container.ts`, `TemplateApplier.ts` |
| `paths.dirty` | `TemplateApplier`'s refused field | `stuff/Template.ts`, `TemplateApplier.ts`, `Collections.ts` |
| `input-limits`, `forums` | the entry's tail | `CommandLogic.ts`, `CommandLineLogic.ts` |
| `front-page.dirty` | the calendar app, `Stock` | the general store's business, `Stock.ts` |
| `hiring.dirty` | issued clothes cut to size | `thing/AttendancePoint.ts`, the lounge's business, `archetype/Archetype.ts` |
| `blood-economy.dirty` | the suture's date | `trade-medicine`, `Metabolic.ts` |
| `pets.wire`, `pets-offer.dirty` | a kept animal's size | `husbandry/Bonded.ts`, `Edibility.ts`, `metabolism/Eating.ts` |
| `stream-arrival` | the entry's tail | `CommandLogic.ts` |
| the walk (`sweep-2-walk`) | nothing: no client file changed, and no station's flow | `client/…/CommandBar.tsx` |
| the doors' measurement | – | the greengrocer's, grocer's and merchant's counters and the bar change what is laid down: read the log's *the places stood in* once |

None of them is shown wrong by this merge: what they prove was green at `cd6cb4ec73`, and the two pieces of this build that !933 touched (the entry, the crossing) are in the runs above.

### Notes for the food and drink merge (!936 goes in first; read 2026-12-28 at `560cb06ca6`)

What must survive on OUR side. Our moves emptied places their edits land in, so most of it is a conflict against a deletion, or a new file that calls a name that is gone. The typecheck finds the second kind; the first kind and the four ⛔ below it does not.

**⛔ Four places where both sides can be kept and the result is wrong**

1. **Which recipes a build could be.** Ours narrows by the FIRST thing put in: `recipesTaking(categoriesOf(contributions[0]!))`, on the ground that a faithful build uses everything. Theirs has slots a cook may leave out (`optional`, `upTo`, `oneOf`), seasonings that fill no slot at all (`pinch`), and things known by what made them (`madeBy`, asked for as `recipe:<word>`), so the first thing in may be one no slot names, and the dish is silently not found.
   The narrowing must ask for the union over every contribution of its category, its tags and `recipe:<word>` for each `madeBy`, less what is only a seasoning. Their loop over `allRecipes()` (`matchBuild`) then runs over that list. A steep (`req.steep`) goes the same way.
2. **The key a recipe is kept under.** `inputKeys` in `RecipeCatalogue` reads `slot.category`. A `RecipeSlot` has `asks` (one, or the several of a `oneOf`): the keys are `getInputSlots().flatMap((s) => s.asks)`. ⚠ It compiles as it is: their `category` is a getter that answers the FIRST of a `oneOf`, so a dish made with the second (suet for fat) would be in no answer. `isCarving` and `curingRecipeFor` read a slot too: take their `slot.answers(…)`, over OUR `recipesTaking(tags)` and `recipesWorkedWith(CARVING_EDGE)`, never `allRecipes()`.
3. **Acid in the growth law.** Their `f_pH` is added inside `Freshness.growthRate`, `advance` and the two reconcile functions; those are gone here. In `MaterialLogic`: `spoilageGrowthRate(material, tempK, water, ph)` multiplies by `max(moldShare, acidTerm(ph))`, `advanceSpoilage(…, extraRatePerHour, ph)` passes it on, and `MaterialApi`'s two forwards take it. ⚠ `ph` defaults to the material's OWN acid: a default of 7 compiles and a lemon rots like bread. `acidTerm` is shared with `Contamination.growthRate`, whose own default is 7 on purpose, and which has no mold share.
4. **A dose that nobody's recipe judges.** Their `ThermalDose.donenessOf(doseS, null)` stops at *overdone* (`min(doseS / 60, 1.5)`), so three minutes at the boil no longer reads *burnt through* on a raw cut. That line is `donenessOf` in `CraftingLogic` here and still reads `doseS / 60`.

**File by file**

| file | the rule that must survive |
|---|---|
| `lib/material/Freshness.ts` | The slot gauge and the mixin only: no static formula, no dial, no `materialShadow` (a payload with nothing of its own is `{}`). `steepIn`, `getPh`, `getImparted`, `setImparted`, `getPoured` stay here as instance methods and call `MaterialApi.blendSpoilageLoads`, `freshnessBandFor`, `withSpoilageDose`, `isPerishable`, `hostTemperatureK`. |
| `lib/material/Material.ts` | `servingKgOf()`, `servingsOf(kg)`, `waterActivityOf(water)` are the material's own, over `getServingKg()` and `getWaterActivity()`, which answer `0` on the base. `kilogramsIn`, `litresIn`, `heatCeilingK` sit beside them. ⚠ `heatCeilingK` asks the material which capability it has: `lint:host-branches` will count two; two base getters answering `0` are this file's own way. They drop the re-export of the taste lists; keep it dropped. |
| `lib/material/Edibility.ts` | The row's `servingKg` only answers `getServingKg()`. Their comments name `MaterialApi.servingKgOf`: it is `Material.servingKgOf`. |
| `lib/material/Contaminable.ts` | Water is `material.waterActivityOf(water)`. The clock is read through `Freshness`'s module, not `api/worldclock` (load order, D44). |
| `lib/material/Fusion.ts` · `metabolism/BlendLabel.ts` · `Elimination.ts` | `m.servingKgOf()`, `m.servingsOf(kg)`. |
| `lib/material/Moisture.ts` · `Composition.ts` | Only comments are ours. |
| `api/material.ts` | No serving calls here. Spoilage is, each forwarding to `MaterialLogic`. `lint:api-gates` is **1517** and only falls; their `advanceMakeup` states its gate, so it adds nothing. |
| `platform/idea/api/MaterialLogic.ts` | One growth law and one kill curve, as module functions beside their `MakeupFold`. No state at module scope (`lint:logic-state`). |
| `lib/craft/Batch.ts`, `Pinch.ts` (new, theirs) | `Batch` holds what `CraftingLogic.resolveSpoilage` did. It arrives calling `Freshness.killOver` / `killTemperatureK` / `doseFor` / `blendLoads` → `MaterialApi.killOver` / `killTemperatureK` / `spoilageDoseFor` / `blendSpoilageLoads`; `ThermalDose.wantedDoseS` / `scorchedAtS` / `defaultHoldS` → functions in `CraftingLogic` here, of which only `CraftingApi.defaultHoldS()` can be asked from outside. The other two need a gated `CraftingApi` static each, or the caller hands them in; not a static back on `ThermalDose` (`lint:lib-statics` is **464** and only falls). |
| `platform/idea/api/CraftingLogic.ts` | The doneness arithmetic is here. Delete our `resolveSpoilage` hunk with theirs, after moving its four calls (above). `material.servingKgOf()`, `MaterialApi.isPerishable`. Wearables added `enoughFor` (the claim loop in `craftImpl`) and the hoof branch in `fitImpl`: both must still be there. |
| `api/crafting.ts` | `defaultHoldS`, `doseOver`, `scorchOver`, `scorchCeilingFor` and the band; `enoughFor`; `FitReplaced.words`. |
| `lib/craft/Recipe.ts` | A stage with no hold takes `CraftingApi.defaultHoldS()`. |
| `platform/idea/catalogue/RecipeCatalogue.ts` | Both keepers are rewritten by the load, which every written recipe runs again; an answer keeps the catalogue's order (`rank`). A new way to ask for recipes is a third key, not a walk. |
| `lib/craft/ManualBuild.ts` · `Butcherable.ts` · `Comminuting.ts` | `MaterialApi.blendSpoilageLoads`; a cut starts from `advanceSpoilage(spoilageInoculum(), …)`; `material.servingKgOf()`. |
| `lib/bulk/Bulkable.ts` · `platform/idea/api/BulkableLogic.ts` | A pour blends by `MaterialApi.blendSpoilageLoads`. In `Bulkable` only a comment is ours. |
| `lib/thermal/ThermalDose.ts` | No statics. `BLACKENING`, `isStillToCook`, `writeDownIfRuined`, `blacken` stay on the gauge and the mixin, asking `CraftingApi` for the band. First touch is known by the sample, not by a stamp of 0 (theirs, and right). |
| `lib/thermal/Thermal.ts` | The mixin stops when its host has left the world while the air was asked (`isDestroyed()` after the await). `mixPour`'s blend is `MaterialApi.blendSpoilageLoads`. |
| `lib/character/Character.ts` | `isHeldAbsent`, the freeze in `reconcileSleep`, `onRestored` → `refreshAmbient`, `settleToLeaving`, and `_inNight` as a protected FIELD (a method call there crosses a circle's edge). `DiningMixin` and `DietaryMixin` wrap the same stack: run `lint:mixin-order`, `mixin-shadows`, `hook-chains` on it. The one `WorldClockApi` import (wearables and we each added it; git kept two). |
| `lib/creature/Creature.ts` | Not theirs at this commit. Ours: `admitWhile` is `SelfOnly`. Wearables': `FootingMixin` just inside `PostmortemMixin`. |
| `lib/metabolism/Palate.ts` | Theirs. What it learned is kept at `onDestruct`, chained: check it on a shade, a circle's body and a second body of one person (D168: one store per person, and nothing comes out of a circle but `Contacts`). |
| `lib/retail/Stock.ts` · `ConsignmentShelf.ts` | A counter whose record stands is not stocked as it is made (D184). `postedPriceOf` is an override with `super`; `consignor.label()`; `MaterialApi.freshnessBandFor`. Wearables: `singleRefusal`, `sellSized`. Their `toAnyone` and `fare` are new members beside these. |
| `stuff/Template.ts` · `TemplateApplier.ts` | Wearables' `bornLine` overlay in the cast loop and the refused `neverAuthored` field must both still be there. |
| `platform/idea/catalogue/LawCatalogue.ts` · `governance/Law.ts` · `cleanliness/Commons.ts` · `Hygiene.ts` | Wearables rewrote these: a law knows no subject, `NormSubject` constants stand beside whoever judges them. A norm of theirs (the lounge's house rules) is such a constant, not a field on `NormClause`. `static boundaryRole = 'commons'` stays. |
| new `SensationCatalogue`, `PlaceSettingCatalogue` | Each states its `boundaryRole` in its own body (`lint:boundary-roles`), and `diet`, `season`, `arrange`, `taste` typed inside a circle give an answer or a shipped refusal: add them to `circle.dirty`. |

**Tests that will fail for one reason each.** Theirs call `Freshness.growthRate`, `bandFor`, `advance`, `doseFor` (`Freshness.ph`, `Lacto`, `CraftingLogic.composition`): the `MaterialApi` names. A test that WALKS somebody into a bare `new Place()` meets *not a place or a vessel anything can enter*: use `Location` (seen in `curing`, `bar-serves-its-menu`, `Cutlery`, `BurntTongue`, `CancelController`, `Thermal.*`; only those that cross need it).

**Order.** After resolving, before the typecheck: `lib/material/__tests__/Material.test.ts` and `lib/connection` tests (a `lib/` file importing `CraftingApi` or `MaterialApi` is where the load order breaks). Then the gates `api-gates` · `lib-statics` · `logic-state` · `set-scans` · `duck-typing` · `host-branches` · `mixin-clusters` · `mixin-order` · `mixin-shadows` · `hook-chains` · `silent-catch` · `boundary-roles` · `perishable` · `pathogens` · `doneness` · `schema`, a `reset:db`, and the held drives (§ above). Read the boot log's *the places stood in*: the bar and the counters hold other goods now.

### W0 probe (2026-12-24, build-4, wire world on 2019, test world with every pack, dirty DB, box load ~11)

A throwaway wire file leased a Duncan Hall dorm (Katie → `unit-1`, a keyed `CirculationWarren` room) for one player
and put another aboard the Hesper (`go hesper` from the estuary mouth); both signed out; `restartWorld()`; each signed
in again with its saved cookie (roster → `play`). Per-await timings came from temporary `console.info` marks in
`Login.playCharacter`, `PrimaryAvatar.onCreate`, `Avatar.enter`, `PersistableLogic` (`restoreRecordOnce`,
`restorePlacement`, the keyed anchor) and `PlayerLogic.materializeAvatar`; all removed, none committed.

| | dorm (cold room) | ship (Hesper's deck) | dorm, second login (room standing) |
|---|---|---|---|
| wall, socket open → in world (roster + `play` + first `look`) | 2,674 ms | 845 ms | 717 ms |
| server, `playCharacter` total | 2,403 ms | 341 ms | 611 ms |
| `loadAvatarForUser` (the clone + `onCreate`) | 2,131 ms | 135 ms | 396 ms |
| └ `materialize` | 2,023 ms | 109 ms | 373 ms |
| &nbsp;&nbsp;└ `restorePlacement` | 1,644 ms (`admitFor` 1,633) | 16 ms (`standUpCraft` 1, `watchRoom` 1) | 243 ms (`admitFor` 237) |
| &nbsp;&nbsp;└ the body's `restoreState` | 294 ms | 38 ms | 51 ms |
| &nbsp;&nbsp;└ `reoccupy` + `onRestored` | 77 ms | 51 ms | 76 ms |
| `enter` | 271 ms | 204 ms | 214 ms |

Top five awaits — **dorm:** `admitFor` 1,633 (the unit room's own `restoreState` 300 of it; a boot restore of the
potter's shop, 4,910 ms, ran beside it on the loop) · the body's `restoreState` 294 · `autoLookOnArrival` 138 ·
`reoccupy+onRestored` 77 · `refreshModerates` 30. **Ship:** `autoLookOnArrival` 123 · `reoccupy+onRestored` 51 ·
`restoreState` 38 · `recordFirstArrival` 23 · `restorePlacement` 16. `applyStartLocation` never ran (D19). Wall time
of the probe run: 518 s (two boots).

### The finalize audit's fixes, the security half (2026-12-28, build-4, D207–D216)

Each file on a fresh database, port 2019, load 3–8, commit `25a72588c6`.

| file | result | wall |
|---|---|---|
| `platform-smoke` + `circle.dirty` (on D207, D208) | 16 of 16 | 244 s |
| `circle.dirty`, again on all of them | 6 of 6 | 235 s |
| `avatar-family` + `identity-kernel` | 7 of 7 | 238 s |
| `sweep-2.dirty`, steps 1–7, 11, 32 | 6 of 6 | 364 s |
| `zone-instancing.dirty` | 11 of 11 | 564 s |
| `privacy-holes.dirty` | 8 of 14, then 14 of 14 | 464 · 609 s |

The six reds of the first privacy run were the file's: it had not been touched since 12-18, and read *horticulture* for
*Horticulture*, an old readers' line, and a folder's own name as something found inside it.

**Cost of D207 and D208** (W1's bench, three interleaved pairs, load 9–12, medians): create 169 · 255 · 161 µs before,
198 · 163 · 144 after; sync create 89 · 118 · 83, then 104 · 94 · 78; move 110 · 176 · 103, then 144 · 111 · 100. Nothing
outside the box's noise: neither path asks whose a keeper is. A read of a keeper through its Api costs about 1.6 µs more
(7.6 → 9.2).

### W1 cost (2026-12-24, build-4, risk 1)

A micro-bench over the test bootstrap (no world): `StuffApi.create` + `destruct` of a `ContainableMixin(DetailedMixin(Idea))`
(×3,000), the same through `createSync` (×3,000), and `ContainmentApi.move` between two boxes (×15,000); medians of 11
trials, **the funnels switched ON and OFF alternately inside one process** (a temporary global read at the four hot
call sites, never committed) — separate runs drifted ±25 % with the box's load (3.5–10) and could not resolve the
change. `call-security-performance.baseline.json` is a quiet-box WORLD drive (login and `say` p95s, ~20 min with
`WIRE_QUIET=1`); the box was never quiet this session, and its timed steps measure a whole login, where a 3 µs
funnel is invisible — so the bench above is the measurement, and the drive's timed steps are W12's on a quiet box.

| | OFF | ON, through the tiers | ON, with the class mark (D20) — run 1 · run 2 |
|---|---|---|---|
| create + destruct (async) | 170 µs | +22.9 µs (+13.5 %) | +6.1 % · −4.2 % |
| createSync + destruct | 83 µs | +30.7 µs (+36.8 %) | +7.1 % · −2.1 % |
| `ContainmentApi.move` | 89 µs | +10.7 µs (+12.1 %) | +4.1 % · +3.4 % |

Stages of the through-the-tiers path (move, separate runs): the `KeptApi.touch` static alone ≈ +1.5 µs; `logic()`
≈ +1.5 µs more; the logic's and the registry's proxied dispatches the rest. Wall time of the bench runs: ~45 s each.

### W8 probe (2026-12-26, build-4, wire world on 2019, every pack, local Mongo, three sibling builds on the box)

A throwaway drive let three dorm rooms and put a player aboard the Hesper, restarted the world three times and picked each
character with its place cold, then again. *wall* is `play` → the first `look` answered; *busy* is how much of the pick the
event loop was held by other work (a 20 ms timer's lateness). Temporary marks, none committed.

| pick | box load | wall | server | busy | what it waited on |
|---|---|---|---|---|---|
| **before the cut** | | | | | |
| dorm, cold, minutes after boot (r0) | 15.5 | 8,422 ms | 7,858 | – | institution + lobby 3,465 · its room 736 · corridor 245 |
| dorm, 2nd unit, cold | 15.5 | 7,504 | 7,364 | – | its room 2,584 · corridor side 808 |
| dorm, 3rd unit, cold | 15.3 | 13,011 | 12,087 | – | its room 2,516 · corridor side 8 |
| dorm, cold (r0′) | 21.1 | 20,734 | 15,617 | 68 % | institution + lobby 5,431 · its room 1,929 · corridor 2,603 |
| dorm, again, warren standing | 15.4 | 1,918 | 1,735 | – | its room 752 · corridor 23 |
| ship, standing | 15.5 · 21.4 | 1,660 · 2,771 | 1,385 · 1,838 | – · 66 % | nothing to stand up |
| ship, asleep | ~15 | > 30,000 (once) | stand-up 22,127 · 4,746 | – | the ship |
| **after it** | | | | | |
| dorm, cold, minutes after boot (r1) | 11.6 | 10,796 | 9,330 | 72 % | institution **227** · its room 3,253 · way out 227 |
| dorm, room cold, world awake | 7.6 | 1,089 | 933 | 17 % | its room 379 · way out 15 |
| ship, standing, minutes after boot | 15.8 | 21,868 | 16,366 | 95 % | nothing: one block of 8,644 ms fell in `enter` |
| ship, asleep, world awake | 8.9 · 7.8 | 4,545 · 5,203 | 4,275 · 1,743 | 61 % · 27 % | deck 3,071 · 845, hold 179 · 138 |

**#68** (*Connecting…* for over 20 s) is a browser reload on the live box in October, when the roster still stood up every body
of the account (since fixed, #303's first half). With the world awake no return took it: 0.3–5.2 s. Picks of over 20 s came
only in the minutes after a boot, which is D92's cause, not a pick's own.

**The drive's step 11** (fresh pick after `restartWorld`, the world awake 6–19 s after its doors opened): dorm room 2,149 ms (load 4)
and 2,973 ms (load ~8); Hinkley house, 8 rooms, 4,484 ms; the Hesper's deck 1,059 ms. `zone-instancing.dirty` on a fresh
database: steps 1, 2, 4–9 and 11 green. Steps 3 and 10 are red on one check, *the map lists the house's rooms*: master's, not
this branch's (D94). What step 10 asserts after that check has not run. ⭐ Since D170 (2026-12-27): 11 of 11, that rest of step 10 included.
It buys lots and ships, so a second run on one database also reds 4 and 7.
Somebody P was told the name of, who signed out and came back in the bedroom, had no name in P's `who` in three of five runs
of step 4: the bedroom was dark (D95). The step reads `who` by the id it prints.
