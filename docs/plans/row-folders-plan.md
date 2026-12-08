# Row folders — implementation plan

Executes [row-folders-requirements](../requirements/row-folders-requirements.md). **Kind:** refactor/sweep.
**Leads from:** content, with kernel moves (a code-mirrored row carries its `.ts` file). Every row and document
goes into its family's folder, a new gate holds every runtime folder at 25 files or fewer, bare-word document
keys survive a move, gates and tests read rows through one reader (#213), and three leftovers land: the washes'
dose, one sex vocabulary, another kind pass on the four ceilings. The reuse ledger is
[row-composition-slate](../slates/tech-debt/row-composition-slate.md) § *Reuse ledger for the plan (folder pass)*.

Run scripts from `packages/server` with `env -u NODE_OPTIONS -u VSCODE_INSPECTOR_OPTIONS`. The shell is zsh:
wrap multi-word greps in `bash -c '…'` (an unquoted `$list` does not word-split).

## ✅ Product gaps (P16) — RULED 2026-12-06

- **G1 → the wiki is out.** Wiki namespaces stay flat. `lint:folders` does not count `content/wiki/`, and says so in its
  report line. A wiki-organization pass → wiki-content-slate.
- **G2 → Terminus is placeholder: the build decides.** The owner: *"terminus is all placeholder content so do whatever
  you want with it."* So there is **no exemption rule**. W4 groups the 28 zone rows into districts named from the
  zones' own addresses or roles: the two ships' zones under one folder, the rest by street or quarter. It moves each
  place with its zone. Every citer is rewritten, the paths reset at deploy (D11), and the cap arm is hard everywhere.
- **G3** stands as written: W2 measures, and no ruling is needed unless titles repeat.
- **`media_assets`** (R-risk resolved at plan time): its `sourcePath` is provenance only. The illustration joins on
  `key`, the S3 key on the row's `illustration`, so a moved row keeps its picture. The stale `sourcePath` on old asset
  rows is recorded, not rewritten (no migration code, P22); nothing in `src/` or `scripts/` reads `MediaAsset.sourcePath`
  (grep, 2026-12-06).

## (as returned by the planner)

Three things the requirements' surface does not decide. The plan does not decide them; each has a marked place
in the waves where its ruling lands, and the rest of the build does not wait on them.

- **G1 — The wiki's namespaces.** `/wiki/main` holds 88 pages and `/wiki/guide` 37. A wiki page is neither a
  row nor a document: it is its own contribution kind, stored by `{namespace, slug}`, and its namespace is what
  a person types in a link. The requirements say *rows and documents*. **Does the cap reach a wiki namespace?**
  If yes, a subfolder either becomes part of the page's address (a perceivable change the surface does not
  list) or is a pack-source folder the installer flattens (then the runtime folder is still 88). Until ruled,
  `lint:folders` does not count `content/wiki/` (D1) and says so in its report line.
- **G2 — Terminus' zones.** `/world/terminus` holds 30 files: 26 zone rows, two ships' zones (`hesper`,
  `ostrander`), the budget office and the gazette. The budget office and the gazette move to the city's `idea/`
  folder by rule (W4). That leaves **28, three over the cap**, and they can only be grouped under a district
  folder (a zone row names its own folder, and a place's folder is its zone). No district exists in the
  fiction, and no rule names one. **Which zones form a group and what is it called, or is a city's list of
  zones exempt?** Until ruled, `/world/terminus` is the one entry in the gate's *unruled* list (D1), reported
  on every run, and the cap arm is otherwise hard.
- **G3 — Recipes with the same title.** A recipe's bare word is its leaf. If `recipe` becomes a unique kind the
  way `emote` and `topic` are, a recipe's **title** must be unique too (a unique kind's words include its
  title). W2 measures whether any two shipped recipes share a title. If none do, there is no gap. If some do,
  the plan checks leaves only (D2) and the owner is told which titles repeat.

## Grounding

Verified by opening each file on `reqs/row-folders` at `f20834b407` (current with `origin/master`).

**The folders.** Measured from the pack trees (template rows merged across packs by template path; a shipped
document under its pack's root; `rows:dump` for class and kind). 39 runtime folders hold more than 25 files;
23 more hold 21–25. The over-cap set, by kind of thing:

| what | folders (files) |
|---|---|
| shipped documents | `/platform/reasons` 255 · `/platform/kinds` 46 · `/base-library/aromas` 45 (roots) · `/platform/topics` 38 · `/expression/emotes` 34 · species-and-names `body-modules` 33 · `/trade/smithing/recipes` 33 · `/trade/cooking/recipes` 26 |
| settings files | platform `content/settings` 72 |
| command views | `/platform/cmd/inventory` 33 · `/platform/cmd/social` 31 |
| controller rows (and their `.ts`) | `/platform/idea/cmd/` `social` 99 · `system` 79 · `shell` 51 · `inventory` 37 · `banking` 31 · `stream` 29 · `author` 28 |
| singleton rows (and their `.ts`) | `/platform/idea` 55 · `/platform/idea/reading` 28 · `/platform/idea/persistence/QuantityMarshaller` 32 |
| thing rows | `/stuff/thing` 59 · `/trade/cooking/thing` 39 · `/trade/farming/thing` 35 · `/trade/ceramics/thing` 35 · `/world/testbed/thing` 35 · `/trade/tanning/thing` 31 · `/trade/smithing/thing` 28 · `/trade/distilling/thing` 28 · `/trade/hospitality/thing` 27 · `/stuff/thing/fixture` 27 · `/trade/carpentry/thing` 26 · `/trade/painting/thing` 26 |
| idea rows | `/platform/idea/Discipline` 42 · `/stuff/idea/material/food` 31 · `/trade/distilling/idea/material` 28 |
| zone rows | `/world/terminus` 30 (G2) |
| wiki pages | `/wiki/main` 88 · `/wiki/guide` 37 (G1) |

At the cap or one under it today: `/trade/farming/thing/plant` 25, `/stuff/idea/material/bulk` 25,
`/stuff/idea/material/tissue` 25, `/stuff/idea/Locality` 25, `/world/terminus/rejection/thing` 25,
`/trade/hospitality/recipes` 25, `/platform/cmd/movement` 24, `/world/testbed/agent` 24,
`/trade/farming/thing/seed` 24, `/trade/rubber/thing` 24, `/trade/smelting/thing` 24.

**The scripts' row reader** (`packages/server/scripts/pack-roots.ts`).
- `templateRows()` (~969) is every authored template row by path. `isTemplateRelPath` (~815) skips any path
  with a `cmd` segment, so **controller rows are not in it**, nor in `rows:dump`.
- `effectiveRow()` (~1016) folds the `extends:` chain by the runtime's algebra; `effectiveDoc()` (~1534) is the
  one-line shim; `isAbstractRow()` (~914); `inheritanceIndex()` (~1499).
- 38 scripts use one of those. 19 parse YAML with no shared reader. 66 `check-*.ts` files carry their own
  directory walk; 36 of those never call `templateRows` or `inheritanceIndex` (many walk TypeScript or
  documents, not rows: W1's census separates them).
- Kernel tests import the reader by relative path (`src/mud/world/lounge/__tests__/bar-content.test.ts` ~12).
  **A pack test cannot**: the server's `exports` map (`packages/server/package.json` ~6–19) has no entry for
  it, and `packages/content/terminus/src/__tests__/general-store-content.test.ts` ~190–215 carries its own
  one-parent `classOf` instead. 94 kernel and 149 pack test files read YAML somehow.
- `kindDeclarations()` (~1599) reads `content/kinds/` **flat** (`readdirSync`).

**`rows:dump` / `rows:diff`** (`scripts/resolved-rows.ts`): `--fold-defaults`, `--allow`, `--class-map` (applied
to the BEFORE dump's classes; an unused entry fails, ~269–325). No path map.

**Bare-word documents.**
- A document kind may be `keyworded: { unique: true }` (`lib/document/DocumentKind.ts` ~250, ~449; `leaf`
  defaults true). Its words (leaf, a keywords field, its title) then name one document across every pack. The
  card stores them as `keys.word` (`cardOf` ~362). Enforced three times already: the installer
  (`PackLogic.ts` ~1900 `flatKeysOf`, ~3176 `storeWordFailures`), a save (`DocumentLogic.ts` ~367), and
  `lint:document-kinds` (`scripts/check-document-kinds.ts` ~115, a recursive walk).
- `DocumentCatalogue.byWord(word)` (`lib/document/DocumentCatalogue.ts` ~150) answers a resident document by
  leaf first, else one indexed read of `keys.word`. `FormationCatalogue.pathOfWord` and `AppStore` use it.
- **Reasons** (`platform/idea/ReasonCatalogue.ts`): the kind is `shipped` + `catalogued: per-path`, **not
  keyworded**. `pathOf` (~92) maps a bare code to `/platform/reasons/<code>`; `codeOf` (~97) answers the bare
  word only for a path directly in that folder. The only production resolver is `find(code)` (~110), called by
  `CommandLogic.wordReason` (~1046) and `ScriptLogic` (~335); `codeOf` is called by `CommandLogic` ~382,
  `Interpreter` ~636/948 and `Scope` ~76. `nearest` (~124) reads the one directory a miss names. No leaf
  repeats across the 275 shipped reasons (255 platform, 20 in five packs). `scripts/check-reason-rows.ts`
  `reasonRows()` (~47) reads each pack's `reasons/` **flat** and has its own `pathOf` (~66). About 22 files name
  a literal `/platform/reasons/<code>` path (tests and comments).
- **Topics** (`platform/idea/TopicCatalogue.ts`): `keyworded: unique`, `tree: { parent: folder }`, loaded whole.
  `keyOf` (~148) is the path after `/platform/topics/`, so a subfolder would put a `/` in the key. Inheritance
  is by dotted segments (~180, ~255), not by the tree trait: nothing calls `parentOf` for a topic.
  `scripts/check-topic-keys.ts` `seededKeys()` (~229) reads flat. 38 topics in 7 families (`act` 6,
  `publication` 4, `self` 5, `sense` 5, `session` 5, `shell` 7, `speech` 6).
- **Kinds**: the installer reads `content/kinds/` recursively by basename (`PackLogic.ts` ~191 `walkFiles`);
  `DocumentKindCatalogue.parse` (~36) names a kind by its leaf; `kind` is itself unique.
- **Emotes** (`SoulCatalogue`, unique, whole) and **recipes** (`RecipeCatalogue.getRecipe` ~86, by leaf,
  whole; the kind is `keyworded: {}`, not unique) load the whole kind and key by leaf.
- **Body modules** are cited by full path (`BodyModuleCatalogue`); 71 YAML citers.
- **Aromas** (`platform/idea/AromaCatalogue.ts`): named by path; `ensure` (~75) reads the parent at
  `data.parent ?? folderParentOf(path)` and throws when that path has no document; `folderParentOf` (~97) is
  the kind's `parentOf` (`DocumentKind.ts` ~280: one segment up, null directly under the shipped dir). 45 roots.
- **Settings**: `PackLogic.ts` ~1175 walks `content/settings` recursively and keys each file
  `/settings/<basename>` (~1194), merged into the one `app_settings` singleton. A subfolder changes no key;
  the same basename twice in one pack would collide. `fasttravel`, `painting`, `water` repeat across packs by
  design (merge-missing).

**Command views and controllers.**
- A view's key is its content-relative path (`CommandLogic.ts` ~166 `viewKeyOf`); its verb comes from
  `verbs:`. `lint:command-views` requires `category:` to equal the first folder after `cmd/`
  (`scripts/check-command-views.ts` ~155 `categoryDirOf`); deeper folders pass.
- A controller row is `class: <its own path>`, `data: {}` (for example
  `content/platform/content/platform/idea/cmd/social/SayController.yaml`), and the class file sits at the same
  path under `packages/server/src/mud/`. `src/mud/platform/idea/cmd/social/` holds 111 `.ts` files (99
  controllers, bases, helpers) and 16 tests. Views cite `controller:` 104 (social), 85 (system), 65 (shell),
  36 (inventory), 32 (banking), 31 (stream), 28 (author) times. 489 platform-pack files, 53 kernel source
  files, 28 subsystem docs and 11 files in six packs and the wire tests name a path in those seven folders.
  154 citations in 73 files name a `/platform/cmd/inventory|social/<verb>` view key.
- The `exports` wildcard `./mud/platform/idea/*` covers nested paths; `./mud/platform/idea/api/*` is `null`.

**Singletons.** `/platform/idea` holds 55 rows: 17 `*Registry`, 12 `*Catalogue`, 5 `*Source`, 5 `*Warden`, 3
`*Standings`, 13 others. `src/mud/platform/idea/` holds 111 `.ts` files, among them 31 `*Catalogue` classes (19
have no row: a document catalogue is stood by `StuffApi.singletonSync('<path>', …)`, for example
`CommandLogic.ts` ~395). `lib/paths.ts` names 29 of these paths; 586 string literals and 296 import lines name
one; 11 `FromModule` gates do; 28 kind declarations cite one as `catalogued.by`.

**`QuantityMarshaller`** (`platform/idea/persistence/QuantityMarshaller.ts` ~77): `pathFor(unit)` =
`<templatePath>/<encodeUnit(unit)>`; `/` encodes as `-per-`. 32 rows, 12 of them compound (`J-per-kg`, …). 24
kernel lines and 26 content lines name a marshaller path.

**Zones.** `resolveZoneForPath` walks template ancestry to the nearest spatial zone
([zone.md](../subsystems/zone.md) ~162). A row may sit under a row only when that row is a zone, and a folder
with no row is allowed (`platform/idea/api/TemplateLogic.ts` ~305–311: only an ancestor that HAS a template is
checked).

**Kept collections** (`packages/server/src/schema/*.yaml`, `reset: { verb: keep }`): `content`, `documents`,
`pack_installs`, `location_graph`, `app_settings`, `descriptor_banks`, `media_assets`, `hires`, `world_state`,
`court_cases`, `votes`, `ballots`, `account_addresses`, `moderation_events`. A shipped document row carries
`sourcePack` (`PackLogic.ts` ~1894); a player's own document does not.

**The leftovers.**
- The four washes (`packages/content/trade-distilling/content/trade/distilling/idea/material/`): `wash` and
  `grain-wash` state `toxicity: [{ type: alcohol, amount: 8 }]`, `dark-rum-wash` and `light-rum-wash` 9. The
  `wash` kind states `servingKg: 1.01`, `density: 1010`: a one-litre serving. The amount is grams of ethanol
  per serving (idea-rows F1; `lib/metabolism/Metabolic.ts`).
- Sexes: `validSexSet` is an exported function in
  `platform/idea/cmd/charactergen/EmbodyController.ts` ~485 (xy, zw → three; dioecious, environmental,
  haplodiploid → two; anything else → none), read by the controller (~306, ~308) and `platform/idea/Login.ts`
  ~337–354. `VALID_SEX_BY_SYSTEM` is a const in `lib/species/Organism.ts` ~162 with nine systems (also both
  hermaphroditic systems, monoecious, none), read by `getValidSexSet` ~572.
- Ceilings (`scripts/check-row-repeats.ts` ~66): agent 68, thing 924, place 429, idea 1,735.

**Builds in flight** add files to crowded folders: privacy-holes (33 platform reasons, kinds, controllers in
civics, shell and system, a `cmd/shell` view); broadcast !791 (13 reasons, 4 kinds, 5 stream controllers); mind
(a settings file, 3 system controllers, 2 testbed things).

## ⭐⭐ New substrate

| new thing | ledger row | why it is not an old thing |
|---|---|---|
| `lint:folders` (`scripts/check-folders.ts`) | *the folder size count: a new gate (or an arm), ceiling 25* | **Genuinely new gate.** Searched: `lint:instanceable` (where a class may live), `lint:row-repeats` (lines), `lint:document-kinds` (unique words; kept, it does the bare-word arm), `lint:command-views` (category = folder; kept), `lint:commons`. None counts a folder or spans rows, documents, views and settings. One concept: a folder is one family, small enough to read |
| `effectiveRows()` in `scripts/pack-roots.ts` | *reading effective rows: generalize into the one reader* | `effectiveRow` + `isAbstractRow` + `inheritanceIndex` folded into one iterator; the gates' local walks are deleted (C2) |
| `rows:diff --path-map` | *a renamed class is a pure rename (`--class-map`)* | the same idea for a row's path |
| `"./pack-roots"` in the server's `exports` map | *the one reader every gate and test uses* | a pack test cannot reach the reader today; `./test-bootstrap` is the precedent for a test-only export |
| `lib/species/SexDetermination.ts` (a vocabulary module) | *(leftover: one sex vocabulary)* | not new: `Organism`'s shipped table, moved to a module both readers can import; the controller's copy is deleted |
| `reason` and (G3) `recipe` gain `keyworded: { unique: true }` | *a bare-word document key: generalize* | the shipped trait; no new mechanism |

No new mixin, Api, class, hook, registry, document kind, event or persisted field. Per item:

- **P10** (metadata is a document): the gate's knowledge lives in the gate (the cap, the unruled list); the sex
  table is not new metadata (C5 says why it stays code).
- **P11** (no caller branches on the destination): `ReasonCatalogue.find` resolves a bare word and a path
  through one call; callers do not change.
- **P12** (no synonym): `effectiveRows` replaces the gates' walks instead of joining them; `ReasonCatalogue.pathOf`
  stays one function with one meaning (a path is itself; a bare word is resolved by `find`).
- **P13** (right host): the word lookup is `DocumentCatalogue.byWord`, whose sentence is *the documents a typed
  word names*; the sex table sits beside `Organism` in `lib/species/`.
- **P17**: no event or broadcast.

## ⭐⭐⭐ The surface, by kind

**Api statics.** None new.

**Mixin methods.** None new. `OrganismMixin.getValidSexSet()` keeps its name and reads the shared table.

**Catalogue methods changed.**

| member | host | change | not P1/P12/P13 because |
|---|---|---|---|
| `find(code)` | `ReasonCatalogue` | a bare word resolves through `byWord(code)`, kept to paths under `/platform/reasons/`; a path resolves as today | the existing call, wider |
| `codeOf(path)` | `ReasonCatalogue` | the bare word for a path at **any depth** under `/platform/reasons/` | same call |
| `pathOf(code)` | `ReasonCatalogue` | answers only for a path or a resident word; its two test callers move to `find` | no second resolver |
| `nearest(code)` | `ReasonCatalogue` | on a bare-word miss, compares against every platform reason's leaf (`under('/platform/reasons/')`) | a miss only, at script parse |
| `keyOf(path)` | `TopicCatalogue` | always the leaf | the doc comment already says *its path's leaf* |
| `ensure(path)` | `AromaCatalogue` | a folder with no aroma document is a grouping folder: the parent is the next folder up that has one | D3 |
| `pathFor(unit)` | `QuantityMarshaller` | a compound unit's row is under `compound/` | D3 |

**Protocols / interfaces.** None.

**Value classes / vocabulary.** `SexDetermination` (`lib/species/SexDetermination.ts`): `static sexesOf(system:
string): readonly string[]` over the one table. Built nowhere; read by `Organism`, `EmbodyController`, `Login`.

**Documents, kinds and catalogues.** No new kind. `reason` gains `keyworded: { unique: true }` (so every reason
has a `keys.word` card and a second claimant fails at install, at save and in `lint:document-kinds`). `recipe`
gains it if G3 allows.

**Fields.** None new. W8 moves values onto kinds (P20: census 4).

**Retired.**

- `validSexSet` (the exported function in `EmbodyController.ts`) and `VALID_SEX_BY_SYSTEM` (the const in
  `Organism.ts`).
- `PLATFORM_REASONS`-as-a-flat-folder: the assumption in `ReasonCatalogue.pathOf`, in
  `check-reason-rows.ts` `pathOf`/`reasonRows`, and in `check-topic-keys.ts` `seededKeys`.
- Each gate's local row walk that `effectiveRows` replaces (W1 lists them).
- `general-store-content.test.ts`'s own `classOf`.

**The command layer.** The command sheet is *none*. No view gains or loses a key, verb, option or line. Views in
`inventory` and `social` move one folder deeper, and seven categories' controllers move into folders (D4); each
view's `controller:` path and each `commandContributions` key is rewritten to match. `category:` is unchanged
on every view, so `help` lists as before.

**Names.** Every new name is a folder name (D4's tables), `lint:folders`, `effectiveRows`, `--path-map`,
`SexDetermination`. Checked: no `lint:folders`, no `effectiveRows` export in `pack-roots.ts` (`Archetype.ts`
~422 has an unrelated **private** method of that name over capability rows: different module, no collision),
no `SexDetermination` anywhere. Folder names are checked against the command categories and the subsystem doc
names in W0 (a controller folder named for its verb cannot collide with a category, because it sits inside
one).

## ⭐⭐ A shared mechanism changed — census its consumers

**Census 1 — how a bare word finds its document.** The drive touches each (steps 1, 4, 5, 11).

| kind | who resolves the word | what changes | drive |
|---|---|---|---|
| reason | `CommandLogic.wordReason` (every refusal's wording), `ScriptLogic` (a script's `on <reason>`), `Interpreter`/`Scope` (`codeOf`), the client (reads the bare code off the envelope; unchanged), `lint:reason-rows`, `lint:content-refs` (`on <reason>` in shipped `.msh`) | `find`, `codeOf`, `nearest`; both gates walk recursively | 1 (five refusals), plus a script `try … on locked` in W2's test |
| topic | `TopicCatalogue.descriptor` (every emit), the client's topic snapshot, `lint:topics` | `keyOf`; the gate's `seededKeys` | 5 |
| document kind | the installer, `DocumentApi.kinds().byName`, `shippedKindDirs`/`kindDeclarations` (every gate that asks where a kind ships), the CMS tree | `kindDeclarations` walks recursively | 14 (a fresh install reads every kind) |
| emote | `SoulCatalogue.resolve` (the three dispatch paths), `react` | none in code (whole-kind load by leaf); W2 pins it with a nested fixture | 5 |
| recipe | `RecipeCatalogue.getRecipe`, the craft verbs, `Archetype`, `lint:content-refs` | none in code; pinned the same way | 4 |
| formation, app listing, beat | `byWord` | none; their folders are under the cap and do not move | — |

**Census 2 — how scripts and tests read rows (#213).** W1 produces the exact list; the known consumers are the
38 scripts on the shared reader, the gates with their own walk, `rows:dump`, and the test files that read
template YAML. Every `lint:*` gate that selects rows runs in W1's acceptance; the five gates the issue names
(`lint:light-sources`, `lint:ground`, `lint:mass`, `lint:reachability`, `lint:presentation`) are converted
first and their reports diffed before and after.

**Census 3 — a path that moved.** Every citer of a moved path: rows (`extends:`, `class:`, `props:`, `cast:`,
`_materialPath`, `controller:`, `commandContributions`, `catalogued.by`, `marshaller:`), code (string literals,
imports, `FromModule`/`FromTemplate`/`FromClass`), `lib/paths.ts`, tests, wire drives, `e2e/`, subsystem docs,
`tools/`. Each move wave generates its path map first and greps each old path afterward (D5).

**Census 4 — a value that moves off rows (P20), W8.** For every field a new kind takes: grep
`findWhereDataHas('<field>')` and each gate's template scan (`lint:template-scans`' allowlist names every scan
site); each must resolve `extends:` and skip `abstract: true`. A row query that would start finding the kind is
a stop for that kind.

**A class that gains a mixin changes which walks reach it:** no class gains or loses a mixin in this build.

## ⭐⭐⭐ Convergence and divergence

- **C1 — What already does this?** Word → document: `keyworded: unique` + `byWord` (formations, apps, beats).
  Folder = tree: aromas. Class placement: `lint:instanceable`. Rows read with inheritance: `effectiveRow`. A
  pure rename proved: `--class-map`. Each is reused; the table above says how.
- **C2 — Unifying, or adding a head?** `effectiveRows` replaces every gate's own row walk, and the census arm
  holds the count of own-walk gates at **zero** (hard) in the same wave. Tests that read template rows raw are
  converted in W1; any left are counted and held by a ratchet whose comment names them (test-only). The
  reason catalogue has one resolver after W2 (`find`); `pathOf`'s flat rule is deleted, not kept beside it. The
  two sex tables become one in W7 and both old ones are deleted.
- **C3 — Generic names.** None added. `lint:folders` names its subject.
- **C4 — Look-alikes.** `lint:folders` beside `lint:instanceable`: one says which tree a class may live in, the
  other how a folder is filled. Intended; `lint-family.md` says so. `--path-map` beside `--class-map`: two maps,
  two identities (a row's path, a class's path). Intended.
- **C5 — Deliberate divergence.**
  - The sex table stays code, not a document: it is read synchronously by a setter on every body, nothing
    authors it, and a document kind for nine constant lines is new substrate the requirements did not ask for.
  - Source directories are not capped: the gate counts what an author browses at runtime (rows, documents,
    views, settings). `src/mud/platform/idea/catalogue/` will hold 31 class files, 12 of them with rows.
  - Recipes keep whole-kind loading by leaf; they do not move to `byWord`.
- **C6 — Fault lines** (logged in api-normalization-slate Part 8 at W9): 19 document catalogues have no row
  while 12 have one; `ReasonCatalogue.pathOf` and `codeOf` would be one value class (*a reason's code*); the
  controller rows (`class:` = own path, `data: {}`) say nothing a path does not.

## Plan-level decisions

**D1 — The gate is `lint:folders`, one script, four arms, its knowledge its own.**

- **What a runtime folder is.** (a) Template rows, merged across packs by template path (`templateRows()`),
  plus controller rows (any `content/**/idea/cmd/**.yaml`, which `templateRows` skips). (b) Shipped documents,
  each at `<pack root>/<kind dir>/<rel>`, so two packs' recipes are two folders. (c) Command views, merged by
  content-relative path. (d) Settings files, per pack, by their folder under `content/settings`. Wiki pages are
  not counted (G1). The count is **files directly in the folder**.
- **Arm C — the cap (hard, 25).** It starts in W0 as a census with today's count of over-cap folders as its
  ceiling (census, then ratchet: it may fall, never rise) and flips to zero in W9. A finding names the folder,
  its count and its largest families (*split by: Garment 9, Tool 3 …*), computed as in arm F.
- **Arm F — one family (rows).** A folder under a branch is a **family folder** when its leaf is the
  kebab-case name of a class or of a kind (an `abstract: true` row's leaf); `kind` is the folder of the
  enclosing family's abstract rows; a controller folder is a family folder for its verb (`party/` holds
  `Party*Controller`); a folder under `/platform/idea` named for a role holds rows whose class name ends in
  that word (`registry/` → `*Registry`). Two checks, both hard:
  1. every row in a family folder **is** that family (the name is on its `extends:` chain, on its class's
     ancestry by `extendsAny`, or is its class name's last word);
  2. a row whose nearest family has a folder inside the row's own `<root>/<branch>` sits under it (the deepest
     match wins). The finding names the folder: *`/stuff/thing/gear/smock` extends the `top` kind; its family's
     folder is `/stuff/thing/clothes`*.
  Folders whose leaf names no class, kind, verb or role (`fixture`, `gear`, `food`, `tissue`) are **subject
  folders**: counted, never judged by arm F, and their number is a ratchet (a new folder is named for its
  family). Nothing is declared in the kernel for any of this: the folder tree and the class tree are the
  declaration (memory: *a linter carries its own knowledge*).
- **Arm S — settings basenames (hard).** Within one pack, no two files under `content/settings/**` share a
  basename (the record key).
- **Arm U — dropped at W0.** Both gaps are ruled (G1: the wiki is not counted, and the gate prints that line;
  G2: Terminus regroups in W4), so there is no unruled list.
- **Bare words are not this gate's.** `lint:document-kinds` already fails a unique kind's repeated word; W2
  makes `reason` (and, by G3, `recipe`) unique, and the drive's planted repeated reason code fails there.

**D2 — A bare word resolves by the store's word card, on use.** `reason` gains
`keyworded: { unique: true }`. `ReasonCatalogue.find(code)`: a path reads as today; a bare word asks
`byWord(code)` (resident by leaf first, else one indexed read of `keys.word`), keeps the hit under
`/platform/reasons/`, and returns it (`byWord` already keeps what it reads). Never a boot read, never a folder
scan. A pack's reason is still cited by its full path (the shipped rule), and its leaf may not repeat a
platform reason's (the kind is unique: no leaf repeats today). Topics: `keyOf` is the leaf. Kinds, emotes,
recipes: already by leaf; W2 adds a nested fixture to each catalogue's test. **Recipes (G3):** unique if no
two titles repeat; otherwise `lint:document-kinds` gets a leaf-only arm for `recipe` and the kind is unchanged.

**D3 — Three special folders.**

- **Settings** split into subsystem-area folders in the pack source; the record key stays the basename, so no
  stored key and no citer changes. Arm S guards the collision.
- **`QuantityMarshaller`**: `pathFor(unit)` puts a compound unit (its name has a `/`) under `compound/`. The
  rule is read off the unit's own spelling, so there is no table. 20 simple rows stay, 12 move. No exemption.
- **Aromas**: the 45 roots are grouped under folders that are **not** parents (D4). `AromaCatalogue.ensure`
  climbs past a folder with no aroma document (the miss is remembered for the process); `lint:aromas` gains
  the static half: every folder under `aromas/` either has its document beside it (a parent) or holds only
  folders and root documents (a group), so a typo cannot quietly make a root. An aroma's ancestry, and so
  what a nose reads, is unchanged; W3's test asserts the ancestry of every shipped aroma before and after.

**D4 — The splits.** Counts are from this cycle's census. **W0 regenerates every table against merged master
and writes the file-by-file map**; a row or file the table did not predict goes where the rule sends it, and
the table here is corrected in place. Target after a split: 20 or fewer in what remains, to leave room for the
builds in flight.

⭐ **W0 census (2026-12-06, merged master `ac20e7c6b8`+).** `lint:folders` counts **37 folders over 25** (its
arm C ceiling); every one is covered by a map. **The file-by-file maps are
[`row-folders-maps/`](row-folders-maps/README.md)**, one per planned move commit; they supersede the counts below where
they differ. What W0 corrected:

- **Folder/leaf:** a non-abstract row named like its new family folder moves *inside* it (`farming/thing/crate/crate`,
  `ceramics/thing/brick/brick`, `testbed/thing/mana-converter/converter`, `cooking/thing/package/sack`,
  `material/food/dough/dough`); an abstract one goes to `kind/` (`distilling/thing/kind/spirit-bottle`).
- **`/stuff/thing/fixture`:** `furniture/` is 3 (not 4); `water-fixture/` 3 added; 16 stay.
- **`/world/testbed/thing`:** no fourth family of 3 or more; 23 stay (under the cap).
- **`Discipline`:** `knowledge/` 11, `combat/` 6, `health/` 3 (medicine, nursing, forensics); 22 stay.
- **Terminus (G2):** five districts — `city/` (16 zones, the gazette with its rows), `ships/` (hesper, ostrander),
  `coast/` (estuary, gannet-rock, nesbit-ferry), `country/` (delight-road, hearts-delight, valley-road, waponi-woo,
  woodyard), `hills/` (hinkley-hills, hollow-mere, rejection) — 830 rows move with their zones; `budget` →
  `/world/terminus/idea/`. Districts are row-less folders, so every place's zone (nearest zone row) is unchanged.
  `city` is from goods-yards' own address (`terminus/city/wharfside/goods-yards`).
- **Reasons:** 25 folders, the largest `hiring/apply` 21; the unprefixed ones are assigned by emitter in the map and W3
  confirms each by grep (`command/` 18, `holding/` 7, `decay/` 5 hold the leftovers).
- **Emotes:** `face/` 12 · `voice/` 8 · `body/` 14 (W3 checks against tags).
- **Controllers:** counts include the `*ControllerBase` modules; `system`'s `config` is three distinct verbs
  (`config`, `config-set`, `config-show`), so no `config/` folder; `committee/` 3 added.
- **G3:** no two recipes share a title (196 recipes) → `recipe` can be unique.
- **Baselines** (scratchpad `row-folders-baselines/`): `rows-before.json` (3,308 rows, `--fold-defaults`), the four
  ceilings (agent 68 · thing 924 · idea 1,735 · place 429), the five #213 gates' reports, 134 aromas' ancestry, G3.
  ⚠ The live `help <category>` and refusal-line baselines are **not** taken at W0 (they need a server); the drive
  compares against master by its own wire steps.

*Rows (things and ideas)* — the rule: abstract kinds go to the family's `kind/` folder; then each family of
three or more rows (a kind's members, else the rows of one class or common ancestor class) moves to a folder
named for it, largest first, until the remainder is 20 or fewer.

| folder | moves out | stays |
|---|---|---|
| `/stuff/thing` 59 | the 9 garment kinds → `clothes/kind/`; the other 17 kinds → `kind/`; the fireboxes (Hearth, stove, Kiln, Oven, Campfire, Forge, brazier) → `firebox/` 7; the castings and ingots → `casting/` 4 (both by ancestry, W0 confirms) | 22 |
| `/stuff/thing/fixture` 27 | `fitting/` 5 · `furniture/` 4 | 18 |
| `/trade/cooking/thing` 39 | `cut/` 12 · `provision/` 6 · `package/` 6 | 15 |
| `/trade/farming/thing` 35 | `provision/` 10 · `crate/` 12 | 13 |
| `/trade/ceramics/thing` 35 | `clay-vessel/` 10 · `brick/` 4 · `mould/` 3 | 18 |
| `/world/testbed/thing` 35 | `furniture/` 6 · `door/` 3 · `mana-converter/` 3 · the next family by size | ≤ 20 |
| `/trade/tanning/thing` 31 | `pack/` 16 · `garment/` 7 | 8 |
| `/trade/smithing/thing` 28 | `part/` 19 | 9 |
| `/trade/distilling/thing` 28 | `spirit-bottle/` 14 | 14 |
| `/trade/hospitality/thing` 27 | `serving-vessel/` 10 | 17 |
| `/trade/carpentry/thing` 26 | `timber/` 14 | 12 |
| `/trade/painting/thing` 26 | `pigment/` 7 | 19 |
| `/stuff/idea/material/food` 31 | `cereal/` 6 · `dough/` 4 | 21 |
| `/trade/distilling/idea/material` 28 | `spirit/` 17 (the spirits and the liqueurs, all `Spirit`) | 11 |
| `/platform/idea/Discipline` 42 | `knowledge/` 11 (the `knowledge` kind's members) · `combat/` (the rows that specialize `melee-combat`, and it) | ≤ 24; if over 20, the conditioning pair and the next family |
| `/world/terminus` 30 | `budget`, `gazette` → `/world/terminus/idea/` (if the gazette has template rows beneath it, it stays and joins G2) | 28 (G2) |

Folders at the cap today (`farming/thing/plant` 25, `material/bulk` 25, `material/tissue` 25, `Locality` 25,
`rejection/thing` 25, `hospitality/recipes` 25) are legal and are not moved. W8's kinds (a `plant` kind) land in
`kind/` folders, so they add no file to a full folder.

*Documents.*

| folder | split | sizes |
|---|---|---|
| `/platform/reasons` 255 | by the subsystem whose code refuses. By prefix: `aether/` 8 · `calendar/` 6 · `compact/` 5 · `poll/` 16 · `reserve/` 5 · `wiki/` 7 · `stream/` 14 (the `program-*` codes and the stream's own) · `court/case/` 14 and `court/notice/` 17 (what the court tells a party or the room) · `hiring/apply/` 21 and `hiring/notice/` 5 · `moderation/mod/` 20 (the `mod` verb's own refusals), `moderation/standing/` 13 (what a muted, ejected or banned person is told), `moderation/automod/` 2. Without a prefix, by emitter: `command/` 21 (the dispatcher's and the generic ones: `no-such-verb`, `parse-failed`, `went-wrong`, `unavailable`, …) · `time/` 5 · `boundary/` 7 (`locked`, `no-key`, …) · `banking/` 17 · `contacts/` 12 · `document/` 10 · `exchange/` 9 · `medicine/` 6 · `sleep/` 5. The last ten (`decayed`, `needs-wire-brush`, `nothing-to-brush`, `nothing-to-stir`, `sweep-it`, `no-hull-material`, `not-its-kind`, `nothing-kept`, `no-storeroom`, `no-meter`) each go to the folder of the subsystem doc that owns their emitter, found by grep in W3 | all ≤ 21 |
| `/platform/topics` 38 | the 7 family heads stay; each family's children go in the folder named for the head (`act/act.deed`), which makes the kind's shipped `tree: { parent: folder }` true | 7, then 3–6 |
| `/platform/kinds` 46 | by the subsystem a kind serves: `craft/` (recipe, joint, fabric, shape, cleanser, dirt, decay-environment, fraction-schedule, maturation-profile, pump-mechanism, instrument, operation, placement, aroma, body-module, name-bank) 16 · `shell/` (command-view, msh, reason, topic, help-concept, form, emote, emote-vocabulary, trope, beat, archetype, formation) 12 · `paper/` (edition, release, blueprint, calendar, map, conduct-code, app-listing) 7 · `stream/` (program, lower-third-panel, standby-reason, stream-token, ad, venue-eighty-six) 6 · `harbor/` (ship, berth-book, berth-roll, hull-sale, cap-table) 5 | ≤ 16 |
| `/expression/emotes` 34 | by what does the expressing: `face/` · `voice/` · `body/` (W3 assigns each from its `tags:` and template) | ≤ 15 each |
| `body-modules` 33 | by region, the name's first word: `head/` 9 · `leg/` 10 · `torso/` 9 | 5 stay |
| `/base-library/aromas` 45 roots | grouping folders (D3): `food/` (alcohol, coffee, fat, flesh, fruit, grain, herbal, honey, milk, sour, spice, sugar, vanilla, yeast) 14 · `living/` (animal, blood, damp, dung, earth, floral, green, hide, oak, rancid, rot, sea, sweat, wood) 14 · `works/` (ammonia, char, ink, lye, oil, ozone, paint, potion, rubber, salt-fume, smoke, soap, solvent, sulfur, tannin, tar, wax) 17; each root's own folder of children moves with it | 0 at the top |
| `/trade/smithing/recipes` 33 | `part/` 18 (the heads, blades and fittings another recipe assembles) | 15 |
| `/trade/cooking/recipes` 26 | by `discipline:`: `butchery/` 3 | 23 |
| platform `settings` 72 | by subsystem area: `world/` (atmosphere, climate, weather, storm, wetness, water, light, expanse, green, structure, navigation, transport, ship) · `body/` (body, respiration, thermal, thermal-dose, cure, freshness, impact, response, equip, hazard, concealment, detection, stealth, combat, electricity, fire, movement, status, traits) · `social/` (chat, forums, press, social, wiki, moderation, reactions, conviction, influence, participation, renown, producer, front) · `economy/` (banking, treasury, reserve, retail, contract, attendant, crafting, husbandry, residency, painting, textiles, cordage, mould, pump, faces, cleanliness, instrument) · `platform/` (core, connection, chargen, sandbox, script, behavior, envelope, kick, stream, youtube) | ≤ 19 |

*Views and controllers* — two rules. **(1)** A verb with three or more controllers gets a folder named for the
verb, holding its controllers, its base class and their tests. **(2)** A category whose views or remaining
controllers still exceed 25 splits into sub-area folders, the same names on the view side and the controller
side.

| category | verb folders (controllers) | sub-areas | left at the category |
|---|---|---|---|
| `social` (99 controllers, 31 views) | `chat/` 14 · `party/` 15 · `forum/` 11 · `contacts/` 8 · `group/` 8 · `soul/` 8 · `notify/` 5 · `poll/` 4 · `calendar/` 3 | `speech/` (say, shout, whisper, talk, dm, reply, call, hail, broadcast, emote, flourish, react, soul) 13 views · `people/` (who, profile, score, standing, status, name, introduce, pet, stay, contacts, notify) 11 views · `gathering/` (chat, forum, group, party, poll, subject, calendar) 7 views; a verb folder sits inside its sub-area | 0 |
| `inventory` (37, 33 views) | none needed inside the sub-areas | `wearing/` (equip, unequip, wear, remove, wield, unwield, outfit) · `planting/` (plant, repot, harvest, strew) · `cordage/` (coil, tie, untie, tug, pull, hang) | 16 views, 16 controllers |
| `system` (79) | `testharness/` 22 · `wiki/` 17 · `mod/` 7 · `git/` 5 · `conduct/` 4 · `help/` 4 · `press/` 4 · `config/` 3 · `errors/` 3 | — (20 views) | 11 |
| `shell` (51) | `client-style/` 8 · `client-card/` 6 · `client-layout/` 4 · `client-shelf/` 4 · `settings/` 5 · `var/` 3 · `cockpit/` 3 | — (23 views) | 18 |
| `banking` (31) | `house/` 10 · `bank/` 8 · `reserve/` 5 · `wallet/` 4 · `treasury/` 3 | — | 1 |
| `stream` (29) | `rodney/` 13 · `program/` 6 · `tune/` 6 · `watch/` 4 | — | 0 |
| `author` (28) | `pack/` 9 · `player/` 5 · `lens/` 3 | — | 11 |

*Singletons* (`/platform/idea` 55 rows) — by role, the class name's last word: `registry/` 17 · `catalogue/`
12 rows (and all 31 `*Catalogue` class files, so a catalogue's siblings are together) · `source/` 5 ·
`warden/` 5 · `standings/` 3. 13 stay (`CentralBank`, `EmploymentEngine`, `EvalScript`, `EventSubscriptions`,
`FolderZone`, `Locality`, `Party`, `PartyRoster`, `PresenceRelay`, `PressBoard`, `StreamRelay`,
`TemplateApplier`, `WikiRenderer`).

*Readings* (`/platform/idea/reading` 28, a class per row) — by the reading's `scope` (what it reads: a place or
a thing). W0 reads the field; if `scope` does not split them under 25, by the base class they extend.

**D5 — Mechanics and proof of a move.** A move is a pure rename; each wave shows it.

1. Generate the wave's **path map** (`{ old: new }`, YAML, in the scratchpad) by script from D4's rule.
2. `git mv` each file (row, document, view, `.ts`, test). ⚠ After editing a moved file, **stage the new path
   again** and check `git status --short` shows no `RM` or ` M` before committing (court !774 shipped a broken
   file this way).
3. Rewrite citers by the map: YAML by `sed` anchored on the whole path (`<old>` followed by end of line, a
   quote, `,`, `]`, `}`, `#` or space; a longer path that merely starts the same must not match); TypeScript
   imports (kernel relative, packs by `@saxonberg/server/mud/…` specifier; no `exports` edit, the wildcard
   covers nested folders); string literals; `lib/paths.ts`; `FromModule(`, `FromTemplate(`, `FromClass(`;
   subsystem docs in the same commit. Never `CLAUDE.md` (list its lines in the MR for the sweep).
4. **Proof for rows:** `rows:dump --fold-defaults` before and after, `rows:diff --path-map <map>` reports
   nothing. `--path-map` rewrites the BEFORE dump's row keys, `chain` entries and every string in `data` that
   is a mapped path; a map entry no row uses fails.
5. **Proof for documents, views and controllers** (not in the dump): `git diff --cached -M100% --name-status`
   lists every moved file as `R100` (a moved file whose content changed is named and explained: a view's
   `controller:` line, a row citing a moved row), and the file count per kind is unchanged.
6. **The old-path gate:** for each old path in the map, as a template path, an import specifier and a file
   path, `grep -rnF` over `packages/ e2e/ docs/subsystems/ tools/` finds nothing. Give the check a positive
   control (grep one NEW path and require a hit), because an empty result from a bad pattern looks like a pass.
7. Regenerate what is keyed by path, each by its own command: `scripts/__fixtures__/field-meta-golden.json`,
   the species goldens, `gen:schema` if a schema doc cites a moved class.

**D6 — #213: one reader, a census, a ratchet at zero.**

- `effectiveRows(idx?, opts?)` in `pack-roots.ts`: yields `{ path, file, pack, class, data, chain, raw }` for
  every template row that is **not** `abstract: true`, the chain folded by `effectiveRow`;
  `opts.includeAbstract` for the few gates that judge a kind itself; `opts.under` for a prefix. Controller
  rows are included behind `opts.controllers` (`lint:folders` and `lint:controller-rows` want them).
- Every gate that reads template rows iterates it. `effectiveDoc`/`effectiveRow` stay as its internals and for
  the single-path readers.
- **The census** is an arm of `lint:template-scans` (it already lists every scan site in the mudlib; this is
  the scripts' and tests' half of the same question): a file under `scripts/`, `src/**/__tests__/`,
  `packages/content/*/src/**/__tests__/` or `packages/wire/` that parses a template row's YAML (walks a
  `content/` tree or reads a literal path that `isTemplateRelPath` accepts) and never calls `effectiveRows`,
  `effectiveRow`, `effectiveDoc` or `templateRows`. Scripts: **hard, zero**, reached in W1. Tests: converted
  in W1; the ceiling is what is left, with the reason beside each (a test that asserts the row's own text, as
  the row-repeats tests do, is a named allowance).
- Pack tests reach the reader as `@saxonberg/server/pack-roots` (the `exports` entry, the `./test-bootstrap`
  precedent). `lint:imports` is taught that only a `__tests__` file may import it.

**D7 — The washes.** By F1 (`dose = serving volume × ABV × 789 g/L`; serving volume = `servingKg / ρ` =
1.01 / 1010 = 1 L): `wash` and `grain-wash` (8%) state `amount: 63`; `dark-rum-wash` and `light-rum-wash` (9%)
state `amount: 71`. Nothing else on the rows changes; `servingKg` stays a litre, so a 250 ml cup is about
15.8 g, the requirements' *about 15*. Not a kind line: the four do not agree.

**D8 — One sex table.** `lib/species/SexDetermination.ts` holds `Organism`'s nine-system table and
`sexesOf(system)`. `Organism.getValidSexSet` reads it; `EmbodyController` (options, validate) and `Login`
read it; `validSexSet` and `VALID_SEX_BY_SYSTEM` are deleted. The perceivable change is the requirements':
enrollment offers what the body accepts, for every system.

**D9 — The ceiling tails.** D17's rule, unchanged: three or more rows, in two or more directories or one
directory that is the family's own home, sharing an own line that is a family fact, with a name that is what
they are; a kind carries a line only where at least three members and at least 60% state the same value and
every member states the field; `--fix` cuts; `rows:diff` shows only the new kind rows. The folder pass makes
*one directory that is the family's own home* true for many more families. Candidates, from the slate's
itemized ceilings:

| branch | today | candidates | estimate |
|---|---|---|---|
| thing | 924 | a `plant` kind (`lifecycleState`, 39) · kinds for the C5c pairs the class could not take (`Locker`/`CheckRack` and `GlazeTub`/`PaintPot` `fixedInPlace`; `Mould`/`Cone` and `CraftVessel`/`ClayVessel` `interiorBulk`) · the mixer bottles' `category` · a hand-tool kind for the 15 one-hand `slotClaims` · the fishing and carpentry tools' `epoch` 16 | about 820 |
| idea | 1,735 | the warren classes' `zoneNaming` and `HoldingWarren`'s unanimous lines · water exits' shared lines · the committee houses' `appointingAuthority` 16 · conditions' `resolution` where a kind's members now agree | about 1,690 |
| place | 429 | the testbed's granite rooms (if a working kind passes) · the trade-field tail (a tract kind, a working kind) | about 410 |
| agent | 68 | `introduces` on 12 rows, if they are one family | 68 or about 60 |

A ceiling only falls. A branch where no candidate passes the rule keeps its number, with the reason in the
constant's comment and the slate. `constructionForm`, `banksAt`, the seven counted constants and the animals'
cross-cutting values are **not** candidates (single inheritance already chose; the slate says why).

**D10 — Wave order.** Tools and census → the reader → bare words (no file moves; the flat tree still resolves)
→ document moves → row moves → code-mirrored moves (singletons, then controllers) → the two behavior changes →
kinds → arm the gate. Behavior changes are kept out of move waves so a move wave's proof is *nothing changed*.
Merge `origin/master` before every wave, read what it brings, and re-run the census for the wave's folders; a
sibling build's file that landed in a folder this wave splits is moved by the wave. Never wait on a sibling's
merge.

**D11 — Stored data (P22).** No alias, no read-back of an old path, no migration. The MR carries the deploy
note: on the live database, drop `content`, `pack_installs` and `location_graph`, and delete the `documents`
rows that carry a `sourcePack` (a player's own documents have none and are kept); the boot re-seeds.
`holder_snapshots` is wiped nightly but holds things' template paths, so the note includes it for the deploy
itself. W0 reads each other kept collection's schema doc for a path-typed field (`media_assets`, `hires`,
`world_state`, `descriptor_banks`) and adds what it finds to the note or to Risks.

**D12 — R6a, decided by the build (2026-12-06) under P22 and the owner's G2 ruling (*"Terminus is placeholder, do whatever you want with it"*); reported to the owner, open to their correction at review.**
Pre-alpha: no alias, no migration. The deploy note (D11) adds three lines: **(1)** drop the `hires` rows whose
`organization` is a moved Business path (or the whole collection, pre-alpha); **(2)** list every *active*
`moderation_events` sanction whose `node` is a moved place, for the owner to re-issue by hand; the records stay,
since the collection is append-only history; **(3)** players' map claims on old Terminus paths are accepted as inert
stale evidence: a map appends and is never corrected.

**D13 — Arm F's two over-claims, fixed by rule (W9).** A folder named for a family is that family's folder only when
at least half the rows directly in it are that family (else a subject folder); only a row's nearest family (first
kind, else own class) sends it to a folder; a zone heading its own folder is not judged as a member. Decided by
R7's own instruction (*do not add an exception list*) and lens 2: an author reads `fixture/` as a subject, and
`Organic` is not where anyone looks for a muscle.

**D14 — The /finalize audit's accepted items (2026-12-06).** Fixed: `SexDetermination` is a vocabulary
(`SEXES_BY_SYSTEM`, a const table; no class, no `@internal` escape), stale citations, `rows:diff --path-map`
fails two old paths sent to one new path, the duplicate `isFamily`. Left, each with its reason:
- the aroma climb caches a null read as a grouping folder: `lint:aromas`' static half guarantees every folder
  under `aromas/` is either a parent (its document beside it) or a group, so a runtime null is a group;
- arm F does not judge subject folders: their number is ratcheted (840), and a new folder is named for its family;
- `lint:template-scans`' reader check is word-based (`inheritanceIndex`/`effectiveRows` named in the file): a
  census arm, the kind of check the gate already makes everywhere;
- the role-folder list lives in `SecurityPolicies`' `SystemNamer` and in `check-folders.ts`: a drift fails
  closed (a singleton in an unlisted role folder loses system-naming and is refused, never let through).

## ⭐⭐ Host placement

No new field, mixin or class goes on a host. Two placements to say out loud:

- **`byWord` for reasons** uses `keyworded` on the `reason` kind. Composing it claims that *every* reason has a
  word that names one document. True of all 275 today (no leaf repeats), and every reason is cited by its word
  or path. It answers yes on every host.
- **`SexDetermination`** is a vocabulary beside `Organism`, not a member of `Species` (a static there would make
  `lib/` import a `platform/` class) and not a member of `EmbodyController` (a controller is IO; the legal set
  is the model's).
- **P21:** no class gains a cluster of members.

## Convention conformance

- **`props:`/`cast:`**: rewritten by the path map where they cite a moved row; no `container:`, no `populates:`.
- **Locations, not rooms**: no place class changes; a place's zone never changes (G2 is the only zone question).
- **Namespace axes and `<root>/<branch>/`**: every new folder is inside a branch folder, a kind dir or a
  category; no new root; no file changes pack.
- **Folder/leaf**: a new folder never has a row of its own name beside it unless that row is a zone (the
  thing kinds go to `kind/` for this reason; `Discipline/combat/` is not named `melee-combat/` because that is
  a row).
- **Module scope, imports, categories**: no new module category; `SexDetermination.ts` is a named vocabulary in
  `lib/species/`; `check-folders.ts` is a script. `EmbodyController`'s exported function is removed, which
  retires one export-discipline exception if it carries a disable marker.
- **Verbs on objects**: none added.
- **P3** refuse/skip/throw: a bare word with no reason is the shipped miss (`find` → `null`, the diagnostic); a
  grouping folder with a typo is refused statically by `lint:aromas`; `rows:diff --path-map` fails an unused
  entry. **P4** no duck typing: none added. **P5**: the sex set leaves the controller. **P6**: no new persisted
  field; `keys.word` on reason documents lands in `documents` (kept; reset at deploy with the rest, D11), on
  every reason, depends on no other collection. **P7** load on use: D2. **P18**: W8 deletes a line only where a
  kind now states it; no class initializer is consulted for a non-zero number, a path or a cast placeholder.
  **P19**: reasons copy formations' word lookup, whose reason (a typed word names one document, found by an
  indexed card) holds; controller verb folders copy nothing. **P20**: census 4. **P22**: D11.
- **Gates this build must pass:** `lint:folders` (new), `lint:document-kinds`, `lint:reason-rows`,
  `lint:topics`, `lint:aromas`, `lint:command-views`, `lint:controller-rows`, `lint:one-word`,
  `lint:view-keys`, `lint:content-refs`, `lint:instanceable`, `lint:imports`, `lint:module-scope`,
  `lint:template-scans`, `lint:row-repeats`, `lint:pack-extends`, `lint:material-classes`, `lint:reachability`,
  `lint:field-meta`, `lint:schema`, `lint:test-bootstrap`, `lint:boundary-roles`, `lint:gates`, and
  `lint:family` whole at code-complete.

## Time to merge (updated 2026-12-06 17:55)

master ..aead285d45 at /finalize (23:37): brings **mind !790** (101 files: `lib/mind/` Equanimity + MindFeed, three testharness controllers, `settings/mind.yaml`, `Condition/mind/faint`, four testbed mind agents, `MouthfulController`, mind wire drives) · one conflict (`registry/SchedulerRegistry.ts` imports: master's list, one `../` deeper) · re-homed: the 3 testharness controllers + views → `cmd/system/testharness/`; `settings/mind.yaml` → `settings/body/`; `mind-witness` (abstract) → `testbed/agent/kind/`, its 3 members → `testbed/agent/mind-witness/` (the folder was 28); 3 stale citers rewritten (`dram.yaml` gin, `EventRegistry` ×2); subject-folder ratchet 840 → 841 for `Condition/mind` (a subsystem folder beside its siblings) · drive: touches step 10 (species rows gain `mind:`; enroll unchanged) and the testbed agents no step names — re-driven with everything after the third landing · suite: re-runs then.
master ..c391b1681d at /finalize (13:00, 12-07): brings **broadcast !791** (65 commits: `BroadcastApp` → `RodneyApp`, the broadcast log + marks/cuts, the ticker and alert presets, `SecurityPolicies.NetworkBoundary`/`SystemRootOf`, `packages/rodney` sounds) · six conflicts: three docs (both sides kept; our slate § 8.11 renumbered 8.12; paths re-pointed), `rodney.yaml` (master's view, every controller path → `rodney/`), `RodneyControllerBase.ts` and `registry/ReactionRegistry.ts` (master's text, imports one `../` deeper) · `SecurityPolicies.ts` auto-merged: `SystemNamer`'s role-folder list and master's `NetworkBoundary`/`SystemRootOf` both present · re-homed: 5 new Rodney controllers (alert, cut, log, mark, ticker) + rows → `cmd/stream/rodney/`; 6 new stream reasons → `reasons/stream/`, 8 `ticker-*` reasons → `reasons/stream/ticker/` (stream would have been 29); 4 kinds → `kinds/stream/`; `FromModule` gates in `Broadcast.ts`/`BroadcastRecord.ts` and 4 test imports re-pointed · drive: touches step 2 (`help stream` lists `rodney`'s new subcommands from the view, derived not hand-copied) — re-driven after the third landing · suite: re-runs then.

master: no lead at W3 start (`git rev-list` 0 left) — nothing to merge · drive/walk: not yet run · suite: at code-complete.
master at W4 start (11:33): no lead (0 left) — nothing to merge.
master at W5 start (13:20): no lead (0 left) — nothing to merge.
master 3366c98018..(merge) at W6 start (14:14): brings **privacy-holes !792** (`33f4a772e2`, 254 files: reads gated on readers, `privacy`/`title readers`/`mod inspect` verbs, 33 reasons, the `readers` kind, `lint:world-reads`/`lint:record-reads`) · 7 conflicts, all imports of moved singletons (taken from master, repointed at `registry/`/`standings/`); its 33 reasons re-homed (`privacy/` 14 · `privacy/readers/` 11 · `moderation/mod/` +3 · `moderation/standing/` +2 · `banking/`, `document/`, `poll/` +1); `kinds/readers.yaml` left at the kinds top (it serves access, no group fits); two tests' `wordRow` and three template literals fixed · also fixed five W5 leftovers the merge's wide test:near exposed (the reading tests' row helper, the marshaller-seed coverage test, three pack tests loading the marshaller dir flat) · drive/walk: not yet run · suite: re-runs at code-complete · cost: ~45 min (a 25-min test:near).
master at W7 start (17:06): no lead (0 left) — nothing to merge.
master ..3d56457854 at W6's second half (16:01): brings **!795** — `docs/orchestration.md` and the `/merge` skill's own-MR paragraph; docs only · drive/walk: untouched · suite: unaffected (fingerprint ignores docs) · cost: 0.

master ..d2bc1668c (2026-12-08): brings **archive !799** (offices as `office` documents at `/compact/offices/`, `OfficeCatalogue`, the archive copy + `archive_events`, the judicial branch, `court.juryTenure`/`archive.copyHour`) and !806 (docs). 12 conflicts, all moved-path or import-depth; resolved to master's text on our paths. Re-homed: `OfficeCatalogue` → `catalogue/`; 8 `archive-*` reasons → `reasons/archive/`; 6 `office-*` → `reasons/compact/`; 2 `config-*` → `reasons/command/`; `settings/archive.yaml` → `settings/platform/`; `TestHarnessArchiveNightController` → `cmd/system/testharness/`. `kinds/office.yaml` and `kinds/pen.yaml` stay at the kinds top (no group fits; 3 files there). `compact/offices/` and `ops/` untouched (the in-tree rule). · drive: touches step 3 (`office`) and step 11 (`settings`) — both run in the final drive · suite: runs at /finalize.

| remaining step | depends on | est. | basis |
|---|---|---|---|
| ~~W4 rows~~ done | — | took ~2 h (≈1 h of it test readers composing paths by segment) | — |
| ~~W5 singletons~~ done | — | took ~1 h 20 (≈25 min of it two test:near runs) | — |
| ~~W6 controllers~~ done | — | took ~3 h 40 in two halves (≈1 h of it test:near) | — |
| ~~W7 · W8~~ done | — | took ~55 min (≈25 min of it test:near) | — |
| W9 gate+docs · lint:family · suite | W8 | 10 · 45 min | idea-rows' last runs |
| drive · walk (needs the box) | code-complete | ~60 min | idea-rows |
→ ≈ 2 h to /merge-ready · risks: tests that compose a moved path by segment, root variable or flat readdir (W4: ~20 files; W5/W6 will meet more), sibling conflicts on moved files.

## Waves

Every wave: merge `origin/master` (read it; rebuild `packages/types` if it changed) → the work → the wave's
proof (D5) → the named gates → `pnpm test:near` → each touched pack's vitest → commit (stage by name, never
`-A`) → push. A proof line the wave's map does not predict is a stop, not an allowance to add.

### W0 — tools, census, baselines ✅ (2026-12-06)

> **Done.** `rows:diff --path-map` and `lint:folders` (arm C ceiling 37; arm F reports 246, not failing; arm S clean)
> landed with tests; maps in `row-folders-maps/`; D4's corrections and R6a above. Surprise: arm F's subject folders
> named like classes (`fixture`, `magic`, `vessel`, `tissue`, `food`, `element`) and the chemistry-vs-form clash
> (`material/organic`, `mineral` claim rows in `bulk/`) are R7 in practice — the moves must name folders for the
> narrower family or arm F cannot go hard in W9.


1. `rows:diff --path-map` with tests in `scripts/__tests__/resolved-rows.test.ts` (a moved row diffs to
   nothing; a moved row cited by another row's data diffs to nothing; an unused entry fails; a moved row whose
   data also changed is reported).
2. `scripts/check-folders.ts` + `"lint:folders"` in `package.json`: arm C as a census with its ceiling at the
   measured count, arms F, S and U as D1 says, arm F's two hard checks reported but not failing until W9
   (they would fail on today's tree). Tests in `scripts/__tests__/check-folders.test.ts` on fixture trees: a
   26th file fails and names the families; a row in another family's folder fails and names the folder; two
   packs' rows merge into one count; two packs' recipes do not; a settings basename repeated in one pack
   fails; a `kind/` folder with a concrete row fails.
3. Run the census; regenerate every D4 table and the file-by-file maps; paste the tables here. Record the
   baselines: `rows:dump --fold-defaults`, the four ceilings, the reports of the five gates #213 names, the
   list of kept collections with a path field (D11), the ancestry of every shipped aroma, the output of
   `help social|system|shell|inventory` and five refusal lines on master (the drive's *as before*).
4. G3: list any two recipes with one title.

**Commit:** `chore(rows): row-folders tools, census and baselines`.

### W1 — one reader (#213)

*D6.* `effectiveRows`; convert the five named gates first and diff their reports against W0; then every other
gate the census names; the `lint:template-scans` arm at zero for scripts; convert the tests that read template
rows; the `exports` entry and the `lint:imports` rule; delete `general-store-content.test.ts`'s `classOf`.
**Acceptance:** every converted gate's report is byte-identical to W0's, or the difference is a row the old
walk skipped and is fixed or named here; the arm is zero for scripts. **Commit:**
`refactor(lint): one effective-row reader for gates and tests (#213)`.

> ✅ **W1 done.** `effectiveRows(idx?, { includeAbstract, under, controllers, contentDir })` in `pack-roots.ts`.
> Converted to it: `lint:mass`, `lint:ground`, `lint:light-sources`, `lint:presentation` (own walks + `effectiveDoc`),
> and `lint:acidity`, `lint:pathogens`, `lint:water-plumbed` (raw readers; water-plumbed had its own `classOf`/`propsOf`).
> `lint:reachability` was already on `effectiveRow` for rows (its other walks read views, recipes and every file's
> citations), so it is unchanged. Reports: byte-identical, except that `lint:mass`'s *scanned* count fell from 3892 to
> 3222 because controller rows and document files are no longer counted as rows. Its findings are identical (205).
> The readers arm is on `lint:template-scans`. **Scripts are at zero:** each one calls the reader or is on
> `NON_ROW_READERS` with what it reads instead (views, manifests, documents, or a citation scan of every file's own
> text), 18 in all. **Tests:** a ratchet, `TEST_CLASS_WALKERS_CEILING = 37` (tests that walk `content/` and select by
> raw `class`; `--report` lists them). Four were converted (`ship-keywords`, `Boat`, `general-store-content`'s
> `classOf` now reads through `effectiveRow`, and `library`'s spell filter); the rest are left for a bug sweep.
> `./pack-roots` export added; `lint:imports` refuses it outside `__tests__` (`TEST_ONLY_SUBPATHS`).

### W2 — bare words survive a folder

*D2.* `reason` kind unique; `ReasonCatalogue.find`/`codeOf`/`nearest`; `TopicCatalogue.keyOf`;
`check-reason-rows.ts` (`reasonRows` recursive, the word → row map by leaf, its `pathOf` gone);
`check-topic-keys.ts` `seededKeys` recursive by leaf; `kindDeclarations` recursive by leaf; `recipe` per G3.
Tests: `lib/command/__tests__/refusal.test.ts` (a reason remembered at a nested path is found by its word; its
`codeOf` is the word; a script's `try … on locked` catches it); a nested fixture in the topic, emote, recipe and
kind catalogue tests; a planted second `not-holder` fails `lint:document-kinds`. No file moves.
**Acceptance:** the named tests; `lint:reason-rows`, `lint:topics`, `lint:document-kinds`, `lint:content-refs`
unchanged. **Commit:** `feat(documents): a bare word finds its document in any folder`.

> ✅ **W2 done.** The `reason` kind is `keyworded: { unique: true }`. `ReasonCatalogue.find(word)` asks `byWord`, which
> checks residents by leaf and otherwise does one indexed `keys.word` read, and keeps only hits under
> `/platform/reasons/`. `codeOf` turns a platform reason at any depth into its leaf. `nearest` fits a bare word against
> every platform reason, and `pathOf` is gone (internal only). `TopicCatalogue.keyOf` is the leaf.
> `check-reason-rows` reads recursively through `reasonRowOf(code, rows)`, and `check-content-refs` uses the same.
> `check-topic-keys`' `seededKeys`, `kindDeclarations` and `test-bootstrap`'s kind and seed reads all walk recursively
> by leaf.
> ⚠ **G3 premise corrected:** recipe *titles* never repeat, but a unique kind checks every **keyword**, and those
> do repeat (`wine` ×3, `vermouth`, `bar`, `smelt`…). So, per D2's own fallback, `recipe` stays non-unique and
> `lint:document-kinds` gains arm 7, `LEAF_KEYED_KINDS = ['recipe']` (each leaf once across packs and folders).
> **Tests:** a nested reason found by its word, plus a pack reason that is never a bare word (`refusal.test.ts`);
> `try … on locked` catching a reason at `/platform/reasons/boundary/locked` (`Interpreter.try.test.ts`); nested
> topic, emote and recipe fixtures; and `check-document-kinds.test.ts` (new: a nested kind declaration, a planted
> second `not-holder` failing, a recipe leaf repeated across folders failing) plus `check-reason-rows.test.ts` (new).
> **Left for W3:** `vote.test.ts`, `court.test.ts` and `PaperKinds.test.ts` read reason and kind files by their flat
> path; they are path citers for W3's map.

### W3 — documents move ✅ (2026-12-06)

*D3, D4 (documents).* In this order, one commit each so a failure names its kind: reasons · topics · kinds ·
emotes · body modules · recipes · settings · aromas (with `AromaCatalogue.ensure`'s climb, `lint:aromas`'
static half and the ancestry test). Reasons and settings have no path citers beyond tests and comments; body
modules and aromas are cited by path (the map rewrites them; `rows:diff --path-map` proves the rows).
**Acceptance:** D5's proofs; `lint:folders` arm C falls by the folders moved; the ancestry of every aroma equals
W0's; `lint:content-refs`, `lint:aromas`, `lint:anatomy`, `lint:document-kinds`. **Commits:**
`refactor(content): <kind> in family folders`.

> ✅ **W3 done** (`28b0c94ac8` reasons · `4482c39226` topics · `a6a4e75c98` kinds · `cba2a367a1` emotes ·
> `980d855253` body modules · `329b0575f9` recipes · `86ab1b62d4`+`f98a900728` settings · `8b3bec5313` aromas).
> Every move R100, old-path gate 0 with a planted-path control; `lint:folders` arm C 37 → **28** (ceiling re-pinned
> each commit). Map deviations: reasons `decayed`, `no-hull-material`, `nothing-to-stir` go to `craft/` (their
> emitters are repair, order and stir — crafting), `needs-wire-brush`/`nothing-to-brush`/`sweep-it` stay `decay/`, and
> `no-meter` stays at the top (no family of three). Aromas: `ensure` climbs past a grouping folder; `lint:aromas`
> allows one only directly under `aromas/`; every aroma's ancestry equals W0's baseline (pinned by
> `AromaCatalogue.grouping.test.ts`). ⚠ Surprise: the citer `sed` also rewrote SYNTHETIC test fixtures that spell a
> shipped path in their own temp tree or mocks (SoulCatalogue, PackLogic.document/flatkey, check-aromas,
> CraftingLogic.medium); those were reverted — a fixture tree keeps its own paths. W4–W6 should exclude test files
> that write their own tree, or check each test rewrite. Tests that read shipped files flat (court, vote, hiring ×2,
> PaperKinds, FireController, the golden, smithing/cooking/hospitality/forestry) now find a file by its word,
> recursively. `rows:diff --path-map` reports only "unused" entries for document maps (aromas nothing cites as row
> data) — the unused-entry rule is a row-map rule; for document maps read it as no difference.

### W4 — rows move (content only) ✅ (2026-12-06)

> **Done** (11:33–13:30). Commits: Discipline `92a17874bf` · `/stuff` `e6db67233b` · trades `f9af439f7a` · testbed
> `4949b3cc24` · Terminus + test readers `33c905a9a5`. Every move proven: `rows:diff --path-map` empty (the tool now also maps a
> data object's KEY, so a counter's price list keyed by goods diffs to nothing); Terminus, whose documents and class
> paths move by prefix, proven by applying the prefix rewrite to the before dump (3,308 rows, 0 differ). Old-path gate
> 0 with controls. Over-cap 28 → **12** (all twelve are W5/W6's); arm F 246 → **235**, no new finding from a W4 folder.
> **Map deviations (arm F, R7):** `lead-pig`/`tin-bar` stay in `/stuff/thing` (Ingots, not castings); joined their family
> folder: `ice-block`, `ice-lump` (casting/), `range` (firebox/), `clothes-line` (fixture/fitting/), `copper`
> (fixture/water-fixture/), `tub` (fixture/furniture/), `board`, `quartered-board`, `riven-blank` (carpentry timber/),
> `cone` (ceramics mould/), `hay`, `hay-stack` (farming provision/), `halter` (tanning garment/). Maps corrected in place.
> **Surprises:** Terminus has pack classes under its zones (`terminus/src/<zone>/…`), so the terminus pack's `src/`
> zone folders moved to `src/city/` with them (a row's `class:` follows its zone); tests compose paths by segment
> (`join(…, 'world', 'terminus', 'harbor')`, `join(ROOT, 'wharfside/…')`) — fixed by hand; two synthetic fixtures
> (PackLogic.requires, check-folders.test) keep their own spellings. `eternal/` stays a folder at `/world/terminus`
> (it holds no row). Pre-existing arm F findings (`fixture/`, `food/` vs `organic/`, `bedroll` claimed by
> `fixture/furniture`) are W9's.


*D4 (rows).* `/stuff/thing` and its `fixture`; the eight trade `thing` folders; `/world/testbed/thing`;
`material/food`; distilling's materials; `Discipline`; Terminus' budget office and gazette. One commit per
pack root where the map allows. ⚠ `check-material-classes` arm (a) bars code naming
`/idea/material/<folder>/`: the material moves change YAML citers only, and a code citer is a stop.
**Acceptance:** `rows:diff --path-map` empty; the old-path gate; `lint:content-refs`, `lint:reachability`,
`lint:pack-extends`, `lint:material-classes`, `lint:location-graph`, `lint:row-repeats` (the four ceilings
unchanged: a move pastes nothing). **Commits:** `refactor(content): <root> rows in family folders`.

### W5 — code-mirrored rows: singletons, readings, marshallers ✅ (2026-12-06)

> **Done** (13:20–14:40). Commits: registry `2e10fb0dc8` · catalogue `77eaafc4af` (all 36 `*Catalogue` class
> files, 12 with rows) · source `2a0962f621` · warden `d932ccdd16` · standings `6f191644a8` · fix `f79444f882` ·
> readings `f37b03af90` · compound units `2fe6988249`. Arm C 12 → **9** (all W6's categories); the role maps were
> regenerated from the class files, not the W0 rows. Proofs: `rows:diff --path-map` no difference (3308 rows),
> old-path gate 0 with a positive control, tsc clean, the named gates, `test:near` per batch.
> ⚠ **Surprises:** two caller-path rules assumed a singleton is ONE segment under `/platform/idea` —
> `SecurityPolicies.SystemNamer` (`FromTemplate('/platform/idea/*')`) and `execution-context`'s frame-mutator
> allowlist regex — and failed 50 test files until both admitted the role folders (behavior-preserving: the same
> singletons, a deeper path). `HelpCatalogue`'s relative `../../../schema` needed one more `../` (a directory, so
> the import resolver could not see it). W4's Discipline move had left `seeds.test.ts` reading the folder flat;
> fixed here. The relative-import resolver (by file resolution, not text) made the 545-file registry rewrite
> mechanical; W6 should reuse it (scratchpad `w5/move.py`, worth promoting to a script if W6 needs it again).
> Reading rows moved; their classes stay in `platform/idea/reading/` (a class per row, five both-scoped rows stay).

*D3, D4.* `/platform/idea` by role (rows, `.ts`, tests; `lib/paths.ts`; every `singletonSync` and
`findByTemplatePath` literal; `catalogued.by` in every kind declaration; `FromModule` gates);
`/platform/idea/reading` by scope; `QuantityMarshaller.pathFor` and its 12 compound rows. One commit per role.
After each: `pnpm -C packages/server build` (type errors are the import census), the old-path gate,
`lint:instanceable`, `lint:gates`, `lint:boundary-roles`, `lint:schema`, `lint:document-kinds`,
`lint:module-scope`. **Acceptance:** the build is clean; `rows:diff --path-map` empty; the drive's step 3 verbs
(`office`, `competence`, `power`) answer in a unit or wire test that already covers them.
**Commits:** `refactor(kernel): <role> singletons in their folder`.

### W6 — code-mirrored rows: controllers and views ✅ (2026-12-06)

> **First half (2026-12-06).** Master (privacy-holes !792) merged first (`3be770a83d`, see the ledger). Done:
> `stream` `25c245d4d7` · `banking` `2d09955e42` · `author` `e4b77f411b` · `shell` `5d568e3ea9` (incl. privacy-holes'
> `PrivacyController`, a one-controller verb, left at the category). Arm C 9 → **5**; views 399 and controller refs
> 704 unchanged. Tests follow their verb folder by name prefix (the W5 mover plus that rule). Surprise: two tests
> composed the category prefix (`const C = '/platform/idea/cmd/shell/'`) and needed the verb folder; the
> `test-content` allowlist names a moved test's file path. The batch's test:near (1243 files) found two more W5 leftovers
> (trade-drilling's and trade-potash's tests read a platform reading at its flat path), fixed; `NavigationSources`
> failed once under load and passes alone. Left: `system`, `inventory`, `social`.
>
> ✅ **W6 done.** Master at the second half's start brought only docs (!795, `docs/orchestration.md`), merged as
> `3314925670`. `system` `2e9bb15614` (ten verb folders; config, `ModInspectController` and `PressReadController`
> joined the W0 map against merged master; nine one-controller verbs stay) · `inventory` `67776e1f34` (views and
> controllers in `wearing/` · `planting/` · `cordage/`, the harvest and outfit verb folders inside their sub-area) ·
> `social` `945001ee35` (`speech/` · `people/` · `gathering/`, every verb folder inside its sub-area;
> `PersonalListControllerBase` stays). Arm C **5 → 0**, the ceiling pinned at 0. Views 399, controller refs 704,
> contribution keys 695 unchanged. Thirteen tests built a view or controller path from segments (a `__dirname` climb,
> a category prefix, a `'social/say.yaml'` key, a flat `readdirSync`) and were repointed; the test-content allowlist
> names two moved tests. One test:near over the three commits: 607 files green. ⚠ Moving a controller row changes
> its content too (its `class:` path), so `git diff -M` pairs only the `.ts` and tests; the rows pair by name.
> Arm F reads 259 (235 after W4): the privacy-holes merge's rows, none in a command folder.

*D4 (views and controllers).* One category per commit: `stream` first (smallest, no remainder), then
`banking`, `author`, `shell`, `system`, `inventory`, `social`. Per category: move controller rows, `.ts`,
bases and tests; rewrite each view's `controller:`; for `inventory` and `social` also move the views and
rewrite every `commandContributions` key and view-key citer. `category:` is not touched.
**Acceptance:** build clean; D5's `R100` proof; `lint:command-views`, `lint:controller-rows`, `lint:one-word`,
`lint:view-keys`, `lint:verb-collisions`, `lint:contribution-keys`, `lint:controller-gates`; the count of views
and of verbs equals W0's; `help <category>` lists the same verbs in the catalogue test.
**Commits:** `refactor(commands): <category> controllers in verb folders`.

### W7 — the washes and the sexes (B) ✅ (2026-12-06)

> **Done** (`1fb633e418`). The four washes dose 63/63/71/71 g a serving; `lib/species/SexDetermination.ts` is the one
> table (a vocabulary class — `SexDetermination.sexesOf`, since `lib/` exports no free function), read by `Organism`,
> the enroll step and the guest minter; `validSexSet` and `VALID_SEX_BY_SYSTEM` deleted. ⚠ The new every-system test
> found two medicine plants naming `hermaphroditic`, a system neither table knew (so their bodies accepted no sex);
> they say `hermaphroditic-simultaneous` now — two more `rows:diff` allowances than planned (six, not four). The
> enroll step now also offers the hermaphroditic and monoecious sets the body always accepted (D8's change).

*D7, D8.* The four amounts; `SexDetermination`; the three readers; the deletions. Tests:
`Metabolic.dose.rows.test.ts` gains the washes (a 250 ml cup of wash is 15–16 g; of dark rum wash 17–18 g);
`EmbodyController.peoples.rows.test.ts` reads `SexDetermination` and asserts, for every shipped species
system, that enrollment's set equals `getValidSexSet`. `rows:diff --allow` lists exactly the four `toxicity`
changes with their `change:`. **Commit:** `fix(content): the washes dose by strength; one sex vocabulary`.

### W8 — the ceiling tails ✅ (2026-12-06)

> **Done.** Six kinds, each in its family's `kind/` folder: farming `plant`, forestry `standard`, medicine `herb`,
> bottling `mixer-bottle`, transport `boat`, rubber `mould`; `--fix` cut 211 lines; `rows:diff` shows only the six new
> kind rows. **Ceilings: thing 924 → 847; idea 1,735, place 429, agent 68 unchanged.** Not taken, and why: the
> testbed's committee houses (a kind must state a class; a Business, a Utility and an Organization share none — the
> instanceable gate's invariant 11); the hand `slotClaims` (the weapon kinds would bring lines the rows do not share);
> the haulage rigs' `travelMode: wheeled` (a sledge and a travois are not wheeled — a family fact it is not; the rows'
> value is its own question); the warrens' `zoneNaming` and the transport/castings clusters (cross-pack or not every
> member states the field). Census 4: no row query reads `lifecycleState`, `category`, `eyeHeightM`, `coats` or
> `interiorCapacity` off a raw row of these families (libations-annexes reads through `effectiveRow`).
> `seeds.test.ts` (W5's family-folder walk had made it a 38th raw-class walker) now reads through `effectiveRows`.

*D9, census 4.* Per branch: measure; make each candidate kind that passes the rule (in the family's `kind/`
folder); `--fix`; `rows:diff` shows only the new kind rows; run census 4 for each field taken; lower the
ceiling and rewrite its itemized comment. **Acceptance:** the four ceilings at or below today's;
`lint:row-repeats`, `lint:reachability`, `lint:template-scans`, `lint:pack-extends`; `lint:folders` still
falling or flat. **Commit:** `refactor(content): another kind pass; the ceilings fall`.

### W9 — arm the gate, docs, the drive, the walk, the suite

1. ✅ `lint:folders`: arm C hard at zero; arm F's two checks hard; the subject-folder ratchet set. G1 and G2 are
   ruled: the wiki is not counted (the gate says so), and Terminus' districts move in W4.
2. ✅ Docs (index files are the sweep's): `templates.md` (the folder rule beside the folder/leaf rule),
   `lint-family.md` (`lint:folders`, the one reader, the census arm), `content-packs.md`, `document-store.md`
   (a unique kind's word; reasons), `response-envelope.md` (a reason's code is its word), `topics.md`,
   `command-spec.md` and `command-routing.md` (verb folders, sub-areas), `perception.md` or the aroma section
   (grouping folders), `quantities.md`, `race.md`/`char-gen.md` (one sex table), the slate's § *What the
   folder pass left*, api-normalization-slate Part 8 (C6). List the `CLAUDE.md` lines the sweep owes in the
   MR (the module-category table's paths, the cluster list, the lint blurb).
3. ✅ The MR's deploy note (D11) — § *Deploy note* below.
4. The blocking drive, the browser walk, then `pnpm test` once and `lint:family`.

**Commit:** `feat(lint): arm lint:folders; docs`.

**W9 steps 1–3 done (2026-12-06 18:30).** Arm F went 259 → 0. **Most of the 259 were the gate over-claiming, fixed
by rule, not by list (D13):** a folder named like a class or kind (`fixture`, `vessel`, `magic`, `tissue`,
`compound`, `subject`, a mixin's file name like `thermal`) is that family's folder only when at least half the rows
directly in it are that family, else it is a subject folder; and only a row's **nearest** family (its first kind,
else its own class) sends it to a folder — a broad ancestor (`Organic`, `Mineral`) decides membership, never
placement (R7); a zone heading its own folder (the clades) is exempt from check 1 as an address. The 17 rows left
were in the wrong folder and moved (`row-folders-maps/w9-arm-f.yaml`: `air` → `gas/`, `concrete` → `rock/`, `coal`
→ `organic/`, the two ashes and `salt` → `mineral/`, `hay`/`saffron`/the two fats → `organic/`, four meats →
`food/meat/`, `hazel-stool` → forestry `plant/`, the two sheaves out of `crop/`); `rows:diff --path-map` shows no
difference across 3,314 rows. Arm F is **hard**; the subject-folder ratchet is 840. Docs: templates, lint-family,
content-packs, document-store, response-envelope, topics, command-spec, command-routing, senses (aromas),
quantities, race; the slate's *What the folder pass left*; api-normalization Part 8.11.


## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| a refusal worded from a moved reason | any refusing verb (shipped) | unchanged | the reason document's `keys.word` card | `find` → `byWord`, on use | — |
| a topic from a family folder | every emit (shipped) | — | the topic document | the whole-kind warm, keyed by leaf | — |
| a verb whose controller moved | the same verb | the same `commandContributions` key (rewritten) | the view's `controller:` path, the controller row at the new path | store-first view read; the controller by its path | unchanged `requires:` |
| a singleton at its role folder | `office`, `competence`, `power`, … | — | the row at the new path, `lib/paths.ts` | by path, as today | — |
| an aroma under a grouping folder | `smell`, `taste`, `analyze` | — | the aroma document | `ensure`, on use; the climb | — |
| the washes' dose | `drink` | the vessel | the four rows | the material's door | — |
| one sex set | `enroll` | — | `SexDetermination` | a module import | the controller's `validate` |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| No folder holds more than 25 files, and each holds one family | W3–W6 (moves), W9 (armed). **Not met for `/world/terminus` until G2 is ruled; wiki namespaces per G1** |
| Every refusal, help line, recipe, emote, thing, material and place reads and behaves as before | W2–W6 proofs; drive 1–8, 11 |
| An author writes the same bare words as before | W2 |
| A cup of wash affects a drinker by its strength | W7; drive 9 |
| Every people's sexes are the same at enrollment and in the body | W7; drive 10 |
| A planted crowded folder, a repeated bare word and a misplaced row are each refused before merge | W0 (tests), W2 (the repeated word), W9 (armed); drive 12 |
| After a content reset and a restart, the world reads as before | drive 13, 14; D11 |

The goals *every gate and test reads rows the way the game does* → W1; *the ceilings fall* → W8.

## Test & gate strategy

- **Unit tests:** `resolved-rows.test.ts` (`--path-map`), `check-folders.test.ts`, the reason, topic, emote,
  recipe and kind catalogues' nested fixtures, the aroma ancestry test, `Metabolic.dose.rows.test.ts`,
  `EmbodyController.peoples.rows.test.ts`, `check-row-repeats.test.ts` (the ceilings).
- **Proof by tool, per move wave:** `rows:diff --path-map`, the `R100` list, the old-path gate with its
  positive control, `tsc`.
- **Only the drive can prove:** that the installed store resolves a bare word (step 1), that a fresh install
  reads nested kinds (14), that a restart restores things whose rows moved (13).
- **The drive** (`packages/wire`, `pnpm wire`), every step **blocking**; no span step, so no staged twin and no
  soak drive.

| step | pace | staging |
|---|---|---|
| 1 refusals · 2 commands · 3 singletons · 5 emotes and topics · 8 zones · 10 sexes · 11 disciplines and settings | instant, player | none |
| 4 recipes | short, staged | `clone` the inputs and tools to a staged bench (shipped) |
| 6 things · 7 materials | instant, staged | `clone` |
| 9 the washes | short, staged | `clone` a cup of wash; read the dose the way `Metabolic.dose.rows.test.ts` does (W7 names the read; if no wizard tool shows a body's ethanol, that tool is owed by W7) |
| 12 the gate | instant, staged | three planted files, each run through `lint:folders` / `lint:document-kinds`, then removed (B2: each must fail) |
| 13 restart | instant, staged | restart the worktree's server on its own database |
| 14 fresh content | instant, staged | `reset:db` (this worktree's database only), boot |

  Steps 1, 2, 5, 8 and 11 compare against W0's recorded master output.
- **The walk** (`e2e/tests/row-folders-walk.spec.ts`), once at code-complete: `help social`, one refusal,
  `enroll` to the sex choice, `look` at a thing from a moved folder.
- ⚠ `pnpm test` runs once at code-complete and once at `/finalize`. Between, `test:near`, the touched packs'
  vitest, `tsc` and the named gates. The dev server, the drive and the walk need the box: ask the other
  sessions first.

## Risks & opens

- **R1 — The volume of path rewrites.** About 590 literals and 300 imports for the singletons, about 590 files
  for the controllers. A wrong `sed` anchor rewrites a longer path. Mitigation: D5's anchors, `tsc` after every
  commit, the old-path gate with a positive control, `lint:content-refs`.
- **R2 — Three builds in flight touch the same files.** Every move wave will conflict with a sibling that
  edits a moved file. Mitigation: merge master before each wave; W5 and W6 are one commit per role or category
  so a conflict is small; git follows renames. Whichever lands later re-homes its new files, told where by
  `lint:folders`.
- **R3 — `git mv` then edit leaves the edit unstaged.** D5 step 2.
- **R4 — A reason's `keys.word` exists only after a re-install.** A database installed before W2 has reason
  documents with no card; `find` would miss. The worktree's database is reset in W2 (`reset:db`), and the
  deploy note covers the live one (D11).
- **R5 — The aroma climb hides a missing parent.** Mitigated statically (`lint:aromas`), and the ancestry test
  compares every shipped aroma to W0's.
- ✅ **R6a — RULED → D12.** W0 found kept collections keyed by moved row paths.
  `hires.organization` is a Business identity path (a filing's job), so moving the budget office and every
  Business under a Terminus zone leaves their hire records naming paths that no longer exist. `moderation_events.node`
  may be a **place** (`ModerationNodeKind 'place'`): an active ban or slow mode on a moved place stops covering it.
  Players' own **map documents** (`/home/<key>/map/<locality>`, kept, no `sourcePack`) cite place identities by row
  path, so their Terminus claims go stale. `parcels` is `wipe`. P22 says no alias; the choice is the owner's: add
  `hires` (and `moderation_events` place nodes, the players' Terminus maps) to the deploy reset, or accept the loss.
  No other move wave touches a Business or a place.
- **R6 — A kept collection cites a moved path that the note misses.** W0's census of path-typed fields.
  `media_assets` is the one that must not be dropped: if its rows are keyed by a moved row path, **stop and
  ask** (regenerating images costs money).
- **R7 — `lint:folders` arm F claims too much.** A folder named for a base class claims every descendant in its
  root and branch. If W0's dry run shows a family folder forcing rows that read as wrong there, name the folder
  for the narrower class; do not add an exception list.
- **R8 — The estimate was 8 waves; this is 10.** The two extra are the split of the code moves and the tools
  wave.
- **Stop and ask, do not guess:** a `media_assets` dependency (R6); a code citer of a material folder (W4); a
  row query that would find a new kind (census 4); a moved document whose content must change beyond a cited
  path; G1–G3 if a ruling arrives that needs a move this plan did not map.

## Deferred seams

- **Wiki namespaces and Terminus' districts** → the owner's rulings on G1 and G2; if deferred past this build,
  [row-composition-slate](../slates/tech-debt/row-composition-slate.md) § *What the folder pass left*.
- **The 19 row-less catalogues, controller rows that state nothing, a reason's code as a value class** →
  api-normalization-slate Part 8.
- **A document kind for the sex systems** (if a people's sexes ever become authored) →
  [race.md](../subsystems/race.md) § Deferred seams.
- **Source directories over 25 files** (`platform/idea/catalogue/` 31, `platform/idea/` itself) → the slate's
  *left* section; not gated by this build.
- **What W8 could not take** → the slate's *left* section, itemized from the ceilings' comments.

## Critical files

- `docs/requirements/row-folders-requirements.md`; `docs/slates/tech-debt/row-composition-slate.md` § *The
  folder pass* onward; `docs/review-questions.md`; `docs/lint-family.md` § `lint:row-repeats`.
- The previous pass's method: `git show bd5ccca357:docs/plans/idea-rows-plan.md` (D3, D17, W0, W8).
- `packages/server/scripts/pack-roots.ts`, `resolved-rows.ts`, `check-row-repeats.ts`,
  `check-document-kinds.ts`, `check-reason-rows.ts`, `check-topic-keys.ts`, `check-command-views.ts`,
  `check-template-scans.ts`, `check-instanceable-placement.ts`, `lint-family.ts`.
- `packages/server/src/mud/lib/document/DocumentKind.ts`, `DocumentCatalogue.ts`;
  `platform/idea/ReasonCatalogue.ts`, `TopicCatalogue.ts`, `AromaCatalogue.ts`, `RecipeCatalogue.ts`,
  `SoulCatalogue.ts`, `DocumentKindCatalogue.ts`; `platform/idea/api/PackLogic.ts` (~181–215, ~1173–1200,
  ~1885–1903, ~3170–3200), `CommandLogic.ts` (~166, ~370–395, ~1036–1058), `TemplateLogic.ts` (~295–320).
- `packages/server/src/mud/platform/idea/persistence/QuantityMarshaller.ts`; `lib/paths.ts`;
  `packages/server/package.json` (`exports`).
- `packages/server/src/mud/lib/species/Organism.ts` (~162, ~572);
  `platform/idea/cmd/charactergen/EmbodyController.ts` (~300–316, ~485); `platform/idea/Login.ts` (~324–356).
- `packages/content/platform/content/` (`reasons/`, `topics/`, `kinds/`, `settings/`, `platform/cmd/`,
  `platform/idea/`); `packages/content/trade-distilling/content/trade/distilling/idea/material/`.
- `packages/server/src/schema/*.yaml` (the `reset:` of each collection).

## Deploy note (paste into the MR)

> ⛔ **Reset at deploy** (P22: no aliases, no migration — paths moved, and stored rows naming an old path would no
> longer load). On the live database:
> 1. drop `content`, `pack_installs` and `location_graph`;
> 2. delete the `documents` rows that carry a `sourcePack` (pack-shipped: reasons, topics, kinds, recipes,
>    aromas, …) — a player's own documents (`/home/…`, maps) have none and are kept;
> 3. clear `holder_snapshots` for the deploy itself (it is wiped nightly, but holds things' template paths);
> 4. drop the `hires` rows whose `organization` is a moved Terminus business path (or the whole collection —
>    pre-alpha);
> 5. list every **active** `moderation_events` sanction whose `node` is a moved Terminus place, and re-issue it
>    by hand at the new path — the records themselves stay (append-only history);
> 6. players' map claims on old Terminus paths are accepted as inert, stale evidence (a map appends and is never
>    corrected).
>
> The boot re-seeds everything else. `media_assets` is safe: its join is by `key`, and `sourcePath` is
> provenance nobody reads.

## CLAUDE.md lines owed (sweep)

- **~742–743** (module-category table, Controller and Command YAML rows): add that a verb with 3+ controllers
  has a verb folder and big categories have sub-areas (`platform/idea/cmd/<category>/[<sub-area>/][<verb>/]`,
  `…/cmd/<category>/[<sub-area>/]<verb>.yaml`).
- **~812–813**: `social/say.yaml` → `social/speech/say.yaml` (`perception/look.yaml` unchanged).
- **~896–897**: `perception/LookController.ts`, `movement/GoController.ts` are unchanged; add one verb-folder
  example (`stream/rodney/RodneyController.ts`).
- **~904–906**: `/platform/idea/cmd/governance/OfficeController` — verify the example still names a real
  controller (no `OfficeController.ts` was found by name).
- **~912**: `platform/idea/OfficeRegistry.ts` → `/platform/idea/OfficeRegistry` becomes
  `platform/idea/registry/OfficeRegistry.ts` → `/platform/idea/registry/OfficeRegistry`.
- **~1044** (the cluster list under `platform/<branch>/`): add `registry/`, `catalogue/`, `source/`, `warden/`,
  `standings/` (the `/platform/idea` role folders) and `reading/here|subject`.
- **~1253**: `findByTemplatePath('/platform/idea/AccessRegistry')` → `'/platform/idea/registry/AccessRegistry'`.
- **The lint blurb / Documentation Map**: templates.md's one-liner may add "a folder is a family (25 cap)";
  lint-family's pointer already covers `lint:folders`.
- **Session notes** ("A content row states only what is its own"): optionally add "and sits in its family's
  folder (`lint:folders`)".

## Drive record

*(appended at build time)*

### Drive run 1 (partial, held — 2026-12-06 ~20:00)

Held on the owner's instruction (via the orchestrator): row-folders merges last, and its verification runs once,
after the other three builds land. The run was stopped during the world's boot, so **no step ran** — none green, none
failed. Before it was held, the drive file was tightened (commit below):

- **The hall path was wrong** (`/world/testbed/place/hall`; the hall is `/world/testbed/building/place/hall`). The drive
  now imports `HALL` from the harness scaffold.
- **Step 4** now crafts for real, through `CraftingApi.craft` with the founder as a staged maker in the hall:
  - cooking `scrape-casing` (a gut from `provision/` and water);
  - hospitality `press-lemon` (a lemon from `provision/` on a juicer);
  - smithing `rivet` (an iron ingot, a smith's hammer and an anvil, at a forge cloned and lit by eval).

  Each asserts that the output is the row its recipe names. It replaces the name lookup.
- **Step 7** reads each material with `analyze chemistry`, the platform's reading verb; `assay` proper is the ore channel
  at a bench. The three are a pail of hard cheese, a cut from `cut/` and a pail of lamp oil, and each reading must state
  a figure.
- **Step 13** also reads a Duncan Hall dorm room back after the restart, using idea-rows' step-17 helpers.

No product defects were found or fixed: none ran. B2 has not run.
