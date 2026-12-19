# Live ops — implementation plan

Executes [live-ops-requirements.md](../requirements/live-ops-requirements.md) (owner rulings 1–5 and the *Surface
decisions* included). **Kind:** infra. **Lead end:** kernel. One box follows master: a merge the engine can reload goes
live in place, a merge it cannot waits for the Prime Minister's `reboot`, every planned stop runs an in-game countdown,
the game shows the version it runs, and four repairs land on the boot, install and archive paths (#281, #46, #47,
#255). CI stops deploying; it builds the client when the client changed and a Docker image on the Friday tag.

Seed: [releases-slate](../slates/platform/releases-slate.md) § 0–5 and its reuse ledger (every row is accounted for
in *New substrate* below).

---

## The owner's rulings on what this plan opened (2026-12-16) — applied

The first version of this plan opened one conflict, ten gaps and two host flags. The owner ruled on all of them and
the requirements carry the rulings (*Owner rulings* 6–8, the derivation table's class/mixin row, the new transcript
blocks, *The screen*, the non-goals). What each became here:

| was | ruling | where in this plan |
|---|---|---|
| C-1: a mixin or an imported file cannot reload live | **bounded dependent reload, in this build** — reload the file with every file that imports it; over the bound, or reaching an Api, backend or boot file, the merge needs a reboot | D17, W5, S12–S13 |
| C-2: merges apply in order | accepted; `update` names them (*Waiting behind !857: …*) | D5 |
| G1 box-started countdown | 10 minutes unless it names a shorter one | D10 |
| G2 a second reboot; the refusals | the second replaces the first (*The reboot moves to …*); *A reboot needs at least a minute.* · *That time has passed.* · *No reboot is scheduled.* | W3's reason rows |
| G3 agents | an agent may schedule: no `agents: refused` on `reboot` | the command layer |
| G4 `update`'s state lines | the six lines in the requirements' transcript | W6 |
| G5 past the bound | *Saxonberg is taking longer than usual to come back.*, no estimate | D16, W4 |
| G6 the phone | the version in the pull-down; the countdown a banner across the top | W4 |
| G7 the Bugs stamp | **moved to the forums build (#8)** — `writtenIn`, the subject key, the Bugs subject and both host flags are gone from this plan | — |
| G8 setting keys | `reboot.quietHour`, `version.phase` | W1, W3 |
| G9 the front door | *Your characters and what they own are kept.* | D20 |
| G10 the law | no law text ships | *Deferred seams* |

**No P2 host flag remains.** **One product gap remains (P16):**

| # | gap | where it bites |
|---|---|---|
| G11 ✅ ruled (2026-12-16, requirements ruling 9: *reaches N files* · *changes the server's core* · *keeps state a live copy would split* · the change's kind · *the build asks for one: <reason>*) | **`update`'s *Needs a reboot* line when the reason is not the count.** The transcript gives *"— reaches 380 files."* A merge can also need a reboot because its importers reach an Api, backend or boot file, because a file in the set holds state of its own, or because the table reads the file as *restart* outright (a schema, a dependency) or a build raised it. The clause for those is not on the surface. Until it is answered the row carries the cause as a word (`size` · `reach` · `state` · `table` · `raised`) and W6 leaves the wording as one reason row per cause to fill. | W6 |

---

### Ruling 10 (2026-12-16, after W0) — memory needs a reboot

W0 measured ~1.8 MB per 40-file generation, never freed. The owner: memory is a reason a merge needs a reboot. W6:
the follower tracks the heap held since boot by reload generations (heapUsed after the last cold boot settled vs now);
past a limit (`DeployNeed.MEMORY_LIMIT_MB`, 256 on the 2 GB box — an engineering constant, re-set from the soak's
readings) a merge that would reload classifies as *restart* with cause `memory`, worded *"— the server needs fresh
memory."* (a reason row beside G11's five).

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
are not reloadable.

**What a reload does not reach — probed.** A three-file probe under the repo's own `tsx` (a leaf importing a mixin;
reload the mixin, then the leaf): the leaf still composes the **old** mixin, because a re-evaluated module resolves
its imports from the module cache. `services/loader/loader-hook.js` (58 lines, registered by `src/preload.js`,
skipped under Vitest) exports **`load` only — no `resolve`**, so nothing re-points an import today.
hot-reload.md § Composition validation says *"reload the leaf module too — that re-evaluates the class expression
against the new mixin"*; the probe says it does not, and that paragraph is corrected at `/finalize`.

**How big the importer sets are — the census, re-run by W0 with D17's final rules** (the static scan: `import …
from` / `export … from` that is not type-only, side-effect `import '…'`, literal `import()`, resolved relative and by
`@saxonberg/…` package specifier, over `packages/server/src` and every pack's `src/`, tests excluded, the Api → its
own logic edge left out; then D17's four checks in order — size, reach, state, `instanceof`). For each file: itself
plus every transitive importer, against the bound of 40. Each file counts once, under the first check that stops it.

| kind | files | qualifies | over 40 | reaches an Api / backend / boot file | state (check 3) | an `instanceof` target in the set (check 4) |
|---|---|---|---|---|---|---|
| `lib/**` (mixins, value classes, bases) | 849 | **284** | 409 | 8 | 0 | 148 (10 of them also state) |
| class files | 735 | **522** | 53 | 10 | 1 | 149 (7 also state) |
| controllers | 777 | **772** | 2 | 1 | 0 | 2 |
| logic singletons | 87 | **64** | 18 | 5 | — (exempt) | 0 |
| brains | 70 | **65** | 2 | 0 | 0 | 3 |
| hooks | 1 | 1 | 0 | 0 | 0 | 0 |

So **33 %** of `lib/` files and **71 %** of class files reload with their importers (the plan-time table, which had
no `instanceof` column, read 43 % / 88 %); the median `lib/` file has 27 importers. **Check 4 is what costs**: it
stops 302 sets that pass every other check, and it is accurate rather than crude — 1,308 `instanceof` tests in the
scanned source, 131 files blocking some set, of which only 2 are `Error`/`Refusal` subclasses (plainly safe: nothing
stands as an instance of an error across a reload); the rest are live classes a standing object would stop matching
(`book instanceof Spellbook`, `c instanceof Coin`, `window instanceof Window`). **Check 3 costs almost nothing**: 22
files outside `platform/idea/api/` hold state of their own, but only 3 sit in a set under the bound, and only one set
— `TemplateApplier`'s own — is stopped by state alone, by a warn-once `#reported` set (a false positive: a second copy
only warns twice). Written `static` scalars (counters), which check 3 does not name, would stop no further set.
Per the *Risks* rule the bound stays at 40; these are the numbers to give the owner.

### W0 — the probes' readings (2026-12-16)

Probe code lived in the session scratchpad and is not committed; every reading below is reproducible from the
description.

1. **The real importer sets.** A logging `resolve` hook (`parentURL → url`) through one cold boot of a dev world
   (`reset:db`, port 2013, boot to listening **57 s** with the hook, under a box load of ~21) and ~3 min of play-free
   running: **42,803 edges** — 12,535 static, 15,129 literal `import()`, 2,334 the loader's own stamp import, and
   12,756 **computed**. Every computed edge leaves a registry loader or an Api: `api/stuff.ts` (`loadClassByPath`,
   11,600), `CommandLogic` (controllers, 1,010), `api/hot-reload.ts` (40), and one per Api for its own logic file
   (`getCurrentExport`, the edge D17 leaves out). **No class, mixin, controller or brain imports by computed path.**
   Of the literal edges, **the scan lacks none (0 of 27,664)** — it is never smaller than the real graph. The sample,
   dependents by the scan · by the boot's real edges:

   | file | scan | real | qualifies? |
   |---|---|---|---|
   | `Containable` · `Container` · `Thermal` · `Soilable` · `Visible` · `Bulkable` · `Wearable` | 932 · 926 · 922 · 922 · 922 · 922 · 922 | 616 · 584 · 358 · 252 · 751 · 488 · 192 | over 40 |
   | `Maturing` · `Producing` (the taps) · arcana's `ManaPowered` | 14 · 12 · 7 | 13 · 12 · 7 | no — `instanceof` (`SugarCopper`; `Livestock`/`Hive`/`SapStandard`; `TeleportAuthority`) |
   | `lib/mould/Mould` | 5 | 5 | **yes** — W5's wire step uses it |
   | `Furniture` · `Boundary` · `Firebox` · `Thing` | 4 · 3 · 3 · 9 | 2 · 3 · 3 · 8 | no — `instanceof` (`Tub`; `Window`; `SmeltingFurnace`; `DeedDesk`/`TicketWindow`) |
   | `Hob` · `Vessel` · `Door` · `Exit` | 3 · 0 · 0 · 0 | 3 · 0 · 0 · 0 | yes |
   | `Good` · `Location` | 922 · 46 | 132 · 32 | over 40 |
   | `RodneyControllerBase` · `WikiControllerBase` · `PartyControllerBase` · `LocomotionControllerBase` | 18 · 17 · 15 · 14 | the same | yes |
   | `ManualBuildController` | 46 | 46 | over 40 |

   The scan over-counts where the real graph is partial (files a boot never loads) — it errs toward a reboot, as D17
   intends. The census above is the re-run.
2. **The loader can re-point imports — PASSED, as planned (no fallback needed).** A `resolve` hook registered after
   `tsx`'s (the `preload.js` order), which appends `?hmr=G` when the importer carries `?hmr=G` and the resolved file is
   in generation G's list: the reloaded leaf composes the **new** mixin; so do a three-deep chain (`Deeper → Mid →
   Leaf`, each the generation's own class), a literal `import()`, and a two-file cycle (entered from either end); a
   file outside the set keeps the **old** mixin; a module outside the set (the base, a shared `Map`) is shared, not
   copied; each file of the set evaluates **exactly once** per generation. Without the hook (the control) every one
   reads the old mixin. `tsx`'s `load` accepts the query on a dependency (a TS-only dependency compiled under
   `?hmr=1`), and so does our `load` hook's stamp transform. ⚠ A leaf's module-level side effect into a shared
   module runs again (a write to the shared registry happened twice) — exactly what check 3 exists for.
3. **Module ids — FAILED, and the defect is already live.** A class reloaded in a set (and, equally, by today's
   single-file `HotReloadApi.reload`) stamps as **`/lib/Decay.ts?hmr=1#Decay`**, not `/lib/Decay#Decay`:
   `ModuleApi.#normaliseUrl` strips the extension with an end-anchored regex and never drops the query, so
   `FromModule('/lib/Decay#Decay')` admits the standing class and **refuses the reloaded one**. Today that means any
   reloaded controller or class loses every `FromModule` gate naming it. The fix is one line in `api/module.ts`
   (drop `?…` before the extension strip — both sides of `stamp`'s caller check normalise alike, so it holds); W5
   owns it and tests it (below).
4. **Memory.** 100 generations of a 40-file fixture set (484 KB of TypeScript, ~12 KB a file): heap after forced GC
   **14.4 → 192.1 MB**, linear (58.9 · 103.3 · 147.8 · 192.1 at 25/50/75/100), **≈1.8 MB per generation, never
   reclaimed** — Node's ESM module map keeps every evaluated module; RSS 113 → 339 MB. One generation imports in 205
   ms median (p95 473 ms) on the loaded box. A real qualifying `lib`/class set of more than five files is ~100 KB of
   source at the median (571 KB at the largest), so ≈0.4 MB a reload typical, ≈2 MB worst. Only a reboot returns it;
   the box already peaks at 1.0–1.3 GB with up to 700 MB in swap (below). See *Risks*.
5. **The stateful and `instanceof` checks.** Read in the census paragraph above: check 3 flags 22 files, of which 8
   are plainly harmless to duplicate (warn-once sets — `TemplateApplier`, `TopicCatalogue`, `Perceiver`, `Place`,
   `BeliefStore`; pure memos — `DescriptorBank`, `Appearance`, `ClientState`) and the rest are real registries
   (`Stuff`'s branch tables, `KeyedHosts`, `DocumentCatalogue`, `Currency`, `DialogueEffects`, `AromaCatalogue`,
   energy's `GridCatalogue`, …); **1** set is lost to a false positive. Check 4: 131 blocking files, **2** false
   positives (error classes). Neither check needs to change; W5 may exempt `extends Error` from check 4.
6. **The generic package registry downloads anonymously.** A scratch file PUT to
   `projects/panterasbox%2Fsaxonberg/packages/generic/scratch-probe/0.0.1/` (`201`), then `curl` with no token: `200`,
   byte-identical. The project is public with the package registry enabled. The scratch package was deleted.
7. **`docker build .` succeeds** (exit 0, 92 s) — and the image would not run the game: `pnpm install
   --frozen-lockfile` reports *"Scope: all 5 workspace projects"* (root, types, server, client, e2e), so **none of
   the 71 content packs gets a `node_modules`**, and the root's `@saxonberg/content-*` links are not made; a
   capability pack's `@saxonberg/server/mud/…` import has nothing to resolve through. `.git` is excluded by
   `.dockerignore` too (the follower needs a checkout — the image is the example, not the box). W8: copy every
   workspace `package.json` before the install (or install after `COPY . .`), and run the image once against a local
   Mongo before the Friday tag.
8. **The box** (read-only, as `saxonberg@mud.panterasbox.com`). Time zone **`Etc/UTC`** — every Pacific reading
   (the week, the quiet hour) is computed, never the system zone. Unit: `TimeoutStopSec=30`, `Restart=on-failure`,
   `ExecStart=run-server.sh` → `exec pnpm --filter @saxonberg/server start`. **The last `shutdown captured` line is
   2026-11-13** (157 hosts, the older line with no ms); of the seven December stops, **three were SIGKILLed** at the
   30 s timeout (12-09 06:29, 12-12 00:59, 12-12 04:50 — *"State 'final-sigterm' timed out"*) and the other four
   end with pnpm's *"Command failed with signal SIGTERM"* and no capture line at all; node logs *"SIGTERM received"*
   two or three times per stop (pnpm and `tsx` both forward it). So no December stop is known to have saved. Boot
   spans, first line to *listening*: 12-09 **410 s**; 12-12 **550 · 483 · 462 · 491 · 609 s** — median **≈490 s
   (8 min)**, against 57 s locally (W3's estimate's first basis; R11). 12-12 01:06–01:44 is a crash loop of nine boots
   (exit 1 each). Memory peaks 1.0–1.3 GB with 290–700 MB of swap.
9. `git log origin/master --first-parent -1 --format=%H -- packages/client packages/types` → `c423c60b29`, a
   **merge commit** (two parents; *"Merge branch 'build/mcp' into 'master'"*, !886). D6's rule holds.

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
| S1 | `DeployNeed` (`lib/update/DeployNeed.ts`) | value class + the six-word vocabulary + the path → need table | *deciding what a merge needs* — **genuinely new** (searched: `tools/source-fingerprint`, `scripts/test-near.ts`, `HotReloadApi`, `PackLogic.staleCodeOf`; none maps a path to a consequence) | The table is **code**, not a document: it is the engine's own statement of what it can reload, and a row an author could edit would let content lower a need (ruling 1: never lowered) | One read, `DeployNeed.of(files, graph)`; no caller inspects a file's kind | No existing call classifies a path | Its sentence is *what a changed file costs the running world* — all it holds |
| S2 | `BuildVersion` (`lib/update/BuildVersion.ts`) | value class | *the version stamp* — reuse the stamp; the class is the one wording | n/a (computed) | — | Replaces `BroadcastFeed.buildStamp` and the `0.1.0` literal, both deleted | *the build that is running, in words* |
| S3 | `update_events` + `UpdateEvent` (`lib/update/UpdateEvent.ts`) | collection + its Document | **genuinely new** (searched: `archive_events`, `diagnostics`, `world_state` — one row by invariant — and the `documents` store, which is title-gated paper; nothing records a boot, a stop or an applied merge) | A ledger the system appends, not a vocabulary read by name → a collection (P10's own line: history is a ledger) | — | — | One row per boot, planned stop or applied merge |
| S4 | `MasterFollower` (`backend/MasterFollower.ts`) | backend class | *pulling master and swapping in a build* — **generalize** `update.sh` | n/a | — | — | Integration with the outside (git's remote, the bundle store) ends here (P27); it hands the mudlib classified merges |
| S5 | `BuildSource` (`platform/idea/source/BuildSource.ts`) + its row | subscription source | *the client coming back* — generalize, through the one wire | The row is the source's address, as every source's | — | Not a new message type; the seventh source | *the running build and the scheduled reboot, the same for every session* |
| S6 | five controllers, two views (`update`, `reboot`) | command layer | *a PM-only system verb* — reuse the gate | views are documents | — | — | IO only (P5) |
| S7 | `restart`, the sixth framework abort reason | vocabulary member | activity.md reserved it | engine vocabulary (`AbortReasonRegistry`) | — | Not `cancelled`: nobody chose it | the scheduler's |
| S8 | `MaintenanceListener` (`services/MaintenanceListener.ts`) | transport class, outside `src/mud/` | *a plain maintenance page* — **genuinely new** (searched `services/`, `backend/*Routes.ts`) | — | — | — | Holds the port while there is no world |
| S12 | `ImportGraph` (`lib/update/ImportGraph.ts`) | value class | **genuinely new** (searched: `scripts/test-near.ts` maps a changed file to its tests by path convention, `lint:imports` reads specifiers one file at a time; nothing holds who-imports-whom) | n/a (computed from source) | `dependentsOf(files)` is the one question; `DeployNeed` and the follower both ask it | — | *who imports whom, and therefore what a change reaches* |
| S13 | `HotReloadApi.reloadSet(paths)` + a `resolve` hook in `services/loader/loader-hook.js` | Api static + loader hook | *applying a code change in place* — **generalize** `HotReloadApi.reload`: the single-file reload stays as the one-file case of the same registry commit | — | The caller hands a set and never decides an order; ESM evaluates dependencies first | Not a synonym for `reload`: `reload` re-evaluates one file against cached imports; this re-points the imports | the blueprint registry is `HotReloadApi`'s |
| S10 | `deploy/needs/<branch>.yaml` | tracked file, one per raising build | *the author's surface* — the plan decides where it lives (D6) | a file in the diff, read from git | — | — | — |
| S11 | box tooling: `deploy/dev/prepare.sh`, `update.sh` (rewritten), `tools/release-notes` | scripts | *a deploy that waits* — fix; *the weekly notes* — the draft is new | — | — | — | — |

**The slate's reuse ledger, row by row:** applying code in place → `HotReloadApi.reload`, generalized to a set (S13, D17) ·
applying content in place → reuse `PackApi.sync` (D7, D13) · what a merge needs → S1, genuinely new · pulling master →
S4 + S11, `update.sh` generalized · the version stamp → S2, one wording, the stamp read from the checkout (D3) · a
PM-only verb → the seat check in the write, `setSetting`'s (S6) · the countdown → `ScheduleApi` and a line per
connection (D10) · the shutdown save → `PersistableApi.captureAtShutdown`, unchanged, its report on the `stop` row ·
the client coming back → the reconnect machine + S5 · the weekly notes → `press post --kind changelog`, the draft is
S11 · the Bugs stamp → **moved to the forums build** (ruling 8) · undeclared indexes → D8 · title drift → D14 · a deploy that waits → D11 · archive names →
W2 · the nightly wipe → disarmed on the box, D20.

**No new Api, no new mixin, no new logic singleton, no new boot entry, no new hook, no new registry, no new document
kind.** New statics go on `AppApi`, `GitApi`, `HotReloadApi`, `PersistableApi` and `SchedulerApi` (tables below).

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
| `reloadSet(paths: readonly string[]): Promise<ReloadSetReport>` | `HotReloadApi` | **`SecurityPolicies.SystemRootOf('update')`** plus the sandbox guard `reload` carries (`SecurityApi.assertFieldMutation`). Not opened to authors: the surface has no verb or option for it | the registry's all-or-nothing commit for a set (D17) |
| `isCurrent(path: string): boolean` | `HotReloadApi` | **Public** — a read: is the registered blueprint's `versionId` the file's hash | `pack sync`'s code tail asks it so it never re-evaluates, one file at a time against stale imports, a class the set reload just swapped |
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

### Protocols / interfaces — none new.

### Value classes

`DeployNeed` (S1) — built by `MasterFollower` per merge. `ImportGraph` (S12) — built by `MasterFollower` once per
`HEAD` from the source it scans, and handed to `DeployNeed.of`; pure, no file read of its own. `BuildVersion` (S2) — built by `MasterFollower` at boot and
after each advance: `{ year, week, phase, sha, at, restartsThisWeek }`, with `label()` (*Saxonberg 2026.51 · alpha*),
`short()` (*2026.51 · alpha*), `stamp()` (*2026.51+4c758d6*), `tag()` (*2026.51.N*).

### Documents, kinds and catalogues

- `BuildSource`'s row; the two views; reason rows `content/platform/reasons/reboot-*.yaml` and `update-*.yaml`
  (the transcript's lines, one row per code; G11's clauses are the only rows left to word); two settings rows,
  `reboot.quietHour` (whole number 0–23, default `5`) and `version.phase` (default `alpha`).
- `update_events` is a collection, not a document (S3).

### Fields

| field | host | collection · reset | empty on |
|---|---|---|---|
| `kind` · `at` · `sha` · `version` · and per kind: `reason`, `by`, `saved`, `saveMs`, `planned` (stop); `tookMs`, `crash` (boot); `iid`, `title`, `need`, `cause`, `outcome`, `reloaded`, `reaches`, `held`, `kept`, `error` (apply) | `UpdateEvent` | `update_events` · **keep** · sandbox `refuse` | per-kind fields are absent, not empty, on the other kinds |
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
static and `this.refuse(context, answer)` or render; none decides. `reboot` carries no `agents:` key: an agent may schedule (ruling 8), and the seat check is the
write's whoever types it.

### ⚠ Names — checked

`update` and `reboot`: no view, alias or subcommand uses either word (`pack sync`, `reload`, `config` are the
neighbors). `DeployNeed`, `ImportGraph`, `BuildVersion`, `UpdateEvent`, `MasterFollower`, `BuildSource`, `MaintenanceListener`: no
class of those names; `Version` alone is avoided (the MCP's protocol versions). `lib/update/` is a new subsystem
folder holding four value/record classes — the subsystem doc is `docs/subsystems/live-ops.md`, written at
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
- **The reload path** (S13 changes it). Readers of `HotReloadApi`: the `reload` verb (single file — unchanged, and
  still type-checks out of process); `PackLogic`'s code tail in `pack sync` (now skips a file `isCurrent`);
  `StuffApi.clone` and every logic `logic()` factory (`getCurrentExport` — unchanged read, more entries);
  `SchedulerApi.reloadActivity`; `reloadHookManifest`. The loader hook gains `resolve`, which every module load in
  the process now passes through: it must return `nextResolve`'s answer untouched unless the importer's URL carries
  `?hmr=` — W5's first test boots a wire world and reads the cold-boot time against W0's reading. ⚠ **Vitest does not
  run the loader hook** (`preload.js` skips it), so no unit test in the suite can exercise re-pointing: those tests
  spawn `tsx` on a fixture tree (*Test & gate strategy*).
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

**D4 — The classifier.** `DeployNeed.of(files, graph)`:

| path | need |
|---|---|
| `packages/content/<pack>/content/**` | **content** (that pack) |
| `packages/content/<pack>/pack.yaml`, any `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, a pack directory added or removed | **restart** (cause `table`) |
| `packages/client/**`, `packages/types/**` | **client** — and `packages/types/**` also **restart** (the server imports it) |
| `packages/server/src/schema/**`, `src/backend/**`, `src/services/**`, `src/index.ts`, `src/preload.js`, `src/mud/api/**` | **restart** (`table`) |
| any other source file under `src/mud/**` or a pack's `src/**` | by its **reload set** (D17): the file and every transitive importer. The set qualifies → **live** when it holds only controllers, brains, logic singletons and hooks; **new things only** when it holds any class, mixin or value class. The set does not qualify → **restart**, with the cause: `size` (more than `DeployNeed.DEPENDENT_LIMIT` = 40 importers), `reach` (an Api, backend, services or boot-wiring file is in it), `state` (D17's two checks) |
| `docs/**`, `*.md`, `e2e/**`, `packages/wire/**`, `packages/rodney/**`, `tools/**`, `deploy/**`, `.gitlab-ci.yml`, `.claude/**`, `**/__tests__/**`, `packages/server/scripts/**` | **live** with nothing to apply (not part of the running world) |
| `deploy/needs/*.yaml` added in the merge | raises to the word it states (D6; cause `raised`) |
| anything else | **restart** (`table`) |

A merge's reload set is the **union** over its changed source files, and the bound is on the union. A merge's need is
the highest of its files' (`live < new things only < content < client < restart < reset`). `reset` is never derived;
only a raise states it. `DEPENDENT_LIMIT` is a constant on `DeployNeed`, not a setting: it is the engine's statement
of what it has been tested to reload, and W0 may move it (down only without the owner).

**D5 — Merges apply in order; the tree never passes a waiting merge.** The tick: `GitApi.upstream()` (fetch, the
first-parent merges ahead of `HEAD`, the dirty set) → for each merge in order: classify → if `restart`/`reset`, stop
(it waits for a reboot, and every merge behind it is listed *Waiting behind !<iid>* — ruling 7) → if a file it changes is dirty on the box, stop (held; the line names the file) →
if it needs a client bundle that is not fetchable yet, stop until the next look → `advanceTo(merge)` → apply (D7) →
append an `apply` row. Disk and memory agree at every step, which is what makes a later reload honest.

**D6 — A build raises its need with a file: `deploy/needs/<branch-slug>.yaml`** (`need:` one of the six words, `why:`
one line). Reason: the need stays *derived from the files a merge changed*, read from git with no GitLab call, visible
in the MR's diff, and checkable by a gate. `lint:deploy-needs` (new, in the family by derivation) checks every such
file's shape. Lowering is impossible by construction: the file's word is combined by *highest*. Files are deleted by
`tools/release-notes` when it tags the week.

**D7 — Applying one merge.** In this order, under `ExecutionContextApi.runAsSystem('update', …)`:
1. `HotReloadApi.reloadSet(set)` for the merge's reload set (D17) — all-or-nothing; then, for each logic singleton
   in the set, destruct `/platform/idea/api/<feature>` if resident, and `HotReloadApi.reloadHookManifest()` once if
   a hook is in it;
2. for each pack with changed `content/**`: `PackApi.sync(packId)` — and **only** those packs. The sync's own code
   tail skips every file `HotReloadApi.isCurrent` (step 1 swapped it);
3. the client bundle, if any (D15), then `SubscriptionApi.poke(BuildSource, null, …)`.
A throw in step 1 leaves the registry untouched (D17), so the old code is still running; the follower then
**rolls the tree back** — `GitApi.rewindTo(previous)` (`git reset --keep`, which refuses to touch a dirty file) —
appends an `apply` row with `outcome: 'failed'` and the error, and stops following until `HEAD..upstream` changes or
a reboot. The follower never type-checks: a type error that still evaluates goes live, as it does at a cold boot
under `tsx`. The `apply` row carries `reloaded` (the set's size) or `reaches` (the size that disqualified it), which
is what `update` prints.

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
The PM's `reboot` enters at the countdown; a second `reboot in`/`at` cancels the first's marks and arms
the new ones, and every connection gets *The reboot moves to …*. **SIGTERM** enters through `AppApi.planStop()` — but only when the process
is armed (`SAXONBERG_PLANNED_STOP=1`, set in the unit file): unarmed, SIGTERM runs step 5 at once, as today, so the
harness, `tsx watch` and CI are unchanged. `planStop` reads `deploy/dev/update.sh`'s request file
(`<root>/var/stop-request.json`: `inMs`, `reason`) when there is one; with none, 10 minutes
(ruling 8); `update.sh --in <duration>` names a shorter one, never under a minute. With no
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
reboot yet, the line omits *"Back in about…"* rather than state a constant. Past **twice the estimate** (the
acceptance's factor of two) the page and the client's banner read *Saxonberg is taking longer than usual to come
back.* with no estimate: the page computes it from `since` + `estimateMs` in the file, the client from the same two
numbers it received at zero.

**D17 — Dependent reload, bounded.** The engineering of ruling 6.

*The graph.* `MasterFollower` builds an `ImportGraph` once per `HEAD`: for every source file under
`packages/server/src/**` and each pack's `src/**` (tests excluded), the files it imports — static `import`/`export …
from` that is not type-only, and `import('<literal>')` — resolved the way the server resolves them (relative, and
`@saxonberg/server/mud/…`). It is a static scan, so it over-counts (an import used only as a type but written
without `type` is an edge) and that errs toward a reboot. One edge is left out on purpose: an Api file importing its
own logic file, which it resolves through `getCurrentExport` at every call. `ImportGraph.dependentsOf(files)` is the
transitive closure.

*What qualifies.* A reload set (the changed files and their dependents) qualifies when **all** hold:
1. at most `DEPENDENT_LIMIT` (40) dependents;
2. no file of it is under `src/mud/api/`, `src/backend/`, `src/services/`, is `index.ts`/`preload.js`, or is on
   `lint:module-scope`'s allowlist of files with module-scope statements (the five branch files — boot wiring);
3. **no file of it holds state of its own outside `platform/idea/api/`**: a module-level `let`, or a module-level or
   `static` `Map`/`Set`/`WeakMap`/`WeakSet`/array/object literal that is written after declaration. A second copy of
   such a module would be a second registry beside the first. (Logic files are exempt: they re-find their state on
   use by design, and reload singly today.) The check is a scan in `ImportGraph`, deliberately crude and closed: a
   file it cannot read as stateless is stateful;
4. **no export of it is an `instanceof` target** anywhere in the scanned source: a standing object would stop being
   an instance of the class the new code tests against.

*The reload.* `HotReloadApi.reloadSet(paths)` takes one generation number `G`, writes the set's absolute paths to
`<os.tmpdir()>/saxonberg-hmr-<pid>/<G>.json`, and imports **every** file of the set as `<url>?hmr=G`. The new
`resolve` hook in `loader-hook.js` calls `nextResolve` and returns its answer untouched unless the importer's URL
carries `?hmr=G` **and** the resolved file is in generation `G`'s list (read once, cached in the hook's thread), in
which case it appends `?hmr=G`. So inside the set every import — static or `import()` — lands on the generation's
fresh copy, each evaluated once (the module cache is keyed by URL), dependencies first (ESM's own order, cycles as at
boot); every import that leaves the set lands on the standing module, so shared state is shared. Only when every
import has resolved does `reloadSet` commit: each file's class exports become the registry's `current` (its old
`current` the `previous`) in one synchronous pass, and one `ModuleReloaded` is emitted per file. A throw anywhere —
a syntax error, a top-level throw, a `@Final` violation at stamping — commits nothing and emits `ModuleReloadFailed`
for the file that threw; the half-evaluated generation is unreferenced garbage.

*What gets the new code.* Everything that resolves a class at use: `StuffApi.clone` (new objects, controllers,
hooks at the next manifest reload), the logic factories, brains, the scheduler's capture-at-start. A leaf re-evaluated
in the set is a new class composed from the new mixin, so the next clone is the new code all the way down.
*What keeps the old:* every standing object — its prototype chain is the old generation's. That is the requirement's
sentence, and it has a sharp edge: new code that calls a method an old standing object lacks throws at that call
(*Risks*).

*Identity.* hot-reload.md's list, each answered: `instanceof` (check 4); mixin predicates go by `_mixinName`, not
identity, and survive; `MixinApi.assertComposable` memoizes on constructor identity, so every re-evaluated leaf
re-validates on its first instance — a composition the new mixin forbids fails at the first clone, which W5 tests;
`ModuleApi` stamps by class object under the same module id (the path, query stripped), so `FromModule` gates keep
admitting the reloaded callers — single-file reload already depends on this; `import.meta.url` carries the query,
and every use of it resolves a relative URL, which drops it.

*Memory.* Each generation leaves the previous one's modules reachable for as long as a standing object uses them.
The `apply` row records `heapUsed` after the reload; W0 measures 100 generations of a 40-file set; there is no cap
unless W0's number says the box (2 GB) needs one — and then the cap is a reboot the PM is told to schedule, which is
a surface question, so stop and ask.

*The existing verb.* `reload` is unchanged: one file, type-checked, against cached imports. Giving authors the set
reload is a new option on a verb — not on the surface, not here.

**D18 — `.N` counts boots.** `restartsThisWeek` = the `boot` rows in the running build's ISO week, less one; a crash
restart is a restart. `tools/release-notes` names the week's crash boots (`crash: true`) as a line (IV.7).

**D19 — A long act is one that cannot finish before zero.** In the last 60 s, `start` warns when the engagement is
sustained, or durative with more time to run than is left; the line goes to the actor as the act's own lines do
(`toSelf` — it answers a command and holds no secret, so P30 does not narrow it). The act starts.

**D20 — The front door says what is true of this box.** `AuthRoutes` sends `resetPolicy` only while
`world.reset.mode` is `enforce` — the warden's own *armed together or not at all* — and otherwise sends `kept: true`.
`StartScreen` renders the reset notice on the first and *Your characters and what they own are kept.* on the second
(the same slot, `data-testid="kept-notice"`); with neither fact (the world still booting) it renders nothing, the
file's standing rule. Disarming on the box (`config world.reset.mode off`, effective at the reboot that is the first
deploy) therefore changes the sentence in the same act, with no key to clear. The test asserts each sentence is
**absent** in the other state.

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
| the drift rule | `ParcelRegistry.grant` | every grant meets it; it acts only on a conflict |
| `deleted-vs-kept` | the reconcile's planner | every deleted domain row is asked; `isKept()` is already every container's |
| `build` on `connection-established` | every session | every session shows the version |

Nothing is added to `Creature`, `Character`, `Avatar` (one call, no member), `Thing` or any base class.

---

## Convention conformance

- **`props:`/`cast:`, Locations:** no place, prop or cast is added.
- **Persistence per content (P6):** two stored fields and one collection, in *Fields* above with collection, reset
  rule, dependency and empty share.
- **Namespace axes:** every row is the platform pack's (`/platform/...`); no subject, place or thing is added.
- **Module scope declares:** `lib/update/*` declare only; arming is `MasterFollower.boot()` and `AppLogic`'s
  schedule.
- **Import boundary:** `child_process`/`fs`/`simple-git` stay in `backend/`, `services/`, `GitLogic` and
  `AppLogic` (`platform/idea/api/**` may import `backend/`; `ConnectionLogic`, `ArchiveLogic` and at least three more already do). `lib/update/*` import
  nothing outside `src/mud/`.
- **Module categories:** value classes in `lib/update/`; a Document class beside them (the `ArchiveEvent` precedent);
  controllers; one source; backend and services classes outside the mudlib's taxonomy. **No free helper, no new
  category.**
- **Verbs on objects:** the new Api statics take no world object first.
- **P3 refuse / skip / throw.** Refuse: not the PM, under a minute, a time that has passed, nothing to cancel. Skip: `update` with no checkout, a bundle not yet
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
  registry's own method; a `deleted-vs-kept` conflict is one entry pushed through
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
| P1 | *New substrate*: twelve items, four genuinely new (S1, S3, S8, S12) with what was searched; nothing generalized leaves its specific twin standing (`buildStamp`, the CD jobs and the old `update.sh` flow are deleted). No one-per-X family is joined without saying so (C2: the event ledgers). |
| P2 | No flag remains: the two the first version raised left with the Bugs stamp (ruling 8). Every new member is on a one-instance host (the app, the registry, the blueprint registry) or is a call that holds nothing. |
| P3 | *Convention conformance* — refuse / skip / throw, and every failed apply is a row and a line. |
| P4 | None: the follower reaches packs only through `PackApi`; no `?.()` on an undeclared name. |
| P5 | The seat check, the PM-only half of `update`, the keeping split and the drift rule are on the model; five controllers render. |
| P6 | *Fields*: collection, reset rule, dependency, empty share for each of the three. |
| P7 | No boot entry (D1), no roster, no reverse search — except D13's one pass over records, which is a deploy-time read of what no reference points at, named as such in *Risks*. |
| P8, P9, P14, P15 | Moved to requirements (R6–R9); held through P16. |
| P10–P13 | Per item, in the *New substrate* table. |
| P16 | The first version's ten gaps and the conflict are ruled and applied; G11 ruled (requirements ruling 9). |
| P17 | Two broadcasts, each with its audience, under *New substrate*; no new event. |
| P18 | No content line is deleted for equaling a default. |
| P19 | `update_events` copies `archive_events` (the reason holds, C1); `BuildSource` copies `PressFeedSource` (same-for-everyone state, snapshot on `connection-established` — holds); `reboot`'s write copies `setSetting` (the acting author's seat — holds). `MasterFollower` copies the relay readers' *boot unconditionally, inert unless configured* — holds. |
| P20 | No value moves off a row. |
| P21 | No cluster on a composition class; `AppLogic`'s reboot is bounded at a dozen methods, with the move named if it passes. |
| P22 | No shim. `atOf` reading two name grains is reading immutable archives. |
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

1. **The real importer sets.** Build the import graph from the running process's point of view (a throwaway
   `resolve` hook logging `parentURL → url` through one cold boot of a dev world) and compare it with the static
   scan for a sample: ten mixins (`Containable`, `Thermal`, `Soilable`, `Maturing`, `Mould`, `Tappable`, a pack's
   `ManaPowered`, …), ten classes with subclasses (`Furniture`, `Boundary`, `Firebox`, …), five controller bases.
   Record each sample's set size both ways. The scan must never be **smaller** than the real set; if it is anywhere,
   the scan's rules change before W5. Re-run the plan-time census with the final scan and amend *Grounding*'s table.
2. **The loader can re-point imports.** The three-file probe again with a `resolve` hook registered after `tsx`'s:
   reload the mixin and the leaf as one generation; the leaf must compose the new mixin. Then the same through a
   literal `import()`, through a two-file cycle, and with a file outside the set importing a file inside it (it must
   keep the old one — the reason the set is closed over importers). Confirm `tsx`'s own `load` accepts the query on a
   dependency, not only on the root.
3. **Module ids survive.** A class reloaded in a set still passes a `FromModule` gate naming it.
4. **Memory.** 100 generations of a 40-file fixture set; `heapUsed` before and after a forced GC.
5. **The stateful and `instanceof` checks.** List what checks 3 and 4 of D17 disqualify; read the list for a file
   that is plainly stateless (the check is then too crude and loses reloads) and report the count.
6. `curl` an anonymous generic-package download from this project (upload a scratch file by hand first).
7. `docker build .` as the Dockerfile stands; record what fails.
8. On the box (read-only, the owner's word for anything else): the unit's time zone, the last stop's
   `shutdown captured … in <ms>`, the boot's span from the journal — the first measured basis for the estimate (R11:
   measured where the product runs).
9. `git log --first-parent -1 --format=%H -- packages/client packages/types` on master returns a merge commit.
**Ends:** `plan(live-ops): W0 — the probes' readings` (this file's *Grounding* amended). ⛔ If check 2 fails — `tsx`
will not let a later hook re-point a dependency — W5 is re-planned before any of it is built (*Risks*).

✅ **Done (2026-12-16).** Check 2 passed, so W5 stands as planned (*Grounding* § W0 — the probes' readings). Two
surprises it now carries: **check 3 failed** — a reloaded class's module id keeps `?hmr=N`, a live defect in today's
`reload` too, fixed in W5 by one line in `api/module.ts`; and **the checks buy less than the plan-time census said**
(33 % of `lib/`, 71 % of classes, not 43 % / 88 % — the `instanceof` check, which is accurate). Memory grows ≈1.8 MB
per 40-file generation and is never returned. The box: UTC, no December stop known to have saved, boots ≈490 s.

### W1 — the version and the ledger

`lib/update/BuildVersion.ts`, `UpdateEvent.ts`; `schema/update_events.yaml` + `pnpm gen:schema`; `MasterFollower`
(the build read only: `build()`, over the new `GitApi.head()`); `AppApi.version()`; the `boot` row and the crash reading in `AppBootstrap.run`;
`BroadcastFeed` reads `AppApi.version()` and `StreamBuild` gains `version`; the two settings rows (`reboot.quietHour`, `version.phase`); `/auth/status`
gains `build`. **Decisions:** D2, D3, D9 (the row half), D18. **Acceptance:** unit tests for the week arithmetic at
both year edges and the Pacific boundary; a wire world's second boot writes a `boot` row reading the first's stop.
**Commit:** `feat(live-ops): the running build has a version, and the box keeps a ledger`.

✅ **Done (2026-12-16).** As planned, plus three things the plan implied but did not list: **(1)** a second static,
`AppApi.recordVersion(v)` gated `SystemRootOf('boot','update')` — the follower's handoff into `AppApi.#version`
(`version()` re-reads the `version.phase` setting at each call, so a `config` takes at once); **(2)** the **`stop` row
is written now**, in `AppBootstrap.shutdown` (`saved`, `saveMs`, `planned: false`) — without it every harness stop
reads as a crash and the acceptance cannot pass; W3 adds `reason`/`by`/`planned: true`; **(3)** a stub
`docs/subsystems/live-ops.md`, because `lint:schema` requires the schema doc's subsystem to exist. `.N` counts the
`boot` rows whose `version` starts with the build's week and whose `at` precedes this process
(`performance.timeOrigin`), so one rule serves boot and every later advance. `UpdateEvent` has no statics (the
`lib-statics` ceiling holds at 333): rows are `new UpdateEvent().fill({...})`, reads the inherited `find`. Surprises:
a `@CallSecurity` static throws **synchronously**; `SystemRootOf` needs a root with nothing above it, so the boot
plants one with `runRoot(…, { acting: { system: 'boot' } })` rather than `runAsSystem`; `lint:object-verbs` flagged
`recordVersion(BuildVersion)` and `BuildVersion` joined its value-object list; `broadcast-ready`'s step 15 asserted a
null build without the env stamp — a checkout now always names one, and the step says so.

### W2 — the boot repairs (#281, #46, #255) ✅ done (2026-12-16)

> **Done.** `PersistenceManager.dropUndeclaredIndexes()` (keys and options — unique, sparse, TTL, partial filter by
> value, collation by what the plan states; a text index by its weights) called by `AppBootstrap.run` after
> `connect`; the drift rule in `ParcelRegistry.grant` (`regranted`); `skippedSold` now carries `heldBy`; the
> `sold-parent` step; the boot report block after *world open*, and its four lists on the `boot` row
> (`indexesDropped`, `titlesRegranted`, `rowsLeftOut`, `installErrors` — D9's "same facts" made fields);
> `ArchiveStore`: seconds-grained names, `wx` on the box, both grains read, `-hand` copies kept under their own 14.
> Decided: the plan's `atOf` is the existing `timeOf` (P12); **hand-made = the box tool's `copy` and `rekey`**
> (`ArchiveLogic.copy`'s only caller is the harness's staged night); a hand copy is marked by a `-hand` name suffix,
> the only record on disk; `testharness title-drift <extent> <holder>` leaves a group as an older install's `grant`
> would and a player/organization by a `transfer`. Surprise: the sold-parent check caught a real fixture bug —
> `PackLogic.newbie-wilds`' `generic-objects` stand-in did not depend on `platform`, so its parent rows had been
> silently left out all along (fixed). Drive 13/14/16 green (25.5 min, six boots 148–358 s); step 14's sale left out
> 46 ceramics rows, each named with its buyer. The archive drive re-run caught the harness's `refuseTonight` window
> (two minutes of seconds-grained names) refusing step 11's late copy a fast restart later — narrowed to twenty
> seconds. Its step 12 (`config court.juryTenure 0` words *"set to 0."*, not the row) fails apart from W2, and a
> second run's boot after the restore died on `ThermalMixin.setThermalClockStamp` (−24) — both handed back.

`PersistenceManager.dropUndeclaredIndexes()` and its call; the drift rule in `ParcelRegistry.grant`; `PackLogic`'s
left-out report and `sold-parent` error; the boot report block (D9); `ArchiveStore`: a seconds-grained name, `wx` on
the box, `atOf` reading both grains, hand-made copies pruned under their own count of 14
(`land(bytes, at, { byHand })`, from `ArchiveLogic.copy`'s callers). **Decisions:** D8, D9, D14. **Acceptance:**
drive 13, 14, 16; `PackLogic.requires.test.ts` re-read and extended; the archive wire test re-run.
**Commit:** `fix(boot): undeclared indexes dropped and named, title drift re-granted, copies never share a name`.

### W3 — the reboot ✅ done (2026-12-16)

`AppApi`/`AppLogic`: schedule, cancel, the countdown, `planStop`, the zero sequence; `SchedulerRegistry`: `restart`,
`cancelForRestart`, the last-minute warning; `Avatar.enter`'s line; `Server`: armed SIGTERM, `/healthz`'s `world`,
the page from zero; `Backend.requestStop()`; `MaintenanceListener`; the `stop` row and the estimate;
`BuildSource` + its row + `connection-established.build`; the `reboot` view and four controllers, `update`'s view and
controller (version, *live since*, the schedule); the reason rows. **Decisions:** D10, D12, D16, D19, rulings 8's lines (the
move, the three refusals, the 10-minute box countdown).
**Acceptance:** drive 1, 3, 4, 5, 6 (server half), 6b (SIGTERM with `SAXONBERG_PLANNED_STOP=1`); the maritime restart
test by name; `test:near`. **Commit:** `feat(live-ops): reboot — the countdown, the save that finishes, the page`.

✅ **Done (2026-12-16).** As planned, with these decisions the plan did not make:
**(1)** One door for both stops: an unarmed SIGTERM (and SIGINT) is `planStop({ inMs: 0, planned: false })` — zero at
once, the same sequence (world closed, connected acts told `restart`, the closing line, the save, a `planned: false`
row); armed, the request file's `inMs` (clamped ≥ 1 min where `Server` reads it) or ten minutes. Idempotent: at zero
every later signal is ignored; a running countdown that ends sooner stands; a sooner request moves it (*The reboot
moves to …*). **(2)** "Starts at its first mark" read as: the countdown announces at `T − 10 min`, or at once (with the
time left) when scheduled sooner; the first line carries the reason, later marks do not; the PM's own connections get
their command's answer instead of the broadcast; `reboot cancel` is told only to those who were told. **(3)** `at
<time>` is today in Pacific (no rollover — a past time is *That time has passed.*); `at quiet` is the next quiet hour.
**(4)** Every line is a row (`reasons/reboot/*`, `reasons/update/update-version`) except the scheduler's last-minute
warning, which must land before the act's own `onStart` lines and so is worded in code. `ScheduledReboot` carries the
time left in words (`left`) and, at zero, the estimate in words — the read is synchronous, rows are not.
**(5)** D16 refined: W1's `tookMs` is process start → open, so a planned `stop` row's `at` is now its ZERO, and the
estimate is the newest boot after a planned stop, `boot.at + tookMs − stop.at` (null → no *Back in about*).
**(6)** `Backend.requestStop(stop)` calls the handler `Server` registers (`onStopRequested`); `PlannedStop` is
`{ planned, reason, by, since }`. **(7)** `MaintenanceListener` is always on (`index.ts`); its `/healthz` is `503
{ world: 'booting' }`, so the wire harness, e2e and `update.sh` still wait for a real `200`. From zero `Server`
answers every GET with the page and `/healthz` `503 { world: 'stopping' }`. The page's estimate clause is computed in
the browser from `since` + `estimateMs`, so the static `maintenance.html` for Caddy reads the same; its version line
is the checkout's `HEAD` read at boot (omitted in the old process, which cannot know what comes back). `<var>` is
`$SAXONBERG_ROOT/var` (the unit already sets it), else the checkout's; `/var/` is gitignored. **(8)** The wire
harness: a state root per port (`.wire/root-<port>`), `restartWorld({ armed })`, `requestStop`, `signalWorld`,
`worldGone`. **(9)** ⚠ Ratchet: `lint:subcommand-words` 61 → 62 for `reboot cancel` beside the flat `cancel` — a
sheet word, a different act; recorded at the ceiling as the earlier sheet words were — **for the owner to confirm**.
**(10)** Two `@quiet` catches in `AppLogic` (the stop goes on whatever fails in telling people). **(11)** `update` and
`reboot` are afforded on `Avatar`'s `self` list (innate, guests included) — the plan named no host, and a view
afforded nowhere is an unknown verb (the drive found it). ⇒ **Moved at review (owner, 2026-12-18, ruling 14):** both now come from `AuthorMixin`'s list beside `git`/`config` — every player character composes it, so who can type them is unchanged. **(12)** The long act the drive uses is a `search` the PM
lengthens (`config concealment.searchSeconds 3600`) — a sustained conversation needs someone who will talk. **(13)** A bare
`reboot in` answers the binder's `shape-fall-through` with the VIEW's usage (*reboot <in|at|cancel> [args...]*), not
a per-subcommand one — the binder's behavior, unchanged. Measured (two runs, local, loaded box): zero → process gone 67–108 ms;
the save 2.3–3.8 s for 157 hosts; zero → world open 114–220 s. The drive stands in the scaffold (`HALL`), not the
bar (`lint:wire-content`).

⭐ **What W8's unit file must do** (W0: no December stop saved — pnpm's wrapper ended on SIGTERM and systemd then
killed the cgroup, or the 30 s timeout did): **`ExecStart` runs node itself as the main PID** — no `pnpm` wrapper and
no `tsx` CLI parent (each forwards and then exits, and node heard SIGTERM 2–3 times); e.g. `node --import tsx
src/preload.js` in `packages/server`, keeping tsx's loader registered before `preload.js`'s hook (W0 probe 2's order).
**`KillMode=mixed`** (SIGTERM to the main process only; the cgroup is SIGKILLed only when the stop times out).
**`Environment=SAXONBERG_PLANNED_STOP=1`**. **`TimeoutStopSec=1800`** — a ten-minute countdown, the save (≈ 300 s
measured, #197) and room. `Restart=always`, `TimeoutStartSec=900` (D11). Caddy's `handle_errors` serves
`/srv/saxonberg/var/maintenance.html`; `update.sh --in <d>` writes `var/stop-request.json` (`{ inMs, reason }`)
before `systemctl restart`.

### W4 — the client ✅ done (2026-12-16)

> **Done.** Words in `client/services/reboot.ts`, surfaces in `frame/BuildSpot.tsx` (`VersionSpot`, `RebootBanner`,
> `PullDownVersion`, `useRebootLine`); the store's `buildState` (not cleared on a drop); reboot mode in
> `websocket.ts` (3 s, no give-up, entered only on `rebooting`); the self-refresh leaves a `sessionStorage` note so
> the reloaded page prints *The world is back.*; the notice once per served build. Decided: **`BuildState.client`**
> (optional) is the client build field D15 implied but W3's type lacked — **nobody fills it yet**: reading
> `dist/build.json` and poking `BuildSource` after a bundle swap is W8's (D15); until then neither the refresh nor
> the notice can fire. **D20's server half done here** (`AuthRoutes`: `resetPolicy` only while `world.reset.mode` is
> `enforce` with a policy, else `kept: true`; armed-without-policy is `kept`, as the warden refuses to arm) — W8 need
> not. The reset notice stays (rendered only while a wipe is armed, per D20) rather than being deleted. The top-bar
> indicator reads *Rebooting…* too (the requirements' *never "Reconnecting…"*). Rodney's Saxonberg card reads
> *Saxonberg 2026.51 · alpha* in place of *build of Dec 19 · yesterday*. Surprise: a mock socket's `close()` fires no
> `onclose`, so a test's `disconnect()` leaked `intentionalDisconnect` into the next test.

`websocket.ts`: reboot mode (on the closing state, retry on a fixed short interval with no give-up; past twice the
estimate the banner reads *Saxonberg is taking longer than usual to come back.* and keeps retrying), the
self-refresh when the first `connection-established` after a reboot carries a different client build, the once-only
*newer Saxonberg* notice when `BuildSource` reports a client build other than the bundle's own (`VITE_BUILD_SHA`);
`StatusBar.tsx` right end (version, tooltip through the one tooltip, countdown); **the phone**: the version line in
the pull-down (`PhoneShell`'s pull-down, client-shell.md § The pull-down) and the countdown as a banner across the
top; `DroppedRow`/`CommandBar`/`ReconnectBanner` wording in reboot mode; `StartScreen`'s footer line and the kept
notice (D20's client half); `help`'s first line (the bare-help controller under `cmd/system/help/`); the overlay
card's wording. **Decisions:** D16, D20. **Acceptance:** drive 2 and the client half of 6; the e2e walk (below), at
desktop and phone widths. **Commit:** `feat(client): the version on every surface; a reboot says it is a reboot`.

### W5 — dependent reload ✅ done (2026-12-16)

> **Done.** `ImportGraph` (constructor-built, no statics; reproduces W0's census — Mould 5, Hob 3, Furniture 4,
> Maturing 14, Containable 932); `loader-hook.js` `resolve`; `HotReloadApi.reloadSet` (`SystemRootOf('update')`) and
> `isCurrent` (`Public`, reads only a registered path); `pack sync`'s tail skips a current file; `#normaliseUrl`
> drops `?…`. Decided: `dependentsOf` never returns the given files; check 4 exempts `extends …Error|Refusal`;
> `testharness reload-set` scans the source itself (`TestHarnessLogic.reloadSetOf`, refusing > 40 dependents or a
> reach into api/backend/services) and plants the `update` root from `TestHarnessApi` — W6's follower owns the
> production scan. Surprises: `StuffApi.clone`/`loadClassByPath` asked the registry by the class NAME only, and a
> row-backing class is a `default` export (Mould is) — so no reload of one ever reached a clone; both now fall back
> to `default` (the wire step found it). Cold boot A/B, one session, load 4–6 (not quiet): with `resolve` 184.2 ·
> 184.5 s, without 154.5 · 180.5 s — inside the run-to-run spread (B alone varies 17 %), no cost readable.


`lib/update/ImportGraph.ts` (the scan's rules as pure functions over source text; `dependentsOf`; the stateful and
`instanceof` checks); `loader-hook.js`'s `resolve`; `HotReloadApi.reloadSet` and `isCurrent`; `PackLogic`'s code tail
asking `isCurrent`. No follower yet: the wave is the engine capability, proved on fixtures and on one real mixin.
**Decisions:** D17. **Acceptance:**
- a `tsx`-spawned fixture test (Vitest cannot run the hook): mixin + leaf, a three-deep chain, a cycle, a literal
  `import()`, a file outside the set keeping the old copy, a throw in the last file committing nothing;
- unit tests of `ImportGraph` on a fixture tree (type-only imports, `export … from`, the Api → own-logic edge, both
  checks);
- a wire step: in a running world, edit a real mixin with a small set (W0 names one), `reloadSet` through the
  `testharness` verb (`testharness reload-set <path>` — a tool this build owes; test worlds only), clone a composer
  and read the new behavior, and read that an object standing before the reload kept the old;
- the cold-boot time with the `resolve` hook against the same boot without it, **measured A/B in one session on a
  quiet box** (W0's 57 s was taken with a logging hook under load ~21 and is not a baseline; no more than the ±6 %
  noise floor apart);
- **W0 check 3's fix**: `ModuleApi.#normaliseUrl` drops a `?…` query before the extension strip, so a class reloaded
  singly or in a set stamps as its plain module id; a test reloads a fixture class and passes a `FromModule` gate
  naming it (the fixture test above, under the real loader hook);
- `MixinApi.assertComposable` firing on a re-evaluated leaf whose new mixin forbids the composition.
**Commit:** `feat(hot-reload): a change reloads with every file that imports it`.

### W6 — following master ✅ done (2026-12-16)

> **Done.** `DeployNeed` (constructor-built, `new DeployNeed(files, graph, { repoRoot, raises, heldMb })` — a public
> `static of` would raise `lint:lib-statics`; `DEPENDENT_LIMIT` 40, `MEMORY_LIMIT_MB` 256, cause `memory`);
> `GitApi.upstream(ref, { since })` · `advanceTo` · `rewindTo`, each `SystemRootOf('update')`; `MasterFollower` boots
> after the boot row, one look per interval under its own `update` root, classifies each merge over an `ImportGraph`
> of the MERGE's tree (`HEAD`'s scan with the merge's changed source overlaid from git — so a raise, a new `let` or
> a new `instanceof` in the merge itself counts), applies D5/D7, writes `apply` rows once per merge and outcome
> (`cause` is `table:<kind>` for the table's kinds); `AppApi.updateStatus().follow` for the seat only (AppLogic asks
> the follower through a lazy `backend/` import); 15 rows under `reasons/update/`; `lint:deploy-needs`; the skill
> lines; `packages/wire/src/harness/follow.ts`; the testharness's `reload-set` now reads the follower's scan.
> Decided: **(1)** the PM's per-merge line is the states block's *Live: !893 lamps — 14 files reloaded; new things
> get it, standing ones at the next reboot.* with **"new things"** for the title echo (*new feat(x): … get it* reads
> as nonsense); a live merge drops the clause, a merge with nothing to reload is *Live: !870 the notes.*; the first
> transcript's summary lines (*Live since the last reboot: …*, *New things only (…): …*, *Waiting for a reboot: …*)
> are not printed — the states block says the same per merge. **(2)** "the change's kind" is ordered pack ·
> manifest · schema · dependency · core when one merge has several; `packages/types/**` and anything the table does
> not name word as *changes the server's core* (fail closed — see the gap below). **(3)** an unarmed box: the PM reads
> *The box can't follow master: it is not set to follow one.* **(4)** a commit no MR carried names itself by short sha
> and subject. **(5)** a content merge calls `PackApi.sync` per pack now (D7 step 2); W7 adds `held`/`kept`. A
> client merge advances with nothing to fetch until W8. **(6)** a raise file that does not read raises to restart
> (*… does not say what it needs*). Drive 7, 8, 10, 11, 12 green (one run, 729 s, of which two boots ~4.5 min;
> !9701 reached HEAD 3.6 s after it landed). ⚠ Gap (P16): no clause for a file the table does not name
> (`Dockerfile`, `tsconfig.base.json`, a pack's `vitest.config.ts`, `packages/mcp/**`) — it borrows the core clause.


`lib/update/DeployNeed.ts`; `GitApi.upstream`/`advanceTo`/`rewindTo` (+ `GitLogic`); `MasterFollower`: the tick, the
source scan that feeds `ImportGraph`, D5's loop, D7's apply and rollback, `apply` rows; `AppApi.updateStatus()` and `update`'s PM lists;
`deploy/needs/` + `lint:deploy-needs` + `/build` and `/finalize` skill lines replacing the free-text deploy note;
the follow harness (`packages/wire/src/harness/follow.ts`, see *Test & gate strategy*). **Decisions:** D1, D4–D7,
D17 (the classifier's use of it). The six `update` state lines of the requirements, and G11's rows left to word.
**Acceptance:** drive 7, 8, 10, 11, 12; a table-driven unit test of `DeployNeed.of` with one row per
line of D4 and of the requirements' table. **Commit:** `feat(live-ops): the box follows master`.

### W7 — packs ✅ done (2026-12-16)

> **Done.** The planner asks who keeps a dropped domain row (`isKeptLive` per live instance +
> `PersistableApi.recordsCiting`, gated `FromModule(PackLogic)`, a paged pass that skips a loaded host's record);
> any kept → `deleted-vs-kept` with `kept`; unkept live instances go at the tail; the conflict clears itself on the
> sync that finds nobody keeping it; `resolve --take-pack` passes `force`. The follower reads each pack's record
> before/after its sync: new edited-live conflicts → `held` (`<pack>:<path>, …` on the apply row — `held` stays a
> string), new `deleted-vs-kept` → `kept` (count); `status()` is async and re-reads the records, so a resolved row
> drops out of `update`. Rows `update-content`, `update-keeping`; `pack status` prints *…: N in somebody's keeping*.
> Decided: **(1)** the *Content:* line prints only while rows are held (a clean content merge stays *Live: !870 the
> notes.*, W6's line); **(2)** a kept delete does NOT hold the merges behind it (the merge applied; only its delete
> waits) — *Waiting: !891 deletes the old tumbler row* names the row by its leaf, *N rows* for several;
> **(3)** ⭐ the W6 risks grep, settled by the check: `ImportGraph.stateOf` no longer exempts `platform/idea/api/` —
> a logic file is read like any other, except a module `let` read only through a memo guard (`if (x) return x`,
> `x ??=`), which re-finds. 32 of 87 logic files now read as `state` (ContainmentLogic's hook, CommandLogic's
> `commands`, PackLogic's kind packs, StandingLogic/ConsumerLogic queues, PersistableLogic's write queues …; many
> are memo Maps — errs toward a reboot, as the scan does). **(4)** ⚠ Ratchet: `lint:reason-rows` 961 → 962 for
> the conflict reason literal `deleted-vs-kept` (counted like its two siblings; not a refusal) — **for the owner to
> confirm**. Surprise: the CMS's content write asks the title of the row's ONE live instance
> (`findByTemplatePath`) — a row with no instance cannot be edited live (drive hands one first; a gap, not fixed).
> Drive 9 + 9c green (one run 561 s, world up ~250 s; !9711 reached HEAD 1.6 s after it landed); the unit tests over a
> kept room, a carried good, a locker in a plain room and an unloaded player's record are `PackLogic.kept.test.ts`.

`PackLogic`: `deleted-vs-kept` in the planner (live split + `PersistableApi.recordsCiting`), the unkept destruct,
`resolve`'s `force`; the follower's per-pack sync and its `held`/`kept` counts on the `apply` row; `update`'s
*Content* and *Waiting … in people's keeping* lines; `pack status` shows the new reason. **Decisions:** D13.
**Acceptance:** drive 9, 9c; unit tests over a kept room, a carried good, a locker in a plain room, an unloaded
player's record. **Commit:** `feat(packs): a sync never destroys what somebody keeps`.

### Rulings 11–12 ✅ done (2026-12-16)

> **Done.** `DeployNeed`: what the box never runs (`packages/mcp/**`, `Dockerfile`, `.dockerignore`, any
> `vitest*.config.*`, a pack's `wire/**`, `typedoc.json`, `.env.example`, lint/format/spelling config, `.githooks/**`,
> `LICENSE`) is nothing to apply; any `tsconfig*.json` outside client/types is restart, table kind `build`, ordered
> after `dependency` and before `core` — row `update-needs-build`. `update` prints the three summary rows
> (`update-live-since` · `update-new-things` · `update-waiting`) first, each only when non-empty, PM only (the
> transcript shows them under *The PM, with work waiting*; they ride `follow`, which is the seat's). Decided: the
> *Waiting for a reboot* list names the merge that needs one, without the transcript's *— needs …* tail (the per-merge
> *Needs a reboot* line says why; the merges held behind it keep *Waiting behind*). Ratchets flat.

### W8 — the box and CI ✅ done (2026-12-16)

> **Done.** `deploy/dev/prepare.sh` (ff to `$SAXONBERG_FOLLOW`, install, types, the bundle by D15's key — a failed ff
> or fetch boots what is there and says so; install/types failing fails the start), `update.sh` (`--in`/`--reason` →
> `var/stop-request.json`, `systemctl restart`, `/healthz` until `world: open` for 600 s, else the journal's tail; the
> box commands are env-overridable for the drive), `run-server.sh` (`exec node --import tsx src/preload.js`), the
> unit (W3's note in full, `SAXONBERG_FOLLOW=origin/master`, the kill switch in its header), Caddy `handle_errors`
> (502/503/504 → `var/maintenance.html`; checked in a caddy:2 container against a dead upstream: 502 + the page).
> **Decisions:** **(1)** the client build id rides the value the follower already records — `BuildVersion.client`,
> read from `CLIENT_DIST/build.json` at every build read; `BuildSource` sends it (no new Api static, no B1 item).
> **(2)** a client merge whose bundle cannot be fetched stops the look before `advanceTo` with a log line and **no
> row and no `update` line** (none on the surface; it usually clears in one look). **(3)** the swap carries the old
> bundle's hashed `assets/` over (never overwriting) — the client is code-split, and an open page would 404 its next
> chunk. **(4)** `/auth/status` gains `tag` (`2026.51.N`; `AuthStatusResponse.tag`) — D21 reads it and nothing served
> it. **(5)** `tag-release` is `deploy/tag-release.sh` (`node:22`, `RELEASE_TOKEN`; idempotent when the tag already
> names that sha). **(6)** Dockerfile: a manifests stage copies every workspace `package.json` (79 projects install),
> the stamp `ARG`s → env + `dist/build.json`, `CMD node --import tsx src/preload.js`, `SAXONBERG_ROOT=/app`,
> healthcheck start-period 600 s. **(7)** CI: `.not-schedule` keeps `pages`/`docs-mirror`/`write-env` off the Friday
> schedule; `build-client` requires `CI_PIPELINE_SOURCE == push` (a schedule evaluates `changes` true).
> ⚠ **Found and fixed (a W3 defect):** every stop through the countdown's zero ran `Server.stop` inside `AppLogic`'s
> frames, so `WorldClockApi.shutdown` (`SystemRoot`) was REFUSED at every stop (the image's log, and a wire log) — the
> clock came back from its last periodic save. `Backend.requestStop` now runs the handler under a root of its own.
> ⚠ **Product gaps (P16):** **(a)** drive 17 says the notes show *on the front page*, but the front door speaks as
> the Office of the PM alone (front-page-sources D14) and `--as /compact/press` is kept off it — the drive asserts
> the press room (`press`) and that it is absent from `/api/press/releases`, pending a ruling. **(b)** D21/D18's
> "the week's crash boots from the box's public read": no public read of `update_events` exists — `release-notes`
> takes the week's reboots from `/auth/status`'s tag and names no crashes.
> **CI validated:** the CI Lint API on the branch's file — valid, no warnings; its master-push simulation:
> `build-client(build) pages(manual) docs-mirror write-env(manual)`. A tag or schedule cannot be simulated by the API
> (no tag exists; the lint's dry run is a push), so the rules were evaluated locally for each context: **default-branch
> push, client change** — `pages(manual) docs-mirror build-client write-env(manual)`; **server-only** — `pages(manual)
> docs-mirror write-env(manual)`; **tag `2026.51.0`** — `build-image`; **schedule** — `tag-release`; **MR** —
> `gate(manual) lint test test-gym wire build e2e`. No deploy job in any. `glab ci lint` 1.36 fails on a rate-limiter
> bug; the API through `glab api` works. **Docker:** `docker build .` green (118 s cold, 61 s warm); the image against
> a throwaway `mongo:7` reaches *world open* + listening (≈100 s fresh, 57 s second boot), serves its client,
> `/auth/status` names `2026.51 · alpha` and tag `2026.51.2`; `docker stop` saves (1.6 s); `DRY_RUN=1` tag-release
> against it: *would tag 2026.51.2 at 5ed884a*; against the live box (old code): fails closed. **Drive:** 9b green
> (!9720 reached HEAD 2.0 s after its bundle was published, having waited four looks for it), 15 green (`update.sh`
> gave up at 64.8 s, exit 1, the boot's tail with the poisoned URI's error), 17 green (as amended above).
> Surprise: two drive attempts died at boot to an outside SIGTERM/SIGKILL (not OOM; something on the box reaps
> Saxonberg processes under load); and a sibling switched the worktree back to its branch mid-follow-drive (the
> follower would have moved the BRANCH) — the drive was killed and re-run.


`deploy/dev/prepare.sh`, `update.sh`, `saxonberg.service`, `Caddyfile`; the follower's bundle fetch and swap (D15);
`.gitlab-ci.yml`: `build-client` (default branch, `changes:` `packages/client/**/*`, `packages/types/**/*`; build with
`VITE_BUILD_SHA`, upload the package), `write-env` (manual; `materialize-env.sh` + `scp`, effective at the next
reboot), `tag-release` (schedule), `build-image` narrowed to version tags with the stamp as build args; `deploy-dev`,
`deploy-dev-ship`, `deploy-prod` deleted; `workflow:rules` admits schedules; `Dockerfile` (the stamp `ARG`s; whatever
W0 found); `deploy/prod/docker-compose.yml` as the self-hoster's example (`stop_grace_period`, the version tag);
`AuthRoutes` (D20); `tools/release-notes`; deployment.md's runbook for the first deploy. **Decisions:** D11, D15,
D20 (the server half), D21. **Acceptance:** drive 9b (staged), 15, 17; `docker build` green locally; the CI config validated
(below). **Commit:** `ci(live-ops): the client builds itself, the box updates itself, CI stops deploying`.

### W9 — the drive, the walk, the first notes ⚠ done with one blocker open (2026-12-17) — see *Drive record*

Run the blocking drive end to end; `e2e/tests/live-ops-walk.spec.ts` (the status bar's version and tooltip, a
countdown on screen, the reboot banner through a real restart, the self-refresh, the front page footer and kept notice, the phone's pull-down and banner, the news card showing a changelog); B2 — each checkpoint failed once on purpose; the first weekly notes
drafted with `tools/release-notes` as the MR's content. **Commit:** `plan(live-ops): the drive record`.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `update` | `system/update.yaml` | innate (a platform view, as `config`) | `AppApi.updateStatus()` | view preloaded with every platform view | none |
| `reboot` (read) | `system/reboot.yaml`, bare shape | innate | `AppApi.scheduledReboot()` | same | none |
| `reboot in/at/cancel` | subcommands of the same view | innate; the seat is the write's | `AppApi.scheduleReboot` / `cancelReboot` | same | `duration` required (a missing required arg must refuse with the usage line — instrumentation.md's silent-fail note: test the bare `reboot in`); `time` required |
| the version on screen | — | `BuildSource` subscribed at connect; `/auth/status` for the front page | `AppApi.version()` | the source's row in the platform pack; stood up on first subscribe | — |
| following | none (on its own) | `SAXONBERG_FOLLOW` in the unit file | `GitApi.upstream()` | `MasterFollower.boot()` in `AppBootstrap.run` | — |
| the raise | none | a file in the MR | `deploy/needs/*.yaml` in the merge's diff | read from git by the follower | `lint:deploy-needs` |
| the planned stop from the box | none | `SAXONBERG_PLANNED_STOP=1` | `var/stop-request.json` | `Server`'s handler | — |

Each row's silent failure and its check: an unarmed box follows nothing (`update` as PM says so in its first line when
no ref is followed — the transcript's *No reboot is scheduled.* stands, and the lists are simply absent; W6 asserts
the armed path in the drive); a source with no row refuses the subscribe (W3's wire step reads the status bar's
figure).

---

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| never disconnected except by a warned reboot or a recorded crash | W3, W6; `boot` rows' `crash` (W1) |
| nothing on the box stops the server without the countdown; the closing line before the drop | W3 (D10), W8 (the unit) |
| after every reboot each player is where they stood with what they carried | W3 (capture order unchanged), drive 6 |
| the estimate within a factor of two | W3 (D16: the last measured span) |
| the version readable without signing in | W1, W4 |
| `update` names every merge since the last reboot as live or waiting | W6 (`apply` rows + `HEAD..upstream`), W7 |
| the live indexes are exactly a fresh world's; each drop in the boot report | W2 |
| no install leaves a row out without naming it; a world that does not come up fails its deploy | W2, W8 (D11) |
| two archive copies never share a name | W2 |
| no deploy destroys what a person keeps or overwrites a live-edited row; both listed | W7 (D13; the existing `both-changed`), W6 (dirty files) |
| a non-client merge spends no CI minutes on the client; one that does reaches players unasked; a Friday image | W8 |
| a release in the press room every Friday, each line citing its merge | W8 (`tools/release-notes`), W9 (the first) |

Unmapped: none. *"`update` names every merge … as live or waiting"* reads with rulings 6 and 7: a merge over the
bound is *Needs a reboot*, one behind it *Waiting behind*.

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
| 6, 6b | short · staged | `restartWorld`; 6b boots the world with `SAXONBERG_PLANNED_STOP=1` and sends SIGTERM (the request file names a 1-minute countdown; a second run with no file reads the 10-minute first mark and cancels) |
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
row's wording (7, 9), a `deploy/needs` raise (8), a comment in `api/app.ts` (10a), a test-fixtures class with a small set (10b — *Live: … N files reloaded*), a
comment in a widely imported mixin (10c — *Needs a reboot: … reaches N files*, and the next staged merge *Waiting
behind* it), a
controller with a syntax error (11), a file the drive dirtied first (12), a test-fixtures row changed, edited live
and deleted (9c). ⚠ A crashed drive leaves the worktree detached on a drive commit: `git switch <branch>` recovers;
the harness prints that line on any failure. The follow interval is an env override for the drive (seconds, not 5
minutes).

**The soak drive** (the lane, after merge): 1 — a week of `apply` rows against `git log --first-parent` (none
missing, none twice); 2 — each `stop` row's `saveMs` under the unit's bound (#197's trend); 3 — Friday: the notes,
the tag, the image, `docker compose up` from `deploy/prod/`. Staged twins: 1 → drive 7–12; 2 → drive 6's report;
3 → `docker build` in W8 and drive 17.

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

- **Dependent reload rests on three things W0 can overturn.** (1) *`tsx` lets a later `resolve` hook re-point a
  dependency* — if not, the fallback is to rewrite the set's import specifiers in our own `load` hook (the transform
  already rewrites source), which is +1 day; if neither works the row falls back to *restart* and requirements
  reopen. (2) *The static scan is never smaller than the real graph* — if dynamic, computed imports hide importers,
  the graph comes from the hook's own log instead (+½ day) or those files read as `reach`. (3) *The census holds*
  — if the real sets are much larger than the scan's (it over-counts, so this is unlikely) or checks 3–4 disqualify
  most of `lib/`, the capability ships but buys less than the 43 % / 88 % the plan-time table shows; say the new
  numbers to the owner, do not move the bound up to recover them.
- **A reload's memory is never returned** (W0 check 4: ≈1.8 MB per 40-file generation, linear; Node keeps every
  evaluated module). A typical qualifying set costs ≈0.4 MB, so a week of merges is tens of MB on a box that already
  swaps — tolerable while the PM reboots weekly. Nothing on the surface says *"needs a reboot"* for accumulated
  reloads; if the soak shows growth that matters, that is a requirements question (a sixth reason), not a build
  decision.
- **New code meeting old standing objects.** After a dependent reload a standing object has the old class. New code
  that calls a method the old class lacks, or reads a field the old one never set, throws at use — on a registry or a
  catalogue singleton that is every use until the reboot. The requirement accepts *standing ones at the next
  restart*; the mitigation is the `update` line and the PM's reboot. W6 does **not** try to detect it.
- **A second copy of module state** is what checks 3 and 4 exist to prevent; they are heuristics. A miss shows as a
  split registry (two things each believing it is the only one). W5's wire step and the soak's first week are the
  detectors; the kill switch below stops all following.
- **The first deploy is by hand.** This build's merge deletes the job that would deploy it. The runbook (W8,
  deployment.md): on the box, stop the service; fast-forward; install the new unit file and Caddyfile; the whole-
  database reset every merged build since 12-11 is owed (the owner's standing pre-alpha ruling, and the owner's word
  for the deploy itself); start; `config world.reset.mode off`; `archive keygen` as after any drop. From then on a
  deploy is `reboot`.
- **A follower bug can take the live world's code somewhere wrong while nobody is watching.** Bounds: it only ever
  fast-forwards or `reset --keep`s; it stops at the first failure; every act is a row. Kill switch: remove
  `SAXONBERG_FOLLOW` from the unit and reboot — in the runbook.
- **A logic file with module-scope state** (`ParcelLogic`'s cached registry ref is one) re-evaluates with that state
  fresh. Every such file re-finds its state on use by design; W6 greps `platform/idea/api/*.ts` for module-level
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

- **Reload past the bound** (re-making standing objects on a new class; sets that reach an Api) → releases-slate,
  new open item, with W0's census. **The set reload for authors** (`reload` with its dependents) → the same item.
- **The Bugs subject and the version stamp on its posts** → the forums and chat build (#8); `AppApi.version().stamp()`
  is the attach point.
- **Resuming an act across a reboot** → releases-slate (the requirements' non-goal); `restart` is the attach point.
- **The follower type-checking before it applies** → releases-slate; `typecheck-child.mjs` is the attach point.
- **The instance's time zone as a setting** → releases-slate; one constant today (D3).
- **Migrations for member state** → data-and-backups-slate (*carry-over*); `deleted-vs-kept` is where one would clear.
- **Folding the per-institution event ledgers; `AppApi` under the handle audit; `requiresOffice`** →
  api-normalization-slate Part 8 (C6).
- **The Record Act provision** (ruling 2; no law text ships here) → the law's own session.
- **The box on an `authoring` branch** → deployment.md § In-runtime VCS, unchanged; `SAXONBERG_FOLLOW` is the one
  value that migration flips.

## Critical files

Read first, in this order:

1. `docs/requirements/live-ops-requirements.md`; `docs/review-questions.md` (B1–B4).
2. `packages/server/src/services/Server.ts` · `src/index.ts` · `src/backend/AppBootstrap.ts`.
3. `packages/server/src/mud/api/app.ts` · `platform/idea/api/AppLogic.ts` · `cmd/system/config/*` and
   `content/platform/cmd/system/config*.yaml` (the shape `reboot` follows).
4. `packages/server/src/mud/api/hot-reload.ts` · `packages/server/src/services/loader/loader-hook.js` ·
   `src/preload.js` · `docs/subsystems/hot-reload.md` (§ Composition validation is wrong about a leaf reload — see
   *Grounding*).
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

## Time to merge (updated 2026-12-17, after W9)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| G11 (one clause's wording) | — | ruled (requirements ruling 9) | — |
| W0 probes | — | 3 h | no basis; nine checks, four of them the reload's |
| W1 version + ledger | W0 | 3 h | no basis for this build |
| W2 boot repairs | W1 | 4 h | no basis |
| W3 the reboot | W1 | 7 h | no basis; each restart step costs ~9 min (cold boot 245–251 s measured + a loaded save ~300 s, #197) |
| W4 client | W3 | 5 h | no basis (the stamp left, the phone came in) |
| W5 dependent reload | W0 | 10 h | no basis; the probe took minutes, the fixture harness under `tsx` is new |
| W6 following | W1, W3, W5 | 8 h | no basis; the follow harness is new |
| W7 packs | W6 | 4 h | no basis |
| W8 box + CI | W6 | 5 h | no basis |
| W9 drive + walk + notes | all | 4 h → **≈ 15 h spent** (2026-12-17 → 18) | five full drives (1 h 57 m – 2 h 37 m each at load 15–37; a boot 6–25 min), three B2 runs (2 h 49 m), three walk attempts, the archive drive |
| ✅ sessions survive a reboot (ruling 15, built 2026-12-18) | — | ≈ 1 h | `connect-mongo` over the app's own Mongo client into a declared `sessions` collection (TTL on `expires` is the schema's, the store's own index off; `reset: wipe`); at zero the WS upgrade is closed and an `/auth/` sign-in of any method gets the maintenance page (audit 8); drive 6's B reconnects on its old cookie (`Session.open(…, { cookie })`); **the client half is done** (2026-12-18: reboot mode leaves for the signed-out front door when a world that answers says the page is not signed in); then drive 6 and the walk again |
| ✅ /finalize audit fixes (2026-12-18) | — | ≈ 2 h | box stops only come sooner and a reboot is at most a week (ruling 15's two lines, reason rows); `ScheduleApi.schedule` chains a delay past 2³¹−1 ms; the follower holds a merge on a dirty DEPENDENT, waits on a missing bundle (`FollowStatus.client` — closed at /finalize: after `DeployNeed.BUNDLE_PATIENCE_MIN`, 30 min of looks, `update` prints the approved *Client: the build for !889 failed …* line), stops at zero after the merge in flight, survives a failed rewind by stopping; bundles are listed before unpacking; `stateOf` fails closed wider (74 → 105 files read as state); `recordsCiting` pages by `_id`; the maintenance state is spent at open; `tag-release` refuses a sha not on master; `planStop` is `NetworkBoundary`; plan citations stripped from code comments. Deferred: the ledger's writers gate (#366) |
| re-drive after the master merge (W1, W2 13, W3 1 + 6 + 6b, W7 9 + 9c) | batched with the session re-drive | ≈ 1 h 30 m | W3's 6b alone took 52 m at load 37 (run 5); the rest are one boot each |
| `lint:family` · `test:near` per wave · the suite once | — | 10 min · 5 min · 45 min | other builds' recent runs |

**Master merges** (build skill § Merging master):

```
master 9fec6d9886..0c4596dc0c (merge b172437c64, 2026-12-18): brings !887 money sweep (CashMixin; PersistableApi.retire /
  captureValueMove / snapshotCensus; Avatar.restore and ConnectionApi.clearInboundSequencing gone; BankingApi.bootAudit at
  every boot, after the manifest and before the open), !889 species (lib/species, longaevus/robustus/parvus, bare emotes
  need `;`, introductions on AcquaintanceMixin), !890 standing (StandingApi.flushPlay at every stop before the capture;
  the week's close armed on the wall clock; PackLogic projects the law after every install/sync; account_links for the
  three profile collections; `config` refuses law-set dials; `game.name`; saxonberg-lounge → panterasbox-lounge) —
  1,259 files, +54,270/−14,003 outside docs
  · drive/walk: TOUCHED on the restart path — every boot runs the boot audit and every stop the play flush, and the
    capture/restore code changed under them: W1 (the stop/boot rows), W2 13, W3 6 + 6b (the save that finishes,
    everyone back with what they carried), W7 9 + 9c (the sync now projects the law; `recordsCiting` reads snapshots
    whose writers changed). Untouched: 1, 3–5 (verbs and lines only), W5, W6 8/10/11/12, 9b, 15 (never boots), 16, 17;
    the drive uses no bare emote, no law-set `config` (`concealment.searchSeconds` is a tier-B setting) and not the
    Help path. → re-drive those steps ONCE, batched with the session re-drive already owed for 6 and the walk — not now
    · suite: re-runs (fingerprinted) at the next suite moment, not now · cost: ≈ 1 h 30 m with the batch
```

→ **≈ 54 h of build time, about five build days to an MR**, then review (was 42 h; the dependent reload adds 10 h and
2 h of probes, the Bugs stamp leaving and the phone arriving cancel). Risks: W0 check 2 failing (+1 day for the
`load`-hook fallback); the Dockerfile (unknown until W0, +2–4 h); a follower or reload defect found by the drive
(+2 h a round, each round a restart).

## Drive record

Blocking drive: `packages/wire/tests/live-ops.dirty.wire.test.ts`; walk: `e2e/tests/live-ops-walk.spec.ts`; soak
drive: *live ops — a week following master* (steps 1–3 above). W9, 2026-12-17, on a box shared with four other lanes
(load 1–37, mostly 15–25).

**Ruling 13 in code** (`8fc450f79b`). `tools/release-notes` reads the deploy ledger itself — `update_events` through the
server's own env (`MONGODB_URI`/`MONGODB_DATABASE` from the environment, else `<root>/.env` on the box, else
`packages/server/.env`): the week's `boot` rows (the reboot count, each `crash: true` boot named — *A crash: back <when>,
running <version>; last heard from <when>.*) and its `apply` rows (each merge line says how it reached the world:
*live* · *live, for new things* · *at a reboot* · *failed to load; it went in at a reboot*). The `/auth/status`
fetch and `--box`/`--no-box` are gone (`--no-ledger` skips the read). The printed post is `--as /compact/executive`.
**Decided:** the draft goes to stdout or `--out`, never into the tree — on the box a file in the checkout is a live
edit the follower would hold — so the raise deletion is now opt-in `--remove-needs` (run in the worktree that commits
`docs/releases/<week>.md`). Drive 17 posts as the Office's communications director and asserts the press room AND
`/api/press/releases` (W8's absent-assertion removed), and that the draft's reboot count and crash lines equal the
ledger's. deployment.md § The weekly notes rewritten. W8's product gaps (a) and (b) are closed by the ruling.

**`test:near`** — green, 616 files / 6,852 tests, 5 m 49 s. No failure to name.

**The drive — runs and what they found** (each `reset:db` first, `WIRE_PORT=2016`):

| run | wall | result | found |
|---|---|---|---|
| 1 | 2 h 12 m | 20/21 — step 6 red | the world clock 4,143 game s ahead after the reboot |
| 2 | 1 h 57 m | 20/21 — step 6 red | the clock now held; step 6's own bound wrong (328 game s moved, 157 allowed) |
| 3 | 2 h 37 m | 18/21 — 9b skipped, 17 and 15 red | environmental: the world booting for 9b got an outside SIGTERM (exit 143, as W8 saw), then 17 met a 503 and 15's restart out-ran its 20 min |
| 4 | 2 h 25 m | 14/21 — 6b and 15 timed out, W6 skipped | environmental: three boots in 6b at load ~22 out-ran its 40 min (boots measured 15–25 min); W6's beforeAll met the world down |
| **5** | **2 h 0 m 42 s** | **21/21 — every step 1–17 with 6b, 9b, 9c green in one world** | 6b's three boots took 52 m at load up to 37 (inside its widened 60 min); the reboot 355 s, its save 11.5 s for 157 hosts, zero → gone 5.6 s; `update.sh` gave up at 60.2 s |

Runs 3 and 4 lost steps only to the box (a boot out-running a test bound at load 20+, and the outside SIGTERM W8 also
saw); none was an assertion about the product. The bounds for 6b (40 → 60 min) and 15 (20 → 40 min) were widened
(`bb57645a15`), and **run 5 is the one-world green run** (`reset:db` at 23:48, load 2–37).

**Defects found and fixed:**
1. **The clock ran through the boot** (run 1, `9a4f800dcf`): the world clock restores at the start of the boot
   manifest and ran through a 993 s boot — `analyze time` read 4,143 game s past where it stopped. It hid until W8
   made the stop save the clock (before that the clock came back from its last periodic save, *behind*, and the two
   errors cancelled). A boot into a closed world now holds the clock at its restored instant (`WorldClockRegistry.boot`,
   *held until the world opens* in the log); `AppBootstrap` resumes it beside `openWorld`. Unit test added; the A/B
   boots below show the restored value moving only by the seconds each world was open.
2. **The self-refresh could loop forever** (found writing the walk, `12fff72ab8`): the page a reboot refreshed read
   its own back-note as a reboot and, if it still was not the served build (a cached page, a dev server), reloaded
   again, forever. Only reboot mode refreshes now; the note only says the world is back. Client test added.
3. **Drive 6's clock bound** (run 2, `5c54934d93`): it allowed only the time after the open plus 30 s, but `before`
   is read in the countdown's last minute and the clock rightly runs to the zero.

⛔ **Open — blocks AC 1 and drive 6's "both clients reconnect on their own" (found by the walk):** **a reboot signs
every player out.** `express-session` runs on its default `MemoryStore` (`services/Server.ts`), so the new process
knows no session: every reconnect is refused (*WebSocket upgrade rejected - no userId in session*, 258 times in ten
minutes from two pages), and because reboot mode retries every 3 s and never gives up, the page sits on *Rebooting…* /
*taking longer than usual* forever instead of offering the sign-in. The wire drive cannot see it — its sessions log in
again with `Session.open` after the restart. A store that survives a restart is a new collection (`sessions`) or a new
dependency (`connect-mongo`), neither in *New substrate* — **a re-plan item (B1), not built here.** The client's
endless retry on an auth refusal is the second half of the same fix.

**After the master merge (2026-12-18).** ⭐ **`game.name` names the game, so the version does too** (decided): !890
added `game.name` as *"the game's own name — Saxonberg is the PLATFORM, and a deployment runs a game that needs a name
of its own"*, and the requirements' *Saxonberg 2026.51 · alpha* was written before the two had separate words. A
deployment's version is its game's (the phase beside it, `version.phase`, is the game's phase), so `BuildVersion.label()`
reads `game.name` and says *Saxonberg* only when the game is unnamed — *Pantera's Box 2026.51 · alpha* on our box.
`StreamBuild` carries `name` (one `toStreamBuild()` replaces three hand-built copies), the client's version line
reads it, and the maintenance page's state file carries it beside the phase. The drive's step 1 and the walk now expect
*Pantera's Box* (the lounge pack ships `game.name`; the test world installs it) — step 1 joins the batched re-drive.
**Not changed, for the owner**: the three
lines that name the WORLD rather than the build — *"Saxonberg is rebooting"*, *"Saxonberg is taking longer than usual to
come back."*, *"A newer Saxonberg is ready — refresh when convenient."* — are the requirements' words verbatim; the
same reasoning says they want the game's name too (one change, the client's two constants and the page).
⚠ **Reverted to the approved surface (2026-12-18, lead):** the version line says *Saxonberg 2026.51 · alpha* always (the
platform names the build) — `StreamBuild` has no `name`, the drive and walk expect *Saxonberg*; `toStreamBuild()` stays.
Whether the version should name the game is **parked for the owner**.
**The session blocker's client half** (no store): a browser cannot read why an upgrade was refused (the 401 is a bare
close), so in reboot mode every FAILED attempt after the zero asks `/auth/status`; a world that answers
`isAuthenticated: false` ends reboot mode — no banner, auth cleared, the signed-out front door, no further retries. No
answer (down, the maintenance page's 503, not JSON) keeps retrying, and so does a world that still knows the session.
Client tests in `websocket.reboot.test.ts`. The store itself stays the owner's fork. `prepare.sh` gained step 5,
`gen:authorship` (master moved it into the retired `update.sh`), non-fatal; the runbook runs it once by hand first.

**B2 — every checkpoint failed once on purpose** (throwaway edits in product code, reverted; three runs: B2-1 all
suites, 2 h 04 m; B2-2 W1 + W6–W8, 38 m; B2-3 W6, 7 m):

| step | the break | red with |
|---|---|---|
| W1 | the stop row carries `crash: false` | *expected … not to have property "crash"* (B2-2; the first try, `planned ?? true`, could not redden — an unarmed stop passes `planned: false` explicitly) |
| W5 | `loader-hook.js`'s `resolve` never re-points an import | the fresh mould ran the old mixin (0 ≠ 1000) |
| 13 | the dropped index is not named | `[]` ≠ `['documents.stale_recipe_id']` |
| 14 | a re-grant is reported as *kept* | `[]` ≠ `['trade-ceramics: /trade/ceramics']` |
| 16 | a copy's name to the minute | the second copy *FAILED (box-write)* |
| 1 | `update` drops the schedule line | no *No reboot is scheduled.* |
| 3 | the non-PM refusal answers `reboot-none` | *No reboot is scheduled.* for *Only the Prime Minister…* |
| 4 | the login-during-countdown line suppressed | the login line lacks the countdown |
| 5 | `reboot cancel` tells nobody | B never told *called off* |
| 6 | the restart stops acts as `cancelled` | `cancelled:cancelled` for `cancelled:restart` |
| 6b | an armed SIGTERM stops at once | never told *in 1 minute — deploy*; told *reboots now* |
| 7 | the follower skips `build()` after an advance | `update` still names the old build |
| 10 | a class set judged `live` | no *new things get it* on !9702 |
| 12 | the dirty-file check skipped | no *Waiting: … has a live edit* |
| 11 | a failed merge not flagged | no *failed to load* (B2-2) |
| 8 | `deploy/needs` raises ignored | !9706 applied; nothing *Waiting behind !9706* (B2-3 alone — in B2-1/2 it went red only by cascade from 12's and 11's breaks) |
| 9 | the pack sync skipped after a content merge | the staged row never installed (*Template not found*) |
| 9c | a delete ignores what people keep | no *Waiting: !9713 deletes … 1 is in people's keeping* (B2-2) |
| 9b | the fetched bundle never swapped in | no client delta to either connection (B2-2; in B2-1 red only by cascade from 7) |
| 17 | the reboot count off by one | no *rebooted 9 times* |
| 15 | `update.sh` prints no tail | no `MongoParseError` in the output |

Step 2 (the version on every surface) is the walk's, below.

**The walk** (`e2e/tests/live-ops-walk.spec.ts`, new): the server in a restart loop (the unit's `Restart=always` by
hand) with `AUTH_MODE=test SAXONBERG_TEST_WORLD=1`, `CLIENT_DIST` a scratch dir whose `build.json` the walk rewrites,
`CLIENT_URL`; vite on 5176 with `VITE_SERVER_URL`/`VITE_WS_URL` and `VITE_BUILD_SHA` equal to that file; run with
`E2E_CLIENT_URL E2E_SERVER_URL E2E_CLIENT_DIST E2E_BUNDLE_SHA` (it skips without them). **Green through:** the front
page's footer version and the kept notice (no reset notice); the status bar's version and its tooltip
(*Saxonberg 2026.51 · alpha — build …, 17 Dec.*); `help`'s version; the phone's pull-down version at 390 px; a changelog
posted as the Office in the phone's news card (headline, then its body) and on the anonymous front page; `reboot in 1m`
on the status bar (*Reboot in 1 min*) and the phone's top banner; the reboot line through the real zero. **Red at the
return:** the pages never came back — the session defect above. Third attempt; the first two failed on the walk's own
mistakes (the hall's path; clicking the headline's text rather than its button).

**The archive drive** (`archive.dirty.wire.test.ts`, red after W2), reproduced on this branch after `reset:db`: 13/14
green in 22 m 46 s at load 1–2.5. **Step 12** (`config court.juryTenure 0` answering *court.juryTenure set to 0.*) is
**pre-existing on master, not this branch**: `ReasonCatalogue.find` asks `DocumentCatalogue.byWord` for the bare code,
which queries the store's `keys.word` exactly — and that key is stored lowercased (`config-set-court.jurytenure`,
read off the fresh world's `documents`), so a reason code with a capital letter is found only when already resident.
This branch touches none of the files involved (`git diff` against the merge base is empty for them); the bare-word
lookup came with row-folders (!802), after the archive build wrote the step. Filed **#354** (`deferred`, `live-ops`)
with the one-line fix. **The `ThermalMixin.setThermalClockStamp` boot death after a restore did not recur**: step
11 + 10b restored, rebooted and opened clean, and no server log of the run names the setter. Not pinned to a line —
the run that died predates W3/W8, and the only writers that can produce a negative stamp are clock shifts against a
clock that disagrees with the stamps it shifts; the two clock repairs since (W8: the stop saves the clock; W9: the boot
holds it) remove the disagreement this drive's restarts could make. Not filed; if it returns, the trail is here.

**Cold-boot A/B of the `resolve` hook** (W5 left it unread): four boots interleaved, `node --import tsx
src/preload.js` with the test-world env, at load 1.7–5.0: with `resolve` 105 · 196 s, without 179 · 233 s. The boots
lengthen with each one (the database grows), so the order dominates; no cost of the hook is readable — if anything the
hook's boots were faster. A first attempt at load 1.9 died at once to a missing test-world env and was discarded.

**The first weekly notes**: `tools/release-notes 2026.51 --ref build/live-ops` → 28 merges (this branch's commits
read as the week's first-parent history; glab supplied the MR titles for !870 and !886), *The world rebooted 4 times
this week.* from this worktree's ledger. Saved for the MR at the scratchpad (`notes-2026.51.md`); the press office's
edit is the owner's.

