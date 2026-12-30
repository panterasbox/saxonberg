---
name: build
description: Execute an agreed implementation plan end to end, in a fresh context, and stop only when the MR is open. Use when a plan exists at docs/plans/<feature>-plan.md and the build is ready to start. Runs the wave loop, drives the feature, opens the MR, and reports the number.
---

# Build

Drives Phase 3 of the workflow: an agreed plan → an MR ready for
review.

Read `docs/workflow.md` for the phase rules. Everything this skill
needs is in the plan, the requirements doc, and `CLAUDE.md` — this
phase deliberately starts with **fresh context**, because a good plan
is self-bootstrapping and the design conversation is finished.

## ⭐⭐ The completion contract: the build does not stop

> **Run to the MR. Decide what needs deciding, record it, keep going.**
> **And the MR opens READY at code-complete — verification never makes
> the user wait.**

Not "prefer not to stop" — **do not stop.** Not at a wave boundary, not
to report progress, not to confirm something the plan already decided,
not to ask whether to keep going. The user's instruction is explicit:
*"I don't want the build to ever stop really ever. We have enough
guidance out there that hopefully the agent can make the decisions it
needs."*

**When something is undecided, decide it in this order:**

1. The **requirements doc** — if it settles it, that is the answer.
2. The **plan** — including its decisions (D1, D2…) and Grounding.
3. **`docs/design-lenses.md`** — the seven lenses. Lenses 1 (pedagogy)
   and 2 (author expressiveness) decide forks. ⭐ When they decide one,
   decide it; say in one line which limb chose.
4. **`CLAUDE.md` + `docs/antipatterns.md`** — the conventions.
5. **The nearest existing pattern in the code.** Follow it rather than
   inventing; consistency beats cleverness at this altitude.

Then **record it** — a line in the plan's decisions section, and a line
in the MR description. That recording is what makes not-stopping safe:
every decision the build made is in one place when review starts.

### ⚠ The rules that look like "stop and ask" are not

`CLAUDE.md` says to get sign-off before a **new module category**, a
fresh **`eslint-disable no-restricted-syntax`**, a **new Mongo
collection**, or a new **lint exemption**. Read them as what they are:
*don't do that thing.* The doc answers it itself — **"the answer is
almost always 'fold it in,' not 'add an exception.'"** So take the
compliant path (fold the helper into an Api or the owning class;
persist under the document tree; put the mixin on the right host so no
exemption is needed) and keep building. The rule is a constraint, not a
checkpoint.

### The only real stops

A short, closed list. If you are considering stopping and the reason is
not on it, it is not a stop:

1. **The branch is held by another worktree**, or the worktree is
   behind/stale — a data-loss hazard (`CLAUDE.md § Worktrees`). Fix the
   worktree situation or stop; never build through it.
2. **A credential or permission you do not have** and cannot obtain.
3. **An irreversible act outside the plan's scope** — dropping data
   that is not a dev DB, force-pushing a branch you do not own, merging
   (a build merges only through `/merge`, after `/finalize`, when every
   check passes — never from inside the build or review).
4. **No compliant path exists** — every route to the plan's goal
   requires one of the sign-off exceptions above. Rare; and it usually
   means a host-placement decision upstream was wrong, so re-plan that
   wave first before concluding it.

If you do stop: **push the branch**, write exactly where and why in the
plan, and say what you would do next. A stop that loses work or leaves
the state unreadable is worse than the thing that caused it.

## What to do

### 0. Orient

⛔⛔ **The phase file is enforced, not advice.** `tools/hooks/` (wired in
the tracked `.claude/settings.json`) reads the worktree's `.build-phase`:
the full suite and `lint:family` are **refused** unless it says `suite`,
and in `review` every `git push` is followed by an instruction to report
and stop. Set it at exactly these moments — `echo <phase> > .build-phase`:
`build` at Orient (it replaces `plan`), `suite` only for code-complete's
`lint:family` (§ 3), and **`review` the moment the MR opens**. The drive
runs inside review (the guard refuses only the suite and the lint family),
and every push then says *report and stop*. ⭐ **Owner, 2026-12-06:** two
builds took review comments, pushed the fixes and went straight into
running worlds without ever telling the owner they were done. Both
`.build-phase` files still said `suite`/`build`, the old ordering's phase
during the code-complete suite and drive, so the after-push hook never
fired. The full suite now waits for `/finalize` (!800), so no phase but
`review` is honest once the MR is open. Never set `suite` during review
to get past the guard: that is the escape the owner built the hook to
remove (2026-11-10).
The status bars show the file too (`saxo-phase`); its full vocabulary is `requirements` · `plan` ·
`build` · `suite` · `review` · `finalize` · `merge`.

Then:

```bash
./tools/wt-status
```

Which branch, does anyone else hold it, am I behind, is anything
unpushed. Confirm you are in the worktree the user named and **not** in
`master` (documents only). Create the feature branch if it does not
exist.

⚠ If the pack graph changed on master recently (a pack renamed, added
or removed), run `pnpm install` before trusting any test result — a
stale `node_modules` fails every pack suite at collection with a
`PackLogic` "Cannot find module" that reads like a repo defect.

### 1. Load the inputs

The plan, the requirements doc, `CLAUDE.md` in full, the subsystem
docs the plan names in **Critical files**, and
[docs/review-questions.md](../../../docs/review-questions.md) — the
questions the owner otherwise opens review with. Nothing else up front
— the plan's Grounding section already did the survey.

### 2. The wave loop

For each wave in order:

1. Implement it.
2. Verify: `pnpm test:near`, the touched packs' own vitest, and the
   lint gates the plan named, **each run by name**
   (`pnpm -C packages/server lint:<gate>`). ⚠ **Not `lint:family`
   here**: in the `build` phase the hook refuses it, and running every
   gate one by one in a loop to get around that is the same escape the
   hook exists to stop. The whole family runs once at code-complete
   (§ 3), with the phase set to `suite`. ⭐ Pick the per-wave gates
   widely, not just the ones the plan lists, because a gate the wave
   moves but the plan missed shows up only at code-complete: any gate
   that reads what the wave touched — the files it edits, the content it
   moves, the tests it adds (`lint:silent-catch` for a new `catch`,
   `lint:test-content` for a test fixture path, `lint:wire-content` for
   a drive naming shipped places). The place-rows build found all three
   of those red only at code-complete (2026-12-01).
   ⭐ **A wave that touches startup, a call-security gate, a reason row or a pack's
   install boots one world before it commits** (a few minutes: boot, sign in,
   `look`, tear down by PID). Unit tests and gates cannot see a boot that dies:
   standing !890's world failed to boot from W7 to W12, and only W13's drive found
   it; a reason row typed wrong passed `lint:reason-rows` and the unit tests and
   broke the platform pack's install.
3. ⭐ **Check the build questions before committing** (review questions
   B1, B4 — and ⛔ **P10–P13 for every addition the wave made** (an Idea
   class, a caller branch on a mixin, a synonym for an existing call, a
   member on a mixin whose header it does not fit; P17 for any new event
   or broadcast) **and P16, the
   boundary**: a command, option, output line, name or setting the
   requirements' surface does not list is a **product gap** — stop and
   ask the owner; never invent it in the wave. A failure is fixed in the
   wave, never relayed): did this wave add a mixin, Api, class, hook, registry or
   document kind the plan's **New substrate** list does not have? If
   so, fold it into what already does the job, or re-plan the wave in
   place with a line saying why it is genuinely new — and re-check the
   host table. Did it rename a key, value or class? Grep
   `packages/content` for it before the commit.
4. **Commit** — `build(<feature> W<n>): <what the wave did>`.
5. **Update the plan**: mark the wave done, and add a one-or-two-line
   note — what changed, what you decided, what surprised you.

⭐ That note is not bookkeeping. MR review usually outlives the context
window; when the session compacts, the plan doc is what the review is
reconstructed from. Write it for the person who has forgotten.

⚠ A wave whose premise turns out to be wrong gets **re-planned in
place** and the build continues (`plan(bulk): W2 done; W3's premise was
wrong` is the precedent). That is not a stop.

### 3. Push and open the MR — READY, at code-complete

⭐⭐⭐ The moment the last wave lands green (`test:near` + touched packs
+ `lint:family` — set `echo suite > .build-phase` first, in its own
command; the hook reads the phase before the command runs), push and
open the MR against `master` **ready for
review — never as a draft** — and report the number to the user **and to
the orchestrator** (`soak`, by SendMessage) in the same turn. Do not hold
it for the drive: it runs alongside review, and its findings are commits
on the open MR, same as a review fix. See `docs/workflow.md § The user's
time comes first`.

The description carries:

- what shipped, wave by wave;
- ⭐ **every decision the build made** that the plan did not, and what
  decided it;
- ⭐ **the new substrate, listed** — every new mixin, Api, class, hook,
  registry and document kind, each with its reuse-ledger row or
  *genuinely new*: the review's opening question, answered first;
- what verification is still running (drive, suite) and that it does
  not block review;
- ⛔ **the soak drive's name**, for the soak lane to run after merge;
- anything the user should look at first.

⭐ **The deploy need is not a note in the description.** The box derives
what a merge needs from the files it changed (live-ops D4: live · new
things only · content · client · restart · reset) and applies or holds it
by itself. When the files UNDERSELL the change — a content row whose new
meaning needs a reset, a counter that must move at a restart — commit
`deploy/needs/<branch-slug>.yaml` with `need:` (one of the six words) and
`why:` (one line). It can only raise the need, never lower it;
`lint:deploy-needs` reads its shape. No free-text *"deploy needs …"* line.

⚠⚠ **Anything the user waits on must justify itself in the message that
makes them wait** — what it is, why their next step cannot start
without it, how long. If you cannot write that sentence, hand over now.

### ⭐⭐ A wave agent's brief carries the doctrine (2026-11-30)

When a wave (or any piece of the build) is delegated to a subagent, **the subagent cannot read memory** and will not
retrieve a rule buried in a long doc — the moderation build's wave agents never saw the command doctrine, and the
process profile found this behind its repeat failures ([process-profile](../../../docs/process-profile.md), *why the
rules did not hold* 5). So every delegated brief includes, inline:

1. **The requirements' surface** that the wave touches — the command sheet rows and the transcript lines, verbatim.
2. **The boundary** — anything perceivable not in the surface is a product gap: stop and report it, never invent it. And every approved transcript line ships **word for word** — dropping, merging or rewording one, however much better it reads, is a product gap too (B5).
3. **The review questions for the wave's phase** — P10–P13 and P16, B1–B4 — as the questions themselves, not a link.
   ⭐ **And always P4 with its recipe** — a builder probes because it does not know the predicate exists, so the brief
   says what to use instead: **never** `typeof x.m === "function"`, `x.m?.()`, `"m" in x`, `if (x.m)`, or a method
   pulled through a cast; **instead** `MixinApi.isX(obj)` (or `hasMixin` for introspection), a **protocol mixin** whose
   default refuses (3+ hosts), or an **interface** the compiler checks. A capability is a predicate, never a probe
   (`lint:duck-typing`; `antipatterns/universal.md` § *Duck Typing with Mixins*). A new probe in the wave's diff is
   fixed in the wave — never offset by removing one elsewhere.
4. **The memories that bear on the wave** — read them yourself and paste the rules that apply (a command build gets the
   command doctrine; a persistence change gets the persistence rules).
5. **What to check before reporting** — the lint family, and that a red gate is its own work, never "pre-existing"
   without proof.
5½. ⛔ **One agent per worktree at a time, and wait on a PID, never a pattern** (standing !890). Two agents in one
   worktree share the git index — one agent's `git commit` took the other's staged deletions — so the brief says it is
   the only agent there and to check `git diff --cached --name-only` before every commit. And a wait loop on
   `pgrep -f '<pattern>'` matches its own shell's command line and never ends (six were found, up to 18 h old): wait
   on `kill -0 $PID`, run the check in the foreground, or bracket the pattern (`'[t]sc'`).
6. ⭐ **The proof that a red is "not ours" is fresh-to-fresh** (money sweep !887, 2026-12-16): a wire file is the
   branch's regression only when it is green on a **fresh master world** and red on a **fresh branch world** — one
   file per world, `reset:db` before each. A census (many files back to back in one world, the clock pushed on by
   days) proves nothing either way; the money sweep's census called a branch regression "not ours" and two master
   failures the branch's. Ask the soak lane for master's run.
7. **A wait loop brackets its `pgrep -f` pattern** (`pgrep -f '[t]ypescript/bin/tsc'`): an unbracketed pattern
   matches its own shell and the loop never ends — five such loops ran for days on one build.
8. ⛔ **The verification budget, inline** — a full drive run is for the **record**, never for iterating: after a run,
   fix **every** failure it showed as one batch, re-run **only the failing steps** (`vitest -t`), then one final full
   run. Before any check of 10+ minutes, the agent writes what it will verify that is not verified yet — one fix is
   the wrong check. It reports the wall time of every run, and why any step costs over 60 s.

9. ⛔⛔ **A falling count is not the deliverable; the reason is** (gate-dodge audit, 2026-12-23: 19 of the 25 worst
   candidates on master met a gate's letter and defeated its reason). Before meeting any gate, read the gate's header
   for WHY, and name that reason in the commit. Ask P34–P36: whose state changes when the answer changes, what event
   keeps the read current, does each call cost in proportion to the answer or to the world. **Never** meet a gate by
   moving a loop behind a new name, by reshaping into an exemption (`@quiet`, `@nothing`, a boolean return,
   `@internal`), or by a ceiling rise without the owner.
10. ⭐⭐ **The shape of the class, inline** (sweep-2, 2026-12-27). The owner's test goes in every brief that adds a member
   to a class: *"11 methods that go together and 1 that obviously does not … or 6 methods for one thing and 6 for
   another."* With it, the four ways it goes wrong (P13): code put where the clock is; one trade's physics in a kernel
   mixin; a branch on the host's kind where a hook belongs; a subsystem with no Logic landing in its neighbor's. And
   **before a wave adds a queue, a cache, an index or a lock**, it looks for the owner that already does it: `TrackedApi`,
   `Document.amend`, `DocumentApi.keptTurns`, an index in `schema/<collection>.yaml` (B1).
11. ⛔ **A ceiling, a baseline or an exemption that must grow is not the wave's to grow.** The agent leaves the gate red,
   parks it in the plan with the reason, and says so; a rise is a commit of gate files only, quoting the owner's words
   for that rise and no other (`lint:ceiling-rises`). Words given for one rise never cover the next.

### ⛔⛔ The watchdog — every delegation gets a measured trigger (2026-12-22)

An agent has no sense of time, so the orchestrating session **arms a timer with every handoff**: state the estimate,
then start a background `sleep` at **1.5× the estimate** (`run_in_background`, so the harness wakes you when it
exits). When it fires, or whenever a task notification's elapsed time passes the estimate, ask **"why is this taking
so long?"** — read the actual runs (log timestamps, how many full re-runs, the slowest steps) and steer or re-plan.
Never relay "still running" without having looked. *Evidence:* sanitation W10a ran its 49-step drive **11 times**
at ~20 min each, one fix per run, for 5½ h against a 2 h estimate; every notification showed the time climbing and
nobody asked until the owner did: *"you should be asking yourself 'why is this taking so long' but you have no sense
of time so we need some kind of measured trigger."*

### ⭐ Fix, fix, fix — then verify (2026-11-30)

The owner: *"if you find one bug that's gonna take an hour test run to verify. maybe try to group it with some other
bugfixes before you do the testing. instead of fix-test-fix-test do fix-fix-fix-test."* An agent cannot feel time, so
read it off this table and **say the cost in minutes before choosing**:

| check | costs about |
|---|---|
| `test:near`, a pack's own vitest, one named gate | a few minutes |
| `lint:family` (at code-complete) | about 10 minutes |
| the full suite | ~15 min |
| the drive and the walk | most of an hour |

1. **Before any check that costs ~10 minutes or more, ask: is anything else pending that this run would verify?** If
   so, finish those fixes first and run once. A re-drive after fixes is still owed (a record is not a record) — owed
   **once, after the batch**, not after each fix.
2. **A long run that fails: let it finish and collect every failure** before fixing any of them.
3. **Late in the build, triage what you find:**
   - **blocks the merge** — the feature's own behavior wrong, lost data, a gate red: fix it, in the batch;
   - **does not block** — pre-existing, outside the build's scope, cosmetic: file a GitLab issue labeled `deferred`
     (and the build's name), list it in the MR description, and keep going. A **bug-sweep build** takes the deferred
     issues together.
4. **Write the call down in one line** — *"pre-existing, outside scope; fixing it costs a 15-min suite and a re-drive of
   steps 4–6 (~40 min) → deferred as #NNN."*

### ⭐⭐ Merging master: an impact line, every time (2026-12-05)

The owner: *"you say a master merge 'means x' but does it? are you even looking at the content that's being merged
in? or what the tests being run actually do? and then how long it all takes on top of that?"* A merge of master is
never a reflex re-run. At the moment you merge it (any phase), **look and write one line in the plan's ledger**:

```
master <old>..<new>: brings <files/areas, from `git diff --stat <merge>^1 <merge> -- . ':(exclude)docs' ':(exclude)*.md'`>
  · drive/walk: <touched — which steps, why | untouched — the drive's flows don't go through it>
  · suite: re-runs (fingerprinted) at the next suite moment, not now · cost: <min>
```

- **Read what the drive, walk and named tests actually exercise** — their verbs, the subsystems their steps read, the
  harness — and compare. Untouched → the drive record stands (`/merge` § 1b makes the same call later; you have made it
  first). Touched → re-drive **only the steps it touches**, once, batched with any pending fix.
- **A harness-only change** (`packages/wire/src/**`, `tools/`) changes how a drive runs, not what it proves: re-boot,
  don't re-drive.
- **Merging master does not by itself mean waiting.** If the merge stales nothing, the next step proceeds.
- Example (idea-rows): !786 brought `Carrying` full-hands and a `Contacts` leak; !788 the harness's database guard.
  Neither touched a step of that drive. Both were treated as "re-drive after", which cost the wait the owner asked about.

### ⭐⭐ The time ledger — in the plan, all the time (2026-12-05)

The plan carries a **time-to-merge ledger**, kept current at every event (a wave lands, a check finishes, master
moves, a defect is found), not when the owner asks:

```
## Time to merge (updated <time>)
| remaining step | depends on | est. | basis |
| drive run 5 (steps 7, 9, 11 + B2 1,4) | fixes in hand | 35 min | run 4 took 33 min |
| walk | drive green | 15 min | … |
| lint:family · suite | — | 10 · 45 min | this build's last runs |
→ ≈ 1h45 to /merge-ready · risks: <what would add time, and how much>
```

- **Basis is measured, not guessed**: this build's own previous runs (the suite log's `NNm`, a drive's wall time), else
  the table in *Fix, fix, fix*. An estimate with no basis says so.
- **A delegated agent reports its timings**; when an agent overruns its estimate by half, say so and re-estimate then —
  never let the owner discover it by asking twice.
- Quote the ledger's bottom line whenever you report progress or the owner asks for an ETA.

### 4. The full suite — once, at `/finalize`

⭐ **Not here** (owner, 2026-12-06: *"we're spending way too much time
waiting on things that I dont think have any actual value"*).
Code-complete already ran `test:near`, the touched packs and
`lint:family`. A suite before review re-checks what `/finalize` re-checks
after the review changes, so it runs once, there. The browser walk too.

When it runs (`echo suite > .build-phase` first; the guard refuses it
otherwise), run it with **`tools/suite`**, not a bare `pnpm test` —
`pnpm test` runs every package concurrently and has taken the whole
machine down; `tools/suite` runs one package at a time, sizes its pool
from free memory and holds one lock across all worktrees. `tools/panic`
is the kill switch. Everything in between is `test:near` + the lint
family. Never start it in the background.

### 5. Drive it — the exit criterion for the MERGE

Run the **blocking drive** from the requirements doc against the running
game, and append the result to the plan as the **drive record**.

⛔⛔⛔ **No merge waits on the clock.** Run only `instant`, `short` and
`staged` steps — never a `span` step (weeks or seasons of game time),
here or in any review round. ⭐ **Use the whole palette of wizard tools
to stage the state you need** (the owner: *"you don't get to test that
the clock actually produces that state, but you can test everything
around it"*) — every span step has a staged twin that blocks. A state
you cannot stage is a tool this build owes; build it, don't wait. Span steps live in the **soak drive**: tag them, name
the soak drive in the MR description, and leave them to the soak lane,
which runs them after merge. If the requirements doc did not split its
drive, split it now and say so in the MR. **Log drive bodies out across a
long jump** — an offline body is frozen, so it needs no feeding and no
4-hour step cap. See `docs/workflow.md § No merge waits on the clock`.

⭐⭐ **The drive IS a wire file.** Write it at
`packages/wire/tests/<feature>.wire.test.ts` (or `.dirty.wire.test.ts`
when it consumes something the world does not regenerate), import the
harness rather than re-deriving login/socket/roster, and declare the
packs the flow needs. Its first run output is the drive record.

⛔ **A `.dirty.` drive gets a fresh database before EVERY full run**: run
`pnpm --filter @saxonberg/server reset:db`, which drops only this worktree's
own database. That covers every re-run while fixing, not just the first. A
re-run on the database an earlier run consumed meets the animals and goods
that run killed or used up, and fails for reasons that aren't the build's.
Organism sleep (!768) lost about ten hours that way. Unset `NODE_OPTIONS`
and `VSCODE_INSPECTOR_OPTIONS` too: a debugger hook in them hangs the
preflight, `test:near` and the lints.

Do NOT write `packages/server/scripts/drive-<feature>.ts` — that shape
is retired and `lint:drive-scripts` fails on it. Five of them
accumulated, each with its own copy of the same harness, and each was
dead the day after its MR merged: when they were migrated, two turned
out to have been RED on master for weeks with nobody able to know.
See `docs/testing.md § Two tiers`.

⭐ **Prove each checkpoint can fail** (review question B2) before
trusting a green drive: break the thing each checkpoint asserts, once,
and watch it go red. A helper blind to a failure kind passes everything
— the taps drive read 15/15 for three rounds while it was false.

⚠ Expect it to find things: tests build state, they never use it. Every
build that was driven found defects the suite could not — cooking 6,
textiles 3, and metal-chain's drive surfaced five *pre-existing*
boot-breaking defects. **What it finds becomes more waves, not a
stop.** Fix, commit, re-run the steps that failed. This is the one
blocking drive of the build phase, run once at code-complete; the next
is at `/finalize`.

Then check the five reachability links for each new capability —
**verb · affordance · data · load · arg gate** — each of which fails
closed and silent. The fifth is a view's `args[].requires`: a target
that does not compose the named mixin is refused at the binder, which
no controller test can see.

⚠ **A standing world is held only while driving.** Tear the server
down (by PID) between runs and while waiting on the user; an idle 3 GB
world starves the sibling builds.

When it passes: drive record into the plan, MR description updated.

### 5½. Walk it in a browser — once, at code-complete, never first at /finalize

⭐⭐ The wire drive proves the flow; **the browser walk proves a person
can use it** (review question B3). Write it as
`e2e/tests/<feature>-walk.spec.ts` (precedents: cordage, energy,
ground, paint) over the blocking drive's player-facing steps, and run
it **once**, when the drive is green — alongside review, like the drive,
and never again per review round. It found what the wire drive missed in
eleven builds — *"swimming drowned you"*, pitch-dark premises, eight
defects in the river build when it was first walked at /finalize. A
walk that only happens when the user asks is a late walk.

Recipe: the server on the worktree's own port with `AUTH_MODE=test` and
`SAXONBERG_TEST_WORLD=1`; vite with both `VITE_SERVER_URL` and
`VITE_WS_URL`; Playwright logs in with `/auth/test-login` and types into
the command input. See `e2e/README.md` and `docs/testing.md`.

### 5¾. The visual pass — for client work, before the MR opens (review question B8)

⭐⭐ The walk proves a person **can** use it; the visual pass proves a person **wants to**. Seed realistic content
(several people with full names, long and short bodies, every state the build adds — edited, removed, pinned, empty),
click through every state, screenshot it at a wide window, a laptop and a phone, and **judge each screenshot in
writing as a first-time player** before fixing anything: where does one item end and the next begin · who is who ·
are the controls big enough, grouped, and does each unlabeled one say what it does · is the type in proportion ·
what draws the eye first · does it read like the product the requirements named as its model. Fix, re-screenshot,
repeat until it reads. Load the `frontend-design` skill first. Put the before/after screenshots in the MR.
*Evidence:* forums !916 — the owner had to find all of it by eye; three rounds followed.

### 6. Report, and stay for review

`echo review > .build-phase` as you report the MR. From here the guard
refuses the full suite and `lint:family`, and every push says *report and
stop*. ⭐⭐ **There is no "this change is big" exception** — a large rework
asked for in review (2026-11-10: a whole wave re-planned at review) still
ends at typecheck + the touched suites + the gates it moved → push →
report. The full suite and the lint family wait for `/finalize`.

Review is the user's, and it is a conversation — not a comment-thread
loop. Stay in this session for it: the build context is what makes
review cheap.

⛔ **A review round never drives** — not the blocking drive, not its
affected steps, never a span step. ⭐ **And it takes minutes**: comment
→ reproduce the bug in an isolated window (a unit test, or wizard tools
against a standing world) → fix → only the checks the change could
actually break → push → reply. A comment that needs more is a wave or a
placement error; say so and re-plan it rather than improvising a refactor
inside the round. See `docs/workflow.md § MR review iteration`.
