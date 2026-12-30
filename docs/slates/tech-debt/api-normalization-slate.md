# Api normalization slate — a measured baseline for the layer

> **Status: UNBUILT** — two measured baselines (`053c891a2`, and HEAD
> 2026-09-13 in Part 6); no refactor made. Re-verified 2026-09-19 at the
> compaction pass: still 93 `api/*.ts`; `identity.ts` is still
> `Object.freeze({})`; `array.ts` / `path-pattern.ts` present;
> `SchedulerApi` unrenamed; `AttendantApi`'s surface is still exactly
> `sweepNowForTesting` + `disconnectForTesting`; the five standing Apis
> still sit over one `lib/standing/`; `api/subscription.ts` (395 l.)
> still outweighs `SubscriptionLogic.ts` (186 l.).
> **Left:** ⭐⭐ **Part 7 first** — the facade:logic ratio finds work in
> the tier that cannot hot-reload (`mql-subscription` 170%, `parcel`,
> `worldclock`) plus 19 Apis with no singleton at all; mechanical, no
> boundary ruling needed · ⭐ rename `SchedulerApi` → `ActivityApi` · `AttendantApi`'s
> surface is two test hooks · answer *where a system-less utility lives*
> before deleting `array`/`path-pattern` · ⭐ **merge** the influence
> cluster (five Apis, one `lib/standing/`) into one `InfluenceApi`,
> sized on its merits · the layer-wide shared-`lib/`-directory cluster
> check (6.2) · delete `api/identity.ts` (⛔ the barrel pattern
> is retired — 6.5) · split `command` + `banking` on cohesion +
> uniformity, and record why `combat`/`pack` stay whole · the
> broad-thin member-list read (open Q1)
> **Size:** ⚠ **a build, not a tail** — Part 6 found a five-Api merge and
> a metric correction; this is no longer opportunistic
> ✅ **§ *The path audit* is BUILT** — every candidate (1 by the floor build; 2–8, *Office holders by path* and *The small
> ones* by the paths build, MR !905, 2026-12-18). That section is design history now; the Api-normalization parts above it
> are untouched by it.

**Captured 2026-09-02**, immediately after the **Api OO sweep** landed
(waves A–G). A preliminary two-axis pass over every `api/*.ts` to find
which Apis are not carrying their weight, ahead of an eventual
normalization refactor.

**Provenance:**

> **User: "I wanna identify modules on two axes: how many public members
> they offer and then the complexity per member. something with lots of
> public functions is legit … or something like MQL is legit, only two
> real public offerings but there's a ton of complexity behind them.
> where we want to change things is low surface low complexity … or high
> surface high complexity."**

**Sits on:** [architecture.md § The Api ↔ logic-singleton split](../../architecture.md)
(the tier this measures), [call-security.md](../../subsystems/call-security.md)
(`decorateApiClass` — why the class stays the security unit),
CLAUDE.md § *Go Through the API Layer* + § *Module Categories*.

*(The related work that was in flight when this was captured — the Api OO sweep on `design/api-oo-sweep`, with `oo-calling-conventions-slate` and `api-boot-retirement-slate` — has landed; both slates were retired at `d2e44e803`. This slate measures that sweep's result.)*

---

## Part 0 — ⚠ Measure the implementation, not the facade

**The obvious metric is wrong after the sweep.** An `api/*.ts` file is
now a *thin forwarding shell* by design, so its own LOC measures nothing
but boilerplate. The weight moved to the paired
`platform/idea/api/<X>Logic.ts`.

So the two axes are:

- **Surface** = public `static` members on the `XApi` class (the author
  surface — what `callable == visible == cared-about` admits).
- **Depth** = code LOC of the *implementation*: the paired `*Logic.ts`
  plus any sealed subdirectory (`api/mql/**`, `api/mml/**`), plus the
  facade itself for the unpaired Apis.
  > ⭐⭐ **CORRECTED 2026-09-13 (user):** *"when I talked about api
  > complexity I was referring to the combined complexity of the
  > interface statics and the logic singletons. **Pretend the pair make
  > up a single Api** when considering sizing."* So Depth **always
  > includes the facade**, paired or not — the `XApi` and its `XLogic`
  > are one unit for every sizing purpose. Part 6's tables follow the
  > corrected definition; Part 1's predate it and run ~5–15% low on the
  > paired Apis.
- **Density** = Depth ÷ Surface — "complexity per member".

**Validation:** MQL — the user's own example of legitimate
low-surface/high-depth — scores **4 members / 2,602 LOC / 651 per
member**, the highest density in the layer. The metric agrees with the
intuition it was built to formalize.

---

## Part 1 — The measurement

93 Apis · **47,658 LOC** · **1,118 public members** · median **8
members**, **35 LOC/member**.

Reproducible: count `^\s{2}(public\s+)?static\s+(async\s+)?NAME\s*[(<]`
minus `private`/`protected`, against code lines (non-blank,
non-comment-only) of `<X>Logic.ts` + `api/<x>/**` + the facade.

| quadrant | count | meaning |
|---|--:|---|
| ⛔ **MERGE** — low surface, low density | **18** | roll into a sibling |
| ⚠ **SPLIT** — high surface, high density | **17** | ⚠ but see Part 3 |
| ✅ **deep** — low surface, high density | 29 | MQL-shaped; leave alone |
| · **broad** — high surface, low density | 29 | wide but shallow; mostly fine |

---

## Part 2 — ⛔ The merge tail: 19% of the files, 5% of the code

18 Apis totalling **2,425 LOC**.

| api | members | LOC |
|---|--:|--:|
| `identity` | **0** | **2** |
| `path-pattern` | 2 | 38 |
| `array` | 2 | 58 |
| `influence` | 4 | 60 |
| `app` | 6 | 64 |
| `provenance` | 3 | 101 |
| `grammar` | 8 | 104 |
| `accountability` | 4 | 115 |
| `help` | 8 | 129 |
| `proxy` | 4 | 132 |

⭐⭐ **`identity.ts` is dead code, not a merge candidate.** It was a
*discovery namespace* holding `Belief`, `Recognition` and `Chronicle`.
The OO sweep moved all three onto their mixins — and the file's own
comments record each retirement in place. What remains is
`export const Identity = Object.freeze({})` under ~40 lines of
commentary about what used to be there. **It exports nothing. Delete
it.** This is the sweep's one visible loose end and it is free to close.

`array` and `path-pattern` are pure utility with no domain noun — the
clearest fold-ins.

---

## Part 3 — ⚠⚠ The split quadrant is TWO problems, and density cannot tell them apart

**This is the finding that matters most, and it reverses the metric's
verdict on the two largest entries.**

Reading member *names* — not counts — the 17 "split" Apis divide into:

### Cohesive-and-deep — score SPLIT, should NOT be split

| api | members | LOC | /member | why it is fine |
|---|--:|--:|--:|---|
| `combat` | 11 | 3,589 | **326** | `openSession · advance · join · merge · sessionFor · blameFor · bandBetween` — **one concept**, deep implementation. MQL-shaped. The *highest* density in the split set and the **least** deserving of a split. |
| `pack` | 17 | 3,384 | 199 | `install · sync · resolve · pin · dryRun · diff · orphans` — a package manager. Coherent by definition. |

### Actual grab-bags — the real targets

| api | members | LOC | the seams |
|---|--:|--:|---|
| ⭐ `command` | **33** | 2,921 | **four concepts**: definition/cache (`getCommand`, `clearCache`, `reload`, `preloadAll`) · delta plumbing (`applyContainmentDelta`, `applyShadowDelta`, `applyHostedUpdateDelta`) · validation (`resolveValidator`, `runValidators`, `validateAgainstJsonSchema`) · assembly (`assemble`, `overlayBodyFields`). **That is a subsystem wearing an Api's name.** |
| ⭐ `banking` | **38** (widest surface in the layer) | 1,889 | **five concepts**: money supply (`mint`, `drain`, `moneySupply`) · accounts (`openAccount`, `linkAccount`) · escrow (4 methods) · payroll (`payWage`, `payDraw`) · reconciliation + credentials. The docs call banking *"two-tier money"*; the Api carries considerably more than two tiers. |

> ⭐⭐⭐ **The rule this yields: split on COHESION, not on density.**
> Density finds the candidates; only reading the member list separates
> *deep-because-the-problem-is-deep* from *deep-because-it-is-four
> problems*. A normalization pass driven by the metric alone would split
> `combat` (wrong) and might miss that `banking`'s 38 members are five
> subjects.

---

## Part 4 — ✅ The deep quadrant is the layer working as designed

29 Apis, tiny surface and large depth — exactly the shape the Api↔Logic
split was for. Leave them alone.

| api | members | LOC | /member |
|---|--:|--:|--:|
| `social` | 1 | 683 | 683 |
| `mql` | 4 | 2,602 | 651 |
| `magic` | 3 | 1,309 | 436 |
| `crafting` | 6 | 1,376 | 229 |
| `electricity` | 2 | 414 | 207 |
| `fire` | 2 | 312 | 156 |

---

## Part 5 — Suggested order, when the refactor happens

1. **Delete `identity.ts`.** It exports nothing. Free, today, no design
   needed.
2. **Fold the utility tail** — `array`, `path-pattern`, and probably
   `grammar` and `proxy`. ~230 LOC, four fewer files, no domain concept
   lost.
3. **Split `command` and `banking`** along the seams in Part 3. These
   are the only two entries where the split verdict survives a cohesion
   read.
4. **Leave `combat` and `pack` whole** despite their scores — and record
   *why*, so a later metric-driven pass does not re-propose them.
5. Re-run the measurement (Part 1) before acting; these numbers are a
   snapshot and the OO sweep proved the layer moves fast.

---

## Open questions

1. **Is `broad-thin` (29 Apis) a problem at all?** Wide-but-shallow can
   be a clean facade or an unrelated pile; this pass did not read their
   member lists. That is the obvious next measurement.
2. **What is the right home for the utility fold-ins?** `array` and
   `path-pattern` have no domain noun to merge *into* — which may mean
   the answer is a single `Util`-shaped Api, and CLAUDE.md is explicit
   that "pure helper functions" is not a reason to dodge the Api
   pattern. Needs a decision, not a default.
3. **Does the discovery-namespace idea survive?** `identity.ts` was the
   *pilot* for "the broader Api-namespace sweep" and the sweep hollowed
   it out. Is grouping-not-merging still wanted, or did moving methods
   onto objects make it unnecessary?
4. **Should density have a cyclomatic term?** LOC is a proxy. The script
   already computes branch counts; nothing here uses them.
5. **Do the unpaired Apis mean anything?** 15 of 93 have no `*Logic`
   pair. Four are the documented bootstrap-special cases; the rest may
   be genuinely pure, or un-split.

---

## What this slate does NOT cover

- **The OO sweep itself** — `design/api-oo-sweep` (build-1) owns it;
  this measures its result.
- **Api boot retirement** — `api-boot-retirement-slate`, same branch.
- **Whether a given method belongs on an object instead of an Api** —
  that is the OO calling-conventions question, and it is upstream of
  this one.
- **The `broad-thin` quadrant** — open question 1.
- **Any actual refactor.** This is a baseline and a triage, not a plan.

---

## Appendix — the full 93-row baseline (`053c891a2`)

| Api | members | LOC | LOC/member | quadrant |
|---|--:|--:|--:|---|
| `combat` | 11 | 3589 | 326 | ⚠ split |
| `pack` | 17 | 3384 | 199 | ⚠ split |
| `command` | 33 | 2921 | 89 | ⚠ split |
| `mql` | 4 | 2602 | 650 | ✅ deep |
| `banking` | 38 | 1889 | 50 | ⚠ split |
| `crafting` | 6 | 1376 | 229 | ✅ deep |
| `magic` | 3 | 1309 | 436 | ✅ deep |
| `mml` | 41 | 1156 | 28 | · broad |
| `mixin` | 161 | 1039 | 6 | · broad |
| `studio` | 9 | 982 | 109 | ⚠ split |
| `weather` | 18 | 904 | 50 | ⚠ split |
| `employment` | 11 | 890 | 81 | ⚠ split |
| `biome` | 22 | 803 | 36 | ⚠ split |
| `persistable` | 11 | 788 | 72 | ⚠ split |
| `celestial` | 35 | 779 | 22 | · broad |
| `perception` | 21 | 770 | 37 | ⚠ split |
| `security` | 27 | 715 | 26 | · broad |
| `stuff` | 30 | 703 | 23 | · broad |
| `sandbox` | 16 | 690 | 43 | ⚠ split |
| `social` | 1 | 683 | 683 | ✅ deep |
| `forums` | 12 | 650 | 54 | ⚠ split |
| `stream` | 12 | 641 | 53 | ⚠ split |
| `condition` | 4 | 619 | 155 | ✅ deep |
| `contract` | 9 | 610 | 68 | ⚠ split |
| `prompt` | 5 | 590 | 118 | ✅ deep |
| `material` | 13 | 567 | 44 | ⚠ split |
| `cms` | 4 | 550 | 138 | ✅ deep |
| `party` | 7 | 546 | 78 | ✅ deep |
| `locomotion` | 20 | 535 | 27 | · broad |
| `record` | 9 | 501 | 56 | ⚠ split |
| `residency` | 4 | 483 | 121 | ✅ deep |
| `script` | 12 | 440 | 37 | ⚠ split |
| `execution-context` | 25 | 433 | 17 | · broad |
| `event` | 15 | 430 | 29 | · broad |
| `renown` | 5 | 428 | 86 | ✅ deep |
| `press` | 8 | 415 | 52 | ✅ deep |
| `electricity` | 2 | 414 | 207 | ✅ deep |
| `git` | 5 | 358 | 72 | ✅ deep |
| `source-tree` | 21 | 344 | 16 | · broad |
| `shadow` | 16 | 341 | 21 | · broad |
| `command-line` | 3 | 339 | 113 | ✅ deep |
| `compact` | 14 | 336 | 24 | · broad |
| `shell` | 4 | 333 | 83 | ✅ deep |
| `parcel` | 24 | 322 | 13 | · broad |
| `mql-subscription` | 10 | 318 | 32 | · broad |
| `fire` | 2 | 312 | 156 | ✅ deep |
| `producer` | 6 | 296 | 49 | ✅ deep |
| `conviction` | 7 | 293 | 42 | ✅ deep |
| `template` | 8 | 283 | 35 | ⛔ merge |
| `consumer` | 5 | 265 | 53 | ✅ deep |
| `chattel` | 4 | 260 | 65 | ✅ deep |
| `containment` | 7 | 250 | 36 | ✅ deep |
| `document` | 6 | 249 | 42 | ✅ deep |
| `species` | 6 | 245 | 41 | ✅ deep |
| `address` | 11 | 239 | 22 | · broad |
| `card` | 8 | 238 | 30 | ⛔ merge |
| `government` | 9 | 232 | 26 | · broad |
| `chat` | 10 | 220 | 22 | · broad |
| `mudlog` | 7 | 219 | 31 | ⛔ merge |
| `subject` | 11 | 212 | 19 | · broad |
| `scheduler` | 10 | 211 | 21 | · broad |
| `access` | 11 | 206 | 19 | · broad |
| `group` | 10 | 206 | 21 | · broad |
| `message` | 7 | 203 | 29 | ⛔ merge |
| `connection` | 8 | 192 | 24 | ⛔ merge |
| `module` | 10 | 191 | 19 | · broad |
| `hot-reload` | 11 | 190 | 17 | · broad |
| `zone` | 7 | 185 | 26 | ⛔ merge |
| `quantity` | 4 | 182 | 46 | ✅ deep |
| `schedule` | 4 | 174 | 44 | ✅ deep |
| `prose` | 4 | 160 | 40 | ✅ deep |
| `player` | 8 | 152 | 19 | ⛔ merge |
| `navigation` | 5 | 150 | 30 | ⛔ merge |
| `corpo` | 9 | 149 | 17 | · broad |
| `worldclock` | 20 | 138 | 7 | · broad |
| `proxy` | 4 | 132 | 33 | ⛔ merge |
| `help` | 8 | 129 | 16 | ⛔ merge |
| `reaction` | 18 | 128 | 7 | · broad |
| `soul` | 10 | 124 | 12 | · broad |
| `accountability` | 4 | 115 | 29 | ⛔ merge |
| `persist` | 10 | 115 | 12 | · broad |
| `boundary` | 3 | 108 | 36 | ✅ deep |
| `bulk` | 10 | 105 | 10 | · broad |
| `attendant` | 2 | 104 | 52 | ✅ deep |
| `grammar` | 8 | 104 | 13 | ⛔ merge |
| `provenance` | 3 | 101 | 34 | ⛔ merge |
| `glob` | 2 | 78 | 39 | ✅ deep |
| `diagnostics` | 9 | 76 | 8 | · broad |
| `app` | 6 | 64 | 11 | ⛔ merge |
| `influence` | 4 | 60 | 15 | ⛔ merge |
| `array` | 2 | 58 | 29 | ⛔ merge |
| `path-pattern` | 2 | 38 | 19 | ⛔ merge |
| `identity` | 0 | 2 | 2 | ⛔ merge |

---

# Part 6 — re-measured at HEAD (2026-09-13), and five things the baseline did not say

The slate says re-run rather than trust. Re-run, on `build/lib-statics`,
during the `lib/` statics sweep — which is the neighbouring question
(*which surface may a static live on*) and kept walking into this one
(*which Api should own it*).

**Depth is computed the slate's way** (paired `*Logic` + sealed subdir;
the facade only for unpaired Apis) so these are comparable to Part 1.
Surface counts use the same definition throughout.

## 6.0 The drift is real and it is one-directional

| api | members | depth |
|---|---|---|
| `mixin` | 161 → **175** | 1,039 → 2,007 |
| `mql` | 4 → 4 | 2,602 → **4,979** |
| `combat` | 11 → 12 | 3,589 → **5,401** |
| `pack` | 17 → 17 | 3,384 → 4,104 |
| `command` | 33 → 33 | 2,921 → 3,578 |
| `banking` | 38 → **39** | 1,889 → 2,340 |
| `employment` | 11 → 15 | 890 → 1,449 |

⭐ **Surface is nearly frozen; depth nearly doubled.** In eleven days
`mql` grew 2,400 lines behind four unchanged public methods and `combat`
1,800 behind one new one. That is the layer working exactly as intended —
and it is also the **signal the slate was waiting for**: the condition for
starting the normalization pass was *"wait until we've stopped minting new
Api methods."* On this sample we have, nearly. The methods stopped; the
implementations did not.

The layer is now **93 Apis · 1,097 public statics**.

## 6.1 ⚠⚠ Surface COUNT is the wrong unit — `mixin`'s 175 prove it

`MixinApi` carries 175 public statics, 16% of the entire author surface,
and Part 1 files it under *broad — wide but shallow; mostly fine*. Read
the member list and it is sharper than that:

| shape | count |
|---|---|
| `is<Mixin>(obj): obj is Stuff & <Mixin>` | **156** |
| `get*` | 11 |
| everything else | 8 |

⭐⭐ **156 of them are one method written 156 times, and TypeScript makes
that irreducible.** A generic `MixinApi.is(obj, Mixins.Container)` cannot
return `obj is Stuff & Container` — a type predicate must name its type,
so the narrowing that makes `MixinApi.isX` worth having is precisely what
forbids collapsing it. `hasMixin(ctor, Mixins.X)` already exists for the
cases that do not need narrowing.

**So the metric needs a third term.** Surface and depth do not separate
*175 uniform predicates* from *33 heterogeneous verbs*, and the first is
far more browsable than the second:

> **Scannability = can you predict the member's name before you look?**
> `MixinApi.is` + your mixin's name — always. `CommandApi.` + what you
> want — never; you have to read all 33.

A normalization pass driven by count alone would try to shrink `mixin`
(impossible, and wrong) while leaving `command` (33 members, four
concepts) looking merely large. ⭐ **The Part 3 rule generalizes: cohesion
decides, and uniformity is a kind of cohesion that the numbers cannot
see.**

## 6.2 ⭐⭐⭐ `lib/standing/` already says the answer: five Apis are one system

The single most useful thing this re-measurement found.

| api | members | depth |
|---|---|---|
| `influence` | 4 | 165 |
| `renown` | 6 | 894 |
| `producer` | 6 | 536 |
| `conviction` | 7 | 458 |
| `provenance` | 3 | 235 |
| **total** | **26** | **2,288** |

Three of those five sit in Part 2's merge tail *individually*, and the
slate treats them as three separate small problems. They are one problem.
Every value class all five operate on lives in **one directory**:

```
lib/standing/  Band · InfluenceStanding · RenownStanding ·
               ConsumerStanding · ProducerStanding · ConvictionTally ·
               CreditRouting · AccountScoped · DerivedStandingCache ·
               RenownEvent · ConsumerEvent · ProducerEvent ·
               AuthoringEvent · Position
```

⭐⭐ **The lib layer already models this as one substrate and the Api layer
models it as five.** `influence.md` even names the shape — *"the
three-stock contract: InfluenceApi dispatcher, the labor stock, the
account roll-up seam"* — and `InfluenceApi`'s own docstring calls itself
*"a thin, stock-parameterized dispatcher over the per-stock Apis."* A
dispatcher over siblings that share a substrate, a cache and an output
type is not five systems. **`lib/standing/` is the merge's blueprint, and
it was drawn before anybody asked the question.**

This is the exemplar for the whole pass: **when a cluster of thin Apis
shares one `lib/` directory, the directory is the honest system boundary.**
Worth running that check across the layer — it is one `ls` per cluster and
it needs no judgment.

## 6.3 The export-discipline rule MANUFACTURES type-shaped Apis

Part 2 lists `array` (2 members) and `path-pattern` (2) as merge
candidates. It does not name why they exist, and the cause matters because
the standing instruction is **Apis are organized around systems, and types
belong to a system**:

- `ArrayApi.equal` / `.isPrefix` — generic array utilities.
- `PathPatternApi.matches` / `.compile` — a generic glob matcher.

Neither is a system. Both exist because `CLAUDE.md § Export discipline`
forbids a free exported helper function, so a genuine utility has **no
legal home except an Api class**, and the only honest name for a bag of
array helpers is the type it operates on.

⚠ So "delete the type-shaped Apis" is not actionable on its own — the rule
that created them is still in force, and the next generic helper will mint
another one. The pass has to answer *where does a genuinely generic,
system-less utility live?* first. Three candidates, none obviously right:
fold into the one consumer and stop pretending it is shared; a single
`lib/` module of value-class statics now that
[value-object-statics-slate](./value-object-statics-slate.md)
makes those visible; or a named exception in the discipline registry.

## 6.4 Two findings that are just bugs

- ⚠ **`AttendantApi`'s entire public surface is two test hooks** —
  `sweepNowForTesting`, `disconnectForTesting`. An Api whose only
  callable surface is `*ForTesting` has **no author surface at all**; it
  is a test seam wearing an Api's name. Part 2's merge tail should have
  it at the top, ahead of `identity`.
- ⚠ **`ScheduleApi` and `SchedulerApi` are unrelated systems with
  near-identical names.** `ScheduleApi` is game-time timers
  (`schedule · recurring · cancel`); `SchedulerApi` is the **engagement
  framework** (`start · complete · cancelByType · getEngagementById`),
  documented in [activity.md](../../subsystems/activity.md), which names
  it as such. Discoverability is the stated rule of thumb and this fails
  it outright — you cannot derive which is which from either name.
  ⭐ **`SchedulerApi` → `ActivityApi`** is a cheap, isolated rename that
  buys real clarity, and it does not wait for the pass.

## 6.5 ⚠⚠ The namespace tier died, and its documentation is inside the corpse

Part 2 says *"`identity.ts` is dead code"* and Part 5 lists **delete
`api/identity.ts`** as step one. Both are correct about the file. But the
file is also the **only written record in the repo** of the namespace
pattern — the answer to the tug-of-war between *a system wants its own
name* and *a reader wants few receivers*:

> **Grouping, not merging.** A barrel exports a frozen object of the
> already-`decorateApiClass`'d classes; `Identity.Recognition.describe(…)`
> is byte-identical in security terms to `RecognitionApi.describe(…)`,
> because `decorateApiClass` wraps each static in place and attributes
> the frame from the class's **defining module, captured at decoration
> time** — never from the access path. **The class stays the unit of
> security; the namespace becomes the unit of discovery.** Member names
> drop the `Api` suffix; the bare concept noun is the searchable word.
> ⚠ Never route a `lib/` → `api/` back-call through a barrel — it makes a
> value-import cycle. Internal plumbing keeps its direct import.

It is recorded here so the file can be deleted without losing it.

### ⛔ …and the pattern is RETIRED, not revived (user, 2026-09-13)

I proposed the barrel as the answer to 6.2. **The user reversed it:**

> *"the idea of having a wrapper api around other apis I changed my mind
> on, I dont think that helps anything. I do think we probably want a
> single Api for those things like `InfluenceApi` or something but I
> dunno. it depends on how big and complex it would be."*

So the influence cluster's answer is a **real merge into one
`InfluenceApi`**, sized on its merits — 26 statics is above the layer's
Q3 of 12, so the merge has to be argued, not assumed — and **not** a
grouping layer. ⭐ The doctrine above is kept as a **record of a road not
taken**, because the security argument inside it (`decorateApiClass`
attributes from the defining module, captured at decoration time, never
the access path) is a true and useful fact about the layer that was only
ever written down in a file scheduled for deletion.

⚠ The pilot was inspection-verified, never compile-verified. Nothing
depends on it now.

## 6.6 Revised order

Part 5's order still stands. These come before it, because each is
isolated, cheap, and does not wait for the layer-wide pass:

1. **`SchedulerApi` → `ActivityApi`** (6.4) — a rename, no design.
2. **`AttendantApi`** (6.4) — decide whether anything author-facing was
   ever meant to be there; if not, the statics are test seams and belong
   behind one.
3. **Answer 6.3** — where a system-less utility lives. Until that is
   answered, deleting `array`/`path-pattern` just moves the problem.
4. **The influence cluster** (6.2) — the pass's real first customer, and
   now a genuine **merge** question: does one `InfluenceApi` over
   `lib/standing/` read better than five thin ones? 26 statics is above
   the layer's Q3, so the answer is not free either way.
5. Then Part 5, with **cohesion and uniformity** as the split test rather
   than density (6.1).

---

# Part 7 — the facade:logic ratio, and what it actually catches

The pair is one Api for sizing (Part 0, corrected). But the user's
follow-on is the sharper idea:

> *"the relative size can expose our split along external/internal size
> maybe."*

It does — and **what it exposes is not sizing. It is a hot-reload
correctness bug.** The `XApi` facade is a *non-HMR-able interface* by
design; the `XLogic` singleton is the hot-reload boundary. So every line
of real work that sits in the facade instead of the singleton is work
that **silently does not hot-reload**, and the ratio finds it mechanically.

## 7.1 Measuring it honestly took two passes

⚠ The naive ratio (facade LOC ÷ logic LOC) flags **10 Apis** with a
facade bigger than its singleton — and it is wrong about most of them,
because **the facade is where the author-facing TSDoc lives**:

| api | facade code | facade prose | logic code | the naive read |
|---|---|---|---|---|
| `containment` | 87 | **209** | 160 | ✗ false alarm — it is documentation |
| `command` | 490 | **1,377** | 2,492 | ✗ false alarm |
| `mql` | 62 | 84 | 91 | ✗ false alarm — mql's weight is its sealed subdir |

⭐ So the measure has to discount **prose, imports, and the forwarder
lines themselves** (`return logic().x(…)`), leaving *facade work*: code in
the non-reloadable tier that is neither ceremony nor documentation.

## 7.2 The result — the design holds, with a short list of exceptions

**Median facade-work is 19% of logic code across 72 paired Apis.** The
thin-shell intent is real and mostly kept. The tail is not:

| api | facade work | logic code | ratio |
|---|---|---|---|
| ⭐ `mql-subscription` | **163** | 96 | **170%** |
| `app` | 26 | 18 | 144% |
| `scheduler` | 81 | 82 | 99% |
| `parcel` | **101** | 158 | 64% |
| `worldclock` | 81 | 143 | 57% |
| `access` | 59 | 106 | 56% |
| `mudlog` | 72 | 110 | 65% |
| `boundary` | 30 | 51 | 59% |

⚠ **`mql-subscription` has 70% more working code in the tier that cannot
hot-reload than in the tier that can.** Live-subscription plumbing — a
per-`Interactive` registry, a dep index, batched re-resolve — is exactly
the code an author iterating on the world wants reloaded, and it is on
the wrong side of the line. `parcel` (101 lines) and `worldclock` (81)
are the same shape at smaller scale.

⭐ Absolute size matters as much as the ratio: `app` at 144% is 26 lines
and not worth touching, while `parcel` at 64% is 101 lines and is.

## 7.3 ⚠ And 19 Apis have no `XLogic` at all — 10,821 LOC that never reloads

| api | LOC | members |
|---|---|---|
| `mixin` | 2,007 | 175 |
| `stuff` | 1,759 | 30 |
| `security` | 1,481 | 11 |
| `execution-context` | 1,011 | 23 |
| `event` | 695 | 11 |
| `shadow` | 603 | 4 |
| `module` | 549 | 7 |

Four of these are the **bootstrap-special** Apis CLAUDE.md already
exempts (`security`, `proxy`, `execution-context`, `module`) — they run
before the machinery that would reload them, and that is correct. The
rest are not exempt by any stated rule; they simply never got a
singleton. `stuff` (1,759 LOC) and `event` (695) are ordinary domain
surfaces whose implementations cannot be hot-reloaded, and nothing says
so anywhere.

⭐ **This is a better first output for the normalization pass than any
merge**: it is mechanical, it needs no boundary ruling, and every fix
makes the live-authoring loop strictly better. The sizing question can
keep waiting; this one has a right answer today.

# The handle audit — which Apis should be Ideas you find, not statics you call (2026-12-11)

Asked by the owner while the floor build moved its legislature out of Api statics into a **body**: *"are there other
Api classes we should have taken this approach with? … I'd like to run this audit now and add it to the slate."* The
first pass read the pattern too narrowly — as *a government can have copies* — and the owner corrected it:

> *"You're missing the broader pattern. It's using Idea classes that you point to from some other handle easily found
> through MQL instead of through a static api call. You could literally apply that pattern to almost every single api
> class if you wanted. I don't think we should, but I do think some of them are probably natural contenders, and being
> a government institution doesn't have anything to do with it."*

**The pattern:** state and behavior held by an **Idea instance** (its logic in `lib/` value classes, its shape declared
as data), reached through a **handle MQL can find** — a counter, a board, a place, a person, a tool, a path — instead
of a static call into a singleton. The employment `Business` is the precedent; the floor's body (a document at a path,
named with `--in`, defaulting to the Compact) is the newest.

## The test — a natural contender shows one of three tells

1. **Its statics take a key that picks which one.** The instances already exist, hidden behind an argument.
2. **There is something in the world you would point at** — a counter, a board, a sky, a venue.
3. **Two instances could reasonably differ by data, not code** — terms, rules, a latitude.

**Stays static:** a chokepoint that must be one (money's posting, persistence, security), pure mechanism (fire,
electricity, containment, perception), a language or framework utility.

## The contenders, strongest first

1. ⭐⭐ **Banking** — about 60 statics with three things fused: **the ledger chokepoint** (`postTransaction`,
   conservation — stays static, one door); **the central bank** (`mint`, `drain`, the reserve window, `moneySupply` —
   one Idea, and Saxonberg's Central Bank room is its handle); **each bank** (`bankFor`, `branchOf`, `custodianOf`,
   `defaultCustodianBank`, `openAccount`, `issueCard`, the escrow family) — a **Bank** Idea found through its branch
   counter, its terms its own data. Tell 1 is in the method names.
2. ⭐⭐ **The sky** — `CelestialApi` hard-codes `CAMPUS_LATITUDE`: one sky, the campus's. A sky belongs to a world —
   another world, the lounge that sits outside everything, a ship at sea — found through the zone. Time stays one clock;
   the sky is what multiplies.
3. ⭐ **Combat venue rules** — venues state their own PvP rules in content (the owner's PvP stance; Dave's Bar checks
   weapons, the gym spars). A venue's harm policy as an Idea on the place, read by combat.
4. ⭐ **Job boards** — `JobBoard` is already a thing in the world ([contract.md](../../subsystems/contract.md)), but
   `ContractApi` is static. The board owns its pool and its rules: a members-only guild board, a posting fee.
5. **The holodeck** — the sandbox's policy table is one table ([sandbox.md](../../subsystems/sandbox.md)); each
   holodeck should carry its own.
6. **Chat channels and forum boards** — catalogue singletons over documents; a channel or a board as an Idea found
   through its subject, with the [forums-full-slate](../platform/forums-full-slate.md) build.
7. **Weather** — climate as an Idea per region; the biome already half is one.

## The institutions — the same pattern, applied to government

1. ⭐⭐ **Offices** — `CompactApi`'s office face over `OfficeRegistry` holds the Compact's seats only; an in-fiction
   office is an employment position, a separate mechanism. A body elects officers, so a seat belongs **under its
   body's path**, filled by the body's own rules; the *one Compact character per account* rule becomes something the
   Compact **declares**. ⭐ **Half moved by the floor build** (build-1, 2026-12-11; `docs/plans/floor-bodies-plan.md` on `build/floor`, W9–W13): a non-Compact body's seat is **declared on the body** (the Moderators' Guild at `/guild/moderators`, its house's `seat: { title: Guild Master, … }`), its holder is the body's own latest `seated` election event (nothing new stored), seating does not touch `CompactApi`'s office face, it emits `Events.OfficeChanged` (the second emitter, D156), and employment reaches it through a `body-seat` PrincipalRef resolved by `FloorApi.holdsSeat` (the Clerk as caretaker while vacant, D150/D151). **The remaining half:** the Compact's own seats (the Speakers stay in `OfficeRegistry`, D129) and the one-Compact-character rule move onto the Compact's body — out of the floor build's scope.
2. ⭐⭐ **Courts** — `CourtApi` is "the realm's court": one court, one jury pool (account tenure), moderation cases only.
   A guild that ejects a member needs a court to appeal to. A court at a body's path declares **who judges** (the
   courts-slate's seat · pool · drawn term, the pool from the body's roll) and **what it hears**; the courts-slate's
   ladder of higher courts becomes bodies nesting.
3. ⭐ **The conduct code** — moderation seats are already plural, and moderation by reach makes every surface owner a
   moderator; the code itself is one. A body's rules are a document at its path, as house rules already are in prose.
4. **How a member weighs** — a company's board weighs by shares (the ship cap table is the precedent), a guild one
   member one vote. The body's **weight source** is an open vocabulary, not the Compact's three chambers.

## Already this pattern

`employment` (the precedent) · `government` (civics rows) · `party` · `group` · subjects with their forums and chat ·
`press` (publishers) · `vote` (one per question) · `stream` (per streamer) · the catalogues — materials, species,
corpos, Disciplines are rows found by key.

## Stays as it is

Title (`parcel` — the pen needs one register) · the ledger chokepoint · persistence and security · the archive · the
record ledgers (`provenance`, `accountability`, `record`, `renown`) · physics · the language and framework utilities.

**Order:** the government group first, possibly ahead of the normalization pass (the owner: *"we should do it, maybe even
before the normalization happens"*) — offices with or right after the floor, then courts; banking's three-way split and
the sky are the biggest non-government payoffs; the rest ride the builds that touch them.

# The path audit — which stored things should be path-addressed (2026-12-12)

> ✅ **BUILT** — candidate 1 by the floor build (2026-12-14); candidates 2–8, *Office holders by path* and *The small ones*
> by the paths build (MR !905, 2026-12-18): groups, cases, votes, gigs and hires are kept documents at their owner's path
> ([document-store.md § The kept transport](../../subsystems/document-store.md)); `office_holders` keys on the office's
> path and offices live under any body ([governance.md](../../subsystems/governance.md)); a legal parameter is read at a
> locality ([app-settings.md](../../subsystems/app-settings.md)); a wiki page answers at its path; descriptor banks are a
> kind and the blueprints cache is gone. Five collections retired (`groups`, `hires`, `court_cases`, `votes`,
> `descriptor_banks`; `blueprints` deleted). **Left from the audit:** `office_holders` itself as a document kind
> (→ [document-store-tiering-slate](./document-store-tiering-slate.md)); a home's CLI handle (identity).

The owner: *"We've been banging out a lot of new kinds of information systems — lots of new things that are path-addressed:
forums, governments … it's a general pattern now, and one we're using for most new things we're onboarding. People even
have a use for their home directory now … I just wanna look at all our shipped systems through the same lens: should
this thing be path-addressed to leverage all the different stuff we have on top of tree paths, or is it using some kind
of more specialized key or scope that should stay its own thing."* The sibling of § *The handle audit* (where logic lives);
this one is how things are addressed.

**What a path buys** — the toolkit built on the trees: **the pen** (title decides who may write there — `canAtPath`,
[access.md](../../subsystems/access.md)); **the handle pattern** (found through a place or by path); **browsing and editing**
in the CMS; **shipping in packs** as rows or documents; **subscriptions** by path; **moderation by reach** read from an
extent ([forums-full-slate](../platform/forums-full-slate.md) § 5); **inheritance down the tree** (zone fields).

Surveyed: the 57 collections in `packages/server/src/schema/`.

## Already path-addressed

`content` (the template tree) · `documents` (bills, laws, releases, command views, now bodies) · the source tree ·
`location_graph` (places) · `parcels` (an extent *is* a path) · `media_assets` (storage keys are paths).

## Should stay keyed — correctly

- **Ledgers and event logs** — `bank_ledger`, `moderation_events`, `accountability_events`, `authoring_events`,
  `renown_events`, `consumer_events`, `labor_events`, `disposition_events`, `parcel_events`, `chattel_events`,
  `contract_events`, `forum_events`, `archive_events`, `standing_ledger`, `chronicles`, `transcripts`, `wiki_revisions`,
  `ballots`, `player_frames`: records of **what happened**, not things you navigate. They point **at** paths instead of
  being them.
- **Caches** rebuilt from those ledgers — `bank_accounts`, `bank_supply`, `labor`, `consumer`, `renown`, `positions`.
- **Identity and private state** — `users`, the account profiles (→ [account-links-slate](../platform/account-links-slate.md)),
  `account_addresses`, `beliefs`, `holder_snapshots`.
- **Runtime instances** — `chattel` (a movable has an id, not a place in a tree); `parties` (short-lived crews).
- **Money** — one posting door; and the singletons `world_state`, `pack_installs`, the TTL `diagnostics`.

## The candidates — owned, authored and scoped, but keyed another way

1. ⭐⭐ **Forum subjects, with their boards and channels** — ✅✅ ***BUILT* by the floor build (merged 2026-12-14)**: `forum_subjects`,
   `forum_boards` and `channels` are dropped; a subject is a `subject` document at a path, the path's title holder its keeper, its
   readers the path's ([forums.md](../../subsystems/forums.md) § *The Subject layer*). *Designed 2026-12-12: [forums-full-slate](../platform/forums-full-slate.md)
   § 6.* (`forum_subjects`, `forum_boards`, `channels`) — flat global titles
   and handles today. As documents at paths, a guild's subjects live **under the guild's path**, its pen decides who may
   make and moderate them, and moderation by reach reads the extent directly — what bodies just did for legislatures.
2. ⭐⭐ **Groups** — ✅ *designed 2026-12-12: [grouping.md](../../subsystems/grouping.md), built by paths !905.* (`groups`, keyed by a typed `GroupRef`) — a group at a path (the guild's roll under the guild) lets **the
   pen govern who may change its membership**.
3. ⭐ **Court cases** — ✅ *designed 2026-12-12: [courts-slate](../society/courts-slate.md) § *Courts by path*.* (`court_cases`, one realm-wide collection) — the handle audit already puts courts at a body's path;
   cases under the court's path (`<court>/cases/<n>`), as bills moved to `<body>/bills/<n>`.
4. **Office holders** — ✅ *designed 2026-12-12: § *Office holders by path*, below;* the floor build (merged 2026-12-14) did the
   bodies' elected seats (the Guild Master); ✅ **the paths build did the rest** (the Speakers as kept seats, offices under
   any body, holders by the office's path). (`office_holders`) — half done: body seats live on the body; the Compact's own seats are the remaining
   half (§ *The handle audit*, finding 1).
5. ⭐⭐ **Settings, by path, inherited** — ✅ *designed 2026-12-12, legal parameters only:
   [legal-code-slate](../society/legal-code-slate.md) § *Settings by path*.* (`app_settings`, one flat knob board) — the prison slate already ruled the custody
   limit *"just another parameter on the parcel"*, inherited down the title tree where a child may tighten and never
   loosen ([prison-slate](../society/prison-slate.md) § 3). Generalized: a town sets its own values under its own path, as
   zones inherit fields — the deepest of the candidates, because it is how localities get their own law.
6. **Votes** — ✅ *designed 2026-12-12: [forums-full-slate](../platform/forums-full-slate.md) § 7.* (`votes`) — a vote belongs to what asked it: under its owner's path (a bill's, an election's, a show's poll);
   bodies already put elections under theirs.
7. **The wiki** — ✅ *designed 2026-12-12: [wiki-slate](../platform/wiki-slate.md) § *The wiki by path* (and guild namespaces).* (`wiki`, keyed by namespace + slug) — a path in all but name, and `/wiki` is already a document root; making
   it literally a path joins it to everything else.
8. **Smaller** — ✅ *designed 2026-12-12: § *The small ones*, below.* Gig `contracts` under the board they are posted to (a members-only guild board comes free); `hires` under
   their organization; `blueprints` (the Studio's catalogue) and `descriptor_banks` (authored appearance pools) are authored
   data a document or row could carry.

### Office holders by path (2026-12-12) **[DECIDED — the owner: *"write it up"*]**

Mostly done already: **offices are documents at paths** — an `office` row at `/compact/offices/<key>` citing its law, its
`appointedBy` naming who fills it ([governance.md](../../subsystems/governance.md) § The office rows). What is not on a
path is the **holder** — `office_holders`, sparse, a missing row a vacant seat.

1. **The holder stays separate from the office row, keyed by the office's path.** The row is **law** (shipped in a pack,
   changed only by a new version); *who sits in the seat today* is **state**. Folding the holder into the row would mix
   them; the holder record keys on the office's path instead of a bare key, and history stays on the record.
2. ⭐ **Offices work under any body** — the office kind is not the Compact's alone: **a guild's appointed officers are office
   rows under the guild** (`<body>/offices/<key>` — a treasurer, an archivist), filled by what the row's `appointedBy`
   names within that body. The office catalogue reads offices under any path (the handle pattern, § *The handle audit*),
   not only `/compact/offices`.
3. **Elected seats and appointed offices, both under the body** — an **appointed office** is an office row (item 2); an
   **elected seat** is declared on the body and filled by its election (the floor build's Guild Master). **The Compact's
   three Speakers are elected seats**, so they move onto the Compact's body as the Guild Master did — the half the floor
   build left out of scope (§ *The handle audit*, finding 1).
4. **The one-Compact-character-per-account rule is the Compact's declaration** — a rule on `/compact` applying to every
   seat and office under it, never a property of offices everywhere; a guild's offices do not care which of your
   characters holds them.
5. **`OfficeChanged` stays a global event** for any seat or office anywhere — the owner: *"office appointments of any kind
   are global events."*

### The small ones (2026-12-12) **[DECIDED — the owner: *"do the small ones too"*]**

1. ⚠ ***Superseded 2026-12-16** ([agreement-slate](../society/agreement-slate.md) § *The opening, the board, the surface*): an
   opening lives at its **poster's** path, `<poster>/jobs/<n>`; a board only lists it.* **Gig contracts under their board** — a gig lives at `<board>/gigs/<n>`, numbered per board
   ([contract.md](../../subsystems/contract.md) — the `JobBoard` is already a thing in a place, and its template path is
   already the pool's key). **The board's pen sets its rules**: members-only (its audience a group by path —
   [grouping.md](../../subsystems/grouping.md), built by paths !905), a posting fee. Escrow and the `contract_events` ledger are
   unchanged. (The prison's prisoners' board — prison-slate § 0p — is one such board.)
2. **Hiring records under their organization** — an application or a seat's fill at `<org>/hires/<n>`
   ([employment.md](../../subsystems/employment.md) § Hiring). **Readers are the organization's appointing authority and the
   applicant only** — an application is personal; the path's readers carry that.
3. **Blueprints — no move; delete the cache.** `blueprints` is a **persisted cache** (the 2026-09-03 collection audit,
   [studio.md](../../subsystems/studio.md)): rows that survive a restart only to be discarded and re-derived by the one
   code that reads them. The curated blueprints are **already** the `blueprint` document kind, at paths. The collection is a
   deletion candidate, not a path candidate.
4. **Descriptor banks become a document kind** — `descriptor-bank`, at its pack's path, as `name-bank` already is
   ([magic-items.md](../../subsystems/magic-items.md): *"`descriptor_banks` should be a document kind, by its own class
   comment … bulk authored content, not code"*). The collection retires.

⭐ **The pattern: anything a body, a place or a person owns, and others need permission over, wants to be a path — the path
carries the permission.** Records of what happened, caches and private identity do not.

# Part 8 — convergence fault lines logged by builds

A build's plan now carries a *Convergence and divergence* section; the fault
lines it finds but does not resolve are listed here, one block per build, for
the pass that normalizes the layer.

## 8.1 Decomposition (MR !690, 2026-11-28) — [decay.md](../../subsystems/decay.md)

1. **Two damage records beside wear** — `Flaw[]` on the body and decay marks
   on the body and the part line, with two authoring mechanics (`flaws:`
   persistent-authorable, `decay:` a mint seed). A flaw with a degree, or a
   flaw on a line, would make them one.
2. **Two material-declared rate laws** — `kinetics:` (temperature, live) and
   `degradation:` (surroundings, folded once). The live exposure clock
   decides whether surroundings become Kinetics' third rate law.
3. **Three ways a thing's mass departs from its row** — the wet law (read
   side), kinetics (write side, from `originMassKg`), decay's `lostKg` (read
   side).
4. **A thing's surroundings are answered four ways** — `Medium` tags,
   `WaterChemistry`, `Exposure`, and now `decay-environment` rows. A live
   clock needs ONE read (*what is this thing in, right now*) returning what
   a `DecayEnvironment` holds.
5. **Rot is answered twice for hides** — `Perishability` / `Freshness` and
   `degradation.rot`.
6. **Two probes for hidden damage** — `ring` and `analyze soundness`.
7. **A corrosion product is a word**; verdigris is also a material row.
8. **`unitMassOf` lives on `CraftingLogic`** and is read by a `lib/craft`
   mixin through `CraftingApi` — *what a part weighs* is the assembly's own
   fact.
9. **`MaterialApi` hosts four catalogues that are not materials**
   (`dirtKinds`, `cleansers`, `fabrics`, `decayEnvironments`).
10. **Wording switches in `RepairController` and `OrderController`** gained
    an arm each (`decayed`); a reason row should word a skipped part.
11. ~~`brush` answered by two mixins with no protocol~~ — resolved in review:
    `BrushableMixin`, each host overriding (decay.md § brush).

## 8.2 The agents pass (agent-taxonomy, 2026-11-28)

Found while building seat duties; logged here for the Api pass, not fixed:

1. `Employment` holds ONE position per house; three people hold more
   (Mara: bartender + head bartender; the registry clerk: three seats; the
   Rejection buyer: two). `Organization.seatsOf` reads the roster to fill in
   what the record cannot say.
2. A plain `Organization`'s roster materializes no employment (Katie's,
   Walter's and the Editor's work stays on their rows) —
   [organization-employment-slate](organization-employment-slate.md).
3. The inheritance merge is implemented twice (`Template` and
   `scripts/pack-roots.ts`); a parity test holds them together.
4. Eight brains check the shift themselves (`stokes`, `pots`, `sets`,
   `moulds`, `relines`, `banks`, `supplies`, `doorman`); a seat's
   `while: shift` now says it too.
5. `Behaved` identified a wiring by brain path in `fireBeat`, the intention
   and the beat period; the agents pass moved those to the entry key.

## 8.3 Tropes build 1 (MR !688, 2026-11-28) — [narrative.md](../../subsystems/narrative.md)

- **Disciplines have no Api (tropes build 1, 2026-11-28).** The Api OO sweep retired
  `AdvancementApi` (advancement lives on `AdvancementMixin`), and `DisciplineCatalogue` is stood as
  `CraftingApi`'s `needs`. The tropes build puts the catalogue's door beside it,
  `CraftingApi.disciplines()`, rather than open an Api for one method. ⚠ Disciplines are not
  crafting's — nursing, seamanship and finance are Disciplines too. The owner: when the **tech
  tree** is built, Disciplines may unify with it under a home that is *not* advancement. The pass
  should decide that home.
- **`NarrativeApi` (tropes build 1).** Opened for the trope matcher; named for the ladder, so the
  **quest** layer lands beside it rather than in a new Api.
- **Two "what is happening now" reads (tropes build 1).** `getCurrentCausingCommandId()` (which
  typed command a client matches output to) and the new `getCurrentAct()` (which choice this is,
  and its cause). The first is implemented as a read of the second; the pass should ask whether
  both stay public.
- **Catalogue doors on topical Apis.** `CraftingApi.joints()`, and now `NarrativeApi.tropes()` /
  `beats()`, `AdvancementApi.disciplines()` — the pattern is spreading without a rule for which Api
  owns a catalogue's door.

## 8.4 Cast in winter (MR !739, 2026-11-29) — [thermal.md](../../subsystems/thermal.md), [spatial.md](../../subsystems/spatial.md)

- **A body has no single "bring me current".** Thermal, metabolism,
  respiration, conditions, faculty and memory each reconcile on their own;
  `AttendedMixin.comeIntoView` reaches only the heat and the beat. The pass
  should ask whether a body reconciles through one door.
- **The envelope reads `roomHeatExchange` by shape**, now with four
  implementers (a fire, cold stock, every body, a housed herd's book — the
  last in a pack). It wants a declared predicate or a registered protocol.
- **`DiagnosticApi` carries a world event**: a neglect death (D16) on the
  `content-error` channel. Is "the world reports to whoever maintains this
  row" diagnostics' job or its own surface?
- **Stamps read `WorldClockApi.getNow()` directly in about forty mixins.**
  `FieldMeta.clock` now names them; a later pass could give them one read.
  (A branded `GameInstant` type was weighed and dropped by the owner as
  more trouble than it is worth, 2026-11-29.)
- **`fends` acts through `forceCommand`** of the player verbs (drink, buy,
  eat, get/wear/remove/put): one effect on both paths, but an NPC driving
  the command line is a seam the pass should name.

## 8.5 Moderation go-live (MR !755, 2026-11-30) — [moderation.md](../../subsystems/moderation.md)

1. **Three Apis answer "may this person…"**: `CompactApi` (seats), `AccessApi` (title) and now
   `ModerationApi` (conduct). The pass should decide whether authority reads converge or stay three.
2. **`SocialApi.styleMessageFrom` is built and unwired**, beside a wired `ContactsMixin.ignores()`.
   Two attention-on-a-person paths, one of them dead.
3. **Two paths mint garments onto a body from rows**: `costume:` (`CostumedMixin`, an NPC's own
   clothes, once per instance) and a seat's `kit` (`Position.kit`, worn by `NPC` while the seat is
   held, the house's, taken off when the seat is left). They already share the spec type
   (`CostumeSpec` = `CastSpec`). Ownership and lifetime differ on purpose, but resolving the row,
   refusing a non-`Wearable`, cloning and dressing look done twice, with two once-guards
   (`_costumeWorn` and the per-seat chattel record). The pass should check that kit gets costume's
   hydrate-time refusals, and whether one minting path can serve both.
4. **NPC dressing and player dressing sit side by side**: cast-in-winter's `pegs` (house garments an
   NPC takes down when cold and hangs back) does for an NPC what a player's `WardrobeMixin` set
   (`outfit <name>`) does for a player. The two mechanisms are rightly different, but this is the
   seam if "change into a set" is ever wanted for both. ⚠ `CostumedMixin` and `WardrobeMixin`
   themselves are NOT duplicates: one is an authoring instruction that mints, the other a player's
   saved keyword lists that mint nothing (Costumed's header records the naming).
5. **`CitizenMixin` (was `ModeratedMixin`; the court build merged in the Compact's verbs) straddles
   two tiers**: the admission question belongs wherever speech is produced (`Character`), and the
   account half — with the verbs of membership — on `Avatar`. Slated as
   [moderation-slate § 27](../society/moderation-slate.md); the split moves the admission question
   out and leaves `CitizenMixin` the account and the verbs. A host change the pass should not undo.
6. **`StreamRelay.deliver` and `Events.RelayMessage` are open** — the same hole the retraction pair
   had until D25 gated it to `StreamLogic` and the relay: anyone holding the relay can put a line
   on a channel's tuned screens and overlays as any chatter.

## 8.6 Place rows (2026-12-01) — [light.md](../../subsystems/light.md)

1. **The realm's sky dials are read in three places** — `CelestialLogic` for the curve,
   module functions in `AmbientLit.ts` for the noon lux and now daylight's color
   (`light.sky.colorK`), and `PublicLightingMixin` for dusk. Daylight that changes color through
   the day would move the color read onto `CelestialApi` beside `skyFactorNow`; the pass should
   decide whether all the sky's dials belong there.

## 8.7 Hiring (plan, 2026-11-30; revised 2026-12-01) — [employment.md](../../subsystems/employment.md)

1. **Nothing answers "every open ad" without loading organizations.** (Revised 2026-12-01: the first cut put three
   reverse-reference kinds on the location graph — `employer`, `advertiser`, `hires-from` — none of them *attached to
   a place*; they were removed for authored two-way references followed on use: seat ↔ ad, employer seat ↔ guild
   seat, each pair agreeing or not counted.) What remains: `job ads` finds read-from-anywhere ads by the `ad` kind's
   one card key (`realm`), and the front page lists the kind and loads each ad's poster and employers to learn
   whether it is open. Fine at four ads; an ad that carried its own *open* would let both reads stop at documents.
2. **`EmploymentLogic` is one singleton for the chart, the roster tick, wages, the house's stock sheet and now
   applications** (2,544 lines before this build). Applications are a separable concern with their own record.
3. **Two "told at sign-in" mechanisms** — moderation's `owedNotices` (derived from acts in force, printed every
   entry) and hiring's (told-once marks on the row) — beside the aether's held lines. One *owed to this person*
   read on entry would carry all three.
4. **An organization cannot see its absent player holders** — `holdersOf`, `openingsFor` and `house roster` read
   live bodies, because the `Employment` record lives on the person. Hiring's roster and the front page's counts read
   `hires` instead, which now also takes a row for a direct appointment (no application behind it) so
   every seat a person filled by decision is counted while its holder is away — the record is doing a holder index's
   job under an application's name, and seats filled on the spot or from an authored roster are still live-only. A
   durable holder index is the real fix.
5. **`realm` is the publisher's field and is read as the organization's** (in or out of the fiction), and only when
   authored — its default also says `ooc`. An ad repeats it (so the document can be found by it), checked against its
   poster's by `lint:openings`.
6. **An organization is named three ways**: by path, by `findOrganization` (live ones only, a global name read) and
   by `organizationNamed` among paths in hand. `treasury appropriate`, `house appoint` and `house roster at` each
   pick differently ([one-resolution-rule-slate](./one-resolution-rule-slate.md) § 7).
7. **A private body a player owns has no authority kind** — `entity` needs a path nobody can write for a player. Hiring
   first added a `founder` kind, then (review, 2026-12-02) replaced it with caretaker offices (`guild-master`,
   `show-owner`), because nothing but office seating may ask who the founder is. A general *this character owns it*
   kind is still missing.
8. **Refusal wording**: `JobApplyController`, `ClockController` and the `house` controllers still word refusals in
   code (`this.fail`); hiring's new refusals are reason rows, the old ones are not converted.


## 8.8 Thing rows (2026-12-03) — [templates.md](../../subsystems/templates.md), [crafting.md](../../subsystems/crafting.md)

1. **`fixedInPlace` carries three meanings under one predicate.** Eleven readers of
   `isFixedInPlace()` ask three different questions: *can it be taken* (`GetController`,
   `Carrying`, `Container`'s loose contents, `Bulkable`, mining's `Assaying`, `GotoController`),
   *is it an anchor* (`Rope`, `BelayEngagement`: a fixed thing is something a rope ties to, so a
   noticeboard and a byre became anchors when a bare `Thing` turned fixed), and *does it belong to
   the hull* (`Ship`, `ShipWarren`). `Marked` reads it a fourth way (a fixed surface is written on
   where it stands). The thing-rows build made more things fixed by a class default and so moved
   every reader at once; a split (takeable · anchor · structural) would have let it move only the
   first.
2. **The recipe gather tells stock from goods by `isCrafted`, with three exceptions.**
   `CraftingLogic`'s `isItemCandidate` takes a thing as raw stock when it is not a `Tool` and is
   either not `Crafted` or is edible, a seasoning or meltable; `collectCandidate` puts every `Tool`
   in the tool pool. So a class's composition decides whether it is a recipe input: a `Lump` (not
   `Crafted`) is stock, a `Fuel` took `Graded` rather than `Crafted` so coal and logs stay inputs,
   and a `Part` (`Crafted`, not a `Tool`) is neither stock nor a tool. *What may a recipe consume*
   wants to be the thing's own answer, not a reading of which mixins it happens to wear.

## 8.9 Court (2026-12-03) — [court.md](../../subsystems/court.md), [votes.md](../../subsystems/votes.md)

1. **Three "owed at entry" calls now** — moderation's standing notices, hiring's told-once marks and the court's
   told-once marks (`CourtApi.owedNotices`, the same marks-on-the-row shape as hiring's) all run in `Avatar.enter`,
   and `Login.enter` reads the court's too. § 8.7 item 3's one *owed to this person* read would carry all of them;
   the second and third already share a shape.
2. **`Document` has no count.** `CourtApi.reversalRates` reads every case row (the seat's words from the row itself), and a
   live poll tally reads every ballot row. Fine at launch; a count (or a group-by) on the
   persistence layer would let both stop loading rows.
3. **`CourtLogic` calls `ModerationApi` directly** (`holdFacts`, `enterCourt`; and moderation calls `CourtApi.file`
   and `CourtApi.amendRefusal`) — the shipped `ModerationLogic ↔ StreamLogic` shape, through the Apis. That pair of calls is where
   a `Matter` protocol cuts when a second matter arrives (the fiction's courts); `Case.matter` is a plain field until
   then (court C5a).
4. **A poll's `host` is a playerId**, not an identity path, because `BroadcastFeed` keys its sockets by playerId.
   Every other person key in the build is an identity path or an account; a feed keyed by identity would let the
   poll say who it is for the way the rest of the record does.
## 8.10 Idea rows (2026-12-05) — [templates.md](../../subsystems/templates.md) § A row states only what is its own

1. **Raw catalogues restate class defaults by hand.** `DisciplineCatalogue`'s `DEFAULT_CHANNEL`, `SpellCatalogue`'s
   `targeting`, and the gate's `RAW_READERS` table that knows which reader applies which default. A derived
   class-defaults table the runtime reads (the same derivation arm D does from source) would let a raw reader apply
   every default and retire `RAW_READERS`; declined in the build as a generated artifact and a new Api for four
   catalogues.
2. **`SpeciesApi.getKingdom` has no production caller** — `isAnimate` reads the kingdom through `SpeciesLogic`.
3. **`Clade` is a `Zone` that holds nothing.** Its species list (`addSpecies` / `removeSpecies`) was filled only by
   tests and was deleted; what a Clade is now is a name and a rank a species' `kingdom` points at.
4. **A counter's queue order was deleted unread** (`AttendantMixin.discipline`); its return wants a reader first.

## 8.11 The broadcast (2026-12-06) — [livestream.md](../../subsystems/livestream.md), [streaming.md](../../subsystems/streaming.md)

1. **`StreamLogic` is five concerns at 2,292 lines** — the chat relay (tune, deliver, moderation's relay half), the
   program and its calendar, the overlay's reads (panels, the court's two facts, the goal metrics), and now the show's
   record (the log's filing, the signal watches) and its announcements (the crawl's gather, the alert preset reads and
   `playAlert`, support intake, the first-ever arrival, the tip). Each concern is cohesive on its own and they share
   only the per-streamer maps; the split, when it comes, follows those lines (relay · program · show), not the file's.
2. **Three `StreamLogic`-only filing transports on `DocumentApi`** — `saveStreamToken`, `saveProgram`, and now
   `saveStreamRecord` (`broadcast-log`, `stream-arrival`). Each pins its own path and key shape for its kind, all three
   share one caller gate. One transport parameterized by a kind→rail table (the shape `saveStreamRecord` already has
   for its two) would take the other two; broadcast C2 left them standing.
3. **Rodney's wire types are a hand mirror** (`packages/rodney/src/show/wire.ts`, 265 lines) of
   `@saxonberg/types`' stream envelopes. Every wave of the broadcast build edited both; nothing checks they agree but
   Rodney's own tests. Rodney importing `@saxonberg/types` (or a generated mirror) closes it.
4. **Finding a person's Rodney is written out at ~15 sites** (broadcast W7, 14 files) — `MixinApi.isAetherHost(body)`,
   then `getHostedApps()`, then the kernel predicate (`isBroadcastHost` / `isBroadcastRecorder`): `StreamLogic`'s
   `rodneyOf`, the controllers' `host()`/`recorder()`, `requiresRodney`, the feed, the overlay inbound, Court, Vote,
   `look`, the sign, `CommandGiver`, Avatar, and `Stuff.ts`'s on-air read (a livestream predicate named in the base
   class). W7 declined a finder (*it would be `getHostedApps().find`*); a host-side `hostedApp(predicate)` on
   `AetherHostMixin` is the candidate unification. `BroadcastMixin` now keeps twelve persisted fields on its one host,
   `RodneyApp`. The calendar's entries made the same move, onto `CalendarApp`, with the wearables build.

## 8.12 Row folders (2026-12-06) — [templates.md](../../subsystems/templates.md) § A folder is a family

1. **Nineteen catalogues have no row**, and controller rows state nothing but their class — both are folders of
   files with no identity of their own; a normalization pass decides whether a controller needs a row at all.
2. **A reason's code is a string everywhere**; a value class (the `Reason` word) would let the compiler see a code
   that names no reason.
3. **Two caller-path policies assumed a singleton sits one level under `/platform/idea`** (the system-run policy
   and the frame allowlist); W5 taught both the role folders. A singleton's identity should not be read off its
   folder depth.

## 8.13 The floor (2026-12-11) — [floor.md](../../subsystems/floor.md), [votes.md](../../subsystems/votes.md)

1. **`FloorApi` beside `CompactApi`.** The legislature got its own facade (floor D1) rather than growing the Compact's
   (offices and the Compact character); `CompactApi.seatElected` is the one seam between them. Two institutions of one
   polity, two facades — the normalization pass decides whether the Compact's branches are one Api or several.
2. **`forum_votes` beside `votes`.** An entry's up/down stays its own collection — a toggle on a post, not a question
   put to an electorate (floor C2's named survivor). A second vote-shaped store; whether a post's tally is a `Vote` is
   the pass's question.
3. **`InfluenceApi.rollOf` scans accounts.** A house's roll reads every `users` row and asks each Compact character's
   standing as the world (floor D13); W8 reads it once per walk and keeps it until the next (D102). Each stock should
   answer its own roll from its own aggregate — capital's once build-4 lands — so the dispatcher stops scanning.
4. **The kernel names the pack's `law` kind** — one constant in `FloorLogic` (floor D8). The legislature enacts law
   documents the law pack declares; a kernel that names a pack's kind is a dependency pointing the wrong way.
5. **`enactLaw` is a transport for a kind that is not `filed`.** `DocumentApi.enactLaw` writes through the funnel
   `by: 'enactment'` with its own pin (a bill whose `enacted` event is filed), beside the eleven `filed:` transports;
   the `law` kind declares no transport. One transport table (§ 8.11 item 2) would carry it.
6. **A marker field is the reset's discriminator.** `wipedWithAccounts` on a document, a vote and a ballot is what
   `wipe-except` keeps or takes (floor D32) — the first use of the third reset verb. A kind-level reset rule (*a bill
   dies nightly*) would be the general answer; the marker is per row.

## 8.14 The alpha CMS (2026-12-22) — [cms.md](../../subsystems/cms.md), [wiki.md](../../subsystems/wiki.md), [help.md](../../subsystems/help.md)

1. **Two MML renderers** — the client's React `MmlRenderer` and the server's `Mml.toHtml` (the public wiki page), each
   with its own tag table (`toHtml`'s is tested against `KNOWN_TAGS` so a new tag fails loudly). A shared
   tag-to-element table in `@saxonberg/types` would make them one.
2. **Four searches, four corpora** — `CmsApi.search` (names and paths, three trees), `HelpApi.search`, `recall
   --scope`, the wiki's search port. Full text was left to a later build (cms-slate); unifying them is that build's
   question.
3. **Read statics with no stated gate** on `HelpApi`, `WikiApi` and `CmsApi` — the build states its gate on every
   static it added (and moved `WikiApi.composersOf` and `TemplateApi.row/rowsUnder` off `Public` at /finalize) and
   left the older ones; a census belongs to this pass.
4. **`opensKinds` on kernel card rows** — which card opens a document kind is said by the card, and cards are kernel
   code, so a pack's kind cannot name its card. Cards as rows a pack ships would lift it.
5. **Help's ID families** keep growing (command · api · mixin · type · collection · concept · law); whether a law is a
   *help* thing or a *wiki* thing is help.md § *The line*'s question.
6. **`authorable-fields.json` is dead weight** — its projector still selects by the retired `@authorable` TSDoc tag,
   so it carries no fields, yet the reference package ships it and `StudioLogic` joins it (studio.md § Field-schema).
   Re-point it at `fieldMeta` or delete it.

## 8.15 Forums and chat (2026-12-22) — [forums.md](../../subsystems/forums.md), [wiki.md](../../subsystems/wiki.md), [chat.md](../../subsystems/chat.md)

1. **`WikiRenderer` / `WikiApi` serve five surfaces and are named for one.** The wiki, forum posts, chat and DMs, press
   releases and bill provision lines all render through `stamp` / `renderStamped` / `render` (forums N4, C5). Kept the
   name this build because build-2 edits around the renderer in parallel; the rename (a *render pipeline* named for
   what it is) is the pass's.
2. **`saveMap` folds into the kept transport.** The forums plan logged a per-kind home transport (N7); the paths build's
   kept transport (`fileKept`, `KEPT_KEEPERS`) turned out to BE it, so `notice` and `draft` are kept kinds. The
   per-player `map` document still has its own `DocumentApi.saveMap` door — the older single-kind sibling of the same
   job.
3. **`line-retracted` now means *this line's body changed*.** A chat edit (`RecordApi.amend`) and a pin mark ride the
   envelope a retraction defined, because it already reaches exactly the owners whose copy changed. Its name is
   narrower than its job — a neutral name (`line-amended`, or one envelope for both) is the pass's.
4. **`SubjectSubscriberMixin` holds what is not a subject.** It carries follows, mutes, read marks (`chat:<path>` and
   `thread:<id>`), the inbox face and drafts (owner, P2-a); a DM's read mark would land here too though a DM is not a
   subject (built: DM unread is session-only for now). `lint:mixin-clusters` was raised 42→43 for its read marks, with
   the caller audit at the constant.
5. **`ForumsLogic` throws bare `Error`s** for *argument board* (and the remaining non-lock refusals) where a `Refusal`
   worded by a reason row is the convention. W4 converted *locked*; the rest is the pass's.

## 8.16 Wearables (2026-12-27) — [retail.md](../../subsystems/retail.md), [footing.md](../../subsystems/footing.md)

1. **A pack cannot bring a kind of service.** `SERVICE_KINDS` is a kernel list and `Tariff` switches on it, one plan method
   a kind; the wearables build added two arms (`commission`, `shoeing`). A second shoemaker or farrier is rows; a new KIND
   (engraving, a portrait sitting) is a kernel change. The shape wanted is the house-rule subject's
   (`lib/governance/NormSubject`): the thing that can do it declares it.

## 8.17 The inbox (2026-12-30) — [social-graph.md](../../subsystems/social-graph.md), [record-layer.md](../../subsystems/record-layer.md)

- **`SocialLogic` holds three things**: the who-rules, the store of notices and the sign-in screen. It splits when the reorg
  names a home for notification.
- **`SocialApi.notice` and `SocialApi.notification`** file to the inbox and to the phone's list. Two gates, so two statics;
  one store beneath.
- **Hiring asks for its authorities twice**: whom to ask about an application, and who runs a house when a wage can't be paid.
  They look alike and may be one read.
- **`Subject.surfaces['open-chat']`** is gathering a channel's settings (`anonymity`, `posting`, `follow`).
- **`MudlogApi`** has twelve overloads for six levels.
