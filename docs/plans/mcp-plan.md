# The game MCP — implementation plan

Executes [mcp-requirements.md](../requirements/mcp-requirements.md): personal **access tokens** as the backend's second
way in beside the session, the MCP logging your character in as a real game connection, **versions** on every CMS read and write, the
*through an agent* mark on the authorship record, and the MCP program with its five tools. **Kind:** infra (one small
player-facing surface, the `token` verb). **Lead end:** kernel. Seeding slates:
[game-mcp-slate](../slates/platform/game-mcp-slate.md) (§ 3, § 3a, § 5, the reuse ledger) and
[cms-connectors-slate](../slates/platform/cms-connectors-slate.md) Parts 1–2.

---

## Rulings before `/build` — RULED (the owner, 2026-12-13, relayed by the coordinator)

The first draft of this plan listed seven product gaps, three host flags and a package question. All are ruled, and
the requirements doc now says each.

| # | was | ruling |
|---|---|---|
| G1 | how one path names its tree | each tool takes a **`tree`** — `code` · `content` · `documents`, the same split as the write scopes — and a path within it. A content row is read and written as **the YAML an author writes**; its path has no extension (D14) |
| G2 | what a version looks like | a short **fingerprint** of the file (`3fa9c2e1`); no stored counter (D8) |
| G3 | fourteen lines the transcript lacked | **drafted into the requirements' transcript**, marked *drafted at /plan — for the owner's read before /build*. An expired token is listed as *expired* until revoked |
| G4 | `token issue` with a name you hold | **refused**: *You already have a token called laptop. Revoke it first.* |
| G5 | the mark on acts that are not saves | **only the authorship record carries it**; other ledgers can read it later (*Deferred seams*) |
| G6 | a question, a long act | a command that asks a question returns the question as text and **the next `run` is the answer**, the same as typing it; a long act returns after **60 real seconds** with what came back so far and *Still running.* (D15) |
| G7 | the tools' own words | drafted in W5, read at review |
| P2 | three host placements | **yes to all three**: the credential on `Interactive`, `Stuff.standsWithin`, the `token` verb on `Avatar` |
| package | `packages/mcp` | **yes**, with `@modelcontextprotocol/sdk` and `zod`. **`GameConnection` lives in `packages/mcp` and the wire harness imports it** — a test depends on the program, never the reverse |
| Rodney | fold the stream tokens into one store | **no.** *"I don't know what rodney has to do with MCP. anyone can use MCP but rodney is just for livestreamers."* The fold (the first draft's W6 and D12) is dropped: no retirement of `stream-token`, no re-issue (C5) |

**Two more rulings (the owner, 2026-12-13):**

| ruling | what it changed here |
|---|---|
| **No Autopen.** *"you should have to be logged in to do anything why would we change that?"* | The bodiless principal is gone, and every path that used one. The MCP logs the character in when it starts; every tool — `tree`, `read`, `write`, `diagnostics` too — acts through that logged-in character over the **shipped** attribution bridge, whose rule stays: no loaded body, nothing runs (D3, D6). The word *autopen* is dropped from this plan: an office's act through a token is *marked as the office's act* |
| **A command can refuse agents** (opt-out), refused before its controller | view key `agents: refused` (D16); the views marked in this build are listed under D16; drive step 7b |

## ✅ G8 — arrived with the master merge (ruled; see the note at the end of this section)

**G8 — the slate gained § 3b on master while this plan was being written, and the requirements do not have three
things it rules** ([game-mcp-slate](../slates/platform/game-mcp-slate.md) § 3b, 2026-12-13):

1. § 3b.1 — a source token *"by default expires sooner and is scoped to an extent (your own paths)"*. The
   requirements give one default for every token: 30 days, no extent. **How much sooner, and which extent, is
   unwritten.**
2. § 3b.2 — an **`illustrate` scope**, *"issued only to the PM's seat at alpha"*. It is not among the
   requirements' five scope words, and what it lets a token do rests on the `illustrate` verb of
   [image-provenance-slate](../slates/platform/image-provenance-slate.md), which is not built.
3. § 3b.1 — a token *"can never be given to or used by another person"*. Nothing in code can tell who holds a
   secret; this reads as a rule of conduct or of law, not a mechanism.

This plan builds the requirements as they stand (five scopes, one default). None of the three blocks a wave: a sixth
scope word is one entry in `TokenScope` and a default is one line in `AccessTokenLogic.issue`. **The owner says
whether any of them joins this build.**

**Requirements, corrected by the survey** (done in the requirements doc):

1. *"There is no token of any kind"* was false: stream tokens ship (`rodney token`, `rodney token --control` — a
   sha256 `stream-token` document at `/platform/stream-tokens/<hex>`, resolved at the socket upgrade by
   `StreamLogic`). This plan copies that shape and leaves it alone. The word *token* names two verbs — `token …`
   and `rodney token`.
2. The soak note's *"step 12"* is step 13.
3. The acceptance criterion on the record now says *every agent save* (G5).

---

> ✅ **G8 ruled (owner, 2026-12-13):** a `write:source` token has the same defaults as any other; `illustrate` is deferred to
> the image-provenance build; *never given to another person* is a line on issue (*"for your own tools — never give it to
> anyone."*) and a note owed to the law. The drafted refusal lines were read and agreed. A YAML content write naming a
> `class:` meets the shipped code-trust gate (no extra refusal).

## Grounding

Verified by opening each file, 2026-12-13, branch `reqs/mcp` at `706f3fe9ef` (the floor build !857 included).
`origin/master` is 27 commits ahead of that; `git diff --stat HEAD...origin/master` over every file named in this
section is empty, so nothing below is stale. The build merges master before W0.

**Who is calling — HTTP**

- `packages/server/src/services/auth/AuthMiddleware.ts` — two statics, `requireAuth` (redirect) and `requireAuthApi`
  (401 JSON), both `req.isAuthenticated()`. Applied **per route, never app-wide**.
- `packages/server/src/services/Server.ts:80-135` — CORS pinned to `CLIENT_URL` with credentials, then the Kick
  webhook (before body parsing), `express.json`, cookies, `express-session` (`sameSite: lax`, `httpOnly`), passport.
- `packages/server/src/backend/CmsRoutes.ts` — six routes; `/api/cms/write` checks `X-CMS-CSRF` against
  `req.session.cmsCsrf` (minted at `/api/cms/csrf`). `sendCmsError` maps `CmsError.code` → 403/404/400,
  `SourceTreeSandboxError` → 400, else 500. No authorization in the route layer.
- `packages/server/src/backend/CmsSession.ts` — `runAsSessionPlayer(req, method, fn)`: session → `User.findById` →
  the first of `user.playerIds` with a **registered** Avatar (`PlayerApi.findAvatarByPlayerId`), else `null`; then
  `ExecutionContextApi.runRootGuarded(Backend, method, …, 'rethrow', { acting: actor ? { actor } : { boundary: 'cms' } })`
  with `tagActingAuthor(actor)` and the body's circle scope. A null actor fails every gate closed.
  Callers: `CmsRoutes` (5), `GitRoutes` (5), `StudioRoutes` (9), `AuthRoutes` `/auth/status` (the `isWizard` hint).
- No `Authorization` header is read anywhere in `src/backend/` or `src/services/`.

**Who is calling — the socket**

- `packages/server/src/services/websocket/WebSocketService.ts:108-176` — `handleUpgrade`: `?broadcast=` / `?control=`
  stream tokens are taken **first** (`acceptTokenSocket` → `Backend.resolveStreamToken` → `StreamApi.resolveToken`,
  rooted `{ acting: { system: 'auth' } }`); otherwise `session.passport.user.id` or a 401.
- `packages/server/src/backend/Application.ts:241-325` — `handleUserConnect(userId, sessionId, socketId, opts:
  ConnectOptions)`; `kind: 'broadcast' | 'control'` sockets never become an `Interactive`. A player socket:
  `User.findById` → `ConnectionManager.createInteractive` → `interactive.recordOrigin` /
  `ModerationApi.noteAddress` / `setArrivedFrom` / `setArrivalWatching` → `new Login(interactive)` → `login.enter()`.
- `packages/server/src/mud/platform/idea/Login.ts:204-255` — `enter()`: guest → `enterAsGuest`; a ban →
  `entryRefusal` holds the account at the door; no characters → char-gen; else the roster, and `play <playerId>` →
  `playCharacter(playerId)` (`:479`), which stands up **only the chosen body** (`PlayerApi.loadAvatarForUser`),
  `transferTo(avatar)`, `avatar.enter(interactive)`, and destructs the Login.
- Multiplexing: `PlayerApi.loadAvatarForUser` reuses a resident body, so a second connection lands on the same
  Avatar; `Avatar.handleMessage` sends every frame to every Interactive ([connection.md](../subsystems/connection.md)
  § *Multiplexing*).
- Leaving: `Application.handleUserDisconnect(socketId, intentional)` writes `holder.setLeaveIntent(intentional)` on
  **every** close (the last connection's own code decides); `intentional` is close code 4000. A deliberate leave is
  `loggedOut` and the body leaves the world; a drop is held linkdead (two hours — [sleep.md](../subsystems/sleep.md)).
- `packages/server/src/backend/inbound/command.ts` — `handleCommand`: holder must be a `CommandGiver`; runs
  `giver.executeCommand(text, { interactive, bodyFields, barId })` inside
  `runRootGuarded(giver, 'executeCommand', …, 'absorb', { acting: { actor: giver } })`.
  `handleControlCommand` (same file) is the precedent for **a token running a command as its player**: no
  Interactive, one verb (`rodney`), `rodney token` refused (*a control token must not mint tokens*).

**The CMS core**

- `packages/server/src/mud/api/cms.ts` (145 lines) → `packages/server/src/mud/platform/idea/api/CmsLogic.ts` (750).
  `actingActor()` is `ExecutionContextApi.getActingAuthor()`. Gates: `gateRead` (source open to any actor; documents
  `AccessApi.mayRead(path)`; templates the module-private `canRead`), `gateContentWrite` (`canMutateZone` /
  `can('write', live)`), `gateSourceWrite` (`AccessApi.sourceWriteRefusal`). Writes: `_writeContent` →
  `TemplateApi.saveTemplate`; `_writeDocument` → `ScriptApi.saveScript` (kind `script`) or `DocumentApi.save`;
  `_writeSource` → `SourceTreeApi.write` then `HotReloadApi.reload`.
- `packages/types/src/index.ts:6092-6173` — `CmsTreeEntry`, `CmsTreeListing`, `CmsReadResult`, `CmsStatResult`,
  `CmsWriteRequest { backend, path, body }`, `CmsWriteResult { backend, path, reloaded, reloadDetail? }`,
  `CmsErrorBody { error, message }`. **No version anywhere.**
- `packages/server/src/mud/lib/stuff/Template.ts:274` (`path, extends, class, data`) and
  `packages/server/src/mud/lib/document/StoredDocument.ts:55` (`path, owner, kind, data, keys`) carry **no revision
  field**. The only compare-and-swap in the engine is the wiki's (`WikiPage.rev`, `baseRev` in
  `platform/idea/registry/WikiRegistry.ts:672`).
- `packages/client/src/components/cms/cmsClient.ts` is the editor's REST client (CSRF fetch + write).

**Access**

- `packages/server/src/mud/api/access.ts` → `platform/idea/registry/AccessRegistry.ts` (806). Every title predicate
  keys the subject on `subject.getIdentityPath()` (`memberKeyOf`, `:524`): `can` (`:168`), `canAtPath` (`:190`),
  `canMutateZone` (`:328`), `heldExtents` (`:347`). `AccessApi.sourceWriteRefusal` (`api/access.ts:431`) already
  answers *"you hold no title over <path>"* — the transcript's words.
- `AccessApi.requireActor(claimed)` passes only when `claimed` is `ExecutionContextApi.getActor()`.
- `lint:wizard-axis` holds `isWizard` to two askers (`sourceWriteRefusal`, `eval`).

**Extent, by location — already built**

- `ExecutionContextApi` roots carry `jurisdictionBound` (`RunRootOpts`, `api/execution-context.ts:132-145`);
  `SecurityApi`'s dispatch gate (`api/security.ts:1672-1722`) denies any field receiver for which
  `#inJurisdiction(target, bound)` is false. The rule is **location, not lineage**
  ([sandbox.md](../subsystems/sandbox.md) § *The jurisdiction host*): its own identity path is under the bound
  (segment-wise), or its host is, transitively (`Stuff.jurisdictionHost()`, `getContainer()` by default, an exit's
  source), or it is newborn. One caller today: `SandboxLogic.runGoverned` (`eval --parcel`).

**Who is acting, and the record**

- `ExecutionContextApi` (`api/execution-context.ts`): `Acting = { actor } | { system } | { boundary } |
  { continuation }` (`:154`); `ContinuationClaim { actor, actId, causeId, commandId, author }` (`:181`);
  `getActingAuthor()` (`:733`, command giver on an unforced single-giver chain, else the nearest `tagActingAuthor`
  stamp); `captureContinuation()` (`:872`). Frame mutation is allowlisted to `backend/`, `mud/api/`,
  `lib/security/`, `CommandGiver` and four named singletons (`:331-349`).
- `packages/server/src/mud/lib/standing/AuthoringEvent.ts` — `path, author, kind, at, realAt`;
  `packages/server/src/schema/authoring_events.yaml` — `reset: wipe`, sandbox `pass(mark)`.
- One writer: `ProvenanceLogic.recordImpl` (`platform/idea/api/ProvenanceLogic.ts:47`), author from
  `getActingAuthor().getTemplatePath()`. **Six producers call it** (gate `api/provenance.ts:91-97`):
  `TemplateLogic.saveTemplate` (`:267`), `DocumentLogic` (`:598`, `:624`, `:688`, `:1317`), `StudioLogic` (`:1193`),
  `EvalController` (`:243`). ⚠ `CmsLogic._writeSource` and `WriteController` (`:206`) write a source file through
  `SourceTreeApi.write` and record **nothing**.
- The frame store ([record-layer.md](../subsystems/record-layer.md)) records every frame delivered to a player in
  `Avatar.handleMessage`; nothing skips a line. `RodneyTokenController` `tell`s its secret as an ordinary line.

**The document store, and the token precedent**

- `packages/server/src/schema/documents.yaml` — `reset: wipe-except`, kept unless `data.wipedWithAccounts`.
  `packages/server/src/schema/users.yaml` — `reset: wipe`; `holder_snapshots.yaml` — `reset: wipe`.
- `packages/content/platform/content/kinds/stream/stream-token.yaml` — `traits: { filed: stream-token, secret: true }`.
  `secret` = never listed, never paper, never in the CMS tree, read by exact path
  ([document-store.md](../subsystems/document-store.md) trait table). `filed` transports are the closed
  `FILING_TRANSPORTS` list in `lib/document/DocumentKind.ts:57-72`.
- `DocumentApi.findByKey(kind, key, q)` (`api/document.ts:332`) finds documents by a **catalogue card** key the kind
  declares (`fields:` with `index:`), served by the `{ kind, keys.$** }` index.
- `StreamLogic` (`platform/idea/api/StreamLogic.ts:430-477`, `hashToken` at `:1532`); the per-scope hash a streamer
  holds is `BroadcastMixin.streamTokenHashes` (`lib/livestream/Broadcast.ts:268`), on the person's Rodney app.

**Commands**

- Out-of-fiction verbs live in `packages/content/platform/content/platform/cmd/shell/` (23 views today; the folder
  limit is 25) with controllers under `packages/server/src/mud/platform/idea/cmd/shell/` (a verb with 3+ controllers
  gets a verb folder — `client-card/`). `recall` is contributed by `Avatar` itself
  (`lib/character/Avatar.ts:389`) *"because its subject IS the durable player identity"*.
- Reason rows: `packages/content/platform/content/reasons/<family>/<code>.yaml` (`says:`, `facts:`, `topic:`).

**The harness**

- `packages/wire/src/harness/session.ts` — `Session`: `login()` posts `/auth/test-login`; `open()` =
  `assertPacksPresent` → cookie → `new WebSocket(url, { headers: { cookie } })` → roster → `play <id>` → probe with
  `look`. `cmd()` awaits the next `dispatch-response`; `said()` settles and returns MML-stripped prose;
  `cmdOrPrompt()` cancels a prompt. `close()` is the deliberate leave (4000); `drop()` is not.
  It imports `./registry` (prose census) and `./world` (test staging); `harness/assertions.ts` imports `vitest`.
- `packages/wire/src/harness/world.ts` — `restartWorld()`, `stage()`, `forceDocument()`. The scaffold is
  `/world/testbed` (`harness/scaffold.ts`); a drive stages with `Session.open(h, { parcels, wizard, offices })`.
- `packages/rodney` is the precedent for a program in the repo beside the game. No `@modelcontextprotocol/*`
  dependency exists; `tsx` is the server's.

**In flight** — `git diff --stat origin/master...origin/build/<b>` over the files this plan touches:
`build/money-sweep` — none; `build/alpha-places` — `packages/wire/src/harness/session.ts` (+12/−2) only. W5's
extraction from that file merges master first.

**Merged since** — `origin/master` merged into this branch on 2026-12-13 (`0558635c00`); it brought
game-mcp-slate § 3b (G8 above) and touched none of the files named in this section.

---

## ⭐⭐ New substrate

Each with its ledger row (the slate's *Reuse ledger for the plan*), then P10–P13 per item.

| # | new thing | ledger row | P10 metadata is a Document | P11 no caller branches | P12 not a synonym | P13 fits its host's sentence |
|---|---|---|---|---|---|---|
| N1 | document kind **`access-token`** (`/platform/kinds/access-token`, `secret`, `filed: access-token`) | *who is calling* — **genuinely new**, on the shipped `stream-token` kind's shape (searched: that kind is the only token store; it stays Rodney's — C5) | yes — a document, with N2 over it | n/a | a sibling of `stream-token`, deliberately (C5) | n/a |
| N2 | value class **`AccessToken`** (`lib/identity/AccessToken.ts`) | *who is calling* | the value class over N1 (`Placement` is the shape) | `allows`/`covers` answer inside; no caller inspects scopes | new concept | *"a grant a person issued: what it may do, where, until when"* — every member is that |
| N3 | **`AccessTokenApi`** + **`AccessTokenLogic`** (`api/access-token.ts`, `platform/idea/api/AccessTokenLogic.ts`, singleton `/platform/idea/api/access-token`) | *who is calling* — **genuinely new Api**; searched `token`, `credential`, `bearer`, `key`, `grant`, `secret` across `mud/api` and `docs/subsystems`: `CredentialApi` is in-fiction things you carry and present at a lock; `StreamApi`'s three token statics are the stream's own and stay (C5) | n/a | `admit` decides for both doors | not a synonym: `StreamApi`'s tokens name a stream scope and reach the feed only | one concept (a person's access tokens), five statics, two doors asking |
| N4 | `DocumentApi.fileAccessToken` / `stampAccessToken` / `accessTokensOf` — the `access-token` filing transport | *who is calling* — the `saveStreamToken`/`deleteStreamToken` pair's shape, for the new kind | n/a | n/a | a fourteenth filing transport beside the thirteen (C2) | `DocumentApi`'s filing transports, each *"the one writer of the kinds declared `filed:` by its name"* |
| N5 | `AuthMiddleware.requireCaller` | *who is calling* — *"through the same middleware"* | n/a | a route never asks which kind of caller it has | `requireAuthApi` stays the session-only gate; this one is the two-way gate | *"middleware for checking authentication status"* |
| N8 | the **agent mark** on a root: `Acting`'s `{ actor, agent? }`, `ExecutionContextApi.getActingAgent()`, `ContinuationClaim.agent` | *the record of who wrote* | n/a | readers ask one getter | new fact (how the act arrived), beside `actingAuthor` (who) | *"who is acting on every root"* |
| N9 | `AuthoringEvent.agent` (optional field) | *the record of who wrote* | a ledger row's field | n/a | n/a | *"one row per authoring act"* — how it arrived is of the act |
| N10 | `AccessApi.agentRefusal(need, path)` | *the gate on code* — unchanged gates, one narrowing in front | n/a | the three write funnels call it identically | `sourceWriteRefusal`'s sibling: a worded refusal or null | *"who may do what where"* |
| N11 | `Stuff.standsWithin(extent)` | **reuse** — the body of `SecurityApi.#inJurisdiction` rungs 1–2, moved onto the object so two askers share it | n/a | n/a | the existing rule, given a name | beside `jurisdictionHost()` on `Stuff` |
| N12 | `version` on `CmsReadResult` / `CmsStatResult` / `CmsTreeEntry` / `CmsWriteRequest` / `CmsWriteResult`; `CmsError` code `stale`; `CmsErrorBody.reason`/`version` | *versions* — **genuinely new** | n/a | n/a | n/a | the CMS wire types |
| N13 | `Interactive` credential (`getGrant()`) | *a second connection on one body* | n/a | n/a | n/a | see *Host placement* (P2, ruled yes) |
| N14 | frame tag `record:never` read at the frame store's one producer | **genuinely new**; searched `record-layer.md` and `Avatar.handleMessage` for any skip | n/a | n/a | n/a | the record layer's own rule (*"the record layer keeps tags"*) |
| N15 | package **`packages/mcp`** (`@saxonberg/mcp`) | *an MCP server* — **genuinely new** | n/a | n/a | n/a | a new top-level workspace, ruled yes |
| N16 | `GameConnection` (`packages/mcp/src/GameConnection.ts`, exported as `@saxonberg/mcp/connection`) | *running a command* — **reuse**: `Session`'s socket-and-envelope half, moved; the harness's `Session extends` it | n/a | n/a | not a copy | the program's own client; the test imports the program |
| N18 | the content tree's **row form** — `form: 'yaml'` on the CMS content read and write | *the CMS ops* — generalizes: the same read and write, a second body shape | n/a | `CmsLogic` picks the form; no caller converts | not a new op | `CmsApi.read`/`write` |
| N19 | view key **`agents: refused`** (view and subcommand surfaces), `CommandDefinition.agentsFor(sub)`, reason row `command/agent-refused` | *running a command* — **genuinely new key**, on `compellable:`'s shape (the one other key that says who may cause a command to run; searched the pinned keys in `scripts/check-view-keys.ts`) | n/a | the dispatcher asks one method; no controller asks | not `compellable` (another body's code) and not a validator (a validator asks about the giver, not how the line arrived) | `CommandDefinition`: *what the view declares* |
| N17 | view `shell/token.yaml`, three controllers, reason rows `reasons/token/*.yaml`, a help topic | the command sheet | n/a | n/a | n/a | n/a |

P17 (events): **none new.** Revocation closes a token's sockets by a direct call on `ConnectionManager`, not an event.

---

## ⭐⭐⭐ The surface, by kind

**Api statics**

| static | on | why it is not P1 / P12 / P13 |
|---|---|---|
| `agentsFor(sub: string \| null): 'refused' \| null` | `CommandDefinition` (a method, listed here for the dispatcher) | beside `compellableFor(sub)`; a subcommand's own key overrides the view's |
| `issue(spec: { name; scopes; extent; expiresInS }): Promise<{ secret: string; token: AccessToken }>` | `AccessTokenApi` | the issuer is **derived from context** (`ExecutionContextApi.getActor()` + the acting connection's user), never a parameter — `CmsApi`'s anti-spoof shape; so it is not an object-verb |
| `mine(): Promise<AccessToken[]>` | `AccessTokenApi` | as above |
| `revoke(name: string): Promise<AccessToken>` | `AccessTokenApi` | as above; also closes that token's sockets |
| `admit(secret: string, need: TokenScope): Promise<AccessToken>` | `AccessTokenApi` | gated `FromModule` to `backend/` callers; **the one admission** for both doors; throws `Refusal` |
| `agentRefusal(need: TokenScope \| null, path: string \| null): Refusal \| null` | `AccessApi` | reads `getActingAgent()`; null when no agent is acting. Not on `AccessTokenApi`: it is a pen question asked by the write funnels, which already ask `AccessApi` |
| `fileAccessToken(hash, record)` · `stampAccessToken(hash, patch: { lastUsedAt } \| { revokedAt })` · `accessTokensOf(playerId)` | `DocumentApi` | the `filed: access-token` transport; gated `FromModule('/platform/idea/api/AccessTokenLogic#AccessTokenLogic')`. `stamp` changes one of two fields inside the document write funnel (P24) |
| `getActingAgent(): AgentMark \| null` | `ExecutionContextApi` | walks to the nearest `actingAgent`, as `#actorBearer` walks |

**Methods**

| method | on | hosts |
|---|---|---|
| `standsWithin(extent: string): boolean` | `Stuff` | every Stuff (it already answers `jurisdictionHost()`) |
| `getGrant(): AccessToken \| null` / `_setGrant` | `Interactive` | every connection (P2, ruled yes) |
| `allows(scope)` · `covers(path)` · `isExpired(nowMs)` · `isRevoked()` · `getName()` · `getScopes()` · `getExtent()` · `getExpiresAt()` · `getLastUsedAt()` · `getPlayerId()` · `getUserId()` · `toMark()` | `AccessToken` | value class |

**Value classes** — `AccessToken` (built only by `AccessTokenLogic` from a document's data); `AgentMark`
(`{ token: string; id: string; scopes: readonly TokenScope[]; extent: string | null }`, frozen plain data, declared in
`lib/identity/AccessToken.ts`); `TokenScope` = `'read' | 'write:content' | 'write:document' | 'write:source' | 'run'` — a closed vocabulary the
engine defines (P25: a table is right here).

**Documents and kinds** — `access-token`: `fields:` `playerId` (string, required, `index: true`), `userId`, `name`,
`scopes` (list), `extent` (string), `issuedAt`, `expiresAt`, `lastUsedAt`, `revokedAt` (numbers, real ms),
`wipedWithAccounts` (boolean). A document, not an Idea: nothing runs on it, it is read by path (P10).

**Fields**

| field | on | empty on |
|---|---|---|
| `agent?: { token: string; id: string }` | `AuthoringEvent` | every row not made through a token — **absent**, never `''` |
| the credential | `Interactive` (transient, not persisted) | null on every browser connection |
| `agent: AgentMark \| null` | `ContinuationClaim` | null unless an agent began the act |

**Retired** — nothing. (The first draft retired the stream-token store; ruled out — C5.)

**The command layer** — one view, `packages/content/platform/content/platform/cmd/shell/token.yaml`
(`verbs: [token]`, `category: shell`), contributed by `Avatar`'s `self` list beside `recall`.

| command (the sheet) | controller | args / options | does |
|---|---|---|---|
| `token issue <name> [--scope <list>] [--extent <path>] [--expires <duration>]` | `platform/idea/cmd/shell/token/TokenIssueController.ts` | `name: string` required; options `scope: string`, `extent: string`, `expires: string` | parses the list and the duration, calls `AccessTokenApi.issue`, tells the two transcript lines; the secret line carries `privacy:private` and `record:never` |
| `token list` | `…/token/TokenListController.ts` | — | `AccessTokenApi.mine()`, one line each |
| `token revoke <name>` | `…/token/TokenRevokeController.ts` | `name: string` required | `AccessTokenApi.revoke(name)`, tells the line |

Controllers stay IO (P5): every refusal is a `Refusal` thrown by `AccessTokenLogic`, worded by its reason row
(`this.refuse`). Bare `token` lists (the `client-card` shape: the top-level controller is the list controller).
The transcript's three lines are the controllers' `tell`s; the rows under `reasons/token/` word the refusals exactly as the requirements' transcript does.

**Names** — checked for collisions: *token* (MML tokens, `RawToken`, the client's design tokens, OAuth tokens,
`rodney token`) → every code name says **access token** in full; *extent* is [access.md](../subsystems/access.md)'s
word (`heldExtents`) and means the same thing here; *version* does not collide with `WikiPage.rev` (C5);
*grant* is used in access.md for wizard conferral (`wizard grant`) → the Interactive member is `getGrant()` only
because it returns the `AccessToken` the connection was granted by; if review reads it as a collision, `getAccessToken()`.
`agents:` collides with nothing (`agent` is a Stuff branch — `/platform/agent/` — but no view key or mixin is
called `agents`); its one value is `refused`.

---

## ⭐⭐ A shared mechanism changed — census its consumers

**The mechanism: how the backend knows who is calling.** Every reader, from `grep -rnE
"isAuthenticated\(|requireAuth|passport\?*\.user|req\.user\b|runAsSessionPlayer"` over `packages/server/src` and
every `app.(get|post|use)` mount. **A token is accepted only where the last column says so; everything else is
unchanged and stays session-only by construction** (the new middleware is opt-in per route, and
`req.isAuthenticated()` is never made true by a token).

| reader | routes | accepts a token? | drive step |
|---|---|---|---|
| `CmsRoutes` | `GET /api/cms/tree`, `/read`, `/stat`, `/diagnostics` | **yes** — scope `read`, **and only while the token's character is logged in** (the bridge's shipped rule) | 2, 6 |
| `CmsRoutes` | `POST /api/cms/write` | **yes** — scope by tree; CSRF asked of a session caller only (D2) | 3, 4, 5, 9, 10 |
| `CmsRoutes` | `GET /api/cms/csrf` | no — a token has no CSRF token to mint | 5 (the session side) |
| `GitRoutes` | `/api/git/csrf`, `status`, `diff`, `log`, `publish`, `revert` | no — not among the five tools; publishing the box's tree is not a token's act | W3 test: 401 |
| `StudioRoutes` | nine `/api/studio/*` | no | W3 test: 401 |
| `HelpRoutes` | four `/api/help/*` | no | — |
| `EmoteRoutes`, `PressRoutes /api/press/archive` | | no | — |
| `AuthRoutes` | `/auth/status`, `/auth/logout`, the Google/Twitch/Kick link and unlink routes | **no — account routes never take a token** | W3 test: 401 / unauthenticated |
| `GuestAuthRoutes`, `TestAuthRoutes` (`/auth/test-*`) | | no (test routes mint sessions in a test world only) | — |
| `KickWebhookRoutes`, `FrontRoutes`, `PressRoutes` public, `ModerationRoutes`, `StreamRoutes`, `/healthz`, `/stats` | | read no caller | — |
| `WebSocketService.handleUpgrade` | the socket | **yes** — `Authorization: Bearer` on the upgrade request, any valid token (this is the token's sign-in; `run` is asked per command); the query-string stream tokens stay as they are | 2, 7, 8 |
| `Application.handleUserConnect` → `Interactive` → `Login.enter` | | carries the credential; a token connection goes straight to its one character | 7 |
| `inbound/command.ts handleCommand` | every typed command | admission (scope `run`) re-checked per command on a token connection | 8, 12 |
| `CommandGiver`'s dispatch | every command, typed or nested | under an agent mark, a view marked `agents: refused` is refused before validators and binding (D16) | 7b |
| the other inbound handlers (`mql`, `subscription`, `prompt`, `affordance`, `wiki`, `locality`, `reaction`, `clientState`) | | on a token connection: **refused** — `run` is commands; only `command`, `prompt` (cancel) and `ping` are taken | W4 test |
| `ModerationApi.entryRefusal` (bans) | | asked at admission on **both** doors — a banned account's token does nothing | W2 test |
| `ConnectionApi.endSessions(userId)` (moderation) | | ends token connections too (they are Interactives of that user) | W4 test |

**Producers, not only readers (P28)**

*An authorship record* — one writer (`ProvenanceLogic.recordImpl`), six producers (Grounding). The mark is derived
inside the writer, so all six carry it with no change at any call site. ⚠ **A code-file write produces no record
today** (`CmsLogic._writeSource`, `WriteController`): W3 adds `recordAuthoring` to the source write funnel
(`SourceTreeLogic.write`, admitted to the gate at `api/provenance.ts:91`), because the acceptance criterion says
*every* agent act shows. `StudioLogic:1186-1193` then records twice for one scaffold — delete its own call.

*A changed row, document or file* (what a version protects against) — the versioned door is `CmsApi.write` alone
(the agent and the editor). Every other producer stays last-write-wins **and, because a version is derived from the
stored thing (D8), moves the version by writing**: the shell's `write`/`cp`/`mv`/`rm`/`mkdir`/`edit`, the Studio's
`template`/`blueprint`/`scaffold`/`commit`, `git revert`, the pack installer, `title subdivide`, `script` saves,
`SoulCatalogue`, `SubjectLogic`, `FloorLogic`, `eval`. So a stale `CmsApi.write` after any of them is refused.

*A body's last connection closing* (the rule D7 adds: a token connection's close is always a deliberate leave) —
close code 4000 (unchanged: leave), a browser's abnormal close (unchanged: held), `ConnectionApi.endSessions`
(unchanged), the shutdown sweep (unchanged), **a token connection closing for any reason** (new: leave),
**revocation** (new: the token's sockets are closed, then as the line above).

*A root with someone acting* (where the mark must be planted or carried) — `handleCommand` (planted from the
connection's credential), `CmsSession.runAsSessionPlayer`'s token arm (planted), a continuation (`captureContinuation` carries it:
scheduled work, an engagement's completion, a `do` script's later steps), a forced chain (`getActingAuthor` is null
but the mark is on the root, so the narrowing still holds), `handleControlCommand` (the stream deck — a token acting,
**left unmarked**: it is Rodney's and untouched — C5).

**Walks that reach a new class** — none: no class gains a mixin and no new Stuff class exists.

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Tokens: the stream tokens (shape reused whole — hash, path, `secret`+`filed`
  kind, shown once). A token running a command as its player: `handleControlCommand`. Holding work to an extent by
  location: `jurisdictionBound` + `#inJurisdiction`. Reading a person with nobody stood up: `storedViewOf` (the
  roster). Compare-and-swap: the wiki's `rev`/`baseRev`. Run-as for REST: `CmsSession`. A program beside the game:
  `packages/rodney`, `packages/wire`.
- **C2 — unifying, or adding a head.** *Token stores:* **two after this build, by the owner's ruling** — see C5;
  the survivor (`stream-token`) retires or adopts when Rodney becomes a pack. *Run-as wrappers:* one, as shipped — `runAsSessionPlayer` learns the second kind of caller and keeps its
  loaded-body rule; its name now undersells it (C6). *Auth middleware:* `requireAuthApi` survives as the session-only gate, deliberately. *The family a
  new piece joins:* `DocumentApi`'s filing transports are a one-per-kind family, thirteen today, fourteen after —
  a suspect family, logged under C6 rather than reshaped here.
- **C3 — generic names.** *Token* alone is refused everywhere in code (Names, above). `AgentMark` says what it is.
- **C4 — look-alikes after this build.** `AccessToken` vs. a `Credential` (in-fiction, carried, presented at a
  lock) — intended; the requirements' *Collisions* names it. `version` (CMS) vs. `rev` (wiki) — two
  compare-and-swap tokens; see C5. `agents:` vs. `compellable:` — two keys about who
  may cause a command; intended (another body's code vs. a person's own agent).
- **C5 — deliberate divergence.** ⭐ **Rodney's stream tokens are not folded into the access-token store** (the
  owner, 2026-12-13: *"I don't know what rodney has to do with MCP. anyone can use MCP but rodney is just for
  livestreamers."*). Rodney is slated to become a pack
  ([the-show-as-a-pack-slate](../slates/platform/the-show-as-a-pack-slate.md)), so pulling its tokens into a kernel
  store goes the wrong way; the pack may adopt access tokens later. Nothing of `StreamLogic`, the `stream-token`
  kind, its transport or the `?broadcast=` / `?control=` doors changes. The CMS version is derived, the wiki's is a stored counter: a wiki page has a
  revision log that needs the number; the three CMS backends have no log and one of them is a file on disk.
  Access tokens are not a `Credential` kind: nothing in the fiction presents one.
- **C6 — fault lines for the Api pass** (log in api-normalization-slate Part 8 at the sweep): `CmsApi` has no
  delete/rename, so the MCP has none; the Studio's and the shell's writes are unversioned doors to the same rows;
  `CmsError` and `Refusal` are two refusal shapes at one boundary (W1/W3 map `Refusal` → `CmsErrorBody.reason`
  rather than merging them); `DocumentApi`'s filing transports are fourteen one-per-kind statics; two token
  stores (C5).

---

## Plan-level decisions

**D1 — the token is a document.** Kind `access-token`, at `/platform/access-tokens/<sha256 hex of the secret>`,
written only by its transport, `secret`. *Why a document and not a collection:* the precedent is a document, the
lookup from a raw secret is one read by path, a person's list is one card query (`findByKey('access-token',
'playerId', { eq })`), and no new collection, index or schema doc is needed. *Hash:* sha256, unsalted — the secret
is 32 random bytes (`sbg_` + 43 base64url characters), so a fast hash is correct and the hash must be the lookup
key. *P6, the four things:* collection `documents`; its reset is `wipe-except` (kept); it depends on `users`, which
is **wiped** — so every token document carries `wipedWithAccounts: true` and goes with the account it names (the
floor build's marker, D32 there); a person with no token holds nothing. *Revocation keeps the document* and stamps
`revokedAt`, so a later call can be told *the token "laptop" is revoked* (the transcript's line needs the name). A
revoked or expired name may be issued again: a new secret is a new path.

**D2 — the second way in.** `AuthMiddleware.requireCaller(req, res, next)`:

1. An `Authorization: Bearer <secret>` header present → the request is a **token request and nothing else**: the
   session, if any, is ignored for this request, and an unknown, revoked or expired token is a 401
   (`{ error: 'token', reason, token? }`) — **never a fall-through to the session.** The middleware calls
   `Backend.admitAccessToken(secret)` (a `runRoot` with `{ acting: { system: 'auth' } }`, as `resolveStreamToken`)
   and puts the `AccessToken` on `req.accessGrant`.
2. No bearer header → exactly `requireAuthApi`.

*No session gate weakens:* `requireAuth` and `requireAuthApi` are not edited; a token never sets passport state;
only the five CMS routes change middleware. The secret travels **only** in the header (REST and the socket upgrade),
never in a URL, and is never logged.

*CSRF, precisely:* the double-submit header defends a credential the browser attaches **on its own** (the session
cookie). A bearer header is attached by the caller's own code and by nothing else — a hostile page cannot make a
browser send it — so a request authenticated by rule 1 is not exposed to CSRF and the check does not apply to it.
Enforced in one place, `POST /api/cms/write`: `if (!req.accessGrant) { …the existing X-CMS-CSRF check… }`. A
request with a cookie and **no** bearer still needs the header, exactly as today.

*A token never issues a token* (`handleControlCommand`'s rule): the `token` verb refuses agents whole (D16), and
`AccessTokenLogic.issue` also refuses when `getActingAgent()` is set — the backstop for a caller that is not the
verb. ⚠ The requirements' drafted line *"a token cannot issue a token"* is now reached only by that backstop;
through `run`, the answer is D16's *"`token` can't be run through an agent."*

**D3 — every tool acts through the logged-in character.** ⚖ *You must be logged in to do anything.* The program
opens its game connection **when it starts** (D6) — that is the token's sign-in, and the character arrives as at any
login. The REST calls then go through the shipped bridge, unchanged in its rule: `CmsSession.runAsSessionPlayer`
resolves the acting Avatar and **fails closed without a loaded one**. Only *who the caller is* generalizes, in the
private `resolveSessionAvatar`: when `req.accessGrant` is set (D2), the Avatar is
`PlayerApi.findAvatarByPlayerId(token.getPlayerId())` — the token's own character, never "the first loaded" — and
the root's claim is `{ acting: { actor, agent: token.toMark() } }`; otherwise the session path, byte for byte. The
body's circle scope is established as it is today. No new function, no new class, no bodiless path.

*What a caller without the program sees:* a valid token on REST while its character is not in the world gets what a
CMS tab with no game tab gets today — the gates' own denial on a null actor. No new line.

*Fail closed, at admission (both doors):* the token's user is gone, the character is no longer one of
`user.playerIds`, or the account or character is banned (`ModerationApi.entryRefusal`) → 401, nothing runs.

**D4 — the agent mark.** A root's acting claim may carry it: `{ acting: { actor, agent: AgentMark } }`, planted as
frame metadata `actingAgent`; `ExecutionContextApi.getActingAgent()` returns the nearest; `captureContinuation`
copies it and `runAsContinuation` / a continuation root replants it. Only `backend/` plants one (the existing
frame-mutator allowlist), from a credential the server resolved — it is never an argument. `ProvenanceLogic.recordImpl`
writes `ev.agent = { token, id }` when it is set. ⚠ W0 checks what `author` holds today:
`actingAuthorPath()` reads `getTemplatePath()`, and CLAUDE.md warns that every player Avatar shares one lineage
path. If two players' rows carry the same `author`, switch it to `getIdentityPath()` in W3 (the antipattern's own
fix) and note the `authoring_events` wipe on the MR.

**D5 — scopes and extent are enforced where the write happens, not at the door.** `AccessApi.agentRefusal(need,
path)`: null when no agent is acting; else `Refusal('token-scope-<tree>')` when the token lacks `need`, or
`Refusal('token-extent-path', { extent })` when `path` is outside the extent (`AccessToken.covers`, segment-wise).
Called first in the three write funnels, which know their tree — `TemplateLogic.saveTemplate` and its delete
(`write:content`), `DocumentLogic`'s plain `save`/`delete` (`write:document`; **not** the filing transports — a
release an office files through `run` is the office's act, not authoring), `SourceTreeLogic.write`/`mkdir`/`cp`/
`mv`/`rm` (`write:source`) — and in `CmsLogic.gateRead` (`need` null: extent only) and `DiagnosticLogic.list`
(the `pathPrefix` is forced inside the extent). Then the character's own gates run, unchanged: ⚖ *a token adds no
trust.* The same funnels serve an in-game `write`/`cp`/`edit` reached through `run`, so **`run` does not get around
a missing write scope.** `read` and `run` themselves are door scopes, asked by `admit`.

Beside it, the title predicates narrow: in `AccessRegistry.can`, `canAtPath`, `canMutateZone` and `heldExtents`,
when an agent with an extent is acting, a path outside the extent answers no. One line each, the same
`AccessToken.covers`. This is what holds a title act reached through `run` (an appointment at a business elsewhere)
to the extent.

`eval` through a token: `EvalController` asks `agentRefusal('write:source', parcel)` before anything — it is
authoring TypeScript. Under a token **with an extent**, an `eval` whose `--parcel` is outside the extent is refused
`token-extent-path`; inside, `runGoverned` already bounds it. No new `isWizard` asker (`lint:wizard-axis`).

**D6 — the program's game connection is the token's sign-in, and `run` rides it.** The MCP opens the game socket
at start, before it serves a tool, with `Authorization: Bearer` on the upgrade
request (Node's `ws` sets headers; a browser cannot, and no browser is meant to). `handleUpgrade` takes a bearer
header **before** the session check: `Backend.admitAccessToken(secret)` (any valid token: a `read`-only token
signs in too, and is refused `token-scope-run` at its first command) → 401 on any refusal → else
`handleWebSocketConnect(ws, userId, 'token:<tokenId>:<uuid>', { kind: 'player', clientIp, grant })`.
`handleUserConnect` sets the Interactive's credential before `Login`; `Login.enter()` on a token connection asks
`entryRefusal(playerId)` and calls `playCharacter(grant.getPlayerId())` — no roster, one character, the token's.
Everything after is the shipped path: a resident body gains a second connection; an absent one is stood up, enters
and is seen arriving.

`handleCommand`, on a connection with a credential, first calls `AccessTokenApi.admit(…, 'run')` again (revoked or
expired since → the refusal, and the socket is closed) and then the extent check: a token with an extent refuses
`token-extent` unless `giver.standsWithin(extent)`. A refusal answers as a `dispatch-response` with a `refused`
note, so the caller's `cmd()` resolves. The command root carries `{ acting: { actor: giver, agent } }`.

`Stuff.standsWithin(extent)` is rungs 1–2 of the shipped jurisdiction rule (own identity path under the extent, or
a `jurisdictionHost()` up the chain is); `SecurityApi.#inJurisdiction` calls it and keeps rung 3 (newborn). One
implementation, two askers. If the gate's raw-target call cannot go through the method (W0 checks), the method
forwards to a static the gate also calls — still one implementation.

*W0 spike, with a rule:* plant the token's extent as the command root's `jurisdictionBound` and run `look`, `go`,
`say`, `get`/`drop`, `inventory`, `clone` and one staff verb inside the testbed lot. **If all pass unchanged**, W4
plants it (every receiver outside the extent is then denied by the engine itself). **If any fails** (an ancestor
zone, a locality, a catalogue read as an out-of-extent receiver), W4 does not plant it, widens no exemption, and
the finding goes to the slate (*Deferred seams*). The plan does not rest on the spike passing.

**D7 — leaving.** A token connection's close is **always** a deliberate leave: `handleUserDisconnect` treats
`intentional` as `code === 4000 || interactive.getGrant() !== null`. When that connection is the body's last, the
body leaves the world as at a logout; when a browser tab still holds the body, nothing happens. The MCP program
also closes with 4000 on exit; the server rule covers a killed process. `AccessTokenApi.revoke` closes every
connection carrying that token id (a live socket still *reads* what the body perceives, so *stops working at once*
means closing it).

**D8 — a version is derived.** `version` is an opaque string: the first 12 hex characters of a sha256 over the
stored thing — content: `{ class, extends, data }` in the serializer `read` uses; document: `{ kind, data }`;
source: the file's bytes. `CmsLogic` computes it in one module-private function used by `read`, `stat`, `listTree`
(leaves) and `write`. `CmsWriteRequest.version` is **required**; a write to a path that does not exist names the
reserved absent version (a constant, `CMS_ABSENT_VERSION`, exported from `@saxonberg/types`; its literal is part
of the `write` tool's description, read at review).
`CmsLogic.write` compares and writes inside a per-`backend:path` serial section on the logic singleton, so two
versioned writers cannot interleave; a mismatch throws `CmsError('stale', …, { version: current })` → **409**
`{ error: 'stale', reason: 'token-stale-version', version, message }`. `CmsWriteResult.version` is the new one.
*Why derived:* nothing is stored (no P6 line, no P22 question, no field on 1,500 rows), every other writer of a row
moves it without knowing versions exist (the producer census above), and it is the only shape a file on disk can
have. Ruled (G2). *What counts would have cost:* a `rev` on `Template` and `StoredDocument`, bumped in both `save()` and
`toBatchWrite()` and safe against the installer writing a fresh object over a row (which resets a count and lets an
old version match again), a `content` reset at deploy, and still a fingerprint for code files.

**D9 — `last used` is one narrow write.** `admit` stamps `lastUsedAt` through `DocumentApi.stampAccessToken` at
most once a minute per token (an in-memory last-stamp map on the logic singleton), so a tool call is one read and
usually no write.

**D10 — the secret is never kept in clear.** The `token issue` secret line is sent with tags `privacy:private`
(an on-air streamer's client already redacts on it — [livestream.md](../subsystems/livestream.md)) and
`record:never`, which `Avatar.handleMessage`'s frame-store write skips. `RodneyTokenController`'s secret line has
the same defect: **if** its `tell` takes tags, so the fix is the two tags on that one line, W2 adds them; **if it
needs anything more, Rodney is left untouched** and it is a deferred seam (C5).

**D11 — the MCP program.** `packages/mcp` (`@saxonberg/mcp`), a stdio MCP server on the official TypeScript SDK
(`@modelcontextprotocol/sdk`, with `zod` for schemas), run as `node --import tsx packages/mcp/src/main.ts`.
Configured by two environment variables, `SAXONBERG_URL` (default `http://localhost:2010`) and `SAXONBERG_TOKEN`.
**stdout is the protocol and nothing else writes to it** (logs to stderr; never launched through `pnpm run`, whose
banner corrupts the stream). Four files: `main.ts` (wiring, shutdown), `Tools.ts` (the five registrations),
`Rest.ts` (the CMS client: bearer header, typed errors), `Prose.ts` (reason code → the transcript's words; the
prefixes *Saved; live.* / *Not saved:* / *Refused:*). A fifth file, `GameConnection.ts`, is the socket-and-envelope client (exported as `@saxonberg/mcp/connection`); `run`
opens one **at start** (D3: nothing acts until the character is logged in) and holds it until exit; a start that
cannot sign in exits with one line on stderr, and a socket lost mid-session (a world restart) is reopened once on
the next tool call. The package depends on `ws`, the SDK, `zod` and
`@saxonberg/types`; **`@saxonberg/wire` depends on it**, never the reverse.

**D12 — withdrawn.** It folded Rodney's stream tokens into this store; ruled out (C5). The number is kept so D13–D15
do not move.

**D13 — the drive runs through the MCP.** `packages/wire/tests/mcp.dirty.wire.test.ts` spawns the program with the
SDK's `StdioClientTransport` against the run's own world and calls the tools as an agent would (*Test & gate
strategy*).

**D16 — a command can refuse agents.** A view (or one subcommand) declares **`agents: refused`**; absent means
allowed (opt-out, as ruled). `CommandDefinition.agentsFor(sub)` reads it, beside `compellableFor(sub)`.
`CommandGiverMixin`'s dispatch, once it has resolved the view and subcommand and **before validators, binding and
the controller**, refuses `agent-refused` (`{ verb }`) when `ExecutionContextApi.getActingAgent()` is set. It reads
the **mark on the root**, not the connection, so a refused verb is refused however an agent reaches it: typed
through `run`, inside an alias, or as a line of a `do` script the agent started. The row
`content/reasons/command/agent-refused.yaml` says *"`{{ verb }}` can't be run through an agent."*; the program
prefixes *Refused:*. `lint:view-keys` pins the key on both surfaces. `help <verb>` says so where it already says a
verb's `compellable` rule (same renderer, one more line — W0 finds it; its wording follows that line's shape and is
shown in the MR).

⚠ An emote typed bare (`smile`) or by sigil reaches no view of its own ([emotes.md](../subsystems/emotes.md),
three dispatch paths). The catalogue's dispatch asks the same question of the `emote` view's definition, so all three
paths answer as `emote` does. W0 confirms where those paths meet the dispatcher.

**The views marked in this build** (lens 4 — what IS playing is refused; operating and administering stay open).
Platform pack, `content/platform/cmd/`:

| family | view | marked |
|---|---|---|
| combat | `combat/fight.yaml` | the whole verb (all twenty subcommands, `status` and `assess` included — one rule a person can predict) |
| combat | `combat/attack.yaml`, `combat/defend.yaml`, `combat/intervene.yaml`, `combat/shoot.yaml` | whole verb |
| votes | `social/gathering/poll.yaml` | subcommand `vote` (a juror's vote is this one, on the jury's poll) |
| votes | `governance/election.yaml` | subcommand `vote` |
| votes | `governance/bill.yaml` | subcommands `support`, `oppose` (a member's position on a bill) |
| votes | `civics/court.yaml` | subcommand `decide` — **if** W0 finds it casts a juror's or judge's decision rather than filing one |
| votes | `social/gathering/forum.yaml` | subcommand `vote` |
| speech | `social/speech/say.yaml`, `shout.yaml`, `whisper.yaml`, `dm.yaml`, `reply.yaml`, `hail.yaml`, `call.yaml`, `talk.yaml`, `broadcast.yaml` | whole verb |
| emotes | `social/speech/emote.yaml`, `flourish.yaml`, `react.yaml` (not `soul.yaml` — W0) | whole verb; bare and sigil emotes through `emote` |
| chat lines | `social/gathering/chat.yaml` | the line-sending form only (the fallthrough that posts to a channel); `list`, `join`, `leave`, `who`, `history`, `mute` stay open |
| chat lines | `stream/tune-post.yaml` | whole view (`tune <target> <message>` posts a line) |
| token | `shell/token.yaml` | whole verb — so an agent neither issues, lists nor revokes |

**Not marked — allowed through an agent (owner, 2026-12-13: allow all four):** `forum post` / `forum reply`,
`inventory/throw-at.yaml` and the arcana pack's `cast` / `zap` at a target, `election stand`, `party` and `group`
management, and `bill draft` / `file` / `sign` / `veto`. A pack's own combat or speech verb is its author's to mark.

**D14 — a tree and a path; a content row as YAML** (G1). The tools' `tree` maps onto the CMS backend 1:1 —
`code` → `source`, `content` → `content`, `documents` → `document` — in the program's `Rest.ts`; no path is
inspected to guess a tree. For `content`, the CMS gains a **row form**: `GET /api/cms/read?…&form=yaml` and
`CmsWriteRequest.form: 'yaml'` (default `json`, the editor's, unchanged). In the YAML form the body is the row as an
author writes it in a pack — `class:`, `extends:` when present, `data:` — rendered and parsed in `CmsLogic`
(`SourceTreeApi.parseYaml` is the mudlib's parser; W0 finds its emitter). A YAML write passes `class`, `extends` and
`data` to `TemplateApi.saveTemplate`, under its shipped gates: naming a class is a code-naming field and meets the
code-trust lockdown ([access.md](../subsystems/access.md)) exactly as it does from the shell's `write --class`.
The version is over the stored row, so both forms see one version. Converting in the server, not the program, keeps
the program free of a YAML dependency and lets the editor adopt the form later. ⚠ W0 checks whether
`CmsLogic._writeContent` creates a row at a path that has none (a YAML write with the absent version must).

**D15 — `run`, a question and a long act** (G6). *A question:* when a `prompt` envelope arrives before the
`dispatch-response`, `run` returns the lines so far and the question's text, and the program remembers the pending
prompt; the **next** `run` is sent as that prompt's answer (the `prompt` inbound message), not as a command — what
typing at an open prompt does. So a token connection takes three inbound message types: `command`, `prompt`, `ping`.
*A long act:* `run` waits at most 60 real seconds for the `dispatch-response`, then returns the lines so far and
*Still running.*; what arrives afterwards (the rest of the lines, the late envelope's outcome) is kept and returned
at the front of the next `run`'s answer. One command in flight at a time stays the connection's rule: a `run` sent
while an act is still running is sent to the game as typed, and the game answers as it would a person typing
mid-act.

---

## ⭐⭐ Host placement

| new thing | host | what composing it claims about the rest of that host |
|---|---|---|
| the `token` verb | `Avatar`'s own `commandContributions.self` (beside `recall`) | every player's body affords it. NPCs do not compose `Avatar`, so *"an NPC holds none"* is structural. A **guest** is an Avatar with no account and is refused (G3 `token-no-account`). P13's third test: this is a connection-and-account fact (a token is an account's), which is what a player-only host is for. No field and no method lands on `Avatar` — the view line is all. **P2 — ruled yes (2026-12-13).** |
| a person's tokens | **no host** — documents, found by card key | a person who never issues one holds nothing (P2's opt-in rule) |
| the credential (`getGrant`) | `Interactive` | **P2 — ruled yes (2026-12-13).** Of all connections, only an MCP's `run` socket answers non-null. The case for it: every connection was vouched for by something (a session or a token), `Interactive` already carries `sessionId`, `arrivedFrom` and `arrivalWatching` (per-connection facts, mostly null), and the alternative is a side map in `ConnectionManager` keyed by socket id. Share answering yes: token connections only. |
| `standsWithin(extent)` | `Stuff` | **P2 — ruled yes (2026-12-13).** Every Stuff answers it, and every Stuff is already asked it (the dispatch gate asks each receiver under a jurisdiction bound). It is the shipped rule moved beside `jurisdictionHost()`. Share for which the answer is meaningful: all (anything with a path or a place). |
| `agent` on `AuthoringEvent` | the ledger row | absent on rows made by hand |
| the agent mark | root-frame metadata, beside `actingAuthor`, `circleScope`, `jurisdictionBound` | a root with nobody's agent has none |
| `AccessToken` | `lib/identity/` (beside `User` and the provider profiles — who a caller is) | — |
| `agents:` | the command view (and a subcommand), beside `compellable:` | absent on every view that allows agents — most. An opt-out key is empty on most hosts by design; the ruling chose opt-out |
| reason rows | `content/reasons/token/` | a new family folder; under 25 |

No guard re-narrows a host anywhere above. The one "no on most hosts" is the Interactive credential, ruled.

---

## Convention conformance

- **Module categories** — Api (`api/access-token.ts`, ending `SecurityApi.decorateApiClass(AccessTokenApi)`), logic
  singleton (`platform/idea/api/AccessTokenLogic.ts`, `extends ApiLogic`, methods gated
  `FromModule('/api/access-token#AccessTokenApi')`), value class (`lib/identity/AccessToken.ts`), controllers (`platform/idea/cmd/shell/token/`), command view, reason
  rows, kind declaration. `backend/` and `services/` are outside the mudlib taxonomy. **`packages/mcp` is a new
  top-level workspace package** — outside `src/mud/` entirely, so no module category applies; the owner said yes
  to it and its two dependencies (2026-12-13).
- **Import boundary** — nothing in `src/mud/` imports `backend/`; `backend/` calls `AccessTokenApi`. The mudlib
  hashes with whatever `StreamLogic.hashToken` uses today (verify: `SecurityApi` or a `node:crypto` import inside
  `platform/idea/api/**`, which may import outside `src/mud/`).
- **Module scope** — declarations only; `AccessTokenApi`'s tail registration is the sanctioned exception.
- **Verbs on objects** — no new static takes a world object first (`lint:object-verbs` stays 0): actors are
  context-derived; `standsWithin` is a method.
- **`.js` in imports** — relative imports carry none. ⚠ The MCP SDK's **package subpaths** end in `.js`
  (`@modelcontextprotocol/sdk/server/mcp.js`) because its export map names them so; that is a package specifier,
  not a file extension. Confined to `packages/mcp`.
- **P3 refuse / skip / throw** — every token failure is a `Refusal` (reason row) or a 401/403/409 with a reason
  code; a save that persisted but did not go live says so (`reloaded: false`, G3 `token-not-live`); `--expires`
  over a year refuses rather than clamping.
- **P4 no duck typing** — the credential is read by `interactive.getGrant()`; nothing is cast.
- **P5 the model decides** — admission, scope and extent are decided in `AccessTokenLogic` / `AccessToken`;
  routes, the inbound handler and the controllers ask and render.
- **P6 persistence** — D1 (documents, kept, marked to go with accounts); `AuthoringEvent.agent` lands in
  `authoring_events` (`reset: wipe`, depends on nothing kept); the credential is not persisted.
- **P7 load on use** — a token is read by path at the call; no boot entry, no catalogue, no warm.
- **P22 no shims** — D4's possible `author` key change (the collection wipes nightly). Nothing else stored moves.
- **P23 a protected subtree** — `/platform/access-tokens/` sits under `/platform`, held by the executive's seat and
  staff. W2 proves three things: a plain `DocumentApi.save`/`delete` there is refused to its titleholder (`filed`);
  `ls`, the CMS tree and `findByKey` reached from a command do not list a `secret` kind (if generic `findByKey`
  serves a secret kind to any caller, gate it — `accessTokensOf` is the only reader); and `title readers /platform
  public` exposes nothing. A token document holds a hash and no secret, so a read by exact path discloses a grant's
  shape, never a way in.
- **P24 narrow writes** — `fileAccessToken` creates and refuses an existing path; `stampAccessToken` changes one of
  two fields, read inside the document write funnel; both gated to one module, the path derived from the hash.
- **P26** — no file moves, except `Session`'s client half into `packages/mcp` (W5): every wire file imports
  `Session` from `@saxonberg/wire/harness`, which keeps exporting it, so no importer changes.
- **P27** — the bearer header is integration and ends in `backend/`; the record receives a neutral mark.
- **Lint gates this build must pass** — `lint:family` whole, and by name: `lint:imports`, `lint:module-scope`,
  `lint:object-verbs`, `lint:lib-statics`, `lint:wizard-axis`, `lint:schema` (after `pnpm gen:schema` for the
  `authoring_events` doc change), `lint:command-views`, `lint:view-keys` (the three options' keys; the new `agents` key pinned on `view` and `subcommand`), `lint:one-word`,
  `lint:folders` (`shell/` reaches 24 views), `lint:untitled`
  (the `/platform/access-tokens` branch is under the platform claim), `lint:wire-content`, `lint:test-bootstrap`,
  `lint:mixin-names` (no new mixin), `lint:antipatterns`. ESLint's `no-restricted-syntax` (no exported helper) and
  the client's own lint for the editor change.

---

## Waves

Each ends at one commit, pushed. `pnpm test:near` + the touched packs' tests + `lint:family` gate every wave; the
full suite runs at `/finalize` only.

### W0 — checks and one spike (no product code)

Answer each in the plan, in place, before W1:

1. `authoring_events.author` for two different players after one save each — same string or not (D4).
2. The `jurisdictionBound` spike (D6) and its rule.
3. Does `DocumentApi.findByKey` return a `secret` kind's documents, and to whom (P23).
4. `Avatar.handleMessage` → `RecordApi.record`: where a tag can skip the write; whether a frame's tags reach it (D10).
5. `SecurityApi.#inJurisdiction` on a raw target vs. a method on `Stuff` (D6).
6. `lint:view-keys`: the option keys `token issue` needs. (`type: duration` with `max:` is pinned — use it for
   `--expires` if an option may carry it; the over-a-year refusal must still read as the transcript's line.)
7. Install `@modelcontextprotocol/sdk` in a scratch dir; confirm `McpServer`, `StdioServerTransport`, the client's
   `StdioClientTransport`, and the tool-registration call against the installed version (do not write W5 from memory).
8. How `StreamLogic.hashToken` hashes inside the mudlib (the import boundary).
9. A real-time formatter for *"until 12 January"* / *"3 minutes ago"* — search `GrammarApi`, `lib/time`, the press's
   date code; if none, the two functions go on `AccessToken`.
10. Whether `CmsLogic._writeContent` creates a row at an empty path, and the mudlib's YAML emitter (D14); whether
    `RodneyTokenController`'s `tell` takes tags (D10); how a typed answer reaches an open prompt on the socket (D15).
11. Which scaffold place has a prop whose description the drive can edit and `look` shows; which code file the PM
    seat may write (step 10 rewrites a file with its own bytes).

12. D16's census, confirmed against the files: what `court decide` does; the `chat` view's line-sending form and
    how a subcommand-less fallthrough takes a key; where bare and sigil emotes meet the dispatcher; where `help`
    prints `compellable`; any vote-casting or speech view in a non-platform pack
    (`grep -rlE "vote|ballot" packages/content/*/content --include=*.yaml | grep /cmd/`).

**Acceptance:** the twelve answers recorded here. **Commit:** `plan(mcp): W0 — the checks`.

✅ **W0 done (2026-12-13).** Code reads plus one throwaway spike test (deleted). No product code. Surprises: the
spike failed at the first receiver (the command's own controller); `findByKey` serves a secret kind; `--expires 3y`
cannot reach the transcript's line through `type: duration`; `chat`'s line form has no subcommand to carry a key.

**Answers (W0, 2026-12-13)**

1. **Two players write the same `author`.** `actingAuthorPath()` reads `getActingAuthor().getTemplatePath()`
   (`platform/idea/api/ProvenanceLogic.ts:32-37`, written at `:54-56`). Every character is cloned from one row,
   `TemplatePaths.primaryAvatar` = `/platform/agent/PrimaryAvatar` (`lib/paths.ts:42`), with the per-player path on
   the separate identity axis (`EmbodyController.ts:683-691`, `asIdentityPath`), so `getTemplatePath()` returns the
   same row for everyone (`lib/stuff/Stuff.ts:568`, against `getIdentityPath()` at `:614`). **Not a stop:** every reader
   goes through `ProvenanceApi.authorOf` (`eventsFor` has no production caller), and the readers already *expect* an
   identity: `DiagnosticLogic.clear` compares the author to `subject.getIdentityPath()` (`:458-459`), and its `mine`
   filter keys on identity (`:429`). `onlineAuthor` does `findByTemplatePath(author)` (`:204-210`), which on the row
   path finds every resident body and throws (caught, so nobody is told). `ChattelLogic` (`:181-182`) turns the author
   into a `player` owner keyed on identity elsewhere, and `CreditRouting.resolve` (`:62`) credits it. So the old key
   is a live bug in all four readers and **the switch fixes them**. → D4: W3 switches to `getIdentityPath()` and fixes
   the `AuthoringEvent.author` docstring (`lib/standing/AuthoringEvent.ts:16`, `:60`). The MR notes the
   `authoring_events` wipe.
2. **Spike: FAIL. W4 does not plant the bound.** The harness is a real `PrimaryAvatar` in a `Location` at
   `/world/testbed/lot-1/yard`, with real views and controller rows seeded, running `av.executeCommand(line)` under
   `runRoot(av, 'executeCommand', …, { acting: { actor: av }, jurisdictionBound: '/world/testbed/lot-1' })`. That is
   `SandboxLogic.runGoverned`'s plant (`:875-881`) with the actor claim `handleCommand` uses. The same lines with no
   bound dispatched cleanly. With the bound, **every verb failed at the same receiver**: `look`, `inventory`,
   `say hello`, `get pebble`, `drop pebble`, `go north`, `clone /stuff/thing/pebble`, `ls /world/testbed/lot-1`, and
   `title` (the staff verb). Parse, match and bind all passed. The failure was `SecurityError: sandbox boundary denied
   onCreate()` on the **freshly cloned controller** (`CommandGiver.ts:2069`, `StuffApi.clone(controllerPath)`). A
   controller's identity is its kernel row (`/platform/idea/cmd/…`). It is unhosted and stamped before register, so
   no rung of `#inJurisdiction` admits it (`api/security.ts:1337-1352`; rung 3, the newborn rung, needs a null path).
   `CommandController` declares no `boundaryRole`, so it is `place`. The engine cannot bound a command root today
   without exempting controllers, which D6 forbids. → D6 and W4: no plant; the extent stays the `handleCommand` check
   (`standsWithin`) plus D5's title narrowing. The finding goes to *Deferred seams*.
3. **`findByKey` serves a secret kind.** `DocumentLogic.findByKey` → `onlyReadable(findByKeyImpl(…))` (`:1724-1730`,
   `:183-189`, `:265-288`) filters only by `AccessApi.mayRead(path)`, with no secret check, and so does
   `listOfKind` (`:1717-1720`, `:152-154`). `/platform` has no `readers:` setting, so it is **public**
   (`AccessLogic.ts:157`). Any acting character, or a system root, therefore gets every `access-token` document from
   `DocumentApi.findByKey('access-token', 'playerId', …)` or `listOfKind('access-token')`: a grant's scopes, extent,
   name and hash, not the secret. Both Api statics are ungated consumer surface (`api/document.ts:318`, `:332`).
   `ls` and the CMS tree **do** hide a secret kind: `list` filters it (`DocumentLogic.ts:148-149`), `foldersUnder`
   excludes it (`:221-235`), and `LsController.ts:145` and `CmsLogic.ts:394-398` use only those two. A read by exact
   path still serves it (`readGated` → public `mayRead`), which P23 accepts. → P23 and W2: `findByKey` and
   `listOfKind` skip secret kinds in the logic, and `accessTokensOf` reads through the module-private `findByKeyImpl`.
   One W2 test asserts it.
4. **The record skip has a home, and tags reach it.** `Avatar.handleMessage` → `RecordApi.record(this, frame)`
   (`lib/character/Avatar.ts:1880`) → `RecordLogic.record`, which already drops body-less frames
   (`platform/idea/api/RecordLogic.ts:267`). `MessageFrame.tags` exists (`packages/types/src/index.ts:44`) and the
   whole frame is passed. A scene sets tags with `Scene.tags([...])` (`lib/message/Scene.ts:117`), and the constants
   live on `MessageApi`'s tag table (`api/message.ts:101-103`, `Privacy.Private`). → D10: the skip is one line beside
   `:267`, and `record:never` joins that tag table.
5. **The method can carry the rule.** The gate calls `#inJurisdiction(ctx.target, bound)` on the **raw** target
   (`api/security.ts:1696`). Each hop is `#hostOf(raw)`, which calls `jurisdictionHost` on the raw object and unwraps
   the result (`:1259-1272`), so the walk never re-enters the proxy gate. A `Stuff.standsWithin(extent)` built the same
   way can be the one implementation, and the gate can call it on the raw target: unwrap at each hop
   (`ProxyApi.unwrap` is already used at `Stuff.ts:569`), rung 1 on `getIdentityPath()`, rung 2 on each host's
   `getTemplatePath()`, with `#underExtent` (`:1216-1218`) inlined. The newborn rung 3 stays in the gate. Mark it
   `@Final` (a subclass override would be a jurisdiction escape, since the gate trusts it). → D6: no forwarding static
   is needed. ⚠ Since W0.2 failed, W4's only asker is `handleCommand`'s extent check. Moving the rung into `Stuff` is
   still the one-implementation rule, but W4 may decide to leave `#inJurisdiction` untouched and have the method call
   nothing shared. Record the choice.
6. **The option keys, and `--expires`.** Pinned option keys (`scripts/check-view-keys.ts:109-130`): `type`, `values`,
   `granularity`, `min`, `max`, `default`, `description`, `validators`, `multiple`, `short`, and others. `--scope`,
   `--extent` and `--expires` need nothing new. ⚠ `type: duration` **cannot** produce the transcript's two lines. Its
   refusal is the shared `bad-duration` row (*"'soon' is not a length of time this takes — write it like 90s, 15m, 2
   hours or a week."*, `CommandLogic.ts:3374-3386`, `reasons/…/bad-duration.yaml`), not *"Try 30d."*. Worse,
   **there is no year unit** (`api/grammar.ts:125-132`: s · m · h · d · w · fortnight), so `--expires 3y` would read
   as unparseable, never *"A token lasts a year at most."*. → W2: `--expires` is `type: string`. The controller parses
   it with `GrammarApi.parseDuration` and refuses with two `token` rows (`token-expires-unreadable`,
   `token-expires-max`). The year cap is checked in `AccessTokenLogic.issue`. For `3y` to reach the cap line, W2 adds
   `y · year · years` (365 d) to `DURATION_UNITS`. That is a shared vocabulary change, harmless to every duration slot
   (it only widens what parses), recorded as W2's decision. The alternative is the transcript changing to name days.
7. **The SDK, installed** (`/tmp/claude-1000/s/158513120366/scratchpad/sdk-probe`; Node 22.14):
   `@modelcontextprotocol/sdk` **1.32.2** (ESM + CJS, `engines.node >=18`, exports `./*` → `dist/esm/*`),
   `zod` **4.6.7**, and the SDK's peer is `zod ^3.25 || ^4.0`. The repo has no `zod` today. An import smoke ran green.
   - `import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'`: `new McpServer(serverInfo: { name,
     version }, options?)`, then `registerTool(name, { title?, description?, inputSchema?: ZodRawShape | schema,
     outputSchema?, annotations?, _meta? }, cb: (args, extra) => CallToolResult | Promise<…>)`. The result is
     `{ content: [{ type: 'text', text }], isError? }`. `server.connect(transport)` and `server.close()` exist.
     `tool(…)` is deprecated, so use `registerTool`.
   - `import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'`: `new
     StdioServerTransport(stdin?, stdout?, { maxBufferSize? })`, defaulting to the process's own streams.
   - `import { Client } from '@modelcontextprotocol/sdk/client/index.js'`: `new Client({ name, version },
     options?)`, then `connect(transport)`, `listTools()`, and `callTool({ name, arguments })`.
   - `import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'`: `new StdioClientTransport({
     command, args?, env?, stderr?, cwd? })`. ⚠ The child's env is **only** `HOME LOGNAME PATH SHELL TERM USER` plus
     `env` (`dist/esm/client/stdio.js:26`, `:67-70`). The drive must pass `SAXONBERG_URL` and `SAXONBERG_TOKEN`
     explicitly; it inherits nothing else, not even `NODE_OPTIONS`. `stderr` defaults to `'inherit'`. → D11 and D13
     stand as written.
8. **The hash.** `StreamLogic` imports `{ createHash, randomBytes } from 'node:crypto'` directly
   (`platform/idea/api/StreamLogic.ts:45`): `hashToken` = sha256 hex (`:1532-1534`), and the secret is
   `randomBytes(32).toString('base64url')` (`:445`). `platform/idea/api/**` may import outside the mudlib.
   → `AccessTokenLogic` does the same; no `SecurityApi` route is needed.
9. **No formatter fits; the two go on `AccessToken`.** Nothing words a **real** date as *"12 January"*. The game
   calendar's months are invented (`lib/time/DefaultCalendar.ts:24-37`), and the one real date shown in game is
   `toLocaleDateString('en-US')` (`WikiRegistry.ts:360`, *"1/12/2026"*). For *"3 minutes ago"*:
   `GrammarApi.aboutSpan` is real-time but says *"about 3 minutes"* (`api/grammar.ts:620-635`).
   `EmploymentLogic`'s `agoWords` runs on the game clock and is module-private (`:304-310`), and `ModerationLogic`'s
   `ageWords` is module-private (`:1455`). → W2: the two words go on `AccessToken` as the plan's fallback says. W2
   decides the time zone a real date is told in (server-local, as the wiki, or UTC) and records it.
10. **A new row, the emitter, Rodney's line, and the prompt answer.**
    - (a) `CmsLogic._writeContent` **refuses** a path with no row (`CmsError('not-found', '… creating templates is
      out of scope')`, `platform/idea/api/CmsLogic.ts:656-662`). The shipped create door is
      `TemplateApi.writeTemplate(path, { class, extends, data })`, which has its own title gate and is what the
      shell's `write -c` uses (`platform/idea/cmd/shell/WriteController.ts:143-151`).
    - (b) The mudlib has **no public YAML emitter**. `SourceTreeApi.parseYaml` (`api/source-tree.ts:198`) only
      parses. `PackLogic` and `SourceTreeLogic` `import YAML from 'yaml'` and call `YAML.stringify`
      (`PackLogic.ts:16`, `:2239`), which a logic singleton may do.
    - (c) `RodneyControllerBase.tell(context, text)` takes **no tags** (`RodneyControllerBase.ts:110-117`); it
      builds its own scene.
    - (d) A typed answer reaches an open prompt as inbound **`prompt-response`** `{ promptId, response: string }`
      (`backend/inbound/index.ts:61`, `inbound/prompt.ts:16-28` → `interactive.handlePromptResponse`). The harness
      sends it with `Session.answerPrompt` (`wire/src/harness/session.ts:1365`). A prompt arrives as envelope type
      `prompt` (`:847`).
    - → D14 and W1: a YAML write at the absent version **creates** through `TemplateApi.writeTemplate`, never
      `saveTemplate`, and `CmsLogic` imports `yaml` for the render. → D10 and W2: Rodney is untouched and his line
      stays a deferred seam. → D15 and W4: the three inbound types are **`command` · `prompt-response` · `ping`**,
      plus `prompt-cancel` (an answer may also be a cancel). The plan's word `prompt` meant `prompt-response`.
11. **Where the drive edits, and the code-file gap.**
    - *Content:* the annex lot, `/world/testbed/annex/place/lot` (`packages/content/test-fixtures/content/world/
      testbed/annex/place/lot.yaml`). It is a `Locale` singleton whose `longDescription` `look` prints, and it sits
      under `ANNEX`, *"the one title a drive may take"* (`wire/src/harness/scaffold.ts`, staged with
      `Session.open(h, { parcels: [ANNEX] })`). The token's extent is `/world/testbed/annex`. No prop is needed: the
      lot's only prop, its TPA terminal, lives at `/world/testbed/thing/…`, outside the annex.
    - *Code:* ⚠ **no ready file.** Title over a source path is `can(actor, 'write',
      resolveSourceFolderZone(path))` (`api/access.ts:431-447`). That walks up to the nearest row of a folder class
      (`AccessRegistry.ts:483-505`), and a null slice is denied (`can`: `ownerOf('')` → null, `:176-179`). `/platform`
      has no such row, so the PM seat's `/platform` title covers **no kernel `.ts`**. The annex has no code at all.
      The test-fixtures `src/` files live under `/world/terminus/…` (pack root `/world/terminus`), titled to the
      `terminus` group and other groups. → W6 chooses one of two things and records it. Either stage a title over
      one terminus district that has a `src/` file (`/world/terminus/city/mayfield-row/agent/Walter.ts`, rewritten
      with its own bytes, using `parcels:` beyond the annex), or have step 10's *with title* leg write a **new**
      code file under a titled zone. The second is a hazard: a path under no pack root resolves into the kernel's
      `src/mud/` and dirties the worktree. Not a product gap: the requirements say *"with title and the wizard flag
      (staged)"*, and the staging is W6's.
12. **D16's census.** Every view in D16's table exists at its path except `shell/token.yaml`, which W2 creates.
    - *`court decide`* **casts**. `CourtDecideController` → `CourtApi.decide(case, verdict, duration)`: *"the jury
      pool decides … uphold … lift … vary"* (`api/court.ts:229-238`) enters the verdict itself, so it is marked as
      D16 said it would be. The advisory juror's vote is `poll vote` on the jury's poll, already marked.
    - *`chat`* ⚠ The line-sending form is the **view's own fallthrough**: `chat <channel> <message>` →
      `ChatPostController` is the view-level `controller` with `fallthrough: true` and args `channel` and `message`.
      No subcommand exists to carry the key. A fallthrough reads the **view's** key, as `compellableFor(undefined)`
      does (`lib/command/CommandDefinition.ts:378-381`). But a view-level `agents: refused` would also refuse every
      open subcommand, because a subcommand's key only overrides when present. → D16 and W4: the key takes **two
      values, `refused | allowed`**, the same shape as `compellable: never | consent` (P12). `chat` carries
      `agents: refused` at the view, and each open subcommand (`list join leave mute unmute who on history anonymity
      promote`) carries `agents: allowed`. `lint:view-keys` pins both values.
    - *Emotes* reach the dispatcher in **two places, not three**. Bare and sigil emotes share one inline branch,
      `CommandGiver._runChain`'s no-affordance fallback (`lib/command/CommandGiver.ts:1479-1530`): a catalog hit runs
      `speaker.emote(…)`, and a sigil miss (`parsed.emotePrefixed`, set by `parsers/msh.ts:35`, `:58`) runs
      `emoteFree`. Neither path has a view or a controller. `emote <text>` is an ordinary view (`EmoteController`).
      → W4 asks the `emote` view's `agentsFor` once, at the top of that branch, as D16 says.
    - *Help* prints `compellable` in `CommandDefinition.getHelpText` in two places: `:577-581` (view-level, verbs with
      no subcommands) and `:604` (per subcommand). Both read the module constant `COMPELLABLE_LINE` (`:713`), and the
      agents line goes beside them.
    - *Packs:* `grep -rlE "vote|ballot" …/cmd/` outside platform finds nothing. No pack ships a speech or combat
      view. `water`'s `social/pilot` (*"Pay a pilot for what they know"*) and arcana's `magic/*` are not playing in
      D16's sense. Nothing to mark.
    - ⚠ *Two table rows to reread at review* (lens 4, not changed here). `soul.yaml` is the emote **catalogue**
      (*"list / show / search … make / edit / delete … for the soul committee"*), which is operating and
      administering, not emoting. `hail.yaml` is *"Signal a sail in sight, or the harbor office"*, a harbor act. W4
      marks them as the table says unless the owner rules otherwise.
    - ✅ **Decided at /build (lens 4, the D16 rule: what IS playing is refused, operating and administering stay
      open):** `soul` is **not marked**. It is the catalogue and the committee's editing, and performing an emote
      goes through `emote`, which is marked. `hail` **stays marked**: a craft's people hear it, so it is speech at
      signal range. Both are in the MR for review.
    - ✅ **`agents: allowed` (decided at /build):** the key takes `refused | allowed`, shaped like `compellable:`.
      It is still opt-out (absent means allowed). `allowed` exists only so a subcommand can re-open a view the view
      marks; `chat` needs it, because its line-sending form is the view's own fallthrough.

### W1 — versions, and the content row as YAML (D8, D14)

> ✅ **W1 done** (`e80683edb0`). Version = 12-hex sha256 over the raw row (`class`, `extends`, `abstract`, `data`),
> `{kind, data}` or the file's bytes, with sorted-key JSON; `CMS_ABSENT_VERSION = 'new'`. The write runs the read gate
> first (a stale refusal never shows a version to someone who cannot read), then compares inside a per-`backend:path`
> queue on `CmsLogic`. YAML is the whole row (only `class`, `extends`, `abstract`, `data`); a create goes through
> `writeTemplate`; the JSON form cannot create. A `TemplateError` is now 400 `invalid`, not 500. Surprise: nine wire
> tests posted unversioned writes and now stat or read first (not yet run — W6's world). For review: a row deleted
> since the read says *"(now version new)"*; the editor has no reload button on a stale save (reopen the file).

`packages/types/src/index.ts` (N12, `CMS_ABSENT_VERSION`) → `pnpm -C packages/types build`. `CmsLogic`: the version
function; `read`/`stat`/`listTree` return it; `write(backend, path, body, version)` compares inside the serial
section. `api/cms.ts`: the signature and `CmsError`'s `stale` code + `version`. `CmsRoutes`: pass `body.version`,
400 when absent, 409 on `stale`. Client: `cmsClient.ts` and the `cms` store slice keep the read's version, send it,
adopt the result's, and show the stale refusal inline (the same message string). The in-game callers of
`CmsApi.write`, if any (`grep -rn "CmsApi.write"`), pass the version they read. D14's row form: `form` on the read
route and the write request, the YAML render and parse in `CmsLogic`.

⚠ W0.10: `_writeContent` refuses a path with no row, so a YAML write at the absent version creates through
`TemplateApi.writeTemplate` (the shell's gated create door), not `saveTemplate`. The mudlib has no public YAML
emitter: `CmsLogic` does `import YAML from 'yaml'`, as `PackLogic` does.

**Tests:** `CmsLogic` unit — per backend: read→write passes and returns a new version; a second write with the old
one is `stale` with the current version; a write by another door (`TemplateApi.saveTemplate`, `DocumentApi.save`, a
direct file write) between read and write is `stale`; two concurrent writes with one version → exactly one passes;
a new path with the absent version passes and with any other is `stale`. Route test: 409 body shape. Row form: a
YAML read parses back to the stored row; a YAML write of `data` alone equals the JSON write; both forms report one
version; a YAML write naming another `class` meets the code-trust gate.
**Acceptance:** those green; the editor saves twice in a row in a dev world. **Commit:** `feat(cms): a version on
every read, matched on every write`.

### W2 — the access token and its verb (D1, D2's issue rule, D9, D10)

> ✅ **W2 done** (`681f43ab2c`). The `access-token` kind and its transport, `AccessToken`, `AccessTokenApi`/Logic
> (`admit` gated `NetworkBoundary`, as Backend roots pass), the `token` verb with 14 reason rows, the `record:never`
> skip, a year unit in `DURATION_UNITS`; `findByKey`/`listOfKind` return nothing for a secret kind. Decided: an
> expired, unrevoked token keeps its name (the requirements: *listed as expired until revoked*), so it must be revoked
> before the name is reused — this narrows D1's last sentence; dates are told in UTC with no year; door refusal rows
> are fragments the MCP prefixes (*Refused:* / *Not saved:*); all five scope codes have rows. Owed: `agents: refused`
> on the view (W4), the issue-through-an-agent backstop (W3), revoke's socket close (W4). For review: a malformed
> `--extent` is cleaned up rather than refused; no rule on a token name's shape; a gone account or character reads
> *the game does not know this token*. The `/platform` titleholder can delete a token document (revoke, never forge)
> — the executive's pen, not a hole (/finalize rule).

Kind `content/kinds/…/access-token.yaml` (decide its folder with `lint:folders`; `kinds/shell/` exists);
`FILING_TRANSPORTS` gains `access-token`; `DocumentApi`/`DocumentLogic` N4; `lib/identity/AccessToken.ts`;
`api/access-token.ts` + `AccessTokenLogic.ts` (`issue`, `mine`, `revoke`, `admit`; `admit` asks
`ModerationApi.entryRefusal`); the view, three controllers, `Avatar`'s contribution line, reason rows, a help topic
if the harvest does not make one from the view; the `record:never` skip and the secret line's tags (and Rodney's line only under D10's condition). The
words of every line are the requirements' transcript, the drafted block included; a name already held is refused
(`token-name-taken`); `mine` returns expired tokens, marked, and not revoked ones.
`revoke`'s socket close is a stub until W4 (no token socket exists yet) — write the call, test it in W4.

⚠ W0.3: `DocumentApi.findByKey` and `listOfKind` serve a `secret` kind to anyone `/platform`'s public readers admit,
so both skip secret kinds in the logic and `accessTokensOf` reads through the private impl. ⚠ W0.6: `--expires` is
`type: string`, parsed in the controller and worded by `token` rows (`type: duration`'s shared `bad-duration` row is
not the transcript's line), and `y · year · years` is added to `DURATION_UNITS` so `3y` reaches the cap line.
⚠ W0.9: the date and *ago* words go on `AccessToken`; record the time zone. ⚠ W0.10: Rodney's `tell` takes no tags,
so Rodney is untouched (a deferred seam). ⚠ W0.4: the `record:never` skip goes beside `RecordLogic.ts:267`, and the
tag joins `MessageApi`'s tag table.

**Tests:** `AccessToken` unit (`covers` segment-wise: `/world/lot-7` does not cover `/world/lot-70`; scopes;
expiry); logic unit under `test-bootstrap` — issue shows a secret once and stores no secret (scan the stored
document and the frame store for the secret string); `mine` never returns one; revoke → `admit` refuses `revoked`
naming the token; expiry; default scope `read`, default expiry 30 days, a year's cap; a banned account's token is
refused; P23's three proofs; issue through an agent mark is refused. Wire smoke: `token issue` / `list` / `revoke`
answer `ok` and the envelope's notes carry the reason codes on refusals.
**Acceptance:** drive step 1 passes by hand in a kept world. **Commit:** `feat(access-token): issue, list, revoke —
a secret shown once`.

### W3 — the second way in, and the mark (D2–D5)

> ✅ **W3 done.** `requireCaller` on the five CMS routes (a GET asks `read` at the door, a POST admits any valid token
> — `admit`'s `need` is now nullable); the token's own character through the bridge, marked; `getActingAgent`, carried
> by every continuation (and the detached command body); `agentRefusal` in every funnel and first in each `CmsLogic`
> op; the four title predicates narrowed; `author` is the identity; the source write records authoring. Decided: the
> mark answers itself (`allows`/`covers`/`refusal` on `AgentMark`, one rule); a frame naming another actor or a system
> ends the mark's walk, command frames do not; a code path's extent is its namespace path (`moduleIdOfUrl`), so a
> file under no namespace is outside every extent; `tree` outside the extent is refused (no ancestor browsing); a
> source write's row is keyed on the sandbox display path; `agent-refused` landed now for the issue backstop (W4
> reuses it). Not run: the curl acceptance (no world this wave — W6's drive).

`AuthMiddleware.requireCaller`; `Backend.admitAccessToken`; `CmsSession.resolveSessionAvatar`'s token arm and the marked root (D3);
`Acting.agent`, `getActingAgent`, the continuation carry (`execution-context.ts`); `AccessApi.agentRefusal` and its
call sites (D5), the four title-predicate lines in `AccessRegistry`, `EvalController`; `sendCmsError` maps a
`Refusal` to 403 `{ error: 'denied', reason, message }` (the row's words); `AuthoringEvent.agent` +
`schema/authoring_events.yaml` + `pnpm gen:schema`; `ProvenanceLogic` (the mark; D4's key if W0 says so); the source
write's `recordAuthoring` and the `StudioLogic` double; the five CMS routes move to `requireCaller`.

⚠ W0.1: two players **do** collapse (every character's row is `/platform/agent/PrimaryAvatar`), and every reader
already expects an identity, so `actingAuthorPath` switches to `getIdentityPath()`. The MR notes the `authoring_events`
wipe.

**Tests:** a token call with its character loaded answers each op as that character's session does; with the
character **not** loaded, every op is denied (the bridge's rule, unchanged), and a token for character B does not
act as the same account's loaded character A. The census table's *no* rows: a bearer on `/api/git/status`,
`/api/studio/mixins`, `/auth/status`, `/api/cms/csrf` is not accepted. A bearer **and** a valid cookie with a
revoked token → 401 (no fall-through). A cookie with no bearer and no CSRF header → 403 as today. Scope and extent:
each tree's write without its scope; a path outside the extent for read, tree, write, diagnostics; `write:source`
held but no title → the character's own refusal (*you hold no title over …*). The mark: a token write's row carries
`agent`; a session write's does not; a continuation begun under a mark still reports it. `run`-less proof that the
funnels hold an in-game writer: a unit test plants a command root with an agent mark lacking `write:content` and
calls `WriteController`'s path.
**Acceptance:** with `curl -H "Authorization: Bearer …"` against a dev world: denied while the character is out of
the world; with the character logged in (a browser tab stands in until W4), tree, read, write (saved, live, a new
version), diagnostics. **Commit:** `feat(access-token): a token reads and
writes the trees as its character, marked`.

### W4 — the token's game connection, `run`, and commands that refuse agents (D6, D7, D16)

> ✅ **W4 done.** The bearer upgrade (any valid token signs in; 401 otherwise, never the cookie), the grant fixed at the
> `Interactive`'s construction (no `_setGrant`), `Login` straight to the token's character, `handleCommand`'s
> re-admission + extent + marked root, commands-only on a token connection, its close always a leave, `revoke` and a
> refused entry closing the token's sockets (`ConnectionApi.endTokenSessions`); `Stuff.standsWithin` is the one rung-1–2
> walk and the gate calls it; D16 on schema, lint, `CommandDefinition.agentRefusal`, help and 25 views. Decided:
> re-admission is `AccessTokenApi.readmit(tokenId, need)` (nothing keeps a secret; `admit` and `readmit` share one
> admission by id); a token-connection refusal is said to THAT connection only (the row's line + a `refused` envelope);
> every inbound root from a token connection carries the mark (a prompt's answer too); the gate is asked on the shape
> that CLAIMS the line (so `tune`'s other shapes stay open) and also in the bound and script paths (`_dispatchBound`) —
> the plan's "the root's mark covers `do`" was false, scripts skip `_runChain`; a bare emote names its word, a sigil
> emote names `emote`; an extent of `/` reaches everything. Surprise: W2's `token` verb raised two ceilings
> (`lint:subcommand-words` 61/59 — `token issue`, `rodney token`; `lint:controller-decisions` 492/489 — the token
> controllers), not fixed here. A command sent before the body's `session.link` welcome finds no connection and is
> dropped — the program (W5) waits for that frame. W2's smoke asserted three-space columns the wire delivers as one
> (relaxed to ` +`). `access-token-run` green twice on one world.

`WebSocketService.handleUpgrade` (bearer before session); `ConnectOptions.grant`; `Interactive` credential;
`Login.enter` straight to `playCharacter`; `handleCommand`'s admission, extent check and marked root;
`Application.processUserMessage` refuses every message type but `command`, `prompt` and `ping` on a token connection;
`handleUserDisconnect`'s leave rule; D16 — the `agents` key in the view schema and `scripts/check-view-keys.ts`,
`CommandDefinition.agentsFor`, the dispatcher's refusal, the reason row, the help line, and the key on every view
in D16's table; `revoke` closes sockets; `Stuff.standsWithin` and the gate's call to it; the
`jurisdictionBound` plant **only if** W0's spike passed.

⚠ W0.2: **the spike failed**: every verb was denied at its own freshly cloned controller (`onCreate`). No plant;
the extent is `handleCommand`'s `standsWithin` check plus D5's title narrowing. ⚠ W0.5: `standsWithin` walks raw
targets (unwrap each hop) and is `@Final`. ⚠ W0.10/D15: the inbound types a token connection takes are `command`,
`prompt-response`, `prompt-cancel` and `ping`. ⚠ W0.12: the `agents` key takes `refused | allowed` (a subcommand's
`allowed` opens it under a refused view; `chat` needs it for its fallthrough line form). Bare and sigil emotes meet in
one branch (`CommandGiver.ts:1479-1530`). The help line goes beside `COMPELLABLE_LINE` (`CommandDefinition.ts:577`,
`:604`). `soul` and `hail` are flagged for a lens-4 reread.

**Tests:** a wire file `packages/wire/tests/access-token-run.dirty.wire.test.ts` using a raw `ws` socket with the
header: no body in the world → connect → a bystander `standIn` at the place sees the arrival; `look` answers; kill
the socket without 4000 → the bystander sees the leave (not a held body); with a browser session on the same body,
the token socket's close leaves the body standing; a token without `run` signs in and its first command is `token-scope-run`; extent: walk out, the
next command is `token-extent`; revoke mid-connection → the socket closes; `mql-query` on a token socket is
refused; a banned account → refused at the door; `ConnectionApi.endSessions` ends it.
D16, **one unit test per marked family** (combat, votes, speech and emotes, chat lines, `token`): under an agent
mark the verb is refused `agent-refused` and its controller never runs; with no mark the same line dispatches; an
alias and a `do` script that reach a marked verb under a mark are refused; a bare emote and a sigil emote are
refused; an unmarked subcommand of a part-marked view (`poll ask`, `chat list`) runs. A content test walks D16's
table and asserts each view carries the key.
**Acceptance:** that file green twice on one world. **Commit:** `feat(access-token): run — a token's connection on
its character's body` and `feat(command): a view can refuse agents`.

### W5 — the MCP program (D11, D14, D15)

> ✅ **W5 done.** `packages/mcp`: `GameConnection` (moved out of `Session`, which extends it through three protected
> hooks — `intercept`, `onCommandStart`, `onProseRead` — no Risk 10 fallback), `Rest`, `Prose`, `Tools` (an `Agent`
> holding D15's state), `main`; 45 unit tests; a first cut of `mcp.dirty.wire.test.ts` (the five tools, green twice).
> Decided: the dispatch slot is a FIFO (`dispatch()`; `cmd()` keeps one-in-flight), so a `run` mid-act is sent as typed;
> a `run` answers every line since the last take (ambient lines too), and a door/agent refusal REPLACES the game's
> fragment line with the prefixed one; outcome = the result's `isError` (no status word); code that did not reload is
> *Saved, but not live*, content/documents always *live*; read/tree/diagnostics failures say *Refused:*, write failures
> *Not saved:*, a 401 always *Refused:*; `diagnostics`' `tree` is accepted and unused (the filter has no tree). Surprise:
> `--import tsx` resolves from the cwd, so the program runs from `packages/mcp` (README gives the repo-root form).

Merge master first (`session.ts` moved in `build/alpha-places`). Create `packages/mcp` (`package.json` with
`exports: { "./connection": "./src/GameConnection.ts" }`, `tsconfig.json`, `README.md` with the two-line setup for
Claude Code). **Move** `Session`'s client half out of `packages/wire/src/harness/session.ts` into
`packages/mcp/src/GameConnection.ts`: the socket, `receive`/`splitFrames`, the pending dispatch, the prose buffer,
the prompt list, `cmd`, `said`, `settle`, `cmdOrPrompt`, `close`, `plain`, and a static `connect(url, headers)`.
**A pure move**: `Session extends GameConnection` (imported from `@saxonberg/mcp/connection`), private members the
subclass needs become `protected`, the prose census stays in `Session` through one overridable hook, and
`harness/index.ts` keeps exporting `Session` and `plain` so no wire file changes. `packages/wire` gains
`@saxonberg/mcp` (workspace) and `@modelcontextprotocol/sdk` as devDependencies. Then the program's other four
files (D11), D15's question and long-act handling in `Tools.ts` over `GameConnection`, and unit tests for
`Prose.ts` and the tree mapping.

Tool schemas follow the requirements' table (`tree` is an enum of the three words). Descriptions are drafted from
its *does* column and listed in the MR description for the owner's read at review (G7).

⚠ W0.7: SDK **1.32.2** and zod **4.6.7** (peer `^3.25 || ^4.0`). Use `registerTool` (`tool` is deprecated).
`StdioClientTransport` passes the child only `HOME LOGNAME PATH SHELL TERM USER` plus `env`, so the drive passes
`SAXONBERG_URL` and `SAXONBERG_TOKEN` explicitly. A prompt is answered with `prompt-response`.

**Tests:** `packages/mcp` vitest — `Prose` gives every transcript line verbatim from its reason code, the drafted
block included; a `Rest` error of each status maps to the right line; a fake socket proves D15 (a prompt returns the
question and the next call is sent as its answer; a silent 60 s — the cap injected as a parameter, 50 ms in the test
— returns *Still running.* and the late lines lead the next answer). Regression for the move:
`boundary.wire.test.ts`, `call-security-pass.wire.test.ts`, `client-surface.wire.test.ts` and W4's file, unchanged
and green.
**Acceptance:** from the SDK client, all five tools answer against a dev world. **Commit:** `feat(mcp): the program
— five tools over the token's two doors`.

### W6 — the drive, the walk, the docs, the MR

> ✅ **W6 done** (the MR is the coordinator's). The blocking drive — steps 1–13 and 7b, one `it` each — green twice
> on one world; B2 and the walk recorded under *Drive record*; ten subsystem docs (one new, `access-tokens.md`). The
> drive found five defects, each fixed and committed (below). Decided: step 10 (and step 6's code half) rewrite the
> KERNEL's `/world/lounge/place/Bar.ts` as a wizard staged with `parcels: ['/world/lounge']` — the annex has no code,
> and no test-fixtures `src/` file is reachable from the CMS code tree (it is rooted at the mudlib); the refused leg
> writes `/world/substation/FloodedCell.ts`, a namespace the character holds no title over. Step 6's *diagnostics
> shows what broke* is proved with that code file: a content row has no diagnostics an extent-held token can read (a
> product gap, below). D15's question is `apps install testbed-notes` answered `no` (the character staged with 20z by
> `fundedAccount`, so the install asks rather than refusing). Step 9's document is rewritten at one path each run. Test
> ratchet: `lint:wire-content` 131 → 132 (test-only).

The drive file (*Test & gate strategy*); B2 (each checkpoint failed once on purpose, recorded);
`e2e/tests/mcp-walk.spec.ts`; the subsystem docs — a new `docs/subsystems/access-tokens.md` (the token, the two
doors, the mark, scopes and extent, the MCP program), and edits to `cms.md` (versions; the bridge's
token arm; the *requires an in-world Avatar* sentence), `connection.md` (the bearer upgrade, the leave rule),
`provenance.md` (the mark; the source-write row), `access.md` (`agentRefusal`, the narrowing), `document-store.md`
(the kind, the transport), `testing.md` (`GameConnection`; driving through the MCP). Leave
`CLAUDE.md`'s index line to the sweep. Open the MR with: the `authoring_events` note (D4), the tool descriptions
(G7), D16's help line and its *not marked* list, and the list under *Risks & opens*.

⚠ W0.11: step 3 edits the annex lot (`/world/testbed/annex/place/lot`, staged with `parcels: [ANNEX]`, extent
`/world/testbed/annex`). Step 10 has **no ready code file**: the PM's `/platform` title covers no kernel `.ts` (no
folder-class row on the path), and the annex has no code. Pick a staging (a terminus district with a `src/` file, or
a new file under a pack root, never under no root) and record it.

**Commit:** `test(mcp): the drive through the MCP, the walk` and `docs(mcp): …`.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `token issue/list/revoke` | `shell/token.yaml` | `Avatar.commandContributions.self` | the `access-token` kind declaration must be installed or the first `fileAccessToken` is refused `document-kind-undeclared` | kinds stand at boot as `DocumentApi`'s `needs` (existing); a token is read by path on use | `name` required — ⚠ a required arg with no default fails closed and silent in some binders (instrumentation.md): the drive types bare `token issue` and expects words |
| a token on REST | — | the five routes' middleware **and the token's character logged in** | the token document | by path, per call | scope per route; `version` required on write (400, not a silent overwrite) |
| a token on the socket | `handleCommand` | the bearer branch in `handleUpgrade` | as above | `playCharacter` stands up the one body | `run` scope at upgrade and per command |
| refusing agents | any view | the `agents: refused` line on the view | the view document | with the view | ⚠ silent if the key is misspelled — `lint:view-keys` refuses an unpinned key, and W4's content test walks the table |
| the mark | — | planted by `backend/` only | `AuthoringEvent.agent` | — | `ExecutionContextApi`'s frame-mutator allowlist already admits `backend/` |
| the MCP tools | — | the agent's client config (`SAXONBERG_URL`, `SAXONBERG_TOKEN`) | — | the program exits with one stderr line when either is missing or the sign-in is refused at start | zod schemas |

Each of these fails closed; the silent ones are the kind declaration (caught by W2's logic test) and the Avatar
contribution line (caught by the wire smoke).

---

## Acceptance-criteria coverage

| criterion | waves | drive steps |
|---|---|---|
| A person issues, lists and revokes access tokens; a secret is shown once and never again | W2 | 1, 12 |
| An agent reads, writes, checks and runs exactly what scopes and extent allow, and nothing its character could not; refusals say why | W3, W4, W5 | 2, 3, 6, 7, 7b, 8, 9, 10 |
| No write, from an agent or the CMS, overwrites a change it did not read | W1 | 4, 5 |
| The authorship record shows every agent save as the character's, marked with the token | W3 | 11 |
| A revoked or expired token does nothing; tokens survive a restart | W2, W3, W4 | 12, 13 |

Unmapped: none.

---

## Test & gate strategy

**Unit** (vitest, `test-bootstrap` where wired): W1's compare-and-swap, `AccessToken`, `AccessTokenLogic`,
`requireCaller`, the bridge's token arm, the funnels, D16's families, the mark and its continuation, `Prose`.
**Only the drive proves:** a real process speaking MCP over stdio to a real world; arrival and leave as a bystander
sees them; a restart.

**The blocking drive** — `packages/wire/tests/mcp.dirty.wire.test.ts`, on the run's own world, the scaffold only.
`player` steps use player verbs and MCP tool calls; staged steps say what stages them. Every step is `instant`.

| step | pace | how |
|---|---|---|
| 1 Issue | instant · player | `Session.open(h, { parcels: [lot], startLocation: <in the lot> })`; `token issue drive --scope read,write:content,run --extent <lot>`; read the secret from `said()`; `token list` has the name and not the secret; then `close()` (the body leaves) |
| 2 Read | instant · player | a bystander `Session` stands at the place first; spawn the program — **it logs the character in, and the bystander sees the arrival**; (`StdioClientTransport`, env from the run); then `tree content <lot>`; `read content <row>` → YAML and a version |
| 3 Write | instant · player | `write` with that version; a second `Session` (a bystander at the place) `look`s and sees the change |
| 4 Stale | instant · player | `write` with the old version → the transcript's refusal |
| 5 CMS vs agent | instant · staged (a session cookie + `/api/cms/csrf`) | `POST /api/cms/write` with the old version → 409, the same reason |
| 6 Diagnostics | instant · player | write a row that does not validate; `diagnostics` shows it; write it back |
| 7 Run | instant · player | no browser session is open for the character (step 1 closed it; the program has held the body since step 2); `run "look"` → the room's lines; close the program's client; the bystander sees the leave |
| 7b Refused through an agent | instant · player | a fresh program; `run "say hello"` → *`say` can't be run through an agent*, and the bystander hears nothing; a `Session` on the same body types `say hello` → `ok`, and the bystander hears it |
| 8 Extent | instant · player | the same program; `run "go <the lot's way out>"`, then `run "look"` → *runs only within …* |
| 9 Documents | instant · player | a token without `write:document` → refused; a second token with it → saved (the character holds the lot) |
| 10 Source | instant · staged (`{ wizard: true }` without title, then `{ offices: ['prime-minister'] }`) | `write:source` token, no title → the character's own refusal; with the seat → a code file rewritten **with its own bytes** passes (the tree stays clean) |
| 11 The record | instant · staged (`eval` / `stage()` reading `ProvenanceApi.eventsFor`) | step 3's row carries the token's name; step 5's session write carries none |
| 12 Revoke | instant · player | a `Session` types `token revoke drive`; each of the five tools answers *revoked* |
| 13 Restart | instant · staged (`restartWorld()`; `--expires 2s`) | a token issued before the restart still signs in and reads after it (a fresh program); a 2-second token is refused after 2 s |

The drive restores every row it edits and removes the tokens it issued, so it runs twice on one world.
⚠ `afterAll` asserts `git status --short packages/server/src` is empty (step 10 touches the source tree).
The drive also asks one question through `run` (a bare verb the binder prompts on) and answers it with the next
`run` (D15); the 60-second return is proved in the program's unit test, not here.
**No span steps, so no staged twins and no staging tool owed.** **Soak drive: none** (the requirements).

**The walk** — `e2e/tests/mcp-walk.spec.ts`, once at code-complete, because the client changes (W1): open the `cms`
card, open a row, save; change the row behind the tab's back through the REST door; save again and see the stale
refusal inline; type `token issue walk` and see the secret, `token list` and not see it. ⚠ `docs/testing.md`
§ *The e2e suite is RED on master — validate it before believing it*: run one shipped walk first.

**Pacing** — the drive file costs one boot (about six minutes) plus the run; iterate with `WIRE_BOOT=1
WIRE_KEEP_WORLD=1 WIRE_PORT=2013` and reboot only when source changed. `pnpm test` runs at `/finalize` only.

---

## Risks & opens

1. **`packages/mcp`** — ruled yes, with its two dependencies and the direction of the edge (the harness imports the
   program). `ws` becomes the program's dependency.
2. **The character stands in the world for as long as the program runs** — a whole agent session, often hours,
   mostly idle. It hungers, tires and can be acted on like any idle body, and everything it perceives is delivered
   to the program (which keeps only the lines since the last `run`). That is the ruling's shape (*logged in to do
   anything*), stated so nobody is surprised by it.
3. **`eval` through a token** (D5) is decided here as engineering — it needs `write:source`, and under an extent it
   runs only as `eval --parcel` inside it. It adds no line. The owner may want to rule it out entirely.
4. **Acts at a distance.** Standing inside its extent, a `run` token can still do what needs no title and no place
   (`dm`, `pay`, a `tpa` ride out — after which it is refused everything). The position check and the pen narrowing
   do not stop those; the jurisdiction bound would (D6's spike). Conduct rule 8 covers the rest, as the requirements
   say (*enforced mostly by extent*).
5. **A scoped `run` needs the character parked inside the extent.** A token connection brings the character in
   where it last stood; outside the extent, the room sees it arrive and every command is then refused.
6. **In-game writes reached through `run` carry no version** (`write`, `cp`, `edit` are not `CmsApi.write`). They
   are held by scope and extent (D5) but are last-write-wins, as they are for a person typing them.
7. **The Studio's saves stay unversioned** (the producer census). The requirements name the CMS editor.
8. **Revoking closes the token's sockets**, so the character leaves if that was its last connection (D7). It
   follows from *stops working at once*; it is also something that happens on its own.
9. **Two token stores ship** (C5, ruled). `rodney token`'s secret line still lands in the frame store unless D10's
   one-line condition holds.
10. **The `GameConnection` extraction** touches the file every wire drive imports. It is a pure move with a named
    regression set; if it needs more than the listed members, stop the move, write `GameConnection` in `packages/mcp` fresh from
    the same code, leave `Session` as it is, and record the duplicate as debt with its retirement (the direction of
    the edge is ruled; a program importing the harness is not a fallback).
13. **D16's edges** — the *not marked* list under D16 (forum posts, `throw-at`, a pack's `cast`), `fight status` /
    `fight assess` refused with the rest of `fight`, and `court decide` pending W0. **The requirements' two
    governance sentences still say *(the autopen)***; this plan says *marked as the office's act*.
11. **A YAML content write can name a class** (D14), which the CMS editor never could; it meets the shipped
    code-trust gate, and the owner may prefer it refused. (G8 is ruled: one set of defaults, `illustrate` deferred
    with its verb, *never another person's* owed to the law.)
12. **Stop and ask, do not guess:** W0.1 showing the authorship
    record cannot tell two players apart **and** a reader besides `authorOf` depending on the old key; W0.3 showing
    `secret` documents are enumerable by any command.

---

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| the mark on other ledgers (G5, ruled: later) | `ExecutionContextApi.getActingAgent()`, carried by every continuation; every ledger row already stamps `actId` | game-mcp-slate § 4, a new item |
| a server-side confirmation for grave acts | `AccessTokenApi.admit` | game-mcp-slate § 4.2 (already there) |
| the engine-held extent for `run` — ⚠ **the W0 spike failed** (W0.2): every verb under a bound is denied at its own cloned controller (`onCreate`; a controller is `place`, its identity a kernel row, stamped before register) | the command root's `jurisdictionBound`; a controller's boundary role | game-mcp-slate § 4, with the spike's findings |
| versions for the Studio and the shell's writes | `CmsLogic`'s version function and serial section | cms-slate |
| tombstone retention (revoked token documents) | `wipedWithAccounts` clears them nightly today | game-mcp-slate § 4.1 |
| Rodney's tokens on this store; `rodney token`'s secret out of the frame store (if not one line) | `AccessTokenApi`; the `record:never` tag | the-show-as-a-pack-slate |
| the YAML row form in the editor | `form: 'yaml'` on the same routes | cms-slate |
| marking a pack's own playing verbs | `agents: refused` on its views | each pack's author |
| delete / rename tools | `CmsApi` has neither | cms-connectors-slate Part 3 |
| a hosted MCP endpoint; an anonymous read-only MCP | — | the requirements' non-goals (nowhere) |
| the Compact's provision on agents and tokens | — | owed to the law (the requirements) |

---

## Critical files

Read first, in this order:

1. `docs/requirements/mcp-requirements.md` — the surface, the transcript, the drive.
2. `packages/server/src/backend/CmsSession.ts`, `CmsRoutes.ts`, `services/auth/AuthMiddleware.ts`.
3. `packages/server/src/mud/platform/idea/api/CmsLogic.ts`, `mud/api/cms.ts`.
4. `packages/server/src/mud/platform/idea/api/StreamLogic.ts:425-480`, `mud/api/document.ts:128-140, 620-695`,
   `mud/platform/idea/api/DocumentLogic.ts:786-835`, `packages/content/platform/content/kinds/stream/stream-token.yaml`.
5. `packages/server/src/services/websocket/WebSocketService.ts:100-215`, `backend/Application.ts:235-335`,
   `backend/inbound/command.ts`, `mud/platform/idea/Login.ts:200-260, 479-515`.
6. `packages/server/src/mud/api/execution-context.ts:126-200, 326-350, 420-490, 700-900`.
7. `packages/server/src/mud/api/access.ts:355-450`, `mud/platform/idea/registry/AccessRegistry.ts:160-365, 505-600`.
8. `packages/server/src/mud/api/security.ts:1665-1725` and `docs/subsystems/sandbox.md` § *The jurisdiction host*.
9. `packages/server/src/mud/platform/idea/api/ProvenanceLogic.ts`, `mud/lib/standing/AuthoringEvent.ts`,
   `src/schema/authoring_events.yaml`, `src/schema/documents.yaml`.
10. `packages/wire/src/harness/session.ts`, `world.ts`, `scaffold.ts`; `docs/testing.md` § *Two tiers*,
    § *The scaffold*, § *Attach or own*, § *Staging*.
11. `packages/content/platform/content/platform/cmd/shell/client-card.yaml`, `privacy.yaml`;
    `packages/server/src/mud/platform/idea/cmd/stream/rodney/RodneyTokenController.ts`;
    `packages/server/src/mud/lib/character/Avatar.ts:380-400`.
12. `docs/subsystems/cms.md`, `connection.md`, `provenance.md`, `access.md`, `document-store.md`,
    `call-security.md`, `record-layer.md`, `livestream.md` § *Tokens and the two doors*.

---

## Time to merge (updated 2026-12-13, after the no-Autopen and refuse-agents rulings)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| W0 | — | 1 h | no basis (twelve reads and one spike) |
| W1 versions + the YAML row form | W0 | 3 h | no basis |
| W2 the token and its verb | W0 | 3 h | no basis |
| W3 the second way in | W2 | 2.5 h | no basis (the Autopen and its reader census are gone) |
| W4 the game connection, run, refusing agents (~25 views, five family tests) | W3 | 4.5 h | no basis |
| W5 the program (the client moved in; questions and long acts) | W4 | 4 h | no basis |
| W6 drive (a boot + 13 instant steps, twice, plus B2) | W5 | 1.5 h | boot ≈ 6 min ([testing.md](../testing.md)); the rest unmeasured |
| walk | W1 | 30 min | no basis |
| `lint:family` · docs | — | 15 min · 1 h | no basis |

→ ≈ 20.5 h of build to MR-ready (W3 −1.5 h without the Autopen, W4 +1.5 h for D16), none of it measured yet. Risks
that add time: the harness move sprawling (+1 h), D16's emote paths not meeting the dispatcher in one place (+1 h),
a failed spike (0 — it is cut, not fixed).

---

## Owner rulings at review (2026-12-15)

- **Code writes titled by namespace path (`48d7824330`): confirmed.** The Prime Minister and title-holding wizards
  write code under their title.
- **`lint:subcommand-words` raised 59 → 61:** `token issue` (beside medicine's `issue`) and `rodney token` (beside
  the bare `token`) stay as agreed; the ruling is recorded in the ceiling comment.

## Master merges

- master ..aff2e211bf (2026-12-14, `392e2a609e`): brings alpha-places !870 (416 source files — Market Street and
  Saxonberg places, lighting renamed, TPA agencies as documents, the guild moved into the `saxonberg` pack, the
  harness login retrying on `ECONNRESET`). One conflict, `lint:wire-content`'s ceiling (now 133, the merged count).
  · drive/walk: the drive stands in the testbed annex, the lounge's `Bar.ts` and the substation's file, none of which
  it touched; but it changed testbed place rows (`clinic`, `cottage`, the electric lamp) and the lighting the testbed
  reads, so the drive is **re-run at /finalize** (unsure counts as touched) · suite: at /finalize · server, mcp and
  wire tsc clean after `pnpm install` (the new pack).

## Drive record

*(W6, 2026-12-13.)* The blocking drive is `packages/wire/tests/mcp.dirty.wire.test.ts` — fourteen checkpoints (steps
1–13 and 7b), one `it` each, every step through the MCP program spawned with the SDK's stdio client, except the
`token` lines (typed in a game tab, as a person types them) and the staged reads (step 5's cookie, step 11's
`storedRows`, step 13's `restartWorld`). Booted with `WIRE_BOOT=1 WIRE_KEEP_WORLD=1 WIRE_PORT=2013` after
`reset:db`; the later runs attach with `WIRE_REUSE=1` to the same world.

**Runs** (a box at load 8–27, other lanes running):

| run | world | result | wall | notes |
|---|---|---|---|---|
| probe (`d1`) | fresh | 10/14 | 340 s | found defects 1–3 below |
| 1 | fresh (reset, boot) | 13/14 | 314 s | step 7b red — defect 5 (the dismissed-prompt frame) |
| 2 | run 1's | **14/14** | 531 s | step 13's restart 452 s of it |
| 3 | run 1's | **14/14** | 866 s | step 13's restart 729 s of it (load 27) |
| 4 | run 1's | **14/14** | 618 s | after step 11 learned to wait for its rows (below) |

Steps driven: 14/14 on runs 2 and 3, on one world; between them the world also took a B2 pass. Every step but 13 takes
under a minute (step 6 waits on the out-of-process type-check: 15–48 s).

**B2 — each checkpoint broken once, red** (a mutated copy of the drive per break, `WIRE_REUSE`, step 13 skipped but
for its own break; the lot row put back between mutants, because a broken step 5 leaves the marker in it and poisoned
the next mutants in the first pass — steps 7–13 were re-run clean):

| step | broken by | red | collateral reds in the same run |
|---|---|---|---|
| 1 | drop a scope at issue (`--scope read,run`) | ✔ the issue line | 2–8, 10, 11 (the tab never closed) |
| 2 | mis-word the tree's line (`lots  (version …)`) | ✔ | 3–7, 7b, 10, 11 |
| 3 | send a wrong version on the write | ✔ *Not saved: changed since …* instead of *Saved* | 4, 5, 7, 7b, 11 |
| 4 | send the CURRENT version (not stale) | ✔ it saved | 5, 7, 7b, 11 |
| 5 | the browser sends the current version | ✔ 200, not 409 | 6, 7, 7b, 10, 11 |
| 6 | write a row that is NOT broken | ✔ it saved | (5, 7, 7b, 10, 11 — the first pass's poisoned lot) |
| 7 | mis-word the room's line | ✔ | 7b (the program never closed) |
| 7b | mis-word the refusal (`an agents`) | ✔ | — |
| 8 | do not walk out of the lot | ✔ `look` ran | 11 (read no rows — see below) |
| 9 | drop `write:document` from the second token | ✔ | — |
| 10 | drop `write:source` from the source token | ✔ *cannot write code* instead of *no title* | 6, 11 |
| 11 | look for the wrong token name (`drives`) | ✔ | — |
| 12 | list instead of revoking | ✔ | — |
| 13 | the short token lasts 30 days, not 2 s | ✔ the program signed in | — |

⚠ In the step-8 mutant, step 11 read **no** authoring rows for the lot at all, 70 s after `storedRows`-visible rows had
been written (the database shows them). Not reproduced; step 11 now polls for its two rows (30 s) before asserting.

**Defects the drive found, fixed and committed:**

| # | step | defect | commit |
|---|---|---|---|
| 1 | 6 | a YAML write naming a class that does not exist SAVED and went live — the annex lot became a place nobody could enter (test-login 500'd there) | `fix(cms): a YAML row whose class does not load is refused` |
| 2 | 12 | the bearer upgrade's 401 had no body, so every tool said *Refused: the game answered 401.* for a revoked, expired or unknown token | `fix(access-token): a refused sign-in on the socket says why` |
| 3 | 10 | ⚠ **pre-existing, for review:** no title anywhere admitted a CODE write — `sourceWriteRefusal` walked the sandbox display path (`/server/src/mud/…`), where no template row sits, for a FolderZone the venues no longer are; the Prime Minister was refused too. A file under a namespace is now also titled by its namespace path (`canAtPath`) | `fix(access): a code file is titled by its namespace path` |
| 4 | 7b | the program sent a typed answer raw (a choice or a thing wants its response or id) and passed MML entities through (`&quot;laptop&quot;`) | `fix(mcp): an answer goes as the client's would; lines read as shown` |
| 5 | 7b | the program took the game's *prompt-dismissed* frame for a new question, so an answer came back empty and its lines led the next `run` | `fix(mcp): the word that a question was answered is not a question` |

**Decisions the plan did not make:** step 10's staging (and step 6's code half) — the kernel's
`/world/lounge/place/Bar.ts`, rewritten with its own bytes by a wizard staged with `parcels: ['/world/lounge']`; the
refused leg names `/world/substation/FloodedCell.ts`. The test-fixtures `src/` files the plan named are unreachable: the
CMS code tree is rooted at the mudlib. `lint:wire-content` 131 → 132 (test-only). D15's question is `apps install
testbed-notes` answered `no`, the character staged with 20z (`fundedAccount`) so the install asks. Step 9's document is
rewritten at one path every run (there is no delete tool). The drive leaves the lounge's title with a test character
(the purge returns only the scaffold's), declared in its `dirtyReason`.

**Product gaps (P16 — reported, not built):**

1. **A content row has no diagnostics.** The pane carries runtime errors (keyed to the controller or the REST
   boundary, not the row) and code that does not compile, so *diagnostics shows what broke* holds for code only; a token
   held to an extent sees *No diagnostics.* for a row it broke. Requirements step 6 says *write a broken row;
   diagnostics shows what broke*. The drive proves the row half as a refusal at the write and the diagnostics half with
   a code file.
2. **A thing the game asks for with no candidates cannot be answered by name** (`lock` → *Lock what?* with nothing
   lockable). The game resolves a typed thing only among the matches it offered; the client cannot type one either
   (chips only). The requirements' `lock` / `the gate` example does not work as written.
3. A hand's authoring row stores `agent: null`, where the schema says the field is *present exactly when* the act came
   through a token. Readers treat both alike.

**The walk** — `e2e/tests/mcp-walk.spec.ts`, **1 passed (15 s)** against a test-world server on :2012
(`AUTH_MODE=test SAXONBERG_TEST_WORLD=1`, after `reset:db`) and vite on :5173. The setup was validated first with a
shipped spec, `commands.spec.ts`: 4 passed, 1 failed (*`inventory` lists a fresh avatar's born-with implant* — content
drift, red on master; this branch's client is untouched by it). What the walk sees: the `cms` card in build mode, a
file opened from the explorer and saved (*saved · re-resolves on next invocation*); an agent's write behind the tab's
back through the CMS's REST door on an access token; the tab's second save refused INLINE — *Not saved: changed since
you read it (now version 6be674a6ff6f). Read it again.* — and nothing overwritten; `token issue walk` showing the
secret and the *shown once* line; `token list` showing `walk  read  everywhere  until …  never used` and neither
secret. Screenshots in `e2e/test-results/mcp-walk-{1-saved,2-stale,3-token}.png`.

⚠ **The walk opens a script in the character's home, not a content row** (decided at W6). A test character can reach
no content row it may write by browsing: the explorer prunes the content tree to what the character may read, a title
over a nested parcel (the annex) does not show the folders above it (the root listed only `wiki`), and a row cannot be
created in a home (`writeTemplate` refuses it). Versions are one rule for every tree, so the stale refusal is the same
line. Two more things the walk met, both pre-existing: the card opens as a chip in the feed and must be brought up; and
a second `GET /api/cms/csrf` in the same session rotates the tab's token, so a tab then fails its next save with a bare
*csrf* — the walk writes behind the tab's back through a bearer token instead, which is the story anyway.

**Product gaps, continued:** 4. the explorer cannot reach a nested parcel's rows (above). 5. A CMS tab whose CSRF
token was rotated by another request in the same session says only *csrf*.

**/finalize re-run** (2026-12-15/16, at `ebbc370ffa` — after the audit batch and the alpha-places master merge; box
load ~13 for the drive). Nothing needed fixing: the drive and the walk passed as written against the audit's changes
(the secret on the typing connection, the mark with no id, the bearer refusal, prompt re-admission).

| run | world | result | wall | notes |
|---|---|---|---|---|
| 1 | fresh (`reset:db`, `WIRE_BOOT=1 WIRE_KEEP_WORLD=1 WIRE_PORT=2013`) | **14/14** | 974 s (tests 550 s) | step 13's restart 416 s, step 6 37 s; the rest under 16 s each |
| 2 | run 1's (`WIRE_REUSE=1`, no reset) | **14/14** | 275 s | step 13's restart 236 s, step 6 18 s |
| walk | fresh (`reset:db`), :2012 `AUTH_MODE=test SAXONBERG_TEST_WORLD=1`, vite :5173 | **1 passed** (8 s) | boot 92 s | second try — see below |

⚠ The walk's first try never ran: the test-world server on :2012 hung in boot — last boot line *[archive] no late
copy*, never *Ready*, the event loop alive (residency sweeps logging) — for ~12 h, until the waiting loop's `curl`
(no timeout) gave up; Playwright then started its own `pnpm dev` (the default world), which died on master content:
*failed to clone '/world/terminus/city/counting-houses/cash-and-carry': ThermalMixin.setThermalClockStamp: expected a
finite number >= 0, got -31.26* (the clock restored at 0 s on a fresh database). The retry — same reset, same clock at
0 s — booted in 92 s and passed. The hang did not reproduce; the cash-and-carry clone failure is master's, not this
branch's (the branch touches no thermal or clock code).

## /finalize audit

Each finding was checked in the code before it was fixed.

1. **Token Api ungated.** Confirmed. `issue`/`mine`/`listing`/`revoke` are gated to the three `token` controllers.
2. **A racing stamp could undo a revoke.** Confirmed. The PM has no single-field update, so stamps on one token now
   run one at a time (`DocumentLogic.stampAccessToken`). `lastUsedAt` is never written over a `revokedAt`. The stamp
   is `{ field, at }` (the `'revokedAt' in patch` probe is gone).
3. **The secret reached every connection the body has.** Confirmed. `token issue` sends the secret frame straight to
   the connection that typed the command, past the body and the record. A line on a token's connection, or on
   none, is refused `agent-refused` and issues nothing.
4. **A socket token with neither `read` nor `run`.** Confirmed. Refused at the upgrade (`token-scope-read`, 401).
5. **A bearer request whose character is not loaded ran unmarked.** Confirmed. Now refused 403 with a new row,
   `token-not-in-game` (product line: *your character is not in the game; the MCP signs it in.*).
6. **(a)** An exact-path `read` of an access token's record is refused to everyone. The logic reads it through a
   new transport read, `DocumentApi.accessTokenAt`. Stream tokens and the broadcast log are the same shape and are
   untouched (C5). **(b)** `id` was dropped from `AgentMark` and `AuthoringEvent.agent` (now `{ token }`) and from
   the socket session id (`token:<uuid>`). `endTokenSessions` already matched on the grant.
7. **Prompt answers on a token connection.** Confirmed. `prompt-response`/`prompt-cancel` are readmitted for `run`
   (shared `readmitToRun`). Scheduled continuations are filed separately.
8. **CMS serial-section key.** Confirmed. A source path is keyed on its resolved absolute path. Rows and documents
   are found by exact path, so their key was already canonical.
10. **`cp` gated only the destination.** Confirmed. The source's extent is now asked too.
11. **git publish/revert under a mark.** Confirmed. `write:source` and the extent are asked per file in GitLogic.
    For eval, the one funnel (`ScriptLogic.runSandboxed`, reached only by `EvalScript`) now asks it. The
    controller's gate stays as the plain refusal before the scratch is minted: a throw inside the jurisdiction's
    root is recorded as a runtime diagnostic.
12. **YAML create loaded a class before the title gate.** Confirmed. The title gate (create or edit) runs first.
14. **`lastStamped` grew forever.** Confirmed. Entries past their minute are pruned on each stamp.
15. **Emote reach.** Not a hole. A script statement that is a bare emote word is `unknown-verb` (the binder
    matches views only), `emote` is a view checked in `_dispatchBound`, and the bound path is checked. Chat under
    a mark: the post (fallthrough) is refused. `list`, `join`, `leave`, `mute`, `unmute`, `who`, `on`, `history`,
    `anonymity` and `promote` are allowed.
16. **Probes.** `setLeaveIntent` is now called through `PlayerApi.isAvatarStuff`. `holder()` reads the typed
    fields.
17. **Leftovers.** The dead studio provenance gate and its doc are gone. Wave and step references were removed
    from code comments. The MCP README links the subsystem doc.
18. **Bearer over plain http.** Confirmed. The MCP refuses at start (`Rest.urlRefusal`). Product line:
    *SAXONBERG_URL must be https:// unless it is this machine.*
