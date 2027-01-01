# Content packs

The **content-pack** substrate: game content lives in standalone,
git-versioned packages — `content/` (rows) and `documents/` (documents),
the installer's jurisdiction, and, at the **capability rung**, `source/`
(the TypeScript classes that content names) — and a single **installer**
reconciles the first two into MongoDB at boot and on demand while the kernel's class-path resolver
serves the code. The pack files are the **source of truth**; the database is a
*derived install* of them. It replaced `SeederManager` outright (wave
3) — it gives content real version control (git, on the files) and a
clean deliverable boundary, decoupled from the kernel's release cycle.

**Nineteen packs ship today** (capability packs, arcana first, 2026-08 —
the rung after wave 4b's *pack zero, and the end of `core`*), and
**every template row in the world comes from one of them**: there is no seeder, no code
manifest, no `seeds/` tree. The table is in *§ The shipped packs*. The
short version: **platform** is pack zero — the controller templates, the
registries and catalogues, the marshallers, the closed vocabularies, the
Compact's institutions (`/compact/executive/organization/prime-minister`, `/compact/executive/organization/press`), the
namespace roots and the landing shell (`/platform/place/void`), plus the
settings, the standing subjects, the curated blueprints and every engine
verb's command view — and **it alone is a bootable world** (the
platform-only e2e proves it every pipeline). Everything else `dependsOn`
it: **nature** (what is there before anybody makes anything),
**arcana** (magic, and the first *capability* pack), the packs of goods
(**cuisine**, **arms**, **clothing**, **furniture**, **tools**, **tableware**), the
social packs (**expression**, **wiki-starter**), the five
**corpo-{aevex,goodkin,hollis,veshko,vionne}** (each now an
*organization* with its own chart), the three industries
(**trade-smithing**, **trade-cooking**, **trade-hospitality**),
three localities (**newbie-wilds**, **panterasbox-lounge**,
**hearthworks**), and **world-seed** — the TRANSITIONAL pack holding
the locality rows the retired `SeederManager` used to insert, deleted
piecewise as wave 5 homes each remaining locality.

A pack no longer only ships rows. Its manifest **declares what the rows
need** (*§ The requires phase*): the groups it needs to exist, the
**title** it claims over the extents it ships into (a pack's paths must
lie under a claim — its own or a host's — or the install refuses), who
**maintains** it (a group, or an organization — the executive holds the
platform; a corpo holds its own branch), and which of its rows are
**eager at boot** and why (*§ The boot union*). The seeders'
`config/groups.yaml` and `config/parcels.yaml` are gone: a group or a
title is declared by the pack whose content needs it.

**The DB is a cache of the packs.** Since the pack-installer build
(2026-08) the templates collection is named **`content`**,
and every install is **three-way** against a per-deployment install
record (`pack_installs`): a row the pack changed is updated, a row the
database changed is kept, a row both changed is a **conflict** —
reported, never merged. The `pack` verb is
gated on **title over `/compact/executive/organization/prime-minister`** — the executive's own
staff (the Prime Minister and whoever the office appoints), never the
wizard axis; the wave-2 `pack-installers` committee folded into the
executive.

> **Scope.** Two rungs of the downloadable-content ladder (roadmap
> Framework 13: Content / Capability / Full; the content-packs slate's
> *data pack · capability pack · mod*). A **data pack** ships content and
> assumes the kernel already provides the classes its rows name. A
> **capability pack** ships those classes too, under `source/`, imported by
> the kernel's class-path resolver exactly as the kernel's own — and
> **most packs will be capability packs**: the rung is a fact about a
> `source/` directory, not a pack's identity. What neither may do is add an
> Api or reach past the kernel's author surface; that is the *mod* rung,
> a kernel MR. The `requires-kernel` check enforces the line — a pack's
> classes must resolve, and it records *where* (§ The capability rung).

## The shape of a pack

A pack is a monorepo package (`packages/content/<pack>/`, its own repo
once the monorepo is broken up) named `@saxonberg/content-<id>`. Its
files sit in three folders, one for each tree the game has:

```
packages/content/trade-hospitality/        root: /trade/hospitality
├── package.json                           # `dependencies` name the packs it depends on
├── pack.yaml                              # the manifest
├── content/thing/back-bar.yaml            # a row        /trade/hospitality/thing/back-bar
├── documents/cmd/crafting/mix.command-view.yaml
│                                          # a document   /trade/hospitality/cmd/crafting/mix
└── source/thing/IceBin.ts                 # code         /trade/hospitality/thing/IceBin
```

- **`content/`** holds template rows, **`documents/`** holds documents,
  and **`source/`** holds TypeScript (a *capability pack* is one that has
  it).
- ⭐ **The folder is the address.** A file's place inside its tree is its
  address on the pack's own ground, the manifest's `root:`. An author
  arranges the folders as they like: no folder's name means anything more
  than the path it makes.
- ⭐ **The name says the kind.** A document is `<name>.<kind>.yaml`, and
  the kind is the last part before `.yaml`, never part of the address:
  `act.emote.topic.yaml` is the topic `act.emote`. The kind must be one a
  pack declares (§ *Document kinds*), or `settings` or `wiki`, which the
  installer files by rules of their own.
- **The file holds the data.** Every document is YAML. A script is
  `<name>.msh.yaml` with its text in `source: |`; a wiki page is
  `<slug>.wiki.yaml`, its fields at the top and its markdown in
  `body: |`. A script's errors count lines from the script, not from the
  file.
- **What lies at the ground itself** is filed beside the tree's folder:
  `content.yaml` is the row at the root (`/trade/hospitality`), and
  `documents.<kind>.yaml` is a document there.
- **`quantity-tags.yaml`** beside the manifest holds the unit and scale
  tag tables (nature's). It has no address.
- **Data a class reads beside itself** may sit in `source/` as YAML or
  JSON (`SourceTreeApi.readYamlResource`). It has no address either. A
  file there that states `class:` or `extends:` is a misplaced row, and is
  refused.
- `readme/`, `__tests__/`, `wire/` and loose files such as `README.md` lie
  beside the trees, and the game does not read them.

#### `grounds:` — the other ground a pack stands on

Most packs stand on one ground, their root. Some file entries in a place
another pack keeps (a page in the wiki, an address, a ticket agency), and a
few found a root beside their own (the platform's `/home` and `/forum`).
Their manifest says so, a folder's name to the address it means:

```yaml
id: saxonberg
root: /world/saxonberg
grounds:
  wiki: /wiki
  address: /address/saxonberg
  moderators: /guild/moderators
```

```
content/address.yaml                          /address/saxonberg
documents/moderators/offices/clerk.office.yaml    /guild/moderators/offices/clerk
documents/wiki/guide/scrolls.wiki.yaml        /wiki/guide/scrolls
```

Only the first folder is read so, and only in `content/` and `documents/`:
code is always on the pack's own ground. ⭐ It is how a pack stands on ground
that is rightly its own, and never a way to leave a thing on a neighbor's.
A ground is one pack's, or lies in a **register** its keeper opens to
everybody in its own manifest (`registers: [/wiki, /address,
/platform/programs]`, the platform's; `/system/tpa/agencies`, the TPA's).
`lint:pack-layout` refuses any other.

#### `elsewhere/` — what has no ground yet

A file on ground the manifest does not name goes under
`elsewhere/<first segment of the address>/`, with the same folders inside
(`elsewhere/stuff/content/thing/cup.yaml` is `/stuff/thing/cup`). ⛔ No pack
has the folder but `test-fixtures`, which stands rows wherever a test needs
them, and none may start one (`scripts/elsewhere-baseline.txt`, empty).

#### One place says the rule

**`PackLayout`** (`mud/lib/pack/PackLayout.ts`) is the whole rule, in both
directions: `read` turns a file into its tree, address and kind, and
`fileOf` turns an address back into the file. The installer and the lint
scripts both ask it. Scripts and tests reach the packs through
`packages/server/scripts/pack-roots.ts` (`packFiles`, `shippedDocuments`,
`templateRows`, and `rowFile` / `documentFile` / `sourceFile` for one file
by address); the game asks `PackApi.shippedDocuments(kind)`. Nothing else
joins a pack's folder names into a path. **`pnpm lint:pack-layout`** holds
all of it at build time: every file reads, the `elsewhere/` counts, and
nobody else spells the folders ([lint-family.md](../lint-family.md)).

#### What is refused

Nothing is guessed and nothing is skipped. A file in the wrong place
**stops its own pack**, named in the install log and on the pack's record
(`failed` at step `read`); every other pack installs and the world boots.
The sentences say what to do:

- `documents/recipes/martini.yaml does not say its kind. Name it martini.<kind>.yaml.`
- `content/recipes/martini.recipe.yaml is a recipe document. Documents go in documents/.`
- `content/notes.md is not a row. Only .yaml files go in content/.`
- `'src/' is not one of content/, documents/, source/ or elsewhere/.`

Refused the same way: a kind no pack declares, two files that make one
record, a row whose `data:` is not a mapping, a setting with no `value:`,
a document that states a `path:` other than where it is filed, and a
manifest with no `root:`.

#### Record keys

The install record names every file by a **record key**. For a row it is
the template path. For a document it is the address less the pack's root
(`/recipes/cocktail/martini`, `/emotes/face/grin`); a document off the
pack's ground, and a kind declared `in-tree:` (a command view:
`/platform/cmd/perception/look`), keeps its whole address. A kind whose
files also state their `path:` is keyed `/<dir>/<leaf>`. A settings file
is `/settings/<name>`, a subject `/subjects/<name>`, a wiki page
`/wiki/<ns>/<slug>`. `pack diff <id> <path>` takes the key.

### ⭐ A trade, and a pack of goods

A pack rooted at `/trade/<industry>` ships how a thing is made; a pack rooted at
`/goods/<pack>` ships what people get, its rows at `/goods/<pack>/<branch>/…` and its
documents at `/goods/<pack>/<kind>/…`, under one title claim. `cuisine` is the first
(2026-12-29): the crops, the food, the drinks and their recipes.

- **A substance has one owner**, the pack whose process makes it (or that grows it).
  Bread is baking's and ale is brewing's; two rows for one stuff would be two different
  things to a palate, a pile and a pour (`lint:one-substance`).
- **As many goods are made of it as anybody likes.** Another pack's version of a good
  `extends:` it and states what differs.
- **The goods depend on the trades, never a trade on the goods** (`lint:goods-packs`).
  A trade asks for what it works by tag.

### The manifest — `pack.yaml`

```yaml
id: panterasbox-lounge      # the sourcePack stamp value; stable
version: 0.2.0            # reserved release label — nothing reads/enforces it
description: …
root: /world/lounge      # the pack's own ground (required; absolute)
maintainers: /world/lounge/groups/lounge   # a group's path, { group: </path> } or { organization: </path> };
                          # default `<root>/groups/maintainers`
requires:                 # what the rows need — see § The requires phase
  groups:
    - { path: /world/lounge/groups/lounge, purpose: the lounge team }
  title:
    - { extent: /studio,    holder: { group: /world/lounge/groups/lounge } }
    - { extent: /world/lounge, holder: { group: /world/lounge/groups/lounge } }
boot:                     # which rows are eager, and why — see § The boot union
  - { template: /world/lounge/thing/terminal, role: producer, reason: "…" }
```

**The key set is closed** (`MANIFEST_KEYS` in `PackLogic`): `id`,
`version`, `description`, `root`, `requires`, `boot`, `maintainers`,
`testOnly`.
**`dependsOn` is not a key** — it is *derived* from the pack's
`package.json`: every `@saxonberg/content-<id>` dependency is a pack id
(the `@saxonberg/server` and `@saxonberg/types` lines are the kernel).
One graph: the line that lets a pack's code import another pack's
classes is the line that orders its install and names its hosts. Any other key — a typo, a field from a future wave — is an
**error at read**, and so is an unknown key inside `requires`
(`groups` / `title` only) or inside a boot entry (`template` / `role` /
`reason` / `dependsOn`). A manifest that parses is a manifest the
installer understands in full.

**`root:` is the pack's own ground**, and it is required: every address
in `content/`, `documents/` and `source/` starts there. A manifest
without one stops its pack (*pack.yaml does not say its root.*).
`expression` is rooted at `/expression`, so its emote is
`/expression/emotes/face/grin`; `panterasbox-lounge` at `/world/lounge`,
so its scripts land under the lounge's branch. A document's `owner` is its
pack's root wherever it is filed. Ground that is not the pack's own is
written out under `elsewhere/`, rows and documents alike, and needs a
title claim that covers it like any other path.

Still deliberately minimal about *rows*: the pack's kernel requirement
is **derived**, not declared (*requires-kernel* is the install-time
class-resolve check, below), and *owned paths* are recorded by the
`sourcePack` stamp at install time — the manifest never enumerates
paths. What it does enumerate is **extents** (`requires.title`), which
is a different thing: a claim is a title, and title is declared, never
inferred from a file tree.

`server`'s `package.json` `@saxonberg/content-*` dependencies are the
**single source of truth** for which packs a build ships — adding a pack
to a build is adding a dependency line.

## Discovery

`PackLogic` discovers packs by reading the `@saxonberg/content-*` keys
from the **deployment manifest** — the root `package.json` of the
workspace, or wherever `SAXONBERG_DEPLOYMENT_ROOT` points (default: the
nearest ancestor of the server package whose `package.json` carries a
`@saxonberg/content-*` dependency). **The server never depends on a
pack**; installing one is `pnpm add @saxonberg/content-<id>` in the
deployment, and when the packs are their own repos that manifest is the
only file that changes. Each name resolves to its on-disk root via Node
module resolution from that manifest (`createRequire(<root>/package.json)
.resolve('<pkg>/package.json')`), layout-robust across dev (`tsx`) and
prod (also `tsx`). A pack with a `source/` dir is a **capability pack**:
discovery registers its `source/` against every namespace root it holds
(the manifest `root` + each `requires.title` extent) in the class-source
table (`ModuleApi.registerPackSource`) before anything imports —
`PackApi.registerSources()` is that half alone, which `test-bootstrap`
runs so a test resolves `/system/arcana/…` without an install. Packs are then
ordered by the derived `dependsOn` (a stable topological sort; throws on
a cycle; an unknown id is ignored).

**`SAXONBERG_PACKS`** (D10) filters the discovered set: a comma-separated
list of ids (`SAXONBERG_PACKS=platform`), applied *after* ordering. A
pack it names that no shipped pack provides **throws at boot**; a pack
it omits is **ignored** — not installed, and (because `bootManifest`
reads the same filter) not booted, even when an earlier unfiltered boot
left its record behind. Unset or empty means every discovered pack.
`platform` always sorts first: every other pack `dependsOn` it.

### ⭐ A test-only pack (`testOnly: true`)

A pack whose manifest says `testOnly: true` is the test suite's own
scaffold — `test-fixtures` is the only one
(test-world-lifecycle, 2026-11; [testing.md](../testing.md) § The
scaffold). It holds two things: the **testbed** at `/world/testbed`, which
drives stand in and stage around, and — since launch-world-fold
(2026-12-11) — the **reference world**: Terminus and every placeholder
locality, the ten former packs (terminus, eternal-university, hearthworks,
hearts-delight, hinkley-hills, hollow-mere, waponi-woo, rejection,
newbie-wilds, world-seed) folded in whole at their unchanged paths, so the
manifest's root is `/world/terminus`. ⭐ **A live world boots none of it**:
the deploy's pack set is the lounge, the bar and the trades, and every live
row still pointing into the reference world is on the plan's break list
(go-live work). A test that needs a Terminus row names `test-fixtures` in
its `packs:`. It installs **only in a test environment**
(`SecurityApi.isTestEnvironment()`: a world the wire runner, CI or the soak
lane booted with `SAXONBERG_TEST_WORLD=1`, or a unit test under `VITEST`),
and discovery enforces it in the one function every reader of the pack set
goes through:

- **Outside a test world** the pack is dropped from the set, and the
  installer prints, once per boot: `PackApi: '<id>' REFUSED — a test-only
  pack installs only in a test world (SAXONBERG_TEST_WORLD=1)` — with `; N
  row(s) from an earlier test boot remain in this database` when an earlier
  test boot installed it there (nothing deletes them; no migration).
  `pack status` lists it as `refused (test-only)`.
- **`SAXONBERG_PACKS` naming it** outside a test world **throws** — an
  operator setting cannot say yes for the live world.
- **A pack that is not test-only and depends on one throws**, in every
  world: a pack a live world installs can never come to need a fixture.
  (A test-only pack may depend on another.)

Its dependency line sits in the root `package.json` like every pack's; the
live world discovers it and refuses it on every boot, which is the point.
A mark on the pack rather than on rows is deliberate: a per-row flag would
let a live pack ship half-test content.

## The installer — reconcile by `sourcePack` stamp + content-kind

The installer's job each run is *make the DB match the pack files*. It
lives on the **Api + logic-singleton** pattern (not `backend/` like
`SeederManager`) because it has two callers — the boot path and the
runtime `pack sync` verb — and the gated `PackApi` is the shared surface:

- **`PackApi`** (`mud/api/pack.ts`) — the thin forwarding shell:
  `install()` / `sync(packId)` / `discoverPacks()` and the ops surface
  `status()` / `dryRun()` / `diff()` / `resolve()` / `pin()` / `unpin()`,
  plus the call-shape types (`PackManifest`, `PackReconcileResult`,
  `PackInstallRecord`, `PackConflict`, the report shapes).
- **`PackLogic`** (`mud/platform/idea/api/PackLogic.ts`, `/platform/idea/api/pack`,
  `@internal @Unshadowable`) — the reconcile core; every public method
  gated `FromModule('/api/pack#PackApi')`. All work in module-private
  functions (the `CraftingLogic` precedent), so no intra-singleton
  `this.x()` calls trip the gate.

A single private `reconcilePack(pack, {rehydrate})` is the one
implementation; `install` and `sync` differ only in the re-hydrate tail.
Inside it, every shipped kind rides **one strategy interface**
(`KindStrategy<F>`, module-private — the content-pack-units Part C
interface): the target collection, the record key, the db-key query, the
rendered row, the hash preimage, the go-live side effect, and an optional
`flatKeyOf` / `flatKeysOf` for kinds whose keys (or typed words) form a
flat namespace. One
`computeKindPlan` (pure — reads only) and one `applyKindPlan` (the
writes) drive all three kinds, so the reconcile policy is written once.
**Dry-run is the planner with the apply half never called** — zero
writes by construction, not by a flag threaded through write sites.

### Content-kind dispatch

What a file is comes from its tree and its name (*§ The shape of a
pack*), and each kind goes to its own backend. The per-row stamp makes
this work identically across backends, which a path-prefix notion of
ownership could not:

| File | Kind | Backend |
|---|---|---|
| `content/**/*.yaml` | **domain** (the template kind) | reconciled into the `content` collection (stamped). Every row states `class:` or `extends:`. The namespace ZONE rows are rows like any other (`content/home.yaml` → `/home`, `elsewhere/wiki/content/main.yaml` → `/wiki/main`) |
| `quantity-tags.yaml`, beside the manifest | **quantity** | loaded into the in-memory tag table via `QuantityApi.loadTagTables(path)` |
| `documents/**/<name>.<kind>.yaml`, for every **declared kind** | **document** (one strategy per declared kind) | reconciled into `documents` (stamped) at the file's address. The file's object is `data`, with no `class:`/`data:` wrapper; the row's `keys` card is derived on the way in (`StoredDocument.cardOf`). ⭐ No kind carries a second name: an emote's verb, a recipe's or archetype's word, a blueprint's id is the address's LEAF, and the files carry no key line. Each file is checked against its kind's `fields:` and, for a catalogued kind, its catalogue's `parse` |
| `documents/**/<section>.settings.yaml` | **settings** | merged into the `app_settings` singleton (**merge-missing**, below). The folder is the author's own; the record key is the file's name, which may not repeat within a pack |
| `documents/**/<name>.subject.yaml` | **subject** | a `subject` document at its address, which the file's `path:` must agree with (`name` → its title, `description`, `board` / `ordered` / `channel` → its surfaces), stamped — the floor build, D20; a vanished file closes its subject (**archive-never-reap**) |
| `documents/wiki/<ns>/<slug>.wiki.yaml`, with `wiki: /wiki` in the manifest's `grounds:` (`documents/<ns>/…` in a pack rooted at `/wiki`) | **wiki** | submitted through `WikiRegistry` AS the pack (**CAS**, below) — never rows |

An **archetype** document (`.archetype.yaml`, libations D11) is `{ label,
industry, capabilities: [{ key, needs, default? }] }`, `needs` one of
`tool`/`heatK`/`bulkSource`/`surface`/`seating`/`coldStorage`, validated by
`Archetype.fromData` and warmed into `ArchetypeCatalogue`. It describes and
materializes **itself**: `archetype.describe()` is the effective floor (the
authored residue plus the rows derived from the industry's recipes) and
`archetype.materialize()` is the derived test venue (a
`PersistentLocation` and each default binding). ⭐ **There is no
`ArchetypeApi`**: both production paths reach the value object and the
catalogue directly.

#### Document kinds — declared, not listed

A kind is a **declaration** a pack ships as `<kind>.kind.yaml`, by
convention under `documents/kinds/` — free text composing traits
(`shipped`, `dated`, `titled`, `filed`, `paper`, …) plus a `fields:`
schema. The installer reads every discoverable pack's declarations first
and the other files after, so a pack may add a kind with no kernel change.
What each trait does, and the write funnel every kind goes through:
[document-store.md](./document-store.md) § *Kinds are declared*.
`wiki` is still not a document (a page has a revision log and a CAS edit
path); `settings` and `subject` are contribution kinds with their own
targets.

**Storage is the document store; search is a catalogue over it.** A
kind earns no collection of its own by being *searchable* —
`SoulCatalogue`, `RecipeCatalogue`, `BlueprintCatalogue`,
`ArchetypeCatalogue` are derived, in-memory, rebuildable projections
shaped for their own queries — lazy, warmed on first use and never
booted — and the store underneath stays path-keyed, with one wildcard
index over every document's derived card. The honest limit is
cardinality, not principle: hundreds of emotes in memory are free, a
prose corpus is not, and find-by-content over the wiki and the law is the
day a real document search is owed.

The **document strategy** is one factory (`documentStrategy(spec, root)`)
per kind: `dbKeyQuery` — `{kind, path}` for every kind (nothing adopts
a row at another path; the adopt-by-natural-key rule went with
`naturalKey`) — a `rowOf` that derives the `keys` card itself (the
installer writes before any persistence hook is loaded), and a
**`stampedQuery`** `{kind}` — ⚠ load-bearing: `{sourcePack}` alone over
`documents` returns every kind the pack ships, and each kind would reap
the others' rows as its own vanished files. Baselines and conflicts
carry the label `document:<kind>` so `pack diff` output names it. The
preimage is `{ data }` only — `path`/`owner`/`kind`/`sourcePack` are
bookkeeping.

> **A row's address is `<ground>/<branch>/…`**: the second part is the
> Stuff branch its class descends from. Nothing a pack installs may live
> under `/lib/`, which is substrate-only. Moving a row to another address
> needs no data migration, because the installer **reconciles**: the old
> row is stamped and its file is gone, so the next boot deletes it and
> inserts the new one.

**Descriptor banks** were the last *side-collection* kind — a flat
`Document` keyed on the item class in `descriptor_banks` — until paths W1
made them the `descriptor-bank` document kind
(`documents/descriptor-banks/<class>.descriptor-bank.yaml`, at
`<root>/descriptor-banks/<class>`). Name banks were the first such kind
and now ride the `name-bank` document kind. Since culture-language
(2026-12-23) a bank belongs to a culture, not a species: the nine
species banks were deleted, and the two banks ship in the
`cultures` pack at `/culture/<people>/name-banks/<people>`, tiered
([culture.md § Names](./culture.md)).

#### The per-kind reconcile policy

| Policy | Kinds | What it does |
|---|---|---|
| **three-way** (default) | domain, every document kind, subject | the A10.4 matrix below; a vanished file deletes a clean row (subjects: archives it) |
| **merge-missing** | settings | a key the `app_settings` singleton lacks is merged in (`merged`); a key the operator tuned with `config` is **kept — never a conflict**; a vanished file keeps every value and drops its baseline. The baseline is the file body, so `pack diff` shows the pack's default against the operator's value |
| **cas** (compare-and-swap) | wiki | a page is created or edited **through `WikiRegistry` as the pack** (`asInstaller: <packId>` — the revision author is `pack:<id>`, the namespace protection walk is skipped); an edit carries the baseline's page `rev` as the CAS token, and a page somebody edited since is a **`wiki-cas` conflict** the registry throws — recorded with the baseline / live / pack hashes, one diagnostic; `pack diff` renders the live page; `resolve --take-pack` edits over the CURRENT rev (the history keeps both); a vanished file **keeps** the page. A page that pre-dates its record (a seeder-made one) adopts with the live `rev` in the baseline — no edit submitted |

**Vanish policies** (`onVanish`): `delete` (the default), `keep`
(settings, wiki — the baseline drops, the row stays), `archive`
(subjects — `Subject.state = 'archived'`, `Channel.archived` /
`Board.archived = true`; the catalogues and the board listing skip
archived rows, the entries stay; a returning file re-activates the row
in place; never a delete).

**Subjects** (D6) are the one kind written *through the seeder's own
shape*: a Subject row (owned by `pack:<id>`) plus its `open-chat`
channel and/or `open-forum` board, with optional name overrides and an
audience group resolved **by name** at the pre-write gate (a missing
group fails the pack). Both sides render to one preimage
(`{name, description, audience, board, channel, channelName,
boardName}`) so the three-way compares like-for-like. ⚠ No `SubjectCatalogue.installSubject`: at boot the installer
runs *before* `BootstrapManager` clones the catalogues, so the rows are
written as Documents through `PersistApi` and the resident catalogues
are invalidated only on a live sync.

**Command views** (D8) are the `command-view` document kind, and the
dispatcher's key is the view's address:
`documents/cmd/perception/look.command-view.yaml` in the platform pack is
`/platform/cmd/perception/look`, a trade's
`documents/cmd/<category>/<verb>.command-view.yaml` is
`/trade/<industry>/cmd/<category>/<verb>`, and a place's own verb sits in a
`cmd/` folder beside what affords it
(`documents/city/university-avenue/cmd/blow.command-view.yaml` in
test-fixtures). The spelling `commandContributions` uses is the same
address with no leading slash and a `.yaml` ending
(`platform/cmd/perception/look.yaml`), and `CommandApi.reload(path)` finds
it. Every view is
validated against the command schema at `read`. **There is no disk
fallback** (wave 3): once `CommandApi.preloadAll` has served the views
from a document store, the store is the *only* source and a miss is a
miss (`getCommand` returns null and says so). The wave-2 counted residue
(*N command view(s) still served from disk*) is gone with the last seven
domain-local views, which moved into `world-seed`. **Offline** — a unit
test, a stripped boot, anything with no store ever preloaded — the views
are read straight from the packs' own files
(`PackApi.shippedDocuments('command-view')`, cached), so the kernel tests
keep working with zero seeding. The module-level `servedFromStore` flag
is what tells the two apart; `clearCache` resets it. A CMS save of a
view that changes its `controller:` or its validator set is **wizard
code trust** (`DocumentLogic`); a cosmetic edit goes live through
`CommandApi.reload` without a restart.

### The `sourcePack` stamp

> ⭐⭐⭐ **The stamp is also the line between a PACK and a REALM, and the
> reconcile already enforces it.** `stampedQuery` narrows every reconcile
> to rows carrying that pack's own id, so the content tree holds **two
> populations**:
>
> | | `sourcePack` | what it is | who touches it |
> |---|---|---|---|
> | **packaged** | present | **somebody's creative output** — distributed, versioned, reinstallable | its pack's installer |
> | **local** | absent | **this realm's own history** — minted by play | no installer, ever |
>
> **A pack ships creative output, never state.** Content minted by play —
> a household, a chain of title, a grave — is unstamped by construction,
> and a reinstall cannot touch it. ⭐ That is what makes generated content
> safe as *ordinary* content: it is a template row with the full
> toolchain (CMS, MQL, `git`, the parcel's access rules) and no installer
> has any claim on it.
>
> ⚠ **Two consequences the boundary needs and does not yet have** —
> → [pack-boundary-slate](../slates/platform/pack-boundary-slate.md):
> **(a)** a pack must not ship a row naming a **realm-local identity**
> (it would point at an avatar the receiving database does not have —
> broken by construction, so a lint rather than a policy, and the same
> test is the spec for packaging an *authored* neighborhood properly);
> **(b)** ⚠⚠ **vanish-with-dependents** — a pack ships a plat, the realm
> writes unstamped households into its lots, and `onVanish: delete` reaps
> the plat while the households survive their own street disappearing.
> **A pack may retract what it shipped; it may not retract the ground
> under what the realm built on it.**


Each installed row carries a **top-level `sourcePack` field** (a `content`
template, a `name_banks` bank — every stamped backend). On a template row
it is a sibling of `data` (`{path, class, extends, data, sourcePack}`).
It is **not** inside `data`, and the clone pipeline passes only
`template.data` to the Hydrator — so the stamp is structurally
unreachable by the instance (a `Material`/`Biome` never sees it). It is a
pure DB-row provenance marker, written directly by the installer through
the `PersistApi` chokepoint (`save` = `$set`-by-`_id` for update, or
insert), never via `TemplateApi.saveTemplate` (which has no slot for
it).

### The install record — `pack_installs`

One row per pack per deployment, written only by `PackLogic` through the
`PersistApi` chokepoint; policy `refuse` (a circle never writes installer
state), `keep` on the nightly reset, unique on `packId`. Its own
collection so no contribution kind can ever reach it (the
`parcels`-not-in-`content` reasoning, slate A17.1). Schema —
`PackInstallRecord` in `mud/api/pack.ts`:

- `packId`, `version` (the manifest's), `appliedAt`, `principal` (the
  context-derived acting author's templatePath, or `bootstrap` at boot —
  never a parameter), `status` (`applied` | `failed`; `staged` reserved),
  `failure` (`{step, error, file?}` — `read` / `flat-key` /
  `requires-kernel` / `topics` / `reconcile`), `parameters` (`{}`),
  `pins`, `conflicts`, `sideEffects.kinds` (`['quantity']` when the
  RAM-only kind ran — noted, never baselined).
- **`rows[recordKey] = {kind, hash, body}`** — the per-row **baseline**
  as installed. `hash` is `sha256:` over the canonical body; **`body`
  is the hash's preimage, stored beside it** (a planner's-choice
  extension over A17.1's minimum; a CAS kind adds **`rev`**, the page
  revision the baseline was taken at): `pack diff` must render three bodies,
  and in the one cell where diff matters most — both changed — the
  baseline content is recoverable from nowhere else (not the file, not
  the DB, not a git ref the DB is not pinned to). Size is bounded by the
  `content` collection itself.
- **`conflicts`** — the open conflicts, **recomputed every reconcile**
  (never accumulated, so it cannot rot into a stored to-do). A `title`
  conflict (the claim's extent is held by somebody else) sits beside the
  row conflicts, its `dbHash`/`packHash` the two holders' descriptions.
- **`requires`**, **`boot`**, **`maintainers`** (wave 3) — the manifest's
  three declarations **as applied**: what the nightly `reprovision`
  re-grants, what `bootManifest` reads (`[]` on a failed pack — a pack
  that did not install boots nothing), and who a `pack.<id>` diagnostic
  routes to. The record is the deployment's memory of the manifest, so a
  pack that is no longer in the build (its record still here) still
  boots its rows and still has maintainers.

**Canonical hashing.** The preimage is the rendered content only —
`{class, extends, data}` for the template kind, the bank body for a
bank, `{data}` for a document, `{front, body}` for a wiki page, the
rendered subject shape for a subject — key-sorted, cycle-safe,
`undefined`-normalized (`JSON.stringify`
drops it, so absent-vs-undefined hashes identically on the file side and
the BSON-round-trip side); never `_id`, `path`, `sourcePack`, timestamps,
nothing random. A future field on a row shape is decided at the
strategy's `canonicalBody` site: content (in) or bookkeeping (out).

### The three-way reconcile

For every file and every stamped row of a kind, with the record's
baseline for that key (slate A10.4):

| file vs baseline | DB vs baseline | action |
|---|---|---|
| same | same | nothing |
| changed | same | **update** the row (baseline := file), silently — reported in `updated` |
| same | changed | **keep** the DB — reported in `kept` |
| changed | changed, file == DB | **converged** — baseline := the shared hash, any conflict cleared, no write (this is what closes an `--export` round-trip) |
| changed | changed, file ≠ DB | **conflict** — the row is untouched, a `PackConflict` (`both-changed`) lands in the record, one diagnostic fires, the reconcile continues. Never merge, never block. |

Plus: a **vanished file** deletes a clean row (DB == baseline) and
conflicts (`deleted-vs-edited`) on an edited one — an operator-edited row
is never silently deleted. ⭐ It also conflicts (`deleted-vs-extended`,
with the dependents named in the conflict's `detail`) when another row
still **`extends`** it: a parent may not be reaped out from under its
children. The delete hook refuses it at the persistence chokepoint
anyway; planning it as a conflict instead is the three-way model's
*never block* rule — the author gets a diagnostic, the row stays, and
the boot finishes.

⭐⭐ **A sync never destroys what somebody keeps** ([live-ops](./live-ops.md), owner ruling 2:
*a deploy never drops member state*). A clean domain row the pack dropped
is deleted only when **no instance of it is kept** — asked live of each
instance filed at the row (`isKeptLive`: a container answers
`isKept()` itself, a body keeps itself or nothing, anything else is kept
when what holds it is — [furnishing.md](./furnishing.md)) and of the
records of hosts that are **not loaded** (`PersistableApi.recordsCiting`,
one paged pass over `holder_snapshots`, run only when a plan drops domain
rows; gated to the installer; a loaded host's record is skipped, so
nothing counts twice). Any kept instance → the delete becomes a conflict
**`deleted-vs-kept`** carrying `kept` (the count): the row and its
baseline stay, the kept instances stay, and the **unkept live instances
go** at the sync's tail as a deleted row's would. The conflict clears
itself: the next sync that finds nobody keeping the row deletes it. `pack
status` reads *`<path> — deleted-vs-kept: 3 in somebody's keeping`*, and
the follower's `update` reads *Waiting: !891 deletes the old tumbler row;
3 are in people's keeping — needs a migration or a content reset.* The
same planner runs at the boot install, so a reboot keeps it too.
⚠ **`pack resolve … --take-pack` is the content reset**: it deletes the
row regardless and destructs every live instance, kept or not
(`rehydrate`'s `force`). ⚠ It is wider than *a person's*: a prop staged
in a kept venue room is kept too, so a pack that drops a row staged in a
kept place waits for a resolve.

**Pinned** keys (`record.pins`) are skipped
before any comparison and counted; every reconcile result, boot line,
and `pack status` reports `N rows pinned, skipped` — pins are loud,
every time. A stamped row with **no baseline** (the requires phase's
own pre-written registries — see *The grants*) is normalized from what is
written, counted, and logged. A **file at a key with a row this pack did
not stamp** — another pack's, or nobody's — **fails the pack at
`reconcile`**: the packs are the only writer of these rows, so there is
nothing to adopt and nothing to clobber. A file at a key with no row is
inserted. With **no record** (a fresh database) every row is inserted and
its baseline is what was written; the second boot is a no-op — zero
changes, record hashes unchanged, no line.

**Conflict surfacing.** Each *newly detected* conflict (deduped against
the prior record's set — a persisting one is not re-fired) lands one
`DiagnosticApi.record` — severity `warning`, explicit channel
`pack.<packId>` (the `sandbox.boundary` precedent), the message carrying
the copy-pasteable `pack diff` / `pack resolve` commands. `pack status`
lists every open conflict with the same next-command line. No new
notification machinery.

### Per-pack failure isolation

`install()` (boot) reads every pack first, runs the flat-key check over
the whole install set, then reconciles each pack inside its own
try/catch: a failure records `status: 'failed'` + `failure` on that
pack's row (keeping any prior baselines), logs loudly, and **continues
with the remaining packs** — a failed pack boots *without* the pack; it
never bricks the boot (A17.1 / A10.10). `sync` (one pack, an operator at
the keyboard) throws instead.

#### ⚠⚠ `owned by pack X` when X *is* the pack — two installers, one DB

A reconcile that fails with `E11000 duplicate key`, or with
`pack 'trade-cooking' wants /trade/cooking/... but it is owned by pack
'trade-cooking'`, is **not** a content bug and no amount of reading the
YAML will find it. It means two server processes were installing into the
same database concurrently: each read a baseline the other had not
finished writing, so each sees rows it does not remember claiming. The
message reads exactly like a stamp collision because at the row level
that is what it is.

The fix is procedural, never a code edit: **one database per worktree,
one server on it, drop and boot ONCE.** (Found the hard way by the
food-safety drive, which spent a round chasing it as a pack defect.)

### requires-kernel

Before any write, the installer resolves every distinct `class:` (and
) the pack's content names, via the standard
`StuffApi.loadClassByPath`. A missing class fails the pack (before any
of its writes) with a message naming the pack, the class, and the
offending file. This is the enforced content-pack ↔ mod boundary. The
static half of the requires phase (`gateRequires`, *§ The requires
phase*) runs under the same step name, and the topic gate (leaves under
a core root only; the platform pack is exempt because it *authors* the
root descriptors) runs next, in the same pre-write position.

### The flat-key uniqueness check — and typed words

Kinds whose keys form a **flat namespace across the install set** (the
banks) must see each key claimed once. ⭐ So must every document kind that
declares **typed `words`** — a word a player types to name a document
(`emote`, `recipe`, `archetype`: the leaf; `operation`, `help-concept`,
`topic`: the leaf; `placement`: the primary preposition). A word means one
thing. ⭐ **Not** `app-listing`, `formation` or `trope` (paths W4): a word a
pack ships there may be shipped by a second pack, and the one meant is named
by the shortest unique suffix of its path (`DocumentCatalogue.pathNamed`).
⭐ An **archetype** is unique (paths W4 — its catalogue keys on the id, so a
second silently overwrote the first): the second pack is refused.

The refusal is the author's **install-log line** — *`trade-x: archetype
"taproom" is already shipped by trade-hospitality — refused.`* — then the two
files.

The check has two halves, and both run after discovery + content read and
**before any pack's writes**, in `install` and in `sync`:

- **the install set** (`flatKeyFailures`) — a second claimant, cross-pack
  or two files in one pack, marks the *claiming* pack failed
  (`failure.step: 'flat-key'`) with an error naming the kind, the key, and
  **both** `(packId, relFile)` pairs; earlier packs in the topo order still
  install;
- **the store** (`storeWordFailures`, documents D3) — a word a pack ships
  must not already be claimed by a stored document no pack in this install
  set ships (the live `sync` of a pack from a directory, whose install set
  does not hold the packs already installed). One indexed read per kind
  (`keys.word` `$in` the shipped words); a claimant fails the claiming
  pack, naming the kind, the word, the file, and the stored path and its
  `sourcePack`.

Never first-wins, never silent (A17.2). The different-pack-stamp refusal
in the reconcile stays as the belt to this check's suspenders.
**`pnpm lint:typed-words`** runs the same check over the shipped packs
before merge.

⚠ **Not typed-word kinds**, deliberately: `form` (resolved against the
instrument's own `forms:` list, so two wheels may each know a `brick`),
`joint`, `aroma`, `dirt`, `pump-mechanism`, `blueprint`, the runtime
records, and `command-view` (which has `lint:verb-collisions`).

## The capability rung — a pack ships classes
### ⭐ …and where a trade's VOCABULARY lives

The same rule one level down: **the kernel keeps no list of a trade's
words.** Three closed tables were opened during the libations review, all
for the same reason — a pack must never need a kernel LIST edit:

| was | is now |
|---|---|
| `ToolCapability`'s closed kinds + a table of the verbs each confers | any kebab string; **the tool row authors its verbs** |
| `Technique`'s `shaken \| stirred \| built \| muddled` + an effect table | any kebab string; **the tool row authors the working and its numbers** |
| `CAPABILITY_TECHNIQUES`, mapping capability → technique | gone; the instrument that performs the working names it |

The tell is the same each time: the kernel naming a *word* only one trade
uses. A capability, a technique, a material tag and a census key are all
open strings two pieces of **content** agree on.

### ⭐ Where a class lives — the same rule as a brain's

> **A class lives in the pack whose content is the only thing that names
> it.** The kernel keeps what several trades name, or what nothing names
> because it is substrate.

The rule already stated for brains (below), applied to classes — which is
what the capability rung is *for*. The test is the row set, not the
inheritance: `GlassRack` was named by hospitality alone and named for a
bar fixture, so it ships in hospitality; `CookPot` likewise in
cooking; `SpiritBottle` and `Still` were always distilling's.

⚠ **One current consumer is not the test — the NAME is.** `Crate` is
named only by produce today, and stays kernel: a crate is a case of
anything, and brewing or bottling would plausibly ship one. `Package`
(four packs) and `Screen` (display substrate) stay for the ordinary
reason.

⭐ A useful tell: **a kernel class only ever imported by TESTS is
suspect.** Both `GlassRack` and `CookPot` had zero production kernel
importers — the only kernel references were tests reaching for shipped
trade content, which `lint:test-content` already discourages. Moving the
class forces those tests onto synthetic fixtures, which is where they
belonged: the kernel knows no rack class, only that the gather walk
descends open `Container`s.

⭐ **The rule runs both ways (thing-rows W3).** Five pack classes came
INTO the kernel because several packs' rows name them: quarrying's
`Lump` (field stone, slag, bone, marl, sand and pulp are lumps, and
mining's `Ore` extends it), ceramics' `Brick` (the commons firebrick),
cooking's `KitchenTool` (hospitality's `Muddler` and `Strainer` extend
it), University Avenue's `Watch`, and smelting's `Bell` (the curfew bell,
the two ferry bells; diving's `SignalBell` extends it). Each is now
`/platform/thing/<Name>`. And one went OUT: `CocktailShaker` is named only
by bar content and is `/trade/hospitality/thing/CocktailShaker`. A move
is a file move and an import rewrite: the server's `exports` map is a
wildcard over `platform/thing/*`, and `classFileOf` resolves the new path
by longest root, so no table changes. A pack whose only use of another
pack was the moved class drops the dependency (`trade-painting` no
longer needs `trade-quarrying`).


A pack's `source/` has the kernel's taxonomy and nothing else: instanceable
classes under the four branches (`thing/`, `idea/`, `agent/`,
`location/`), controllers at `idea/cmd/<category>/`, brains under
`behavior/` (the Brain category's home inside a pack, mirroring the
kernel's `lib/behavior/` — see [behavior.md](./behavior.md) § Brains in
packs), tests under `__tests__/`, and **`lib/` for substrate that is only
ever inherited** — mixin factories and value objects, the kernel's own
`lib/` rule applied to a pack. No free-floating helpers, no logic
singleton, no Api (a pack that needs an Api needs a kernel MR — the
*mod* rung).

⭐ **The `lib/` ban was lifted by the TPA reform (P2a)**, because it made
a pack-owned mixin **unrepresentable**: a mixin is not instanceable, so
no branch folder is honest for it, and promoting it to the kernel is
wrong for substrate only that pack composes. The tree already carried the
consequence — trade-mining's `WorkingMixin` was parked in the *Location*
branch because invariant 8 left it nowhere else.

The headline invariant is untouched: *nothing instances `/lib/`* is
checked against **template paths** literally starting `/lib/`, and a pack
mixin (`/system/arcana/lib/ManaPowered`) has no template row at all.
`classFileOf` resolves it by longest prefix like any other pack path.

⭐⭐ **The test for the kernel instead of a pack `lib/`: whether the
substrate's composers have a common pack ancestor.** Arcana's lamp and
tpa's terminal do — tpa depends on arcana anyway, it is magic — so
`ManaPoweredMixin` is arcana's. A third pack wanting mana-powered devices
*without* depending on arcana is the signal to promote it, and that is a
review question, not a lint.

**The YAML author's verb is clone-and-compose, never inherit.**
Behavior reaches a venue row by NAMING classes — clone the trade's
station, hire the trade's position — and the acceptance test for an
industry pack is that a second venue is *copy the shipped floor, rename,
adjust fields: a working venue in an afternoon and zero TypeScript*.
Subclassing is the capability tier's tool; a venue author reaching for
`extends` means the industry pack missed a station or an authorable
field, and that is the pack's defect to fix, not the venue's to work
around.

### ⭐⭐ How a pack EXPOSES something — the singleton, and the federated mixin

A pack holds no Api, no logic singleton and no free exported function, so
for a long time the only way a pack class could offer anything to a
caller outside itself was a **public static** — which reaches no
generated doc, and so breaks `callable == visible == cared-about` by
construction. Two mechanisms close that, decided 2026-09-14:

- ⭐ **A singleton `Idea`, declared with `SingletonMixin`, reached by
  `StuffApi.singleton(path)`.** The house catalogue shape
  (`SoulCatalogue`, `MaterialCatalogue`), applied inside a pack: the
  logic is instance methods on a seeded row, and the way in is an Api
  call a reader can find. `eternal-university`'s `DormThemes` is the
  exemplar — it was a class of five statics.
  ⚠ A **singleton accessor** (`X.resolve()` / `X.peek()` forwarding to
  `StuffApi.singleton` / `findByTemplatePath`) is not converted, it is
  **deleted**: it cannot be an instance method, because it is how you get
  the instance, and the wrapper only made the discoverable call less
  discoverable.

- ⭐⭐ **The mixin namespace is FEDERATED.** A pack's `requires:` may name
  the pack's own mixin. `PackApi` registers every `static _mixinName`
  under a discovered pack's `source/` (at **discovery**, not install — the
  offline command preload parses pack views with nothing installed), and
  the pack carries its refusal sentence as `static _mixinRefusal` beside
  the name, because `MixinRefusals` is a kernel const it cannot edit.
  `MixinApi.hasMixin` takes `AnyMixinName`, so a pack can narrow on its
  own mixin with its own name constant.
  ⚠ The namespace is still flat. `pnpm lint:mixin-names` refuses a
  duplicate `_mixinName` anywhere, and **a real collision is the recorded
  trigger to reopen path-addressed mixins**, declined today only because
  a TypeScript type predicate cannot be path-addressed. See
  `docs/slates/platform/content-packs-slate.md` § RESOLVED.

### ⭐⭐ How a kernel VERB reaches pack behavior — the declared shape

> **A kernel verb may not import a pack. It may declare the SHAPE it
> will talk to, and let whatever answers that shape answer.**

The import boundary runs one way (`lint:imports`, and `classFileOf`
resolves a pack root into that pack's `source/` and *never* falls back to
the kernel), so a kernel controller cannot name a pack class. But a verb
often needs to *reach* one: `analyze water` needs the water pack's
conduit, `teleport` needs the tpa pack's terminal. The answer is a
kernel-side interface plus a one-method holder that tests for it
structurally:

| shape | declared in | who answers it | the verb |
|---|---|---|---|
| `SupplyReporting` (`supplyReport()`) | the water pack's own substrate, read structurally | any conduit-like host | `analyze water` |
| `TravelNode` (`ride()` + `renderDepartures()`) | `lib/travel/TravelNode.ts` (kernel) | `FastTravelMixin` (the `tpa` pack) | `teleport` |

`TravelNodes.of(stuff)` is the whole mechanism: a duck-type probe
returning `Stuff & TravelNode` or `null`. The kernel imports nothing; the
pack implements a shape it never imports either — it just has the two
methods. Both sides are checkable, because the shape is a real
`interface` and the pack's tests assert against `ride()`.

⭐ **The forks are the design, not the plumbing.** `teleport` keeps the
forks that are the *kernel's* — free movement inside an extent you hold,
and the anchored spell — and delegates only the forks that are the
*network's* (the timetable, the fare, the clearance, the mana leg). That
split is the test for whether a shape seam is honest: **remove the pack
and the verb must still do something correct**, not merely fail politely.
The `tpa`-less kernel still teleports the people entitled to.

⚠ A shape seam is NOT the general answer to "the kernel needs a pack
thing". It works here because the *capability* is the kernel's (movement)
and only an *implementation* is the pack's. When the capability itself
belongs to the pack, the verb belongs to the pack too — that is the
ordinary case, and the pack's `documents/cmd/` is where it goes.

`packages/content/<pkg>/source/<rel>.ts` backs `<root>/<rel>` for every
namespace root the pack holds — source mirrors path, inside a pack as in
the kernel — so `packages/content/arcana/source/thing/Wand.ts` IS
`/system/arcana/thing/Wand`, and a pack controller's `FromModule` gate reads the
same string as its template path.

**The loader.** `StuffApi.resolveClassFile(classPath)` is the one place
a class path becomes a file: a path whose namespace root a capability
pack registered resolves into that pack's `source/` (longest root first,
`source/<rel>.ts`; a missing file is an error naming the pack —
**never a fallback to the kernel**); every other path resolves from the
kernel tree as before. The clone pipeline, `loadClassByPath` and the
brain resolver (`resolveExport`) import the file by absolute `file://`
URL — the shape `HotReloadApi` already used — so Node's cache and the
`?hmr=` override both hold, and `reload /system/arcana/thing/Wand` reloads the
pack file. Prod and dev are both `tsx` from source; the server's
`tsconfig.json` `include`s `../content/*/source/**/*` so tsx applies
`experimentalDecorators` to pack files (tsx honors a tsconfig only for
files it includes), and `pnpm build` typechecks them. The call-security
loader transform stamps `packages/content/<pkg>/source/**` like `mud/**`,
importing the registry by **package specifier**
(`@saxonberg/server/mud/api/module`); `ModuleApi` normalizes a pack file's
URL through the class-source table to `/<root>/<rel>` before the kernel
root hints. **Pack code writes absolute gate strings** — the transform
cannot know a pack's root, so a relative `FromModule('./x')` in a pack
file is left alone and `lint:gates` reports it.

**The pack import profile is the server's `exports` map.** A pack
imports the kernel **only by package specifier** —
`@saxonberg/server/mud/lib/stuff/Thing`, never a relative path into the
monorepo — and `packages/server/package.json`'s `exports` map is the
author surface: `mud/lib/*` (mixin factories, value objects, abstract
roots), `mud/api/*` (the facades, single level — `api/mql/**` and
`api/mml/**` blocked), `mud/platform/{thing,idea,agent,location}/*` with
`platform/idea/api/**` (the logic singletons) and `platform/idea/hooks/**`
blocked, `test-bootstrap`, and the vite plugin. Nothing else is
exported — not `backend/`, not `world/**`, not `config/` — and Node,
tsx, vitest and tsc all refuse a subpath the map does not list, so the
boundary is enforced by the package, not by a script's opinion; widening
it is a deliberate, reviewable edit to one file. `lint:imports`' **pack
tier** checks what the map cannot see: a relative escape out of the
pack's `source/`, a pack-to-pack import without the dependency line, any
other package or Node built-in.

**The rung check** (`requires-kernel`, before any write). The installer
resolves every class a pack's rows name and records where it resolved
(`PackReconcileResult.classOrigins`; the boot line prints a capability
pack's). Keyed on **resolution origin, not path prefix**:

1. a class in the pack's own namespace that resolves nowhere, from a
   pack with no `source/`, fails — *"claims data but ships code"* — while a
   data pack whose rows name parked **kernel** classes under its own
   `/world/<x>` claim (`panterasbox-lounge`, `hearthworks`) passes;
2. a class that resolves into another pack's `source/` requires that pack
   in the importer's derived `dependsOn`, else fails naming both;
2b. ⭐ the same rule for **`extends:`** — `assertParentsResolve`: every
   parent row must be one this pack ships, or one shipped by a pack it
   `dependsOn`, else the boot fails naming the parent, its pack and the
   missing `package.json` line. So a parent in a pack filtered out by
   `SAXONBERG_PACKS` is a **thrown error naming it**, not a dangling
   link that surfaces as a mystery at the first clone. Packs reconcile
   in topological order, so a parent row is in the DB before its
   children's rows are written; a pack row may not extend an unshipped
   DB row.
3. a pack with `source/` records `rung: 'capability'` (else `'data'`), and
   after the install every `source/` class no row of any installed pack
   names is **reported** (console + a diagnostic) — dead code in a pack
   is a review finding, never a failure.

**Code and the record.** The record stores `codeVersions` (`source/`-relative
file → sha256 at install). `pack status` prints `capability | data`,
the derived `dependsOn`, and `code: current | stale — restart owed` by
comparing disk to the record; `pack sync <id>` first hot-swaps every
changed `source/` file (`HotReloadApi.reload`, the same machinery as
`reload`) — skipping a file `HotReloadApi.isCurrent` already reports
loaded, so it never re-evaluates singly, against stale imports, a class
the box's follower just reloaded with its importers — and then
re-hydrates the rows, so a re-hydrated clone gets the new class. On the
box a pack's code change is classified like the kernel's (live, new
things only, or a reboot — [live-ops.md](./live-ops.md)); `status` says
when a restart is owed.

**Two rules the rung applies to magic.** *A discipline row ships with
the pack whose code derives or teaches its key* — the 18 `magic-*` rows
are arcana's (its `Grid` derives them); the trades' stay in the
platform until their pack reaches the rung. And *arcana holds what other
packs' content names; a class only one pack's own rows name is that
pack's* — the glowlight mote and the spark locus are the arcane
library's, named by its spell rows' `locus:`. The catalogues warm **by
class** (`Template.findByClass`), never by root prefix, so a second pack
shipping a discipline or a spell needs no kernel edit. One ratified
exception to *a kernel module never names a pack's row*: a kernel mixin
that declares a capability names that capability's command view
(`Caster` → `arcana/cmd/magic/cast.yaml`, `Charged` → `zap`/`recharge`)
— the view's key is its document path, and the affordance belongs where
the capability is declared.

**Tests travel with the code.** A pack's `source/**/__tests__/` runs under
its own `vitest.config.ts` (`pnpm -r test` picks it up; `pnpm test:near`
routes a changed pack file to the pack's suite), imports
`@saxonberg/server/test-bootstrap`, and is held by `lint:test-bootstrap`;
`lint:test-content` treats it as a content test beside its content. The
lint family walks pack `source/` throughout (`scripts/pack-roots.ts` is the
scripts' shared table): `instanceable` (invariant 3 through the table,
invariant 8 — every module under a branch, `behavior/` or `lib/`, and a
`lib/` module that is only inherited substrate), `gates`,
`imports`, `module-scope`, `field-meta`, `blessed-bands`, `arg-kinds`
(every command view a pack ships), `untitled` (`/system/arcana` is a title
root because arcana claims it — the roots derive from the claims).

## The two entry points

### Boot — `PackApi.install()`

`AppBootstrap.run` calls `PackApi.install()` in the pre-`loadHooks`
region. It **writes rows only** —
`BootstrapManager` clones singletons *afterwards*, so nothing is live yet
and there is no re-hydrate at boot.

Ordering: `PersistenceManager.connect` (the indexes) →
`PackApi.install()` → `loadHooks` → `CommandApi.preloadAll` →
`BootstrapManager.run()` (the boot union, below) → the Api boots. The
install runs before `loadHooks` because everything — the DomainHook
template, the marshallers, the quantity table, the registries the
catalogues warm from — *is* the packs' content now; there is nothing
else that writes a row at boot. The boot line per pack reads
`PackApi: '<id>' installed — N inserted, … , requires: G group(s) (C
created), T title(s) (granted, kept, conflict)[, S row(s)
skipped (extent sold)], boot: A sync-read + B producer, staffed|UNSTAFFED`
— the second boot of a settled deployment is all zeros on every pack.

#### The install read window

A pack's plan needs the rows THAT pack stamped, and the natural query
says exactly that: `{ sourcePack, ...stampedQuery }`, one round trip per
(pack, kind). On the shipped world that is **thirty-one packs times
eight document kinds = 248 queries** against a collection of a few
hundred rows, plus a per-pack read of `content` and `forum_subjects`
(and, until paths W1, `descriptor_banks`). With the template cache in
([persistence.md](./persistence.md)), it was the largest remaining cost
of a boot.

Inside one `install()` the `sourcePack` term moves out of the query and
into a filter: each `(collection, stampedQuery)` is read **once** and
each pack takes its own slice in memory. 200 queries become 8.

It is safe for a rule the installer already enforces: **a row is owned
by exactly one pack**, so what pack A writes can never appear in pack
B's slice, and no pack is reconciled twice in a window. Outside a window
— an operator's `pack sync` or `pack diff` — nothing changes and the
read goes to Mongo.

⚠ **Two per-pack reads stay.** The **settings singleton** is *written*
during the install, so a pack may legitimately need a value an earlier
pack merged; caching that is a correctness question, not a performance
one. The **subject** kind's `loadStamped` mints across collections and
renders its own preimage.

⚠ **The installer's content WRITES cannot be batched the same way.**
They look like a serial loop worth parallelizing (987 saves × ~33 ms on
a fresh boot) but they are order-dependent *through the hook chain*:
`content`'s around-save hook walks the row's ancestors for the
folder/leaf invariant, which reads rows an earlier save in the same
install just wrote. Batching means validating
serially and bulk-writing after, which is a change to the hook contract.

### Runtime — the `pack` verb

`platform/idea/cmd/author/Pack<Sub>Controller.ts` — one controller per
subcommand over `PackControllerBase` (controllers-are-io D9; bare `pack`
is the framework's `missing-subcommand`) — + the platform pack's
`documents/cmd/author/pack.command-view.yaml` (declarative `subcommands:` + `options:`;
afforded on `AuthorMixin`'s operator surface, **authorized by
`requiresPackInstaller`** — `AccessApi.canAtPath(giver, 'install',
'/compact/executive/organization/prime-minister')`, title over the executive, never the wizard axis;
see below):

- `pack status [<packId>]` — joins the discovered manifests with the
  records: status, version, applied-at/by, failure, **the maintainers
  line** (`maintainers: <group|organization> — staffed` /
  `UNSTAFFED — routes to the executive`), any **title conflict** (an
  extent the pack claims that somebody else holds), every open conflict
  with its next command, and the pin line — always, even at zero. A pack
  with a record but not in this build is headed `(NOT in this build)`.
  After the packs, one line for the **orphans** (D9): `N template row(s)
  under no pack: …` — every `content` row with no `sourcePack` stamp,
  listed, never deleted (`PackApi.orphans`).
- `pack install <packId> --dry-run` — the exact change set a sync would
  apply, zero writes. `install` **without** `--dry-run` is rejected:
  boot installs; a live apply is `sync`'s job (staging is a non-goal).
- `pack sync [<packId>]` — the **same** reconcile, then re-hydrate: for
  each changed path it calls `TemplateApi.restoreFromTemplate` on every
  live instance at that path (the `CmsLogic._writeContent` go-live
  pattern); for each deleted path it destructs the orphaned instance.
  The quantity kind uses `reloadTagTables` (diff-apply); a changed bank
  drops its cache. The document kinds' go-live is one module-private
  switch (`invalidateDocumentKind`): first, for every kind,
  `DocumentApi.catalogueFor(kind)?.forget(paths)` drops the changed and deleted
  paths from that kind's catalogue (an edited dirt kind, joint or name
  bank is re-read on next use; `CultureCatalogue.forget` also drops the
  holiday index); then `topic` drops the topic dictionary (the next
  scene re-warms), `emote` drops a resident
  `SoulCatalogue`'s cache, `recipe` re-warms a resident
  `RecipeCatalogue` (its reads are sync), `archetype` re-warms a resident
  `ArchetypeCatalogue`, `blueprint` invalidates a resident `BlueprintCatalogue`,
  `command-view` reloads each changed view (`CommandApi.reload`) and
  invalidates each deleted one, `msh` needs nothing (scripts resolve by
  path per call). Settings re-warm `AppSettings`; subjects drop the
  resident subject/channel catalogues; the wiki needs nothing.
- `pack diff <packId> [<path>]` — the wiki three-body shape, three
  labeled sections: *baseline (as installed)* / *yours (database)* /
  *theirs (pack file)*, each with its hash. No machine merge. With no
  path, every open conflict. For a settings file *yours* renders the
  singleton's values for the file's keys; for a wiki page the live page.
- `pack provision <packId>` — the pack's requirements **as the
  registries hold them now**: the maintainers and their members, each
  declared group's member count, and each claimed extent with its
  current holder and an outcome — `held` (the claim's holder), `unheld`
  (no parcel at exactly that extent, or nobody holds it), `conflict`
  (somebody else). The read-side twin of the requires phase.
- `pack resolve <packId> <path>` with **exactly one** mode:
  `--take-pack` (write the file's row, rebaseline, clear, re-hydrate);
  `--keep --pin` (keep the DB row AND claim it — pinned rows never
  compare again; **`--keep` without `--pin` does not exist** — keeping
  means claiming); `--export` (serialize the DB row back to the pack's
  **workspace** source file; the conflict stays open until the next
  `sync` observes file == DB, the converged cell, and clears it — the
  git round-trip). A `sync` of an **unstaffed** pack ends by saying
  so and naming the act (D7): *Staff it with `pack staff <id>` (you) or
  `pack staff <id> <person>`* — the person an object arg keyed on
  identity (controller-liquidity W7b; it was a `PromptApi.text` prompt
  whose typed answer went in as a raw member path and so never matched);
  left unstaffed, `status` says so. `PackApi.staff` adds the
  member to the maintainers **group**; an organization-maintained pack
  refuses (*appoint through the organization, not the pack*). `--export` writes are workspace-only by construction;
  in a dist deployment the write fails loudly. The file it writes is the
  one `PackLayout.fileOf` names, in the shape a pack ships: a script's text
  under `source:`, a wiki page's under `body:`.
- `pack pin` / `pack unpin <packId> <path>` — direct pin management. A
  pin outside a conflict is a legitimate proactive claim; an unpin
  re-compares on the next reconcile and may immediately surface the
  conflict the pin was hiding, which is correct.

**There is no companion installer app, by decision (slate A10.10).**
The authority model — office, title, staffing — lives inside the game, so
an adjacent web app either re-implements it (two authority models, drift
guaranteed) or phones the running server to ask, at which point it is a
UI on the game. It would also be a second owner of the server lifecycle
beside the deploy machinery. So the verb runs in-world, gated where the
machinery lives; a pack panel, if one comes, is a CMS view over `pack
status`. The separate-app instinct becomes right only at a scale this
deployment does not have (multi-node, or operators who must not hold
game logins), and nothing here forecloses it.

This is the iteration loop: edit a pack file → `pack sync` → live, no
restart. It is tractable for nature because materials/biomes are
**singletons by path** (one instance per path; `Tangible.getMaterial()`
re-resolves the material singleton lazily on each read, so every object
made of it sees the new values immediately). Cloned (non-singleton)
content — newbie-wilds' rooms and NPCs — re-hydrates through the same
`findAllByTemplatePath` walk, but live players standing in a re-hydrated
room is lightly-trodden ground: **restart remains the universal go-live**
(A10.9).

### Who may run it — the executive

Installing content is the executive's work. The platform pack is
maintained by the **organization** `/compact/executive/organization/prime-minister` (its own row,
booted as a `producer`), and `requiresPackInstaller`
(`lib/command/validators/`) gates the verb on
`AccessApi.canAtPath(giver, 'install', '/compact/executive/organization/prime-minister')` — the
ordinary title walk: an organization-held extent admits whoever holds a
position in the organization (`EmploymentApi.holdsPosition`) or heads it
(`holdsAuthority` — the Prime Minister; see
[access.md](./access.md)). So the Prime Minister installs as head of the
executive with **no group membership at all**, and the PM staffs the
office with the ordinary `house appoint … at <organization>`; handing the seat hands the platform
with no data migration. No `isWizard` anywhere in the pack path (the
code-trust axis is the wrong axis — a **wizard who holds no position in
the executive is refused**); a non-holder gets a diegetic decline; a
non-resident organization fails closed with one diagnostic.

**A live `sync` also checks the claims.** Bootstrap is exempt from the
*precondition* (who may claim), never from the checks; a person syncing
a pack must hold `write-template` title over every extent the pack
claims (`canAtPath`), or the sync fails at `requires-kernel` naming the
extent.

## The requires phase

A pack's rows need three things the rows themselves cannot say: the
**groups** its content names, **title** over the extents it ships into
(so somebody can edit, broadcast over, teleport within, and clone under
them — with `core` gone an untitled path is a path *nobody* can act on:
`ParcelApi.ownerOf` answers `null` and every `can` there fails closed),
and a **maintainer** to route its diagnostics to. The manifest declares
them; the installer provisions them, adopt-by-name throughout.

### The declarations

- **`requires.groups[]`** — `{ name, purpose, owner?: { office },
  members?: [{ id, role? }] }`. `purpose` is mandatory prose (the group's
  reason to exist, shown nowhere yet, refused when blank). `owner`
  names the office whose holder owns the group (the platform's `soul`
  committee is `{ office: prime-minister }`); absent, the group is
  system-owned. `members` may **only enroll NPC rows the pack itself
  ships**, under an extent the pack itself claims, in a group the pack
  itself declares — the NPC-only membership fence (a pack can never
  enroll a player, nor reach into another pack's staff). `world-seed`
  enrolls Katie in `duncan-hall`.
- **`requires.title[]`** — `{ extent, holder?, landUse?, areaM2?,
  parentParcel? }` — a `TitleClaim`. `holder` is `{ group: <name> }` or
  `{ organization: </path> }`; **absent, the maintainers hold it** (a
  corpo pack claims `/corpo/<key>` — the firm's folder — for its
  committee group). ⭐ A guild takes the same shape under its own root,
  `/guild/<name>` (floor bodies D148): `terminus` claims
  `/guild/moderators` for the organization row at that path — beside
  `/trade` and `/corpo` on the *who makes · who owns* axis. A pack of
  goods claims `/goods/<pack>` for the Ministry of Trade, as a trade does. A claim may
  state `readers: private | public` (D153), applied once to a path with
  no readers setting of its own; the guild's is `private`. `landUse` must be one of the closed land uses; `areaM2`
  positive; `parentParcel` an absolute path (the Hinkley Hills lot under
  its estate). **There is no implicit root claim**: every claim is an
  explicit entry — the platform's own extents are nine explicit lines
  (`/platform`, `/stuff`, `/blueprints`, `/compact`, `/studio`,
  `/home`, `/world`, and `/wiki` for `{ group: /platform/groups/wiki-editors }`), and two packs may
  name the same extent for the same holder (until wave 4b `world-seed`
  and `panterasbox-lounge` both claimed `/world/lounge` for `lounge`: the
  second is `kept`).
- **`maintainers`** — a group name, `{ group }` or `{ organization }`;
  default **`<id>-maintainers`**, a group the installer mints
  **PM-owned** (`{ office: prime-minister }`) with zero members —
  UNSTAFFED until somebody staffs it.

### The gate (static, before any write)

`gateRequires` runs at `gatePack` under the `requires-kernel` step, over
the whole install set:

1. a `{ group }` holder is declared under `requires.groups` by this pack
   **or a host** (a transitive `dependsOn` pack); `expression` claims
   `/expression` for `soul`, which the platform declares;
2. an `{ organization }` holder or maintainer is a **row this pack or a
   host ships** (`/compact/executive/organization/prime-minister` is the platform's row;
   `/corpo/aevex/organization` is corpo-aevex's own);
3. the NPC-only membership fence (above);
4. **coverage** — every path the pack ships under a **title root**
   lies under a claim of the pack **or a host** (template paths,
   document paths and wiki pages alike). The title roots are
   **derived, never listed**: the first segment of every extent any
   pack in the install set claims (`titleRootsOf`; `lint:untitled`
   mirrors it over the manifests). A root nobody claims is a place no
   title reaches, so nothing under it can be untitled; a root anyone
   claims is a place, and everything under it must be covered. `/trade/<industry>` (wave 4a) is an
   industry pack's root: what the trade **introduces** — its stations
   and stock under `/trade/<industry>/<branch>/`, its controllers under
   `…/command/`, its recipes at `/trade/<industry>/recipes/<id>` (the
   document root is the pack root), its verbs at `/trade/<industry>/cmd/`
   (reserved; none ship yet); `lint:instanceable`'s invariant 7 keeps
   an instanceable row under the industry's `obj/` or `command/`
   segment. What a trade merely *uses* (fire stations, a cut of meat) is
   commons under `/obj`; where it is *practiced* (the smithy) is a venue
   under `/world/`. `nature`'s rows under `/obj` ride the platform's `/obj`
   claim; `generic-objects` claims its twelve `/stuff/<branch>/<cluster>`
   branches itself; `wiki-starter`'s pages ride `/wiki`. A pack's own
   document root *outside* the title roots (`/expression`,
   `/generic-objects`) is the pack's to claim or not. A pack whose whole
   host chain claims **nothing** is pre-wave-3 shaped and passes
   **vacuously** — `pnpm lint:untitled` is the static gate that keeps
   the shipped set at zero untitled paths.

### The grants (before planning)

`applyRequires` runs **first** in `reconcilePack` — before the planner —
so a title this claim grants is in place before the bounded
reconcile asks who holds each row's extent:

1. **Groups** — the maintainers group first (PM-owned), then each
   declared group, through `GroupApi.ensureGroup(name, owner)`:
   **adopt-by-name** — an existing group is found and **never
   re-owned**; a missing one is created (`groupsFound` / `groupsCreated`).
2. **Memberships** — `GroupApi.ensureMember(ref, id, role)` (gated to
   `PackLogic`; idempotent; `membersAdded`).
3. **Titles** — `ParcelApi.grant(claim)` (`ParcelRegistry.grant`, the
   installer's title seam), one of three outcomes: **`granted`** (absent
   → the row + a `grant` event), **`kept`** (present under the same
   holder — no write, no event), or **`conflict`** (present under a
   different holder — *whoever* that is — no write; a `title` conflict
   on the record and a `title conflict:` line in `status`). There is no
   migration outcome and no migration code anywhere in the boot: a
   database that predates a rename is **dropped**
   ([deployment.md § The Mongo environment policy](../deployment.md)).

Then the rows are planned and written, and `finishRequires` runs after
them: the organizations the manifest names are **stood up resident**
(`StuffApi.singleton` mints-if-absent — the requires phase runs after
the rows are written and before `BootstrapManager` clones the boot
union, so `/compact/executive/organization/prime-minister` is a row but not yet a Stuff, and an
organization-held title needs a resident organization to answer
`holdsPosition`); the record takes `requires` / `boot` / `maintainers`;
the boot line takes the role counts and the **staffed** bit.

**Staffed** means somebody actually holds the maintainer: a group with
at least one member, or an organization with at least one filled
*position* — **the head alone does not count**; an office with no staff
is unstaffed (the platform boots `UNSTAFFED` on a fresh world until the
PM appoints someone).

### The bounded reconcile — `skip-sold`

Title can move after a pack installs — the executive sells a branch, a
locality changes hands. The three-way reconcile is **bounded by title**
(CPS:308): `soldPredicateFor(pack)` computes the pack's **holder set**
(its maintainers, its own claims' holders, and its hosts' — the whole
`dependsOn` chain), and a domain row whose covering parcel is held by
nobody in that set was *sold out from under the pack*: the planner
emits **`skip-sold`** for it — skipped and counted (`skippedSold`, the
boot line's `N row(s) skipped (extent sold)`), **never written**, never
deleted. No resident registry → unbounded (a unit test).

### Staffing and routing

- **`pack.<id>` diagnostics** (a conflict, a sale, a failure) route to
  the pack's maintainers: a staffed group's members (`GroupApi.membersOf`),
  or a staffed organization's committee — else, unstaffed, to **the
  executive's committee** (`CompactApi.committeeMembersOf('/compact/executive/organization/prime-minister')`).
  `DiagnosticLogic.packRecipients` reads `PackApi.maintainersOf`, which
  answers from the record (or the manifest, pre-install) with the
  `staffed` bit and the executive as the declared `fallback`. The
  `errors` list shows a pack's channel to whoever maintains that pack —
  no author tier.
- **`pack status`** prints the staffing line per pack; **`pack sync`**
  says when a pack is unstaffed and names **`pack staff <packId>
  [<person>]`** — its own subcommand since controller-liquidity W7b (the
  person an object arg keyed on `getIdentityPath()`; it used to be a
  prompt that passed the typed text as the member path, so the member
  never matched); `PackApi.staff` is the one write.

### Orphans

`PackApi.orphans()` — every `content` row **with no `sourcePack`
stamp**, sorted: seed inventory nobody claims, a CMS-authored template,
a row from a pack no longer in the build whose record was lost. Listed
by `pack status` (D9), **never deleted** — a row is somebody's until
somebody says otherwise.

### The nightly reprovision

`RecordApi.wipe` (the nightly reset, [record-layer.md](./record-layer.md))
takes `groups` and `parcels` with the rest; what re-seeds them is
**`PackApi.reprovision()`** — for every `applied` record, the same
`applyRequiresFor` over the record's stored `requires` + `maintainers`
as `bootstrap` (groups re-minted, titles re-granted or kept, one line
each). The seeders' boot-only mint is gone; the record is the memory.

## The boot union

What is eager at boot is declared by **the pack that ships the row**.
Each manifest's **`boot[]`** entry is `{ template, role, reason,
dependsOn? }`: `template` an absolute template path the pack ships;
`role` **`sync-read`** (a registry or catalogue some Api reads
synchronously — it must be resident before the first read) or
**`producer`** (a row whose `onCreate` *produces* something — warms
a cache, installs a stair, rebuilds a floor — or that nothing else would
ever instantiate: `/platform/place/void`, the TPA network's eager root);
`reason` mandatory prose (refused when blank — the manifest is where the
*why* lives, next to the row, readable in `git blame`); `dependsOn`
other boot templates that must clone first (`/platform/idea/catalogue/ChannelCatalogue`
after `/platform/idea/catalogue/SubjectCatalogue`, `/platform/idea/PressBoard` after both
organizations).

`BootstrapManager.run()` with no argument reads **`PackApi.bootManifest()`**:
the union of every **applied** record's `boot[]`, in install order
(shipped packs in topo order; under `SAXONBERG_PACKS` only the filtered
packs — a filtered-out pack's record is ignored, not carried forward;
unfiltered, a recorded-but-no-longer-shipped pack boots last, sorted).
A template two packs both list is an **error naming both** — one row,
one declarer. The code manifest (`mud/bootstrap.ts`) is **gone**; the
manager owns only the `BootstrapEntry` shape (`templatePathPrefix` /
`awaitInit` stay code-only and no YAML exposes them). A singleton
already resident when the union runs (a lazy `StuffApi.singleton` mint
earlier in the boot — the installer standing an organization up) is
**reused**, never cloned twice.

⭐⭐ **What a pack may boot (the scan sweep, 2026-10-14).** Content loads
when a player's act forces it, by following authored references — never
at boot unless the reason is written down and holds. So the platform
boots its engine wardens and registries (`/platform/idea/registry/EventRegistry`
first — every emit resolves it; `/platform/idea/registry/AccessRegistry`,
`/platform/idea/registry/ParcelRegistry` after `/platform/idea/registry/GroupRegistry`; the
scheduler chain under `/platform/idea/registry/WorldClockRegistry`),
`/platform/idea/PressBoard` and `/platform/place/void`; and a content
pack boots only the houses and premises whose NPCs act while nobody is
present — the unobserved economy (→ `unobserved-economy-slate`), each
reason citing it. Organizations (`/compact/*`, the corpos) are resolved
at the act; a house that only advertises is stood up when somebody
arrives at a place it operates (the location graph attaches it there). **`pnpm lint:boot-entries`** holds the total as a
ceiling and requires every content entry to cite the unobserved economy;
`lint:instanceable` reads no `boot:` (this paragraph used to say it
did).

⭐ **No vocabulary catalogue is booted** (documents path identity,
2026-11-09). Nine `sync-read` lines left the platform pack —
`TopicCatalogue`, `RecipeCatalogue`, `ArchetypeCatalogue`,
`BlueprintCatalogue`, `DisciplineCatalogue`, `CorpoCatalogue`,
`GovernmentCatalogue`, `SpellCatalogue`, `PlacementCatalogue` — because
each is loaded by whatever reaches it (a citing row's setter, a host's
`onCreate`, a verb's first async read, the message pipeline's first
scene for topics). `TopicCatalogue` and `PlacementCatalogue` are deleted
outright; the rest are lazy dictionaries. ⚠ Since load-on-use W10 the
ones an Api reads stand at boot as that Api's `static needs` (the
kernel's `AppBootstrap` loop — still no pack `boot:` line), and no setter,
`onCreate` or act readies them.

⭐ **And no material-adjacent roster either** (load-on-use round two,
2026-11-11). Six more lines left the platform pack —
`MaterialCatalogue`, `BiomeCatalogue` (deleted), `ConditionCatalogue`,
`AddressRegistry`, `MaturationProfileCatalogue`,
`FractionScheduleCatalogue` — with `LocationGraphRegistry`'s stale
`dependsOn` on the material catalogue. A material loads with its holder, a
relation, the act or the restore door; a biome with its place; the
conditions, the address index, profiles and schedules as their Api's
boot `needs` (W10 — round two first loaded them with the first body,
address question, vat or still). The one
material-adjacent row still booted is nature's root
`/nature/idea/biome/universe`, the one biome nothing cites. **A pack adds a
member of any of these families with no boot line**: a material or
condition row under its own root's `idea/material/` · `idea/Condition/`
(the roster selects by infix and class), or a document under
`documents/cleansers/`, `documents/maturation-profiles/`,
`documents/fraction-schedules/`, `documents/fabrics/` or `documents/dyestuffs/`.

## Pack zero — the platform-only boot

**`SAXONBERG_PACKS=platform` is a bootable world**, and it is checked
every pipeline: `e2e/playwright.platform.config.ts` boots the server
with that filter on its own ports (2011 / 5174, stdout captured to a
log), and `tests-platform/platform-only.spec.ts` proves the Prime
Minister (the deploy credential's account, holding the seat by rule) — as
head of the executive, a member of no group — logs in and lands in the
shell room (`/platform/place/void`, the code fallback when no pack contributed
`defaultStartLocation`: that setting moved out of the platform into
`panterasbox-lounge`), that `pack status` knows exactly one pack **in this
build**, and that the boot logged no `error` / `failed` line. The config
mints its own founder handle (`e2e-platform-founder`, purged by
teardown) because a character minted under the full-pack world carries
a species the platform does not ship. CI runs it **first** against the
fresh `saxonberg_e2e`, then the main suite — same database, sequential
(the four-database rule, [deployment.md](../deployment.md)). Root
`pnpm test:e2e:platform`; `e2e` `pnpm test:platform`.

One more CI gate keeps the wave's invariant: **`pnpm lint:untitled`**
(every path the packs ship under a title root has a claim as a prefix —
the installer's walk mirrored in a script; zero is green).

**The platform ships the SOCKET; content ships the FURNITURE** (slate
A26.1). Casting is platform, the spellbook content; the landing slot is
platform (`/platform/place/void`, the code fallback), the lounge that
first-login lands in is content (the `defaultStartLocation` the lounge
pack's settings contribute — merge-missing, so an operator's override
wins forever after); the teleport verb is platform, the network's works a
pack. The recurring *is X platform?* argument has that razor, and the
platform-only boot is its literal test: a login lands in an honestly
empty shell.

**Substrate vocabularies do not get a pack of their own** (slate A27):
the baseline of a vocabulary — conditions, body plans, the casting
disciplines — rides pack zero or the substrate's own pack, and
extensions ride their CARRIERS (disease ships its infections, pharma its
toxins, medicine its healing spell). A standalone vocabulary pack
installs and nothing observable exists, which is the horizontal-pack
failure again. And **the Compact is platform, corpos are content**: the
Compact is the constitution, and swapping the state is forking the
platform (the AGPL is the check), never a pack install — a pack that
defined who reviews packs would review itself.

## The shipped packs

⭐ **Group names in this table are leaves** (paths D6): each group is kept
at its path — `<pack root>/groups/<name>` (`arcana` is
`/system/arcana/groups/arcana`; `testbed` is `/world/terminus/groups/testbed`),
a corpo's committee at `/corpo/<firm>/groups/committee`, `soul` at
`/compact/committees/soul`, the guild's roll at `/guild/moderators/members`
— and *PM-owned* means its own path's pen is the Prime Minister's office.
A default maintainers group is `<root>/groups/maintainers`.

| Pack | `dependsOn` | Maintainers | Claims (`requires.title`) | Groups | `boot` |
|---|---|---|---|---|---|
| **platform** | — | organization `/compact/executive/organization/prime-minister` | `/platform`, `/stuff`, `/blueprints`, `/compact`, `/studio`, `/home`, `/world`, `/ops`; `/ops/archive/share-archivist` → organization `/compact/executive/organization/archive`; `/wiki` → group `/platform/groups/wiki-editors` | `/platform/groups/wiki-editors`; `/compact/committees/soul` (its pen the PM's office — the soul committee) | 30 entries: the registries + catalogues (sync-read), the two organizations, `/platform/idea/PressBoard`, `/platform/place/void`, `/platform/idea/catalogue/BlueprintCatalogue`, `/platform/idea/catalogue/HelpCatalogue` (the address index, the material/biome/condition rosters and the profile/schedule catalogues load on use since load-on-use round two) |
| **test-fixtures** (⚠ TEST-ONLY — `testOnly: true`; the wire suite's scaffold, test-world-lifecycle 2026-11, and since launch-world-fold 2026-12-11 the **reference world**: Terminus and every placeholder locality — eternal-university, hearthworks, hearts-delight, hinkley-hills, hollow-mere, waponi-woo, rejection, newbie-wilds, world-seed — folded in at their old paths; root `/world/terminus`) | platform, trade-shopkeeping, and the union of the folded packs' dependencies | `testbed` | `/world/testbed` → group `testbed`; `/world/testbed/annex` → group `testbed-annex` (the one title a drive may take; the purge hands it back); plus every claim the folded packs made (`/world/terminus` → group `terminus`, the localities under it) | `testbed`, `testbed-annex`, and the folded packs' groups | the folded packs' entries (the testbed's Businesses stand up on use off `operatingLocations`) |
| **nature** (rows only: species and clades, body plans, materials nobody has to make, biomes, aromas, sensations, size charts, the quantity tags) | platform | default | `/nature` → organization `/compact/executive/organization/trade` | — | `/nature/idea/biome/universe` |
| **arms** · **clothing** · **furniture** · **tools** · **tableware** (GOODS: what people get, and the recipes for it; furniture also the rooms that come furnished — bathroom, bedroom, living room, kitchen, warming hut, the drop-in restroom — with `DropInWarren`, `Stall`, `SconceLamp`; tools the `Headset`) | platform, nature, the trades whose work they are | default | `/goods/<pack>` → organization `/compact/executive/organization/trade` | — | — |
| **jeruelism** (the first faith: the Jeruelites, the Book of Jeruel, its wiki pages) | platform, panterasbox-lounge (whose team holds the committee's roll until somebody is on it) | group `/world/lounge/groups/lounge` | `/religion/jeruelism` → group `/religion/jeruelism/groups/committee`; `/religion/jeruelism/texts` → organization `/religion/jeruelism` | `/religion/jeruelism/groups/committee` | — |
| **arcana** (CAPABILITY — magic: its classes, and the library of spells and items) | platform | default | `/system/arcana` → group `arcana` (PM-owned): `source/` ships Wand, Scroll, Spellbook, Conduit, Ring, Amulet, Potion, PotionMaterial and the five casting controllers; rows: the 18 `magic-*` disciplines, the five controller templates, the five views, `magic.settings.yaml`, the six descriptor banks | `arcana` | — |
| **trade-smithing** (CAPABILITY — libations) | platform, generic-objects, trade-cooking (the cook-pot recipe's output row) | default | `/trade/smithing` → group `smithing` (PM-owned); `source/idea/cmd/crafting/` ships `forge`/`hammer`/`quench`/`sharpen` (views under `documents/cmd/crafting/`); the anvil and whetstone rows author the verbs they confer | `smithing` | — |
| **trade-cooking** (CAPABILITY) | platform, generic-objects, nature, distribution, trade-farming | default | `/trade/cooking` → group `cooking` (PM-owned); `source/idea/cmd/crafting/` ships `cook`/`plate`; the `cook-pot` row (over `CookPot extends CraftVessel` — the pot is a member of the dish pool, which is what makes pot-as-last-resort a claim) and the `kitchen` bundle; the cuts; the recipes for what a kitchen does to matter before it is a dish (`render-tallow`, `render-lard`, `salt-cure`, `smoke-cure`, `press-olive-oil` …); the two fats (`tallow` 478 K · `olive-oil` 463 K) with their crock and bottle; the kitchen sieve and fruit press; the `sack` preset and the `syrup-bottle`. The dishes and the pantry's goods are `cuisine`'s | `cooking` | — |
| **trade-medicine** (CAPABILITY — the medical trade: how a body is READ, and the instruments that treat it) | platform | default | `/trade/medicine` → group `medicine` (PM-owned); `source/idea/cmd/perception/` ships the `analyze patient`/`postmortem` controllers (the reading), `source/idea/cmd/medical/` the `splint`/`operate` controllers over `source/thing/` `Splint`/`SurgicalKit` (the Whetstone carried-affordance shape), `source/behavior/nurses.ts` (the physician who practices), and rows for an `antivenin` Material + vial the kernel's `dose` reads; ⭐ competence buys what you SEE and how CLEANLY you treat (careQuality), never the diagnosis; ships **no venue** — a clinic is rows in whatever locality wants one; ships no condition rows (`wound-sepsis` is the platform's; since load-on-use round two a pack MAY ship one — `ConditionCatalogue.warm()` selects by the `/idea/Condition/` infix and class) | `medicine` | — |
| **trade-distilling** (CAPABILITY — libations) | platform, nature, generic-objects, corpo-veshko, corpo-hollis, distribution | default | `/trade/distilling` → group `distilling` (PM-owned): `source/` ships `SpiritBottle` (a `Package` preset in code) and `Still` (the furnace-family station, capability `still` — the distill/compound/brandy/grappa recipes run it daily since fermentation W6); ten spirit materials tagged by category; the washes, infusions and cuts (the filled bottles are `cuisine`'s, and the producers' yards are rows of the place they stand in); the `warehouse` bundle; the `distilling` Discipline; the working still-house (tun, standpipe, wash vats, the still book) + the small still (the homebrew kit's) | `distilling` | the four rooms + the four Businesses (producer — the cash-and-carry's pair moved to `distribution`) |
| **distribution** (fermentation D10 — the decoupler) | platform, nature | default | `/trade/distribution` → group `distribution` (PM-owned): the cash-and-carry (hall, racking, counter, Tam Ferrier, the independent Business) moved out of trade-distilling — a distributor is distribution infrastructure, so every producing trade and venue points HERE and the sibling trades share no edges; plus the **malt line** — malt the material is nature's (the commons — a shared input whose owning trade does not exist yet), the sack row + its par on the counter the honestly-labeled imported-input faucet | `distribution` | the hall + the Business (producer) |
| **trade-winemaking** · **trade-brewing** (DE-STUBBED — fermentation W4/W5/W8) | platform, nature, distribution | default | `/trade/<x>` → group `<x>` (PM-owned): the WORKING venues over the kernel ferment — winemaking: the 285 K winery (press, vats, conditioning bottles, the cellar book), crush recipes + pomace, wine/must/vinegar/lees materials, the red/white/sparkling-conditioning/wine-culture profiles, the vermouth fortifications (bought spirit — the B2B); brewing: the 288 K brewhouse + the 279 K cold store (the lager line), mash recipes + spent grain, the ale/lager/cask-conditioning + culture profiles, the cask as a Vat-family conditioning vessel (real ale). Floor faucets RETIRED (the switchover): vessel faucets (`wine-bottle`, `keg`) supply empties and the `cellars` beats make every drop; the wines by the glass and the pint are `cuisine`'s, and brakk is its own culture's (`cultures`). | `<x>` | the floor(s) + outfit (producer) |
| **trade-bottling** (libations) | platform, nature, distribution | default | `/trade/bottling` → group `bottling` (PM-owned): the sodas' materials (`carbonated`; ⚠ `ice` moved to nature's `/nature/idea/material/bulk/ice` beside water — storage-and-ice), vessel presets (`can`, `mixer-bottle`, `ice-bag`), the recipes that carbonate the sodas (D11). The filled bottles and `soft-drink` are `cuisine`'s | `bottling` | the floor + outfit (producer) |
| **trade-farming** (libations) | platform, nature, distribution | default | `/trade/farming` → group `farming` (PM-owned). ⭐ **A trade is a PROCESS**: the growing apparatus the husbandry/smallholding substrate drives (the tract, `thing/{pot,bed}/`, the tools), the `crate`/`basket` presets over `/platform/thing/Crate`, and the crops nobody eats (flax, hemp, madder, woad, weld, kermes, clover, hay, the house plants). What is grown to be eaten is `cuisine`'s, seed to crate, and every crop's species is `species`'. ⚠ The reference world's farm hand runs the kernel's `consigns` brain, NOT the pack's own `farms` brain: `source/behavior/farms.ts` (`/trade/farming/behavior/farms`, the first pack brain — tends, picks, consigns) exists and is tested, but **no content row names it** (verified 2026-09 by the slate-compaction pass; the automation ladder is unwired, not unbuilt). | `farming` | the farm + outfit (producer) |
| **trade-hospitality** (CAPABILITY — libations) | platform, nature, generic-objects, the five stubs, cooking | default | `/trade/hospitality` → group `hospitality` (PM-owned): `source/` ships `IceBin` (a vacuum-insulated Flask of ice) and `Tap` (a `Placing` fixture that is a `tap` tool); the bar tools (muddler, bar-spoon, strainer, juicer), the stations (tap, ice-bin, water-tap, basin, glass-rack, well, house-tablet), the nine pool glasses over `CraftVessel` (coupe = cocktail-glass renamed) + the juice bottle, the four house-made juices; four presses (the drinks and their recipes are `cuisine`'s); the `bar` and `cellar` bundles; `archetypes/hospitality.yaml`; `source/idea/cmd/crafting/` ships the bar's own steps `muddle`/`strain`/`garnish`/`mix`/`serve` (the shaker/mixing-glass/muddler rows author the verbs they confer); `menu.test.ts` materializes a venue from the archetype and orders every line | `hospitality` | — |
| **cuisine** (the first pack of GOODS, rows only, no `source/`; the food build, 2026-12-29) | platform, nature, generic-objects, species, trade-baking, trade-bottling, trade-cooking, trade-distilling, trade-farming, trade-fishing, trade-hospitality, trade-milling, trade-sugar | default | `/goods/cuisine` → organization `/compact/executive/organization/trade`, content and documents both. **What is grown to be eaten or drunk**, seed to crate: `idea/material/{cereal,fruit,vegetable,pulse,oilseed,spice,kitchen-herb}`, `thing/{plant,seed,crop,produce,crate}`. **What is bought, ordered or served**: `thing/food` (loaves, cakes, pizza, ham), `thing/drink` (the filled bottles, the can of cola, coffee and tea), `thing/larder` (salt, syrup, rations). **The recipes** for all of it: `recipes/{baking,breakfast,butchery,grinding,hearth,larder,supper,cocktail,hot,poured}`. See [food.md](./food.md) | — | — |
| **expression** | platform | group `soul` | `/expression` → group `soul` (held by the Minister of Culture's office since culture-language) | — | — |
| **cultures** (rows only, no `source/`; culture-language, 2026-12) | platform, nature, cuisine, trade-brewing, trade-malting | default | `/culture` → organization `/compact/executive/organization/culture` (the Ministry of Culture): one folder per culture — `ninefold-hold/` (the culture, the hold tongue, tally script, its bank, two help concepts, and brakk, from the mash to the glass, with the Hold's place setting) and `terminus/` (the culture and its bank) — plus `/address/ninefold-hold` and `/address/terminus` (moved from test-fixtures) and two help concepts at `/culture/concepts/`; see [culture.md](./culture.md) | — | — |
| **morality-commons** (rows only; optional, and nothing may depend on it) | platform | default | `/morality` → organization `/compact/executive/organization/tropes` (one seat, `keeper`): the tropes by act, each with its endings, the manners, three asserted beats, and the wiki's page for each trope and for the kit. See [narrative.md](./narrative.md) | — | — |
| **wiki-starter** | platform | default | — (rides `/wiki`) | — | — |
| **corpo-{aevex,goodkin,vionne}** | platform | organization `/corpo/<key>/organization` | `/corpo/<key>` (the firm's folder: its organization + its marks at `/corpo/<key>/brands/<mark>`; holder = the committee group) | — | — |
| **corpo-veshko** (libations: the one corpo that MAKES — in the TRADE pack) | platform | organization `/corpo/veshko/organization` | `/corpo/veshko` only — capital + the mark (Volk's Brand row at `/corpo/veshko/brands/volk`, the chart); Veshko's yard is `trade-distilling`'s `location/veshko-yard/` locality, owned via `parentOrganization` | — | — |
| **corpo-hollis** (libations: PRIVATE-LABELS Veshko's liquid — in the TRADE pack) | platform | organization `/corpo/hollis/organization` | `/corpo/hollis` only — capital + the mark (Old Hollis, Hollis Cane at `/corpo/hollis/brands/…`; the chart); the bottling floor is `trade-distilling`'s flat `hollis-*` rows, owned via `parentOrganization` | — | — |
| **eternal-city** (Market Street — a LIVE world pack, rows only, no `source/`; eternal-city build, 2026-12) | platform, tpa, energy, trade-shopkeeping, trade-haulage, corpo-goodkin, and the trade packs whose rows its imports extend | organization `/compact/executive/organization/prime-minister` (maintainers) | `/world/eternal-city` (title: the executive's — the Compact owns the ground, the Prime Minister's office appoints): ten places (three street rooms, the Greengrocer, the Grocer, the Wine and Spirits Merchant, Restaurant Supply, Goodkin's machine branch, the Trade Court, an Alley) + the TPA booth on the corner with its console, and the free-standing freight console on the dock; four self-service **trade-only** `Stock` counters over office-appointed Businesses (`/platform/idea/kind/office-appointed`; the `state-outfit` kind folded into it at the alpha-places merge); ⭐ **by venue** (alpha-places, at the !861 merge — the Saxonberg precedent): each shop, Goodkin's and the Trade Court is a folder `/world/eternal-city/<venue>/{place,thing,idea,agent}` holding its room, its counter, the import rows it sells (`thing/<family>/`, each extending its trade row) and its Business (`<venue>/idea/<venue>`; the carrier and the carter in `trade-court/`), while the streets, the alley, the booth, the grid and the shared kinds stay at the city level; Goodkin's `BankCounter` + branch; the intertie, feeder and Compact Utility; Market Street Carriers + the carter (the `hauls` gate leg); the shops' and the court's lights a property of each place (`lighting:`, alpha-places W10); the `market-street` Locality. **No `boot:` entry** — every row loads by reference (the lounge terminal's routes, a par line's supplier). See [fasttravel.md](./fasttravel.md), [retail.md](./retail.md), [logistics.md](./logistics.md) | — | the two street consoles (routes back to the lounge) |
| **panterasbox-lounge** (the lounge, whole, since wave 4b; **stays a DATA pack** — its classes are parked kernel classes under `mud/world/lounge/`) | platform, corpo-goodkin, corpo-vionne, corpo-aevex, corpo-veshko, distribution | group `lounge` | `/studio`, `/world/lounge` → group `lounge`; ⭐ `/religion/jeruelism` → group `/religion/jeruelism/groups/committee`, and its `texts/` → organization `/religion/jeruelism` (one seat, `scribe`): Jeruelism, carried here until there is a realm for it: the Book of Jeruel (a document to each written chapter), a paper copy and ten wiki pages ([texts.md](./texts.md)). The venue rows under `/world/lounge/{location,thing,idea,agent}` + the FolderZone, the library root, the three `msh`, the landing setting. Libations: the `Bar` populates **no bottle** (the four `*-bottle` rows deleted) — it lists the hospitality `bar` bundle's fixtures + the house tablet (`principal: /world/lounge/idea/business`); the sports **booth**, which ships no screen row (the `Screen`/`Remote` classes were retired unrowed — see [display.md](./display.md)); `business.yaml` gains the `keeper` position (`purchases: true`) and 45 `parLines`; the head bartender runs `restocks`; Dave's dialogue appoints the keeper; the menu offers 26 lines; the TPA's agency for Dave's Bar (`elsewhere/system/documents/tpa/agencies/…` — a `tpa-agency` document under the Authority's pen) | `lounge` | `/world/lounge/thing/terminal` (producer — the TPA network's eager root) |
| **saxonberg** (the CAPITAL's locality, alpha-places) | platform, compact-law, tpa, arcana, energy, residence, corpo-goodkin, generic-objects, trade-shopkeeping, trade-hospitality, cuisine | group `saxonberg` | rides the platform's `/world/saxonberg` line (the Office of the Prime Minister); each premises is a title extent held by the office whose pen it is: the Square and its booth, the Buttonwood, the Post, Court Street (courthouse, watch-house, Archive, Central Bank), B Street (the Moderators' Guild and Pantera's Box Studios, moved here from `terminus` and the commons), the Mall, the Residence Gate, the Prime Minister's office, three lots; the TPA's agency for the Moderators' Guild (`elsewhere/system/documents/tpa/agencies/…`, `to: { seat: member }` — a new member is handed a ticket to Saxonberg). Tests-only `source/` | `saxonberg` | — |
| **residence** (CAPABILITY — title becomes a place, D18) | platform | default | `/system/residence`: the substrate classes the locality packs' residential rows name — PlatBook, PlatWarren, LotGateExit, HoldingWarren, the householder's kit — moved out of the kernel platform tree | — | — |
| **trade-textiles** (CAPABILITY — the textile chain, textiles B2) | platform, nature, generic-objects, trade-farming, terminus, distribution | default | `/trade/textiles` → group `textiles` (PM-owned): `source/` ships `RettingPit` + `BleachingGreen` (both `Vat` presets — retting is a real slow bacterial ferment, so `MaturingMixin` models it unchanged and PREPARATION SHIPS WITH ZERO VERBS), `ClothBolt` (⭐⭐ `canMergeWith` narrowed to grade + form + **dye application stack**, so two dye lots do not merge and a dyer's repeatability is visible in the inventory), `TextileStock`, the three tool classes and the three controllers. Rows: the `textiles` Discipline, `rotted-flax` + `bleached-linen`, the retting and bleaching maturation-profile documents, ⭐ **its own fabric documents** (`/trade/textiles/fabrics/sackcloth`, `…/fine-woven`) which the kernel never learned exist, line/tow/shive/yarn/bolt, the tool ladder (spindle → wheel at `rate: 3`; hand → broad loom), and the Wharfside mill that **consigns rather than retails** | `textiles` | the mill floor + the Business (producer) |
| **trade-dyeing** (CAPABILITY — color, textiles B3) | platform, nature, trade-farming, trade-textiles, terminus | default | `/trade/dyeing` → group `dyeing` (PM-owned): `source/` ships `lib/Dyestuff` (the value class) + `DyestuffCatalogue` (a `DocumentCatalogue` over the `dyestuff` kind, found by the derived `material` card — four documents in `documents/dyestuffs/`; a chemical-industry pack ships its own with no edit here), `DyeVat` and `WoadVat` (⭐⭐ **a living thing** — fermentation-shaped, fed, killable), and the `mordant`/`dye` controllers. ⚠⚠ **Two chemistries, not one**: madder and weld are mordant dyes (2 × 4 = eight outcomes, one of which is the un-mordanted FAILURE at fastness 0.02) and woad is a vat dye taking no mordant, its refusal falling out of the shade table rather than a special case | `dyeing` | the dyehouse + its Business (producer) |
| **trade-tailoring** (CAPABILITY — fit, textiles B4) | platform, nature, generic-objects, trade-textiles, terminus | default | `/trade/tailoring` → group `tailoring` (PM-owned): `source/` ships `CutPieces` (Wearable *before* it is wearable, so the `cutTo` stamp survives cut-today-sew-tomorrow), `CuttingTool` (shears + the cutting table as two rows) and `SewingTool` (a needle-case; extends `MendingTool` so it mends too) — ⚠ the verbs are on the INSTRUMENT, not on the furniture they were wrongly declared on for a whole build — `MeasureBook` (⚠ an OBJECT, not a document — a ledger on the counter is the better fit for "it transfers with the shop"), the `sew`/`alter` controllers (⚠ `cut` is the platform's since storage-and-ice — `CuttingTool` is a `CutPlanner` that plans any cloth; see crafting.md § One `cut`) and the `measure figure` stanza controller, plus the `tailors` demonstrator brain. It receives the `leather-jerkin` recipe from `trade-smithing`, ⚠ still unmakeable — its hide has no producer and inventing a faucet is forbidden | `tailoring` | the shop + the Business (producer) |
| **trade-tanning** (CAPABILITY — the carcass chain's hide leg) | platform, nature, generic-objects | default | `/trade/tanning` → claims its own extent for the Ministry of Trade: `source/lib/Tanning.ts` is a pack-owned mixin (the hide's tannage clock, reconciled on read against whatever liquor it is standing in), `source/thing/` the `Hide` that composes it and the `Tanpit` that answers `tanLiquorFor`, and `source/idea/cmd/tanning/` the one controller. ⭐⭐ **One verb, and it is a JUDGMENT rather than a transform** — `tan <hide>` puts a skin in and `get` takes it out; the decision is *when to pull it*, and the pit says so in words rather than a number. It exists because the chain had a **sinkless source**: every butchered animal gave a hide, the hide's own prose said *"it wants to be in a tanpit within the week"*, and there was no tanpit. A second tannery needs zero pack code | `leatherwork` | — |
| **trade-chandlery** (CAPABILITY — the carcass chain's fat leg) | platform, nature, generic-objects | default | `/trade/chandlery` → claims its own extent for the Ministry of Trade: `source/thing/Candle.ts` (a `Lamp` that smells of what it is made of) and ⭐ **one controller for one verb** — `dip`, because filling the pot is the first STEP of the only act the pack has and the verb-collision ladder's first rung is *unify* (the `melt` alias that once said so is deleted by controllers-are-io's one view, one word; the view itself is the platform's since ceramics D14). ⭐⭐ The pack IS one empty field: `recipes/candle.yaml` authors **no** `outputMaterial`, so the engine's own *empty ⇒ take the matched input's material* rule dips a honey-smelling taper out of beeswax and a mutton-smelling one out of tallow from the same command. ⚠ **It mints no Discipline deliberately** — the dipping is trivial and what is hard is the *buying*, which is a market judgment; the skill in the chain is upstream (`butchery` got the suet, `apiculture` the wax, `cooking` rendered the tallow). ⚠ Not half of `trade-tanning`: the two noxious trades share a supplier and a LULU zone and nothing else, and their unity is PLACEMENT, never package membership | — | — |
| **trade-rubber** (rows only — the first technology) | platform, nature, generic-objects, trade-forestry, trade-tailoring | default | `/trade/rubber` → claims its own extent for the Ministry of Trade (the glass precedent: a placeless trade). No `source/` classes: the cure is DATA on the raw-rubber material (`Crosslinking`), the molds are kernel `Mold` rows, latex is a Hevea tap on forestry's `SapStandard`; rows: 23 things (the molds, the coagulating pan and latex cups, boots, gloves, apron, coat, elastic trousers, the dandelion), the `vulcanize` and `dandelion-latex` recipes. The works itself is `terminus` rows. See [rubber.md](./rubber.md) | — | — |
| **tpa** (CAPABILITY — the teleport network's WORKS, TPA reform) | platform, arcana | default | `/system/tpa` → group `tpa` (PM-owned): `source/lib/` ships `FastTravelMixin` (the node — routes, board, timetable) and the pack's paths; `source/thing/` the `TpaTerminal` that composes it over arcana's `ManaPoweredMixin`, plus the `TravelCard`; `source/idea/cmd/tpa/` the `tpa` controllers (the board, `register`, `ticket`) and the card clerk's; `source/thing/` also the `TravelTicket` and the `TicketWindow`; rows: the two views (`tpa`, `procure card`) + controller templates, `settings/fasttravel.yaml`, the travel card, the travel ticket, and the **self-governing Teleport Authority** (`{kind: committee, parcel: /system/tpa}` — it names no realm, which is what lets it ship here), whose class is the pack's `source/idea/TeleportAuthority` (a `Business` composing the kernel's `SeatIssuerMixin` — it issues a seat's ticket on joining); `kinds/tpa-agency` (`in-tree: agencies`) — the Authority's agencies, one document per agent that a REALM pack ships into `/system/tpa/agencies/…` (the lounge's for Dave's Bar, Saxonberg's for the Moderators' Guild), read by `source/lib/AgencyGrant`. ⭐ The classes are the MECHANISM and are the pack's; a **terminal** is the realm's, so every gate keeps its `/world/**` row in the locality it stands in | `tpa` | — |
| **water** (CAPABILITY — the watershed's WORKS, D1–D27) | platform | default | `/system/water` → group `water` (PM-owned): `source/` ships `Watercourse` + `WatercourseCatalogue` (topology authored, direction **derived**, compiled to a reachability set), `WaterRightRegistry` (prior appropriation recorded, riparian derived over the same records) and the three works — `Conduit` (the conveyance ladder, a sewer being the same object reversed), `ControlStructure`, `StorageNode`; ⭐ the catalogue finds the works by the **content rows naming them** (`WATERWORK_CLASSES`), not by walking the world and not by a mixin they compose — two composers in one pack do not earn an interface; rows: the two singletons, `settings/water.yaml`, and `fouled-water` in the commons. ⭐ The classes are the MECHANISM and are the pack's; a **river** is the realm's, so every reach ships at `/stuff/idea/Watercourse/<name>` in world-seed | `water` | — |
| **trade-ice** (CAPABILITY — natural ice, storage-and-ice) | platform, nature, generic-objects, water, trade-carpentry, trade-shopkeeping, transport | default | `/trade/ice` (holder: `/compact/executive/organization/trade`): `source/thing/` the tools `IceSaw` (affords the kernel `cut`), `Scraper`, `IceMarker` (hand marker, horse-drawn ice plow); `source/idea/cmd/ice/` `scrape`/`groove` (was `mark` until the tracts build) over a shared `source/lib/IceActController`, each handing the act to the water pack's `IceSheet` (the authority); `IceReading` (`measure`/`analyze ice` with a spud); three brains (`harvests`, `bosses`, `keeps-house`); rows: the tools, the `ice-harvesting` Discipline, a HelpConcept, and the icehouse KIND — `thing/stack` (a kernel `Stockpile`) and `thing/book` (a `StoreBook`). Mechanism only: a pool, a house and a company are a venue's rows | — | — |
| **trade-ceramics** (CAPABILITY — brick, tile, firebrick, pottery; the ceramics build) | platform, nature, generic-objects, trade-quarrying, trade-fuel | default | `/trade/ceramics` (holder: `/compact/executive/organization/trade`): `source/thing/TemperPit` (the kernel's `CompoundingMixin` over a `Thing`, tempering clay with the pit's water), `source/idea/reading/ClayReading` (`analyze clay`); rows: the three Disciplines (`brickmaking`, `pottery`, `masonry`), `clay-mineral`'s pack siblings `breeze` and `slip`, grog and its millstone recipe, the temper pit, `settings/ceramics.yaml`. ⭐ Fires nothing: firing is the kernel's one rule (`Material.kinetics`). The clay CLASS is `trade-quarrying`'s (`dig` mints it); the fired bodies, the glazes and `clay-mineral` are nature commons (R4). See [ceramics.md](./ceramics.md) | — | — |
| **trade-sericulture** (CAPABILITY — silk) | platform, nature, generic-objects, trade-farming (the mulberry and kermes rows), trade-textiles, trade-shopkeeping (the `trade-fishing` dependency for a shared `reel` view's `Reelable` shape was a false unification, undone by controllers-are-io D19) | default | `/trade/sericulture` (holder: `/compact/executive/organization/trade`): `source/lib/Rearing.ts` (`RearingMixin` — the rearing as a tray's state), `source/thing/` `RearingTray`/`KeptRearingTray`/`EggLot`/`Cocoons`/`RawSilk`/`ReelingTool`, `source/idea/Strain.ts`, two brains (`tends`, `reels`); rows: the strains, egg lots, the stifling oven, the degumming profile, the `sericulture` Discipline. Ships **one verb**, `unwind` (the reel's act, afforded by `ReelingTool`; controllers-are-io D19); the rest is `put`/`get`/`spin`/`weave`/`heat`. The silk house is `hearts-delight` rows, the reeler `terminus`'s. See [sericulture.md](./sericulture.md) | — | — |
| **trade-sugar** (CAPABILITY — sugar) | platform, nature, generic-objects, trade-fuel, trade-milling (the edge-runner is a `GristMill`; `mill` pounds a piece), trade-quarrying (lime, clay) | default | `/trade/sugar` (holder: `/compact/executive/organization/trade`): `source/thing/` `SugarCopper` (`Copper` until thing-rows W3; dissolve · temper · skim → the liquor's purity, which grades it and decides whether it grains — matter-model-overlaps D12), `SugarLoaf` (one loaf, three grades; `clay`, `cut`), `Train` (an assembled fire over the kernel `Hearth`: sound kettles → heat share; the curing pot is a kernel `Vat` row since thing-rows W4), `Cane` (bagasse is a kernel `Fuel` row since thing-rows W5); `source/lib/Inverting.ts` (cut cane inverts on a clock — grade); `source/idea/reading/BoilReading` (the thread test); `source/idea/cmd/sugar/` `temper`/`skim`/`clay`; three brains (`refines`, `cuts`, `mills` — each does its own work with `executeCommand`); rows: the staged materials (raw liquor → syrup → strike → caramel, `elseBecomes` blackstrap), sugar and its sack, the copper, cone, hogshead, kettle, juice tub, recipes. Mechanism only: the Terminus Sugar House and the island estate are localities' rows | — | — |

The table's rows cover a subset of the **seventy-three** packs (the food build, 2026-12-29, added `cuisine`; culture-language, 2026-12-23, added `cultures`; alpha-places, 2026-12-13, added `saxonberg`; eternal-city, 2026-12-12, added `eternal-city`; launch-world-fold, 2026-12-11, folded ten placeholder packs into `test-fixtures` — sixty-nine; before it, seventy-nine; cordage added `trade-cordage`, 2026-10-30)
(`PackLogic.discover.test.ts` asserts the count — the one place it
belongs; assembly added `trade-carpentry` and `trade-coopering`, dairy
`trade-dairying`, storage-and-ice `trade-ice` and its venue
`hollow-mere`, rubber `trade-rubber`, silk `trade-sericulture`, ceramics
`trade-ceramics`) (`arcane-descriptors` folded into
`arcana` — the pack that ships the class ships the bank; libations added trade-distilling,
trade-brewing, trade-winemaking, trade-bottling, trade-farming and made
hospitality a capability pack; the TPA reform added **tpa**, the first pack
to ship a `source/lib/`; textiles added trade-textiles, trade-dyeing and
trade-tailoring; the world-scan build gave **residence** the `maintains` brain in its own
`source/behavior/` (and a `ResidenceCatalogue` the scan sweep retired — the
zone names its institution now); forestry added **trade-forestry** — a capability pack
whose `source/lib/Stand.ts` is a pack-owned mixin composed by a pack-owned
LOCATION class, `Wood`, that a venue's rows name with no code of their
own — see [forestry.md](./forestry.md)); trades-and-labor added
**trade-shopkeeping** — ⭐ the first pack carved out of the KERNEL rather
than added beside it. The counter, the brokerage shelf, the `stocks` and
`consigns` brains, the shop's three `house` subcommands, the market stall's
business seed and a `shop` archetype all left `packages/server` for it, on
one argument: *the kernel provides businesses, corporations, money, an
economy; a content pack provides a trade, and selling over a counter is a
trade.* ⚠ The counter's MECHANISM stayed behind as kernel substrate
(`lib/retail/Stock.ts`, never instanced) because the price index, the
credit ladder and four controllers read it and a kernel module may never
import a pack — so the pack ships the instanceable twin, and
`lint:counters` holds the kernel at four counters with each named and
reasoned. See [retail.md](./retail.md) § The kernel/pack line); extraction
added **trade-quarrying** — ⭐ the pack that ships **no verbs and no
controllers at all**, because `dig` and `split` are the platform's and the
GROUND answers them over the `Workable` protocol. Its `source/` is one
pack-owned mixin (`lib/OpenWorking.ts`, `OpenWorkingMixin`; it was `lib/Working.ts` until controllers-are-io W3), two LOCATION classes (`OpenWorking`,
`Turbary`) and one thing (`Block`; its `Lump` is the kernel's since thing-rows W3, and turf a kernel `Fuel` row since W5); three localities on
three different geological columns — a quarry, a saltern and a peat moss —
name those classes with no code of their own, which is the second-instance
claim holding. See [ground.md](./ground.md) § The worked-act protocol.

⚠ **Several packs have no row in the table above**: the carcass
chain's `trade-tanning` and `trade-chandlery` were added by the sweep
that wrote this sentence, and **`trade-malting`** (the whiskey build,
2026-10-05), **`trade-glass`** (2026-10-08), **`trade-drilling`**
(2026-10-09), `trade-carpentry`, `trade-coopering` and `trade-dairying`
still have none — its pack is shipped and discovered, and the
table simply did not learn about it. ⭐ That is the enumeration-rots
failure this file is otherwise full of warnings about: a hand-maintained
table beside a derived roster drifts quietly, and two branches merging
cleanly is exactly when it happens. Offered as a finding rather than
guessed at here — the pack's own author should write its row. ⚠ The
sentence used to say *"two of the fifty-six"*, and the count was wrong
within a week of being written, which is the same lesson one line
further down the page.

⚠ **The roster is a partial one by design** (rows < packs) and the gap has
widened: `trade-mining`, `trade-fuel`, `trade-smelting`, `rejection`,
`ground`, `trade-forestry`, `trade-quarrying`, `trade-ranching`,
`trade-milling`, `trade-baking`, `trade-fishing` and the stub trades all
ship without a row here. Filling it in is its own pass, not a sweep's — but
the **count** above is now checked against `ls packages/content/`, so it is
the one number in this section that cannot drift silently.
**A stub trade** ships everything
downstream of production and nothing of production — materials, vessel
presets, brands, the floor product on an authored consignor, the serving
recipe — so the bar's demand is met today while the ferment/still is the
distillery build's. **The generic drain rule:** a row lives in the pack
whose PROCESS makes it; a good made of it lives in a pack of goods; what nobody makes
lives in `nature`; what the engine hands out (a coin, a key, a corpse) and the kinds
anybody extends live in the platform. The corpo packs became **organizations** in wave 3: each ships
`content/organization.yaml` (its chart, at `/corpo/<key>/organization`, with its marks in `content/brands/` — authority the PM office, because
a chart whose authority is *the committee over `/corpo/<key>`* recurses
once the organization holds that very title) beside its mark and
brands, and the wave-2 board *groups* are the retired holders `grant`
migrates from. `world-seed` exists so the seeders could be deleted
without the localities sitting in the platform under a false owner; the
lounge and the hearthworks left it in wave 4b; wave 5 homes eternal,
terminus, moor, practicum, substation and common and deletes it.

**Rows are sorted by Stuff branch, resolved by lineage.** A locality
with more than about six template rows keeps them under
`<root>/{location,thing,idea,agent}/`; six or fewer stays flat; source
mirrors it (`src/mud/world/lounge/{location,thing,idea}/`, the
hearthworks flat at one file). The branch is the class's — `TpaTerminal`
and `CommerceMenu` are Things, so the lounge terminal and every menu row
sit under `thing/`, whatever a first guess says.

**Packs seed, they do not own.** A venue row is an initial condition:
once installed it is the title-holder's, and the three-way reconcile's
file-same / DB-changed cell *keeps* the owner's edit (a renamed bar, a
refit room) with the baseline untouched, while a file change against an
unedited row still lands. `PackLogic.venue-ownership.test.ts` asserts
that cell in the venue framing; no mechanism was added for it.

**A trade pack ships its own people.** *Ambient life is not a
category*: the baker at five, the smell of the oven, the cart in the lane
are the observable output of an industry running, not dressing sprinkled
on a place. So every trade pack ships the outfit that works it — the
floor, the hand and the brain that tends, picks and consigns
(`trade-farming`'s `farms`, `trade-tailoring`'s `tailors`, the
distributor's Tam Ferrier) — and a locality only *promotes* a generic
occupant to a named Cast member when it has a reason to. Atmosphere is
what an economy looks like from outside; authoring it separately would be
authoring a second, unfunded copy of the economy.

## Reconcile policy

The policy is **three-way** (above). It subsumes both of v1's designed
shapes: `replace` (file is truth) is the *changed / same* cell, and the
deferred `seed-missing` (the DB wins thereafter) is the *same / changed*
cell — an operator's in-DB edit survives until the pack changes that
row too, at which point it is a conflict to settle rather than a policy
to pick. The opt-in answer to "content I *do* want to edit live in the
DB" is a **pin**.

## Versioning

A pack is files in a repo, so **git is the versioning** — history, diff,
branch, rollback, PRs, all on the content, all free. The manifest
`version` is a coarser release label and **inert in v1** (nothing reads
it). It becomes load-bearing only when packs evolve on independent
timelines (separate repos / third-party packs / a marketplace) — the
same boundary as the repo split — at which point it tracks the pack's
**public surface** (the paths and tags other content references), not its
values: editing gin's density breaks nothing (it re-hydrates); renaming
`/trade/distilling/idea/material/spirit/gin` breaks every pointer.

## Deferred

The slate (`docs/slates/platform/content-packs-slate.md`) holds the full
design surface and remaining build waves: **wave 5** — homing the rest
of `world-seed` (eternal as the capability exemplar with `DormThemes` /
the footlocker / `Gus`, terminus, moor, practicum, substation, common)
and deleting it; the **authorable-composition bridge** (a template
declaring its mixin stack in YAML — A23's biggest lever; 4b
genericized the composition-only classes into concrete `platform/`
classes instead); the **venue archetype** (A13.5 / A14 — the
`archetype` document kind, derive-on-read, the derived test venue:
declined until a third industry brings its own kernel gap);
hearthworks' inbound exit (still `goto`-only); the
`AppSettingFallbacks` code default for `defaultStartLocation`;
`requires.kinds:` (a pack declaring the document kinds it needs);
manifest version machinery + cross-pack dependency validation
(`dependsOn` on an unknown id is ignored today, deliberately); the
`staged` record status + runtime install / uninstall / marketplace;
third-party namespacing; and the repo split.

Left by the capability-packs build (arcana first): the **parked
venue code** (`mud/world/{hearthworks,lounge,eternal}/**` — the
capability rung exists; moving each venue's TS into its pack is a
per-pack sweep as the reorg reaches it); the **third-party trust
story** (signing — every capability pack is first-party and
MR-reviewed); **first-instance minting** (`clone` fails closed when
no live representative exists, and the spawn sweep sees only live
candidates, so a never-instanced catalogue row is unreachable live
until something mints one — a `canAtPath` fallback in
`CloneController` is the shape); and `lint:instanceable`'s invariant-7
root set, the one literal left (`/platform`, `/stuff`, `/trade/<x>`
follow `<root>/<branch>/`, localities and `/wiki` do not — nothing in
a manifest declares which, so the script still says).

## Key files

- `mud/lib/pack/PackLayout.ts` — where a pack's file sits says which tree
  it is in and what its address is, both ways (§ *The shape of a pack*).
- `packages/server/scripts/pack-roots.ts` — the scripts' and tests' reader
  of the packs: every file at its address, which packs ship `source/` and
  which roots each backs. `check-pack-layout.ts` +
  `elsewhere-baseline.txt` — `lint:pack-layout`.
- `packages/content/platform/` — pack zero: `content/idea/` (the
  controllers, registries, catalogues, marshallers, vocabularies),
  `content/place/void.yaml`, `content/compact/` and `documents/compact/` (the executive, the
  press, the offices), the namespace roots (`content/home.yaml`,
  `content/studio.yaml`, `content/wiki.yaml`),
  `documents/settings/`, `documents/blueprints/`, `documents/cmd/` (every
  engine verb's view).
- `packages/content/nature/` — species, materials, biomes, aromas, sensations, body modules and the
  quantity tags. Names follow culture, so the name banks are in `cultures`.
- `packages/content/cultures/` — the canonical cultures, one folder per
  culture under `/culture` ([culture.md](./culture.md)).
- `packages/content/arcana/` — the first capability pack: `source/thing/`
  (Wand, Scroll, Spellbook, Conduit, Ring, Amulet, Potion),
  `source/idea/material/PotionMaterial.ts`, `source/idea/cmd/magic/` (the
  casting controllers), `content/idea/Discipline/` (the 18 `magic-*`
  rows), `content/idea/magic/Spell/` and `content/thing/magic/` (the library), `documents/cmd/magic/` (the views),
  `documents/settings/magic.settings.yaml`, `documents/descriptor-banks/`.
- `packages/content/{arms,clothing,furniture,tools,tableware}/` — the goods, and the recipes that make them.
- `packages/content/trade-smithing/` — `content/thing/` (anvil, whetstone,
  workbench, the ingots) and `documents/recipes/`.
- `packages/content/cuisine/` — `documents/recipes/` (every dish and
  drink) over `content/thing/`.
- `packages/content/trade-hospitality/` — `content/thing/` (the bar's
  stations, tools and glasses).
- `packages/content/expression/` — the emote roster (`documents/emotes/`).
- `packages/content/wiki-starter/` — `documents/<ns>/<slug>.wiki.yaml`
  (its root is `/wiki`).
- `packages/content/corpo-<key>/` × 5 — `content/organization.yaml`
  (the organization), `content/brands/` (its marks) and
  `content/idea/Corpo/<key>.yaml` (the corpo mark).
- `packages/content/panterasbox-lounge/` — the lounge whole:
  `content.yaml` (the FolderZone), `content/{place,thing,idea,agent}/`
  (the venue's rows, sorted by branch), `documents/msh/`,
  `documents/settings/lounge.settings.yaml`; its classes are kernel ones
  under `packages/server/src/mud/world/lounge/`.
- `packages/content/test-fixtures/` — the test world: the reference
  localities under `/world/terminus` in `content/` and `documents/`, their
  classes in `source/`, and the testbed and the practicum in
  `elsewhere/world/`.
- `mud/lib/employment/Offstage.ts` (`OffstageMixin`, the off-shift
  parking role) + `mud/platform/place/Offstage.ts` (the clonable every
  venue's `offstage` row names — both retired 2026-11-24,
  persistence-model D15); the clockwork (now
  `mud/lib/time/{ClockDrifting,Windable}.ts`);
  the commons classes `mud/platform/thing/{CraftVessel,GradedReceptacle,
  NeonSign,CocktailShaker,TipJar,Menu}.ts` — the wave-4b graduations.
- `mud/lib/document/DocumentKind.ts` — a declared kind (its traits and
  `fields:`), read from `<root>/kinds/<kind>.yaml` through
  `DocumentKindCatalogue`.
- `mud/api/pack.ts` — `PackApi` + the manifest / result / record /
  conflict / report types.
- `mud/platform/idea/api/PackLogic.ts` — discovery, the per-kind `KindStrategy`
  table, the pure planner + the applier, the record, the three-way
  machine, the flat-key check, `requires-kernel`, the ops surface, the
  re-hydrate tail.
- `mud/platform/idea/cmd/author/Pack{Status,Install,Sync,Provision,Diff,Resolve,Pin,Unpin}Controller.ts`
  over `PackControllerBase.ts` + the platform pack's
  `documents/cmd/author/pack.command-view.yaml` — the `pack` verb suite;
  `lib/command/validators/requiresPackInstaller.ts` — its gate (title
  over `/compact/executive/organization/prime-minister`).
- `mud/platform/idea/registry/ParcelRegistry.ts` — `grant` (the three outcomes);
  `mud/api/group.ts` — `ensureGroup(path, init)` /
  `ensureMember(path, key, role)`.
- `backend/BootstrapManager.ts` — `run()` over `PackApi.bootManifest()`.
- `mud/platform/idea/api/CommandLogic.ts` — the store-only rule (`servedFromStore`)
  + the offline read over `PackApi.shippedDocuments('command-view')`.
- `mud/platform/idea/api/DiagnosticLogic.ts` — `packRecipients`, the maintainer
  routing.
- `packages/server/scripts/check-untitled-paths.ts` — `lint:untitled`.
- `e2e/playwright.platform.config.ts` +
  `e2e/tests-platform/platform-only.spec.ts` — the platform-only boot.
- `backend/PersistenceManager.ts` — the `documents` indexes (the path
  index and one wildcard index over every document's derived card — no
  per-kind index);
  `packages/server/src/schema/pack_installs.yaml` — that collection's
  policy, index and description; `src/schema/documents.yaml` — the
  declared kinds survive the night. ⚠ `lib/persistence/Collections.ts`
  and `ResetPolicy.ts` are **generated** from `src/schema/`; edit the
  YAML.
- `packages/server/scripts/check-test-content.ts` +
  `test-content-allowlist.txt` — `lint:test-content`, the shrinking
  allowlist of kernel tests that still name shipped content.
- `backend/AppBootstrap.ts` — the boot install pass + the per-pack boot
  line.
- `mud/platform/idea/api/QuantityLogic.ts` — the quantity-kind loader; its no-arg
  default lazily resolves the pack copy (test-only fallback; production
  always passes the path).

## The realm root and the trade premises (economic bootstrap, 2026-09)

- **`/world/terminus` is the realm root**: the terminus pack claims it
  (civic, the `terminus` group) and every locality pack roots under it
  with `parentParcel: /world/terminus` (rejection, the Eternal University,
  Hearthworks, Heart's Delight, Hinkley Hills). The platform pack's extent
  is `/world/saxonberg`. `/trade/<x>` and `/stuff*` are the Ministry of
  Trade's (`holder: { organization: /compact/executive/organization/trade }`); each corpo's
  business is appointed by its `<key>-committee` group, owned by the
  Registrar's office.
- ⭐ **The trade premises rule**: a trade's VENUE rows — the floor, the
  outfit, the hand, the stock, the counter — live with the LOCALITY
  (`/world/terminus/<district>/<venue>/…`), and their
  `boot:` entries with them; the trade pack ships the mechanism (classes,
  goods, verbs) and never a room. Forty-seven venue rows and twenty-four
  boot entries moved into terminus; the trade packs no longer depend on
  it. A second venue for a trade is rows in another locality and zero
  pack code.
- A pack's `source/lib/` base for a family of controllers carries any
  shared read as a **protected** static — `lint:lib-statics` is a ratchet.
  ⚠ The two exemplars that stood here (terminus's `LettingController`, the
  University's `HallController`) are gone (controller-liquidity W13): who
  may let is the warren's, `LettingWarren.mayLetFor` in the residence
  pack's `lib/`, asked by the act itself ([residence.md](./residence.md)).

## History

Built on `feature/content-packs-build` (the content-packs v1 slice).
First substrate where canonical game content lives outside `packages/server`
as a versioned deliverable.

`feature/species-pack` (2026-06-29) added the second pack,
**species** — the `Species`/`Clade` tree + the char-gen name
banks moved out of the kernel seed tree / `NameBankSeeder` — and with
it the third content kind, **name-banks** (the first side-collection
kind).

`design/pack-installer` (2026-08-25) — the **pack-installer substrate**
(waves 0+1 of the content-pack program — slate addenda A10/A17/A24/A25
in `docs/slates/platform/content-packs-slate.md`; the requirements and
plan retired at the sweep): the
`domain` → `content` rename; the
`pack_installs` record with body-beside-hash baselines; the three-way
reconcile with conflicts and pins; per-pack failure
isolation; the flat-key check; the plan/apply split behind dry-run; the
`pack` verb suite; office-owned groups + the `pack-installers` committee
(`requiresWizard` left `pack`); and **newbie-wilds** as the fourth pack —
the first locality shipped as content.

`design/content-pack-wave-2` (2026-08-25) — **wave 2** (the requirements
and plan retired at the sweep): the `document` contribution kind over the
closed `DocumentKinds` vocabulary; the three per-kind collections
(`emotes`, `recipes`, `name_banks`) folded into `documents`; the `settings`
(merge-missing), `subject` (archive-never-reap), `wiki` (CAS submit as
the pack) and `command-view` (store-first with a counted disk fallback
and the wizard code-naming gate) kinds; `BlueprintCatalogue.rebuild()`
with the curated overlay as documents (the `rebuild()` and its cache
collection retired at paths W1 — the skeleton derives in memory); `AccessApi.canAtPath` as the
document store's gate; `lint:test-content`; `mud/cmd` moved into the
platform pack; ten new packs and seven seeders retired.

`design/content-pack-wave-3` (2026-08-26) — **wave 3: pack zero, and the
end of `core`** (the requirements and plan retire at the sweep): the
manifest's `requires:` / `boot:` / `maintainers:`; the requires phase
(`GroupApi.ensureGroup` / `ensureMember`, `ParcelApi.grant` with its
four outcomes, the covered-extent rule, the bounded `skip-sold`
reconcile, staffing + maintainer routing, orphans, the nightly
`reprovision`); the boot union over every applied pack's `boot[]` (the
code manifest deleted); the `organization` parcel-owner kind (an
organization-held title admits its staff and its head); `core` deleted
— `ownerOf` nullable, every `can` fails closed on untitled, the author
tier / `:admin` / `requiresCoreAccess` / `pack-installers` gone, title
over `/compact/executive/organization/prime-minister` gating `pack`; the template walk widened to
every non-kind `content/**/*.yaml`; `SeederManager` / `GroupSeeder` /
`ParcelSeeder` / `config/groups.yaml` / `config/parcels.yaml` / `seeds/`
deleted, 439 engine rows moved into the platform pack and the locality
rows into `world-seed`; no disk fallback for command views;
`SAXONBERG_PACKS`; the platform-only e2e; `lint:core-gone` +
`lint:untitled`.

**Wave 4a (2026-08-27) — the path surgery.** `/world/` → `/world/`
everywhere (content, `src/mud/world/`, tests, e2e, docs) with **no
migration** — the database is dropped; the `/trade/`
title root (then one of nine in a `TITLE_ROOTS` list; the list was
retired for a derivation from the claims in the capability-packs
build) and the
industry-pack shape (`/trade/<industry>/{obj,command,recipes,cmd}`,
`lint:instanceable` invariant 7); the hearthworks re-cut into
`trade-smithing` + `trade-hearth-cooking` (the trades own what they
introduce, the commons into `/stuff/thing/items`, the venue stays in
`world-seed`) — eighteen packs; the view-key rule generalized to every
template tree; wave 3's `migrated` grant outcome and both migration
branches deleted. **And the junk sweep:** every one-time boot migration
(`domain`→`content`, group owners, `script`→`msh`, the collection
collapse), the `developers`→`wizards` rename, the `adopt` reconcile cell +
`adoptQuery` + the adoption bridge, the migration scripts, `lint:core-gone`
— deleted. This game has never held data a boot of the same checkout did
not write; nothing is migrated, ever.

**Wave 4b (2026-08-27) — the venue packs.** The lounge is ONE pack
(`panterasbox-lounge` takes the 27 venue rows + the FolderZone out of
`world-seed`, with the TPA boot entry); **hearthworks** is a venue pack
of its own (12 rows, its group + claim, depending on the two trades and
its bank); the third industry **trade-hospitality** ships what the
lounge introduced (the four stations, the tip-jar template, the
cocktail recipes) and cooking's second pass rides along —
`generic-objects` ships no recipes. The A23 graduations: `Offstage` →
`lib/employment` (`OffstageMixin` + the concrete
`platform/place/Offstage`; both venues' casts park through it, the
hearthworks gaining an `offstage` row — and the `shifts` brain it gained here was retired onto the roster tick by MR !316),
the clockwork → `lib/time` (now `ClockDrifting` and `Windable`), and the composition-only classes
(`CraftVessel`, `GradedReceptacle`, `NeonSign`, `CocktailShaker`,
`TipJar`, the three menus collapsed to ONE `Menu`) → `platform/thing/`
(`CocktailShaker` went on to `trade-hospitality` in thing-rows W3).
The locality rule applied: rows and source under branch subdirs by
lineage (>6) or flat (≤6). "Packs seed, they do not own" proven by
`PackLogic.venue-ownership.test.ts`, no mechanism added. Twenty packs.

**Capability packs, arcana first (2026-08-28).** A pack may ship `src/`
(§ The capability rung): the class-source table (`ModuleApi.
registerPackSource`), `StuffApi.resolveClassFile`, file-URL imports, the
loader transform over a pack's code, the server's `exports` map as the
pack import profile, the pack list in the DEPLOYMENT manifest (the root
`package.json`; the server depends on no pack), `dependsOn` derived from
`package.json`, the rung check and `codeVersions`, `pack sync`'s code
tail, `reload` on a class path, the lint family over pack trees. Magic
proves it: **arcana** (the item classes, Ring/Amulet/Potion new, the
disciplines, the verbs, the banks — `arcane-descriptors` folded in) and
**arcane-library** (the spells, every clonable magic item, the two loci
named by `locus:`). The catalogues warm by class (then, `MaterialLogic.boot`
kept a row by `instanceof Material`; today the material roster keeps it by
class with no boot). Nineteen packs. The MR round
(MR !205) removed three hand-kept lists the build had grown: the
title roots now DERIVE from the claims (a template row is always
title-checked; a document only under a claimed root), `StuffApi` has
no class-namespace allowlist (resolution decides; the rung check is
keyed on what is on disk), and the test character joins every managed
group — with every test-only backend seam moved into
`backend/TestHooks.ts`.

**The path pattern (2026-08-28, on the wave-4a branch).** `/platform/… + /stuff/` is
gone. Every template path and every engine source file follows
`<root>/<branch>/…`: the root is the pack's (`/platform` for the
platform pack, `/stuff` — the commons — for every other pack,
`/trade/<industry>` for an industry), the branch is the Stuff branch the
class descends from (`thing` · `idea` · `agent` · `location`). Source
mirrors it: `src/mud/platform/` → `src/mud/platform/<branch>/`. `command` is
`cmd` everywhere: a controller is `<root>/idea/cmd/<category>/<Name>Controller`,
its view the document `<root>/cmd/<category>/<verb>` (`/cmd` is no longer a
root; the engine's 195 views live at `/platform/cmd/…` and their keys are
their paths, `platform/cmd/perception/look.yaml`). ONE walk rule: a `cmd`
dir holds views unless its parent is `idea`. The title roots were
`/platform /stuff /world /compact /studio /wiki /home /corpo /trade`
(a list then; derived from the claims since capability packs);
`lint:instanceable` invariant 7 checks the branch segment under every
rooted tree. Rosters that ship from two roots (Locality, Government)
scan `TemplatePathRosters`. Not applied inside `/world/<locality>` rows
(a place's rooms stay `/world/<locality>/<room>`) — only their
controllers moved to `<locality>/idea/cmd/`.

**2026-11-11 — load-on-use round two (MR !575).** Six boot lines left the
platform pack (the material, biome, condition and address rosters, the
profile and schedule catalogues) and five families became document kinds a
pack ships under `content/cleansers/`, `fabrics/`, `maturation-profiles/`,
`fraction-schedules/` and `dyestuffs/` (§ The boot union; the
`lint:boot-entries` ceiling 75 → 69).

## ⭐ `trade-drilling` (2026-10)

⚠ **No ordinal in this heading, deliberately.** It said *"Pack
fifty-seven"* until the pre-merge sweep, and by then it was wrong: the
glass build landed `trade-glass` on master in the same week, so two
branches each counted themselves fifty-seventh off fifty-six and only
the sum (**fifty-eight**) was right. ⭐ That is the fifth or sixth time
this exact collision has been paid for — see
`PackLogic.discover.test.ts`, whose own comment block records the
others, and which is the **one place the count belongs** because it is
asserted rather than written down. ⚠ `trade-glass` has no section in
this doc at all; writing it is that build's, not this one's.


A capability pack over `/trade/drilling`, and it is the cleanest
second-instance claim in the tree so far: four bore sites, three fluid
bodies, three surface showings and four `surfaceWorkings` entries live in
**`rejection`**, which still ships **no TypeScript at all.** A second well
town is rows and a place.

Its `source/` is six things and nothing else: two things (`Wellhead`,
`Derrick`) plus `Bailer`, two Ideas (`DrillingOutfit`, `BoreRegistry`),
two readings, five controllers over a shared base, and one `lib/` file
holding the trade's own channel base. No Api, no logic singleton, no free
helper, no brain.

⚠ **It depends on `ground` and deliberately NOT on `trade-mining`** —
the two trades meet in the ground SYSTEM and nowhere else, and the only
things crossing between them are a Discipline name and a tool capability
string, both of which are rows. A bore site is one more entry on the
mine's own claims counter and the brine meets the quarry's pan by TAG.

⚠⚠ **`trade-fuel` became a SECOND namer of
`/trade/distilling/thing/Still`** and takes the dependency line. By this
file's own rule that is the signal to promote the class to the kernel;
recorded rather than done, because a refinery and a pot still are the
same machine in every respect the engine models and the difference
belongs in the SCHEDULE (`separation: fractions`), which is where it
went. Promotion is a review question about where a `Still` belongs, not
about whether this row is honest.

⚠ And a boot-fatal lesson for any new pack, found twice by driving in one
afternoon: **a bad value in a CLOSED VOCABULARY makes the whole pack skip
install with one log line** — `PackApi: pack '<id>' FAILED at step 'read'
— booting without it` — and everything downstream reads as *I don't
understand that verb*. Both were words a reasonable author would guess:
`difficulty: straightforward` (the words are trivial · easy · standard ·
hard · formidable) and `gradeBand: good` (poor · fair · fine ·
exceptional · masterful).

## ⭐ The maritime build (2026-10)

The **water** pack gains the medium tier of the expanse —
`WaterExpanse` (a `WaterSourceMixin` — the sea a shore cites), `WaterBand`, `DepthReading`,
the `Pilot` agent and its `pilot` verb — and ships the `open-water`
biome stub at the commons path (a trade ships the biome it stands
under). The **transport** pack gains `Boat` and its `launch`/`recover`
verbs; the boat's static also names the kernel `course`/`anchor`/`hail`
views. The realm's sea, the Greywater, is a **world-seed** row under
`/stuff/idea/WaterExpanse/`; the Hesper, Gannet Rock and the estuary's
strand, pool and headland are **terminus**'s. See
[expanse.md](./expanse.md).

`reqs/documents-path-identity` (2026-11-09) — **documents path identity**:
`naturalKey` gone (a document's path is its only identity; the key lines
left every emote, recipe, archetype and blueprint file); typed words are
unique at install against the install set AND the store, naming both
claimants, with `lint:typed-words` before merge; nine metadata families
became document kinds with their own content dirs; nine catalogue boot
lines removed. See git log for the branch.

## A pack's file goes in its family's folder (row-folders, 2026-12)

Packs merge into one path tree, so a pack that adds to a family puts its file in that family's folder — a recipe
in `recipes/<family>/`, a reason in its subsystem's `reasons/<area>/`, a thing in `thing/<family>/`. The layout asks
for none of this: it is a convention for people, and a document filed anywhere else still works. `lint:folders` counts the **merged** folder (25 at most) and names the folder a row belongs in
([templates.md § A folder is a family](templates.md)). Settings files are grouped by subsystem area
(`documents/settings/<area>/`); the record key stays the basename, which may not repeat within a pack.

## History — launch-world fold (2026-12-11)

Commits `1d2043ebbe..HEAD` on `build/launch-world-fold`: Gus's class left
the kernel for his crossing (W0); world-seed, newbie-wilds and rejection
folded into `test-fixtures` (W1); Terminus and its six dependents followed,
the root became `/world/terminus` and eight documents were re-pathed with
nested keys (W2); the narrowed live world booted with no crash and the
break list was confirmed against it (W3). The pack count fell 79 → 69.

## History — three folders in every pack (2026-12-31)

Every pack's files moved into `content/`, `documents/`, `source/` and
`elsewhere/` at unchanged addresses (`build/pack-folders`). Until then code
was in `src/`, a folder's name decided a document's kind, and scripts and
wiki pages were `.msh` and `.md` files; older entries above name those
paths.
