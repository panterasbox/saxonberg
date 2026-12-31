# Releases slate — one box following master, a weekly summary, versions by date, notes in the game

> **Maturity:** designed · 2026-12-16 (§ 0–5 decided; none built — live-ops requirements)

> **Status: DESIGNED** — 2026-12-11 with the owner (*"yes to all four, record it"*). Nothing is built. Supersedes the
> two-box plan in [deployment.md](../../deployment.md) § *Two instances* for the alpha.

> ⚖ **Superseded 2026-12-13 (owner):** the MCP has no reporting half — *"wouldn't the gameservers authoring service do everything?"* Credit at the act is the game server's own authoring record for every act that lands through it; the MCP is only a client ([game-mcp-slate](./game-mcp-slate.md) § 5).

## 0. ⭐⭐ The destination — always running, always being debugged **[DECIDED — the owner, 2026-12-11]**

The owner: *"my ideal scenario would be the game is stable enough so there are no weekly or even monthly releases.
maybe one annual restart if that would be done. no service interruptions ever and not because we have redundancy its
just because the game is sort of always in a state of being debugged all the time."*

- **Code changes land live**, through the game's own writers — hot reload, source writes gated by title, the wizard
  flag. *"the wizard flag is a badge that lets you touch javascript code but that could be applied anywhere at any
  level. it still needs permissions to actual code on disk which flows through all our own writers."*
- **A restart is rare** — once a year at most, the goal.
- ⚠ **Testing is the open problem.** Today every change runs hours of tests on the workstation (*"sometimes it overloads
  the machine just from tests alone"*). In the destination that becomes several servers staging changes around a master
  — *"a much later world where we can afford that kind of infra."*
- **Now: the owner's workstation is the dev box** (32 GB, an i7, already paid for) — *"that's gonna stay part of the
  workflow for the foreseeable future"* — and **the game MCP is the wire to the alpha server**, so every operation is
  instrumented and every contribution reported to it as it happens, the owner's own included
  ([publication-slate § 2](./publication-slate.md)).

### What still stops the world (2026-12-31) **[COUNTED; the order PROPOSED]**

Counted over December, when the only people changing anything were us building the engine, so it says what *can* stop the world
and not how often it will: the core (backend, services, Apis) · a new dependency · shared types · the schema · a pack's
manifest. Each is a place to mend.

⭐ **A pack's manifest first, because it is an author's file.** Asking for ground, a group or a title is a line in `pack.yaml`, and
the deploy table answers any change to one with a restart (`DeployNeed`). It mostly need not: of 140 manifests changed in
December, 95 changed `requires`, and `pack sync` **already applies that to a running game** (`reconcilePack` grants before it reads
a row). *Read in the code, not tried.* So read the change and not the file:

| what changed in it | what it needs |
|---|---|
| `requires`, `maintainers`, `description`, `version` | what `pack sync` does now |
| `boot` | stand up the new entry; the old way waits for a boot |
| a new pack, or one removed | to be designed: publishing somebody's first place is exactly this |
| `root`, `id` | a restart, and rare |

## 1. One box, following master, by hot reload **[DECIDED — the owner, 2026-12-11]**

The owner: *"no two boxes. I can't afford to run multiple aws instances"* — then, on the destination: *"follow master
with hot reload."*

- **The one box follows master.** Builds merge whenever they are ready (*"we do our merges to master whenever we want
  and I dont want that to change"*), and a merge goes live.
- **Hot reload first** — a change the engine can reload in place goes live with no interruption; a **restart only when
  it cannot**, and then with the countdown (§ 4).
- **A weekly summary every Friday** — not a release: the week's changes as one document, and the Saturday show's
  material (*"a friday release gives material for saturday's stream too"*).
- **Testing stays on the workstation** — the build worktrees and wire worlds; there is no staging box, so the full suite
  and the drives before a merge are the gate before players see it.
- **Rollback** is reverting on master and reloading.
- ~~One box running only tagged releases~~ — ruled earlier the same day and reversed: a release cycle is the habit the
  destination removes.

## 2. Versions by date: `YYYY.WW.N` **[DECIDED]**

- `YYYY` the year, `WW` the **ISO week**: `2027.6` names week 6 — the week's summary. The exact build is the commit it
  runs (`2027.6+e90f9e1`), which is what a bug report carries; `N` counts restarts within the week when one happens.
- Players see **Saxonberg 2027.6** — the patch number appears where it matters (a bug report, the notes).
- **The phase is shown beside the version, never in the name**: *Saxonberg 2027.6 · alpha*. The product is Saxonberg.
- **There is no 1.0.** The milestone the plan called 1.0 is **Ratification** — the day the constitution takes force:
  *alpha → beta → Ratification* ([go-live-slate § The phases](./go-live-slate.md)).
- **The version is visible in the game** — the client, the front page and `help` — so a bug report carries it.
- Content packs keep their own versions (each pack's `version:` is reserved today); the law pack's version is its
  amendment history. Decided with the contribution model.

## 3. The weekly notes are a document published in the game **[DECIDED]**

- Each week's notes are **a release** — the shipped `release` document kind, the press releases the front page's
  press room shows (they survive a reset) — **from the Prime Minister's office**, readable in the game and on the front
  page, and copied into the repository as the version history.
- **Generated from the merge requests** merged that week, then edited by hand.
- ⭐ **Every line carries its lineage** — the owner: *"this is really going to test our SDLC-as-democracy idea"*:
  - the merge request that made the change;
  - the bug report it fixes (the player's thread hears *"fixed in 2027.6"* — [bug-tracking.md](../../bug-tracking.md) § 3);
  - the law it implements (a provision cited by its id);
  - once the floor sits, the bill that authorized it;
  - any court case that ordered it.

## 4. The graceful restart **[DECIDED — owed before launch]**

When a change cannot hot-reload it needs a restart, so the game owes, before the January streams:

1. an in-game countdown — *"The world pauses for an update in 10 minutes"* — on every connected client;
2. a shutdown save that finishes ([#197](https://gitlab.com/panterasbox/saxonberg/-/issues/197));
3. players reconnecting to where they were;
4. a plain maintenance page while the box is down;
5. a restart timed for a quiet hour when it can wait.

## 4b. Somewhere to ride it out **[SKETCHED — the owner, 2026-12-29; not scheduled]**

The owner: *"we try to get people in their beds before we shut down. or if not their bed, one of a fixed set of
prescribed like places to ride out the shutdown. then we can print WARN or ERROR messages to the user as the scheduler
ticks down the shutdown timer."*

It fits what ships: a sign-out is already a night asleep where you are, and a bed rests you better than the floor
([sleep.md](../../subsystems/sleep.md)). Nobody is told so while the countdown runs.

**Ruled**
- **Nobody is moved.** Whoever does not make it stays where they are and sleeps there, as now. That covers anybody who
  cannot get away: a fight, underwater, a mine.
- **The lounge is the fallback** for somebody with no bed of their own.

**The sketch** — the countdown's three marks, by log level:

| mark | level | says |
|---|---|---|
| 10 minutes | `warn` | the reboot, and where to ride it out: your own bed, else the lounge |
| 5 minutes | `error` | the same, only to somebody not there yet |
| 1 minute, and zero | `fatal` | the reboot; always prints |

⚠ Every mark is `fatal` today (the inbox build's ruling 21), so nobody can miss one. Under the sketch, somebody who set
`notify level log error` misses the first mark and gets the rest.

**Open:** what else is on the fixed list (the dorms, an inn); whether the line can say how to get there (`route`) and
whether there is time to.

## 5. What builds owe

- **Deploy by hot reload** — a merge reaches the box and reloads in place where it can (today a deploy restarts).
- **The version in the client, the front page and `help`.**
- **The release document** — generated draft from merged MRs, published by the PM's office, lineage links.
- **The graceful restart** (§ 4).

## Reuse ledger for the plan (live ops, 2026-12-16)

From the live-ops requirements (retired with !904; their rulings live on in [live-ops.md](../../subsystems/live-ops.md)). Every concept the build needs, and what
already does it — the plan accounts for each row.

| concept | already does it | reuse or new |
|---|---|---|
| applying a code change in place | `HotReloadApi` / `reload` ([hot-reload.md](../../subsystems/hot-reload.md)): logic singletons, controllers, brains re-resolve on next use; classes reach new instances | **reuse** — the box calls the same reload per changed module |
| applying content in place | `pack sync` (`PackApi` reconcile, [content-packs.md](../../subsystems/content-packs.md)) | **reuse** |
| deciding what a merge needs from its files | nothing; nearest are `tools/source-fingerprint`'s path rules and `test:near`'s file mapping | **genuinely new** — a path → need table, one place, read by the box |
| pulling master and swapping in a build | `deploy/dev/update.sh` + the manual `deploy-dev` CI job ([deployment.md § Build + deploy](../../deployment.md)) | **generalize** — the box pulls on its own for live/content; CI builds only the client |
| the version stamp | the deploy's build stamp (commit + time), read today only by the stream overlay's card | **reuse** — one wording everywhere |
| a PM-only system verb | `config` (`system/config*.yaml`) | **reuse the gate**; `update` is a new view beside it |
| the countdown | the scheduler (`ScheduleApi`, the world clock's `at`) and a line to every connected player | **reuse** |
| the shutdown save | the shutdown capture (`PersistableApi.capture` over every persistable host, [persistence.md](../../subsystems/persistence.md)) | **reuse** — it must finish and report its time (#197) |
| the client coming back | the reconnect machine ([client-shell.md](../../subsystems/client-shell.md)) | **generalize** — an *Updating* banner, a self-refresh after a pause, an offer after a hot reload |
| the weekly notes | `press post --kind changelog` under the Compact press office ([press.md](../../subsystems/press.md)) | **reuse** — the draft with lineage is new |
| the Bugs stamp | the Bugs forum subject ([forums.md](../../subsystems/forums.md)) | **generalize** — a version stamped on a post |
| dropping undeclared indexes | the generated `Collections` index tables loaded at boot ([persistence.md](../../subsystems/persistence.md)) | **generalize** — boot also drops what nothing declares (#281) |
| install title drift | the pack installer's title check (`PackApi`, [parcel.md](../../subsystems/parcel.md)) | **fix** (#46) |
| a deploy that waits for the world | the `deploy-dev` job | **fix** (#47) |
| archive copy names | `archive copy` ([archive.md](../../subsystems/archive.md)) | **fix** (#255) |
| the nightly wipe | the nightly reset ([record-layer.md](../../subsystems/record-layer.md)) | **retire on the box** at the first deploy (ruling 3) |

## ⏳ Open — publishing changes between now and beta (2026-12-16)

The owner: *"we're also shipping right now a big ops engine for changing our deploy process … we'll have to take our work
here and our work on build-2 for ops and figure out how we want to publish future changes to the game between now and
beta."* To be worked out across **live-ops** (build-2) and ***Standing — Make and Play*** together. What the standing work
needs from the pipeline, recorded so neither side guesses:

1. **The git authorship projection** — generated at every update, before the code it describes goes live (a first run reads
   ~6,400 files; cached after). The box has the checkout today; a production image has no `.git`, so an image build
   would run it.
2. **Key moves** — the lounge's pack `saxonberg-lounge` → `panterasbox-lounge` and Help moving under the Post's path need
   the installed content and the installed-pack records reset once (pre-alpha: no shims).
3. **The law's numbers go live with the law** — a statute's parameters are read from the law rows, so publishing a law
   change is publishing a content change.
4. **The nightly wipe** keeps `standing_ledger` and wipes `users` — identity-keyed lines can orphan (already true of
   merit awards); whether the alpha box wipes nightly decides whether it matters.

## Left by the live-ops build (!904)

§ 1–4 are built ([live-ops.md](../../subsystems/live-ops.md)). What the build deferred or left open, each with where it
would attach:

**Deferred (designed out of the build):**

1. **Reload past the bound** — re-making standing objects on a new class, and sets that reach an Api. Today a set over
   `DeployNeed.DEPENDENT_LIMIT` (40) or reaching an Api, backend or boot file needs a reboot. The census at build time:
   33 % of `lib/` files and 71 % of class files qualify; the `instanceof` check is what costs (it stops ~300 sets that
   pass every other check). Attach: `HotReloadApi.reloadSet` and `DeployNeed`'s checks. **The set reload for authors**
   (`reload` with its dependents) is the same item — a new option on `reload`, not on the surface yet.
2. **Resuming an act across a reboot** (a requirements non-goal). Attach: the `restart` abort reason, fired by
   `SchedulerApi.cancelForRestart()` at the zero.
3. **The follower type-checking before it applies.** Today a type error that still evaluates goes live. Attach: the
   `reload` verb's out-of-process check (`typecheck-child.mjs`), called by the follower before `advanceTo`.
4. **The instance's time zone as a setting.** Today one constant, `PACIFIC_ZONE` in `lib/update/BuildVersion.ts`, for
   the version's week and every clock time the reboot lines print.
5. **Migrations for member state** → data-and-backups-slate (*carry-over*). A `deleted-vs-kept` conflict is where a
   migration would clear the kept instances.
6. **Folding the per-institution event ledgers** (`update_events` beside `archive_events`, `moderation_events`,
   `parcel_events` …), **`AppApi` under the handle audit** (settings, world open, the reboot and the version on one
   Api), **a `requiresOffice` validator** (`reboot` gates in the write, as `config` does) → api-normalization-slate
   Part 8.
7. **The Record Act provision** (owner ruling 2: a deploy never drops member state; a deliberate wipe is announced by a
   release at least 7 days ahead) — no law text shipped; the law's own session.
8. **The box on an `authoring` branch** → deployment.md § In-runtime VCS. `SAXONBERG_FOLLOW` in the unit is the one
   value that migration flips.
9. **The version stamp on Bugs posts** → the forums and chat build (go-live #8). Attach: `AppApi.version().stamp()`.
10. **The ledger's writers gate** (#366): who may append to `update_events` is not yet narrowed to the boot, the stop
    and the follower.

**Open (risks to watch, and owner questions):**

11. **New code meeting old standing objects.** After a dependent reload a standing object keeps the old class; new code
    calling a method it lacks throws at that use, on a registry or catalogue at every use until the reboot. Nothing
    detects it. Attach: `update`'s *new things only* line, and the PM's reboot.
12. **A second copy of module state.** The `state` check is a heuristic; a miss is a split registry. The soak's first
    week following master is the detector; the kill switch (live-ops.md) stops all following.
13. **The memory limit** (`DeployNeed.MEMORY_LIMIT_MB`, 256 on the 2 GB box) is an engineering guess from a fixture
    measurement (≈1.8 MB per 40-file generation, never returned); re-set it from the soak's readings.
14. **`isKept()` is wider than "a person's"**: a pack that deletes a row staged as a prop in a kept venue waits for
    `pack resolve`. Correct by ruling 2's letter, possibly noisy; the count in `update` is the meter.
15. **`recordsCiting` reads all of `holder_snapshots`** when a pack deletes rows, and with the wipe ended that
    collection grows without bound. If the pass measures over a few seconds on the box, it is an index question for
    db-performance-slate.
16. **The 2 GB box runs `pnpm install` and the types build at every start** (`prepare.sh`), and `gen:authorship`
    after them, inside `TimeoutStartSec`'s 15 minutes. Watch the boot span (≈490 s measured in December).
17. **A type error goes live** (item 3); the MR's `build` job is the type gate, and *Pipelines must succeed* is still
    off.
18. **A row with no live instance cannot be edited live**: the CMS's content write asks the title of the row's one
    live instance (`findByTemplatePath`). Found by the packs drive; not fixed.
19. **The first deploy is by hand**, on the owner's word (deployment.md § Runbook — the first deploy of live-ops).
20. **The version's name — decided** (owner, 2026-12-18): the version line and the three reboot lines say **Saxonberg**,
    the platform, not the game's `game.name`.
21. **The soak drive's step 1 needs the box's ledger.** *A week of `apply` rows against `git log --first-parent`, none
    missing and none twice* can only be read from the live box's `update_events`, a week after the first deploy. The
    soak lane has no box access today: whether it reads the ledger through the box's own `.env` (as
    `tools/release-notes` does on the box), a read-only Atlas user, or the owner running it by hand is **a box-access
    decision for the owner**.

## Left by the inbox build (!946)

A player can save their session's log (`log save`), and a broken command gives them a reference `errors --ref` finds. Attaching a
saved log to a bug report is not built.
