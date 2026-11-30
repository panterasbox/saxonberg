# Moderation go-live — implementation plan

Build 0 of the go-live order: the realm's enforcement seat, the four tools (delete · mute · eject · ban) with
emote-only as the lightest hold, the append-only record read three ways, `report` / `reports` / `appeal`, personal
`ignore` and `block`, the host's slur filter, automod, the Twitch relay's moderation half, the conduct code, and the
retirement of Global and Chat. It executes
[moderation-go-live-requirements.md](../requirements/moderation-go-live-requirements.md) (closed scope).
**Kind:** feature. **Leads from:** kernel; the first consumer is the Constabulary's own seats over Help, places,
accounts and the relay, all exercised by the drive.

Reuse ledger: [moderation-slate § 26](../slates/society/moderation-slate.md). Every row is accounted for in
*New substrate* and *Convergence* below.

⚠ **Read "Risks & opens § For the owner's eye" before `/build`.** Eleven places where the requirements were silent
or collide with shipped doctrine are closed here with a default and listed there.

## Grounding

Verified by opening the file, 2026-11-29, on `build/moderation-go-live` @ 564edc109.

**Governance**

- `packages/server/src/mud/lib/governance/Office.ts` — `OFFICE_APPARATUS` holds **eight** offices, not five
  (`prime-minister`, three speakers, `central-bank-governor`, `minister-of-finance`, `minister-of-trade`,
  `registrar-of-corporations`). `governance.md` still says five. `OfficeBranch = 'executive' | 'legislative'`.
  The High Constable is the ninth.
- `packages/server/src/mud/api/compact.ts` — `holdsOffice`, `isFounder`, `officeRoster`, `publicFaceOfOffice`,
  `assignOfficeForTest` (`@TestOnly`). Logic at `platform/idea/api/CompactLogic.ts`.
- Seat-held bodies are **Organization rows**: `packages/content/platform/content/compact/{executive,trade,treasury,press}.yaml`,
  `class: /platform/idea/Organization`, `appointingAuthority: { kind: office, office: … }`, `positions: […]`.
  A managed group owned by an office also exists (`soul`, `packages/content/platform/pack.yaml:26`).
- `packages/server/src/mud/lib/employment/Position.ts` — *what a seat grants is data on the seat* (`fulfills`,
  `purchases`). `EmployedMixin` (`lib/employment/Employed.ts:385`) composes on `Character`
  (`lib/character/Character.ts:119`) and has `getEmployments()` (sync), `isFulfilling()`, `buysFor()` (async).
- ⚠ Doctrine in force: *holding an organization's appointing authority does not let you do a position's work*
  (`house appoint` help, `packages/content/platform/content/platform/cmd/banking/house.yaml:78`; press.md § 2),
  and *nobody sits on every committee, not the founder* (governance.md). `house appoint <person> to <position> at
  <organization>` is the shipped way to fill a chart.
- `ParcelApi.extentsHeldBy(admits)` (`api/parcel.ts:138`) lists extents by holder; `AccessApi.heldExtents`.
- AppSettings carry an entrenchment tier per key (`lib/config/AppSettings.ts`; app-settings.md § The tiers);
  `config` is the Prime Minister's verb.

**Speech — where it is produced and where it is delivered**

- `lib/message/Vocal.ts` — `say` / `whisper` / `shout` return `VocalResult`, share one private send
  (`:199`), note the act at `:231` (`ReactionApi.noteReactableAct`).
- `lib/social/Soul.ts` — `emote(emote, opts)` `:256`, `emoteFree(text, …)` `:270`, act noted `:380`;
  `sharesPlaceWith(other)` `:357`.
- `platform/idea/ChannelCatalogue.ts` — `postToChannel` `:337` is the one fan-out for persistent channels;
  `audienceFor` `:309`; a 200-frame in-memory history ring per channel. Ad-hoc (group-DM) posts are composed
  inline in `platform/idea/cmd/social/ChatPostController.ts`.
- `lib/comms/Comms.ts` — `tell(target | targets, text, opts)` composes `speech.comms` frames (`:280–360`);
  composed only on `Avatar`. It notes **no** reactable act.
- `platform/idea/cmd/social/DmController.ts` + `packages/content/platform/content/platform/cmd/social/dm.yaml` —
  the `target` arg is `type: objects`, **`scope: ["~here", "~contacts"]`**, `cardinality {min 1, max 10}`,
  `onShortage: error`. `~contacts` (`api/mql/relations.ts:89`) resolves kept people through `avatarOfPlayer`, so a
  name you do not keep — or keep but who is not in the world — fails at the binder with the cardinality shortage
  note (`CommandApi.applyCardinalityPolicy`, `api/command.ts:2093`: `controller-rejected:insufficient`). **That is
  the shipped "stranger" outcome**; there is no stranger reason row.
- `platform/idea/api/StreamLogic.ts` — `post` `:250` (tune out, `relay.tryAcquireSend` `:277`) and
  `dispatchInbound(service, n)` `:305` (the one intake for Twitch, YouTube and Kick → `StreamRelay.deliver`).
- `lib/message/Sensor.ts` — `onMessage` → `filterMessage` (drop/transform) → `handleMessage`.
  `lib/character/Avatar.ts:1611` overrides `filterMessage` (`holdIfUnreachable`); `:1621` `handleMessage` is the
  record layer's one producer (`RecordApi.record`). `MessageApi.isCommunicative(topic)` exists.
- Free-text command views (`greedy: true`) in the social/stream categories: `say shout whisper hail emote react chat
  dm reply broadcast forum status name calendar soul tune-post program rodney`. `HailController` and
  `CallController` compose their own scenes.

**The line and its speaker**

- `platform/idea/ReactionRegistry.ts` — `acts: Map<commandId, {subjectId, scope, …}>` (TTL 5 min),
  per-Interactive gutter ring of 256 `{frameId, commandId}`; `actInfo(commandId)`, `resolveGutter(interactive,
  frameId)`. Reached through `ReactionApi` (`api/reaction.ts`). `react --msg <#>` is the precedent
  (`…/cmd/social/react.yaml`).
- `packages/client/src/components/phone/LinePressMenu.tsx` — the long-press menu (`LineAction[]`).
- Record layer (`api/record.ts`): `record`, `recent(limit)`, `backfill`, `recall` — **no read takes an owner**;
  rows keep body + tags, no speaker (`schema/player_frames.yaml`).

**Emotes**

- `lib/social/EmoteGrammar.ts:30` — `SlotKind = 'stuff' | 'free'`; the header records that `enum` was dropped
  because moderation was deferred. `EmoteGrammarRunner` is bound to its emote (`bind`, `render`).
- Emotes are documents (`packages/content/platform/content/kinds/emote.yaml`, catalogued by `SoulCatalogue`); the
  roster is the `expression` pack (`packages/content/expression/content/emotes/`, 34 rows; e.g. `dance.yaml` has
  `manner: { kind: free, optional: true }`). No emote is named `mute`, `ban`, `block`, `ignore`, `report`,
  `delete`, `eject`, `appeal`.
- The manner vocabulary is **not yet written**: go-live-slate § 4.6 (commit db55ed925) only records that about
  thirty manners are to be drafted for the owner to edit.

**Attention and privacy**

- `lib/social/Contacts.ts` — `addContact`, `removeContact`, `contactsByLabel`, `allContacts`; `friends` and
  `foes` are reserved lists that stand even empty (`:299–303`). Entries are `{kind:'avatar', playerId}` or NPC paths.
- `lib/social/NotifyPolicy.ts` / `NotifyRule.ts` — `onMessage: 'full' | 'summary' | 'silent'`;
  `styleMessageFrom` is built and unwired; `resolveNotifyRule` is async (`GroupApi.isMember`).

**Accounts, sessions, places**

- `lib/identity/User.ts` — `playerIds`, `compactPlayerId`, linked profile ids, `ANONYMOUS_PREFIX = 'anon:'`.
- `backend/Application.ts` — `handleUserConnect` `:237–300` (guest principal `:258`; `interactive.recordOrigin(clientIp, …)`
  `:285`), `findOrCreateUserFromProvider(provider, profile)` `:408` (called from `backend/Backend.ts:346` with no
  request in hand). `services/websocket/WebSocketService.ts:217` derives the client IP (first `X-Forwarded-For` hop).
- `platform/idea/Interactive.ts:189` — `origin {ip, country}`, in memory only. `ConnectionApi.originOf` → country.
- `backend/Backend.ts:450` — `closeAllConnections()` only; no per-user close. There is no `quit` verb; a dropped
  socket runs `Avatar`'s sign-out retirement, which **holds** a body that is acting, fighting, dying, in water or
  carried (`lib/character/Avatar.ts:1890`).
- `platform/idea/Login.ts` — a command giver with a verb allowlist (`embody`, `play`; `:143`), `enter()` `:186`.
- `lib/spatial/Mobile.ts` — `traverse` steps (`:425–450`): step 2 is the mover's own `beforeTraverse(via)`
  (`callTraverseHook`, `:474`; `Combatant.ts:628` is the one implementer and chains inner ones); step 6 is the
  destination's optional `canEnter` (`lib/boundary/Exitable.ts:213`, called at `Mobile.ts:1052`).
- `platform/idea/cmd/charactergen/EmbodyController.ts:127` — `NAME_DENYLIST` (five reserved words) + `NAME_RE`.

**The relay**

- `backend/TwitchRelayReader.ts` — subscribes `channel.chat.message` only (`:172`), drops every other
  notification (`:59`), and `normalize` (`:210`) drops `message_id`. `backend/TwitchClient.ts` takes an injected
  transport and has a test-only factory (`:261`).
- `RelaySpeaker` (`packages/types/src/index.ts:6165`) — `in-game | external | external-linked`, no platform user id.
- `platform/idea/StreamRelay.ts` — `deliver` `:323`, a history ring, `tryAcquireSend` (a private token bucket,
  `:292–312`), the overlay sentinel. `services/auth/AuthRoutes.ts:392` — `GET /auth/twitch/reauth?scope=<allowed>`,
  the incremental-scope flow.

**Content, docs, tests**

- `packages/content/platform/content/subjects/{help,global,chat}.yaml`; a vanished subject file **archives** the
  Subject and its Channel (chat.md `:495`, content-packs.md `:327`).
- Document kinds are declarations (`<root>/kinds/<kind>.yaml`); a pack's kind rows land at `root + dir/leaf`.
  Pack roots nest (`/world`, `/world/terminus`, `/world/terminus/eternal`).
- Refusal reasons are rows: `packages/content/platform/content/reasons/<code>.yaml` (`says:`, `facts:`, `topic:`).
- Collections: one doc per collection in `packages/server/src/schema/` (49 files; e.g. `forum_events.yaml`),
  tables generated by `pnpm gen:schema`.
- `backend/FrontRoutes.ts:111` — `GET /api/front`, anonymous. `packages/client/src/components/StartScreen.tsx:582–592`
  — the footer's Discord and Privacy links.
- Staging that ships (testing.md § Staging): `Session.open(handle, {offices, committees, characters, parcels, …})`,
  `backend/TestHooks.ts` (`/auth/test-*`), `testharness` (`…/cmd/system/testharness.yaml`, `testOnly: true`),
  `eval`, `restartWorld()`, the scaffold at `/world/testbed`. ⚠ `testharness body-kill` on a live player is
  reported broken by build-1; nothing here uses it.
- No top-level view or `defaultAliases:` uses `mute`, `eject`, `ban`, `delete`, `report`, `reports`, `appeal`,
  `ignore` or `block` (grep over every pack's `content/`). `delete` exists only as a subcommand (`calendar delete`,
  `soul delete`, `group delete`).

**In flight** — `origin/build/the-exchange` (16 commits ahead of master) rewrites `lib/comms/Comms.ts`
(−169 +158) and moves the `dm` / `reply` / `chat` / `broadcast` **views** onto `MessagesApp`
(`the-exchange-plan` D3, W2). It does not touch `DmController`'s body, `ChannelCatalogue`, `ChatPostController`,
`Vocal`, `Soul` or `Sensor`. `tell`, `receptionRefusal` and `holdIfUnreachable` survive on `CommsMixin`.

## ⭐⭐ New substrate

| # | thing | ledger row | why |
|---|---|---|---|
| N1 | Office `high-constable` (one more `OFFICE_APPARATUS` entry) | *the seat that holds the realm* — generalize | data in the existing constant |
| N2 | Organization row `/compact/constabulary` | same row | a row; the `executive` / `trade` shape |
| N3 | `Position.moderates` (grant data) + `Position.exOfficio` | *what a seat grants* — generalize | two fields on the existing value class |
| N4 | ~~`EmployedMixin.moderationGrants()`~~ → `ModerationLogic`'s own read + `ModerationApi.moderates(bodyId)` (D23) | same row | the grant stays data on the seat; the read is moderation's |
| N5 | collection `moderation_events` + `ModerationEvent` Document | *an append-only log precedent* — reuse the shape | **genuinely new store** (D1); `forum_events`, `accountability_events` are the shape |
| N6 | collection `account_addresses` + `AccountAddress` Document | *the client's address* — generalize | **genuinely new** (D7): searched `User`, `Interactive.origin`, `ConnectionLogic` — nothing persists an address |
| N7 | `ModerationApi` + `ModerationLogic` | genuinely new | no Api owns sanctions: searched `AccessApi` (title, not conduct), `SocialApi` (attention), `CompactApi` (seats), `AccountabilityApi` (in-fiction harm) |
| N8 | `ModerationRegistry` (state singleton) | genuinely new | the live cache, node modes, buckets and held lines need one state home; `ReactionRegistry` is the shape |
| N9 | `ModeratedMixin` on `Avatar` | *the sanction* — genuinely new | the object face of N7 (D2); verbs live on objects |
| N10 | value classes `Sanction`, `ModerationNode`, `HostFilter`, `TokenBucket` | `TokenBucket`: *throttling* — generalize (StreamRelay's private bucket moves into it); the rest genuinely new | one concept each |
| N11 | `SlotKind 'enum'` + `EmoteSlot.vocabulary` / `open` | *typed emote slots* — revive | the slate's own design |
| N12 | document kind `emote-vocabulary`, row `manners` | *the manner vocabulary* — reuse | P10: a list nothing writes is a document |
| N13 | kind `conduct-code`, row `/platform/conduct/current` in the **platform pack** (D21, re-planned at W0) | *the conduct code's home* — reuse the tree | content only |
| N14 | `ConnectionApi.endSessions(userId, notice)` | *ending a session* — genuinely new | searched `ConnectionManager`, `Backend`: only `closeAllConnections` |
| N15 | envelope `line-retracted`, `RecordApi.retract(key)`, event `Events.LineRetracted` | genuinely new | no chat line can be removed today; one primitive serves `delete` and the Twitch retraction |
| N16 | `ContactsMixin` reserved lists `ignored`, `blocked` + `ignores()` / `blocks()` | *personal mute of a person* — generalize | two more reserved lists beside `friends` / `foes` (D9) |
| N17 | `RelaySpeaker.externalId`, `NormalizedInbound.messageId` | *the relay* — generalize | two fields |
| N18 | `backend/ModerationRoutes.ts` (`/api/conduct`, `/api/moderation/log`) | *a public read* — reuse the route shape | the `FrontRoutes` category |
| N19 | staging: the sanction clock offset, Twitch staging route | owed tools | Test & gate strategy |

Not new, deliberately: no new hook (the mover's `beforeTraverse` and `filterMessage` are shipped), no deny-wins
`can()` (D11), no new lint gate, no boot entry, no new module category.

## ⭐⭐⭐ The surface, by kind

### Api statics

New Api `ModerationApi` (`api/moderation.ts`, ends `SecurityApi.decorateApiClass`), forwarding to `ModerationLogic`
(`platform/idea/api/ModerationLogic.ts`, template `/platform/idea/api/moderation`). No static takes a world object
first (`lint:object-verbs`): the acting seat comes from execution context (`AccessApi.requireActor` pattern).

| static | signature | not P1 / P12 / P13 |
|---|---|---|
| `act` | `(request: ActRequest): Promise<ActAnswer>` — delete · mute · emote-only · eject · ban; target by subject, line or report; node; duration; rule | orchestration across the record, the offender's bodies, sessions and the relay — an Api's job; no existing call sanctions anyone |
| `amend` | `(entry: number, change: {lift?: true; until?: number; rule?: number}): Promise<ActAnswer>` | appends; never an edit |
| `file` | `(kind: 'report' \| 'appeal', request): Promise<FileAnswer>` | reports and appeals are entries in the same record |
| `resolve` | `(entry: number, how: 'release' \| 'dismiss' \| 'false-positive'): Promise<ActAnswer>` | the automod overrides and a report's handling |
| `queue` | `(): Promise<QueueRow[]>` — open reports, flags, appeals inside the actor's reach | a read of the record |
| `history` | `(view: 'public' \| 'mine' \| 'reach', page): Promise<LogRow[]>` | the three reads; `public` is callable with no actor |
| `conduct` | `(): Promise<ConductCode>` | reads the one document by path |
| `resolveSubject` | `(words: string): Promise<ModerationSubject \| Refusal>` | D4; reads accounts, never belief |
| `hostFilterRefusal` | `(text: string): Refusal \| null` — sync | pure text check for the sites that are not expression (names, list names, profile lines) |
| `admitExternal` | `(service, externalId, node, text): Promise<Refusal \| null>` | an external chatter has no body to ask |
| `signupRefusal` | `(address: string \| undefined): Promise<Refusal \| null>` | the backend's question at account creation and guest entry |
| `noteAddress` | `(userId, when: 'signup' \| 'signin', address): Promise<void>` | the only write of N6 |
| `warm` | `(subjectKey: string): Promise<void>` | load on use (D3) |
| `tune` | `(key: string, value: string): Promise<ActAnswer>` | bounded threshold change, logged |
| `setClockOffsetForTest` | `(ms: number): Promise<void>` — `@TestOnly` | N19 |

Additions to existing Apis:

| static | on | reason |
|---|---|---|
| `ConnectionApi.endSessions(userId: string, notice: Mml): Promise<number>` | `api/connection.ts` | sessions are `ConnectionApi`'s concept |
| `RecordApi.retract(key: RetractKey): Promise<void>` | `api/record.ts` | the frame store is `RecordApi`'s; an owner-less **write**, no read is added |
| `ReactionApi.actsBy(subjectId): string[]` *(only if `delete` by person is needed — it is not; omit)* | — | listed to say it is **not** added |

### Mixin methods

| method | mixin (hosts today) | reason |
|---|---|---|
| `moderationGrants(): Promise<ModerationGrant[]>` | `EmployedMixin` (every `Character`) | the header sentence is *what a job lets you do*; siblings `isFulfilling`, `buysFor`. Async because an ex-officio seat asks `CompactApi.holdsOffice` |
| `ignores(speaker: Stuff): boolean`, `blocks(sender: Stuff): boolean` | `ContactsMixin` (`Character`) | reads two of the person's own lists; sync |
| `expressionRefusal(expr: Expression): Refusal \| null` | **new** `ModeratedMixin` (`Avatar` only) | D2 |
| `beforeTraverse(via: Exit): TraversalGuard` | `ModeratedMixin` | the mover's say (step 2); chains the inner one as `Combatant` does |
| `moderationSubject(): ModerationSubject` | `ModeratedMixin` | account, or guest principal |
| `owedNotices(): Mml[]` | `ModeratedMixin` | what the login prints |

`Expression` = `{ kind: 'speech' | 'emote', node: ModerationNode, text: string | null, freeSlots: string[], private: boolean }`
— `text` null and `freeSlots` empty means every byte is authored.

### Protocols / interfaces

None new. `beforeTraverse` (Mobile's optional mover hook) gains its second implementer; `filterMessage` gains one
line in `Avatar`'s override.

### Value classes

| class | file | concept | built |
|---|---|---|---|
| `Sanction` | `lib/moderation/Sanction.ts` | one act folded with its amendments: `isActiveAt(now)`, `until`, `classOf()` (hold · sentence), `covers(node)`, `noticeFor()`, `publicLine()`; `Sanction.parseDuration('10m' \| '7d' \| 'permanent')` | by `ModerationLogic` from `ModerationEvent` rows |
| `ModerationNode` | `lib/moderation/ModerationNode.ts` | where an expression lands: `realm` · `place:<path>` · `channel:<subject id>` · `relay:<service>:<channel key>`; `covers(other)`, `label()`, `ModerationNode.of(stuff \| channel \| relay ref)` | at every admission and act |
| `HostFilter` | `lib/moderation/HostFilter.ts` | the host's list and its matcher: fold (NFKC, zero-width and combining stripped, look-alike and leet folds), whole-token compare, joined single-letter runs; never a substring | once, lazily, from the operator's file |
| `TokenBucket` | `lib/moderation/TokenBucket.ts` | a refill bucket (`tryTake(now)`, `waitMs(now)`) | by `ModerationRegistry` and `StreamRelay` |

`ModerationSubject`, `ModerationGrant`, `ActRequest`, `ActAnswer`, `LogRow` are types exported from
`api/moderation.ts` / `lib/moderation/Sanction.ts`.

### Documents, kinds and catalogues

| thing | where | why a document, not an Idea |
|---|---|---|
| kind `conduct-code` | `packages/content/platform/content/kinds/conduct-code.yaml` (`shipped: {dir: code}`, `titled`, `paper`) | nothing writes it at runtime; read by path |
| row `current` | `packages/content/platform/content/conduct/current.yaml` → `/platform/conduct/current` (re-planned at W0, D21) | `{version, preamble, rules: [{number, title, text, added?}], notCovered, enforcement}` — § 15 draft v0, eight rules |
| kind `emote-vocabulary` | `packages/content/platform/content/kinds/emote-vocabulary.yaml` (`shipped: {dir: vocabularies}`) | a word list; P10 |
| row `manners` | `packages/content/expression/content/vocabularies/manners.yaml` → `/expression/vocabularies/manners` | `{words: [...]}` — about thirty, drafted in W2 for the owner to edit |
| reason rows | `packages/content/platform/content/reasons/` — listed in W0 | refusals are rows |
| settings | `packages/content/platform/content/settings/moderation.yaml` | dials |

Collections (a record that grows with actions fails document-store rubric 2):

- `packages/server/src/schema/moderation_events.yaml` — owner `ModerationEvent`
  (`/lib/moderation/ModerationEvent`), subsystem `moderation.md`, `sandbox: refuse`, `reset: keep`, invariants
  *append-only* and *no row holds an address*. Fields: `n` (the entry number people type), `at` (real ms), `kind`
  (`act · amend · report · flag · appeal · resolve · mode`), `act` (`delete · mute · emote-only · eject · ban ·
  slow`), `subjectKey` (`account:<userId>` · `guest:<playerId>` · `twitch:<id>` · `youtube:<id>` · `kick:<id>`),
  `playerId` (the character acted on, for the notice and a character ban), `level`, `node`, `until` (ms, or null for
  permanent), `class`, `seat` (`{organization, position, label}` or `{automod: <check>}`), `actorPlayerId` (never
  public), `rule`, `refers` (the entry amended, reported about or appealed), `note`, `evidence[]`
  (`{at, topic, tags, body}`), `line` (`{commandId}` or `{relayId}`), `held` (`{commandText}`), `twitch`
  (`{called, ok}`). Indexes, each with its why: `{n: 1}` unique; `{subjectKey: 1, at: -1}` (an account's active
  restrictions and its own entries); `{node: 1, at: -1}` (history inside a reach); `{kind: 1, at: -1}` (the queue
  and the public log); `{refers: 1}` (an entry's amendments).
- `packages/server/src/schema/account_addresses.yaml` — owner `AccountAddress`
  (`/lib/moderation/AccountAddress`), `sandbox: refuse`, `reset: keep`, invariant *read by `ModerationLogic` only;
  no Api returns a row*. Rows `{userId, kind: 'signup' | 'signin' | 'ban', address, at, entry?}`; indexes
  `{userId: 1, kind: 1}` and `{address: 1, kind: 1}`.
- `packages/server/src/schema/player_frames.yaml` — add field `commandId` to the stored row if absent (build
  verifies `StoredFrameRecord`) and a sparse index `{commandId: 1}` (why: the retraction's `updateMany`).

### Fields, per host row / class

| field | host | empty on |
|---|---|---|
| `moderates?: {acts: ModerationAct[], levels: BanLevel[]}` | `PositionData` | every shipped position but the Constabulary's two. Honest: a grant is the exception, exactly as `purchases` is |
| `exOfficio?: boolean` | `PositionData` | all but one. It says *the organization's appointing authority holds this chair* |
| `_restrictions: Sanction[]` (runtime, not persistent) | `ModeratedMixin` | most bodies, most of the time — a cache of the record, and every player body can be sanctioned |
| reserved lists `ignored`, `blocked` | `ContactsMixin._contacts` | empty until used; `friends` / `foes` precedent |
| `kind: 'enum'`, `vocabulary?: string`, `values?: string[]`, `open?: boolean` | `EmoteSlot` | 27 of 34 emotes have no manner slot and are untouched |
| `externalId?: string` | `RelaySpeaker` external variants | never (set for every relayed line) |
| `meta.relayId?: string` | relay `MessageFrame`s | game frames |
| `moderates: boolean` | the client-state subscription source's row for *you* (subscription.md) | false for nearly everyone |

### Retired

- `packages/content/platform/content/subjects/global.yaml`, `chat.yaml` (archive-never-reap keeps the history).
- `StreamRelay`'s private `Bucket` type and `consume` (replaced by `TokenBucket`); `PresenceRelay`'s limiter too
  **if** it is the same refill shape — the build reads it and either converts it or records why not.
- The comment in `EmoteGrammar.ts:26–28` that `enum` was dropped; the *"real moderation deferred"* header in
  `EmbodyController.ts:126`.
- Any code or test naming the `Global` / `Chat` channels (B4 grep across `packages/`).

### The command layer

⚠ **Superseded by D22 (W11):** the nine views below are now three — `mod` and `conduct` in `cmd/system/`, and
`ignore`/`block` as subcommands of `contacts` (`cmd/social/`). The table is kept as the W0–W10 record; the shipped
surface is § W11 and `docs/subsystems/moderation.md` § The verbs.

All nine views in `packages/content/platform/content/platform/cmd/system/` (`category: system` — out of the
fiction, like `committee`), controllers in `packages/server/src/mud/platform/idea/cmd/system/`. Afforded
universally on `lib/character/Persona.ts` beside `office` (the public-roster precedent); `appeal` is also on
`Login`'s allowlist. Controllers bind, call one `ModerationApi` static or one object method, and
`this.refuse(context, answer)`; none decides.

| verb | args and options | player sees |
|---|---|---|
| `mute [who]` | `who` (string, optional). `--msg <#>` · `--report <#>` · `--entry <#>` pick the way in. `--in <channel>` · `--at <place>` · `--realm` name the node. `--for <duration>` · `--rule <n>` · `--emote-only` · `--everyone` (the node itself, with `--emote-only` or `--slow <seconds>`) · `--extend <duration>` · `--lift` · `--twitch` | new verb |
| `eject [who]` | same targeting and node options; no duration | new verb |
| `ban [who]` | same, plus `--character` (default) · `--account` · `--network` · `--yes` (skip the evidence confirmation) | new verb; `--account` / `--network` prompt with the evidence (D20); a character or place ban lands at once and prints it |
| `delete <#>` | the gutter number; `--rule <n>` | new verb |
| `report [who]` | `--msg <#>` · `--rule <n>` · `--note <text>` | new verb |
| `reports` | bare: the queue in your reach. Subcommands `show <#>` · `release <#>` · `dismiss <#>` (`--false-positive`) · `tune <key> <value>` · `log` (the public log; anyone) · `mine` (your own entries; anyone) | new verb |
| `appeal <#>` | `--note <text>` | new verb; also at the login screen |
| `ignore <who>` | `--msg <#>` · `--lift` | new verb |
| `block <who>` | `--msg <#>` · `--lift` | new verb |

Changed: `dm`, `reply`, `chat`, `say`, `shout`, `whisper`, `emote`, catalog emotes, `react`, `broadcast`,
`tune-post` gain refusals (no view change); `embody`, `name`, `contacts`, `group make`, `chat make`, `status` gain
the host-filter refusal; `play` is refused for a banned character; `help conduct` reads the code;
`testharness` gains `sanction-clock <duration>`. The long-press menu gains **Report** (everyone) and **Moderate**
(when `moderates`).

Defaults a player can read in `help` (P9, P15): `--for` defaults to `moderation.default.mute` (10m), a character
ban to 1d, a network ban to 7d; an account ban has no default and asks for `--for`. With `--msg` or `--report` the
node defaults to where that line landed. By name the node must be given, except `ban --account` / `--network`
(the realm).

### ⚠ Names

- `mute` vs `chat mute` — a subcommand of another verb; different act (yours vs imposed), kept apart on purpose
  (§ 2's three families). `help mute` says so in its first line. ⚠ *Re-planned at W1:* `lint:subcommand-words`
  ratchets different-act pairs at 49, and a flat `mute` made `chat mute` the 50th. The common word stays with the
  owner's named act; the channel's own attention verbs are now **`chat hush` / `chat unhush`** (nothing outside
  `chat.yaml` sent them). Say if the word is wrong — the alternative is a stated ceiling rise. *(Reverted at W11, D22.)*
- `delete` — no top-level collision; subcommands only.
- `block` — no emote, no verb; `Sealable`/boundary code uses "block" in prose only.
- `report` / `reports` — two views, one word each, different audiences; `reports` is the noun whose subcommands are
  its transactions (the `house appoint` rule).
- `ModeratedMixin` — an `-ed` participle like `EmployedMixin`, `PosturedMixin`; no existing `Moderat*` class
  (`grep -ril moderat src/mud` finds prose only).
- `Sanction` — unused; `AccountabilityApi` speaks of *harm* and *blame*, never sanction.
- `ModerationNode` — not `Extent` (that is title) and not `Scope` (reactions, MQL, sandbox all use it).
- `exOfficio` — the plain term for a chair held by virtue of an office.
- Collections `moderation_events`, `account_addresses` — the `*_events` family; no `mod_*` abbreviation.

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Seats and grants: `Organization` + `Position` (reused). Reach: parcel title via
  `ParcelApi.extentsHeldBy` (reused) plus one setting for the realm. The append-only log: the `*_events` family.
  Real-time expiry derived on read: the parcel lease grant. Line → speaker: `ReactionRegistry`. A place refusing a
  mover: `Mobile.traverse`. Lists of people: `ContactsMixin`. Dropping a delivery: `filterMessage`. Refusal words:
  reason rows. Public anonymous read: `FrontRoutes`. Throttle: `StreamRelay`'s bucket. Slot typing:
  `EmoteGrammar`.
- **C2 — unifying or adding a head.** `TokenBucket` **replaces** `StreamRelay`'s private bucket in this build
  (deleted, W6). `enum` joins `stuff` / `free` in one vocabulary; the seven manner slots are converted in W2, none
  left on a parallel path. `EmbodyController`'s `NAME_DENYLIST` **survives**: it is the reserved-word guard
  (impersonation), a different job from the slur list; both run in the same validation function. `chat mute`
  survives as attention on a channel; `ignore` is attention on a person. No survivor does one job twice.
- **C3 — generic names.** `ModerationEvent` is "a record of a thing", deliberately in the `*_events` family whose
  shape it shares. `Sanction` is the specific one. No `ModerationState`, no `Restriction` class.
- **C4 — look-alikes.** (a) `ModerationRegistry` beside `ReactionRegistry`: both hold rings keyed by command; the
  moderation one reads the reaction one rather than keeping its own act ring. (b) `accountability_events` (who
  harmed whom **in the fiction**, derive-on-read blame) beside `moderation_events` (out of the fiction): intended —
  A15, the record never feeds the fiction. (c) `ignored` / `blocked` beside `foes`: intended; `foes` is a display
  lens the player curates, the other two change delivery.
- **C5 — deliberate divergence.** `ignore` does **not** ride `NotifyRule.onMessage`: that resolution is async and
  group-shaped, and a delivery gate must be sync on the receiver; ignore is a membership test on the person's own
  list (D9). The place ban does **not** use the destination's `canEnter`: a ban is a fact about the mover, and a
  `canEnter` on every place to ask about one person is the base-class mistake (D6). The moderation grant is **not**
  shift-bound like `isFulfilling`: it is out of the fiction and runs on real time.
- **C6 — fault lines** for api-normalization-slate Part 8: `CompactApi` (seats) / `AccessApi` (title) /
  `ModerationApi` (conduct) now each answer a "may this person…" question; the Api pass should decide whether
  authority reads converge. `SocialApi`'s `styleMessageFrom` stays unwired beside a wired `ignores()`.

## Plan-level decisions

**D1 — The record is a collection.** `moderation_events`, with its schema doc and `pnpm gen:schema`. It grows with
actions, is queried by offender, node and kind, and concurrent appends to one document fork (document-store rubric
1 and 2). `reset: keep` — a nightly reset must never lift a ban.

**D2 — One admission question, asked by the speaker of itself.** Every producer asks
`speaker.expressionRefusal(expr)` when `MixinApi.isModerated(speaker)`, at the point the expression is composed:
`Vocal`'s shared send, `Soul.emote` / `emoteFree`, `ChannelCatalogue.postToChannel`, the ad-hoc post in
`ChatPostController` (moved into a `ChannelCatalogue.postAdHoc` so the fan-out and its gate sit together),
`CommsMixin.tell`, `StreamLogic.post`, and the scene composers in `BroadcastController`, `HailController`,
`CallController` (the build reads each; one that composes player text to another person gets the question, one
that does not is listed in the drive record as examined). `ModeratedMixin` composes on `Avatar` only: an NPC has
no account and is never sanctioned, so the producers' `isModerated` narrowing is the ordinary mixin narrowing, not
a guard. In order, `expressionRefusal` asks: the host filter (unless `expr.private` and one recipient) → the
subject's active sanctions covering `expr.node` (mute refuses everything; emote-only refuses `text` and any
`freeSlots`) → the node's mode (slow, emote-only) → automod (flood, repeats, new-account limits). An external
chatter has no body, so the relay intake calls `ModerationApi.admitExternal`, which runs the same private
`ModerationLogic.admit(subjectKey, expr)`.
*Why not per verb:* nine controllers deciding is P5; a rule added later would miss one.
*Why not `Scene.send`:* a scene does not know which bytes the player typed.

**D3 — Active sanctions are cached per subject and loaded on use.** `ModerationRegistry` (created lazily by
`StuffApi.singleton`, no boot entry) holds `subjectKey → Sanction[]`. `Avatar.enter` awaits
`ModerationApi.warm(subjectKey)`; the relay intake awaits it for an external id the first time it speaks; every
`act` / `amend` rewrites the entry for that subject and restamps `_restrictions` on each live body of the account
(the `designateCompactCharacter` restamp precedent). `isActiveAt(now)` is evaluated at every read; nothing is
scheduled to lift anything.

**D4 — Targeting is bespoke, and MQL is not involved.** `who` is `type: string`. `ModerationLogic.resolveSubject`
reads, in order: `twitch:<login>` / `kick:<login>` (a linked profile → that account, else the external id); a
character name (the lookup `embody` already uses for uniqueness — the build names it) → its account. It calls
nothing in `BeliefStore`, `introduce` or `PerceptionApi`, and its answers name the person by the words typed.
MQL finds runtime Stuff in perception; a realm-wide account lookup is neither. By line: `--msg <#>` →
`ReactionApi` gutter → `actInfo` → the speaker's body → its subject (relay lines: the frame's `relayId` and
`RelaySpeaker.externalId`). By report: the entry's `subjectKey`. A non-realm reach resolves a name only among
people standing in, or with a reactable act in, one of its nodes.

**D5 — Who may act: a seat's grant, inside its reach; and the operator as judge.**
`actor.moderationGrants()` returns one `ModerationGrant` per non-exited employment whose position carries
`moderates`, plus each `exOfficio` position of an organization whose appointing authority the actor holds
(`CompactApi.holdsOffice` for an office authority). A grant's reach is: `realm` when its organization is the one
named by setting `moderation.realmOrganization` (Tier B, default `/compact/constabulary`), else `place:<extent>`
for each extent `ParcelApi.extentsHeldBy` lists for that organization. An act is refused unless some grant lists
the act (and the ban level) and its reach `covers` the node. The realm is named **to** the Constabulary by a
setting rather than declared **by** it, so no row's author can grant themselves the realm.
*Holds and sentences:* `permanent`, `--account` and `--network` are refused (`moderation-needs-judge`) unless
`CompactApi.isFounder(actor)` — the pool-of-one judiciary (Art. XI), asked in one method,
`ModerationLogic.mayJudge`, which the Court build replaces with its judge seat. For anyone else every act is a
**hold**, its end clamped to `now + moderation.holdBackstop` (14d), and the answer says it was clamped. For the
judge, an act over `moderation.sentenceOver` (1d), or at account or network level, or permanent, is recorded
`class: sentence` and its lines read *reviewed by the operator*; otherwise it is a hold.

**D6 — The place ban is the mover's refusal.** `ModeratedMixin.beforeTraverse(via)` refuses when an active ban
covers `ModerationNode.of(via's destination path)`. The ledger names `canEnter`; that hook is the destination's,
and a ban is about one person. ⚠ An exit whose destination path is not known before resolution
(`DeferredDestinationExit`) is asked again in `ModeratedMixin` after resolution only if the build finds the path
unavailable at step 2 — record which.

**D7 — Addresses live in their own collection and no Api returns one.** `backend/Application.ts` calls
`ModerationApi.noteAddress(userId, 'signup' | 'signin', ip)` at account creation and at each connect. A network
ban copies the offender's current rows into `kind: 'ban'` rows carrying the entry number. At account creation
`ModerationApi.signupRefusal(ip)` finds `ban` rows for that address and refuses while any of their entries is
active. Existing accounts are never asked. **The operator's read is a script** —
`packages/server/scripts/moderation-addresses.ts <character name>` run on the box with the database credentials —
so "no seat holder ever sees an address" holds because no in-game surface exists, not because one is gated.
`findOrCreateUserFromProvider` gains a `clientIp` parameter threaded from the OAuth callback request.

**D8 — Ending a session.** `ConnectionApi.endSessions(userId, notice)` sends the notice to each of the account's
Interactives and closes their sockets (`Backend` gains a per-socket close beside `closeAllConnections`). The
bodies then take the ordinary sign-out retirement, **holds included** — a body in a fight stays until it resolves,
as for any dropped socket. An account-banned login is **not** disconnected at the door: `Login.enter` shows the
notice, stands up no roster, and affords only `appeal` — which is what lets step 18 happen.

**D9 — `ignore` and `block` are two reserved contact lists.** `ignore <who>` adds to `ignored`, `block <who>` to
`blocked`, through `addContact`; `--lift` removes. Entries stay playerId-keyed (durable identifiers, contacts.md);
matching widens through the **speaker's own** account (`speaker.getUser()?.playerIds`), so an alt does not evade
and nothing about another account is stored on yours. `Avatar.filterMessage` drops a communicative frame whose
speaker (`ReactionApi.actInfo(meta.commandId)`, else `payload.speaker`) the receiver `ignores`. `CommsMixin.tell`,
a remote `Soul.emote` and the ad-hoc cohort builder ask each addressee `blocks(sender)`.
⭐ **The blocked sender's outcome is the binder's own shortage outcome**, produced by the same emitter: the model
answers *unreachable*, and the controller re-emits through `CommandApi.applyCardinalityPolicy` with that target
removed — so `dm bea …` from a blocked Cal is byte-identical to `dm bea …` when Bea is kept but not in the world.
A unit test compares the two envelopes whole.

**D10 — Twitch.** The reader adds the delete and clear-user-messages chat subscriptions beside
`channel.chat.message` and keeps `message_id`; a delete retracts by `relayId`, a clear retracts every relayed line
of that `externalId`. *Also on Twitch* is the `--twitch` option, and the confirmation offers it, **only** when the
actor's linked Twitch account moderates the program's channel (a Helix read with the actor's own token, cached on
`ModerationRegistry` for `moderation.twitch.modCacheS`) and the subject is linked or external. The ban is a Helix
call with the actor's token, so Twitch's own mod log names who made it; the entry records `twitch: {called, ok}`.
Two scopes join the allowed list of `/auth/twitch/reauth`. ✅ *Verified in W8 against Twitch's reference (see W8's
note): the subscriptions need no new reader scope; the two scopes are `user:read:moderated_channels` and
`moderator:manage:banned_users`, both grantable through the shipped incremental re-consent.*

**D11 — No deny-wins `can()`.** access-slate's deny composition is a lean for *access*. A mute is not a denied
`AccessApi.can`; it is a refusal the speaker's own mixin gives. Nothing here needs it.

**D12 — The slur list is a file the operator points at.** `HOST_FILTER_FILE` (env; SSM in deployment), one entry
per line, read once on first use by `ModerationLogic` through `SourceTreeApi` if it reads absolute paths, else
`fs` inside the logic singleton (`platform/idea/api/**` may import outside `src/mud/`). Unset: one warning at
first use and nothing is filtered (the `FOUNDER_GOOGLE_EMAIL` contract). No verb reads or writes it. ⛔ No slur is
committed: tests and the drive point the variable at a fixture of invented tokens
(`packages/wire/fixtures/host-filter.txt`: `zorp`, …; the Scunthorpe case is `Scunzorpe`).

**D13 — Delete is a retraction.** `delete <#>` → the line's `commandId` → an `act: delete` entry → frames with
that id are replaced by *removed by a moderator* in the channel history ring and in every owner's stored frames
(`RecordApi.retract`), `line-retracted` goes to every connected Interactive (the client swaps lines whose
`meta.commandId` or `meta.relayId` matches), and `Events.LineRetracted` lets `BroadcastFeed` tell overlays.

**D14 — A report's evidence.** At filing, in the reporter's own acting context, `RecordApi.recent()` (owner-derived)
is read and up to `moderation.report.evidenceLines` (20) rows sharing the reported line's node tag, ending at that
line, are **copied** into the entry. Nothing else is ever read. The entry stores the reporter as `actorPlayerId`,
which no read returns to the subject. `reports` in a reach lists `report`, `flag` and `appeal` entries with no
later `resolve` referring to them.

**D15 — Emote-only is structural.** `Soul.emote` passes `freeSlots` = the names of bound slots whose kind is
`free`, or `enum` with `open: true` and a fill outside the vocabulary. Under an emote-only sanction or node mode
`expressionRefusal` refuses when `text !== null` or `freeSlots` is not empty. A fill inside the vocabulary is
authored bytes. The vocabulary document is read by path the first time a slot names it and kept by
`SoulCatalogue`.

**D16 — Automod.** In `ModerationLogic.admit`, state on `ModerationRegistry`: a `TokenBucket` per
(subject, node) and a last-lines ring for repeats → a slowed line is refused `automod-slow` (seconds to wait),
its command text kept in a `flag` entry (`held`), and a self-ending `slow` hold recorded by seat
`automod: flood`; a first-hour account (`User` `createdAt`) uses the smaller bucket and is refused a line
containing a link; a per-node rate and a new-account rate over threshold write a `mode` entry (`slow`, or
`emote-only` when `moderation.automod.breaker.mode` says) plus a flag; three host-filter refusals inside the
window write a flag. `reports release <#>` re-runs a held line as its speaker if they are in the world;
`dismiss --false-positive` records it; `mute --entry <#> --lift` ends an automod hold or mode; `reports tune`
writes a `moderation.automod.*` setting inside `…min` / `…max` and logs it. Nothing is hidden except by the host
filter and the flood hold.

**D17 — Act now, cite after.** An act with no `--rule` is recorded with `rule: null` and reads *uncited*.
`<verb> --entry <#> --rule <n>` appends a citation while `now − at ≤ moderation.citeWindow` (10m) and is refused
after. A rule number must exist in the conduct document.

**D19 — Mute reaches shared posts** *(the owner, 2026-11-29: "shared posts too")*. A mute, and emote-only, at a node
also refuses the durable text **others read** that lands at or beneath it: `forum` posts and replies, `press`
releases, profile and `status` lines. Private writes — your own `label`s, your `calendar`, paper you `write` and keep —
stay free. The same `expressionRefusal` question is asked at those producers (W1 lists them beside D2's); the
acceptance *no byte of free text reaches anyone* holds.

**D20 — Ban confirmation** *(the owner: "confirm only account/network")*. A character or place ban lands at once and
prints the evidence with the result; `--account` and `--network` (sentences) show the evidence and confirm first;
`--yes` skips.

**D21 — The conduct code lives in the platform pack** *(coordinator, at the plan once-over)*. The platform pack
already claims `/compact`; a pack for one document is a new thing doing an old job (P1). The row sits at
`/compact/conduct/code/current`. Amendment by the Compact later is a governance act on the row, not a pack boundary.
⚠ *Re-planned at W0:* the row sits at **`/platform/conduct/current`** (`content/conduct/current.yaml`, kind
`shipped: {dir: conduct}`). A dir-shipped kind lands at *pack root + dir/leaf* (`PackLogic.readDocumentKind`), and the
platform pack's root is `/platform`; an in-tree `code/` dir under `content/compact/` would also be walked as template
rows (the template walk skips only `cmd/`). Reaching `/compact` would need a new pack (D21's own P1 objection) or a
kernel change to the walk. `moderation.conductPath` names the path, so the Compact-tree home is one setting and one
file move away once something can ship there.

**D5 ruling** *(the owner: "ex officio")*: `exOfficio` stands; the log reads *the High Constable*.

**D22 — The verbs fold under nouns** *(the owner, 2026-11-30, in !755 review: "you minted like a zillion new verbs";
the noun `mod` is the owner's)*. An institution's acts are subcommands of its noun (`house appoint`, `job apply`),
never deeper than `verb subcommand target`. Nine top-level verbs become three nouns: **`mod`** (a seat's acts —
`mute`, `eject`, `ban`, `delete` — and its queue: bare `mod` / `mod queue`, `mod entry <#>` with `--release`,
`mod dismiss`, `mod dial <dial> --to`), **`conduct`** (anyone's: bare reads the code; `report`, `appeal`, `log`,
`mine`) and **`contacts ignore` / `contacts block`**. The five W1/W3 renames are reverted (no flat `mute` or `delete`
remains to collide). Supersedes § The command layer's table and § ⚠ Names' first two bullets; see W11.

**D23 — The grant read is moderation's** *(the owner, 2026-11-30, in !755 review: "moderationGrants() on Employed is a
little weird. how many jobs do you expect to grant moderation?")*. Two seats today, a handful ever; `EmployedMixin` is on
every Character, so the read answered "none" almost everywhere (P2). `Position.moderates` / `exOfficio` stay data on the
seat; `ModerationLogic` walks `getEmployments()` itself (plus the ex officio leg through `EmploymentApi.holdsAuthority`),
and the line menu's refresh asks `ModerationApi.moderates(bodyId)` (gated: a body asks about itself). `EmployedMixin`
and `EmploymentLogic` carry nothing moderation-specific.

**D24 — Retraction reaches the line's holders; the relay owns its overlay event** *(the owner, 2026-11-30, in !755
review: "I have to question Events.LineRetracted. It might be fine but a lot of times you reach for global events when
something more local would work.")*. A game line never reached an overlay, so its overlay emit was dead, and both
paths told every connected screen when the holders are knowable. Now `RecordApi.retract` returns `{count, owners}` and a
`mod delete` sends `line-retracted` only to those owners' screens (no event). A Twitch delete or clear is the relay's:
`StreamRelay.retractRelayed` rewrites its ring, tells the tuned players' screens and emits `Events.RelayRetracted`
(channel + relay ids) — the mirror of `deliver`'s `RelayMessage` — which `BroadcastFeed` scopes to the owning channel's
overlays exactly as it scopes relay chat. `Events.LineRetracted` is deleted. Supersedes N15's event and § W3's
"every Interactive / every overlay".

**D25 — The independent audit's fixes** *(coordinator, 2026-11-30, at /finalize; each decided, none re-opened)*.
(1) A PLAYER's list names a person only as the player could: by line, an anonymous channel line (`handle`) or a
speaker the player does not recognize (a stranger, a disguise masking who they are) is refused `list-speaker-unknown`;
a line names the speaker as THIS player knows them (a channel's `bare` name, else the viewer's recognition), never by
account. The act ring carries the signing `form` for that. By name, the words typed are echoed (D4), and
`twitch:`/`kick:` logins are refused `list-no-platform-login` (ignoring a relayed chatter is a recorded gap).
`contacts show` still renders an entry by its playerId's current name — acceptable only because an entry now comes
from an identified speaker or a typed name; a recognition that knew someone under a false name would see the true one
there (residual). Seats (`mod …`) still see meta identity by design. (2) The open statics are gated:
`resolveSubject`/`subjectOfLine` to the two list controllers, `activeSanctions`/`warm` to a moderated body asking
about its own account, `entryRefusal` to `Login`. (3) A report's evidence: by name, only the reported person's own
lines and no DMs (the owner: "exclude DMs" — a DM is reported by its line); by line, D14's rule less any private line
whose speaker is neither the reporter nor the reported. A line's speaker is read off the act ring (the bounded speaker
ring this first added is deleted with the ruling); unknown counts as a third party. (4) `StreamRelay.retractRelayed`/`relayIdsBy` are gated to `StreamLogic`, and `RelayRetracted`'s
emit to the relay (by module id — the class import would close a load cycle); `deliver`/`RelayMessage` are slated
(api-normalization § 8.5). (5) `FromNetworkBoundary` admits no frame, or exactly one root frame whose target is an
unstamped class (`runRoot(Backend, …)`) — not a null-target root, not a body's root. (6) The reverted renames' last
words are gone (`wiki undelete`; master's comments restored). (7) `ModerationApi.evidence` says whether a ban asks for
a yes (`confirm`); `mod ban` asks only when told. Two levels, or `--slow` with `--emote-only`, are refused
`moderation-flags-conflict`. The Twitch helpers live on `ModControllerBase`. The place-ban crossing hands its notice
to `traverse` as a `Refusal` on the guard, which words it by the `moderation-banned-here` row. (8) `ModerationRegistry`'s
working maps stay bounded on touch: each touch moves its key back and lets the oldest-touched idle keys go (a full
bucket, a ring with nothing in its window, a subject with nothing in force, a slow line older than an hour); no timer.
⚠ The **Moderate** line-menu item is refreshed only on hire and at sign-in: a quit, a dismissal or an office handoff
shows at the next sign-in. Every act re-checks the seat, so a stale item only offers a menu that refuses.

**D18 — The names of the drive and the walk.** `packages/wire/tests/moderation-go-live.dirty.wire.test.ts`
(dirty: it leaves record rows and archived subjects), `packages/wire/tests/moderation-go-live.soak.dirty.wire.test.ts`,
`e2e/tests/moderation-go-live-walk.spec.ts`.

## ⭐⭐ Host placement

| thing | host | what composing it claims | tests |
|---|---|---|---|
| `ModeratedMixin` | `lib/character/Avatar` (the abstract root of every player body) | every player body answers for an account, or for a guest principal | no guard: producers narrow with `MixinApi.isModerated`; every host can be sanctioned, so no host answers a permanent "no" |
| `moderates`, `exOfficio` | `Position` | a seat may carry a moderation grant | empty on almost every position — the same honest exception as `purchases`; no read exists off the position |
| ~~`moderationGrants()`~~ (moved, D23) | ~~`EmployedMixin`~~ → `ModerationLogic` | P2: it answered "none" on nearly every Character | an NPC constable returns a grant and can never use it (verbs are Persona's). Quiet-no risk accepted: the read is on the mixin that owns employments, and moving it would need a second walk of them |
| `ignores` / `blocks` | `ContactsMixin` (`Character`) | anyone who keeps lists may keep these two | NPCs keep empty lists today for `friends` too |
| ban check | the **mover** (`ModeratedMixin.beforeTraverse`) | nothing about places | the alternative put a question about one person on every place (D6) |
| active sanctions cache | `ModerationRegistry`, mirrored on the body | — | the record is the truth; both are caches |
| node modes (slow, emote-only) | `ModerationRegistry`, keyed by node | nothing on `Channel` or `Location` | a field on every channel and every place would be empty on all but one |
| address rows | their own collection | nothing on `User` (which rides every live body as `getUser()`) | keeps the raw address off any Stuff a script can reach |
| the realm's enforcer | a setting | nothing on `Organization` | a row cannot claim the realm |
| `enum` slot | `EmoteSlot` | an emote slot may be a closed pick | unused on 27 emotes; a kind, not a field every slot carries |

No guard re-narrows a host anywhere in this plan. If the build finds itself writing `if (!isAvatar…) return` inside
`ModeratedMixin`, or a `canEnter` on a base place, that is a finding to write down, not code.

## Convention conformance

- `props:` / `cast:` — no place is built. Locations, not rooms — nodes are `place:<path>`.
- Paths — kernel classes at `lib/moderation/` (inherited substrate: the mixin, value classes, the two Documents'
  classes sit beside `lib/forum/ForumEvent`'s precedent), `platform/idea/ModerationRegistry.ts`,
  `platform/idea/api/ModerationLogic.ts`, `api/moderation.ts`, controllers `platform/idea/cmd/system/`. The
  conduct code is platform-pack content under its existing `/compact` claim (D21).
- Module scope declares — the registry is created on first use; the filter loads lazily.
- Import boundary — only `api/moderation.ts` and `ModerationLogic` touch the backend (`ConnectionManager`,
  `TwitchRelayReader`) or `process.env`.
- New kernel mixin → `Mixins.Moderated` in `lib/mixin.ts` + `MixinApi.isModerated`.
- Collections named through `Collections.ModerationEvents` / `Collections.AccountAddresses` after `gen:schema`.
- **P3** — every refusal is a reason row; an unknown entry number, rule or name is a refusal; a missing registry
  or an `act` with no acting context throws. The unset filter file warns once.
- **P4** — no pack code; the kernel names no pack path except through the setting and the conduct document path
  (`moderation.conductPath`).
- **P5** — nine controllers, none with a condition beyond "did the model refuse".
- **P6** — the record and addresses are collections; ignore/block ride the body's snapshot as contacts do; caches,
  buckets and modes' in-memory copies are rebuilt from the record.
- **P7** — no boot entry; subjects warm at `enter` / first relay line; the vocabulary and the conduct code are read
  by path.
- **P8** — § Names.
- Gates this build must pass: `lint:family` whole, and by name `lint:schema`, `lint:object-verbs`,
  `lint:one-word`, `lint:command-views`, `lint:view-keys`, `lint:mixin-names`, `lint:mixin-clusters`,
  `lint:module-scope`, `lint:imports`, `lint:instanceable`, `lint:data-ideas`, `lint:document-kinds`,
  `lint:untitled`, `lint:wizard-axis` (no `isWizard` anywhere here), `lint:wire-content`, `lint:test-bootstrap`.
  No ceiling rises are planned; a rise is a stop-and-record.

### P9–P14, per item

| item | P9 predictable | P10 document | P11 no branching caller | P12 no synonym | P13 right host | P14 nothing invisible |
|---|---|---|---|---|---|---|
| N1 office | `office list` shows it | n/a (code constant, the apparatus rule) | ✓ | ✓ | ✓ | ✓ |
| N2 constabulary row | `house appoint … at` help | a row | ✓ | ✓ | ✓ | ✓ |
| N3 `moderates` / `exOfficio` | named in `help mute` | data on the seat | ✓ | ✓ beside `fulfills` | `Position` = what a job lets you do | ex-officio is stated on the row, never inferred |
| N4 `moderationGrants` | — | — | callers ask one read | ✓ | `EmployedMixin` | ✓ |
| N5 record | `reports log` / `mine` show it | fails rubric 2 → collection | ✓ | ✓ | — | append-only |
| N6 addresses | `help ban` says a network ban acts on an address nobody is shown | collection, by D7 | ✓ | ✓ | — | never displayed, said so |
| N7 Api | — | — | `act` decides by node inside; no caller branches on node kind | ✓ | — | ✓ |
| N8 registry | — | state, not metadata | ✓ | reads `ReactionRegistry`, no second act ring | — | ✓ |
| N9 `ModeratedMixin` | every refusal names the entry, rule, seat and end | — | producers ask one question | ✓ | header: *a player body answers for its account under moderation* | a refusal is told; nothing is dropped silently |
| N10 value classes | — | — | `ModerationNode.covers` is the only coverage rule | `TokenBucket` replaces, does not join | — | ✓ |
| N11 `enum` slot | `soul show <emote>` lists the slot kind | — | the runner decides by slot kind | ✓ | `EmoteSlot` | an out-of-vocabulary fill under emote-only is refused, not dropped |
| N12 vocabulary | readable by path | ✓ document | ✓ | ✓ | — | ✓ |
| N13 conduct code | `help conduct`, the web | ✓ document | ✓ | ✓ | — | ✓ |
| N14 `endSessions` | the notice says the session is ending and why | — | ✓ | ✓ | `ConnectionApi` | holds are kept and said |
| N15 retraction | the line reads *removed by a moderator* | — | one key type, three forms | ✓ | `RecordApi` owns the store | never silent: the line is replaced, not removed |
| N16 ignore / block lists | `contacts` shows both lists | data on the person | ✓ | `ignore` calls `addContact`; the verb is the owner's ruling | `ContactsMixin` | ⚠ ignore is silent **to the other person by design** (§ 2); the ignorer sees their list |
| N17 relay ids | — | — | ✓ | ✓ | — | ✓ |
| N18 routes | — | — | ✓ | ✓ | backend routes | ✓ |
| N19 staging | `testharness` help | — | ✓ | ✓ | — | test world only |
| each verb | its view states every option, default and prompt | — | — | one word, one act | controllers are IO | defaults are in `help`; by-name with no node is refused, never guessed |

**P15** — every fork is an option: the way in (`--msg` / `--report` / `--entry`), the node, the level, the
duration, emote-only, also-on-Twitch, skipping the confirmation. The defaults are listed for the owner in Risks.

## Waves

Each wave ends at a commit with `pnpm test:near`, the lint family and (from W1) the wire drive's finished steps
green. `pnpm test` runs once, at code-complete.

### W0 — The seat, the record, the code (nothing wired)

✅ **done (b9b1b9b17).** Everything in the bullets below landed; 22 reason rows (two added: `moderation-bad-duration`,
`moderation-needs-duration` — the account ban's missing `--for`). Decided here, not in the plan:
- **The conduct code is at `/platform/conduct/current`** (see D21's re-plan note).
- **No public statics on the lib value classes** (`lint:lib-statics` is a ratchet and `@internal` would be a dodge):
  `ModerationNode`, `Sanction`, `HostFilter`, `TokenBucket` are built with `new` and read by instance methods;
  `Sanction.parseDuration` is **`ModerationApi.parseDuration`**, and the hold/sentence table is `classify` in
  `ModerationLogic`. Three more Api statics W1 needs: `activeSanctions(subjectKey)` (sync, warmed cache filtered on the
  clock), `parseDuration`, `now()` (the moderation clock).
- **Every moderation setting is tier B** — step 22 has the Prime Minister lower the breaker with `config`, and a
  `C:` tier would refuse `config`. The `…min`/`…max` pairs are **one JSON key, `moderation.automod.bounds`** (the
  `renown.decayHalfLives` precedent), instead of sixteen keys. Durations are written `10m`/`1d`/`2w`.
- **`moderationGrants()` lives in `EmploymentLogic`** (the mixin forwards, like `buysFor`). Its ex officio leg reads
  only the realm organization (the setting) and the actor's own employers — no walk of every organization; an ex
  officio chair elsewhere would need organizations indexed by authority. Labels: *the High Constable* (ex officio),
  *a constable* (appointed).
- **`resolveSubject` in W0** resolves a bare name only to a body **in the world** (`PlayerApi.findAvatarByName`), and
  `twitch:`/`kick:` only to a **linked** account (KickProfile's field is `slug`). W4/W8 widen it (stored names; seen
  relay ids). ⚠ Embody has **no** name-uniqueness lookup to reuse (D4's premise) — W1/W4 must pick one.
- ⚠ **The clock offset is in memory only** (`ModerationRegistry`). Step 24 needs it to survive `restartWorld()`, and
  `world_state` cannot hold it (*exactly one row, written only by `WorldClockApi`*). Whoever builds
  `testharness sanction-clock` decides where it persists (a test-only setting is the cheapest honest home).
- `history('reach')` reads every act row and filters by `covers` — fine at launch volume; an index-backed read is a
  later concern. `player_frames.commandId` (the retraction index) is not touched yet (W3).
- `docs/subsystems/moderation.md` exists as a **stub** because `lint:schema` requires the subsystem doc; W10 completes
  it. `governance.md`'s office table now lists all nine.
- Verified: tsc clean; `test:near` 472 files / 4918 tests green; the moderation tests (43) green; lint gates by name
  green except `silent-catch`, `act-nulls`, `duck-typing`, which fail only on files in `water`, `trade-*` and
  `transport` packs this wave did not touch (pre-existing on the branch).


*Decisions:* D1, D5, D12 (the class only).
- `Office.ts`: `high-constable`, `High Constable`, `executive`, `founder-established`.
- `packages/content/platform/content/compact/constabulary.yaml`: `appointingAuthority {kind: office, office:
  high-constable}`; positions `high-constable` (`noun: High Constable`, `exOfficio: true`,
  `moderates: {acts: [delete, mute, eject, ban], levels: [character, account, network]}`) and `constable`
  (`reportsTo: high-constable`, the same grant); `realm: ooc`, `visibility: public`, `wageRate: 0`.
- `Position.ts`: the two fields, `fromData` validation (unknown act or level throws).
  `Employed.ts`: `moderationGrants()`.
- `schema/moderation_events.yaml`, `schema/account_addresses.yaml`, `pnpm gen:schema`;
  `lib/moderation/{ModerationEvent,AccountAddress,Sanction,ModerationNode,HostFilter,TokenBucket}.ts`.
- `api/moderation.ts`, `platform/idea/api/ModerationLogic.ts`, `platform/idea/ModerationRegistry.ts` + its row
  `packages/content/platform/content/platform/idea/ModerationRegistry.yaml`: `act` (record only), `amend`,
  `history`, `conduct`, `resolveSubject`, `warm`, `setClockOffsetForTest`.
- `packages/content/platform/content/settings/moderation.yaml`: `moderation.realmOrganization`, `.conductPath`,
  `.holdBackstop`, `.sentenceOver`, `.citeWindow`, `.default.mute`, `.default.ban`, `.default.network`,
  `.report.evidenceLines`, the `.automod.*` keys with `…min` / `…max`, `.twitch.modCacheS`; each with its tier in
  `lib/config/AppSettings.ts`.
- The conduct code in the platform pack (D21): `content/kinds/conduct-code.yaml` and
  `content/conduct/current.yaml` → `/platform/conduct/current` (§ 15 draft v0, verbatim; re-planned, see D21). No new pack.
- Reason rows: `moderation-not-seated`, `-out-of-reach`, `-needs-judge`, `-needs-node`, `-no-such-entry`,
  `-no-such-rule`, `-no-such-person`, `-cite-window-closed`, `-muted`, `-emote-only`, `-banned-here`,
  `-banned`, `-node-slow`, `-node-emote-only`, `host-filter`, `automod-slow`, `automod-new-account-link`,
  `appeal-not-yours`, `appeal-filed`, `report-filed`. Topic: a server-voice topic (the build picks the shipped one
  `config` and `office` refusals use); never a world topic.
- *Acceptance:* unit — `Sanction` (active/lapsed, lift, extend, shorten, clamp, hold vs sentence for judge and
  non-judge), `ModerationNode.covers`, `HostFilter` (whole word, spaced, symbol-split, look-alike, the Scunthorpe
  case, empty list), `TokenBucket`; `moderationGrants()` for an appointed constable, the office holder
  (ex officio), a handed-off office, nobody; `office list` shows nine.
- *Commit:* `feat(moderation): W0 the High Constable, the Constabulary, the record and the conduct code`.

### W1 — The gate and `mute`

✅ **done (c51dd8569).** `ModeratedMixin` on `Avatar`; the admission question at every producer below; `mute`
(by name + node, by `--msg`, and `--entry … --rule/--extend/--for/--lift`); the notice at once and at the door;
`testharness sanction-clock`; drive steps 9 (less the report), 10, 11 in `moderation-go-live.dirty.wire.test.ts`.
Decided here, not in the plan:
- **No body mirror of sanctions** (`_restrictions` dropped): a body reads its account's warmed acts from
  `ModerationApi.activeSanctions` on every question, so every body of an account sees an act at once and nothing is
  restamped. Producers **throw** the refusal (the guarded root words it); the three that compose their own scene in
  a controller (`broadcast`, `call`, `status`) pass it on with `this.refuse`.
- **Nodes:** a channel is `channel:<channel._id ?? name>` (its `meta.channelId`), not the subject id; a group-backed
  reaction scope (`channel:<groupRef>`) is mapped back to its channel. A DM, group DM, forum, press, wiki, status,
  program title and on-air topic land at `realm` (only a realm act covers them). `Expression.node` is optional
  (default: the speaker's enclosing place) and gained `where` (the producer's words, used only when the act's node
  is exactly the line's); `private` is true for one recipient only. `ActRequest` gained `who` / `channel` / `place`
  (node optional; a line's own node otherwise); `AmendChange` gained `extend` / `span`; `ActDone` gained `name`.
- **The sanction clock persists in the setting `moderation.testClockOffset`** (tier B, never seeded, read only when
  `SecurityApi.isTestEnvironment()`), written through `AppApi.setSetting` — so it is kept only when the acting person
  is the Prime Minister (the founder, by default; the answer says whether). `sanction-clock <dur>` **sets** the
  offset (`clear` resets) rather than adding. No `/auth/test-moderation-clock` route — the verb serves the drive.
- ⚠ **`chat mute` / `chat unmute` are now `chat hush` / `chat unhush`** (re-plan of § Names, owner may veto): the
  flat `mute` made `chat mute` the 50th pair over `lint:subcommand-words`' ratchet of 49. *(Reverted at W11, D22.)*
- Two reason rows added: `moderation-no-such-line`, `moderation-needs-person`; `no-such-name` serves an unknown
  channel or place. An ex officio grant is labeled from its OFFICE (`the High Constable`), so the Constabulary's
  head chair carries no `noun` (`lint:presentation`: a noun is one lowercase word).
- `owedNotices()` is async (it words rows). `resolveSubject` still finds only bodies in the world (W4 widens).
  `mute --emote-only/--everyone/--slow/--report/--twitch` are not in the view yet (W2/W5/W8); the emote-only branch
  of the question is built and unit-proved. A multi-target `dm` opens its group handle before the refused send.
- ⚠ **`lint:duck-typing`, `lint:silent-catch`, `lint:act-nulls` were W0's, not pre-existing** — each was over its
  ceiling by exactly this branch's rows (`'automod' in seat`, the `typeof getTemplatePath` probe, two unmarked
  setting catches, two unmarked `Refusal | null` absences). Fixed; all three are at their ceilings now. Also W0's:
  `lint:hand-matchers` (a lower-cased service compare) and `check-schema-docs.test` (49 → 51 collections). Fixed.
- `controller-mutations` fell 137 → 136 (re-pinned): the group-DM fan-out moved onto `ChannelCatalogue.postAdHoc`.
- Verified: tsc clean; `test:near` 613 files — 3 failures, all W0's and fixed after (above), re-run green; the
  moderation tests 26 + the touched suites (45 files, 382 tests) green; every `lint:*` gate but `family` green; the
  wire drive (WIRE_PORT 2019) 3/3 — its first run failed step 9 (the notice at once read the account through the
  database; it now reads the live bodies), a real catch.

**Census — every producer of text another player reads** (D2 + D19). *Gated:* `say`/`shout`/`whisper`
(`Vocal`'s shared send); catalog emotes incl. `react` (`Soul.emote`, free slots); free-form `emote`
(`Soul.emoteFree`); channel posts (`ChannelCatalogue.postToChannel` — the promote announcement is the server's and
goes round the gate via `fanOutPost`); group-DM posts (`ChannelCatalogue.postAdHoc`); `dm`/`reply`
(`CommsMixin.tell`); `tune` posts (`StreamLogic.post`, node `relay:twitch:<key>`); `broadcast` (the extent's node);
`call` (the name called); forum post, reply, claim, edit and `forum make --description` (`ForumsLogic`); `press
post`/`edit` (`PressLogic`); wiki create/edit (`WikiRegistry`; drafts and the installer are not asked); `status`
(clearing is not asked); program create/retitle titles (`StreamLogic`); the on-air topic and agenda
(`BroadcastMixin.nameTopic`/`planAgenda`). *Examined, not gated:* `hail` (authored words only), `introduce`, `talk`
(authored), `calendar`, `label`, `write`, `compose` (print — paper), `alias`/`script`/`var` (private writes); `soul
make/edit` (the soul committee's catalogue authoring — reaches anyone only when emoted, which is gated); `job post`
(a structured condition, no prose); `profile`, `chronicle` (reads — Persona's `bio` has no writer in play); every
NAME (embody, `name`, pets, group/channel/forum/program names, `mark`, `berth`) — the host filter's, W6.

*Decisions:* D2, D3, D4, D5, D17, D19.
- `lib/moderation/Moderated.ts`; compose on `Avatar`; `Mixins.Moderated`; `Avatar.enter` warms and prints
  `owedNotices()`.
- The admission question at every producer in D2 (`Expression` built there). `ChannelCatalogue.postAdHoc`.
- D19: the same question at the shared-post producers — forum post/reply, `press post`/`edit`, profile and `status`
  writes (B4: census every producer of text another player reads; private writes stay free). Drive 12 adds: Iffy's
  forum post under the realm emote-only is refused.
- `mute.yaml` + `MuteController`; afford on `Persona`. `ModerationApi.act` for `mute`: grant and reach check,
  hold/sentence, record, cache rewrite, restamp, the offender's notice now.
- `testharness sanction-clock <duration>` (adds to a real-time offset stored in `world_state`, read by
  `ModerationLogic.now()`; test world only) and `/auth/test-moderation-clock`.
- *Acceptance (drive 9 less the report, 10, 11):* a 10-minute mute in Help refuses the next line there with the
  notice and leaves `say` in a room free; uncited then cited; a second left uncited; the clock moved past the end
  frees the line with no entry written; `--extend` and `--lift` append.
- *Commit:* `feat(moderation): W1 the expression gate and mute`.
- ⚠ Rebase point with the-exchange: `Comms.ts` (`tell`). The gate is three lines at the top of `tell`; whoever
  merges second re-applies it. Nothing here depends on which class affords `dm`.

### W2 — Emote-only

✅ **done (5a4afca84)** — ⚠ **drive step 12 written, NOT run** (the coordinator held the machine for a sibling
build; run it with W1's steps on WIRE_PORT 2019). `enum` slots, `Emote.freeSlotsOf` (the one classification — the
binder reports it, `Soul.emote` asks it), the `emote-vocabulary` kind + the 30-word manner draft, the seven manner
emotes converted; `mute --emote-only`, `--everyone`, `--slow <seconds>`. Decided here, not in the plan:
- **Node modes are `Sanction`s**: a `mode` row folds like an act (`isMode()`, `slowSeconds()` — a new
  `ModerationEvent.slowSeconds` field), loaded on the first `warm` and after every mode act/amend; one new static,
  `ModerationApi.modeRefusal(subjectKey, nodeKey, typed, where?)`, is the question's third step and notes a slow line
  it admits. `mute --entry <#> --lift` lifts a mode; the public and reach logs now include `mode` rows. `slow` and
  `emote-only` both need the `mute` grant (`grantedAs('slow')` was null).
- `--slow` is always `--everyone`; `--everyone` alone, or with a name, is refused (three reason rows:
  `moderation-mode-needs-kind`, `-mode-not-a-person`, `-bad-slow`, wait 1–3600 s). Default length = the mute's.
  **Nobody is exempt from a node mode, seats included** (a grant read is async; the admission question is sync) —
  the owner may want seats exempt. No one is told when a mode lands (only the speaker, when refused).
- Vocabulary words live on the `SoulCatalogue` (per path) and on each `Emote` as runtime state, never in `toData()`;
  an uninstalled vocabulary admits no word (fails closed). No `catalogued:` trait on the kind — `soul reload` (or an
  emote edit) re-reads it. The picker sees `kind: 'enum', open: true` (types widened; the client treats any
  non-`stuff` slot as text).
- ⚠ **Found:** a `Refusal` thrown by a catalog emote (W1's gate) was swallowed by `CommandGiver`'s catalog-fallback
  catch into `unknown-verb` — fixed (it now `refuse`s); silent-catch 1006 → 1005 re-pinned. No unit test covers that
  path; drive step 12 is what proves it.
- The emote-only public line reads *held someone to emotes in …*. Verified: server + client tsc clean; `test:near`
  655 files / 6554 tests green; moderation (31) + SoulCatalogue (15) + client social (50) green; every `lint:*` but
  `family` green; schema-docs test green.

*Decisions:* D15.
- `EmoteGrammar.ts`: `enum`, `vocabulary`, `values`, `open`; `bind` reports free fills.
  `kinds/emote-vocabulary.yaml`; `expression/content/vocabularies/manners.yaml` (the draft list, marked for the
  owner's edit); the seven emotes with a free `manner` become `{kind: enum, vocabulary:
  /expression/vocabularies/manners, open: true, optional: true}` (B4: grep every `kind: free` under
  `packages/content`).
- `--emote-only`, `--everyone`, `--slow` on `mute`; node modes on the registry, written as `mode` entries.
- *Acceptance (drive 12):* as written; plus a unit test that a target named with a filtered word cannot surface
  (names are filtered in W6 — this test lands there).
- *Commit:* `feat(moderation): W2 emote-only — the enum slot and the manner vocabulary`.

### W3 — `delete`

✅ **done (49c065edd)** — ⚠ **drive step 13 written, NOT run** (no world boots this phase; run it with steps 9–12 on
WIRE_PORT 2019 — it adds a fourth session, Cal). `delete <#>` + `DeleteController` (+ `--entry <#> --rule <n>` to
cite); `act: delete` requires a line (`moderation-delete-needs-line`, also for an NPC's or unknown line) and, once
recorded, `retractLine` in `ModerationLogic`: `RecordApi.retract({commandId}, body)` → `ChannelCatalogue.retractLine`
→ a `line-retracted` envelope to every Interactive → `Events.LineRetracted` (BroadcastFeed → every overlay). The body is
`<em>removed by a moderator</em>`. Decided here, not in the plan:
- ⚠ **Four subcommands renamed** (the W1 `chat hush` precedent, owner may veto): a flat `delete` made `calendar`,
  `group`, `soul` and `wiki delete` four more different-act pairs over `lint:subcommand-words`' ceiling of 49. Now
  **`calendar strike`**, **`group disband`** (as `party`/`chat disband`), **`soul retire`**, **`wiki archive` /
  `wiki unarchive`** (the pair kept symmetric). Controllers unchanged; help, docs, client `WIKI_ACTS`, one wire test
  updated. The alternative is a stated ceiling rise to 53. *(Reverted at W11, D22.)*
- `RecordApi.retract(key, body)` takes the replacement body (the plan's signature had none); gated
  `FromModule(ModerationLogic)`; rewrites the pending buffer too, then `find` on the new partial index
  `{commandId: 1}` (`$exists`) + one keyed `saveMany` (`{owner, seq}`, `insert: false`) — `PersistApi` has no
  `updateMany`, and an `_id`-form batch would need ObjectId conversion the keyed form avoids. `StoredFrameRecord`
  gained `commandId?` (the backfill carries it, so a reconnect matches a later retraction).
- **Every frame the command composed is replaced**, not only communicative topics (the speaker's own echo too) — the
  same rule in the record, the ring and the client. The ring drops the frame's `payload`; the client drops `relay`.
- Client: one store action `retractLine` (terminal and phone read the same `frames` buffer); `appendMissing` now takes
  the record's body for a buffered line whose stored body differs (a removal while you were away). `Frame.relayId` +
  `MessageFrame.meta.relayId` and the envelope's `relayId` are typed and matched client-side; **the server stamps no
  `relayId` yet** — W8 adds it to relay frames, the stored row and `RetractKey`.
- Fixed W0's public line: `DID.delete` read *removed a line from in Help*; now *removed a line in Help, under rule 2*.
  A W0 test that recorded a line-less `delete` now uses `eject`. Reactions on a removed line are not cleared (the act
  ring keeps it until its TTL) — cosmetic, left.
- Verified: server, client, wire tsc clean; `test:near` 694 files / 6925 tests green; all 124 `lint:*` but `family`
  green; schema-docs test green. Nothing new in substrate beyond N15 (the reason row, the view, the controller
  and the harness `connectionBackfill()` read are the wave's ordinary surface).

*Decisions:* D13.
- `RecordApi.retract`, the `player_frames` field and index, `ChannelCatalogue` history replacement,
  `LineRetractedEnvelope` in `packages/types`, `Events.LineRetracted`, `BroadcastFeed` forwarding, the client's
  swap (the terminal's line store and the phone view), `delete.yaml` + `DeleteController`.
- *Acceptance (drive 13):* two witnesses see the replacement live and after reconnect (backfill).
- *Commit:* `feat(moderation): W3 delete — a line is retracted everywhere it was delivered`.

### W4 — `eject`, `ban`, sessions, addresses

✅ **done (5c2914da7)** — ⚠ **drive steps 14–17 written, NOT run** (no world boots this phase; they need steps 9–13
first, and Iffy now connects from a run-unique TEST-NET-3 address via the harness's new `forwardedFor`). `eject`,
`ban` (+ `EjectController`, `BanController`), the place ban at the mover, session end, the door, addresses, the
evidence. Decided here, not in the plan:
- ⚠ **Re-planned: the eject walk is over the WAYS, not `getEnclosingPlace`.** A Location is a container and never a
  containable — rooms do not nest — so "the place above" is where the ways out lead: breadth first over `Traversal`
  (`lint:graph-walks` refused a hand walk) from the body's place, the first place the node does not cover and no ban
  bars; the default start (lounge) only when none. The start's neighbors are stood up first (the walk is sync over
  what is resident); locks do not hold a body being put out.
- **The place ban has two halves at the mover, no place hook:** `beforeTraverse` (step 2, before combat's flee; its
  prose is the `moderation-banned-here` sentence set in code because the hook is sync) and the shipped
  `Containable.onMoved` witness → `ModerationApi.enforcePlaceBan(bodyId)`, plus a call at `Avatar.enter` after warm.
  By BODY id: a sandbox wire body and its parked field body share a playerId (a test caught it). A deferred way
  (dorm door, floor stair) names its class template at step 2, so a ban on one instanced room is caught on arrival.
- A ban at a **channel or realm** refuses the expression there (the W1 question); a place ban says nothing to a line.
  `Sanction.holdsCharacter`: a character ban holds one character, everything else the account. `chat join` is not
  refused under a channel ban (reading is free; posting is not).
- **The door:** `ModerationApi.entryRefusal(subjectKey, playerId|null)`; Login shows the notice and stands up no
  roster; `embody` and `play` are refused too. ⚠ `appeal` is **not** on Login's allowlist yet — the view does not
  exist; W5 adds both. A guest from a banned address is refused at the guest door and its session ended.
- **Addresses:** signup row once, ONE signin row replaced (the requirement's *last* sign-in), guests' anon ids noted
  too. The three OAuth login strategies are now `passReqToCallback`; `Backend.handleProviderAuth` takes `clientIp`;
  a refused sign-up is `done(null, false)` (→ `/?auth=failure`, no distinct client message — a gap); the test seam
  returns 403 `test-login refused: <reason>`. `noteAddress`/`signupRefusal`/`enforcePlaceBan` are ungated statics
  (the backend has no module stamp to gate on).
- **Name → offline character (the brief's ask):** the `holder_snapshots` record `PlayerApi.storedNameOf` reads,
  read the other way (`scope` prefix + `state.NamedMixin.fields.name`, case-insensitive), then `users.playerIds`;
  two characters of one name are refused (`moderation-ambiguous-name`). ⚠ `holder_snapshots` is `reset: wipe`, so a
  character that has not signed in since a reset is not findable by name — the line or report still reach them.
- **Evidence:** account age (`User.createdAt`), character age from the `embody` founding deed's real `createdAt` —
  ⚠ test-provisioned characters have no deed and `chronicles` is `reset: wipe`, so it often reads *not on record*; a
  durable character-creation stamp is owed (owner's call) — and prior acts on the account inside the seat's reach.
- Five reason rows: `moderation-ejected`, `-session-ended`, `-ambiguous-name`, `-signup-refused`, `-ban-cancelled`.
  No new subcommand collisions (`eject`, `ban` were unused words); no renames.
- **Census — ways a body comes to stand in a place other than its own walk** (all now caught by `onMoved`):
  the conveyance ripple (`carriedBy` skips step 2 — a passenger in someone else's vehicle) and `Mobile.teleport`;
  `teleport` and `goto` verbs; the relocation spell (`MagicLogic`); the TPA ride (`FastTravel`); a sandbox wire body;
  ferry poler, ford sweep, river drift/sweep/pin (`ReachWarren`, `RiverPlace`, `ReachFloor`), boat sink/capsize,
  drowning/surfacing (`WaterPlace`, `Band`); a traversal hazard's drop, a parting rope; `fight rush` (thrown through a
  way); death's shade, `embodyForSession` and `reembody`; the snapshot restore at login; the lounge's satellite
  seating, a warren draining, a letting evacuation, a destroyed room. Excluded: NPC hands sent to work, items.
  Vessel passengers (a boat moving with you inside) never change place and are not a way in.
- Verified: server + wire tsc clean; `test:near` 706 files / 7001 tests green (first run caught a Backend test and the
  sandbox body-id bug, fixed); moderation unit 45 green; schema-docs 15 green; all 124 `lint:*` but `family` green.

*Decisions:* D6, D7, D8.
- `eject`: from a place → `ContainmentApi.move` to the first enclosing place that the body's own
  `beforeTraverse`-equivalent check admits, walking outward (`getEnclosingPlace` chain), the default start location
  only if none does; from a channel → the Subject subscription set not-followed; `--realm` →
  `ConnectionApi.endSessions`.
- `ban`: levels, the evidence (character age, account age, prior entries in reach) — printed with the result for a
  character or place ban, and a `PromptApi.confirm` before an `--account` or `--network` ban only (D20; `--yes`
  skips), `ModeratedMixin.beforeTraverse`, an eject at the moment a place ban lands if they are
  inside, `Login.enter` and `PlayController` refusals, the notice at the login screen, `appeal` on `Login`'s
  allowlist (the verb itself lands in W5; until then the notice names it).
- `noteAddress` / `signupRefusal` in `backend/Application.ts` (account creation **and** the guest mint),
  `clientIp` threaded from the OAuth callback; `packages/server/scripts/moderation-addresses.ts`.
- *Acceptance (drive 14–17):* as written; a unit test that no `ModerationApi` return type contains an address
  (type-level: `AccountAddress` is not exported from the Api module).
- *Commit:* `feat(moderation): W4 eject, ban at three levels, session end and the network ban`.

### W5 — `report`, `reports`, `appeal`, the public log, the conduct code's doors

✅ **done (fbcb18145)** — ⚠ **drive steps 1, 8, 18 written and step 9 now goes in by the report — NOT run** (no world boots
this phase). `report` / `reports` / `appeal` (+ six controllers), `--report <#>` on `mute`/`eject`/`ban`/`delete`,
`ModerationApi.file` / `queue` / `resolve`, `GET /api/conduct` + `GET /api/moderation/log` (`backend/ModerationRoutes.ts`),
the `?conduct` / `?moderation` front-page views and two footer links, `help conduct`, `appeal` on Login's allowlist.
Decided here, not in the plan:
- ⚠ **Renamed: `reports show <#>` is bare `reports <#>`** (fallthrough arg): a flat `show` verb exists, so the
  subcommand was a 50th different-act pair over `lint:subcommand-words`' 49. ⚠ **W6: `release` and `tune` are flat
  verbs too** (`trade-fishing` `release`, `stream` `tune`) — `reports release` / `reports tune` will each need another
  word or a stated rise. `reports log` / `mine` page by `--before <#>` (an entry cursor; a page number drifts as entries
  land, and `page - 1` was controller arithmetic). `history` gained an optional `before`.
- **The queue:** `report`/`flag`/`appeal` rows in reach with no later `act` or `resolve` that `refers` to them — an act
  taken `--report <#>` answers the report (no separate resolve row). `reports <#>` shows one entry, answered or not.
  ⛔ It never names the reporter (the row keeps `actorPlayerId`; no read returns it). A by-name report's node is
  `realm` (no line says where), so only a realm seat sees it and `mute --report` on it defaults to the realm.
- **Every appeal awaits a second reviewer** (not only the judge's acts): no verb in this build decides an appeal and
  `reports dismiss` refuses one (`moderation-appeal-awaits-review`). One open appeal per act (`appeal-already-filed`).
  At the sign-in screen the appellant is the account (`subjectOfActor`: a Moderated body, else a HasInteractive's user).
- **Evidence (D14):** the reporter's own `RecordApi.recent(300)`, cut at the reported line by `commandId`; the lines
  sharing its `channel:` tag, or (said in a place) the other communicative untagged lines; up to
  `moderation.report.evidenceLines`. By name: the reporter's last speech. A line not in their record → no evidence.
- **`help conduct`** is a second harvest in HelpCatalogue's concept projector (`concept.conduct`, read through
  `ModerationApi.conduct()` by the path setting) — no paper read. It warms with the index; an edited code shows after
  the next warm. Public log rows keep `act`/`mode` only; a `resolve` (dismiss, false positive) is not in it yet — W6's
  drive 6 wants overrides in the log and decides how they read.
- **Gated (the W4 follow-up):** `noteAddress` → `FromNetworkBoundary` (a `Custom` policy in `api/moderation.ts`:
  caller null, or a class the mud loader never stamped — only ever `Backend`, the target of its own `runRoot`; only
  `backend/`, the Api tier and the framework may plant a frame); `signupRefusal` → that `AnyOf` `FromModule('/platform/idea/Login')`;
  `enforcePlaceBan` → `FromMixin(Moderated)` where the id is the caller's own. Unit-proved both ways, incl. a stand-in
  `Backend` root frame; the real backend path is proved only by the drive (unrun).
- Two reason rows: `appeal-already-filed`, `moderation-appeal-awaits-review`. Wire types `PublicModerationRow`,
  `PublicConductCode`. Nothing new beyond N18 in substrate.
- Verified: server, client, wire tsc clean; `test:near` 707 files / 7015 tests green after one fix (the Login verb-set
  test now lists `appeal`); moderation unit 54, ModerationRoutes 6, client moderation pages 4 green; schema-docs 15 green;
  all 124 `lint:*` but `family` green (gates, controller-decisions/-functions, topics failed once on this wave and were
  fixed). No `HelpCatalogue` unit test for `concept.conduct` — drive step 1 is its proof.

*Decisions:* D14.
- `report.yaml`, `reports.yaml` (+ `show`, `dismiss`, `log`, `mine`), `appeal.yaml` and controllers; `--report`
  targeting on the act verbs; an appeal of an act whose `actorPlayerId` belongs to the judge's account is labeled
  *awaiting a second reviewer* and can be resolved by nobody in this build.
- `backend/ModerationRoutes.ts`: `GET /api/conduct`, `GET /api/moderation/log?before=&limit=` (anonymous, the
  `FrontRoutes` shape, registered where it is). Client: a public conduct page and log page, the footer link in
  `StartScreen.tsx` beside Discord and Privacy. `help conduct` from the document (a harvest source in
  `HelpCatalogue`, or a paper read if the harvest does not admit a second kind — record which).
- *Acceptance (drive 1, 8, 9, 18):* as written.
- *Commit:* `feat(moderation): W5 reports, appeals, the public log and the conduct code`.

### W6 — The host filter and automod

✅ **done (7f40b4ac6)** — ⚠ **drive steps 4–7 and 22 written, NOT run** (no world boots this phase). The host's filter
(`HOST_FILTER_FILE`, read once by `ModerationLogic` with `fs`; unset warns once per process; unreadable errors once and
filters nothing) as step 1 of `expressionRefusal` (a 1:1 DM exempt; an emote's free fills read too) and at the name
sites; automod as step 4; `reports <#> --release`, `reports --tune <dial> --to <n|setting>`; overrides in the logs;
`StreamRelay` on `TokenBucket`. Decided here, not in the plan:
- ⚠ **Renamed: no `reports release` / `reports tune` subcommands** — both words are flat verbs (fishing's `release`,
  the stream's `tune`), so they are OPTIONS on the bare form (P15): `reports <#> --release` and `reports --tune <dial>
  --to <n>` (the dial with or without `moderation.automod.`; `--to setting` hands it back). Help text in `reports.yaml`.
  No ceiling moved.
- **Tunes live in the RECORD, not AppSettings:** a `tune` row (new `ModerationEvent` kind + field `setting {key, from,
  to}`), loaded with the modes on first warm; a dial reads tune → setting → shipped value. `AppApi.setSetting` writes
  only as the Prime Minister (tier B), so a constable could never tune through it; `config` still sets the base. Who may
  tune: a grant that may mute and reaches the realm (automod is realm-wide).
- **Two Api statics beyond the plan:** `automodRefusal(nodeKey, subject, ask)` (gated `FromTheSpeakerItself` — a body
  asks only about its own subject; nodeKey first because `lint:object-verbs` reads `ModerationSubject` as a world
  object) and `tune`'s answer is `TuneAnswer`, not `ActAnswer`. `hostFilterRefusal(text)` stays pure (counts nothing);
  a refusal at a speaker is counted by `automodRefusal(…, {filtered: true})`. `admitExternal` is still W8's.
- **A flood** (bucket empty, or the same folded line said `repeats` times in the window) is refused `automod-slow`
  and writes, off the line's path (fire-and-forget, one in flight per subject×node): a `slow` **act** on the person at
  the node (seat `{automod: 'flood'}`, `moderation.automod.slowHold`) then a `flag` that `refers` to it and holds the
  command text (`CommandContext.commandText`). The slow hold refuses only at its node (W0's "refuses no line by itself"
  is reversed). A **release** runs the held command as its speaker through the new `ModeratedMixin.releaseHeld` (gated
  to `ModerationLogic`; `executeCommand` from the body's own method, so the compulsion gate does not fire), past automod
  once (a one-line pass on the registry), and ⚠ **does not close the flag** — the same flag is then dismissed or marked a
  false positive (requirements step 6 does both); a second release is refused (`moderation-already-released`).
- **The breaker** never trips on `realm` (DMs, forums); trips once per node while no mode stands there; its slow mode
  spaces each person to `ceil(60 / flood.perMinute)` s (no new setting); it stands until a seat lifts it, at most the
  backstop. "New accounts" for the breaker = distinct first-hour subjects speaking at the node in the window.
- **Account age is real time** (`User.createdAt`); buckets, rings and holds run on the moderation clock.
  `TokenBucket` now restarts its refill from a clock that moved BACK (the sanction clock cleared) instead of freezing.
- **Logs:** public and reach logs now carry the overrides of automod — release, false positive, dismissal of an
  automod flag, tune — as `LogRow.act` values; a report's dismissal is not public. A page can hold slightly under 50
  rows (dismissals of reports are filtered after the page is read).
- Name sites given `hostFilterRefusal`: `embody name` (the whole name, so a word spaced across given and surname is
  caught), `name`, `contacts add`/`rename` labels, `group make`/`rename`, `chat make`/`rename`, `forum make` (the
  name; its description already asked the full question), trade-farming's `mark` (field names). Through
  `expressionRefusal` already: status, forum/press/wiki text, program titles, the on-air topic. Examined, no writer of a
  shared name: `berth` (names an existing ship/quay), profile `bio` (no writer); ships take minted names (no verb
  names one — the only `register` is the TPA terminal's, which names nothing). `StreamLogic.dispatchInbound` drops a relayed line the filter refuses before `deliver` (the overlay never sees
  it).
- **PresenceRelay's limiter is NOT converted:** it is a last-emit-within-window debounce
  (`SocialLogic` `PRESENCE_RATE_WINDOW_MS`), not a refill bucket — the slow-mode `lastLineUnder` shape.
- **Staging:** `Session.open(…, {accountAgeS})` → `/auth/test-login` `accountAgeS` → `TestHooks` sets `createdAt`
  (step 7's older Bea). The wire world sets `HOST_FILTER_FILE` to `packages/wire/fixtures/host-filter.txt`
  (`zorp`, `blicket`, `quazzle`; `Scunzorpe` the Scunthorpe case). ⚠ **The crowd harness** raises five automod dials with
  the founder's `config` around its speech phases and puts them back — thirty people speaking that fast IS a flood by
  the shipped dials. Other wire files that speak fast from fresh (first-hour) accounts may now be slowed — W10's full
  run is where that shows; the drive itself tunes the first-hour dials after step 6 and hands them back in `afterAll`.
- Reason rows: `automod-slow` reworded (it serves the trip and the hold), `moderation-nothing-held`,
  `moderation-already-released`, `moderation-tune-unknown`, `moderation-tune-out-of-bounds`.
- Verified: server, wire and trade-farming tsc clean; `test:near` 706 files / 7029 tests green; moderation unit 67
  (13 new) + TokenBucket + HostFilter + ModerationRoutes green; trade-farming vitest 148 green; schema-docs 15 green;
  all 124 `lint:*` but `family` green (hand-matchers, duck-typing, silent-catch, object-verbs failed once on this wave
  and were fixed — no ceiling moved). The release's real `executeCommand` path, the embody/contacts/chat name refusals
  and the relay drop are proved only by the drive (unrun).

*Decisions:* D12, D16.
- The filter file load; the filter in `expressionRefusal`; `hostFilterRefusal` in `EmbodyController`'s name
  validation, `NameController`, the contacts and group list-name writes, `chat make`, the profile / status line
  writes, and `StreamLogic.dispatchInbound`.
- Buckets, repeats, first-hour limits, the breaker, flags, held lines; `reports release`, `reports tune`;
  `StreamRelay` moves to `TokenBucket`.
- *Acceptance (drive 4–7, 22):* as written, with the fixture list.
- *Commit:* `feat(moderation): W6 the host's filter and automod`.

### W7 — `ignore`, `block`

✅ **done (8a2ed8686)** — ⚠ **drive step 19 written, NOT run** (no world boots this phase). Two reserved contact lists
(`ignored`, `blocked`, standing even empty), `ignores()`/`blocks()` (any character of the speaker's OWN account matches
an entry for one), the `ignore`/`block` views + controllers (`<who>` or `--msg <#>`, `--lift`), and the block at every
site that reaches a person past the room. Decided here, not in the plan:
- **Three surfaces beyond N16:** `ContactsMixin.listPerson(label, playerId, lift)` (`lint:controller-mutations` refused a
  controller calling `addContact`), `CommsMixin.unreachableAmong(targets)` (D9's *the model answers unreachable*), and
  `ModerationApi.subjectOfLine(commandId)` (folded out of `aimOf`, which now calls it). No renames; no ceiling moved.
- **Ignore** drops, first in `Avatar.filterMessage` (so never held, recorded or backfilled), every communicative frame
  (say/whisper/shout, emotes, channel lines, DMs and group DMs — `speech.comms` is communicative) whose speaker is the act
  ring's, else the payload's `speaker` ref. ⭐ An anonymous channel line names nobody (the channel notes its act AFTER
  fan-out and omits the ref), so it is never dropped — ignoring cannot unmask. Relay lines have no Stuff speaker (W8).
  ⚠ `chat history` replays are not filtered (a gap).
- **Block, site by site:** `DmController` asks BEFORE `sendOrHold` (the binder refuses before it too) and re-runs the
  view's own `target` spec through `applyCardinalityPolicy` — the unit test binds `dm bea hello` with the real binder
  for a kept-but-absent Bea and for a blocking Bea and compares whole envelopes (mutation-checked: it fails without the
  re-run). `tell` (floor), `reply` (blockers dropped; nobody left reads as nothing to reply to),
  `ChannelCatalogue.openAdHoc` (the cohort leaves out who blocks its maker), `EmoteGrammarRunner.bind` (a target
  elsewhere who blocks you is *not found*) and Soul's remote leg (floor). In the room, the room carries it.
- ⚠ **"Refused" means "as for someone not in the world"**: every catalog emote's target is optional, so `hug bea` from a
  blocked Cal reads *you hug yourself*, word for word as `hug <nobody>`; a group DM goes on without Bea, as one naming
  a stranger would. Posts into an EXISTING group DM are not blocked (the requirement names invitations; Bea can leave).
- An entry names the one character the words found; `--lift` by another character of that account does not remove it
  (`contacts remove`/`clear` do). Success is worded by rows (the `report-filed` precedent): twelve rows —
  `ignore-`/`block-` `added|already|lifted|absent`, `list-no-such-line`, `list-needs-person`.
- **Census — producers that reach a person past the room:** gated as above; *examined, not blocked:* `call` (acoustic),
  `broadcast` (a title holder's notice over an extent, not personal), `hail`, `introduce`, `react` (in the room), relay.
- ⚠ Drive notes: Cal must know Bea's name to `dm` her (the unit test needed `learnIdentityOf`); the group-DM syntax
  `dm a,b …` is unverified on the wire; Bea is under step 16's realm hold during step 19 (her verbs are not expressions).
- Verified: server + wire tsc clean; `test:near` 709 files / 7044 tests green; the three new test files (15 tests) green;
  schema-docs 15 green; all 124 `lint:*` but `family` green (controller-rows and controller-mutations failed once on this
  wave and were fixed); eslint on touched files: no errors.

*Decisions:* D9.
- Reserved lists, `ignores` / `blocks`, `Avatar.filterMessage`, the three block sites, the two verbs.
- *Acceptance (drive 19, with Cal first keeping Bea: `contacts add bea friends`):* as written; the envelope
  equality test of D9.
- *Commit:* `feat(moderation): W7 ignore and block`.

### W8 — The relay

✅ **done (55f70eff7)** — ⚠ **drive steps 20, 21, 23 written, NOT run** (no world boots this phase).
**Verified 2026-11-30 against dev.twitch.tv** (fetched): EventSub
[chat reference](https://dev.twitch.tv/docs/eventsub/reference/chat) — `channel.chat.message`,
`channel.chat.message_delete` (`message_id`, `target_user_id`), `channel.chat.clear_user_messages` (`target_user_id`, no
message id), all version `1`, condition `{broadcaster_user_id, user_id}`, scope `user:read:chat` only — the reader's, so
**no new reader scope**. Helix [moderation reference](https://dev.twitch.tv/docs/api/reference/moderation): *Ban User*
`POST https://api.twitch.tv/helix/moderation/bans?broadcaster_id=&moderator_id=`, body `{data: {user_id, duration?,
reason?}}` (no duration = ban; 1–1,209,600 s = timeout), scope `moderator:manage:banned_users`, token user must be
`moderator_id`, 403 = not a mod, 400 = already banned; *Get Moderated Channels* `GET
https://api.twitch.tv/helix/moderation/channels?user_id=` (paged), scope `user:read:moderated_channels`, token user must
be `user_id` — **the mod read, with the seat's OWN token**; *Get Moderators* (`moderation:read`) needs the BROADCASTER's
token, so it was not used. Both scopes are grantable incrementally through the shipped `/auth/twitch/reauth` (which now
takes several, space-separated) — the plan's fallback (attempt the ban, read the refusal) was **not needed**; a 401 on the
mod read means *not offered*. Decided here, not in the plan:
- **The retraction is `StreamApi.retractInbound`** (the reader's down-call beside `dispatchInbound`) → the relay ring
  rewrite (`StreamRelay.retractRelayed`; by chatter: `relayIdsBy` over the ring's `externalId`s — lines older than the
  200-line ring are not found by a clear) → `ModerationApi.retractRelayed` (record, surfaces, overlay event; gated
  `FromModule(StreamLogic)`). **No moderation entry** for a platform's own delete/ban — the act was Twitch's.
  `RetractKey` is `{commandId?, relayIds?}`; `player_frames` gained `relayId` + a partial index. `relayId` is
  service-prefixed (`twitch:<message id>`); a `tune` post's mirror carries Helix's sent `message_id` too.
- **`admitExternal(ask)`** (gated `FromModule(StreamLogic)`) asks for every relay service: filter → acts covering
  `relay:<service>:<key>` (a mute, emote-only or a non-place ban refuses: every byte is typed) → mode → automod. The
  subject is the **linked account** when the chatter's profile is linked (online or not), else `<service>:<id>`. It
  remembers an unlinked chatter's login → id on the registry (in memory, capped 5000, re-learned as they speak; **not
  findable by login after a restart until they speak**), which `resolveSubject('twitch:<login>')` falls back to.
- **Naming a relay chat:** `--in twitch:<channel login>` (no new option; resolved through `StreamApi.resolveTarget`).
  `--msg <#>` does **not** reach relay lines (they are not reactable acts and have no gutter entry) — by login only.
- **Also on Twitch:** `ModerationApi.twitchOffer(request)` (every check `act` makes, then the plan); `ActRequest.twitch`;
  only `mute` and `ban`. The channel is the act's relay node, else the featured program's Twitch feed. The mod read is
  cached on the registry per `<twitch user>|<channel>` for `moderation.twitch.modCacheS`. The controllers ask with
  `promptConfirm` (default no; no screen = no); `--twitch` answers yes, and is refused (`moderation-not-twitch-mod`, a new
  reason row) when not offered. Length: the act's span (≤ 2 weeks) as a timeout; a permanent ban is a Twitch ban; a
  permanent mute a 2-week timeout. Helix is called BEFORE the entry is appended, so the row holds `twitch {called, ok}`;
  a Helix refusal does not refuse the game act. `TwitchClient.moderates` returns the channel's login (for the question).
- **Staging:** `backend/TwitchStaging.ts` (new backend file, the test seam N19) + `TwitchClient.setTransportForTest`
  (refuses outside `AUTH_MODE=test`) + `TestHooks.stageTwitch` + `POST /auth/test-twitch {op: install | say | delete |
  clear | mods | calls | state}`. `install` sets `TWITCH_READER_USER_ID=e2e:reader` (and a process `TOKEN_ENC_KEY` only
  if unset) at runtime, so other wire files keep the unconfigured relay. Channels are `e2e-chan:<login>`.
- **The overlay (rodney)** handles `line-retracted` by `relayId` (replaces the text, never drops the line);
  `RelayChatEnvelope.relayId`. The client's backfill carries `relayId`.
- Census — producers of relayed lines: `dispatchInbound` (Twitch, YouTube, Kick — all now asked), the `tune` post's
  mirror (the speaker already asked, W1). Retractions: Twitch only (YouTube/Kick deletes are moderation-slate § 20).
  ⚠ Ignore of a linked relay speaker (W7's gap) and `chat history`-style replay of the relay ring are untouched.
- Verified: server, client, wire, rodney tsc clean; `test:near` 711 files / 7071 tests green; moderation unit 74 (7 new),
  TwitchClient 13 (4 new), TwitchRelayReader 4 (new), StreamRelay 11 (2 new), record.store 17, BroadcastFeed 9 green;
  schema-docs 15 green; all `lint:*` but `family` green (duck-typing +3 and act-nulls +7 failed once on this wave and were
  fixed — no ceiling moved). The real socket path (EventSub frame → reader → relay → overlay), the prompt and the reauth
  route are proved only by the drive (unrun).

*Decisions:* D10.
- `TwitchRelayReader` subscriptions and `normalize`; `RelaySpeaker.externalId`; `meta.relayId`; retraction by
  message and by chatter; sanctions on `twitch:<id>` at `relay:twitch:<channel>`; `StreamLogic.post` asks the
  speaker; `--twitch`, the mod check, the Helix call, the reauth scopes.
- Staging: `/auth/test-twitch` (inject a notification into `TwitchClient`'s handler; answer the mod read and
  record the ban call) over the client's injected transport.
- *Acceptance (drive 20, 21, 23):* as written.
- *Commit:* `feat(moderation): W8 the relay — retraction, external sanctions, also on Twitch`.

### W9 — Global and Chat retired; the line menu

✅ **done (7930c2067)** — ⚠ **drive step 3 written, NOT run** (no world boots this phase); *a second boot does not
resurrect them* is proved by the installer's own unit test (`PackLogic.subject.test` § archive-never-reap: a second sync
plans nothing) and in the world only by step 24's restart (W10). `chat join global|chat` answers *No channel* (archived
channels are invisible to `ChannelCatalogue`). Decided here, not in the plan:
- **The `moderates` key is written by `Avatar.refreshModerates()`** (grants > 0 → set + push, transient) — at `enter`
  before the welcome (so it is in the first snapshot) and from `hireImpl` for a player. A **dismissal shows at the next
  entry**: the item is a hint, the act is gated on the seat again (`moderation-not-seated`). A client may write the key
  (every key is client-writable) and gains nothing.
- **Report and Moderate are offered only on a line with a speaker and a gutter number** (narration and relay lines have
  neither). The rule picker leaves out retired rules; rule and note are optional (a failed `/api/conduct` read still
  reports, uncited). The note is one quoted token (`\"`/`\\` escaped, whitespace folded). Phone menu only (the plan's
  file); desktop has no line menu.
- B4 census: `e2e/tests/sandbox.spec.ts` (Global → Help, `[Help]` delivered-line match), `platform-smoke.wire` (expects
  Help, not Global), the pack's `package.json` description; unit fixtures that used `Global`/`Chat` as arbitrary titles
  (`SubjectCatalogue`, `Subject`, `PackLogic.subject`) say `Lobby`. Not channels and untouched: the `Chat` console view
  and phone mode, `DiagnosticChannel`'s `global`. Docs (chat.md etc.) are W10's.
- Verified: server, wire, client tsc clean; `test:near` 718 files / 7116 tests green; client phone+front+layouts 77 and
  style 228 green (LinePressMenu 6 new); schema-docs 15 green; every `lint:*` but `family` green. No ratchet moved.

- Delete the two subject files; B4 grep for `Global` / `Chat` channel names in server, client, wire and e2e.
- `LinePressMenu.tsx`: **Report** (rule picker from `/api/conduct`, a note → `report --msg …`), **Moderate** when
  `moderates` (prefills `mute --msg <#> `); the `moderates` flag on the client-state source.
- *Acceptance (drive 3):* `chat list` shows Help only; a second boot does not resurrect them.
- *Commit:* `feat(moderation): W9 Global and Chat retired; Report and Moderate on the line`.

### W10 — Gates, the drive, the walk, the docs

✅ **done (2951c1c3d)** — the drive run against a real world (WIRE_PORT 2019) nine times, the last 24/24; two product defects found and fixed;
the browser walk green; B2 red four ways; the docs written. See § Drive record. Decided here, not in the plan:
- **The channel act is noted BEFORE fan-out** (`ChannelCatalogue`, c5538c887). Every `--msg <#>` on a channel line
  (report, mute, delete, react, ignore, block) answered *no such line* — pre-existing since reactions shipped. Since
  the act ring now knows an anonymous poster at delivery, `Avatar`'s ignore check reads a channel line's speaker off
  its payload only (ignoring still cannot unmask). ⚠ Renown's reception filter now also sees channel lines' acts at
  delivery — that is the order `actInfo`'s own doc always claimed.
- **Also-on-Twitch reads the seat's STORED account** (b16213321): a body keeps the `User` it was made with, so a
  Twitch link made since was invisible until eviction. ⚠ The same staleness applies to any other `getUser()` field
  read off a resident body (not censused).
- The mod answer is remembered `moderation.twitch.modCacheS` (300 s) — a *no* included; a seat staged as a mod
  after a *no* waits it out. Kept (design); step 21 sets the dial to 0.
- **Test-side, not product:** players are targeted by identity (`#<stuffId>`) — a test handle (`wire-mgl-bea-…`) is
  no keyword a `dm`/emote binder matches (⚠ whether a hyphenated NAME should bind is unexamined); a confirm is
  answered `'yes'`, not `true`; a retraction body is trimmed; the network default reads *1 week*; step 24 reads
  back this run's appeal; the wire harness retries `test-login` on `UND_ERR_SOCKET` (a keep-alive socket closed
  during step 17's 15 s script).
- The walk needed the world booted with `CLIENT_URL=http://localhost:5179` (CORS), and presses **Send** on the
  phone's command sheet (the touch rule).
- `office` help said *eight* offices; it says nine.

- The wire drive complete, including the restart (step 24); B2 (each checkpoint failed once on purpose); the soak
  file; the e2e walk; `pnpm test` once.
- `docs/subsystems/moderation.md` (new); touch-ups in governance.md (nine offices), chat.md, comms.md, emotes.md,
  social-graph.md, record-layer.md, streaming.md, connection.md, employment.md, deployment.md
  (`HOST_FILTER_FILE`, the address script). Index lines are left to the sweep.
- *Commit:* `feat(moderation): W10 the drive, the walk and the subsystem doc`.

### W11 — The verbs fold under nouns (D22)

✅ **done (fa296d1d0)** — the owner's ruling in review. Views `mute`, `eject`, `ban`, `delete`, `report`, `reports`,
`appeal`, `ignore`, `block` deleted; `mod.yaml` and `conduct.yaml` new; `contacts` gains `ignore`/`block`. One
controller per subcommand (the shipped multi-subcommand pattern): `Mod{Mute,Eject,Ban,Delete,Queue,Dismiss,Dial}`,
`Conduct{,Report,Appeal,Log,Mine}`, `Contacts{Ignore,Block}` (with `PersonalListControllerBase` moved to `social/`).
The five W1/W3 renames reverted to master's text (views, `ChannelCatalogue.RESERVED_NAMES`, the chat controllers and
rows, client `WIKI_ACTS`, docs, the two wire tests). `lint:subcommand-words` 49 → 49. Decided here:
- **`mod entry <#>`, `--release`, `mod dial`** — `show`, `release` and `tune` are flat verbs, so `mod show`/`release`/
  `tune` would each add a different-act pair; measured, these words add none. `mod entry` shares `ModQueueController`
  with bare `mod` / `mod queue` (it routes on the entry); `ModDialController` is new (W6's tune, moved).
- **Only `conduct appeal` at the door:** Login affords the whole `conduct` view (a contribution is a view), so
  `report`, `log` and `mine` carry the subcommand validator `requiresAvatar` — a Login is not an Avatar, and the
  refusal says *not a player character*. ⚠ Bare `conduct` (reading the public code) also runs there: a verb-level
  validator would bar the appeal too, and the code is already public on the anonymous web page — a banned person may
  read the rule they were cited under. Pinned by `Login.verbs.test` and drive step 18.
- **`help conduct` is now the verb's help** (a verb wins a bare help word); bare `conduct` renders the
  `concept.conduct` topic exactly as `help conduct` did (`ConductController` over `HelpControllerBase`). Every "type
  `help conduct`" became `conduct`.
- **`contacts`' `requiresAnimate` moved from the verb to its six list-keeping subcommands**, so `contacts ignore` /
  `block` stay open to a dead player as the flat verbs were (*a dead player still talks* — `requiresEmbodied`'s
  doc). Bare `contacts` (= `list`, a read of your own labels) is ungated as a result.
- Reason rows reworded (`conduct appeal <#>` in every notice; `list-needs-person` names `contacts <verb>`); the
  client's Report/Moderate seed `conduct report --msg` / `mod mute --msg`; drive, soak and walk rewritten — ⚠ NOT run
  (no world boots in this phase; they run at /finalize).

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| the seat | `office list`, `house appoint` | shipped | `Office.ts`, `constabulary.yaml` | the organization is read when a grant is asked (the employment's own path; the ex-officio leg reads the organization named by `moderation.realmOrganization`) | — |
| mute · eject · ban · delete | the four views | `Persona` | `moderation_events` | registry on first use; subject at `enter` | `who` optional string; refused with `moderation-needs-node` / `-no-such-person`, never silent |
| emote-only | `mute --emote-only` | same | `manners` document | read by path when a slot names it | `open: true` keeps everyone else's manners free |
| the place ban | walking | — | the body's `_restrictions` | restamped at act, warmed at `enter` | `beforeTraverse` is found by `callTraverseHook` by name — a unit test crosses an exit |
| report · appeal | views | `Persona`; `appeal` also `Login` | the record | — | `--rule` must exist in the conduct document |
| reports | view + subcommands | `Persona` | the record | — | `log` and `mine` open to all; the rest need a grant |
| ignore · block | views | `Persona` | contacts on the body's snapshot | with the body | — |
| host filter | — | every producer + six write sites | `HOST_FILTER_FILE` | lazily, first use | unset warns once |
| automod | `reports …`, `mute --entry … --lift` | `Persona` | settings | registry | `tune` bounded by `…min` / `…max` |
| the public log, the code | `reports log`, `help conduct`, two routes | footer link | the record; the document | by path | — |
| the relay | `--twitch`; no verb for intake | — | reader subscriptions | the reader's own presence edge | the offer needs the mod read |
| session end | `eject --realm`, `ban --account` | — | — | — | — |
| staging | `testharness sanction-clock` | test world | `world_state` | — | refused outside a test world |

## Acceptance-criteria coverage

| criterion | waves | drive steps |
|---|---|---|
| mute, emote-only, eject, ban ×3, delete — by line, report, name, one command each | W1–W5 | 9, 10, 12–17 |
| every act in the public log, seat and rule, never the offender | W0, W5 | 1, 9, 10 |
| the sanctioned see what, rule, seat, until, how to appeal — at once and at login | W1, W4 | 9, 15 |
| every act ends itself; a non-operator's never outlives two weeks | W0, W1, W4 | 11, 16; soak |
| a report carries exactly the delivered lines; the reported never learn who | W5 | 8 |
| ignore never delivers; block reads as a stranger | W7 | 19 |
| listed slurs never reach a player or the overlay; a containing word passes | W6 | 4, 20 |
| emote-only: no byte of free text reaches anyone | W1, W2 | 12 |
| a Twitch-deleted line disappears from game and overlay | W3, W8 | 20 |
| no seat holder sees an address; no existing account is locked out | W4 | 17 |
| Global and Chat gone, Help stays | W9 | 3 |
| after a restart everything is as it was | all | 24 |

Drive steps to waves: 1 → W5 · 2 → W0 · 3 → W9 · 4–7 → W6 · 8 → W5 · 9 → W1+W5 · 10–11 → W1 · 12 → W2 ·
13 → W3 · 14–17 → W4 · 18 → W5 · 19 → W7 · 20–21 → W8 · 22 → W6 · 23 → W8 · 24 → W10. Nothing unmapped.

## Test & gate strategy

**Unit** (beside the source, `test-bootstrap` where the runtime is touched): the value classes; grants; the
hold/sentence table; `admit` in its order; the block envelope equality; retraction of stored frames; the
signup refusal against active, lapsed and lifted bans and for an existing account; the public log's projection
(a property test: no `subjectKey`, `playerId`, `actorPlayerId`, `note`, `evidence` or address in any `LogRow`).

**Only the drive can prove:** delivery across real sockets (ignore, retraction, the notice), login refusal,
session end, the restart, the web routes signed out, the relay end to end.

| step | pace | staged twin and tool |
|---|---|---|
| 1–10, 12–15, 18, 19 | instant · player | — (setup: the founder session is opened with `{offices: ['high-constable']}` unneeded — the founder default holds it; Bea, Cal, Iffy by `standIn`; step 19 begins with Cal's `contacts add`) |
| 11 | instant · staged | `testharness sanction-clock 11m` |
| 16 | instant · staged | the second seat: the founder's `house appoint <second> to constable at /compact/constabulary`; the backstop read off the entry |
| 17 | instant · staged | a second test account created through `/auth/test` with a forged `X-Forwarded-For` equal to Iffy's (test world only — `TestHooks` passes the header's value as `clientIp`); the operator's read is the script, run by the test |
| 20, 21, 23 | instant · staged | `/auth/test-twitch` |
| 22 | instant · staged | the founder, as Prime Minister, lowers the breaker thresholds with `config`; several `standIn` sessions post |
| 24 | staged | `restartWorld()` — the clock offset persists in `world_state`, so the lapsed mute stays lapsed |

All 24 are the **blocking drive**. The **soak drive** (`moderation-go-live.soak.dirty.wire.test.ts`) lets a short
real ban and a hold past a shortened backstop end with no offset — settings dialed to seconds, real waiting — the
lane's proof that nothing but the wall clock ends an act.

**Tools this build owes:** the sanction clock offset (verb + route), `/auth/test-twitch`, the `clientIp` pass-through
in `TestHooks`, the host-filter fixture. Nothing uses `testharness body-kill`.

`pnpm test` at code-complete and at `/finalize` only; between, `test:near` + `lint:family` + the wire file.

## Risks & opens

**For the owner's eye — closed here with a default; say if any is wrong before `/build`:**

1. **Nine offices, not six.** The requirements call the High Constable the sixth; eight ship. No effect on scope.
2. ✅ *Ruled — ex officio (D5).* **How the High Constable comes to hold the tools.** Shipped doctrine says an appointing authority does not do a
   position's work and the founder sits on no committee; the drive has *the High Constable* muting. The plan adds
   `exOfficio` so the Constabulary's head chair is the office's own (D5). The alternative is no new field: the
   owner runs `house appoint me to constable …` once and the log reads *a constable*.
3. **"The operator as judge" is the founder credential** (`isFounder`), in one method. There is no judge seat and
   no operator identity in the game otherwise.
4. **Holds and sentences for a non-operator:** a long duration is **clamped** to two weeks (step 16), while
   `--account`, `--network` and `permanent` are **refused**. The requirements' sentence line (*anything over a
   day*) read literally would refuse the three-week mute that step 16 expects to be recorded.
5. **A banned account stays at the login screen** with the notice and `appeal`, rather than being disconnected —
   otherwise step 18 cannot happen.
6. **Guests.** A network ban that blocks only new accounts leaves the anonymous guest door open to the same
   person. The plan refuses a guest mint from a banned address. The requirements say *new accounts*.
7. **"Public places."** No shipped predicate says a place is public; the filter covers `say` / `shout` / `emote`
   in every place and exempts only a one-to-one DM. A group DM is filtered.
8. **Reading the code and the log in the game** has no verb in the requirements' table. The plan uses
   `help conduct`, `reports log` and `reports mine`, and puts the automod overrides under `reports`
   (`release`, `dismiss`, `tune`).
9. ✅ *Ruled — shared posts too (D19).* **Emote-only and durable text.** The gate covers speech (the D2 list). `forum` posts, `press`, `write` on
   paper, `label`, `status` and `calendar` are not speech and are not gated; under a literal reading of *no byte
   of free text reaches anyone* a muted person can still post to a forum. Not in the requirements' verb list;
   named here rather than widened.
10. **"An account handle"** has no referent but a linked Twitch or Kick login; names resolve by character name or
    `twitch:<login>` / `kick:<login>`.
11. **Defaults** (P15): by-name acts require a node; `--for` defaults are 10m (mute), 1d (character ban), 7d
    (network); an account ban asks for `--for`; ✅ `ban` confirms only at `--account` / `--network` (D20). `ignore` and `block` follow the
    person across their characters.

**Engineering risks**

- **the-exchange** — conflict in `lib/comms/Comms.ts` and in `Avatar.ts`'s composition line; `DmController.test`
  changed there. Whichever lands second re-applies a three-line gate. If it lands first, `MessagesApp` affords
  `dm`; nothing in D2 or D9 moves.
- **Twitch names and scopes** are unverified against a source (D10). If the mod read needs a scope Twitch does not
  grant incrementally, fall back to attempting the ban and reading the refusal; record it.
- **Ways into a place that are not `traverse`** — `goto`, the TPA ride, a login that restores into a banned place.
  W4 censuses callers of `ContainmentApi.move` with a player body as the item; the login restore uses the eject
  walk. A hole found there is fixed at the mover, not by a place hook.
- **The act ring's five-minute TTL** bounds targeting and `delete` by gutter number. Older lines are reached by
  report (evidence is copied) or by name. If the owner wants longer, it is `ReactionRegistry`'s one constant.
- **`RecordApi.retract` is an `updateMany` across owners** — a write, not a read; the owner-only invariant is
  about reads and the schema doc must say so in words.
- **The sign-out holds** mean an ejected fighter's body lingers until the fight ends. Stated in the notice.
- **`HelpCatalogue` harvesting a second kind** may not be a one-line change; the fallback is the paper read.
- If a wave needs a new `eslint-disable`, a new module category or a ratchet rise: stop, record, and route around.

## Deferred seams

- **The ladder and bands** → Staffing: `Position.moderates` gains nothing; a band ceiling is a second read beside
  the grant check in `ModerationLogic`.
- **The Court** → `mayJudge` is the one method a judge seat replaces; appeals are already entries with a state the
  docket can read.
- **Prison** → a fifth `act` value; the character ban is its stand-in.
- **Bouncers and channel moderators** → rows: a Business position with `moderates`; reach already derives from
  title. A Subject-role carrier is the one piece not built (moderation-slate § 4) and stays there.
- **Ghost accounts, the raid dial, YouTube and Kick moderation, LLM triage, house rules, the re-entry ladder for
  login** → moderation-slate §§ 9, 10, 20, 23, 25, unchanged.
- **Comms trust tiers** → comms-slate; `blocks()` is where a tier would also answer.
- **The audit rail** (access-slate § Audit) → not this record; untouched.

## Critical files

1. `docs/requirements/moderation-go-live-requirements.md`; `docs/slates/society/moderation-slate.md` §§ 2–15, 14a, 26.
2. `packages/server/src/mud/lib/employment/{Position,Employed,Organization}.ts`;
   `packages/content/platform/content/compact/executive.yaml`.
3. `packages/server/src/mud/lib/governance/Office.ts`; `api/compact.ts`.
4. `packages/server/src/mud/lib/message/{Vocal,Sensor}.ts`; `lib/social/{Soul,EmoteGrammar,Contacts}.ts`;
   `lib/comms/Comms.ts`; `platform/idea/ChannelCatalogue.ts`; `platform/idea/cmd/social/{DmController,ChatPostController}.ts`.
5. `packages/server/src/mud/lib/character/Avatar.ts` (`:1611–1670`, `:1876–1975`); `platform/idea/Login.ts`.
6. `packages/server/src/mud/platform/idea/ReactionRegistry.ts`; `api/reaction.ts`; `api/record.ts`.
7. `packages/server/src/mud/lib/spatial/Mobile.ts` (`:425–480`, `:1040–1060`); `lib/combat/Combatant.ts:620–640`.
8. `packages/server/src/backend/{Application,Backend,TwitchRelayReader,TwitchClient,FrontRoutes,TestHooks}.ts`;
   `platform/idea/api/StreamLogic.ts`; `platform/idea/StreamRelay.ts`.
9. `packages/server/src/schema/forum_events.yaml` (the schema-doc shape); `docs/subsystems/document-store.md`
   § *When a collection should be a document instead*.
10. `docs/testing.md` § Staging and § The scaffold; `packages/wire/src/harness/scaffold.ts`.
11. `git show origin/build/the-exchange:docs/plans/the-exchange-plan.md` (D3, W2).

## Drive record

*W10, 2026-11-30.* `packages/wire/tests/moderation-go-live.dirty.wire.test.ts` against an owned world on
WIRE_PORT 2019 (`WIRE_BOOT=1 WIRE_KEEP_WORLD=1`, then `WIRE_REUSE=1`), nine runs. **Final run (9): 24/24 green in
898 s, including the restart** — on a world earlier runs had already dirtied (the drive runs twice on one world).

| step | first run | what it found | fix |
|---|---|---|---|
| 1 conduct + log signed out | green | — | — |
| 2 the office | green | (written in W10) | — |
| 3 Global/Chat gone | green | — | — |
| 4 the host's filter | red | test: `dm <handle>` — a test handle is no keyword the binder matches | identity targets (b16213321) |
| 5 three refusals flag | green | on a dirty world red: the queue regex matched across rows | per-row regex (2951c1c3d) |
| 6 flood, release, false positive | green | same regex | 2951c1c3d |
| 7 first-hour link | green | — | — |
| 8 report by gutter number | **red** | ⭐ **product**: a channel line's gutter number resolved to nothing — the act was noted after fan-out | c5538c887 |
| 9 mute from the report | red | cascade of 8 | c5538c887 |
| 10 by gutter, cite | green | — | — |
| 11 the clock past the end | green | — | — |
| 12 emote-only | red | test: `dm <handle>` (as 4) | b16213321 |
| 13 delete | red | test: the retraction body compared untrimmed | c5538c887 |
| 14 eject, place ban | green | — | — |
| 15 account ban | red | test: the confirm answered `true`, not `'yes'` (the ban read *cancelled*) | c5538c887 |
| 16 the backstop | red | cascade of 15 | — |
| 17 network ban | red | cascade of 15; then test: the default reads *1 week* | b16213321 |
| 18 appeal at the door | red | cascade of 15; later flaky: `test-login` on a keep-alive socket the server closed during 17's 15 s script | harness retry (842710b6b) |
| 19 ignore, block | red | test: `contacts add`/`hug`/`dm` by handle | b16213321 |
| 20 the relay | red | test: untrimmed retraction body | c5538c887 |
| 21 also on Twitch | **red** | ⭐ **product**: the seat's linked Twitch read off the body's stale `User`; then test: step 20 cached the founder's *not a mod* for `modCacheS` | b16213321, d6001232e |
| 22 the breaker | green | — | — |
| 23 the tune post | green | — | — |
| 24 the restart | red | cascade of 15/18; then the appeal regex took any run's appeal | 895473a82, 2951c1c3d |

**B2 — each checkpoint seen red once** (one boot with four mutations, steps 1–19, then reverted; the world rebooted
clean before run 9):
- the public log's projection given a `subjectKey` → **step 1 red** (the key set differs);
- `ModeratedMixin`'s `mute` case answering nothing → **step 9 red** (`null`, not `moderation-muted`);
- `retractLine` returning early → **step 13 red** (no `line-retracted` envelope);
- `EmoteGrammar.closedTo` answering *not closed* → **step 19 red** (*You hug Bea* ≠ *You hug themself*).
- Also unit: `Avatar`'s anonymous-line guard removed → `Contacts.ignore-block` red.

**The walk** — `e2e/tests/moderation-go-live-walk.spec.ts`, once, green (23 s) against that world
(`CLIENT_URL=http://localhost:5179`) and vite on 5179: Bea's long press → Report → rule 2 + note → the command
sheet → *filed*; the founder's long press → Moderate seeds `mute --msg <#> ` → the act; Iffy's `say` refused on
screen with the notice and `appeal <#>`; signed out, the footer → eight rules → the public log, which carries the
act and not Iffy's name.

**The soak file** (`moderation-go-live.soak.dirty.wire.test.ts`) is written and typechecked, NOT run (the soak lane
runs it after merge).

*The /finalize run, 2026-11-30* — the first drive since W11 rewrote the syntax, on a freshly dropped database,
`WIRE_PORT=2019 WIRE_BOOT=1 WIRE_KEEP_WORLD=1`. **Run 1: 23/24** — step 1 red, every other step green first time,
the restart included. ⭐ **Product:** bare `conduct` threw (*Something went wrong*): `ConductController` renders
through `HelpControllerBase.renderTopic`, which opens the help card, and the W11 view never declared
`opens_card: help` (49763b9f1). Folded in before the final run, the owner's rulings: a report **by name copies no
DM** and the bounded speaker ring is deleted (49763b9f1); the master-content gates `lint:dossiers` (the dyehouse
dyer's dossier) and `lint:identity` (the two roustabouts answer to the Ferrow co-op) fixed here (ebd0c8281).
`test:near` green (777 files), the terminus pack's vitest green. **Final run** on a re-dropped database, clean pushed
tree: **24/24 green** (1468 s, boot 801 s). **The walk** against that world (vite 5179): green, all four stations
(17.6 s).
