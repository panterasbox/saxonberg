---
name: requirements
description: Drive the slate-to-requirements phase of the project workflow. Use when starting a feature cycle from one or more slates in docs/slates/ to agree PRODUCT scope and produce a requirements doc at docs/requirements/<feature>-requirements.md. Product requirements only — engineering shape belongs to /plan.
---

# Requirements

Drives Phase 1 of the workflow: slate(s) → agreed **product**
requirements.

Read `docs/workflow.md` for the artifact taxonomy and phase rules.
This skill is the entry point for one phase only — it does not plan,
build, or sweep.

## ⭐ The line: product, not engineering

> **This doc says what the *product* needs. `/plan` says what the
> *code* needs.**

That line decides every "does this belong here?" question:

| belongs here (product) | belongs in the plan (engineering) |
|---|---|
| what a person can now do, and why | which classes, mixins, files |
| which **trade / realm / pack** this belongs to | which **class carries the state** |
| what a *player* would recognize as already existing | the file-level code survey (Grounding) |
| what existing places and objects this collides with | how they integrate |
| the **drive script** — what a person does, in order | the drive **record**, and the wiring that makes it run |
| acceptance observable from outside the code | tests, gates, wave-by-wave acceptance |

If a sentence names a class, a file, or a method, it is in the wrong
document. Move it to the plan.

## What to do

⭐ **Record the phase** — `echo requirements > .build-phase` in the worktree you are working in. The status
bars read it (`saxo-phase`: Claude's status line and tmux's window names), and `tools/hooks/` enforce
two of its values (`suite` gates the full suite; `review` makes every push report and stop). The
vocabulary: `requirements` · `plan` · `build` · `suite` · `review` · `finalize` · `merge`; no file is
*none*, and a `design/` branch reads as *slate*.

### 0. Name the build kind, and which end leads

Two facts, one line each, at the top of the doc. They change what the
rest of it must contain.

**Kind** — `feature` · `content` · `refactor/sweep` · `infra` ·
`client`. (A **design** build is docs-only and does not enter this
loop at all.)

**Lead end** — `content-led` or `kernel-led`. Every code build in this
repo touches both the kernel and the packs; what varies is which end
leads. Measured over nine builds: api-oo-sweep was 493 kernel files to
57 pack, metal-chain was 23 to 223. The lead end is a real fact about
the build, and it is what the staging (Stage A / Stage B, W0…Wn)
expresses.

⚠ **A kernel-led build must name its first consumer** — the content
that will actually exercise the substrate, and the build it ships in.
If nothing will exercise it, say so plainly: that is the strongest
available argument that the build is premature. This is the check that
would have caught `feel`/`taste` shipping without ever running, and
the reference-Idea roster going inert three separate times.

⚠ **And ask whether it belongs in this build at all**
([review-questions.md](../../../docs/review-questions.md) R3): *would
this make sense if the trade did not exist?* If yes, it is a
cross-cutting capability and gets its own build — never solved inside a
trade build.

⭐⭐ **And ask whether it belongs in the kernel at all** (2026-12-07): *would
someone running a private copy of the game want this?* If most would not, it is
a **pack** — its classes, verbs, rows and logic ship in a capability pack, and
the kernel keeps only the generic seam the pack plugs into. Say the answer in
the doc's **Placement** section before anything is designed. *Evidence:*
broadcast !791 built a single streamer's show format (alerts, the crawl, the
goal, the log) into the kernel; the owner, at review: *"we should have tried to
do all this as a content pack … most people that clone our game to run it
privately are not gonna care about any of this stuff"* — now a carve-out build
([the-show-as-a-pack-slate](../../../docs/slates/platform/the-show-as-a-pack-slate.md)).

### 0½. Say what the thing IS before how it is made

⭐⭐ Before the trade's process, the slate's verbs or anything about
waves: **what is this thing, what does it do, where does it sit in the
supply chain, how does it scale (one versus many), what are its material
qualities, and which other systems does it touch — in every epoch.**
Lens 5 goes first here, not last. (Review question R1. Paper,
2026-11-02: the first draft went straight from the slate to rags and the
press; the owner had to say *"we need to step way back — I don't even
know what paper is in this game."* The step back found the build's real
subject and halved its new substrate.) Put it to the user as a short
model to agree or correct; it is the frame every later step hangs on.

### 1. Identify the slate(s)

If the user named slates, load them. If they didn't, read
`docs/slates/README.md` — the backlog is foldered by KIND of work
(`tech-debt/`, `engine/`, `trades/`, `society/`, `world/`, `client/`,
`platform/`), and each folder's README lists its slates by status with
size and what is left — and ask which slate(s) seed this cycle. Slate
files live in those subfolders, not at the `docs/slates/` root.
Multiple slates can feed one requirements doc when the features are
tightly coupled — a single slate sized `a build` is the common case.

### 1½. ⭐⭐ Grade the slate's maturity before anything else (2026-11-30)

Slates vary from hours of discussion to a passing comment saved for later, and many are half built — they look big and
turn out to hold little that is unbuilt. The owner: *"when we run requirements we're starting from a variety of
different settings."* So grade each seed slate first, and let the grade decide what this phase does:

| grade | means | what requirements does |
|---|---|---|
| **seed** | a passing idea, a paragraph or two | **not ready** — it goes back to a design conversation (a lens pass, the slate filled) before requirements |
| **sketched** | some discussion, open questions | requirements, expecting the surface (step 6½) to take most of the time |
| **designed** | hours of discussion, rulings recorded | requirements proper |
| **mostly built** | large, little of it unbuilt | run **`compact-slate`** on it first, then scope what is left — often a tail joined to a related build |

Write the grade as one line at the top of the slate (`> **Maturity:** designed · 2026-11-30`), so the next reader does
not have to open it to know.

### 2. Survey what already exists — at the PRODUCT level

⭐ **The codebase is a product document, and it is now far too large to
hold in your head** — well over a hundred subsystem docs and sixty
packs, growing every week. The slate was very likely written before
some of that existed.

Survey the built surface for this feature's nouns and verbs, at the
level a *player* would recognize — not file-level (that is the plan's
Grounding section):

- **Verbs** already near this (`packages/content/*/documents/**/*.command-view.yaml`).
- **Trades / packs** that own adjacent ground (`packages/content/`).
- **Subsystem docs** whose subject overlaps (`docs/subsystems/`).
- **Disciplines** already in the catalogue.
- **Slates** covering the same design space (a duplicate slate is a
  real hazard at over two hundred of them).
- ⭐ **The builds in flight** — `git worktree list`, then each sibling
  branch's requirements and plan (`git show origin/<branch>:docs/…`).
  Two builds designing the same thing in parallel is the collision this
  step most often misses.

This is fan-out search, not judgment — delegate it. It ends with the
sentence that earns the section: **"therefore what is genuinely new
here is…"** Routinely this shrinks the build, which is a good outcome
that otherwise never happens.

⭐⭐ **Then write the reuse ledger** (review question R2) — *the question
the owner opens almost every review with: what new mixins and Apis did
you make, and what is already doing their job?* For every concept the
build needs: what already does it, shipped or in flight, and whether
this build reuses or generalizes it. The ledger names code, so it goes
in the **slate** (a section titled *Reuse ledger for the plan*), not the
requirements doc; the requirements point at it. Every row is one the
plan must account for. Paper's is the precedent
(`paper-and-printing-slate § 11`).

### 3. Ideate

Creative back-and-forth. Brainstorm shape, scope, edge cases,
trade-offs. The user drives direction; you surface implications, prior
art, and antipatterns that constrain choices.

### 4. Run the lens pass

Run the **`lens-pass` skill** against the scope: it surveys what ships, reads `docs/design-lenses.md` fresh, writes the
seven headings in the doc's format, and derives the rulings with their deciding lens. The rubric lives in the doc, never
restated here.

**Scorecard, not a gate** — 1 and 2 pick the winner at a fork, and
when they do, ⭐ decide it and say which limb chose rather than asking.
A heading that is hard to fill is the finding; write the gap down.

### 5. Ask the collision question

**Which existing places and objects does this touch, and who already
lives there?**

Nobody asks this today, and it is a recurring rework class — the metal
chain shipped and then needed `the DORM was missed`, `a circle's door
belongs at your home, not in a commons`, `the wardrobe belongs where a
new player wakes up`, `the provisioning room props the COUNTER, not
the goods`. Every one is "we added a thing and forgot the world
already had one."

### 6. Write the drive script

⭐⭐ **The highest-value section in the document.** A numbered script of
what a person *does*, in the live game, in order, and what they should
see. Written now, before any code exists.

It does three jobs:

1. It is the definition of done **that is not a test**. Tests build
   state; they never use it. The two builds that were driven found
   nine defects ~10k tests could not.
2. It is the script the build phase runs at its exit — so that phase
   costs nothing to start.
3. It makes the silent-failure class **unwriteable**. You cannot write
   *"the player types `taste`"* without having decided what affords
   the verb, what data enables it, and what warms that data at boot.

⛔⛔ **Write it as two drives, and tag every step's pace** — `instant`
(no clock), `short` (a jump of hours, up to about a game day), `staged`
(a span's outcome, its state set directly with wizard tools) or `span`
(weeks or seasons). ⭐ **Every span step gets a staged twin in the
blocking drive** — the clock's part goes to soak, everything around it
is checked before merge. Each step also says how its assertion is made:
`player` (player verbs and tools only) or `staged` (wizard setup is fine). The **blocking drive** holds instant and short steps
and is the build's exit criterion — well under half an hour of wall time.
The **soak drive** holds every span step and runs in the soak lane after
merge, never before. A season's outcome (a winter's weathering, a year of
farming) is a span step; prove its arithmetic in a unit test and its
end-to-end in soak. See `docs/workflow.md § No merge waits on the clock`.

A **kernel-led** build with no player-facing surface still writes one:
it drives the nearest existing content that touches the new substrate.
If nothing touches it, see step 0.

Two steps every drive carries (review questions R4, R5), because tests
build state and never use it:

- ⭐ **A restart.** If anything the build makes persists, a step
  restarts the world and reads it back. Five builds shipped a defect
  only a reboot showed (worn goods came back carried, goods duplicated,
  players woke in the lounge).
- **Light.** Every new place is visited and `look`ed at in its own
  light — at night too, if anyone goes there at night. Three new
  premises shipped pitch dark.

### 6½. ⭐⭐⭐ Write the surface — everything a person perceives (2026-11-30)

The costliest class in our history is **product decided after requirements**
([process-profile](../../../docs/process-profile.md), class 1): verbs and syntax, output, names, behavior that happens
on its own — first decided by the planner or the builder, then rewritten in review. And *Surface decisions* answers
only the questions the slate happened to ask. So the surface is **written by category**, every category filled or
marked *none* — a category forces the question nobody thought to ask:

| category | what it holds |
|---|---|
| **the command sheet** | every verb, subcommand and option the build adds or changes, with its **exact syntax** — each checked against the command doctrine: *one view, one word* · *verb subcommand target* (an institution transaction is a subcommand of its noun) · an option, never an imposed choice (R9) · predictable from the view and `help` (R7) · ⭐ **the noun a verb hangs under is the thing the PERSON recognizes**, never the subsystem, stock or code concept that implements it (capital faucet !822: the acts shipped under `capital`; what a person has is *standing*, and review moved them to `standing post fund` …) · ⭐ **a verb that gains new targets: is it still the same act on each?** If not, it is a second verb over one mechanism — `introduce <creature or plant>` became `point <creature>`, with `introduce` back to people (*"introducing my friend iffy and telling you that a plant is a rose feel different"*, !889) |
| **how a person gets the verb** | for each new verb, **what gives it to you**: innate (every person has it), an object you hold or stand by, an app you install (from whom, at what price), a place, a seat. And therefore **where it works** and what someone without it sees. ⚠ Not *where it works* alone: power-utility (2026-12, MR !773) decided *anywhere inside the premises*, put the verb on `Persona` to get it, and the owner moved it to the utility's app in review — *"this doesn't feel like a player-specific concern"*. ⭐ **A verb that operates or administers the game itself** — the running build, deploys, reboots, config, git — **comes from the authoring surface**, beside `git` and `config`, never as an innate verb of the body (live ops !904: `reboot`/`update` were written as innate; the owner moved them in review) |
| **the transcript** | what a person types and what they see back, **as sample output** — the success lines, the refusals, the empty case. ⭐ **For every subcommand on the command sheet: its success line, its empty case (nothing to show, nothing to clear) and each refusal, word for word** — a sheet of a dozen subcommands cannot rest on one sample session (standing !890: about fifteen lines — `bill delegate --clear`, `bill delegates`, an unknown name, a single pending report — had no words, and each was decided mid-build, one wave at a time). ⚠ A line for behavior this build does **not** change is **quoted as it ships**, read from the code or the view (the verb's grammar, the shipped sentence), never paraphrased: the money sweep's transcript wrote `give iffy 50 zorkmids` (give takes the item first) and a coffee line the game never said, and both surfaced only at the build |
| **what others see** | the room's lines, a channel's, a card's — what a bystander perceives |
| **names** | every name a player or author reads (R6) |
| **defaults and settings** | what happens if nobody chooses, and what can be changed |
| **costs and who may** | prices, time, permissions |
| **what happens on its own** | anything that moves, retargets or decides without being asked (R8) — ⭐ and for each automatic behavior or setting, **every event that fires it**, listed (a post, a join, a login, an arrival…): the species build's channel auto-introduce named only *your first plain post*, and review added joining and logging in (!889). ⭐ **And for anything the game asks a person, when would they be asked twice?** Say where the answer is kept and what a new device, a shared computer or a second visit sees (front page !927: the age question came before sign-in, so its answer lived in the browser and every new device would have asked again; the owner moved it after sign-in, for new accounts only) |
| **the tropes it plays** | lens 4's moral reading, made concrete: every moral situation the build creates as a **trope** — its cast, its venue, its beats (shipped, or a versioned addition to the public vocabulary), **the venue's norm** it is measured against (moral weight lands on the avoidable part, never on machinery), and what it writes (trait · regard · renown); or *none — morally neutral by design* (a harness, machinery). ⚠ The owner had to ask for this on every build until it was a category (sanitation, 2026-12-21) |
| **the law's notes** | for each institution, office or body the build touches: what its law (the law pack, merged or in flight) says, and every note it marks *owed to the code* — built here, or a non-goal with its destination (review question R10) |
| **the author's surface** | where authors are the users: the call they write, the row they author |
| **who carries it** | for each new state of a body or a person: which kinds carry it — player · Cast · Extra · animal · construct — and, for each that does not, why not, as a row value or a deferral with its slate. ⚠ A state only players carry leaves the world's people unable to meet it (sleep, !756: no NPC had pressure or a night until review) |
| **the examples it ships** | for a build that ships a **substrate** others will build on: every consumer it wires (each input, reader, row), with **the story it tells** and **the lens that decided it**. These consumers are the examples every later agent copies, so each is content, not a sample. ⚠ The mind build (!790) wired seventeen consumers chosen only as engineering coverage. The owner, in review: *"every other agent now is going to copy them everywhere … did these get run through the lenses? its content not just systems"*. All seventeen were then walked one at a time, and most changed |
| **launch content it changes** | every launch place, person or object the build adds to or edits (`eternal-city`, `saxonberg`, `panterasbox-lounge`, `saxonberg-lounge`), one line each, with **the content document that asks for it** — or *none*, which is the default for a build about a system. A system is proven in the testbed; an idea for launch content goes to that place's slate. *Evidence:* wearables !933 put loose cobbles in the Eternal City and a recurring spill at Dave's Bar to exercise footing, with no document asking for either. The owner, in review: *"that's supposed to be production ready content and I don't remember approving any changes there"* |
| **the screen** | for client work: a sketch of what is on it — ⭐ and, for any screen that shows **people** or **lists**: how a name tells two same-named people apart (names are not unique and there are no handles — what hovering or clicking a name shows), and what is **yours** (the list) versus **discovery** (browse, search). *Evidence:* forums !916 decided both after the owner saw the screens |

The transcript is the most important row. Product described in prose does not survive seeing the build — requirements
marked **[DECIDED]** were reversed once the owner used it — so the transcript is how a ruling meets the build *before*
it is built.

### 7. Converge on scope

Before drafting, confirm what's *in* and what's *out*. Closed scope —
no open questions left for the planner.

⭐⭐ **Scope by verification, not by feature** (2026-11-30). Time goes to the suite, the drive and the walk — one
verification cycle is a build's fixed cost, whatever its size — so:

- **Join what shares a verification.** Work the same drive steps exercise belongs in one build; splitting it pays the
  test tax twice (the owner's *"no small builds"*, with its reason).
- **Split only where verification splits** — disjoint drives, no shared mechanism, different packs. Never split on size
  alone.
- **Write a one-line scope estimate** at the top of the doc: waves, blocking-drive steps, packs touched, and whether a
  shared mechanism changes (which adds the plan's consumer census and its drive steps).
- **Do not shrink a build to avoid compaction.** Builds compact (median twice — [process-profile](../../../docs/process-profile.md),
  *Context*); the answer is delegated waves and letting the build session compact itself, not a smaller build that
  pays the test tax again. ⚠ When a question survives
into the plan it gets closed there anyway, at a worse moment: cooking
shipped a commit literally titled `plan(cooking): close all seven open
questions`.

### 8. Write the artifact, then stop

⭐ **The owner reads the surface before `/plan`** — the command sheet and the transcript especially. Requirements are
not agreed until they have.

`docs/requirements/<feature>-requirements.md` in the shape below. Show
the draft, iterate to alignment. Phase 1 ends with the artifact written
and agreed — don't volunteer to plan or implement.

## Requirements doc shape

```markdown
# <Feature> — requirements

**Kind:** feature | content | refactor/sweep | infra | client
**Leads from:** content | kernel  (kernel-led: first consumer is …)

One-paragraph framing: what this feature is, why it exists, what
problem it solves. Cross-reference the seeding slate(s).

## What already exists

The product-level survey (step 2): verbs, trades, subsystems,
Disciplines, overlapping slates. Ends with "therefore what is
genuinely new here is…".

## Goals

Bulleted. The *outcomes* this build delivers. Outcome-shaped
("X is persistable through Y"), not task-shaped.

## Non-goals

Bulleted. ⚠ **Every non-goal names its destination** — a slate, a
later build, or "nowhere, deliberately." A non-goal with no
destination is design that evaporates; across 22 retired docs only
11% of non-goal lines named where the thing would land.

## Placement

Which trade / realm / pack owns this, and which namespace root.
Kernel or pack, and why. ⭐ The tests: **does a second instance need
code?** (A second venue should need zero pack code.) **Would a private copy
of the game want it?** (If most would not, it is a pack — step 0.)
Host placement — which class carries which field — is the plan's.

## Collisions

Which existing places, objects and NPCs this touches, and who
already lives there.

## The surface

By category (step 6½), each filled or marked *none*: the command sheet ·
how a person gets the verb ·
the transcript · what others see · names · defaults and settings ·
costs and who may · what happens on its own · who carries it · the author's surface ·
the examples it ships · launch content it changes · the screen.

## Surface decisions

The agreed answers to the slate's open questions, at product level.
One subheading each: the question, the answer, the reasoning, and
(when load-bearing) the alternatives considered.

## Lens pass

Seven short entries against `docs/design-lenses.md` (3a and 3b as
one). Gaps recorded as gaps.

## The drive

The numbered script: what a person does, in order, and what they
should see, **each step tagged `instant` · `short` · `span`**.

### Blocking drive

Instant, short and staged steps — a staged twin for every span step —
run at the end of the build phase; the exit criterion for the merge.

### Soak drive

Span steps — run by the soak lane after merge; never blocks.

## Acceptance criteria

⚠ **Observable from outside the code.** Tests, lints and gates are
the *plan's* acceptance, not this doc's — across 22 retired docs,
187 of 470 acceptance lines named a test and only 8 named a
player, which is exactly the gap the drives kept finding.

## Cross-references

- Seeding slates
- Relevant subsystem docs
- Related requirements (if any are in flight)
```

## Posture notes

- **Closed scope at the end.** Surface any surviving open question
  and resolve it before finishing the artifact.
- **Don't pre-plan.** Implementation shape is the planner's job.
  This doc says *what* and *why*; the plan says *how*.
- **Use antipatterns as a sieve.** Check `docs/antipatterns.md` and
  project-memory feedback rules as choices surface.
- **No legacy cleanup in an unreleased app.** A goal that exists only to tidy data older code wrote (drop old
  collections, migrate rows, keep a list of retired names) is a legacy shim: pre-alpha, the deploy reset does it.
  Write it as a non-goal. (Paths !905: requirements asked for retired stores to be dropped at boot; the owner
  deleted the list in review.)
- **Capture decisions, not options.** Alternatives belong in the
  slate, or in the reasoning only when load-bearing.
- **Phase gates are user checkpoints.** A build brief authorizes the
  cycle; it never authorizes skipping the gates within it.
