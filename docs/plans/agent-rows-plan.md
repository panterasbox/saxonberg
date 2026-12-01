# Agent rows — dedupe and guardrails — implementation plan

This plan executes [agent-rows-requirements](../requirements/agent-rows-requirements.md). **Kind:** refactor/sweep. **Lead end:** content. The kernel change is two static `fieldMeta` declarations and one new lint gate that reads them. The rest is row deletions (tree-wide for dead lines, agents-only for structure), two new kinds, an authoring rule in four docs, and the drive.

Grounded at `f40fb16dd` (branch `reqs/agent-rows`, merge point `13a50adfd`), 2026-11-30.

## Grounding

Every fact below was read from a file or measured with a throwaway script this cycle.

**The field declaration**
- `FieldMetaEntry` is in `packages/server/src/mud/lib/mixin.ts`. Members today: `persistent`, `marshaller`, `instruction`, `appliedAfter`, `stackIdentity`, `seed`, `birthOnly`, `inherit`, `entryKey`, `ref`, `lifetime`, `inverse`, `authorable`, `authorPicker`, `clock`, `runtimeState`, `spoiler`, `spoilerName`. There is no `individual` and no `omitDefault` anywhere in `src/mud` or `scripts/`.
- `scripts/check-field-meta.ts` holds `KNOWN_PROPS` (line ~523), the closed list of members an entry may carry. A new member fails `lint:field-meta` until it is added there.
- Nothing at runtime validates unknown `fieldMeta` members beyond that gate. `Template.ts` is the only runtime reader of `inherit`.

**The static readers** (`packages/server/scripts/pack-roots.ts`)
- `templateRows()` returns 3,178 template rows. (The requirements' 3,811 counted every YAML file; documents in kind directories such as recipes are not rows and are outside this build.)
- `effectiveRow(path, rows, rules)` is the lint family's merge. It is parity-tested against `Template` by `scripts/__tests__/merge-parity.test.ts`.
- `fieldMetaEntries(source)` reads each `static fieldMeta` with regexes and returns a `FieldRule` per field. `FieldRule` carries `inherit`, `entryKey` and `ref`, each read by its own regex pass. A new member is one more pass of the same shape.
- `declaredFieldRules(classPath, sources, cache)` walks a class, its bases and its mixins. `inheritanceIndex()` exposes it as `idx.rules(classPath)`.
- `parseTs(file)` gives a TypeScript AST with no type information. `ratchet(gate, label, count, ceiling, findings, advice)` prints the standard verdict; it fails above the ceiling and also below it (asking for a re-pin).
- `importedClassPath` is module-private. `classFileOf` is exported.

**The existing row gates** (`scripts/check-instanceable-placement.ts`, `lint:instanceable`)
- 18 invariants, 767 lines. Invariant 12 (orphan data keys) is a ratchet at 72. Invariant 17 refuses naming an abstract row to mint. Invariant 18 requires an abstract row's leaf name to appear as a word in its file's leading comment.
- No invariant asks whether a line restates what the row already gets, and none compares rows to each other.

**The proof tool** (`scripts/resolved-rows.ts`)
- `rows:dump` writes `{ path: { class, data, chain, abstract?, removed? } }`. `rows:diff` compares class, abstract, removed and each data field. It does **not** compare `chain`, so re-parenting alone is not a difference. `--allow <file.yaml>` lists intended differences as `{ row, field }`; an allowance that does not occur fails.
- The dump holds effective **authored** data. It does not know engine defaults, so deleting `register: indefinite` shows as a difference today.

**Engine defaults**
- `register` is declared in `lib/description/Visible.ts` (`fieldMeta` line 172) and initialized `protected register: Register = 'indefinite';` (line 268). No subclass re-initializes it. Two code sites call `setRegister` at runtime (`trade-farming` `Field.configureField`, `CraftingLogic` line 600); neither reads a row's `register` line.
- `scripts/check-identity.ts` line 383 already reads `row.data.register || 'indefinite'`, so it is safe when the line is absent.
- `lifecycleState` is declared in `lib/species/Organism.ts` (`{ persistent: true, runtimeState: true }`) and initialized `''`. `isAlive()` is `=== 'alive'`. The code default stays as it is.
- Measured: 183 distinct `(field, literal initializer)` pairs are restated by rows today, 2,265 lines in all. 1,179 of them are `register`. The other 1,086 include `quantity: 1` (`birthOnly`), `lit: true` (`runtimeState`) and `gradeBand: fair`. Stating a default is not always a no-op, so the dead-line gate cannot cover every field with an initializer.

**The per-individual fields, by owner**

| requirement's word | field(s) | owner (file under `lib/`) |
|---|---|---|
| name | `honorific`, `name`, `surname`, `nameSuffix` | `description/Named.ts` |
| alternate names | `alternateNames` | `description/Named.ts` |
| pronouns | `pronouns` | `character/Gendered.ts` |
| species | `_speciesPath` | `species/Organism.ts` |
| keywords | `keywords`, `primaryKeyword` | `description/Perceptible.ts` |
| short and long descriptions | `shortDescription`, `longDescription` | `description/Visible.ts` |
| the dossier | `archetype`, `prologue`, `competence`, `renown` | `npc/Cast.ts` |
| the dossier | `dispositions` | `behavior/Behaved.ts` |

`Seed._speciesPath` and `Cut._speciesPath` are separate declarations on thing classes and are not touched.

**The agent rows**
- 155 rows resolve to an agent class: the person kind, 130 rows that extend it, 21 animals, and 3 player-body rows in the platform pack (`/platform/agent/PrimaryAvatar`, `ShadeAvatar`, `sandbox/SandboxAvatar`).
- The person kind is `packages/content/generic-objects/content/stuff/agent/person.yaml`: abstract, class `/platform/agent/Extra`, three garments, `behaviors: [fends]`.
- The 21 animals: six `Fish` in `trade-fishing` (brown-trout, carp, eel, grey-mullet, shore-crab, sturgeon) whose `behaviors` blocks are identical (`feeds`, `candidate`); three `Beast` (wolf in `newbie-wilds`, frog in `hollow-mere`, sperm-whale in `trade-fishing`); three `DraftAnimal` (draft-horse and mule in `transport`, pit-pony in `trade-mining`); three `KeptAnimal` (`/stuff/agent/cat`, the testbed cat, the canary in `trade-mining`); `Livestock` ×2 and `WorkingAnimal` farm-dog in `trade-ranching`; moss and sheepdog in `hearts-delight`, which already extend farm-dog; one `Silkworm`.
- `/trade/ranching/agent/livestock` states no species and no `lifecycleState`. `HerdRegistry.draft` (line 914) calls `setLifecycleState('alive')` on every head it mints.
- `Beast` (`platform/agent/Beast.ts`) describes itself as *"an animal: a body that acts, and is nobody"*.
- `scripts/check-pack-extends.ts` requires a **direct** `package.json` dependency on the pack that ships a row's parent. `trade-ranching` and `transport` do not depend on `generic-objects`. Every other pack with an animal row does. `generic-objects` depends on `base-library`, `platform` and `species-and-names` only.
- `lint:identity` rule 1 refuses a `name:` on an `Extra`, and rule 4 requires a sentient `Extra` to name an `institution`. So a named person row states `class: /platform/agent/Cast`.
- `/world/testbed/agent/kind-fixture` (test-only, abstract) states `_speciesPath` for its two children.

**Measured dead lines (rows, `f40fb16dd`)**

| kind of dead line | count | where |
|---|---|---|
| `register: indefinite` with no ancestor stating `register` | 1,179 | thing 1,043 · agent 87 · place 18 · other 31 |
| a child's `class:` equal to its parent's effective class | 108 | |
| a data key whose removal leaves the effective row unchanged | 125 | thing 93 · place 18 · idea 9 · agent 5 |
| **total** | **1,412** | |

The 125 by field: `register` 36, `_materialPath` 14, `shortDescription` 13, `open` 12, `degradation` 6, `mass` 6, `keywords` 4, others ≤3. The tree has 1,196 text lines reading `register: indefinite`; the ones not counted above are legitimate overrides of a parent or sit in non-row documents, and stay. No `register: indefinite` line has a trailing comment or a comment line directly above it.

**Measured pasted lines** (an own-stated `(field, value)` on 3 or more rows of one branch, per-individual fields and `inherit: 'never'` fields skipped; branch read from the effective class)

| branch | rows | clusters | lines |
|---|---|---|---|
| agent | 155 | 12 | 219 |
| thing | 1,388 | 381 | 4,098 |
| idea | 1,284 | 546 | 4,666 |
| place | 350 | 89 | 993 |

The agent clusters today: `lifecycleState: alive` 148 · `costume: [field-jacket]` 25 · `behaviors: [introduces on arrival]` 12 · `behaviors: [feeds]` 6 (the fish) · `presence: {offShift: here}` 5 · `costume: [tweed-jacket]` 4 · `props: [cane-knife]` 4 · `handling: 0.25` 3 · `handling: 0` 3 · one `frequents` block 3 · `costume: [blazer]` 3 · `institution: /world/testbed/idea/venue` 3. The thing, idea and place numbers are dominated by coincident measurements (`mass` 73 clusters, material constants, `_materialPath`), because those branches have not had their per-individual fields declared.

**The wire suite**
- `lint:wire-content` counts wire files that name `/world/<x>` other than `testbed`; ceiling 119. Builds split a drive into a scaffold file and a `-content` file that takes a test-only rise (`decomposition`, `tropes`, `cast-in-winter`).
- `tests/test-world-lifecycle.wire.test.ts` (line 139) runs a lint script from a drive with `spawnSync('npx', ['tsx', 'scripts/check-wire-content.ts', planted])` against a file planted in `os.tmpdir()`. That is the precedent for drive steps 8 and 9.
- `tests/agent-taxonomy.dirty.wire.test.ts` is the precedent for cloning fixture rows, for the kind refusal, and for the restart step. `clone` checks title over the row's extent first: its wizard holds the testbed, and its `founder` session clones from the commons.
- The test-fixtures pack ships `/world/testbed/agent/*` rows, including the smith and a cat.

**Siblings.** `build/the-exchange` edits 2 agent rows. No sibling touches `templates.md`, `pack-roots.ts` or the row gates.

## ⭐⭐ New substrate

No new mixin, Api, class, hook, registry or document kind. The list:

| # | item | ledger row |
|---|---|---|
| S1 | `FieldMetaEntry.individual?: true` | *the merge rule per field*: **generalize**. The same `fieldMeta` entry gains the per-individual declaration; no second registry. |
| S2 | `FieldMetaEntry.omitDefault?: true` | *a field's engine default*: **genuinely new to read statically**. Searched `mixin.ts`, `pack-roots.ts`, `check-field-meta.ts`, `check-clock-fields.ts` and the Studio's `@authorable` schema: nothing declares or reads a default. The value stays the class's own initializer (D1). |
| S3 | `lint:row-repeats` (`scripts/check-row-repeats.ts`), arms D and P, `--fix`, `--also` | *an orphan data key*: **reuse its walk** (per row, per key, over effective rows). *census, then ratchet*: **reuse the pattern** (`ratchet()` in `pack-roots.ts`). |
| S4 | `pack-roots.ts`: `FieldRule.individual`, `FieldRule.omitDefault`, `declaredDefaults()` | *the lint family's view of a row*: **reuse**. Both arms read `effectiveRow`; there is no third merge. |
| S5 | `rows:dump --fold-defaults` | *proving a refactor changed nothing*: **reuse**, one flag beside `--compose-seats`. |
| S6 | rows `/stuff/agent/animal` and `/trade/fishing/agent/fish` | *a kind every creature extends*: **reuse**. Two rows of the person kind's shape. |
| S7 | fixture rows `/world/testbed/agent/kind-only-person` and `kind-only-animal` | same row; test-only. |

Ledger rows with nothing new: *job clothes and work* (a seat's `kit`/`duties`) is **reused and nothing moves**: the 25 field jackets stay on their rows.

**P9–P14, per item**

| item | P9 predictable | P10 metadata | P11 caller branching | P12 synonym | P13 right host | P14 invisible |
|---|---|---|---|---|---|---|
| S1 `individual` | No command reads it. An author predicts it from the field's own declaration and the rule's text. | A declaration on the field's owner, like `inherit`; not a table. | None: one reader, the census. | No existing member says "repetition is expected". `authorable` says the Studio may edit it. | On each field's owner, which is where `inherit` and `clock` are declared. | It changes no runtime behavior and does not stop inheritance. |
| S2 `omitDefault` | Same. The gate's message names the field and the default. | Same. | None. | Not `birthOnly` (go-live) and not `runtimeState` (engine-written). | On `Visible.register`, beside the initializer it points at. | The gate fails loudly; nothing is rewritten unless an author runs `--fix`. |
| S3 gate | A gate, not a command. Its output names the row, the line and the doc section. | n/a | n/a | Not invariant 12 (a key the class lacks) and not `lint:census`. | Its own script (D4). | `--fix` runs only when typed; `lint:family` passes no arguments. |
| S4 readers | n/a | n/a | n/a | Extends `FieldRule`; adds no parallel reader. | `pack-roots.ts` is "the lint family's one reader". | n/a |
| S5 flag | Explicit flag; the default dump is unchanged. | n/a | n/a | n/a | `resolved-rows.ts` | Off unless passed. |
| S6 kinds | `clone` of either is refused with the shipped *"a kind, not a thing"* line. | Rows, not metadata. | n/a | `animal` and `fish` collide with no row; each header says its word (invariant 18). | D10. | A row sees its parent in `cat`. |
| S7 fixtures | n/a | n/a | n/a | n/a | test-fixtures | n/a |

## ⭐⭐⭐ The surface, by kind

**Api statics.** None.

**Mixin methods.** None.

**Protocols / interfaces.** None.

**Value classes.** None.

**Documents, kinds and catalogues.** None. (Template "kinds" here are abstract rows, not document kinds.)

**Fields, per host class** (declarations only; no new field)

| declaration | host | every composer of the host | why not P1 / P12 / P13 |
|---|---|---|---|
| `individual: true` on `shortDescription`, `longDescription`, `register` | `VisibleMixin` | Every thing, place and creature with words. All of them author their own words, so the claim is true on every host. | Generalizes the `fieldMeta` entry (S1). The mixin's header is about how a thing is described; these are that. |
| `omitDefault: true` on `register` | `VisibleMixin` | Same hosts; all share the one initializer. | S2. |
| `individual: true` on `keywords`, `primaryKeyword` | `PerceptibleMixin` | Everything that can be named in a command. | What it's called. |
| `individual: true` on `honorific`, `name`, `surname`, `nameSuffix`, `alternateNames` | `NamedMixin` | `Cast`, `Avatar`, named pets and artifacts. | A proper name is one individual's by definition. |
| `individual: true` on `pronouns` | `GenderedMixin` | Characters. | Per person. |
| `individual: true` on `_speciesPath` | `OrganismMixin` | Creatures and living plants. A plant row's species is also which organism it is. | The owner's ruling: species is each row's choice. |
| `individual: true` on `archetype`, `prologue`, `competence`, `renown` | `CastMixin` | Named people only. | The dossier. |
| `individual: true` on `dispositions` | `BehavedMixin` | Both rungs and `Beast`. | The dossier's fifth channel (identity.md § The dossier). |

Share of hosts for which a declaration is empty: none. `individual` says nothing about a host that never authors the field.

**Rows**

| row | pack | class | states | extends |
|---|---|---|---|---|
| `/stuff/agent/person` (edited) | generic-objects | `/platform/agent/Extra` | gains `lifecycleState: alive` | — |
| `/stuff/agent/animal` (new, abstract) | generic-objects | `/platform/agent/Beast` | `lifecycleState: alive` | — |
| `/trade/fishing/agent/fish` (new, abstract) | trade-fishing | `/trade/fishing/agent/Fish` | `behaviors: [{ brain: /lib/behavior/feeds, trigger: candidate }]` | `/stuff/agent/animal` |
| `/world/testbed/agent/kind-only-person` (new) | test-fixtures | `/platform/agent/Cast` | name, pronouns, a non-human species, short and long description | `/stuff/agent/person` |
| `/world/testbed/agent/kind-only-animal` (new) | test-fixtures | inherits `Beast` | species, short and long description, keywords | `/stuff/agent/animal` |

**Scripts**

| item | where | shape |
|---|---|---|
| `FieldRule.individual`, `FieldRule.omitDefault` | `pack-roots.ts` `fieldMetaEntries` | two regex passes, the shape of the `ref` pass |
| `declaredDefaults(classPath, sources, cache): Map<string, string \| number \| boolean \| null>` | `pack-roots.ts` | for each field the class chain declares `omitDefault`, the literal initializer of the property of that name in the declaring file, read with `parseTs` |
| `check-row-repeats.ts` | `scripts/` | exports `deadLines(idx, defaults)` and `pastedLines(idx)` for tests; `main` guarded by the `process.argv[1]` test the other gates use |
| `"lint:row-repeats": "tsx scripts/check-row-repeats.ts"` | `packages/server/package.json` | self-enrolls in `lint:family` |
| `--fold-defaults` | `resolved-rows.ts` `DumpOptions.foldDefaults` | an absent `omitDefault` field is written with its default |
| `KNOWN_PROPS` += `individual`, `omitDefault`; `TRUE_ONLY` += both; `omitDefault` requires a literal initializer in the same class body | `check-field-meta.ts` | |

**Retired.** No member, constant or dial. 1,412 dead lines in W1; in W2, about 146 `lifecycleState: alive` lines, 6 fish `behaviors` blocks, 6 fish `class:` lines and 3 `Beast` `class:` lines.

**The command layer.** No verb, view, controller, option, argument, affordance or dialogue effect is added or changed. A player sees no difference. `clone /stuff/agent/animal` is refused by the existing `abstract-row` reason.

**Names**

| name | checked against | result |
|---|---|---|
| `individual` | `FieldMetaEntry` members, `FieldRule`, `KNOWN_PROPS`, `grep -rn individual src/mud scripts` | One hit: a local variable in `SocialLogic.ts`. No collision. |
| `omitDefault` | same | No hit. |
| `lint:row-repeats` | the `lint:*` roster (127 scripts) | No `lint:row*`. `lint:census` is the template census and is unrelated. |
| `/stuff/agent/animal` | `/stuff/agent/` holds `cat.yaml` and `person.yaml` | Free. `Beast`'s own header calls itself *an animal*. |
| `/trade/fishing/agent/fish` | `trade-fishing` rows and `src/agent/Fish.ts` | Free. A lowercase row beside a capitalized class has the `livestock` / `Livestock` precedent. |

## ⭐⭐⭐ Convergence and divergence

- **C1 — What already does this?**
  - `individual` and `omitDefault` sit beside `inherit`, `entryKey` and `clock` in the same entry, declared by the field's owner (templates.md § The merge algebra is declared per FIELD; `lint:clock-fields` is the precedent for a gate over a `fieldMeta` declaration).
  - `lint:row-repeats` sits beside `lint:instanceable` invariant 12. Both walk every row's keys over the effective row. Invariant 12 asks *does the class declare this key*; arm D asks *does the row already get this value*.
  - The kinds sit beside the person kind.
  - `--fold-defaults` sits beside `--compose-seats`.
- **C2 — Unifying, or adding a head?** Nothing is replaced. The one risk of two heads was a second source for a default: D1 keeps the initializer as the only value and makes the declaration a flag, and `lint:field-meta` fails a flag whose initializer is not a literal. `HerdRegistry.draft`'s `setLifecycleState('alive')` becomes redundant once `livestock` extends the animal kind; it is code, harmless, and left alone (this build changes no pack code).
- **C3 — Generic names.** None. `individual` is specific to fieldMeta; `row-repeats` names what both arms find.
- **C4 — Look-alikes.** `lint:instanceable` and `lint:row-repeats` are two row gates. That is intended: the first is about what a row may *be*, the second about what it may *say twice*. Arm D and invariant 12 share a walk through `pack-roots`, not code copied between scripts.
- **C5 — Deliberate divergence.**
  - The gate is its own script rather than invariants 19 and 20, because it carries a `--fix` mode, a `--also` mode and a per-branch table, and `lint:instanceable` has neither modes nor a reason to grow them.
  - `omitDefault` is opt-in per field rather than derived from every initializer, because 1,086 other default-restating lines include state-bearing fields where the line is not a no-op (`quantity`, `lit`).
  - The fish kind lives in `trade-fishing`, not beside the person kind, because it names that pack's class.
- **C6 — Fault lines.** None for the Api pass; no Api is touched.

## Plan-level decisions

**D1 — How the gate learns an engine default: a flag on the field, the value from the initializer.**
The field's owner declares `omitDefault: true`. The gate reads the default from the property initializer of the same name in the declaring file (`parseTs`; string, number, boolean or `null` literal only). There is one source for the value. `lint:field-meta` fails an `omitDefault` field with no literal initializer, so the flag cannot point at nothing. Rejected: a `default:` value in `fieldMeta` (two sources of truth); reading every initializer with no flag (it would add 1,086 lines to the deletion, some of them state-bearing). The population is `Visible.register` only in this build. It grows when a field's owner adds the flag; the gate then fails on every row restating that default until `--fix` removes them.

**D2 — The per-individual declaration is `individual: true`.**
Meaning, as written in the `FieldMetaEntry` doc comment: *this field says which one this is. An author chooses it for each row; the pasted-line census never counts its repetition. It does not change inheritance: a row may still inherit it from a parent, and a line that restates a parent's value is still a dead line.* The fields are the table in Grounding. `honorific`, `surname`, `nameSuffix` and `primaryKeyword` are parts of *name* and *keywords*; `renown` is the dossier's fourth authored channel.

**D3 — `register` is per-individual too.**
The requirements list short and long descriptions. `register` is the article of the short description (`Visible.ts`: *"the register is half of the rendered phrase"*), and `lint:identity` rule 2 **requires** `register: definite` on a nameless `Cast`. Left inheritable, `definite` (49 rows) and `proper` (13) would be permanent findings that another gate demands. This goes one field past the requirements' list; see Risks R2.

**D4 — One new gate, `lint:row-repeats`, with two arms; the readers go in `pack-roots.ts`.**
`scripts/check-row-repeats.ts`. Arm D is dead lines; arm P is pasted lines. Both build one `inheritanceIndex()` and read `effectiveRow`. Reasons for a new script are in C5.

**D5 — Arm D, defined.** For every template row, including abstract ones:
1. **A restated class.** The row has `extends:` and its own `class:` equals the effective class of its parent.
2. **A restated inherited value.** For each key in the row's own `data`: recompute `effectiveRow` with that key removed from the row. If the effective `data` is canonically equal, the line is dead. Recomputing through `effectiveRow` means the gate cannot disagree with the merge: a `never` field is never dead against a parent, and a `by-entry` list that restates exactly its parent's entries is.
3. **A restated engine default.** Otherwise, if the effective class declares the field `omitDefault`, no ancestor supplies the key, and the own value equals the declared default.

Granularity is the top-level key. A dead sub-key inside a `by-key` object (`details`) is not reported. Arm D applies to every field, per-individual ones included. Removal markers are untouched. A row whose chain does not resolve is skipped; invariant 11 reports it. Ceiling: 1,412 as a ratchet in W0; **0 with no constant** from W1.

Finding format: `<file>: data.<key> — <reason>. Delete the line (pnpm -C packages/server lint:row-repeats --fix). See docs/subsystems/templates.md § A row states only what is its own.` The three reasons: *restates its parent's class `<class>`* · *restates what it inherits from `<nearest ancestor stating it>`* · *states the engine default (`<literal>`)*.

**D6 — Arm P, defined.**
A **stated line** is a key in a row's own `data`. The census skips a field its effective class declares `individual` or `inherit: 'never'` (a parent cannot supply a `never` field, so no parent is missing). A **cluster** is one `(field, canonical value)` stated by **3 or more rows of the same branch**. The branch is the branch segment of the row's effective class (`agent`, `thing`, `idea`, `place`). The count is **lines in clusters**.

- Why "rows that state it" and not "rows with no common ancestor": with arm D at 0, a row that states a value does not get it from any ancestor, so the rows stating it are exactly the rows with no parent that supplies it. A stricter reading (no shared ancestor at all) would never count anything among people, since all 130 extend `person`, and would miss the field jackets the requirements say are counted.
- Why lines and not clusters: a 26th field jacket must raise the count.
- Nothing else is excluded. Instruction fields (`props`, `cast`, `costume`, `adornments`) are `by-entry` and a kind can hold them, so they count. `exits` and biome fields fall out by `never`. Coordinates and addresses are place fields; whether they are per-individual is the places pass's decision (D7).

Finding format, when above the ceiling: every cluster in the branch, largest first, as `<n> rows state <field>: <value, truncated> — <row paths>`, then: `The same line on three or more rows wants a parent: find the kind these rows share, or make one. If the field is who this one is, its owner declares it individual. See docs/subsystems/templates.md § A row states only what is its own.`

**D7 — The ratchet is armed on the agent branch; the other three are measured and printed.**
The gate prints all four branch counts on every run. `agent` has a ceiling (219 at W0). `thing`, `idea` and `place` have `null` ceilings in the same table and print as *measured, not armed*. Reason: their per-individual fields are not declared yet, so their counts are mostly coincident measurements, and a ratchet on them would fail an author for writing `mass: 0.35` on a third row. Each later pass declares its fields and arms its branch by replacing `null` with the measured number. This narrows the requirements' tree-wide ratchet; see Risks R1. *Lens 2 decides it:* the ordinary authoring case must cost nothing.

**D8 — The deletion is the gate's `--fix` mode, committed.**
`lint:row-repeats --fix` deletes every arm-D line and repeats until arm D reports 0. It edits text, not a re-serialized document: `YAML.parseDocument(text)` locates each dead pair, and the script cuts whole lines from the start of the key's line through the end of the value's last line. It also cuts a top-level `class:` line, and a `data:` line left with no keys. After each file it re-parses and requires the result to equal the old parse minus the deleted keys; a mismatch throws and leaves the file untouched. It prints every deletion whose line carried a trailing comment or sat directly under a comment line, for a human to read. It lives in `scripts/` beside `rows:dump` and the `--snapshot` modes; `lint:family` passes no arguments, so CI never rewrites a file. It stays after the build because the gate's message tells an author to run it.

**D9 — The proof is `rows:dump --fold-defaults`, then `rows:diff`.**
With the flag, a row whose class declares an `omitDefault` field and whose effective data lacks it is dumped with the default. A row that stated `register: indefinite` and a row that leaves it out then dump identically. Every deleting wave takes a dump before and after and requires an empty diff, beyond a short allow file in W2.

**D10 — The kinds.**
- `/stuff/agent/animal`: `packages/content/generic-objects/content/stuff/agent/animal.yaml`. `abstract: true`, `class: /platform/agent/Beast`, `data: { lifecycleState: alive }`. Its class is the wild animal, so a wild animal's row states no class (wolf, frog and sperm-whale drop theirs) and every other animal row keeps the class line it has. Header: what an animal is before it is any particular one; that it states no species, words or behaviors; that draft, kept, working and stock animals differ by class.
- `/trade/fishing/agent/fish`: `packages/content/trade-fishing/content/trade/fishing/agent/fish.yaml`. `abstract: true`, `class: /trade/fishing/agent/Fish`, `extends: /stuff/agent/animal`, the `feeds` behavior. The requirements place the animal kinds at `/stuff/agent/`. This one cannot go there with its class: `generic-objects` may not depend on `trade-fishing`, and a kind without the class would leave six `class:` lines behind. See Risks R3.
- Re-parenting (all `extends:` additions):
  - to `/stuff/agent/animal`: `/stuff/agent/cat`, `/world/testbed/agent/cat`, `/trade/mining/agent/canary`, `/trade/mining/agent/pit-pony`, `/system/transport/agent/draft-horse`, `/system/transport/agent/mule`, `/world/newbie-wilds/agent/wolf`, `/world/terminus/hollow-mere/agent/frog`, `/trade/fishing/agent/sperm-whale`, `/trade/ranching/agent/farm-dog`, `/trade/ranching/agent/livestock`, `/trade/ranching/agent/ox`, `/trade/sericulture/agent/silkworm`;
  - to `/trade/fishing/agent/fish`: the six fish;
  - unchanged: moss and sheepdog (already under farm-dog).
- `trade-ranching` and `transport` add `"@saxonberg/content-generic-objects": "workspace:*"` to `package.json` (match the spelling the sibling dependencies use), then `pnpm install`, and the lockfile is committed.
- The three player-body rows in the platform pack are not re-parented: the platform pack depends on nothing, and they are bodies players are minted into, not authored creatures. See Risks R4.

**D11 — Where "alive" is stated.**
On `/stuff/agent/person` and `/stuff/agent/animal`. Then `--fix` removes the line from every row that now inherits it. The `Organism` initializer stays `''`. `/trade/ranching/agent/livestock` gains `lifecycleState: alive` in its effective data by extending the animal kind; that is the one intended data difference of the build, and it changes nothing in play because `draft` sets the same value on every head.

**D12 — The test kind stops supplying a species.**
`/world/testbed/agent/kind-fixture` loses `_speciesPath`; its two children state it. No kind in the tree then states a per-individual field, which is the acceptance criterion *no kind supplies them*, and the fixtures stop modeling the mistake.

**D13 — The authoring rule: text and homes.** The section's text is in W3. Homes: a section in `docs/subsystems/templates.md`; a pointer in `docs/subsystems/identity.md`; a section in `docs/antipatterns.md`; one bullet in `CLAUDE.md` § Session Notes for Claude (the Documentation Map blurbs are one-line pointers by rule and are not grown); the gate's entry in `docs/lint-family.md`.

**D14 — The drive is two wire files, two fixture rows and one walk.**
- `packages/wire/tests/agent-rows.wire.test.ts`: everything the testbed can stand in for, plus the two gate steps.
- `packages/wire/tests/agent-rows-content.wire.test.ts`: the look-throughs whose subject is shipped content (the bar, the dairy, the stables, the frog). It reads and changes nothing. It takes a test-only `WIRE_CONTENT_CEILING` rise of 1, recorded in the comment block above the constant.
- Steps 8 and 9 plant rows in `os.tmpdir()` and run the gate with `--also <dir>`; nothing is written to the tree.
- `e2e/tests/agent-rows-walk.spec.ts`: one station, the bar.

**D15 (build, W2) — Ricky becomes alive.** `/world/terminus/realty/agent/ricky` was the one person row that never stated `lifecycleState: alive`, so he read `isAlive() === false`. Extending the person kind he now inherits it. Allowed in W2's `rows:diff` as the one unplanned difference. *Lens 3a decided it:* a land agent who talks to you is alive.

**D16 (build, W0) — the initializer reader is shared, not per gate.** `literalInitializer(source, name)` in `pack-roots.ts` is the one reader; `lint:field-meta` calls it to refuse an `omitDefault` with no literal initializer (anywhere in the declaring file, not only the same class body), and `fieldMetaEntries` calls it to attach `FieldRule.default`.

**D17 (build, W0) — the gate reuses `ratchet()`.** Arm D is `ratchet(GATE, …, 0, …)` after W1, which can never fall below zero, so no zero-specific verdict was written.

**D18 (build, drive) — the dairywoman's jacket is her seat's.** She wore two; the row's copy goes, the seat's `kit` dresses her. *Lens 3a:* nobody wears two identical jackets.

**D19 (build, drive) — the kind-only person states its presence.** A seatless person is out of the story by default; the fixture says `offShift: here`, and the authoring rule now tells an author so. Arm P agent re-pinned 67 → 68 as a test-only rise.

**D20 (review, the owner, 2026-12-01) — no field declarations for the gate.** *"I wish the linter didn't need it."* `individual` and `omitDefault` are removed from `FieldMetaEntry` and the seven mixins (kernel diff: zero). The engine default is DERIVED: the literal initializer in the nearest class of the chain that initializes the property (one parse per file), skipping a field whose entry is `runtimeState`, `birthOnly`, `seed` or `instruction` (state-bearing anywhere in the chain stays so), and any field a constructor assigns or whose nearest initializer is not a plain literal. The per-individual fields are `INDIVIDUAL_FIELDS` in the gate. Deriving first found 1,042 more dead lines; ⭐ 166 of them were NON-ZERO numbers — a strain's genetics (`meanShellMg: 380`), Ferrow's water table (`-45`), 38 zones' `cellSize: 3` — calibrations a row owns that equal an initializer copied from it, and the tests that read them broke. So a non-zero numeric initializer is never a dead default, and neither is one written through a cast (`'kg' as U` — the `kg` marshaller row keeps its `unit`). **875 lines across 111 fields** were deleted (676 files, `rows:diff` empty over 3,184 rows). The setters among those fields were read: all but three only validate and store, and the three (`Visible.longDescription`'s change event, `Burner.draught`, `ExpanseNode.kind`) were cleared by the values involved. 16 comments that explained a deleted value gained one line saying it is the engine default. Three gates read the removed lines raw and were taught the default (`lint:kept-animals` feederKind, `lint:location-graph` a sea node's kind) or shrank a list (`lint:census`, `trapTemplate`).

⚠ **What went wrong during this rework, for the record.** A `git stash apply` in a chain failed silently and left the content edits in a stash; a killed probe's shell then applied the TOP of the shared stash stack (an old `ti-w4-wip`), putting 49 unrelated server files into a conflict. Nothing was lost — the old stash is still on the stack, and the rework was patched to the scratchpad before the owner approved the cleanup. Never chain a stash apply with `&&` and never apply by an unchecked variable.

## ⭐⭐ Host placement

| item | host | what composing it claims about the host's other composers | guard needed? | "no" on most hosts? |
|---|---|---|---|---|
| `individual` on description, register, keywords | `VisibleMixin`, `PerceptibleMixin` | That for a crate or a door too, repeating a description across rows is not evidence of a missing parent. True: words are written per row everywhere, and a crate that should share words inherits them, which the declaration still allows. | No | No host answers differently. |
| `individual` on names | `NamedMixin` | Only things that hold a proper name compose it. | No | No |
| `individual` on `pronouns` | `GenderedMixin` | Characters. | No | No |
| `individual` on `_speciesPath` | `OrganismMixin` | That a plant's species is also the row's own choice. True. | No | No |
| `individual` on the dossier | `CastMixin`, `BehavedMixin` | `dispositions` on a `Beast` is that animal's temperament. | No | No |
| `omitDefault` on `register` | `VisibleMixin` | That on every Visible host, `register: indefinite` in a row is a no-op. True: one initializer, no subclass override, and no reader of the authored line other than the applier. | No | No |
| `lifecycleState: alive` | the person kind and the animal kind (rows) | That every authored person and animal starts alive. A row may state otherwise. | No | The kinds are extended only by creatures. |
| `feeds` | the fish kind (row) | That every fish feeds when fed. All six state it today. | No | No |
| class `Beast` | the animal kind | That an animal which states no class is a wild one. Eleven of its fourteen direct children override it (ten animal rows and the fish kind). This is the cross-class parenting templates.md § *A parent's class need not be the child's* describes for `person` / `Cast`. | No | The class is a default an author sees in `cat`; see Risks R5. |

No field moves to a base class. No guard re-narrows a host set.

## Convention conformance

Checked this cycle against `CLAUDE.md`, `templates.md` and `lint-family.md`.

- **`props:` / `cast:`.** No designation list is added. `populates:` and `container:` do not appear.
- **Locations, not rooms.** No place is added.
- **Paths.** `/stuff/agent/animal` is `<commons>/<branch>/`; `/trade/fishing/agent/fish` is `/trade/<industry>/<branch>/`. Both satisfy invariant 7.
- **Module scope.** No file under `src/mud/` gains a statement; the only kernel edits are `fieldMeta` object members and one interface.
- **Import boundary and module categories.** No new module under `src/mud/` or a pack's `src/`. The new file is a `scripts/` gate, the category every `check-*.ts` belongs to. Its shared readers go into `pack-roots.ts`, not a new helper module.
- **Verbs on objects.** No verb.
- **American English.** `omitDefault`, *color*, *behavior* throughout the new prose.
- **P3 — refuse, skip or throw.** A row whose chain does not resolve: skipped, and invariant 11 reports it. An `omitDefault` field with no literal initializer: a `lint:field-meta` failure and a `lint:row-repeats` failure, both naming the field. A `--fix` whose re-parse disagrees: a throw, file untouched. `--also` with a missing directory: a throw.
- **P4 — duck typing.** None; the gate reads declarations.
- **P5 — the mixin decides.** No controller. The field's owner decides `individual` and `omitDefault`; the gate holds no list of field names.
- **P6 — persistence per content.** No persistent state is added. The kinds are abstract and never instanced.
- **P7 — load on use.** A kind loads when a row that extends it is read, through the `extends` chain. Nothing boots and nothing is searched.
- **P8 — names.** See the Names table.
- **P15.** No verb fork.

**Gates this build must pass:** `lint:row-repeats` (new) · `lint:instanceable` (invariants 11, 12, 17, 18) · `lint:field-meta` · `lint:pack-extends` · `lint:identity` · `lint:dossiers` · `lint:kept-animals` · `lint:wire-content` · `lint:drive-scripts` · `lint:reachability` · `lint:census` · and the whole `lint:family` at each wave.

## Waves

Each wave ends at a pushed commit. Stage files by name. Commit messages from a file.

### W0 — the declarations and the gate, reporting at today's counts

Implements D1–D7, D9.

1. `packages/server/src/mud/lib/mixin.ts`: add `individual?: true` and `omitDefault?: true` to `FieldMetaEntry`, each with a doc comment carrying D2's and D1's meaning. The `individual` comment must say it does not change inheritance.
2. Declare `individual: true` on the fields in the Grounding table (`Visible.ts`, `Perceptible.ts`, `Named.ts`, `Gendered.ts`, `Organism.ts`, `Cast.ts`, `Behaved.ts`) and `omitDefault: true` on `Visible.register`.
3. `scripts/check-field-meta.ts`: add both to `KNOWN_PROPS` and `TRUE_ONLY`; in `--lint`, fail an `omitDefault` entry whose class body has no property of that name with a string, number, boolean or `null` literal initializer. If the golden master (`--verify`) records unknown members, regenerate it in this commit and say so in the message.
4. `scripts/pack-roots.ts`: `FieldRule.individual`, `FieldRule.omitDefault`; the two regex passes; `declaredDefaults()`. Export what `check-field-meta.ts` needs so the initializer is read by one function.
5. `scripts/resolved-rows.ts`: `--fold-defaults`.
6. `scripts/check-row-repeats.ts` and the `lint:row-repeats` script entry. Arm D as a ratchet at the measured count; arm P with the table `{ agent: <measured>, thing: null, idea: null, place: null }`. `--also <dir>`: every `.yaml` under `<dir>` is added to the index as pack `(planted)`, its template path being its path relative to `<dir>` (so `<dir>/world/testbed/agent/x.yaml` is `/world/testbed/agent/x`). `--fix` is written and unit-tested in this wave and **not run on the tree**.
7. Tests in `scripts/__tests__/`:
   - `check-row-repeats.test.ts`: positive fixtures for each arm-D reason and for an arm-P cluster; a per-individual field repeated on five rows is not counted; a `never` field is not counted; two rows are not a cluster; a restated per-individual value **is** an arm-D line. The ratchet test asserts the invariant (at or below the mark, above zero), never the number (lint-family.md, lesson 2).
   - `--fix` text cases: a scalar line; a line with a trailing comment; a flow list; a block list; a block scalar; the last key of `data`; the only key of `data`; a `class:` line; a comment line directly above (kept and reported); a second run changes nothing.
   - `pack-roots`: `fieldMetaEntries` reads `individual` and `omitDefault`, including an entry under a JSDoc block; `declaredDefaults` returns `'indefinite'` for a class composing `VisibleMixin`.
   - `resolved-rows.test.ts`: with the flag, a row stating the default and one omitting it dump equal.
   - `merge-parity.test.ts` is untouched and must stay green.
8. **See it fail** (lint-family.md, lesson 3): plant one dead line with `--also`, watch arm D rise above its ceiling; plant three pasted rows, watch arm P rise. Record both outputs in the commit message.

**Acceptance:** `lint:family` green with `lint:row-repeats` printing arm D at its measured count (expected 1,412) and agent pasted lines at theirs (expected 219); `pnpm test:near` green; the scripts' vitest green. No content file changed.

**Commit:** `feat(agent-rows): W0 — fields say who-this-one-is, and lint:row-repeats counts`

✅ **Done — `1c0893b3e`.** Measured exactly as planned: arm D 1,412, agent 219, thing/idea/place 4,098 / 4,666 / 993. Seen to fail with `--also`: one planted copied row → 1,414; three planted rows sharing a `behaviors` block and an institution → 225. ⚠ Surprise: the shell inherits the VS Code debugger bootloader through `NODE_OPTIONS`, and a `tsx` run hung for an hour at 0% CPU; every node command in this build runs with `NODE_OPTIONS= VSCODE_INSPECTOR_OPTIONS=`. ⚠ `.build-phase` refuses `lint:family` outside `suite`, so each wave runs the named gates one by one.

### W1 — the tree-wide dead-line deletion; arm D drops to 0

Implements D8, D9.

1. `pnpm -C packages/server rows:dump --fold-defaults > <scratch>/before-w1.json`.
2. `pnpm -C packages/server lint:row-repeats --fix`.
3. `rows:dump --fold-defaults > <scratch>/after-w1.json`; `rows:diff before-w1.json after-w1.json` must report **no difference and no allowance**.
4. Read every deletion the fix flagged for an adjacent comment and repair the comment by hand.
5. Read the five bar rows (`packages/content/saxonberg-lounge/content/world/lounge/agent/*.yaml`) after the fix. They are the reference rows: every surviving comment must still be true.
6. Flip arm D from a ratchet to a hard zero: delete the ceiling constant; any dead line fails.
7. Re-pin the agent pasted-line ceiling to the new measured number (expected 217: two `lifecycleState` lines on moss and sheepdog are dead and go).
8. Audit the gates that read a row's raw `class`: `grep -n "raw\.class\|doc\.class" scripts/*.ts` lists eleven files. For each, confirm it reads through `effectiveDoc` / `effectiveRow` first. Compare the scan counts `lint:family` prints before and after this wave; a count that fell is a gate that lost rows, and is fixed in this wave.
9. `git diff --stat` must show only deletions in `.yaml` files, plus the gate file.

**Acceptance:** `rows:diff` empty; `lint:row-repeats` arm D 0; `lint:family` green; `pnpm test:near` and every touched pack's vitest green (this touches nearly every pack; it is still not `pnpm test`).

**Commit:** `refactor(content): W1 — delete 1,412 dead lines; a dead line fails the gate`. The pre-commit hook counts deleted **files**, not lines; no override should be needed.

✅ **Done — `61a8555e6`.** One `--fix` pass, 1,412 lines in 1,289 files; `rows:diff` empty over 3,178 rows. Eleven in-data comments that described a deleted line were removed or reworded by hand. Step 8 was done by running all 127 `lint:*` gates one at a time before and after and diffing their output: `lint:anatomy` (16 → 14 plans) and `lint:scaling` (24 → 22 species) lost rows through a raw reader and now read through `effectiveDoc`; `lint:census`'s ref counts fell with the restated refs on unchanged rows. Three pack tests read a raw `class:` and were updated (hinkley-hills, trade-apiculture, terminus's crossing stand-up).

### W2 — the kinds and the re-parenting

Implements D10–D12.

1. `rows:dump --fold-defaults > <scratch>/before-w2.json`.
2. Add `lifecycleState: alive` to `person.yaml` and update its header (the *deliberately does NOT state* paragraph gains: alive is stated here, once).
3. Write `animal.yaml` and `fish.yaml` (D10). Each header uses its leaf word.
4. Add `extends:` to the nineteen rows listed in D10. Delete `class:` on wolf, frog and sperm-whale. Delete `class:` and `behaviors:` on the six fish.
5. `kind-fixture.yaml`: move `_speciesPath` to `kind-child-own.yaml` and `kind-child-removes.yaml` (D12).
6. `trade-ranching/package.json` and `transport/package.json`: add the `generic-objects` dependency; `pnpm install`; stage `pnpm-lock.yaml`.
7. `lint:row-repeats --fix`. It removes every `lifecycleState: alive` that is now inherited, including on test fixtures.
8. `rows:dump --fold-defaults > after-w2.json`; `rows:diff before-w2.json after-w2.json --allow <scratch>/w2-allow.yaml`, where the allow file is exactly:
   - `{ row: /stuff/agent/animal, field: (row) }`
   - `{ row: /trade/fishing/agent/fish, field: (row) }`
   - `{ row: /stuff/agent/person, field: lifecycleState }`
   - `{ row: /trade/ranching/agent/livestock, field: lifecycleState }`
   - `{ row: /world/testbed/agent/kind-fixture, field: _speciesPath }`

   Any other difference is a defect in this wave.
9. Re-pin the agent pasted-line ceiling. Expected 68 lines in 11 clusters: the jackets 25, `introduces` 12, `presence` 5, tweed 4, cane-knife 4, and six clusters of 3, one of which is `lifecycleState: alive` on the person kind, the animal kind and `PrimaryAvatar`.

**Acceptance:** the allowed diff and nothing else; `lint:family` green (`lint:pack-extends`, `lint:instanceable` 17 and 18, `lint:identity`, `lint:kept-animals` in particular); `test:near` and the vitest of `generic-objects`, `trade-fishing`, `trade-ranching`, `transport`, `trade-mining`, `trade-sericulture`, `test-fixtures` green. A world boot is part of W4, but boot once here if the pack dependency change is in doubt: the installer refuses a whole pack on a missing parent.

**Commit:** `refactor(agents): W2 — an animal kind and a fish kind; alive is stated on the kinds`

✅ **Done.** Only `extends:` lines were added by hand; `--fix` then removed 160 newly dead lines in 145 files (146 `lifecycleState`, the fish's six `class:` and `behaviors:`, the three `Beast` classes). `rows:diff` showed the five planned differences plus Ricky (D15). Agent pasted lines 68, as predicted.

### W3 — the rule, where an author meets it

Implements D13. Documentation only, so the last green run stands.

1. `docs/subsystems/templates.md`:
   - A new section after § Inheritance, titled exactly **`## ⭐ A row states only what is its own`** (the gate's messages cite this title). Its text:

     > A row is the difference between a kind and one individual. Write that difference and nothing else.
     >
     > 1. **Start from a kind.** Every creature row extends one: `/stuff/agent/person`, `/stuff/agent/animal`, or a kind under them such as `/trade/fishing/agent/fish`. A named person also states `class: /platform/agent/Cast`, because the person kind is the unnamed rung.
     > 2. **Never restate what the row already gets.** A value its parent chain supplies, a `class:` equal to its parent's, or the engine's default for a field that declares one (`register: indefinite`) is a dead line. `lint:row-repeats` fails on it and names it; `lint:row-repeats --fix` deletes it.
     > 3. **Choose the per-individual fields for this one.** Name, pronouns, species, keywords, the short and long description and its register, alternate names, and the dossier (archetype, dispositions, competence, prologue, renown). These are declared `individual: true` on their fields. No kind supplies them. ⚠ Most shipped content is placeholder: ninety-six people are `homo sapiens` because test content stood up one species everywhere. That is not a pattern to copy.
     > 4. **Anything else you are about to write on a third row belongs on a parent.** Find the kind those rows share, or make one: an `abstract: true` row named for what its own header calls it, which earns its place by the lines it removes from two or more rows. `lint:row-repeats` counts every such line on the agent branch, and the count may fall and never rise. The twenty-five field jackets are a known placeholder in that count.
     > 5. **Copy the structure of the reference rows, never their values.** The bar's five staff, `packages/content/saxonberg-lounge/content/world/lounge/agent/`, are the rows to read first.

   - In § Inheritance, change *"is the one shipped kind"* to name the three kinds.
   - In § The merge algebra, add one paragraph: `individual` and `omitDefault` are declared in the same entry, what each means, and that neither changes the merge.
2. `docs/subsystems/identity.md`: at the end of § Both rungs are the PERSON kind, one paragraph pointing an NPC author at the templates.md section and at the bar's rows.
3. `docs/antipatterns.md`: a section **`## Copying a Neighbor Row's Lines`**: the antipattern (starting a new NPC from a pasted row), what it cost (1,196 `register: indefinite` lines; 148 `lifecycleState: alive`), the correct alternative (extend the kind, state the difference), and the gate.
4. `docs/lint-family.md`: a `### lint:row-repeats` entry under *Content, templates & vocabulary*: both arms, their definitions (D5, D6), why agent is armed and three branches are measured (D7), the measured numbers, `--fix` and `--also`, and the two seen-to-fail outputs from W0.
5. `CLAUDE.md` § Session Notes for Claude, one bullet:
   `- **A content row states only what is its own**: extend a kind, never copy a neighbor row's lines, and choose the per-individual fields (name, species, words, dossier) for each one. `lint:row-repeats` enforces it; the rule is [templates.md § A row states only what is its own](./docs/subsystems/templates.md), and the bar's staff rows are the reference.`
6. `docs/slates/tech-debt/row-composition-slate.md`: append *What the agent-rows build left* (the Deferred seams below).

**Acceptance:** the rule is reachable from `CLAUDE.md`, `templates.md` and `identity.md`; the title the gate cites exists verbatim.

**Commit:** `docs(agent-rows): W3 — the authoring rule in templates, identity, antipatterns and CLAUDE.md`

✅ **Done — `096b4a61b`.** As planned. Rule 3 later gained a sentence from the drive (a seatless person states where they are off shift).

### W4 — the drive and the walk

Implements D14. See Test & gate strategy for the step table.

1. Fixture rows `kind-only-person.yaml` and `kind-only-animal.yaml` in `packages/content/test-fixtures/content/world/testbed/agent/`, each stating only what the Surface table lists. Use a non-human species row that ships in a pack test-fixtures depends on.
2. `packages/wire/tests/agent-rows.wire.test.ts` and `agent-rows-content.wire.test.ts`. `declareFile` each with the packs it needs.
3. Raise `WIRE_CONTENT_CEILING` by 1 with a dated comment (test-only).
4. `e2e/tests/agent-rows-walk.spec.ts`: log in at the bar, `look`, `look augie`; assert the three staff lines and that Augie's clothes are listed.
5. Make every checkpoint fail once on purpose (B2) and say how in the Drive record.
6. Run the blocking drive and the walk; append the Drive record to this plan.

**Acceptance:** every blocking step green on an owned test world; the walk green; `lint:wire-content` and `lint:drive-scripts` green.

**Commit:** `test(agent-rows): W4 — the drive, the two kind-only fixture rows, and the walk`

✅ **Done — `3e01525fe`**, then five drive-fix commits (below). MR !757 opened at code-complete.

Then code-complete: the MR opens ready, and `pnpm test` runs once, beside review.

## Reachability wiring

No capability is added that a player can reach. The links that can fail closed, for what is added:

| thing | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| the animal and fish kinds | n/a (never cloned) | n/a | Nineteen rows name them in `extends:`. | Resolved at read through the chain. ⚠ The link that fails closed: a pack whose row extends another pack's row without a direct dependency is refused **whole** at boot. `lint:pack-extends` catches it; W2 adds the two dependencies. | n/a |
| `alive` on the kinds | n/a | n/a | Effective data of every creature row; proven by `rows:diff`. | Applied at mint by the `TemplateApplier` like any authored field. | n/a |
| `lint:row-repeats` | n/a | n/a | Reads `fieldMeta` statically. ⚠ `fieldMetaEntries` is a lower bound: a declaration in a shape the regex misses reads as absent. A missed `individual` over-counts (visible); a missed `omitDefault` under-counts. The W0 test pins `Visible.register` reading as `omitDefault` with default `'indefinite'`. | Self-enrolls: `lint:family` runs every `lint:*` in `package.json`. | n/a |
| the fixture rows | `clone` by the drive's wizard | the wizard's title over `/world/testbed` | test-fixtures pack | Loaded on clone. | `clone` checks title over the row's extent first. |

## Acceptance-criteria coverage

| acceptance criterion | waves |
|---|---|
| No agent row states a value its kind or the engine already gives it, and every creature row extends a kind. | W1 (dead lines), W2 (kinds, re-parenting). Exception recorded: the three player-body rows, R4. |
| No row in the tree states a dead line. | W1; held at 0 by arm D. |
| Every existing NPC and animal reads, dresses and works exactly as before. | `rows:diff` in W1 and W2; drive steps 1–3 and 10 in W4; the walk. |
| A new NPC or animal can be written by stating only its kind, name, species and words. | W2 (kinds), W4 (fixture rows, steps 5 and 6). A named person also states its rung; R6. |
| Species, names and the dossier remain each row's choice. No kind supplies them. | W0 (`individual`), W2 (D12; the kinds state none). |
| An author who copies a dead line, or pastes an inheritable value across unrelated rows, is stopped at the gate with the line named and the rule pointed at. | W0, W1 (zero), W4 (steps 8 and 9). Armed for agents; R1. |
| The rule can be found from CLAUDE.md, the templates doc and the identity doc. The bar's rows are clean. | W3; W1 step 5. |

Nothing is unmapped.

## Test & gate strategy

**Unit tests** (W0): listed in the wave. They prove the two definitions, the fix's text handling and the readers.

**Proved by arithmetic, not the drive:** that no deletion changed a row. `rows:diff` over all 3,178 rows in W1 and W2.

**The blocking drive** (the exit criterion). No step runs on the clock, so there is no soak drive and no staged twin is owed.

| step | pace | file | how it is asserted |
|---|---|---|---|
| 1 the bar reads as before | instant | `-content` | A session standing in the lounge bar: `look` contains *an old, easy-handed half-orc*, *a steady, watchful dwarf tending bar* and *Dave the Barkeep*; `look augie` lists the three garments. Staff are on a rota, so read the lines for whoever is present and require at least one, as the precedent drive does for Dave. |
| 2 working people work as before | short | scaffold + `-content` | Scaffold: the testbed smith is on shift, wears the seat's jacket once, and lights a doused forge on a `stokes` beat (the precedent's helpers). Content: the Hearts Delight dairywoman's contents include the field jacket. |
| 3 animals read as before | instant | scaffold + `-content` | The testbed cat (scaffold), a mule and the Hollow Mere frog (content): each `look` names it as before and `isAlive()` is true by `eval`. |
| 4 a fish is still a fish | staged | scaffold | Clone `/trade/fishing/agent/brown-trout`: `isAlive()`, `getBehaviors()` contains `feeds`, the short form reads *a brown trout*. |
| 5 a new person from the kind alone | staged | scaffold | Clone `kind-only-person`: alive; contents are the kind's three garments; it is introduced by name with no article; `getBehaviors()` contains `fends`; one `fends` beat with thirst staged moves it to drink (the cast-in-winter drive is the precedent for staging a need). |
| 6 a new animal from its kind alone | staged | scaffold | Clone `kind-only-animal`: alive, reads with the indefinite article. |
| 7 a kind can't be cloned | instant | scaffold | `clone /stuff/agent/animal --here` by a session holding the commons: the *is a kind, not a thing* line, status not ok, nothing appears. |
| 8 the gate stops a copied dead line | instant | scaffold | Plant in a temp directory a row that extends `person` and states `register: indefinite` and `class: /platform/agent/Extra`; `spawnSync` the gate with `--also`; exit 1; stderr names the row and both lines and cites the templates.md section. |
| 9 the gate counts a pasted value | instant | scaffold | Plant three rows extending `person`, each with the same new `behaviors` block; exit 1; stderr names the three rows and the rule. A control run with two rows exits 0. |
| 10 restart | short | scaffold + `-content` | `restartWorld()` under `isOwnedTestWorld()`: the smith wears one jacket; the bar staff and the mule read as in steps 1 and 3; each clone from steps 4 and 5 is present at most once, alive and dressed if present. See Risks R7. |
| 11 light | — | — | No new place. |

- The scaffold file is clean if it destructs what it clones and does not move the clock; otherwise it is named `agent-rows.dirty.wire.test.ts` and exports a `DIRTY_REASON` (testing.md). A `Cast` fixture is a singleton, so a leftover clone makes a second run throw.
- The cloning sessions need title over each row's extent: the testbed for fixtures, `/trade/fishing` for the trout, the commons for the kind refusal. Open them with those committees, as the precedent opens `founder`.

**The walk** (B3): one station, once, at code-complete.

**`pnpm test`:** once at code-complete and once at `/finalize`. Between waves: `test:near`, the touched packs' vitest, `lint:family`.

## Risks & opens

- **R1 — The plan arms the pasted-line ratchet for agents only. The requirements say tree-wide.** ⚠ Owner's eye. The census is tree-wide and printed on every run, but `thing`, `idea` and `place` are not gated (D7). Their 9,757 lines are mostly coincident measurements (`mass`, material constants, `_materialPath`), because only the agent pass has declared what is per-individual. Armed today, a third thing row stating `mass: 0.35` would fail the gate. To overrule: replace three `null`s with the measured numbers; it is one edit.
- **R2 — `register` is declared per-individual, one field past the requirements' list** (D3). ⚠ Owner's eye. Without it, 62 `definite` and `proper` lines are permanent findings that `lint:identity` requires.
- **R3 — The fish kind is at `/trade/fishing/agent/fish`, not `/stuff/agent/`** as the requirements' Placement says. The pack-dependency rule forbids `generic-objects` naming `trade-fishing`'s class.
- **R4 — Three agent rows extend no kind**: `/platform/agent/PrimaryAvatar`, `ShadeAvatar`, `SandboxAvatar`. The platform pack depends on nothing and cannot extend a `generic-objects` row; they are player bodies, not authored creatures. `PrimaryAvatar` keeps its `lifecycleState: alive` line, which is why that value remains a 3-line cluster after W2. If the owner wants them under a kind, the kind would have to move to the platform pack, which is a different placement decision.
- **R5 — The animal kind's class is `Beast`.** An animal row that forgets its class is a wild animal, silently. `lint:kept-animals` and the class-specific fields (an orphan `handling:` on a `Beast` fails invariant 12 if it rises) catch most slips. The alternative, a kind every child must override, removes three fewer lines and has the same failure.
- **R6 — "Only its kind, name, species and words" needs one more line for a named person**: `class: /platform/agent/Cast`. The person kind is the unnamed rung by design, and `lint:identity` refuses a name on an `Extra`. An unnamed person instead states an `institution`. The rule's text says so; the requirement's sentence could not, since it may not name a class.
- **R7 — Drive step 10 expects the cloned person and fish to read back after a restart.** Whether a clone survives depends on whether the place it stands in keeps its contents, which is a per-content choice. The build must not add persistence to make the step pass. If the testbed place does not keep them, assert *at most once* and record in the Drive record that they were not kept; that still proves nothing doubled.
- **R8 — 108 `class:` lines go, so those rows become class-less children.** templates.md documents that `findByClass` and `findWhereDataHas` already union such rows. Any other raw query by `class` would miss them. W1 step 8 audits the lint side; the wire suite and the full test run are the runtime check. If a catalogue warms short after W1, fix the reader; do not restore the lines.
- **R9 — The-exchange and any build adding rows will meet arm D after merging master.** `lint:row-repeats --fix` clears it. Send a note to siblings when W1 lands.
- **R10 — `--fix` across about 1,300 files.** The empty `rows:diff` proves data. Comments are the residual risk; the fix prints every deletion adjacent to a comment (none expected for `register`), and step 4 of W1 reads them.
- **R11 — `declaredDefaults` and `fieldMetaEntries` are source readers.** A refactor that moves `register`'s initializer into a constructor would make the flag point at nothing; `lint:field-meta` fails in that case rather than the gate going quiet.
- **Stop and ask** if: `rows:diff` shows any difference outside the W2 allow file; a gate's scan count falls after W1; a pack fails to install after W2.

## Deferred seams

All leave through `docs/slates/tech-debt/row-composition-slate.md` (W3 step 6).

- **Arming `thing`, `idea` and `place`.** Each pass declares its per-individual fields (measurements, coordinates, addresses are the candidates) and replaces its `null` ceiling. The starting numbers are in Grounding.
- **1,086 other default-restating lines** across 182 fields (`gradeBand: fair` 104, `lifespanMin: 0` 84, `closure: liquidTight` 80 lead). Each is a field owner's decision to add `omitDefault`; state-bearing fields (`quantity`, `lit`) must not.
- **Dead sub-keys inside `by-key` objects** (`details`). Arm D reports top-level keys only.
- **The agent findings left standing:** the 25 field jackets and the tweed and blazer costumes (placeholder), `introduces` on 12 rows, `presence: {offShift: here}` on 5. Real content either varies them or earns a kind.
- **The person kind's garments** are still named `student-shirt` and `student-trousers`.
- **`HerdRegistry.draft`'s redundant `setLifecycleState('alive')`.**

## Critical files

Read first, in this order:

1. `docs/requirements/agent-rows-requirements.md`
2. `docs/subsystems/templates.md` § Inheritance through § The chain fails loudly
3. `packages/server/scripts/pack-roots.ts`: `ratchet` (486), `templateRows` (969), `effectiveRow` (1016), `declaredFieldRules` (1196), `fieldMetaEntries` (1231), `inheritanceIndex` (1308)
4. `packages/server/scripts/check-instanceable-placement.ts`: invariant 12 (around 605 and 689) as the walk to follow
5. `packages/server/scripts/resolved-rows.ts`
6. `packages/server/scripts/check-field-meta.ts`: `KNOWN_PROPS` (523)
7. `packages/server/src/mud/lib/mixin.ts`: `FieldMetaEntry`
8. `packages/server/src/mud/lib/description/Visible.ts` (172, 268)
9. `packages/content/generic-objects/content/stuff/agent/person.yaml`
10. `packages/content/trade-fishing/content/trade/fishing/agent/brown-trout.yaml`
11. `packages/content/saxonberg-lounge/content/world/lounge/agent/*.yaml`
12. `packages/wire/tests/agent-taxonomy.dirty.wire.test.ts` and `packages/wire/tests/test-world-lifecycle.wire.test.ts` (line 139)
13. `docs/lint-family.md` § census, then ratchet, and the four ways a census lies
14. `docs/testing.md` § the wire tier and the scaffold

## Drive record

Final run, owned world, on `38d107cff`+ (master's !755 merged in): **17/17 tests green, requirements steps 1–10 all driven** (step 11, light, is n/a: no new place). `agent-rows.dirty.wire.test.ts` (steps 2–10) and `agent-rows-content.dirty.wire.test.ts` (steps 1, 2, 3, 10). No soak drive.

**What the drive found** (four runs before green, plus a probe of a standing world):

1. ⭐ **A real defect, pre-existing since !695: the Hearts Delight dairywoman wore TWO field jackets.** The agents pass moved the jacket to her seat's `kit` ("moved from the holder's row") and left it on her row's `costume`. Her row no longer states it (D18). A census of every seat's kit against its assignee's costume found no other case. Agent pasted lines 68 → 67. `lint:row-repeats` cannot see this shape (the seat is not a parent); slated.
2. ⭐ **A rule the authoring doc lacked: a person with no seat is out of the story** (cast-in-winter D17's default presence) — alive, and nowhere, so `fends` sees no thirst. The kind-only fixture states `presence: { offShift: here }`, and templates.md rule 3 says so. That line made a sixth `presence` row: agent 67 → 68, a test-only re-pin.
3. Drive mistakes, fixed in the drive: the forge is tended only with someone in the works (`stokes` is presence-gated — the wizard now stands there); a stranger sees a named person by description until introduced ("a wiry gnome in a borrowed shirt"), and an introduced viewer by name ("Mara, behind the bar"); a drink reaches hydration through digestion (reconcile before reading); the outdoor animals are looked at by noon; a restart under load needs the 2,000,000 ms budget; the testbed smith quits for unpaid wages across staged days unless `employment.unpaidStandGameDays` is held at 60 (cast-in-winter's staging, both files restore 3).

**R7, as found:** after the restart none of the three clones was kept (`n: 0` each) — the plaza and the works say *Not kept: what is left in this place is gone at the next restage*. Step 10 therefore proves nothing doubled, not that a clone persists; no persistence was added.

**Seen to fail (B2):** steps 2 (forge dark, wizard away), 5 (both checks), 10 (no jacket after a quit), content 2 (two jackets), content 3 (pitch dark), content 10 (staff by name), 9 (wrong line matched), and 8/9 against their two-row control. Steps 4, 6 and 7 were not seen red: 4 and 6 assert the kind's class and brain, which W2's tests already broke and fixed; 7 is agent-taxonomy's step 9 verbatim.

**The full suite:** first run 54/56 (server 8, trade-drilling 1 — five tests reading a raw row this build thinned, fixed in `fix(agent-rows): five tests read a raw row…`); rerun **56/56 green** on `ce73328c4` (master's docs-only lead merged).

**The walk:** `e2e/tests/agent-rows-walk.spec.ts`, one station (the bar), **1/1 green** against a kept test world (vite on 5173 → server on 2013). ⚠ Vite on another port fails at login: the server's client origin defaults to 5173.
