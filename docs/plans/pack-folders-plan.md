# Three folders in every pack — implementation plan

Executes [pack-folders-requirements](../requirements/pack-folders-requirements.md) (AGREED 2026-12-31). **Kind:** refactor/sweep · **Leads
from:** content. Every pack's files move into `content/` · `documents/` · `source/` (and `elsewhere/`), every document says its kind in its
name, and the installer, the lint family's reader and every tool learn the layout **in one merge**. The one law: **no address changes** — not
a row path, a document path, a record key, a module id — and a database installed from the old layout reports nothing changed.

Surveyed read-only on `build/american-spelling` at `7b8ab0bcca`, merged since as !957 (`b1fdb1423d`).

## ⛔ For the owner before the build starts

Conflicts between the requirements and the code, and product gaps (P16). The plan is written on the recommendation in each; none is decided.

1. ✅ **SETTLED (owner, 2026-12-31) — the folder is the address, the name says the kind, the file holds the data.** Any folder will do: *"its my content I
   should be able to organize it how I want. but everything is still path addressed"*. The stored record's `kind` is what a search reads; nothing about the kind goes in
   the body. In the editor the interface asks for what is not the body (D15). The old rule — a kind's folder name decides — is deleted, with no fallback.
2. **A row at the pack's own root has no name under `content/`.** 14 packs ship one (`/trade/hospitality` itself), and platform ships four at
   the top of the tree (`/home` `/wiki` `/studio` `/address`). Proposed: `content.yaml` beside `content/` (the repo's own folder-row shape,
   `lounge.yaml` beside `lounge/`), and `elsewhere/home/content.yaml`.
3. **One file is in none of the three trees:** `base-library/quantity-tags.yaml` (the tag tables; no address, read by path).
   Proposed: `quantity-tags.yaml` beside `pack.yaml`.
4. **Who is credited for a document.** The authorship projection reads only `.yaml` under `content/`, keyed by the content-relative path. That
   key is right for rows and for in-tree documents (command views, texts, offices…) and is nobody's path for every other document, so
   recipes, reasons and laws fall to the authoring memo; wiki pages (`.md`) are not read at all. After the move a wiki page is YAML and
   every file has a true address. **Recommended: credit exactly what is credited today** (rows + in-tree kinds); crediting all documents
   from git is a standing change and its own decision.
5. **Lines for the owner to read** (§ below): the refusals' words, and what *stops the install* means. Today every read failure fails **that
   pack**, named, and the boot goes on without it; `pack sync` throws. The plan keeps that.
6. ✅ **The gates' list files: approved.** Five `*-baseline.txt` / `*-allowlist.txt` files hold 87 lines that name `packages/content/<pack>/src/…`. Each keeps its
   number at a new path, in a commit of its own. `Owner: "yeah approve both, then /build"` (2026-12-31; the two asked: the new `lib/pack/` folder, and updating the
   87 moved file paths in the five check lists with their counts unchanged).
7. ✅ **A new `lib/` folder, `lib/pack/`: approved** (the same words). One value class, § New substrate.
8. **The MR merges as a merge commit, never squashed** (D9: blame keeps authors only across two commits).

*The requirements' sizes, re-counted (no scope change):* 73 packs · **4,907 rows** (788 are controller rows) · **3,046 documents** of 65
shipped kinds (419 command views, 959 reasons, 214 wiki pages, 98 settings files, 102 kind declarations) · 585 code files and 425 test files.
Outside its pack's root: **1,471 files in 38 packs** (1,205 rows, 266 documents) — test-fixtures 355; **1,116 counted, in 37 packs**; the
four library packs 878 of those. The other 6,482 go home.

## Grounding

All in `packages/server/src/mud/platform/idea/api/PackLogic.ts` unless a path is given.

- **A file becomes an address four ways today.** Rows: `fileToTemplatePath` (:1085) — `content/<p>.yaml` → `/<p>`, the whole path, any root.
  Dir kinds: `readDocumentKind` (:1154) — `content/<dir>/<rel>` and one folder down → path `<root>/<…>`, record key the path less the root
  (`rowKeyOf` :1975). In-tree kinds (10: `cmd` `texts` `offices` `ops` `pens` `illustrations` `providers` `agencies` `splits` `terms`) —
  path and key the content-relative path, found by `isInTreePath` (:152). Named by a field: `at: path` kinds (5) and subjects (`atPathOf`
  :1221, `readContent` :1346) — path from `path:`, key `/<dir>/<leaf>`; settings key `/settings/<basename>` whatever the folder (76 are
  nested); wiki `content/wiki/<ns>/<slug>.md` → key `/wiki/<ns>/<slug>` (:1412).
- **Kind is decided by folder name:** `declaredKinds` (:171) reads every pack's `content/kinds/**` first (the bootstrap `kind` is in code,
  `DocumentKind.BOOTSTRAP`), then `nonTemplateDirs`/`shippedKindDirNames`/`inTreeDirNames` (:249–308) + `NON_TEMPLATE_DIRS`
  (`lib/paths.ts:303`) sort files. A document in the wrong folder is a row.
- **Hashes are of the parsed body**, never file text (`canonical` :1764, `canonicalBody` per strategy). `pack_installs.rows` is keyed by
  record key; `codeVersions` (:1674) by path **relative to the source root**, valued by the file's text hash; at boot it is only re-recorded
  (:3961, `rehydrate: false`).
- **Source:** `resolvePack` (:808) sets `srcRoot`; `registerSources` (:839) registers it under the root and every title claim
  (`namespaceRootsOf` :825; 69 registrations for 51 packs, 18 through claims). `ModuleApi.registerPackSource` (`api/module.ts:135`) backs one
  root with one directory. `StuffApi.resolveClassFile` (`api/stuff.ts:376`) and six other readers go through `ModuleApi.packSources()`.
  Measured: no `class:`/`brain:`/`controller:` in any pack resolves through a claim root.
- **Files written back:** only `resolve --export` (:4556–4572), `join(contentRoot, key)` + ext, with `.msh`/`.md` special cases.
- **A second reader of the layout** is `packages/server/scripts/pack-roots.ts` (`templateRows` :1114, `kindDocumentFiles` :897,
  `shippedDocuments` :940, `commandViewFiles` :543, `packSources` :53, the dir-name sets :800–869): the installer's rules mirrored by hand.
- **In-memory install exists:** `__tests__/pack-harness.ts` (`stubPersist`, `store`) runs the real `PackApi.install()` with no database
  (`PackLogic.test.ts:396`; the whole set is slow — over 120 s — which is why that test narrows it).
- **Wiki bodies are clean** (214 pages, 5,403 lines: no CR, tabs, trailing space or control characters; one ends in two newlines); the
  three `.msh` files end in one newline. Front matter keys: `title` `tags` `related` `subject`.
- **Blame, tested in a scratch repo:** a file moved **and** re-wrapped in one commit keeps 0 of 83 lines under `git blame -w` and 80 under
  `-M -C -w`; moved in one commit and re-wrapped in the next it keeps 82 under plain `-w`.
- **The live box:** `DeployNeed.#read` (`lib/update/DeployNeed.ts:294`) — `content/**` → content, a pack's `src/**` → reload set, any
  `tsconfig*.json` → restart, anything unknown → restart. `MasterFollower.scanSources` (`backend/MasterFollower.ts:345`) walks each pack's
  `src`. No file watcher exists but `tsx watch`.
- **Does not exist:** any reader that can turn an address back into a file except the export line above; any gate that counts files outside
  a pack's root; a pack with code on another pack's ground.

## New substrate

| | what | ledger |
|---|---|---|
| `lib/pack/PackLayout.ts` | value class: the layout's rule as pure path arithmetic, both directions | *genuinely new* as a class; it **replaces** `fileToTemplatePath`, `isInTreePath`, the three dir-name sets, `nestedKindDirs`, `NON_TEMPLATE_DIRS` and pack-roots' six mirrors. Searched: `lib/paths.ts`, `lib/document/`, `scripts/pack-roots.ts`, `PackLogic` |
| `PackApi.shippedDocuments(kind)` | replaces `PackApi.contentRoots()` (its one caller builds file paths itself) | a swap, not an addition |
| `lint:pack-layout` + `scripts/elsewhere-baseline.txt` | gate: every pack file reads; the count; nobody else names the folders | new gate; takes over `lint:folders` arm K |
| `tools/pack-folders/` | the move script, the oracle test file, the read census | temporary; deleted (D12) |

No mixin, no Api, no hook, no registry, no document kind, no field, no event.

## The surface, by kind

- **Api statics.** `PackApi.shippedDocuments(kind: string): Array<{ path: string; file: string }>` → `PackLogic`, gate `PackApiCallers` (what
  `contentRoots` has). Every discoverable pack's files of one kind, no database. P34: the packs' files are the installer's to read. P35: read
  offline only (`CommandLogic`'s preload before a store exists); cached and cleared with `clearCache` as `offlineRoots` is. P36: one walk a
  process. Not P12: no existing call returns files by kind. **Retired:** `PackApi.contentRoots`.
- **Value classes.** `PackLayout` — *where a pack's file sits says which tree it is in and what its address is*. Built with a root
  (`new PackLayout(root)`) by `resolvePack` and by pack-roots. Methods: `read(rel, kindNames)` → `{ tree, ground, address, kind?, stem }`
  or throws the refusal; `fileOf(tree, address, kind?)` → the pack-relative file; `isData(rel)`. Constants `PackTrees` (`content`
  `documents` `source` `elsewhere`). Imports nothing outside `lib/`. P10: holds no metadata. P11: one `read` for every tree, callers do
  not branch. P12: nothing else maps both ways. P13: every member is the header sentence.
- **Mixin methods · protocols · documents and kinds · fields.** None.
- **Retired:** `NON_TEMPLATE_DIRS`; `fileToTemplatePath`, `isInTreePath`, `inTreeDirNames`, `nonTemplateDirs`, `shippedKindDirNames`,
  `nestedKindDirs`, `kindDirOfKey`'s folder half, `splitFrontmatter`, `renderFrontmatter`, the `.msh`/`.md` branches, `walkFiles`'
  `skipViewDirs`; `ResolvedPack.contentRoot`/`srcRoot` (→ `layout` and the directories it names); pack-roots' `nonTemplateDirs`,
  `shippedKindDirs`, `inTreeDirNames`, `shippedDirOf`, `isTemplateRelPath`, `shippedDirNames`; `lint:folders` arm K.
- **Api statics, changed.** `CmsApi.write` gains `kind`, for a new document only (D15); its gate is unchanged.
- **The command layer.** No command is added; the browser's *new document* form and the MCP `write`'s `kind` are D15. `pack`'s existing lines that name a file carry the new path.
- **Names.** `content` · `source` are the game's own tree names already (`CmsLogic.ts:755`, `Workspace.ts:55`); `documents` is the
  collection's. Left as they are, not in the requirements' surface: the CMS backend `document`, the MCP tree `code`. The shell's and
  `git`'s repo paths show `source/` where they showed `src/`: they are file paths, not addresses.

## A shared mechanism changed — its consumers

The mechanism is *file → address*. Every reader, by what replaces its literal. W0 writes the file lists with the greps given.

| group | who | becomes |
|---|---|---|
| A. already through `ModuleApi.packSources()` | `StuffApi.resolveClassFile`, `SourceTreeLogic:282`, `StudioLogic:617`, `LawCatalogue:322`, `TrackedRegistry:261`, `api/tracked.ts:368`, `api/module.ts` | no edit; the directory registered changes |
| B. the installer | `PackLogic` (47 sites), `api/pack.ts` | `PackLayout` |
| C. kernel and backend literals | `CommandLogic:196–238` (offline views) → `PackApi.shippedDocuments`; `DeployNeed.ts:303,309` + its header table; `MasterFollower.ts:363`; `GitLogic.ts:183`; `DiagnosticLogic.ts:93`; `QuantityLogic.ts:38`; `BiomeLogic.ts:822` (a message); `test-bootstrap.ts:258,276` | `PackLayout`'s constants or `isData` |
| C′. cannot import TypeScript | `services/loader/transform.js:48`, `import-rule.js:155,250`; `tools/source-fingerprint:20,23` | the literal stays, and a unit test holds each to `PackTrees` |
| D. the lint family | `scripts/pack-roots.ts` rewritten over `PackLayout`; about 70 `check-*.ts` that join `"content"`/`"src"` themselves (`check-location-classes` 37 sites, `check-mud-imports`, `check-clock-scale`, `check-no-authored-faucet`, `check-turns`, `check-template-census`, `check-row-repeats`, `check-reachability`…); `gen-authorship.ts:126`; `test-near.ts:105`; `law-bindings.ts`; `build-reference.ts` | pack-roots' readers; none keeps a walk of its own (arm L) |
| E. build config | `packages/server/tsconfig.json` include; 51 pack `tsconfig.json`; 2 pack `vitest.config.ts` includes; `typedoc.json`, `rodney/tsconfig.json`, `.gitlab-ci.yml`, `deploy/dev/update.sh` (read each) | the script |
| F. gate list files | 87 lines: `cohesion-baseline.txt` 45, `set-scans-allowlist.txt` 23, `host-branches-baseline.txt` 9, `hook-chains-baseline.txt` 7, `wizard-axis-allowlist.txt` 3 | the script, in the gate commit (gap 6) |
| G. tests (P26) | 129 files with a whole literal (`content/<pack>/(content\|src)/…`); about 110 that build one from pieces (`join(CONTENT, pack, 'content', …)`); 51 pack tests reading `../content/…`; 105 files importing `@saxonberg/content-<pack>/src/…`; 25 `PackLogic.*.test.ts` over `pack-harness.ts` | literals and specifiers by the script from its map; composed ones by hand onto pack-roots lookups (`rowFile(address)`, `documentFile(address)`, added to pack-roots) |
| H. prose | `docs/**`, comments | whole file paths by the script; the conventions in `content-packs.md`, `templates.md`, `command-spec.md`, `document-store.md` and CLAUDE.md are rewritten at `/finalize` |

**Readers that fail silent, and what proves each still reads.**

| reader | how it fails | proof |
|---|---|---|
| `templateRows`, `kindDocumentFiles`, `commandViewFiles` | `content/` still exists, so they read every file and **key it wrong** (`/thing/back-bar`); a prefix-keyed gate then matches nothing and passes | the pack-roots view (every row and document address) dumped before and after, equal |
| a gate's own walk (`try { readdirSync } catch { return }`) | reads nothing, passes | arm L leaves none; the read census |
| `packSources` | skips a pack with no `src/`; `refuseEmpty` fires only at zero | read census; `lint:mixin-names` |
| `gen-authorship` `ROW_FILE` | matches nothing: an empty projection, nobody credited | projection diffed before/after (oracle 6) |
| `test-near` `PACK_SRC_RE` | routes nothing: fewer tests run | its unit test on a real changed path |
| `MasterFollower.scanSources` | pack sources drop out of the import graph: a merge reads **live** that is not | unit test: the scan holds a named pack file; drive 7 |
| `DeployNeed` | new paths fall to restart (closed, but content deploys stop being live) | its table tests, one row per tree |
| `DiagnosticLogic.uncheckable`, `GitLogic` | a pack file reads as outside the sources | unit tests |
| loader regexes | no stamp: every `FromModule` gate denies | loud: the pack suites |

**The read census** (`tools/pack-folders/read-census.cjs`): a preload (`NODE_OPTIONS=--require`, then `syncBuiltinESMExports`) that records
every file under `packages/content` a process reads, written per gate (`npm_lifecycle_event`). Run under `lint:family` before the move and
after; each gate's set, carried through the move map, must be the same set.

## Convergence and divergence

- **C1.** The layout rule exists three times (the installer, pack-roots, each test that joins a path). After: once.
- **C2.** Unifying: every item under *Retired* is deleted in this build. No survivor reads the old layout (P22: no shim; an old tree fails
  by name). The one family left with two heads: the loader's and the fingerprint's literals (group C′), held by tests.
- **C3.** `PackLayout`: "layout" is used for client arrangement (`client-layout`); `Pack` disambiguates. `elsewhere` is new and the owner's.
- **C4.** `PackLayout` beside `DocumentKind.shipped()`: the kind still declares `dir`/`in-tree`/`ext`/`at`, now as facts about a kind's
  **addresses** that runtime readers use (`DocumentKind.ts:264`, `:343`), no longer about folders. Intended; see C5.
- **C5.** Kind declarations are not edited (`ext: msh` stays, though no file has that extension): a declaration is a document, and
  changing one is a reported change. `at: path` files keep their `path:` line beside a position that says the same (38 files).
  The 18 claim-root source registrations stay: removing one could change a module id.
- **C6.** None.

## Plan-level decisions

- **D1 — One rule for every tree: position is address.** `<tree>/<rel><suffix>` → `<root>/<rel>`; `elsewhere/<ground>/<tree>/<rel><suffix>`
  → `/<ground>/<rel>`, where `<ground>` is **one segment** (`elsewhere/stuff/content/idea/species/carp.yaml`, the requirements' own
  example). The row at a ground itself is `content.yaml` beside the tree folder (gap 2). Suffix: `.yaml` under `content/`,
  `.<kind>.yaml` under `documents/`, `.ts` under `source/`. *Why one segment:* the script needs no knowledge of other packs, so a re-run gives
  the same file, and the reader finds the tree folder at a fixed depth (addresses do contain a segment `source`: `/platform/idea/source/…`).
- **D2 — Kind is the last dot-part before `.yaml`**, and it must be a declared kind, `kind`, or the installer's two own words `settings` and `wiki`; anything else
  fails (D14). It is not part of the address. Names with dots are whole: `act.emote.topic.yaml` is the topic `act.emote` (34 such names). Two files that
  come to one address are refused, whatever their kinds. Bootstrap order as today: pass one reads every discoverable pack's `*.kind.yaml` (the kind `kind`
  is in code), pass two the rest.
- **D2b — Nothing else may read a folder name as a kind.** In the installer: `kindDirOfKey` finds a gone file's kind from its record key; it asks the
  stored document's `kind` by path instead. In the running game: `DocumentKind.madeAt` and
  `DocumentKindCatalogue.madeAt` are **deleted** (D14). `DocumentKind.parentOf` (aromas only) keeps its climb to the nearest folder that is an aroma.
  `PackLayout.read` is given
  the declared kinds' names and holds no list of its own.
- **D3 — Per case** (record keys by today's formulas, from kind and address, so none changes):

  | case | new file | address · record key |
  |---|---|---|
  | row | `content/thing/back-bar.yaml` | `<root>/thing/back-bar` · the same |
  | row elsewhere | `elsewhere/stuff/content/idea/species/carp.yaml` | `/stuff/idea/species/carp` |
  | dir kind | `documents/recipes/martini.recipe.yaml` | `<root>/recipes/martini` · `/recipes/martini` |
  | in-tree kind | `documents/cmd/perception/look.command-view.yaml` | `<root>/cmd/perception/look` · the address; the dispatcher's key (`platform/cmd/perception/look.yaml`) is the address, unchanged |
  | kind declaration | `documents/kinds/shell/msh.kind.yaml` | `<root>/kinds/shell/msh`; the kind's name is the stem |
  | named by a field (`at: path`, subject) | at its path: `elsewhere/compact/documents/legislature.body.yaml` | `path:` kept and must agree · `/<dir>/<leaf>` |
  | settings | `documents/settings/body/fire.settings.yaml` (folder free) | its keys · `/settings/fire` |
  | topic | `documents/topics/sense.smell.topic.yaml` | a dir kind |
  | wiki page | `documents/<ns>/<slug>.wiki.yaml` in a pack rooted `/wiki`, else `elsewhere/wiki/documents/<ns>/<slug>.wiki.yaml` | `/wiki/<ns>/<slug>`; exactly two segments |
  | script | `documents/msh/last-call.msh.yaml`, `source: \|` | a dir kind like any other |

  Nothing's address fails to derive from position + root + its own fields.
- **D4 — Wiki and script files.** A wiki page is its front matter's lines **verbatim** as top-level keys, then `body:` as a literal block.
  A script is `source:` as a literal block. Chomping by the text's own ending (`|`, `|-`, `|+`); the script refuses a text a block cannot
  hold (CR, control characters) rather than quoting it. Line numbers: a script's errors already count from `source` (the interpreter is
  handed the string); a YAML error counts from the file. `resolve --export` writes the same shape through `PackLayout.fileOf`. The CMS
  edits pages and documents in the store, never the file.
- **D5 — `elsewhere/`.** All three trees have the shape; `elsewhere/<ground>/source/` is **refused**: no pack has code off its ground, and
  `registerPackSource` gives a root one directory, so a second pack's would take `/stuff` from the first. A file under `elsewhere/` whose
  address is under the pack's own root is refused (it belongs at home), so the folder is exactly what is off-ground. **The count:**
  `scripts/elsewhere-baseline.txt`, one line a pack (`<pack> <n>`, 37 lines, 1,116 in all); a number may fall, a pack not listed has none;
  a pack whose manifest says `testOnly: true` is not read (that is test-fixtures, by its flag and not its name).
  **What goes home now:** everything whose address is under its pack's root — 3,702 rows and 2,780 documents. Of the 1,471 left, 215 lie
  under *another* pack's root (173 wiki pages under wiki-starter's `/wiki`, 32 platform documents under compact-law's `/compact`); moving
  them trades a file between packs (`sourcePack` changes, which is a reported change), so they wait for the reorganization. None of
  the rest has a home that keeps its address.
- **D6 — Collisions.** With D1: **none** (checked case-blind, all 7,953 files). `content.yaml` for 18 rows. No row has a dotted name, so a
  file under `content/` ending `.<kind>.yaml` is refused as a misplaced document.
- **D7 — Stored state when a file moves** (nothing is migrated; P22):

  | stored | holds | on the move |
  |---|---|---|
  | `content`, `documents` rows | path, parsed data, `sourcePack`, `owner` | untouched |
  | `pack_installs.rows` | record key → hash of the parsed body | equal, if parsing is (the oracle) |
  | `pack_installs.codeVersions` | source-relative path → hash of the text | keys equal; values differ only for source files the sweep edits; boot re-records, reloads nothing |
  | wiki pages | body text, compared at install | equal only if the block round-trips byte for byte (the oracle); a miss writes a new revision |
  | settings singleton | values by key | untouched |
  | `failure.file`, diagnostics | a pack-relative file | written fresh |
  | `.generated/authorship.json` + cache | address → shares; cache by blob and path | regenerated at deploy; cold once |
  | `src/schema/law-verification.json` | digests of bindings and their tests | no pack path in it today; `pnpm gen:laws` if `lint:laws` asks after tests are edited |
- **D8 — Authorship keeps today's coverage** (gap 4): `gen-authorship` reads rows and in-tree-kind documents, keyed by
  `PackLayout.read(...).address`. Every move commit carries a `Mechanical:` trailer.
- **D9 — Move first, rewrite second.** Commit 1 is `git mv` only (every file byte-identical). Commit 2 wraps the 217 wiki pages and
  scripts and makes every other text edit. The tree between them does not install; nothing runs it.
- **D10 — The oracle** (`tools/pack-folders/addresses.oracle.test.ts`, run by vitest with `PACK_ADDRESSES_OUT` set, skipped otherwise; no
  world, no database). It runs the real `PackApi.install()` over every shipped pack on `pack-harness`'s in-memory store and writes:
  1. every `content` row: path, class, extends, abstract, hash of data, `sourcePack`;
  2. every `documents` row: kind, path, owner, card keys, hash of data, `sourcePack` (kinds, topics, subjects, reasons, views are these);
  3. each install record: record key → kind label and hash; `codeVersions` keys; requires, boot, maintainers, rung;
  4. the settings singleton; every wiki page (namespace, slug, fields, hash of body, revision count); the quantity tables' hash;
  5. every pack source file's module id (`ModuleApi.moduleIdOfUrl`), each named class's origin pack, the registered pack mixins,
     `PackApi.bootManifest()`, the offline command-view keys;
  6. (beside it) `pnpm gen:authorship`'s `rows`, and pack-roots' `templateRows` / `shippedDocuments` / `commandViews` keys.

  **Before** = old code on the old tree (W0, in this worktree). **After**, two runs of the new code on the new tree: *(a)* into an empty
  store — every list equal to before; *(b)* **on top of before's store** — every pack's result has nothing inserted, updated, deleted,
  archived, in conflict or reapplied, no page gains a revision, and the store is unchanged but for `appliedAt` and the `codeVersions`
  of the files commit 2 edited. (b) is drive step 2 in five minutes.
- **D11 — Refusals** are thrown by `PackLayout.read` and by the installer's read, surface as `PackStepError('read', …, file)`, and fail that
  pack as every read failure does. `lint:pack-layout` raises the same at build time.
- **D12 — Rerunning.** `tools/pack-folders/move.py` (after `tools/pack-move.py`) never guesses a layout from the working tree: it is told
  which paths are old. `--from-tree <rev>` maps every pack file of an old-layout commit; `--added <a>..<b>` maps the files a range added.
  For each old path: there → move it (and wrap); already at the new path → nothing; both → stop and say. Then the text edits from the map,
  each skipped when its text is gone. `--plan` writes the map and changes nothing; `--dangling` lists what still names an old path.
  *On a later master:* merge it (git carries master's edits across the pure renames; a wrapped file master edited is a conflict: take
  master's, re-run), `move.py --added <old master>..origin/master`, then the oracle with **before** taken in a throwaway detached worktree
  at the new master with the oracle file copied in. *On a branch that was open:* it merges master, then `--added <its base>..HEAD`.
  **Deleted** — the folder and the oracle — at the first `/finalize` after the three waiting builds have carried over; an issue holds it.
- **D13 — `root:` is written** into the two manifests that leave it to default (`base-library`, `species`) and becomes required.

- **D14 — ⛔ Nothing guesses (owner, 2026-12-31: *"no guessing, you need to fail when people dont do things right"*).** Every place below picks something for
  the author or carries on without a word today. Each fails by name instead. Our own content passes all of them (checked 2026-12-31).

  | where | today | becomes |
  |---|---|---|
  | the editor and the MCP `write`, a new document (`CmsLogic:1141`) | its kind is guessed from the folder, and a folder nobody knows makes it a **script** | the caller names the kind (D15). None, or one a person may not make: refused, nothing saved. Naming another kind for a document that exists is refused |
  | the editor's *new text* (`cmsSlice.cmsNewText`) | quietly makes a `texts/` folder and puts the text in it | gone: the one *new document* form (D15), and the folder is the one the author chose |
  | the installer, a file's kind | its folder's name | the name's ending, or the pack stops |
  | a name with no ending, or one no pack declares | — | the pack stops, naming the file |
  | a file the installer has no reader for (`.md`, `.txt`, `.yml` in a tree) | skipped in silence | the pack stops, naming it |
  | a row whose `data:` is not a mapping (`PackLogic.readContent`) | the data is dropped and the row installs empty | the pack stops |
  | a setting with no `value:` | installs as an empty string | the pack stops |
  | a folder or source file that cannot be read (`walkFiles`, `registerPackMixins`) | read as empty | the error is thrown |
  | a record key no kind claims (`strategyForKey`) | treated as a row | throws |
  | a manifest with no `root:` | a default | the pack stops (D13) |

  Each gets a unit test that makes the mistake and reads the refusal.

- **D15 — The editor edits the body; the interface holds the record.** `CmsApi.write` takes `kind` for a document that does not exist yet, checked against the kinds a person
  may make (`shipped … authored`, and `msh`). Body shapes stay as they are (a script is its source; any other kind its data). The browser: one *new document* form, with
  the folder, the name and a kind picker, whose button works only when all three are filled; the open document shows its kind and owner beside the body, read-only.
  The MCP `write` takes `kind`, required for a new document. The list the picker shows comes from the kind declarations, over the CMS's own route. **Today that is two kinds, a script and a
  text** (`text` is the one declaration that says `authored`); opening another kind is a line in its declaration and the owner's decision, not this build's.

## Lines for the owner to read

Proposed, not decided (gap 5). Each is prefixed `PackApi: pack '<id>': ` as today's are.

- `'src/' is not one of content/, documents/, source/ or elsewhere/.`
- `documents/recipes/martini.yaml does not say its kind. Name it martini.<kind>.yaml.`
- `documents/thing/back-bar.widget.yaml says it is a 'widget', and no pack declares that kind.`
- `content/recipes/martini.recipe.yaml is a recipe document. Documents go in documents/.`
- `documents/recipes/martini.recipe.yaml and documents/recipes/martini.reason.yaml are both /trade/hospitality/recipes/martini.`
- `content/notes.md is not a row. Only .yaml files go in content/.`
- `source/thing/back-bar.yaml is not code. Rows go in content/.`
- `elsewhere/trade/content/hospitality/thing/x.yaml is on this pack's own ground. It goes in content/thing/x.yaml.`
- `elsewhere/stuff/source/ — a pack's code is on its own ground.`
- `elsewhere/stuff/idea/carp.yaml is in no tree. Under elsewhere/<ground>/ comes content/ or documents/.`
- `documents/bodies/legislature.body.yaml says path /compact/legislature and is filed at /platform/bodies/legislature.`
- `content/thing/back-bar.yaml: data is not a list of fields.` · `documents/settings/fire.settings.yaml: fire.burn has no value.`
- In the editor: *New document* · *Folder* · *Name* · *Kind*. From the MCP tool: `Nothing was saved: say what kind of document it is. You can make: msh, text, ….` · `Nothing was saved: this is a recipe, and the write says reason.`
- `pack.yaml does not say its root.`
- `lint:pack-layout`: `<pack> has <n> files in elsewhere/, and its line says <m>. The count may only fall.` ·
  `<pack> has an elsewhere/ folder and no line. A new pack may not have one.`

## Host placement

Nothing is placed on a host: no field, no mixin, no class on a branch. `PackLayout` is built once a pack by whoever resolves the pack.

## Convention conformance

American English. `lib/pack/PackLayout.ts` is a named value object (gap 7); it imports no `fs` (`lint:imports`). No free helper: pack-roots
is a script module, where exported functions are the norm. Module scope declares only. Privacy: TypeScript modifiers.
Gates this build must pass: the whole family; in particular `lint:imports`, `lint:module-scope`, `lint:lib-statics` (instance methods, so
no rise), `lint:folders`, `lint:template-scans`, `lint:instanceable`, `lint:mixin-names`, `lint:command-views`, `lint:test-bootstrap`,
`lint:ceiling-rises`, `lint:laws`, the new `lint:pack-layout`.

**The P questions.** P1 § New substrate. P2 none placed. P3 every refusal throws and is named; nothing is skipped. P4 none. P5 no
controller changes. P6 none. P7 nothing new loads at boot; the kind pass is today's. P10–P13 per item, above. P16 § For the owner.
P17 no event. P18 the script deletes no value. P19 `PackLayout` copies no precedent; `move.py` copies `pack-move.py`'s dry run, map and
`--dangling`, whose reasons hold. P20 no value moves off a row. P21 no. P22 no shim, no migration, no reset: D7. P23 the testOnly
exemption is the pack's own flag; whoever can edit a manifest can set it, as today. P24 the one write (`--export`) writes the one file.
P25 no code table of world things. P26 group G. P27 none. P28 none. P29 none. P30–P33 none. P34–P36 on the one static. P37–P39 none.

## Waves

The tree does not install between W1's first commit and W2's last; those commits are titled `wip(pack-folders)`. **W1+W2 land together or
not at all.** Push after every commit.

**W0 — before** *(old layout; green; about 1.5 h)*. Write `addresses.oracle.test.ts`, `read-census.cjs`, the pack-roots view dump. Run
the oracle (before), `gen:authorship`, the view dump; start `lint:family` under the read census in the background (25 min) — W1 begins
with new files only while it runs. Write the census lists of group D and G with these greps:
`git grep -lE "content/[a-z0-9-]+/(content|src)/"` · `git grep -lE "[\"'](content|src)[\"']"` · `git grep -lE "\.\./(\.\./)*content/" -- 'packages/content/*/src'` ·
`git grep -lE "@saxonberg/content-[a-z-]+/(content|src)/"`. Artifacts go in `tools/pack-folders/before/`. *Accept:* the oracle runs
the whole set and writes 4,907 rows and 3,046 documents; the family is green. Commit `build(pack-folders): the list of every address, before`.

✅ **W0 done (2026-12-31).** The whole-set install runs to the end in the harness in **40 s**, not 10 min, so the one unproven assumption holds and the oracle is cheap
enough to run after every change. 4,907 rows, 2,736 documents, 214 wiki pages, 73 records; two runs are equal and an install on top of the first reports nothing. The
oracle sits beside its harness (`idea/api/__tests__/pack-addresses.oracle.test.ts`, skipped without its variable) and goes with `tools/pack-folders/`. *Decided:*
the "before" half of the read census runs at W3, in a worktree at this commit, beside the "after" half: `lint:family` is refused in this phase, and nothing is lost by
taking both together. One conflict predates the build (`expression`, `/compact/committees/soul`), and the comparison holds it to staying the same one.

✅ **W1 and W2 done (2026-12-31), the move first.** The tree moved as soon as `PackLayout` stood, so the reader, the gates and the tests were rewritten against the real
new layout and not fixtures. 8,964 files renamed (one has `Ω` in its name, which git quotes: the first pass missed it), 217 texts wrapped. *What the lists say:* every row
(4,907), wiki page (214), module (1,009) and document is the same but **two laws** (`constabulary-charter`, `moderators-guild-charter`), whose `deliberation:` cites files that
moved; they are a reported update on an installed world. *Decided:*
- **A document at the ground itself is `documents.<kind>.yaml`** beside its tree, as a row there is `content.yaml` (`/compact`, `/forum`).
- **Data a class reads beside itself** (`source/…/dorm-themes.yaml`) has no address and is allowed in `source/`; a row there is refused.
- **A record key's kind** is its file's, else what the install record says it was. Nothing reads a folder for it.
- **A kind packs do not ship** (`map`) is refused in its own words: *says it is a 'map', and packs do not ship that kind.*
- **Owner** is shown beside Kind in the editor; `stat` and `read` carry it from `AccessApi.readersOf`.
- **The read census ran gate by gate** (each gate against itself in a worktree at the old commit: what it counts and which files it opens), not as two runs of the family.
- `tools/pack-move.py` takes a list of moves by address, for the reorganization.

*Found:* `embodied-tagging.test.ts` had read nothing since the verbs' views moved (#479, sixteen views named exactly); `Thermal.cold.gym` is red at the same number before the move;
`DormThemes` read a broken file as no themes (fixed).

**W1 — the reader and the script** *(about 4 h; three hands in parallel after `PackLayout` lands)*.
1. `PackLayout` + its unit tests (every row of D3, every refusal, `fileOf(read(x)) == x`).
2. In parallel: **(a)** `PackLogic` over it — `resolvePack`, `declaredKinds`, `readContent`, `readDocumentKind`, the wiki and settings
   reads, `--export`, `PackApi.shippedDocuments`, `CommandLogic`; `pack-harness.ts` and the 25 `PackLogic.*.test.ts` on the new layout.
   **(b)** `pack-roots.ts` over it, the lookups for tests, then group D's scripts onto its readers; `lint:pack-layout` (arms: reads ·
   the count · L, the folder names appear as path pieces in no script, tool or kernel file but `PackLayout`, pack-roots and group C′;
   tests are counted and ratcheted). **(c)** group C and C′, `gen-authorship`, `test-near`, `source-fingerprint`, `DeployNeed` and its
   table, `MasterFollower`, each with the unit test the silent-reader table names; D15 (`CmsApi`/`CmsLogic`, its routes, `cmsSlice` and the form, the MCP tool).
3. `move.py --plan`: the map is one-to-one, no collision, every old file mapped, D5's numbers come out.
*Accept:* `PackLayout` and `PackLogic` tests green on fixtures; `--plan` clean.

**W2 — the move** *(about 2.5 h)*. `move.py --from-tree HEAD --apply` in three commits: **1** `git mv` only · **2** the wraps, the two
`root:` lines, tsconfigs, whole-path literals and import specifiers everywhere but gate files (both `Mechanical:`) · then the oracle
(a) and (b) until equal (about 10 min a run). **3** by hand, three hands by area (server tests · pack tests · wire, e2e, scripts): the
composed paths of group G onto pack-roots lookups, each hand running only the files it touched.
*Accept:* oracle (a) and (b) equal; `tsc` clean; `--dangling` empty.

✅ **W3 (2026-12-31).** `lint:family` 158 of 161 on its one run; `silent-catch` fell (950 → 946) and five tests named places, both fixed and green since; `soak-drives` is red on
master (two agreed requirements whose soak files are not written). ⚠ Four gates and the `elsewhere/` list wait for the owner's words (`ceiling-rises`).

**W3 — the gates** *(about 1.5 h)*. Commit the five list files alone with the owner's words (gap 6). `lint:family` under the read
census: green, each gate's read set equal through the map, the pack-roots view equal. *Accept:* that.

**W4 — once** *(about 1.5 h)*. In this order, each once: the 50 packs' suites (15 min) beside the lint run of W3 if the box allows; the
drive; the MR, ready. ⭐ **The full suite runs once, at `/finalize`** (owner, 2026-12-06 and again 2026-12-31): W2's hands have already run
every test file they touched. A red is fixed against `test:near`, the touched pack's suite and the single gate.

**Time.** To the open MR: about 6 hours, 5 to 8. Machine time that cannot shrink is about 2 h 15 (oracle 3 × 10 min, family 2 × 25, types
3 × 5, pack suites 15, drive about 45, some of it side by side); the rest is the reader, about 70 scripts and 290 test files in parallel hands, and the repair loop. The
spread is group G: row-folders (!802) broke about 60 such tests a wave. Then `/finalize`: the audit and the one suite (58 min), about 2 h.
The per-wave times above are the planner's and add up to more; this line is the one to quote.

## Reachability wiring

No capability is added. The five links, for the one path that matters: **verb** `pack sync` · `pack resolve --export` unchanged ·
**affordance** unchanged · **data** every file at its new place (the oracle) · **load** kinds before names (D2) · **arg gate** none.

## Acceptance-criteria coverage

| requirement | wave |
|---|---|
| 1 three folders · 3 paths from the pack's ground, said once | W1 `PackLayout`, W2, D13 |
| 2 the folder is the address, the name says the kind | W1–W2; D2, D2b |
| 6 the editor's form; an agent names the kind | W1 (c); D15 |
| 7 nothing guesses | W1; D14 |
| 4 `elsewhere/`, the count, test-fixtures | D5, `lint:pack-layout` |
| 5 a wrong folder stops the install, named | D11; lines above |
| not one path · no content but a script's · no pack trades | D10 (a), (b); D5 |
| `pack` and the editor show the three folders | file mentions in `pack`'s lines; the editor's trees are named so already |
| a script that can be run again; one merge; stays, then goes | D12; W1+W2 |
| drive 1–7 and 6b | below |

## Test & gate strategy

Unit: `PackLayout`; the installer on fixtures; one test per silent reader. The oracle proves the addresses; only the drive proves a
running world. **Drive paces** — all blocking, none span, no soak drive:

| # | pace | how |
|---|---|---|
| 1 | short | oracle (a), recorded from W2 |
| 2 | staged | `reset:db` and boot the W0 commit (the old world), stop, boot HEAD on that database: every pack's install line reads 0 inserted, 0 updated, 0 deleted, 0 conflicts; oracle (b) is its twin |
| 3 | short | `reset:db`, boot HEAD; the database's `content` and `documents` equal step 2's |
| 4 | short | the walk, in a browser: lounge, bar, Market Street; order; a wiki page; `help` a verb; `do` a script; an emote |
| 5 | short | edit a row and a document in the editor; edit a file under `content/` and one under `documents/`, `pack sync` |
| 6 | instant | a `documents/x.yaml` and a row in `documents/` in a fixture pack: each fails its pack by name (can fail: remove the check and it installs) |
| 6b | short | a recipe at `documents/desserts/tart.recipe.yaml` in a fixture pack; in the editor, the form will not make a document with no kind picked, then makes a text in a folder of no kind's name; an MCP `write` of a new document with no kind is refused and nothing is kept |
| 7 | staged | the follow drive in the testharness: a world started at the W0 commit follows this branch — the old code reads the merge (51 `tsconfig.json`, unknown paths) as **restart**; it comes back on the new code and reads as step 2. Run last: a follow drive detaches the tree |

`pnpm test` runs once, at `/finalize`; before that `test:near`, the touched packs' suites and the gates.

## Risks & opens

1. **Tests that build a path from pieces** (P26). The largest unknown in time; a test that guards a read with `existsSync` skips in
   silence — W2's hands grep their area for `existsSync(` beside a pack path and read each.
2. **A reader that still reads, and keys wrong.** `content/` survives with a new meaning, so nothing errors. Arm L and the view dump
   are the whole defense; do not relax either to get green.
3. **The block scalar round trip** for 217 texts. Byte equality is checked by the oracle, never assumed; a miss is a new wiki revision
   on every installed world.
4. The whole-set install on the harness has not been run to the end here (it timed out a 120 s test once). If it cannot finish, stop and
   say so: the fallback is the same dump from a booted test world, at 5 min a boot.
5. Master moving under the branch: D12. The build runs alone for that reason.
6. Stop and ask: any oracle difference that is not a mistake of the script; any kind whose address will not derive (D3 found none).

## Deferred seams

- Emptying `elsewhere/`; the 215 files that are under another pack's root → pack-reorg-slate.
- `shipped: { dir | in-tree | ext }` on kind declarations and the redundant `path:` lines; the 18 claim-root source registrations; names
  beginning `./` → packs-and-homes.
- Crediting every document from git (gap 4) → standing; a line in publication-slate.
- Tests still naming a folder (arm L's ratchet) → falls as tests take the lookups.

## Critical files

`packages/server/src/mud/platform/idea/api/PackLogic.ts` (:100–420, :808–840, :1085–1445, :1975–2050, :4556–4572) ·
`packages/server/scripts/pack-roots.ts` · `packages/server/src/mud/platform/idea/api/__tests__/pack-harness.ts` ·
`packages/server/src/mud/lib/document/DocumentKind.ts` · `packages/server/src/mud/lib/update/DeployNeed.ts` ·
`packages/server/src/backend/MasterFollower.ts` · `packages/server/src/services/loader/transform.js`, `import-rule.js` ·
`packages/server/scripts/gen-authorship.ts`, `ceiling-rises.mjs`, `check-folders.ts` · `tools/pack-move.py` ·
`tools/source-fingerprint` · `docs/subsystems/content-packs.md`, `document-store.md`, `live-ops.md` · `docs/lint-family.md`.

## Drive record

| # | result |
|---|---|
| 1 | ✅ the lists before and after: equal but the two laws |
| 2 | ✅ a world of the old layout booted on an empty database, then the new code on that database: 73 packs, 0 inserted, 0 deleted, 2 updated (the laws), no conflict, no failure; 15,667 stored lines, 4 differ |
| 3 | ✅ the new code on an empty database: the same 15,667 lines |
| 4, 5, 6, 6b | ✅ `packages/wire/tests/pack-folders.dirty.wire.test.ts`, 8 of 8 on a live world: places, help, a wiki page, an emote and a script by address; a row and a document edited on disk and live after `pack sync`; a nameless document and a row in `documents/` each stop the pack by name; a recipe in `desserts/summer/`; the editor refuses a document with no kind and makes one in the folder asked |
| 4, 5 in a browser | ✅ `e2e/tests/pack-folders-walk.spec.ts`, 2 of 2. Found: Owner was blank where no readers were set, and the form opened below the fold (both fixed) |
| 7 | ✅ a running world of the old layout reads the merge as **restart** (`table:manifest`), holds it as waiting, and plays on; coming back on the new code is step 2 |

