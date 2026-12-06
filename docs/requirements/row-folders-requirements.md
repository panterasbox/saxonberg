# Row folders — requirements

**Kind:** refactor/sweep. Every row and document sits in its family's folder, and no folder grows past what a person
can read.
**Leads from:** content, with kernel moves (code-mirrored rows carry their `.ts` files).
**Scope estimate:** about 8 waves, a 14-step blocking drive, every pack. Two shared mechanisms change, so the plan owes
a consumer census of each: **how a bare-word document key resolves** (reasons, topics, recipes, emotes, kinds) and
**how scripts and tests read rows** (#213).

Content packs merge into one path tree. A pack shows only its own few files in a folder, so nobody sees the merged
folder fill: `/platform/reasons` holds 255 files, `/platform/idea/cmd/social` 99 controllers, `/stuff/thing` 59 rows.
This build puts every row and document in its family's folder, adds a gate that keeps every folder at 25 or fewer, and
finishes the inheritance leftovers the four taxonomy passes named. Seeded by
[row-composition-slate](../slates/tech-debt/row-composition-slate.md) § *The folder pass*. The reuse ledger is that
slate's § *Reuse ledger for the plan (folder pass)*.

## What a folder is

A folder is **where an author looks for a thing's siblings**. A row's path is its identity: every row, document and
body that cites it stores the path. So a folder is decided once, by what the thing **is** (its family, the kind it
extends), and never by when it was written or which pack shipped it. A reader who opens a folder should see one family,
small enough to scan.

## What already exists

- **Four taxonomy passes** (agent, place, thing, idea) gave every family a kind or a class. Arm P is armed on all four
  branches (agent 68, place 429, thing 924, idea 1,735).
- **The folder/leaf rule:** a row may sit under another row only when that row is a zone. Intermediate folders need no
  row.
- **Bare-word documents:** a refusal is cited by its code (`not-holder`, about 2,500 citations), a topic by its dotted
  key, a recipe, emote or document kind by its name.
- **Already nested:** aromas (their folder is their parent), the world's zones (a thing's zone is its folder), a few
  kind folders.
- **Builds in flight that add files to the crowded folders:**
  - privacy-holes: 33 reasons, controllers in civics, shell and system;
  - broadcast (!791): 13 reasons, 4 kinds, 5 stream controllers;
  - mind: 3 system controllers, 2 testbed things, a settings file.
- **Issue #213:** one shared row reader for scripts and tests. The idea-rows build found five readers that missed
  kind-extending rows.

Therefore what is genuinely new here is the folder rule and its gate, the moves themselves, bare-word keys that survive
a move, the shared row reader, and three leftovers.

## Goals

- **Every folder holds one family and at most 25 files.** A folder that would exceed 25 splits by family further.
- **An author finds a thing's siblings in its folder,** and a new row goes in its family's folder, told so by the gate
  before merge.
- **An author still writes the bare word** for a refusal, topic, recipe, emote or document kind; a folder never changes
  what they type.
- **The game reads and behaves as before.** The only perceivable changes are the washes' honest dose and one set of
  sexes everywhere.
- **Every gate and test reads rows the way the game does,** inheritance included.
- **The ceilings fall:** another kind pass on each branch's remaining clusters.

## Non-goals

- **Moving a file between packs:** a pack keeps what it ships. → nowhere, deliberately.
- **Renaming a row's leaf:** only folders change. → nowhere, deliberately.
- **Aliases for old paths:** stale stored data is cleared by a content reset at deploy (P22). → nowhere, deliberately.
- **The composition primitive, a realm-level house bank, the other slate non-goals** → row-composition-slate, unchanged.

## Placement

Every pack's `content/` tree, and the kernel's `platform/` source where a row's path is its code file's path. No new
pack. A second pack adding to a family needs no code: it puts its file in the family's folder.

## Collisions

- **Every citer of a moved path:** rows, code, tests, wire drives, docs. The plan's census lists them; `lint:family`
  and a grep for each old path must find none.
- **Stored data:** `content`, `documents`, `pack_installs` and `location_graph` store paths and are kept across the
  nightly reset. **They are reset at deploy**, and the MR carries the note. Players' own documents (`/home/…`, maps) do
  not move.
- **The three builds in flight** add files to crowded folders. Whichever lands later puts its files in the new folders.
  The gate tells it where, and this build merges master before each wave.
- **The world's zones:** a place's folder is its zone. Places are only regrouped where a zone allows it, and a place's
  zone never changes.

## The surface

- **The command sheet:** none. No verb, subcommand or option changes; `help` still lists by category.
- **How a person gets a verb:** unchanged.
- **The transcript:**

  ```
  > drink wash                 (a cup of distiller's wash, about 8%)
  (a body is affected by about 15 g of ethanol, not 2: the honest dose)

  > enroll                     (any people)
    Sexes: male, female, intersex    (the same set everywhere a sex is checked)

  (every refusal, help line and recipe reads word for word as before)
  ```
- **What others see:** none changes.
- **Names:** folder names. Each is the family's own name: the kind or class it extends, or for documents the subject
  they share (reasons by subsystem, controllers by sub-area within a category, singletons by role, settings by
  subsystem, topics by family).
- **Defaults and settings:** none.
- **Costs and who may:** none.
- **What happens on its own:** none.
- **Who carries it:** not applicable; no state of a body changes.
- **The author's surface:**
  - a new row goes in its family's folder;
  - the gate refuses a folder over 25 and names the family to split by;
  - the gate refuses a bare-word name that repeats within its kind;
  - authors keep writing `refused('not-holder')`, `topic: shell.error`, a recipe's name;
  - gates and tests read effective rows through one reader.
- **The screen:** none.

## Surface decisions

- ⚖ **Rows and documents both; family plus a cap of 25; code-mirrored rows included; bare words stay**
  (owner, 2026-12-06).
- ⚖ **The leftovers joined:** #213, the washes' dose, one sex vocabulary, the ceiling tails (owner, 2026-12-06).
- **A folder is a family, never a pack or a date.** *Lens 2: an author looks where the thing is.*
- **A family over the cap splits by its own sub-families** (a kind's kinds, a subsystem's areas), never alphabetically.
  *Lens 2.*
- **The washes dose by strength,** as every spirit now does. *Lens 1.*

## Lens pass

- **1 Pedagogy.** A folder teaches the family. The washes' honest dose finishes idea-rows' rule.
- **2 Creative expression.** An author finds siblings to copy from and a kind to extend. The gate says where a new row
  goes. Bare words keep authoring unchanged.
- **3a Immersion.** None changes, except the washes no longer being near-water. **3b Participation:** none.
- **4 Values.** None.
- **5 Continuity.** Paths change once, by rule. The deploy-time content reset is the cost, paid in pre-alpha while it
  is cheap.
- **6 Economy.** None.
- **7 Governance.** None.

## The drive

Every step is `instant` or `short`. Steps assert through player verbs (`player`) unless marked `staged`.

### Blocking drive

1. **Refusals read as before** (`instant`, `player`): trigger five refusals from moved reason folders (moderation,
   court, hiring, aether, a generic one). Each line reads word for word as on master.
2. **Commands** (`instant`, `player`): `help social`, `help system`, `help shell` list the same verbs as on master. Run
   one verb from each moved controller folder.
3. **A singleton from a moved folder** (`instant`, `player`): use a registry, a catalogue and a source each, for example
   `office`, `competence` and `power`.
4. **Recipes** (`short`, `staged`): craft one recipe each from smithing, cooking and hospitality. Each makes what it
   made.
5. **Emotes and topics** (`instant`, `player`): three emotes read as before; a shell error carries its topic.
6. **Things from moved folders** (`instant`, `staged`): `look` at and use a garment, a farm crate, a cut, a clay
   vessel, a tanning pack, a smith's part and a spirit bottle. Each reads as before.
7. **Materials** (`instant`, `staged`): `assay` a cheese, a muscle cut and a petroleum oil. Their figures read as
   before.
8. **Zones** (`instant`, `player`): walk Terminus' streets into the general store. Each place reads its own zone and
   light as before.
9. **The washes** (`short`, `staged`): drink a cup of wash. It affects the body by its strength, about 15 g of ethanol
   for 250 ml.
10. **Sexes** (`instant`, `player`): `enroll` a people and choose intersex. The body that results reads the same sex in
    its dossier.
11. **Disciplines and settings** (`instant`, `player`): `competence` lists every discipline; `settings` lists the same
    keys as on master.
12. **The gate** (`instant`, `staged`): a planted 26th file in a family folder fails and names the family; a planted
    repeated reason code fails; a planted row outside its family's folder fails and names the folder.
13. **Restart** (`instant`, `staged`): restart the world. Steps 2, 6 and 8 read as before, and a Duncan Hall dorm room
    reads back.
14. **Fresh content** (`instant`, `staged`): on a database reset as the deploy note says, the world boots and steps 1
    and 6 hold.

### Soak drive

*None.*

## Acceptance criteria

- No folder holds more than 25 files, and each holds one family.
- Every refusal, help line, recipe, emote, thing, material and place reads and behaves as before.
- An author writes the same bare words as before.
- A cup of wash affects a drinker by its strength.
- Every people's sexes are the same at enrollment and in the body.
- A planted crowded folder, a repeated bare word and a misplaced row are each refused before merge.
- After a content reset and a restart, the world reads as before.

## Cross-references

- [row-composition-slate](../slates/tech-debt/row-composition-slate.md) § *The folder pass*, § *Reuse ledger for the
  plan (folder pass)*, § *What the idea-rows build left*
- [templates.md](../subsystems/templates.md) (the folder/leaf rule), [content-packs.md](../subsystems/content-packs.md)
  (a document's path under its pack's root), [document-store.md](../subsystems/document-store.md),
  [response-envelope.md](../subsystems/response-envelope.md) (reason rows), [topics.md](../subsystems/topics.md),
  [lint-family.md](../lint-family.md)
- Issue #213; review question P22
