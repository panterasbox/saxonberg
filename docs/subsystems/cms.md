# CMS — content-authoring surface

The CMS is the **author → save → live** loop over the content the game
already runs on: a browsable explorer over the two trees the engine reads
(Mongo-backed **templates** and the **source** filesystem), a code editor,
and a save that validates server-side, persists to the right backend, and
makes the change live without a restart.

This is the **first build** of the CMS / authoring tools
([cms-slate.md](../slates/platform/cms-slate.md), Wave 1) — the "start with
the code editor" front half, built against the backend that already exists
(`SourceTreeApi`, `TemplateApi`, `HotReloadApi`, `AccessApi`). ⭐ Since
the alpha CMS build (2026-12, *§ Browsing*) it is **for every player** —
every player is an author: the menu item **CMS** shows to everyone, and
what each act may read or touch is decided per path by the server, by
title; only writing a code file asks for the wizard axis (the wizard-axis
cleanup, 2026-11-05; it shipped wizard-tier). The lease model, content editors, history, git, the
LSP, and the law==code review gate are **deferred** — see *Deferral
boundary* below. Since the MCP build every read carries a **version** and
every write names one (*§ Versions*), and a personal access token is the
second way in beside the session (*§ The attribution bridge*;
[access-tokens.md](./access-tokens.md)).

## Shape at a glance

- **Surface** — three CARDS (`cms` · `git` · `studio`) in the play
  client's one feed, each opened by its verb in `build` mode (see *§ The
  CMS is a CARD*; the `?surface=cms` second tab is gone). CMS data is
  **REST-only**: no CMS WebSocket message exists.
- **Transport** — REST for CMS data (reusing express-session, or a bearer
  access token); every request pays the **`runRoot` attribution bridge** so
  the op is attributed to the acting player. No GraphQL.
- **Server surface** — a thin gated `CmsApi` → `CmsLogic` singleton
  forwarding to the four existing Apis; it reimplements none of them.
- **Editor** — Monaco, lazy-loaded into its own Vite chunk (only the editor
  mode pays the bundle), with stock TS/JSON/YAML support.

## The unified-tree projection

Three backends, one navigation model:

- **`content`** — `Template` docs in the `domain` collection (you edit
  `data`), via `TemplateApi`.
- **`source`** — sandboxed files via `SourceTreeApi`, **rooted at the
  mudlib** (`packages/server/src/mud`). Authors edit game content, not
  client/build scaffolding, so the source root is mud — not the monorepo —
  and colocated **`__tests__` folders are hidden** from the tree. Source
  paths are mud-relative (`/api/cms.ts`, not `/server/src/mud/api/cms.ts`),
  and `..` that climbs out of mud throws (mud is a hard boundary, enforced
  in `CmsLogic` via `sourceAbs`, on top of the `SourceTreeApi` sandbox).
- **`document`** — the path-addressed **document store** (`StoredDocument`
  in the `documents` collection) via `DocumentApi` — the generic
  owner-claimed JSON tree ([document-store.md](./document-store.md)). Each
  record carries a **`kind`** that drives the editor treatment: a script
  (`msh`) is a plain-text code leaf (its write funnels through
  `ScriptApi.saveScript` — the script chokepoint: gate + provenance + AST
  go-live); any other kind is its `data` pretty-printed as JSON. What you
  edit is the body; the kind, the owner and the address are the record's,
  and the interface holds them (*§ A new document*).

A **node ref** is `{ backend: 'content' | 'source' | 'document'; path }`.
`path` is the canonical identifier *within that backend* (a template path
`/platform/agent/Avatar/foo` for content; a mud-relative path `/api/cms.ts` for
source; a store path `/home/<player>/scripts/<name>` for document).
**There is no merged namespace** — the unified-ness is that one `CmsApi`
and one explorer drive all three, discriminated by `backend`. The explorer
shows three fixed roots ("content" / "source" / "documents"); a synthetic
merged root was deliberately avoided (it would invent a namespace the
backends don't share and complicate write-dispatch).

A **leaf** carries an editable body: in content, a non-Zone template (its
`data`); in source, a file. A **folder** has children and no body: a Zone
template, or a directory. The folder/leaf split rides
`ZoneApi.isFolderClass(tpl.class)` for content and `isDir`/`isFile` for
source.

For **content**, `listTree` also **synthesizes namespace folders** for
intermediate path segments that have no template doc of their own —
`/obj` and `/lib` are browsable even though only `/platform/<branch>/X` / `/lib/Y`
templates exist. Without this most engine content is unreachable from the
root (the `domain` collection has templates at `/platform/agent/Avatar/<id>`,
`/lib/lounge/...` etc., but no literal `/obj` or `/lib` doc). A child is a
real template at depth+1, or a synthetic folder implied by deeper
descendants; entries sort folders-first, then alphabetically.

A **document** folder is read one level at a time (sweep-2 Q5): its own
documents (`DocumentApi.documentsIn`) and the names of its folders
(`foldersUnder`, a skip-scan), never the tree beneath it.

### A new document

A new document's kind is said by whoever makes it, never read off its
folder. In a folder you may save in, the explorer shows **New document**:
one form with **Folder** (this one until you type another), **Name** and
**Kind**, and its button works only when all three are filled. The picker's
list is `GET /api/cms/kinds`: a script (`msh`), then every kind whose
declaration says `authored: true`, which today is `text` alone
([document-store.md](./document-store.md)). An open document shows its kind
and its owner on a line beside the body, read-only.

A write carries `kind` for a document that does not exist yet, in the
browser, over REST and from the MCP `write` alike. Without one, or with one
a person may not make, nothing is saved and the answer lists the kinds:
*Nothing was saved: say what kind of document it is. You can make: msh,
text.* Naming another kind for a document that exists is refused too
(*Nothing was saved: this is a recipe, and the write says reason.*), and
`kind` on a content row or a source file is a bad request.

## `CmsApi` / `CmsLogic`

`CmsApi` (`mud/api/cms.ts`) is a thin, security-gated forwarding shell —
the structural twin of `source-tree.ts`. Four statics, each forwarding 1:1
to the hot-reloadable `CmsLogic` singleton at `/platform/idea/api/cms` (reached
synchronously via `StuffApi.singletonSync`):

```
listTree(backend, path)                     → CmsTreeListing  // immediate children; a row's or a document's version (not a source file's, #342)
read(backend, path, form?)                  → CmsReadResult   // a leaf's body + language + version + writable + card
stat(backend, path)                         → CmsStatResult   // existence/kind probe + version
write(backend, path, body, version, form?, kind?) → CmsWriteResult  // compare, gate, go-live; the new version; `kind` for a new document
documentKinds()                             → CmsDocumentKind[] // the kinds of document a person may make
search(query)                               → CmsSearchResult // names and paths in all three trees, each pruned by its read rule
locate(path?)                               → CmsLocated      // which trees hold a path the reader may read (`cms <path>`)
readableRows(rows)  · readableClasses(cls)  → string[]        // the wiki's composers panel only (gated to WikiRegistry)
```

**There is no `actor` parameter — by design (the anti-spoof property).**
The acting principal is resolved *inside* `CmsLogic` from the execution
context (`ExecutionContextApi.getActingAuthor`): the command-frame giver on
the in-game path, or the `tagActingAuthor` stamp a backend boundary planted
on the REST path. A caller who holds a reference to a privileged Avatar
(via MQL / `findByTemplatePath` / `self`) **cannot** substitute it for the
gate's subject, because there is no argument to pass it through — exactly
the provenance/standing rule (*derive from context, never trust the call
argument*). A context with no derivable actor → `null` → every gate fails
closed. **All cross-backend dispatch lives in `CmsLogic`**, never in the
REST handlers. ⭐ `CmsLogic` keeps no content write gate and no version
compare of its own (cms W1): a content write goes through
`TemplateApi.writeTemplate` (the shell's `edit -c` door, the content tree's
one gate, asked dry first by `TemplateApi.mayWrite`), and each tree's write
funnel compares the version. Every
public `CmsLogic` method carries `@CallSecurity(FromModule('/api/cms#CmsApi'))`:
anything that grabs the singleton and calls it other than through `CmsApi`
gets `SecurityError`.

The wire types (`Cms*`) live in `@saxonberg/types`. The one
application-level error, **`CmsError`** (with a `code: 'denied' |
'not-found' | 'invalid'`), is exported from `mud/api/cms.ts` itself — homed
with the surface that throws it, no separate `lib/cms/` module. Sandbox
escapes stay the existing `SourceTreeSandboxError`.

## REST data API + the WS split

Seven routes, mounted by `CmsRoutes.setup(app)` in `Server.setupRoutes()`
after the session/passport middleware and before the SPA catch-all:

```
GET  /api/cms/tree?backend=&path=   → CmsApi.listTree
GET  /api/cms/read?backend=&path=   → CmsApi.read
GET  /api/cms/stat?backend=&path=   → CmsApi.stat
GET  /api/cms/search?q=             → CmsApi.search
GET  /api/cms/kinds                 → CmsApi.documentKinds
POST /api/cms/write                 → CmsApi.write   (CSRF-protected)
GET  /api/cms/csrf                  → mint a double-submit token
GET  /api/cms/diagnostics           → DiagnosticApi.list  (diagnostics.md § Reader B)
```

Each route binds **1:1 to a gated `CmsApi` op through the bridge**. **No
authz lives in the route layer** — it validates payload shape, calls the
bridge, and maps the thrown errors onto HTTP status via `sendCmsError`
(`CmsError.code` → 403/404/400/409, a `Refusal` → 403 with its row's words
as `message`, `SourceTreeSandboxError` → 400, else 500). A write with no
`version` is a 400, never a silent overwrite.

The six data routes are **`AuthMiddleware.requireCaller`**: a session
cookie, or `Authorization: Bearer <secret>` (a personal access token). A
bearer header that does not admit is a 401 and never falls through to the
cookie; a GET asks the token's `read` scope at the door. `/api/cms/csrf`
stays session-only.
This is the governing property: *any transport is just another entry path
to the same gated core op*, so REST adds no new authorization surface.

**No GraphQL** — an open-query graph would force re-authorization at every
field; discrete named REST routes map 1:1 to coarse gated ops, which fits
the access model.

**CSRF** — a session's writes require a double-submit token: the client
fetches `/api/cms/csrf` once (stored in `req.session.cmsCsrf`) and echoes it
in the `X-CMS-CSRF` header on every write. A bearer write needs none (no
cookie rides it, so there is nothing to forge).

**The WS split.** This build adds **no new WebSocket message**. CMS data is
REST-only; the CMS tab opens no socket. The author→save→live loop still
works live: an author with the **game tab** open observes a content
save's effect there because the go-live step mutates the live world that
tab already renders via its existing MQL subscriptions. A CMS-tab WS channel
(live tree/file deltas, cross-tab "someone edited X", SharedWorker
coherence) is deferred; the REST 1:1-to-gated-op shape reserves room for a
future `cms-delta` frame to bind the same `CmsApi` ops without rework.

## The attribution bridge

`CmsSession.runAsSessionPlayer(req, method, fn)` (`backend/CmsSession.ts`)
is the single reusable "run-as-session-player" wrapper. A REST request
arrives *outside* the command pipeline, so it lacks the execution root the
WS command path establishes. The bridge supplies it:

1. **Resolve the acting Avatar.** The session carries a *userId*; a `User`
   owns `playerIds[]`; the in-world Avatar is the already-loaded clone for
   one of those slots (`PlayerApi.findAvatarByPlayerId`). Anonymous-guest
   principals, missing users, and sessions with **no loaded Avatar** resolve
   to `null`.
2. **Run inside `ExecutionContextApi.runRoot(Backend, method, fn)`** so
   every downstream `@CallSecurity` gate resolves against a well-defined
   Root frame, and any event fired during the op (e.g. during
   `restoreFromTemplate`) carries provenance.

This is the same mechanism `Backend.processUserMessage` uses for WS and
`ScheduleApi` uses for deferred work; the bridge lives in `backend/` because
only `backend/**` may push call frames (so only a backend boundary can
stamp `tagActingAuthor`). The stamp is the **single channel** by which a
REST op learns who is acting — feeding both the access gates and provenance
attribution via `getActingAuthor`. A `null` actor (no in-world Avatar) fails
closed → **CMS ops require an in-world Avatar** (a CMS tab with no game tab
in-world is denied — correct: you must be in-world to author).

⭐ **The token arm** (the MCP build, D3). With a bearer token the bridge
resolves **the token's own character** — one character, not any slot of the
account — and it must already be loaded: the MCP program logs it in over a
game connection when it starts (⚖ *you must be logged in to do anything*).
The root it runs is **marked** with the token (`AgentMark`: name, id, scopes,
extent), which `AccessApi.agentRefusal` reads first in every op and the
authorship record keeps. A token for character B never acts as the same
account's loaded character A. See [access-tokens.md](./access-tokens.md).

## Gating

Server-authoritative, on the **context-derived** actor (never a passed
value — see *§ `CmsApi` / `CmsLogic`*). Reading source is **open**;
writing it asks the one source-write predicate every source-tree writer
asks (`AccessApi.sourceWriteRefusal`); content is **per-path** — there
is no author tier (content-packs wave 3; [access.md](./access.md)):

| Op | Gate (subject = `getActingAuthor()`) |
|---|---|
| Source read / list / stat | **open** — any signed-in avatar (reading code is not authoring it; the backend is sandboxed to the mud root) |
| Document read / list | ⭐ **`AccessApi.mayRead(path)`** — the document store's one read rule, the same `cat` and `ls` meet (privacy-holes; [document-store.md § The read gate](./document-store.md)). A null actor reads nothing. The listing is `DocumentApi.list` (already the reader's) plus every folder from `foldersUnder` — folder names are never private. ⚠ `mayRead` knows no kinds, so a catalogued document inside a private branch reads by `cat` and is refused here |
| Wiki pages (document tree) | ⭐ `/wiki` and below are the wiki's own store, shown by path through `WikiApi.listingAt` / `sourceAt` (paths D14): namespaces, then pages, a page's markdown source redacted to the reader's ceiling. **Read-only** (G8): a write is refused naming `wiki edit` ([wiki.md § The CMS](./wiki.md)) |
| Template read / stat | **`canRead(actor, path)`** (module-private; the template backend only) — the actor's own `/home/<key>` subtree, **or** `AccessApi.canAtPath(actor, 'read', path)` (title over the covering extent — a held parcel, or the seat-held platform for the executive's head and staff), **or** a path whose covering zone's `protection` field is `anyone` (the wiki floor) |
| Template list | the listing is **pruned** to the entries `canRead` admits — a child the actor cannot read is not shown, so a non-holder's tree is `/wiki` and their home, the founder's is `/obj`, `/cmd`, … |
| Source write | `AccessApi.sourceWriteRefusal(actor, path)` — a code file (`.ts`, `.js`, …): `isWizard` **and** `can('write', resolveSourceFolderZone(path))`; anything else (a pack's content YAML): title only |
| Content write | ⭐ the content tree's ONE gate, `TemplateLogic._mayWrite` (#350, cms W1): a row that IS one live Zone asks `canMutateZone`; every other row asks title over **its own path** (`canAtPath(…, 'write-template', path)`) — never a live instance's `can()`, which resolves title at the instance's zone root (cms /finalize) |

Through an access token, **`AccessApi.agentRefusal(need, path)` runs first**
in every op, and the store's own read funnels ask it again with `read` (cms
D8, [access-tokens.md](./access-tokens.md)): a read needs the path inside the token's extent, a write also
needs the tree's write scope (`write:content` · `write:document` ·
`write:source`). The gates above run after it, unchanged — a token only
narrows.

A `null` (unattributable) context fails every gate closed. Denials surface
as `CmsError('denied')` → HTTP 403 → an inline error in the editor, never a
silent no-op.

⭐ **`/home` names your own home and no other** (owner, cms /finalize) — in
every tree, superseding for the CMS the documents' *every folder is named*:
the `/home` listing keeps the reader's own home only, and the search drops
every `/home/<other>/…` path from all three arms, even one the reader could
read by another rule (a title, a public document). A character's home is
not named to anybody else here.

⭐ **A guest has no CMS** (cms D1): every door — `cms`, `GET /api/cms/*` —
answers the `cms/needs-character` row, *"Browsing the game needs a
character. Make one and it is yours to read."* (a guest is no actor, or an
avatar whose `getIsGuest()`).

`/auth/status` still carries a top-level **`isWizard`** boolean (read via
`AccessApi.isWizard`); the Studio's warning banner reads it. It no longer
hides the CMS launcher — the menu item shows to everyone (cms D1).

## Browsing (the alpha CMS)

The cms build (2026-12, `45f5dd2c01`…`f37ff9639b`) turned the editor into a
**browser of the three trees** for every player. Each read is decided at the
server's gated funnel before anything leaves it (ruling 14) — nothing is
hidden after the fact in the client.

- **Search** (`CmsApi.search`, cms D2) — **names and paths**, never text, in
  all three trees side by side, case ignored, no minimum length. Each arm keeps
  only what its tree's read rule admits and what a token's extent reaches: the
  content arm asks the store by path infix (`Template.findByPathInfix`) and
  then the content read rule through one memoized reader (`contentReader` —
  the open floor, the reader's home, a mark, then title asked once per
  covering parcel **and** folder); the source arm walks names only; the
  documents arm is the store's own gated path match
  (`DocumentApi.listMatching`, `mayRead` on each match, secret kinds never)
  plus the wiki's listing. Measured inside D2's 300 ms for ordinary queries
  (lambret 106–120 ms); a one-letter query takes seconds. The client sends
  250 ms after typing stops or on Enter; results sit above the tree, a tree
  with no match prints `(none)`, a click reveals the node.
- **`cms [<path>]`** — `CmsApi.locate` answers which trees hold the path
  *readably* (denied folds into absent, so it never confirms a private
  path); one tree opens the card there (a `cmsTarget` payload on the
  client-source card — `CardRegistry.resolveInto` carries it on open and on
  touch, and deletes it when absent); several open it on a search; none is
  the `cms/nothing-at` row (*"Nothing at /nowhere in content, source or
  documents."*).
- **`writable` and `card` on a read** — `writable` asks each tree's write
  gate dry (the token's write scope first), so the header's **read only**
  chip says what a save would say. `card` is `CardApi.openerFor(kind, path,
  fields)`: which card opens a document kind is said by **the card**
  (`opensKinds` on its catalogue row — `wiki` for a page and a law,
  `illustration` for an illustration, whose command takes the document's
  `depicts`), never by the kind row; the header shows **Open as card**,
  which sends that command. ⚠ A pack's document kind cannot name a card —
  cards are kernel code (api-normalization-slate Part 8).
- **The listing** names the ancestors of a nested parcel the reader holds
  (cms D5: `leadsToHeld` — names only; a read still asks the rule).
- **The wiki's composers panel** asks two gated reads here
  (`readableRows`, `readableClasses`, callable from `WikiRegistry` only):
  a listed row passes the content read rule for the reader, and a class
  whose source lies under a character's home is named to that character
  alone; nobody acting (the public page) gets the open floor only. The
  count stays total — a count names nobody ([wiki.md](./wiki.md)).

## Versions

Every read returns a **version** (`read`, `stat`, and each row or document
leaf of `listTree`), and every write names the version it read (the MCP build,
D8). ⭐ A **source** listing carries no version (#342): a version is the bytes'
fingerprint, and reading every file to list a folder made a large folder slow;
`read` and `stat` report it, where the bytes are already in hand.
A version is a fingerprint, never a counter: the first 12 hex of a sha256
over the stored thing — a row's raw `class`, `extends`, `abstract` and `data`,
a document's `{ kind, data }`, a file's bytes — in sorted-key JSON. Nothing
is stored. `new` (`CMS_ABSENT_VERSION`) is the version of a path with
nothing there.

`write` runs the read gate first (a stale refusal never shows a version to
someone who cannot read), then hands the version to the tree's own write
funnel. ⭐ **The compare lives in the store, not the CMS** (cms D6):
`TemplateLogic`, `DocumentLogic` and `SourceTreeLogic` each take an optional
`expected` version and run *read current → compare → write* inside one
`SerialQueue` section keyed by the path. The documents' line stands on
`StoredDocument` with every other write at a path (document-store.md § Two
lines); the other two are module-scope queues, so a re-found logic singleton
keeps them (#340). Each of the three files reads as restart to a live apply. Two writers naming one version cannot both land, **whichever door
each came through** (the CMS, the MCP, `edit` with its payload `version`, a
script save). A write by a door that names none waits its turn and lands
(cms D7: `cp`, `mv`, `mkdir`, a blind `edit`), and moves the fingerprint, so a
versioned writer after it is caught; `mv` and `cp` hold both ends in sorted
order. The Studio's create names `new`. The version is the stored thing's own
(`Template.getVersion`, `StoredDocument.getVersion`, a `ContentVersion` over
a file's bytes). A stale write is refused `stale-version` (the reason row
`reasons/cms/stale-version.yaml`) with the current version → 409, worded
*"Not saved: changed since you read it (now version 9c41d07e). Read it
again."* — the same line for the editor, a token, the MCP and `edit`.

⭐ **A planned stop drains the queues** (cms P32): `AppBootstrap.shutdown`
awaits `TemplateApi`/`DocumentApi`/`SourceTreeApi.settleWrites` (gated to
the null-target system root) just before the stop row, so a write already
in its section lands before the process exits.

The editor keeps the read's version, sends it, adopts the result's (the
funnel's answer, never a second read), and shows the stale refusal inline.
It has no reload button: reopen the file.

### The YAML row form

`form: 'yaml'` on `read` and `write` (content only — asked of the document or
source backend it is refused as `invalid`, 400, never silently ignored, #342) is the row **as an author
writes it**: `class`, `extends`, `abstract` and `data`, and nothing else.
Both forms report one version. A YAML write replaces an existing row through
the same gate and `saveTemplate`; at the absent version it **creates** the
row through `TemplateApi.writeTemplate`, the shell's `write -c` door, under
that door's own title gate. Naming a `class` meets the shipped code-trust
gate ([access.md](./access.md)); a `class` that does not load is refused
`invalid` (*there is no class …*) before anything is saved, as a dangling
`extends:` is — saved, it would go live as a place nobody can enter. The
JSON form edits `data` only and cannot
create. A body that does not parse, or a `TemplateError`, is a 400
`invalid`. The editor still uses the JSON form; the MCP uses YAML.

## Save go-live (template vs source)

Save is authoritative: the server re-validates and persists, then runs a
per-backend go-live step. The two backends diverge because **templates are
Mongo docs, not files**, and `HotReloadApi.reload` reads a *filesystem
path*:

- **Source** → `HotReloadApi.reload(absPath)` (literal). New clones pick up
  the new class. A reload failure (compile error) leaves the file persisted
  but **not live** — the result reports `reloaded: false` with the error,
  rather than 500-ing.
- **Content** → re-hydrate **every** live clone at the path via
  `TemplateApi.restoreFromTemplate` (`StuffApi.findAllByTemplatePath` —
  *all*, not the throws-on-many `findByTemplatePath`). `saveTemplate`
  persists the new `data`; re-hydrating makes it observable in the running
  world. The editor edits `data` only, so the template's `class` /
  round-trip unchanged. ⭐ `templateMeta.fill` says what will actually
  fill an instance of the row in — the question the dropped
  `hydratorClass` looked like it answered and did not.

## Client surface

The CMS opens as the `cms` card in the `build` cockpit mode (see *§ The
CMS is a CARD*; the `?surface=cms` full-screen tab is gone). The account
menu's **CMS** item (every signed-in player — cms D1; a guest's opens to the
needs-character line) sends `cockpit mode build` over the game socket —
command-bus primacy, not a takeover tab. ⭐ The card opens **two columns
wide** (its catalogue row declares `span: 2`; [card-surface.md](./card-surface.md)),
and the editor's header wraps so the path and the **read only** chip read
whole.

- **Explorer** (`CmsExplorer` + `CmsTreeNode`) — the search box (*"Search
  names and paths…"*) on top of three fixed roots; folders lazy-expand via
  `listTree` (children cached per node); leaves open via `read`; nothing
  open reads *"Select a leaf in the explorer to read it."* Themed via
  `tokens`.
- **Editor** (`CmsEditor` + `MonacoLazy` → `MonacoInner`) — Monaco wrapped
  in `React.lazy` + `Suspense`, so it code-splits into its own Vite chunk
  loaded **only when the editor first mounts** (the main bundle is
  unchanged). `monaco-editor` is bundled **locally** (not the
  `@monaco-editor/react` default CDN fetch) via `loader.config`, with
  Vite-native worker imports for the stock TS/JSON language services. Save
  is dirty-gated; the go-live note (or the "not live" reload error) surfaces
  inline.
- **Store** — a `cms` slice in the single Zustand store owns its async REST
  IO directly (REST-only, so unlike the WS-handler-registry slices); node
  key is `${backend}:${path}`. A save adopts the draft as the new persisted
  baseline.

## Deferral boundary

What this build does **not** do, and where it lands:

- **Lease-scoped trees, group-managed content, op-log
  (`domain_history`) template versioning** → the access slate
  ([access-slate.md](../slates/platform/access-slate.md)). Since then the
  per-path parcel-title gate + the pruned listing shipped (*§ Gating*) and
  the holodeck shipped as the sandbox door (*§ "Test in holodeck"*,
  [sandbox.md](./sandbox.md)); the CMS still writes HEAD directly — **no
  history**. The eventual group-managed exemplar is the lounge / EU.
- **Engine-typed IntelliSense, the LSP, the VS Code extension** → the
  authoring-intelligence slate
  ([authoring-intelligence-slate.md](../slates/platform/authoring-intelligence-slate.md)).
  Monaco ships with stock language support only.
- **Content editors** (schema-driven room/zone forms) → Wave 3 of the slate.
  The *generic* schema-driven form, the widget registry and the
  reference-picker shipped as the Studio ([studio.md](./studio.md)); the
  per-type room / zone editors and the zone map remain.
- **The law==code / forums-review publish gate** — change-centric review
  riding the forums argument-map ([forums.md](forums.md); see the slate's
  *The review gate* section) → a later wave; it gates *publish*, which
  presupposes a changeset model not built here.
- **Drafts / staging / changeset overlay + atomic publish** → later (depends
  on the versioning/changeset model).
- **Git** → shipped as the in-runtime VCS ([git-workflow.md](./git-workflow.md)):
  snapshot-and-push from the box's own working tree, never
  clone→edit→push (the source-agnostic review model remains the VCS
  spine).
- **Anon read-only** → the CMS stays closed to anyone without a character
  (*§ Gating*). The one anonymous read that shipped is the wiki's **public
  page** (`/wiki/<ns>/<page>`, level 0; [wiki.md](./wiki.md)) — its own
  gate decision, never the CMS's trees.
- **Full-text search**, whether the four searches (CMS, `wiki search`,
  `help`, MQL) are one, **versions as history** (the op-log), a reload action
  on a stale save and the editor's YAML form → the
  [cms-slate](../slates/platform/cms-slate.md).
- **Cross-tab live-state sync** (SharedWorker / BroadcastChannel) → later.

**Forward constraint (decision A):** the eventual review/versioning model is
**storage-agnostic** — git stays the code backend, Mongo+op-log the template
backend, one uniform changeset/publish workflow over both. Later work should
not entangle the review model with a specific store.

## History

- **Go-live diverged from the requirement's literal wording.** The
  requirement said "save → `HotReloadApi.reload`"; in practice `reload`
  applies only to source files (it reads a filesystem path). Templates go
  live by re-hydrating their live clones — the correct, behavior-equivalent
  mechanism.
- **`isWizard` landed top-level on `/auth/status`, not on its `player`
  payload** — that route doesn't populate `player` today (the WS
  connection-established path does), so a top-level flag was the minimal
  in-grain choice.
- **Monaco is bundled locally, not from its default CDN** — so the editor
  chunk is self-contained and Vite-code-split, with the language workers
  imported Vite-natively.

- **Privacy holes** (`6a8386634f..HEAD`, 2026-12) — the document backend
  reads by `AccessApi.mayRead`; `canRead` (which admitted the executive's
  staff to every home through the `/home` extent's title) now serves only
  the template backend.
- **The alpha CMS** (`8164a604a7`…`f37ff9639b`, 2026-12-21/22) — every
  player browses; search, `cms <path>`, `writable`/`card` on a read; the
  version compare moved out of `CmsLogic` into each store's write funnel
  (W1: two doors naming one version cannot both land); the content tree's
  one write gate is `TemplateLogic._mayWrite` — a non-Zone row asks title
  over **its own path** (`canAtPath(…, 'write-template', path)`), never one
  live instance's `can()`, which resolved title at the instance's zone root
  (a sub-parcel holder was refused their own row; /finalize `6141742946`);
  `/home` names only your own. Search shipped at 0.3–57 s and was brought
  inside D2 by the memoized reader and the store's path match (W2b).

## "Test in holodeck"

The editor toolbar carries a button that steps the author's game
session into their sandbox circle. It has **no endpoint of its own** —
it sends `go wardrobe` over the game tab's existing socket
(`websocketClient.sendCommand`), the way the forum cards' buttons
dispatch commands, and the ordinary refusal comes back in-fiction when
the author isn't standing at a door.

The sandbox build originally shipped `POST /api/sandbox/test-session` →
`SandboxApi.launchTestSession` for this; both were **deleted** before
merge. The method was `enter` under another name, and the name asserted
something the model denies: there is no act of *launching* a session. A
session is bookkeeping that exists because a body is on the far side of
a door. See [sandbox.md](./sandbox.md).

## ⭐ The CMS is a CARD now

`cms` is a verb (`documents/cmd/author/cms.command-view.yaml`, no validator) and it
opens a `client`-source card. The **server** owns the card's existence,
identity, lifetime and pinned-ness; only the BODY is the client's,
because the explorer, the tree and Monaco all speak the `/api/cms/*`
routes — which is where what an author may see and write is actually
decided. A controller that answered that would be a second
authorization surface for one question.

⚠ Pinned by default, and it declares `noProse`. An editor that aged out
of a relevance window mid-edit would be a data-loss bug wearing a
lifetime rule; and a `terminal`-only `shell.result` must not take
Monaco away, which is what the declaration prevents.

⭐⭐ **`CmsSurface`'s four-tab mode bar is gone.** Files · Kinds ·
Diagnostics · Git was a second switcher, in the second column, doing
exactly what the right column's switcher did — and for the same reason
that had expired. `cms`, `git` and `studio` are three cards in one feed
now, each opened by its own verb. `BuilderLayout` renders that feed
FILLING its column rather than at the rail's fixed width: in `build`
mode the cards are the work.

See [card-surface.md](./card-surface.md).
