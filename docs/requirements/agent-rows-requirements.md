# Agent rows — dedupe and guardrails — requirements

**Kind:** refactor/sweep
**Leads from:** content. The rows are most of the diff. The kernel change is small: fields declare whether they are per-individual, and two gates read that declaration. The first consumer is the agent branch's own 153 rows, in this build.

The agents pass (!695) gave every person one kind and moved job work onto the job's seat. It did not remove the boilerplate in the rows. The rows still repeat what every row already gets, and they teach whoever copies them next. That will be the authoring agents who write the real cast next year, starting from the rows that exist. **This build does two things:**
1. Make the existing agent rows state only what is theirs, using inheritance wherever a value is genuinely shared.
2. Put guardrails in place, so a future author who copies a row, or who duplicates instead of finding the common parent, is stopped and pointed at the pattern.

⚠ **Most content is placeholder.** A repeated value is not automatically a missing parent: 96 rows say `homo sapiens` because test content stood up the same species everywhere, not because the cast should share one. This build must not turn placeholder repetition into structure. Owner, 2026-11-30: *"the content is lying to you about a pattern that should not exist. we want a diverse cast of characters."*

Seeds: [row-composition-slate](../slates/tech-debt/row-composition-slate.md) (its *Reuse ledger for the plan* section is this build's) · [templates.md § Inheritance](../subsystems/templates.md) · [identity.md](../subsystems/identity.md) · the agents pass, !695.

## What already exists

- **The person kind.** It is abstract: rows extend it and nothing clones it. It states three plain garments and the body-needs brain. 128 of the 153 agent rows extend it. A kind can't be cloned, an entry can be removed in a child, and `behaviors` merges by entry.
- **Inheritance algebra.** `extends:` is single-parent and resolved at read. Each field declares its merge rule (replace, by-key, by-entry, never). `class:` inherits too.
- **Seats.** A job's standing work (`duties`) and its clothes (`kit`) live on the job's seat in the business row, not on the person.
- **The resolved-row dump and diff.** These came with the agents pass. They print every row's data after inheritance, before and after a change, which is how a pure refactor proves it changed nothing.
- **Existing gates.** Gates already catch an orphan data key (one the class doesn't declare), a missing or cyclic parent, an abstract row named to mint, and the naming rule for kinds. **No gate notices a line that states what the row already gets**, and none notices the same value pasted onto many rows that share no parent.
- **The reference venue.** The bar's five staff are the rows written closest to final. They are already diverse (half-orc, dwarf, human…), and they carry the same dead lines as everyone else (`lifecycleState: alive`, `register: indefinite`). The exemplar teaches the copying.
- **Builds in flight.** The-exchange touches 2 agent rows; sleep and moderation-go-live touch none. No sibling touches the template docs or the row gates.

**Measured on master (13a50adfd), 3,811 rows:**

| repeated line | where | what it is |
|---|---|---|
| `register: indefinite` | 1,196 rows (agents 88, things 1,059, places 18, other 31) | **the default**, so every one is a dead line |
| a child's `class:` equal to its parent's | 108 rows | dead: class inherits |
| a child's data value equal to its direct parent's | 127 lines | dead: the value inherits |
| `lifecycleState: alive` | 148 agent rows | genuinely shared by every authored creature, but stated per row |
| `_speciesPath: …sapiens` | 96 agent rows | ⚠ placeholder repetition, **not** a shared value |
| `costume: [field-jacket]` | 25 agent rows | placeholder clothing across a dozen trades; it is the person's, not the job's |
| `archetype`, `dispositions`, `competence` | 24 / 19 / 4 | who the person is (the dossier), so per-individual by nature |
| `behaviors` (fish) | all 6 fish | genuinely shared by a kind of animal |

Animals (25 rows) share almost nothing beyond `lifecycleState`, the dead `register` line, and the six fish's identical behaviors.

**Therefore what is genuinely new here is:**
- a per-field statement of **per-individual versus inheritable**;
- a gate for **dead lines** (a value the row already gets);
- a census for **missing parents** (an inheritable value repeated across rows that share no parent);
- **one or two animal kinds**;
- **an authoring rule** where future authors will meet it.

The rest is deletion.

## Goals

- **Every agent row states only what is its own.** No line repeats what its kind or the engine already gives it, and every creature row extends a kind.
- **A value shared because it's true of a kind is stated once, on the kind.** A creature's being alive is stated on the person kind and the animal kinds; the fish's shared behaviors on a fish kind.
- **Placeholder repetition stays visible as per-row choices,** never baked into a kind. Species, names, pronouns and the dossier remain each row's own, and stay required.
- **No row anywhere in the tree carries a dead line.** That's the 1,196 default `register` lines, the 108 restated classes and the 127 restated parent values: pure deletions, proven by an empty resolved-row diff.
- **A future author is stopped, not merely advised:**
  - a dead line fails the gate, with the line named;
  - pasting an inheritable value onto rows with no common parent is counted, and the count can only fall;
  - the per-individual fields are declared, so neither the census nor an author mistakes a placeholder for a pattern.
- **The authoring rule is written where an author will meet it,** and the bar's rows (the reference venue) are clean enough to copy.
- **Every existing NPC and animal reads and behaves exactly as before:** same words, same clothes, same work, alive.

## Non-goals

- **A diverse cast, real species, real clothes.** That's authoring content, which waits for next year's NPC authoring. → nowhere in this build, deliberately. The rule and the gates are what this build leaves for it.
- **Kinds below person (tradesperson, laborer, shopkeeper).** The data shows no shared inheritable lines that would justify them: job work and clothes are the seat's, and the archetype and dispositions are per-individual. → the missing-parent census will show it if real content ever creates the need.
- **Moving the field jacket to seats.** On these 25 rows it's placeholder personal clothing, not a job's kit. Moving it would change behavior: a stand-in would gain it and an off-shift person would lose it. → stays on the rows. The census counts it as a known placeholder finding.
- **The places, things and ideas passes.** → their own passes, in the owner's order. This build's gates are tree-wide, so those passes inherit them and start from a measured census.
- **A composition primitive (snippets a row includes).** → row-composition-slate, still gated on content volume.
- **A machine-readable "placeholder" flag on content.** → nowhere, deliberately. The gates and the reference-venue rule carry the message without a new mechanism.
- **Master's red gates** (the Wharfside dyer's dossier, the Rejection roustabouts' institution). → their owning content's next touch. These are lint findings, not boilerplate.

## Placement

- **Platform:** the field declarations and the two gates. Every pack's rows are subject to them.
- **The generic-objects pack:** the animal kind or kinds, beside the person kind, at `/stuff/agent/`.
- **Each owning pack:** its own row deletions.

A second NPC needs zero code: a row that extends a kind and states its name, species and words.

## Collisions

- **Every agent row** in the tree (153), across the terminus, rejection, hearts-delight, hollow-mere, lounge, trade-*, system-* and test-fixtures packs. The bar staff are the reference rows, so they get the most care.
- **The 1,059 thing rows with the dead `register` line.** These are one-line deletions in nearly every pack.
- **The-exchange (build-1)** edits 2 agent rows. Whichever lands second takes a trivial merge, and the gate will catch a dead line it reintroduces.
- **The person kind's three garment rows** (`student-shirt`, `student-trousers`) are still named for the retired student outfit. Renaming them is a content decision about plain clothes, and stays out of scope.

## Surface decisions

### Is species a shared value? — No, it's per-individual.
Every character chooses its species, and the row must say it. **No kind defaults it.** The 96 `sapiens` rows stay as they are, because changing them is authoring. *Lens 2* (an author's cast is theirs to make diverse) and the owner's ruling.

### Where does "alive" go? — On the kinds, stated once.
An authored creature is alive. The person kind says so, and so does each animal kind, so no individual row states it. A row may still say otherwise. *Lens 2* (state it once, override where true), and the owner's standing rule: *declare on inherited rows, not in implicit code*.

### How many animal kinds? — Only what removes lines.
One kind every animal extends (alive, the animal's defaults), and a fish kind under it for the six fish's shared behaviors. Draft, kept, wild and livestock share no inheritable lines beyond that, so they get no kinds. Their classes already carry the difference. *Lens 2*: a kind earns its place by the lines it removes from two or more rows.

### Which fields are per-individual? — Who this one is.
- Name, pronouns, species.
- What it's called and how it's described: keywords, short and long descriptions, alternate names.
- The dossier: archetype, dispositions, competence, prologue.

A per-individual field may still repeat across rows. The census never counts it, and authoring guidance says to choose it. Everything else is inheritable, so repeating it across unrelated rows is a finding.

### Does the dead-line cleanup cover the whole tree? — Yes.
The owner set this pass to agents only, and the kinds and structural work stay agents-only. But the 1,196 dead `register` lines are the single most-copied antipattern in the tree. Leaving 1,108 of them outside agents would keep the misleading example in front of every future author and force the gate to start with a ceiling of 1,108 instead of 0. Deleting them is mechanical, and an empty resolved-row diff proves it. *Lens 2* decides it. ⚠ It's the one place this build reaches past agents; it's flagged here so the owner can cut it.

### Dead lines get a hard gate; missing parents get a ratchet.
- A dead line is never right, so its gate holds at **0**.
- A missing parent can be a placeholder truth (the jackets), so its census starts at **today's count, which may fall and never rise**. Census, then ratchet.

### Where does the rule live? — Where future authors will read it.
- A short authoring section in the templates subsystem doc.
- A pointer from the identity doc, which an NPC author reads.
- One row in the antipatterns doc.
- One line in CLAUDE.md, because it's the one file every agent loads.

The gate messages themselves point at the rule. The bar's rows are named as the reference.

## Lens pass

1. **Pedagogy.** Nothing a player learns changes; the world reads identically. What this teaches is the authors: a row is the difference between a kind and an individual. That is derivable, and the gates make it so.
2. **Expression.**
   - *Constant:* what every creature is (alive, a body, the kind's defaults).
   - *Variable:* who it is (name, species, words, dossier), and clothes, which default from the kind and are overridable per row.
   - Named-work test: *a dwarven barkeep with a past* is the bar's Mara. She is a kind plus her own lines, with nothing else to write and nothing copied.

   The gain is that an author's eye lands only on what makes a character theirs. Expression decided species, the kinds and the tree-wide cleanup.
3. **Immersion (3a).** Nothing a player sees changes. The risk is a deletion that changes a word ("an" against "the"); the empty resolved-row diff and the drive's look-throughs rule it out.
3. **Participation (3b).** No new role. Next year's authors, human or agent, get a structure that resists the lazy path.
4. **Values.** One undecidable choice: whether placeholder repetition should be "fixed" by inventing variety now. Decided no. Inventing a diverse cast is authoring, and fake variety is a worse lie than honest repetition.
5. **Continuity.** Epoch-neutral. Kinds and gates answer the same in any epoch's content.
6. **Economy.** It produces nothing and consumes nothing. Who pays: a future author, by fewer lines and a gate that says why. Was the demand there first? Yes: the agents pass showed it, and the owner asked for it.
7. **Governance.** No person is judged. The gates are tier B (whoever ships the code), and the appeal is the owner's.

## The drive

Everything here is `instant`, or `staged` with a wizard's clone. There's no clock, so **there is no soak drive**. Each step says how its assertion is made.

### Blocking drive

1. **The bar reads as before** · `instant` · `player`. Walk into the lounge bar and `look`.
   - The staff are listed as they were: *an old, easy-handed half-orc*, *a steady, watchful dwarf tending bar*, *Dave the Barkeep*.
   - `look augie`: he is dressed in what he wore before.
2. **Working people work as before** · `short` · `player`.
   - At the testbed works, the smith is on shift in her seat's jacket and keeps the forge.
   - At Hearts Delight, the dairywoman wears her own field jacket.
3. **Animals read as before** · `instant` · `player`. `look` at a mule at the stables, the testbed cat and the Hollow Mere frog: each is named as before and alive.
4. **A fish is still a fish** · `staged` · `staged`. A wizard clones a trout.
   - It is alive and behaves as a fish: its fish behaviors are present.
   - It reads as *a brown trout*.
5. **A new person from the kind alone** · `staged` · `staged`.
   - A wizard writes a new NPC row stating only: extends the person kind, a name, pronouns, a species (not human), and a short and long description. Then they clone it.
   - It stands alive, dressed in the kind's plain clothes, introduced with the right article, and it fends for itself (gets thirsty, drinks).
6. **A new animal from its kind alone** · `staged` · `staged`. The same, with a new animal row stating only its kind, species and words: it stands alive.
7. **A kind can't be cloned** · `instant` · `staged`. `clone` the animal kind: refused as *a kind, not a thing*.
8. **The gate stops a copied dead line** · `instant` · `staged`. An author adds a row that states `register: indefinite` (copied from an old row), or restates its parent's class. The gate fails and names the line and the row.
9. **The gate counts a pasted value** · `instant` · `staged`. An author pastes the same inheritable line onto three new rows with no common parent. The census rises above its ceiling and fails, pointing at the authoring rule.
10. **Restart** · `short` · `staged`. Restart the world: the bar staff, the smith, the mule and the cloned person and fish all read back the same, alive and dressed, nothing doubled.
11. **Light.** No new places; n/a.

### Soak drive

None. Nothing here runs on the clock.

## Acceptance criteria

- No agent row states a value its kind or the engine already gives it, and every creature row extends a kind.
- No row in the tree states a dead line (the default `register`, a restated class, or a restated parent value).
- Every existing NPC and animal reads, dresses and works in play exactly as before. A player walking the bar, the works, the stables and the dairy sees no difference.
- A new NPC or animal can be written by stating only its kind, name, species and words, and it plays as a complete creature.
- Species, names and the dossier remain each row's choice. No kind supplies them.
- An author who copies a dead line, or pastes an inheritable value across unrelated rows, is stopped at the gate with the line named and the rule pointed at.
- The authoring rule can be found from CLAUDE.md, the templates doc and the identity doc. The bar's rows, as the named reference, are clean.

## Cross-references

- [row-composition-slate](../slates/tech-debt/row-composition-slate.md): its seed, and the reuse ledger for the plan
- [templates.md](../subsystems/templates.md) § Inheritance, § A parent's class need not be the child's
- [identity.md](../subsystems/identity.md): Cast and Extra, the dossier
- [employment.md](../subsystems/employment.md) § A seat's duties and kit
- [lint-family.md](../lint-family.md): census, then ratchet
- The agents pass, MR !695
