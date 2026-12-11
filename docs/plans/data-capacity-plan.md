# Data and capacity — implementation plan

Builds the bench (a bot crowd through the go-live venues, reported as KB per player-hour, operations per player-second
and the walls), the budget (the weekly check that files a soak issue), and the move (`archive restore … --into`, the
first restore drill), with their runbooks. Executes
[data-capacity-requirements](../requirements/data-capacity-requirements.md). **Kind:** infra. **Lead:** kernel tooling
and operations. One content row is added to the platform pack (the cluster's pen), and no file under
`packages/server/src/mud/` changes. Revised 2026-12-10 for the owner's rulings on the product gaps.

The live bench and the move are **post-merge live steps** with the owner present. This plan gives their runbooks; no
code runs them on its own.

## Product gaps (P16) — RULED by the owner, 2026-12-10

Recorded in the requirements' *Surface decisions*. Each ruling and where the plan carries it:

| gap | ruling | carried by |
|---|---|---|
| G1 bots cannot sign in to the live world | the live world is restarted **in test mode for the bench hour**; the refusal stays the default; the way through is narrow, needs the secret, is announced at boot, and is undone by the runbook | D9, W5, *The bench on the box* |
| G2 the response wall | the player count at which `look`'s p95 passes 2 s | D3 |
| G3 the pace | a command every 5–10 s, randomized | D2 |
| G4 setting the budget | a commit to the one-line pointer file; no flag | D4 |
| G5 the pool and storage lines | the pool line prints the measured burst; the storage line shows what is used | D3 |
| G6 the *next lever* line | the slate's § 5 lever names, verbatim | D3 |
| G7 the `--into` refusals | worded by the build, in the archive's style | D5 |
| G8 play after the copy | a copy-now act, `archive copy`; the move copies after the world stops | D10, W4, *The move* |
| G9 the cluster as a pen | an `/ops` pen for the Atlas account and the cluster's connection string, held by the owner | D11, W6 |
| G10 the drill's cadence | monthly by the Archivist, plus after every re-key | D12: a docs line; no code |

### New gaps the rulings opened — for the owner

- **N1 — Who "the owner" is on the cluster's pen.** A pen's holder is whoever holds its title. A document under
  `/ops` with no claim of its own is the executive's, which is the Prime Minister's seat, which the founder holds
  today. That is what D11 builds. If the ruling means the founder **as a person**, the pen will read wrong the day
  the seat changes hands (the Atlas account stays his), which is the pitfall archive.md already records for the
  Prime Minister's own share. Naming a person as a pack's title holder is not something the plan verified the pack
  manifest can do.
- **N2 — The bench hour costs the live world four restarts in all** (in and out, for live step 1 and for live step
  3), each a full boot (the cold boot was measured at 12–13 minutes). The runbook folds live step 3's first restart
  into the move's own start, which saves one. The announcements must say *down for a restart*, not only *bots in
  the bar*. No code turns on the answer.
- **N3 — `archive copy` needs no share, so anyone at the box can run it.** That follows from the design (the box
  seals to the public key; the server does the same every night), and a copy opens nothing. Said here because the
  ruling added an act and did not say who may.

**One finding about the requirements, not a gap.** They speak of *the `/ops` runbooks*. `/ops` is the document tree
of pens (`packages/content/platform/content/ops/archive/*.yaml`, kind `pen`, private to the holding seat). The
archive's runbooks are prose in `docs/deployment.md` § *The archive's copies* → *Runbooks*. D3 and D6 place things
accordingly.

## Grounding

Verified 2026-12-10, after the merge of `origin/master` into this branch (`7c49a5f3db`).

**The crowd and the harness**

- `packages/wire/src/harness/crowd.ts` (484 lines): `runCrowd(label, opts)` opens `CROWD_SIZE` sessions one at a
  time at the scaffold's `APPROACH`, walks them into `PLAZA`, and measures greetings and speech. It exports the
  reusable parts: `sampleLoop()` (a worker thread sampling `/healthz` every 500 ms, plus `/stats.loop` and
  `/stats.cpu` deltas), `foreignMeter()`, `boxLoad()`, `quietBoxRefusal()`, `Timing`. It raises automod's dials by
  opening the `founder` and typing `config` (test world only). It writes `.wire/crowd-<label>.json`.
- `packages/wire/tests/crowd.wire.test.ts` (counts), `crowd.soak.wire.test.ts` and `crowd-timing.wire.test.ts`
  (timing, quiet box) are its callers.
- `packages/wire/src/harness/session.ts`: `Session.open(handle, opts)` signs in through `POST /auth/test-login`
  (optional `x-test-auth` from `TEST_AUTH_TOKEN`), opens the socket, `play`s. `SERVER_URL()` reads
  `WIRE_SERVER_URL` (default `http://localhost:2010`). `startLocation` is a test-login option. `cmd()` resolves on
  the dispatch envelope. `Session.guest()` exists and types nothing.
- `packages/wire/src/harness/world.ts`: `stopWorld`, `restartWorld`, `purgeLitter`, `hand`, and the archive fixture
  (`resetArchiveFixture`, `runArchiveTool(args)` which runs `scripts/archive.ts` with the server package's `tsx`
  in `.wire/archive/hands`, `archiveCopies`, `stageLoss`). `withWorldDatabase` runs a driver snippet with
  `node -e` in `packages/server`, and refuses the live database and a listening world.
- `packages/wire/src/runner/boot.ts`: `bootOwnedWorld()` / `stopOwnedWorld()` (exported) boot a world on
  `WIRE_PORT` (2012) with `AUTH_MODE=test`, a file off-box stand-in and the archive fixture's env.
  `databaseRefusal()` refuses `saxonberg_demo` and any `MONGODB_DATABASE` that is not the worktree's own.
- `packages/wire/src/harness/nav.ts` is the navigation client (`NavClient`); the bench does not need it.
- `packages/wire/fixtures/` exists (one file, `host-filter.txt`). The wire package has no `tsx`, no `mongodb` and
  no `yaml` dependency, and no `test` script by design.

**Counting database operations**

- `PersistenceManager.stats()` (`packages/server/src/backend/PersistenceManager.ts:638`), served as `/stats` →
  `db` (`Server.ts:224`, through `PersistApi.dbStats()`): `pool { max, inUse, waiting, waited, waitMs,
  peakWaiting }`, `roundTrips` (connection check-outs, `getMore`s included), `ops { n, ms }`, `byOp` keyed
  `<op> <collection>`, and `callers` only under `SAXONBERG_QUERY_TRACE=1`. Everything is cumulative since boot
  except `inUse` and `waiting`. `peakWaiting` is never reset. `POOL_MAX` is 24.
- The 2026-12-05 trace was `packages/wire/tests/db-performance.wire.test.ts`: two `/stats` reads subtracted
  (`opsBetween`), `DBP_TRACE=1` for the caller table. No driver command monitoring exists, and none is needed.
- `/stats` is public and unauthenticated. Nothing reports collection sizes.

**Test mode, as the server reads it** (for D9)

- `Server.ts:147`: `AUTH_MODE=test` mounts `TestAuthRoutes` and **throws at boot** under `NODE_ENV=production`.
- `packages/server/src/services/auth/TestAuthRoutes.ts` mounts **twenty routes**, not one: `/auth/test-login`,
  `test-return`, `test-clock`, `test-front`, `test-twitch`, `test-platform`, `test-weather`, `test-ship`,
  `test-nourish`, `test-tire`, `test-stage`, `test-purge`, `test-datastore-fail`, `test-save-fail`, `test-save`,
  `test-force-document`, `test-arrive`, `test-vote`, `test-ballots`, `test-hand`. `TEST_AUTH_TOKEN` is checked at
  six sites (lines 58, 232, 270, 318, 337, 358) and **only when it is set**. `/auth/test-login` itself grants
  `wizard`, `offices`, `committees`, `parcels`, `vacate` and more on request.
- `TestHooks`' entry points refuse unless `AUTH_MODE === 'test'`. The `testharness` verb and `@TestOnly` statics
  key on `SAXONBERG_TEST_WORLD`, which only the wire runner's boot sets. `PassportConfig` registers Google
  whenever its credentials are present, whatever the mode, so real players still sign in under test mode.
  `TwitchClient`, `KickClient` and `YoutubeClient` return the production client unless a staging one was
  installed, and installing is a test route.
- The session cookie is `secure` under `NODE_ENV=production` (`Server.ts:122`), so a bot must sign in over the
  public HTTPS host, not `http://localhost:2010`.
- In the game, `archive` already prints *Last drill: <when> · passed …* (`ArchiveLogic.ts:382`), and a failed
  drill's words come from the `archive-drill-<failure>` reason rows.

**The archive's box tool**

- `packages/server/scripts/archive.ts`, run as `pnpm -C packages/server archive <act>`. `restore` connects to
  `MONGODB_URI` / `MONGODB_DATABASE`, refuses while anything answers on `PORT` (`worldIsUp`), opens the newest box
  copy or `--from`, and calls `restoreInto` (row by row: a `findOne` on `_id` and on each unique key, then
  `insertOne`). It logs `restore` last. **It has no target argument.** `drill` restores with one `insertMany` per
  collection into `<db>_drill`, reads back, compares `RecordCopy.digestOf` with the sealed digest, and refuses
  (logged `too-many-collections`) when `clusterCollections(client)` plus the copy's passes
  `DRILL_COLLECTION_LIMIT` (490). `ToolContext.connect` is the test seam
  (`scripts/__tests__/archive-tool.test.ts` uses a fake client).
- A copy is opened whole into memory (`RecordCopy.open`); archive.md names streaming as owed.
- `archive_events` rows: `kind`, `outcome`, `facts`, `reason`; `reset: keep`
  (`packages/server/src/schema/archive_events.yaml`).
- Test worlds make a copy on demand with `testharness archive-night` (`archive.dirty.wire.test.ts`).

**The soak lane**

- `tools/soak` (543 lines, POSIX `sh`) runs soak files **per merge commit**. It has no time-based schedule.
  `run_world` resets the soak database, runs `$SOAK_RUN_CMD` in its own process group, yields on low memory or
  `.soak/pause`, and reads `.wire/result.json`. `file_issue title key body` finds an open `soak`-labeled issue by
  `key` in the title and comments, else creates one, through `$SOAK_GLAB`. Every threshold and external is an
  env variable with a default. `tools/lib/suite-lock.sh` is the one sourced library.
- `.soak/` in the soak worktree holds `state`, `log`, `load.log`, `catches.md`, `done/`.

**The venues**

- The lounge: `defaultStartLocation` is `/world/lounge/idea/warren`
  (`packages/content/saxonberg-lounge/content/settings/lounge.yaml`); every character arrives there. Dave's Bar is
  `/world/lounge/place/bar`, north of the lounge. The market is the Terminus Farmers Market,
  `/world/terminus/city/market/square`, with the bakery and stalls beside it. The lounge↔Terminus TPA hops are
  free (`docs/subsystems/fasttravel.md`), but a ride needs a carrier that shows your line (`travel-no-carrier`).
- The verbs a bot can type ship in the platform pack: `look`, `say`, `go`, `teleport`, `menu`, `order`, `buy`,
  `sell`, `shelf consign` (`packages/content/platform/content/platform/cmd/retail/`, `movement/`).
- ⚠ Not verified: whether a fresh arrival holds a carrier and coin enough to reach the market and buy there. W1
  walks it first.

**Deployment and regions**

- `docs/deployment.md`: one Lightsail box, the live public instance, running from `/srv/saxonberg` under systemd
  with `NODE_ENV=production`; config is rendered from SSM `/saxonberg/dev/*` **at deploy time** and auto-deploy
  is off. The live database `saxonberg_demo` is on **the same Atlas cluster as every worktree's database**
  (§ *The Mongo environment policy*), so the live world shares its 100 ops/s and 500 collections with the dev
  worlds.
- ⛔ **Nothing in the repo records the box's region or the cluster's.** `AWS_DEFAULT_REGION` appears only as
  *"e.g. us-west-2"* (`deployment.md:413`, `.gitlab-ci.yml:296`); an old AMI copy sits in us-west-2. W0 reads both.
- This machine has no `mongod`, `mongosh` or working `docker`. CI's e2e uses a `mongo:7` service.

**Tools conventions.** `tools/<name>` is an executable shell script with a header comment that is its `--help`,
`unset NODE_OPTIONS VSCODE_INSPECTOR_OPTIONS` before any node, env variables with defaults for every threshold,
and node work done inside a package (`tools/db-orphans` runs `node` in `packages/server`).

⚠ **Names already taken:** `pnpm bench` is the test suite's cost benchmark (`scripts/bench-suite.ts`), and
`bench-gate.ts` is the gate benchmark. The requirements name this tool *the bench* and `tools/bench`. The plan adds
no `bench` package script.

## New substrate

| item | what | ledger |
|---|---|---|
| `tools/bench` | the box tool (shell) | *genuinely new* as a tool; searched `tools/`, `packages/server/scripts/bench-*` (different job) |
| `packages/wire/src/runner/bench.ts` | the tool's entry: boot or attach, run, report, compare | reuses `runner/boot.ts`; a script, like `scripts/archive.ts` |
| `runVenueCrowd` + `VenueRoute` in `harness/crowd.ts` | the crowd through named venues | ledger row 1, **generalize** `crowd.ts` |
| `BenchRecord`, `Walls`, `BudgetVerdict` in `harness/crowd.ts` | the record and its two pure derivations | ledger row 2, **reuse** the `/stats.db` counter |
| `storageSnapshot()` in `harness/world.ts` | per-collection `dataSize + indexSize`, read with the driver | ledger row 3 (collection stats); beside `withWorldDatabase` |
| `packages/wire/fixtures/venues.json`, `tiers.json` | the venue lines and pace; Atlas's published limits | *genuinely new* data; no code table |
| `ops/bench/` (repo directory) | reports, and `budget`, the pointer | ledger row 5 reads "`/ops`"; see D3 |
| `restore --into` in `scripts/archive.ts` | the move | ledger row 4, **generalize** `restore` with `drill`'s batch insert and digest check |
| `tools/lib/soak-issue.sh` | `file_issue`, moved out of `tools/soak` | ledger row 6, **reuse** (a move, not a copy) |
| the weekly entry in `tools/soak` | one scheduled run | ledger row 6 |
| `archive copy` in `scripts/archive.ts` | a copy on demand | archive ledger: `rekey` already copies; the copy is **factored out of `rekey`**, not written twice |
| the bench sign-in in `Server.ts` + `TestAuthRoutes.ts` | test mode in production, for an hour, sign-in only | *genuinely new*; searched `services/auth/`, `TestHooks.ts`: nothing mounts a subset of the test routes |
| `content/ops/database/cluster.yaml` (platform pack) | the cluster's pen | **reuse** the `pen` kind and the `/ops` rule; a fourth row beside the archive's three |

No mixin, Api, logic singleton, class under `src/mud`, hook, registry, document kind, collection, event or game verb.

**Per item, P10–P13** (P17: no event or broadcast is added).

| item | P10 metadata is a document | P11 no caller branches on the destination | P12 no synonym | P13 on the right host |
|---|---|---|---|---|
| `runVenueCrowd` | n/a | one loop for every venue; a venue differs only by its line | not `runCrowd`: that one measures greetings in the plaza and keeps its callers | `crowd.ts`'s header: *a crowded place, measured* |
| `BenchRecord` / `Walls` / `BudgetVerdict` | n/a (computed, never stored by the game) | n/a | `CrowdRecord` is the plaza's record; no shared field is renamed | same file, same sentence |
| `storageSnapshot` | n/a | n/a | `withWorldDatabase` mutates and refuses a live world; this only reads | `world.ts`, beside the other world-database helpers |
| `venues.json`, `tiers.json` | data files, not `Idea` rows; test tooling, outside the game's document store | n/a | none | `fixtures/` |
| `restore --into` | n/a | the tool picks the insert path by the flag the operator typed, not by probing the target | not a new act: the same `restore`, one more option, as the surface shows | `scripts/archive.ts` |
| `soak-issue.sh` | n/a | n/a | the same function, moved | `tools/lib/` |
| `archive copy` | n/a | n/a | the name follows the tool's acts (`keygen`, `drill`, `restore`, `resplit`, `rekey`) and the log's own kind, `copy`; one word | `scripts/archive.ts` |
| the bench sign-in | n/a | the server decides once, at boot, what it mounts; no route asks "is this production?" | not a second login route: the same `/auth/test-login`, mounted alone | `Server.ts`, where the refusal lives |
| the cluster's pen | a document of the shipped `pen` kind | n/a | none | under `/ops`, whose sentence is *every pen outside the game* |

## The surface, by kind

- **Api statics, mixin methods, protocols, documents, fields:** none.
- **Value shapes** (interfaces in `crowd.ts`): `VenueRoute { name, place, way: string[] }`;
  `BenchRecord { at, where, tier, players, minutes, commands, roundTrips, ops, byOp, growth: { total, byCollection },
  response: Record<verb, Timing>, pool: { max, waited, waitMs, peakDemand, meanDemand, p95Demand }, loop, acts:
  Record<venue, Record<verb, { ok, refused }>> }`; `Walls`; `BudgetVerdict { opsPct, kbPct, over, movers }`.
- **Retired:** `file_issue` leaves `tools/soak` for `tools/lib/soak-issue.sh` (sourced). Nothing else.
- **The command layer:** no view, controller or verb. The surface's commands, mapped:

  | surface | code |
  |---|---|
  | `tools/bench --venues a,b,c --players N --minutes M` | `tools/bench` → `runner/bench.ts`; defaults 30, 60, `lounge,bar,market` |
  | `tools/bench --budget` | the same entry; 10 players, 10 minutes, the three venues, then compare and file |
  | `archive restore "<cause>" --shares <pm> <archivist> --into <new cluster>` | `scripts/archive.ts` `parse` + `restore` |
  | `archive copy` | `scripts/archive.ts` `run` + `copyNow` (shared with `rekey`) |
  | `archive drill`, `archive log` | unchanged |

- **Names:** *the bench*, *the budget*, *the walls*, *the move* as the requirements write them. ⚠ `ops/` (a repo
  directory of operations records) sits beside `/ops` (the document tree of pens): the same word for the same
  subject, and two different stores. ⚠ *bench* collides with `pnpm bench` (above).
- **Environment variables** (the tools' existing convention, not flags): `BENCH_DIR` (where reports go; default
  `<repo>/ops/bench`), `BENCH_WHERE` and `BENCH_TIER` and `BENCH_REGION` (the header's words; defaults
  `this worktree`, `M0`, `?`), `SOAK_BENCH_DAYS` (7), `SOAK_BENCH_LIMIT_PCT` (20: *the setting the soak lane
  reads*), `BENCH_LOGIN_UNTIL` (D9; the server's), and the existing `WIRE_BOOT`, `WIRE_PORT`, `WIRE_SERVER_URL`,
  `TEST_AUTH_TOKEN`, `SOAK_GLAB`.

## A shared mechanism changed — census its consumers

- **`archive restore`** gains a branch. Its readers: `scripts/__tests__/archive-tool.test.ts`,
  `packages/wire/tests/archive.dirty.wire.test.ts` (step on staged loss and restore),
  `archive.soak.dirty.wire.test.ts`, the *Total loss* runbook. Without `--into` its path and its output line are
  untouched; W4 re-runs the unit file and the archive drive's restore step.
- **`rekey`'s immediate copy** becomes a call to the shared `copyNow`. Its readers: the unit file and the archive
  drive's step 9 (`Made a copy under the new key…`). W4 keeps `rekey`'s output line byte for byte and re-runs both.
- **The test-mode boot check** (`Server.ts`). Its readers: every wire and e2e world (not production, so the new
  branch is never taken), and the three doc comments that state the three-gate rule (`TestHooks.ts`,
  `TestAuthRoutes.ts`, `Server.ts`), which W5 rewrites to state the exception.
- **`tools/soak`'s `file_issue`** moves to a sourced file. Its callers are the three sites in `tools/soak`. W3
  proves it with `tools/soak --dry-run` and one filed-then-closed canary issue through a stub `SOAK_GLAB`.
- **`crowd.ts`** gains exports; `runCrowd` and its three test files are not edited. W1 runs `crowd.wire.test.ts`.
- **`packages/wire/src/**` is soak tooling** (`TOOLING` in `tools/soak`), so the merge re-runs the canary. Expected.
- No file moves (P26 n/a). No value leaves a row (P18, P20 n/a).

## Convergence and divergence

- **C1.** The crowd: `runCrowd`. The counter: `/stats.db`. The comparison against a recorded baseline:
  `db-performance.baseline.json` and its `noWorse`. The scratch restore and digest: `drill`. The issue: `file_issue`.
- **C2.** Nothing is replaced. `runCrowd` stays because it measures a different thing (greeting counts, speech
  bursts in one room); the two share `sampleLoop`, `timing`, the one-at-a-time arrival, and one file.
  `db-performance.baseline.json` stays as that drive's per-path baseline; the budget is the realm-wide number.
- **C3.** `BenchRecord` is named for the bench, not "a record".
- **C4.** Look-alikes after this build: two crowd entry points (intended, above); two baselines (the drive's and
  the budget; intended); `restore` with and without `--into` (one act, two insert paths: an empty target is
  batch-inserted and digest-checked, a live one is merged row by row).
- **C5.** The bench is a script, not a wire test file, on purpose: a `*.soak.*` file would be run by the lane on
  every commit that touches it and filed under the generic title, and the tool must also attach to a world it
  did not boot.
- **C6.** None for api-normalization (no Api touched).

## Plan-level decisions

**D1 — The bench is `tools/bench` over a wire-harness script; it counts with `/stats.db`; growth comes from the
driver's collection stats.**
`tools/bench` (shell, the tools' conventions) runs `packages/wire/src/runner/bench.ts` with the server package's
`tsx` (the way `runArchiveTool` already does; no new dependency, no package script). With `WIRE_BOOT=1` the entry
calls `bootOwnedWorld()` and `stopOwnedWorld()`; otherwise it attaches to `WIRE_SERVER_URL`.
- *Operations:* two `/stats` reads subtracted. **`roundTrips` is "db operations"** (what the host counts against
  its cap and what latency multiplies); `byOp` gives the per-collection table and the top movers. No driver
  command monitoring and no Atlas metrics: the counter exists, is what the 2026-12-05 drive read, and works the
  same on any host (the portability ruling).
- *Growth:* `storageSnapshot()` reads `dataSize + indexSize` per collection before the first sign-in and after
  the last act, with the driver, by `node -e` in `packages/server` (the `withWorldDatabase` pattern, read-only,
  no refusal for a listening world). Logical size, not `storageSize`: it is exact over ten minutes and it is what
  catches the 2026-12-05 finding (rows rewritten larger with no new rows). ⛔ Not a `/stats` field: `/stats` is
  public and unauthenticated, and one request would cost a stats command per collection against a 100 ops/s cap.
  On the box the tool therefore needs the box's env loaded, exactly as the archive tool does.
- *Pool and loop:* `sampleLoop()` as is, plus a 1 Hz read of `/stats.db.pool` for `inUse + waiting` (the peak
  during the run; `peakWaiting` is since boot and cannot be used on a long-lived world).

**D2 — The crowd walks venues by typing; a venue is one line.**
`runVenueCrowd(routes, { players, minutes, pace })` in `crowd.ts`:
1. Signs players in one at a time at the default start, no `startLocation`, one every five seconds (under
   automod's new-account breaker; the bench raises no dial, so it also runs where there is no founder to raise
   them). Arrival in the lounge is every player's first reads.
2. Assigns venues round-robin. A player types its venue's `way` (commands from the arrival point: `[]` for the
   lounge, `["go north"]` for the bar, the market's as W1 finds it).
3. Until the minutes are up, each player types one act, then waits 5–10 seconds, uniform, from a seeded
   generator (seeded-not-drawn; the seed is in the record), cycling: `look`; `say <line>`; then what the venue affords, found by typing what a person
   would: `menu` and, if it lists, `order <first line>`; `buy <first offer>` where something is for sale;
   `shelf consign <what it bought>` where a shelf takes it. Every envelope's status is counted per venue and verb.
4. Signs everyone out.

A refused `way` step, or a venue where no act but `look` ever succeeds, throws a typed error naming the venue,
the command and the refusal's reason (P3): a bench that measured people standing still is not reported.
Before the second player arrives, the first types `look` five times alone: the solo baseline the response wall
needs (D3). `packages/wire/fixtures/venues.json` holds `{ pace: { minS: 5, maxS: 10 }, venues: { <name>: { place,
way } } }`; `--venues` names keys
of it. Adding a venue is adding a line.

**D3 — The walls, and where a report is recorded.**
With `P` players, `T` seconds from the first sign-in to the last act, `R` round trips, `G` bytes grown:
- `r = R / (P·T)`, operations a player-second; `g = G / (P·T/3600)`, bytes a player-hour.
- **Ops-cap wall** for a tier: `cap / r`. One line per tier in `tiers.json` that has a cap (M0 100, Flex 500).
- **Pool wall:** `poolMax / (r · t · b)`, where `t` is the mean time a round trip holds a connection
  (`(Δops.ms − Δpool.waitMs) / Δops.n`) and `b` is the measured burst, the 95th percentile of sampled demand over
  its mean (1 when demand never rose). The *next lever* figure is the same formula at `t = 2 ms`.
  The line prints `b` (`burst ×7`).
- **Response wall:** the player count at which `look`'s 95th percentile passes 2 s, by the line through two
  measured points: the solo baseline `L1` (one player) and the crowd's `LP` (all `P` standing):
  `1 + (2 − L1)·(P − 1) / (LP − L1)`. When `LP ≤ L1` the wall was not approached and the line reads `> P`; when
  `L1 ≥ 2` it reads `1`.
- **Storage wall:** `(tier storage − used) / g`, in player-hours, where `used` is the snapshot's total before
  the run; the line prints `used`.
- **Next lever:** the lever of the lowest wall, named with the slate's § 5 words verbatim: *put the database
  next to the box* (the pool, while `t` is over 10 ms), *cache hot reads* (the ops cap, or the pool once the
  database is near), *batch the writes that can wait*, *debounce the rest* (the response wall, by whether the top
  `byOp` keys are reads or writes), *retention of ephemeral growth* (storage).
`Walls` is a pure function of a `BenchRecord` and a tier table, so drive step 2 recomputes it and plants a cap.
The report is `ops/bench/<YYYY-MM-DD>.md` in the repo (a second run that day is `-2`): the transcript's text in a
code block, then the full `BenchRecord` in a fenced `json` block the tool reads back. It is a repo file, not a
document under `/ops`: the transcript prints a file path; `/ops` is private to a seat and lives in one database,
while the soak lane, on another database, must read the budget; and a report in the repo is reviewed, dated and
diffable. On the box the operator carries the file into a docs MR (runbook).

**D4 — The budget is a pointer, compared in ratios, filed through the lane's own function.**
`ops/bench/budget` is one line: the report file that is the budget. A commit to that file sets the budget;
there is no flag (ruled). A report's last line reads `budget unchanged`, always: no run sets it.
`tools/bench --budget` runs the weekly shape, loads the budget's `BenchRecord`, and compares `r` and `g`. A rise
over `SOAK_BENCH_LIMIT_PCT` in either is exit 3. Top movers are the `byOp` keys ordered by the rise in operations
**per command**, printed scaled to this run's commands. On exit 3 it calls `file_issue` (from
`tools/lib/soak-issue.sh`) with the transcript's title and key `bench budget`, so a repeat comments on the open
issue. With no budget recorded it reports its numbers and exits 0 with a line saying there is no budget. In the
drive `SOAK_GLAB` is a stub that writes its arguments to a file: the issue is drafted and nothing is filed.
`tools/soak` gains one entry at the end of a pass: when `.soak/bench.last` is older than `SOAK_BENCH_DAYS` and no
commit is waiting, pass the lane's gate, then run `tools/bench --budget` in the soak worktree in its own process
group under the same yield loop as a world (the loop is factored out of `run_world`, not copied). Exit 0 or 3
stamps `.soak/bench.last` and logs a line; a yield stamps nothing; any other exit files the lane's
`no result` issue. It never touches a merge.

**D5 — `restore` gains `--into`; the runbook does not swap `MONGODB_URI` first.**
The surface shows `--into`, and the archive's rules decide the rest:
- **`--into <file>`** names a file whose first line is the target's connection string (mode 0600), as shares are
  files: a URI on the command line would put the cluster's password in the shell history and the process list.
  The target database is the URI's path if it has one, else `MONGODB_DATABASE`.
- With `--into` the tool **never connects to `MONGODB_URI`**: the copy, the two shares and the target are all it
  needs, so the move works when the old cluster is gone.
- **It still refuses while the world answers on `PORT`**, and still takes both shares. A world left running
  would keep writing to the database being left.
- **The target database must be empty**, or it refuses. Restoring over a database with rows is the *Total loss*
  path, which exists and merges row by row; `--into` is for a new home.
- **The 490 rule applies to the target cluster:** its collections plus the copy's may not pass
  `DRILL_COLLECTION_LIMIT` (a new shared-tier cluster has the same 500 cap).
- Because the target is empty it inserts as `drill` does (one `insertMany` per collection), then **reads the
  target back and compares the sealed digest**. That comparison is the drill.
- It writes two rows to the **target's** `archive_events`, last: `restore` (the cause, the usual facts) and
  `drill` (`passed`, the fingerprint, `copyAt`). The restored log already holds every earlier row, so
  `archive log` in the moved world shows both. No fact names the cluster: the log is public. No schema change.
- A digest mismatch logs `restore` and a failed `drill`, prints the failure and exits 1; the runbook then drops
  the target database and never points the game at it.
- Output is the transcript's three lines. The refusals are worded in W4, in the archive's style (one plain
  sentence, the remedy in it, as *"The world must be stopped first."*): the target is not empty; the target
  cluster has no room; `--into` names no readable file.
Swapping `MONGODB_URI` first was the alternative. It needs no code, but it would run the row-by-row path (two
finds and an insert per row, for every row), prove no digest, and log only a restore.

**D6 — Runbooks live in `docs/deployment.md`, with the archive's.** Three are added under § *The archive's
copies* → *Runbooks*: *The bench on the box*, *The move*, *The budget*. `docs/testing.md` § *The soak lane* gains
the weekly entry; `docs/subsystems/archive.md` gains `--into` in the box tool's table. The plan is retired at the
sweep; the runbooks are not in it alone.

**D9 — Test mode on the live world: one variable that opens the sign-in alone and closes itself.**
The refusal of `AUTH_MODE=test` under `NODE_ENV=production` stays. It is lifted only when **all** of these hold
at boot, and otherwise the server throws as today, saying which is missing:
- `TEST_AUTH_TOKEN` is set and at least 32 characters;
- `BENCH_LOGIN_UNTIL` is set to a time in the future and **no more than three hours ahead**.
When lifted, in production:
- **Only `/auth/test-login` is mounted.** None of the other nineteen test routes exists (several take no token
  today, and `test-stage`, `test-purge` and `test-force-document` would be a hole in a live world).
  `TestAuthRoutes.setup` gains a second entry, `setupSignInOnly`, and `Server` calls one or the other.
- **The token is required** on every request to it (not "checked when set").
- **It mints ordinary players only:** a request that asks for `wizard`, `offices`, `committees`, `parcels`,
  `vacate`, `streamer`, `linked`, `accountAgeS`, `startLocation` or more than one character is answered 400.
- **It closes itself:** after `BENCH_LOGIN_UNTIL` the route answers 404, whether or not anyone restarts.
- **It is announced:** the boot log prints one loud line with the closing time, and repeats it when it closes.
`SAXONBERG_TEST_WORLD` is not set, so no `testharness` verb and no `@TestOnly` static appears. Real players sign
in with Google throughout. The two variables are written **into the box's `.env` by hand for the hour and never
into SSM**, so the next deploy erases them even if everything else is forgotten. Bots sign in over the public
HTTPS host (the secure cookie), with the token in `TEST_AUTH_TOKEN` in the tool's own environment, which the
harness already sends.

**D10 — `archive copy`: the nightly copy, on demand, from the box tool.**
`pnpm -C packages/server archive copy`. It needs `ARCHIVE_RECIPIENT`, `ARCHIVE_DIR` and `ARCHIVE_OFFBOX_URL` and
refuses without them; it refuses a public key that is not the log's newest re-key (the server's `key-mismatch`
rule, as a refusal here because a person is watching). It reads everything (`ArchiveStore.readAll`), seals to the
public key, lands on the box and off it, and logs a `copy` with the same facts as every other copy. It takes no
share and opens nothing. It runs with the world up or stopped; the move runs it stopped, so the copy is complete.
The body is `rekey`'s existing immediate copy, moved into one function both acts call. A failed landing is a
logged `copy` with `outcome: 'failed'`, a line saying so, and exit 1. `restore` and `drill` open the newest copy
on the box by default, which is now this one.

**D11 — The cluster's pen.** `packages/content/platform/content/ops/database/cluster.yaml`, kind `pen` (shipped
in-tree: any file under a directory named `ops`): *what* (the Atlas account, its project and the live cluster's
connection string), *unlocks* (reading, changing and deleting the live database from outside the game; the
tier and its bill), *kept* (the account's sign-in by the holder; the connection string in SSM and the box's
config), *checks* (the archive's log: a copy every night and a drill each month). It claims no title of its own,
so it is held through `/ops` by the Prime Minister's seat (N1). `OpsPaths` in `lib/paths.ts` lists the three
archive pens by name for their readers; this pen has no code reader, so it gets no constant.

**D12 — The drill's cadence is a docs line.** `docs/subsystems/archive.md` (*Who does what*, the Archivist's
row) and the drill's runbook say *monthly, and after every re-key*. `archive` already shows the last drill's
date to everyone. No reminder, no schedule and no "overdue" wording is built: each would be a new line a person
reads, and none was ruled.

**D7 — Regions are read in W0 and recorded in `docs/deployment.md`.** See W0.

**D8 — The blocking drive is a wire file that calls the same functions the tool calls.**
`packages/wire/tests/data-capacity.dirty.wire.test.ts` (`lint:drive-scripts`). It never exceeds ten players.

## Host placement

No field, mixin or class is added to any game host, so there is no P2 flag for the owner. The only placement
questions are files, answered in the substrate table. `Walls` and `BudgetVerdict` sit with `BenchRecord` in
`crowd.ts` rather than in the entry script so the drive and the tool compute them with one function.

## Convention conformance

- `props:` / `cast:`, Locations, the namespace axes, module scope, the import boundary, verbs on objects: **not
  touched** (no `src/mud`; the one content row is a `pen` document under `/ops`, shipped in-tree as its kind says).
- **Module categories:** none new. `tools/bench` and `tools/lib/soak-issue.sh` are tools; `runner/bench.ts` is a
  runner script; the rest are additions to existing harness files and one server script. No exported free helper
  in `src/mud`.
- **P3:** a refused way or a dead venue throws by name; `--into` refuses in words for each case; a missing budget
  is said, not passed silently; a failed storage read fails the run.
- **P4, P5:** no pack, no controller.
- **P6:** nothing is persisted in the game's database but the two `archive_events` rows the move writes
  (`reset: keep`; no new field; depends on no wiped collection). Reports are repo files.
- **P7:** nothing loads at boot; the venues and tiers files are read when the tool runs.
- **P19:** `--into` copies `drill`'s shape (batch insert, read back, digest) because the reason holds: an empty
  target and a digest to prove. It does not copy `drill`'s scratch database or its drop.
- **P21:** no cluster of members lands on a composition class.
- **P22:** no shim. `file_issue` moves; `tools/soak` sources it; nothing keeps the old name working.
- **P23:** no subtree rule.
- **P24:** the one new write path writes a whole database, only when it is empty, only with both shares, only
  with the world stopped.
- **P25:** no code table of offices, venues or institutions; venues and tiers are data files.
- **Gates:** `pnpm -C packages/server lint:family` (of note `lint:drive-scripts`, `lint:test-bootstrap`,
  `lint:schema`), `pnpm lint`, and `sh -n tools/bench tools/soak tools/lib/soak-issue.sh`.

## Waves

Each ends at a commit and is landable alone. Only one server `tsc` at a time on the box; ask the orchestrator
before any crowd run and say when it ends.

**W0 — Regions, and the facts the plan could not open.** (D7)
- Read the box's region: `aws lightsail get-instances` over every region if this machine holds credentials;
  otherwise from the box (`curl -s http://169.254.169.254/latest/meta-data/placement/availability-zone`).
- Read the current cluster's: resolve the SRV hosts of the worktree's `MONGODB_URI` and reverse-resolve an
  address (`ec2-…<region>.compute.amazonaws.com`). Never print the URI.
- Record both in `docs/deployment.md` (a *Regions* line in the TL;DR and in the Mongo policy section).
- **Stop and report if the current cluster is already in the box's region:** the requirements' premise (about
  100 ms because of distance) would be false, and that is a return to requirements. If the box is somewhere
  other than us-west-2, record it and go on: the requirements already say the new cluster goes where the box is.
  If neither can be read from here, record *unconfirmed* and leave it as step 0 of the move's runbook.
- *Commit:* `docs(deployment): the box's and the cluster's regions`.

> ⛔ **W0 DONE, 2026-12-10, and the build STOPPED here, as W0 says** (`2c757d96bc`). The box (`saxonberg-dev`,
> read with `aws lightsail get-instances`) is in **us-west-2a**. The Atlas M0 cluster, which the live box uses too
> (SSM's host equals this worktree's), is **also in us-west-2** (shard host `mtm-aws-uswest2-1-m0-21-…`, an EC2
> address in us-west-2). So the requirements' premise is false: the ~100 ms a round trip was measured by drives
> **on the dev machine** (a bare TCP connect from there takes ~43 ms), not from the box. The box's own round trip
> to the cluster has never been measured. N1–N3 were not corrected when the owner started `/build`; they stand as
> planned. W1–W6 wait on the owner's answer to the return to requirements.
>
> ⚖ **Owner, 2026-12-10: "Keep it; drill, not move."** W4 builds `archive copy` only (D10). D5 (`restore --into`) is
> **not built**; it goes to data-and-backups-slate as the tool for a future tier move. Drive step 6 is `archive drill`
> on step 5's copy (digests match, `drill passed` in `archive log`), then `look` in the lounge; step 7's restart reads
> step 1's state back from the same database. The runbook *The move* becomes *The first drill on the box*. W1–W3,
> W5, W6 unchanged.

**W1 — The crowd walks the venues.** (D2)
- First, by hand over the wire as a fresh character: reach the bar and the market from the arrival point; type
  `menu`, `order`, `buy`, `shelf consign` and `say` there. Write the ways. If a fresh arrival cannot reach the
  market or cannot pay, that is a finding about go-live content: record it in the Drive record and the MR, and
  stage what is missing with `hand()` in an owned test world only, saying so in the report's header.
- `packages/wire/fixtures/venues.json`; `VenueRoute`, `runVenueCrowd` and `BenchRecord`'s act counts in
  `crowd.ts`, reusing `timing`, `sampleLoop` and the arrival loop (factor the loop out of `runCrowd`; do not
  copy it). Export from `harness/index.ts`.
- *Acceptance:* a 3-player, 2-minute run on the worktree's world shows at least one successful `order` in the
  bar and one `buy` in the market, and a deliberately wrong way throws naming the venue. `crowd.wire.test.ts`
  still passes.
- *Commit:* `feat(wire): the crowd walks named go-live venues`.
- ✅ **W1 done (2026-12-10).** The hand walk: a fresh arrival reaches the bar (`go north`) and the market
  (`teleport terminus`, `go north`, `go west`, `go west` to Goodkin's hall for `bank open`, `go east`,
  `go southwest`), but **cannot do business**: no bank account or money, a bound phone (nothing to sell), and an
  empty rail in a restaged world. ⚖ **Owner, 2026-12-10: "Stage them on live."** So a venue line carries `stock`
  and `fund`, and a `BenchStager` stocks before arrivals and funds after them (a staging pause, not counted):
  `founderStager()` in a test world; on live the Prime Minister types the lines the tool prints (W2). **Decided
  here:** acts are **authored in the venue line** (`menu`, `order "gin-tonic"`; `buy mug`, `shelf consign mug
  --ask 4`, …), not discovered from `menu`'s first line, because the menu's first line (Martini) is unmakeable
  at this bar (lens 2: a venue is one line). `clone --count` caps at 20, so stock counts are ≤ 20. The arrival
  loop is factored out of `runCrowd` (`arriveOneAtATime`). Scratch 3 × 2 min: 60 commands, 722 round trips (the
  idle world's NPCs count, as the plan's risk says), three orders served, three buys and three consigns. A wrong
  way throws `bench: the way to bar was refused at \`go nowhere\`: locomotion-gate-failed`. ⚠ `crowd.wire.test.ts`
  failed once, at its closing `config` restore (founder timeout), on a world reused through an hour of
  exploration; re-run on a fresh world with W2's check.

**W2 — The bench and its report.** (D1, D3)
- `storageSnapshot()` in `world.ts`; the `/stats.db` deltas and the pool sampler in `runVenueCrowd`;
  `tiers.json`; `Walls`; the report writer and reader; `runner/bench.ts`; `tools/bench` (flags `--venues`,
  `--players`, `--minutes` only); `ops/bench/README.md` (two lines: what the files are).
- *Acceptance:* `WIRE_BOOT=1 BENCH_DIR=<scratch> tools/bench --players 10 --minutes 3` prints the transcript's
  shape with every number present and non-zero and writes a report the reader parses back to the same record.
- *Commit:* `feat(tools): tools/bench — the report and the walls`.
- ✅ **W2 + W3 done together (2026-12-10)** — they share `crowd.ts`, so one commit. `tools/bench` (bash, `--help`
  is its header) runs `src/runner/bench.ts` with the server's `tsx`; the runner imports `harness/crowd` and
  `harness/world` directly because `harness/index.ts` pulls in vitest. `storageSnapshot()` reads `$collStats`
  per collection (it **works on M0**) and falls back to `db.stats()`. Fresh-world 10 × 3: 174 commands, 2,913
  round trips, 0.77 ops a player-second, ~965 KB a player-hour, pool wall ~29, M0 wall ~129, look p95 5.6 s at
  load 16. **Decided here:** (1) *next lever* never names lever 1, *put the database next to the box*, because W0
  found it already true; a lowest pool or ops wall names *cache hot reads*. (2) An **operator stager** prints
  one `;`-joined line for the Prime Minister to type (the clones at the bar, then the `reserve override`s once
  the market's bots have opened their accounts) and waits for Enter; the pause is not counted. (3) A command
  **unanswered** in the harness's 30 s is counted `unanswered` and that player leaves (a late answer would be
  read as its next command's), with one report line, printed only when it happens; the run fails only if
  everyone leaves. Found when a `buy bowl` went unanswered at load 16. (4) `--budget` defaults to 10 × 10;
  `BENCH_PLANT` (drive only) types a command after every act without counting it. (5) The weekly entry runs
  after `pass` in the same background job, only when no commit waits; its yield loop is `run_yielding`,
  factored out of `run_world`. `tools/soak --dry-run` and `--status` were run against a scratch state. The pure
  functions were checked on the recorded report (+30 % round trips → exit 3 with the planted key named); the
  end-to-end W3 run on the tool is drive steps 3–4.

**W3 — The budget and the weekly run.** (D4)
- `BudgetVerdict`; `--budget`; `ops/bench/budget` (absent until live step 3; the tool says so);
  `tools/lib/soak-issue.sh` (moved); the weekly entry and the factored yield loop in `tools/soak`; `--status`
  prints the bench's last stamp.
- *Acceptance:* with a stub `SOAK_GLAB`, a budget pointed at a scratch report and a planted route (one extra
  reading command after every act), `--budget` exits 3, names the planted read as the top mover and drafts the
  issue; an unplanted re-run exits 0. `tools/soak --dry-run` lists the weekly run as due when the stamp is old.
- *Commit:* `feat(soak): the weekly bench budget`.

**W4 — The copy and the move.** (D5, D10)
- `scripts/archive.ts`: `copyNow` factored out of `rekey`; the `copy` act; `parse` takes `--into`; `restore`
  branches; the target connector joins `ToolContext` beside `connect`. The header comment and `acts` list gain
  `copy`.
- Unit tests in `scripts/__tests__/archive-tool.test.ts`: `copy` lands and logs, refuses unconfigured and on a
  key that is not the log's; `rekey`'s line unchanged; the three `--into` refusals; the world-up refusal still
  first; both rows written to the target and none to the source; a mismatch logs a failed drill; the plain
  `restore` unchanged.
- *Acceptance:* the unit file passes; the archive drive's restore and re-key steps pass untouched.
- *Commit:* `feat(archive): copy on demand; restore --into — the move is the drill`.
- ✅ **W4 done (`e1cb9b21d1`, by a delegated agent):** `copy` only, per the owner's ruling. `copyNow` is shared with
  `rekey` (its line byte for byte). Refusals: missing env names what is missing; no key → *make one with
  `archive keygen`*; a key not the log's newest names the newest re-key's public key. 20/20 unit tests.

**W5 — The bench sign-in.** (D9)
- `Server.ts`: the boot check as D9 words it. `TestAuthRoutes.ts`: `setupSignInOnly` (token required, grants
  refused, closes at the time). The three doc comments that state the three-gate rule now state the exception.
- Unit tests beside `services/auth/`: production with test mode and nothing else throws; a short token throws; a
  time more than three hours ahead or in the past throws; lifted, `/auth/test-login` answers and
  `/auth/test-clock` and `/auth/test-stage` are 404; no token is 401; a `wizard: true` body is 400; after the
  time the route is 404. Outside production every existing route is mounted exactly as before.
- *Acceptance:* those tests; `pnpm wire` on one existing file still signs in (the ordinary path is untouched).
- *Commit:* `feat(auth): the bench sign-in — test login alone, in production, for an hour`.
- ✅ **W5 done (`3b95d9baa7`, by a delegated agent):** `TestAuthRoutes.benchWindow(env, now)` decides at boot (null
  outside production; throws naming every problem); `setupSignInOnly` mounts one route; a wrong token is 401 in
  the bench; refused fields are refused whenever present; after the time an explicit JSON 404 and a log line.
  32/32 auth tests; server `tsc` clean. Its test named `/world/lounge` (`lint:test-content`); now `/test/somewhere`.

**W6 — The drive, the pen and the runbooks.** (D6, D8, D11, D12)
- `packages/wire/tests/data-capacity.dirty.wire.test.ts`, the seven steps (below).
- `packages/content/platform/content/ops/database/cluster.yaml`. Check `ls /ops/database` lists it and a
  non-holder's `cat` is refused (the archive drive's step 7 is the pattern); `lint:content-refs` and
  `lint:document-kinds` pass.
- The three runbooks in `docs/deployment.md`; `docs/testing.md` (the weekly entry); `docs/subsystems/archive.md`
  (`copy`, `--into`, the cadence line); `docs/subsystems/access.md` § `/ops` and `document-store.md` (four pens,
  not three).
- *Commit:* `test(data-capacity): the blocking drive; the cluster's pen; the bench, move and budget runbooks`.
- ✅ **W6 written (2026-12-10).** The drive per the owner's *drill, not move*: step 6 is `archive drill` on step
  5's copy; step 7 reads back a bar regular **where they stood** (Dave's Bar keeps no tab: a drink is set
  down unpaid, and the bar bots are never funded) and a market seller who `shelf reclaim`s a consigned mug.
  The pen says *us-west-2, beside the box*. Runbooks in `deployment.md`: *A copy now*, the drill's cadence
  (with the 490-collection headroom: 364 of 500 on 2026-12-10), *The bench on the box* (with the Prime
  Minister's two typed lines), *The first drill on the box*, *The budget*. `founderStager` opens the founder
  with no committee (`lint:wire-content`'s ceiling held).

**The runbooks' content (written into `docs/deployment.md` in W6).**

*The bench on the box* (the owner's act; in the quiet hour before the wipe):
1. Ask the orchestrator for the box. Announce the hour **and the two restarts**.
2. On the box, make the secret and the closing time, and write them to the box's env file only:
   ```bash
   T=$(openssl rand -hex 32); U=$(date -u -d '+2 hours' +%Y-%m-%dT%H:%M:%SZ)
   printf 'AUTH_MODE=test\nTEST_AUTH_TOKEN=%s\nBENCH_LOGIN_UNTIL=%s\n' "$T" "$U" | sudo tee -a /srv/saxonberg/.env >/dev/null
   sudo systemctl restart saxonberg
   journalctl -u saxonberg -n 50 | grep 'bench sign-in'      # the announcement, with the closing time
   ```
   Never put these three in SSM. Do not deploy during the hour: a deploy re-renders `.env` and closes the door.
3. Load the env and run, over the public host:
   ```bash
   cd /srv/saxonberg && set -a && . ./.env && set +a
   BENCH_WHERE="live box" BENCH_TIER=M0 BENCH_REGION=<W0's> WIRE_SERVER_URL=https://mud.panterasbox.com tools/bench
   ```
4. Read the report before the wipe.
5. **Close it** (the last step, whatever happened above):
   ```bash
   sudo sed -i '/^AUTH_MODE=test$/d; /^TEST_AUTH_TOKEN=/d; /^BENCH_LOGIN_UNTIL=/d' /srv/saxonberg/.env
   sudo systemctl restart saxonberg
   curl -s -o /dev/null -w '%{http_code}\n' -X POST https://mud.panterasbox.com/auth/test-login   # expect 404
   journalctl -u saxonberg -n 80 | grep -c 'bench sign-in'                                         # expect 0 since this boot
   grep -c 'AUTH_MODE\|TEST_AUTH_TOKEN\|BENCH_LOGIN_UNTIL' /srv/saxonberg/.env                     # expect 0
   ```
6. Note whether each stop was clean (the 30 s shutdown save). Carry `ops/bench/<date>.md` into a docs MR with the
   tier decision and its numbers written under it.

*The move* (the Prime Minister, with the Archivist's share brought to the box; one announced window):
0. Confirm the two regions (W0). Read the newest copy's size and the box's free memory: a copy is opened whole
   in memory. If it does not fit, stop; do not improvise.
1. Create the cluster on the tier the bench called for, in the box's region. A free cluster is one per Atlas
   project, so a second free cluster means a new project. Allow the box's address. Write its connection string,
   with the database name, to a file on the box (0600).
2. Announce. `sudo systemctl stop saxonberg`.
3. `pnpm -C packages/server archive copy`. The line says *on the box and off it*.
4. `pnpm -C packages/server archive restore "<cause>" --shares pm.share archivist.share --into <file>`. All three
   lines, digests matching: this is the drill. On a failure: drop the target database, start the world on the old
   one, stop here.
5. Set `/saxonberg/dev/MONGODB_URI` (and the database name if it changed) in SSM, **deploy** so the box's `.env`
   is rendered, and check the value **on the box**. Remove the file from step 1.
6. `sudo systemctl start saxonberg`. `archive log` shows the copy, the restore and the drill. `look` in the
   lounge. (To run the confirm bench now, add the three lines of *The bench on the box* step 2 before this start,
   and close as its step 5 says: one restart saved.)
7. Leave the old database untouched. Going back is pointing the two parameters back and deploying. Dropping it
   is the owner's call, later. Update the cluster's pen if what it says changed.

*The budget:* run the confirm bench (`--players 10 --minutes 10`, by *The bench on the box*) on the moved database; commit its report and
`ops/bench/budget` naming it; the lane takes it from the next pass. Changing the budget later is the same commit.

## Reachability wiring

No game capability is added, so the five links reduce to: can each tool be reached, and does each fail loudly.

| capability | entry | data it needs | loaded when | fails how |
|---|---|---|---|---|
| the bench | `tools/bench` (executable) | `venues.json`, `tiers.json`, a world's URL, the database env for growth | at run | exits non-zero naming what is missing (no world, no env, an unknown venue) |
| the budget | `tools/bench --budget`; `tools/soak`'s pass | `ops/bench/budget` → a report with its `json` block | at run | no budget: said, exit 0; an unreadable report: exit 2 |
| the weekly run | `tools/soak --watch` (the lane's pane) | `.soak/bench.last` | each pass | no watcher means no run, as for every soak file; `--status` shows the stamp |
| the move | `pnpm -C packages/server archive restore … --into` | a copy, two shares, the target file | at run | a refusal line and exit 1 |
| the copy | `pnpm -C packages/server archive copy` | the public key, the box directory, the off-box address | at run | a refusal line, or a logged failed copy, and exit 1 |
| the bench sign-in | `/auth/test-login`, production | the token and the closing time in the box's `.env` | at boot | the server throws naming what is missing; the route is 404 after the time |
| the cluster's pen | `cat /ops/database/cluster` | the platform pack's row | at pack install | not listed by `ls /ops/database` |

## Acceptance-criteria coverage

| criterion | waves | proved by |
|---|---|---|
| the three numbers and each wall from one report | W1, W2 | drive 1, 2 |
| the live database in the box's region on the report's tier, recorded | W0, W4, W5, W6 | live steps 1 and 2 by the runbooks |
| `archive log` shows the move as a restore and a drill; the world runs on it | W4, W6 | drive 5, 6, 7; live step 2 |
| a 20 % rise gets a soak issue within a week | W3 | drive 3, 4; the lane after merge |
| repeatable from the runbooks alone | W6 | the runbooks; drive 5–6 follow *The move*'s steps 2–6 |

Unmapped: nothing.

## Test and gate strategy

**The blocking drive** (`data-capacity.dirty.wire.test.ts`; owned world; every step staged; about 30 minutes, of
which 19 are crowd time):

| step | pace | what runs | the check, and how it is made to fail once (B2) |
|---|---|---|---|
| 1 | short | `runVenueCrowd` 10 × 10 through the three venues; the report written to a scratch `BENCH_DIR` | every number non-zero; each venue shows a successful `say`, the bar an `order`, the market a `buy`. Fail: a venue with a wrong way |
| 2 | instant | `Walls` recomputed from the report's own numbers; again with a tier table whose cap is 10 | equal to the report's, the response and storage walls included; the planted wall is `10 / r`. Fail: a cap the function ignores |
| 3 | short | a 10 × 3 run recorded as the scratch budget; a 10 × 3 run on the planted route | exit 3, the planted read named, the stub holds the issue's title. Fail: the limit set to 1000 |
| 4 | short | a 10 × 3 run, unplanted | within 20 % of the scratch budget, exit 0 |
| 5 | short | `archive keygen` in the fixture (as the archive drive does); stop the world; `archive copy` | the line; one more copy on the box and in the stand-in; with `ARCHIVE_RECIPIENT` unset, a refusal and no copy. Fail: the stand-in pre-filled so the landing is refused |
| 6 | short | **drop the worktree's own database**; `restore … --into` a file naming the same cluster and database; start | the three lines; `archive log` has the copy, the restore and the drill; `look` in the lounge. Fail: one row altered in the target before the read-back, in the unit test |
| 7 | instant | restart | the character, the bar tab and the market consignment made in step 1 read back |

The bench sign-in (D9) is proved by W5's unit tests, not the drive: a wire world is not a production boot, and
making one would put a production-mode server on this box's dev cluster.

Step 6 uses the worktree's own database, emptied, as the "scratch cluster": this machine has no local Mongo, a
second database would break *one worktree, one database* and the wire runner refuses one, and `--into` treats
any URI alike. What it cannot prove is a second cluster's network and limits; the live move does.

**Unit:** `archive-tool.test.ts` for `copy` and `--into`; the auth tests of W5. The walls and the verdict are proved in drive steps 2–4 (the wire
package has no unit lane; they are pure and the same functions the tool calls).

**Soak drive:** the weekly budget run. **Live steps:** the three in the requirements, by the runbooks.

**No browser walk:** the build has no screen and no verb (B3 n/a; say so on the MR).

**The suite:** `pnpm test` once at code-complete and once at `/finalize`. Between: `pnpm test:near`, the archive
unit file, the lints. Before each crowd run, one sentence on what it could catch.

## Time to merge

| item | estimate | note |
|---|---|---|
| W0 | 0.5 h | reads and one docs commit |
| W1 | 3–4 h | the hand walk of the market is the unknown |
| W2 | 3 h | |
| W3 | 3 h | shell in `tools/soak`; proven with a stub |
| W4 | 3 h | the copy and the move |
| W5 | 3 h | the bench sign-in and its tests; the one wave that needs a server `tsc` |
| W6 | 3–4 h | the drive file, the pen and three runbooks |
| the blocking drive | 0.5 h a run; plan for 3 runs | never more than ten players; ask for the box |
| the full suite | 2 × ~15 min | code-complete and `/finalize` |
| review | the owner's | N1–N3 are the open questions |
| **to an open MR** | **about 2.5 working days** | |
| after merge | live steps 1–3, two or three windows | each bench window is two restarts; step 2 needs both holders |

### Time to merge — ledger (updated 2026-12-10 20:00)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| `lint:family` (re-run) | — | 35–45 min | the first run got through 95 of 132 gates in 30 min at load ~24 |
| open the MR | lint:family green | 5 min | |
| the blocking drive (7 steps) | the MR open; one world | 60–75 min | a cold boot ~10 min; step 1 is 10 min of crowd plus arrivals; steps 3–4 are four 3-minute runs; a 10 × 3 took 13 min at load 16 |
| `/finalize`: the suite | review done | ~15–45 min | the suite at this load |
master 01fba61a92..c6986ef84f: brings compact-law rows (laws of nature, rules), the House Rules Act and the lounge's
  `content/law/house-rules.yaml` (+ a pack dependency → `pnpm install`), `tools/source-fingerprint`
  · drive: untouched — law documents change no verb, place or row the bench walks; the drive had not run yet anyway
  · suite: at /finalize · cost: 0 min
→ ≈ 2 h to a reviewed MR with a drive record, then the owner's review and `/finalize`. Risk: load over 20 slows every crowd step (answers past 30 s now count as *unanswered* rather than failing).

## Risks and opens

- ⚠⚠ **The bench hour opens an auth bypass on the public host.** For up to three hours, anyone holding the token
  can mint ordinary accounts and characters on the live world without Google. What bounds it: the token (32
  random bytes, made on the box, alive for the hour, never in SSM); sign-in only (no test route that stages,
  purges, moves the clock or grants office is mounted); no grants (a request asking for one is refused); a closing
  time the server enforces by itself; a deploy erases it; the runbook's last step removes it and checks for 404.
  What it does not bound: a leaked token mints accounts without limit until the time, past automod's new-account
  breaker only as fast as that breaker allows; and the three doc comments that promised *never in production*
  now carry an exception that a later edit could widen. The unit tests of W5 are the fence.
- **Bench bots are accounts in the live polity for an hour.** They hold no office and no tenure, and the wipe
  takes them; anything that counts accounts in that hour (who is online, the front page, the ticker's *players
  online*) counts thirty bots.
- **All thirty bots arrive from one address** (the box's). A network-level limit or ban rule keyed on address
  would see one very busy address. W1 reads moderation's network rules before the first crowd run.
- **The response wall is a straight line through two points.** Response time does not grow linearly with
  players; it turns up sharply at the pool wall. Below the benched size the line is fair; far above it, it
  flatters. The report prints both points.
- **`archive copy` with the world up** copies a moving database (as every nightly copy does). The move runs it
  stopped; the runbook says so.
- **A fresh arrival may not reach the market** (no carrier) or may not afford to buy. W1 finds out first.
- **The budget crosses environments.** It is recorded from the live world and compared weekly in a fresh soak
  world. Ratios cancel latency, not world state (the live world's residents and history). If the first weekly run
  on unchanged code is more than about 10 % from the budget, the budget must come from a soak-world run instead;
  that is a requirements question (live step 3 says otherwise). Drive step 4 only proves same-environment.
- **Short runs are noisy.** Three-minute runs in the drive are mostly arrival. If step 4 cannot hold 20 %,
  lengthen steps 3–4 to ten minutes each (still ten players) and record it.
- **Collection stats on a shared tier.** `collStats` and `dbStats` are believed allowed on M0 and Flex; W2's
  first run on the dev cluster proves it. If refused, growth falls back to the total from `dbStats` alone and the
  breakdown line says so.
- **The copy in memory.** A copy near the free tier's 512 MB may not open on the box. The move's step 0 checks;
  streaming is the archive's own deferred item.
- **The free tier's regions.** Whether a free or Flex cluster can be created in the box's region is checked when
  it is created; if not, the tier decision changes and goes back to the owner.
- **The idle world is in the numbers.** NPC work counts toward operations a player-second, so small crowds read
  high. The report prints players and minutes beside every ratio; the walls are honest only near the benched size.
- **`tools/soak` is the lane.** A shell slip there stops every soak. W3 runs `sh -n`, `--dry-run` and `--status`
  before its commit, and the merge re-runs the canary.

## Deferred seams

- A reminder or an *overdue* line for the monthly drill: not built (D12); it would be new surface on `archive`.
- A sign-in for bots that is not test mode at all (so the bench needs no restart): not built; go-live-slate if
  the bench becomes routine on the live world.
- Which lever is built next (caching, batching, debouncing) and the unclean shutdown under load →
  [db-performance-slate](../slates/tech-debt/db-performance-slate.md).
- Streaming copies → archive.md's pitfall, db-performance-slate.
- Local Mongo per worktree → data-and-backups-slate § 5a C.

## Critical files

- `packages/wire/src/harness/crowd.ts`, `session.ts`, `world.ts`, `index.ts`; `packages/wire/src/runner/boot.ts`
- `packages/wire/tests/db-performance.wire.test.ts` (how `/stats.db` is read), `archive.dirty.wire.test.ts` (the
  fixture, `testharness archive-night`, `runArchiveTool`), `crowd.wire.test.ts`
- `packages/server/scripts/archive.ts`, `scripts/__tests__/archive-tool.test.ts`
- `packages/server/src/services/Server.ts` (line 147), `services/auth/TestAuthRoutes.ts`, `backend/TestHooks.ts`
- `packages/content/platform/content/ops/archive/bucket.yaml`, `content/kinds/pen.yaml`, `docs/subsystems/access.md` § `/ops`
- `packages/server/src/backend/PersistenceManager.ts` (`stats()`), `packages/server/src/services/Server.ts` (`/stats`)
- `tools/soak`, `tools/lib/suite-lock.sh`, `tools/db-orphans`
- `docs/deployment.md` (§ the Mongo policy, § the archive's copies), `docs/testing.md` (§ the soak lane),
  `docs/subsystems/archive.md`, `docs/orchestration.md`
- `packages/content/saxonberg-lounge/content/world/lounge/place/`, `packages/content/terminus/content/world/terminus/city/market/`

## Drive record

*(appended at build time)*
