# Process profile — where our builds go wrong (2026-11-30)

> **What this is.** A one-time evidence pass, asked for by the owner: *"dig back and look at as many commit histories and
> session memories and whatever else you can get your hands on to create a profile of where we've gone wrong and how we
> can do better."* Five read-only researchers covered 2026-09-01 → 11-30: **GitLab MR reviews** (37 build MRs, 22
> requirements MRs), **git history** (49 build merges, 117 retired plans and requirements recovered), **the agents'
> memory** (653 files, 228 feedback), **the build sessions** (2,810 owner messages, 334 corrections), and **the design
> and soak sessions** (2,418 owner messages; soak issues #102–#180; ~259 "Corrected" markers in the docs). Working files
> were kept outside the repo.
>
> ⭐ **The owner's brief:** not a rule per example — *"I'm trying to get our processes down so I dont need to have this
> conversation every month."* So this profile names **classes**, the **phase that owns each**, and **why the existing
> rules did not hold**.

## The classes, costliest first

| # | class | owning phase | seen in | cost |
|---|---|---|---|---|
| 1 | ⭐ **Product decided after requirements** — verbs and syntax, what a player sees, implicit behavior, names, the calling convention an author uses | requirements | all five sources; ~15 builds' plans carry "owner calls" / *For the owner* sections (the planner found product forks); ~45 review commits across 10 MRs | the costliest per instance: size-and-carrying 3+ waves, controller-liquidity 7 waves, moderation's verbs, underwater R1–R13, `which`, navigation, front page |
| 2 | **Reuse missed — a second model of something that ships** | requirements (R2) · plan (P1, P12) | all five; ceramics re-modelled ~20 things | rewrites; persists after R2 (11-02) and P12 (11-16) existed |
| 3 | **Wrong host** — a concept on a too-wide mixin, declared where it should derive, persisted or loaded against doctrine | plan (P2, P6, P7, P13) | MR reviews, git, build sessions | a review round each; persists after P2/P13 existed |
| 4 | **Scope** — an undesigned neighbor built inside a build (demand in the front page, automation in taps, inspection in underwater); and the opposite reflex, splitting builds the owner wants whole | requirements | all five | whole waves reverted |
| 5 | **Verification that does not verify** — "ready" with checks pending, steps undriven, docs retired before the drive, checkpoints that cannot fail, drives gone stale, a cross-cutting refactor breaking other features found only by soak | drive · finalize · plan (blast radius) | all five; soak found ~8 post-merge defects from 4 refactors and ~25 stale drives | merged unverified; ~12 h soak runs of noise |
| 6 | **Time and conduct** — the full suite at the wrong moment, idling for "say go", asking permission for routine acts, slow review rounds, waiting on siblings | agent conduct · ops | build sessions (~20 owner interrupts), memory | hours per incident |
| 7 | **Rulings forgotten** — a standing decision re-proposed (power is the pen, magic is not future tech, emotes are aether, no evil people, Saxonberg's purpose); the doc not read before designing | retrieval | design sessions (~30 repeats), memory | owner time, every week |
| 8 | **False premises** — a slate or requirements claim about the current code that is wrong | slate · requirements | git (≥9 plans opened with "requirements disagreements"), docs | a plan round each |

## Why the existing rules did not hold

1. ⭐⭐ **What sticks is mechanical.** Every failure that stopped recurring stopped when it became a **hook, a lint or a
   guard**: the stale-worktree deletion hook, `lint:wizard-axis` (three relapses, then none), the suite-timing hook,
   the merge guard. Rules held only in prose or memory recurred — several with *"REPEAT"* or *"I keep missing this"*
   in their own names.
2. ⭐⭐ **Product questions are filed at the plan.** `docs/review-questions.md` puts P8 (names), P9 (predictable from
   `help`), P14 (decides invisibly) and P15 (an option, not an imposed choice) under **P — plan**. Requirements has
   R1–R5. So the checklist itself routes product decisions to the planner — the owner's complaint, in writing.
3. ⭐ **Requirements answer only the questions the slate asked.** *Surface decisions* resolves the slate's open
   questions; a product choice nobody thought to ask arrives at the planner unasked, and the planner fills it.
4. ⭐ **Agreement on paper does not survive seeing the build.** Requirements marked **[DECIDED]** (`readies`) and owner
   rulings made from a plan table (`~all`) were reversed once the owner used the running build. Product described in
   prose is not product seen.
5. **The doctrine is not in the context where the decision is made.** Planners and wave agents cannot read memory;
   CLAUDE.md is ~1,300 lines and `antipatterns.md` ~7,000; the memory index was truncated (45 lines unloaded, fixed
   2026-11-30). The command-UX doctrine reached every wave agent of the moderation build only as CLAUDE.md prose.
6. **Rules are written after the incident, one example at a time** — about fifteen memories date from the correction
   they record. The rule set grows; the phase that should have asked does not change.
7. **Contradictions in memory** let an agent pick the rule it wants: drive in a review round (never vs always after a
   fix), merge authority (flipped three times in a week), suite timing, decide-vs-ask.
8. **Plans bloat** — 114 retired plans average ~1,585 lines, 26 over 2,000; rulings accrete as "supersedes D-x" notes,
   and every handoff pays to read them.

## What to change — by mechanism, not by example

**A. Requirements owns everything a person perceives — shown, not described.**
1. A **surface section** every requirements doc fills (or marks *none*), by category:
   - **the command sheet** — every verb, subcommand and option the build adds or changes, with its exact syntax, each
     checked against the command doctrine (one view one word · verb subcommand target · options, not imposed choices);
   - **the transcript** — what a person types and what they see back, refusals included, as sample output;
   - what **other people** see; **names** (anything a player reads); **defaults and settings**; **costs**; **who may**;
     **what happens on its own** (P14); the **author's calling convention** where authors are the users;
   - for client work, a **sketch** of the screen.
2. **Move P8, P9, P14, P15 into R.** They are product questions.
3. **The owner reviews the surface before `/plan`** — the transcript is how a ruling meets the build before it is built.

**B. The planner holds the boundary.** The plan lists every perceivable surface it introduces and diffs it against the
requirements' surface; anything not there is a **product gap**, returned to the owner, never decided. A plan has no
*For the owner* section of product choices.

**C. Make the boundary mechanical where it can be.** *(Specified 2026-11-30; a code build — the master worktree only
writes documents.)* **`lint:command-sheet`**: for a build branch, every command view it **adds or renames**
(`git diff --diff-filter=AR origin/master... -- '**/cmd/**/*.yaml'`) must appear by its verb (and subcommand) in the
command sheet of that build's requirements doc (`docs/requirements/<feature>-requirements.md`, the *command sheet*
table). A view with no row fails the gate with *"a product gap: <verb> is not in the requirements' command sheet"*.
Scope it to branches whose requirements doc exists (design and docs branches skip); it runs in `lint:family` like any
gate. The original sentence follows. A lint that every command view a build branch adds appears in its
requirements' command sheet — the class-1 failure becomes a red gate, not a review round. The same shape can grow for
other surface (names, settings) as it proves itself.

**D. Briefs carry the phase's doctrine.** A planner's and every wave agent's brief includes that phase's review
questions and the memories that bear on the build — subagents cannot read memory.

**E. Reconcile the contradictions — done 2026-11-30, one rule each:**
1. **Drive in review** — a review round never runs a drive; a fix that touches what the drive exercises marks those
   steps **stale**; stale steps are re-driven **once, after the batch** of fixes; `/finalize` records no drive with
   stale steps.
2. **Merge authority** — a session merges only its own MR, and only when the owner says so in that session (`/merge`
   or *"merge it"*); never at the end of `/finalize`, never on a standing go-ahead, never a sibling's.
3. **Suite timing** — two moments: at code-complete **alongside** review (the MR opens READY first), and at
   `/finalize`.
4. **Decide vs ask** — inside a phase, decide what lenses 1–2 decide and name the limb; ask only lens-4 questions and
   product gaps (P16). Between phases, stop for the owner. Inside `/build`, nothing stops but a product gap and the
   skill's listed stops.

**F. The retro feeds the phase.** `/merge`'s retro (2026-11-30) records **which phase owned** each finding; a product
miss becomes a **category** in the surface section, never a one-off rule; a repeat climbs to a lint.

**G. Cross-cutting refactors census their consumers.** A plan that changes a shared mechanism lists every feature that
reads it, and its drive touches each (class 5: load-on-use and size-and-carrying broke others, found only by soak).

## Context and scope — measured (2026-11-30)

Every compaction in the build worktrees' transcripts (build-1 to build-4, ~4.3 GB) was scanned: when it happened, how
full the context was, and how long the session had sat idle before it.

- **196 compactions, all manual** — autocompaction has never fired in a build.
- **Builds rarely fit one context:** across 74 build branches the median is **2 compactions per build**; 23 needed 3 or
  more (ceramics 10).
- **Most compactions are at the wall:** median at **887k** of a ~1M window; **79** at 950k or more — the session had
  run out and stopped.

| how full when compacted | count | waited over an hour | idle before the compact |
|---|---|---|---|
| at the wall (≥950k) | 79 | 21 | **~133 h** |
| 900–950k | 8 | 1 | ~2 h |
| 700–900k | 31 | 5 | ~65 h |
| a faultline the owner chose (<700k) | 71 | 9 | ~583 h (breaks and overnights — not a cost of the limit) |

**The cost is the wall:** ~133 hours over three months of build sessions stopped at the limit, waiting for the owner
to compact them. **What follows:**

1. **Build sessions may autocompact** — the owner: *"if it's a build agent that would be the one time where
   autocompacting would probably be okay. what else am I gonna do the thing has to finish."* `/build` does not stop,
   and the plan's wave notes are written to survive a compaction. (The `/config` auto-compact toggle; whether it can be
   set per worktree is to be checked.)
2. **Delegate waves** (`/build`'s brief rule) so the main session holds the plan and the results, not every diff —
   untested at scale (only the moderation build has done it); **re-run this scan after two or three builds** to see
   whether it keeps sessions off the wall.
3. **Do not shrink builds to avoid compaction** — mid-sized builds compact too, and a smaller build pays the test tax
   again. Scope by verification (`/requirements` step 7).
4. **Slates are graded before requirements** — seed · sketched · designed · mostly built (`/requirements` step 1½);
   a mostly-built slate is compacted (`compact-slate`) before it is scoped.
