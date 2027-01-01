---
name: finalize
description: Pre-merge sweep of a feature branch. Use after MR comments are resolved and before merging, to run the final code+docs audit, confirm the build was driven, graduate knowledge into docs/subsystems/, retire ephemeral plan and requirements docs, decide slate retention, and produce the sweep commit. Stops at a commit ready for merge; does not merge.
---

# Finalize

Drives Phase 5 of the workflow: the pre-merge sweep.

Read `docs/workflow.md` for the artifact taxonomy and retirement
rules. This skill walks the full sweep — code audit, doc sweep,
retirement decisions, the commit — and stops at a clean commit
ready for the user to merge.

## Inputs

- The current feature branch (already checked out).
- The target branch — always `master`.
- The requirements doc, plan doc, and seeding slate(s) for this
  build — the requirements doc carries the **drive script**, the plan
  carries the **drive record** (under `docs/requirements/`,
  `docs/plans/`, and
  `docs/slates/<kind>/` — see `docs/slates/README.md` for the
  folders).

## What to do

### 0. Take stock

⭐ **Record the phase** — `echo finalize > .build-phase`, and leave it there for the whole sweep.
The status bars read it. The guard in `tools/hooks/` lets the full suite and `lint:family` run in
`finalize` (as in `suite`), and the bar's suite-lock marker shows when one is running. (Until
2026-12-06 the sweep flipped to `suite` for each run, so a finalizing build's bar read `suite`,
which could have been any phase.)


- `git diff <target>...HEAD --stat` — see the full branch
  changeset.
- `git log --oneline <target>..HEAD` — see the commit story.
- Locate the requirements doc, plan doc, and seeding slate(s).
  Confirm with the user if any are ambiguous.

⛔ **Then list what already ran on this code, and run only what is missing.** The checks below are what must be *true* at the
merge, not a list to run from the top. For each one (tests by file, types, the lint family, each drive, the walk) write when
it last ran and what source has changed since. A test file that passed and whose code has not changed since is done, whoever
ran it and under whatever command; the suite is owed only the files nobody has run. Work out the time from **that** list, and
say what you would skip and what the risk is, before the owner has to ask. Skipping a drive, the walk or the family is still
the owner's word, quoted. *Evidence:* American spelling !957. The session quoted two hours. 1,882 server test files, 50 packs
and all 160 gates had passed that afternoon. The owner: *"two hours?? … do we really want to wait 2 hours to make those
changes since they're also going to need their own test runs?"* What was really missing took 25 minutes.

### 1. Code audit pass

Diff the whole branch (`<target>...HEAD`) and review *as if you
are a fresh reviewer who has not seen the build*. ⭐ Start with
[docs/review-questions.md](../../../docs/review-questions.md): every P
and B question, checked against the diff — above all P1, *every new
mixin, Api, class, hook, registry and document kind, and what was
already doing its job*. A question the build skipped is found here or
in the owner's review; here is cheaper.

⛔ **The audit comes first; the long checks wait for it.** Start the lint family, the drives and the suite only once
the audit is back and its fixes are committed. Meanwhile run nothing the fixes would stale. After the last fix, run the
cheap gates that read what it touched **by name** (a moved row: `lint:folders`; a line near a mixin factory:
`lint:mixin-order`), then the family, then the suite: each once. *Evidence:* hotfix !939. A 51-minute family run was
spent on source the audit then changed; the next one ended red on two gates that take seconds each, and the suite was
stopped an hour in to fix them.

⭐⭐ **And spawn an independent audit — every time, unprompted.** The session
that built the branch reads it anchored on its own intent; a fresh reader does
not. Start one read-only agent (it edits nothing, runs no suite, boots
nothing) in parallel with your own pass. Give it the diff, `review-questions.md`
and the antipatterns for the areas touched — **the code, not your conclusions**
— and ask it for findings ranked most severe first, each marked CONFIRMED (it
read the code path) or PLAUSIBLE. Always include these asks:

- **privacy** — any path by which a person's identity, account, address, a
  reporter, or someone's private lines reach a reader who should not have
  them (an Api return, a route, a log line, an envelope, a reply that names
  someone);
- **open gates** — new Api statics or methods with no `@CallSecurity`, or a
  policy looser than its doc;
- **leftovers** — dead code and stale names from approaches review replaced;
- **P5 and P17** — controllers deciding, and events or broadcasts wider than
  their audience.
- ⛔ **Not a finding: the executive can edit what it runs.** The executive writes
  the code and the content, office rows and an organization's authority
  included; if what it writes doesn't do what the law says, the court strikes
  it down. Tell the auditor not to report "the PM (or their staff) could
  rewrite X" as a hole — the check on the executive is judicial, not a lock
  (owner, archive !799).
- ⭐ **Duck typing (P4)** — the owner's first pet peeve, and **especially the
  shapes `lint:duck-typing` cannot see**: a truthiness probe (`if (x.getFoo)`,
  `x.getFoo && x.getFoo()`), a method pulled out through a structural cast
  (`const get = (x as { getHolder?: … }).getHolder`), a cast to a method shape
  called without `?.`, `Reflect.has` / `hasOwnProperty` on a method name. Each
  wants the predicate (`MixinApi.isX`), a protocol mixin with a refusing
  default, or an interface the compiler checks. ⚠ The lint is a **ratchet**:
  a branch can add a probe while removing one elsewhere and stay green — so
  the audit reads the **diff**, not the count.
- ⛔⛔ **Gate dodges** — any code that meets a gate's letter while defeating its
  reason: a scan behind a new Api name, a scan the regex cannot see (`for…of`
  over `all*` / `connectedAvatars` / `findAll()` / `find({})`), an
  exemption-shaped reshape (`@quiet`, `@nothing`, a boolean return,
  `@internal`). For every new or moved read, ask **P34** (whose state changes
  when this answer changes, and does the method live there?), **P35** (what
  event keeps this read current?) and **P36** (does each call cost in
  proportion to the answer, or to the world?). *Evidence:* the 2026-12-23 audit
  of master — 19 of the 25 worst candidates were workarounds.

Verify each CONFIRMED finding in the code yourself before acting on it, fix in
place, and put any finding that needs a values call to the owner. *Evidence:*
moderation go-live !755 — after review and a 24/24 drive, the audit found that
ignoring someone by line printed an anonymous speaker's real name, five
ungated statics that let any script link alts by account key, and other
people's DMs copied into report evidence.

Then look for:

- **Bad smells that crept in during MR iteration.** Casts (`as any`,
  `as unknown as X`), commented-out code, stub comments
  ("Idempotent in spirit"), TODOs without owners, dead helpers
  left over from a removed approach.
- **Antipattern violations.** Cross-reference
  `docs/antipatterns.md` — the index: its Universal rules, then the
  layer files and subsystem Pitfalls **for the areas the diff touches**
  rather than walking all of it. The judgment-greps
  below are the recurring few; ⭐ when one keeps recurring, the fix is
  to give it a census and a ratchet (`docs/lint-family.md`), not to add
  another paragraph here. Direct calls into mechanism where an Api
  method exists. Field-shaped inter-Stuff access. `obj.destroy()`
  instead of `StuffApi.destruct`. Two-word verbs. Etc.

  Part of this is mechanized — run the **whole** lint family and treat
  any failure as a blocker:

  ```bash
  pnpm -C packages/server lint:family
  ```

  ⚠ Do not name a subset here. The roster is derived from
  `package.json`, so this one command always runs every gate; the
  three-gate list this skill used to carry named 3 of 25. Per-gate
  rationale: `docs/lint-family.md`.

  The rest is judgment-grep — the lints can't catch these, so eyeball
  the branch diff for them:

  - **`ApiOnly` on an object mutator.** `git diff <target>...HEAD |
    grep -n 'SecurityPolicies.ApiOnly'` — any NEW `@CallSecurity(
    SecurityPolicies.ApiOnly)` on a *Stuff/mixin* method (not an Api
    static) is the "gate says nothing about who" antipattern. It wants
    a participant contract (`FromClass`/`FromMixin` + relational
    `where`). See `docs/antipatterns.md § ApiOnly as a Substitute for
    a Real Security Contract`.
  - **New `create()` sites.** `git diff <target>...HEAD | grep -nE
    'StuffApi\.(create|createSync)\('` — each new call must fit one of
    the four recognized categories (live-ref relational, minted
    unique, transient vessel, framework fallback). A
    statically-describable fixture/item/NPC/room wants a template +
    seed instead. See `docs/antipatterns.md § StuffApi.create()
    Instead of a Template`.
  - **A `*Logic` tier that holds no logic.** A new `platform/idea/api/<X>Logic.ts`
    whose every method is a verbatim forward to a registry/state
    singleton — collapse it (facade → registry direct). See
    `docs/antipatterns.md § A *Logic Tier That Holds No Logic`.
  - **`findReachable`-shaped manual walks.** A hand-rolled multi-leg
    containment/reachability walk with a predicate — should be an MQL
    seed (`person`/`reachable`) + local narrowing, or system mode for
    engine bookkeeping.
- **Missed requirements.** Walk the requirements doc's acceptance
  criteria — which are **observable from outside the code**, so
  satisfy them by *observing*, not by pointing at a test. Pointing at
  a test proves the test exists; the drives kept finding features
  whose tests passed and which no player could reach. The plan's
  wave acceptance and gate list is the place where tests count.
- **Stale doc references.** Comments or docstrings pointing at
  retired plan or requirements docs (`(see plan Q15)` style),
  retired Api names, renamed methods.
- **Privacy & contract.** `#`-private slots reachable through
  legitimate paths (proxy interaction). `public` fields where
  inter-Stuff readers should use a getter. Mixin internal state
  exposed by accident.

Fix issues in place. Don't open a separate branch.

### 2. The drive — prove it runs

⭐ **Fix, fix, fix — then verify** ([build § *Fix, fix, fix*](../build/SKILL.md)): collect every failure the sweep
finds, triage blocking vs deferred (a `deferred` issue for what does not block), fix the batch, and re-run each
expensive check **once** after it — never fix-test-fix-test.

⭐ **List the older drives the requirements name as green, and run them first.** A build's requirements often say which
existing drives must pass, outside the numbered steps, so the step count never shows a missing one. Read that line at
the start of the sweep, run each on the branch, and run a red one on master at the same time to learn whose it is. Red
on master too is still not green: repair the drive, or ask the owner. *Evidence:* sweep-2 !937. The plan had noted
`grain-chain` as named and not run; it was found red, on master as well, at 11 pm, with the suite already on its last
run. The repair took ten minutes and the suite had to start again.

⭐ **A change that should alter no behavior is compared with master, not asked to be green.** For a rename, a move or a
refactor, run the same drive on plain master and on the branch, each on a fresh database, and compare them step by step, the
failures' own words included. A drive that has gone stale still answers this: the same step failing the same way on both
sides is the proof you want. A step that differs is yours until shown otherwise: find where the two runs part, and run that
step alone in a fresh world. The soak session can run master's side while you run yours. File the stale drive.
*Evidence:* !957. Paint and cover were red on master too (#478); all 32 steps matched. One ceramics step differed because
passers-by moved differently, and it passed alone.

⛔ **A failure that comes and goes is traced to its cause, never re-run until it is green.** A green re-run says it is
rare, not that it is explained. Keep the failing run's whole log (a restart step overwrites the server's), make the step
say what it saw, then **cause the failure on purpose** from the suspected cause: that is the proof. A guess is written
as a guess until then, and a check that finds nothing needs a positive control. *Evidence:* sweep-2 !937. `hiring` said
*No such person.* in about one run in eight. Three guesses were wrong; a sign-in racing a sign-out then reproduced it 14
times in 96 (#462).

⭐⭐ **Tests build state; they never use it.** Every build that was
driven found defects the suite could not: cooking 6, textiles 3, and
metal-chain's drive surfaced `five pre-existing boot-breaking defects`
that predated the build entirely.

⛔⛔⛔ **No merge waits on the clock — never run a `span` step here.**
Only the **blocking drive** (instant, short and staged steps) is checked
at the sweep, and every span step must have its staged twin there. ⭐
**Decide per step how the assertion is made:** where the step checks
**the player's experience** — can a player do this with what a player
has — assert through player verbs and player-held tools only; where it
checks that nothing else broke, staged wizard setup is fine. The step's
`player` / `staged` tag says which. Confirm the **soak drive** exists — the FILE, `ls packages/wire/tests/<name>.soak*.wire.test.ts`, not its name in the MR (!822 named one that was never written) — its steps are tagged, and the
MR description names it for the soak lane, which runs it after merge.
If a span step is sitting in the blocking drive, move it to the soak
drive — do not wait on it. See `docs/workflow.md § No merge waits on
the clock`.

The drive script lives in the requirements doc; the drive **record**
is appended to the plan (`farming-plan.md § Checkpoint A` is the
precedent). By this phase it should already have been run — it is the
exit criterion for the merge, run alongside review once the MR is open.

⭐⭐ **Graduation — the drive must have landed IN the suite, not beside
it.** From 2026-09-08 a drive is written as a wire file and keeps
running on every MR:

```bash
pnpm -C packages/server lint:drive-scripts   # ceiling 0; part of lint:family
ls packages/wire/tests/                      # the feature's file is here
```

Confirm it declares the packs its flow needs, and that its dirtiness is
honest — a `.dirty.` name iff it exports a `DIRTY_REASON`, and the
reason says what it CONSUMES. ⭐ Each dirty reason is a question for the
owning trade (a producer that should be producing): offer it to that
trade's slate as a one-line finding here. The wire build reports them;
it does not fix them.

⚠ Why this check exists: the five retired one-off drive scripts were
each dead the day after their MR merged, and when they were finally
migrated **two of them had been failing on master with nobody able to
know** (`drive-textiles` 5 of 16 checkpoints, `drive-identity` 6 of 18).
A drive nobody runs decays silently.

⭐ **The blocking drive re-runs HERE only if a review change touched what
it exercises** (owner, 2026-12-06: *"are we verifying things we actually
think might be broken or are we just going through motions"*). List the
branch's own commits since the code-complete drive record, and judge them
the way `/merge` § 1b judges a merge of master: name the files, and say
whether the drive's flows go through them. Untouched → the code-complete
drive stands; record it again with the new fingerprint and say why.
Touched or unsure → re-drive. A sibling's drive is owed only when this
branch's diff touches what that drive exercises; name the overlap. The
**walk runs here, once**, on the code that will land. Nothing
here is clock-hungry: span steps are the soak lane's, after merge. Merge master in FIRST (a sibling's merge can change
what the drive meets), drop the worktree's own database (`pnpm --filter @saxonberg/server reset:db` — before EVERY full run of a `.dirty.` drive, re-runs included), boot ONE world
on a worktree-unique `WIRE_PORT`, and run them against it.

⭐⭐ **The drive and the walk are the LAST things the sweep runs** — after
the final merge of master and after the last change of this branch's own
(a review fix, a doc-driven code tweak, an owner ask during the sweep).
Order: merge master → drive → walk → suite (or the suite first; it is
recorded by fingerprint either way). Any source change after the drive —
this branch's own or a merge of master — is judged by `/merge` § 1b (does
it touch what the drive or walk exercises?), never assumed either way.

**Record the run** the moment it is green — `/merge` checks 6–7 read this
line and nothing else (the plan holding the drive record is retired by § 4
before the merge, so a record in the plan cannot be found at merge time):

```bash
printf '%s %s %s drive %s walk %s%s\n' "$(tools/source-fingerprint)" \
  "$(git rev-parse --short HEAD)" "$(date -Iseconds)" "<steps driven>/<steps in script>" \
  "<stations walked>/<stations>" "<waivers, or nothing>" \
  > .suite/drive-green
```

⛔⛔ **The drive count is REQUIREMENT STEPS, not tests.** The denominator
is the number of steps in the requirements doc's blocking drive, and a step
counts only if a test drove it green. A wire file of 17 green tests that
covers 15 of 18 steps is `drive 15/18`, never `17/17`. Every step not
driven is listed by number at the end of the line with the owner's waiver
quoted. `waived 8,14,15: "<the owner's words>"`. A step with no quoted
waiver means the drive is not complete, whatever the reason it wasn't run.
(Owner, 2026-11-29, MR !688: the record read `drive 17/17` with steps 8, 14 and 15
never driven. The sweep said "every check passes", and `/merge` found the
gap. *"Why did finalize say we were merge ready when we weren't?"*)

Run it from a clean, pushed tree (the fingerprint is the committed tree).
`.suite/` is ignored, so the record stays local to the worktree, as
`.suite/green` does.

- **Record present.** Read it. Confirm every step of the script was
  actually run, and that anything it found was fixed rather than
  noted.
- ⭐⭐ **A step you cannot drive is a question for the owner NOW, during
  the sweep.** Do not leave it for `/merge` to find. When a step cannot be
  driven (no staging can reach it, or it needs a tool the build doesn't
  have), ask the owner in the sweep itself. Give the step, why it can't
  run, what proves it instead (a unit test, by name), and what driving it
  would take, with a time. Then ask: build it now, or waive it? Record
  the answer on the drive line. ⛔ **Disclosing a gap is not a waiver.**
  A reason in the MR description, a note in the plan or a parenthetical
  on the record line is information, not consent. Only the owner's words,
  quoted, waive a step.
- **Record absent.** The build skipped its exit criterion. **Run the
  blocking drive now** (never the soak drive), before the sweep commit — and expect it to find things,
  because it always has.

Then check the **reachability chain** for each capability the build
added — the five links, each of which fails closed and *silent*:

| link | the failure it prevents |
|---|---|
| **verb** | a capability with no way to invoke it |
| **affordance** | a verb nothing confers (⚠ an affordance is a static on a class; a row's `commandContributions:` is dead silently) |
| **data** | the enabling rows absent — `feel`/`taste` shipped and had never run |
| **load** | nothing loads the row when it is used — the reference-Idea trap, three times. The fix is load on use by following an authored reference, never a boot entry |
| **arg gate** | a view's `args[].requires` names a mixin the verb's real targets don't compose — `hammer` required `DurableMixin` and no metal stock has one, so every `hammer <target>` died at the binder while 34 controller tests stayed green |

⚠ The last one is why a wire drive is not the whole exit criterion: it
asserts the envelope, and the binder sits upstream of it only for
targets the harness happens to name. **Walk it in a browser** — the
metallurgy build's browser walk found six things its 13-checkpoint wire
drive could not, including that the drive had never actually smelted.
⚠ The walk belongs to the BUILD (review question B3) — here it is
**verified**, not first run: confirm `e2e/tests/<feature>-walk.spec.ts`
exists and ran green. A first walk at /finalize is a late walk; the
river build's found eight defects that way.

### 3. Doc sweep pass

For each subsystem the build touched:

- **Read `docs/subsystems/<name>.md`** and identify any claims that
  the build changed the truth of. Update them.
- **History note.** If the build's design→implementation shift was
  load-bearing (e.g. moved an Api method onto a class), add a
  brief history note at the bottom of the subsystem doc with a
  commit-range pointer. See the activity-subsystem and
  zone-subsystem precedents.
- **Surface naming changes.** If the build renamed public surface,
  search the whole `docs/` tree for the old name and update.

- ⭐ **The player-facing version — the pack's wiki pages.** Each pack ships
  the wiki pages for what it adds (`<slug>.wiki.yaml`, in `documents/wiki/<namespace>/`);
  write or update them for what this build added. Explain processes
  openly (the anti-wiki rule: knowing never substitutes for doing); put
  discovery content behind spoiler levels; **transclude live values,
  never restate a number**; cross-link `help` rather than duplicate it.
  See `docs/slates/platform/wiki-content-slate.md`.

Then walk the meta-docs:

- **`CLAUDE.md`** — the Documentation Map at the top references
  every subsystem doc with a **one-line** blurb. If the build added
  a new subsystem doc, add a one-line map entry. NEVER expand an
  existing blurb into a summary — the doc owns all detail, and
  CLAUDE.md loads into every session's context (this map once grew
  to 128 KB of duplicated abstracts and had to be re-compressed).
  Same rule for the MongoDB Collections list: one line, pointing at
  the owning subsystem doc.
- **`docs/architecture.md`** — module taxonomy, mixin tables. New
  mixins, new Stuff classes, new Api classes go here.
- **`docs/antipatterns.md`** — if the build introduced a new
  pattern that should be preferred over a now-deprecated one, add
  a row.
- **`docs/ref-shapes.md`** — if the build added new reference-shape
  call sites (Pattern A / B / C / R2.1–R2.4), surface them.
- **`docs/roadmap.md`** — strike completed items.

### 4. Retirement decisions

Per `docs/workflow.md`:

- **Requirements doc** — *always retired*. `git rm
  docs/requirements/<feature>-requirements.md`.
- **Plan doc** — retire unless it preserves deferred-wave reference.
  Check the plan: does it have sections that explicitly describe
  work *not* in this build (e.g. "Wave 2 — deferred")? If yes,
  keep the plan; otherwise `git rm`.
- **Slate(s)** — kept by default. Retire *only* when the slate's
  design surface is fully absorbed. Signs the slate can retire:
  no open questions remain, no deferred design space, and a
  subsystem doc now covers everything the slate covered. Before
  retiring, salvage any remaining open questions into the
  consuming subsystem doc (the "graduate slate to subsystem doc"
  pattern — see the activity sweep and the stackable-slate
  retirement).

Surface the retirement decisions to the user before deleting.

When a slate retires, is added, or its status block changes, run
`./tools/slate-index` — it regenerates `docs/slates/README.md` and every
folder's README from the slates' own status blocks. The folder is the
KIND of work and does not change when the status or size does; a new
slate goes in the folder whose README sentence describes it.

### 5. Validation

⛔⛔ **Catch up with master FIRST — immediately before the suite, not at
the start of the sweep.** `git fetch origin master`; if it is ahead, merge it
into the branch (yours to do, never ask), push, then run the suite. A suite
run before a catch-up merge is invalidated by it: the green record is keyed
to the exact source. ⭐ And if the walk's subject changed since it last ran
(any source commit touching what it walks), **re-run the walk** — never
record "only small changes since" in place of a run; waiving a check is the
owner's call, not yours.

⭐ **The order is catch-up → drive → walk → suite.** ⛔ **A source change
after the drive — this branch's own commit or a merge of master — stales the
drive and the walk only if it touches what they exercise** (owner, 2026-12-11:
*"if you have to completely start over for every merge that happens, well,
why?"* — first-hour re-drove three times, for a `Store` fallback, a roster
station and a pocket-merge fix, none of which the testbed drive goes through) —
judge it with the impact line ([build § *Merging master*](../build/SKILL.md)),
the same judgment `/merge` § 1b makes, written in the plan at the moment of the
merge. Never re-drive by reflex: master moves several times a day while four
builds land, and a rule of "any source re-drives" backs every build up behind
every other (owner, 2026-12-05: *"are you even looking at the content that's
being merged in?"*). Write the judgment on the record line (`judged: …`), so
`/merge` shows why the record stands. The suite record is fingerprinted, so a
changed fingerprint wants either a run or a waiver line — see § 5's *what
could the suite catch?* (The which build, 2026-11-24, is the other side: persistence-
model touched what its drive exercised, nobody judged it, and `/merge`
refused.) A docs-only master move spends nothing; merge it or leave it.

⛔ **Never wrap `tools/suite` in `timeout`.** Its lock wait counts against
the timer, so a contended machine kills a passing run (the which build lost
two that way). If a run is interrupted anyway, resume it with
`tools/suite --from <package>` on the same commit: the resume records green
when every package has a pass for that exact source fingerprint
(`.suite/progress`), so the work already done is not thrown away.

`echo suite > .build-phase` first — the guard in `tools/hooks/` refuses the
full suite and `lint:family` in any other phase.

⚠⚠ **The full suite costs ~15 minutes, and a green run stays valid
until a SOURCE file changes.** Read `docs/testing.md` § *A full run
stays valid until SOURCE changes*. Before starting one, check
mechanically — "I am about to commit" is not a reason:

```bash
git status --short | grep -vE '^.. (docs/|CLAUDE\.md|.*\.md$|packages/content/)'
```

- **Empty output** — the last full run still stands. **Do not re-run
  it.** Cite the number it gave in the sweep commit and move on. A
  docs-only sweep rides CI's gate job; re-running locally is doing CI's
  work by hand.
- **Non-empty** — first ask, in one sentence: **what in this change could the suite catch?**
  - Something that reaches many packages (a kernel substrate others compose, a shared mechanism) → the full suite
    once, with `tools/suite` (never a bare `pnpm test`; see `/build` § 4).
  - ⭐ Something narrow (the change's own subsystem and the packs that read it) → run **those** tests
    (`test:near`, the touched packs' vitest), then a **waiver line** naming the change, why nothing else can see it,
    and the tests that covered it, with their counts. A master merge over a green suite is the usual case.
  - ⭐ Nothing (a tool nothing imports, a `package.json` script line, `e2e/`, `.claude/`) → **decide, don't ask**:
    run the cheap check that does cover it (the new gate itself, `lint:family --list` for its enrollment, the walk
    for `e2e/`), then record a **waiver line** in place of the run and move on:

    ```bash
    printf '%s %s waived: %s\n' "$(tools/source-fingerprint)" "$(git rev-parse --short HEAD)" \
      "<what changed>; <why no test can see it>; <what covered it>" > .suite/green
    ```

    `/merge` check 4 accepts it and shows the reason to the owner, who can veto it after the fact. A wrong waiver
    costs one suite later — the price of running it now — so the owner is never stopped to decide it (owner,
    2026-12-01: *"I'm trying to make our processes more intelligent, not make them stop and have to ask"*).

Either way:

- `pnpm build` — type-clean (cheap; always run).
- `pnpm lint` + `pnpm -C packages/server lint:family` — clean (cheap;
  always run). ⚠ Never name a count or a subset: the roster is derived.

If anything fails, fix before committing. Don't ship a sweep commit
that breaks the suite — but don't buy that assurance twice.

### 6. The sweep commit

Two acceptable shapes (both have precedent in this repo):

**Combined.** One commit:
```
docs: pre-merge sweep for the <feature> build

<bulleted summary of code changes, doc changes, retirements>
```

**Split.** Two commits:
```
refactor(<area>): self-review cleanup + post-merge docs sweep
<bullets>

docs: retire <feature> plan and requirements
<one-line rationale>
```

Use *split* when the code cleanup and the retirement are
substantive enough to read separately. Use *combined* when they're
tightly coupled (the spawn-substrate sweep is the recent canonical
example).

Commit message rules:
- Lead with the build name.
- Bullet list of substantive changes (code: file → what; docs:
  file → what; retired: which files).
- End with a one-line status note: "All N tests pass; build is
  type-clean."

⭐ **The deploy need rides the diff, never the message.** If the build's
files undersell what the box must do with it (a reset, a restart the
classifier cannot see), `deploy/needs/<branch-slug>.yaml` is in the
branch (`need:` one of live · new things only · content · client ·
restart · reset, `why:` one line; `lint:deploy-needs`). Delete any
free-text *"deploy needs …"* note from the MR description and the
commits — the box reads the file, nobody reads the note.
- Include the attribution trailer the session's system reminder gives
  (the model name changes; do not hardcode one).

### 7. Stop

Before handing back: `.suite/green` and `.suite/drive-green` both carry the
fingerprint of the pushed head. If a change of this branch's own landed
after either, run what it staled — that is the sweep, not `/merge`'s job.

⛔⛔⛔ **Before you say "done", run `/merge`'s nine checks yourself**
(`.claude/skills/merge/SKILL.md` § 1) — fetch master AGAIN (it moves while
the suite runs), compare `.suite/green` with `tools/source-fingerprint`,
confirm the walk and drive ran after the last source commit, and that the
drive line reads N/N steps or quotes a waiver for every missing step. If master moved
during the suite, catch up and re-verify now. Report the nine-check table.
⛔ **Hold each check to the letter of `/merge`'s table, and never wait on the owner with one unmet.** A family run from
before the last source commit is not a pass, however few files changed since: run it again. Start what is missing
*before* asking the owner anything, so their answer is the last thing outstanding. And run the lint family and a drive one
after the other: a drive that puts a bad file in a pack on purpose turns a gate red. *Evidence:* !961. Only the gates that
read the last test fixes were re-run, the check was marked ✔, and the session sat idle on one question; at `/merge` the
family had to run again, for 12 minutes. The owner: *"you could have been doing this this whole time, why did you stop and
prompt me for the merge if it wasn't ready"*.
⛔ A step not driven and not waived is a **?** in that table, never a ✔ —
so the sweep is not finished, and "every check passes" is a false sentence.
**/finalize is finished only when `/merge` would merge without a question**
(owner, 2026-11-24, MR !654: *"either the /merge is broken or /finalize is
broken"* — /finalize was: it stopped after the suite while master moved under
it, and recorded the walk as waived).

Push the sweep commit when it's ready — no need to ask. ⛔⛔ **Then STOP.**
Report the nine-check table and hand back: **the owner runs `/merge`**,
never this skill and never the session on its own (owner, 2026-11-29 — a
session merged !695 at the end of `/finalize` and the owner said *"I need
to run the /merge command myself"*). Do not call the merge tool. Anything
✗ or ? is named with what it would take to fix. Never merge a sibling's
MR, and never tell a sibling to merge.

> ⛔⛔ **Never say "ready" while a check is still pending — not even
> "ready once it passes."** In a conversation about finishing a build,
> the owner reads *merge* and *ready* as *verified* (2026-11-21, MR !644:
> the agent wrote "once it passes, the MR is ready for you to merge," the
> suite was still queued behind a sibling, the owner said "merge it," and
> it merged). Report a pending check as **not ready**, say what is
> pending and how long. If the owner asks to merge while anything is
> pending, **stop and say so before calling the merge tool**: name the
> check, and ask whether to wait or merge without it. Their earlier
> "merge" is not consent to merge unverified. `tools/hooks/guard-merge` and the `/merge` skill back this — the hook puts the merge to the owner as a
> permission prompt unless `.suite/green` matches the branch's source —
> but the sentence is yours to get right first.

> ⚠ **When a merge IS requested, do it on origin through the GitLab
> tool — never the git CLI.** A CLI merge joins in a *worktree* (the
> machinery CLAUDE.md § Worktrees exists to keep away from) and
> bypasses the MR, so the merge carries no review record. Catching the
> branch up first (`git merge origin/master` into the branch, verify,
> push) is a different act and is the right prep — it is what makes
> the MR's green tick mean anything.

## Posture notes

- **The code pass is independent of the requirements doc.** Smell
  checking finds things the requirements doc never spoke to.
  Don't treat the requirements as the *only* lens.
- **Don't be precious.** Plans and requirements docs are *meant*
  to be retired. The reluctance to delete a 100-page plan is
  natural — but the subsystem docs are the live reference, and
  leaving stale plans around encourages divergence.
- **Be conservative about slate retirement.** Slates often
  describe more than one build's worth of design surface. Default
  to keeping them; retire only when fully absorbed.
- **Tests are non-negotiable.** A failing suite means the sweep
  isn't finished. Fix the suite, even if the failure looks
  unrelated to the sweep changes.
