# The lint family

The build-time gates. Each is a script under
`packages/server/scripts/check-*.ts`; together they are the enforcement
layer that keeps the conventions in `CLAUDE.md` and
[antipatterns.md](./antipatterns.md) from being merely written down.

## ⭐⭐ The roster is DERIVED, and runs as one gate

```bash
pnpm -C packages/server lint:family          # every gate, all failures
pnpm -C packages/server lint:family --list   # the roster
pnpm -C packages/server lint:family --bail   # stop at the first failure
```

`lint:family` reads `package.json` and runs **every `lint:*` script
except itself**. There is no list to maintain: adding a gate makes it
run in CI, in the pre-merge sweep and locally, automatically.

⚠ **Why it is derived.** On 2026-09-03 the enumerated lists had drifted
badly: **25 gates existed, CI ran 19, `CLAUDE.md` documented 13, and the
`/finalize` skill named 3.** Four gates that `CLAUDE.md` explicitly
called *"CI-gating"* — `lint:gates`, `lint:boundary`, `lint:census`,
`lint:locations` — were in no pipeline at all, plus `blessed-bands` and
`perishable` which nothing ran anywhere. All six passed when finally
run, so nothing was broken; it was **unenforced**, which is the same
class as *gates ship broken and silently pass*. Enumeration is what
rotted, so enumeration is what got removed.

## ⭐ The pattern these gates share: census, then ratchet

The strongest gates here started as a **burn-down meter** and became a
**ratchet**. `lint:object-verbs` describes itself as exactly that: it
counted every Api static whose first parameter is a world object
(338 of them), the sweep drove it to 0, and the gate now holds it there.

That is the reusable shape for any antipattern worth removing:

1. Write a census that counts it.
2. Gate **today's count as the ceiling** — it may fall, never rise.
3. A refactor build's acceptance is *count N → 0*, and the gate flips
   from ratchet to zero.

Step 2 is the affordable part: a new antipattern can be stopped from
growing the day it is noticed, without being fixed first.

### ⚠⚠ Four ways a census lies, every one of them paid for in 2026-09

**1. A classifier that reads the NAME instead of the thing.** The
`lib/` statics sweep filed 40 rows as *"inline and delete"* from their
caller counts; reading the bodies, **5 actually were**. It filed 15
`isX`-named functions as vocabulary guards; they were pure arithmetic
that had landed there by their prefix. It warned that `TravelNodes.of`
had *"~129 call sites, check before touching"*; it had **zero** — the
grep had counted the `TravelNode` TYPE. And `check-formulae` shipped
counting mixin FACTORIES as single formulas, because a factory's body is
an entire class.

> ⭐ **A census's classifier must read the thing it classifies.** A
> signature scan is a way to find candidates, never a disposition — and
> a count derived from one is not evidence, so say so when you publish
> it.

**2. A ratchet whose own test pins the number.**
`check-lib-statics.test.ts` asserted `expect(LIB_STATICS_CEILING)
.toBe(392)` under the title *"holds a ceiling that may fall and may
never rise"* — so the one thing a ratchet exists to permit was a failing
test. The gate could not see the disagreement, because `--lint` reads
the constant while the test kept a copy; four lowerings passed it and
only the full suite found the pin.

> ⭐ **A ratchet's test asserts the INVARIANT, not the number** — at or
> below the high-water mark, and above zero. Then a sweep lowers the
> constant and touches nothing else.

**3. A gate that has never been seen to fail.** `lint:binder-models`
reported zero the moment it was written, which is indistinguishable from
a gate that cannot report anything. It was proved by reverting a real
fix and watching it fire, and then pinned with fixtures that assert the
POSITIVE — a violation is found — not merely that a clean tree is clean.
⚠ This repo has shipped broken gates that silently passed before.

**4. ⛔⛔ A ceiling raised on a DOCTRINE QUOTATION instead of a caller
audit.** `lint:lib-statics` went 342 → 347 for five new statics,
justified out of the gate's own header — *"type-level statics stay on
the value class, and the projection admits them as a `value-static`
kind… they are visible now."* Every clause was quotable and the
conclusion was false: `value-static` is the projection's **catch-all**
(`!isStaticApi && !isStuffMethod && mud/ && !sealedSubdir`), so it
collects precisely the members nobody classified, and offering it as
proof of visibility is circular. One question settled it — **who calls
this?** — and the answer was `lib/` and `platform/idea/api/` for all
five. Three classes took a class-level `@internal` and the count landed
at **339, three below where the build found it.**

> ⭐⭐ **A ratchet rise wants a CALLER AUDIT, not a doctrine quotation.**
> Name every caller and ask whether any of them is the surface the gate
> protects — and then put it where it belongs (a catalogue singleton for a
> lookup, a logic singleton for a computation, the value class for
> construction and guards). ⛔⛔ **`@internal` is not an escape** (the owner, 2026-11-10: *"I'm a little miffed you did this so aggressively when it's explicitly called out as something not to do and we even have linters that look for it"*; audit 2026-12-11). ⚠ And when a gate's own prose supplies the
> justification, **fix the prose**: five rises landed on one branch
> before anybody asked the question, and the header was why.

> ⚠ A legitimacy argument is not a growth argument. *This member is the
> right shape for this class* says it may exist; it says nothing about
> whether the population may grow while a sweep is mid-flight, which is
> the only thing a ratchet is asserting.

**5. ⛔⛔ A gate's fix text is part of the gate** (gate-dodge audit,
2026-12-23: 19 of the 25 worst candidates on master met a gate's letter and
defeated its reason). Three messages pointed agents at the wrong fix:
`lint:whole-table` said *"if the owner has no such read, ADD ONE"*, so the
read was added to whoever held the table (`PlayerApi.followersOf` walked
every live avatar); `lint:world-scan` sanctioned `findByMixin` from a named
method, so code re-entered its own Api to get a frame to narrow; and
`lint:lib-statics` told agents to tag a class `@internal` to leave the
count, which this file forbids. All three now say the same thing: **the
owner is the object whose state changes when the answer changes, and its
read must name the event that keeps it current** (review questions
P34–P36); lib-statics names catalogue and logic singletons and refuses
`@internal`. A gate that recommends a dodge teaches it.

---

## Architecture & call security

- **`lint:gates`** — every concrete `FromModule`/`FromController`
  string, every `FromTemplate('<template>')`, every
  `FromTemplateMethod('<template>', '<method>')` **pair**, and every
  `*_MODULE_ID` constant resolves to a real module + export.

  ⚠⚠ **The plain `FromTemplate` arm was added 2026-10-01 because it had
  never been checked at all.** The coin's `setQuantity` gate, the craft
  vessel's and `Serviceable`'s each carried
  `FromTemplate('/platform/idea/persistence/*Hydrator')` — and nothing
  resolved it, so on the method that guards MONEY one of the two arms was
  decorative for as long as it existed, and a typo in it would have read
  as a working gate. A GLOB still returns early (it names a family on
  purpose, as `FromTemplateMethod`'s carve-out does); an exact path is
  resolved.
  A script rather than an ESLint rule because ESLint 8's legacy config
  can't load a local rule without `--rulesdir`.
  ⭐ **The method half is the one that earns its keep.** A mistyped
  module id makes a gate that admits nobody, which fails loudly the
  first time somebody tries it; a mistyped METHOD name does the same
  thing while looking correct in the policy list, and the reads
  `FromTemplateMethod` guards are the ones whose silent denial reads as
  *"the world has no banks"*. The template half knows the one
  deliberate naming exception — a logic singleton registers at
  `/platform/idea/api/<feature>` while its class is `<Feature>Logic.ts`.
  ⚠⚠ It also refuses a **`#Name` suffix naming a DEFAULT export** — a
  default-exported class's module id is the bare path, so the suffixed
  form denies everybody forever while reading correctly. That one had
  shipped: six posture verbs had never worked over the wire, and 225
  unit tests passed either way because they call the mixin methods
  directly where `SelfOnly` admits them.
- **`lint:imports`** — the driver/mudlib import boundary: nothing under
  `src/mud/` imports outside the tree (Node built-ins included) except
  the Api tier, which imports and wraps. `import type` is exempt
  everywhere; the built-in and npm allowlists are enumerated so a
  widening is a deliberate edit. ⭐ The tiers, allowlists and the
  built-in / package classification live in
  `src/services/loader/import-rule.js` — the **one rule** the runtime
  import guard (the loader hook's `resolve`) reads too, so a file written
  on the box after any lint ran is held to it (cms D24); one table test
  feeds both readers. There is **no exception registry** (retired with
  the guard): the guard has no switch, so an exception would pass the
  lint and stop the next boot.
- **`lint:host-escapes`** — the host reaches that are not imports:
  `process`, `globalThis`, `Function(…)` / `new Function`, `eval` (direct
  and indirect) and a `.constructor(…)` call (the vm escape — widened from
  `.constructor.constructor` at the cms /finalize, census still 0), in game code
  outside the Api tier (kernel `src/mud` less the Api tier, every pack's
  `source/`, tests excluded), read from the AST. A legitimate use moves to
  the Api tier or carries `// host-escape: <reason>` on its line or the
  line above. Census 4 at its arrival (cms W1b, owner ruling 17) — the
  deploy-time seat seeds in `AccessRegistry` and `OfficeRegistry` — all
  four marked, so the ceiling is 0.
- **`lint:mixin-order`** — one canonical order for composing mixins
  (cms W8): a topological order under the generic bounds and the declared
  semantic pairs (`// mixin-order: outside <BMixin> -- <reason>` on the
  outer factory), a stable tiebreak for the rest (kernel beneath pack,
  then by name). An undeclared pair (two mixins defining one member in a
  stack or its resolved chain) and a cycle are errors; a departing stack is
  the census, unless it carries `// mixin-order: diverges -- <reason>`.
  Census **226 → 0**, ceiling 0; 113 declared pairs, 62 divergences
  (25 base-held, 34 look-line order, `CreatureBase`, `MoldBase`,
  `PlaceBase`). `--list`, `--fix [<prefix>]`, and `--record` / `--diff` —
  the **resolution diff** that proves a reorder changed only declared
  pairs. Its test asserts the invariant on fixtures (a departure, an
  undeclared pair, a cycle are each found), not the number. See
  [mixins.md § One canonical order](./subsystems/mixins.md).
- **`lint:module-scope`** — module scope declares; lifecycles
  initialize. No import-time executable statements in `src/mud/**`, with
  two sanctioned exceptions (branch registration, an Api's trailing
  `decorateApiClass`).
- **`lint:pm`** — the persistence lockdown: `PersistenceManager.get()`
  only through the `PersistApi` facade or a sanctioned framework
  boundary.
- **`lint:boundary`** — the sandbox boundary's exemption lists, checked
  by the build: every exempt template path resolves to a real seed row,
  and the symmetric vs inbound-only method sets stay disjoint. It
  deliberately does not judge whether an exemption is *justified* —
  that is a review call.
- **`lint:thin-forwarder`** — no Api method that only forwards to a
  parameter's own method, directly or through an `Impl` in the same file.
- **`lint:object-verbs`** — the OO-conventions census: a verb whose
  subject is a typed world object lives **on the object**, not as
  `XApi.verb(host, …)`. Each static the mandates keep on an Api has a line
  with its mandate and reason in `object-verbs-allowlist.txt` (sweep-2 W11;
  whole Apis were exempt until then); `NON_SUBJECT_TYPES` lives in the script.
- **`lint:aromas`** — a word a row names must resolve to an `aroma` document a pack can reach. Aroma
  words are open, so a misspelling has no list to fail against, and the failure it would
  otherwise have is a smell silently dropped. It also refuses a smell on a material whose
  class cannot hold one, a taste with no amount, and a recipe medium nothing in reach
  carries. No exemption list.
- ⭐⭐ **`lint:material-classes`** — *a material has exactly the properties it has, and nothing
  depends on what class it is* (material decomposition, 2026-11; renamed from `lint:material-kinds` in
  the idea-rows build, because *kind* means an abstract row). Four arms: (a) production code
  never imports a material CLASS except to `extends` it, nor sorts materials by a
  `/idea/material/<folder>/` prefix — a consumer asks `MixinApi.has<Capability>`; (b) a material
  row authors no key its class does not declare (the applier drops it silently — `chemistry:` sat
  dead on 43 rows); (c) no row authors a capability at "not applicable" (a child clearing its
  parent's value excepted); (d) **census, then ratchet** on the data gaps — capability fields a
  material class composes that a row has not authored yet, printed per pack (`--gaps`), may fall and never
  rise. ⭐ Four fields are passed over (`ABSENCE_IS_THE_ANSWER`): `sensations` and `pinch`, because a turnip has no fizz and
  nobody seasons with it, and `ruinedByFreezing` and `chillsTo`, true of blood and of cast iron alone. Leaving them out is the answer. The list is closed; a figure nobody has looked up is a gap.
- ⭐⭐ **`lint:closed-vocabularies`** — **the census of kernel words
  content is not allowed to add to.** A closed list in kernel source that
  stands between a pack author and their row breaks *a pack must never
  need a kernel list edit*, and until this gate nothing counted them. Its `MIGRATING`
  table names the slate each remaining list goes to; a stale entry fails.
  ⭐ **The question is not "is this list closed?" — plenty are correctly
  closed. It is: is its closure a fact about the WORLD, or a convenience
  for the implementation?** A fact about the world stays and is declared
  in `CLOSED_BY_DESIGN` with the reason written as a **claim**
  (`BASIC_TASTES` is five words because taste physiology has five
  receptor classes; a designed ladder's rungs are read positionally by
  the arithmetic). A convenience wants **ROWS**, and the shape is shipped
  and proven — `instrumentation.md`'s reading channels, warmed by
  template-path infix with *"no kernel list, no stanza in a platform
  view, no boot-sequencer line"*; `Placement` made exactly this journey
  from enum to row. Census-then-ratchet, **ceiling 5** (+ 6 declared).

  ⚠⚠ **Two receipts it was built on, both from one branch.**
  `MATURATION_MECHANISMS` grew 4 → 5 so a TRADE BUILD could ship floor
  malting — a kernel list edited by a content build, uncounted, reading
  as ordinary work. And `AROMAS` arrived with 11 words whose own site
  note *conceded* that a pack wanting `tar` would need a kernel MR, then
  shipped: ⭐ **the author knew the rule, wrote the objection down, and
  proceeded, because a note is not a force.** That is the gate's whole
  reason — an agent adapts what it finds unless something opposes it, and
  a comment opposes nothing.

  ⚠ Three things the classifier had to learn, each from a failure, and
  each worth copying into the next census: it **missed `AROMAS` itself**
  at first (`isAroma` walks the list with `for…of`, not `.includes` — a
  gate blind to its motivating case); the **declaration line** counted
  whenever a refusal token sat within five lines, so char-gen's
  `FIELD_ORDER` counted in a fixture and escaped in the real tree *purely
  by line spacing*; and `(VOCAB as readonly string[]).includes(x)` — this
  codebase's own idiom — defeated the pattern and silently dropped two
  vocabularies content certainly names. ⭐ A **stale exemption** (an
  allowlist entry matching nothing the scanner finds) is an ERROR, not a
  note: it reads as a considered judgment about live code and is not
  one, which is the enumeration rot `lint:family` went derived to escape.

- **`lint:lib-statics`** — ⭐ the other half of the same invariant.
  ⭐⭐ **The question is: WHO CALLS IT?** The two places a person searches
  are **public methods on Stuff/mixin classes** (most arriving via a
  mixin) and **statics in the Api layer** — both queryable. A static on
  an arbitrary `lib/` class is in neither, and that is the whole injury.
  So: *an author calls it* ⇒ it belongs on an **Api** (or is already
  reachable through one, in which case the static is plumbing); *only
  `lib/` and `platform/idea/api/` call it* ⇒ it is not author surface, and
  it still does not stay: ⛔⛔ **a lookup moves to its family's catalogue
  singleton (reached through the Api), a computation about the world to a
  logic singleton** — never a class-level `@internal` to drop it from the
  count. *(This bullet used to call `@internal` "the honest disposition…
  excluded from the ceiling"; the September sweep and later builds tagged
  235 statics that way. The owner ruled it out 2026-11-10; the audit of
  2026-12-11 found the gate still recommending it.)* ⭐ Since sweep-2 W11
  the tag no longer leaves the count at all: 144 tagged statics count toward
  the ceiling, and a tag must say why (§ *The sweep-2 gates*).

  ⛔⛔ **This bullet used to read "the projection admits it as a
  `value-static`, its own consumer kind. Those were never the
  antipattern; being invisible was." DO NOT reason that way — it is the
  escape hatch, and it is false.** `value-static` is a **catch-all**:
  `!isStaticApi && !isStuffMethod && mud/ && !sealedSubdir`. Anything
  left over lands in it, so the label means *this member was not
  classified*, and citing the bucket that collects the invisible members
  as proof of visibility is circular. ⚠ The secondary question — does
  the static answer something about the **TYPE** or about the **WORLD**?
  — still decides where a legitimate one goes (type-level on the value
  class, world-level on a logic singleton), but **being type-level makes
  a static legitimate to exist; it does not make it discoverable, and it
  is no argument for growing the population.**

  ⭐ Worked example, 2026-10-06: the whiskey-styles build added five
  statics and raised the ceiling 342 → 347, quoting the sentence above.
  A caller audit then showed **not one of the five was author surface** —
  every caller was `lib/` or `platform/idea/api/`, and what an author
  actually reaches is `BulkableApi.blendPayloads` plus `smell`/`taste` on
  a mixin. Three classes went `@internal` and the count landed at
  **339 — three BELOW where the build found it**, because
  `DissolvedToxins` had never been marked. A rise became a tightening on
  one question.
  World-level logic (what `Freshness.growthRate` and `CombatNarration.narrate` were)
  belongs on a `platform/idea/api/<X>Logic.ts` logic singleton with the
  subsystem's Api forwarding — the split `CLAUDE.md` already calls
  mandatory. Census-then-ratchet, `LIB_STATICS_CEILING` in the script (464 on 2026-12-29: 320, and the 144 tagged ones W11 began to count; opened at 563; 339 → 334 in load-on-use round two, when the profile and schedule lookups moved onto their catalogues; the 2026-09 sweep drove it down, and see the worked example above) across the kernel's
  `lib/` and `platform/` plus every pack's `source/`: the population may not
  grow while the sweep moves the world-level half out. ⚠ Statics inside a
  mixin factory's returned class expression are out of scope by
  definition — they are reached through the composed host, which is a
  different question. See
  [value-object-statics-slate](./slates/tech-debt/value-object-statics-slate.md).

  ⚠⚠ **The framework allowlist had drifted, and that is this gate's own
  documented failure class** (*a ratchet with a hole in it*; *gates ship
  broken and silently pass*). Statics the framework reaches **by name**
  can never move and are not author surface, so they are exempt — and
  the set is defined by grepping the framework for
  `hasOwnProperty.call(c, '…')`. On 2026-10-05 that grep yielded ten
  names while the list carried seven: `hydrateFromSource` and
  `hydrateSlice` (both added by the hydration build) were **missing**,
  and `restoreSlice` is **stale** — the framework never reads that name.
  Re-derived, with the derivation written at the site so the next drift
  is visible. ⭐ The lesson generalizes past this gate: **an allowlist
  defined by a grep should carry the grep**, or it decays the moment the
  thing it mirrors grows.

**So the ~50 world-level statics in Api-less subsystems stay where they
are**, and the ratchet stops at ≈50 + the type-level population instead
of at 0. That is a floor with a name and a reason, not a shortfall:
`lint:lib-statics` records it, and the number falls to 0 when the
normalization pass gives those systems faces (from the lib-statics
dossier, 2026-09).

- ⭐⭐ **`lint:on-create`** — **the census of what happens when a thing
  is born.** Two counts against two ceilings: every `onCreate` METHOD
  declaration in the kernel and every pack `source/`, and the subset whose
  body looks like **state loading**. Each may fall, never rise.

  `Stuff.onCreate` is the one async seam at birth, so it collected four
  different kinds of work under one name — structural completion, roster
  warming, state loading, and seeding an authored history. The first two
  are legitimate and are not going away, which is why ⭐ **the
  implementation ceiling stays ABOVE zero on purpose**: a burn-down to
  zero would be a gate refusing a class for being a registry. The LOADING
  count is the one worth reading, because a fall there is state that moved
  onto a declared `hydrationSource`. See
  [lifecycle.md](./subsystems/lifecycle.md).

  ⚠ Two instrument notes, both earned the hard way. It counts
  **declarations** — the hydration slate's first census script scanned
  from any MENTION of the name to the next closing brace, so every Api
  facade that merely described the hook counted. And it **strips comments
  before the predicate reads a body**: moving the species warm off
  `Bonded.onCreate` left a comment saying the dials live on a *lazily
  loaded* row, which kept the hook in the loading set by itself and would
  have silently stopped the ratchet falling for the rest of the build.
  Stripping took the count 37 → 34 with no code moving.

### ⭐⭐ The controllers-are-io gates — the whole command chain, counted (2026-11)

The controllers-are-io build (W0) put a count on every link from a typed
word to a changed world before any wave touched one, so each wave's
acceptance is *this number fell*. Eleven gates, one shared enumerator, and
one learned rule. Every ceiling is the **gate's own** W0 census — the
plan's heuristic numbers were a different classifier's and are not cited
(§ *Four ways a census lies*, 1). Every count-only-falls gate fails in
**both** directions (above: the findings; below: *lower the ceiling*),
through the one `pack-roots.ratchet()` verdict; every test asserts the
invariant (at or below, above zero), never the number (lie 2); every
classifier has a positive fixture beside its test (lie 3).

**`pack-roots.controllerFiles()`** — the one enumerator: the kernel's
`platform/idea/cmd/**`, `lib/**/*Controller.ts` bases and
`world/**/idea/cmd/**`; every pack's `source/**/idea/cmd/**` at any depth
(⚠ which is what reaches the ten domain-local controllers at
`<pack>/source/<locality>/idea/cmd/` — `lint:instrument-args` read only
`source/idea/cmd/`) and `source/lib/**/*Controller.ts` bases. 390 modules.
⚠ A noun's shared `*ControllerBase.ts` qualifies too (W7): the four
shipped bases (`BankingControllerBase`, `RecordControllerBase`,
`LocomotionControllerBase`, `SingleSenseControllerBase`) were invisible
to the census until then, so the W7 re-pin below is a measurement
correction (+5 functions, +2 mutations, +9 decisions incl. +1 duration,
+3 self-resolution) and not growth — and a switch controller split into a
base plus one controller per subcommand keeps every count equal.
`lint:controller-resolution`, `lint:completion-this` and the three
controller census gates read it; `commandViewFiles()`/`commandViews()`
are its view-side twins (moved out of `check-verb-collisions`).

| gate | what it counts | W0 ceiling | falls in | at merge |
|---|---|---|---|---|
| ⭐ `lint:command-views` | every view validates against `command.schema.json` (compiled as `CommandLogic` compiles it — ajv, `allErrors`, `strict: false` — plus the `opens_card` ∈ `CARD_IDS` rule); and `category:` = its `cmd/<category>/` dir; and ⛔ **depth** — no subcommand stanza declares `subcommands:` (a command is `verb subcommand target`, never deeper; owner rule 2026-11-10, controller-liquidity W16) | schema **0, hard**; category 361 + 10 in no category dir, **warning** (`CATEGORY_REQUIRED` flips at W6) | — / W6 / W16 | schema 0; category **0, hard** (`CATEGORY_REQUIRED`); nested **0, hard** (a structural zero — no ceiling) |
| `lint:contribution-keys` | every string key in a class's `static commandContributions` (a same-file `const` list, bare or spread, is read where it is declared) names a view some pack ships — `commandViews()`; a list held in an imported const is counted as unreadable | added at `/finalize` (2026-11-07): **0** of 645 keys over 364 views (the audit had deleted the retired `scrub.yaml` keys) | — | **0** |
| `lint:duck-typing` | AST: `typeof x.m === "function"`, `x.m?.()`, `"m" in x` over all mud code (the thenable `then`/`catch` and V8 `getFileName` excluded); ⛔ sub-count: a method probe on a name no class member or object-literal member defines | **544**; undefined **0** | W3 | **483**; undefined **0** (W14) |
| `lint:controller-mutations` | AST: a mutator-shaped call (`set*`, `add*`, `record*`, … or the slate's bare `soil`/`recordHeat`) on a receiver that is not `this`, an `*Api`, or the envelope | **359** (W7 re-measure with bases: 361; unchanged by the split) | W5 | **138** (W14) |
| `lint:controller-decisions` | AST: `Math.*`, arithmetic (`* / % ** -`), numeric thresholds (not an emptiness test — `xs.length > 0`; size-and-carrying W7), UPPER_SNAKE numeric consts; ⭐ sub-count: duration/effort consts (`*_MS`, `*_W`, …) and `durationMs:`/`effortW:` literals (D5) | **1286**; durations **113** (W7 re-measure with bases: 1295; 114; after the split 1294 — appoint's and dismiss's duplicated house derivation became one base method) | W5 | **633**; durations **38** (W14); **508** (size-and-carrying W7 — the emptiness-test rule fix, −106) |
| `lint:controller-functions` | AST: top-level `function` / arrow `const` in a controller module | **273** (W7 re-measure with bases: 278; after the split **259** — the switch controllers' module functions became methods) | W5 | **63** (W14) |
| `lint:controller-resolution` | the instrument hunt (absorbed `lint:instrument-args`) + self-resolution: `MqlApi.*`, `StuffApi.find*`/`singleton`, `.getContents()` in a controller | hunts **4**; self **117** (W7 re-measure with bases: 120; after **118** — the job board is a view arg, and consign's and reclaim's duplicated `activeHouse` is one base method) | W2 | hunts **1**; self **80** (W14) |
| `lint:mixin-clusters` | a mixin factory's class whose co-use graph (`this.X` reads; a field and its accessors folded to one node by stem) has ≥ 2 components of ≥ 2 nodes | **44** (sees all five D6 splits) | W3 | **41** (W14; a stated +1 at W7c for `CombatantMixin`); every class, a line each, since sweep-2 W11 |
| `lint:mixin-files` | `export function FooMixin` not in `Foo.ts` (kernel `lib/**`, `world/**`, pack `source/lib/**`) | **12** (the plan's twelve moves) | W3 | **0** |
| `lint:one-word` | (a) a view with > 1 `verbs:` entry; (b) a controller named by views of different verbs; (c) a `defaultAliases:` name declared twice / equal to a verb / a builtin | (a) **65** views, 77 extra words (W7: 62 — `hire`, `handoff`, `unconsign` went with the flat views); (b) **4** (Equip, Unequip, Descend, Profile); (c) **0** | W6 | (a) **0**; (b) **0**; (c) **0** |
| `lint:subcommand-words` | a subcommand word that is also a flat verb with a DIFFERENT controller (informational — D9 scopes it by noun); ⛔ a subcommand word equal to a script builtin | pairs **47** (W7: 46 — `fight defend` → `DefendController`); builtin **6** (`reserve`/`treasury`/`equip`/`alias`/`settings`/`var set`) | W7 | pairs **42**; builtin **6** |
| `lint:institution-verbs` | a FLAT view whose operand is a book — a book-named arg requiring a book mixin, or (the implicit operand) a controller writing a book (`.appoint`/`.dismiss`/`.quitJob`/`payDraw`/`recordListing`/`removeHolding`/`recordHolding`/`ContractApi.fulfill`/`ParcelApi.transfer`·`subdivide`); `stake`, `stall`, `lease`, `provision` named as acts with a reason | **11** — exactly D9's set (W7: **2** — `house`/`job`/`shelf`/`rack` took nine; W8: **0** — `title transfer`/`title subdivide`) | W7 / W8 | **0** |

⚠ **What the classifiers taught, the day they were written:**

- *"The view's operand is the book"* cannot be read off half the
  institution verbs — `appoint`, `quit`, `draw`, `fulfill`, `transfer`
  take the book IMPLICITLY (the house you run, the job you hold). The
  gate reads the operand where it is declared and the controller's book
  write where it is not; a `book`-named arg that only requires
  `VisibleMixin` (`rent`'s, `charter`'s hire book) is an act, which a
  name-only rule would have counted.
- The plan's fifth undefined probe, `beforeRestore`, is DEFINED —
  `MineWarren` passes it as an options callback. The AST found two the
  heuristic did not: `HasInteractive` declares `onConnectionDetached`/
  `onLinkRestored` optional and nothing implements them.
- `lint:mixin-clusters` without the accessor fold read **77**: every
  get/set pair was an island, so any mixin with two fields was "split".
  A co-use split is still a CANDIDATE — D6 keeps `HaulOut` on every
  water place because every host is honestly both.

**`lint:verb-collisions` learned disjoint shapes (D17).** Two views of one
word whose shapes no line can bind both pass without a `KNOWN_COLLISIONS`
row: their positional RANGES (`[required, total]`, unbounded on a
greedy/multiple arg) do not overlap, or at some index both declare
`prepositionRequired: true` with non-intersecting `prepositions:`. ⚠ The
plan wrote *"required counts differ"*; read literally it passed `pour`'s
two views (one required + an optional `into`, against two required) —
which `pour gin into glass` binds both of — so the gate compares ranges.

## Content, templates & vocabulary

- **`lint:instanceable`** — **nothing instances `/lib/`.** Nineteen
  invariants over every template: no `class:` resolves under `/lib/`,
  no template path lives there, every `class:` resolves to a real
  module + export. No exemption list, by design.

  ⭐ **16–18 (agent-taxonomy, 2026-11).** 16: one `behaviors` list names
  each entry key (`as`, else the brain) once, so a child can say which
  it replaces or removes; a removal marker that would not materialize
  (no `why`, nothing to remove, no ancestor stating the field) fails 11.
  17: nothing names an ABSTRACT row to mint — no designation entry,
  seat kit, stock line or roster assignee. 18: the naming rule for rows
  — a kind's leaf appears in its file's leading comment.
  `lint:identity`, `lint:dossiers` and `lint:kept-animals` skip a kind
  (`isAbstractRow`), and the two character censuses that select "by
  brain" also count everyone a roster puts in a duty seat
  (`seatDutyHolders`), since a job's brains live on its seat.

  ⛔ **Invariants 4, 5 and 6 RETIRED 2026-10-01 with the `hydratorClass`
  field.** They checked that the field resolved to a real row, that it
  was not declared with nothing to apply, and — the dangerous one — that
  a `data` block was never left with no applier, every key silently
  discarded. Each guarded a state that can no longer occur: a row with
  `data` has it applied, so invariant 6's failure is unreachable rather
  than merely unobserved. ⭐ **13** replaces them in invariant 10's
  shape: the retired key is refused wherever it still appears.

  Template inheritance added two, and re-aimed three:

  - **11 — a row clones into SOMETHING.** It states a `class:` or names
    a parent with `extends:` whose chain resolves (no missing parent, no
    cycle, within the depth cap 32) and states one.
  - ⭐ **12 — no ORPHAN DATA KEY.** Every key in a row's *effective*
    `data` is a field its *effective* class declares. The Hydrator
    discards a key no composed field declares, **silently**; authored
    alone that hurts one row, but **inherited, one junk key reaches
    every descendant** — a consumer written when the input was small,
    arriving from the authoring side. Census-then-ratchet: ceiling
    **438** at the census, and it prints the list (`--orphans`) because
    the inventory is the point. Applies only under the standard
    hydrator — a custom hydrator's appliers are its own business and
    `fieldMeta` is not the universe there.
  - **5, 6 and 7 now read the EFFECTIVE row**, and 5 gained a second
    shape: a child restating the hydrator its parent already supplies.

  ⭐ **15 — only containers and bodies keep** (persistence-model N19,
  2026-11-24). A class a row names that composes `PersistableMixin` must
  compose `ContainerMixin` too, or be a body on the script's
  `KEPT_BODIES` roster (`/platform/idea/Ship`; a person, a kept animal
  and a draft animal are containers already). A thing is kept by its
  container, history by a ledger, the derived never — so a record of its
  own on anything else is the rule the model retired. Proved red on
  `StorageNode` before it lost its mixin. The finding names the way out:
  `PersistableApi.adoptRider` for a thing that is not contained.

  ⭐⭐ **19 — coin has one row, and it states no value** (money-sweep D6).
  At most ONE row may name a class composing `CashMixin` (the currency
  record's `coinRow`), and its effective `data` may state no `quantity`
  or `currency`. Per class, not per subtree, so a holder of `/stuff`
  cannot author around it; at runtime the class refuses a coin born
  outside issuance (`coin-not-issued`) — a row saved live is stopped at
  birth.

  ⚠⚠ **The migration that mattered more than either new invariant.**
  Fifteen gates selected rows by `raw.class`, each through its own local
  YAML walk. A child row states no class, so **every one of them would
  have skipped it without a word** — and a gate that reports "nothing to
  check" is indistinguishable from a gate that checked. They now share
  one reader (`scripts/pack-roots.ts`: `templateRows`, `effectiveRow`,
  `effectiveDoc`), applied as a single line at each parse site.
  `check-template-census`'s cast clause was reading the `class:` *line*
  with a regex and had the same hole.

  ⚠ The shared reader's merge is **shallow** — a child key wins whole,
  a list replaces. A gate that reasons about list ENTRIES reads `raw`
  and says so. Mirroring the runtime's per-field `inherit` algebra in a
  script would mean two implementations of one rule.
- ⭐ **`lint:create-sites`** — **every object in the world is born from
  a ROW**, and the exceptions are ENUMERATED. Ceiling **5**, and the
  allowlist in the script carries a reason per survivor: the connection
  layer (`Interactive`, `Login`), a framework seam that takes a factory
  from its caller (`BoundaryApi.create`, the shadow follower), and one
  class introspection (`StudioLogic.readClassDefault`). See
  [antipatterns.md § `StuffApi.create()` Instead of a Template](./antipatterns.md).

  ⚠ Worth reading its `stripNonCode`: the first cut's string scanner
  ran away on an apostrophe and ate 85% of `StudioLogic.ts`, so the
  gate cheerfully reported that file as minting nothing. **A stripper
  that over-strips is a gate that passes** — the failure mode this
  family exists to prevent, produced by the gate itself.
- ⭐⭐ **`lint:pack-layout`** — **a pack's file says where the game finds it, and one rule reads it**
  (`PackLayout`; [content-packs.md](subsystems/content-packs.md)). Four arms. *Every file reads*: each file of every
  pack is a row, a document of a declared kind, or code, and one that is none fails with `PackLayout`'s own sentence,
  as it stops the install. *The count*: `elsewhere/` holds what is on no ground its pack's manifest names. No pack
  has one (`elsewhere-baseline.txt` is empty), none may start, and a test-only pack is not read. *A stated ground is
  one pack's, or a register's*: `grounds:` may name ground nobody else stands on, or a register its keeper opens
  (`registers:`), so it is never a second `elsewhere/`. *Nobody else spells the folders*: a reader that joins
  `content` to a pack's directory does not crash when the layout moves — it keys every row wrong, or reads nothing,
  and passes — so no script, tool or server module names a pack's folder as a piece of a path; a script asks
  `pack-roots.ts` (`packFiles`, `shippedDocuments`, `rowFile`), a tool that is not TypeScript asks
  `scripts/pack-files.ts`. The whole path of one file that is there is a name and passes. The loader, the import guard
  and `tools/source-fingerprint` cannot import the rule; the gate's own test holds them to it. Tests are a ceiling.
- ⭐ **`lint:folders`** — **a folder is a family, and holds at most 25 files** (row-folders, 2026-12; the rule
  is [templates.md § A folder is a family](subsystems/templates.md)). Arm C, the cap: hard at 0 (it began as a
  census of 37). Arm F, one family: every row directly in a family folder is that family, and a row whose
  nearest family has a folder in its own root and branch sits under it — hard at 0 (it began as 259 reported
  findings; the residue was rows in the wrong folder, moved, and two over-claims in the gate itself, fixed by
  rule: a folder is a family folder only when at least half its rows are that family, and only the nearest
  family sends a row anywhere). Arm S: a settings basename repeats within no pack (the record key). The
  subject-folder count is a ratchet. ⚠ An ADDRESS folder — a pack root and the namespaces above it, a branch, a
  zone's own folder — is named by the path convention, not an author, and is counted apart (alpha-places: it
  was counted as a subject, so every new locality was a ratchet rise; 841 → 292 with no folder moved). ⭐ **One reader**: every gate that reads template rows iterates
  `effectiveRows()` (`scripts/pack-roots.ts`, #213), and `lint:template-scans` holds every script to it; pack
  tests reach it as `@saxonberg/server/pack-roots`. The tests that still select rows by raw class are a
  ceiling (`TEST_CLASS_WALKERS_CEILING`), each with its reason.
- ⭐ **`lint:row-repeats`** — **a row states only what is its own**
  (agent-rows, 2026-11-30; the rule is [templates.md § A row states only
  what is its own](subsystems/templates.md)). Two arms over every
  template row, both through `effectiveRow`:

  - **Arm D — dead lines, at zero with no ceiling.** A row's `class:`
    equal to its parent's effective class; a data key whose removal
    leaves the effective row unchanged (recomputed through the merge, so
    the gate cannot disagree with it: a `never` field is never dead
    against a parent, and a `by-entry` list restating exactly its
    parent's entries is); or a value equal to the field's engine default —
    DERIVED, never declared: the literal initializer of the property in
    the nearest class that initializes it, skipping a field whose entry
    is `runtimeState`, `birthOnly`, `seed` or `instruction` (stating it
    is not inert), any field a constructor assigns or whose nearest
    initializer is not a plain literal, and ⭐ any NON-ZERO number — a
    calibration (a strain's shell weight, a deposit's water table, a
    zone's cell size) is the row's own fact even where it equals the
    initializer, which was often copied from that row; a template PATH (a
    reference the content graph must see); a cast placeholder (`'kg' as
    U`); and a field a constructor, `onCreate` or `postRegister` sets
    (`this.foo =` or `this.setFoo(…)`). Top-level keys only. It began as
    a census of **1,412** (1,179 `register: indefinite`, 108 restated
    classes, 125 restated parent values); deriving the default in review
    added **875** more across 111 fields (`gradeBand: fair` 104,
    `channel: skill` 86, `lifespanMin: 0` 84 lead). `lint:row-repeats
    --fix` deleted all 2,287, each pass proven by an empty `rows:diff`
    under `rows:dump --fold-defaults`. ⚠ The proof cannot see a SETTER
    with a side effect (the applier prefers `set<Field>`): the setters
    among those fields were read, and the three that do more than
    validate and store were cleared by value. ⭐ A class RENAME is proven
    the same way: `rows:diff --class-map <file.yaml>` maps each old class
    path to its new one before comparing (a map entry no row uses fails),
    so a pure rename diffs to zero with no allow file; and an allowance
    that states `change:` must equal the reported `old → new`, so a
    re-homed row cannot land on the wrong class (thing-rows W0).
  - ⭐ **A gate that reads rows judges a row by its EFFECTIVE data, and
    never judges an abstract kind as a thing** (thing-rows, 2026-12-04).
    The family kinds the thing pass added (`abstract: true`, each child
    `extends:` one) tripped five gates one at a time, each patched the
    same way: `lint:light-sources`, `lint:ground`, `lint:mass`,
    `lint:reachability` and `lint:presentation` (d). The rule each now
    follows: read every row through `effectiveDoc` (`scripts/pack-roots.ts`),
    skip an `abstract: true` row, and judge its children with the kind's
    lines handed down. A new gate over rows starts there; giving the gates
    one shared row reader is tracked as an issue.
  - **Arm P — pasted lines, a ratchet per branch.** One
    `(field, canonical value)` stated in the OWN data of three or more
    rows of one branch (the effective class's `agent` · `thing` · `idea`
    · `place` segment), skipping the gate's `INDIVIDUAL_FIELDS`
    (name, pronouns, species, the words, the dossier) and
    `inherit: 'never'` fields. Counted in **lines**, so a 26th field jacket
    raises it. Armed on all four branches since the idea-rows build; a
    branch whose ceiling is `null` would print *measured, not armed*.
    ⭐ **`place` armed at 433** (the place-rows build, 2026-12-01): 975 at
    its census; `coords`, `_address` and `ambientIntensity` joined the
    list (−323), daylight's color moved to the sky (−97), construction
    kinds and premises rows took the shared walls, roofs and windows
    (−122). The rest is itemized in the constant's comment — 222 of it
    is `_biomePath`, the biome build's.
    ⭐ **`thing` armed at 994** (the thing-rows build, 2026-12-03): 3,729
    at its census. What a thing **measures, is made of, holds and costs**
    joined the list (`mass`, `dimensions`, `shape`, the interior's
    capacity, amount and material, `_materialPath`, emitted light, a
    burner's `lit`, power, temperature and fuel bed, `prices`, a plant's
    growth values; −2,308); constructor defaults became property
    initializers, which arm D can read, and `--fix` cut the lines they
    made dead (−245); 29 family kinds and the class moves (parts, lumps,
    fuels, packages) took the rest. W9 measured 1,054 with the new fields
    simulated, above the plan's 1,000 stop line, and five more kinds
    that passed the rule brought it under. ⚠ The margin is thin: what is
    left is per-row fact (a lid's state, a grade, `interiorBulk` and
    `fixedInPlace` on classes whose subtree does not agree) and second
    axes single inheritance cannot share (a garment's fabric, a tool's
    hand). Itemized in the constant's comment and
    [row-composition-slate](slates/tech-debt/row-composition-slate.md)
    § *What the thing-rows build left*.
    ⭐ **The kind rule (D8).** When an abstract row — a **kind** — already
    states a value, arm P counts from **two** rows (the kind and one row,
    never another kind, restating it), and every finding names the kind
    to extend: *"— extend `/platform/place/brick-and-slate`"*. A commons
    kind (`/stuff/…`) is offered to anyone, a venue's kind (its premises)
    only to its own venue's rows, and a kind that only inherits the value
    is not named beside the one it comes from. So the first author who
    pastes a neighbor's walls is told which kind to extend — not the
    second. The rule changed the count rule, not a row: `agent` stayed 68.
    ⭐ **`idea` armed at 1,735** (the idea-rows build, 2026-12-05): 4,283
    at its census. What an idea **measures and links to** joined the list
    (state points, density, latent heats, nutrient amounts, pH, water
    activity; a species' binomial, mass, lifespan, habitat and senses; a
    discipline's code and edges; a zone's grid scale and geography; a
    house's shares, seats, owner and call; −1,024); readings, spells,
    locomotion modes and modalities are skipped whole as their own
    definitions (`DEFINITION_CLASSES`, −44), because their family-looking
    fields (`discipline`, `scope`, `medium`) are real families on the
    thing branch and a global individual field would hide them; an empty
    list became a default (arm D); and about 35 kinds took the families
    (materials, species, conditions, disciplines, crown houses). The
    plan's 1,750 stop line was met by W8's last kinds (1,844 → 1,735).
    ⚠ **The seven physical constants stay counted on purpose** — 1,025 of
    the 1,735 — so a placeholder figure pasted onto a new substance is
    caught; `banksAt` (87) stays by the owner's ruling. Itemized in the
    constant's comment and row-composition-slate § *What the idea-rows
    build left*.
  - ⭐ **Arm D never cuts a line a raw reader needs** (idea-rows, after
    !782: the agent-rows `--fix` cut `channel: skill` from 87 disciplines
    as the class default, and the catalogue — reading `tpl.data`, not an
    instance — lost them all). `RAW_READERS` lists each catalogue that
    reads raw rows, the classes it reads, and the defaults it is pinned to
    apply; on a row a raw reader reads, a default-equal line is reported
    only for a field every such reader applies. And an **empty list or
    map** initializer (`= []`, `= {}`) is a default: a row stating exactly
    it is dead, a child clearing its parent's list is not.

  Modes: `--fix` (whole-line text edits, each file re-parsed and required
  to equal the old parse minus the cut keys, or it throws and writes
  nothing; it prints every cut beside a comment for a human to read) and
  `--also <dir>` (plants `<dir>`'s yaml as rows, path = path under
  `<dir>`), which is how the drive proves the gate fires without writing
  into the tree. Seen to fail at W0: one planted row restating
  `class: /platform/agent/Extra` and `register: indefinite` took arm D
  from 1,412 to 1,414; three planted rows sharing a new `behaviors` block
  and an institution took agent from 219 to 225, the planted cluster
  named. ⭐ The per-individual list is what keeps placeholder
  repetition (ninety-six `homo sapiens`) from reading as a missing kind;
  it lives in the gate, not on the fields, by the owner's choice — a new
  per-individual field missing from it shows up as a pasted-line finding.

- **`lint:census`** — every template-path-valued field in every shipped
  row resolves to a real row, and `clone()`'s `asTemplatePath` channel
  stays retired. A path naming no row cannot be edited, addressed or
  zoned. Clause **(f)** reads every field a `fieldMeta` declares on the
  identity axis and resolves it on every row, and refuses a constituent
  CYCLE — ⭐ narrowed by load-on-use round two to cycles that **leave the
  Material family** (a melt and its freeze cite each other, and
  `ensureConstituent` never awaits a load in flight, so such a pair waits
  on nothing; the old prose was stricter than the runtime). Clause **(g)**
  checks fields that name DOCUMENTS by path (`DOCUMENT_PATH_FIELDS`; since
  round two `cleanser` and the path-shaped values of `constructionForm`).
  ⭐ Clause **(h)** (round two) checks the other direction: a row a
  material-citing DOCUMENT names — a maturation profile's product, a
  schedule's spans, a dyestuff's material (`DOCUMENT_ROW_CITATIONS`) —
  is a row some pack ships, so a misspelled `redd` fails before merge.
  Clause **(c)** exempts a `TemplatePaths` catalogue an Api stands up by
  `singletonSync` (it has no row by design).
- **`lint:untitled`** — every shipped template path under a claimed
  root lies within some pack's `requires.title` claim. The title roots
  are **derived** from the claims themselves, so a new root needs no
  kernel edit. An unclaimed path is one nobody can ever edit.
- **`lint:committees-are-players`** — ⭐ no group that holds title enrolls
  an NPC (economic bootstrap, retrofit gate 1). A committee IS whoever
  holds title; committees are players only — a committee assignment is
  governance, a position is a job. Reads every manifest's
  `requires.title[]` `{group}` holders against every manifest's
  `requires.groups[].members[]` (a claim may name a host's group) and
  reports any member id with an `/agent/` segment that is not a player's
  `/platform/agent/Avatar/…`. Ceiling **0**: Walter and Katie — the two
  NPC seats 1.0 shipped — became staff of Organizations in the commit
  that added the gate.
- **`lint:no-authored-faucet`** — ⭐ no authored number becomes money
  (economic bootstrap, retrofit gate 2; the institutions slate's rule).
  Three populations summed: an `openingCapital:` key in any shipped row;
  the three retired settings keys (`banking.onboardingStipend`,
  `banking.openingCapital`, `banking.openingFloat`) wherever a
  `settings/*.yaml` still declares them; and every code line in the
  kernel or a pack `source/` that posts a `mint` or issues coin, attributed
  to its enclosing function and matched against a `file#function`
  allowlist naming exactly the sites the requirements permit — the two
  rules (`reconcilePerpetualImpl`, `windowAdvanceImpl`), the recorded
  override (`overrideImpl`) and the harness seams (`issueCashImpl`,
  `issueCash`, `mint`; a call to them from anywhere else counts). Since
  the money sweep (D7) it also matches `BankingApi.override(`,
  `BankingApi.windowAdvance(` and the two `*Impl(` calls, which minted
  unseen before; `recordShrinkage` drains and is not a faucet. Census
  10 at W3 of the bootstrap; **0** at W6, where the gate holds.
- **`lint:locations`** — three checks over the location vocabulary: the
  `PersistentLocation` roster and the minted `Location` roster are
  enumerated (adding a row is a design question a reviewer should see),
  and structurally, **a zone row that zones nothing fails**. Since
  zone-instancing it also checks the COPY declarations as errors: a
  `MintedZone` row names its warren (`mintedBy`); a `ZoneMinting` warren
  authors `zoneNaming`/`joins` from their closed vocabularies; a plan's
  extent is its copied zone; every plan room authors `coords:`; an
  authored ship authors a unique `serial` — plus a census of plan rows
  still exempt from the plot rule, ratcheted to 0.
- **`lint:schema`** — the collection ↔ schema doc ↔ record class ↔
  subsystem doc link. Six assertions, including that every
  `static collectionName` is `Collections.X` and never a literal (this
  failed on 11 classes when written) and that the three generated tables
  are current.
- **`lint:topics`** — topic-vocabulary totality: every emitted topic key
  resolves to an **authored** descriptor and every root is one of the
  seven. The catalogue *derives* a plausible descriptor for an unknown
  key, so without this a typo fails silently — 45 of 105 emitted topics
  had no authored descriptor when the gate was first run. Resolution is
  **file-scoped first**; a tree-wide table once resolved a name against
  an unrelated file.
- **`lint:descriptors`** — descriptor banks stay disjoint from the
  materials vocabulary. A collision is a **parser ambiguity bug**, and
  it fires in both directions, so a new material colliding with a
  shipped descriptor is caught too — the direction nobody checks.
- **`lint:arg-kinds`** — affordance honesty: every object-typed slot
  declares `requires:` (a mixin name — the kernel registry's **or a
  capability pack's own**, since the 2026-09-14 federation — or `any` for
  deliberately unconstrained). An undeclared arg makes the verb menu
  assert things the controller will refuse — `attack` on a chair — and
  the client is forbidden from re-deriving semantics, so a wrong figure
  on the wire is a wrong figure on screen. Also fails on any spec it
  cannot **parse**: an unreadable spec silently shrinks every total. And
  on a required mixin with no refusal phrase — `MixinRefusals` for a
  kernel one, `static _mixinRefusal` for a pack's, because a pack cannot
  edit a kernel const.
- ⭐⭐ **`lint:binder-models`** — a controller test that builds its model
  **by hand** skips the binder, so the day a view DECLARES an object arg
  the test still compiles, still passes, and the controller reads
  `undefined` in production. The gate joins each view's
  always-bound args (`required: true`, or ⭐ optional **with a
  `default:`** — the shape that actually bites) to every test that
  constructs that controller and passes an object literal to `.execute`.
  ⚠ Its ceiling is 0 and the point is **not** that it stays there: it is
  that declaring a new object arg RAISES the census, so the gate fails
  in the same commit and the tests are fixed there. Written after
  `consign` gained a `shelf` arg and three suites — including a BRAIN
  suite, which nobody had thought to check — shipped broken for several
  commits behind a note in a slate.
- ⭐⭐ **`lint:mixin-names`** — the gate on the **flat mixin namespace**.
  A mixin is addressed by a reserved name in one global namespace, which
  survived only because that namespace was the kernel's alone. It stopped
  being so when `requires:` was federated, so this checks three things:
  **no duplicate `_mixinName`** across the kernel tree and every pack's
  `source/` (ceiling 0); **no declaration the reader cannot resolve** — a
  literal, a same-file const or `Mixins.<Key>`, because the runtime's own
  reader resolves exactly those three and a fourth form would be a mixin
  nothing could name; and **every KERNEL name present in the `Mixins`
  const**, which CLAUDE.md already claimed and nothing verified —
  `BodyPlanSlotsMixin` and `SeatedDrivableMixin` had been missing from it
  long enough that no `requires:` could name either.
  ⭐ It is also the **trigger** the design decision is waiting on:
  path-addressed mixins were declined because a TS type predicate cannot
  be path-addressed (156 irreducible `isX` narrowings), with the revisit
  condition recorded as *"two packs collide on a `_mixinName`"*. The day
  this gate fails for real, the flat namespace has actually broken. See
  `docs/slates/platform/content-packs-slate.md` § RESOLVED.
- **`lint:clock-fields`** (cast-in-winter W4) — every persistent field
  whose name reads as a game-time instant (`…Stamp`, `…AtS`, `…At`,
  `…Since`, `…CheckedS`, `…ToS`, `…DueS`) on a thing declares `clock: 's'`
  (shifted when the thing comes back from out of the story) or
  `clock: false` with the reason (a place's clock, a fixture, a real-time
  instant). Records are not asked. Census 96, declared in the same commit;
  ceiling 0. See spatial.md § Out of the story is out of time.
- **`lint:field-meta`** — field metadata is ONE field-keyed static: no
  legacy `persistentFields` / `fieldMarshallers` / `instructionFields` /
  `stackIdentityFields` returning, every entry well-formed. Registration
  only validates classes it loads; this sees the whole tree.

### `lint:condition-arms` — the ratchet that ships before its build (2026-09)

⭐⭐ **The strongest census this family has, because it was written
*before* the work it governs rather than after.**

`VitalsMixin.reconcileConditions` is one method containing **seven arms**,
each added by a different build, each discriminated by *which optional
field happens to be set on the record* — traumas · shocks · sustained ·
decayingMagic · infections · progressing · dyings. An eighth mechanism
(`Metabolic.reconcileToxinConditions`) keeps its state outside the
condition collection entirely and mirrors a band into `stage`, which is
why `progressAffliction` has to explicitly skip rows carrying a
`toxinBehavior`: two mechanisms owning one field.

⚠⚠ **The trap has already been sprung once, with a comment proving it.**
The `progressing` arm's own docstring records that `ProgressionSpec` *"was
authored by three rows, and was read by nothing… This is the arm that
fills it."* Somebody found a declared-and-unread field and **added an
arm** — and `signature`, `resolution` and `contagion` are three more such
fields, which the
[consequence build](./slates/engine/consequence-slate.md) is about to
wire. So the gate ships in that build's **W0**, before any of it.

The rule it enforces: a condition's **progression law** (decay · logistic
· stage · integrate · countdown · burden) and its **effect** on the body
are independent. A new condition kind needs a law plus a `signature`,
never a new arm.

⭐ **The definition is a census of MECHANISMS, not of loops**, and getting
that wrong is instructive: the first cut counted `MagicLogic.execRelieve`
(the dispel selection) and `AssessController.execute` (the readout), both
of which genuinely discriminate the collection and iterate it, and neither
of which advances anything. An arm must also *progress state over time* —
either it sits in a `reconcile*` method or its loop references a game-time
cursor. The fixture pins both halves, must-fire and must-not-fire.

Measured **7** on `design/consequence` before any build work; **5** after
the consequence build's W8a collapsed `decayingMagic` + `infections` +
`progressing` into one arm dispatching on the row's declared
`progression.law`. It may fall, never rise. ⭐ What remains is four
genuinely different mechanisms — integrate (trauma) · circuit (shock) ·
pull (sustained) · countdown (dying) — plus the one affliction arm;
driving it lower would mean unifying mechanisms that really are distinct.
`KNOWN_PARALLEL_STORES` is enumerated in the script so a second parallel
store is a visible diff.

### `lint:spell-cost` — a published science with no reader (2026-09)

⭐⭐ **The rules were binding, and the flagship spell broke them by a
factor of forty-five.** `docs/arcane-science.md` rule 1 says magic *moves
and rearranges* and does not manufacture energy; rule 6 caps efficiency at
`η ≤ 1`. Neither had a reader anywhere in the tree, and `firebolt`
authored `cost: 20` — 20 kJ committed — against `joules: 900000`
delivered. Worse, the **content had been tuned to the violation**: the
practice dummy's mass carried a comment explaining that it was chosen so
one firebolt's deposit would carry it past oak's autoignition point, and a
test held that in place.

The gate walks every `Spell`-class row in every pack and holds the
violation count at **zero**, on the census-then-ratchet shape.

⚠⚠ **Channel-aware, and a flat `η ≤ 1` would have been worse than no gate
at all** — it would make a heat pump illegal, and rule 4 explicitly
requires one:

| shape | the check |
|---|---|
| **delivery** — `joules` on a depositing channel (`heat`) | `joules ≤ cost × 1000 × η(channel)`, η from the price list |
| **cooling** — `channel: cold` | ⚠ **not** an η check (a COP above 1 is what a heat pump *means*). The row must declare `costModel: {kind: heat-pump}` — the machine-readable form of rule 4's *"cooling has no fixed price"*. A flat-cost cold spell is itself the physics error. |
| **no `joules`** — twelve of thirteen shipped spells | outside its jurisdiction. `energy` is an abstract covering-fold token, not a quantity of anything, and checking it against joules would be the dimensional mistake the gate exists to prevent. |

⭐ The η table lives in the script beside its doc citation rather than in a
row, which is a known duplication — a later build may lift it so the wiki
and the gate read one source (`capability-magic-slate`).

### `lint:conditions` — the value gate the effect channel needed (2026-09)

⭐ **The third of the trio, and it exists because the consequence build's
own new surface could reintroduce the failure it was written to end.**

Since the eight-arm unification a `Condition` row declares **how its stage
advances** (`progression.law`) and **what carrying it does**
(`signature`). Both are YAML, and both fail closed and silent when wrong:
a **missing or misspelled law** falls through the arm's switch and the
condition never progresses — authored, warmed, afflicted, read, inert; an
unknown effect `kind` is skipped by the interpreter; a `vital` effect
naming a sign that does not exist is a no-op.

⚠⚠ **That last one is why the gate has to exist**, because a *deliberate*
no-op is a real feature: a bloodless clade absorbs a bleed effect
silently, on purpose (D22). An accidental one is **indistinguishable from
it in play**. Only a build-time check can tell them apart.

⭐ Both vocabularies are **read out of their own source files by text** —
not imported (pulling `Vitals.ts` into a script drags the mudlib decorator
machinery in and dies at module load) and not copied (which is how a gate
silently stops matching). The reader throws rather than passing if it
cannot find the literal.

`lint:unconsumed-seams` counts fields nothing reads; this counts fields
whose *value* nothing can read. Same failure class, other end.
A `progression: null` row is fine and common — five shipped rows have a
driver outside the condition collection that owns their clock.

### `lint:unconsumed-seams` — the sibling census: declared and unread (2026-09)

⭐⭐ **The gate `lint:condition-arms` implies.** The arm census counts what
a build *added* when it found a dead field. This one counts the dead
fields, so the next build has the number in front of it rather than
having to notice.

It counts two shapes across the kernel **and every pack's `source/`**:

1. **An unread authored field** — a `static fieldMeta` key on a data Idea
   under `platform/idea/**` (not `cmd/`, not `api/`) that no other file
   reads. ⚠ **A write is not a consumer.** The Hydrator sets every
   persistent field by reflection and a YAML row authoring a value is the
   *supply* side; what makes a seam real is somebody reading it.
2. **An un-overridden extension hook** — a `@hook`-tagged **terminal**
   (empty body, or `return` of a bare constant, or an interface contract)
   that nothing anywhere composes.

⭐ **Body shape is what separates the two things `@hook` marks**, and it
is the whole difficulty of the gate. `Combatant.onDefeated` is a no-op
terminal nothing composes — dead surface. `Detailed.applyDetails` is a
Hydrator applier with a real body, invoked by name through reflection: no
textual caller, no override, and perfectly alive. "Zero overrides" alone
cannot tell them apart.

⚠ **The read surface is DERIVED, never guessed.** The first cut reported
38 seams and twelve were false, from three shapes: a `protected _foo`
read through `getFoo()`; a boolean read through its predicate-form getter
(`respires` → `isRespiring()`, which no name derivation reaches); and an
interface hook the mixin implements *in the same file*. The fix was to
stop deriving the accessor's name and instead ask which methods actually
read `this.<field>`. All three are pinned in the fixture.

⚠ Neither class is a bug on its own — a hook one wave ahead of its first
consumer is good sequencing. This is a **ceiling**, not a zero-gate: what
it refuses is the *accumulation*, where the authored surface grows faster
than the engine that honors it and a row that says what the author wants
is silently ignored.

Measured **21** on `design/consequence` before any build work.
⭐⭐ **Seventeen of the twenty-one are combat**: `Combatant` (7),
`CombatReactive` (6) and `CombatVenue` (3) are the three `@hook` surfaces
[combat-hooks.md](./subsystems/combat-hooks.md) calls *"the wizard-facing
combat extension grammar"* — and **not one is composed by anything that
ships**, in the kernel or in any of the 43 packs. The grammar is
complete, documented, and spoken by nobody. `KNOWN_EXTENSION_ONLY` is
**empty on purpose**, so the first allowlisting is a diff somebody has to
defend.

### `lint:controller-resolution` (was `lint:instrument-args`) — an instrument is an ARGUMENT, not a search (2026-09)

⭐ **Renamed and widened by controllers-are-io W0 (2026-11).** The gate
reads every controller through the shared `pack-roots.controllerFiles()`
and carries a second, census-then-ratchet count — **self-resolution**
(see § *The controllers-are-io gates* below). Everything in this section
is the instrument-hunt half, unchanged in what it asserts; its ceiling
went **1 → 4** because the old reader walked only `<pack>/source/idea/cmd/`
and never saw the domain-local controllers or the bases (`Unprovision`,
`Unlease`, the kernel `CommandController`). A census widening, not a
population rise.


⭐⭐ **Found in review, not by a gate — which is why it became one.** A
controller needed the thing its verb acts *with* (the stones, the
furnace, the clamp) and hunted for it: walk the room's contents, narrow
by type, take the first hit.

```typescript
// BAD — the controller re-deriving what the binder already resolves
const mill = room.getContents().find((c) => c instanceof GristMill);
```

`buy.yaml` already carried the fix, in a comment left by whoever made it
there: *"WHERE you are buying from, DECLARED rather than re-derived. The
controller used to hunt for a counter itself; now the binder resolves it
like any other object and the controller just reads it."* The shape had
been removed once and grew back, which is the definition of something a
gate should hold.

**Two costs, and the second is silent:**

1. **The instrument becomes unaddressable.** A room with a hand quern
   *and* a water mill hands you whichever the walk hits first, and no
   sentence a player can type changes it. A declared arg gets `mill the
   wheat at the quern` for free.
2. ⚠⚠ **The walk almost always narrows on a CLASS.** `ComminutingMixin`
   is kernel substrate for exactly one reason — the metal chain's stamp
   mill is its second consumer, in a pack with no ancestor in common —
   so `instanceof GristMill` silently refuses to find the very thing the
   mixin was lifted to the kernel *for*. The mixin query finds both.

⚠ **Why `lint:world-scan` did not catch it, and is right not to.** These
walks are **bounded** — one room, one inventory — so there is nothing for
that gate to fire on. This is a different rule: not *"you may not be
handed the world"* but ***"resolution belongs to the binder."***

**The gate is deliberately narrow.** It fires only where both hold: the
receiver is the actor or their surroundings (never an object the
controller was already handed), **and** the type test is applied to the
**candidate** rather than to the receiver.

⭐ That second condition is the whole difference between a gate and a
nuisance. The first cut matched anywhere in a three-line window, so the
near-universal guard

```typescript
if (!MixinApi.isContainer(giver)) return null;
for (const item of giver.getContents()) { /* …read its contents… */ }
```

read as a type-narrowed search and produced **a third of the census as
false positives** (25 findings, of which 11 were noise). A gate that
cries wolf teaches people to ignore it, which is the mirror image of the
failure this family already knows — gates that ship broken and silently
pass.

Asking an object you already hold for its own contents is the
`ask-the-owner` rung and is always fine: `pit.getContents()` for the
charge inside the clamp, `counter.getContents()` for what is on the
shelf.

**Census 14 → 0, in the build that wrote the gate**, in three kinds of
fix — and each names a different thing that was missing:

1. **Five were expressible all along.** `check` and `consign` hand-rolled
   a keyword match against inventory — the binder's own job — three lines
   below a comment saying the *rack* was "bound by the view, not hunted
   for here". `char`, `stake` and `smelt` wanted a fixture by class or
   mixin.
2. ⭐ **Seven needed a word the query language did not have.** Every one
   asked *"which thing here can do job Y"* and the bracket vocabulary had
   only kinds of thing, so **`[capability.X]`** was added to close them.
   Before it, declaring an arg would have bound any tool at all and then
   failed the verb's own check — the "fix" would have been a regression.
3. ⭐⭐ **Two needed a different SHAPE of arg.** `scry`'s instrument was
   an *option* (options carry no `default:`), and its walk did something
   a singular arg could not survive: **try each candidate until one can
   reach *this* target**. `type: objects` keeps both — the binder
   resolves every candidate, the controller asks each about the pair.

⭐ **The general lesson.** When resolution looks like it has to live in a
controller, the honest question is usually *what can the view not say
yet* — a missing atom, or a plural — rather than *this one is special*.

⚠ A controller may still narrow on **state** after the binder resolves
**identity**: `bake` checks lit + fueled, `sharpen` checks unbroken,
`scry` checks reach. No predicate expresses those, and pretending one
could would be the worse lie. The gate watches for the walk, not the
check.

4. ⭐⭐⭐ **Twenty-six more were hiding behind a base class — the day
   after the ratchet closed at zero.** A design conversation about the
   capability vocabulary traced its consumers and found
   `ManualBuildController.findCapability` and `findBuildVessel`: the
   same walk, hoisted into the shared base so that **24 controllers
   across seven packs** hunted through a method call the census could
   not see. The walk had a shape the gate did not know — spread the
   surroundings into an accumulator, then loop — and five more
   controllers had written it directly (`eat`'s cutlery, `wash`'s water,
   `dye`'s bath, `butcher`'s blade and block, `measure figure`'s book).
   The gate learned the shape, the count went **0 → 13 → 0**, and every
   fix was the same: a plural arg with a default, and the controller
   narrowing on the one thing no predicate asks — best rate, clean,
   holds water, holds dyestuff, bladed.

   ⚠⚠ **And it found a shipped defect the walk had been covering.**
   `hammer ingot` had *always* been refused — the arg said `requires:
   DurableMixin`, which no `Ingot` satisfies — and the verb only ever
   ran through the fallback walk, which the wire suite triggered by
   naming a word (`glowing`) that matched nothing at all. A hunt is not
   merely unaddressable; it hides the view being wrong, because the
   view is never exercised.

   ⭐ **A ratchet at zero is only as honest as the shapes it knows.** The
   number had been reported as closed for a day while the pattern was at
   its widest. The lesson is not "gates lie" — it is that a new gate's
   first census is a hypothesis about what the antipattern looks like,
   and the second reader should go looking for the shape it missed.

### `lint:authored-prose` — a player's sentence may not carry YAML escaping (2026-09)

⭐⭐ **The gate a live browser walk bought, and the argument for it is
the failure it caught.** Five reading rows across four packs shipped an
unquoted YAML scalar opening with an escaped quote:

```yaml
instrumentNoun: \"a surveyor's compass or a miner's dial"
```

so the backslash and the quotes went *into the string*, and a prospector
asking what he needed was told

> It wants \"a surveyor's compass or a miner's dial".

⚠⚠ **Neither the suite nor the wire drive could see it.** A content row's
value is never parsed again, never compared, never rendered through a
template — it is pasted into a sentence and shown to somebody. And the
wire checkpoint covering that exact line matched `/compass/`; `compass`
IS in there, wrapped in junk. **A substring assertion is blind to
everything it is not asserting on, which is most of the sentence.**

The check is narrow on purpose — a properly double-quoted value may
contain whatever it likes, and a block scalar is not a quoting context —
and the ceiling is **0**: the census over the whole content tree came
back clean once the five were fixed, so it starts where it ends.

### `lint:capabilities` — a capability kind is minted by a CONSUMER (2026-09)

⭐ **The open vocabulary has a contract, and this is it.** A capability
(`digging`, `anvil`, `shaker`) is the third axis of what a thing is —
a mixin says what it IS, `commandContributions` says what it AFFORDS,
`capabilities:` on a tool row says what it OFFERS, a role in somebody
else's work. It is the only one of the three that is **row data**, which
is the point: a realm's bespoke bone saw writes `capabilities: [cutting]`
and the tailor's `cut` finds it, with no class and no kernel list edit.
So the kernel keeps no list, and neither does this gate.

What it keeps is the rule the openness rests on: **a kind exists because
something consumes it** — a recipe slot (`toolCapabilities:`), a view's
instrument arg (`[capability.X]`), or a controller's read
(`hasCapability('X')`, `paceMs(…, ['X'])`). Instruments *declare* kinds;
they never *mint* them. Two directions:

1. **required-never-declared — ceiling 0, forever.** A recipe or verb
   wants a kind no row and no class offers: a dish nobody can ever make.
   It is the **data** link of the four reachability links and it fails
   silently. The first run found one — `boil` paced on `['pot',
   'cauldron']` and nothing anywhere offers `cauldron`, because a
   cauldron row would declare `pot` (the *role*), which is the doctrine.
2. **declared-never-consumed — census, then ratchet, and the ratchet
   closed the same day.** A row offers a kind nothing asks for. The
   first census said **4**, and the four were three different things —
   which is the useful part:
   - `assay-scale` and `winning` were the **scanner's** miss: the mine
     archetype's `needs: { tool: winning }` is a consumer
     (`Archetype.ts` reads it with `hasCapability`) and the census had
     not counted archetype slots. A gate's first census is a hypothesis
     about who consumes; the fix was to the gate.
   - `prying` on the pinch bar was a **role with no verb** — nothing
     bars down loose ground yet. The tag came off; the row says why and
     that the kind returns with the verb.
   - `watering` on the watering can was a **kind standing in for a
     class** — the row's own comment said *"what the can IS"*. `water`
     binds any carried vessel with water in it (a bucket too), so the
     can's role is its class's affordance, not a capability. The tag
     came off, and `water`'s source became a declared arg with a `me:i`
     default while it was open (the last `for … of giver.getContents()`
     hunt in the tree, which `lint:instrument-args` (now `lint:controller-resolution`) had not fired on
     because it type-tested nothing — it read the contents).
   Ceiling **0**.

⭐ **The listing is the catalogue.** `pnpm -C packages/server
lint:capabilities --list` prints every kind with who offers it and who
wants it — the derived catalogue an author reads before minting
`slicing` beside an existing `cutting`. It is generated from the census
and never hand-maintained, so it cannot drift; the vocabulary stays open
and stops being undiscoverable.

⚠ Tests count for neither side. A fixture minting `blender` proves the
mixin, not the vocabulary. And a consumer's argument must be a literal
or a same-file `const` — a kind computed at runtime is not a kind the
catalogue can show anyone.

### `lint:verb-collisions` — two views, one verb, and one of them is gone (2026-09)

⭐⭐ **The failure it exists for shipped, and nothing noticed.** The
consequence build added `platform/cmd/work/watch.yaml` for standing a
guard's post. `platform/cmd/stream/watch.yaml` had claimed `watch` since
the streaming build. **Both are afforded from `self`** — the streaming
one off `Avatar.commandContributions`, the new one off the born-with
credential wallet — so the new view shadowed the old for **every
character alive**:

```
help watch              → "WATCH: Stand a guard's post"
watch twitch.tv/shroud  → declined: no-watch-claim
```

⚠⚠ Not a test, not a lint, not the boot. A shipped feature simply became
unreachable by its own name, in a project whose market thesis is
livestream communities, and it surfaced only because somebody asked what
the new verb was for.

**What it counts:** every `verbs:` entry across every pack's command
views — ⚠ *every* pack, not just the capability ones, because a locality
ships domain-local verbs and collides just as hard. Aliases count
(`verbs: [job, jobs]` claims both). Controller rows under
`<root>/idea/cmd/**` are skipped by the shipped path rule.

**Measured nine already shipped**, so it is an **allowlist with a reason
per row** rather than a zero — and it ratchets **both ways**: a fresh
collision fails, and a fixed one still listed also fails, because a list
nobody prunes stops meaning anything.

⭐ **The allowlist is gone (controllers-are-io, 2026-11).** One view, one
word (D16) deleted the synonym words that made most rows (`me`, `dress`,
`lease`/`unlease`, …), `pour` became one act over `PourTargetMixin`, and
the rest were renamed or proved disjoint; `KNOWN_COLLISIONS` went with its
last row. A fresh collision now fails unless the two views' shapes are
**provably disjoint** (D17 — `throw X to Y` · `throw X` · `throw X at Y`
are the exemplar). ⭐ The lesson the old list taught still stands: *dress a
wound* and *dress a carcass* are both correct English, which is why "just
rename one" was never automatically the answer — the alternatives are one
view with subcommands, a rename, or disjoint shapes; **never an
allowlist.**

### `lint:self-contributions` — a `self` verb nobody is asked for (2026-10)

`static commandContributions.self` is read off exactly three kinds of
host — a **command giver**, a **shadow**, a **hosted update**
([command-routing.md](./subsystems/command-routing.md) § the buckets). On
any other class, or on a mixin no receiver composes, the list is dead:
declared, type-checked, asserted by a unit test that reads the
declaration, and never consulted by the dispatcher.

⚠⚠ **Why a gate.** It cost the assembly build four verbs in one day
(`AssembledMixin` — a pick in your hands could not be repaired; `Blank`;
`Bole`; `Billet`), every one green in its tests, found only by the first
**browser** walk — the wire drive always had the thing on the floor or an
anvil in the room, which is `peers`. A declaration-level test cannot see
it; this gate asks who RECEIVES. A mixin is live if a receiver composes
it directly or through another mixin's own chain.

**Census, then ratchet — and burned down the same day: ceiling 0.** The
census (2026-10-15) found nine: seven redundant (the same verbs also rode
a live bucket on the class — the `self` line was deleted) and the two
`Spade`s, whose `self` was the verb's only route, so **`plot` had been
sayable nowhere** and `dig` only at a quarry face. Those moved to
`environment` (both verbs take the spade from your hands).

### ⭐⭐⭐ `lint:producers` — everything a recipe asks for can be made from the ground (2026-12)

`steep-barley` asked for its barley as a poured liquid, and barley is a sack you carry. So nobody ever
malted any, and every beer and whiskey behind it came off a shop shelf. Both rows were well formed, both
had tests, and `lint:reachability` passed them, because there a counter's stock line is a faucet.

**A shelf is not a producer.** The gate works up from nothing: what the ground, a plant, an animal or a
water gives, then every recipe, mill, vat, still, firing and boil whose own inputs are already in hand, until
nothing new appears. Starting from nothing is what makes two recipes that only feed each other fail. It
reads every shipped recipe, food or not. Five arms:

- **A** — a slot whose tag nothing makes; a `medium` no slot can hold; a recipe that goes by a word other
  recipes ask for and pours a nameless blend.
- **S** — made, but only in the other shape (poured, carried).
- **T** — a recipe for food that takes something which is not food because it carries the tag (saltpeter as
  *salt*).
- **N** — a food that lists a nutrient and gives no amount.
- **C** — a seed nobody sells and no plant drops.

**A zero invariant.** It opened at A 32 · T 1 · N 47 with the first two breaks already mended, fell a wave at
a time under a ceiling, and at zero the ceilings were deleted. There is no list of known gaps and no
opt-out key: a slot nothing makes is closed by making it, or the recipe is cut. Two were cut that way: lead
white, for want of any lead ore, and the dog loaf's bone meal, which is not food.

⚠ An act whose charge and yield are both TypeScript is invisible to it unless `CODE_ACTS` names it, with the
file that does it; and it reads whether a thing *can* be made, never whether anybody does.

### ⭐⭐⭐ `lint:reachability` — a verb nothing confers, a row nothing reaches (2026-10)

**`lint:verb-collisions` above asks whether two views claim one verb.
This asks whether ANYBODY claims it at all** — the other half of the same
question, and the bigger population by an order of magnitude.

The failure it exists for shipped a whole trade. The carcass-chain build
gave `trade-chandlery` a `dip` verb, a view, a controller, a recipe and a
shop that sells the wax, and **nothing anywhere conferred the verb**: the
pack's row named the kernel's `CraftVessel`, and a kernel class cannot
know a pack's view exists. A player standing in the chandlery with a wick
in hand got *"I don't understand."* ⚠⚠ And the drive had been PASSING it —
its checkpoint asserted only that the refusal was not `no-recipe` and not
`not-learned`, and an unknown verb is neither.

Generalized, that is a population: **fifteen dead views and forty-five
unreachable rows**, found in an afternoon.

#### Three arms, two corpora, and NO allowlist anywhere

The disposition for a view or a row is a field **on that view or row**
(below), so there is no list in the script for a build to append itself
to — which is the one structural thing this gate does differently from
`lint:verb-collisions`.

- **Arm A — affordance.** Every command view is named by a
  `commandContributions` static, or declares `unreachable:`. A **zero
  invariant**. Opened at 15; W2 of the sweep drove it to 0 and deleted the
  constant.
- **Arm G — grammar.** One ratchet now:
  - the **phrase shape** — a `string` positional followed by an optional
    `object` carrying a `default`, where the binder gives word two of a
    two-word name to the trailing slot and throws that slot's default
    away. `buy dog loaf` bound `thing = "dog"` and then refused the
    player in the name of a counter they had never mentioned. 9 → 6.
  - ⛔ the **article shape** (an `object`/`objects` arg declaring
    `prepositions:` and not greedy; ceiling 110) was **retired by
    controller-liquidity W1** with the rule it enforced. Its premise —
    *every object arg a player may put an article in front of needs
    `greedy`* — is reversed (D3): the binder folds a leading article
    before an object slot's one word, a multi-word name is quoted, and
    `lint:greedy-object` ratchets greedy object args DOWN to zero.
- **Arm R — rows.** Every `thing`-branch row is reached by one of five
  mechanisms, or declares `unreachable:`. A **zero invariant**. Opened at
  45; W3 drove it to 0.

⭐ Why none of the four is a bare count: a view's affordance and a view's
phrase shape are **per-view authoring decisions**, and a row is reachable
for free or declared in one line. None of the figures scales with content
volume, which is the rule § *a ratchet over a content-scaling figure*
sets. Arms A and R can be ZERO precisely because a declaration costs an
author one line; a ceiling over a population nobody can finish is the
thing that drifts up.

#### ⭐⭐⭐ The fourth ratchet: a good that cannot be NAMED

Found by the drive, after arm G had already fixed the binder half, and it
is the better half of the lesson.

A counter prints its stock as `shortDescription (price)`, and
`Stock.resolveBuy` → `Perceptible.hasKeyword` is an exact `includes`
against the row's `keywords`. So `buy drop spindle` — which arm G's
greedy fix made bind correctly — came back **"The shelf is bare of 'drop
spindle'."** The shelf was not bare. The row's keywords are `[spindle,
drop-spindle, whorl, drop]`, with no spaced form in them.

⚠⚠ **Arm G traded one misleading refusal for another, and the second is
worse.** The first said something irrelevant about a counter the player
never mentioned; the second asserts something FALSE about the world. A
census found **71 stocked goods** across every counter in the realm
printing a phrase their keywords do not contain — the dyeing pot, the
supply crate, the bronze breastplate, the crate of limes, nine fishing
lines. The 34 that DO carry the spaced form (`"dog loaf"`, `"orange
seed"`, `"mana cell"`) work, and were the ones anybody had tested.

`UNNAMEABLE_GOOD_CEILING = 71`, scoped to rows on a counter's
`stockLines`: only a good with a printed price has a name a player reads
and types back. A prop may be called what it likes.

⭐ The general lesson for this family: **two ratchets over one defect
class can be each other's cover.** Fixing the binder made the phrase
arrive whole and thereby made the keyword gap reachable for the first
time — so the second census only became possible because the first was
already paid for. A gate family gets deeper, not just wider.

#### ⛔ And the SIXTH link the five do not cover: a recipe no verb resolves

The drive's last finding, recorded here because it is a gap in this gate
and not only in a pack. `trade-apiculture` ships `recipes/crush-comb.yaml`
and `spin-comb.yaml` — input slots, a tool capability, outputs, a
residue, written up as a table in `apiculture.md` and called *the epoch
ladder* — and **no act in the game resolves either.** Every trade
resolves its own catalogue recipes through its own verb's controller
(`Bake`, `Mill`, `Dip`, `Cook`, `Forge`, each calling
`CraftingApi.craft`), and apiculture ships exactly one verb.

⚠ All five gated links pass it: the verb exists (`rob`), it is afforded,
the data is there, the catalogue is warm, the arg gate matches. And
`lint:reachability` cannot see it — a recipe is a `recipe` DocumentKind,
not a `thing` row, so arm R's corpus excludes it by design. **A
recipe-arm would be the honest extension**, and it wants the same
faucet/citation discipline: which verb's controller names which
`recipeRef`, enumerated, with anything unnamed a finding. Not built here;
→ `apiculture-slate` carries the instance and this paragraph carries the
shape.

#### The carrier: `unreachable:`, a top-level YAML key

Closed vocabulary — `exemplar` · `parent` · `awaiting:<slate-basename>`,
the last checked against `docs/slates/**` so a **stranded** reason is a
finding. (`wand-of-firebolt-cursed` sat at `regionTarget: 0` *"until
generation odds land"* long after they had landed.)

Verified end to end before it was chosen: `PackLogic` reads only
`class`/`extends`/`data` off a row and hashes only those three, so on a
ROW the key never reaches Mongo, never changes a content hash and never
reaches the runtime. ⚠ A `data:`-level carrier was rejected on a stronger
reason than the obvious one — the `TemplateApplier` iterates the host's
DECLARED fields and lights a `reportUnapplied` diagnostic for anything
left over, so `data.unreachable` would raise an author-visible diagnostic
on **every clone**.

⚠⚠ **A command VIEW has a CLOSED schema**, which the plan got wrong and a
unit test caught: `additionalProperties: false`, so an undeclared
top-level key throws at load. `unreachable` is a declared property of
`command.schema.json` now, pattern-validated — which is strictly stronger
than the undeclared version, because a typo fails at boot rather than at
the next lint run. `CommandDefinition.unreachableKey.test.ts` pins the
inertness: same verbs, same controller, same bound model, neither arg nor
option.

#### Arm A reads STATICS ON DISK, and never the resolver

`command-routing.md:1763` says of the **runtime affordance resolver** —
the probe behind the radial menu — *"not a gate, and it must never become
one."* That still holds. This gate boots nothing, instantiates nothing,
resolves no affordance for any target, and carries no table of which
verbs suit which targets (`:1756` refused that twice). It runs the
TypeScript scanner over every non-test `.ts` and collects every string
literal ending `.yaml` that contains `/cmd/`.

⚠ The file-wide literal scan is deliberate: `MarketStalls.ts` builds its
list by spreading `Stock.commandContributions.peers`, so a scan confined
to the initializer would read that as unconferred. The cost is that a
view path appearing anywhere in a file counts. **Residual risk, stated:**
a path assembled at runtime would be *undercounted* — reported as
unconferred when it is reachable — which fails LOUD, so the first such
entry is a finding a human adjudicates rather than a hole. The gate also
REPORTS any contributions initializer whose elements are not literals,
identifiers or spreads.

#### Arm R's five mechanisms, and the faucet/citation split

faucet-named · self-placed (`seatIn:`; `container:` retired 2026-10-15) · census-drawn
(`censusKey` + `CirculatingMixin` + a positive target, including a zone's
`stocks:` override) · parent-of-a-reachable-child · code-named.

⭐ **Code-named counts a DIRECTORY PREFIX too.** `platform/agent/Gus.ts`
holds `const ROOT = '/world/terminus/university-avenue/thing'` and places
six rows by concatenation; a full-path scan misses every one. `--list`
labels a prefix hit `prefix`, because it is the weaker evidence.

⭐⭐ **The faucet/citation split, and the case that forced it.**
`Feeder/terminus-main.yaml` names
`/world/terminus/wharfside/thing/aqueduct-house` as its `source:` — the
`ControlStructure` whose `isGenerating()` powers the city's whole feeder
tree, read live at every grid compile. And **nothing placed the house**,
so the grid cited a building that was not standing. *Being NAMED by a
field is not reachability; the field has to MINT or PLACE.* So the script
carries two enumerated lists — FAUCETS (props, cast, `outputTemplate`,
`stockLines[].itemTemplatePath`, `butcheryYield[].cut`, a working's
`oreRow`, a rack's `toolRows`, an archetype fitting's `default`, …) and
CITATIONS (`source`, `mainsRef`, `operatingLocations`, a brain's
`shelf`/`stock`/`counter`, a par line's `exemplar`, …) — each entry with
its reason, **classified from a census of every field in every content
YAML whose value is a `thing` path (54 of them), not from memory.**

⚠⚠ A path-valued field in NEITHER list is a **finding**, and the finding
quotes the disaster it prevents: `populates: → props:/cast:` cost
`check-template-census` **322 of its 462 refs while still reporting
green**, because the field it looked for no longer existed anywhere. The
only way to add a faucet is to name it.

⚠ A `__tests__` reference never counts, and a `.md` never counts. A test
that manufactures what the world lacks HIDES the lack — the only
composition of `SwimmableMixin` or `FlyableMixin` in the repo was an
integration test that built its own `SwimZoneLocation`, and it passed
nightly for three builds while no water existed in the realm and `swim`
was afforded by nobody.

#### It was seen to fail before it was trusted

§ *Four ways a census lies* demands it. `scripts/__tests__/check-reachability.test.ts`
runs all three arms over `scripts/__fixtures__/reachability/` — a
synthetic pack tree holding one of each violation class — and every one
of its 29 assertions is a **POSITIVE**: the arm FINDS it. ⚠ One finding
came from the fixtures themselves: naming a fixture file `widget.test.ts`
made vitest collect it, and `lint:test-bootstrap:verify` compares its own
walk against vitest's roster, so a fixture wearing the test suffix reads
as a real test file with no tests in it.

#### ⭐ What the burn-down looked like, and why a deletion is a smell

Of arm R's 45: **19 went on a shop shelf · 10 were placed where the world
already described them · 5 declared `exemplar` · 6 parked against a slate
· 4 resolved by `extends:` or `container:` · ONE was deleted.** The plan
nominated five for deletion and **four of those were wrong** — in each
case the row's own header said where it belonged, and three of them were
cited by a doc. A gate that produces deletions is a gate being read
carelessly: the rule that worked was *if a player would plausibly own
one it is stock; if it exists only so a doc can point at it, declare it.*

⚠ And the rule still had to meet a mechanism it did not know about: a
`Hearth` is not chattel-stampable, and a shop good must be, so the
brazier and the stove could not be stock however plainly ownable they
look. The store's own standup test is what said so.

### ⭐⭐ The tropes build's three — only a trope characterizes (2026-11)

The tropes build (see [narrative.md](./subsystems/narrative.md)) moved every hand-written
characterization onto trope rows a roster pack ships, and these three make
the old way unwriteable.

| gate | what it counts | at landing | ceiling |
|---|---|---|---|
| `lint:characterization` | AST, kernel + pack `source/`: `.imprintFromTrope(` outside `NarrativeLogic`; `RenownApi.append(` outside `NarrativeLogic`/`RenownLogic`/`TestHarnessLogic`; `.adjustRegard(`/`.setRegard(` outside `NarrativeLogic` and the belief store; and, as data, `verb: regard` dialogue effects in content rows | 0 · 0 · **2** (the named residuals: `DialogueConversation`'s `regard` effect — the lounge and Katie, until the cast's motives; `Bonded`'s hand-fed bond — mechanics, not a reading) · **16** rows (the lounge's 15, Katie's 1) | the same — may only fall |
| `lint:discipline-by-name` | AST: `.creditDeed(`/`.creditSignature(` calls (the legacy door); `new Exercise(` outside `Exercise.from`; an `Exercise.from` whose source names its Discipline in code (a literal, or an object literal with a literal `discipline`, or the in-file initializer of one); the files building an Exercise from a definition | **91** · 0 · 0 · **13** files | the first falls with the build-2 sweep; a new `Exercise.from` file is a new definition family, said in its commit |
| `lint:tropes` | every `trope` and `beat` document parses through the catalogues' own `parse`; every plot step on a non-detected beat names a shipped beat; every `assert` effect names a shipped beat; no `pack.yaml` or `package.json` depends on `morality-commons`; every law's schedule entry names an ending by its key and pins its current digest; ⭐ every trope has endings, is filed under one of its two acts and has its wiki page (titled as it is, reading it live, folding nothing above level 1), or says `manners: true` and is under none; an ending with a plot has a key, and no two endings have one key; every `tells:` in a shipped text names a shipped trope | 28 tropes, 32 endings the game can see, 3 beats | — (a hard gate) |

⭐ **Why the third half matters.** A roster is one community's reading
(tropes slate § 3.10, the Nazi test): if a load-bearing pack could require
it, a moral opinion would be in the water supply. `lint:tropes` keeps the
roster optional by construction — a world without it characterizes nobody,
and every trade still runs.

### The identity build's three (2026-09)

Each guards a failure that is **closed and silent** — the family's
recurring shape.

- **`lint:dispositions`** — an authored `dispositions:` seed naming an
  axis that does not exist is written, read back, matched against
  nothing, and contributes to no trait position. Measured before it
  existed: **five authored valences across four rows landing nowhere.**
  It also catches an out-of-band valence, which the estimator clamps — so
  an authored 500 reads as 100 and nothing says so. ⚠ A **move**, not an
  invention: `lib/npc/tree.ts` already validated the same vocabulary for
  dialogue guards, at one seam, for one consumer.
- **`lint:identity`** — the world must agree with the prose. A proper
  name on an `Extra`; a definite article on an `Extra` (or an indefinite
  one on a nameless `Cast`); a `Cast` row instantiated twice (which
  `SingletonMixin` would turn into a *boot* failure, worse to debug); a
  dossier on an `Extra`; and ⭐⭐ **a sentient `Extra` that answers to
  nobody** — if hurting something is a crime, the victim must be
  *someone*.
  ⭐ The rung is resolved **from the class FILE**, not from a list: a
  row's `class:` resolves through `classFileOf` and its `extends`
  expression is walked through its own imports until `CastMixin` turns
  up. So a combination written tomorrow is covered the day it is written.
  ⚠ The first draft used `cls.endsWith('/Cast')` and silently missed
  every pack-owned character class — five people the census counted as
  not existing.
- **`lint:dossiers`** — ⭐ **assert-vs-derive.** `Competence.seedRunFor`
  is run for real and its fold compared to the author's `asserting:`.
  This is the only thing stopping a dossier drifting back into a stat
  sheet, because *a declared value cannot disagree with itself and a
  seeded history can*. Also: a dossier with no `archetype:` (the stamp is
  **unrecoverable later**), an unknown Discipline, a band outside its
  vocabulary, and a **census-then-ratchet** on dossier-less `Cast` rows —
  censused at 33, driven to **0** by the content pass in the same build.

  ⭐⭐ **Rule 6 — assert-vs-REQUIRE** (agent-coordination, 2026-10-01).
  Beside rule 4's *is the written band derivable*, this asks the other
  direction: **is the trade this person is actually put to work at a trade
  they claim anything in?** The source is **seats, and only seats** — every
  house's `positions` × `rosterSlots`, so an assignee inherits its seat's
  `fulfills` list. A seat is the house's promise to a patron that this
  person can do the work, and `isFulfilling` → `canMake` → `seededBandFor`
  is that promise tested against **the dossier alone** (claim rows only,
  unsuppressed — a deed cannot stand in for it). Exact keys, never through
  `specializes`: `seededBandFor` folds the rows for the key it is handed, so
  a parent claim is not a child claim and the reverse is equally false.

  ⚠ **Not brains**, though the first cut read them and found ten more rows.
  A brain's `static discipline` is the channel its act *credits*, not a band
  its act requires, and every pack path that does read a band reads
  `competenceBandFor` — the whole Transcript, deeds included — so a brain
  with no seeded claim still works and still earns. Reading them would have
  flagged a **farm dog** for claiming no stockmanship.

  Censused at **3** and fixed to **0** in the same build: the distilling
  yard's only hand held a seat fulfilling `[distilling, fermenting]` and
  asserted *no fermenting claim at all*, so its floor could never crush a
  wash; Quist's farm promised `cooking` and the mill promised `baking` off
  holders who claimed neither. ⭐ Each one read as **a staffed seat** from
  every direction except the only one that mattered. `lint:menu-staff` is
  the same omission seen from the offer side, and fixing these three
  dropped its shortfall from **11 to 3**.

⚠ `lint:dossiers` deliberately does **not** fold renown: its derive is
not a pure function of its seeds (AppSettings' value function, the Emote
documents' valences, the world clock), so the build-time fold that makes
the competence check worth having is unavailable. Vocabulary is checked
here; the arithmetic at seed time, where `RenownApi.seedTo` writes
nothing at all if it cannot reach the band.

⭐ `composesMixin` / `classPathOfFile` live in `scripts/pack-roots.ts` —
the family's shared reader — because both new gates need to answer *does
this class compose X?* from the class file.

### `lint:ground` — what is every room standing on? (2026-09)

Two lists and five clauses (`scripts/check-ground.ts`).

**List 1** (`--report`) is derived: every one of the **139 Location rows**
and how its ground is decided — an authored floor row, a `floor:` spec on
the room, `noDefaultFloor`, or the default floor resolving its own material.
⚠ Rung 3 of that ladder, *the ground beneath*, cannot be resolved
statically: it needs a zone-citation walk and a seed off the covering
Locality's address, both runtime facts. So an on-grade default reads
`default:on-grade` — *a `GroundSource` answers this, or the outdoor dial
does* — and the drive is what reads them out loud.

⭐ **The Location count is 139, not 184.** The plan's opening figure counted
`/platform/idea/place/*` ZONE rows with the rooms. 139 Locations + 57
zones.

**List 2** is hand-curated, and the docblock states the inclusion test so it
can be argued with: *the prose names a floor material or construction, and
the room authors neither.* 28 entries, against **66** the `--seed` heuristic
proposed. What curation removed is the interesting part — idiom (*"rooms let
by the floor"*), similes (*"a ledger the size of a paving slab"*), **a trade
FLOOR being a room and not a ground** (six goods-yards rows are *named*
`…/place/floor`), other things made of boards (bulletin boards, a price
board, boards over a shaft), dust and sawdust, a detail's own floor, and
⭐ rooms this build now ANSWERS (the mine's workings read their host rock
through rung 3; that is the mechanism working, not a debt).

⚠ Coverings — rugs, carpets, matting — are deliberately **excluded**, with
their own seam on the field-substrate slate. A covering is not what a floor
IS, and listing them would make one meter measure two debts.

**The clauses.** (a) the list may fall and never rise; (b) every listed path
is a real Location row, so the list cannot fill with ghosts; ⭐ (c) **a
listed row that now authors a floor FAILS** — the debt is paid, so delete
the line and lower the ceiling, and the gate refuses to let the credit go
unrecorded, which is what makes the meter move; (d) every row whose `class:`
composes `FloorMixin` carries **both** `ground` and `floor` in its own
`keywords:` (the abstract `/stuff/thing/floor` kind is skipped: it is no
floor anybody sits on, and each row extending it says the words); (e) every Location class overriding `onCreate` chains
`super.onCreate`.

⚠⚠ Clause (d) is not tidiness, and it found three shipped rows on its first
run. The MQL scope walk pools a thing's own `getKeywords()`, and
`DetailedMixin.getKeywords` folds in a detail by its id `[<its id>]` and **never** its authored
keyword list — so a floor's `details.floor.keywords: [ground]` is dead text.
`weeping-floor` authored `[flagstones, wet]` and was therefore a floor
nothing could sit on or look at. `FloorMixin` unions both words onto the
class so the failure is impossible; this clause makes every row say them out
loud as well, so a row reads honestly on its own.

⭐ Clause (e) exists because `onCreate`'s default is a
**non-chaining** no-op: an override that forgets `super` silently leaves its
rooms floorless and nothing else goes wrong. Six of the Location family's
overrides had no `super` call before the ground build. The kernel's roster
test covers the kernel's classes; a pack's cannot be imported by a kernel
test, so the gate covers those. ⚠ Its first draft asked *does the FILE
mention `Location`?* and flagged `CommandGiver`, `CardRegistry` and a wall-screen class,
none of which is a room — the honest test is the class walk
(`composesMixin(classPath, 'Location')`).

### `lint:completion-this` — a completion must not call its controller (2026-10)

A controller is one clone per execution, destructed in `_executeOne`'s
`finally` the moment `execute` returns — while the engagement it started
is still pending. A completion calling `this.<method>` runs on a dead
proxy and does **nothing, silently**: the scene plays and the world is
unchanged. Learned and written down three times (the mining acts, the
smelt, `WorkedActController`), found a fourth time by the cleanliness
drive: over the wire `wear` had never put anything on. The gate counts
`onComplete:` closures that mention `this.` (comments stripped) in every
kernel and pack controller; ceiling = the census (8), may only fall. The
fix is to resolve what the completion needs before engaging, or call a
module function or a `static`.

⚠⚠ **It read one FORM, and three completions hid in the others**
(controller-liquidity W0, 2026-11-09). The regex matched only the inline
block-bodied `onComplete: (…) => {`, so a hoisted `const onComplete = () =>
this.x()` passed as `onComplete,` (`SearchController` — a timed `search`
never resolved and never recorded `searched`), the same passed as
`onComplete: <name>` (`TeleportController` — an engaged anchored cast never
arrived) and a completion passed in as a PARAMETER (`TransfuseController.
runOrEngage(…, () => { this.credit(); … })` — the blood moved and nothing
else happened) all sat at a green 0. The gate is an AST walk now (D12): the
inline closure (block or expression), the method shorthand, a named
reference resolved to its `const`/`function` in the same file, a parameter
resolved to the arrow every caller in the file passes at that position, and
a bound `this.<method>` reference — over `onComplete`, `onRefused` and
`onDone`. The three sites became `protected static` word methods reached
through `this.constructor` (so a worded replacement's override still runs),
and the ceiling stayed **0**. ⭐ The convention: *word methods are
`protected static`; a completion closes over values and the class, never
over `this`.*

### The controller-liquidity censuses (2026-11-09)

Opened at W0 of controller-liquidity on the tree it lands on (up to date
with `origin/master`), each from the `check-controller-functions` template
with a fixture test that sees it FAIL. Census, then ratchet.

| gate | what it counts | W0 ceiling | falls in | at merge |
|---|---|---|---|---|
| `lint:greedy-object` | `greedy: true` on a `type: object\|objects` arg, top level and in every subcommand stanza, across `commandViews()` (prose `type: string` greedy is NOT counted — it stays) | **133** (107 object + 26 objects, 93 views) | W5 | **0**, and the schema refuses the key (`command.schema.json`'s `if greedy then type: string`) — a hard invariant |
| `lint:multi-act` | one finding per controller module (bases included) showing (a) a `switch`/comparison on `model.subcommand`, (b) a dispatch on a positional's typed word (`switch (model.x)` with word cases, `model.x[.raw] === '…'`), or (c) ≥ 2 `if` arms that test one target by `MixinApi.isX`/`instanceof` and then call DIFFERENT mutators on it (a read — `get`/`is`/`has`/`can`/`describe`/… — is input, not an act) | **41** (subcommand 15 · arg-word 6 · target-kind 22, two modules showing two; the survey's 75 is a reading classifier's, this a syntax census) | W7–W13 | **6**; the `subcommand` arm **0**. ⚠ W14 corrected the classifier: `''` is a presence test, not a word (Read/Tear/WriteOn, −3). Each remaining site is one act, named in the gate's header |
| `lint:controller-gates` | in a controller (comments stripped): `AccessApi.can*` · `CompactApi.holdsOffice` · `AppApi.seatFor` · `.isAudienceMemberOf` · `.isFulfilling` · `.opensFor` · `.considerApplicant` · `.mayMove` · `.mayKeep` · `getOwner() !== … getPlayerId()` — a permission decided in a controller. The view's `requires*` validators are not counted | **44** (`AccessApi.can*` 28) | W3 | **10** — every one a verb's door onto a primitive the world must call ungated (the author verbs, `title subdivide`/`transfer`, `broadcast`), named in the gate's header |
| `lint:lineage-keys` | AST over all mud code: a zero-arg `getTemplatePath()` as the VALUE (through `??`/`\|\|`/a conditional/`await`) of a property, variable or assignment whose name is a person-word (`holder · maker · owner · member · party · receiver · recipient · by · author · keeper` as the whole name or its first/last camelCase word), or compared with one. An identity-first fallback (`getIdentityPath() ?? getTemplatePath()`) and a template path passed INTO a lookup are not counted; structural reads are exempted in the script with a reason each (FloorplanWarren · ShipWarren plan owners, `LotGateExit.holderPath`, a business/publisher party, a diagnostic label) | **7** | W3 | **0** (a hard invariant) |
| `lint:completion-this` (extended) | every form a completion can be written in (above) | **0** | — | **0** |

⚠ **What `lint:lineage-keys` cannot see**, said here so nobody reads its
zero as the disease cured: a template path passed POSITIONALLY into a
person slot (`CraftingLogic`'s `maker.getTemplatePath()` argument,
`MineWarren.promote(cell, giver.getTemplatePath())`), returned from a
helper (`PartyControllerBase`, `DriftController`), or held under a
non-person name (`referent`, `tplPath`). Those are D11's confirmed list and
W3 switches them by hand; `MineWarren` taking a `ParcelOwner` puts the
mining pair where `lint:person-keys` sees them.

### The size-and-carrying censuses (2026-11-11 → 2026-11-12)

Opened at W0 of size and carrying, both **syntax-only** (a type-checked
`ts.Program` over the kernel and every pack costs ~95 s, so each
classifier is a heuristic checked against a hand-kept truth), both driven
to **0** by the build and held there. See [carrying.md](./subsystems/carrying.md).

| gate | what it counts | W0 ceiling | at merge |
|---|---|---|---|
| ~~`lint:body-moves`~~ — **retired W8, 2026-11-12: `move` is the receiving act** | was every `ContainmentApi.move(item, dest)` whose destination may be a body, kept so each could be ported to `Carrying.receive`. With `move` honest — a body places what arrives (`Container.arrivalFor`) or `move` throws naming why — there is nothing to port and nothing a gate could count; the script and its roster are deleted | **101** (made 38 · handed 20 · granted 16 · inherit 27) | **0** at W5; **retired** at W8 |
| `lint:perceived-surfaces` (`scripts/check-perceived-surfaces.ts`) | a *unit* (a named function/method, or a subscribable field's `read(stuff, viewer)`) with a **source** (`MqlApi.resolveOne/Many` not in system mode, `.getContents(` / `.getDeepContents(` / `.getAllOccupants(` / `.wornStack(` / `.getPlaced(`) and a **sink** (`promptMqlObject/Many`, `MessageApi.scene(`/`.toSelf(`, `CardApi.open(`, `onEnvelope(`, `projectStuffInto(`; in the binder and the script interpreter a `return` in a unit whose source is MQL; any subscribable `read`) and no `perceived(`/`perceives(` call in the unit (or one hop into a same-module function that makes one). Roots: every controller module, `lib/command/**`, `CommandLogic`, `lib/script/**`, `CardRegistry`, `MqlSubscriptionRegistry`, every subscribable `read` | **32** | **0** at W3, by fixing every surface plus two rule corrections, no allowlist |

⭐ **What they protect.** `lint:perceived-surfaces` is the other half of
*MQL names, acts observe*: MQL resolves the same things for every viewer,
so every place a list reaches a person must ask `PerceptionApi.perceived` —
a surface that forgets is a leak of a covered pocket, a concealed trap or a
stranger's inner pocket.

⭐ **Why `lint:body-moves` retired rather than ratcheted** (W8, owner
review): a census is the right tool while there is something to port TO.
It counted the moves onto a body so each could be ported to
`Carrying.receive` — a synonym for `move`. The owner struck the synonym
(*"every time you invent a synonym for `move()` you're making it harder for
everyone else in the game"*): a body is a destination that places what
arrives, and a body with no honest place makes `move` throw. A direct
`move` onto a body is now the way on, so the census had nothing left to
count — the run-time throw (named, with what the hands hold and what was
tried) is the backstop it used to be the blind spot of.

### `lint:carry-moves` — `move` is the only call onto a body (2026-11-15)

`scripts/check-carry-moves.ts`, ceilings **0 / 0** (size and carrying
W10i). The owner retired `Carrying.directMove` — the one way around a
carrier's routing — and with it the shape every handed site had grown:
`isCarrying(x) ? x.directMove(item) : ContainmentApi.move(item, x)`, a
second movement rule chosen by what the destination is. The gate counts
(1) any `directMove` identifier and (2) an `if`, ternary, `&&` or `||`
whose condition asks `isCarrying(X)` and whose arm moves onto that same
`X` (`ContainmentApi.move|forceMove(…, X)`). A question is not counted —
`isCarrying(x) ? x.wouldSetDown(item) : null`, `if (!isCarrying(a))
return …` — nor a carrier-only branch that moves somewhere else. Its first
run found one site the sweep had missed (`returnBorrowed` re-asking a
body it had already found by `isCarrying`). See
[carrying.md](./subsystems/carrying.md).

### `lint:data-ideas` — metadata is a Document, not an Idea (2026-11-16)

`scripts/check-data-ideas.ts`, ceiling **13** (size and carrying W10k).
It mechanizes [review-questions.md](./review-questions.md) **P10**: the
size and carrying build shipped `Form` as a `SingletonMixin(Idea)` with
five rows, right after the documents build had converted that pattern
away (document-store.md § *Idea or document*), and it cost a
`lint:boundary-roles` rise and a load-on-use workaround before W10j
retired it. The gate counts every class on an `idea/` branch (the kernel's
`platform/idea/**` and `world/**/idea/**`, every pack's `source/**/idea/**`)
that reaches `lib/stuff/Idea` and is **data-only**: neither its own body
nor any class or mixin factory it composes on the way to `Idea` has a
lifecycle hook (`on*`/`can*`/`pre*`/`post*`/`around*`, a static block), an
`async` method or `await`, a value reference to an `*Api` or `*Logic`, or a
timer. Fields, `fieldMeta`, accessors, `get*`/`set*` methods and pure
computation over the class's own fields are data — a document's value class
holds those just as well. Out by construction: controllers (`cmd/`),
logic singletons (`api/`, `*Logic`, anything reaching `ApiLogic`) and the
catalogues and registries that serve documents.

⚠ Syntax only, so the test's third limb (*could it be a link in a query
chain?*) is invisible to it, and a direct call on another Stuff reads as
computation. That makes it a **census of candidates**, not a verdict:
Discipline, Spell and Corpo stay Ideas by limb 3 (document-store.md) and are
counted anyway. `--report` names all thirteen; each is a candidate for a
document conversion to be argued by the test, and each conversion lowers
the ceiling. A new data-only Idea class fails — it is a document kind, or
it has the behavior that makes it an Idea. The fixture test plants the
retired `Form` and sees it counted.

### `lint:view-keys` — the command def predicts everything (2026-11-16)

`scripts/check-view-keys.ts`, ceiling **59 keys, pinned by name** (size
and carrying W10k). It mechanizes review-questions.md **P9**: the
`readies:` view field made the dispatcher put away what you held and draw
a tool before the controller ran — nothing in the def or `help` said so,
and it was retired. `command.schema.json` is `additionalProperties: false`
at every surface, so its key list IS everything a def can say. The gate
reads the `properties` of the four surfaces — the view (17), a
subcommand (7), an arg (`$defs/positional`, 18) and an option
(`$defs/option`, which `payload:` shares, 17) — against
`PINNED_VIEW_KEYS`, each key with one line on what it does to the command.
A key the pin does not name **fails** until it is added with its line in a
reviewed change (ask P9 first: a convenience is the player's — an option,
an arg type, a verb, an alias — never a dispatcher flag). A key the schema
dropped **passes** with a note to drop it from the pin. ⭐ The ratchet is by
name, not by count: a count would let one key be swapped for another
unseen.

### The failure-model gates — silence, counted (2026-11-18)

Five gates from the failure-model build (ceilings measured on the tree it merges into, master's navigation-server and call-security-performance included; [response-envelope.md §
`refused`](./subsystems/response-envelope.md)). Four are censuses at
today's count; one is clean at zero. Each reads syntax only (the TypeScript
AST) over the kernel and every pack `source/`, tests excluded.

| gate | counts | first ceiling |
|---|---|---|
| `lint:reason-rows` | ⛔ hard at 0: a literal `new Refusal('<code>'` with no row, or a literal fact its row does not declare · (i) distinct `reason: '<code>'` literals with no row · (ii) legacy wordings — `controller-rejected` literals plus worded `refuse(context, topic, line, reason)` calls | 0 · 969 · 579 |
| `lint:content-refs` | across every pack at once: a recipe band that is not a band, an `outputMaterial` no pack ships, an `on <reason>` in a shipped script with no row | 0 |
| `lint:silent-catch` | a `catch` whose block neither throws, reports (`reportFailure`, `DiagnosticApi.record`, `.refuse(`), answers a refusal, nor says `@quiet <why>` | 1022 |
| `lint:floating-promises` | a `void <call>` whose promise has no rejection handler (`.catch`, a two-argument `.then`, `runRootGuarded`) | 182 |
| `lint:act-nulls` | a `return null` from a function returning `…Refusal`/`…Plan`/`…Answer`/`…Outcome`/`…Choices` or `null`, or from a `resolve<X>` method outside `api/mql`, whose TSDoc does not say `@nothing <why>` | 172 |

⭐ The compiler used to be the census of *every refusal has words* (an
exhaustive wording `switch` per controller). A migrated controller has no
switch — it passes the answer on — so `lint:reason-rows` is that census now.
⚠ `lint:floating-promises` cannot see a promise dropped with NO `void`;
that needs types, and a typed lint is a deferred seam.

### The call-security pass gates — who is acting, counted (2026-11-19)

- **`lint:actor-claims`** — a function that hands one of its parameters to
  a permission predicate as the ACTOR (the first parameter-rooted argument;
  the receiver of `isFulfilling`/`isOnShiftFor`) without first calling
  `AccessApi.requireActor` on it. The vocabulary is `lint:controller-gates`'
  `GATE_PATTERNS` (read, not copied) plus the pass's survey. Predicates
  (`can…`/`may…`, a declared `boolean`) and brains are not counted. Opened
  at **49**, driven to **0** in one build, held at 0; the output also
  publishes how many protective methods check their actor. ⚠ Blind to a
  hand-rolled comparison no predicate names — name the predicate.
- **`lint:world-reads`** — every call site of `AccessApi.asWorld(system,
  read)` (privacy-holes D4), the logic tier's one door for running a gated
  read as the named system. Each is a reviewed change: the closure is the
  read and nothing else, and only a derived fact (a count, a boolean, a
  band in a contest) leaves it, never the rows. Kernel and pack `source/`,
  tests excluded. Opened at **0** (W0); each later site raises the ceiling
  in the wave that adds it, by name. **11** at merge: the papers append,
  the house's ledger probe, a borrower's purchase count, a recovered note,
  escheat, the Compact lock, the conviction weight, the test harness's
  reception count, the combat band snapshot, `EmploymentApi.workingBand`
  (the tariff's hand and an applicant — a thing and a mixin cannot
  elevate, so they ask the logic) and `LocomotionApi.waterBand` (a body's
  own swim bands, warmed inside a stranger's act). The roster with each
  site's audit is the gate's own header.
- **`lint:record-reads`** — a pack does not read the private records
  around the gate (privacy-holes D10). Across every pack `source/`, counts
  value uses of `PersistApi` and `X.find…` on the fourteen private record
  modules the gate lists itself (ledger, balances, contracts and their
  events, the four standing logs, stakes, chronicles, transcripts, ballots,
  votes, stored documents). Kernel code is held by review and by
  `PersistApi`'s class policy. Ceiling **1** — `trade-medicine
  BankReading`'s raw chronicle query, which wants a kernel read
  (api-normalization-slate Part 8).
- **`lint:compellable`** — both keys of a command another body's code may
  ask a body to run: every `compellable: consent` view names a controller
  that declares `static compellable = true`, and every such class is named;
  no declaring controller under `social · governance · banking · employment
  · work · system · author · shell · stream · charactergen` (the never-list:
  speech, conferral, membership, money given, verbs that run others); and a
  ratchet on the declaring classes, **1** (`title buy`).

### ⭐⭐ `lint:hand-matchers` — one naming rule (naming overhaul, 2026-11-21)

A player's words name a thing by ONE rule: `GrammarApi`'s keyword tiers,
reached through MQL for runtime Stuff and through `GrammarApi.nameAmong` for
everything else (a quay in a book, a list label, a reading channel, an
offer not yet made). Every hand-rolled matcher is a second rule that
disagrees somewhere — `the` stripped here and not there, `plant` finding
`implant`, a plural one verb hears and the next does not.

`check-hand-matchers.ts` counts four shapes per named function, over the
kernel's `lib/` and `platform/` (controllers included) and every pack's
`source/` — never `api/grammar.ts` or `api/mql/**`: **article strips**,
**hand compares** (a lowered word compared against names, keywords,
labels), **duration parses** (a unit-word regex or word table outside
`CommandDefinition`), and **word-keyed indexes** (`map.set(word.toLowerCase(), …)`).
Pinned at C0: **36 · 92 · 6 · 14**. The naming-overhaul waves lower them;
C7 sets every one to zero.

⭐ **The undercount guard** (§ Four ways a census lies): `MUST_FIND` names
twelve grounding sites the census must find by name, and the gate fails
when it is blind to one. The first draft missed `SpellCatalogue`'s index
(the key reached the map through a variable) and the Interpreter's
`(s|m|h|d)` short form; both widened the rule. Its second draft overcounted
(`getKeywords`' dedup `.has`, a calendar's `{day}` placeholder), and those
were cut — **an index is BUILT by a write**, and a parse reads digits.

**Exemptions are a reviewed table** in the script (file + symbol + why):
hail's matchers (signaling-slate), `help search` and `who --country`
(a search is not a name), the stream verbs' wall-clock parser. Never an
`@internal`.

`lint:controller-resolution` gained the controller half the same day:
**raw re-reads** and **via reads off the declared facets** plus lowered model
words. ⭐ Both measure RE-RESOLUTION in the controller — a `.raw` lowered,
compared or tested here; an undeclared facet read off a bound arg's `.via` —
never the words handed to the object's own naming method (D-C4) or a whole
`.via` handed on. **All six counts reached 0 at C7 (2026-11-22)** and hold
there; the census is now a hard line. Its exemptions are tables in the two
scripts, each with its reason: the keyword substrate, parsers, name
validation, prepositions, the binder, uniqueness indexes, hail, searches,
emote verb keys, and contacts' offline fallback.

### `lint:get-or-create` — `singleton` already does it (2026-09)

⭐ **`StuffApi.singleton(path)` IS the get-or-create** — index read
first, clone only on a miss — so a `findByTemplatePath` guard in front
of it on the same path is the same lookup written twice, and collapses
to one line.

⚠⚠ Worth a gate rather than a note because it is not merely redundant.
Both helpers throw on a duplicate row, so in the `try`-wrapped form the
pre-check's throw ESCAPES while the `try` catches only the second call:
the fault a reader most needs to see takes the unhandled path. And the
accompanying `catch { return null }` makes an unresolvable row
indistinguishable from the ordinary empty answer — *tolerate, but never
silently*.

⭐⭐ **The spread is the lesson.** One site wrote it believing the sync
hit was an optimization `singleton` did not do; twelve more copied it
across the kernel and five packs, several citing the previous site as
precedent *in their own comments*. A mistaken comment is the most
portable thing in a codebase — it travels further than the code it
explains, because the next author reads the reason and trusts it.
Thirteen sites, no test ever failed.

⚠⚠ **Then it UNDER-matched, which is the worse failure.** Its first run
flagged "memoized" refs, so the rule was narrowed to the form whose `if`
body is exactly `return <thatvar>;` — and the scan sweep grew fifteen
sites of `findByTemplatePath(p) ?? (await StuffApi.singleton(p))` past
it in one build, each citing the last. The memoized exemption was wrong
too: `singleton` reads the same live index, so it supersedes a cached
handle on its own. Since review (2026-10-15) the gate matches ANY
same-path pre-check before `singleton` / `singletonOrClone` inside one
scope; the only escape is leaving the scope (a sync accessor beside an
async ensure). `scripts/__tests__/check-get-or-create.test.ts` pins both
directions. ⭐ **Narrowing a gate to silence a false positive must name
what the narrowing lets through** — this one let through the commonest
form.

Ratchet at zero; thirteen swept in the commit that added it, twenty-six
more when it was widened. Full
rationale: [antipatterns.md § A resident pre-check in front of
`StuffApi.singleton()`](./antipatterns.md).

### `lint:person-keys` — a PERSON keys on `getIdentityPath()` (2026-09)

⚠⚠ **Every player Avatar shares one `templatePath`.** D17 stamps lineage
and identity separately, so a durable record keyed on the template path
does not identify one player — it identifies **every player at once**,
and the collapse is invisible to a suite because fixtures author distinct
template paths per avatar. It has cost a shared bank account and a dead
labor market (MR !251), and the metallurgy build's grounding found a
fourth: **every mining claim in the game was owned by everybody**,
because `StakeController` passed `giver.getTemplatePath()` into the
parcel register while every kernel site writing that same field passes an
identity path. The field's meaning was never in doubt; one pack simply
never got the sweep.

⭐ **A ratchet at zero, not a census** — the one offender was fixed in the
commit that added the gate, so there is no backlog and the ceiling starts
where it ends (the `check-drive-scripts` precedent).

⭐⭐ **Deliberately a literal, not a classifier.** It matches one written
shape — a `kind: 'player'` owner whose `templatePath` is fed by
`getTemplatePath()`, in either key order, comments stripped — across the
kernel and every pack `source/`. A gate that tried to decide in general
whether a given `getTemplatePath()` names a person would be wrong in both
directions and teach nobody anything; see *Three ways a census lies*
above. The broader disease, and the one open half the literal cannot see
(the maker's-mark `makerPath` fallbacks in five controllers), are
documented at
[antipatterns.md § Keying a PERSON](./antipatterns.md).

### `lint:identity-mints` — every mint names what keys on it (2026-10)

⭐⭐ `StuffApi.clone(row, …, { asIdentityPath })` is the one channel that
mints a per-instance identity, and until this gate nothing asked the
question the requirements settle (9a): *an identity exists iff the NAME
is durable* — re-derivable from inputs that outlive the instance, or
recorded somewhere durable. Concretely, **what keys on this identity?**

The closed vocabulary is `own-record | referenced | lookup | none`, and
⚠ **there is no `probe` word, by design**: a mint's own uniqueness check
cannot justify the mint it serves. The corpse mints an ordinal by asking
whether its own candidate identity is free, which is circular — so it
is marked `none`.

⭐⭐ **A census, not a shape validator.** A validator over the shapes the
tree actually uses — family-prefixed, row-prefixed, parcel-relative,
recorded-uuid, projected — would codify five improvisations and hand
every one of them a passing grade. The shapes are all legitimate on
their own terms; the mint is what gets questioned.

⭐ **The marker lives AT THE SITE** (`// identity-keyed-by: <word> —
<what>`), on the `eslint-disable -- reason` precedent, never in a table
inside the script. That is what lets a capability pack mark its own mint
with nobody editing a kernel list — the rule that *a pack must never
need a kernel list edit*, applied here. So the script reads sites and
holds no paths.

Two outcomes, and only one of them is a ratchet:

- **An unmarked mint is an ERROR**, not a count. A new mint has to
  answer the question; silence is the whole failure the gate exists for.
- **A site marked `none` is unjustified** and counted against a ceiling
  that may fall and never rise.

**First census (2026-10-04): 13 sites — 8 `own-record`, 2 `referenced`,
1 `lookup`, 2 `none`.** ⚠ The composition moved during the same build
and the count did not: A3 removed the wire body's mint (`own-record`)
and B2 added the tombstone's (`referenced`), so it reads 7 / 3 / 1 / 2
now. Worth noting because the first reading of that shift was *the
scanner mis-attributed something* — it had not, and checking which site
changed was what settled it. The ceiling is **2**: the anonymous guest
(`Login.ts`, on the login path, avoiding a throwaway template row) and
the corpse (`ConditionLogic.ts`, being retooled by the carcass chain).
⚠ Both are **named non-goals** of the build that added the gate, and
reading "unjustified" as *go and fix it* is the mistake to avoid —
unminting is per-site work for whoever owns the site, and each marker
names its destination. ⚠ `src/backend/TestHooks.ts` mints through the
same formula and is outside the scan root (the mudlib + pack `source/`,
the `check-person-keys` root); it carries a marker for the reader and is
uncounted.

⚠ **What the lint cannot see is a MIS-mark** — `referenced` with nothing
referencing it. The vocabulary being closed stops a site inventing a new
justification, but not a wrong one. Review is what catches that, which
is the marker's other job.

The runtime half is separate and louder: a class that declares
`static identityNamespace` has every mint asserted against it in the
clone pipeline. See
[identity.md § Every mint names what keys on it](./subsystems/identity.md).

### `lint:graph-walks` — one traversal, or none (2026-10)

⭐⭐ **The doctrine:** a walk over the world's shape is *machinery*, and
machinery that exists in eleven copies has eleven behaviors. The
routing build's census found eleven hand-written walks — a frontier, a
visited set and a bound each — and **four of them were order-dependent
in ways players can perceive**: all four perception walks thread one
mutable `visited` through a DFS, so neighbor order decides which room
is charged at which depth, the dB a listener hears, and the compass
direction printed with it. Nobody chose that; it is what a copy does.

The skeleton is `src/mud/lib/place/Traversal.ts`. The gate's job is
to make *"one traversal"* literal rather than aspirational, which is
the same job `lint:object-verbs` does for verbs-on-objects: it counts
frontier loops outside the skeleton, gates today's count as the
ceiling, and lets each wave drive it down.

**A function body is a walk when it contains all three:** a **frontier
that grows** (recursion, or a loop body that feeds a collection the
loop itself consumes — including the nested-loop `frontier = next`
level BFS, which is one frontier and not two loops); a **visited set**
(one identifier receiving both `.has(` and `.add(`/`.set(`); and an
**adjacency read** (`getExits`, `getObviousExits`, `obviousExitsFor`,
`getObviousNeighbors`, `.edges`, `adjacency.get`, `succ.get`,
`destinationsOf`, `neighborsOf`). Any two of the three is ordinary
code.

⚠⚠ **Both halves of that definition were paid for in false
positives**, and the three that the first run produced are pinned as
tests in `scripts/__tests__/check-graph-walks.test.ts` so a later
"tidy" cannot un-sharpen the detector:

- **a dedupe `Set` in a loop over a FIXED list is not a frontier.**
  MQL's two scope builders (`api/mql/scope-walk.ts`,
  `api/mql/resolver.ts`) iterate one room's own doors and exits with a
  `seenDoors` set and never reach a second room. The frontier has to
  *grow*.
- **an adjacency probe matching in a DOC COMMENT is prose.**
  `ParcelLogic.offlineExtent` matched `.edges` inside the sentence
  explaining why `{'edges.to': 1}` is an index. The probes read the
  AST now, never the source text.
- ⭐ The sharpening took the census from fourteen to **eleven**, which
  is exactly what the requirements' independent survey counted. **A
  ratchet set above the real count is a hole in the ratchet** — the
  three false positives were three free slots for a new walk.

⭐⭐⭐ **The ceiling is ZERO.** 11 → 9 (the graph invariants and the
grid compile) → 5 (the four perception walks) → 2 (mine air and the
forage radius) → 0 (the lane compile, and `LaneCatalogue.planRoute`
retired outright). There is no residue to enumerate, which is the
unusual part: every walk over the world's shape found a home on the
skeleton.

⭐ `Traversal.ts` itself needs no allowlist entry, and that is the
right answer rather than a lucky one — its frontier reads a
**callback**, so it fails evidence 3. What this gate counts is walks
that know about **exits and edges**, and after the migration only the
callers know that. An allowlist would have hidden a real regression:
if the skeleton ever grew a direct `getExits()` call, it *should* be
counted.

⚠ Two callers keep their own neighbor reader on purpose, and neither
is laziness: mine air reads `getExits()` — **all** of them, because a
hidden heading still has air in it — and the forage census admits a
destination that is not a `Container` (a bee flying into a room-shaped
nothing contributes no bloom but still spends a hop, at the right
distance). Routing either through the shared guards would quietly
change a number.

**Second check, no ceiling: the core's import allowlist.** The routing
core — `Traversal`, `KnowledgeGraph`, `TravelProfile`, `RoutePlan` —
may import nothing but each other, `GraphInvariants` and `MapClaim`.
⛔ Not the registry, not `PlaceNode`, not `DocumentApi`, not `StuffApi`,
nothing under `api/`. That is the **evidence firewall** made
structural: a per-player map plans over *claims*, and a module that
cannot import the index cannot consult it by accident. The map
*writer* (`Cartographer`) already had this property; the gate extends
it to the reader, because a firewall honored by the careful is not a
firewall.

⚠ `FireLogic` is deliberately absent from the census and fails
evidence 3 on its own: fire spread walks **contents** and ignition
sources, never the graph's edges. `Traversal` is generic over its node
type and a containment `neighbors` is one function away, but that is
the combustion build's decision, not this gate's.

### `lint:location-graph` — is the world's SHAPE sound, before anybody boots it? (2026-10)

⭐⭐ The worst failure in this family is a **dangling exit, which is a
boot crash**: `Exitable._applyExitSpec` → `StuffApi.singleton` →
*Template not found*, wrapped as *"failed to clone"*. An author who
learns about it from a boot crash learns it at the worst possible
moment, from a stack trace naming the framework rather than their row.
So the gate reads the ROWS ON DISK and names the row and the direction
before any process starts.

⭐ **The rules live in `lib/place/GraphInvariants.ts`, not in the
script.** `NavigationApi.checkGraph` runs the same instance value class
over the projected nodes at runtime, so a CMS save answers in the same
request. Two copies would drift — and a gate and a runtime check
disagreeing about what a dangling exit is reads as *neither* of them
being wrong.

⚠⚠ **A place is DERIVED, never listed.** A row is a place iff its
effective class extends a Location root AND composes `SingletonMixin`
(*one row IS one place*); every other location row is a **kind**, minted
many times through a warren or a programme. The walk goes through mixin
calls (`pack-roots.extendsAny`, lifted there at this second consumer),
so a pack's own room class is found. ⚠ And **place rows are not all
under a `/place/` segment** — `counting-houses/banking-hall`,
`general-store/shop-floor` predate the path pattern — so enumerating by
path infix would skip them. By class, always.

**Three errors, four questions.** The errors have no ceiling because
they are not questions: a dangling destination; the same pair declared
`bidirectional` from **both** sides (one declaration installs both, so
two install the pair twice); an edge from published content into
unpublished content. ⭐ That last runs **one way only** —
`published → unpublished` is a dangling edge waiting to happen, while
`unpublished → published` is how a draft zone attaches to the live world
when it lands.

The four questions are censused and ratcheted, because a one-way passage
is legitimate content and an author must be able to ship one. **First
run (2026-10-05): 124 places, 199 edges** — `cross-zone-one-sided` 1 ·
`unreachable-from-entrance` 13 · `asymmetric-edge` 4 ·
`destination-is-a-kind` 2, every error rule at 0. The ceilings are those
measured numbers, not padded ones: a ceiling above the real count is a
hole in the ratchet.

⚠⚠ **`unreachable-from-entrance` has false positives BY CONSTRUCTION**,
and saying so is what keeps it honest. This gate reads rows, and
**code-installed exits are not in rows** — a warren's hub exits, a
`DormDoor`, a `FloorStairExit` are wired in TypeScript — so a zone
reached only through a code-installed door reads as having no entrance.
Eleven of the thirteen are that (trade venue interiors, locality
cellars). The rule still earns its place: the count may not GROW, so a
genuinely orphaned new room shows up as a rise, and the first run's two
real findings (`market/offstage`, plus both `destination-is-a-kind`
hits) were news.

⚠ **A premise correction the first run forced.** The requirements' AC7
asks for *"a non-reciprocal bidirectional edge"* to be reported. That
shape does not exist: `bidirectional: true` means *install both sides*,
so such an edge is reciprocal by construction, and the rule written that
way flagged Duncan Hall's front doors — whose row explains in a comment
why one declaration is correct. The one-sided edge AC7 was reaching for
is `asymmetric-edge`, which is a census for the reason above.

## Domain honesty — the gates that buy a narrowing

These exist because the failure they prevent is **silent and looks
configured**.

- **`lint:does-nothing`** — materials-response legibility: no
  construction or implement that does nothing.
- **`lint:inert-weapon`** — no seeded weapon derives an inert profile.
- **`lint:act-effort`** — no engaged act that NO body can do (ceramics,
  2026-10). An act is charged its whole effort up front (`canExert`: the
  excess over the sustainable rate × the whole duration), so one whose
  excess outruns a fresh body's spendable endurance is refused "too
  tired" for everybody, however rested — and every controller test stays
  green. The ceramics drive found two (the brick table, 576 % of a
  reserve; the temper pit, 120 %). Reads every `{ effortW, durationMs }`
  literal statically — literals, consts, arithmetic, a dial by its
  default, a paced step by its base — and fails only what it can PROVE;
  a figure computed at run time is listed as unchecked (`--list`), never
  failed. The body's three figures are read from `Exerting.ts`, so a
  re-tuned exertion model moves the gate with it.
- **`lint:combat-dynamics`** — the combat engine branches on physics;
  dynamics come through hooks.
- **`lint:blessed-bands`** — composing `Blessable` obliges you to author
  it: a template whose class carries the mixin must carry a working that
  authors band variation. Before it, a cursed item could be cursed in
  name only — it reported its band, `remove curse` worked on it, and
  nothing said the axis was inert. ⭐ The only honest way to skip BUC is
  to not compose the mixin.
- **`lint:acidity`** — a material tagged `acid` authors its `acidity`.
  The tag is a word and the number is what the world reads: a glazed face
  leaches by the contents' acidity, so vitriol (tagged `acid`, no number)
  took no lead from a lead glaze, silently (ceramics review R2-B4). The
  converse is not a rule — wine is acidic without being an acid.
- **`lint:perishable`** — every row made of matter that can rot is a
  class that can rot. Perishability belongs to the **Material**, not the
  class, which argues for composing `FreshnessMixin` as widely as
  possible — and it was, first onto `ThingBase` (all 152 `Thing`
  classes) then onto `Prop`, putting five spoilage methods on the author
  surface of a rock. The answer was that a food class already existed
  (`Provision`) and four rows were on the wrong one. ⚠ **This gate is
  what buys that narrowing**: a perishable material on a class that does
  not compose the mixin would simply never rot, silently. ⚠⚠ Its textual
  class walk was blind twice over until 2026-09-06 — it read only the
  first identifier of an `extends` clause (missing a mixin-wrapped base)
  and it matched the mixin name inside COMMENTS, so every bare `Thing`
  row passed on a comment saying the mixin is deliberately NOT there. See
  [spoilage.md](./subsystems/spoilage.md).
  ⚠⚠ **And blind a third way until 2026-09-17: it could not read a PACK
  class.** A pack names its kernel base by package specifier
  (`import Provision from '@saxonberg/server/mud/platform/thing/Provision'`),
  and the walk resolved that against the file's directory — a path that
  exists nowhere — so `Loaf` read as unable to rot. It went unseen for a
  different reason: **49 rows across eight packs authored `material:`,
  a key the Hydrator never writes** (`_materialPath` is the field), so
  the loaves, the crops, the plants and the watering can had NO
  material, and a gate that reads `_materialPath` had nothing to read.
  Fixing the key is what let the gate speak, and it said three true
  things at once: the pack walk was broken; a `Crop` (root vegetables)
  was not a `Provision`; and 23 `Plant` rows are made of tissue that
  rots — which is right, and is not spoilage: a LIVING thing's tissue is
  not yet dead matter, so a class composing `GrowingMixin` is exempt by
  rule, not by list. The clock starts at the harvest, which is a `Crop`.
- **`lint:scaling`** — ⭐ **the square-cube honesty check**
  (organism-biology D12, 2026-11). Every species with a tissue-bearing
  body is read against four limits its own rows decide — bone (mass³ over
  bone share, exempt in water), diffusion (air only through tracheae or
  skin), flight (a `fly` gait over 15 kg) and heat (an endotherm under 2 g)
  — and a species over one must say what pays for it (`pays: [{ limit, by
  }]`, shown on the dossier). It counts **species over a limit with no
  payer**; ceiling **0**, met by the retrofit: its first run found the
  insect plan had never been marked an ectotherm. Never a runtime refusal.
- **`lint:anatomy`** — ⭐ **a body plan's tissue shares must sum to the
  whole body, and every share must name something real** (the butchery
  build, 2026-10-05). A `TissueComposition` states the **share of the
  whole body's mass** a tissue of a part carries, so part mass is
  `share × the instance's own mass` — which is what lets ONE plan serve a
  20 g canary and a 700 kg ox. It replaced absolute kilograms that were
  **already a lie**: the `quadruped` plan authored a 28 kg torso and a
  bullock claimed the same one as a ewe, and nothing errored because
  nothing checked — the masses fed only `partArea`, whose two readers are
  ratio-only, so the fiction was invisible by construction.
  ⚠ Shares can carry the same lie unless something adds them up: a plan
  summing to 0.6 describes a body that is 40 % nothing — every part
  under-massed, every surface fraction wrong, silent. **The setter cannot
  catch it**, because it sees one tissue at a time and fixtures author
  one-part bodies on purpose. Only a whole-row check can.
  Five clauses: **(a)** every shipped `BodyPlan` row sums to `1 ± 1e-3`;
  **(b)** every species that yields anything names a plan that resolves;
  **(c)** no yield line authors a `fraction` beside a claiming cut (two
  sources for one number); **(d/e)** every claimed tissue resolves to a
  Material row and is carried by the plan of every species claiming it.
  **Exempt:** a plan with **no tissues at all** — `sessile` is a plant,
  and zero is the honest answer there. ⚠ The exemption is for an EMPTY
  plan, not a partial one: a plan that states some tissues must state all
  of them.
  ⚠⚠ **Not a ratchet**, and the distinction is worth keeping: the sum is
  an *invariant*, not a population to burn down. There is no honest count
  of bodies that are 40 % nothing, so there is no ceiling to lower —
  compare `lint:mass` below, which caps a census. See
  [butchery.md](./subsystems/butchery.md).
- **`lint:mass`** — ⭐ **a thing made of nothing, counted and capped**
  (base-class narrowing, 2026-09-29). Every row whose class reaches
  `TangibleMixin` is matter, and mass drives carry capacity, thermal
  capacity, the fist, the tailor's girth and the haulage cost surface
  while material drives resistance, burning, rotting and worth. A row
  stating **neither** `mass` nor `_materialPath` is matter made of
  nothing, weighing nothing — and it fails closed and silent: `getMass()`
  answers 0 kg and no test anywhere says a word. Census-then-ratchet,
  **ceiling 210** today (242 at landing, 224 after the boundary build,
  210 when load-on-use round two made the bottle and potion rows author
  the glass a constructor used to set), first measured across 83 classes (`Seed` 24, `Stock` 17, `Receptacle`
  15, `SpiritBottle` 15, `Crate` 12, `Bottle` 11); writing the masses is
  content work row by row, and what the gate buys is that the number
  cannot grow while nobody has time for it.
  **Exempt:** a class that DERIVES one of the two — two do:
  `Creature.getMass()` seeding from `species → baseMass`
  (`lib/creature/Creature.ts:549`), and `CashMixin.getMass()`
  (`lib/banking/Cash.ts`, money-sweep), the pieces × the currency's coin
  weight — the Coin row states no `mass`. ⚠ The plan named `OrganismMixin` for
  that exemption and it derives nothing; the check the plan itself asked
  for came back empty, and the exemption follows the **verified**
  deriver rather than the plausible one.
  ⚠⚠ **It shipped fail-OPEN for one afternoon and the census caught it.**
  The first version reused `check-perishable`'s textual walk, which
  follows only IMPORTS out of an `extends` clause — but
  `const FooBase = AMixin(Base); class Foo extends FooBase {}` is the
  dominant shape in this tree, so the clause names a module-local
  binding and the walk stopped dead. It found **5 of 684** classes
  reaching `TangibleMixin` where the composition census finds 203, and
  reported **9** offenders instead of 242. ⭐ **A gate that counts
  offenders fails OPEN on a miss, and the same walker in
  `check-perishable` fails CLOSED** — identical defect, opposite
  consequence, which is why it survived in the older gate until a second
  consumer arrived. Both expand local `const` bases now.
  ⚠ What it cannot see: a runtime `setMass`/`setMaterial`; a body's
  MATERIAL (`Creature` derives mass and not material, so what a body is
  made of is still unstated by every creature row — the body plan's
  question, filed not gated); and whether a stated mass is RIGHT
  (0.0001 kg passes — it asks whether anybody said anything at all).
- **`lint:kept-animals`** — the kept-animal triangle closes (pets build,
  2026-09): a species dial the kernel cannot read (`handlingRange`,
  `biddability`, `feedingStyle` on a row whose class is not `Species`);
  a species a `Bonded` class is cloned with that declares no
  `biddability` (*not askable at all* — the silent default the
  cat-versus-collie difference rides on); a `feedingStyle` vessel rung
  no `Feeder` row provides (a canary that eats only from a hopper, and
  no hopper). ⚠ It follows a pack's local `const Base = Mixin(X)` and
  `@saxonberg/server/mud/…` specifiers — it first reported the collie as
  unable to bond *on the commit that gave it its bond*, because it read
  only the `extends` clause. All three directions were proved by
  breaking them.
- **`lint:world-scan`** — **you may not be handed the world.** Two
  patterns: a raw `StuffApi.getAllObjects()` enumeration (three
  sanctioned homes) and a `world:` query or `scope: world` (the owners
  named in `RegistryWideReaders`, `api/mql.ts`).
  ⚠⚠ **This gate used to point offenders AT the second pattern.** Its
  header said the fix for a hand-rolled loop was
  `MqlApi.resolveMany('world:[mixin.X]', …)`, so the scan was not drift
  — it was the documented house style, and it spread to seventeen
  sites. Inverting the guidance shipped in the same change as the
  refusal, deliberately: a gate whose rationale still recommends the
  thing it forbids gets argued away the first time it is inconvenient.
  ⭐ And the third rule the header now carries: **when an allowlist
  entry's REASON expires, the entry goes.** The water catalogue was
  allowlisted because "a capability pack cannot ship a mixin"; a pack
  gained a `lib/`, and the entry went.
- **`lint:whole-table`** — **an Api may not hand back its table**: the
  same defect from the other end, gated on the CONSUMER. A whole-table
  read (`allX()` / `getAllX()` / a bare `all()`) immediately narrowed
  with `.find`/`.filter`/`.some`/`.every`/`.flatMap`, or indexed into
  with `[0]`, says out loud that the caller wanted one thing and asked
  for all of them. Ratchet at 0; `EXEMPT` ships empty.
  ⭐ **An owner narrowing its OWN table is the fix, not the defect** —
  a `this.` receiver, or the class the file is named for, is not a
  finding. That exemption is not a loophole; it is where the keyed read
  is supposed to live. Whether a whole-table read is legitimate at all
  (does it grow with the world? is it keyed via the execution context
  rather than by an argument?) stays a review judgment, because no
  regex can make it — `BankingApi.accountsOf()` looks unkeyed and is
  not.
- **`lint:wizard-axis`** — **the wizard axis is AUTHORING TypeScript and
  nothing else** (owner, 2026-11-05). Every non-test file under the server
  `src/` and every file of every pack that names `isWizard`,
  `requiresWizard`, `isArchwizard` or `requiresArchwizard` — in code OR
  prose — is listed in `scripts/wizard-axis-allowlist.txt` with its count
  and a reason from a closed set (`axis` · `subject` · `definition` · `ux`
  · `prose`). The list only shrinks: an unlisted file, a rise, a fall and a
  vanished file all fail (the `lint:test-content` rule, with counts).
  ⭐ The one write predicate is `AccessApi.sourceWriteRefusal`; anything
  else — reload, reading, letting a room, setting a dial — is decided by
  a seat or by nothing, and a new wizard check is wrong by shape. Prose
  counts so a stale comment saying `requiresWizard` is rewritten rather
  than carried.

## Tests

- **`lint:test-seams`** — ⭐ **a test seam must be MARKED, and the mark
  must actually fire.** `@TestOnly` withholds an Api static outside a
  test environment (`SecurityApi.isTestEnvironment()`): in a normal
  runtime the body is replaced by one that *refuses and explains*. Two
  structural
  ceilings at **0**, both of which fail silently without the gate:
  a `@TestOnly` on a class with **no `decorateApiClass` tail** records a
  name nothing ever reads — the decorator is present, the review reads
  as settled, and the method is fully live in production (the
  substitution cannot live in the decorator: `__decorate` re-defines the
  property after every method decorator runs); and a `@TestOnly` on an
  **instance member** throws only when the class is imported, which a
  test path may never do. ⚠ The gate is a regex and has mis-matched
  both ways — reading the bare substring flagged the files whose
  *comments explain* the marker, then requiring an exact line stopped
  seeing the only real use the moment it took an argument, reporting
  **"0 marked ✔"**. The backstop is a runtime assertion in
  `TestOnly.test.ts`, not a tighter regex. ⭐ It also prints a **census** of Api statics that are
  test-only *by name* (`_*ForTest`/`_*ForTesting`) and not yet marked —
  41 today, the worklist for the sweep that generalizes the decorator.
  ⚠ The census is deliberately **not** ratcheted: test seams grow with
  features, so a ceiling there would refuse an author for legitimately
  adding one. Added by the taps build, on review of
  `WorldClockApi.advance` — a global, irreversible clock jump that
  shipped documented as an in-world authoring capability, because
  nothing in its shape or its name said *test*.
- **`lint:test-bootstrap`** — anything touching the wired runtime
  imports `test-bootstrap`. Fails only in the cheap direction; a
  redundant import is free because the bootstrap is once-guarded.
- **`lint:test-bootstrap:verify`** — …and that the gate can *see* every
  file vitest runs. Scanning only `*.test.ts` silently missed two
  `.test.js` files, and the check meant to catch that was itself
  filtered through `grep test.ts` — so it confirmed the undercount
  instead of exposing it. This asks vitest directly, unfiltered, across
  **every** config: the server's two **and each capability pack's own**.
  ⚠ It asked only the server's two until 2026-09-03, so all 80 pack test
  files read as phantoms and the gate failed on master — while those
  suites were running and passing the whole time (a pack ships its own
  `vitest.config.ts` + `test` script; root `pnpm -r test` runs them).
  The walk side had always read `packSources()`; now both sides do.
- **`lint:test-content`** — kernel tests naming shipped content
  (`/world/<locality>`) are a **shrinking allowlist**: a listed one
  warns, a new one fails, and a listed path that no longer offends is
  stale and fails too.
- **`lint:wire-content`** — ⭐ the same rule for the **wire drives**, as a
  census-then-ratchet (test-world-lifecycle, 2026-11). A drive proves a
  system whatever the world holds, so it stands in the suite's own scaffold
  (`/world/testbed`, the test-only `test-fixtures` pack) and names no
  locality and no firm. The census counts every file under
  `packages/wire/tests`, `packages/content/*/wire` and the harness whose
  CODE (comments stripped) names `/world/<x>` other than `testbed`, or
  `/corpo/<x>`. **120 at the census, 110 after the migrations, 112 after the master merge brought two pack drives written before the gate reached master, 113 when the navigation card's drive (written the same way) merged — owner, 2026-11-22**; the ceiling may fall, never rise,
  and build 2 takes it to zero. A file at zero stays there for free —
  naming a locality in it raises the count. ⭐ A second check at **0**:
  a test file that carries its own restart (imports the runner's
  `bootOwnedWorld`/`stopOwnedWorld`, or names `dev-preflight`). The 18
  copies it replaced killed the world two seconds after asking it to
  stop, before its shutdown save; `restartWorld()` waits. A separate
  script from `lint:test-content` because that one is an allowlist of
  kernel unit tests and this one is a count.
- **`lint:clock-scale`** — ⭐ **is this on the world clock, or on real
  seconds?** (one-clock, 2026-12; pace-slate § 6 item 1, narrowed by § 5a
  to that one question). The scale moved from 12× to 4.25×, and nothing
  but the clock may assume its value. Everything runs on the world clock
  unless it reads the scale to get off it, so the readers of the scale
  **are** the census of what runs on real seconds. Three rules, comments
  stripped: (1) production code (kernel and every pack's `source/`) reads
  `getScale()` only in the clock's three files and `TimeReading` —
  ceiling **0** elsewhere; (2) the production callers of
  `toRealSeconds`/`toGameSeconds` are a **list in the gate**, each file
  with its count and its reason — a new file or a higher count is a new
  real-time duration, a reviewed change (**16** sites in 14 files at the
  W1 census, **19** in 17 after the one-clock build: + the clock app's
  two and its entry's one (W6), + the per-game-year rate wording in
  `Terms` (W3), − one of Respiration's two, its rescue window having
  moved to game seconds (W3)); (3) in tests (server and pack `__tests__`, the wire drives and
  harness) no `SCALE = 12`-shaped literal and none of the 12-based
  conversion shapes W1 removed (`(x / 12) * 1000`, `(x * 1000) / 12`) —
  ceiling **0** — and `setScale(` outside the clock's own tests at a
  falling file count (**32**, every one `setScale(1)`, plan D1). ⚠ A raw
  real-millisecond literal handed to a now-provider is just a number to a
  regex; W1 converted those by hand and proved it by running the
  converted suites at 4.25×. The file-by-file census of what was tuned at
  12× is prose in [time.md](./subsystems/time.md), not a gate.

---

### `lint:light-sources` — every room's light has a NAMED SOURCE (2026-09)

⭐⭐ The envelope build's light half. Before it, a room's ambient light
was **a number somebody typed**: 84 of 195 rows authored one, 111 did
not, and neither group had a reason — the university-avenue crossing,
the market square, the terminal hall and the general store's shop floor
authored nothing and were therefore **pitch black at noon**.

The rule is `S2`: *every room's light has a source a player can point
at* — the sky, something lit in the room, or spill through an open
boundary. A room with none of the three is dark, and that is correct
rather than a bug.

⭐ So the gate is **not a census of light** — the common case is derived
and needs no row. It is a **census of EXCEPTIONS**, and every exception
is a line somebody had to write in the script. Eight clauses; the debt
list (`UNDECLARED_INTERIOR_AMBIENT`) opened at **50** and reached
**zero** in the same build.

Two clauses paid for the gate on their first runs:

- **(g)** — a furnace row must author `lit:`, because
  `BurnerMixin.lit` defaults **true**. It found four rows relying on
  that default, and **two of them shipped lit against their own prose**
  (*"the firebox swept and ready"*) and their own class docstring
  (*"lit with `ignite`"*). Nothing observable depended on it — they
  carry no fuel reserve, and every consumer of `isLit()` also asks
  `fuelRemaining() > 0` — which is exactly why it survived the whole of
  the distilling build's life.
- **(e)** — ⭐⭐ **no lamp OBJECT anywhere**, in the kernel or any pack
  `source/`. The town's lamps are a property of the street; the gate is
  what keeps that decision from quietly eroding into forty-one minted
  fuel reserves.
- **(h)** — ⛔⛔ a burner row must carry **a fuel path and a power**
  (the fire build, 2026-10). `maxBurnPowerW` and `fuelCapacityKg` both
  default to **0**, which is not dangerous — it is **inert**, and that
  is worse: an inert object reads as fine in every test and is dead in a
  player's hands. A fuel path is an authored `fuelBed` (a torch, which
  IS its fuel), a `fuelCapacityKg` a `stoke` can fill, or an
  `interiorBulk` interior a `fill` can pour into (`Lamp.fuelSlot()`
  answers with the last).
  ⚠ **It shipped twice in one week**, which is the argument for the
  clause: the general store's LANTERN (no bed, no slot, no tank) and —
  independently, arriving from master — the chandlery CANDLE, carrying
  the retired `reserves: { fuel: … }` instead. Both were lights for
  sale, on a shelf, that could never be lit, and both were found by a
  LIVE browser pass rather than by a test.
  ⭐ Census first: 24 burner rows, **23 already compliant**, so the
  clause lands as a **ratchet at zero** rather than a burn-down. One
  declared exemption (`NO_FUEL_OF_ITS_OWN`): the worked flame, whose
  power comes from the caster and which carries no matter at all — ⚠ and
  which is NOT exempt from the physics, since it still spends the room's
  air and still smothers in a sealed cellar.
  ⭐ The pair is worth reading together: **(g)** catches a default that
  is *wrong*, **(h)** catches two that are *empty*.
  ⭐ (thing-rows W5) Both judge MINTED rows: a kind (`abstract: true`,
  the `lantern` kind) is skipped and its children are judged on their
  effective data. And (h) reads the class's own `maxBurnPowerW`
  initializer when the row states none (`Lamp` burns at 300 W) — so the
  initializer must be a literal for the gate to see it.
- **(i)** — ⭐ a place **the sky lights** (`derived:sky` or
  `declared:sky`) states no `ambientColorTemperature` of its own (the
  place-rows build, 2026-12-01). Daylight's color is the realm's, one
  setting (`light.sky.colorK`), and the place answers it whatever the row
  typed — so a typed color is a line the engine ignores in silence, and
  this clause makes it loud. Ceiling 0, no list; `lint:light-sources
  --fix` deletes the lines (107 at the census, through row-repeats'
  `fixText`). It reads a KIND too, because a color a kind stated would
  reach every place that extends it; clauses (a)–(d), which judge
  places, skip an abstract row.

### `lint:envelope` — the heat half's twin (2026-09)

The light half had a census and **the heat half had nothing**, and that
asymmetry was the hole. Five clauses over one rule:

> ⭐ **Authors author CAUSES, not EFFECTS.**

So `fabric: { material, thicknessM }` is **ordinary and unlisted** — a
room may say what it is made of as freely as it says what its floor is
made of — and what is listed is `_temperature`, the one way to bypass
the derivation entirely. `AUTHORED_TEMPERATURES` carries a **reason per
entry**, ceiling five, all five maturation cellars.

⚠ The reason is a list **in the script**, not a `reason:` key on the
row: a `data:` key the Hydrator does not write is dropped *silently*
(the grain-chain drive found 49 such rows), so a `reason:` beside the
temperature would be a field nothing reads and nothing can miss. The
list is a **diff a reviewer reads**, which is the whole point — a sixth
cellar costs somebody a paragraph in a file whose ceiling they must
also raise.

⭐⭐ Clause (c) is **the biome line**, and it is the one that cascades:
*a biome may say what the outside AIR is doing; it may never say how
well a STRUCTURE holds heat.* Put construction on a biome and one row
warms every room that references it with no fire in any of them.

⚠ Clause (b) catches a silent zero: an unauthored `thermalConductivity`
reads **0**, which is an infinite insulator. A room built of it would
simply never lose heat and nothing would say why.

⚠ Both gates shipped with a clause that had **zero coverage** at first,
and both were given coverage in the same wave rather than left
vacuous — a gate that answers "no" to every question is the failure
class this family exists to prevent.

### `lint:biome` — every biome a room names exists, as one tree (2026-10)

The climate build's resolve-gate. A biome is reference data a room cites
by path and the chain resolver walks by `extends:`, and **every link
fails silent**: a citation to no row reads the universe default and
looks fine, a row whose class does not load is skipped by the
catalogue's warm, and a chain that stops short answers whatever its last
link had. `lint:census` (b) checks that a cited path EXISTS; this gate
checks that it is a **biome** (a room citing the `outdoor` FolderZone
passes census and has no air), that the roster is **one tree rooted at
the universe**, that the root answers all six mandatory fields, and
that every biome class **loads**.

⭐⭐ Clause (d) is the climate rule as a gate: **no sky-exposed biome
authors `_defaultTemperature`.** Under the sky the temperature is
derived — latitude, elevation, continentality, offset — and a flat
number on an outdoor biome would override the climate for every room
that cites it, in every season. The honest tool for *this place is warm
for its latitude* is the zone's `climateOffsetK`. (The runtime half was `BiomeCatalogue.warm()` counting a row that
failed to stand up; the catalogue was deleted by load-on-use round two —
a biome loads as its place's constituent, a cold read throws naming the
path, and a row whose class does not load is `lint:census` (f)'s.)

### ⭐⭐ `lint:boot-entries` + `lint:template-scans` — load on use (the scan sweep, 2026-10)

The house rule: **content loads when a player's act forces it, by
following authored references from what is already loaded — never by
searching the template table, and never at boot unless the reason is
written down and holds.** Two gates hold the two ways round it.

- **`lint:boot-entries`** reads every pack's manifest `boot:` list. (a)
  The total is a ceiling (128 at landing, 79 when the sweep shipped, 75
  before load-on-use round two, **69** after it —
  the material, biome, condition, address, profile and schedule lines). (b) Every entry has a
  `reason`. (c) An entry whose template is CONTENT (`/world/`,
  `/trade/`, `/corpo/`, `/compact/`) must cite `unobserved-economy` —
  the houses whose NPCs act with nobody present are the only content
  that stays booted (→ `unobserved-economy-slate`); the count that do
  not is its own burn-down to zero. `--list` prints the roster.
- **`lint:template-scans`** censuses every
  `Template.findByClass|findByPathInfix|findWhereDataHas|findDescendants|findByPathGlob`
  call in the kernel and every pack's `source/`. Each surviving site is an
  `ALLOWLIST` entry with its reason (the location graph, author tooling,
  the installer, a dictionary's own lazy warm, a system compiling its
  own index); a new one fails, and an allowance above what a file holds
  is stale. 43 at landing, 39 when the sweep shipped, every one with its
  reason. ⭐ Each entry also carries its **verdict** — `reads: raw`
  (it reads `tpl.data` itself, so it must apply its class's defaults and
  skip kinds), `hydrated` (it stands the row up) or `tooling` — and a
  `raw` site that `lint:row-repeats`' `RAW_READERS` does not name fails
  (idea-rows W1): the table of who reads raw lives in one place.

⭐ **The lesson both encode: a search, or a boot entry, is what a
reference pointing the WRONG WAY forces.** *Which business operates this
room?* is a scan of every business. ⚠⚠ The fix is NOT to author the
reverse: the sweep first had every room name its house in a `stands:`
list, which wrote each fact twice and made forgetting the second copy a
new silent failure; review retired it. The fix is the location graph's
record, which DERIVES what is attached to a place from the references
content already authors (`operatingLocations`, `extent`, `parentExtent`,
`seatIn`) and answers with a map read. *Is this species sentient?* on a
cold world is a boot entry; *an animal loads what it is made of*
(`identity:constituent`) is not.

### ⭐⭐ `lint:lazy-places` — making one place makes one place (lazy places, 2027-01)

The rule above is old, and from 2026-05-22 to 2026-12-31 it was not so. The exits an author writes each loaded the place at the far
side as the room was made, under a doc comment that said *"lazily"*, so one room made its neighbors, each of them theirs, and a start of
the launch world made thirty-eight places for nobody. Travel consoles did the same by their routes. Neither gate above could see a way:
one reads the start list and the other the searches. A comment is not a check.

Two halves:

- **`world/__tests__/lazy-places.gate.test.ts`** stands every authored place of the launch world alone, from the shipped rows, and finds
  what else stands. It finds the ROWS that break the rule. What a house does next is held still there (a beat, its first day's orders),
  and its last case says which act that leaves.
- **`lint:lazy-places`** finds the CLASS that will, before a row names it, in the kernel and every pack's `source/`. It walks from each
  method run while an object is being made (`onCreate`, the constructor, a setter, and the `set`/`apply`/`seed<Field>` of a declared field) through
  the methods of the same class and the functions of the same file, to every call that stands something by a path it holds. Zones, warrens
  and logics are not asked: bringing places is their work. Nor is a constant that says it is an Idea.

What it finds is listed by class and method, in one of two lists. `NO_PLACE_STOOD` says what is stood that is no place (nine: a door, a
species, a roster). `PLACES_STOOD` says whose place it is, and why the object cannot be made without it: three at the census, and that
number is the ceiling. They are a person's own place as they wake, a console's own, and the landing a ship lies made fast at. A site in neither is refused, and so
is a line whose site is gone. Before adding one: does the object need it to BE, or to be used? What it needs to be used is stood by the act.

It fails when it reads no file, no pack, or no call that stands anything. Seen to fail on an `onCreate` planted in the toilet, and its
test plants the original defect, comment and all. ⚠ It cannot see a load another file's function does for the object, nor what a place's
attachments bring (a house, a stop): the first half does, for every row that ships in the launch world.

## Where the family runs

| moment | what runs |
|---|---|
| CI (`validate` stage, MR-only) | `pnpm lint` then `lint:family` |
| the pre-merge sweep (`/finalize`) | `lint:family`, treated as a blocker |
| locally, mid-build | whichever single gate the change touches |

⚠ The family is cheap relative to `pnpm test` (~15 min) and is the
right thing to run often. See [testing.md](./testing.md) for the suite's
own cost model.

### The trades-and-labor three (2026-09)

All three came out of one build, and each closes a link of the
**reachability chain** that fails closed and silent.

**`lint:counters` — a counter is a vocation's instrument (ceiling 5).**
A *counter* is the front-of-house thing somebody stands behind: it holds
the goods, prices them, takes them into custody, or leases the customer's
attention. It is never generic — it is what one TRADE does for a living,
so the instanceable class a row names ships in `/trade/<x>`. The
MECHANISM may stay kernel (`lib/retail/Stock.ts` is substrate the price
index and the credit ladder read, and nothing instances it). The five the
kernel keeps are named in the script with their reasons, and `BankCounter`
is explicitly the one **to-do** — trade-banking is deferred with a stated
reason, so when it ships the ceiling drops to 4. ⚠ The fifth is
`platform/thing/Locker` (persistence-model, 2026-11-24, a stated rise
4 → 5): custody for named people, composed by residence's letting
offices, trade-hospitality's check rack and the testbed — three
composers with no common pack ancestor, the standing test for kernel
substrate.

⚠ **The census read 2 where the truth was 4**, on the first cut. The plan
named four composition markers; `BankCounter` composes `BankMixin` (not
`AttendantMixin`) and `Menu` reaches the offer surface by **inheritance**
(`extends CommerceMenu`). A ceiling that undercounts is a ceiling that
means nothing — it would have admitted two more counters silently.

**`lint:shopfronts` — a counter that names its house is a place that
house trades (ceiling 0; assembly build, 2026-10).** A sale settles to the
business found at the COUNTER's own path, through every Business row's
`operatingLocations`. A counter whose `businessPath` names a house that
lists only the room is a shop where nothing can be bought, and the buyer
is told *"You can't cover …"* — which blames their purse. Six counters
shipped that way (the timber yard, the Rejection till, the lounge bar, the
bloodworks, the haulage depot, the bale store); the assembly drive found
it when no stave was ever sold.

**`lint:goods-packs` — a trade never depends on a pack of goods (ceiling 0
from the first day; the food build, 2026-12).** A pack rooted at `/goods/…`
names the trades that make what it sells; a trade that names one good back
cannot ship without all of them. Read for every `/trade/` pack: its
`package.json` (dev dependencies included, and what its dependencies depend
on), every path in its rows, documents and shipped code, and a `recipe:` word
only a pack of goods answers. A trade asks by tag. ⚠ Its tests are not read:
one may open a good's row by file to prove the trade's own work on it.

**`lint:one-substance` — a substance is defined once (ceiling 0; the food
build, 2026-12).** Two material rows with one name are two different things
to a palate, a pile and a pour: the carton's orange juice never met the
juice from the press. Kinds are not substances and do not count. Three words
name two things each (ash, blood, plaster) and are listed in `TWO_THINGS`
with their rows and the reason; a listing whose rows are gone fails. ⚠ It
compares names, so two names for one substance pass it.

**`lint:water-citations` — a water a place cites is a feature of that
place (ceiling 0; storage-and-ice build, 2026-10).** A shore honors a
`waters:` key only when the place also has a `details:` feature of that
name — the feature is what a player names and what the water answers to.
A key with no feature is cited by nothing: every draw refuses with
*"There is no water here."*, and a pool's floor never binds the reach it
is the ice of. The only runtime trace was one boot-log warning. Found by
the storage-and-ice drive, when Hollow Mere's pool cited `mere` with no
`mere` detail and every walker went through ice the reach said would hold.

**`lint:openings` — an opening judges a PERSON (ceiling 0).** Seven arms
(the seventh, agent-taxonomy 2026-11: a seat's `duties`/`kit`/`coveredBy`
only on a Business, every duty's brain resolving and declaring a
`summary`, `while` closed to `shift`/`held`, one duty key per house, every
kit entry wearable and titleable). The first six:
the `requires` vocabulary is closed to `{gigs, discipline, band}` (nothing
may select on species, lineage, trait, renown or wealth); a band must be
in the ladder and a discipline must key a shipped row; ⭐ a house that
advertises must be a `boot:` producer of its own pack, because the sign is
derived from LIVE businesses and standing a house up from a `look` would
make walking past a shop an economic act; a `fulfills` seat must name
premises and its rostered holders must stand on them; and a seat that
advertises a WAGE must author the `banksAt` the wage comes from.

⭐ **The fifth arm was found by driving**, not by reading: `clock off` at
a house with no `banksAt` threw out of the pay path, so the shift stood,
the worker was never paid, and nothing anywhere said the job was
unpayable.

⭐⭐ **And the sixth was found by the SWEEP** — every `parLines[].supplier`
must resolve to a house whose operating locations include a ROOM holding
a counter, because that is how `restocks` turns a supplier path into a
place a hauler can buy at. A house that lists only its counter *fixture*
is not a supplier: the bucket is dropped with a `continue`, the brain
declines nothing, the dispatch log prints declines only, and the order
simply never exists. It cost the build its own *work from more than one
supplier* acceptance criterion, and the only instrument that could see it
was a Mongo read of `contracts` on a live world.

**`lint:controller-rows` — a `controller:` is a TEMPLATE PATH (ceiling 0).**
309 refs across every pack's command views, each checked against the set
of shipped rows. A controller class with no row resolves to nothing and
the verb answers `controller-error` — every time, for everybody, forever.

⚠⚠ **It is invisible to the whole suite by construction.** A controller
test instantiates the class directly (`new ApplyController().execute(…)`);
a view test parses YAML. Nothing between the two asks *does this path
resolve*. `apply` and `clock` shipped with their views, their affordances
and fifteen green controller tests, and died on dispatch — found on the
third checkpoint of a live drive. This is the **data** link of the
reachability chain, and it had no gate until now.

### `lint:idle-cadence` — what the realm costs when nobody is looking

⭐⭐ Σ **60 000/interval** over every `trigger: cadence:` spec in the content
tree, plus one nightly beat per row that arms one. **Nothing had ever added
it up**, and a row dropping a `cadence:2s` on a brain nobody watches was
indistinguishable from a row doing the right thing.

Census-then-ratchet: **263.2 → 0 fires/min from authored timers** across the
agent-coordination build, which moved every deliberative brain onto one beat
per agent. **Zero authored `cadence:` specs remain**, so the realm's idle cost
is one number an operator turns (`behaviorBeatNightlyMs`).

⚠⚠ **The ratchet counts the TIMERS and deliberately not the beat — and the
first version got this wrong.** It charged both, reached 17 (34 agents × the
120 s dial), and then a merge from master arrived with two new agents — a
public-works warden and an oilworks hand — and the census went **17 → 18 with
no timer added anywhere.** ⭐ A ratchet over a figure that scales with content
size is *a bare COUNT as a permanent gate*: it refuses an NPC for existing,
and the author it refuses is the one doing the right thing. So the meter
split — the `cadence:` sum ratchets (at 0) and the beat total is measured,
reported and checked per-agent at most one each. **The lesson generalizes:
before ratcheting a number, ask what else moves it.**

It also gates the brain declarations a `candidate` spec needs: `kind` in the
vocabulary, a `summary` that is not the filename, `claims` on any
work/body/threat brain, a `discipline` that resolves to a shipped row, a
`candidate` spec whose brain declares `urgency`, and (the other direction) a
brain declaring `urgency` still wired on a `cadence:` of its own.

⚠ **Its first run found five shipped specs with no `trigger:` at all** —
`_parseTrigger(undefined)` throws, the spec is skipped with a warning, and so
nobody in the Terminus infirmary had ever been nursed.

⚠⚠ And a gate bug worth copying the fix from: the Discipline walk was first
rooted at `packages/content`, which descends into every pack's
`node_modules`, where the workspace symlinks make it unbounded — **the gate
hung rather than failing**, which is the worst way for a gate to be wrong.
Walk `pack-roots.ts`'s `packFiles()`, never the directory.

### `lint:menu-staff` — can the house make what the house offers?

⭐⭐ A menu is a promise. For every offered recipe, is there somebody on this
house's roster holding a seat that fulfills the recipe's Discipline (through
the `specializes` walk) whose **authored dossier** licenses work of that
difficulty? The derivation runs `Competence.seedRunFor` for real — the same
arithmetic the runtime gate applies — which is the only reason a promise
about people can be checked at build time at all.

⚠⚠ **It is not expected to reach zero, and that is the design.** Dave's Bar
offers one `hard` cocktail nobody on the rail can mix; a bar offering a drink
none of its staff can make is a **standing vacancy for a skilled
mixologist**, which is the mechanism, not a defect. The gate's job is to keep
saying so.

⭐ **Today's three, after the ratchet** — the mojito, a `hard` roast at the
Hearthworks, and a tailoring line on a *smithy's* menu. All three are
standing vacancies the realm means to keep. The census opened at **eleven**,
and the eight that went were not vacancies at all but the same authoring
omission `lint:dossiers` rule 6 catches from the roster side: three yard
hands `novice` against the only difficulty their own board offers, and a
distilling hand with no fermenting claim whatever. ⚠ **A producer that
cannot run its own still is a defect, not a job opening** — which is the
line that tells the two apart, and the reason the ceiling is a judgment
rather than a burn-down.

It also gates, at ceiling zero: a recipe `difficulty` outside `DIFFICULTIES`,
a `call:` outside `CALL_POLICIES`, and ⭐ **a house with a `fulfills` seat and
no `call:`** — which would decline every order it ever received.

## ⭐⭐⭐ When the thing you want to derive *cannot* be derived

`lint:boundary-roles` (2026-10-06) is the pattern's honest edge case,
and worth reading before reaching for "make it derivable".

The sandbox boundary's class-level exemption was **thirty-nine
hand-maintained entries** across two mechanisms — twelve
`_registerBoundaryExemptBase(...)` calls planted from
`BootstrapManager`, and twenty-seven template-path strings inside
`api/security.ts` — and by their own comments every one was added
*after a verb died in production*. The textbook enumeration rot.

⛔ **But the predicate did not exist.** Three candidate derivations
were checked against the code and all three failed:

| candidate | verdict |
|---|---|
| *never mutated at runtime* (scan for public mutators) | `Material` declares **32** public `set*` methods, because the `TemplateApplier` dispatches through them. Every authored reference class needs setters. |
| *the PM policy table refuses writes to its rows* | ⛔ **false.** `Collections.Content` is `sandbox: pass`, deliberately. The stated justification for nine exemptions did not hold. |
| *nobody can hold title to it* (`ownerOf(path) === null`) | false — `/platform` and `/stuff` are both claimed extents. |

⭐ **So the fix was not a derivation; it was to move the judgment
somewhere visible and ratchet its GROWTH.** The axis became one static
on the class (`static boundaryRole`, prototype-walked like
`_mixinName`), and the gate asserts three things that *are* derivable:

1. **totality** — every declaration is a value the vocabulary declares,
   read out of the vocabulary's own source rather than copied;
2. **the census ceiling** — today's `commons` count, which may fall and
   never rise, and a **padded** ceiling is a finding too;
3. **no central list may come back** — the retired registrar has no
   callers and the deleted sets are absent.

⚠ **The lesson for the pattern**: when a count is rotting, ask whether
the predicate exists *before* promising to derive it. If it does not,
the ratchet alone is still most of the value — it converts an
unbounded list into a reviewed one. What made the old lists dangerous
was not that they were lists; it was that nothing bounded them.

⭐ And it is worth deriving what you can even then: the roles replaced a
*path-string* mechanism with a *class* one, which makes a rename
typechecked for free — and that retired the main invariant of an
older gate (`lint:boundary`'s *"every exempt path resolves to a real
seed row"*), whose own header had already identified the string
coupling as the defect.

## `lint:fraction-schedules` (the drilling build, 2026-10)

⭐⭐ **A schedule's `separation` and its spans' `material`s are ONE
claim, and a row that gets it half right is the dangerous case.**

A `FractionSchedule` is either `'cuts'` (grades of one substance — a pot
still, whose fractions recombine) or `'fractions'` (different substances
— a refinery column, whose fractions never do). The gate checks that the
row's kind and its spans agree, in both directions, plus the `separation`
word itself.

⚠ What it is protecting is not a missing-everything row; those fail
loudly. It is a `'fractions'` row missing **one** `material`: that span
would be handed out as the schedule's `productMaterial` — in a refinery,
**a cask labeled kerosene full of gasoline**, at the completion of a
pour, with nobody watching. And a `separation` typo, which is quieter
still: nothing coerces a row's string, so a misspelling reads as `cuts`
and a column silently becomes a pot still.

### ⭐ Why it is a GATE, and the general lesson

It arrived here by elimination, and the route is worth more than the
gate:

- **`setFractions` cannot hold it.** `separation` and `fractions` are
  two authored keys and the `TemplateApplier` dispatches a row's `data:`
  keys in the order the row happens to list them, so a setter check
  reads whatever `separation` was at that moment. A perfectly good
  column throws and **reordering the YAML fixes it** — a validation that
  depends on authoring whitespace.
- **`onCreate` is the convention's stated home for a cross-field rule**
  (`CLAUDE.md`), and `lint:on-create` refused it: that hook is a ratchet
  and its own complaint is that it *collects work that belongs
  elsewhere.*

⭐⭐ **The audit agreed with the gate, and the test generalizes: is the
rule an AUTHORING rule?** A player cannot fix it, it cannot vary at run
time, and the person who needs to hear about it is reading a YAML file
right now. When all three are true, the home is build time and named by
file — not a constructor, and not a setter.

## `lint:antipatterns` — the doc that holds the rules nobody can lint (2026-12)

`docs/antipatterns.md` is an INDEX generated by `tools/antipattern-index` from each entry's own fields (reach ·
guard · caught · status, plus a one-line Rule), and the entries live in `docs/antipatterns/<layer>.md`,
`universal.md`, or a subsystem doc's `## Pitfalls`. The gate is `antipattern-index --check`: it fails when an
entry has no fields, sits in the wrong home for its reach, shares a heading with another, or the index is stale.
Why: the doc reached 6,964 lines in one file with no order, so a rule for one crop stood beside a rule for every
Api, and nothing told an agent which part to read. See [antipatterns.md § The organizing
principle](./antipatterns.md). ⭐ It is also why an entry's guard matters: a rule that gains a lint here drops in
rank, because the lint now holds it.

## `lint:deploy-needs` — a build's raise reads as one of six words (live-ops, 2026-12)

The box derives what a merge needs from the files it changed (`lib/update/DeployNeed`: live · new things only ·
content · client · restart · reset) and applies or holds it by itself. A build whose files undersell the change
raises it with `deploy/needs/<branch-slug>.yaml` — exactly `need:` (one of the six) and `why:` (one line) — which
the follower combines by *highest*, so it can never lower a need. A file the follower cannot read raises to restart
(failing upward is safe, and still wrong), so the gate refuses a bad name, a missing or extra key, a word outside
the six, or a reason that is not one line before it merges. It replaces the free-text *"deploy needs …"* note.

## The sweep-1 gates (2026-12-21)

Five retro asks, each built census-then-ratchet with a positive fixture
beside its test (the classifier is seen to find the shape that shipped).
Ceilings are this branch's census on 2026-12-21; the lead re-pins at merge.

| gate | what it counts | why (the shape that shipped) | ceiling |
|---|---|---|---|
| `lint:api-gates` | public statics on an exported `*Api` in `mud/api/*.ts` with no `@CallSecurity`/`@TestOnly`, not `_`-prefixed (a class-form `@CallSecurity` covers its statics) | an ungated static falls to the PUBLIC fallback and is bound into `eval` — `AccessTokenApi.issue` (!886), `PersistableApi.retire`, `EmploymentApi.payroll` (!887); #346, #353. ⛔ `@internal` does not remove a static from this count | 1531 |
| `lint:stuff-surface` | public, non-static, non-`@hook` methods declared on `Stuff` | a method on `Stuff` answers for every chair and coin — `rungFor` (!889); #358 | 26 |
| `lint:mixin-shadows` | (upper, lower, method): one method declared by two mixin layers of one host where the upper neither chains (`super.<name>`, `Base.prototype.<name>`) nor is a `@hook` | `CitizenMixin.releaseHeld` hid `CarryingMixin.releaseHeld` and crashed the world (#311); #321. Reads the LOADED classes every row names, through the call-security loader (`check-mixin-shadows-preload.js`, test-only packs included) — a script cannot walk mixin layers by syntax | 50 |
| `lint:soak-drives` | requirements docs whose `### Soak drive` has span steps but no soak file (named, or `<feature>.soak*`), and no `Waiver:` line | !822 named `capital-month` and never wrote it; #284. ⚠ The MR description is beyond a lint — `/merge` check 8 still `ls`es the file | 1 (locks) |
| `lint:roster-stations` | rostered slots whose seat `fulfills` and which name no `station` | the roster tick fetches an evicted hand back only to a station — the Terminus clerk (!821); #280 | 11 (all Terminus fixtures) |

⚠ Deferred: the #301 census (raw `ContainmentApi.move` on a `MobileMixin`
body). A syntax census can read only the argument's NAME (*a census's
classifier must read the thing it classifies*); counting honestly needs the
argument's TYPE, i.e. a type-checked program, which is a build of its own.

## `lint:texts` — a book reads whole, and its numbers never move (2026-12)

The installer checks a document by itself, and a text is several: a head and a document to each written part. So what holds only
BETWEEN them is found here, off disk and through the game's own classes: every part a head calls written has its words, and no part
lies under a head that does not name it; a `language:` is a shipped one, and what a head `presents:` reads through its own mapping;
a translation has its original's parts and its line counts. ⭐ And **a number, once shipped, never moves**: against `origin/master`,
no part's id has gone and no written part has lost a line. People quote *Judges 7:3*. ⚠ Without that ref it says so and compares
nothing. A hard gate, no ceiling. See [texts.md](./subsystems/texts.md).

## The culture-language gates (2026-12-23)

- **`lint:cultures`** (`scripts/check-cultures.ts`) — ⭐ **a culture is a set
  of claims, and what it shapes is checked against them.** Every culture,
  language, script and name bank any pack ships is read through its own
  value class (`lib/culture/*`) and checked: the conditions in the world's
  vocabulary (needs · materials · biomes · anthromes, never a free word);
  every `expresses:` names a claim its culture makes; every core word and
  set phrase fits its language's sounds unless marked `loan`/`homage`; the
  ethos's rules (one pole per axis, three points, `fiercely` counts two,
  empty passes, nothing conserved across cultures); unique language
  handles; a bank names its culture and is named back, keeps the naming
  pattern and the sounds, and holds no retired name; every row's
  `markScript` names a shipped script. Hard, no ceiling. The gate carries
  its own lists (the nineteen needs, the ethos axes, the anthromes, two
  biome words no row names yet, the retired names — *a linter carries its
  own knowledge*) and reads materials and biomes from the shipped rows.
  `--fixture <content dir>` runs it over a fixture tree.
  [culture.md § The gates](subsystems/culture.md).
- **`lint:no-degree`** (`scripts/check-no-degree.ts`) — ⛔ **nothing shows,
  ranks or gates by culture.** A census of the readers of a person's
  culture in three arms — (a) calls of `CultureApi.cultures()`, (b)
  readers of the `upbringing` key or a `culture:` tag, (c) a
  `*[Cc]ulture*`/`*[Uu]pbringing*` member on a class or mixin under
  `lib/{character,creature,npc,trait,belief}` — comments stripped. Each
  `(file, arm)` is allowlisted in the gate with its count and its reader
  from a closed set (`enroll`, `raiseIn`, `seedUpbringing`, `calendar`,
  `observes`, `guest-name`); an unlisted site, a risen count and a fallen
  count all fail (the census only shrinks, by lowering its line). The rule
  has no law text; this gate is its enforcement.

## The sweep-2 gates (2026-12-24 → 2026-12-27)

The owner's words for why these exist: *"as a part of this build we need to set up guards from later agents
committing the same sins."* The scan census found 145 reads that cost in proportion to the world, 34 of them on a
per-command path, and the gate-dodge audit found that most had been put there by somebody meeting a gate. So each
gate below was tried the way a hurried agent would try it (a rename, a helper, a destructure, a new file, an alias
of `this`, a cast, `.forEach` for `for…of`): what worked is a fixture now, or is written here as unseen.

⭐ **The fix a gate asks for is never a new name over the same code.** Ask whose state changes when the answer
changes, and put it there ([review questions P34–P36](./review-questions.md)).

| gate | the sin it stops | why it is a sin | what it still cannot see |
|---|---|---|---|
| `lint:set-scans` (G1, G2) | a read that walks every live object, a whole kept map (its methods, a spread, `Array.from`, a copy), a whole tracker (`TrackedApi.members(X)` with no key) or a collection with no index; and a writer of a field a tracker reads that does not report it, after the write and on every road it is on | its cost grows with the world while its answer is a handful; nobody sees it until there are players. A tracker on `TrackedApi`, or an index the schema doc declares, answers in proportion | a collection handed whole to a helper that walks it, or returned by a getter not called `all*`; a tracker's own `rebuild()` called straight from a command; a key that holds everything. In the reporting half: a write from outside the class, or through a helper handed the array |
| `lint:mixin-clusters` (G3, every class since W11) | a member on a class it has nothing to do with | see *the interface-shape test* below | a read nobody needs, added to tie the member in; an outlier under six lines or given a name used elsewhere; one member that touches everything |
| `lint:host-branches` (G4) | a general mixin asking what KIND of host it is, and `lib/` naming a `platform/` class | the branch is one host's code carried by all of them, and the next host needs an edit to the general mixin instead of an override of its own | a helper that hands the host on to another helper, or that another file declares (the branch methods and a helper beside the mixin are counted since 2026-12-27, 327 → 388; 395 with wearables') |
| `lint:kernel-content` (G5) | a material's tag, a trade pack's name or a content path in kernel `lib/` | trade physics in the kernel: a second pack wanting the same behavior needs a kernel edit | a tag in a const LIST, or in a const another file declares (a tag in a file's own const is counted since 2026-12-27, 80 → 84) |
| `lint:lib-statics` (G6) | a static on a `lib/` class, **tagged `@internal` or not** | a person searches objects and Apis; a static elsewhere is found by nobody. The tag took 144 of them out of the count without moving one | the static turned into an instance method that touches nothing (G3's stranger arm sees most) |
| `lint:hook-chains` (G7) | an override of a witness hook that never, or not always, calls `super` | every layer beneath it stops hearing the event, silently: a leak, a tracker gone stale | a chain through a helper method. Counted by SITE since 2026-12-29 (one mended used to pay for another broken), and the witnesses are a list checked against the tree both ways, so a hook whose doc is reworded cannot leave the gate unsaid |
| `lint:logic-state` (G8) | a logic singleton or an Api that holds state | a logic is rebuilt on a reload, so its state is lost, or two of it stand at once; an Api never reloads, so its state outlives the fix | a `lib/` module exporting an instance a logic imports; a property hung on a function |
| `lint:turns` (sweep-2 review) | a private queue for a saved row or a saved document: a `SerialQueue` made, or a promise chained by hand on the one before, anywhere but the sites its closed list names and explains (30 at first) | a writer who does not know the queue writes round it, which is how seven writes to a contract's row were lost and two paid twice; a reload starts a second one; a planned stop waits for none. A row's line is `row.inTurn` / `amend`, a document's `DocumentApi.keptTurns` (persistence.md, document-store.md) | a `busy` flag beside a list of waiting work; a chain two files make together; a queue handed over by a function another file declares; a lock from a package; and **a write of a found row outside its turn**, which is the bug itself: a save after a `find` in one function says nothing of who else writes that row. Tried and closed: an alias, a rebinding, a namespace or dynamic import, a subclass in another file, a map of promises, an async function that awaits the old one, a helper that chains, a promise released by hand |
| `lint:payload-folds` (G9) | a `BulkPayload` field the pour never blends | the field is lost or doubled the first time two liquids meet | prints only, until sweep-4 |
| `lint:ceiling-rises` (G10) | a ceiling raised beside the work that needed it | a rise is a decision about the whole codebase, so it is a commit of its own that quotes the owner | a quote nobody said; a gate edited to look away (an `if` that skips a file by name); a list line called data that is not; one entry swapped for another; a list deleted in one commit and written again in another. `/finalize` reads the diff of `packages/server/scripts/` for those |

⭐ **A limit is found by what it is** (2026-12-29). `ceiling-rises` first knew an exemption list by its name, and this
build's own `TURNS` (thirty private queues) matched none of the words. It now counts every number and every list a gate's
script declares, however written; the 125 that let nothing off are named one by one in `ceiling-rises-data.txt`, each with what
it is, and naming a constant that was counted is itself a rise. A list of what a gate LOOKS FOR rises when it shrinks. It
replays merges too: a merge may say what its two sides say together and nothing more. `--census` prints what it counts and
what it could not read.

⭐⭐ **A gate that reads nothing fails** (2026-12-29). CI's `lint` job had a shallow clone and no `origin/master`, and
`ceiling-rises` answered *"nothing to replay"* and passed; with the tree moved, `lib-statics`, `mixin-order` and
`thin-forwarder` counted zero and passed. Now the job clones whole and fetches master, the gate fails without its base, the
readers the gates share (`packSources`, `packSrcFiles`, `commandViewFiles`) refuse an empty tree, and a ceiling above its
count fails in `lib-statics` as in every other. **Ask it of any new gate: what does it say when its input is not there?**

**Changed beside them.** `lint:object-verbs` exempts a method with its mandate
(`object-verbs-allowlist.txt`), where 56 whole Apis had been exempt and any new object verb on them passed unread;
only `MixinApi`'s predicates stay whole. Each line says why THAT method is not its first parameter's (until 2026-12-29 it
gave its Api's reason, true or not). `lint:laws` fails a law whose `deliberation` cites code that is gone: nothing read
those citations, and fifteen named nothing. `lint:thin-forwarder` follows a body that only hands its parameters to an
`Impl` in the same file. `lint:world-scan` pins the callers `RegistryWideReaders` admits.

**A tag reads only as `@internal — <reason>`**, and a bare one on a public method of a `Stuff` or mixin class fails,
as does a public `_`-named static that carries none. If there is no reason to write, the method is on the wrong class.

### ⭐⭐ The interface-shape test

The owner's test of a class: *"the interface has 11 methods that go together and 1 that obviously does not … or 6
methods for one thing and 6 for another."* Run it on any class you are about to add to, before the gate does:

1. Say the class's header sentence. Is the new member about that sentence?
2. List what the new member reads and changes on this object. Nothing? Then it is not this object's.
3. *"Only players have it"* or *"it is where the caller is"* says who carries it, not what it is.

`cohesion-baseline.txt` holds a number per class that stands over one (217 on 2026-12-29), so a class that comes together never pays for one that
falls apart. The gate's groups are a candidate and not a verdict: a row class of independent properties, or a subclass
whose members meet only through its base, is honestly several groups.

### ⭐ A narrowing is not a branch: read the compositions

G4's first census counted 882 sites, and most were a mixin telling TypeScript what every one of its hosts already is.
A gate that counts innocent code teaches people to ignore it. The line between the two could not be drawn from the
call, which is the same text in both; it could be drawn from **who composes the mixin**: if every host carries the
capability, the question separates nobody. The count fell to 327, and the day a host composes the mixin without the
capability the site counts again by itself.

> ⭐ **When a rule and its innocent twin look alike at the call, the difference is usually a fact somewhere else in the
> tree. Have the script read that fact before settling for a noisy count.**

## The inbox build's gate (2026-12-28)

- **`lint:told-marks`** (`scripts/check-told-marks.ts`) — ⭐ **a producer says
  what happened; whether somebody has read it is the entry's to know.** Hiring,
  the court, the floor and the work contract each kept a told-once mark on
  their own record and a door the sign-in asked. All four are deleted; the
  names may not come back, in source or in rows. Ceiling 0. What is IN FORCE
  on an account (`Citizen.owedNotices`) marks nothing and stays, asked by the
  sign-in alone. [social-graph.md § The inbox](subsystems/social-graph.md).

## History

- **2026-11-11 — load-on-use round two (MR !575).** Census clause (h)
  added and (f) narrowed (§ `lint:census`); clause (c) exempts
  `singletonSync` catalogues. Ceilings moved: `BOOT_ENTRY_CEILING` 75 → 69,
  `LIB_STATICS_CEILING` 340 → 334, `COMMONS_CEILING` 30 → 36 (the
  material, condition, cleanser, fabric, dyestuff and fraction-schedule
  catalogues are commons, each with its caller audit in the gate),
  `ON_CREATE_CEILING` 80 → 78, `MASS_CEILING` 224 → 210,
  `SELF_RESOLUTION_CEILING` (controller-resolution) 80 → 79.
  `lint:fraction-schedules` reads the packs' `fraction-schedule` documents.
  In its review (W10, every Api's `static needs` stood at boot) seven
  hosts stopped readying an Api's dictionary in `onCreate`:
  `ON_CREATE_CEILING` 78 → 71, `ON_CREATE_LOADING_CEILING` 32 → 25.

## `lint:american-spelling` — the repository is written in American English (2026-12-31)

Reads every tracked text file and path for the British words in `tools/american-spelling/words.txt` and names the
American form. The rule was in `CLAUDE.md` for months and about 17,000 British spellings were in the tree anyway: a
rule nobody checks is not kept. The list is shared with `rename.py`, which fixes a branch in one run. What is left out
on purpose (`catalogue`, `programme`, `draught`, and the spellings Americans use too) is in the gate's header.
