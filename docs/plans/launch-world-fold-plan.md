# Launch-world fold — implementation plan

Folds the ten placeholder packs (terminus, eternal-university, hearthworks, hearts-delight, hinkley-hills, hollow-mere,
waponi-woo, rejection, newbie-wilds, world-seed) into the one test-only pack `test-fixtures`, so a live world boots
with the lounge, the bar and the live packs only. Executes
[launch-world-fold-requirements](../requirements/launch-world-fold-requirements.md). **Kind:** refactor/sweep.
**Lead end:** content. No new substrate; one kernel class (Gus) leaves the kernel.

## Owner rulings before `/build` (2026-12-11)

1. **The lounge's Locality row stays live.** `world-seed/content/stuff/idea/Locality/the-lounge.yaml` moves by
   `git mv` into `saxonberg-lounge` at the same path in W1 (platform's `/stuff` claim covers it). It is not on the
   break list.
2. **The eight document paths change** (D2, accepted): the testbed's four ads and three apps and Hearts Delight's one
   form re-path under `/world/terminus/…`.

## Grounding

Verified by opening the files, 2026-12-11, branch `build/launch-world-fold` at `1d2043ebbe`.

**The pack loader** (`packages/server/src/mud/platform/idea/api/PackLogic.ts`)

- A manifest has **one** `root` (`MANIFEST_KEYS`, :408; `readManifest`, :631). Nothing reads a list.
- **Domain rows are placed by their file, not by the root**: `content/world/terminus/x.yaml` is `/world/terminus/x`
  whichever pack ships it (`readContent`, :1102). Folding the `content/` trees together keeps every template path.
- **Dir-shipped documents are placed by the root**: `content/<dir>/<relKey>.yaml` lands at `root + /<dir>/<relKey>`,
  owned by `root` (`readDocumentKind`, :1021-1052; `documentStrategy`, :1881). Nested keys are legal. In-tree kinds
  (command views under any `cmd/`) keep their content-relative path.
- **Class namespaces** are the manifest root plus every `requires.title` extent, minus any nested under another
  (`namespaceRootsOf`, :698); each is registered against the pack's one `src/` (`registerSources`, :712).
  `StuffApi.resolveClassFile` picks the longest matching pack root **before** the kernel tree
  (`packages/server/src/mud/api/stuff.ts:381-402`). The reverse direction, file to module-id
  (`ModuleApi.#normaliseUrl`, `api/module.ts`), returns the **first** table entry whose dir matches; entries for one
  dir keep insertion order, and the manifest root is inserted first. The lint twin is
  `packages/server/scripts/pack-roots.ts` (`packSources`, `classFileOf`), same rules.
- **The kernel holds classes under `/world/`**: `/world/lounge/idea/LoungeWarren`, `/world/lounge/place/Bar`,
  `/world/lounge/place/Lounge`, `/world/substation/FloodedCell` (`packages/server/src/mud/world/…`). A pack that
  registered `/world` as a namespace root would capture them.
- `dependsOn` is derived from `package.json` `dependencies` only (`dependsOnOf`, :400). `testOnlyRefusals` (:869)
  throws in every world if a non-test pack depends on a test-only one, and drops test-only packs outside a test
  environment. `SAXONBERG_PACKS` filters with **no dependency closure** (:849; unknown deps ignored at :833).
- `bootManifestImpl` (:4050): an unfiltered boot **carries forward the boot entries of packs that are recorded but no
  longer shipped**, and a template listed by two packs throws. A renamed pack cannot take rows the old id owns
  (`packages/server/scripts/reset-db.ts` header). `content` is `reset: keep`
  (`packages/server/src/schema/content.yaml:49`).
- Coverage (`gateRequires`, :3532): every shipped path must lie under a claim of the pack or a pack it depends on.
  Platform claims `/world`, `/stuff` and `/platform` (`packages/content/platform/pack.yaml:32-41`), which is how
  world-seed's untitled `/world/north` rows pass today and will pass after the fold.

**The eleven packs** (`packages/content/<id>/`)

| pack | root | rows | `src/` (classes / tests) | dir-shipped documents | boot | pack deps on folded |
|---|---|---|---|---|---|---|
| test-fixtures | `/world/testbed` | 127 | none | ads 4, apps 3 | 0 | — |
| terminus | `/world/terminus` | 506 | 18 / 35 | ads 1, apps 1, editions 1, recipes 1 | 33 | — |
| eternal-university | `/world/terminus/eternal` | 50 | 11 / 9 | — | 0 | terminus |
| hearthworks | `/world/terminus/city/hearthworks` | 16 | 1 / 2 | — | 2 | terminus |
| hearts-delight | `/world/terminus/country/hearts-delight` | 147 | none | forms 1 | 0 | terminus, world-seed |
| hinkley-hills | `/world/terminus/hills/hinkley-hills` | 22 | 0 / 2 | — | 0 | terminus |
| hollow-mere | `/world/terminus/hills/hollow-mere` | 28 | 0 / 2 | — | 2 | terminus |
| waponi-woo | `/world/terminus/country/waponi-woo` | 39 | 0 / 1 | — | 0 | terminus |
| rejection | `/world/terminus/hills/rejection` | 133 | none | — | 0 | — |
| newbie-wilds | none (`/newbie-wilds`) | 36 | none | — | 0 | — |
| world-seed | `/world` | 118 | none | settings 1 | 0 | — |

- 1,222 content files in all. **One file collision**: `content/ads/moderators-guild.yaml` (test-fixtures and
  terminus). No merged folder exceeds 25 files (`lint:folders`).
- Terminus also ships rows outside `/world`: `/platform/idea/{Locality,Government}/terminus*` (4), and
  `/stuff/idea/{Business,Organization,Locality,Ship,ShipWarren,corpo}`, `/stuff/place/ship`, `/stuff/thing/*`.
  World-seed ships `/stuff/idea/{Locality (20),Watercourse,WaterExpanse,Lane,Government,ServiceRoute,Aquifer}`.
- **No pack outside the eleven depends on any of them** (every `package.json` checked). Terminus depends on
  `saxonberg-lounge` and about fifty trade packs, so the folded pack will too; that direction is allowed.
- No non-folded pack imports a folded pack's code. Folded `src/` imports other packs only by package specifier
  (water, residence, energy, tpa, trade-shopkeeping, trade-smithing). No `FromModule`/`FromTemplate` gate in the
  folded `src/` or the kernel names a `/world/terminus` path.
- All eleven are in the root `package.json`, which is the deployment manifest (`deploymentRootDir`, :362);
  `deploy/prod` and `deploy/dev` set no `SAXONBERG_PACKS`.

**Tests that name these packs**

- Wire: 193 `declareFile({ packs })` blocks (`packages/wire/src/harness/world.ts:104-121` checks them against the
  boot log); 133 files in `packages/wire/tests` name a folded id. `tools/wire-indifference:152-163` names `terminus`.
- Unit tests read the packs' rows **from disk, by directory**, never by pack id at runtime: for example
  `join(CONTENT, 'rejection')` (`trade-mining/src/__tests__/exemplar.test.ts:33`),
  `new URL('../../../world-seed/content/…', import.meta.url)` (`water/src/__tests__/FisheryRegistry.test.ts:51`),
  `row('@saxonberg/content-newbie-wilds', …)` (`server/src/mud/world/newbie-wilds/__tests__/steading-paddock-gate.test.ts:42`).
  Census in § Test & gate strategy (P26).
- A wire world is always a test environment (`packages/wire/src/runner/boot.ts:173` sets `SAXONBERG_TEST_WORLD=1`,
  and it inherits `NODE_ENV=test`). A narrowed world is booted by hand with `SAXONBERG_PACKS`, precedent
  `packages/wire/tests/tropes-no-roster.dirty.wire.test.ts:1-15`. `restartWorld()` is the one restart path
  (`harness/world.ts:828`).
- `lint:wire-content` (`packages/server/scripts/check-wire-content.ts`) counts wire files whose code names
  `/world/<x>` other than `testbed`. Paths do not change, so the count does not move for existing files.

**Gus** (`packages/server/src/mud/platform/agent/Gus.ts:59`) is a kernel class whose only row is
`terminus/content/world/terminus/city/university-avenue/agent/gus.yaml` and whose six gear paths are hard-coded under
`/world/terminus/city/university-avenue/thing`.

## ⭐⭐ New substrate

**None.** No new mixin, Api, class, hook, registry, document kind, manifest key, lint or module category. Searched:
the manifest key set, `namespaceRootsOf`, `readDocumentKind`, the wire harness, the lint roster. Everything the fold
needs exists; the one thing that does not (a second document root) is declined (D2).

Moved, not new: `Gus` (kernel → the pack's `src/`, D5). Per-item P10–P13: not applicable, there are no items.

## ⭐⭐⭐ The surface, by kind

- **Api statics, mixin methods, protocols, value classes, documents/kinds/catalogues:** none added, none changed.
- **Fields:** none.
- **Retired:** the ten pack ids and their `package.json`/`pack.yaml`/`tsconfig.json`/`vitest.config.ts`; the kernel
  class `/platform/agent/Gus`; the test `platform/__tests__/platform-ships-no-terminus.test.ts` is rewritten, not
  retired (it now names `test-fixtures`).
- **The command layer:** the requirements' sheet is empty; nothing is added. The 21 domain-local views (terminus 15,
  eternal-university 6) and their controllers keep their paths.
- **Names:** no new name. The pack id `test-fixtures` and the root `/world/testbed` extent are unchanged.
- **P16 diff against the requirements' surface:** the only perceivable changes are the ones the requirements list
  (the default boot, the breaks). Two things outside it are at the top of this doc.

## ⭐⭐ A shared mechanism changed — census its consumers

No mechanism changes. Two shared *inputs* change, and their readers are:

| input | readers | covered by |
|---|---|---|
| the deployment's pack list (root `package.json`) | `PackLogic.discover`; the wire harness tier 3 (`world.ts` workspace roster); `tools/suite`; `tools/wire-indifference`; the two `*-no-roster` drives' boot recipe | W1/W2 unit runs; drive steps 1, 3, 4 |
| `test-fixtures` gains a `src/` (it becomes a capability pack) | `pack-roots.ts` and every gate that walks `packSources()` (about 55 scripts); `registerPackMixins`; `reportUnreferencedClasses` | `lint:family` at W2 |

A host does not gain a mixin and no value moves off a row, so the walk census and P20 do not apply.

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this?** The test-only gate, title claims as namespace roots, file-mirrored row paths and
  `reset:db`. The fold uses all four as they are.
- **C2 — unifying or adding a head?** Unifying: eleven packs become one and the ten are deleted in W1–W2. No survivor.
- **C3 — generic names:** none introduced.
- **C4 — look-alikes:** `test-fixtures` now holds two things, the testbed (where a drive stands) and the reference
  world (what `lint:wire-content` counts drives for naming). Intended: the gate's regex already tells them apart by
  path, and `docs/testing.md` says so after W4.
- **C5 — deliberate divergence:** `/world/substation/FloodedCell` stays a kernel class though only a folded row names
  it. It hard-codes no content path, and moving it is not this build's question.
- **C6 — fault lines:** a manifest has one document root, so a pack that spans localities cannot keep per-locality
  document paths. Logged in § Deferred seams, not in the Api slate (it is the installer's, not an Api's).

## Plan-level decisions

- **D1 — the folded pack's manifest root is `/world/terminus`.** Three candidates. `/world` is out: it would become
  a class namespace root and capture the kernel's `/world/lounge/*` and `/world/substation/FloodedCell` classes in
  every test world. `/world/testbed` (today's) is out: the module-id of every file in the one `src/` normalises under
  the manifest root, so Terminus's classes would stamp as `/world/testbed/city/…` and stop matching their class
  paths. `/world/terminus` keeps every class path, module-id and `src/`-relative file of the terminus pack as it is,
  and the five nested packs' `src/` drop in at the subpath their old root names.
- **D2 — eight documents re-path; no installer change.** Follows from D1 and the one-root manifest.

  | file today | path today | file after | path after |
  |---|---|---|---|
  | test-fixtures `content/ads/{lamplighters-guild,market-street-hands,moderators-guild,shop-hands}.yaml` | `/world/testbed/ads/<n>` | `content/ads/testbed/<n>.yaml` | `/world/terminus/ads/testbed/<n>` |
  | test-fixtures `content/apps/testbed-{notes,plus,teller}.yaml` | `/world/testbed/apps/<n>` | unchanged file | `/world/terminus/apps/<n>` |
  | hearts-delight `content/forms/old-brick.yaml` | `/world/terminus/country/hearts-delight/forms/old-brick` | `content/forms/hearts-delight/old-brick.yaml` | `/world/terminus/forms/hearts-delight/old-brick` |

  Referrers to fix in the same commit: `test-fixtures/content/world/testbed/idea/{lamplighters-guild,tannery,chandlery}.yaml`,
  `packages/wire/tests/hiring.dirty.wire.test.ts:901-940`,
  `hearts-delight/…/brickfield/thing/old-table.yaml:19`, `docs/subsystems/ceramics.md`. Apps are installed by key
  (`apps install testbed-plus`), not path; verify the key is unchanged. If a kind rejects a nested key, prefix the
  leaf instead (`ads/testbed-<n>`) and say so in the commit. If the hiring drive needs testbed standing over its ads
  (they were under the `testbed` group's extent, and are now under `terminus`'s), add a title claim
  `{ extent: /world/terminus/ads/testbed, parentParcel: /world/terminus, holder: { group: testbed } }`.
- **D3 — `src/` layout mirrors `/world/terminus`.** Terminus's `src/**` does not move relative to `src/`.
  `eternal-university/src/**` → `src/eternal/**`; `hearthworks/src/**` → `src/city/hearthworks/**`;
  `hinkley-hills/src/**` → `src/hills/hinkley-hills/**`; `hollow-mere/src/**` → `src/hills/hollow-mere/**`;
  `waponi-woo/src/**` → `src/country/waponi-woo/**`. Imports between these files are relative within one old pack
  and move together; every cross-pack import is already a package specifier.
- **D4 — `/world/testbed` and `/world/newbie-wilds` alias the same `src/`.** They are title extents outside the root,
  so they register as namespace roots over the one `src/`. No row under either names a class there today (testbed is
  kernel and shopkeeping classes only; newbie-wilds had no `src/`). Held by a test (W2), not by a guard in code: a
  class for either would need its own pack.
- **D5 — Gus moves into the pack.** `packages/server/src/mud/platform/agent/Gus.ts` →
  `src/city/university-avenue/agent/Gus.ts`, class path `/world/terminus/city/university-avenue/agent/Gus`, kernel
  imports by package specifier; `gus.yaml` names the new class. This is the requirements' *"working only in a test
  world"* limb. The other limb (gear named on his row) needs a loadout field and an applier on a kernel class, which
  is new substrate for one NPC. The template path of the row does not change.
- **D6 — the manifest is a union.** `pack.yaml`: `id: test-fixtures`, `root: /world/terminus`, `testOnly: true`,
  `maintainers: testbed`; `requires.groups` and `requires.title` concatenated from all eleven (group names are already
  distinct; keep each `owner: { office: prime-minister }`); `boot:` concatenated (37 entries, no template listed
  twice). The old packs' default `<id>-maintainers` groups disappear with them; nothing live names one.
- **D7 — `package.json` is a union.** `dependencies` = the union of the eleven, minus the eleven ids, plus
  `@saxonberg/server` and `@saxonberg/types`; `scripts`, `devDependencies`, `tsconfig.json` and `vitest.config.ts`
  taken from terminus; `@saxonberg/wire` stays a devDependency. Root `package.json` drops the ten lines. Then
  `pnpm install`.
- **D8 — sorting the live references: nothing moves out of a live pack; everything is listed.** The requirements
  allow a move *"when only test content uses it"*. Each candidate either cannot move without changing a path (the
  four ship documents and their register are rooted at `/platform`), is a trade pack's own venue row (a stated
  non-goal), is a generic kind other authors may use (`spike-pit`), or is help text. Gus is the one exception (D5).
  The list is § The break list.
- **D9 — tests follow by directory.** Every on-disk reference to a folded pack directory or package name becomes
  `test-fixtures`; the path below `content/` is unchanged. Tests that assert a folded pack has no `src/`
  (`trade-mining/…/exemplar.test.ts:61`, `trade-dairying/…/venues.test.ts:65`) assert instead that
  `test-fixtures/src/hills/rejection` does not exist. Synthetic fixture ids written to a tmp dir
  (`writePack('world-seed', …)` in `PackLogic.boot.test.ts`, `pack.test.ts`) are not references and stay.
- **D10 — wire and e2e name one pack.** In every `declareFile({ packs })`, each folded id becomes `test-fixtures`,
  de-duplicated. `tools/wire-indifference` drops its terminus-dependents walk (there are none left) and reads
  `testOnly` instead.
- **D11 — a live world, for the drive, is a narrowed test world.** The harness cannot boot a non-test world. Steps
  4–7 run in a world booted with `SAXONBERG_PACKS` = every `@saxonberg/content-*` dependency of the root
  `package.json` **minus the packs whose manifest says `testOnly`**, on a database dropped first (`reset:db`), the
  `tropes-no-roster` recipe. That is the deploy's pack set exactly. The true non-test path (the refusal line) is
  already covered by `PackLogic.test-only.test.ts`.
- **D12 — drive step 1 runs in the default test world.** *"Naming only `test-fixtures`"* is the file's
  `declareFile({ packs: ['platform', 'test-fixtures'] })`. `SAXONBERG_PACKS=platform,test-fixtures` cannot boot: the
  filter has no dependency closure and the folded pack needs about sixty packs.
- **D13 — a crash on a dangling reference is fixed at the reader, as a refusal or a skip.** The acceptance criteria
  require the lounge and the bar to answer honestly. If the live boot or a command there throws on a missing row, the
  fix is the reader's own P3 answer (refuse, or skip an empty read), in the kernel or the owning pack. Never a
  replacement row, never a default destination.
- **D14 — no shim; databases are dropped.** Every worktree, CI and soak database is reset after W1 (the old pack ids
  own the rows and their boot entries would be carried forward). The live box needs a **content reset at deploy**,
  noted on the MR; the deploy itself is the owner's word.

## ⭐⭐ Host placement

No new field, mixin or class. One class changes home:

| item | host | what it claims |
|---|---|---|
| `Gus` | the folded pack's `src/`, extending the kernel's `Cast` as it does now | nothing about any other host: it is one row's class, and it leaves the kernel, so the kernel stops naming a locality's paths |

No guard re-narrows anything, and no default answers "no" on a host. There is no P2 flag for the owner.

## Convention conformance

- `props:`/`cast:`, places not rooms, the `<root>/<branch>/` pattern: rows move unedited; nothing new is authored.
- Module scope, the import boundary, verbs on objects: `Gus.ts` changes only its imports (package specifiers).
- **P3:** D13. **P4:** no cross-pack call added. **P5:** no controller changes. **P6:** no persisted field.
  **P7:** no boot entry is added; the union only concatenates. **P17:** no event. **P18, P20:** no row value is
  deleted or moved up. **P19:** no precedent's shape is copied. **P21:** no members added. **P22:** D14.
  **P23:** no rule exempts a subtree. **P24:** no write path. **P25:** no code table entry. **P26:** § Test & gate
  strategy.
- **Gates:** `lint:family` whole, at W2 and W4. The ones this build can move: `lint:folders`, `lint:instanceable`,
  `lint:untitled`, `lint:imports`, `lint:module-scope`, `lint:mixin-names`, `lint:test-bootstrap`, `lint:reachability`,
  `lint:locations` (`check-location-classes.ts` names a folded directory), `lint:row-repeats`, `lint:wire-content`.
  Two goldens regenerate for Gus's class path: `scripts/__fixtures__/field-meta-golden.json` and, if it names him,
  `scripts/__tests__/golden/perception-characterization.json`.

## Waves

Each ends at a commit, staged by name. After W1 and after W2: `pnpm --filter @saxonberg/server reset:db`.

### W0 — Gus leaves the kernel (D5)

Move the class into `packages/content/terminus/src/city/university-avenue/agent/Gus.ts` (the pack still exists at
this point), fix imports to package specifiers (confirm `@saxonberg/server/mud/platform/agent/*` is in the server's
`exports` map; other pack agents already extend `Cast`), point `gus.yaml` at the new class, delete the kernel file,
move its test beside it, regenerate the goldens.
**Acceptance:** terminus's vitest green; `test:near`; `lint:instanceable`, `lint:imports`, `lint:field-meta` green.
**Commit:** `refactor(gus): the crossing guard's class ships with his crossing`.

✅ **Done.** Gus moved by `git mv` with package-specifier imports; `gus.yaml` names `/world/terminus/city/university-avenue/agent/Gus`. No kernel test existed to move and neither golden names Gus, so nothing regenerated.

### W1 — fold the three packs with no `src/` and no Terminus dependency (D6, D7, D9, D10)

world-seed, newbie-wilds, rejection. The manifest root stays `/world/testbed` in this wave.

1. `git mv` each pack's `content/**` into `packages/content/test-fixtures/content/` (trees merge; no collision).
   READMEs go to `test-fixtures/readme/<old-id>.md`.
2. Union the three manifests and `package.json`s into test-fixtures; delete the three pack dirs; drop them from the
   root `package.json` and from `hearts-delight/package.json` (world-seed → test-fixtures is **not** allowed there:
   hearts-delight is not test-only yet, so it must not depend on a test-only pack; it reads world-seed rows by path
   only, so the line is simply removed. If its install gate then fails coverage or an `extends:` parent, fold
   hearts-delight in this wave too, with its form left at the testbed root until W2).
3. `pnpm install`. Fix the unit tests that read these three from disk (D9), the wire/e2e `packs:` blocks and
   `tools/wire-indifference` for these three ids (D10).

**Acceptance:** `test:near`, the touched packs' vitests, `lint:family`; a wire boot installs `test-fixtures` and no
`world-seed`/`newbie-wilds`/`rejection`; `scaffold.wire.test.ts` and one drive that stood in each (pick from the
`packs:` census) green.
**Commit:** `refactor(packs): world-seed, newbie-wilds and rejection fold into test-fixtures`.

✅ **Done** (wire acceptance pending, see the report). Folded with no collision; the lounge's Locality row went to
`saxonberg-lounge` (owner ruling 1); READMEs to `test-fixtures/readme/`. hearts-delight dropped its world-seed line and
nothing failed. Decided: `PackLogic.newbie-wilds.test.ts` rebuilds the old pack in a tmp dir from its folded rows (the
installer is still proven on real content); the Rejection exemplar scans only Rejection's own subtree (`venueFiles`);
the address roster test reads three Locality roots and now lists the testbed's two. Surprise: the
`check-location-classes.ts` allowlist names pack directories, so it moved with the fold.

### W2 — fold Terminus and its six dependents (D1–D4, D6, D7, D9, D10)

terminus, eternal-university, hearthworks, hearts-delight, hinkley-hills, hollow-mere, waponi-woo, in one commit
(a dependent cannot depend on a test-only pack, and the root flips once).

1. Flip `root:` to `/world/terminus`. Re-path the eight documents and fix their referrers (D2).
2. `git mv` content trees in; `git mv` `src/` trees per D3; bring terminus's `tsconfig.json` and `vitest.config.ts`.
   Fix relative reads in the moved tests whose depth changed (eternal +1, hearthworks/hinkley/hollow/waponi +2;
   38 of the 51 moved test files read by `import.meta.url`). ⚠ `git mv` then edit leaves the edit unstaged: stage the
   new path and check for no ` M` before committing.
3. Union manifests and `package.json`s (D6, D7); delete the seven pack dirs; root `package.json`; `pnpm install`.
4. The rest of D9 and D10: every remaining unit test, wire and e2e reference; `check-location-classes.ts`;
   `platform-ships-no-terminus.test.ts`.
5. Add `packages/content/test-fixtures/src/__tests__/fold.test.ts`: the ten directories do not exist; the root
   `package.json` lists none of the ten; no pack without `testOnly` lists `test-fixtures` in `dependencies`; no row
   under `/world/testbed` or `/world/newbie-wilds` names a class under either (D4).

**Acceptance:** `test:near`; the vitest of test-fixtures and of every pack in the P26 census; `lint:family`; a wire
boot logs one install for the folded world and `reportUnreferencedClasses` names nothing new; drive steps 1–3 green.
**Commit:** `refactor(packs): Terminus and its localities fold into test-fixtures — one reference world`.

✅ **Done** (wire acceptance batched with W1). Seven packs folded, root `/world/terminus`, the eight documents re-pathed
with nested keys (no fallback needed); `src/` per D3 with test depths fixed. Decided: the fishing test asserts the heath
row names no `/trade/fishing` (the union now depends on it); the mining title scan and the roster test read Rejection's
subtree and the three newly shared Locality rows; `tools/wire-indifference` leaves out `testOnly` packs. Surprise: the
manifest union and the package union came out clean (no group, extent or boot entry twice); pack count 76 → 69.

### W3 — the live world boots and answers honestly (D11, D13)

1. Drop the database; boot the narrowed world (D11). Record every boot failure and every warning that names a
   missing row or pack.
2. Fix each **crash** at its reader (D13); leave each **honest refusal or empty list** alone. Add a unit test per fix.
3. Write `packages/wire/tests/launch-world-fold-live.dirty.wire.test.ts` (steps 4–7) with the boot recipe in its
   header and `DIRTY_REASON = 'needs a world whose packs omit every test-only pack'`.
4. Finalize § The break list from what the boot and the walk actually showed; write it into
   `docs/slates/platform/go-live-slate.md` (item 3) and open the GitLab issue labeled `go-live`.

**Acceptance:** steps 4–7 green on a dropped database.
**Commit:** `fix(live-world): the lounge and the bar answer for what is missing` (or `test(...)` if nothing crashed).

✅ **Done.** The live world booted clean (no crash, nothing naming a missing pack), so no reader needed a fix; steps 4–7
green (16 min wall). The two W2 reds were not the fold: #288 (the greeter fends for warmth) and #289 (`smelt` next door).

### W4 — docs, the drive record, the MR

`docs/subsystems/content-packs.md` (the test-only section, the pack table and count), `docs/testing.md` (the
scaffold section: the testbed and the reference world; a test names `test-fixtures`), the header of
`check-wire-content.ts`, `docs/slates/tech-debt/test-world-lifecycle-slate.md`, `test-fixtures/pack.yaml`
description. `CLAUDE.md`'s index line is the sweep's. Run the blocking drive, append the record, one full
`pnpm test`, open the MR with the issue link and the **content-reset-at-deploy** note.
**Commit:** `docs(launch-world-fold): one reference world; the break list; drive record`.

✅ **Docs done.** content-packs.md (the test-only section, the table, the count 79 → 69, a history note),
testing.md (the scaffold: the testbed and the reference world; tests name `test-fixtures`; the narrowed live boot
recipe), the `check-wire-content.ts` header, the test-world-lifecycle slate, the `test-fixtures` description.

## The break list (final — confirmed against the running live world, W3)

Every live row or line left pointing at folded content. None is fixed here; each is go-live work
([go-live-slate § The build queue](../slates/platform/go-live-slate.md), item 3). The live world booted with **no
crash and no error naming a missing pack**; the one boot line is the terminal's route (row 2), logged and skipped.
Every command tried in the lounge and the bar answered (`look`, `tpa`, `teleport`, `menu`, `order`, `score`, `map`,
`route`, `office`, `government`, `court`, `title`, `job`, `pay`, `apps`, `standing`, `help …`).

| where | what it names | in the live world (observed) |
|---|---|---|
| `saxonberg-lounge/content/world/lounge/idea/business.yaml:264-300` | 37 supply lines to the counting-house distributor | the bar does not restock: `order pint` → *"There isn't enough beer to make that."* |
| `saxonberg-lounge/content/world/lounge/thing/terminal.yaml:37` | route to Terminus's arrival terminal | the board lists no departure; boot logs `fast-travel cascade: route … failed to load` and skips it |
| `test-fixtures` setting `fasttravel.bornWithNodes` (folded with world-seed) | the realm's born-with nodes, the lounge terminal among them | a new player is born with no nodes (`teleport arrival` → *"you cannot bring 'arrival' to mind"*) |
| `platform/content/compact/constabulary.yaml:54`; `compact-law/content/law/{constabulary,moderators-guild}-charter.yaml` | `/stuff/idea/Organization/the-moderators-guild` | the guild is absent; its ad is *"There is no ad … you can apply to from here"*; seats that name it are vacant |
| `/stuff/idea/Business/bobalu-smallberries-productions` (folded) | the show's business | absent, so its payroll does not run. Its destination: renamed **Pantera's Box Studios**, on Saxonberg's B Street ([saxonberg-city-slate § 8k](../slates/world/saxonberg-city-slate.md) item 6) |
| `compact-law/content/law/terminus-charter.yaml` (+ its subject) | Terminus, its governments | stays law (owner ruling); its city is offline; `government` in the lounge → *"No government claims this ground."* |
| `platform/content/ships/terminus-city/{corrigan,hesper,kittiwake,ostrander}.yaml`; `platform/idea/ShipRegister/terminus-city` | government `terminus-city`, Terminus paths | installed without error; a register with no government or harbor |
| `platform/content/settings/economy/reserve.yaml:67` | two Terminus counters | installed without error; the reserve's counters do not exist |
| `trade-haulage/…/idea/{depot,carrier}-business.yaml` | the estuary towpath, the terminal job board | venue rows with no venue |
| `trade-textiles/…/thing/bale-store.yaml:35` | the Wharfside mill's outfit | no business behind the store |
| `trade-smelting/…/thing/die.yaml:19` | Rejection's founder | the die has no mark device |
| `trade-diving/…/thing/tide-almanac.yaml:12` | `/stuff/idea/WaterExpanse/greywater` | an almanac of no water |
| `generic-objects/…/traps/spike-pit.yaml:17` | the Delve's pit | the generic drops into nowhere |
| `residence/content/settings/residence.yaml:19` | `hinkley-hills.lotCap` | a setting for an absent development |
| `wiki-starter/content/wiki/main/beast.md` | newbie-wilds places | links to nowhere |
| `platform/content/platform/cmd/{civics/title,civics/government,perception/map,banking/house}.yaml`; `TitleControllerBase.ts:77`; `trade-cooking/pack.yaml` description; the `testharness` view's examples | example lines naming Terminus places and the guild | help shows places that are not there; `title` → *"… The city Registry keeps the plat book; Hinkley Hills has lots going."* |

The lounge's own Locality row is **not** on the list: it moved live into `saxonberg-lounge` (owner ruling 1).

## Reachability wiring

No new capability. The links that must still close after the move:

- **load:** each folded row loads by its unchanged path from the one pack (drive step 1).
- **data:** the eight re-pathed documents are reached by their referrers (the hiring drive; `old-table`).
- **verb / affordance:** the 21 domain-local views still resolve their controllers under the merged `src/` (drive
  step 2: Gus is dressed, which runs his class from its new home; a `blow`/`tally` unit test from the moved suite).
- **arg gate:** none added.

## Acceptance-criteria coverage

| criterion | wave |
|---|---|
| a live world's pack list contains none of the ten | W1, W2 (`fold.test.ts`); W3 step 4 |
| the packs no longer exist; their rows load in a test world at their old paths | W1, W2; drive steps 1–3 |
| a new player in a live world reaches the lounge and the bar; nothing crashes on a missing row | W3 |
| every live row left pointing at folded content is on one list, an issue labeled `go-live`, linked from the MR | W3, W4 |

## Test & gate strategy

- **Unit:** `fold.test.ts` (W2); one test per W3 reader fix; the moved suites run as test-fixtures' own vitest.
- **Only the drive proves:** that a real boot installs one pack and every old path loads; that the live set boots.
- **P26 — tests that build these paths from pieces** (found by grep for a quoted folded id, `content/<id>/`,
  `../<id>/`, `content-<id>`; re-run the grep after each fold wave and after every merge from master, since sibling
  builds `build/floor` and `build/capital-faucet` are in flight and may add more):
  - `packages/server/src`: 38 files, of them the real readers are under `mud/world/**/__tests__` (9),
    `mud/platform/__tests__` (6), `mud/platform/idea/api/__tests__` (about 6), `mud/lib/address/__tests__` (2),
    `api/__tests__/controller-seeds.integrity.test.ts`; the rest are synthetic ids or comments (D9).
  - other packs' `src/__tests__`: trade-mining 4, water 5, trade-drilling 2, trade-forestry 3, energy 2, and one each
    in trade-tailoring, trade-textiles, trade-distilling, trade-rubber, trade-cooking, trade-dairying,
    trade-quarrying, trade-sericulture, trade-ceramics, residence.
  - the folded packs' own 51 test files (W2 step 2).
  - `packages/server/scripts`: `check-location-classes.ts`, `__tests__/check-verb-collisions.test.ts`.
  - `packages/wire/tests`: 133 files (`packs:` ids only); `tools/wire-indifference`.
  - Not affected: lint allowlists that name template paths (`check-ground.ts`, `check-biome-sky.ts`,
    `check-envelope.ts`); the four client tests (locality names, not packs).
- **The drive, by step:**

  | step | pace | file | world |
  |---|---|---|---|
  | 1, 2 | instant · staged | new `packages/wire/tests/launch-world-fold.wire.test.ts` | default owned world |
  | 3 | instant · staged | `hiring.dirty`, `first-hour.dirty` and the smelting drive (find it: `grep -l smelt packages/wire/tests packages/content/*/wire`), re-run after D10 | default owned world, dropped database |
  | 4–6 | instant | new `launch-world-fold-live.dirty.wire.test.ts` | narrowed world (D11) |
  | 7 | short | same file, `restartWorld()` | narrowed world |

  All seven are the blocking drive. No span step, so no staged twin and no tool owed. Soak drive: none.
- **`lint:wire-content`:** the two new files name placeholder paths on purpose (step 1 walks them; step 6 asserts
  they are gone). A test-only rise of 2, recorded in the gate's comment.
- **Suite:** `pnpm test` once at code-complete (W4) and once at `/finalize`. Between: `test:near`, the touched packs'
  vitests, the lints.

## Risks & opens

- **The live boot is the unknown.** Nobody has booted without Terminus since the lounge gained its supplier and its
  terminal route. W3's size is whatever crashes: the install-time meaning check on the four ship documents (a missing
  government), the constabulary's member path, the lounge business's supply lines and the reserve setting are the
  likeliest. If a fix would need a replacement row rather than a refusal, **stop and ask**.
- **Document ownership after D2.** The testbed's ads move under the `terminus` group's extent. If the hiring drive or
  the test harness's purge (`TestHarnessLogic.ts:108-112`) relied on `/world/testbed` ownership of them, use the
  title claim in D2.
- **Nested document keys** (D2) are legal in the loader but each kind's own `meaningFailures` may disagree; the
  fallback is in D2.
- **Hearts-delight in W1.** It depends on world-seed as a pack; W1 says what to do if removing the line fails.
- **Siblings in flight.** A master merge can re-create a file under a deleted pack directory. `fold.test.ts` fails
  on it; move the file and re-run the P26 grep.
- **Every database must be dropped** after W1 and W2, including CI's and the soak lane's. Tell the soak session
  before the MR merges. The live box keeps Terminus until its content is reset at deploy.
- **Dev servers.** `pnpm dev` is not a test world, so after this build it shows the lounge and the bar only. That is
  the requirements' stated default; a walk still uses `SAXONBERG_TEST_WORLD=1`.

## Deferred seams

- **A manifest with more than one document root** (C6) → note in
  [test-world-lifecycle-slate](../slates/tech-debt/test-world-lifecycle-slate.md); it is what would put the eight
  documents back.
- **Kernel classes under `/world/`** (`FloodedCell`, the lounge's three) → the trade-venue sweep the requirements
  name (go-live-slate item 3).
- **Everything on the break list** → Market Street and the launch walk (go-live-slate items 3 and 8).

## Critical files

- `docs/requirements/launch-world-fold-requirements.md`
- `packages/server/src/mud/platform/idea/api/PackLogic.ts` (:400-410, :631-720, :843-940, :1021-1065, :3414-3600, :4046-4080)
- `packages/server/src/mud/api/module.ts` (`registerPackSource`, `#normaliseUrl`); `packages/server/src/mud/api/stuff.ts:381-410`
- `packages/server/scripts/pack-roots.ts`; `packages/server/scripts/check-wire-content.ts`; `packages/server/scripts/reset-db.ts`
- `packages/content/test-fixtures/{pack.yaml,package.json}`; `packages/content/terminus/{pack.yaml,package.json,tsconfig.json,vitest.config.ts}`
- `packages/server/src/mud/platform/agent/Gus.ts`; `packages/content/terminus/content/world/terminus/city/university-avenue/agent/gus.yaml`
- `packages/wire/src/harness/world.ts`; `packages/wire/src/runner/boot.ts`; `packages/wire/tests/tropes-no-roster.dirty.wire.test.ts`
- `docs/subsystems/content-packs.md` § A test-only pack; `docs/testing.md` § The scaffold

## Time to merge (estimate)

| part | work | hours |
|---|---|---|
| W0 | one class, one row, two goldens | 1 |
| W1 | 287 rows moved, 3 ids renamed in tests | 2–3 |
| W2 | 808 rows, 31 class files and 51 tests moved; about 60 unit-test path fixes; 193 wire blocks | 5–7 |
| W3 | ✅ done: no reader crashed; the live drive, two reds diagnosed (#288, #289), the break list (actual about 3) | 3 |
| W4 | docs, drive record, one full suite, MR (the W3 batch run is already recorded) | 2–3 |

Remaining: W4 only, about half a build day to an open MR. Review should be short (a move with no new substrate); the two items at the top
of this doc are the likely review questions and are cheaper answered now. `/finalize` adds one suite run. The deploy
needs the content reset and the owner's word.

## Drive record

**Batch 1** — one test world (boot 973 s, 2224 s total):

| file | result | note |
|---|---|---|
| `launch-world-fold.wire` (steps 1–2) | 3/3 | |
| `first-hour` | 18/19 | step 8 red: #288 (the greeter fends for warmth) — not the fold |
| metal chain | 6/7 | `smelt` red: #289 — not the fold |
| scaffold | 9/10 | #288 |

**Batch 2** — the narrowed live world (boot 630 s, 953 s total): `launch-world-fold-live.dirty.wire` steps 4–7, 6/6.

**Requirements drive:** steps 1–7 all driven green. Step 3 is three drives: hiring 1–14 green (#215 at 15),
first-hour, and the metal-chain stand-in. Every red above is a pre-existing issue, not the fold.

- **Master merge 2026-12-12 (a4b5dabdc7: !877 offstage test, !868 audience-writes, design docs) — impact:** !877 is test-only (offstage.test.ts), cannot touch the drive. !868 changes renown reception (Sensor/CommReceivedEvent → RenownLogic, once per listener per game day), recall's text search, drops `GroupApi.sharedManagedGroups` (unused here) and the player_frames text index; the drives' flows speak (Dave's dialogue, the bartenders) and so pass through reception, but assert nothing on renown or recall. Moot for re-driving: this branch's own /finalize fixes (Dave's ticket order, issueTicket, the cart fit) touch the drives, so both drives and the walk run fresh on this merge.

### /finalize drive (2026-12-12)

**7 / 7.** Live world, run 6: steps 4–7 green (step 7 is flaky across runs, #305). Default test world (1461 s): launch-world-fold.wire steps 1–2 3/3; step 3's drives: first-hour **19/19** (#303 fixed step 19), hiring all green except step 15 (#215, pre-existing), metal-chain 6/7 (`smelt`, #289, pre-existing). Walk `launch-world-fold-walk.spec.ts` green (52 s). lint:family 130/131: lint:get-or-create failed, was fixed, and passed when re-run by name.
