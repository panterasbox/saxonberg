# Data and capacity: the bench, hosting and the first drill — requirements

**Kind:** infra.
**Leads from:** kernel (tools and operations). The first consumer is the live world: the bench measures it, and build
0b's first live mint is the first thing that waits on the result.
**Scope estimate:** about 6 waves, a 7-step blocking drive, and 3 live steps after merge with the owner present. One row
is added to the platform pack (the cluster's pen under `/ops`); no other pack is touched. No shared game mechanism
changes; the database a world talks to changes, by configuration.

The live world talks to a database about 100 ms away, at about 6 round trips per command. Thirty active players already
saturate the connection pool, and the free tier's 100 operations per second is the next wall. Nobody has measured what
an hour of real play costs. This build measures it (**the bench**), moves the database next to the box on the tier the
numbers call for (**hosting**), and proves the archive by doing the move **as a restore drill**. Build 0b's first live
mint waits on hosting and a passed drill. Seeded by [data-and-backups-slate](../slates/platform/data-and-backups-slate.md)
§ 5, § 5a and § 6, and the go-live slate's *Data, backups and capacity* row. The reuse ledger is that slate's
§ *Reuse ledger for the plan (the bench and hosting)*.

## What this is

- **The bench** is a measured hour of ordinary play by a bot crowd: people arriving in the lounge, drinking and talking in
  Dave's Bar, buying and selling in the market. It produces three numbers and a list of walls:
  - **KB per player-hour:** how fast the database grows from play;
  - **operations per player-second:** how hard play leans on the database;
  - **the walls:** the number of concurrent players at which each limit arrives (the connection pool, the tier's
    operation cap, response time, storage).
- **Hosting** is the decision of where the live database runs: Atlas (ruled 2026-12-05, § 5a), in the box's own AWS
  region, on the tier the bench calls for.
- **The drill** is the archive's restore, done for real: a fresh encrypted copy, opened with the two shares,
  restored into the new cluster and checked against its digests. Here the move to the new cluster **is** the drill
  (owner, 2026-12-09).
- **The budget** is the bench's numbers kept as a standing limit. The soak lane re-runs a short crowd weekly and fails
  loudly when either number rises more than 20 % (owner, 2026-12-09).

It touches every system that writes to the database, but changes none of them. It is measurement and operations.

## What already exists

- **The archive** (MR !799, [archive.md](../subsystems/archive.md)):
  - nightly encrypted copies, and the Archivist and Prime Minister shares;
  - `drill`, which restores into a scratch database and compares digests;
  - `restore`, which inserts only missing rows and refuses while the world answers;
  - the `/ops` runbooks.
  The drill has never been run against a production-shaped database, and nothing decides how often it runs.
- **The bot crowd:** a wire harness that brings thirty ordinary players into the plaza, measures greetings and
  round-trips, and samples the server's own loop. A soak-only timing variant exists. It walks the test scaffold, not
  go-live content.
- **The db-performance measurements** (2026-11-19, 2026-12-05): 5.6–6.1 round trips per command, the pool waits, the
  top operations, a shutdown save that ran past 30 s under load, and characters' saved records growing with use.
- **The soak lane and the orchestrator:** a standing load log and a cost table, and soak issues filed on failure.
- **Deployment** ([deployment.md](../deployment.md)): one Lightsail box (the dev box, which is also the live public
  instance), Atlas M0, and secrets in SSM.

Therefore what is genuinely new here is:
- a crowd that plays the go-live venues instead of the plaza;
- a report of the three numbers and the walls;
- the budget check;
- one operations act: the move, done as the first drill, with the runbook that makes it repeatable.

## Goals

- **The cost of play is a measured number,** read off a report, not estimated: KB per player-hour, operations per
  player-second, and the player count at each wall, for the go-live venues.
- **The live database runs in the box's region** on the tier the bench calls for, and the game answers a command without
  the 100 ms per round trip.
- **The archive is proven to restore:** the live world runs on a database that was restored from its own encrypted copy,
  digests checked.
- **A build that makes play cost more is caught:** the weekly budget check fails loudly before players feel it.
- **The tier decision is written down with its numbers,** so the next tier change is a reading, not a conversation.

## Non-goals

- **The immutable prod box** (the Docker image box in deployment.md's forward plan) → go-live-slate, its own row. The
  move targets the box that serves players today.
- **Caching, batching and debouncing** (the levers after hosting, § 5) → db-performance-slate. The bench names which one
  is next; it does not build it.
- **The unclean shutdown under load** (the save that ran past 30 s) → db-performance-slate, as a data-loss item. This
  build's bench records whether it still happens and does not fix it.
- **Integrity** (chained ledgers, published heads), **carry-over** and **the federated Record** → data-and-backups-slate
  §§ 3, 4 and 8, unchanged.
- **Off-box copies** (open question 2) → data-and-backups-slate, unchanged.
- **Self-hosted Mongo** → nowhere, deliberately (ruled: Atlas).
- **Local Mongo for dev worktrees** → data-and-backups-slate § 5a C (supported by a connection string already; not
  built here).

## Placement

- **Kernel tooling and operations;** no pack. A private copy of the game wants the bench too: anyone running a world needs
  to know what it costs.
- The bot crowd's go-live route is **test-world staging**. It walks shipped venues the way a person does, so a second
  venue needs no code, only a line naming it.
- The runbook lives with the archive's runbooks under `/ops`.

## Collisions

- **The live world and anyone playing in it.** The bench runs on the live box (owner, 2026-12-09), so it runs in a quiet
  hour, announced, and just before the nightly wipe, which takes its rows. The move is one announced downtime window.
- **Dave's Bar, the lounge and the market.** Their staff and stock serve the crowd, so a bench hour drains the bar's
  stock and the market's shelves. The bench reads its numbers before the wipe restores them.
- **The archive's offices.** The move needs the Prime Minister's and the Archivist's shares, so both holders are
  present for it.
- **The 500-collection cap.** A drill makes one scratch collection per copied collection. The new cluster starts empty,
  so the move restores into it directly, not into a scratch database.
- **Build 0b,** which waits on this. The other go-live builds in flight are code builds; this one touches none of their
  files.

## The surface

**The command sheet:** none in the game. The verbs this uses already ship: `archive drill`, `archive restore` and
`archive log`. Two additions to the archive's box tool (owner, 2026-12-10):

| act | does |
|---|---|
| `archive copy` | makes a full encrypted copy now, lands it on the box and off it as the nightly copy does, and logs a `copy`. It needs no share: the box seals to the public key. |
| `archive restore … --into <new cluster>` | restores a copy into an empty database somewhere else, checks the digests, and logs a `restore` and a `drill`. |

**How a person gets it:** the bench and the budget check are box tools, run by an operator on the box or by the soak
lane. The move is run by the Prime Minister (`copy`, then `restore --into` with both shares) and logged by the archive.
For the bench hour the live world is restarted in test mode so the bots can sign in, and restarted back afterwards
(owner, 2026-12-10); the runbook carries both restarts and the check that the test sign-in is gone.

**The transcript.** The bench's report, as an operator reads it:

```
$ tools/bench --venues lounge,bar,market --players 30 --minutes 60
bench 2026-12-10 03:10 · live box · Atlas M0 (us-west-2?) · 30 players · 60 min · go-live content
  commands        14,400   (8.0 a player-minute)
  db operations   87,800   6.1 a command · 0.81 a player-second
  growth          1.9 MB   65 KB a player-hour   (documents 41 · transcripts 12 · holder_snapshots 9 · other 3)
  response p50/p95   look 0.4/2.1 s · say 0.2/0.6 s · buy 0.9/3.8 s
  pool waits      12 (peak 31 waiting at 24)
  server loop     max stall 180 ms
walls (at these ratios)
  connection pool   ~40 players   (24 connections, 0.81 ops/player-s, ~100 ms a round trip, burst ×7)
  M0 ops cap        ~120 players  (100 ops/s)
  Flex ops cap      ~620 players  (500 ops/s)
  response          ~28 players   (look p95 passes 2 s)
  storage (512 MB)  ~3,100 player-hours   (310 MB used)
next lever: put the database next to the box (the pool wall moves to ~2,000 at 2 ms)
recorded: ops/bench/2026-12-10.md · budget unchanged
```

The budget check, when a build makes play cost more:

```
$ tools/bench --budget
budget  ops a player-second 0.81 → 1.05 (+30 %) ✗ over the 20 % limit
        KB a player-hour    65 → 68 (+5 %) ✓
top movers: find transcripts +4,100 · save documents +900
→ soak issue filed: "bench budget: ops/player-second +30 % since 2026-12-10"
```

The move, as the runbook reads to the Prime Minister:

```
$ archive copy
  copy 2026-12-11 03:12 · 412 collections · 1.2 GB · on the box and off it · logged
$ archive restore "move to us-west-2 (data-capacity)" --shares <pm> <archivist> --into <new cluster>
  copy 2026-12-11 03:12 · 412 collections · 1.2 GB · digest ✓
  restored 412 collections · 3,904,118 rows · digests match ✓
  logged: restore · drill (the move)
then: point the game at the new cluster · start · `archive log` shows both lines
```

**What others see.** Players see an announcement of the bench hour and of the move's window, through the existing
broadcast or a notice. The bench hour begins and ends with a restart of the live world (into test mode and back).
During the bench they see bots in the lounge, bar and market. After the move, nothing changes but faster responses.

**Names.** *the bench*, *the budget*, *the walls*, *the move*. Each is used in the runbook and the report as written
here.

**Defaults and settings.**
- **Budget limit:** a 20 % rise in either number. It is a setting the soak lane reads.
- **Bench defaults:** 30 players, 60 minutes, the three venues.
- **The bots' pace:** each bot types a command every 5–10 seconds, randomized (owner, 2026-12-10).
- **The response wall:** the player count at which `look`'s 95th percentile passes 2 seconds.
- **The budget:** the report named by a one-line pointer file. A commit to that file sets it; there is no flag.
- **The weekly check:** 10 players for 10 minutes.

**Costs and who may.**
- The bench on the live box is run by the owner or by the orchestrator with the owner's word, in a quiet hour.
- The tier's monthly cost is the bench's verdict. Free stays free; Flex is about $8–30 a month.
- The move needs both shares. `archive copy` needs none.
- The Atlas account and the new cluster's connection string are a pen under `/ops`, held by the owner.
- The test-mode restart of the live world is the owner's act, by the runbook, for the bench hour only.

**What happens on its own.** The weekly budget run in the soak lane (it files an issue, and never blocks a merge).

**The law's notes.** The Archivist's office (archive build): *"keeps the copies; runs drills; never restores"*. The move
is a restore, so the Prime Minister runs it, and the Archivist keeps it as the drill of record. The drill's **cadence**
is not set by the law; it is ruled below (monthly, and after every re-key).

**The author's surface:** a venue is added to the bench by naming it. No code.

**Who carries it:** none. No body or person gains state.

**The examples it ships:** the bench's three venues, each with its story:
- **the lounge:** where every player arrives, so every login's reads;
- **Dave's Bar:** the reference venue, with talk, orders and tabs;
- **the market:** money, title and stock, the write-heavy path that the 2026-12-05 drive found slowest.

Lens 1: what a world costs is derivable from what its people do.

**The screen:** none.

## Surface decisions

- ⚖ **The move is the drill** (owner, 2026-12-09). One act proves the archive restores and fills the new cluster.
- ⚖ **The bench runs on the live box** (owner, 2026-12-09), in a quiet, announced hour just before the nightly wipe, so
  its rows go with the wipe.
- ⚖ **The budget is enforced and loud** (owner, 2026-12-09): weekly, a 20 % limit, a soak issue, never a merge block.
- ⚖ **Atlas, portable, in the box's region; the tier follows the bench** (owner, 2026-12-05, § 5a).
- **The region:** the owner believes both the box and the usual AWS home are **us-west-2** (2026-12-09, *"I might be wrong"*). The plan's grounding confirms the box's and the current Atlas cluster's regions from the box and from Atlas before anything moves; if the box is elsewhere, the new cluster goes where the box is.
- ⚖ **The drill's cadence** (owner, 2026-12-10): monthly by the Archivist, plus after every re-key. *Lens 7: a duty the
  office can be judged on needs a date.* `archive` already shows when the last drill ran; nothing reminds.
- ⚖ **The live world runs in test mode for the bench hour** (owner, 2026-12-10), so the bots sign in as ordinary
  players and are seen. The server's refusal of test mode in production stays the default; the way through needs a
  secret, is announced when the server starts, closes itself, and is undone by the runbook's last step.
- ⚖ **The bots' pace** (owner, 2026-12-10): a command every 5–10 seconds, randomized.
- ⚖ **`archive copy`** (owner, 2026-12-10): a full encrypted copy on demand. The move is announce → stop the world →
  copy → restore into the new cluster (the drill) → point the game at it → start, so nothing played is left behind.
- ⚖ **The walls and the report** (owner, 2026-12-10): a response wall at `look` p95 2 s; the pool line prints the
  measured burst; the storage line shows what is already used; the *next lever* line uses the slate's § 5 lever names.
- ⚖ **The budget is set by a commit** to its pointer file (owner, 2026-12-10). No flag.
- ⚖ **The restore-into refusals** are worded by the build, in the archive's style (owner, 2026-12-10).
- ⚖ **The cluster is a pen** (owner, 2026-12-10): the Atlas account and the new cluster's connection string are
  written down under `/ops`, held by the owner.

- ⚖ **Drill, not move** (owner, 2026-12-10, after W0): the box and the Atlas cluster are **both already in
  us-west-2**; the ~100 ms was measured from the dev machine, not the box. So hosting is no longer a move: the live
  bench measures the box's own round trip, and the tier follows it. The drill gating 0b is `archive drill` on the box,
  monthly and after every re-key. `archive copy` is still built. `restore --into` is **not** built here unless the
  bench calls for a new cluster; it goes to data-and-backups-slate. Blocking drive step 6 becomes the drill on step 5's
  copy, and live step 2 becomes *the first drill on the box* (and the tier change if the bench calls for one).

- ⚖ **No confirm bench** (owner, 2026-12-10): with nothing moved, the live bench's report is the budget. Live step 3
  is retired; live step 1's report is committed as `ops/bench/budget`.

## Lens pass

- **1 Pedagogy.** The cost of a world is derived from what its people do, shown as a report anyone can read.
- **2 Creative expression.** A venue joins the bench by name. A private copy of the game benches itself with the same
  tool.
- **3a Immersion.** Bots in the bar for an hour. The bench hour is announced and falls in the quiet hours before the
  wipe. **3b Participation:** none.
- **4 Values.** None decided here beyond the owner's rulings above.
- **5 Continuity.** The Record survives a move of host, proven by a restore, and the move can be repeated from the
  runbook. This is the portability ruling made real.
- **6 Economy.** The tier's bill is set by measured play. Free for as long as the numbers allow.
- **7 Governance.** The drill is the Archivist's duty with a cadence; the restore is the Prime Minister's. Both are
  logged in the append-only `archive_events`.

## The drive

### Blocking drive

On this worktree's own world and database, before merge. Every step is `instant` or `short`, and `staged`.

1. **The bench runs on go-live content** (`short`, staged): a 10-player, 10-minute bench through the lounge, bar and
   market produces the report. Every number is present and non-zero, the venues' players actually bought, ordered and
   talked, and the report is recorded under `/ops/bench`.
2. **The walls are computed from the numbers** (`instant`, staged): the report's pool and ops-cap walls equal the
   arithmetic from its own ratios. A planted ops cap of 10 makes the ops wall drop proportionally.
3. **The budget catches a regression** (`short`, staged): with a recorded budget, a planted change that adds one read
   per command makes `--budget` fail with the top mover named, and a soak issue is drafted (not filed, in the drive).
4. **The budget passes when nothing changed** (`short`, staged): a re-run on the same code is within 20 %.
5. **A copy on demand** (`short`, staged): with the world stopped, `archive copy` lands a copy on the box and off it,
   and the log has a `copy`. With no key configured it refuses.
6. **The move's runbook works on a scratch cluster** (`short`, staged):
   - restore step 5's copy into an empty database with test shares, digests matching;
   - start the world against it, and `look` in the lounge.
7. **Restart** (`instant`, staged): restart the world on the restored database. A character, a bar tab and a market
   consignment read back.

### Live steps (after merge, the owner present)

These steps run in the live world, so they are not a soak drive and they don't block the merge. Each is recorded in
`archive log` or `/ops/bench`.

1. **The live bench:** 30 players for 60 minutes on the live box, in the announced quiet hour before the wipe, with
   the world restarted in test mode for the hour and back afterwards. The tier is decided from its report and recorded
   with its numbers.
2. **The move:** create the cluster in the box's region on that tier. Announce, stop the world, `archive copy`, then
   restore that copy into the new cluster with both shares (the drill). Point the game at it, start, and confirm in
   `archive log`.
3. **The confirm bench:** 10 players for 10 minutes on the moved database (test mode again, and back). The pool wall
   has moved, and a commit names its report as the budget.

### Soak drive

The weekly budget run, filed loudly by the soak lane. Not a merge gate.

## Acceptance criteria

- An operator reads KB per player-hour, operations per player-second and each wall for the go-live venues from one
  report.
- The live database is in the box's region, on the tier the report called for, and the decision is recorded with its
  numbers.
- `archive log` shows the move as a restore and a drill with matching digests, and the world runs on the restored
  database.
- A build that raises either number by more than 20 % gets a soak issue within a week.
- The bench and the move can be repeated by someone else from the runbooks alone.

## Cross-references

- [data-and-backups-slate](../slates/platform/data-and-backups-slate.md) §§ 5, 5a, 6, 9, open question 2
- [go-live-slate](../slates/platform/go-live-slate.md) § 8 and the *Data, backups and capacity* row
- [db-performance-slate](../slates/tech-debt/db-performance-slate.md) § 7 (the scale envelope)
- [archive.md](../subsystems/archive.md), [deployment.md](../deployment.md), [testing.md](../testing.md) (the soak lane),
  [orchestration.md](../orchestration.md)
