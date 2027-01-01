# Testing — what the suite costs, and why

There are two server suites:

| | command | size | when |
|---|---|---|---|
| **default** | `pnpm test` | 964 files / 8906 tests, ~15 min | before opening an MR |
| **gym** | `pnpm test:gym` | 2 files / 31 tests, ~6 min | before touching combat / materials |

Both run in CI, as **parallel jobs**. This doc exists so the next
regression gets **noticed** rather than absorbed, and so nobody re-runs
a 15-minute suite to rediscover a decision already made and measured.

Process lives in [workflow.md](./workflow.md); this is the cost model.

## ⭐⭐ A green suite means self-consistent, not working

Wave 6 shipped four defects that the whole suite was green over. Three
share one shape: **a test compared the client's output to the client's
own assumption.**

- A reaction command carried a `;` sigil that the *parser* splits on, so
  reacting from the GUI had never worked. Every test asserted the
  composed string against the string the test expected — never against
  the thing that reads it.
- The inbound WS handler kept a second literal copy of a scope
  vocabulary and dropped the new kind **silently**. The rail rendered its
  honest empty state over data that existed. ⭐ *An honest empty state is
  indistinguishable from a dropped message.*
- Mongo returns an explicit `null` for an omitted optional field; every
  fixture had used `undefined`. The test data was not the shape the
  database holds.

Three checks follow from this, and they are cheap:

1. **Assert a composed command against the parser**, not against a
   literal. If the surface builds a command string, something in the
   suite should hand that string to the thing that executes it.
2. **Derive a shared vocabulary; never list it twice.** When a check is
   a hardcoded list of a type's members, the test to write is *"every
   member the type declares is admitted"*, not *"these four are"*.
3. **Fixture the shape storage yields**, not the shape the declaration
   suggests. An optional field that round-trips through Mongo comes back
   `null`.

None of this replaces driving. It narrows what driving has to catch.

⚠ This sits beside the Wave 4 lesson, and they compose: **a component
test proves rendering, never wiring; a client-side test proves neither
the wire nor the parser.**

## ⭐⭐⭐ No merge waits on the clock (2026-10-30)

**Every drive step declares its pace — instant · short · span — and only instant and short steps
may block a merge.** A span step (weeks or seasons of game time) runs in the **soak lane** after
merge, never in review, finalize or a build's exit drive. Each requirements doc writes a blocking
drive and a soak drive. The finding behind it, the enforcement and the lane →
[soak-lane-slate](./slates/tech-debt/soak-lane-slate.md).

### The soak lane — the convention, the refusal, the result, the runner

- ⭐ **The weekly bench** (data-capacity D4). Once every `SOAK_BENCH_DAYS` (7), when no merge is
  waiting, `tools/soak` runs `tools/bench --budget` (10 players, 10 minutes, the go-live venues) in a
  world of its own under the same gate and yield as a soak world, and compares its ops a
  player-second and KB a player-hour with the report `ops/bench/budget` names — itself a weekly-shape run of the lane's
  own (owner, 2026-12-10: like with like), committed from `.soak/bench/` after the first run. A rise over
  `SOAK_BENCH_LIMIT_PCT` (20) files, or comments on, the one `bench budget` soak issue; a run that
  ends any other way files the lane's `no result` issue. `tools/soak --status` prints when it last
  ran. It never blocks a merge. `file_issue` lives in `tools/lib/soak-issue.sh`, sourced by both.

- **A soak file is `<feature>.soak.wire.test.ts`** (`*.soak.dirty.wire.test.ts` when it consumes
  something). `pnpm wire`, `wire:clean` and `wire:dirty` exclude `*.soak.*` — in
  `vitest.config.ts`, so no script's glob can sweep one in — and the teardown's report names the
  soak files it skipped. **`pnpm wire:soak`** (`WIRE_SOAK=1`) runs only soak files;
  `pnpm wire:soak canary` runs a named subset. The canary, `canary.soak.wire.test.ts`, is the
  lane's self-test: two game days and a `look`.
- ⛔ **The refusal.** A clock jump of more than one game day (86,400 game seconds) outside soak mode
  fails BEFORE it moves anything, in `TestHarnessApi.advanceClock` — the one place both doors call
  (the harness route and the `testharness` verb):

  ```
  test clock: a jump of '30 days' (30.0 game days) is a SPAN step and cannot run in a blocking
  drive — the line is one game day (docs/workflow.md § No merge waits on the clock). Move the
  step to a .soak. file (<feature>.soak.wire.test.ts, run by `pnpm wire:soak`), or shorten it to
  a day or less.
  ```

  The harness sends `soak: true` with every jump under `WIRE_SOAK=1`; nothing else does. ⚠ The
  refusal is per call, the RULE is per step: a span walked in one-day calls (a search loop, a
  retry that jumps "if refused") is still a span. A wait on state is bounded at a day in total and
  fails past it; a jump to an hour of day (daylight, a shift) is lighting, not span, and a
  daylight loop is capped at 24 h. The census of 2026-10-30 applied this to every file that jumps.
- **The result.** Every run writes `packages/wire/.wire/result.json` (a vitest reporter,
  `src/runner/result-reporter.ts`, at `onFinished`): `mode` (`soak` | `blocking`), `owned`,
  `serverUrl`, `serverLog`, start/finish/wall, and per file `state`, `durationMs`, `dirtyReason`,
  `proseReads`, `packs` and `tests[]` in file order — `{name, state, durationMs, errors[]}`, which
  IS the drive record. The registry's declarations sit beside it in `.wire/declarations.json`.
- **The runner, `tools/soak`** (`--once` · `--watch` · `--dry-run` · `--status`; the `soak`
  window's second pane runs `--watch`). Per first-parent commit on `origin/master` after
  `.soak/state`, it runs the soak files that commit added or changed — and the canary whenever the
  soak tooling changed — in the soak worktree on :2020 against `saxonberg_soak`. ⭐ **One world per
  dirty file**, the database dropped before each; the clean files share one. A dirty file declares
  by its name that it leaves the world changed, so the next file in the same world reads that
  change as a defect — the first full run (2026-11-14) put every soak file in one world and 25 of
  26 failed, most of them on what an earlier file had used up. ⭐⭐ **The lane never stands in
  front of a build** (2026-11-24): it takes NO lock. A world starts only after the box has been
  **quiet** for a few polls — nobody holding the suite lock `tools/suite` takes, load under 3, and
  memory for a world on top of the 4 GB reserve (the world alone in quiet hours, 02:00–06:00).
  While it runs it **yields**: if free memory falls under 2 GB, or `.soak/pause` appears, it stops
  its own world (its process group) and records it as *yielded* — no issue, the state not
  advanced, the world runs again at the next quiet window (worlds a merge already finished are
  remembered in `.soak/done/<sha>`). `touch .soak/pause` is the switch a build that needs the box
  asks for. Stopping the watcher stops its world too, with no verdict. (Before this the lane held
  the suite lock for a whole world — hours — and a build's 15-minute suite waited behind it; and
  a world killed from outside was filed as a failure, #154.) A failing file is a GitLab issue labeled `soak` (file, merge, MR, failing steps,
  the drive record, the server log's tail); a repeat comments on the open one. A world that leaves
  no record of its files (it never booted) is ONE issue, `soak: no result for <sha>` — the lane,
  not a build. ⚠ **The watcher is the lane**: it records itself in `.soak/watch.pid`, refuses a
  second copy, and waits (rather than moving the worktree) while the soak worktree is on a branch —
  a lane repair is built there, on the lane's own world. `--status` says whether it is running;
  it died unnoticed once (10-31 → 11-14). State, log and results live in the soak worktree's
  `.soak/` (gitignored). Every threshold and path is an env override (`tools/soak --help`).

### A finished session signs out

`session.close()` is the client's deliberate leave: the body is saved and leaves
the world (controllers-are-io D30), so a finished checkpoint costs the rest of the
run nothing. `session.drop()` loses the connection without signing out, and the
body stays linkdead for the rest of the run: use it only in a test about exactly
that. ⚠ Each dropped or crashed session leaves a body. A run that crashes leaves
all of them, and a world with thirty live cards on one room answers in seconds.

### Staging — what a blocking drive uses instead of the clock

Every span step has a **staged twin**: set the state with wizard tools, check everything around it
with player verbs.

- **`eval`** binds every self-decorating Api (shell-author.md), awaits, and answers within
  `eval.timeoutMs`; a test runner stages inside a parcel it holds.
- **`Session.open(handle, {parcels: ['/world/…']})`** makes the test character TITLE HOLDER of
  each exact parcel extent named (a `ParcelApi.transfer`; one it already holds is kept), so
  `eval --parcel <it>` runs as that parcel's holder would. ⚠ A transferred title is a sold parcel
  to the pack that claimed it: its next reconcile records a `conflict` and skips its rows there.
- ⭐ **Authority is a SEAT, in a test exactly as in play** (wizard-axis D13). `wizard: true` is the
  axis ONLY — authoring TypeScript (`eval`, a `.ts` write) — and confers no title; ⛔ there is no
  every-group mode under any name (nobody sits on every committee — not even the founder).
  **`{committees: ['/world/terminus', '/corpo/goodkin:owner']}`** seats the character on the
  committee over each extent (the managed group's member row, `:owner` for the owner role — what
  `canMutateZone` asks); an organization-held extent (the executive, `/compact/executive/organization/trade`, a business)
  is a 400 naming that its staff hold it. **`{offices: ['minister-of-trade', …]}`** seats the
  character in each office (`CompactApi.assignOfficeForTest`, `@TestOnly`) — one holder per office,
  so the seat MOVES from the founder. A session that stages names what it stages inside; a session
  that only plays asks for nothing.
- **`{characters: 2}`** gives the test account up to that many characters (the second named
  `<handle> Second`), and **`{character: 1}`** is the index the login's other options apply to and
  the one the session plays (front-page-sources W7) — what an account with a Compact character and
  an alt needs. ⚠ Offices seat only an account's Compact character, so `offices:` on a
  non-Compact `character:` is refused. The purge returns a kept account (`founder`, `dev`, …) that a
  drive moved to another Compact character to its first.
- **`GET /auth/test-front?now=<epoch ms>`** answers the front page's anonymous body computed at
  `now`, unmemoized — the staging tool for wall-time facts no clock route moves (an event passing,
  a weekly show rolling), and for reading a slice right after changing it (the real `/api/front`
  memoizes its non-show slices 15 s).
- **`pinWeather(type, scope)` / `unpinWeather(scope)`** (`/auth/test-weather`) hold the weather of
  the Locality covering `scope`, applied at once as a segment boundary applies it. A drive that
  pins, unpins.
- **The `testharness` verb** — `testharness clock`, `testharness clock-advance <dur>`,
  `testharness weather`, `testharness weather-pin <kind>`, `testharness weather-unpin` (`--at
  <place>`, `--alive`) — the same rules in-world, in a test world only. The compound subcommand
  words are the non-diegetic rule (a command is never deeper than `verb subcommand target`;
  controller-liquidity W16 — they were nested `clock advance` / `weather pin`).
- **Bodies** (organism-biology): `testharness body <body> [perceiving <handle>]` (the
  report — stage, sex, capacities, core, lost parts; `perceiving` takes a handle so a
  concealed body can be named), `body-wound <body> <part> <channel> [n]`, `body-sever
  <body> <part> [heat|corrosion]` (the third word seals the stump), `body-kill`,
  `species <name|#id> <species path>`, `daylight-pin <fraction>`. A body subcommand
  whose target binds no thing falls back to the typed handle (`#id`, path, a resident's
  name).
- **Standing** (standing build, 2026-12): `testharness close-week` closes the standing
  week now (the pledge book's mints, the draw, the schedule's `close` line — idempotent per
  week); `testharness bucket-roll` ends every open play bucket now (kept, never dropped — only
  a test world may end one early); `testharness setting <key> <value>` writes a setting
  with no law and no seat (`AppApi.stageSetting`) — ⚠ the next law projection (an install,
  an enactment) writes the law's value back. `test-login`'s `linked: { gitlab: <verified
  email> }` stages a `contribution` account link holding that email (no OAuth round trip),
  and **`POST /auth/test-shares`** (`{path, shares: [{handle | holder, weight}]}`) stages
  who authored a path (`ProvenanceApi.stageSharesForTest`). A clause test runs its acts
  through **`lawTest`** (`lib/governance/__tests__/law-test.ts`, `play.as(actor, fn, via?)`):
  a marked root with the player acting, which fails a passing body that ran none of its
  clause's bindings; `pnpm gen:laws` records the passes (`.law/run.jsonl` →
  `law-verification.json`).
- ⚠ **A dirty drive run many times bloats its own world.** The purge removes test
  characters, not the animals and things a drive clones; thirty organism-biology runs
  left a database every boot restored and reconciled, until a boot passed 40 minutes.
  `pnpm --filter @saxonberg/server reset:db` between dirty runs (organism-biology B48).

## How often to run it

A build cycle was running the full suite three or four times — about an
hour of waiting per build. Only one of those runs needs to be the full
suite:

| moment | question | what to run |
|---|---|---|
| mid-build | "did my change work?" | `pnpm test:near`, or a path: `pnpm -C packages/server test src/mud/lib/combat` |
| before opening the MR | "is everything green?" | **`pnpm test`** — the one full run |
| after review fixes | "did the fixes break anything?" | `pnpm test:near`, then let CI's gate job do the rest |
| pre-merge sweep | "still green?" | **only if the sweep touched code** — a docs-only sweep rides CI |

The post-review and sweep runs are where the duplication is.
`.gitlab-ci.yml` holds validate behind a manual `gate` job precisely so
the full lint/test/build runs once before merge; re-running it locally
for a docs-only change is doing CI's job by hand.

### ⚠⚠ `pnpm test` does NOT include the wire suite

`packages/wire` has its own command (`pnpm wire`) and is **not** reached
by `pnpm test`. That is fine for most builds and was nearly a hole in
one: the 2026-09 statics sweep collapsed the command binder's four
duplicated scope walks into one and reached the MR with **no end-to-end
coverage of the change at all** — every unit suite passed, because every
unit suite builds its own model and never walks a scope.

> ⭐ **If a branch touches dispatch, the binder, MQL resolution or a
> command view's args, run `pnpm wire` before the MR.** It is the only
> thing that drives a real socket against a real world, and it is
> therefore the only thing that can tell you the refactor still binds.

⚠ And read its dirty-run warning before believing a failure. Ten wire
files cannot run twice against the same world — they consume stock that
nothing produces again. A second run reported two `presentation`
failures that were **artifacts of the first run**, not regressions; on a
reset DB the same tree was 139/139. The reset is one command:

```bash
pnpm --filter @saxonberg/server reset:db     # then re-run
```

### ⚠⚠ `pnpm test`'s default workspace concurrency is over budget on WSL

Measured at the agent-coordination sweep (2026-10-01), twice in three runs,
and worth recognizing on sight because **it does not look like an infra
failure — it looks like a broken package**:

```
packages/content/arcana test:  Test Files  4 failed (4)
packages/content/arcana test:       Tests  no tests
Error: [vitest-worker]: Timeout calling "fetch" with
  "["/@fs/.../packages/server/src/mud/lib/material/Keen.ts","ssr"]"
```

**The tells, all three present:** `Tests  no tests` (nothing was *collected*,
so no assertion ran), a `/@fs/` path pointing into `packages/server`, and a
`Duration` dominated by `transform` — 646s and 863s in the two runs, against
9.5s when the same pack runs alone.

**The cause.** Each content pack's vitest transforms the whole server source
graph through Vite. Run concurrently they contend for it; in the worse run
`packages/server`'s own `collect` took **6561s** against ~400s normal, and the
packs beside it starved waiting on fetches and hit the worker timeout. 15 GB
of RAM with ~5 GB free is not enough for the default fan-out.

⚠⚠ **And `pnpm test` ABORTS at the first failing PACKAGE**, so the ~30 packs
after the one that timed out never ran at all. ⭐ The trap is that
`packages/server` has already printed its 12 000-test total by then, so the
output *reads* green. Re-running the one pack alone and finding it fine is
**not** a fix — it leaves thirty packs unproven.

**What to do.** Run the packs serially; they pass:

```bash
pnpm --filter='./packages/content/*' -r --workspace-concurrency=1 test
```

34 packs, EXIT=0, zero failures. ⭐ Report *that*, and say the concurrency was
reduced — never a narrowed run described as though the suite passed.

### ⭐⭐⭐ A checkpoint's NAME is a coverage claim — audit it like one

Found at the agent-coordination sweep (2026-10-01), and the cheapest defect
class in this file to introduce: **a drive checkpoint whose title claims more
than its body asserts.** Three of that build's acceptance rows cited drive
proof that did not exist:

| the claim | what was actually asserted |
|---|---|
| *"repeated orders are not answered by the same person every time"* | that six orders were each **answered** — never that two different people answered |
| *"one candidate among several — not all, not none"* | that a player could `job apply` and `clock on` — the checkpoint never ordered anything |
| the acceptance table cited **"drive 9"** | there is no checkpoint 9; the file runs 1–8 and 10–15 |

⚠ **Why this is worse than a missing test.** A missing checkpoint is visibly
missing. A checkpoint named for the thing it *meant* to prove reads as the
strongest evidence on the table, and the acceptance map then cites it — so one
optimistic title becomes a satisfied requirement.

⭐ **The cause is almost always an honest limit discovered late.** All three
came from the same real constraint: **a wire drive cannot choose the game
hour**, and two candidates on shift in one hour is what *sharing the work*
needs. The checkpoint was written against the intent, then narrowed to what
would actually pass, and only the body was edited.

**So the rules are:**

1. **Name the checkpoint after the assertion, not the requirement.** *"six
   repeated orders are each answered, and the realm names who served"* is
   duller and is the truth.
2. **Never assert conditionally to make a hour-bound checkpoint pass.** An
   `if (served > 0) expect(...)` is a vacuous assertion that reads like a
   passing one — say in a comment what cannot be proved live and where it *is*
   proved (a unit test with 30 calls and three hands, in this case).
3. **At the sweep, walk the acceptance map by re-reading each cited
   checkpoint's body.** Citing it is not observing it. This is the one audit
   that caught all three.

### ⭐⭐ The exemption that keeps getting invented

The table above has been in this doc for a while and the full suite
still got run **five times** in one build (water, 2026-09-02). Every
extra run had its own excuse, and they are all the same excuse:

> *"This isn't a review comment — it's structural."*

— a restructured verb, a merge from master, a 149-reference namespace
rename. **Size is not the trigger. The moment in the cycle is.** A big
change is still a post-review change, and the thing that actually
catches a big structural break is the **lint family** (`lint:gates`,
`lint:census`, `lint:untitled`, `lint:instanceable`, `lint:imports`,
`lint:arg-kinds`) plus the touched packs' own suites — none of which
takes twenty minutes, and all of which are more targeted at that class
of break than re-running the client's React tests.

⚠ **Never start the full suite in the background "while waiting."** It
cannot be seen starting, so it cannot be caught and stopped; a
background run wastes the same wall-clock with none of the visibility.
*"It's impossible for me to catch it every time."*

### ⚠⚠ A full run stays valid until SOURCE changes — check, don't re-run

The most common waste is not a second run someone decided to do; it is
a second run nobody thought about, because "am I about to commit?" felt
like reason enough. It is not. **A green full run remains the answer
until a source file changes.**

Before starting `pnpm test`, answer one question mechanically:

```bash
# Has anything but docs changed since the last full run?
git status --short | grep -vE '^.. (docs/|CLAUDE\.md|.*\.md$|packages/content/)'
```

(`packages/content/` is excluded too: a content pack is data the
installer reconciles, not source the suite compiles — a pack-file edit
is proven by the installer's own tests and the drive, not by a 15-minute
run.)

Empty output means **the last run still stands — do not re-run it.**
Say so, cite the number it gave, and move on. The same check applies to
committed work: `git diff <last-full-run-sha>..HEAD --name-only` with
the same filter.

⚠ This is a rule about the FULL suite only. `pnpm test:near` is cheap
and should stay reflexive — the cost being managed here is ~15 minutes
of wall-clock, not the habit of checking your work.

⚠ It cuts the other way too: **a run whose scope you narrowed is not a
full run.** Do not report `test:near` green as though the suite passed.

⚠ A sweep that edits code is not docs-only, and *does* want the full
run — the sweep is the last place a mechanical cleanup can quietly
break something. Judge by what the sweep commit actually changed, not
by the phase's name.

**This is not "checking less."** Every commit still faces a full suite
plus CI before merge. What goes away is running the *same* full suite
four times to answer questions that three of them did not need.

### `pnpm test:near` — proximity, not a dependency graph

`scripts/test-near.ts` asks git what changed since a ref (default
`origin/master`, and always including uncommitted work), then runs the
`__tests__` directories that sit **next to** those files, plus any
changed test files themselves.

⚠ **It is a heuristic and it is not a gate.** It will miss a test that
covers your change from another subsystem, and — this codebase being
data-driven — it will miss tests broken by a change to a seed YAML or a
content pack, because nothing imports those. Use it for the fast loop;
use `pnpm test` before the MR. The name is `near`, not `affected`,
because it cannot promise the second thing.

⚠ **`vitest --changed` does not work in this repo — measured, not
assumed.** It returns every file in the suite in every case, including with *no
changes at all*:

| change | files selected |
|---|---|
| one leaf source file | all of them |
| one leaf test file | all of them |
| a docs file nothing imports | all of them |
| **nothing** | all of them |

The likely cause is the worktree layout — `.git` here is a *file*
pointing into `../.bare`, not a directory, and vitest's changed-file
detection appears to fail open and select everything. Failing *open* is
the right direction for a test runner to fail, but it means the flag
buys nothing. Don't reach for it without re-running the control above.

## ⚠⚠ The e2e (Playwright) suite is RED on master — validate it before believing it

Measured 2026-10-01, running `smoke` · `cockpit` · `chargen` ·
`mortality` · `sandbox` · `shelf` against a clean stack: **18 failed,
5 passed** — including *all twelve* sandbox crossing tests. On a branch
that changes **zero client files**.

The causes are content and UI drift the specs never followed:

- `tests/sandbox.spec.ts` crosses from the **lounge**, and
  `8b51b682f fix(sandbox): a circle's door belongs at your home, not in
  a commons` moved the wardrobe out of the lounge on **2026-09-01**.
  Every crossing test has been red for a month.
- `tests/chargen.spec.ts` waits on a `chargen-detail-pane` testid that
  no longer exists.
- `tests/shelf.spec.ts` asserts stale row counts.

⭐⭐ **The hazard is not that it is red — it is that it is red in a
shape that looks like YOUR build.** Twelve sandbox failures land
exactly where an avatar/sandbox change would land. What distinguishes
them is cheap and must be done first: *did this branch touch the
client at all*, and *is the breaking commit an ancestor of master,
dated before this branch began*. Both answers took one `git log -S`.

⚠ This is the same decay as the five retired one-off drive scripts,
two of which had been failing on master with nobody able to know. A
browser walk is still the right instrument — `e2e/tests/avatar-family.spec.ts`
was written fresh against the world as it actually is and found what
the wire drive could not — but **run your own spec, and treat the
existing suite as unmaintained until someone adopts it.**

⚠ Memory of this repo already flags the e2e suite as *not a priority*.
That is a decision, not an accident; the cost it buys is that the
suite cannot be used as a regression signal.

## Re-measuring

```bash
pnpm bench                          # one run, appends a dated row
pnpm bench -- --label foo --runs 3  # three runs, settling between
pnpm bench -- --summary             # the history as a table
pnpm bench -- --only Metabolic      # one file, NOT recorded
```

`packages/server/scripts/bench-suite.ts` runs the suite, parses
vitest's summary, and appends to
[testing-bench.jsonl](./testing-bench.jsonl) — wall clock, per-phase
CPU, file/test counts, the ten slowest files, and the **names** of any
failures. The history is the regression detector; append, never
overwrite.

Two things it does on purpose:

- **It refuses to run on a busy machine.** A dev server or a second
  vitest holding the same cores makes the number meaningless. `--force`
  records anyway but stamps the row `quiet: false`, so a contaminated
  number stays labeled rather than being quietly quoted later.
- **Every row carries its test count.** A lever that makes the suite
  faster by running *less* shows up in the same table as the win. This
  is not theoretical — see *The 49 missing tests* below.

⚠ **Do not touch the tree while a multi-run measurement is going.**
Editing a test file mid-baseline changes what the later runs measure.

## The gym suite

⭐ The gym now holds **four** files, and the newest is not a fight.
`Thermal.cold.gym.test.ts` (the envelope build) drives sixteen
twelve-game-hour bodies through the real thermoregulation reconcile and
**prints the table** — four insulation levels against four air
temperatures, with the satiation spend, the core reached and whether
the body lived. The assertions are acceptance 15's floor (*a world left
to itself for a full game day kills nobody of cold*); the numbers beside
them are what a later tuning pass argues with.

⚠⚠ **It measured the wrong thing three times before it measured the
right one**, and that is the part worth carrying:

1. It averaged the spend over twelve hours. Every row read **8.3 %/h** —
   a naked body at 21 °C and a coated one at −5 °C alike. That is not a
   fact about temperature; it is `100 % ÷ 12 h`. Every row emptied the
   tank, so the average measured the **tank**, and the
   clothing-matters assertion would have passed *vacuously* against a
   completely broken model.
2. It read liveness with `isAlive()`, which is `lifecycleState ===
   'alive'` and **defaults to the empty string** on a fixture nothing
   birthed — so it reported a body at 99 % satiation and a 36.9 °C core
   as DEAD. `Organism.ts` documents the trap in as many words.
3. Two assertions were true of the old model and false of the new one
   **for good reasons**, which is a bench doing its job: at the
   shivering cap two bodies spend the same and the warmer one burns
   marginally *more* basal, so fuel is not monotone in clo; and the cap
   means a −5 °C spend can never be twice a 21 °C spend — what keeps
   falling is the core.

⭐ The lesson generalizes past this file: **a bench whose every row
agrees is usually measuring the instrument.**

`combat-gym` and `waster-spar` are balance regression guards: they
drive complete fights through the real engine to assert the fight stays
fair (the parry seam stays dead, the feint stays non-degenerate,
NPC ≈ PC, matchups stay deterministic) and that the blunted delivery
form resolves correctly through the tissue fold. They are benchmarks
shaped like tests, and they were **25% of the whole suite's test CPU
(~880s) in two files and 31 tests**.

⚠ **Splitting them out bought almost no local wall clock — 885s → 880s,
inside the noise floor.** That is worth understanding, because the
naive arithmetic ("880s of CPU removed") is wrong by two orders of
magnitude. With 8 workers, `combat-gym` was **hiding inside the
parallelism**: it occupied one core for 810s of an 882s run, alongside
961 other files sharing the rest. It cost a *core*, not *time*.

So the split is worth having for three reasons, none of them "the local
suite got faster":

1. **CI wall clock genuinely drops** — `test` and `test-gym` are
   separate jobs on separate runners, so validate finishes in
   `max(a, b)` instead of `a + b`.
2. **It becomes the critical path as everything else improves.** At
   today's 880s it is free; if the rest of the suite ever reaches 400s,
   an 810s file is the whole wall clock.
3. A benchmark is not a unit test, and the default loop should not wait
   on one.

They are **not skipped**: CI runs them every MR. Taking a balance guard
off the local loop is a speed decision; letting it stop running is a
different decision, and nobody made it. Run `pnpm test:gym` before
touching `lib/combat`, `lib/material`, or the materials-response grids.

The file list is `GYM_TESTS` in `vitest.config.ts`, used as that
config's `exclude` and as `vitest.gym.config.ts`'s `include`, so the
two suites are complementary **by construction**: no file can land in
both, and none can land in neither and silently stop running.

⚠ Compose the gym config by spreading `sharedTest`, never via vitest's
`mergeConfig` — merge *concatenates* arrays, so a merged config
inherits the base `exclude` (which names the gym files) and selects
nothing.

⚠ The measurement history has a **discontinuity at this split**: rows
before it measure 966 files, rows after measure 964. The `files` and
`tests` columns are how you tell.

## The noise floor

This machine's honest floor is **±6%, with occasional 50% excursions.**

| run | wall | note |
|---|---|---|
| baseline-1 | 1238.6s | |
| baseline-2 | **1804.4s** | no code change from either neighbor |
| baseline-3 | 1165.5s | |

**Nothing under ~10% is attributable to a change.** Run 2 is not a
mystery: the suite is **memory-bound as well as CPU-bound**. Eight
forks at ~700 MB each on a 15 GB box means a second consecutive run
starts with swap already dirty and pays for it. Rows therefore record
free RAM and swap-in-use at start, and multi-run measurements settle
90s between runs.

The same pressure moves the **flake count** — 4 / 13 / 7 failures
across those three identical runs. A failure count is not a signal
unless it survives an isolation run.

## What each lever bought

| lever | before | after | verdict |
|---|---|---|---|
| Scope the framework wiring | 1238.6 / 1165.5s | **891.5 / 885.1s** | **adopted, −25%** |
| `pool: 'threads'` | 1238.6 / 1165.5s | 1183.6 / 1063.0s | rejected, ~7% |
| `isolate: false` | — | — | **declined, not measured** |

### Adopted — the wiring is an import, not a setup file

`BootstrapManager.installFrameworkWiring()` was a global `setupFiles`
entry, so all 966 test files paid for its ~30-deep import graph,
re-evaluated per file because vitest isolates. Measured at 5.79s of the
6.38s it took to run a file that needed none of it.

It is now `src/test-bootstrap.ts`, imported explicitly by the 808 files
that touch the wired runtime:

```ts
import "../../../test-bootstrap";
```

154 files that need none of it stop paying. Setup CPU went from ~3172s
to zero; wall clock fell 25%, and the two after-runs agree within 0.7%
where the baseline pair differed by 6% — less memory pressure means
less variance too.

`pnpm lint:test-bootstrap` (CI-gating) keeps the set honest. It fails
only in the direction where being wrong is cheap — a file that needs
wiring and lacks the import — because a redundant import costs one line
and the bootstrap is once-guarded. The reverse finding stays
**advisory**: the heuristic can prove a file needs wiring, never that
it doesn't. Only the suite can. Its file discovery is checked against
`vitest list` across BOTH configs by `--verify` (966 = 966), so no test
file is invisible to it.

### `lint:test-content` — kernel tests that name shipped content

Content is moving out of the kernel into packs, and a **kernel** test
that names a `/world/<locality>` path is a test that breaks — or
silently passes over nothing — the day that locality is a pack the
kernel does not ship. `pnpm lint:test-content`
(`scripts/check-test-content.ts`, CI-gating, **warn-only on the
listed**) scans the server source, the scripts' tests and the client
for test files matching `/\/domain\/[a-z]/`, skipping
`src/mud/world/**` (a test that lives with its content is exactly
where a content test belongs), `packages/content/**` and `e2e/**`.
`scripts/test-content-allowlist.txt` lists today's offenders (104 at
wave 2), and **the list only shrinks**: a listed offender warns; a NEW
offender fails; a listed path that no longer offends (or no longer
exists) is *stale* and fails too — the fix is deleting the line, which
is the direction we want. A kernel test proves the kernel over
synthetic fixtures under `/test/**` ("ugly on purpose"); the four
eternal-tree kernel tests were shrunk that way (`crossing-ritual` over
duck-typed synthetic gear; the Whistle smoke, the dorm-bed archetype
cases and the domain-local `provision` case moved beside their content
under `src/mud/world/terminus/eternal/**/__tests__/`).

### `lint:untitled` — every shipped path is under a claim

With `core` gone an untitled path is *untitled*: `ownerOf` answers
`null` and every `can` there fails closed, so a row nobody claims is a
row nobody can edit, broadcast over or teleport within — silently.
`pnpm lint:untitled` (`scripts/check-untitled-paths.ts`, CI-gating)
reads every shipped `pack.yaml`, collects the claims
(`requires.title[].extent`) and every path the packs ship (the
installer's template walk mirrored — every `content/**/*.yaml` outside
the kind dirs, `cmd/` skipped at any depth — plus every document path
and command view), and reports any path under one of the eight title
roots (`/obj /domain /cmd /compact /studio /wiki /home /corpo`) with no
claim as a prefix. Zero is green. It does not import the mudlib, so
the walk rule is duplicated minimally.

### Rejected — `pool: 'threads'`, ~7%

Recorded so nobody spends another 20 minutes on it. ~7% is inside the
noise floor, and the mechanism says why it can't be more: **with
`isolate: true`, vitest re-evaluates the module graph per test *file*
whatever the pool.** Threads share nothing that matters here — setup
CPU fell only 6%. They buy process-spawn overhead and nothing else.

It also flaked two sandbox files that three forks runs did not
(`sandbox.wardrobe`, `crossing.escape`). Those are the
security-boundary tests, which is exactly where fork/thread
module-scope semantics diverge. The bar was "faster **and** green".

### Declined — `isolate: false`

The single biggest lever left, and **it stays declined.** It would let
a worker share the module graph across files and reclaim most of what
remains. It is also the one change that would make this suite
untrustworthy.

The codebase has global mutable registries — `StuffApi`'s indexes, the
catalogues — and tests depend on `StuffApi.clearAll()` in teardown for
a clean world. Without isolation every one of those is a cross-file
leak. The precedent is specific: the weather flake fixed in MR !175 was
exactly this failure mode — one test's pending work landing inside
another's assertion window — and it survived months because that class
of bug is so hard to attribute. This suite already flakes 4-13 tests
per run under load; the fix is not to remove the last barrier between
files.

The reasoning is repeated in `vitest.config.ts`, next to the setting
someone will be tempted by.

## The 49 missing tests

The wiring change's first full run came back 25% faster **and 49 tests
short**. Four files had collapsed to zero tests.

Not a wiring problem. Each composes a mixin at module scope whose
module sits in an **import cycle**, and the global setup had been
resolving that cycle incidentally for every file in the suite. They
fail at *collection* — `MobileMixin is not a function` — which is
exactly why nobody knew:

- `src/mud/lib/behavior/__tests__/brains.test.ts`
- `src/mud/lib/behavior/__tests__/combatant.test.ts`
- `src/mud/lib/security/__tests__/FromClassFromMixin.test.ts`
- `src/mud/lib/spatial/__tests__/Mobile.aliases.test.ts`

Each now imports the bootstrap with the reason recorded at the site.
**The cycles themselves are real and are not fixed** — they are latent
in `Mobile`/`Containable`/`Container` and the behavior brains, and a
non-test consumer importing those modules in the wrong order would hit
the same wall. Worth a look on its own terms; it is not a test problem.

A 25% win with 49 tests quietly missing would have looked exactly like
a clean 25% win. That is what the test-count column is for.

## What is left, and why it is left

The top ten files are **63% of remaining test CPU** (2194s of 3475s).
They were investigated, and mostly they are not test problems.

**The root cause is per-call engine cost, not test structure.**
Measured on `Creature`:

| call | cost |
|---|---|
| `getReserve()` through the proxy | 3.66ms |
| `getReserve()` on the raw object | 3.03ms |
| `isAlive()` through the proxy | 0.31ms |
| `isAlive()` on the raw object | ~0ms |

So call-security/proxy dispatch costs ~0.3ms per method call — real,
but **not** the main story. `getReserve` costs ~3ms of its own work
even when no game-time has elapsed. Every slow file in the list is a
simulation-loop test driving thousands of such calls. Making the engine
faster is a real opportunity and an explicit non-goal of this build.

### `Metabolic.cascade` — 153s / 5 tests. Leave it.

37s per test, and it is CPU, not waiting. The chunk size **was**
established as load-bearing, in both directions:

- `reconcileMetabolism` already sub-steps internally at
  `STEP_SEC` = 60s, so the number of integration slices is
  `gameSec / 60` **regardless** of the test's outer chunk. Raising the
  chunk 3000 → 14400 changed the runtime by 0.1% (74.11s → 74.04s).
- It also **broke the test**: gaps beyond
  `MAX_REASONABLE_GAP_SEC` (4 game-hours) hit the far-past absence
  guard (retired since, sleep D14) and integrate *nothing*, so the body never starved
  (`expected null to be 'starvation'`).

One 60-second slice costs ~24ms. The test must cross a 24-game-hour
starvation threshold, which is 1440 slices minimum — forced by the
model's own integration granularity. It cannot be made faster without
skipping the states it exists to exercise.

### `CombatLogic` — 560s / 72 tests. One test, not seventy-two.

The median test is **851ms**; hooks are 10% of the file. A single test —
*"a party of 1 runs every preset clean (vacant roles inert)"* — is
**148.7s**, 60% of the file. It is a totality test: it runs a complete
fight per formation preset. Cutting it means testing fewer presets,
which is the thing a totality test exists to prevent.

### `combat-gym` / `waster-spar` — moved to the gym suite.

The single largest file in the suite (782s / 28 tests, ahead of
`CombatLogic`) plus its sibling bench (69s / 3 tests). Neither appeared
in this build's requirements because `find src` misses them: `src/`
holds 956 test files, the suite runs 966.

Now `pnpm test:gym` — see *The gym suite* above, including the
measurement showing the local wall-clock saving was ~0.6%, not the 13
minutes the CPU figure suggests.

### The rest

`Plant` (157s), `GardenBed` (102s), `DormHouseplant` (99s),
`CombatReactive.shadow` (91s), `Metabolic.reconcile` (75s) are all the
same shape: fake-clock simulation loops paying the per-call cost above.
No test-side fix without weakening them.

## The standing flakes — and what they turned out to be

Two tests in `sandbox.guests.test.ts` failed under full-suite load and
**passed in isolation** (verified: 30/30 green in 17.7s). Under heavier
contention the set widened to `landing.integration`, `Consumables`,
`sandbox.crossing`, `sandbox.wardrobe`, `crossing.escape` — all
sandbox/timing tests.

**Never quote a failure count without an isolation run.** The count
tracks machine load, not code health.

### ⚠⚠ An UNHANDLED REJECTION fails the run while every test passes

Observed 2026-10-09, on the lock build, through `tools/suite --only
server`:

```
 Test Files  1375 passed | 1 skipped (1376)
      Tests  13142 passed | 2 skipped | 2 todo (13146)
     Errors  1 error
⎯⎯⎯⎯ Unhandled Rejection ⎯⎯⎯⎯⎯
Error: PersistenceManager: Not connected to MongoDB
 ❯ Function.findByPath src/mud/lib/stuff/Template.ts:454
 ❯ Function.#cloneInner src/mud/api/stuff.ts:516
```

**Everything green, `rc=1`.** Vitest exits non-zero on a reported error
even with no failing test, so the package reads as FAILED and the
summary names no test — which is the most misleading shape a suite
failure can take.

The cause is an **unawaited `StuffApi.clone` outliving the suite's Mongo
teardown**: the clone reaches `Template.findByPath` → `PersistApi.find`
after the connection is closed. It is blamed on whichever file was
running when it landed (here `CombatLogic.hooks.test.ts`), and that
attribution is **noise** — vitest says so itself: *"It doesn't mean the
error was thrown inside the file itself."*

⚠ **It is intermittent.** Measured: the same package, same commit, same
runner — one run `rc=1` with this error, the next `rc=0`; and the named
file is 45/45 green in isolation. So before chasing it:

1. **Read the counts, not the exit code.** All tests passing with
   `Errors 1 error` is this shape, not a regression.
2. **Re-run the package alone** (`tools/suite --only <pkg>`). A result
   that moves is a race; one that repeats is a defect.
3. ⚠ **Do not call it a flake and move on.** *An unnamed failure is not
   a flake* — name the rejection and the call it came from, which is
   what this section is.

⭐ **The real fix is upstream of the suite**: an unawaited promise is a
defect wherever it is (see *an unawaited promise = flake*), and the
clone chain above should be awaited or cancelled at teardown. Finding
WHICH caller leaks it needs a run with `--sequence.shuffle false` and a
per-file bisect; nobody has paid for that yet.

### ⭐⭐ The sandbox family was not flaky — it was over budget

Diagnosed during the card-surface sweep (2026-08-17), and the
distinction matters because it changes what you do about it.

Every sandbox test stands up a circle and runs at least one **session
ceremony** — mint a vessel, move the sockets, `Avatar.enter`,
auto-sense. Timed in isolation on an idle box, individual tests cost
**2.4–5.7 s against vitest's 5 s default**. Several were already over
the limit *with no contention at all*; the rest were within one spike
of it. That is not a flake, it is a test budget that had quietly been
outgrown, and it presented as a flake because isolation runs are faster
than the full suite by exactly the margin involved.

⚠ **A build can push a marginal test over without being wrong.** The
card-surface build made arrival open a card, which resolves and
subscribes. Measured by removing `opens_card` from `sense.yaml` and
re-running: `sandbox.crossing.test.ts` went 19.3 s → 17.5 s, about
**10%**, or ~100 ms per arrival. The feature costing what the feature
costs — but enough to turn "passes most of the time" into "fails most
of the time" for tests already at 90% of budget.

⭐ **The fix is a per-FILE `vi.setConfig({ testTimeout: 20_000 })`**, now
on all 18 sandbox test files, with the measurement recorded in
`escape/round-trip.test.ts`. Per-file rather than global on purpose: a
global raise would buy these files' honesty at the price of every
genuine hang in the suite taking four times as long to report.

⚠ **Patching them one at a time as they fail is the wrong shape** —
that was tried first and it was whack-a-mole, because the whole family
shares the cost. When a timing failure has a common cause, fix the
family, not the file that happened to lose the race.

⚠ Not every entry above is explained by this. `landing.integration` and
`Consumables` are outside the sandbox family and still want their own
measurement.

## ⭐⭐ Test the WAKE, not just the read

The seam that makes a derive-on-read surface testable is the same seam
that makes it possible to test it into a false pass.

The phone-chrome build shipped a mobile bar whose figures were **empty
forever**: the bar does not render `Shelf`, which is where the `self`
subscription was opened, so nothing ever asked the server for the data
it displayed. **Eleven tests covered that bar and every one of them
passed** — because each seeded the store directly
(`useStore.setState({ shelfFigures })`), which is exactly the seam that
lets a shelf be tested without a socket, and is therefore structurally
blind to the question *does anything ask?*

The same shape had already bitten the card holds, where eleven green
tests missed an immortal card because all of them hand-refreshed.

So for anything that **derives on read** — a card hold, a standing, a
reconcile-on-read projection, a subscription-fed widget — write the
read test *and* a second test that asserts the thing which is supposed
to wake it actually does:

- a **subscription** — assert the component subscribes (spy the
  transport), not merely that it renders what the store holds;
- a **reconcile** — drive the clock and assert it advanced, rather than
  calling the reconciler yourself;
- a **projection** — seed the *event log* and assert the derived value,
  rather than seeding the derived value.

⚠ The tell is a test that never touches the producer. If every test for
a surface reaches past the wire and writes the answer in, the suite is
describing the renderer and saying nothing about the feature.

Related: a guard that scans source can pass by **matching nothing**.
Assert what it found (`expect(inspected).toBe(N)`), or a rename
silently reduces it to `expect([]).toEqual([])`.

> ⚠ **Read a design mock by rendering it, never by extracting its text.**
> The `docs/design/handoff/*.dc.html` mocks were once audited by stripped
> text, which preserves *what words appear* and destroys *how they are
> arranged* — a one-page form was built as a five-screen wizard, a banded
> hero as a two-column rail, a three-column workspace as a single centered
> column, and all three were caught only when the built screens were
> looked at. Render the mock and compare by eye; pin a phase flag in a
> scratch copy to reach panels behind a step. Reading the source is a
> supplement, never the audit (graduated from the client slate, 2026-09).

## ⭐⭐ Wait for the outcome, never for a time or a count of turns

A test that lets something finish by waiting a fixed while passes on a quiet machine and fails on a loaded one, and the
failure reads as an ordinary assertion about the game. Four were found finalizing one build (religion !945), all on a
machine running two or three worlds:

| the wait | what outlasted it |
|---|---|
| twenty turns of the timer queue (`water`, two tests) | a place made on demand, which reads files |
| a 50 ms cap meant for one test and given to all (`mcp`) | nothing but load |
| the harness's quiet period after a walk (a wire drive) | a line sent once an award is saved |

- **Unit:** `vi.waitFor(() => expect(…), { timeout })` on the thing that should become true, with the test's own limit above that timeout.
- **Wire:** listen until the line you expect has come, then send the next command. A quiet socket does not mean the world has finished speaking.
- **A short cap belongs to the one test that is about the cap.**
- ⭐ **Prove the cause before fixing it:** shorten the wait on purpose. If the same tests fail with the same messages, it was the wait. If they do not, keep looking.

## ⚠ A 5s budget on an integration standup reads as assertion failures

Measured 2026-09-30 during the apiculture sweep. `terminus`'s
`terminus-standup.integration.test.ts` boots real seeds inside the
default **5-second** `testTimeout`. With four worktrees on one box
(load average 34 on 8 cores) it reported **4 failed tests** — *"boots the
four terminals"*, *"seats each terminal"*, *"wires the cross-branch
exit"*, *"declares every intra-zone connection"* — which reads exactly
like a content regression.

⭐ **The tell is the message, and it is one line down:** `Error: Test
timed out in 5000ms`, with no `AssertionError` anywhere. Re-run with
`--testTimeout=120000` the same file passes, and the same file passed in
the full suite minutes earlier.

⚠⚠ **So before believing a standup failure, check two things:** whether
the failure is a timeout rather than an assertion, and what the load
average was. ⭐ And remember the standing rule that pulls the other way —
*an unnamed failure is NOT a flake*: "the box was busy" only counts once
you have shown the test passes with a budget it can actually meet.

### ⭐⭐ And the fix is to move the cost, not to raise the budget

The agent-coordination sweep (2026-10-01) hit the same class in
`packages/server/src/__tests__/index.test.ts` — *"should export Server
class"*, `Test timed out in 5000ms`, passing alone. The diagnosis was the
interesting part: **that test was never really asserting an export.** Each of
its twelve cases did `await import("..")`, so the FIRST one to run stood up
the whole server entry graph (~4.6s measured quiet, a **434ms** margin) and
the other eleven got a warm cache.

⭐ **So the margin was never the bug — the shape was.** Raising that one
test's timeout would have been wrong twice: it reads as *asserting an export
is slow*, and it leaves the standup cost on whichever case happens to run
first, so the flake just moves. Hoisting the import into a `beforeAll` with
its own explicit budget costs one line, makes every `it` assert exactly what
its name says, and removes the cliff:

```ts
let entry: typeof import("..");
beforeAll(async () => { entry = await import(".."); }, 60_000);
it("should export Server class", () => expect(entry.Server).toBeDefined());
```

**The generalization:** when a per-test budget is tight, look for a one-time
standup hiding inside the first case. A `beforeAll` is honest about being
setup; a test that silently pays for setup is not, and it is the one that
flakes.

## ⭐⭐ Two tiers: WIRE and RENDER

Testing splits in two, and the split is about what a test is entitled to
have an opinion on.

| | **wire** (`packages/wire`) | **render** (`e2e/`) |
|---|---|---|
| proves | a FLOW is sound | the browser draws it right |
| speaks | the socket the client opens | a real Chromium |
| runs | `pnpm wire` | `pnpm e2e` |
| costs | seconds | minutes |
| in `pnpm test`? | no — it needs a booted world | no |

**Write a wire test** when the question is *does this work end to end* —
washing dishes, delivering mail, claiming a gig, walking to Rejection.
**Write a render test** when the question is about the SCREEN: a layout,
a card, a theme, a mobile bar. **Write a unit test** for arithmetic; wire
tests prove flows compose and are a bad instrument for a number.

⚠ The two were tangled until 2026-09-08. `e2e/tests/` held eight
`drive-*` specs — 2,071 lines with 44 assertions between them, almost
none about the browser — that drove a real Chromium and took screenshots
in order to exercise SERVER flows. `work-drive.spec.ts` ran a banking
loop through `document.body.innerText`; `drive-farming.spec.ts` spent
~60 lines on roster re-entry and page reloads purely so it could keep
typing. They paid the full Playwright cost for none of the benefit.

### The three assertion channels, and what each owns

1. **The envelope — OUTCOMES.** Every dispatch emits exactly one
   `dispatch-response` carrying a status and typed notes. `expectOk`,
   `expectNote(r, 'controller-rejected', { reason })`. **Never assert a
   refusal by its prose**: prose changes with a copy edit, and the
   render tier checks wording once, in one place.
   ⚠ **A FORCED command's envelope is not the answer to yours.** The
   runtime fires commands on the giver's behalf (the auto-`sense` on
   arrival, a brain, a dialogue effect), each with its own envelope,
   and a forced one fires *inside* the typed command that caused it —
   so the sense's `[]` arrived before `run`'s own and the harness,
   correlating by order, read it as `run`'s outcome and handed `run`'s
   real envelope to the NEXT command. The nutrition-and-fitness drive
   saw a `pace-broken` note one command late for this reason. The
   server stamps `forced: true` on those envelopes and `Session.receive`
   skips them (2026-09-18).
2. **`mql-query` — STATE.** A one-shot MQL read over the same socket,
   projected over the same `subscribableFields` the card surface
   renders, resolved AS THE PLAYER — so perception, concealment and
   belief stay honest and a test cannot see what its actor could not.
   "Is the pot in the room" is `query('peers')`, not a regex on `look`.
3. **`prose()` — the RESIDUE, counted.** Where a fact's only observable
   is a rendered line. Every call is counted and the run prints a
   per-file census, so the residue stays visible instead of
   accumulating as regexes.

⭐ **A fourth, narrow seam: `subscribe()`.** A STANDING query, returning
whichever answer the server gives first — the result envelope or the
refusal. It resolves rather than throwing on a refusal, because for some
queries the refusal *is* the expected outcome and a thrown error would
be indistinguishable from "the socket went quiet". ⚠ A file that opens
one is `.dirty.` by that alone: the subscription stays registered. It
exists because the world-scan drive has to prove that a `world:` query
is refused as a subscription and not only as a one-shot, and there was
no seam for it.

⭐ **A wire file may not add a `subscribableFields` descriptor to make
itself assertable.** A state a flow needs and the projection cannot
reach is a card-surface finding, recorded like a `dirtiesWorld` reason —
the descriptor serves the card first and the test second.

⚠⚠ **The envelope ends the DISPATCH, not the OUTPUT.** Scenes travel to
the socket independently, so a line can arrive *after* the envelope that
reports the outcome. Outcomes are therefore clock-free and exact, while
`said()` is async and settles the socket first; after a run of commands
nobody read, call `drainProse()`. This is the single thing most likely
to look like a bug in the harness and not be one.

### Repeatable by default; `dirtiesWorld` is a CONTENT finding

A file is repeatable when it brings its own actor, its own money and its
own fixtures, and consumes only what the world REGENERATES. Those run
first. A file that cannot is named `<flow>.dirty.wire.test.ts`, exports
a `DIRTY_REASON`, and is batched to the end by the runner's sequencer;
after a run that executed dirty files, a reset is owed.

⭐⭐ **And the flag is a question for the owning trade, not a property of
the test.** `cooking.dirty` cannot run twice because it eats the
cookhouse's only cut of meat — *a cookhouse that ships one cut and never
produces another is a world that does not restock*. The first run's
findings list came back with: a teaching farm that can outfit exactly
one student; a tailor's shop whose single set of tools never returns; a
job board with no expiry; and a money faucet with no sink. Most should
turn out to be a producer that should be producing.

### ⭐⭐⭐ The scaffold — a drive proves a SYSTEM, whatever the world holds (test-world-lifecycle, 2026-11)

The owner: *"we have all sorts of wizard tools and other capabilities for
doing things at runtime in a running world — why can't tests just use that
stuff to stage whatever state they need regardless of whatever state the
world's already in? … at some point all this placeholder content is going
away for the real thing and we're still gonna need tests."* So a kernel or
platform drive:

- **stands in the scaffold** — the test-only `test-fixtures` pack at
  `/world/testbed` (`packages/wire/src/harness/scaffold.ts` names every
  place, thing, NPC and exit word; read its header map). Thirteen places on
  one zone and an annex: an outdoor plaza with a noticeboard and a greeter,
  a lit bank with an independent teller counter, a venue hall with three
  seats on three criteria, a shopfront that restocks to par, an unlit
  cellar behind a locked door with a free side, a trap, a forge and basin
  (the **works**, a second house of the forge kind run on rows alone: its
  `smith` seat carries `stokes` and a field jacket, held by Hedda; the
  kind fixture `/world/testbed/agent/kind-fixture` and its two children
  prove inheritance and removal — agent-taxonomy),
  a low door, a window, a keyless gate, a climb, a named Building, two
  Localities. It is never consumed: drives use it and stage around it.
  ⭐ The same pack is also the **reference world** (launch-world-fold,
  2026-12-11): Terminus and every placeholder locality — the ten former
  packs terminus, eternal-university, hearthworks, hearts-delight,
  hinkley-hills, hollow-mere, waponi-woo, rejection, newbie-wilds and
  world-seed — folded in at their unchanged paths (root `/world/terminus`).
  A content drive that still walks a Terminus place lists **`test-fixtures`**
  in its `packs:`, never one of the old ids. A live world boots none of it.
  To boot the **narrowed live world** (the deploy's own set: every root
  `@saxonberg/content-*` dependency minus the `testOnly` packs) on a dropped
  database — the recipe is the header of
  `packages/wire/tests/launch-world-fold-live.dirty.wire.test.ts`:

  ```bash
  pnpm --filter @saxonberg/server reset:db
  SAXONBERG_PACKS="$(node -e 'const fs=require("fs");const p=require("./package.json");console.log(Object.keys(p.dependencies).filter(k=>k.startsWith("@saxonberg/content-")).map(k=>k.slice(19)).filter(id=>!/^testOnly:\s*true/m.test(fs.readFileSync("packages/content/"+id+"/pack.yaml","utf8"))).join(","))')" \
  WIRE_BOOT=1 WIRE_PORT=2033 WIRE_BOOT_TIMEOUT=1800000 pnpm -C packages/wire exec vitest run <file>
  ```
  ⚠ The pack is `testOnly: true` — it installs only in a test world
  (`SAXONBERG_TEST_WORLD=1`, which every owned, kept, CI and soak world
  sets) and the live world refuses it on every boot
  ([content-packs.md](./subsystems/content-packs.md) § A test-only pack);
- **stages what it consumes**, inside the drive — `standIn(place, prefix)`
  logs a fresh character in at a scaffold place; `fundedAccount(handle, n)`
  opens an account at the testbed bank and funds it by the recorded
  `reserve override` (the governor's seat is put back); `standInNpc(s)`
  clones an NPC a drive may harm; `hand`, `stage`, `arrive` as before. A
  door, a trap or a seat is staged before it is relied on — never assumed
  from how the last drive left it;
- **stands the place it reads.** A place nobody has walked to is not in
  memory, and neither is what is in it: a drive that reads a room, one of
  its people or its box by path stands the ROOM first, never the person or
  the box, which would make a second one. Walk somebody in, `goto <path>`,
  or `stage(path)` with no method, which also waits for whoever is due
  there. An `eval` cannot stand a place. `evict(path)` lets one go again, by
  the residency sweep's own vetoes, and says which held it;
- **names no placeholder content** — `lint:wire-content` counts the files
  that still do (110 after build 1, ceiling only falls) and refuses any
  file carrying its own restart. ⚠ A `Session.open` with no
  `startLocation` lands on the world's default, which the regex cannot see:
  a migrated drive uses `standIn`, and the char-gen / re-login steps that
  land by default on purpose assert nothing about where.

A pass, per migrated file, is **fresh · the same world again (dirtied by
the other drives) · with Terminus and its dependents absent** —
`tools/wire-indifference` runs them (and the purge's own checks: `clean`
reads the money supply and the test characters before and after a run;
`crash` kills a run and reads the next two starts' purges); `--refusal`
boots an ordinary world and shows it refusing the pack; `--set "f g"`
narrows a leg to some files (the purge checks need only a few). ⚠ Its
`suite` leg — the WHOLE wire suite run first to dirty the world — is
opt-in: it took 6.5 h once and its own results do not count (owner,
2026-11-21).

⭐ **A step whose honest answer may be a question** — a bare verb with no
target, which the binder answers with a "Lock what?" prompt — uses
`Session.cmdOrPrompt(text)`: it cancels the prompt and returns it beside
the result, so the step can say the verb was understood without leaving the
session hanging (`cmd` waits out its timeout on an open prompt). And the
harness's `hand` returns once a fresh good is TITLED to its holder (custody
is derived after a move, so an act at once — `shelf consign` — read "isn't
yours" under load). ⚠ An id does not survive a re-login: a returning body
is fresh and what it carries comes back with new ids.

⭐ **A run cleans up after itself.** The runner purges once the world
answers (what a crashed run left) and again before it stops it
(`POST /auth/test-purge` → `TestHarnessApi.purgeTestLitter`): every
`wire-` character with an `@e2e.local` email — never `founder` — is
removed by each owner's own primitive (offices back to the founder
default, committee seats, scaffold titles, business seats), its money is
**retired to the reserve on the record** (`reserve retire`, reason `wire
purge`), its body and rows go, and strays in the scaffold's places are
destructed. The append-only ledgers are never touched. It prints one line
of counts; `WIRE_KEEP_LITTER=1` skips it (to inspect a character a kept
world holds). It never runs against `saxonberg_demo` — the runner refuses to
boot there at all.

⭐ **A drive can live in its pack.** The runner's second root is
`packages/content/*/wire/**/*.wire.test.ts`; such a drive imports
`@saxonberg/wire/harness` (a devDependency of the pack). The fixture pack's
own drive (`test-fixtures/wire/scaffold.wire.test.ts`) is the first.

⚠ **The old advice to drop the database before a dirty run is retired**
for every migrated drive: they run twice on one world by construction.
Build 2 (test-world-lifecycle-slate § Build 2) moves the pack drives, the
sweeps, the locality flows and the `-content` halves the same way.

### Attach or own

`pnpm wire` **attaches** to a world already running on 2010. It never
spawns and never kills — the server's `dev` script preflights by
KILLING whatever holds its port, and a runner that started its own
server would terminate the operator's game mid-run. (Playwright's
`webServer` did exactly that, repeatedly, and the fix was a config with
no `webServer` at all.)

`WIRE_BOOT=1 pnpm wire` (and CI, always) **owns** a world on port
**2012** — its own port, where the same preflight can only ever reap a
stale wire server. It gets no database of its own (one database per
worktree stands), so locally it REPLACES a dev server rather than
joining one.

⭐ **Keep the world between runs** (ceramics, 2026-10-21). The drive loop
is boot-bound — about six minutes a world — and most iterations change
only a drive file. `WIRE_BOOT=1 WIRE_KEEP_WORLD=1 pnpm wire <file>` boots
the world detached and leaves it standing (`.wire/kept-world.json` holds
its pid and port); `WIRE_REUSE=1 pnpm wire <file>` attaches to it as a
test world, so clock jumps still work, with no boot. Reboot only when
SOURCE or content changed — a running world holds the code it booted
with — and drop the worktree DB first when the drive is dirty. Stop it
with `kill -- -<pid>` (the process group: the pid is the `pnpm` wrapper, and the server is its grandchild).

⚠⚠ **Each worktree owns a `WIRE_PORT`** (fishing, 2026-09-18): two
owned boots on 2012 from sibling worktrees attach to EACH OTHER's world
(the first probe answers from the sibling's server — no fishing pack in
their world — while your own log shows no logins) and `bootOwnedWorld`'s
preflight kills whatever holds the port, i.e. the sibling's drive.
build-2 runs `WIRE_PORT=2013`; check `pgrep -f '[p]reload.js'` +
`readlink /proc/<pid>/cwd` before a boot. And **a wire test character is
DRESSED** (`TestHooks` puts the first aspiration's outfit on it, as
`enroll` does a real one — 2026-09-21): a naked body burns food on cold
at room temperature and starves in ~4.5 game hours, and the fishing
drive's angler collapsed at the seventh. A drive longer than that still
has to feed its character (`eat rations`) until the thermal dials are
right (`docs/slates/engine/thermal-slate.md`).

⚠⚠ The spawned server must not inherit `VITEST`: `preload.js` registers
the call-security loader only when it is unset, so a leaked env makes
the world boot with no module provenance and die on the first
`FromModule` policy — which reads exactly like a call-security defect.
`boot.ts` scrubs it, and `NODE_OPTIONS` with it.

### A drive is BORN a wire file

A build's exit criterion is still the DRIVE. What changed is where it
lives: the drive script IS a wire file, so it keeps running on every MR
instead of being written once and abandoned. `lint:drive-scripts` holds
`packages/server/scripts/drive-*.ts` at zero.

⭐⭐⭐ **This is not tidiness.** When the five one-off scripts were
migrated, two of them turned out to be RED on master and nobody could
have known, because nothing ran them: `drive-textiles` failed 5 of 16
checkpoints and `drive-identity` 6 of 18. Porting the Playwright specs
found a third (`job post` had grown a required condition clause). A
drive nobody runs decays silently, and decays fast.

### ⭐ The harness's client half lives in the MCP (the MCP build, 2026-12)

The socket half of the harness's `Session` — the socket, the envelope
parsing, the pending dispatch, the prose buffer, the prompt list, `cmd`,
`said`, `settle`, `cmdOrPrompt`, `close`, `plain` — is
**`GameConnection`** in `packages/mcp`, exported as
`@saxonberg/mcp/connection`. `Session` extends it through three protected
hooks (`intercept`, `onCommandStart`, `onProseRead`) and keeps everything
that is test-only: the test login, staging, the prose census. ⭐ **The
direction is ruled: a test depends on the program, never the reverse.**
`packages/wire` takes `@saxonberg/mcp` and `@modelcontextprotocol/sdk` as
devDependencies.

⭐ **A drive can drive the game through the MCP** instead of a socket of
its own: spawn the program with the SDK's `StdioClientTransport` and call
the five tools as an agent calls them (`mcp.dirty.wire.test.ts` is the
first). ⚠ Two traps: the SDK's stdio child inherits only `HOME LOGNAME
PATH SHELL TERM USER`, so pass `SAXONBERG_URL` and `SAXONBERG_TOKEN` in
`env` explicitly; and `node --import tsx` resolves `tsx` from the working
directory, so run the program with `cwd: packages/mcp`. Issue the token in
a `Session` first (`token` refuses agents), and read a refused start's line
from the child's stderr (`stderr: 'pipe'`). The program's prose read
(`takeProse`) decodes the MML entities a client would; `plain` does not,
because the wire drives assert the escaped form.

## ⭐⭐ The quiet box — timing is evidence only here (crowded-rooms, 2026-11)

A round trip is honest only on an idle box. Every number written into a
plan, an MR or a slate comes from a quiet-box run with the load beside it;
profiles on a busy box are for SHARES, never times.

**The procedure** (`tests/crowd-timing.wire.test.ts`):

1. Take the suite lock (`tools/lib/suite-lock.sh`).
2. List other Saxonberg servers (`pgrep -af '[p]reload.js'`, then
   `readlink /proc/<pid>/cwd`) and ask the sessions that own them to stop
   them. ⛔ Never kill a sibling's world.
3. Drop this worktree's database; run
   `WIRE_QUIET=1 WIRE_BOOT=1 WIRE_PORT=<yours> pnpm wire crowd-timing`.
4. The file's first act is the **precheck** (`quietBoxRefusal`): 1-minute
   load under 1.0, and no Saxonberg server or vitest outside its own
   process tree. A busy box fails `box not quiet: <what>`.
5. Throughout, each phase records the CPU the box spent outside the
   harness and its server (`foreignMeter`: `/proc/stat` busy, less the
   server's `/stats.cpu` and the harness's own). Over half a core marks
   the phase **inconclusive**, which fails under that name; re-run it.
   ⚠ Five live agent sessions plus the VS Code server are ~0.7 cores on
   their own with every sibling holding — a fresh boot's own tail reads as
   load too (the precheck in `call-security-performance.dirty` waits up to
   five minutes for it to settle).

⭐ **What the server SPENT its CPU on is a profile, not a timing**, and a
profile is honest on a busy box: `WIRE_CPU_PROF=<dir>` profiles the world,
and `packages/server/scripts/profile-layer.ts <file> --from <s> --to <s>`
reads the call-security layer's self time over an uptime window (the crowd
record's `marks`). `call-security-performance.wire.test.ts` is the
second quiet-box file: its gates are relative to a committed baseline
(`CSP_RECORD=1` writes it), and its refusal and hot-reload steps run on
every MR.

Without `WIRE_QUIET=1` every step reports itself skipped, by name. `crowd.
dirty` keeps the greeting count on every MR; `crowd.soak` keeps its generous
bounds after merge.

**The instruments** it reads: `/stats` carries `cpu` (the process's own
CPU, cumulative) and `loop` (an event-loop-delay histogram since boot,
never reset) — a reader takes two reads and subtracts, so readers never
disturb each other; `walkWrites` counts writes a walk made while holding
the world still (0 is the only healthy reading). `/healthz` is sampled from
a WORKER thread, so the harness's thirty sockets are not what it measures.
`WIRE_CPU_PROF=<dir>` profiles a wire world (the flags ride `tsx`'s
command line); a profile is written at a clean exit — stop the world with
SIGTERM. Slice it by the server uptime the crowd record marks per phase.

⭐ **`/stats.db` is the database's own numbers** (db-performance, 2026-11):
`pool` — `inUse` and `waiting` now, and since boot `waited` (check-outs
that started with every connection taken), `waitMs` (time spent getting
one) and `peakWaiting`; `roundTrips` (connection check-outs — one per wire
command, cursor `getMore`s included: the figure the host's latency
multiplies); `ops` and `byOp` — PersistenceManager calls and their wall
time, in total and per `<op> <collection>`. Always on: two clock reads and
a map write per op, honest enough to rank hot paths on any box (a COUNT is
evidence anywhere; a time only on the quiet box). `callers` — the query
trace's per-caller table — appears only with `SAXONBERG_QUERY_TRACE=1`,
which costs a stack per op, so a traced run's timings are not evidence.
`db-performance.dirty` is the third quiet-box file; `DBP_WORK=1` runs its
working and stop steps for their counts on a box that is not quiet.

⭐ **The tripwire is armed in every wire world**: the room's own reading
(the light walk, the sound gather, the smell fold, a card's projection)
holds the world still, and a write inside it THROWS in a test world
(`WalkWriteError`; perception.md § The room's reading holds the world
still). A drive that walks over a walk-time write fails there.

## The boot cost — what a wire run pays for a world

Measured 2026-09-06 in `build-1` against Atlas, per the wire-tests
requirements' specified procedure: `reset:db`, time from process start
to the port answering, twice cold and twice warm.

| boot | database | total |
|---|---|---|
| cold 1 | freshly dropped | **245.2s** |
| cold 2 | freshly dropped | **250.7s** |
| warm 1 | already seeded | **98.7s** |
| warm 2 | already seeded | **96.3s** |

Warm 2 was split further: **58.2s** from process start to
`AppBootstrap: world open`, then **38.1s** more before the HTTP port
accepted a connection.

**What it decides.** Seeding is ~150s of a cold boot — about 60% of it —
so a reset is genuinely expensive and `dirtiesWorld` batching earns its
keep: a suite that reset per file would pay four minutes per file. A
Mongo snapshot/restore reset path would attack the right 150s, and is
recorded as a candidate in the wire-suite growth slate rather than built
— nothing today needs a reset mid-run.

### ⭐ Remeasured 2026-12-12: the network was the boot (the local database)

The content grew, and with it the boot. In `soakprobe`, cold (`reset:db`),
through the wire harness with `WIRE_CPU_PROF` and a timestamped server log:

| database | cold boot to listening | pack install | CPU idle |
|---|---|---|---|
| Atlas dev cluster | **16m15s** | ~7½ min (row-by-row writes) | **86%** |
| local `mongo:7` (`tools/mongo-local`) | **4m13s** | **44 s** | 39% |

**What it decided.** An Atlas boot spends most of its wall time waiting on
round trips, not computing, so the snapshot/restore idea above would have
saved only the writes; the reads back would still cross the network. Every
worktree's dev and wire worlds run on the box's own MongoDB now:

```bash
tools/mongo-local up      # once per boot of the machine (it restarts with Docker)
tools/mongo-local use     # once per worktree: points packages/server/.env at it
tools/mongo-local status  # what is in it
```

`use` keeps the worktree's own `MONGODB_DATABASE` (one worktree, one
database, unchanged) and refuses `saxonberg_demo`; `use --atlas` puts the
Atlas line back. CI already ran its wire jobs on a throwaway `mongo:7`
service, so dev, CI and the harness share one engine. The live box stays on
Atlas.

What is left of the 4 minutes is CPU, and spread thin (2026-12-12 profile):
module loading through `tsx` (~30 s across the main and loader threads), the
call-security proxy and gates (~20 s), `MixinApi.getAllFieldMeta` (~6 s, a
cache candidate, but callers may mutate its result), GC ~10 s. No single
cheap win; a further cut is its own build.

⚠ **The 38 seconds after the world opens were a dev-only compile
watcher**: a full TypeScript watch program started at boot, ~2.4 GB of
heap that every wire run paid. It was removed on 2026-10-21; type-checking
is now per file, out of process, on `reload` / `typecheck` / a CMS save
([diagnostics.md](./subsystems/diagnostics.md) § Producer 3). A world now
binds its port as soon as it opens, and idles at ~600 MB.

### ⭐ Tests are scale-free

The world's scale is `WorldClockApi.DEFAULT_SCALE` — **4.25×** since the
one-clock build ([time.md § Why 4.25×](./subsystems/time.md)), 12× before
it — and ⭐ **no test may assume its value**, so a later change is a
constant and a law, never a test sweep. `lint:clock-scale` holds it
([lint-family.md](./lint-family.md)):

- **A real-time expectation goes through the clock.** A test that needs
  the real milliseconds a game span takes writes
  `WorldClockApi.toRealSeconds(gameS) * 1000` at the point of use (read
  when the test runs, never captured at module load) — never
  `SCALE = 12`, `/ 12` or any 12-based shape (ceiling **0**).
- **A provider test keeps a GAME-second counter and converts once.** A
  test that drives a now-provider holds the game time it means
  (`clockS += 3600`) and the provider converts it:
  `() => WorldClockApi.toRealSeconds(clockS) * 1000`. ⚠ Summing
  converted real-ms steps instead rounds under a host's own step (the
  metabolism's 60 s at 4.25×) and silently skips reconciles — the W1
  sweep found exactly that.
- **`setScale` belongs to the clock's own tests**
  (`mud/lib/time/__tests__/`), which set scales on purpose (the clock
  app's arithmetic is pinned at two scales there). Elsewhere the
  survivors pin `setScale(1)` so engaged-act arithmetic reads real ms as
  game ms, at a file ceiling that may fall and never rise.
- **Wire drives ask the world.** `POST /auth/test-clock` answers
  `{ now, scale }` (`TestHooks.clockScale()`); a drive that must WAIT for
  game time in real time uses the harness's `realMsFor(gameSeconds)`,
  and a drive that may jump uses `advanceWorldClock`.
- ⭐ **Just after a jump the world is slow to answer, and it is not hung**
  (sweep-2 W12). `advanceWorldClock` returns when the store is quiet, and
  every body in the world still has the skipped hours to live through: each
  takes them whole, in one synchronous go, at its first read. After six game
  hours the loop was busy 234 s of the next 240, in blocks of up to 73 s. So for
  five minutes after a jump the harness waits three minutes for an answer
  instead of thirty seconds. Never a player's experience: live hours pass one
  at a time.
- ⚠ **One wire file at a time on a kept world.** A run purges every test
  character at its START, so a probe opened beside a running drive ends that
  drive's people.
- ⚠ **What one drive leaves, the next one meets.** `stream-arrival` seats another
  Prime Minister, so nothing that needs the founder's offices runs after it on one
  world; `front-page.dirty` opens a vote and `public-calendar.dirty` wants none.
- **A `look` typed right behind `play`** waits its turn behind the pick, and the pick
  waits for the place to stand. Of master's soak time-outs that name their line, most
  were that `look`: the world was standing a room up, not losing a command.
- ⚠ **Time a thing on the monotonic clock.** Under WSL the wall clock can step some
  twelve seconds forward and back (two services set it), so a figure from
  `Date.now()` shows stalls that never were.
- **The tracked collections are recounted from a drive** with
  `recount(names)` (`POST /auth/test-recount`): each tracker against its source,
  and the schedules, feeds, subscriptions and objects that stand
  ([tracked-collections.md § Audit](./subsystems/tracked-collections.md)).

### ⚠ The clock ceiling — what a wire file cannot drive

At 4.25× **one real minute is four and a quarter game minutes**, and
there is no per-file override. That puts a hard ceiling on what a drive
can reach through the socket by waiting (a world the runner owns can
jump instead — `advanceWorldClock`):

| the world's clock | real time at 4.25× | drivable by waiting? |
|---|---|---|
| a smelt (two game minutes) | ~28 s | ✅ |
| a forge working (four game hours) | **~56 min** | ⚠ only by asserting the *start*, not the finish |
| a charcoal burn (three game days) | ~17 hours | ❌ |
| a growth arc, a maturation, a coppice rotation | days to weeks | ❌ |

⭐ So a wire drive proves the act **begins** honestly and a unit test
proves the completion does the right thing — which is the same split the
two tiers already draw, and the reason `metallurgy.dirty` consumes
authored charcoal rather than making its own.

⚠ **The missing piece is a compressed-clock boot group** — a declared
`packs`-style knob that boots the world at a much larger scale so a
durative arc is drivable end to end. Nothing has it today, and until
something does, *every* durative subsystem's finish is unit-tested only.
Recorded as the ceiling, not as a plan — the group itself is tracked in
`docs/slates/tech-debt/wire-suite-growth-slate.md`.

### ⭐⭐ A clock jump is LIVED time — feed the people in it

`advanceWorldClock` jumps the world; every body in it integrates the
whole gap on its next read, and integrates it honestly: from full,
hydration runs out in about eleven game hours (and dehydration kills
about three game days after the last drink), satiation in about thirty
(the one-clock rates, [metabolism.md § Rates](./subsystems/metabolism.md);
the run-16 deaths below were at the older, slower rates). The ceramics drives jump weeks
while bricks dry, and run 16 lost two characters to it — the potter
died of **starvation**, the brickmaker of **hyperthermia** (no water,
so no sweat, so the work's heat stayed in). Both read as broken
mechanisms first: a mug "too heavy to lift" (a starving body is weak),
then "your hand passes through it" (a shade).

A drive that jumps more than a day uses **`advanceLiving(duration,
sessions)`**: jumps of at most **four game hours**, each open session fed,
watered and brought current before each (`nourish(session)` → `POST /auth/test-nourish`,
topping `satiation`, `hydration` and `vitamin-c` up — a balanced diet:
fed bread and water through a game year, run 20's brickmaker and the
founder both bled to death of **scurvy**). The founder is fed too: every
drive's settle probe opens it where the drive works. ⚠ Why four hours:
a body's heat regulation treated a gap past `MAX_REASONABLE_GAP_SEC` (4 h;
the guard is retired since, sleep D14) as ABSENCE and sheds nothing over it, while a hyperthermia it already
carried keeps counting — run 22's liner rested eight hours after a day
at the pick and died of the work's own heat. ⛔ Not an `eval`, for the clock's
reason: a reserve top-up reconciles the body, the reconcile reads the
biome, and a parcel-bound eval may not. That stands for the
meals a person eats between checkpoints. It is setup, so it throws
when refused rather than letting the body die quietly three steps later.

## Adding a test

Nothing to do, unless your test touches the wired runtime — the Stuff
registry, the scheduler, world clock, events, MQL subscriptions,
shadows, the glob ripple. Then it needs:

```ts
import "../../../test-bootstrap";
```

`pnpm lint:test-bootstrap` will tell you, and `--fix` will insert it.
If you get `X is not a function` at collection time with no obvious
cause, you have found another import cycle — the same import fixes it,
and it is worth saying so at the site.

## ⭐ One stop, one restart, one budget (test-world-lifecycle W0, 2026-11)

Every stop the harness makes — the runner's teardown, `stopWorld()`,
`restartWorld()`, the preflight it runs before a boot — SIGTERMs the
**listener** and waits up to `WIRE_STOP_GRACE` (default **240 s**: a loaded
world measured ~3.5 min to capture what it held) for its shutdown save,
kills only when that runs out, and prints `wire: world stopped in <s>s —
shutdown captured N host(s), F failed` (or `KILLED at the grace`). Both
return the `TimedStop`, so a drive asserts `killed === false`. ⛔ A drive
never carries its own restart: the 17 copies this replaced killed the world
two seconds after asking it to stop, before its save, and dropped the heap
flag; `lint:wire-content` refuses a test file that imports the runner's
boot or names the preflight.

Two staging tools stand beside them, for a world this run owns:
**`killWorld()`** stops it with NO shutdown save — SIGKILL, never a SIGTERM
first, the staged crash (`restartWorld({ graceMs: 0 })` still sends SIGTERM
an instant ahead, so a sweep could start); and **`forceSnapshot(scope,
owner, state)`** writes a `holder_snapshots` record as given
(`/auth/test-force-snapshot`) — a doubled or a malformed snapshot, for the
boot audit's surplus and incomplete arms (money-sweep).

**The boot budget** is `WIRE_BOOT_TIMEOUT`, default **900 s**, read by the
boot and the reuse wait alike (the old 420 s cut a fresh boot off — the
drilling drive found it with the world fine and the probe no longer
asking). **The heap flag** — `--heapsnapshot-near-heap-limit=1` into
`.wire/heap/` — rides every world the runner starts, owned, kept or
restarted (`WIRE_HEAP_SNAPSHOT=0` drops it; CI excludes the directory from
its artifact).

### ⭐⭐ And three mint shapes, so the next drive starts from the answer

Every drive that needs kit in a player's hands has reinvented this, and
all four shapes have now been tried in one file:

| shape | what happens |
|---|---|
| `eval --parcel` | used to ⛔ **take the server down** — `sandbox boundary denied fromStored()` as an unhandled rejection. Since the soak-harness build every promise an eval's Api call returns is held: a refused clone answers `late: StuffApi.clone — …` on the result line (or in the mudlog) and the world stays up. The boundary still refuses a circle-scoped clone of a field row |
| `clone … --here` (second session) | lands on the FLOOR, so it needs a `get` — and a `get` resolves by keyword against everything in reach, so it can bind a shop's stock (held goods are not gettable) or an ambiguous instrument |
| `clone …` (the player itself) | ⚠ **`access-denied`** — cloning a row is an authoring act gated on HELD EXTENTS, and `wizard: true` is the code-trust axis and confers no title. A fresh test character has no extents and never will |
| ⭐ `clone … --into <handle>` (the founder) | permitted, lands in the hands that need it, and no `get` is involved |

⚠ The third row is the one that costs the most time, because the failure
surfaces far away: no instrument in hand reads as *the instrument is not
in reach*, which looks like a defect in the reading ladder.

## ⭐ Tests state who acts — `TestHarnessApi.actAs` (call-security pass)

A protective method checks the actor it is handed against who the engine
says is acting (`AccessApi.requireActor`), and a command run on a body is
gated unless that body is acting. A unit test that calls such a method, or
a controller's `execute(model, ctx)`, with no frame at all is "nobody
acting" and is refused. Say who acts:
`TestHarnessApi.actAs(person, () => thing.lock(person))`;
`TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(model, ctx))`.
There is no test-environment branch in the check. A test that spies
`ExecutionContextApi.getActingAuthor` to set a REST principal spies
`getActor` alike. Staging through `TestHarnessApi.stage` runs as the
system (`test-stage`) and may set state on anybody's behalf.

## ⚠ Races a drive must wait out (the sleep finalize, 2026-11-30)

Each of these failed a green-in-unit build's drive or walk, and each was found
only by reading the ORDER of `packages/wire/.wire/server.log` — never guess:

- **`Session.close()` only sends the frame.** A clock jump sent straight after
  it can reach the server first, so the body signs out after the jump with its
  leaving stamped past the gap. **`await session.signOut()`** (#190) closes and
  resolves when the server says the body is out (`POST /auth/test-left`); it
  throws when something holds the body in the world. Never a fixed sleep.
- **Dressing is an engagement.** `wear` answers `ok` at once and the garment
  goes on later; `lie` (or any act) straight after interrupts it. Await the
  *"You put on"* frame.
- **Closing a browser page is a DROP, not a sign-out** (held two hours, sleep
  D13). An e2e station that means *sign out* signs out from the account menu.
- **Playwright runs a spec's tests in parallel** (`fullyParallel`): a station
  that jumps the clock lands on its neighbor's world. Such a spec is
  `test.describe.configure({ mode: 'serial' })`.
- **A fresh account's third line in a minute** meets moderation's first-hour
  bucket: a drive about something else widens the two `newAccount` dials for its
  run and puts them back (the sleep drive's `AUTOMOD`).
- **Never edit source while a drive runs**: the world hot-reloads mid-run and
  the result is garbage. Probe a kept world instead (`WIRE_KEEP_WORLD=1`, then
  `WIRE_REUSE=1` with a throwaway test file) — seconds, not a re-drive.

### A staging command that was refused fails the step

Every command a drive sends to set something up is checked: `expectOk(await founder.cmd(…))`, or the state it was to leave
is read back. Never `.catch(() => undefined)` on one, and never an unread status. A timeout that may be ignored is caught
by itself, not with the refusals.

- *Evidence:* food and drink !936. `testharness beat stew caters` names **players** only and was refused every time, for
  days, under a `.catch`. Steps 23 and 32 passed whenever a natural beat happened to come, and were written down as flakes
  when one did not. The refusal was found by printing the command's own answer, once.
- **To nudge an NPC**, call its own `fireBeat` from `eval`, for one duty, and wait for that errand to end. Forced on top of its
  natural beats it does two errands at once, which nothing in the game does, and one of them can hang (#475). Where the
  step can wait, let its own beats come.
- **A step edited after its green run has not been run.** Run it again before the record says so.

## Open: test seams a drive would want

- ~~**A runtime weather pin for drives**~~ — shipped by the soak-harness build:
  `pinWeather` / `unpinWeather` and `testharness weather` (§ Staging, above).
