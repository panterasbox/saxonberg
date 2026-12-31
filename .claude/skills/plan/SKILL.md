---
name: plan
description: Drive the requirements-to-plan phase of the project workflow. Use when a requirements doc is agreed and the build needs an implementation plan at docs/plans/<feature>-plan.md. Produces the ENGINEERING half — grounding, host placement, wave decomposition, wiring — via the Fable planner agent.
---

# Plan

Drives Phase 2 of the workflow: agreed requirements → an
implementation plan a fresh-context build agent can execute.

Read `docs/workflow.md` for the artifact taxonomy and phase rules.

## ⭐ The line: engineering, not product

> **The requirements doc says what the *product* needs. This doc says
> what the *code* needs.**

Scope is already closed when this phase starts. If planning reveals
the requirements are wrong, **stop and say so** — reopening scope is a
return to Phase 1, not something to absorb quietly. When a question
survives into planning it gets closed here at a worse moment; cooking
shipped a commit titled `plan(cooking): close all seven open
questions`, and that was a Phase 1 failure being paid for in Phase 2.

### ⭐⭐⭐ The planner holds the boundary (2026-11-30 — P16)

Every perceivable thing the plan introduces — a command, an option, an output line, a name, a setting, a default,
something that happens on its own — is **diffed against the requirements' surface**. Anything not there is a **product
gap**: list it and return it to the owner; **never decide it**, however obvious it looks. A plan has **no *For the
owner* section of product choices** — about fifteen builds' plans did, and each one was the planner finding a product
fork that requirements should have closed ([process-profile](../../../docs/process-profile.md), class 1). Engineering
choices are the plan's to make and say; product choices are not.

## ⭐⭐ Planning runs on Fable

Project convention: **Opus for most things, Fable for planning.**

**The mechanism, and it matters:** spawn the `planner` agent
(`Agent` tool, `subagent_type: "planner"`). That agent definition
(`.claude/agents/planner.md`) carries `model: fable`, so **Fable is
scoped to the subagent** — the session stays on whatever the user
selected (`~/.claude/settings.json` → `opus[1m]`), and every other
phase is on Opus without anything having to switch back.

⚠ **Do not switch the session model to plan.** `/model fable` would
persist past this phase and quietly carry into build and review;
scoping it to the agent is what makes the convention self-cleaning.

⚠ **And actually spawn it** — writing the plan inline is the silent
failure here. It looks identical in the transcript and the convention
simply doesn't happen. That is the whole reason this phase is a skill.

## What to do

⭐ **Record the phase** — `echo plan > .build-phase` in the worktree you are working in. The status
bars read it (`saxo-phase`: Claude's status line and tmux's window names), and `tools/hooks/` enforce
two of its values (`suite` gates the full suite; `review` makes every push report and stop). The
vocabulary: `requirements` · `plan` · `build` · `suite` · `review` · `finalize` · `merge`; no file is
*none*, and a `design/` branch reads as *slate*.

1. **Load the inputs.** The requirements doc, the seeding slate(s),
   and the subsystem docs the requirements cross-reference. Confirm
   the build's **kind** and **lead end** from the requirements
   header — they decide the staging.

2. **Ground it.** The file-level survey: what exists today, verified
   by opening files, with paths. This is where the deep code survey
   belongs — the product-level survey already happened in Phase 1.
   ⚠ Grounding is not optional and not from memory: `furnishing-plan`
   shipped a section literally titled *"What the code survey
   changed"*, which is a survey arriving after the decisions it
   should have informed.

3. **Invoke the `planner` agent** with the requirements doc, the
   grounding, **the slate's reuse ledger**, and the open engineering
   questions. It authors the plan in the shape below, and answers every
   **P** question in [docs/review-questions.md](../../../docs/review-questions.md)
   — the questions the owner otherwise asks at review.

4. **Iterate with the user** until every implementation detail is
   acceptable. This is conversational; the plan is the artifact that
   absorbs the outcome.

5. **Write it** to `docs/plans/<feature>-plan.md`.

6. ⭐⭐ **The handoff once-over — do this unprompted.** Before the user
   clears context, read the finished plan *as the build agent will*: a
   fresh reader with no memory of this conversation. Then say, briefly:

   - **Completeness** — can every wave be executed from the doc alone?
     Any step that only makes sense because you were here is a gap.
   - **Cohesion** — do the waves compose, in this order, with each
     independently landable? Does a later wave assume something an
     earlier one didn't actually establish?
   - ⚠ **Anything that needs the user's eye** — a decision the plan
     makes that they may not have registered, a risk they should price,
     a place the plan and the requirements disagree. ⛔ **Every P2 host flag
     is a question put to the owner now**, with the share of hosts that answers
     yes — the build does not start on an unanswered one
     ([review-questions.md](../../../docs/review-questions.md) P2; broadcast !791).
     ⛔ **So is every shipped thing the plan found doing the job and turned down** (P1; inbox !946).
   - ⭐ **The new substrate, listed** — every new mixin, Api, class,
     hook, registry and document kind the plan introduces, one line each
     with its ledger row or *genuinely new*. This is the review's
     opening question answered before the build starts; a short list is
     the goal.

   This is their last checkpoint before the build runs to the MR
   without stopping, so surface it now or it surfaces in review. Say
   plainly when there is nothing — a clean bill is a useful answer.

7. **Stop.** The build is a separate phase, started with fresh context
   and `/build`.

## Plan doc shape

The shape three live plans converged on independently, plus the two
sections their absence cost the most.

```markdown
# <Feature> — implementation plan

One paragraph: what is being built, and the requirements doc it
executes. State the kind and lead end.

## Grounding

Facts verified this cycle, with file paths, current at plan time.
What exists, what it does, what it does NOT do. A fact you did not
open a file to check does not belong here.

## ⭐⭐ New substrate

Every new mixin, Api, class, hook, registry and document kind, each
citing the slate's reuse-ledger row it reuses or generalizes — or the
words *genuinely new* and what was searched to establish that. A hook
with one implementer, or an Api with one concept in it, is a method in
the wrong place (review question P1).

## ⭐⭐⭐ The surface, by kind

The code shape in one place, so review's opening questions are answered
before the build (the owner, 2026-11-28: *"this is where we spend the
most time fixing things in code review so I'm trying to figure out how
we get ahead of this stuff in planning"*). One table per kind, every
entry with its **host** and a **one-line reason it is not P1 (a new
thing doing an old job), P12 (a new name for an existing call) or P13
(a concept on the wrong host)**:

- **Api statics** — each new static, with its signature, on which Api, and **its gate** (the `@CallSecurity` policy and
  who it admits — a static with none falls to the public fallback, which any authored code can call: MCP !886's
  `AccessTokenApi.issue` let any script mint a player's token);
  and any new Api (why no existing one owns the concept).
  ⭐ Every new **read** answers three questions in its row (the gate-dodge audit, 2026-12-23):
  - **P34** — whose state changes when this answer changes, and does the method live there?
  - **P35** — what event keeps this read current?
  - **P36** — does each call cost in proportion to the answer, or to the world?
- **Mixin methods** — each new method, on which mixin, and the host set
  that mixin already has. Any new mixin, with its hosts.
- **Protocols / interfaces** — who implements, who asks.
- **Value classes** — what concept each one is, where it is built.
- **Documents, kinds and catalogues** — and why a document, not an Idea.
- **Fields, per host row/class** — and the share of hosts for which the
  field is empty (the quiet form of P2); for a field that names a path,
  group, account, person or amount, who holds that and where they are asked
  (P38).
- **Retired** — every member, constant and dial deleted.
- **The command layer** — the **engineering** of the requirements' command
  sheet: for each command the sheet lists, its view (`*.yaml`), controller,
  arguments and affordances. ⚠ The sheet decides **which** commands exist
  and their syntax; the plan maps them to code. A view, verb, option or
  output line the sheet does not have is a **product gap** (P16), not a
  row here. Controllers stay IO (P5) — a row here
  that has a controller deciding something is a finding, not a change.
- ⚠ **Names** — every new name checked against the existing vocabulary
  (subsystem docs, the command categories, other Apis) for a collision.

## ⭐⭐ A shared mechanism changed — census its consumers (2026-11-30)

When the build changes a mechanism other features read — a loader, a primitive like `move`, a persistence or
size rule, a protocol, a document kind — the plan **lists every feature that reads it** (a grep, not a memory) and the
**drive touches each one**, at least one step apiece. The process profile's class 5: load-on-use broke milking, cream,
smelter fuel and tidal mud; size-and-carrying broke reeling and a login restore — all found only by the soak lane,
after merge.

⭐ **A class that gains a mixin changes which walks reach it** (2026-12-04): giving `Lamp` `AdornmentMixin` moved
lanterns out of every room's `getContents()`, and three walks (the fire tick, the room's verbs, the air pass) missed
them — found by the drive, the walk and the audit, never the plan. So when a host gains a composition that changes
where it LIVES (contents vs fixtures, a container vs a place), the census lists the walks over the old home.
⭐ And when a value moves off rows (a class default, a kind), the census lists the **row queries** of that field
(review question P20).

## ⭐⭐⭐ Convergence and divergence

The owner asks this of every plan before the build (2026-11-28: *"what's
already here and are we making a new thing or should we be unifying on
some common concept. or if we're converging somewhere are we really
unifying or are we making a multiheaded beast"*). Not a lens: the lenses
judge the product, and this judges the code — but when labor worldcrafts
on the code, the code's shape **is** the product. Answer each:

- **C1 — What already does this?** For every new thing, the shipped
  concept it sits beside, found by reading the subsystem docs, not
  recalled. (Memory: *look for the shipped convergence*.)
- **C2 — Unifying, or adding a head?** Every *replaces X*: is X deleted
  in this build? List every survivor — two doors to one job — with the
  ratchet or build that retires it. A survivor with no retirement is a
  multiheaded beast. ⭐ **And the family a new piece joins:** when the
  nearest precedent is a one-per-X family (an Api per stock, a catalogue
  per kind), ask whether the family should be ONE before adding a member
  — a family of heads is a suspect, not a precedent (capital faucet !822:
  the plan's ledger said *"reuse the shape"* of `ConsumerApi`/`ProducerApi`
  for `CapitalApi`; the owner: *"standing is standing"*, and review folded
  all four into `StandingApi`).
- **C3 — Generic names.** Any name that only says "a state / record /
  activity of a thing" — what already carries that shape?
- **C4 — Look-alikes.** What will look like a sibling after this build
  (two catalogues, two protocols, two effects)? Intended, or debt?
- **C5 — Deliberate divergence.** Where the plan chooses NOT to unify,
  the reason in one line.
- **C6 — Fault lines.** Anything the Api pass should revisit, logged in
  api-normalization-slate Part 8.

## Plan-level decisions

The engineering decisions, numbered (D1, D2…) so waves and commits
can cite them. Each: the question, the choice, the reasoning.

## ⭐⭐ Host placement

For every new field, mixin and class: which host carries it, and
what composing it claims about everything else that composes that
host. **The largest single source of post-MR rewrites in this
repo.** Two tests: if a guard is needed to re-narrow the host set,
the host is wrong — ⭐ and if an honest default answers "no" on most
of the hosts, the host is wrong too (review question P2; the river's
pools that all answered "no current", the paintable mountain peak).
⭐ **And a third (P13), for anything a body or a person has: what a person has, an
NPC has too, unless the row says why not.** A player-only host (`Avatar`) is for
what only a connection can mean (the socket, the drop, the session); a state of the
body or the person goes on `Character` (or `Creature`), and the player's trigger
calls it. (Sleep, MR !756: pressure and the night were built on `Avatar`, and the
owner's first review question moved them to `Character` and gave NPCs the night.)

## Convention conformance

Which current conventions this build must satisfy, checked at plan
time, not recalled: props:/cast:, Locations-not-rooms, the
<root>/<branch>/ path pattern, module-scope, the import boundary,
verbs-on-objects — and the review questions P3–P7, one line each (P8, names, moved to requirements as R6):
refuse/skip/throw, no duck typing, the mixin decides, persistence per
content, load on use. Name the lint gates this build must pass.

## Waves

`W0…Wn` (or `Stage A / Stage B` when the build straddles kernel and
content). Each wave: its goal, the decisions it implements, the
files it touches, its acceptance, and the commit it ends at. Every
wave independently landable.

## Reachability wiring

For each new capability, the five links — **verb · affordance ·
data · load · arg gate**. Each fails closed and silent, and each has
cost this repo a shipped-but-dead feature: a verb nothing affords, a
row nothing loads when it is used, a mixin nothing reaches, a
`requires:` nothing composes. ⚠ *load* replaced *boot* (2026-10-14):
the fix for a roster nothing reaches is loading on use by following an
authored reference — never a new boot entry (review question P7).

## Acceptance-criteria coverage

Map the requirements doc's acceptance criteria to the waves that
satisfy them. Anything unmapped is a scope gap — surface it now.

## Test & gate strategy

What gets unit tests, what only the drive can prove, which lint
gates apply. ⛔ **Every drive step's pace** — `instant` · `short` · `staged` ·
`span` — the **staged twin** each span step needs and the wizard tool
that stages it (a state nothing can stage is a tool this build owes), and which steps are the **blocking drive** (the exit
criterion) and which the **soak drive** (the soak lane, after merge).
A season's outcome is proved by arithmetic in a unit test here and
end-to-end in soak — never in the blocking drive. ⚠ `pnpm test` runs at exactly two moments — before the
MR and at /finalize; everything between is `test:near` + the lints.

## Risks & opens

What could break, what is still uncertain, what the build should
stop and ask about rather than guess.

## Deferred seams

Clean attach points, not stubs — and the slate each deferred piece
leaves as. Deferred design does not live in a plan; the plan is
retired at the sweep.

## Critical files

The paths a fresh-context build agent should read first.

## Drive record

*(appended at build time, not at plan time)* — the output of running
the requirements doc's **blocking** drive, and what it found; the soak
drive's name for the lane. Precedent:
`farming-plan.md § Checkpoint A — the drive record`.
```

## Posture notes

- **The plan is a living document during the build.** Plans are
  touched 2–15 times per build; waves get marked done, and a wave
  whose premise turns out wrong gets re-planned in place
  (`plan(bulk): W2 done; W3's premise was wrong`). That is correct
  behavior, not drift — keep it current.
- **Ask, don't invent.** A fork the requirements didn't decide and
  `docs/design-lenses.md` doesn't decide is the user's call.
- **No new module category or exported helper without sign-off** —
  see `CLAUDE.md § Module Categories`. The lint failing is the
  intended tripwire; the answer is almost always "fold it in."
