# Row composition slate — what `extends:` is actually doing, and why the next step is a measurement

> **Maturity:** designed (the rule; the agent, place, thing and idea passes, built) · 2026-12-05

> **Status: MEASURED, NOT READY — and the measurement says wait.** Items 1–4
> (the student row, abstract rows, the naming rule, removal) ✅ **BUILT by the
> agents pass** (2026-11-28): `/platform/agent/person` (abstract) replaced the
> student row; `abstract: true` and invariants 17–18; `{ remove, why }`
> in every by-entry list; `behaviors` merges by entry. The **place pass** ✅
> **BUILT** (place-rows, 2026-12-01): construction kinds, premises rows, the
> sky's color, place arm P armed at 433 (§ *What the place-rows build left*). The **folder pass** ✅ **BUILT**
> (row-folders, 2026-12-06): every row and document in its family's folder, `lint:folders` at a 25-file cap
> (§ *What the folder pass left*). What stays here: the
> composition primitive (still gated on volume), field-level removal, deep
> `by-key`.
> `extends:` shipped 2026-09-25 (legibility slate Parts A+B) and is in
> production on **68 of 1,972 rows**. ⭐⭐ Measured 2026-10-01: it is
> inheriting **one field** (`costume`), on **47 children of one parent**,
> and the repetition it was built to kill — `hydratorClass` on 1,528 rows
> — is **engine boilerplate the hydration build deletes at the source**.
> **Left:** ⭐⭐ fix `/stuff/agent/costume/student`, a modeling error that
> is cheap now and entrenches with every child (a wave, not gated on
> anything) · decide whether a row may be **abstract** (owed since
> 2026-09-24, deferred to a build that has since shipped) · ⏸ **a
> composition primitive — named value snippets a row includes — is
> PREMATURE and the data says so: three duplicated prose strings in the
> whole tree** · the three missing `inherit:` members (removal, deep
> object merge, and the prose case that is probably not an inheritance
> problem)
> **Size:** a wave now (the content fix + abstract rows) · a build later
> (composition), **gated on content volume, not on design readiness**

**Captured 2026-10-01**, in conversation after the Avatar family build,
when the question *"did we invent syntax that lets you override an
inherited value but reference the parent — `super.foo`?"* turned into a
measurement nobody had run.

**Provenance:**

> **User: "template inheritance is doing nothing for us right now. and
> yeah we probably do need some multiple inheritance or composition model
> for pulling in common snippets and composing them in a single template.
> but I dunno we have to look at the data. remember when we ran our eotl
> survey we found that compared to gnomelands our content is really
> underdescribed. that means the payoff of inheritance is gonna be
> limited."**

> **User, on the one abstract parent in the tree: "that costume/student
> thing is probably the agent doing a survey of what should use
> inheritance and doing a really really poor job of encapsulating and
> typing the abstractions. when we did the subclass narrowing refactor it
> took me like three tries to get the agent to mint the class specificity
> I actually wanted."**

**Sits on:** [legibility-slate](./legibility-slate.md) (owns `extends:`;
Parts A+B shipped, its own open questions on merge semantics stay there)
· [templates.md § Inheritance](../../subsystems/templates.md) ·
[eotl-census.md](../../eotl-census.md) (the ancestor's density, and the
inverse-correlation finding pointed at us) ·
[base-class-narrowing-slate](./base-class-narrowing-slate.md) (the
class-side version of the same failure, shipped MR !303) ·
`docs/slates/tech-debt/hydration-framework-slate.md` (deletes 1,528 of the
repeated lines `extends:` was built to absorb).

---

## What shipped, stated exactly

`FieldMetaEntry.inherit`, four values, declared by the field's **owner**
and never by the child row:

| rule | what it does | declared by |
|---|---|---|
| `replace` (default) | child's value wins whole; a stated `null` **is** null | everything not below |
| `by-key` | object merged key by key, child winning per key — ⚠ **one level**, it is `{...parent, ...child}` | `Detailed.details` |
| `by-entry` | list merged by entry identity (`as`, else `template`, else the bare string): parent's entries in order, a child's named entry substituted in place, new entries appended | `props` · `cast` · `costume` · `adornments` |
| `never` | the parent's value is not copied at all | `exits` · `routes` · all 11 `Biome` fields |

**Eighteen fields across six owners** declare anything but the default.
`extends:` is single-parent. The chain resolves at read, never flattened.

> ⭐ **There is no `super`, and the reason is structural, not an
> oversight.** Every rule is a merge the engine computes from the two
> values. The child can replace a value, union with it, or refuse it. It
> cannot **transform** it, because the child never names it.

---

## ⭐⭐⭐ The measurement — what inheritance is actually buying

Measured on the tree at `59465f95d`, 2026-10-01.

| | |
|---|---|
| template rows | **1,972** |
| rows using `extends:` | **68** (3.4%) |
| …of which children of ONE parent, `/stuff/agent/costume/student` | **47** |
| rows under a `costume/` namespace | **1** — the parent is the only member |
| fields that parent states | **4** (`shortDescription` · `register` · `keywords` · `costume`) |
| fields its children override | **3 of the 4**, essentially universally |
| ⭐ fields genuinely inherited in production | **1** — `costume` |

**And the prose it could deduplicate does not exist:**

| | ours | EotL |
|---|---|---|
| locations | **74** | **19,703** |
| rows with an examinable `details:` map | **118** | **8,000** |
| rows with a `longDescription` | 847 of 1,972 | ~every room (`day_long`, 16,609) |
| ⭐⭐ **prose strings appearing more than once** | **3** | — |

> ⛔⛔ **Three duplicated description strings in the entire content tree.**
> A mechanism for sharing authored prose has three strings to share. That
> is the finding, and it is the whole argument for waiting.

⭐⭐ **The repetition `extends:` was actually built against was engine
boilerplate, not content.** The legibility slate's Part A motivation was
`hydratorClass` appearing on 1,214 rows — *"the single most repeated line
in the content tree by a factor of three."* It is 1,528 now, with
**exactly one distinct value**, and the hydration build deletes the line
from every row by making the default layer implicit. **After that lands,
`extends:`'s measured value is one field on 47 rows.**

---

## ⚠⚠ The mirror, since we are measuring

[eotl-census.md](../../eotl-census.md) § *Detail density* ends on a
finding it explicitly aims at projects like this one:

> *"In this corpus, process volume and content density are inversely
> correlated. Not necessarily causal — both are symptoms of where
> attention went — but it is a pointed finding for any project with a
> high documentation-to-content ratio."*

Ours, measured the same day: **316,988 lines of design documentation ·
153 subsystem docs · 262 slates · 1,972 content rows · 74 locations.**
Roughly **160 lines of design doc per content row.** Nargolia had the
best design document in the corpus and 8% populated rooms; gnomelands'
README opens *"I knew nothing about programming then, so from a software
point of view most of it was awful"* — and it is 89%.

⭐ The census's other affordance lesson applies directly to any sharing
primitive we ship: **`night_long` is set on 1,851 rooms against
`day_long`'s 16,609.** *Give authors a field and most leave it; the ones
who fill it are making a point.* A composition primitive is a field.

---

## ⭐⭐ The content defect — and why the substrate caused it

`packages/content/generic-objects/content/stuff/agent/costume/student.yaml`
is the tree's first and only abstract parent. It makes **three
contradictory claims about what it is**:

- its path puts it in the **`agent` branch**;
- its name says it is a **costume**;
- its `class:` says it is an **`Extra`** — a person rung.

It is an outfit. An outfit is not an agent, so two of the three are
wrong. Clone it directly and a nameless, bodiless person stands in the
room wearing a student outfit — which **the row's own comment admits**,
deferring the fix to *"an abstract-row concept or a narrower base class"*
and to the base-class build, *"rather than having it pre-decided by one
cohort."*

⚠ **That build shipped on 2026-09-30 (MR !303) and did not touch this.**
There is still no abstract-row concept in `templates.md`. The deferral
has a decision owed, not an idea waiting.

⭐ **The measurable signature of the bad abstraction**: the parent states
four fields and its children override three. **When every child overrides
three of four fields, the parent is three fields too wide.** That is the
same test the base-class narrowing eventually ran on classes — whose own
slate records that its premise *"the classes are wide"* was measured and
falsified the next day, with the narrower evidence-led carve shipping
instead. This is that failure one layer down, in content, where no census
was run at all.

### ⭐⭐⭐ But the substrate offered no honest alternative

**`extends:` can only share a value by making a row of its HOLDER.**
There is no `include:`, no fragment, no data-mixin — those keys do not
exist — and `extends:` takes a single parent. So to share three garments
you must invent something that **wears** them. The agent reached for a
person because a person was the only noun available.

> **It used inheritance because the substrate has no composition.** Three
> garments are not a kind of person; they are a thing with a name that
> several people reference. That is `has-a`, and rows only speak `is-a`.

This is the real reason the modeling went wrong, and it is why fixing
the row and designing the primitive are **related but separable**: the
row can be fixed with the class system we have, and the primitive should
wait for volume.

### The agent failure mode, named

The row's comment is the confession, start to finish:

> *"Forty-five dressed people in the realm wear some variation of these
> three garments, and until template inheritance each of them spelled the
> whole list out. Six distinct outfits, forty-five copies of the base."*

**That is a deduplication argument.** Nobody asked *what is the shared
thing, and is it a person?* ⭐⭐ **A dedup survey finds the widest common
prefix, and the widest common prefix is almost never the right
abstraction** — the right one is usually narrower and needs a name that
does not exist yet. Minting a name is the expensive part, so a survey
reuses one lying nearby. That is also why the class narrowing took three
passes: the ask was specificity, the search was optimizing coverage.

⚠⚠ **CLAUDE.md has this rule, and it is written for classes only.**
*"Name a class for what it IS, and check the prose you already wrote"* —
with `Movable` as the worked example, where every docstring said *"a
good"* and none said *"a movable."* The costume row is the identical
error in content: **its own comment calls it an outfit nine times and
never once calls it a student.** The rule should be stated for rows.

---

## What a composition primitive would have to be (design, not a commitment)

Recorded so the thinking is not re-derived when volume justifies it.

**The shape:** a **named value** a row includes — not a second parent. A
row names one or more fragments; each fragment supplies data keys; the
merge is the existing `inherit:` algebra, with the row's own statement
winning last. `extends:` stays single-parent and keeps meaning *"I am a
kind of that"*; inclusion means *"I am composed with that."*

⚠ **The ordering problem is the whole design.** Two fragments that supply
the same key need a deterministic winner, and `by-entry` makes it worse
(two fragments each contributing a `shoes` entry). The honest options are
declaration order with the last winning, or refusing the collision at
install time. **Refusing is probably right** — a silent collision in a
designation list is the doubled-jacket / barefoot-sentry failure the
`as:` key was introduced to prevent, and it must not come back through a
new door.

**Why not multiple `extends:`:** `is-a` with two parents inherits two
class statements and two hydrator statements, and the merge rule for
*those* has no honest answer. Composition carries data only, which is
what the use case actually needs.

### ⛔ What it must NOT be: an expression language

Rejected on sight, with reasoning, so it is not re-proposed:

`class`, `hydratorClass` and `behaviors[].brain` are **the only row
fields that may name code**, and the entire wizard-gate / code-trust
model rests on that line being crisp
([access.md](../../subsystems/access.md)). `weight: "{{ super * 2 }}"`
makes every row evaluate something, and the gate would have to grow to
cover arithmetic it cannot reason about. It also breaks
[ref-shapes.md](../../ref-shapes.md)'s **authored · stamped · derived**
provenance rule — a value that is half-authored, half-computed has no
clean provenance, and that doc is explicit that *"whichever framing is
most useful at the moment"* is how a substrate rots.

> ⭐⭐ **`inherit:` already IS the vocabulary for "how do I combine with my
> parent."** Every gap below is a missing MEMBER of it, declared by the
> field's owner where an author cannot get it wrong per-row — not syntax
> in the child.

---

## The three missing `inherit:` members

**1. Removal, at both levels — the one that bites first.** A child cannot
unset an inherited field, and cannot drop a single entry from a
`by-entry` list. The costume case states it exactly: **you can swap shoes
for boots, you cannot be barefoot.** The legibility slate records the
field-level half as open; the entry-level half is recorded here for the
first time. ⚠ `null` is already taken — *"a stated `null` IS null"* — so
removal needs a **distinct tombstone**, and conflating the two would be a
silent bug of precisely the class `by-entry` exists to prevent. A
tombstone is a **value**, not an expression, so rows stay data.

**2. `by-key` is one level deep.** It is `{...parent, ...child}`. A child
changing one key inside a nested detail object must restate the whole
object. Wants a `by-key-deep`, and the recursion depth should be bounded
and stated.

**3. Prose composition — and it is probably not an inheritance problem.**
*"The parent's description, but weathered"* has no expression today, so an
author copies the parent's sentences and they go stale silently when the
parent is edited — the exact duplication `extends:` was built to kill,
reappearing one level up. ⭐ But `ProseApi` Liquid templating already
composes text at **render** time: a child stating its clause and the
renderer composing it is the **derived** answer; merging the parent's
sentence into the child at clone time is the **authored** answer, and it
is the one that goes stale. Putting this in the merge algebra solves a
rendering problem in the wrong layer. **Decide it against
[prose.md](../../subsystems/prose.md) before touching `inherit:`.**

---

## Sequencing

1. ⭐⭐ **Fix the costume row** — model the outfit as what it is, re-point
   47 children, and decide whether a row may be abstract (the owed
   decision). Cheap now: one parent, one namespace of one, 47 children.
   Entrenches with every dressed person added. **Not gated on anything.**
2. **State the naming rule for rows**, beside CLAUDE.md's rule for
   classes. One line; it is the check that would have caught this.
3. **Add removal** (the tombstone) if and when a child needs to drop an
   inherited entry. The costume fix may well surface the first real
   consumer.
4. ⏸ **The composition primitive waits for content volume.** The trigger
   is not design readiness — the design is above. It is **authored
   repetition that actually exists**: revisit when the tree carries
   duplicated *content* (prose, detail maps, designation lists) on the
   order of hundreds of rows rather than three strings.

⚠ **Do not fold any of this into the hydration framework build.** That
build already touches the clone pipeline and the login path, and it
changes `hydratorClass` to a plural list — which is a change to the same
row shape, so the two must not be in flight together.

---

## What is NOT in scope

- **`extends:`'s own open questions** — per-field merge semantics, whether
  descriptive fields should inherit at all, cross-pack dangling parents,
  and ⚠ the **go-live fan-out** (*"one parent edit silently fails to reach
  N descendants and nothing shows you which"*). Those are
  [legibility-slate](./legibility-slate.md)'s and stay there.
- **Growing the content tree.** The measurement says our corpus is thin;
  that is an argument about *this* mechanism's payoff, not a content
  plan. Whether to invest in place density, examinable detail and bespoke
  verbs — which is what [eotl-census.md](../../eotl-census.md) § *What
  this settles* says the ancestor's authoring effort went into — is a
  product question and belongs to a content slate.

## Reuse ledger for the plan (agent taxonomy, 2026-11-28)

The agents pass of the template taxonomy refactor (MR !695, built
2026-11-28; its requirements and plan retired at the sweep) built
this slate's items 1–4 (the student row, abstract rows, the naming rule,
removal). For every concept it needs: what already does it, and whether the
plan should reuse it or generalize it.

| concept | already doing it | reuse / generalize |
|---|---|---|
| one parent per row | `extends:`, resolved at read (templates.md § Inheritance) | reuse |
| per-field merge rule | `FieldMetaEntry.inherit` (`replace` · `by-key` · `by-entry` · `never`) | reuse; **declare `by-entry` on `behaviors`** (keyed by brain path), which today declares none (`lib/behavior/Behaved.ts` ~201–205) and so replaces |
| entry-keyed merge | `costume` (`lib/stuff/Costumed.ts` ~88, `as:` → template → bare string), `props`, `cast` | reuse the same keying for behaviors |
| removing one inherited entry | nothing (`null` replaces a whole field) | **genuinely new**: an entry-level removal marker, distinct from `null`, readable on the row; first consumer is this pass's fixture, then cast-in-winter's `fends` opt-outs |
| abstract rows | nothing ("the parent is an ordinary row") | **genuinely new**: a row that refuses `clone` with a line; check `lint:instanceable`'s invariants for where it belongs |
| the person kind | `/stuff/agent/costume/student` (class Extra; costume only) | **replace**: one abstract person row named for what it is; the student row is deleted |
| a job's standing work | brains on each Cast row (`consigns`, `restocks`, `relines`, `cellars`, `stokes`, `cuts`, `delves`…) | **generalize**: the seat (employment.md: positions, seats, `fulfills`/`purchases` read off the shift) declares behaviors its holder runs on shift |
| a job's kit | one garment added per Cast row's `costume:` (field jacket 38, white coat 3…) | **generalize**: the seat declares kit worn while held; cast-in-winter later turns it into dress-from-peg (its `dress()`) |
| openings | derived openings + the help-wanted sign (employment.md) | reuse; the read names the seat's duties |
| the archetype label | Cast row `archetype:` string, stamped on seeded claims (`platform/agent/Cast.ts` ~148/217/258; identity.md) | reuse unchanged; backing it is cast-archetype-slate's |
| misfiled rows | `trade/cooking/agent/hanging-carcass` (Corpse), `duncan-hall/agent/master-ring` (Key), the registry clerk outside `agent/` | move to the honest branch |
| verifying no visible change | none | **build once**: a resolved-row diff (effective class + data after inheritance, before vs after) whose only differences are the plan's per-row table |

## Reuse ledger for the plan (agent rows: dedupe and guardrails, 2026-11-30)

For the agent-rows build (MR !757; its requirements and plan were retired at its sweep). Each row was one the plan accounted for.

| concept | what already does it | reuse / generalize / new |
|---|---|---|
| a kind every creature extends | `/platform/agent/person` (abstract, `abstract: true`, invariant 17) | **reuse**: the animal and fish kinds are rows of the same shape |
| proving a refactor changed nothing | `rows:dump` / `rows:diff` (`scripts/resolved-rows.ts`, the agents pass) | **reuse**: empty diff = the acceptance for every deletion |
| the merge rule per field | `FieldMetaEntry.inherit` (replace · by-key · by-entry · never) | **generalize**: the same fieldMeta entry gains the per-individual declaration; no second registry |
| the lint family's view of a row's effective data | `scripts/pack-roots.ts` merge (parity-tested against `Template`) | **reuse**: both new gates read effective rows through it, never a third merge |
| an orphan data key | `lint:instanceable` invariant 12 | **reuse its walk**: the dead-line gate is the same per-row, per-key walk asking a different question (is it equal to what the row would get?) |
| a field's engine default | the class's own field initializer | **genuinely new to read statically**: the plan must say how the gate learns a default (the `register` default `'indefinite'` is the first case) without instancing |
| census, then ratchet | `lint:object-verbs` and the ceilings in `docs/lint-family.md` | **reuse the pattern**: the missing-parent census is a ceiling that may fall, never rise |
| job clothes and work | a seat's `kit` / `duties` (employment) | **reuse; nothing moves**: the placeholder field jackets stay on the person rows (non-goal) |

## Reuse ledger for the plan (place rows, 2026-12-01)

For the place-rows build (requirements and plan retired at its sweep, 2026-12-02; what it left is § *What the place-rows build left*).

| concept the build needs | what already does it | reuse or generalize |
|---|---|---|
| a parent for rows that share lines | `extends:` (templates.md), resolved at read; 7 place rows use it | reuse — construction kinds and premises rows are ordinary rows |
| a non-instanced parent | the agent kinds (`/platform/agent/person`, animal, fish) are rows nothing places | reuse — ⚠ check how places load (zone membership, path walk, location graph): a premises row under `place/` must never be minted as a room |
| the pasted-line count and its ceiling | `lint:row-repeats` arm P, `PASTED_CEILINGS.place: null` | reuse — arm it at the count left |
| which fields are who a row is | `INDIVIDUAL_FIELDS` in the gate | reuse — add `coords`, `_address`, `ambientIntensity` |
| proof a re-parenting changes nothing | `rows:dump --fold-defaults` + `rows:diff` | reuse; the only expected diff is dropped sky colors |
| gates that read a raw row | `effectiveDoc` (agent-rows fixed five gates) | reuse — census the place readers: `lint:envelope`, `lint:biome-sky`, `lint:light-sources`, `lint:ground`, `lint:location-graph`, construction's own |
| a realm-wide sky value | `light.sky.noonLux` (AppSetting read by `AmbientLitMixin.skyNoonFlux`) | generalize — a sibling setting for daylight's color, read where `VisionModality` takes a sky-lit place's color |
| walls and roof | `enclosure:` / `roof:` on the place (construction.md) | reuse — the kinds carry the same keys |
| a building as one thing | `Structure` / `Building` (membership, levels) | ⚠ NOT reused and not touched — a premises row is not a Structure; the word *building* stays the Structure's |

## Reuse ledger for the plan (thing rows, 2026-12-02)

For the thing-rows build (MR !776; its requirements and plan retired at the sweep, recoverable from git). Every row was one the plan accounted for.

| the build needs | already does it | reuse / generalize |
|---|---|---|
| thing's per-individual fields | `INDIVIDUAL_FIELDS` in `check-row-repeats.ts` (agent, place) | reuse: add the thing measurements and material |
| a parent for thing rows that share lines | `extends:` + `abstract: true`; the agent kinds, the place construction kinds | reuse |
| naming the kind a pasted line wants | arm P's kind rule (`kindsStating`, `kindIsFor`, two-row count), place-rows D8 | reuse |
| a value every row of a class states | the class's literal initializer, which arm D already derives as "the engine default" | reuse: change the initializer; arm D then deletes the lines as dead |
| proof that nothing changed | `rows:dump --fold-defaults` + `rows:diff --allow` | reuse |
| renaming a class | precedent: `Prop` → `Thing`, `Movable` → `Good` (CLAUDE.md), the place-taxonomy renames | reuse the shape: rename file, class, template path, every row's `class:`, every import; grep content before commit |
| moving a class into a pack | the capability rung (`classFileOf` by longest prefix); trade-shopkeeping carved out of the kernel | reuse |
| structural duplicates | `Blueprint.signatureFromParts` + the recorded duplicate groups (studio.md) | reuse as evidence only |

## Reuse ledger for the plan (idea rows, 2026-12-04)

For idea-rows (!785; requirements and plan retired at its sweep — `git log --all -- docs/plans/idea-rows-plan.md`). Every row was accounted for there.

| concept the idea pass needs | what already does it | reuse or generalize |
|---|---|---|
| a family states its lines once | `abstract: true` kinds + `extends:` (the thing pass: 29 kinds) | reuse; material, species, condition, discipline, business and counter kinds are rows |
| species families | organism-sleep's (!768) `/nature/idea/species/kind/*` | reuse and extend (`animal` parent, `plant`, `fungus`); never a parallel set |
| a species' kingdom | `SpeciesLogic.resolveKingdom` walks folders; `_parentCladePath` is read by nobody | generalize: read the inherited field; retire `_parentCladePath` |
| a renamed class is a pure rename | `rows:diff --class-map` (thing-rows W0) | reuse |
| a re-homed row lands on the right class | an allowance's checked `change:` | reuse |
| a value every row states | the class's property initializer, which arm D reads | reuse |
| an empty list or map is a default | arm D treats `0`, `false`, `null`, `''` as empty; never an array | generalize to `[]`/`{}` only (non-empty stays never-derivable) |
| a catalogue reading raw rows | `DisciplineCatalogue` (fixed by !782), `SpellCatalogue`, `CorpoCatalogue`, `GovernmentCatalogue` | generalize the lesson: a catalogue applies class defaults itself, and the gate never cuts a line a raw reader needs |
| a gate judges a row by inherited data, never an abstract kind | `effectiveDoc` in `scripts/pack-roots.ts` (five gates, issue #213) | reuse |
| a material's family figures | `lint:material-kinds` (the class tree; renamed `lint:material-classes`) | generalize the word; figures go on kind rows |

## The folder pass (2026-12-06) — rows and documents in family folders

Content packs merge into one path tree, so a pack shows only its own share of a folder and nobody sees the merged one
fill. At the census, 42 merged folders held 25 or more files. Measured at runtime (a document lives under its pack's root),
the outliers are `/platform/reasons` 255, `/platform/idea/cmd/social` 99 controllers, `/platform/settings` 72,
`/stuff/thing` 59, `/platform/idea` 55 singletons, `/platform/kinds` 46, `/platform/topics` 38, and most
`/trade/*/thing` folders at 30–40.

**Owner's rulings, 2026-12-06:**
- rows and documents both;
- **family plus a cap**: a row sits in its family's folder, and a gate fails any folder over **25**, which then splits by
  family further;
- code-mirrored rows are included, so a controller's or singleton's `.ts` file moves with its row;
- a document an author cites by a bare word keeps that word: folders organize, and the name stays unique across its kind;
- the joined leftovers are #213 (one shared row reader), the washes' dose, one sex vocabulary, and another kind pass on
  the ceiling tails.

Paths are identities, so every citer is rewritten in the same build and stored data is reset at deploy (P22).

## Reuse ledger for the plan (folder pass, 2026-12-06)

| concept | already does it | this build |
|---|---|---|
| a row's family | the kinds and classes the four passes made | reuse: the folder names the family the row extends |
| a folder may hold rows | the folder/leaf invariant (`TemplateLogic`; a row under a row only beneath a Zone) | reuse, unchanged |
| a bare-word document key | `ReasonCatalogue.pathOf`, `TopicCatalogue`, the recipe/emote/kind leaf lookups | generalize: resolve the word to its unique leaf anywhere under the kind's folder |
| the folder size count | `lint:row-repeats` and the census-then-ratchet pattern | a new gate (or an arm of an existing one), ceiling 25 |
| reading effective rows in scripts and tests | `effectiveRow` / `effectiveDoc` in `pack-roots.ts` (#213) | generalize into the one reader every gate and test uses |
| moving a class with its row | D3 rename mechanics (thing-rows, idea-rows) | reuse |
| clearing stale stored paths | the reset policy per collection | content reset at deploy, no code (P22) |

## What the folder pass left (row-folders, 2026-12-06)

- **Tests that select rows by raw class** — 38 at the end of the build (`TEST_CLASS_WALKERS_CEILING`), each with
  its reason; a bug sweep converts them to `effectiveRows`.
- **Ceilings W8 could not lower:** idea 1,735, place 429, agent 68 (the testbed committee houses share no class;
  the hand `slotClaims` are not a family fact; nothing else passed D17's rule). Thing fell 924 → 847.
- **Source directories over 25 files** (`platform/idea/catalogue/` 36 class files, `platform/idea/` itself) — not
  gated; the cap is on rows and documents.
- **Subject folders** — 841, a ratchet; several share a class's name (`fixture`, `vessel`, `magic`) and are
  subject folders because most of their rows are not that class.
- **The haulage rigs** mark a sledge and a travois `wheeled` — looks like a data defect, untouched.
- **The 19 row-less catalogues, controller rows that state nothing, a reason's code as a value class** →
  api-normalization-slate Part 8.
- **The deploy reset (P22, D11/D12)** — on the live database at the deploy that lands this: drop `content`,
  `pack_installs`, `location_graph`; delete the `documents` rows carrying a `sourcePack`; clear `holder_snapshots`;
  drop the `hires` rows whose `organization` is a moved Terminus business (or the collection); list active
  `moderation_events` sanctions on moved Terminus places for re-issue by hand (records stay); players' map claims
  on old Terminus paths stay as inert evidence. D12 was the build's call under P22 and the owner's G2 ruling.
- **Accepted at the /finalize audit (D14):** the aroma climb caches a null read as a grouping folder
  (`lint:aromas`' static half makes that safe); arm F does not judge subject folders (ratcheted); the
  `lint:template-scans` reader check is word-based; the role-folder list lives in both `SystemNamer` and
  `check-folders.ts` (a drift fails closed).
- **The subject-folder ratchet** stood at 841 after mind added `Condition/mind`.
- **Arm F's rule (D13):** a folder named for a family is that family's only when at least half its rows are; only
  a row's nearest family sends it to a folder; a zone heading its own folder is not judged as a member.
- **The move maps** (`docs/plans/row-folders-maps/`, retired at the sweep) are in git history at the build's
  merge, for anyone tracing an old path.

## What the idea-rows build left (2026-12-05)

The idea-rows build armed arm P for `idea` at **1,735** (4,283 at its census) — all four branches are now armed. It renamed, merged, moved or retired seventeen idea classes (`StructuralTissue`, `Lipid`, `Hydrocarbon`, `Finish`, `Alkali`, `LiquidFood`, `HearingModality`; `CoatingOil`, `ToxicMetal`, `ToxicAlloy` gone; `Metal` to `lib/`; the zone cluster), gave placeholder physics honest figures, read a species' kingdom from its kind (the shade, cat, wolf and fish became animate), made an empty list a default, taught the gate who reads rows raw, and added about 35 kinds ([templates.md § A row states only what is its own](../../subsystems/templates.md), items 10–12).

**The ceiling, itemized** (also in `PASTED_CEILINGS.idea`'s comment). The individual fields simulated gave 1,844, over the plan's 1,750 stop line; the definition classes (−44) and W8's family-figure kinds (−65) brought it to 1,735.

- **The seven counted constants, 1,025** — `thermalConductivity` 250, `specificHeat` 227, `electricalConductivity` 138, `toughness` 126, `hardness` 120, `waterAbsorptionCapacity` 93, `spoilActivationEnergy` 71. Substances that agree by measurement outside any family; counted on purpose so a pasted placeholder is caught.
- **`banksAt` 87** — each house names its bank (⚖ G2). **A realm-level house bank** is undesigned → [banking.md](../../subsystems/banking.md) § Deferred seams.
- **`nutrients` 73, `tastes` 30** — a food's makeup across families.
- **Animals' cross-cutting values** — `circadianBand` 41, `diet` 25, `_bodyPlanPath` 15, `sleepBout` 11, `olfactoryProfile` 9, `visionProfile` 8: a diurnal hog and a crepuscular orc; single inheritance chose kingdom and sleep. Evidence for the composition primitive.
- **Combustion and decay outside a family** — `autoignitionTemperature` 24, `heatOfCombustion` 24, `burning` 22, `degradation` 17, `thermalExpansion` 17, `ashFraction` 15, `kinetics` 10.
- **Per-row facts** — conditions' `resolution` 26 the kinds do not carry; exits' `wheelPassable` 17 and `media` 10 (each way's own, X4; `wheelPassable` as a class fact is not designed); `appointingAuthority` 16 (the testbed's committee houses); `brokenTemplate` 12 (a path, never a default).
- **A tail of ~200** in clusters of 3–11 — `laysCoat`, `horizon`, `zoneNaming` (on the warren classes), `visibility`, `realm`, `shipRegister`, `HoldingWarren`'s unanimous values, water exits' shared lines, and the `discipline` / `category` idea lines a global individual field would hide on the thing branch.

**Status-quo rows** — kept as found where a move would break a chain:

- **chalk stays a `Finish`**: paint's white reads a pigment off a coating material, and on `Stone` chalk would stop painting;
- **bone meal stays `Soil`**: a trade-milling test pins its class as a soil amendment;
- **the silkworm egg** stays a material (a living egg as a material → [sericulture.md](../../subsystems/sericulture.md));
- **`cooked` is the one row left on `Food`** (cooked fare is neither solid, poured nor boiled down by any one rule); rennet, yogurt, clover nectar and `blend` went to `LiquidFood` by the texture rule;
- **nineteen soft rows keep hardness 1** — no sourced figure on the game's MPa scale: peat, loam, tidal mud, the flours, the doughs, saffron, woad, paper, sawdust, the retted fibers, black pudding, sausage, cane stalk, the kok-saghyz root, animal fat, leaf fat, organ, raw sugar. Each wants a measured indentation value. Sand stays 1 / 1 on purpose (its readers price the loose aggregate);
- **the ship register `terminus-city`** and its four filed entries stay in the platform pack (a document cannot leave its pack's root; [content-packs.md](../../subsystems/content-packs.md)), with the reserve's Terminus counters, the constabulary's Terminus lines, `DEFAULT_STAGE_FLAG` and `Gus.ts`.

**Found and left:**

- **The four washes carry their strength's percent as grams** (`wash` doses 8 for a liter at about 8%; honest is ~63 g) — X15's defect on `LiquidFood` rows the requirements did not list.
- **Two tables for one sex vocabulary** — `EmbodyController.validSexSet` and `Organism`'s `VALID_SEX_BY_SYSTEM`.
- **The dossier now shows "Vision: baseline / Smell: normal acuity"** on about fifty animals that never stated a sense — true (perception already gave them that eye), and new on the card.
- **trade-fishing depends on trade-tanning**: fish skins are tanning `Hide`s (they rot until tanned).
- **Drive 5 asserts the spirit's temperature one minute in**, not an hour: after an hour any glass holding ice sits at the ice's melting point whatever the spirit.
- **The data-gap ceiling** (`lint:material-classes` arm d) rose by about 750: merged classes compose capabilities most rows leave unauthored (`Finish` 280, the solid foods' texture 399). No consumer acts on a gap (the plan's census 4).

**Non-goals, each to its doc:** airborne matter's 100 K boiling point → [fire.md](../../subsystems/fire.md); locality inheritance → [address.md](../../subsystems/address.md); a river's latitude from its realm → [watershed.md](../../subsystems/watershed.md); a counter's business from its room and its queue order (deleted unread, G1; it returns with its reader) → [retail.md](../../subsystems/retail.md); undead on the ghoul and troll → [mortality.md](../../subsystems/mortality.md); Ship as an idea → [construction.md](../../subsystems/construction.md); moving material folders or a live institution's path → nowhere, deliberately; the composition primitive → this slate, still gated on volume. A derived class-defaults table that would retire `RAW_READERS` → api-normalization-slate Part 8.

## What the thing-rows build left (2026-12-03)

The thing-rows build armed arm P for `thing` at **994** (3,729 at its census), renamed and re-homed about forty-five thing classes, made only a flask vacuum-insulated and a bare `Thing` fixed in place, turned constructor defaults into initializers the gate reads, and added 29 family kinds ([templates.md § A row states only what is its own](../../subsystems/templates.md), items 7–9). The owner widened it to the whole taxonomy, behavior changes included ("we're only gonna do this exercise once"), so what is left is mechanism and per-row fact, not classification.

**The ceiling, itemized** (also in `PASTED_CEILINGS.thing`'s comment). W9 measured 1,054 with the new individual fields simulated, over the plan's 1,000 stop line; five more kinds that passed the rule brought it to 994. The margin is thin.

- **`interiorBulk` 102 and `fixedInPlace` 72** — classes whose subtree does not agree, so a class default would change a row nobody listed (C5c, below).
- **`discipline` 68** — 41 are shopkeeping `Stock`'s `scrum`, with `serverPositionKeys` 27 and `businessPath` 10: a counter kind is the idea pass's (a counter is staffed by its business).
- **`gradeBand` 52, `open` 52, `closure` 18, `on` 18** — a lid's state, a vessel's make and a grade are this row's own.
- **`constructionForm` 65** (woven 19, hide 15, bladed 14, knit 6, …) — a second axis across garments and tools that already extend a kind; single inheritance chose the slot, so the fabric repeats. Evidence for the composition primitive.
- **`slotClaims` 40** — the hand (15: tools and weapons outside the weapon kinds, and each weapon kind's own line), the torso (10: breastplates, harness, an air tank — not vests), the head (6).
- **`lifecycleState` 39** (plants), **`placements` 28**, **`capabilities` 19**, **`epoch` 16** (fishing and carpentry tools that are not edge tools), **`reserves` 15**, **`seasonedFraction` 14** (crosses riven, sawn, hewn and soap, so no kind).
- **A trade-field tail of ~349 lines** in clusters of 3–11 — `locked`, `lockTechnology`, `stampedTemperatureK`, `difficulty`, `onGrade`, the mixer bottles' `category` (one directory, so no kind), the plant pots' slot (farming does not depend on the commons), and the like.

**C4 — a closed firebox is an `Oven` nothing goes in.** The creamery's low hearth stays on `Oven` on purpose (dairy D6: a lit `Hearth` warms the room, and the creamery read 301 K, too warm for butter to come). A closed firebox is a `Hob` with a door, and no row class says so. If a second closed firebox appears, it wants a class over `lib/fire/Hob`; `Hob` itself is never a row's class.

**Status-quo rows (D8)** — each keeps its old behavior by a row line where the merge would have changed something the requirements did not list:

- the Duncan Hall dorm bed on `Furniture` states `fixedInPlace: false` (`Furniture` is fixed);
- the two wine presses on `ScrewPress` state `fixedInPlace: false`;
- the milling sacks state `shape: flexible`, and cooking's sacks stay `block` — **the sack's shape** is per row because nothing decides whether a sack is a flexible thing or a block (the retired `Sack` class said flexible; a `Package` says block);
- the winemaking pomace cake stays a `Receptacle`: `feed <bed> with pomace` draws bulk, and as a solid `Lump` it could not feed a bed;
- a trap a player sets is not fixed: `TrapKit.armBy` unfixes it so its setter can take it back; only authored traps take `Hazard`'s fixed default.

**C5c — unanimous values not moved to a class.** The requirements' list of class defaults stopped short of: `Mold`'s `gradeBand: fine`, `SpiritBottle`'s `category` (a kind took it), `HaulageRig`'s `travelMode`, the fishing tools' `capabilities`. And four the build measured and skipped, because an initializer reaches the whole subtree: **`Locker`** `fixedInPlace` (its `CheckRack` is movable), **`GlazeTub`** `fixedInPlace` (its `PaintPot` is movable), **`Mold`** and **`CraftVessel`** `interiorBulk` (ceramics' `Cone` and `ClayVessel` hold none). Each wants either a split class or a kind.

**Rows on the wrong class, left as found:**

- **`/trade/fuel/thing/gas-bladder` is a `Flask`**, so it reads as vacuum-jacketed when shut. The taxonomy did not name it (D5); a bladder is a `Package`.
- **The ten lanterns still wear the brass wall sconce's words.** The `lantern` kind carries the mass, color temperature and the two details (*a scalloped brass backplate*, *a smoked glass shade*) every lantern inherited from the sconce row it was until W5, kept exactly so nothing a player reads changed. Whether a tin or horn lantern keeps a brass backplate is the owner's call.

**Mechanism the build left** (unchanged from the requirements' non-goals):

- **Hands derived from a body's size.** A spear is two-handed for a human and one-handed for something bigger; no mechanism derives that, so the spear row keeps two hands → [embodiment.md](../../subsystems/embodiment.md).
- **Underwater sound no one can place.** `SignalBell` stands in until the water itself makes a sound unplaceable → the senses slate.
- **A fuel's two wetness states.** `Fuel` composes both `Combustible`'s saturation and `Moisture` → [fire.md](../../subsystems/fire.md).
- **Affordances as data**, which would collapse `Tool`'s verb-bearing subclasses → base-class-narrowing-slate N3.
- **Who keeps the lamps and the copper.** Lanterns and the laundry copper ship full and lit and go dark or cold when spent; the lamplighter is a real job now, and not this build's → [vocations.md](../../vocations.md).
- **The Vessel/Receptacle/ExitableVessel three-way rename**, declined (a ship is a vessel); `Receptacle`'s docblock is corrected instead.

## What the place-rows build left (2026-12-01)

The place-rows build armed arm P for `place` (433), added seven construction kinds at `/stuff/place/` and six building premises rows, moved daylight's color onto the sky (`light.sky.colorK`), and made an abstract row never a place ([construction.md](../../subsystems/construction.md), [templates.md § A row states only what is its own](../../subsystems/templates.md)). What it left, itemized from the ceiling:

- **`_biomePath` — 222 lines.** The biome build's (biome-normalization-slate D2/D13): a locality cites the biome, indoors is never one.
- **`ambientSource` 33 + `ambientOpening` 27.** Single-room buildings with a window. A kind is a way of building and carries no window, so these stay until a kind may carry one — an open question for whoever arms it: *may a construction kind state a window, or is a window always the room's?*
- **`enclosure` 29 + `roof` 28.** One layer shared across buildings of different fabric (granite walls under three different roofs), and the kinds' own lines inside clusters their restaters join.
- **Rooms that want two parents** — evidence for the composition primitive: the Hinkley house's bedroom and living room and the farmstead house extend a room archetype (`/goods/furniture/place/room/*`, for its window and plumbing) and so cannot also extend `brick-and-slate`; Seznick House's bathroom the same.
- **Ships.** The smack's and the *Ostrander*'s cabin and hold share oak-under-pine, but a ship is a Structure, not a building, and *premises* is a building's word. If ships want a shared-fabric parent, it wants its own name.
- **The testbed's granite rooms** (cellar, passage, shaft-foot) share granite all round but are not one working; left stated.
- **The trade-field tail, ~94 lines** — `fields`, `oreRow`, `legumeFraction`, `groundSpotX/Y`, `harbor`, `faceRunM`, `areaM2`, `woodName`, `waters`, `publicLighting`, a shared `details` entry. Which of these are measurements (per-individual) and which want a parent (a tract kind, a working kind, the harbor) is each trade's question.
- **Dead sub-keys in `details`** — still top-level keys only.
- **C4 — a Structure supplying its rooms' fabric.** A `Building` row already knows its levels; if it ever supplies its rooms' walls and roof, it replaces the premises row.

## What the agent-rows build left (2026-11-30)

The agent-rows build shipped `lint:row-repeats` (dead lines at zero tree-wide; pasted lines armed for `agent`), a derived engine default and a per-individual field list in the gate (review: no field declarations), and the animal and fish kinds ([templates.md § A row states only what is its own](../../subsystems/templates.md)). What it deliberately left:

- **Arming `thing`, `idea` and `place`.** Each pass adds its per-individual fields to `INDIVIDUAL_FIELDS` (measurements, coordinates and addresses are the candidates) and replaces its `null` ceiling in `PASTED_CEILINGS`. Measured after the build: thing 4,052 lines in 380 clusters, idea 4,655 in 544, place 982 in 89 — mostly coincident measurements (`mass` alone is 73 clusters).
- **Default-restating lines the derivation could not see:** a field whose nearest initializer is not a plain literal, or that a constructor assigns, has no derived default, so a row restating it stays. Census them if they matter.
- **Dead sub-keys inside `by-key` objects** (`details`). Arm D reports top-level keys only.
- **The agent findings left standing** (agent pasted lines 68): the 25 field jackets and the tweed and blazer costumes (placeholder), `introduces` on 12 rows, `presence: { offShift: here }` on 5, and `lifecycleState: alive` on the three platform player-body rows, which extend no kind because the platform pack depends on nothing. Real content either varies them or earns a kind.
- **The person kind's garments** are still named `student-shirt` and `student-trousers`.
- **`HerdRegistry.draft`'s `setLifecycleState('alive')`** is redundant now that livestock extends the animal kind; harmless, left in code.
- **Gates that read a raw row.** `lint:presentation` checks only what a row itself authors, so a child that pins a `primaryKeyword` while inheriting its `keywords` would read as a false finding. Not hit today; fold it through `effectiveDoc` when it is.
- **A row's costume repeating its seat's kit** is invisible to `lint:row-repeats` (the seat is another row's data, not a parent). The drive found one — the Hearts Delight dairywoman wore two field jackets since !695 — and a one-off census found no other. A gate would compare each roster assignee's costume with its seat's `kit`.
- **What the finalize audit left standing** (2026-12-01): (a) `CraftingLogic.becomeProduct` copies a product row's `register` only when the row STATES it, so a vessel whose own register is not `indefinite` keeps it when it becomes a product that now leaves the default unstated — latent, every shipped vessel is indefinite; (b) `restoreFromTemplate` (content go-live) re-applies only STATED keys, so a default line that used to reset a live object's value on a CMS save no longer does — a behavior change in the reset, arguably a fix; (c) `--fix` keeps a comment line above a cut key, where it can read as describing the next key (it prints each, and the build annotated them), and eats deeper-indented comment lines after a cut value; (d) a class default that later changes moves every row that left it unstated, including documented enum choices (`closure: liquidTight` on the sack, the malting floor, the salt pan).

