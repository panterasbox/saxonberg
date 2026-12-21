# The alpha CMS — implementation plan

This plan executes [cms-requirements](../requirements/cms-requirements.md): the CMS opened to every player as a browser
of the three trees with search and a path argument; one reading card over the wiki and the reference, with back; a
page for every mixin whose reference writes itself; composition pages; the public `/wiki/<ns>/<page>` route; the
reference always present in production; the API site's navigation, look and links; issues #339–#342 and #350; and one
canonical mixin order with its lint. **Kind:** feature. **Leads from:** kernel (packs `platform` and `wiki-starter`).
Seeds and reuse ledger: [cms-slate](../slates/platform/cms-slate.md) § *Rulings* and § *Reuse ledger for the plan*.

Planned 2026-12-21 on `reqs/cms` (worktree `build-2`). File:line citations are current at that commit (`8f03e20e81`).

Abbreviations: `S/` = `packages/server/src/`, `K/` = `packages/server/src/mud/`, `C/` = `packages/content/`,
`P/` = `C/platform/content/` (the platform pack's content root).

---

## ⛔ Product gaps (P16) — for the owner, not decided here

The plan stops short of each of these. The wave that meets one ships everything around it and leaves the gap's line
out until the owner words it; none blocks W0, W1 (but for G2's line) or W3.

| # | gap | where it bites | what ships today |
|---|---|---|---|
| G1 | **"Open as card" for a law.** The transcript lists *a wiki page, a law, an illustration*. A law has no card and no card-opening command: `CARDS` has no law row (`K/lib/connection/Cards.ts:228-508`) and no view declares `opens_card` for one. | W2 | wiki (`wiki <ref>`) and illustration (`illustrate <subject>`, Cards.ts:482-487) are mappable; a law is not. The plan maps those two only. |
| G2 | **The stopped-work line for a ban.** The transcript words *revoked* and *expired*; *"or its owner is banned"* has no line. | W1 | no `Stopped:` form exists for a ban. Until the owner words one, banned work **stops and the character is told nothing new** (the ban itself was already told at the door). No line is invented. |
| G3 | **A single mixin's panel with no composers.** The transcript gives *"Composed here by 214 things"* and, for a composition page, *"Nothing here composes all of these yet."* — nothing for one mixin that nothing composes. | W4 | the panel's shipped row *composed by · (nothing yet)* (`K/lib/wiki/components/composition.ts:387`). The plan keeps that row for N = 0. |
| G4 | **The composition page's handle.** The example page is named *Container + Sealable*; its slug (what `wiki <x>` and the public URL take) is not stated. | W4 | — |
| G5 | **Guests and the CMS menu item.** *"The account menu shows CMS to every signed-in player."* A guest has an account menu and no CMS access (the bridge resolves a guest to no actor → every op denied, cms.md § *The attribution bridge*). Shown or hidden for a guest is not stated. | W2 | hidden for everyone but wizards. The plan shows it to every non-guest. |
| G6 | **The `cms` view's corrected `description:`/`help:` words.** Ruling 8 says the help text *is corrected*; only the tree names are given. The plan changes exactly the three names (*workspace, content, publications* → *content, source, documents*) and the description's *"the content editor"* stays. Any other rewording is the owner's. | W2 | `P/platform/cmd/author/cms.yaml` |
| G7 | **The `help` component's authoring-error marker.** With the prop renamed from `verb` to a help ID, the shipped inline error *"[wiki: <help> needs a verb]"* (`K/lib/wiki/components/help.ts:47`) names a prop that no longer exists. Its new words are not in the requirements. | W4 | the plan keeps the marker's shape and leaves the word to the owner (*id*? *topic*?). |

Two things the requirements word that look like gaps and are **not** (derivable, decided as engineering below): which
mixins the re-subjected `good` page lists (the page's own prose names them: Chattel and Concealable — D14), and where
the site's address comes from (baked into the reference file at docs-build time — D11; no setting).

## ⚠ For the owner's eye before `/build` (engineering, but priced)

1. **The box cannot build the reference.** TypeDoc over the server needs a 6 GB heap in CI
   (`.gitlab-ci.yml:198-200`, the 2026-11-01 OOM; `api-model.json` is 140 MB) and the box is a 2 GB Lightsail
   (`docs/deployment.md:110`). The ledger row says *"run it in the box's prepare"*; that cannot be done as written.
   D10 makes it **a CI job that builds the reference file and the box fetches it** (the client bundle's shape), unless
   W0 measures a JSON-only run inside 700 MB. That spends roughly 60–80 s of CI on each master push that touches
   server source — beside ruling 11, which kept the *site* off every merge. Say no and the fallback is: reference
   rebuilt only when someone presses a button, which fails the soak step.
2. **Every P2 host flag** — § *Host placement*, four flags with shares.
3. **Blind writers stay blind (D7).** `write`, `cp`, `mv` typed with no prior read name no version; they queue with
   everyone else and cannot be told they lost a race they were never in. Read-then-write doors (the CMS, the MCP,
   `edit`, the Studio) all name the version they read.

---

## Grounding

Verified this cycle by opening the files. *(agent)* marks a fact from a delegated survey whose load-bearing lines I
re-opened; unmarked facts I read directly.

### Already fixed — the plan verifies, it does not rebuild

- **#342 is shipped.** A source listing reads no file (`K/platform/idea/api/CmsLogic.ts:683-686`), and the YAML form
  off content is refused `invalid` → 400 with the transcript's exact words (`refuseRowFormOff`, CmsLogic.ts:464-470).
  Tests at `K/api/__tests__/cms.test.ts:471,480`. Drive step 17 only.
- **#350 is shipped in the CMS.** `gateContentWrite` (CmsLogic.ts:334-361) reads `StuffApi.findByIdentityPath`; when
  the count is not exactly one it asks title over the path (`AccessApi.canAtPath(actor,'write-template',target)`).
  ⚠ The **other** content write gate still has the bug: `TemplateLogic._mayWrite`
  (`K/platform/idea/api/TemplateLogic.ts:192-199`) reads `findByTemplatePath` *(agent)*. And the wording is off the
  transcript: a row with no live instance says *"saved (not live: re-hydrated 0 live instance(s))"* and a reloaded
  one *"saved · re-hydrated N live instance(s)"* (`packages/client/src/store/cmsSlice.ts:208-214`, CmsLogic.ts:1127-1131).
- Go-live re-hydrates `findByIdentityPath(path)` **by name**, never the row read, so a minted instance keeps its own
  state (CmsLogic.ts:1114-1126). *"Each instance shows the change"* (step 18) therefore means every **un-minted**
  clone — whose identity path falls back to the row's path.

### The CMS

- Server: `CmsApi` four statics, no per-method gate (`K/api/cms.ts:109-158`); every `CmsLogic` public method is
  `FromModule('/api/cms#CmsApi')`. Read gate `gateRead` (CmsLogic.ts:420-444); token gate `agentGate` (:409).
  Version = 12 hex of a sha256, computed in CmsLogic (`versionOf` :83, `rowVersion` :107, `documentVersion` :112);
  stale line `staleError` (:172-176); the serial section is the instance field `writeQueues` (:557, `_serially`
  :914-927) — on the logic singleton, so a re-found singleton starts an empty map (#340).
- The content listing prunes to what `canRead` admits; a non-holder's content root is `/wiki` and their home
  (cms.md § *Gating*). The slate's open item stands: a nested parcel's holder cannot reach their rows from the root.
- Wiki paths in the document tree read through `WikiApi.listingAt`/`sourceAt` (CmsLogic.ts:633-639, :764-767) and
  refuse a write *"<path> is a wiki page, read-only here: `wiki edit` writes it"* (:876-879) *(agent)*.
- Routes: `S/backend/CmsRoutes.ts:132-224`; `sendCmsError` :68-102 (Refusal → 403, stale → 409 with
  `reason:'token-stale-version'`, denied 403, not-found 404, invalid 400) *(agent)*.
- View: `P/platform/cmd/author/cms.yaml` — no args, `opens_card: cms`, help text naming the trees *"workspace,
  content, publications"*. Controller `K/platform/idea/cmd/author/CmsController.ts`: `CardApi.open(context,'cms')`,
  then *"content editor open"*.
- Client: roots `packages/client/src/components/cms/CmsExplorer.tsx:19-23`; empty line `CmsEditor.tsx:239`
  (*"Select a leaf in the explorer to edit it."*); no read-only handling anywhere; `cmsSlice.ts:41-75`
  (`expanded`, `children`, `open`, `draft`, `error`, `notice`). The card is `source: client`, `singleton`, pinned,
  and carries **no payload** (Cards.ts:307-315).
- Launcher: `packages/client/src/components/frame/AccountMenu.tsx:223-227` — *"CMS editor"* behind
  `isWizard`; `openCms` sends `cockpit mode build`, not `cms` (:165-168) *(agent)*. `auth.isWizard` is also read by
  `App.tsx`, `StartScreen.tsx` and two Studio components, so the `/auth/status` flag stays.

### Cards, the wiki and help

- `wiki` and `help` are two payload rows, neither a singleton (Cards.ts:268-282), so each read stacks a card.
  Only a `singleton` row is touched in place (`K/platform/idea/registry/CardRegistry.ts:397-403`); a touch
  re-resolves the body and `card-touched` carries it (:1472) *(agent)*.
- Push sites: `K/platform/idea/cmd/system/wiki/WikiControllerBase.ts:304-339`
  (`{kind:'wikiPage', page: WikiPageFrame}`); `K/platform/idea/cmd/system/help/HelpControllerBase.ts:100`
  (`{kind:'helpTopic', topic}`). `CardApi.open` throws unless the view declared `opens_card` (`K/api/card.ts:129-137`).
- Client: `packages/client/src/components/cards/CardBodies.tsx` — wiki body :1946-1993 (links are
  `mudcmd:wiki <handle>`, sent as commands), help body :2072-2101 (`onCommandClick={() => undefined}`; relations are
  plain text), `PayloadBody` switch :1290, `CARD_LABEL` in `useCardFeed.ts:52-73`. The only client-held history
  on any card is the inspection card's `detailPath` (:1520-1550, `DetailTrail` :1072-1110) *(agent)*.
- Inspection: `InspectionBody.tsx:392-425` builds `help mixin.<Name>` (:405); `SegmentSource`
  (`packages/types/src/index.ts:1934`) is `{kind:'mixin'|'class'|'look', name}` with the `Mixin` suffix stripped.
- Wiki: `WikiApi` has four statics and no per-method gates (`K/api/wiki.ts:39-72`); the registry targets are
  `FromModule('/api/wiki#WikiApi')`. `SubjectKind = 'template'|'mixin'|'command'` (`K/lib/wiki/WikiPage.ts:51`);
  pack front matter casts `subject` with no validation (`K/platform/idea/api/PackLogic.ts:1313`) *(agent)*.
  `wiki <ref>` resolves slug then alias, never by subject; `WikiRegistry.articleFor(subject)` exists with **no
  caller** (`WikiRegistry.ts:226`) *(agent)*. The render derives its reader from the execution context; a null
  reader is ceiling 0 (`WikiRenderer.ts:280-298`). Output is an MML string; **no MML→HTML renderer exists on the
  server** (only `api/mml/flatten.ts`, MML→markdown) *(agent)*.
- Components: `K/lib/wiki/components/{composition,help,image,infobox,materials}.ts`. ⭐ **A `help` component
  already ships** — prop `verb`, `HelpApi.commandTopic` only (`help.ts:38-76`); ten pages use it
  (`<help verb="…"/>` in `base-library`, `arcana`, `trade-sericulture`, `wiki-starter` guides).
  `composition kind="mixin"` already answers *what composes this*: `classesComposing`
  (composition.ts:424-490) scans `Template.findDescendants('/')`, capped at 1,000 classes; `owners.paths.length` is
  the count the transcript calls *N things*. A component receives no reader (`K/lib/wiki/render.ts:259-272`).
- The ten mixin pages (`C/wiki-starter/content/wiki/main/`) each carry their own
  `<composition kind="mixin" of="…"/>` in the body. `good.md` and `chattel.md` both state
  `subject: {kind: mixin, ref: ChattelMixin}`; `good.md`'s prose names two capabilities — chattel and concealable.
- Help: the mixin roster is the **kernel** `Mixins` const only (`K/platform/idea/catalogue/HelpCatalogue.ts:566,
  796`); pack mixins register separately (`MixinApi.registerPackMixin`, `K/api/mixin.ts:618`;
  `declaredPackMixins` :662) and have no topic. 343 kernel names; 78 distinct `_mixinName`s under `C/`.
  `loadAuthorSurfaceFromDisk` :139-148; `warm()` :201-222 runs once from `onCreate`; `reproject()` :244 re-warms from
  disk and has **no caller**; `invalidate()` empties without re-warming *(agent)*. The production line
  *"(api index unavailable — run `pnpm docs`.)"* is `HelpApiController.ts:32`. `HelpApi` statics carry no gate
  (`K/api/help.ts:70-229`). REST help routes are all `requireAuthApi` (`S/backend/HelpRoutes.ts:52`).

### The reference build and the box

- `pnpm run docs` = `typedoc` then `tsx scripts/project-author-surface.ts` (`packages/server/package.json:25-27`).
  `typedoc.json`: `entryPoints:["src"]`, `expand`, HTML to `docs/api/html`, JSON to `docs/api/api-model.json`; no
  plugin, theme, custom CSS or navigation option; TypeDoc 0.28.19. Site URLs are `classes/mud_lib_fire_Burning.Burning.html`
  (the path under `src`, `/`→`_`). `packages/server/docs/api/` is gitignored and dockerignored *(agent)*.
- `pages` (`.gitlab-ci.yml:195-229`): manual, `NODE_OPTIONS=--max-old-space-size=6144`, ~60–80 s by its own comment.
- The box: `deploy/dev/prepare.sh` (ExecStartPre) — fast-forward, install, types, **fetch** CI's client bundle by
  commit key, `gen:authorship` (non-fatal). It never builds the client. The Dockerfile builds types and client at
  :68-73 and never runs docs.
- The follower applies live merges with no restart (`S/backend/MasterFollower.ts:450-540`; live-ops.md § *The
  follower*). `packages/server/scripts/**` and `typedoc.json` are in `DeployNeed`'s *nothing to apply* list
  (`K/lib/update/DeployNeed.ts:109-134`). Nothing rebuilds or re-reads the reference in place today.
- No `gitlab.io` address is recorded anywhere in the repo. `/wiki/*` on the game host reaches Express (both
  Caddyfiles are a bare `reverse_proxy`) and falls into the SPA catch-all (`S/services/Server.ts:324-330`); a public
  route must mount before :324. The only server HTML is `MaintenanceListener.page` (`S/services/MaintenanceListener.ts:127`).

### Tokens

- `AgentMark` (`K/lib/identity/AccessToken.ts:61-72`) is frozen name · scopes · extent · three closures, **without
  the token id**. `AccessTokenLogic.admitById` (:235-260) refuses unknown → revoked → expired → account gone → ban
  (`ModerationApi.entryRefusal`, :251) → scope. `AccessTokenApi.readmit` is `NetworkBoundary`
  (`K/api/access-token.ts:112-113`); its only caller is `Backend.readmitAccessToken` (`S/backend/Backend.ts:304`),
  used per command and per prompt answer (`S/backend/inbound/command.ts:107,166-179`; `prompt.ts:32,41`).
- The mark rides every continuation (`K/api/execution-context.ts:995` capture, :519-531 re-plant). The **three
  deferred re-entry funnels**, each synchronous today *(agent; the first two re-opened)*:
  1. `ScheduleApi` — `planRunInner`, `K/api/schedule.ts:202-214`;
  2. `WorldClockRegistry.invoke`, `K/platform/idea/registry/WorldClockRegistry.ts:1039-1058` — where a
     `Coroutine` and a `do` script's steps resume (`Coroutine.ts:232-309` re-arm through `WorldClockApi`);
  3. `SchedulerRegistry` — engagement emission and completion (:557, :585, via `continuationOpts` :838).
  A detached async body has no funnel: the frame rides `AsyncLocalStorage` through each `await`.
- `AccessApi.agentRefusal(need, path)` (`K/api/access.ts:500` → `AccessLogic.ts:796`) is asked on the read side only
  by `CmsLogic` and `DiagnosticLogic.list`. Ungated read funnels: `SourceTreeLogic.read` :223 / `list` :229;
  `DocumentLogic.readGated` :196 / `listGated` :213; `RecordLogic.recall` :480; `DiagnosticLogic.rawTail` :492;
  and `cat`/`ls` read content rows by calling `Template.findByPath` / `findDescendants` **from the controller**
  (`CatController.ts:102`, `LsController.ts:121-129`) *(agent)*.
- Shipped rows (`P/reasons/token/`): `token-scope-read` *"this token cannot read."*, `token-extent-path` *"this
  token reaches only {{ extent }}."*, `token-revoked`, `token-expired`. *"Stopped: the token"* is absent everywhere.
- Other writers of the three stores, none versioned: `SourceTreeLogic.write` :338 / `cp` :371 / `mv` :379;
  `TemplateLogic._save` :202 (from `saveTemplate`, `writeTemplate`, `move`, `makeFolder`); `DocumentLogic.saveImpl`
  :1592 → `writeDocument` :449. `SerialQueue` (`K/lib/SerialQueue.ts`) is the one ordering primitive; `DocumentLogic`
  already holds two at module scope (`berthWrites` :1126, `keptFolders` :1272) *(agent; SerialQueue re-opened)*.

### Mixin order

- Census re-run 2026-12-21 by AST *(agent; script kept at the path in § Critical files)*: **299** stacks of 2+ mixins
  (115 `extends`, 184 `const`), up from the slate's 295; **19** identical sets across 41 stacks, two of them in two
  orders (`Tub.ts:19` vs `WaterStore.ts:55`; `Grog.ts:19`/`Cocoons.ts:107` vs `Pigment.ts:14`).
- **None of the six semantic pairs is a live bug today.** `captureSlice`, `cleanupOnDestruct` and
  `__validateComposition__` are statics the framework finds by an own-property walk of the chain
  (`K/api/mixin.ts:1019-1100`, `K/api/stuff.ts:1711-1737`, `K/api/mixin.ts:3197-3214`), not `super` chains; slices
  are stored under each mixin's own name (`PersistableLogic.ts:707-712`) and the shared index is built before any
  contributor runs (:676-703). `placementFor`'s two bodies are identical (`Container.ts:350`, `Placing.ts:436`).
  `rebaseClocks` is the one true instance chain and its two bodies shift disjoint fields (`Soilable.ts:361-368`,
  `Thermal.ts:826-830`). ⚠ One inference, untested: `cleanupOnDestruct` in the two orders reaches the same end
  state with a different witness sequence (Creature/Corpse evacuate contents first; GardenBed/PlantPot vacate slots
  first). W8 pins it with a test before it reorders anything.
- Who composes each pair, by side, is in the survey table reproduced in W8.
- Requirements a canonical order must respect that are **not** shared members: a mixin's generic bound
  (`MobileMixin<TBase extends MixinConstructor<Stuff & Containable>>` — mixins.md § *Order matters*), which is a
  compile error when violated.
- Lint precedents: `packages/server/scripts/check-mixin-clusters.ts` (AST over factories, `ratchet(...)` from
  `scripts/pack-roots.ts:486-509`, ceiling an exported const in the gate's file); `declaredMixins()`
  (pack-roots.ts:597-629) already returns each mixin's `owner` (pack id or `'kernel'`); the reasoned site marker is
  `check-identity-mints.ts:98-118`.

### Tests and harness

- Wire: `packages/wire/tests/<feature>[.dirty].wire.test.ts`; `restartWorld()` (`packages/wire/src/harness/world.ts:905`);
  plain `fetch(SERVER_URL()+…)` for unauthenticated HTTP; token and MCP helpers live inside
  `mcp.dirty.wire.test.ts:89,142` and `access-token-run.dirty.wire.test.ts:107`; the follow harness is
  `packages/wire/src/harness/follow.ts` (it detaches the worktree — live-ops.md § *Pitfalls*).

---

## ⭐⭐ New substrate

Short by intent. Every row cites its ledger row (L = the slate's *Reuse ledger for the plan*, by its first column).

| new thing | what it is | ledger |
|---|---|---|
| `ContentVersion` (value class, `K/lib/persistence/ContentVersion.ts`) | the fingerprint of a stored thing and the `new` sentinel: `of(value)`, `ofBytes(text)`, `ABSENT`. Replaces CmsLogic's three module functions and `CMS_ABSENT_VERSION`. | L *version races* — generalize: the check moves into each store, so the fingerprint must live below CmsLogic. Searched `lib/persistence/`, `lib/document/`, `api/cms.ts`: no version type exists. |
| reason row `cms/stale-version` | the shipped stale line as a reason row, so three stores word one refusal | L *version races* |
| reason rows `cms/nothing-at`, `token/token-stopped-revoked`, `token/token-stopped-expired` | the transcript's three new lines | L *`cms <path>`*, *token work stops* |
| `Mml.toHtml` (in the sealed `K/api/mml/` subdir, beside `flatten.ts`) | MML tree → escaped HTML through a tag allowlist | L *public wiki page* — genuinely new: searched `api/mml/**`, `backend/**`, `packages/types`: one renderer exists and it is React. |
| `S/backend/WikiPublicRoutes.ts` | `GET /wiki/:ns/:slug` and the two HTML frames (page, 404) | L *public wiki page* (precedent `HelpRoutes`, `MaintenanceListener.page`) |
| `SubjectKind` `'composition'` | a fourth subject kind, `refs: string[]` | L *composition pages* |
| card payload kind `cmsTarget` | where the CMS card should open | L *`cms <path>`* |
| CI job `build-reference` + the box's fetch | the reference file as a generic package keyed by commit | L *production reference data* (precedent `build-client`) |
| `packages/server/scripts/typedoc-site.mjs` + `typedoc-site.css` | a local TypeDoc plugin (wiki link on mixin pages) and the stylesheet | L *the site* — TypeDoc stays the generator |
| `lint:mixin-order` (`packages/server/scripts/check-mixin-order.ts`) | census then ratchet | L *mixin order* |
| the `mixin-order:` site marker | a reasoned comment on a mixin factory (a pair's direction) or on a stack (a divergence) | L *mixin order* (precedent `identity-keyed-by:`) |

**No new mixin, no new Api, no new logic singleton, no new registry, no new document kind, no new hook, no new
collection.** Stub pages are derived, never stored (L *stub pages*). The reading card is the `wiki` row (L *one reading
card*). The reference block is the existing `help` component, generalized (L *the reference block*).

**Ledger rows with nothing new:** *the browser* (reuse; the launcher hint dropped) · *search* (one static over the
three listings, no index) · *inspection click* (the chip's command changes) · *token read scope through `run`*
(the existing `agentRefusal` asked in four more funnels) · *row with no live instance* (one gate, on `TemplateLogic`).

## ⭐⭐⭐ The surface, by kind

### Api statics

Every new static, its gate, and why it is not P1/P12/P13.

| static | on | gate | reason it is not a duplicate |
|---|---|---|---|
| `search(query: string): Promise<CmsSearchResult>` | `CmsApi` → `CmsLogic.search` | facade: `Public` (stated explicitly), as its four siblings are — the actor is derived inside from the execution context, never passed; logic: `FromModule('/api/cms#CmsApi')`. Inside: `agentGate(null, path)` per match, then the per-tree read gate per match. | the three `listTree`s list one folder; this is the same listings filtered by a substring across all depths. No second gate: it calls the same `gateRead`/`canRead`. |
| `locate(path: string): Promise<CmsNodeRef[]>` | `CmsApi` → `CmsLogic.locate` | as `search` | which trees hold a node the actor may read at `path`. It is `stat` asked of three backends with *denied* folded into *absent* — the fold is why it is not three `stat` calls in a controller (P5). |
| `publicPage(path: string): Promise<WikiPublicPage \| null>` | `WikiApi` → `WikiRegistry.publicPageAt` | `SecurityPolicies.NetworkBoundary` (only `backend/` — the route); registry: `FromModule('/api/wiki#WikiApi')` | renders for **no reader** by construction. `excerpt`/`sourceAt` render for the acting character; a public route calling those under a planted actor would be a second reader. |
| `pageForMixin(name: string): string \| null` | `WikiApi` → `WikiRegistry.mixinPageRef` | `Public`, stated (a synchronous index read of public page handles, the `pageAbout` shape) | `pageAbout(path)` answers for a template path; this answers for a mixin name. Same index, second key space — see D13 for why it is not one method. |
| `reproject(): Promise<void>` | `HelpApi` → `HelpCatalogue.reproject` (exists, uncalled) | `SecurityPolicies.SystemRootOf('update')` — the follower's root, the gate `HotReloadApi.reloadSet` carries (`K/api/hot-reload.ts:152`) | no existing static re-reads the reference; `invalidate` empties without re-warming. |
| `continues(claim: ContinuationClaim): Promise<boolean>` | `AccessTokenApi` → `AccessTokenLogic.continues` | `AnyOf(FromModule('/api/schedule#ScheduleApi'), FromTemplate('/platform/idea/registry/WorldClockRegistry'), FromTemplate('/platform/idea/registry/SchedulerRegistry'))` — the three funnels and nothing else | not `readmit` under a new name: `readmit` takes an id and throws at a door; this takes a continuation, answers a boolean, and **tells the character why** the work stopped. A claim with no agent answers `true` without a read. |

Changed, not new: `TemplateApi.saveTemplate`/`writeTemplate`, `DocumentApi.save`, `SourceTreeApi.write` each gain
an optional trailing `expected?: string` (D6); their gates are unchanged. `AccessTokenApi.readmit`'s gate is
unchanged. ⚠ **No static takes an actor, a reader or a token** — each derives it.

`lint:lib-statics`, `lint:object-verbs` and the Api-statics census: six statics on four existing Apis. If a ceiling
moves, the answer is the caller audit in each row above, never `@internal`.

### Mixin methods

None. No mixin gains a member.

### Protocols / interfaces

None new. `AgentMark` gains `readonly id: string` (the token's document id) — see § *Host placement* flag 1.

### Value classes

| class | concept | built by |
|---|---|---|
| `ContentVersion` | a stored thing's fingerprint | each store's logic at read and at the compare |
| `WikiSubject` (existing, widened) | `{kind:'composition', refs}` beside the three single-ref kinds | `WikiPage` front matter parse; `PackLogic.splitFrontmatter` now validates the kind and refuses an unknown one at install (P3 — today it casts) |

`WikiPage` gains two pure methods: `subjectTail(): string` (the markup a subject appends to a body — D12) and
`static stubFor(mixinConcept: string): WikiPage` (a transient, unsaved page value — D13). Both are about *what a page
is*, the class's own sentence.

### Documents, kinds and catalogues

- **No new kind.** The reason rows above are `reason` documents in their family folders (`lint:folders`: each
  folder stays under 25).
- **One new optional key on a document kind's row**: `card:` — the command that opens a document of that kind as its
  own card, a Liquid line over `path` (`illustrate {{ path }}`). § *Host placement* flag 3. It is authored data on
  the kind row because the pack that owns a kind owns its card; a table in `CmsLogic` would make the kernel the pen
  (P25). The wiki is not a document kind (it has its own store), so its command comes from `WikiApi.sourceAt`, which
  gains `ref` in its result.
- `HelpCatalogue` (existing): the mixin roster becomes kernel `Mixins` ∪ `MixinApi.declaredPackMixins()` (D15).
- `author-surface.json` (a build artifact, not a document) gains two sections: `site: { base: string | null,
  wiki: string | null }` and `sitePages: Record<helpId, string>` (D11).

### Fields, per host

| field | host | empty on |
|---|---|---|
| `writable: boolean`, `card?: string` | `CmsReadResult` (wire type) | `card` absent on every leaf but wiki pages and kinds with a `card:` row |
| `cmsTarget` payload `{ open?: CmsNodeRef; search?: string }` | the `cms` card's open/touch | absent on a bare `cms` |
| `card?: string` | a document kind's row | 88 of 89 kind rows today (illustration states it) — flag 3 |
| `refs: string[]` | a `composition` subject | n/a — required on that kind, absent on the others |
| `id: string` | `AgentMark` | never |

No persisted field is added anywhere (P6: nothing to place in a collection). The four sentences P6 asks: *none new*.

### Retired

- Card id **`help`** and its row (label *"the rulebook"*), `CARD_LABEL.help`, `HelpTopicBody`'s inert link handler;
  `help.yaml`'s `opens_card: help` → `wiki`.
- The `help` wiki component's **`verb`** prop (ten content sites rewritten to `id="command.<verb>"`).
- `CmsLogic`: `versionOf`, `rowVersion`, `documentVersion`, `writeQueues`, `_serially`, `staleError`,
  `gateContentWrite`; `CMS_ABSENT_VERSION` (re-exported from `ContentVersion.ABSENT` for the wire type's sake, then
  deleted where unused).
- `TemplateLogic._mayWrite`'s `findByTemplatePath` read.
- `AccountMenu`'s `isWizard` condition and the label *"CMS editor"*.
- The in-body `<composition kind="mixin" …/>` line on the ten mixin pages (the subject's tail writes it now).
- `good.md`'s `subject: {kind: mixin, ref: ChattelMixin}`.
- The inspection popover's `help mixin.<Name>` chip.
- `HelpApiController`'s *"(api index unavailable — run `pnpm docs`.)"* stays in code for a local world without the
  file (a developer who has not run docs) and can no longer be reached on the box.
- At W8: every stack order the lint reorders (no member deleted).

### The command layer

The sheet lists three commands; the plan adds no view, verb, subcommand or option.

| command | view | controller | args | notes |
|---|---|---|---|---|
| `cms [<path>]` | `P/platform/cmd/author/cms.yaml` — gains one optional positional `path` (a plain string; **not** an object slot — no binder search) and the corrected tree names (G6) | `CmsController` | `path?` | The controller asks `CmsApi.locate(path)` and renders: none → `this.refuse(context, {ok:false, reason:'cms-nothing-at', facts:{path}})`; one → `CardApi.open(context,'cms',{payload:{kind:'cmsTarget', open}})`; several → `{…, search: path}`. No branch decides access — `locate` did. ⚠ A required-arg-with-no-default fails closed and silent (instrumentation.md); `path` is optional, and a test types `cms` bare. |
| `wiki …` | `P/platform/cmd/system/wiki.yaml` — unchanged | `WikiReadController` over `WikiControllerBase` | unchanged | `registry.resolve(ref)` gains a last rung: a name that is a mixin's page (authored by subject, else a stub). `wiki edit <stub>` opens the composer on a new page whose subject is preset (D13). The card push passes `key: 'wiki'`. |
| `help …` | `P/platform/cmd/system/help.yaml` — `opens_card: wiki` | `HelpTopicController`, `HelpApiController` over `HelpControllerBase` | unchanged | A topic whose id is `mixin.<X>` is **read as that mixin's wiki page** — the controller hands the read to the wiki read path; every other topic pushes `{kind:'helpTopic'}` onto the same card. Which page is about a mixin is `WikiRegistry`'s answer, not the controller's (P5). |

Buttons (client only, each sends a command from the sheet): the explorer's search box calls the REST search (no
command — it is the card's own transport, as the tree is); **Back** re-sends the previous entry's command; **Open as
card** sends the read's `card`; **About <Mixin>** sends `wiki <page ref>`; **Full reference ↗** is an `href`.

### ⚠ Names

Checked against the subsystem docs, the command categories and the Api roster:

- `CmsApi.search` / `locate` — no collision (`WikiSearch` is a client component; `recall` is the record's).
- `ContentVersion` — `version` is also live-ops' build version (`BuildSource`); the `Content` prefix separates them.
  Not `Fingerprint` (a decay/forensics word in mortality.md).
- `WikiApi.publicPage` — *public* is the wiki-content slate's and the route's word; `published` is a parcel's
  (location-graph.md) and is avoided.
- `AccessTokenApi.continues` — reads as a question about a continuation; no `continue*` exists on any Api.
- subject kind `composition` — the requirements' word; ⚠ it is also the name of the `composition` wiki component
  and of `__validateComposition__`. Same concept each time (a set of mixins composed), so one word is right.
- `cmsTarget`, `card:` (kind key) — `card` is the card surface's word and means exactly that.
- `lint:mixin-order`, the marker word `mixin-order:` — no collision with `lint:mixin-names|clusters|files|census`.
- `build-reference` (CI) — beside `build-client`, `build-image`.

## ⭐⭐ A shared mechanism changed — the consumer census

Three shared mechanisms change. Each consumer gets at least one drive step or a named test.

**1. The three store write funnels (the version compare moves inside them — D6).** Callers, by grep at plan time:

| writer | funnel | covered by |
|---|---|---|
| CMS editor, MCP `write` | `CmsLogic.write` → all three | steps 6, 16, 18 |
| shell `write`, `cp`, `mv`, `edit` | `WriteController.ts:145,206`, `CpController.ts:57,94`, `MvController.ts:51,80` | step 16 (`write`); unit tests for `cp`/`mv`/`edit` |
| Studio | `StudioLogic.createTemplate` :1064, `commitClass` :1154, `publishBlueprint` :957 | unit test per call; the walk saves one Studio row |
| scripts | `ScriptApi.saveScript` → `DocumentLogic.save` | unit test |
| every other `DocumentApi.save` caller (forums, press, courts, tokens, the kept transport…) | `DocumentLogic.saveImpl` | ⚠ **they pass no `expected` and must behave byte-for-byte as today** — the compare runs only when a version is named. Proof: `test:near` over `DocumentLogic` + the existing document suites; the build greps `DocumentApi.save(` and confirms no caller gained an argument by accident. |
| the pack installer | `TemplateLogic` writes at `PackApi.sync` | step 20 (a restart re-syncs); `test:near` |

**2. The read funnels gain the token gate (D8).** A hand passes untouched (`agentRefusal` is null with no mark), so
the consumers at risk are only token paths: MCP `tree`/`read`/`diagnostics` (already gated in CmsLogic — the answer
must be identical, asked twice), and `run`-reached `cat`, `ls`, `errors`, `recall`, `query` (step 14). ⚠ `cat`/`ls`
stop calling `Template.findByPath` from the controller; any **other** controller that reads a row that way is listed
by `grep -rn "Template\.find" K/platform/idea/cmd` in W1 and left alone unless it prints the row to the caller.

**3. Mixin composition order (W8).** Every class whose stack moves. The census is the lint's own output; the proof
is mechanical (D18's resolution diff: empty for every reordered class) plus the drive's restart step 19 and the
existing wire suites of the heaviest composers, named in W8.

**A class that gains a mixin changes which walks reach it:** none does. **A value moving off rows (P20):** none does.

**The `wiki` card becoming a singleton** changes one more shared thing: the card feed's log semantics for wiki and
help reads. Consumers: the wiki card's own buttons (edit, history, links, outline rows — each re-sends a `wiki …`
command and now touches in place), the tooltip's wiki term (reads `WikiApi.excerpt`, no card — untouched), the
creature card's species chip (sends `wiki <ref>` — touches the reading card), `recall --scope wiki` results. Walk
steps cover the chip and the outline row.

## ⭐⭐⭐ Convergence and divergence

**C1 — what already does this?**

| new piece | sits beside | verdict |
|---|---|---|
| CMS search | `listTree` ×3; `recall --scope wiki` (full text, the record's) | names and paths only; no index; full text stays `recall`'s and a later CMS build's |
| reading card | the `wiki` and `help` rows; the inspection card's crumbs | **one row**; back is client history like the crumbs |
| reference block | the `help` wiki component | the same component, one prop |
| stub page | the typed subject; `articleFor` (uncalled) | a derived page; `articleFor`'s job folds into the subject index |
| composers line | `composition kind="mixin"` | the same component; `of` takes a list |
| public page | the render pipeline at ceiling 0; `MaintenanceListener.page` | one more caller of the pipeline; one more HTML frame |
| reference in production | CI's `build-client` + `prepare.sh` step 4 | the same shape, a second package |
| store-level versions | `CmsLogic`'s compare; `SerialQueue` | the compare moves down; the queue is the shipped primitive |
| continuation re-admission | `readmitToRun` at the command and prompt doors | the same admission (`admitById`), a third and fourth door |
| mixin order lint | `lint:mixin-clusters`, `lint:identity-mints` | their two mechanisms combined |

**C2 — unifying, or adding a head?**

- *The reading card replaces the help card:* `help` CardId **deleted in W5**. No survivor.
- *`help id=` replaces `help verb=`:* `verb` **deleted in W4**, ten sites rewritten. No survivor.
- *Store-level compare replaces CmsLogic's:* CmsLogic's compare, queue and fingerprint **deleted in W1**. No survivor.
- *One content write gate:* `CmsLogic.gateContentWrite` deleted; `TemplateLogic`'s is the one (W1). ⚠ Survivor:
  `WriteController._gateContentWrite`, which CmsLogic's header says it mirrors (CmsLogic.ts:259). W1 reads it; if
  it is a third copy, it calls `TemplateLogic`'s too. If it cannot (a different question), the plan is amended with
  the reason — not left.
- *Subject index:* `templatePageRef` (template key) and the new mixin key share one map keyed `kind:ref`;
  `articleFor` (no caller) is deleted.
- *The family the reference fetch joins:* CI packages keyed by commit — client bundle, now reference. Two members.
  Should the family be one (a single *box artifacts* package)? No: their keys differ (client+types commits vs
  server-source commits), and one package would rebuild the client on every server merge. Recorded, C5.
- *The family `CmsApi.search` joins:* `HelpApi.search`, `recall --scope`, `WikiSearch`. Four searches, four corpora.
  The requirements chose names-and-paths in the CMS and left full text to a later build; unifying them is that
  build's question → C6.

**C3 — generic names.** `locate`, `search`, `continues`, `reproject` are verbs on a named Api; `ContentVersion` is
specific. `cmsTarget` says whose. None is "a state / record of a thing".

**C4 — look-alikes after this build.**

- `WikiApi.pageAbout(path)` and `WikiApi.pageForMixin(name)`: siblings by design (two key spaces, one index).
- `HelpRoutes` (signed-in JSON) and `WikiPublicRoutes` (anonymous HTML): different audiences; the help public face
  stays deferred (help.md Wave 3).
- `prepare.sh` step 4 (client) and step 6 (reference): the same fetch-verify-swap; W3 lifts the shared part into one
  shell function in that file.
- `Mml.toHtml` and the client's `MmlRenderer`: two renderers of one tree. **Debt, named** — see C6.

**C5 — deliberate divergence.**

- The public page renders HTML on the server instead of shipping the client's renderer: a link preview is read by a
  crawler that runs no script, and the slate ruled *rendered server-side*.
- Back is client history, not server card state: the wire cannot name a card (card-surface § *One birth path*), and
  the sheet has no `back` command.
- Blind writers name no version (D7).
- Mixin-order constraints live at the mixin's own site, not in a kernel table: a pack cannot edit a kernel file.

**C6 — fault lines for the Api pass** (to log in api-normalization-slate Part 8 at the sweep, not now):

- Two MML renderers (client React, server HTML) with separate tag tables; a shared tag-to-element table in
  `@saxonberg/types` would make them one.
- Four searches (above).
- `HelpApi`, `WikiApi` and `CmsApi` read statics have no explicit gate; this build states `Public` on the ones it
  adds and leaves the existing ones — a census belongs to the Api pass.
- `WriteController` holds gate logic (P5) — see C2.

## Plan-level decisions

**D1 — Every player sees the CMS; nothing about access changes.** Drop the `isWizard` condition and rename the item.
The gates are the routes'. `openCms` keeps sending `cockpit mode build` (shipped behavior; the requirements change
the label and the audience only).

**D2 — Search is one logic method over the three listings, uncapped.** `CmsLogic.search(q)`: content —
`Template.findDescendants('/')` filtered by a case-insensitive substring of the path, each match through `canRead`
(memoized per covering extent for the one call); source — a walk of the mud tree's file and folder names
(`__tests__` hidden, as the tree hides them); documents — the store's path listing filtered the same way through
`mayRead`, plus wiki pages through `WikiApi.listingAt`. Token gate first on each. Results are paths only, grouped by
tree, **every match returned** — a cap would need a "…and N more" line the transcript does not have. The client
list scrolls. An empty query returns nothing and sends no request. Cost bound: ~2,000 rows, ~3,000 files, the
document paths; measured in W2 and recorded in the ledger — if a query exceeds 300 ms on the dev world the content
arm narrows to a path regex in Mongo, still no index.

**D3 — `cms <path>` is `locate`, and an unreadable path is an absent one.** One answer for *no such path* and
*nothing you may read* — the wiki's rule (`WikiApi.excerpt`) — so the refusal line never confirms a private path.

**D4 — The read says whether you may write.** `CmsReadResult.writable` is the write gate run dry for the acting
character (`TemplateLogic`'s gate, `AccessApi.sourceWriteRefusal`, the document write gate, `false` for a wiki path,
the token gate first). The editor shows **read only** from it and stays editable: the transcript has a save attempt
refused by the server's shipped line, so the chip is a hint and the gate stays the gate.

**D5 — A folder that leads to something you hold is listed.** The content listing keeps a folder when it is an
ancestor of one of `AccessApi.heldExtents(actor)` — names only, no row readable through it. Closes the slate's
*"explorer cannot reach a nested parcel's rows"*. Folder names on the way to your own parcel are not private (they
are in your parcel's path).

**D6 — The version compare lives in each store's write funnel.** `TemplateLogic._save`, `DocumentLogic.saveImpl`
and `SourceTreeLogic.write` each take `expected?: string`, and each runs *read current → compare → write* inside
one `SerialQueue` section keyed by the path. The queue is a **module-scope const in that logic file** — the shape
`DocumentLogic` already uses twice — and a file holding one reads as *restart* to `DeployNeed`'s state check, so a
live reload can no longer drop it (W1 adds the `DeployNeed` test that proves each of the three files classifies
that way). A mismatch throws `Refusal('stale-version', {version})`; the row carries the shipped line. `CmsRoutes`
keeps answering 409 with the same body. ⚠ `SerialQueue`'s rule: never enter a section from inside one of the same
key — `mv` and `cp` take source and destination in **sorted order**, and a logic method that already holds the
section calls the inner body directly.

**D7 — Who names a version.** Doors that read and then write name what they read: the CMS editor and the MCP
(today), shell `edit` (the composer opens on a read), the Studio's three saves. `write`, `cp` and `mv` typed blind
name none — they wait their turn in the same section and land. That is the whole of *"refuses rather than
overwrites"*: a writer who read is never silently overwritten, and a writer who did not read had nothing to lose.

**D8 — The token's read gate is asked in the funnels, with `'read'`.** `AccessApi.agentRefusal('read', path)` in
`SourceTreeLogic.read`/`list` (path = `ModuleApi.moduleIdOfUrl`), `DocumentLogic.readGated`/`listGated`,
`DiagnosticLogic.rawTail`, and a content-row read door on `TemplateLogic` that `cat`/`ls` call instead of the
`Template` statics. `RecordLogic.recall` asks it with the record owner's home path (a record is its person's; a
token held to `/trade/glass` does not read its owner's whole scrollback). `query` asks it with the template path of
the place the body stands — the same extent rule the door applies by `standsWithin`. `CmsLogic` keeps its own
`agentGate(null, …)`: the door already asked `read` there, and the funnel now asks again with the same answer.

**D9 — Token work re-admits at each deferred step.** The three funnels call `AccessTokenApi.continues(claim)` when —
and only when — the claim carries an agent; a hand's continuation takes the synchronous path it takes today,
unchanged. A marked step awaits the answer and then runs or is dropped; a dropped step **cancels its own handle**
(the schedule, the coroutine, the engagement) so a recurring one does not ask again every tick. `continues` is
`admitById(mark.id, 'run')` with the refusal caught: it tells the body the `Stopped:` row for the reason
(revoked · expired; a ban — G2) and answers `false`. For a **detached async body**, which has no funnel: the mark
answers from the live `AccessToken` value `AccessTokenLogic` holds per admitted id, and `revoke` marks that value —
so the body's next gated call (any write funnel, any read funnel after D8) is refused by the mark itself, and
expiry is a clock compare inside the mark. No new static for that. The told line goes to the **body** (the
transcript: *"the character hears"*); a revoked token's own connections are already closed.

**D10 — Production fetches the reference; the Docker image builds it.** Unless W0 measures a JSON-only TypeDoc run
(`--emit none --json`) at or under 700 MB peak RSS and three minutes on a 2 GB host, the reference is built by a
CI job `build-reference` on a master push that touches `packages/server/src/**`, `typedoc.json` or
`scripts/project-author-surface.ts`, and uploaded as `reference/<sha>/author-surface.json`, keyed by
`git log --first-parent -1 --format=%H -- <those paths>`. `prepare.sh` gains step 6 (fetch if the one on disk is not
that key; non-fatal; says so in the journal). `MasterFollower`, after a merge that moves the key applies, fetches
the same way and calls `HelpApi.reproject()`; a reference not yet built is retried on later looks and never holds a
merge. The Dockerfile runs `pnpm run docs` in its build stage with the raised heap (a build host has the memory).
⚠ **For the owner's eye**, above.

**D11 — One ID, and the site map rides the reference file.** `project-author-surface.ts` emits `sitePages`: help id
→ the page's path under the site root, computed from each reflection's own TypeDoc URL (never re-derived from the
file layout by a second rule), and `site.base` / `site.wiki` from two build-time variables
(`SAXONBERG_REFERENCE_URL`, `SAXONBERG_PUBLIC_URL`). The game reads **Full reference ↗** as `site.base + sitePages[id]`;
with no base (a local world) the link is absent — a read that finds nothing skips (P3). No app setting: the address
is a fact about where the artifact was published, so it travels with the artifact.

**D12 — A subject writes its own tail.** `WikiRegistry.renderFor` renders `page.body + page.subjectTail()`, so the
tail goes through the one pipeline and the one gate. For `kind: mixin`: `<help id="mixin.X"/>`, then
`<composition kind="mixin" of="XMixin"/>`, then the site link. For `kind: composition`: the members' `<help>` blocks
in one `<columns>`-style row the article dialect already has (the build uses the shipped side-by-side markup; if none
exists, a table with one cell per member), then `<composition kind="mixin" of="A,B"/>`. Other kinds: empty. The ten
pages lose their hand-written `<composition>` line.

**D13 — A stub is a derived page, found by subject.** `WikiRegistry` keeps one subject index (`kind:ref` → page ref),
the template-subject index widened. `resolve(ref)`'s rungs become: slug → alias → *a mixin's page*: the authored
page whose subject is that mixin, else `WikiPage.stubFor(concept)` — an unsaved value whose body is the transcript's
two sentences (the invitation only when `refusalToCreate(actor)` is null) and whose subject supplies the tail. The
mixin roster is the help catalogue's (D15). `wiki edit <stub>` opens the composer on **create** with the subject
preset; nothing is stored until a person saves. `WikiApi.pageForMixin(name)` answers the ref for the client's
**About** chip and the `help mixin.X` hand-off. Kept separate from `pageAbout(path)` because a mixin name and a
template path are different key spaces and one `string` parameter would guess between them.
⚠ W0 lists every mixin whose lowercased concept is already a slug or alias of a page about something else; each is
reached by `help mixin.<X>` and its stub invitation names the subject form `wiki edit mixin:<x>`… **only if the
shipped ref grammar already reads that** — otherwise the collision is reported to the owner as a product gap, not
papered.

**D14 — `good` is re-subjected to `{kind: composition, refs: [ChattelMixin, ConcealableMixin]}`.** The page's own
prose names exactly those two (*"see the chattel … see concealable"*, `good.md:22-25`). `chattel` keeps the mixin.

**D15 — Every mixin, packs included.** The help roster adds `declaredPackMixins()`. ⚠ A pack mixin's topic is bare
(*"(no authored documentation)"*, shipped) because TypeDoc's entry point is the server alone — § *Host placement*
flag 2.

**D16 — One reading card: the `wiki` row, a singleton, keyed `wiki`.** Both read paths call
`CardApi.open(context,'wiki',{key:'wiki', payload, title})`; a second read touches the card and replaces its body
and title. The client keeps a history **per card instance** in the card store: each touch that changes the payload
pushes the entry it replaces (`{command, title}` — `wiki <handle>` or `help <id>`). **‹ Back** pops and re-sends
that command, marking the next touch as a return so it does not push. Re-sending re-runs the gate — a page deleted
or hidden since is told honestly, never shown from memory. Help links follow: relations render as `mudcmd:help <id>`
links and the body's `onCommandClick` is the shared sender. `shell.result` prose is untouched (one read, two
renderings, as today).

**D17 — The public page.** `GET /wiki/:ns/:slug`, mounted before `express.static`. The route runs a root with **no
actor** and calls `WikiApi.publicPage('/wiki/<ns>/<slug>')`; the registry renders with the null reader (ceiling 0,
appetite 0 — over-ceiling fragments are deleted before anything serializes) and returns
`{ title, path, bodyMml, lead }` (`lead` = the first sentence of the rendered text). `Mml.toHtml` turns the tree
into HTML through an allowlist: unknown tags are dropped to their text, every text node escaped, `mudcmd:wiki <ref>`
links become `/wiki/<ns>/<slug>` hrefs, every other `mudcmd:` link becomes plain text, a reference id with a
`sitePages` entry becomes an external link. The frame is a template string in the routes file: `<title>` *"<Page> —
the Saxonberg wiki"*, `og:title`, `og:description` (the lead), `og:site_name` *Saxonberg*, `og:type` *article*,
`og:url`, the footer link *"Read this in the game"* to `/`, and the guest line. Unknown → 404 with *"No wiki page at
<path>."*. A stub page answers too (it is a page). Rendered pages are held in a small in-process cache, 60 s, one
flight per path — the composers panel scans every template row, and an anonymous URL must not be able to make the
box do that per request. No rate limiter and no new setting.

**D18 — The canonical mixin order is derived, never ranked.** For a set of mixins:

1. **Constraints** — *A outside B* — from three sources, all read from source by the lint: (a) a generic bound that
   names another mixin's interface (A requires B beneath it); (b) every **semantic pair** — two factories that both
   define the same member name — whose direction and reason are stated in a `// mixin-order: outside <BMixin> --
   <reason>` marker on A's factory; (c) nothing else.
2. **Order** — a topological order of the set under those constraints; ties broken inner-to-outer by layer (kernel
   mixins beneath pack mixins) then by name.
3. A computed semantic pair with **no marker** is an error naming both files and the shared member — a new pair
   cannot arrive undeclared. A cycle among constraints is an error.
4. A stack that departs is a finding worded as the requirements word it; `// mixin-order: diverges -- <reason>` on
   the stack removes it from the count and lists it.
5. Semantic pairs are checked across the **resolved class chain** (a mixin from a base class counts); the cosmetic
   tiebreak is checked only within one stack expression (a subclass cannot reorder its base).

The six directions (majority today, and the requirements' own example for the sixth), each with its reason:

| outside | inside | reason for the marker |
|---|---|---|
| `Container` | `Slotted` | `cleanupOnDestruct`: contents leave first, each move vacating its own slot; `captureSlice` keys are independent |
| `Durable` | `Container` | `captureSlice`: condition is captured over the holder it wears on |
| `Placing` | `Container` | `placementFor`: the outer answer wins and the two bodies must stay identical |
| `Assembled` | `Placing` | `__validateComposition__`: when both rules fail, the assembly's is the one reported |
| `Moisture` | `Stackable` | `__validateComposition__`: likewise, the moisture rule reports first |
| `Soilable` | `Thermal` | `rebaseClocks`: the wash clocks rebase over the thermal log |

**D19 — W8's proof is a resolution diff.** A script (kept in `packages/server/scripts/`, run by the lint's `--diff`
mode) records, for every class in the census, *member name → the layer that defines the winning implementation*
and *the ordered list of layers defining each framework-walked static*. Reordering is correct when the first map is
unchanged for every class and the second changes only for declared pairs. Anything else is a seventh pair: declare
it or leave that stack with a divergence marker.

**D20 — Wave order.** Tokens and stores first (W1) because W2's `writable` and search stand on the unified gates.
The reference (W3) before pages (W4) because the reference block reads it. The card (W5) after pages because
`help mixin.X` hands off to a page. The public route (W6) needs W4's tail. The site (W7) needs W3's map. Mixin order
(W8) last and alone.

## ⭐⭐ Host placement

Nothing here is a state of a body or a person (the requirements' *Who carries it: none*), so P13's Avatar test has
nothing to bite on: no member is added to `Avatar`, `Character`, `Creature` or `Stuff`.

| new member | host | what it claims about the host's other composers |
|---|---|---|
| `expected?` on three write funnels | the store's own logic | every caller may name a version; none must |
| token read gate | the four read funnels | every reader through a token is bounded; a hand is untouched |
| `subjectTail`, `stubFor` | `WikiPage` (a Document value) | every page has a tail; it is empty unless the subject is a mixin or a composition |
| subject index (mixin key) | `WikiRegistry` | — |
| `writable`, `card` | the CMS read result | every read answers `writable` |
| `singleton` + fixed key | the `wiki` card row | every wiki and help read shares one card |
| history | the client card store, per instance | only the reading card pushes entries |
| `mixin-order:` marker | a mixin factory / a stack | only the outer mixin of a semantic pair, only a diverging stack |

### ⛔ P2 host flags — each a question for the owner, with the share

1. **`AgentMark.id` on every mark.** Share that uses it: every mark (100%) — each deferred step of token work reads
   it. The flag is not a quiet no; it is that the mark's own header says *"never its id"* (AccessToken.ts:56-60).
   The id is the sha256 of the secret and the token document's path; it grants nothing (`readmit` and `continues`
   are gated to `backend/` and the three funnels), and the authorship ledger was already designed to keep it
   (access-tokens.md § *The authorship record*: `{ token, id }`). **Asked: is the id on the mark acceptable?** The
   alternative is a side table from continuation to id inside `AccessTokenLogic`, which a restart or a re-find drops.
2. **A help topic for every pack mixin.** 78 pack mixin names; **0 of 78** will have a reference block with content —
   TypeDoc reads `packages/server/src` only, so each pack mixin's page shows the shipped *"(no authored
   documentation)"*, its composers panel and the invitation. That is an honest default answering *nothing to show*
   on every pack host. **Asked: accept bare pack pages for alpha, or add the packs' `src/` to TypeDoc's entry
   points** (a larger model and a longer CI job; the site then documents packs too, which the requirements do not
   mention)? The plan ships bare.
3. **`card:` on document kind rows.** 89 kind rows; **1** states it at merge (illustration), or 2 if G1 is answered
   with a law card. It is authored data on the kind's own row, the case P2's carve-out names (*empty until someone
   writes it*); flagged because the share is small enough that the owner may prefer the two commands named in
   `CmsLogic`. The plan's reason for the row: the pack that owns a kind owns its card (P25).
4. **The token read gate on `query` and `recall`.** Of the commands a token can `run`, these two read things that
   are not at a path. The plan gives each a path (the place stood in; the owner's home). Share of token `run`s it
   will ever refuse: only tokens with an extent that excludes that path — for `recall`, **every** extent-held token
   (a home is never inside `/trade/glass`). **Asked: should an extent-held token be refused `recall` outright?**
   The plan says yes (the record is everything the character heard anywhere).

## Convention conformance

Checked against the current docs, not recalled:

- **`props:`/`cast:`, Locations-not-rooms** — n/a: no place, object or NPC is touched (requirements § *Collisions*).
- **Path pattern / five axes** — new rows are platform reasons under `P/reasons/<family>/`; the composition page is
  a `wiki` content file in `wiki-starter`. No new root.
- **Module scope declares** — the three queues are `const` declarations (pure construction), the shape
  `lint:module-scope` already admits in `DocumentLogic`. No executable statement at module scope.
- **Import boundary** — `Mml.toHtml` lives in the sealed `api/mml/` subdir and is reached through `Mml`; only
  `api/mml.ts` imports it (the ESLint sealed-subdir rule). `WikiPublicRoutes` is `backend/`, calls Apis only.
- **Module categories** — value class in `lib/`, sealed-subdir pipeline function, backend routes, scripts, content
  rows, a wiki component (existing category). **No new category, no exported helper, no new `eslint-disable`.**
  The two `packages/server/scripts/` files are build tooling outside `src/mud`.
- **Verbs on objects / go through the Api** — no `XApi.verb(host)`; no new object mutator.
- **Privacy** — `AccessTokenLogic`'s live-token map is a TypeScript `private` field on a Stuff host (the proxy rule).
- **P3 refuse · skip · throw** — unreadable path → the nothing-at refusal; stale → refusal; an unknown subject kind
  in front matter → refused at install naming the file; a missing reference → the link and block are skipped and the
  shipped bare line shows; a component failure → the shipped inline error; a dropped token step → told. The follower's
  failed fetch → a journal line and a retry, never a held merge.
- **P4 no duck typing** — no `?.()`, no structural cast; packs are not imported by the kernel anywhere here.
- **P5 the model decides** — see the command layer table; ⚠ W1 *removes* two controller-side reads (`cat`, `ls`).
- **P6 persistence** — no new persisted field. The public cache, the client history, the queues and the live-token
  map are runtime only (P32 below).
- **P7 load on use** — the subject index warms when the registry is stood (as the template index does) and is kept
  by the writes that move a subject; the mixin roster is the catalogue's; no boot entry is added. `reproject` is
  called by the follower, not at boot.

**Lint gates this build must pass** (`pnpm -C packages/server lint:family`, all of it; the ones it is most likely to
meet): `lint:imports`, `lint:module-scope`, `lint:instanceable`, `lint:schema`, `lint:lib-statics`,
`lint:object-verbs`, `lint:command-views`, `lint:view-keys` (⚠ the view gains an arg — allowed keys only),
`lint:one-word`, `lint:reachability`, `lint:folders`, `lint:row-repeats`, `lint:authored-prose` (the reason rows),
`lint:data-ideas`, `lint:deploy-needs`, `lint:mixin-names`, `lint:mixin-clusters`, `lint:antipatterns`,
`lint:test-bootstrap`, the client's no-native-title gate (tooltips.md) for the new chips, and — new —
`lint:mixin-order`. ⚠ `DeployNeed`'s table is code: W3 adds the reference key's paths to what the follower reads,
and `lint:deploy-needs` plus its unit tests cover the change.

### The remaining P questions, one line each

- **P1** — § *New substrate*; every row cites the ledger.
- **P10** (metadata is a Document) — the only new vocabulary is reason rows and one key on kind rows: documents. The
  six order constraints are comments read by a gate, not an `Idea` and not a table.
- **P11** (caller branching on the destination) — `CmsController` branches on `locate`'s count to choose a payload,
  not on what a destination *is*; the three store funnels take one optional argument and no caller picks a funnel by
  inspecting a target.
- **P12** (synonyms) — `continues` vs `readmit` and `locate` vs `stat` argued in the statics table; `help id=`
  replaces `help verb=` rather than joining it.
- **P13** — § *Host placement*; no `Avatar`, no `Stuff` member.
- **P16** — § *Product gaps*. Every other line in this plan is quoted from the transcript or ships today.
- **P17** (events) — **no new event and no broadcast.** The `Stopped:` line is a message to one body. The follower
  calls `reproject` directly. The reading card rides `card-touched`, an existing envelope.
- **P18, P20** — no content line is deleted for equalling a default; no value moves off rows.
- **P19** (copied shapes) — the reference fetch copies the client bundle's shape; its reason (the box cannot build
  it) holds here, measured in W0. The module-scope queue copies `DocumentLogic`'s; its reason (outlive a re-found
  singleton) is exactly #340. The marker copies `identity-keyed-by:`; its reason (a pack needs no kernel edit) holds.
- **P21** — no class gains a cluster; `CmsLogic` *loses* one.
- **P22** (legacy shims) — none. The `help` card id is deleted with no alias; a client that still holds a help card
  after the deploy gets a closed card. The ten rewritten `<help verb>` sites are pack files; **player-written wiki
  pages** that use `verb=` exist only on a box — the wiki collection's reset rule is read in W4
  (`packages/server/src/schema/wiki.yaml`), and if it is `keep` the MR notes that such a page shows the component's
  inline error (G7) until edited. No read-back of `verb`.
- **P23** (ancestors re-governing) — D5 shows folder **names** above a held parcel and nothing else; no rule is
  inherited down. The public route reads at ceiling 0 whatever a namespace zone's holder sets, because the reader
  is null — a holder cannot raise a null reader's ceiling (`ceilingFor`, WikiRenderer.ts:298).
- **P24** (narrowest write) — the new write surface is `expected` on three existing funnels: it narrows them. The
  compare reads what it changes **inside** the same section as every other writer of that path. Who may call is
  unchanged. The live-token map is written by `admit` and `revoke` only, both already the token's sole writer.
  `lastUsedAt`'s stamp is not touched by `continues` (it asks, it does not stamp) — so no whole-record rewrite races
  a revocation.
- **P25** (code tables of things people create) — the kind → card mapping is on kind rows (flag 3). The six order
  pairs are the engine's own vocabulary *and* live at their sites; a second instance (a pack's pair) needs only a
  marker in the pack.
- **P26** (tests building paths from pieces) — the build moves no file. ⚠ It **renames a card id**: W5 greps tests
  for `'help'` as a card id (`cardId`, `opens_card`, `CARD_LABEL`) built from pieces, not only the literal.
- **P27** (integration boundary) — the CI package fetch is integration and lives in `prepare.sh` and
  `MasterFollower` (`backend/`); `HelpCatalogue` receives a file on disk and knows nothing of GitLab.
- **P28** (other producers of a state) — the state *token work is stopped* has producers revoke · expiry · ban ·
  account gone · `run` scope removed (a token cannot be re-scoped — confirmed in W1) · the nightly account wipe.
  `admitById` already orders all of them; `continues` reuses it, so no producer is missed. The state *a save is
  refused stale* has one producer, the compare.
- **P29** (data anyone can author) — the `card:` key on a kind row is a command **template the reader's own client
  sends as the reader**; it grants nothing the reader could not type, and it is shown as a button, never run on
  open. A composition subject's `refs` are mixin names checked against the roster at render; an unknown one renders
  the component's inline error. The public route renders player-written pages to anonymous readers: the allowlist
  and escaping in `Mml.toHtml` are the fence, with a test that feeds it every tag in `KNOWN_TAGS` and a body of raw
  `<script>`.
- **P30** (one connection vs the body) — the `Stopped:` line is meant for the character and goes to the body. The
  reading card and the CMS card are opened on the command's own interactive, as today. Nothing secret is sent.
- **P31** (caption or attribution) — none added. The public page shows no author.
- **P33** (private written private) — nothing private is created.

### P32 — what a restart loses

| held only in memory | after a restart | how a person meets it |
|---|---|---|
| the card set (existing) | gone; `Avatar.enter` applies the arrangement | the reading card and the CMS card are reopened by their commands (step 20) |
| the reading card's back history (client) | survives a server restart with the page open; lost on a page reload | Back is absent until there is history again. The requirements: *"lasts as long as the card"* — a reload mints a new card |
| the CMS card's open leaf and unsaved draft (existing, client) | as today | — |
| the three per-path write queues | empty; a section in flight at a planned stop either finished its write or never started it — W1 reads how the planned stop drains the ledger's queue and does the same (`SerialQueue.allSettled`), and records it here | nothing |
| the live-token map | empty; every scheduled continuation, coroutine and engagement is gone with it | token work does not resume after a restart, as today |
| `HelpCatalogue`'s index | rebuilt at boot from the file `prepare.sh` fetched | `help api` answers (steps 12, 20) |
| the wiki subject index | re-warmed when the registry is stood | nothing |
| the public page cache | empty | the first request renders |
| the follower's pending reference fetch | retried at the next look | `help api` shows the previous reference until then |

A **hot reload** (a live merge) loses less and differently: a re-found `HelpCatalogue`, `WikiRegistry` or
`AccessTokenLogic` singleton starts with empty instance state. The catalogue and the index re-warm on stand. ⚠ The
live-token map on a re-found `AccessTokenLogic` would be empty while marks still hold the old values — the marks keep
answering from the value they closed over (already revoked ones stay revoked), and a revoke after the re-find marks
only a new value. W1 closes it: `revoke` also drops the token's continuations at the funnel (the next `continues`
reads the store), so the map is an optimisation for detached bodies only, and the residue is stated in
access-tokens.md.

## Waves

Each wave ends at one commit on the build branch, staged by name, pushed. `test:near` + the touched pack's vitest +
`lint:family` gate each; the full suite runs once, at `/finalize`.

### W0 — measure, and find the collisions

Goal: replace three assumptions with numbers before anything stands on them.

1. **The reference build's footprint.** Run `typedoc --emit none --json …` and the projector under
   `/usr/bin/time -v` with `--max-old-space-size` at 700, 1024, 1536. Record peak RSS and wall time in the time
   ledger. Decide D10's arm. (Run once, in the foreground, not alongside a sibling's suite.)
2. **Stub collisions (D13).** List every mixin (kernel ∪ pack) whose lowercased concept is a slug or alias of a live
   page with a different subject, across every pack's `content/wiki/**`. Paste the list into this plan.
3. **A payload on a client-source singleton.** Confirm by test that `CardApi.open(…,'cms',{payload})` reaches the
   client on first open **and** on touch (`CardRegistry.touchState`); if a client-source card drops it, W2 extends
   the touch (one branch), recorded here.
4. **`WriteController._gateContentWrite`** — read it; record whether it is a third copy of the content gate (C2).
5. **The wiki collection's reset rule** (P22) and whether any shipped side-by-side article markup exists (D12).
6. `echo build > .build-phase`.

Acceptance: five recorded answers in this plan. Commit: `plan(cms): W0 — the reference build measured, collisions listed`.

### W1 — tokens and the stores (#339 · #340 · #341 · #350's other gate)

Implements D6–D9. Files: `K/lib/persistence/ContentVersion.ts` (+ test); `K/platform/idea/api/{TemplateLogic,
DocumentLogic,SourceTreeLogic,CmsLogic,AccessTokenLogic,AccessLogic,RecordLogic,DiagnosticLogic,MqlLogic}.ts`;
`K/api/{template,document,source-tree,access-token}.ts`; `K/lib/identity/AccessToken.ts`;
`K/api/schedule.ts`, `K/platform/idea/registry/{WorldClockRegistry,SchedulerRegistry}.ts`;
`K/platform/idea/cmd/shell/**/{Cat,Ls,Write,Cp,Mv,Edit}Controller.ts`; `K/platform/idea/api/StudioLogic.ts`;
`S/backend/CmsRoutes.ts`; `P/reasons/cms/stale-version.yaml`, `P/reasons/token/token-stopped-{revoked,expired}.yaml`;
`packages/mcp/src/Prose.ts` only if a reason code it switches on moved.

Order inside the wave: `ContentVersion` → the three funnels' compare and queues (CmsLogic's deleted in the same
commit) → the one content gate → the read gates → `continues` and the three funnels.

Acceptance (unit): two writers naming one version through **different doors** (CMS and shell `edit`) — exactly one
lands, per store; a blind `write` between a read and a versioned write makes the versioned write stale; `mv` in both
directions at once does not deadlock; `DeployNeed` reads each of the three logic files as restart; a marked
schedule, a marked coroutine step and a marked engagement completion each stop after revoke and after expiry, tell
the line once, and cancel their handle; an unmarked continuation takes the synchronous path (asserted by ordering:
two same-tick schedules still fire in arming order); `cat`, `ls`, `errors`, `recall`, `query` under a marked root
with and without `read`, inside and outside the extent; a hand is refused nothing new; a row with no live instance
and one with many are written by title through `TemplateApi` (the shell door), not only the CMS.
Commit: `build(cms W1): versions in the stores, the token's read gate in the funnels, token work re-admits`.

### W2 — the browser

Implements D1–D5 and the wording. Files: `K/api/cms.ts`, `CmsLogic.ts`, `packages/types/src/index.ts`
(`CmsSearchResult`, `CmsReadResult.writable/card`, `cmsTarget`), `S/backend/CmsRoutes.ts` (`GET /api/cms/search`,
`requireCaller`), `CmsController.ts`, `P/platform/cmd/author/cms.yaml`, `P/reasons/cms/nothing-at.yaml`,
`K/api/wiki.ts` + `WikiRegistry.sourceAt` (`ref`), the document-kind row schema + `C/**/kinds/media/illustration*.yaml`
(`card:`), `packages/client/src/components/cms/{CmsExplorer,CmsTreeNode,CmsEditor,cmsClient}.ts(x)`,
`store/cmsSlice.ts`, `components/frame/AccountMenu.tsx`, `components/cards/CardBodies.tsx` (the cms body reads its
target), `packages/mcp` untouched.

Lines shipped exactly: the placeholder *"Search names and paths…"*; *"Nothing named or pathed like "<q>"."*;
*"Select a leaf in the explorer to read it."*; the header `tree:path · read only`; **Open as card**; *"saved"* and
*"saved · reloaded"* (the content go-live's `reloadDetail` is no longer shown for a row — `reloaded` alone decides);
the menu item **CMS**. The search result groups print a tree with no match as `(none)`.

Acceptance (unit + component): search prunes by each tree's read gate and by a token's extent; `locate` folds denied
into absent; `cms` bare still opens; `writable` matches the write gate for a holder, a non-holder, a wizard on a
`.ts`, a wiki path, and a `write:content`-less token; the listing shows the ancestors of a nested held parcel and
nothing beside them. Commit: `build(cms W2): the CMS for every player — search, cms <path>, read only, open as card`.

### W3 — the reference, always

Implements D10, D11, D15. Files: `.gitlab-ci.yml` (`build-reference`; or nothing, on D10's other arm),
`deploy/dev/prepare.sh` (step 6; the shared fetch function), `Dockerfile`, `.dockerignore` (stop excluding the one
file the image now needs — the build stage produces it, so only confirm the runtime stage copies it),
`S/backend/MasterFollower.ts`, `K/lib/update/DeployNeed.ts` (the reference key's paths, read by the follower — the
need of those paths stays *nothing to apply*), `K/api/help.ts`, `HelpCatalogue.ts` (roster ∪ packs; `site` and
`sitePages` read), `packages/server/scripts/project-author-surface.ts` (+ its fixture tests),
`docs/deployment.md` is the sweep's.

Acceptance: the projector's fixture test asserts `sitePages` for a mixin, a type and an Api member; a catalogue
warmed from a surface with `site.base` null yields no reference link and logs nothing; `reproject` under a
non-`update` root throws `SecurityError`; a follow-harness unit (the `hot-reload.set` test's `tsx` fixture shape)
shows the catalogue answering a topic that exists only in the second reference file after an applied merge; the
Docker build stage produces the file (checked by building the image once, locally, if Docker is available on the
build machine — else recorded as unverified in the ledger and named on the MR).
Commit: `build(cms W3): production carries the reference — built in CI, fetched by the box, re-read after a merge`.

### W4 — a page for every mixin

Implements D12–D14. Files: `K/lib/wiki/WikiPage.ts`, `K/lib/wiki/components/{help,composition}.ts`,
`K/platform/idea/registry/WikiRegistry.ts`, `K/platform/idea/WikiRenderer.ts` only if the tail needs a stage body
change (it should not — the tail is body text), `K/platform/idea/api/PackLogic.ts` (front matter validation),
`K/platform/idea/cmd/system/wiki/Wiki{Read,Edit}Controller.ts` + `WikiControllerBase.ts` (`SUBJECT_KINDS`,
`parseSubject` for `composition:A,B`), `K/api/wiki.ts`; content: the ten pages in `C/wiki-starter/content/wiki/main/`
(tail line removed; `good.md` re-subjected), the composition page (handle: **G4**), the ten `<help verb=…/>` sites.

The reference block (`<help id="mixin.X"/>`), top to bottom, all from the one topic and its relations: the summary;
the conferred methods with signatures; the value classes those methods use (each a `mudcmd:help type.<N>` link); the
mixins it composes with (each a link to that mixin's page); the Apis that use it. For any other id it renders the
topic as the `verb` form did.

The composers panel leads with *"Composed here by N things"* (`owners.paths.length`); with a list,
*"Composed together here by N things"* / *"Nothing here composes all of these yet."*; N = 0 for one mixin keeps the
shipped row (G3). `classesComposing` takes a set and requires all.

Acceptance: `wiki chattel` → prose, block, panel, link, in that order, once each; `wiki container` (no authored
page) → the stub's two sentences for a player, the first alone for a guest; `wiki edit container` opens the composer
and a save creates a page whose subject is the mixin, after which the stub is gone; a `type.X` topic's *used by*
names mixins as links to their pages; the composition page shows two blocks and the all-of count; an unknown subject
kind in a pack file is refused at install naming the file; the frozen stage order test still passes; the 2 s
component budget holds on `Chattel` (the heaviest panel). Commit: `build(cms W4): every mixin has a page — the
reference block, stubs, composition pages`.

### W5 — one reading card

Implements D16 and the inspection click. Files: `K/lib/connection/Cards.ts` (the `help` row deleted; `wiki`
singleton), `packages/types/src/index.ts` (`CardId`), `HelpControllerBase.ts`, `Help{Topic,Api}Controller.ts`,
`WikiControllerBase.ts`, `P/platform/cmd/system/help.yaml`, `card-birth-path.test.ts`;
client `components/cards/{CardBodies,useCardFeed,InspectionBody}.tsx`, the card store slice.

The chip reads **About <Mixin>** and sends `wiki <WikiApi.pageForMixin ref>` — the ref arrives with the popover's
existing summary fetch (`GET /api/help/topic?id=mixin.<Name>` gains the page ref in its result; no new route).

Acceptance: `wiki a`, `wiki b`, Back → `a`, and the history is empty again; `help mixin.Container` and
`wiki container` produce the same card body; a link inside a help topic follows in place; a second connection's
reading card is untouched; `client-card list` prints one reading card labelled *the wiki*; the `shell.result`
filter tests for wiki and help still hold (one read, two renderings, equal). ⚠ P26: grep tests for the `help` card
id built from pieces. Commit: `build(cms W5): one reading card — the wiki and the reference, in place, with back`.

### W6 — the public page

Implements D17. Files: `K/api/mml/html.ts` (+ exhaustive tag test), `K/api/mml.ts`, `K/api/wiki.ts`,
`WikiRegistry.ts`, `S/backend/WikiPublicRoutes.ts`, `S/services/Server.ts` (mount before static).

Acceptance: an anonymous `GET /wiki/main/lambret` → 200, the title, the four `og:` tags, the footer, the guest line,
no edit control, every in-page wiki link an `/wiki/…` href; a page with a level-1 `<spoiler>` → the fragment's text
absent from the bytes (assert on the response string, never a tree — render.ts's own rule); `/wiki/main/lambert` →
404 with the line; raw `<script>` in a page body arrives escaped; two concurrent requests render once; the route
plants no actor (a test asserts `getActingAuthor()` is null inside the render).
Commit: `build(cms W6): the public wiki page — level 0, link previews, no account`.

### W7 — the site

Files: `packages/server/typedoc.json` (`navigation.includeFolders`, the folder-first grouping TypeDoc 0.28 ships;
`customCss`; `plugin`), `packages/server/scripts/typedoc-site.{mjs,css}`, `.gitlab-ci.yml` (`pages` passes the two
URL variables; stays manual). The plugin adds *"About <X> on the wiki ↗"* at the top of each mixin factory's page,
linking `site.wiki + '/wiki/main/<page ref>'` — the ref from the same roster rule as D13, computed at docs-build
time from the pack files' front matter (authored pages) and the concept name (stubs). The stylesheet uses the
client's tokens (`packages/client/src/lib/style/themes/marble.ts`, `components/ui/tokens.ts`) and faces (Spectral,
Public Sans, Newsreader, IBM Plex Mono — `styles/faces.ts:33-41`), fonts copied from `packages/client/public/fonts/`
into the site's assets by the `pages` job.

Acceptance: a local `pnpm run docs` produces a site whose navigation lists `mud/lib/<subsystem>` folders; a mixin's
page carries the wiki link; every `sitePages` value names a file that exists in `docs/api/html` (a script asserts
it — this is drive step 13's *"points at an existing site page"*). Commit: `build(cms W7): the API site — grouped by
subsystem, the client's look, linked to the wiki`.

### W8 — mixin order (last, alone)

Implements D18, D19. Independently landable: it touches no file W1–W7 touch except class files' `extends` clauses,
and it can be split to its own MR if the owner prefers (the branch point is W7's commit).

1. **W8a — the lint as a census.** `packages/server/scripts/check-mixin-order.ts` + `lint:mixin-order` in
   `package.json` + fixtures that assert the **positive** (a departing stack is found; an undeclared pair is found;
   a cycle is found). Add the six markers. Ceiling = the count it reports; its test asserts the invariant, not the
   number (lint-family § *four ways a census lies*, 2). Commit.
2. **W8b — the pin.** A unit test destructs a `Container` + `Slotted` holder in both orders and asserts the same end
   state; the resolution-diff baseline is recorded.
3. **W8c — the semantic reorders**, pair by pair, each its own commit, with its composers' tests:

   | pair (outside · inside) | stacks to turn |
   |---|---|
   | Container · Slotted | `GardenBed.ts:50`, `PlantPot.ts:47`; `TpaTerminal.ts:89` composes Slotted over a base that brings Container — a **divergence marker** with that reason (a subclass cannot reorder its base) |
   | Durable · Container | `Garment.ts:99`; via base and marked: `Hopper.ts:38`, `SugarCopper.ts:80`, `FishTrap.ts:60`, `Blowpipe.ts:34`, `AssayBench.ts:42`, `AssayKit.ts:32` unless the base can take `Durable` last (read each) |
   | Placing · Container | `Retort.ts:44`; via base: `Oven.ts:34`, `Hopper.ts:38`, `SugarCopper.ts:80` |
   | Assembled · Placing | `Vat.ts:94`, `Garment.ts:99` |
   | Moisture · Stackable | `Sheet.ts:67` |
   | Soilable · Thermal | `Creature.ts:170`; via base: `Tub.ts:19` |

   ⚠ `Creature.ts:170` is the widest class in the game. Its reorder runs the creature, vitals, thermal and
   cleanliness suites by name and the resolution diff before the commit; if the diff is not empty it takes a marker
   and the owner is told why in the MR.
4. **W8d — the cosmetic reorders**, mechanical, in batches by directory (kernel `platform/thing`, kernel other, then
   one commit per pack), each batch gated by an empty resolution diff and `tsc`. The 19 identical sets come out in
   one order each.
5. **W8e — zero.** The ceiling becomes 0; the lint's wording is the requirements'.

Acceptance: `lint:mixin-order` at 0 with every divergence marked and reasoned; resolution diff empty outside the
six pairs; drive step 19. Commit series `build(cms W8a…e): one mixin order`.

### After W8 — the exit

The blocking drive, the browser walk, the MR (READY), then review. Docs graduate at `/finalize`, not here.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| browse / search | `cms` (innate, author category) | the menu item for every player; the card's search box | the three stores | the card's REST calls | none |
| `cms <path>` | `cms` | as above | `locate` | — | `path` optional string; ⚠ tested bare and with a path — a required arg with no default fails closed and silent |
| open as card | the kind's own command | the header button, only when the read carries `card` | the kind row's `card:` / the wiki ref | the kind row is read with the document | — |
| reading card | `wiki`, `help` (innate) | links, Back, the inspection chip, the species chip | the page / the topic | `HelpApi.needs` and `WikiApi.needs` stand both singletons at boot (shipped) | unchanged |
| stub page | `wiki <mixin>`, `help mixin.<X>` | the About chip; relations in every reference block | the roster (kernel ∪ pack) + the subject index | the index warms when the registry is stood; ⚠ a cold index answers null and warms — the first `wiki container` after boot must still find the stub (test) | — |
| composition page | `wiki <handle>` | links from the member pages' *composes with*? **no** — only its own handle and search; the requirements promise no inbound link | the page file in `wiki-starter` | the pack installer's `wiki` kind | front matter validated at install |
| public page | none | the URL | `publicPage` | the route mounts in `setupRoutes`; ⚠ before `express.static`, or the SPA swallows it silently | `:ns`/`:slug` through `WikiPage.parseRef` |
| reference in production | `help api` | — | the fetched file | `prepare.sh` step 6; the follower's fetch + `reproject` | — |
| full reference link | — | the tail's link | `site.base` + `sitePages` | with the reference | absent base → no link |
| token stop | — | — | `continues` | the three funnels; ⚠ a fourth deferred funnel added later would silently skip it — W1 adds a test that enumerates every caller of `runAsContinuation` and `{acting:{continuation}}` and fails on an unlisted one | — |
| mixin order | — | `lint:family` (derived roster) | the markers | — | — |

## Acceptance-criteria coverage

| criterion | waves | drive |
|---|---|---|
| a player who holds nothing opens the CMS, browses, reads what they may | W2 (D1, D5) | 1, 2 |
| search finds a name in every tree and opens it | W2 (D2) | 3 |
| `cms <path>` lands or says where it found nothing | W2 (D3) | 4 |
| one card, links in place, back | W5 | 7, 8 |
| every mixin has a page with block, composers, site link | W3, W4 | 7, 8, 9 |
| the inspection name opens the page | W5 | 10 |
| not signed in: read by URL, level 0, previews | W6 | 11 |
| on the box, `help api` and mixin topics answer | W3 | 12, soak 1 |
| the site: grouped, styled, linked both ways | W3 (map), W7 | 13 |
| revoked/expired work stops; reads inside scope and extent; no overwrite; YAML refused off content; a row with no instance edits | W1 (+ shipped #342, #350) | 14–18 |
| one order or a reason; restored containers the same | W8 | 19 |
| (restart) | all | 20 |

Unmapped: none. Partially mapped: *"a law … also offers to open that card"* (G1) and the ban's line (G2).

## Test & gate strategy

**Unit** — per wave, listed in each wave's acceptance. Everything touching the wired runtime imports
`test-bootstrap`. The mixin-order lint has positive fixtures. `Mml.toHtml` has the exhaustive-tag and escaping tests.

**Only the drive can prove:** the menu item for a non-wizard; the read-only chip against a real gate; Back across
real card touches; the public bytes; a production-shaped boot answering `help api`; the token lines through the MCP
program; restart.

**The blocking drive** — `packages/wire/tests/cms.dirty.wire.test.ts` (dirty: it writes rows and a wiki page and
issues tokens; `DIRTY_REASON` says so) for the wire half, and `e2e/tests/cms-walk.spec.ts` for what only a browser
shows. Every step is `instant` except 15. Nothing needs a clock jump; **no span step is in the blocking drive**, so
no staged twin is owed beyond step 12 (the soak step's twin).

| # | pace | assertion | where | how it is staged |
|---|---|---|---|---|
| 1 | instant | player | walk | a fresh non-wizard character; the menu, then `cms`; the three roots' children compared with a wire `tree` call as the same character |
| 2 | instant | player | walk + wire | open `source:/lib/fire/Hob.ts`; the chip; press Save; the refusal text equals the server's |
| 3 | instant | player | walk | type `lambret`; both groups; click one |
| 4 | instant | player | wire + walk | `cms /trade/glass` (the card's target payload on the wire; the expanded node in the walk); `cms /nowhere` |
| 5 | instant | player | walk | open the wiki leaf; **Open as card**; the reading card shows Lambret |
| 6 | instant | player | wire | staging: `title` grants the author a parcel with player verbs where the realm allows, else the harness's scaffold grants it (recorded as the one staged setup in a `player` step); edit, save, `look` shows it |
| 7 | instant | player | walk | `wiki chattel`; click `type.Grade`; Back |
| 8 | instant | player | wire + walk | `help mixin.Container`; the card id and key on the wire; the stub's sentence |
| 9 | instant | player | wire | `wiki <the composition page>`; two blocks; N read from the panel equals a direct count |
| 10 | instant | player | walk | `look chest`; click the stripe; **About Container**; the card |
| 11 | instant | staged | wire | plain `fetch`; a fixture page with a level-1 spoiler written by a staged author; 404; a guest session's `wiki edit` |
| 12 | instant | staged | wire (own world) | boot a world from the box's own `prepare.sh` against a `file://` reference package (the script already takes `file://` bundles) with `packages/server/docs/api` removed first; `help api`; `help mixin.Container`. ⚠ B2: delete the package and confirm the step fails |
| 13 | instant | staged | script, run by the drive | `pnpm run docs` once (foreground, ~80 s, 6 GB heap — the one heavy step; skipped-with-a-recorded-line if the machine cannot give the heap, and then the MR says so); assert nav folders, the wiki link, every `sitePages` file exists |
| 14 | instant | staged | wire (MCP helper) | three tokens issued by `token issue`; `run cat …` each |
| 15 | **short** | staged | wire | a `do` script with a wait step started through `run`; `token revoke`; advance the clock past the wait with `testharness clock-advance` (minutes of game time, under the one-game-day refusal); the line arrives on the browser session, once; the script's later step never runs |
| 16 | instant | staged | wire | MCP `read` → shell `write` → MCP `write` naming the old version; then read back |
| 17 | instant | staged | wire | REST `read?form=yaml` on a document → 400 and the line |
| 18 | instant | player | wire | the holder edits an uncloned glass row (*saved*); clones three of a kind, edits it (*saved · reloaded*), `look`s at each |
| 19 | instant | staged | wire | a garden bed (Container + Slotted) with a plant, and a barrel (Durable + Container) with contents and wear, staged by `clone` and wizard setters; `restartWorld()`; contents, slots and condition compared field by field |
| 20 | instant | staged | wire | the same `restartWorld()`: step 6's row, a wiki page written in step 8's composer, `wiki chattel` reopens the card, `help api` answers |

Steps 19 and 20 share one restart. Wall time target: under ten minutes for the wire file, under five for the walk.
**B2:** each checkpoint is made to fail once before the drive is trusted (a wrong string, a removed file, a
non-revoked token).

**The soak drive** — `packages/wire/tests/cms.soak.dirty.wire.test.ts` (`pnpm wire:soak cms`), named on the MR for
the soak lane: step 1, `span`, staged with the follow harness — a run of code merges across simulated days, the
reference re-read after each, and the public page fetched between every one. Its staged twin is blocking step 12
plus W3's follower unit test. Never run by `/build`, review or `/finalize`.

**Suite moments:** `pnpm test` once, at `/finalize`. Between: `pnpm test:near`, `C/platform` and `C/wiki-starter`
vitest, the client's vitest for touched components, `lint:family`. W8 touches up to ~120 class files across packs:
still a review-round change — `test:near`, every touched pack's vitest, `tsc`, the resolution diff and the lints.

## Risks & opens

1. **The reference build on the box (D10)** — the owner's call on CI minutes; W0 measures first.
2. **Async re-admission reorders token work against the clock.** A marked step now runs a tick of I/O later than
   an unmarked one armed for the same instant. Unmarked work is untouched (tested by ordering). If a `do` script's
   own steps interleave wrongly, the build serializes a coroutine's steps on its own handle rather than widening
   the sync path.
3. **The six pairs are a lower bound** (the slate's own warning). D19's resolution diff is the net; a constructor
   that reads another mixin's field at build time is invisible to it — `tsc` and the composers' suites are the only
   guard there. W8 stops and marks rather than forcing a stack whose suite changes.
4. **A full-template scan per composers panel** is now reachable anonymously. The cache and single flight bound it;
   if the scan itself exceeds the 2 s component budget on the box's data, the count degrades to the shipped
   truncation note — and that is then worth a follow-on (a composers index), not a longer budget.
5. **Singleton reading card vs the log.** A player who liked two wiki cards side by side loses that. It is the
   requirements' decision (*one card*); recorded so review does not read it as a regression.
6. **`cat`/`ls` behavior for a hand** must not change when they move to the gated row read; W1 compares output for
   a non-token session before and after on three paths.
7. **build-1 lands first or second.** The only shared files are `K/lib/wiki/components/help.ts` (ours) and the
   render pipeline's stage 3 and tag table (theirs). This plan edits **no tag-policy table**; `Mml.toHtml`'s
   allowlist is its own list, tested against `KNOWN_TAGS` so a tag build-1 adds fails our test loudly instead of
   vanishing from public pages silently. Whoever merges second merges master and re-runs W4's and W6's tests.
8. **The Docker build's heap.** A self-hoster's build machine needs ~6 GB for the docs step; the Dockerfile says so
   in a comment and the step is the last in its `RUN` so a failure names itself.
9. **Stop and ask, do not guess:** any G-row; a seventh semantic pair on `Creature`; a stub collision that the ref
   grammar cannot name; W0 finding that a client-source card cannot carry a payload without a protocol change (the
   wire *cannot name a card* rule must not be bent to do it).

## Deferred seams

Each leaves as a slate line at the sweep; none is a stub in code.

- **Full-text CMS search**, and whether the four searches are one → [cms-slate](../slates/platform/cms-slate.md).
- **Versions as history** (the op-log), a reload action on a stale save, the editor's YAML form → cms-slate.
- **A shared tag-to-element table for the two MML renderers** → api-normalization-slate Part 8 (C6).
- **Pack mixins in the reference** (TypeDoc over packs' `src/`) → [api-docs-slate](../slates/platform/api-docs-slate.md),
  pending flag 2.
- **A composers index** (the panel's scan as a kept projection) → [wiki-slate](../slates/platform/wiki-slate.md).
- **The read deep-link intent** (open a public page inside the client) → [deep-links-slate](../slates/client/deep-links-slate.md).
- **A rate limit on the public route** → wiki-content-slate § *Later — the public route* (the cache ships; the limiter
  does not).
- **Naming the 19 repeated stacks as bases** (*name the rung*) → [mixin-order-slate](../slates/tech-debt/mixin-order-slate.md),
  which keeps that one line and drops the rest as built.
- **The engine-held jurisdiction bound for `run`** (acts at a distance) → unchanged, access-tokens.md § *What it does
  not do*.
- **The help REST routes' public face** → help-slate Wave 3.

## Critical files

Read first, in this order:

1. `docs/requirements/cms-requirements.md` — the transcript is the contract; every line ships word for word (B5).
2. `docs/slates/platform/cms-slate.md` § *Rulings*, § *Reuse ledger*; `docs/slates/tech-debt/mixin-order-slate.md`.
3. `docs/review-questions.md` (B1–B5), `CLAUDE.md` § *Module Categories*, § *The lint family*, § *Worktrees*.
4. `docs/subsystems/{cms,wiki,help,access-tokens,card-surface,live-ops,mixins}.md`.
5. Server: `K/platform/idea/api/{CmsLogic,TemplateLogic,DocumentLogic,SourceTreeLogic,AccessTokenLogic}.ts`;
   `K/api/{cms,wiki,help,access-token,schedule,execution-context}.ts`; `K/lib/SerialQueue.ts`;
   `K/lib/identity/AccessToken.ts`; `K/lib/connection/Cards.ts`; `K/platform/idea/registry/{WikiRegistry,
   CardRegistry,WorldClockRegistry,SchedulerRegistry}.ts`; `K/platform/idea/catalogue/HelpCatalogue.ts`;
   `K/lib/wiki/{WikiPage,render}.ts`, `K/lib/wiki/components/{help,composition}.ts`; `K/lib/update/DeployNeed.ts`;
   `S/backend/{CmsRoutes,HelpRoutes,MasterFollower}.ts`, `S/services/{Server,MaintenanceListener}.ts`.
6. Client: `packages/client/src/components/cms/*`, `components/cards/{CardBodies,InspectionBody,useCardFeed}.tsx`,
   `components/frame/AccountMenu.tsx`, `store/cmsSlice.ts`.
7. Build and box: `packages/server/typedoc.json`, `packages/server/scripts/{project-author-surface,
   check-mixin-clusters,check-identity-mints,pack-roots}.ts`, `.gitlab-ci.yml` (`pages`, `build-client`),
   `deploy/dev/prepare.sh`, `Dockerfile`.
8. Harness: `packages/wire/tests/{mcp.dirty,access-token-run.dirty}.wire.test.ts`,
   `packages/wire/src/harness/{world,follow}.ts`, `e2e/tests/archive-walk.spec.ts` (a recent walk's shape).
9. The planning census script for W8, to re-run rather than rewrite — it lives in the planner's scratchpad and is
   **not** in the repo: W8a's lint supersedes it. Its method is the slate's § *The census* plus: a stack is a nested
   chain of `*Mixin(` calls in an `extends` clause or a `const` initializer, read by the TypeScript AST.

## Time to merge (updated 2026-12-21 13:10 — plan time; no build has run)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| owner: G1–G7, the four P2 flags, D10 | — | — | owner's time |
| W0 | owner's D10 answer not needed to measure | 30 min | one docs run ≈ 80 s ×3 + greps — unmeasured here |
| W1 | W0 | — | no basis yet; the largest server wave |
| W2 | W1 | — | no basis yet |
| W3 | W0 (D10's arm) | — | no basis yet |
| W4 · W5 · W6 · W7 | W3 / W4 / W4 / W3 | — | no basis yet |
| W8a–e | W7 | — | no basis yet; ~120 class files, batched |
| blocking drive · walk | code-complete | 10 · 5 min target | the plan's target, not a measurement |
| `lint:family` · suite (at `/finalize`) | — | 10 · 45 min | the build skill's table |

→ no bottom line yet: every wave estimate is without a basis until W0 and W1 report their own timings. Risks that add
time: D10's other arm (a prepare-side build) adds a wave's worth to W3; a non-empty resolution diff on `Creature`
adds a review conversation to W8.

## Drive record

*(appended at build time)* — the blocking drive's output and what it found; the soak drive is
`packages/wire/tests/cms.soak.dirty.wire.test.ts`.
