# Live ops — implementation plan

Executes [live-ops-requirements.md](../requirements/live-ops-requirements.md) (owner rulings 1–5 and the *Surface
decisions* included). **Kind:** infra. **Lead end:** kernel. One box follows master: a merge the engine can reload goes
live in place, a merge it cannot waits for the Prime Minister's `reboot`, every planned stop runs an in-game countdown,
the game shows the version it runs, and four repairs land on the boot, install and archive paths (#281, #46, #47,
#255). CI stops deploying; it builds the client when the client changed and a Docker image on the Friday tag.

Seed: [releases-slate](../slates/platform/releases-slate.md) § 0–5 and its reuse ledger (every row is accounted for
in *New substrate* below).

---

## ⛔ For the owner before `/build` — one conflict, the product gaps, two host flags

The build does not start until these are answered. None is decided below; where the plan needs a value to be
executable it names the gap (`G3`) and the build leaves it as a named constant or row to fill.

### A requirements conflict (not a gap — the requirements say something the engine cannot do)

**C-1. "A class or mixin → new things only, applied live" is true only for a file the engine resolves by path when it
is used, and that no other source file imports.** Verified at plan time with a three-file probe under the repo's own
`tsx` (a leaf importing a mixin; reload the mixin, then reload the leaf: the leaf still composes the **old** mixin,
because a re-evaluated module resolves its imports from the module cache). `HotReloadApi.reload` re-evaluates one
file; it does not re-wire the files that import it. So:

| what changed | what the engine can do today | share (regex census, plan time) |
|---|---|---|
| a leaf class a row's `class:` names, imported by nothing | new things only — as the table says | ≈ 447 of 729 class files |
| a mixin, a value class, an abstract base (`lib/**`) | **nothing live** — every composer was already evaluated against the old one | 847 files, all of them |
| a class, controller or logic file that another file imports (a base controller, a shared base) | **nothing live** for the importers | ≈ 282 of 729 classes · 92 of 777 controllers · 27 of 87 logic files |

The plan as written takes the requirements' own last row (*anything the table does not name → restart, fail closed*):
a changed file with a static importer reads as **restart**, and the table's *live* and *new things only* rows apply
only to files the engine resolves at use (D4). The alternative, re-evaluating a mixin's whole dependent graph in place,
is new engine work on the loader hook with duplicated module state as its hazard; it is not in this plan (*Deferred
seams*). **The owner rules:** accept the narrowed rows (the PM sees mixin merges waiting for a reboot), or return to
requirements for the graph reload.

**C-2. Merges are applied in order, so one waiting merge holds every merge behind it.** A later merge's files may
depend on the waiting one's (a controller calling a new Api static), and nothing derives that. The goal *"a merge that
can go live without a restart is live within minutes"* therefore holds only while no restart is waiting. The plan
applies in order (D5); its line is gap G4.

### Product gaps (P16) — perceivable things the surface does not list

| # | gap | where it bites |
|---|---|---|
| G1 | **The countdown's length when the box starts it** (a service stop, a machine reboot, the deploy script run with no duration). The sheet gives the PM's `in`/`at` and a 1-minute minimum, nothing for the box. | W3, drive 6b |
| G2 | **A second `reboot in`/`at` while one is scheduled** — replace it or refuse — and the lines for: a duration under `1m`; a time that does not parse or has passed; `reboot cancel` with nothing scheduled. | W3 |
| G3 | **May an agent schedule or cancel a reboot** through an access token (`agents:` on the view; the default is *allowed*). | W3 |
| G4 | **`update` lines for four states the transcript lacks:** a merge that could go live but sits behind a waiting one (C-2); a client merge whose bundle CI has not built, or failed to build; the box's checkout unable to fetch or diverged from master; a merge applied by the last reboot. | W5 |
| G5 | **What the maintenance page and the client's banner say when the world has not come back within its bound** (drive 15's state, seen from outside the box). | W3, W7 |
| G6 | **The phone has no status bar** (client-shell.md: absent below the breakpoint). Where the version and the *Reboot in 5 min* countdown show there. | W4 |
| G7 | **The Bugs subject is not shipped.** No `bugs` subject exists in any pack (21 subjects ship; Help is `/platform/help`). Its path, readers and lit surfaces; and the **name of the subject key** that makes its posts carry the version. | W4, drive 2 |
| G8 | **The two settings' key names** (the quiet hour; the phase label). | W1, W3 |
| G9 | **The front door's sentence once the wipe ends** (*"citing Record Act Art. 3's lapse"* — no line is given; today, with no policy set, the front door says nothing about resets). | W7 |
| G10 | **The Record Act provision** (ruling 2: never member state; a wipe announced 7 days ahead). Law text is the owner's, one provision per conversation; this plan ships none. | — |

### P2 host flags — each a question to the owner, with the share that answers yes

| flag | host | share that answers yes |
|---|---|---|
| H1 | `writtenIn` on a forum `Entry` | posts in **1 of 21** shipped subjects (Bugs). Stored **absent**, not empty, everywhere else (D17). |
| H2 | the stamp key on a `subject` document | **1 of 21** subjects states it. |

Nothing else in the plan puts a member on a host that mostly answers no: the reboot's state is the app's (one app),
the version is the build's (one build), and the two seams that consult the schedule (`Avatar.enter`, the scheduler's
`start`) call a read and hold nothing.

---

## Grounding

Verified by opening the files, 2026-12-16, on `reqs/live-ops` (master merged).

**The build stamp.** Written by `deploy/dev/update.sh` (appends `SAXONBERG_BUILD_SHA` / `SAXONBERG_BUILD_AT` to
`/srv/saxonberg/.env`). Read in exactly one place: `packages/server/src/backend/BroadcastFeed.ts` `buildStamp()`
(private, cached for the process, → `StreamBuild { sha, at }` in `packages/types`). Nothing else reads it; the string
`version: '0.1.0'` in `services/Server.ts`'s `/` fallback is a literal.

**The stop today.** `packages/server/src/services/Server.ts` `setupShutdownHandlers()`: `SIGTERM` and `SIGINT` both
`await this.stop(); process.exit(0)`. `stop()` runs `AppBootstrap.shutdown()` (`backend/AppBootstrap.ts:285` — the
world clock's snapshot, `RecordApi.flush()`, then `PersistableApi.captureAtShutdown()`, which logs
`shutdown captured <n> persistable host(s) in <ms> ms (<f> failed)`), **then** `backend.closeAllConnections()`, then
closes the HTTP server. So players stay connected, and can act, through the whole save.
⚠ `deploy/dev/saxonberg.service` has **`TimeoutStopSec=30`** and `Restart=on-failure`: on the box systemd kills the
server 30 s into a save that measured ~300 s (#197). The batched capture keeps what it wrote; the rest is lost. Nothing
sends a line to anyone.

**Boot.** `packages/server/src/index.ts` runs `AppBootstrap.run()` to completion **before** `new Server(port)` listens,
so the port is closed for the whole cold boot (245–251 s measured, testing.md) and Caddy answers 502.
`AppBootstrap.run`: `closeWorld` → `PersistenceManager.connect` (which calls `createIndexes()` itself,
`backend/PersistenceManager.ts:595`) → `PackApi.install()` → `AppSettings.warm()` → hooks → command preload → Api needs
→ the manifest → spawn sweep → roster → relay readers → `openWorld`.

**Indexes.** `PersistenceManager.createIndexes()` issues `plannedIndexes()` (the schema docs' authored indexes plus the
derived `circleScope` partial per stamp collection), each attempted independently; `ensureIndex` replaces a same-key
index on codes 85/86/67. **Nothing drops an index no doc declares.** Eight scripts also call
`PersistenceManager.connect` (`scripts/reset-db.ts`, `dump-indexes.ts`, `record-sizes.ts`, `wire-world-census.ts`,
`purge-test-characters.ts`, `moderation-addresses.ts`, `archive.ts`, `src/tools/illustrate.ts`). No session store or
other library creates indexes (`createIndex(` appears only in `ensureIndex`).

**`config` and the PM seat.** The view carries `validators: [/lib/command/validators/requiresPrimeMinister]`
(`CompactApi.holdsOffice(giver, 'prime-minister')`), and the write decides again:
`AppLogic.setSetting` (`platform/idea/api/AppLogic.ts:122`) reads `ExecutionContextApi.getActingAuthor()` and refuses
`not-seated` unless that actor holds the seat. The validator's wording is `config`'s (*"…to <verb> the world's
settings"*), so a second verb cannot reuse it for a different sentence.
`AppApi` (`api/app.ts`) already holds the app's runtime state as Api statics (`#worldOpen`, `closeWorld`/`openWorld`),
and its docstring names maintenance as the same switch.

**`pack sync`.** `PackLogic.reconcilePack(rp, { rehydrate })` is the one implementation behind `install` (boot,
`rehydrate: false`) and `sync` (verb, `true`). A live sync reloads the pack's changed `src/` files through
`HotReloadApi.reload` first, then reconciles three-way against `pack_installs`; a row changed on both sides is kept and
recorded as a conflict (`both-changed`), a row the pack dropped that the database edited is `deleted-vs-edited`.
The tail `rehydrate(changed, deleted)` (`PackLogic.ts:3097`) re-applies changed rows with
`TemplateApi.restoreFromTemplate` and **destructs every instance `StuffApi.findByIdentityPath(path)` returns for a
deleted row** — the singleton filed there and every unstamped clone of the row, wherever it is, a player's hands
included. It never looks at records of hosts that are not loaded.

**"In a person's keeping" already has a predicate.** `Container.isKept()` (`lib/spatial/Container.ts:746`,
persistence-model D1): a host that composes `PersistableMixin`, `shouldPersist()` and `capturesAtShutdown()` keeps;
anything else asks its own container up the chain; `Creature.isKept()` overrides (a body keeps itself or nothing).
furnishing.md's table is the requirements' list: carried by a player, in a kept room, in a kept container; a street
keeps nothing. A kept host's contents are captured in `holder_snapshots` as `{ templatePath, state, placement }`
entries, recursively (`lib/persistence/PersistenceSlice.ts`); only `PersistableLogic` interprets `state`.

**Title drift (#46).** `PackLogic.applyRequiresFor` calls `ParcelApi.grant(claim)` per claimed extent;
`ParcelRegistry.grant` (`platform/idea/registry/ParcelRegistry.ts:487`) answers `granted` · `kept` (same holder) ·
`conflict` (any other holder — *"there is no migration branch"*). A conflict is recorded and the title left; then
`soldPredicateFor` skips every domain row whose covering parcel's owner is outside the pack's holder set
(`skip-sold`), reported as one clause of the per-pack install line. `finishRequires` then overwrites
`record.requires` with the new manifest, so the install record forgets the former holder after one reconcile.
`parcel_events` is the chain of title: `grant` (the installer) · `transfer` · `subdivide` · `publish` · `offline`.

**The nightly wipe.** `ResetWarden` (boot entry) arms only when the operator set `world.reset.mode`; `enforce` also
needs `world.resetPolicy`, the prose `/auth/status` hands the front door (`services/auth/AuthRoutes.ts:207`), which
`StartScreen.tsx` renders only when present. Both are operator-set on the box (no pack ships them). The wipe job calls
`PackApi.reprovision()`; nothing else does. `groups`, `parcels`, `parcel_events`, `holder_snapshots`, `users`,
`forum_entries` are `reset: wipe`; `pack_installs`, `content`, `app_settings`, `world_state` are `keep`.

**Durative acts.** Every act starts at `SchedulerApi.start(engagement)` → `SchedulerLogic.start` →
`SchedulerRegistry.start` (`platform/idea/registry/SchedulerRegistry.ts:220`), which holds every engagement in
`engagementsById`. activity.md reserves a `restart` abort reason for *"the shutdown-lifecycle subsystem"*; it does not
exist. ⚠ The `Voyage` is held by a craft and re-established at boot from three persisted fields; an abort clears them.

**The client.** `services/websocket.ts` retries `1·2·4·8·16·30·30 s` then gives up (`link: 'dropped'`,
`ReconnectBanner`); `DroppedRow` and `CommandBar` word the states. `StatusBar.tsx` is the desktop footer (preview ·
outdoors · tray) and is **absent below the breakpoint**. The front page's facts ride `/auth/status` (`online`,
`resetPolicy`); `StartScreen.tsx` has a `FrontFooter`. State pushes use one wire: a class composing
`SubscriptionSourceMixin` plus a row (subscription.md: *"a new kind of state is a new SOURCE"*); `PressFeedSource` is
the same-for-everyone precedent, its snapshot riding `connection-established`.

**Hot reload.** `HotReloadApi.reload(absPath)` re-imports one file with `?hmr=N` and registers its class exports;
`StuffApi.clone` reads the registry, so controllers (cloned per command), brains (re-resolved per beat) and rows'
leaf classes pick it up. A logic singleton needs reload **and** destruct of `/platform/idea/api/<feature>`; a hook
needs `HotReloadApi.reloadHookManifest()`. It never type-checks (the `reload` verb does, out of process). Api classes
are not reloadable. See C-1 for what it does not reach.

**Git in the runtime.** `GitApi` → `GitLogic` (`simple-git` over the checkout): `status` (the dirty set is staged ∪
unstaged ∪ untracked), `diff`, `log`, `publish`, `revert`. Master's merge commits carry `See merge request
panterasbox/saxonberg!<iid>` and the MR's title as the second subject line, so a merge's identity, title and changed
files (`git diff --name-status <first-parent> <merge>`) are all in git.

**The archive (#255).** `ArchiveStore.nameFor(at)` is minute-grained; `land()` writes the box copy with no `wx`
(`backend/ArchiveStore.ts:159`), the off-box copy with `wx`; `#keepNewestOnBox` keeps the newest 14 of every copy,
hand-made included.

**Press.** `press post <headline> --body … --kind changelog --as /compact/press` exists; `content/compact/press.yaml`
is the office. Nothing drafts notes.

**CI.** `.gitlab-ci.yml`: `deploy-dev` (manual, builds the client) → `deploy-dev-ship` (SSH: env, fast-forward,
bundle, `update.sh`); `build-image` on any tag; `deploy-prod` manual on tags. The `Dockerfile` copies four
`package.json` files before `pnpm install --frozen-lockfile`; the workspace now has ~75 (every content pack, wire,
rodney), and the image has not been built since they were added — **assume it does not build** until W0 says so.

**Ratchets in the way.** `lint:boot-entries` holds the manifest total at 68 (*may fall, never rise*).

---

## ⭐⭐ New substrate

Each line: the ledger row, or *genuinely new* and what was searched. P10–P13 (and P17 where it broadcasts) per item.

| # | item | kind | ledger row | P10 metadata is a document | P11 no caller branches | P12 not a synonym | P13 on the right host |
|---|---|---|---|---|---|---|---|
| S1 | `DeployNeed` (`lib/update/DeployNeed.ts`) | value class + the six-word vocabulary + the path → need table | *deciding what a merge needs* — **genuinely new** (searched: `tools/source-fingerprint`, `scripts/test-near.ts`, `HotReloadApi`, `PackLogic.staleCodeOf`; none maps a path to a consequence) | The table is **code**, not a document: it is the engine's own statement of what it can reload, and a row an author could edit would let content lower a need (ruling 1: never lowered) | One read, `DeployNeed.of(files, importers)`; no caller inspects a file's kind | No existing call classifies a path | Its sentence is *what a changed file costs the running world* — all it holds |
| S2 | `BuildVersion` (`lib/update/BuildVersion.ts`) | value class | *the version stamp* — reuse the stamp; the class is the one wording | n/a (computed) | — | Replaces `BroadcastFeed.buildStamp` and the `0.1.0` literal, both deleted | *the build that is running, in words* |
| S3 | `update_events` + `UpdateEvent` (`lib/update/UpdateEvent.ts`) | collection + its Document | **genuinely new** (searched: `archive_events`, `diagnostics`, `world_state` — one row by invariant — and the `documents` store, which is title-gated paper; nothing records a boot, a stop or an applied merge) | A ledger the system appends, not a vocabulary read by name → a collection (P10's own line: history is a ledger) | — | — | One row per boot, planned stop or applied merge |
| S4 | `MasterFollower` (`backend/MasterFollower.ts`) | backend class | *pulling master and swapping in a build* — **generalize** `update.sh` | n/a | — | — | Integration with the outside (git's remote, the bundle store) ends here (P27); it hands the mudlib classified merges |
| S5 | `BuildSource` (`platform/idea/source/BuildSource.ts`) + its row | subscription source | *the client coming back* — generalize, through the one wire | The row is the source's address, as every source's | — | Not a new message type; the seventh source | *the running build and the scheduled reboot, the same for every session* |
| S6 | five controllers, two views (`update`, `reboot`) | command layer | *a PM-only system verb* — reuse the gate | views are documents | — | — | IO only (P5) |
| S7 | `restart`, the sixth framework abort reason | vocabulary member | activity.md reserved it | engine vocabulary (`AbortReasonRegistry`) | — | Not `cancelled`: nobody chose it | the scheduler's |
| S8 | `MaintenanceListener` (`services/MaintenanceListener.ts`) | transport class, outside `src/mud/` | *a plain maintenance page* — **genuinely new** (searched `services/`, `backend/*Routes.ts`) | — | — | — | Holds the port while there is no world |
| S9 | the stamp key on `subject`, `Entry.writtenIn` | kind key + field | *the Bugs stamp* — generalize | the key is on the document | The entry is stamped by the subject's own answer at `create`; no caller asks which subject it is | — | H1/H2 — the owner's |
| S10 | `deploy/needs/<branch>.yaml` | tracked file, one per raising build | *the author's surface* — the plan decides where it lives (D6) | a file in the diff, read from git | — | — | — |
| S11 | box tooling: `deploy/dev/prepare.sh`, `update.sh` (rewritten), `tools/release-notes` | scripts | *a deploy that waits* — fix; *the weekly notes* — the draft is new | — | — | — | — |

**The slate's reuse ledger, row by row:** applying code in place → reuse `HotReloadApi.reload` (D7), narrowed by C-1 ·
applying content in place → reuse `PackApi.sync` (D7, D13) · what a merge needs → S1, genuinely new · pulling master →
S4 + S11, `update.sh` generalized · the version stamp → S2, one wording, the stamp read from the checkout (D3) · a
PM-only verb → the seat check in the write, `setSetting`'s (S6) · the countdown → `ScheduleApi` and a line per
connection (D10) · the shutdown save → `PersistableApi.captureAtShutdown`, unchanged, its report on the `stop` row ·
the client coming back → the reconnect machine + S5 · the weekly notes → `press post --kind changelog`, the draft is
S11 · the Bugs stamp → S9 · undeclared indexes → D8 · title drift → D14 · a deploy that waits → D11 · archive names →
W2 · the nightly wipe → disarmed on the box, D20.

**No new Api, no new mixin, no new logic singleton, no new boot entry, no new hook, no new registry, no new document
kind.** New statics go on `AppApi`, `GitApi`, `PersistableApi` and `SchedulerApi` (tables below).

P17, per broadcast: **the countdown and closing lines** go to every connection because every connection is its
audience (a reboot stops everyone; the MCP's `run` returns them); they are sent per `Interactive`, never per body, so
two tabs get one line each. **`BuildSource`'s delta** goes to its subscribers through `SubscriptionApi.poke(source,
null, …)`, the press ticker's shape. **No `EventApi.emit` is added.**

---

## ⭐⭐⭐ The surface, by kind

### Api statics — each with its gate

| static | on | gate | not P1 / P12 / P13 because |
|---|---|---|---|
| `version(): BuildVersion` | `AppApi` | **Public** — a read, the same for a guest | the app's own fact; nothing words it today |
| `scheduledReboot(): ScheduledReboot \| null` | `AppApi` | **Public** — a read (`reboot`, the login line, the scheduler's warning) | the app's maintenance state, beside `isWorldOpen` |
| `scheduleReboot(when: RebootWhen, reason?: string): Promise<RebootAnswer>` | `AppApi` | **Public by design, and the write decides the seat**: `AppLogic` reads `ExecutionContextApi.getActingAuthor()` and refuses `reboot-not-pm` unless that actor holds `prime-minister` — `setSetting`'s shape (controller-liquidity D9). No argument names an actor, so authored code calling it acts as itself | not `setSetting`: it arms a schedule, not a key |
| `cancelReboot(): Promise<RebootAnswer>` | `AppApi` | same as above | — |
| `updateStatus(): Promise<UpdateStatus>` | `AppApi` | **Public**; the merge lists are included only when the acting author holds the seat (decided in `AppLogic`, never in the controller) | one read for `update`, so the PM half cannot be reached by a replaced controller |
| `planStop(request?: { inMs?: number; reason?: string }): void` | `AppApi` | **`SecurityPolicies.SystemRoot`** — the empty-stack process boundary (`Server`'s signal handler), `WorldClockApi.shutdown`'s gate. Nothing in the world can call it | the box's door to the same countdown |
| `head(): Promise<{ sha: string; at: string } \| null>` | `GitApi` | **`SecurityPolicies.SystemRootOf('boot', 'update')`** — the boot sequence and the follower's tick; `null` with no checkout | the one read the version needs; `log` is an author's, gated on what they may read |
| `upstream(): Promise<UpstreamRead>` | `GitApi` | **`SecurityPolicies.SystemRootOf('update')`** — only a root that names the system `update` (the follower's tick) | `GitLogic` already runs git in the checkout; a second git door in `backend/` would be two |
| `advanceTo(sha: string): Promise<void>` · `rewindTo(sha: string): Promise<void>` | `GitApi` | **`SystemRootOf('update')`** | fast-forward and `reset --keep`; `publish`/`revert` are an author's acts on their own edits, these move the tree |
| `recordsCiting(templatePaths: readonly string[]): Promise<Map<string, number>>` | `PersistableApi` | **`FromModule('/platform/idea/api/PackLogic#PackLogic')`** | only `PersistableLogic` may interpret a record's `state` |
| `cancelForRestart(): number` | `SchedulerApi` | **`FromModule('/platform/idea/api/AppLogic#AppLogic')`** | `cancelAll` takes one actor; this is the scheduler told the world is stopping |

Every logic method behind them carries its Api's `FromModule` gate, per method, as its siblings do. `update` is a new system name:
`ExecutionContextApi.runAsSystem(name, fn)` takes any name, and only the frame-mutator allowlist (the framework, the
Api tier, `backend/`) may plant such a root — `MasterFollower` is in `backend/`, so world code can neither plant nor
borrow it. W1's first test is that gate refusing a plain call and admitting the tick.

### Mixin and class methods

| method | on | hosts | reason |
|---|---|---|---|
| the last-minute warning inside `start` | `SchedulerRegistry` | the one registry | the seam every durative act passes; nothing is added to `EngagedMixin` |
| `cancelForRestart()` | `SchedulerRegistry` | — | it owns `engagementsById` |
| the drift rule inside `grant`, outcome `regranted` | `ParcelRegistry` | — | P11: the registry decides; `PackLogic` does not branch on who holds the title |
| the reboot line at the end of `enter` | `Avatar` | the player's body | a connection's event (P13); one call, no member |
| `stampsBuild(): boolean` | `Subject` (`lib/forum/Subject.ts`, value class) | every subject | reads the document's key (H2) |

### Protocols / interfaces — none new.

### Value classes

`DeployNeed` (S1) — built by `MasterFollower` per merge. `BuildVersion` (S2) — built by `MasterFollower` at boot and
after each advance: `{ year, week, phase, sha, at, restartsThisWeek }`, with `label()` (*Saxonberg 2026.51 · alpha*),
`short()` (*2026.51 · alpha*), `stamp()` (*2026.51+4c758d6*), `tag()` (*2026.51.N*).

### Documents, kinds and catalogues

- `content/subjects/bugs.yaml` in the platform pack — a `subject` document (path, readers, surfaces: **G7**).
- `content/kinds/subject.yaml` gains the stamp key (name: **G7**).
- `BuildSource`'s row; the two views; reason rows `content/platform/reasons/reboot-*.yaml` and `update-*.yaml`
  (the lines the transcript gives; the lines it does not give are **G2/G4**); two settings rows (**G8**).
- `update_events` is a collection, not a document (S3).

### Fields

| field | host | collection · reset | empty on |
|---|---|---|---|
| `writtenIn` | `Entry` | `forum_entries` · `wipe` (the rule in the schema doc is unchanged; ruling 3 disarms the job on the box) | absent on every entry outside a stamping subject — **H1** |
| `kind` · `at` · `sha` · `version` · and per kind: `reason`, `by`, `saved`, `saveMs`, `planned` (stop); `tookMs`, `crash` (boot); `iid`, `title`, `need`, `outcome`, `held`, `kept`, `error` (apply) | `UpdateEvent` | `update_events` · **keep** · sandbox `refuse` | per-kind fields are absent, not empty, on the other kinds |
| conflict reason `deleted-vs-kept`, with `kept: number` | a pack's install record | `pack_installs` · `keep` | absent on every other conflict |

No state in a kept collection mirrors a wiped one: `update_events` cites shas and MR numbers, nothing in the database.

### Retired

`BroadcastFeed.buildStamp()` and its cache; the `.env` stamp block and the `dist.incoming` swap in
`deploy/dev/update.sh`; `Server`'s `version: '0.1.0'` literal; `TimeoutStopSec=30`; `ArchiveStore.nameFor`'s
minute grain; the CI jobs `deploy-dev`, `deploy-dev-ship`, `deploy-prod`; `ParcelRegistry.grant`'s *"no migration
branch"* comment (the drift rule replaces it). `SAXONBERG_BUILD_SHA`/`_AT` survive only as the Docker image's stamp,
where there is no checkout to read.

### The command layer

| sheet line | view | controller | args | gate |
|---|---|---|---|---|
| `update` | `content/platform/cmd/system/update.yaml` | `platform/idea/cmd/system/update/UpdateController` | none | none; renders `AppApi.updateStatus()` |
| `reboot` | `content/platform/cmd/system/reboot.yaml` (bare shape) | `…/system/reboot/RebootShowController` | none | none |
| `reboot in <duration> [--reason <text>]` | same view, subcommand `in` | `RebootInController` | `duration` (`type: duration`, the shipped type — a bare number is already refused) · `--reason` string | the write (`reboot-not-pm`) |
| `reboot at <time> [--reason <text>]` | subcommand `at` | `RebootAtController` | `time`: a string read by the calendar's clock-time reader (`calendar add <date> [<time>]` — reuse it; if it is private to `CalendarMixin`, promote it to that subsystem's value class), or the word `quiet` | the write |
| `reboot cancel` | subcommand `cancel` | `RebootCancelController` | none | the write |

Both views state `category: system`. The views carry **no** `requiresPrimeMinister` validator: its sentence is
`config`'s, the refusal's row (`reboot-not-pm`) is the transcript's, and the write is the gate. Controllers call the
static and `this.refuse(context, answer)` or render; none decides. `agents:` on `reboot` is **G3**.

### ⚠ Names — checked

`update` and `reboot`: no view, alias or subcommand uses either word (`pack sync`, `reload`, `config` are the
neighbors). `DeployNeed`, `BuildVersion`, `UpdateEvent`, `MasterFollower`, `BuildSource`, `MaintenanceListener`: no
class of those names; `Version` alone is avoided (the MCP's protocol versions). `lib/update/` is a new subsystem
folder holding three value/record classes — the subsystem doc is `docs/subsystems/live-ops.md`, written at
`/finalize`. The need words are the requirements' six.

---

## ⭐⭐ A shared mechanism changed — the census

### 1. The boot and install path

| reader | what changes for it | drive step |
|---|---|---|
| the box (`index.ts` → `AppBootstrap.run`) | index drop, title drift, the boot row, the report | 13, 14, 6 |
| every wire world (`packages/wire/src/runner/boot.ts`, `harness/world.ts`) — cold boot on a fresh database, and `restartWorld` on a used one | the same; a `boot` row per boot; a `crash` reading when the harness killed the last world | 6 (restart), the whole wire suite at code-complete |
| e2e's two boots (platform-only, then full, **one database**) | the second boot runs the drop against the first boot's indexes — they are the same declared set; W2's test asserts a no-op | CI `e2e` on the MR |
| the eight scripts that call `PersistenceManager.connect` | **nothing**: the drop is a call `AppBootstrap.run` makes, never part of `connect()` (D8) | — |
| `PackApi.install` callers: `AppBootstrap`, 25 `PackLogic.*.test.ts` files | `grant` may answer `regranted`; read `PackLogic.requires.test.ts` and `PackLogic.venue-ownership.test.ts` first — any case asserting `conflict` on a changed group holder with no transfer now reads `regranted` | 14 |
| `PackApi.reprovision` (the wipe job, `RecordLogic`) | same `grant`; on a just-wiped `parcels` there is nothing to drift | unit |
| `PackApi.sync` callers: the `pack sync` verb, the follower | a deleted row's kept instances stay | 9c |
| `PackLogic.resolve … --take-pack` (calls `rehydrate([], [path])`) | **unchanged**: a resolve is the deliberate reset, and passes `force` (D13) | unit |

### 2. The stop path

| reader | what changes for it | drive step |
|---|---|---|
| systemd on the box (`systemctl stop`, a machine reboot) | SIGTERM starts the countdown; the unit waits (`TimeoutStopSec`) | 6b |
| `docker stop` / compose (the self-hoster) | not armed by default (D10); compose example gains `stop_grace_period` for the save | soak 3 |
| the wire harness (`stopWorld`, `restartWorld`, teardown, `dev-preflight`'s kill, `WIRE_STOP_GRACE`) | not armed → SIGTERM stops at once, as today; the new zero sequence still runs inside `stop()` (world closed, a connected body's acts told `restart`, a `stop` row) | 6; every restart step in the existing suite |
| `pnpm dev` (`tsx watch` restarts with SIGTERM), `dev:clean`, e2e's webServer teardown, `tools/soak`, `tools/panic` | not armed → as today | — |
| **the `Voyage`** and any engagement a thing holds and re-arms at boot | **untouched**: `restart` goes only to a connected body's engagements (D12, P28) | the maritime restart test, run by name in W3 |
| the one clock (`WorldClockApi.shutdown`) | same call, same place in the sequence; no second notion of downtime | 6 (`analyze time`) |

### 3. Smaller shared pieces

- **`connection-established`** gains `build` (additive). Readers: the client, the wire harness's client, the MCP
  program, the overlay. Each ignores an unknown key; W4 greps the four for a strict parse.
- **`ParcelRegistry.grant`** — callers are `PackLogic` only.
- **`ArchiveStore.nameFor` / `atOf`** — readers: `boxCopies()`'s sort, `archive log`, `scripts/archive.ts` (drill and
  restore name a copy), the off-box key. `atOf` reads **both** grains: the minute-grained copies already under Object
  Lock cannot be renamed. That is reading an immutable archive, not a shim over our own stored model (P22).
- **The client's reconnect machine** — every drop. Reboot mode is entered only on a closing line the server sent; a
  network blip and a crash keep today's backoff and banner.
- **`SchedulerRegistry.start`** — every act; one static read added.
- **Path-built tests (P26):** the build moves no file. `deploy/dev/update.sh` changes meaning; grep `update.sh` and
  `dist.incoming` (docs only at plan time).

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Applying code: `HotReloadApi`. Applying content: `PackApi.sync`. The app's
  maintenance state: `AppApi`. Git in the checkout: `GitLogic`. State to every client: a `SubscriptionSource`. A
  PM-only write: `AppLogic.setSetting`. Keeping: `Container.isKept()`. The chain of title: `parcel_events`. A schedule:
  `ScheduleApi`. An append-only institutional log: `archive_events` (the shape `update_events` copies, P19: the reason
  — acts nobody edits, read by a verb and a weekly document — holds).
- **C2 — unifying or adding a head.** *Replaces* `buildStamp` (deleted), the three CD jobs (deleted), `update.sh`'s
  deploy (rewritten in place, same file). **Survivors:** `reload` and `pack sync` stay as an author's own doors to the
  same two mechanisms the follower calls — one mechanism, two callers, intended. `deploy/prod/` stays as the
  self-hoster's example (ruling 5). The family question: `update_events` joins `archive_events`, `moderation_events`,
  `parcel_events` … one ledger per institution; this build does not fold them (api-normalization's question, logged
  under C6).
- **C3 — generic names.** `UpdateEvent` is the one: *an event of the update subsystem*. It is kept because the three
  kinds share a reader (`update`, the notes, the soak check) and an order; `RebootEvent` would be false for an
  `apply`.
- **C4 — look-alikes.** `MasterFollower` beside the relay readers in `backend/` (intended: both are outside-world
  intake, inert unless configured). `GitApi.advanceTo` beside `GitApi.publish` (intended: opposite directions).
  `MaintenanceListener` beside `Server` (intended: one owns the port with no world, the other with one).
- **C5 — deliberate divergence.** `reboot`'s views do not use `requiresPrimeMinister` (its sentence is `config`'s).
  The need table is code where most vocabularies are documents (S1's P10 line).
- **C6 — fault lines** for api-normalization-slate Part 8: `AppApi` now holds settings, world open/closed, the reboot
  and the version — a candidate for the handle audit (*the running instance* as a thing you can point at); the
  per-institution event ledgers; `requiresOffice(<key>)` (a fourth office-gated verb, gated in the write).

---

## Plan-level decisions

**D1 — The follower lives in `backend/`, armed by the box's environment.** `MasterFollower.get().boot()` is one line in
`AppBootstrap.run` beside the relay readers, inert unless `SAXONBERG_FOLLOW` names a ref (`origin/master` in the unit
file). Reason: it is integration with the outside (P27), it must arm with nobody asking, and a boot-manifest entry
would raise `lint:boot-entries`' ceiling. A local world, a wire world and the Docker image never follow.

**D2 — The reboot's state is `AppApi`'s.** `AppApi.#reboot` (the schedule, its handles) beside `#worldOpen`: the Api
class is not reloadable, so the state survives a reload of `AppLogic`. No warden, no registry.

**D3 — The version is read from the checkout, not stamped.** `MasterFollower` reads `HEAD`'s sha and committer date
through `GitApi` at boot and after every advance; with no checkout (the image) it reads `SAXONBERG_BUILD_SHA`/`_AT`;
with neither, `BuildVersion` is the null build and every surface omits the line (never a made-up one). The week is the
ISO week of the commit's date **in Pacific time**, the one zone the surface names (lens 1: a reader derives it from
the dates the game prints). The zone is one constant in `lib/update/`.

**D4 — What the classifier may call *live* or *new things only*.** `DeployNeed.of(files, importers)`:

| path | need |
|---|---|
| `packages/content/<pack>/content/**` | **content** (that pack) |
| `packages/content/<pack>/pack.yaml`, any `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, a pack directory added or removed | **restart** |
| `packages/client/**`, `packages/types/**` | **client** — and `packages/types/**` also **restart** (the server imports it) |
| `packages/server/src/schema/**`, `src/backend/**`, `src/services/**`, `src/index.ts`, `src/preload.js`, `src/mud/api/**` | **restart** |
| a controller (`…/idea/cmd/**`), a brain (`…/behavior/**`), a logic singleton (`platform/idea/api/**`), a hook (`platform/idea/hooks/**`) — kernel or a pack's `src/` | **live**, *if* no source file but its own Api imports it; else **restart** |
| any other class file under `platform/<branch>/**` or a pack's `src/<branch>/**` | **new things only**, *if* nothing imports it; else **restart** |
| `lib/**` (kernel or pack) | **restart** (C-1) |
| `docs/**`, `*.md`, `e2e/**`, `packages/wire/**`, `packages/rodney/**`, `tools/**`, `deploy/**`, `.gitlab-ci.yml`, `.claude/**`, `**/__tests__/**`, `packages/server/scripts/**` | **live** with nothing to apply (not part of the running world) |
| `deploy/needs/*.yaml` added in the merge | raises to the word it states (D6) |
| anything else | **restart** |

`importers` is a scan of `import … from` over the kernel `src/mud` and every pack `src/` (non-type imports, tests
excluded), built once per `HEAD` by `MasterFollower` and handed in — `DeployNeed` reads no file. A merge's need is the
highest of its files' (`live < new things only < content < client < restart < reset`). `reset` is never derived; only
a raise states it.

**D5 — Merges apply in order; the tree never passes a waiting merge.** The tick: `GitApi.upstream()` (fetch, the
first-parent merges ahead of `HEAD`, the dirty set) → for each merge in order: classify → if `restart`/`reset`, stop
(it and everything behind it wait) → if a file it changes is dirty on the box, stop (held; the line names the file) →
if it needs a client bundle that is not fetchable yet, stop until the next look → `advanceTo(merge)` → apply (D7) →
append an `apply` row. Disk and memory agree at every step, which is what makes a later reload honest.

**D6 — A build raises its need with a file: `deploy/needs/<branch-slug>.yaml`** (`need:` one of the six words, `why:`
one line). Reason: the need stays *derived from the files a merge changed*, read from git with no GitLab call, visible
in the MR's diff, and checkable by a gate. `lint:deploy-needs` (new, in the family by derivation) checks every such
file's shape. Lowering is impossible by construction: the file's word is combined by *highest*. Files are deleted by
`tools/release-notes` when it tags the week.

**D7 — Applying one merge.** In this order, under `ExecutionContextApi.runAsSystem('update', …)`:
1. each changed `src/` file by kind: `HotReloadApi.reload(abs)`; for a logic singleton also destruct
   `/platform/idea/api/<feature>` if resident; for a hook `HotReloadApi.reloadHookManifest()` once;
2. for each pack with changed `content/**`: `PackApi.sync(packId)` — and **only** those packs. A pack's changed
   `src/` was already reloaded in step 1; the sync's own `staleCodeOf` reload then finds the hashes current;
3. the client bundle, if any (D15), then `SubscriptionApi.poke(BuildSource, null, …)`.
A throw in step 1 **rolls the merge back**: `GitApi.rewindTo(previous)` (`git reset --keep`, which refuses to touch a
dirty file), reload again each file step 1 had already swapped, append an `apply` row with `outcome: 'failed'` and the
error, and stop following until `HEAD..upstream` changes or a reboot. The old code is running and the tree says so.
The follower never type-checks: a type error that still evaluates goes live, as it does at a cold boot under `tsx`.

**D8 — The index drop is the server boot's act, not `connect()`'s.** `PersistenceManager.dropUndeclaredIndexes()` is
called by `AppBootstrap.run` right after `connect`, walks **only** the collections the schema docs name, compares
each existing index's key pattern and options to `plannedIndexes()`, drops what matches none (never `_id_`), and
returns the names. A script that connects from an older checkout can therefore never drop a newer world's index.

**D9 — The boot report.** `AppBootstrap.run` collects, and prints as one block after `world open`: indexes dropped
(each by collection and name); per pack, titles re-granted, rows left out and why; install errors; the boot's
`BuildVersion`; whether the last stop was planned. The same facts go on the `boot` row. It is a log block and a row,
not a new surface.

**D10 — One stop sequence, two ways in.** `AppLogic` runs the countdown (marks through `ScheduleApi`, real time) and,
at zero, the sequence: (1) `AppApi.closeWorld()`; (2) inbound commands are answered with the closing line and not
run; (3) `SchedulerApi.cancelForRestart()`; (4) the closing line to every `Interactive`, and `BuildSource` poked with
`rebooting`; (5) `Backend.requestStop()` → `Server.stop()`: the clock, the flush, the capture **with sockets still
open** (today's proven order — a body is captured connected, as every restart drive has it), an `UpdateEvent` `stop`
row with the count and time, `MaintenanceListener`'s state file, then sockets, then the HTTP server, then `exit(0)`.
The PM's `reboot` enters at the countdown. **SIGTERM** enters through `AppApi.planStop()` — but only when the process
is armed (`SAXONBERG_PLANNED_STOP=1`, set in the unit file): unarmed, SIGTERM runs step 5 at once, as today, so the
harness, `tsx watch` and CI are unchanged. `planStop` reads `deploy/dev/update.sh`'s request file
(`<root>/var/stop-request.json`: `inMs`, `reason`) when there is one; with none, the length is **G1**. With no
connection open there is nobody to warn and the countdown is skipped. A second SIGTERM during a countdown is ignored.
`SIGINT` stays immediate.

**D11 — Coming back is the unit restarting.** `Restart=always`; `ExecStartPre=deploy/dev/prepare.sh` fast-forwards
(`--ff-only`) to the followed ref, runs `pnpm install --frozen-lockfile`, builds types, and fetches the client bundle
for `HEAD` (D15); `ExecStart` is unchanged; `TimeoutStopSec=1800` (a 10-minute countdown plus a save with room);
`TimeoutStartSec=900`. So a reboot **is** the deploy of everything waiting, and a `systemctl stop` stays stopped.
`deploy/dev/update.sh` becomes the operator's one command: write the stop request, `systemctl restart`, then poll
`/healthz` until it answers `world: open` — for 10 minutes — and on failure exit non-zero printing
`journalctl -u saxonberg -n 80` (#47). `/healthz` gains `world: 'booting' | 'open' | 'stopping'`.

**D12 — `restart` reaches a connected body's acts only.** `SchedulerRegistry.cancelForRestart()` terminates, with
reason `restart` (framework-intrinsic, always accepted), each engagement whose actor has a live connection; each says
its own abort line. Every other engagement is left exactly as a stop leaves it today — a craft's `Voyage` re-arms at
boot from its persisted fields, and an abort would clear them (P28: the producers of *"an engagement ends at a stop"*
are a person's act, an NPC's beat, and a thing's re-armed engagement; only the first is told).

**D13 — Keeping is `isKept()`, asked live and of the records.** For a domain row the plan deletes: live instances
(`StuffApi.findByIdentityPath`) are split by `inst.isKept()` for a host that keeps, else
`inst.getContainer()?.isKept()`; and `PersistableApi.recordsCiting(paths)` counts the records of unloaded hosts whose
captured contents (or scope) name the row — one streamed pass over `holder_snapshots`, run only when a plan deletes
domain rows. Any kept instance → the delete becomes a conflict `deleted-vs-kept` with the count: the row and its
baseline stay, kept instances stay, unkept live instances are destructed as today. No kept instance → today's delete.
`pack resolve … --take-pack` is the content reset and deletes regardless. This is the persistence model's fact, not
a new one: what a reboot would bring back is what a deploy may not destroy. ⚠ It is wider than *a person's*: a prop in
a kept venue room is kept too, so a pack that deletes a row staged in a kept place waits for a resolve (*Risks*).

**D14 — Title drift is read off the chain of title.** In `ParcelRegistry.grant`, when the holder differs: if the
current owner is a **group** (not a player, not an organization) **and** the extent's last owner-changing event in
`parcel_events` is a `grant` — or it has none — the title came from a pack and no one bought it: transfer it to the
claim's holder, append a `grant` event (`from` the old holder), answer `regranted`. Anything else is a sale: `conflict`,
as today. `PackLogic` then reports, per pack, the rows `skip-sold` left out with the holder's name; and after planning,
any row in the install set whose `extends:` names a left-out row **absent from the store** fails that pack's install
with both paths (`PackStepError('sold-parent', …)`), in the boot report.

**D15 — The client bundle is a generic package keyed by commit.** CI uploads `client-dist.tgz` (with a `build.json`:
`sha`, `at`) to the project's generic package registry under `client/<sha>`. The key for a checkout is the newest
first-parent commit that touched `packages/client` or `packages/types`
(`git log --first-parent -1 --format=%H -- packages/client packages/types`) — the same rule for the follower's live
swap and `prepare.sh`'s cold fetch. The follower downloads to `dist.incoming`, verifies `build.json`, and renames
(`dist` → `dist.previous`, `dist.incoming` → `dist`); `express.static` and the SPA fallback read per request, so the
swap needs no restart. The server reads `dist/build.json` for the client build id `BuildSource` carries. W0 confirms
an anonymous download works for this public project; if not, a read-only deploy token rides the `.env`.

**D16 — The maintenance page has two servers and one file.** `MaintenanceListener` holds the port from process start
until `Server` listens, answering every GET with 503 and the page (and `/healthz` with `world: 'booting'`), then
closes; `Server` answers the same page from zero until it exits. Both render from `<root>/var/maintenance.json`
(`estimateMs`, `since`), written at zero. For the seconds between two processes, `deploy/dev/Caddyfile` gains
`handle_errors` serving `<root>/var/maintenance.html`, the same page written at the same moment. The estimate is the
last planned reboot's measured span — the newest `boot` row's `tookMs` (zero to `world open`) — and with no measured
reboot yet, the line omits *"Back in about…"* rather than state a constant.

**D17 — The Bugs stamp is the subject's statement.** A subject document states the key (G7); `Entry` creation asks
`Subject.stampsBuild()` and writes `writtenIn = AppApi.version().stamp()` then, never later. Stored, not derived: the
build at a past instant would need an `apply` row per sha change to reconstruct, and the requirement is *stamped when
it is posted*.

**D18 — `.N` counts boots.** `restartsThisWeek` = the `boot` rows in the running build's ISO week, less one; a crash
restart is a restart. `tools/release-notes` names the week's crash boots (`crash: true`) as a line (IV.7).

**D19 — A long act is one that cannot finish before zero.** In the last 60 s, `start` warns when the engagement is
sustained, or durative with more time to run than is left; the line goes to the actor as the act's own lines do
(`toSelf` — it answers a command and holds no secret, so P30 does not narrow it). The act starts.

**D20 — The wipe's notice follows the wipe.** `AuthRoutes` sends `resetPolicy` only while `world.reset.mode` is
`enforce` — the warden's own *armed together or not at all*. Disarming on the box (`config world.reset.mode off`,
effective at the reboot that is the first deploy) then retracts the notice in the same act, with no key to clear.

**D21 — The Friday tag is a scheduled pipeline.** A `tag-release` job (rule: a pipeline schedule) reads the live
box's `/auth/status` for the running `sha` and `tag`, and creates that tag on that commit through the API with a
masked project token; the tag's pipeline runs `build-image`. It fails rather than tag a guess when the box does not
answer. `tools/release-notes <YYYY.WW>` is run by whoever drafts the notes: merges in the week from git, each line's
lineage from the MR (`glab`: closing issues, and `Law:` / `Bill:` / `Case:` lines in the description), the week's
`update_events` (reboots, crashes) from the box's public read; it writes `docs/releases/<YYYY.WW>.md` — the draft the
press officer edits and posts, and the repository's version history.

---

## ⭐⭐ Host placement

| new thing | host | what composing it claims of everything else on that host |
|---|---|---|
| the scheduled reboot, the version | `AppApi` statics / `AppLogic` | one app; nothing else composes it |
| the last-minute warning | inside `SchedulerRegistry.start` | every act passes it and every act can be cut off; no field on `EngagedMixin`, no guard narrowing the host (a body with no sensor simply hears nothing) |
| `restart` | the framework's five intrinsic reasons | every engagement accepts it, as it accepts `host-destroyed` |
| the reboot line at login | `Avatar.enter` | a connection's moment (the third test: only a connection can mean it); an NPC never logs in |
| `writtenIn` | `Entry` | **H1** — 1 subject in 21 |
| the stamp key | `subject` document | **H2** — 1 subject in 21 |
| the drift rule | `ParcelRegistry.grant` | every grant meets it; it acts only on a conflict |
| `deleted-vs-kept` | the reconcile's planner | every deleted domain row is asked; `isKept()` is already every container's |
| `build` on `connection-established` | every session | every session shows the version |

Nothing is added to `Creature`, `Character`, `Avatar` (one call, no member), `Thing` or any base class.

---

## Convention conformance

- **`props:`/`cast:`, Locations:** no place, prop or cast is added.
- **Persistence per content (P6):** two stored fields and one collection, in *Fields* above with collection, reset
  rule, dependency and empty share.
- **Namespace axes:** every row is the platform pack's (`/platform/...`); the Bugs subject's path is G7.
- **Module scope declares:** `lib/update/*` declare only; arming is `MasterFollower.boot()` and `AppLogic`'s
  schedule.
- **Import boundary:** `child_process`/`fs`/`simple-git` stay in `backend/`, `services/`, `GitLogic` and
  `AppLogic` (`platform/idea/api/**` may import `backend/`; `ConnectionLogic`, `ArchiveLogic` and at least three more already do). `lib/update/*` import
  nothing outside `src/mud/`.
- **Module categories:** value classes in `lib/update/`; a Document class beside them (the `ArchiveEvent` precedent);
  controllers; one source; backend and services classes outside the mudlib's taxonomy. **No free helper, no new
  category.**
- **Verbs on objects:** the new Api statics take no world object first.
- **P3 refuse / skip / throw.** Refuse: not the PM, G2's cases. Skip: `update` with no checkout, a bundle not yet
  built. Throw: `advanceTo` on a non-fast-forward, a malformed `deploy/needs` file (also a lint failure). Every failed
  apply is a row and a line; no path drops a merge silently.
- **P4 no duck typing:** none; the follower reaches packs through `PackApi`.
- **P5 the model decides:** the seat check and the PM-only half of `update` are `AppLogic`'s.
- **P7 load on use:** no boot entry; `BuildSource` stands up on first subscribe, as every source does.
- **P18, P20:** no value moves off a row.
- **P21:** no class gains a cluster — `AppLogic` gains the reboot (about ten methods). If it passes a dozen, it moves
  to its own logic file behind the same `AppApi` (B1: re-plan in place, say so).
- **P22:** no shim; `atOf`'s two grains are the archive's own immutable names.
- **P23:** n/a (no subtree is exempted).
- **P24 narrowest write:** `apply`/`boot`/`stop` are inserts; `regranted` changes one parcel's owner inside the
  registry's own method; `writtenIn` is set once at create; a `deleted-vs-kept` conflict is one entry pushed through
  the record's existing save.
- **P25:** no table of things the world creates. The need table is the engine's statement about itself; the second
  instance test — a self-hoster's box — needs only its unit file's two variables and two settings.
- **P27:** git, the bundle store and CI stop at `MasterFollower`; `AppLogic` sees merges with needs.
- **P29:** nothing becomes authorable. A `deploy/needs` file can only raise.
- **P30:** no secret and no one-connection reply is introduced. The countdown is per `Interactive` because it is for
  each of them, token-opened ones included; `reboot in`'s answer is an ordinary command result.
- **Gates this build must pass:** `lint:family` whole, and by name `lint:schema` (+ `pnpm gen:schema`),
  `lint:imports`, `lint:module-scope`, `lint:instanceable`, `lint:command-views`, `lint:one-word`, `lint:view-keys`,
  `lint:boot-entries` (unchanged at 68), `lint:lib-statics` and the Api-statics census (a touched ceiling is a caller
  audit in the wave's commit, never an `@internal`), `lint:object-verbs`, `lint:test-bootstrap`, `lint:drive-scripts`,
  the client's no-native-title gate, and the new `lint:deploy-needs`.

---

## The review questions, P1–P30

| P | answer |
|---|---|
| P1 | *New substrate*: eleven items, three genuinely new (S1, S3, S8) with what was searched; nothing generalized leaves its specific twin standing (`buildStamp`, the CD jobs and the old `update.sh` flow are deleted). No one-per-X family is joined without saying so (C2: the event ledgers). |
| P2 | Two flags, H1 and H2, each 1 of 21, put to the owner at the top; nothing accepted here. No opt-in capability's state is on a body. |
| P3 | *Convention conformance* — refuse / skip / throw, and every failed apply is a row and a line. |
| P4 | None: the follower reaches packs only through `PackApi`; no `?.()` on an undeclared name. |
| P5 | The seat check, the PM-only half of `update`, the keeping split and the drift rule are on the model; five controllers render. |
| P6 | *Fields*: collection, reset rule, dependency, empty share for each of the three. |
| P7 | No boot entry (D1), no roster, no reverse search — except D13's one pass over records, which is a deploy-time read of what no reference points at, named as such in *Risks*. |
| P8, P9, P14, P15 | Moved to requirements (R6–R9); held through P16. |
| P10–P13 | Per item, in the *New substrate* table. |
| P16 | Ten gaps and one conflict (two parts) at the top; nothing perceivable is decided in this plan. |
| P17 | Two broadcasts, each with its audience, under *New substrate*; no new event. |
| P18 | No content line is deleted for equaling a default. |
| P19 | `update_events` copies `archive_events` (the reason holds, C1); `BuildSource` copies `PressFeedSource` (same-for-everyone state, snapshot on `connection-established` — holds); `reboot`'s write copies `setSetting` (the acting author's seat — holds). `MasterFollower` copies the relay readers' *boot unconditionally, inert unless configured* — holds. |
| P20 | No value moves off a row. |
| P21 | No cluster on a composition class; `AppLogic`'s reboot is bounded at a dozen methods, with the move named if it passes. |
| P22 | No shim. `atOf` reading two name grains is reading immutable archives. Old `forum_entries` without `writtenIn` simply have none. |
| P23 | No subtree is exempted from a rule. |
| P24 | Four write paths, each the narrowest (*Convention conformance*); none rewrites a whole record from a read outside its queue. `regranted` is inside the registry's own serialized method. |
| P25 | No code table of things the world creates. The second-instance test: a self-hoster needs a unit file and two settings. |
| P26 | No file moves. |
| P27 | Integration ends at `MasterFollower`; `AppLogic` receives classified merges. |
| P28 | *"An engagement ends because the world stops"* has three producers; D12 says what each does now. *"A row is deleted with instances standing"* has three: `pack sync`, the boot install, `pack resolve` — D13 says what each does. |
| P29 | Nothing becomes authorable; `deploy/needs` can only raise. |
| P30 | No line is meant for one connection. The countdown is sent per `Interactive` so each connection, an agent's included, gets it once; no secret is shown. |

---

## Waves

Each ends at a commit and is landable alone. Every wave adds its drive steps to
`packages/wire/tests/live-ops.dirty.wire.test.ts`.

### W0 — probes (no product code)

1. Re-run the C-1 probe inside a dev world (`reload` a mixin, `reload` a composing leaf, `clone`, read).
2. `curl` an anonymous generic-package download from this project (upload a scratch file by hand first).
3. `docker build .` as the Dockerfile stands; record what fails.
4. On the box (read-only, the owner's word for anything else): the unit's time zone, the last stop's
   `shutdown captured … in <ms>`, the boot's span from the journal — the first measured basis for the estimate (R11:
   measured where the product runs).
5. `git log --first-parent -1 --format=%H -- packages/client packages/types` on master returns a merge commit.
**Ends:** `plan(live-ops): W0 — the probes' readings` (this file's *Grounding* amended).

### W1 — the version and the ledger

`lib/update/BuildVersion.ts`, `UpdateEvent.ts`; `schema/update_events.yaml` + `pnpm gen:schema`; `MasterFollower`
(the build read only: `build()`, over the new `GitApi.head()`); `AppApi.version()`; the `boot` row and the crash reading in `AppBootstrap.run`;
`BroadcastFeed` reads `AppApi.version()` and `StreamBuild` gains `version`; the two settings rows (G8); `/auth/status`
gains `build`. **Decisions:** D2, D3, D9 (the row half), D18. **Acceptance:** unit tests for the week arithmetic at
both year edges and the Pacific boundary; a wire world's second boot writes a `boot` row reading the first's stop.
**Commit:** `feat(live-ops): the running build has a version, and the box keeps a ledger`.

### W2 — the boot repairs (#281, #46, #255)

`PersistenceManager.dropUndeclaredIndexes()` and its call; the drift rule in `ParcelRegistry.grant`; `PackLogic`'s
left-out report and `sold-parent` error; the boot report block (D9); `ArchiveStore`: a seconds-grained name, `wx` on
the box, `atOf` reading both grains, hand-made copies pruned under their own count of 14
(`land(bytes, at, { byHand })`, from `ArchiveLogic.copy`'s callers). **Decisions:** D8, D9, D14. **Acceptance:**
drive 13, 14, 16; `PackLogic.requires.test.ts` re-read and extended; the archive wire test re-run.
**Commit:** `fix(boot): undeclared indexes dropped and named, title drift re-granted, copies never share a name`.

### W3 — the reboot

`AppApi`/`AppLogic`: schedule, cancel, the countdown, `planStop`, the zero sequence; `SchedulerRegistry`: `restart`,
`cancelForRestart`, the last-minute warning; `Avatar.enter`'s line; `Server`: armed SIGTERM, `/healthz`'s `world`,
the page from zero; `Backend.requestStop()`; `MaintenanceListener`; the `stop` row and the estimate;
`BuildSource` + its row + `connection-established.build`; the `reboot` view and four controllers, `update`'s view and
controller (version, *live since*, the schedule); the reason rows. **Decisions:** D10, D12, D16, D19, G1–G3, G5.
**Acceptance:** drive 1, 3, 4, 5, 6 (server half), 6b (SIGTERM with `SAXONBERG_PLANNED_STOP=1`); the maritime restart
test by name; `test:near`. **Commit:** `feat(live-ops): reboot — the countdown, the save that finishes, the page`.

### W4 — the client and the stamp

`websocket.ts`: reboot mode (on the closing state, retry on a fixed short interval with no give-up until twice the
estimate, then G5's state), the self-refresh when the first `connection-established` after a reboot carries a
different client build, the once-only *newer Saxonberg* notice when `BuildSource` reports a client build other than
the bundle's own (`VITE_BUILD_SHA`); `StatusBar.tsx` right end (version, tooltip through the one tooltip, countdown);
`DroppedRow`/`CommandBar`/`ReconnectBanner` wording in reboot mode; `StartScreen`'s footer line; `help`'s first line
(the bare-help controller under `cmd/system/help/`); the subject key, `Subject.stampsBuild()`, `Entry.writtenIn`, the
post header; `content/subjects/bugs.yaml`; the overlay card's wording. **Decisions:** D17, G6, G7.
**Acceptance:** drive 2 and the client half of 6; the e2e walk (below). **Commit:**
`feat(client): the version on every surface; a reboot says it is a reboot`.

### W5 — following master

`lib/update/DeployNeed.ts`; `GitApi.upstream`/`advanceTo`/`rewindTo` (+ `GitLogic`); `MasterFollower`: the tick, the
importer scan, D5's loop, D7's apply and rollback, `apply` rows; `AppApi.updateStatus()` and `update`'s PM lists;
`deploy/needs/` + `lint:deploy-needs` + `/build` and `/finalize` skill lines replacing the free-text deploy note;
the follow harness (`packages/wire/src/harness/follow.ts`, see *Test & gate strategy*). **Decisions:** D1, D4–D7,
C-1, C-2, G4. **Acceptance:** drive 7, 8, 10, 11, 12; a table-driven unit test of `DeployNeed.of` with one row per
line of D4 and of the requirements' table. **Commit:** `feat(live-ops): the box follows master`.

### W6 — packs

`PackLogic`: `deleted-vs-kept` in the planner (live split + `PersistableApi.recordsCiting`), the unkept destruct,
`resolve`'s `force`; the follower's per-pack sync and its `held`/`kept` counts on the `apply` row; `update`'s
*Content* and *Waiting … in people's keeping* lines; `pack status` shows the new reason. **Decisions:** D13.
**Acceptance:** drive 9, 9c; unit tests over a kept room, a carried good, a locker in a plain room, an unloaded
player's record. **Commit:** `feat(packs): a sync never destroys what somebody keeps`.

### W7 — the box and CI

`deploy/dev/prepare.sh`, `update.sh`, `saxonberg.service`, `Caddyfile`; the follower's bundle fetch and swap (D15);
`.gitlab-ci.yml`: `build-client` (default branch, `changes:` `packages/client/**/*`, `packages/types/**/*`; build with
`VITE_BUILD_SHA`, upload the package), `write-env` (manual; `materialize-env.sh` + `scp`, effective at the next
reboot), `tag-release` (schedule), `build-image` narrowed to version tags with the stamp as build args; `deploy-dev`,
`deploy-dev-ship`, `deploy-prod` deleted; `workflow:rules` admits schedules; `Dockerfile` (the stamp `ARG`s; whatever
W0 found); `deploy/prod/docker-compose.yml` as the self-hoster's example (`stop_grace_period`, the version tag);
`AuthRoutes` (D20); `tools/release-notes`; deployment.md's runbook for the first deploy. **Decisions:** D11, D15,
D20, D21, G9. **Acceptance:** drive 9b (staged), 15, 17; `docker build` green locally; the CI config validated
(below). **Commit:** `ci(live-ops): the client builds itself, the box updates itself, CI stops deploying`.

### W8 — the drive, the walk, the first notes

Run the blocking drive end to end; `e2e/tests/live-ops-walk.spec.ts` (the status bar's version and tooltip, a
countdown on screen, the reboot banner through a real restart, the self-refresh, the front page footer, a Bugs post's
header, the news card showing a changelog); B2 — each checkpoint failed once on purpose; the first weekly notes
drafted with `tools/release-notes` as the MR's content. **Commit:** `plan(live-ops): the drive record`.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `update` | `system/update.yaml` | innate (a platform view, as `config`) | `AppApi.updateStatus()` | view preloaded with every platform view | none |
| `reboot` (read) | `system/reboot.yaml`, bare shape | innate | `AppApi.scheduledReboot()` | same | none |
| `reboot in/at/cancel` | subcommands of the same view | innate; the seat is the write's | `AppApi.scheduleReboot` / `cancelReboot` | same | `duration` required (a missing required arg must refuse with the usage line — instrumentation.md's silent-fail note: test the bare `reboot in`); `time` required |
| the version on screen | — | `BuildSource` subscribed at connect; `/auth/status` for the front page | `AppApi.version()` | the source's row in the platform pack; stood up on first subscribe | — |
| the Bugs stamp | `forum`'s post path | the subject's key | `Entry.writtenIn` | the subject document, read on use by `SubjectCatalogue` | — |
| following | none (on its own) | `SAXONBERG_FOLLOW` in the unit file | `GitApi.upstream()` | `MasterFollower.boot()` in `AppBootstrap.run` | — |
| the raise | none | a file in the MR | `deploy/needs/*.yaml` in the merge's diff | read from git by the follower | `lint:deploy-needs` |
| the planned stop from the box | none | `SAXONBERG_PLANNED_STOP=1` | `var/stop-request.json` | `Server`'s handler | — |

Each row's silent failure and its check: an unarmed box follows nothing (`update` as PM says so in its first line when
no ref is followed — the transcript's *No reboot is scheduled.* stands, and the lists are simply absent; W5 asserts
the armed path in the drive); a source with no row refuses the subscribe (W3's wire step reads the status bar's
figure).

---

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| never disconnected except by a warned reboot or a recorded crash | W3, W5; `boot` rows' `crash` (W1) |
| nothing on the box stops the server without the countdown; the closing line before the drop | W3 (D10), W7 (the unit) |
| after every reboot each player is where they stood with what they carried | W3 (capture order unchanged), drive 6 |
| the estimate within a factor of two | W3 (D16: the last measured span) |
| the version readable without signing in; a Bugs post shows it | W1, W4 |
| `update` names every merge since the last reboot as live or waiting | W5 (`apply` rows + `HEAD..upstream`), W6 |
| the live indexes are exactly a fresh world's; each drop in the boot report | W2 |
| no install leaves a row out without naming it; a world that does not come up fails its deploy | W2, W7 (D11) |
| two archive copies never share a name | W2 |
| no deploy destroys what a person keeps or overwrites a live-edited row; both listed | W6 (D13; the existing `both-changed`), W5 (dirty files) |
| a non-client merge spends no CI minutes on the client; one that does reaches players unasked; a Friday image | W7 |
| a release in the press room every Friday, each line citing its merge | W7 (`tools/release-notes`), W8 (the first) |

Unmapped: none. ⚠ Two criteria are true only as C-1 and C-2 narrow them; that is the owner's ruling to make.

---

## Test & gate strategy

**Unit:** `DeployNeed.of` (table-driven), `BuildVersion` (weeks, zone, tag), the countdown's marks for 10 m / 7 m /
90 s / 60 s, `dropUndeclaredIndexes` against a fake index list, the drift rule's four cases (group + grant, group +
transfer, player, organization), `deleted-vs-kept`'s four hosts, `ArchiveStore` names, `cancelForRestart` sparing a
thing's engagement, the importer scan on a fixture tree.

**The blocking drive** (`packages/wire/tests/live-ops.dirty.wire.test.ts`), with each step's pace:

| step | pace | staged by |
|---|---|---|
| 1, 2, 3, 5, 16, 17 | instant | — (17: the draft tool run against the worktree's own history) |
| 4 | short | a third wire client logging in mid-countdown |
| 6, 6b | short · staged | `restartWorld`; 6b boots the world with `SAXONBERG_PLANNED_STOP=1` and sends SIGTERM (G1's value as the request file's `inMs`) |
| 7, 8, 9, 9c, 10, 11, 12 | short/instant · staged | **the follow harness** |
| 9b | short · staged | the harness plus a bundle placed at a `file://` bundle root (`SAXONBERG_CLIENT_BUNDLES`) |
| 13 | short · staged | `PersistenceManager` test hook creating a stale unique index, then `restartWorld` |
| 14 | short · staged | the `testharness` verb gains `title-drift <extent> <holder>` (a tool this build owes), then `restartWorld` |
| 15 | short · staged | a boot with a poisoned env var, under `update.sh`'s wait with a 60 s bound |

**The follow harness — the tool this build owes.** A world must follow *something* without moving the build branch
and without a second database (one worktree, one database). The harness: `git switch --detach` in the worktree; a
local ref `refs/drive/follow` (`SAXONBERG_FOLLOW=refs/drive/follow`; a local ref skips the fetch); each staged change
is a merge-shaped commit built with a temporary index (`GIT_INDEX_FILE`) and `git commit-tree`, so the working tree
moves only when the **server** advances it; teardown `git switch <branch>`. Staged changes are real files: a reason
row's wording (7, 9), a `deploy/needs` raise (8), a comment in `api/app.ts` (10a), a test-fixtures class (10b), a
controller with a syntax error (11), a file the drive dirtied first (12), a test-fixtures row changed, edited live
and deleted (9c). ⚠ A crashed drive leaves the worktree detached on a drive commit: `git switch <branch>` recovers;
the harness prints that line on any failure. The follow interval is an env override for the drive (seconds, not 5
minutes).

**The soak drive** (the lane, after merge): 1 — a week of `apply` rows against `git log --first-parent` (none
missing, none twice); 2 — each `stop` row's `saveMs` under the unit's bound (#197's trend); 3 — Friday: the notes,
the tag, the image, `docker compose up` from `deploy/prod/`. Staged twins: 1 → drive 7–12; 2 → drive 6's report;
3 → `docker build` in W7 and drive 17.

**CI changes cannot be driven locally. Each is verified this way:**

| change | before merge | after merge |
|---|---|---|
| the whole file | GitLab's CI Lint API on the branch's `.gitlab-ci.yml` (`glab ci lint`), and the lint's **simulation** for three contexts: a default-branch push, a tag `2026.51.0`, a schedule — the job list of each pasted in the MR | — |
| `build-client` runs only on client/types changes | the simulation's job list; the script run by hand in the worktree (`pnpm --filter @saxonberg/client build` with `VITE_BUILD_SHA`), the package upload by hand to a scratch version | this build's own merge touches the client: the job must appear on its master pipeline unasked, and the box must fetch that sha — the first line of the post-merge checklist. The next server-only merge must show no such job |
| the box picks the bundle up | drive 9b with a `file://` root | the same merge |
| `deploy-dev*`, `deploy-prod` gone | the simulation shows no deploy job | — |
| `write-env` | the script's two lines are the old job's, unchanged | run once after the first deploy; the `.env` mtime on the box |
| `tag-release` + `build-image` | `docker build` locally; the tag job's script run with `DRY_RUN=1` printing the tag and sha it would create | *Run schedule* by hand on the first Friday; soak 3 |

**Gates:** as listed under *Convention conformance*. `pnpm test` runs at code-complete and at `/finalize`, through
`tools/suite`; between, `pnpm test:near`, the platform pack's vitest, the client's vitest for touched files, and
`lint:family`.

---

## Risks & opens

- **C-1 and C-2** change how much goes live. If the owner wants the table as written, the build stops at W4 and
  requirements reopen for the graph reload.
- **The first deploy is by hand.** This build's merge deletes the job that would deploy it. The runbook (W7,
  deployment.md): on the box, stop the service; fast-forward; install the new unit file and Caddyfile; the whole-
  database reset every merged build since 12-11 is owed (the owner's standing pre-alpha ruling, and the owner's word
  for the deploy itself); start; `config world.reset.mode off`; `archive keygen` as after any drop. From then on a
  deploy is `reboot`.
- **A follower bug can take the live world's code somewhere wrong while nobody is watching.** Bounds: it only ever
  fast-forwards or `reset --keep`s; it stops at the first failure; every act is a row. Kill switch: remove
  `SAXONBERG_FOLLOW` from the unit and reboot — in the runbook.
- **A logic file with module-scope state** (`ParcelLogic`'s cached registry ref is one) re-evaluates with that state
  fresh. Every such file re-finds its state on use by design; W5 greps `platform/idea/api/*.ts` for module-level
  `let` and reads each.
- **`isKept()` is wider than "a person's"** (D13): a pack that deletes a row staged as a prop in a kept venue waits
  for `pack resolve`. Correct by ruling 2's letter, possibly noisy; the count in `update` is the meter.
- **`recordsCiting` reads all of `holder_snapshots`** when a pack deletes rows. With the wipe ended that collection
  grows without bound; the pass is streamed and rare. If it measures over a few seconds on the box, it leaves as an
  index question for db-performance-slate — do not add an index here.
- **A 2 GB box runs `pnpm install` and the types build at every start**, beside nothing (the server is down). The
  2026-11-01 swap incident was the client build, which stays in CI.
- **A type error goes live** (D7). The MR's `build` job is the type gate; `Pipelines must succeed` is still off.
- **Stop and ask** (do not guess): any gap above still open when its wave starts; the anonymous download failing
  *and* no token available; the Dockerfile needing more than its `COPY` list.

## Deferred seams

- **Graph reload** (a mixin or base reaching new things live) → releases-slate, new open item, with C-1's probe.
- **Resuming an act across a reboot** → releases-slate (the requirements' non-goal); `restart` is the attach point.
- **The follower type-checking before it applies** → releases-slate; `typecheck-child.mjs` is the attach point.
- **The instance's time zone as a setting** → releases-slate; one constant today (D3).
- **Migrations for member state** → data-and-backups-slate (*carry-over*); `deleted-vs-kept` is where one would clear.
- **Folding the per-institution event ledgers; `AppApi` under the handle audit; `requiresOffice`** →
  api-normalization-slate Part 8 (C6).
- **The Record Act provision** (G10) → the law's own session.
- **The box on an `authoring` branch** → deployment.md § In-runtime VCS, unchanged; `SAXONBERG_FOLLOW` is the one
  value that migration flips.

## Critical files

Read first, in this order:

1. `docs/requirements/live-ops-requirements.md`; `docs/review-questions.md` (B1–B4).
2. `packages/server/src/services/Server.ts` · `src/index.ts` · `src/backend/AppBootstrap.ts`.
3. `packages/server/src/mud/api/app.ts` · `platform/idea/api/AppLogic.ts` · `cmd/system/config/*` and
   `content/platform/cmd/system/config*.yaml` (the shape `reboot` follows).
4. `packages/server/src/mud/api/hot-reload.ts` · `docs/subsystems/hot-reload.md`.
5. `packages/server/src/mud/platform/idea/api/PackLogic.ts` (`reconcilePack`, `rehydrate`, `applyRequiresFor`,
   `soldPredicateFor`) · `platform/idea/registry/ParcelRegistry.ts` (`grant`) · `lib/parcel/ParcelEvent.ts`.
6. `packages/server/src/backend/PersistenceManager.ts` (`createIndexes`, `plannedIndexes`, `ensureIndex`) ·
   `src/schema/archive_events.yaml` (the doc `update_events.yaml` copies).
7. `packages/server/src/mud/platform/idea/registry/SchedulerRegistry.ts` (`start`) · `docs/subsystems/activity.md`
   § The Abort taxonomy.
8. `packages/server/src/mud/api/git.ts` · `platform/idea/api/GitLogic.ts` · `docs/subsystems/git-workflow.md`.
9. `packages/server/src/mud/platform/idea/source/PressFeedSource.ts` · `docs/subsystems/subscription.md`.
10. `packages/client/src/services/websocket.ts` · `components/frame/StatusBar.tsx` · `DroppedRow.tsx` ·
    `components/StartScreen.tsx` · `packages/server/src/services/auth/AuthRoutes.ts`.
11. `packages/server/src/backend/ArchiveStore.ts` · `BroadcastFeed.ts` (`buildStamp`).
12. `.gitlab-ci.yml` · `deploy/dev/*` · `Dockerfile` · `deploy/prod/*` · `docs/deployment.md` § Build + deploy.
13. `packages/wire/src/runner/boot.ts` (`WIRE_STOP_GRACE`, `restartWorld`) · `docs/testing.md`.

## Time to merge (updated 2026-12-16, plan time)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| the owner's answers (C-1, C-2, G1–G10, H1–H2) | — | the owner's | — |
| W0 probes | answers | 1 h | no basis; five small checks |
| W1 version + ledger | W0 | 3 h | no basis for this build |
| W2 boot repairs | W1 | 4 h | no basis |
| W3 the reboot | W1 | 7 h | no basis; each restart step costs ~9 min (cold boot 245–251 s measured + a loaded save ~300 s, #197) |
| W4 client + stamp | W3 | 5 h | no basis |
| W5 following | W1, W3 | 8 h | no basis; the harness is new |
| W6 packs | W5 | 4 h | no basis |
| W7 box + CI | W5 | 5 h | no basis |
| W8 drive + walk + notes | all | 4 h | six restarts ≈ 1 h of wall time alone |
| `lint:family` · `test:near` per wave · the suite once | — | 10 min · 5 min · 45 min | other builds' recent runs |

→ **≈ 42 h of build time, about four build days to an MR**, then review. Risks: C-1 ruled the other way (+2–3 days
and a return to requirements); the Dockerfile (unknown until W0, +2–4 h); a follower defect found by the drive
(+2 h a round, each round a restart).

## Drive record

*(appended at build time)* — blocking drive: `packages/wire/tests/live-ops.dirty.wire.test.ts`; walk:
`e2e/tests/live-ops-walk.spec.ts`; soak drive: *live ops — a week following master* (steps 1–3 above).
