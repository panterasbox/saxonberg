# Lint ratchets slate — gates proposed by retros, not yet built

> **Status: PROPOSED** — opened 2026-12-11 from the GitLab issue triage. Each section below was a GitLab issue
> proposing a `lint:*` gate or a fix to one, most approved by the owner at a build's retro. They are ideas, not
> defects, so they live here (owner, 2026-12-11: issues are for defects only). Build each as census, then ratchet
> ([lint-family.md](../../lint-family.md)), in the next build that runs the full suite anyway.


## From GitLab #182 — lint:command-sheet — a command view a build adds must be in its requirements' command sheet (moved 2026-12-11)

> Filed 2026-12-01; moved here when issues became defects only. The issue text, as filed:

From the process profile (`docs/process-profile.md`, branch `process/2026-11-30-profile`): the costliest class in our history is **product decided after requirements** — verbs and syntax first chosen by the planner or builder, rewritten in review (size-and-carrying, controller-liquidity, moderation, underwater, `which`). What sticks is mechanical, so make the boundary a gate.

**The gate — `lint:command-sheet`** (a new `lint:*` script, so `lint:family` runs it):
- For a build branch, every command view it **adds or renames** — `git diff --diff-filter=AR origin/master... -- '**/cmd/**/*.yaml'` — must appear by its verb (and subcommand) in the **command sheet** of that build's requirements doc (`docs/requirements/<feature>-requirements.md`, the *command sheet* table under *The surface* — `/requirements` step 6½).
- A view with no row fails: *"a product gap: `<verb>` is not in the requirements' command sheet"*.
- Branches with no requirements doc (design, docs, tooling) skip it.
- Mapping branch → requirements doc: the doc the branch adds or carries under `docs/requirements/`; if none, skip.

**Done when:** a branch adding an unlisted view goes red; a listed one passes; master and docs branches pass; the gate is documented in `docs/lint-family.md`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01Vc7w6fEURfcaPjhqg4oYi1


## From GitLab #183 — lint:top-level-verbs — ratchet the count of flat verbs (from the !755 retro) (moved 2026-12-11)

> Filed 2026-12-01; moved here when issues became defects only. The issue text, as filed:

From the moderation go-live (!755) retro; the owner approved this lint on 2026-11-30.

**What happened:** the build minted nine top-level verbs (`mute`, `eject`, `ban`, `delete`, `report`, `reports`, `appeal`, `ignore`, `block`). To keep `lint:subcommand-words` from rising, it also renamed five other nouns' subcommands. In review they were folded into `mod`, `conduct` and `contacts ignore|block`.

**The gate:** a census-then-ratchet of the distinct words in command views' `verbs:` lists. It excludes `defaultAliases:` and subcommands. It measured 378 on master at 8141b650d, and a rise needs the owner's approval. The failure advice: fold the act under its noun, and never rename another noun's subcommand to make room.

A working draft, with its unit test, sits in this commit: `git show 121b60c27 -- packages/server/scripts/check-top-level-verbs.ts packages/server/scripts/__tests__/check-top-level-verbs.test.ts`. It was pulled from !760 so the retro could land as docs only. Land it with the next build that runs the full suite anyway.


## From GitLab #189 — lint: census-and-ratchet isHasInteractive guards in lib/ (host re-narrowing) (moved 2026-12-11)

> Filed 2026-12-01; moved here when issues became defects only. The issue text, as filed:

From the sleep retro (MR !756, owner-approved): the build scattered `MixinApi.isHasInteractive` guards through body code to keep player-only behavior off NPCs. The owner caught it in review ("sounds like something off"). It is the host-placement rule: *if a guard is needed to re-narrow the host set, the host is wrong.*

**Proposal:** `lint:has-interactive-guards`, census then ratchet (docs/lint-family.md). Count `MixinApi.isHasInteractive(` in `packages/server/src/mud/lib/**` (non-test), **35 today** at 8fd866608. Gate that as the ceiling (it may fall, never rise). Each legitimate site (connection, the drop, the session) gets an allowlist entry with its reason.

For the next build that runs the full suite anyway; the retro lands docs only.


## From GitLab #192 — lint:duck-typing — count the shapes it misses, and allow zero new probes in a branch's diff (moved 2026-12-11)

> Filed 2026-12-01; moved here when issues became defects only. The issue text, as filed:

Duck typing is the owner's first pet peeve and still reaches MRs (it is caught, late, by the lint family and /finalize). `lint:duck-typing` today: **454 probes / ceiling 454**, **0** on an undefined name (checked 2026-12-01). Two gaps let it through:

**1. Shapes the AST walk does not count** (it counts `typeof x.m === "function"`, `x.m?.()`, `"m" in x`):
- **truthiness probes** — `if (x.getFoo)`, `x.getFoo && x.getFoo()`, `!x.getFoo` guards (~20 in mud code today, by a rough grep on get/is/has/on/can names);
- **a method pulled through a structural cast** — `const get = (x as { getHolder?: () => unknown }).getHolder` then called (`CardRegistry.ts:1621` is one);
- a cast to a method shape called **without** `?.` — `(x as { m: () => void }).m()`;
- `Reflect.has(x, "m")`, `Object.prototype.hasOwnProperty.call(x, "m")` on a method name.

Census each new shape (they may raise the counted total once, at the build that widens the gate — census, then ratchet, `docs/lint-family.md`).

**2. The ratchet lets a branch add a probe while removing one elsewhere.** Add a **diff rule**: on a branch, a probe introduced in `git diff origin/master...` (a new site, by file + shape + name) fails the gate even when the total does not rise — *"a build can't write one"*, not just *"the count can't rise"*. master and branches that add none pass.

**Done when:** the widened shapes are counted and ratcheted; a branch adding any probe (of any counted shape) goes red with the site named and the recipe (`MixinApi.isX`, a protocol mixin with a refusing default, an interface); `docs/lint-family.md` records the new counts.

Context: the /finalize audit and every /build wave brief now name these shapes (branch `process/2026-12-01-duck-typing`).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01Vc7w6fEURfcaPjhqg4oYi1


## From GitLab #196 — lint --fix: flag any comment in the block above a cut key that names its key or value (moved 2026-12-11)

> Filed 2026-12-03; moved here when issues became defects only. The issue text, as filed:

**From the place-rows retro (!771, 2026-12-02), ruled by the owner.** This is a repeat: the agent-rows retro (!757) recorded the same leftover, and nothing was built to catch it.

`fixText` in `packages/server/scripts/check-row-repeats.ts` is shared by `lint:row-repeats --fix` and `lint:light-sources --fix`. It deletes whole lines and flags only two things for a human to read: a trailing comment on a cut line, and the comment line **directly** above a cut key. Two kinds of stale comment get past it:

- a comment two or more lines up that describes the cut line. The bathhouse rooms' `# ⭐ Daylight through the high windows` sat above lines that moved to their premises row;
- a comment anywhere in the block that names the cut value. The infirmary garden said "full daylight, ~5600 K" after its color line was deleted.

Both were found only by the independent audit at /finalize.

**Proposed change.** For each cut key, also flag every comment line in the contiguous comment block above it, and in the row's leading comment, that names the key or the cut value's scalar (a number, a path, a word). The flag stays a flag for a human to read, never an automatic edit.

**Acceptance.** A test in `scripts/__tests__/check-row-repeats.test.ts` covering both shapes above.

This is a lint change, so it waits for the next build that runs the full suite anyway; the retro does not build it.


## From GitLab #198 — lint: only office seating may ask whether someone is the founder (`isFounder(` caller census) (moved 2026-12-11)

> Filed 2026-12-03; moved here when issues became defects only. The issue text, as filed:

From the !766 (hiring) retro, approved by the owner on 2026-12-03.

**The rule:** nothing in the platform asks whether someone is the founder, except seating offices. Institutions are filled by the founder through offices (founder-default holders), and every check asks the office: `holdsOffice` / `holdsSeat`. The owner: *"besides seating those offices nothing should be looking at whether someone is founder or not."*

**Why a lint:** the rule was already written down twice and still slipped through. It's in `schema/office_holders.yaml` (*"Authority is always holdsOffice / holdsSeat, never 'is the founder'"*) and in `GroupRegistry.ownsGroup` (*"Never … isFounder directly"*). Even so:
- the moderation go-live build (!755) asked `CompactApi.isFounder` for the moderation judge;
- the hiring plan (!766) added a `founder` authority kind.

Both were caught only by the owner. Retrieval fails at the moment it matters, so a gate is the rung.

**The gate** (census, then ratchet; see `docs/lint-family.md`): `lint:founder-checks` lists every non-test caller of `isFounder(` and refuses any caller outside an allowlist. Today's legitimate callers:
- `lib/command/validators/requiresFoundingAuthority.ts`: the gate on `office assign` / `office vacate` (seating);
- `CompactApi.isFounder` → `CompactLogic.isFounderImpl` → `OfficeRegistry.isFounder`: the plumbing, plus the registry's founder-default resolution;
- `CompactLogic.inJuryPool`: the founding pool of one (courts-slate), which the Courts build replaces.

Also refuse a `PrincipalRef` or authority kind whose resolution reaches `isFounder`.

**When:** the next build that runs the full suite anyway. The retro lands docs only.


## From GitLab #212 — lint: census and ratchet module-scope free functions in pack src/ (moved 2026-12-11)

> Filed 2026-12-04; moved here when issues became defects only. The issue text, as filed:

From the power-utility retro (MR !773), approved by the owner on 2026-12-04.

CLAUDE.md § Module Categories says a capability pack's `src/` has **no free helper functions**, but no gate counts them. The power-utility wave agents added about 70 module-level functions across the energy, arcana and water packs. Only the independent finalize audit noticed, and they were folded into their classes then. Several packs already carry some (WatercourseCatalogue, Harbor, stocks.ts, …).

Build it as census, then ratchet (docs/lint-family.md):
- count module-scope `function` declarations and `const x = (…) =>` arrows in every pack `src/`, excluding tests, mixin factories and brains' sanctioned shapes;
- gate today's count as the ceiling, which may fall and never rise;
- list the sites with `--report`.

For the next build that runs the full suite anyway; never built in a retro.


## From GitLab #225 — lint:actor-claims: also count an identity check against a passed-in actor (moved 2026-12-11)

> Filed 2026-12-06; moved here when issues became defects only. The issue text, as filed:

From the privacy-holes (!792) retro, as ruled by the owner.

`lint:actor-claims` counts a parameter handed to a permission predicate (its `GATE_PATTERNS` vocabulary) without `AccessApi.requireActor`. It misses the other shape: a method that **compares a passed-in actor to itself or a subject** as its security check. `EnvironmentMixin.setSetting(key, value, actor)` checked `actor === this`, so `victim.setSetting('privacy.standing', 'public', victim)` passed from any caller. `DocumentApi.callUp(reader, word)` trusted its `reader` parameter the same way. Both were found by the `/finalize` audit and fixed in !792 (the actor now comes from `ExecutionContextApi`).

Widen the gate (census, then ratchet) to count an identity comparison (`===`/`!==`, `getIdentityPath()` equality) whose one side is a parameter named or typed as an actor/reader/giver, used to admit or refuse, where the function never calls `requireActor` on it. Build it in the next build that runs the full suite anyway.


## From GitLab #231 — lint: census + ratchet of ungated new surface — Api statics and object mutators with no @CallSecurity (moved 2026-12-11)

> Filed 2026-12-08; moved here when issues became defects only. The issue text, as filed:

From the broadcast retro (MR !791, owner-approved 2026-12-07).

**What happened:** !791 shipped six new `StreamApi` statics and every new Rodney mutator (`raiseAlert`, `steerTicker`, `holdAlerts`, `markMoment`, `forgetTokens`, `App.releaseForUninstall`) with no `@CallSecurity`, so they fell to Public: any script could read another streamer's broadcast log, forge arrivals or sub alerts on someone's overlay, or revoke their tokens. The waves, the review and the drive all missed it; only the `/finalize` independent audit found it.

**Why a lint, not a paragraph:** "gate every new static" is already doctrine (CLAUDE.md: new Apis end with `SecurityApi.decorateApiClass`; call-security.md), but nothing checks it at the moment a static or mutator is written.

**The gate (census, then ratchet; docs/lint-family.md):**
- count public static methods on `api/*.ts` Api classes with no `@CallSecurity` (excluding the four bootstrap Apis and documented public reads such as `goalMetrics`, `VoteApi.onAir`, via an `@public <why>` TSDoc tag the gate reads);
- count public mutator-shaped methods (the `lint:controller-mutations` MUTATOR prefix list) on mixins and Stuff classes with no `@CallSecurity` and no `@hook`;
- ceiling = today's census; it may fall, never rise.

Build it in the next build that runs the full suite anyway (the retro never waits on a suite).


## From GitLab #233 — lint:lib-statics: the failure message offers @internal as the escape — name the compliant paths instead (moved 2026-12-11)

> Filed 2026-12-09; moved here when issues became defects only. The issue text, as filed:

From the row-folders retro (!802), owner-approved 2026-12-09.

A new static on a `lib/` class (`SexDetermination.sexesOf`) raised `lint:lib-statics` by one. The gate's own failure message says: *"only lib/ + platform/idea/api/ call it -> it is NOT author surface: give the CLASS a @internal doc tag"*. The build followed that advice, which contradicts the owner's standing rule: never dodge a ratchet with `@internal`; lookups go on a catalogue singleton via its Api. The independent audit caught it, and it was fixed as a plain vocabulary const (`SEXES_BY_SYSTEM`).

**Fix the message** (lint-family ratchet lesson 4: when a gate's prose supplies the justification, fix the prose). It should name the compliant paths first:
- a vocabulary table (an exported const: the enum-like vocabulary category);
- a lookup on a catalogue singleton, behind its Api;
- a method on the object that owns the concept.

`@internal` should be offered only for true framework plumbing, with the caller audit, and never as the way to keep a ceiling flat.

This is a script change, so it goes to the next build that runs the suite.


## From GitLab #234 — Lint: census of tests that build content paths from pieces (invisible to an old-path grep) (moved 2026-12-11)

> Filed 2026-12-09; moved here when issues became defects only. The issue text, as filed:

From the row-folders retro (!802), owner-approved 2026-12-09.

Every move wave of row-folders broke tests that build a content or source path from pieces, about 60 files in all. Examples:
- `join(root, "thing", "crop", "flax-sheaf.yaml")`;
- a category prefix plus a verb;
- a root variable plus a leaf;
- a flat `readdir` of a folder that later split.

The move proof's old-path gate greps whole literal paths, so it cannot see these. They surfaced only in `test:near` and in the final full suite (3 packages red).

**Proposed:** census, then ratchet (`docs/lint-family.md`). Count test files that:
- call `join`/`resolve`/template-literal with two or more literal content-path segments (`thing`, `idea`, `cmd/<category>`, `reasons`, …), or
- `readdir` a content folder and select by name.

Each should read through the shared reader (`effectiveRows`, `@saxonberg/server/pack-roots`) or a catalogue lookup by word instead. Gate today's count as the ceiling.

Pair it with the review-questions line added in the retro docs (a move build's plan lists the tests that build paths, not only the literal citers).
