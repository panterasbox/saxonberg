# The broadcast — implementation plan

Executes [broadcast-requirements](../requirements/broadcast-requirements.md). **Kind:** feature. **Lead end:**
content-facing kernel work (the platform pack, the server backend, Rodney, the client Settings, owner tooling). It
builds the broadcast log (chapters, marks, cuts, signals, timed against the stream and the OBS recording), a crawl
the server chooses and ages, alerts by link tier, intake of platform support events, the conversion goal as a
rotation panel, Link YouTube, Link Twitch and Link Kick for every account, and `tools/clips`.

**Product gaps:** the first draft of this plan found fourteen; all were closed in the requirements
(§ *Words and edge cases (closed at planning, 2026-12-05)* and the edited surface). None is open; the plan maps the
words it was given and introduces no perceivable thing the surface lacks (P16).

⚠ **W7 (re-plan, 2026-12-06) opened three** — G1–G3 — **all ruled by the owner as recommended (2026-12-06):** G1 the desk only reaches an installed Rodney; G2 uninstall on air is refused (*"You're on air — `rodney end` first."*, a reason row; the refusal is one method on `App` asked by `HasLineMixin.uninstall`); G3 uninstall discards everything the app kept (stream state, the program it runs, both tokens). See requirements § *How a person gets the verb*.

## Grounding

Verified by opening each file on `reqs/broadcast` at `757c03f612`.

**The stream on the body**
- `packages/server/src/mud/lib/livestream/Broadcast.ts` — `BroadcastMixin`, composed on every Avatar
  (`lib/character/Avatar.ts:196`). Persistent fields `:152-162` ride `holder_snapshots`. Transitions `:222-331`;
  `advanceStreamAgenda` `:323` records no time; `goOffline` `:279` resets the rotation; `show()` `:431` is the
  allowlist; `changed()` `:517` emits `Events.StreamShowChanged`, pushes `stream.state`, saves. `setClientState`
  `:469` is the precedent for a mixin overriding and calling `super`. **No field records when a broadcast began.**
- `packages/server/src/schema/holder_snapshots.yaml` — `reset: wipe`. `users.yaml`, `twitch_profiles.yaml`,
  `google_profiles.yaml` — `reset: wipe`. `documents.yaml:46` — `reset: keep`. So anything that must outlive a
  night lives in `documents`, not on the body.
- Durable-record (!778) was **stopped** on 12-05 and replaced by data-and-backups-slate
  (`origin/design/2026-12-05-data-and-backups`): backups copy everything and never read the wipe; the nightly wipe is
  unchanged (`documents` keeps, the rest wipes) and ends with the livestream. Nothing re-tells a first arrival.

**The feed and its wire**
- `packages/server/src/backend/BroadcastFeed.ts` — per-streamer overlay sockets; `:258-281` fans
  `Events.PlayerFirstArrival` and `Events.CourtVerdict` to **every** overlay socket as `stream-event`;
  `:283-293` forwards `reaction-delta`; `pushShowTo` `:384` adds `playersOnline`, `build`, `panels`, `court`,
  `polls`. Panels, Court Day and polls are read at connect `:144-148`.
- `packages/server/src/backend/Application.ts:253-264` — a token socket never becomes an Interactive;
  `processUserMessage` `:371-384` routes a control socket to `handleControlCommand` and **drops any message from an
  overlay socket** (no Interactive). `backend/inbound/command.ts:140-181` is the control gate.
- `packages/types/src/index.ts` — `StreamShowCore` `:3459`, `StreamPanelRow` `:3481`, `STREAM_PANEL_WHENS` `:3500`,
  `StreamShow` `:3719`, `StreamEventEnvelope = StreamNewPlayerEnvelope | StreamVerdictEnvelope` `:3743`,
  `ReactionDeltaEnvelope` `:3296` (absolute counts per act). `packages/rodney/src/show/wire.ts` is a hand mirror.
- `packages/server/src/mud/lib/character/Avatar.ts:1269-1279` — `announceFirstArrival` emits
  `Events.PlayerFirstArrival { playerId, name, arrivedFrom }`; the door is session-only
  (`platform/idea/Interactive.ts:216`). `BroadcastFeed` is the event's only listener.
- `packages/server/src/mud/platform/idea/api/CourtLogic.ts:379-388` — the verdict line is worded by
  `CommandApi.wordReason('court-verdict-ticker', …)` (row at
  `packages/content/platform/content/reasons/court-verdict-ticker.yaml`) and emitted as `Events.CourtVerdict`.

**Rows and kinds**
- `packages/content/platform/content/kinds/lower-third-panel.yaml` (`shipped: { dir: lower-third-panels }`), twelve
  rows in `content/lower-third-panels/`, validated by `lib/livestream/LowerThirdPanel.ts` against
  `STREAM_PANEL_WHENS`, listed by `StreamLogic.lowerThirdPanels` (`StreamLogic.ts:477`).
- `docs/subsystems/document-store.md` — kinds are declarations; `filed` names a closed list of write transports
  (`stream-token` and `program` are `StreamLogic`'s: `DocumentLogic.ts:638-707`); `secret` = never listed, read by
  exact path; `dated: { unit: real-ms }` exists and no kind uses it; `findByKey(kind, key, { min, max })` ranges
  over a derived card key; every writer ends in the one `writeDocument` funnel.

**Verbs**
- `packages/content/platform/content/platform/cmd/stream/rodney.yaml` — thirteen subcommands, one controller each
  under `mud/platform/idea/cmd/stream/`; `requiresProgram` gates the verb. `RodneyControllerBase.ts` words refusals
  from a table in the controller (the older shape); `CommandController.refuse` (`lib/command/CommandController.ts:506`)
  with reason rows is the current one.

**Signals**
- `StreamLogic.ts:1388-1420` — `chatLines` per streamer (`CHAT_WINDOW_MS` five minutes), filled from
  `Events.RelayMessage` while a numbers poll runs (`watchNumbersOf`), read only by `pushNumbers` `:1445`.
- `lib/events/ReactionScopeDeltaEvent.ts` — `{ scope, acts }`; `BroadcastFeed` is its only listener.

**Relays, tokens, linking**
- Twitch: `backend/TwitchRelayReader.ts:51-54` subscribes three chat types per tuned channel on **one** EventSub
  session under the reader account (`TWITCH_READER_USER_ID`, `user:read:chat`); `onNotification` `:104` drops any
  other type; `normalize` `:256` reads no `cheer`. The streamer's **own** Twitch token is held encrypted on
  `lib/identity/TwitchProfile.ts` (`accessToken`, `refreshToken`, `scopes`), spent through
  `TwitchClient.tokenFor(profile)`. The reauth allowlist is `services/auth/AuthRoutes.ts:407-412`.
- Kick: `backend/KickClient.ts:163-196` creates a `chat.message.sent` subscription with the **app** token (no
  broadcaster grant); `backend/KickWebhookRoutes.ts:54` drops every other event type after verification.
- YouTube: `backend/YoutubeClient.ts:436-446` keeps only `displayMessage` + author; the item's `snippet.type` is not
  read. `backend/YoutubeRelayReader.ts:83-104`.
- `StreamLogic.ts:1492-1507` `linkedAccountOf` answers Twitch and Kick, **null for YouTube**. The YouTube identity
  is `GoogleProfile.youtubeChannelId`, written only by the streamer step-up (`AuthRoutes.ts:352-388`); Google keeps
  only a `youtube.readonly` refresh token (`lib/identity/GoogleProfile.ts:36`).
- `/auth/{twitch,kick}/link` exist for any signed-in account (`AuthRoutes.ts:274-336`). The client shows only
  *Link YouTube*, to streamers (`packages/client/src/components/settings/SettingsPanel.tsx:196, 264-271`).
- `CompactApi.publicFaceOf(playerId)` (`mud/api/compact.ts:249`) answers the Compact character's name without
  loading the body. `User.compactCharacterId()` picks the character.
- Staging: `backend/TwitchStaging.ts` puts a fake Twitch under the real relay (`POST /auth/test-twitch`). Kick and
  YouTube have `forTest` clients and **no** drive-reachable staging.

**Rodney**
- `packages/rodney/src/obs.ts` — one request per connection: `window.obsstudio.setCurrentScene`, else obs-websocket
  v5 (`VITE_OBS_WS_URL`) `SetCurrentProgramScene`. It reads no status. `GetRecordStatus` / `GetStreamStatus` need
  the websocket route; the browser-source API has no timecode.
- `hooks/useStreamState.ts:79-86, 116-140` — arrivals and verdicts kept twenty each, in page memory.
  `hooks/useShow.ts:279-325` builds the crawl from them and hard-codes `newFollowers: 0`, `subsAndGifts: 0`,
  `goal: null`. `scenes/live/LowerThird.tsx:93-136` loops one joined string forever. `scenes/live/panels.tsx:624-701`
  is the dead goal bar; `rowsFor` `:1139` pairs a row with a bespoke renderer **by key**.
- `public/brand/` holds the seal, rings and hex SVGs; `public/fonts/OFL.txt` is the in-repo license precedent. No
  audio. Tests: vitest + jsdom (`src/hooks/__tests__/feed.test.ts`).

**Elsewhere**
- `mud/platform/idea/PressBoard.ts:94-112` — `press.tickerWindow` is a **count** of newest releases on game time.
- `AppSettingKeys.defaultStartLocation` (`lib/config/AppSettings.ts:48`) is where a newcomer arrives
  (`cmd/charactergen/EmbodyController.ts:671`). `ContractApi.openGigsOn(boardPath)` (`api/contract.ts:196`) reads a
  `JobBoard`'s open gigs. `VoteApi.list()` (`api/vote.ts:102`) answers open polls with `jury` and `case`.
- `lib/media/MediaAsset.ts` — generation provenance (prompt, model, style, hash), written by an offline CLI per
  database. No license or source field.
- `tools/` holds shell and Python scripts, no Node. `ffmpeg`, `ffprobe` and `python3` are on the box.
- `lint:object-verbs` holds Api statics whose first parameter is a world object at zero.

## New substrate

Searched for each: `docs/subsystems/` (livestream, streaming, document-store, press, media, votes, court),
`lib/livestream/`, `mud/api/stream.ts`, `lib/mixin.ts`.

| # | item | ledger row / genuinely new | P10 · P11 · P12 · P13 (· P17) |
|---|---|---|---|
| 1 | `BroadcastRecordMixin` (`lib/livestream/BroadcastRecord.ts`), on Avatar outside `BroadcastMixin` | *the broadcast log* — "the plan decides". Genuinely new: no mixin keeps a record of a broadcast. A mixin by P21 (below). | P10 n/a (behavior). P11 no caller branches. P12 no existing call marks or logs. P13 its sentence: *the record a broadcast keeps*. |
| 2 | `BroadcastLog` value class (`lib/livestream/BroadcastLog.ts`) over the log document's data | same row. `Program` over `ProgramData` is the shape. | P10 a document with a value class. P12/P13 one concept: entries, anchors, windows, the tally. |
| 3 | kind `broadcast-log` (`filed: stream-record`, `secret`) | same row — "the document store" | P10 yes. Runtime-written, one per streamer, exact path. |
| 4 | kind `stream-arrival` (`filed: stream-record`, card key `streamAt`) | *conversion count* — "persist the fact at the first-ever arrival" | P10 yes. One document per account identity; the count is a key range, never a stored counter. |
| 5 | filing transport `stream-record` + `DocumentApi.saveStreamRecord` | generalizes `saveStreamToken` / `saveProgram` (StreamLogic's two) — one transport for both new kinds | P11 none. P12 not `save`: the writer is not the path's titleholder (a signal has no command frame). |
| 6 | `SignalWatch` value class (`lib/livestream/SignalWatch.ts`) | *chat-rate signal*, *reaction signal* — reuse `chatLines` and the reaction delta; the spike rule is new | P10 n/a. P13 one concept: a rate against its running rate. |
| 7 | `Crawl` value class (`lib/livestream/Crawl.ts`) | *the crawl's lines*, *a repeat window* — generalize; `PressBoard` looked at and not shared (C5) | P10 n/a. P12 nothing ages lines today. |
| 8 | kind `ticker-preset` (`shipped: { dir: ticker-presets }`) | *alert / ticker presets* — "a document kind beside it" | P10 yes; shape is the kind's `fields:`, no class. |
| 9 | kind `alert-preset` (`shipped: { dir: alert-presets }`) + `AlertPreset` value class | same row | P10 yes. `StandbyReason` is the shape. |
| 10 | `AlertQueue` value class (`lib/livestream/AlertQueue.ts`): the hold and the burst | *alerts on the overlay* — "the interrupt is a pin that ends by itself" is Rodney's; hold and burst are new | P13 one concept: what leaves for the overlay, and when. |
| 11 | `Events.StreamAlert { playerId, alert }` | the feed's deferred *fourth envelope kind, same socket* | P17: emitted by the body it plays for, routed to **that streamer's** sockets only. A real boundary (mudlib → `backend/`). |
| 12 | `StreamApi.dispatchSupport` + `NormalizedSupport` | *platform events* — generalize the relays; beside `dispatchInbound` | P11 the readers never branch on the destination. P12 not chat: a different payload and a different effect. |
| 12a | `StreamApi.noteTip({ recipientPlayerId, tipperPlayerId })` | genuinely new (the requirements' tip ruling); searched `employment.md § Tips`, `TipController` — nothing tells a tip to anyone but the two parties | P11 the controller calls it for every tip with a player recipient and branches on nothing. P12 no call announces a tip. P17 no event: a direct call that ends on one host. |
| 13 | wire: `stream-event` kinds `crawl` and `alert`; overlay→server `obs-status`, `crawl-next`; `StreamShowCore.tally`; `StreamShow.metrics`; `StreamPanelRow.metric/target`; `when: goal` | *goal panels* — "one new `when` and renderer"; the feed rows | P17: `crawl` answers the one socket that asked; `alert` as row 11. |
| 14 | `backend/inbound/overlay.ts` (the overlay socket's two messages) and `backend/StreamRoutes.ts` (`GET /api/stream/log`) | genuinely new; `handleControlCommand` and `FrontRoutes` are the shapes | backend, outside the module table. |
| 15 | Rodney: `ObsLink` (status over obs-websocket), `useAlerts` + `AlertStage`, `GoalPanel` | *alerts on the overlay*, *goal panels* | client code. |
| 16 | `tools/clips` (Python) | genuinely new; `tools/slate-index` is the house shape | owner tooling. |
| 17w | **the apps slice** (W7b, D46/D54): `AetherHostMixin.captureSlice`/`hydrateSlice` nest each hosted app's persistent fields under `apps: { <row path>: fields }` beside `installedApps`; `AppsSlice` beside `FixturesSlice`; `CaptureContext.runtimeFields` | generalizes `FixturesSlice.fixtures` (§ W7 row 17) | P11 the host never asks which app. P12 the spine's own capture. |
| 19w | `requiresRodney` (`lib/command/validators/requiresRodney.ts`, W7c, D55) — first on `rodney.yaml` and `program.yaml` | G1: the desk only reaches an installed Rodney; the `app-not-installed` words | P11 one gate for both views. P12 the validator category exists. |
| 20w | `App.releaseForUninstall(): Promise<UninstallRefusal \| null>` (`@hook`, default null), asked by `HasLineMixin.uninstall` (W7c, D56) | G2/G3: refuse on air (`app-on-air`), else let go of what the app keeps outside its instance | P12 not `onDestruct` — a logout destructs apps too. |
| 21w | `StreamApi.revokeToken(playerId, hash)` (gated `FromTheBroadcasterItself`; a hash naming another player is left alone) (W7c, D56) | G3: uninstall revokes both tokens | P11 none. P17 a direct call. |

**Ledger rows with no new substrate:** *linked or not* (reuse `linkedAccountOf`; one YouTube branch added) ·
*chapters* (`rodney next` widened by an override in row 1) · *sounds* — **not** `MediaAsset` (D12) ·
*marker permission* — **dropped**: the requirements removed Twitch stream markers, so `channel:manage:broadcast`
is not added.

**P21.** `BroadcastMixin` would have gained about thirteen members for three concerns. The log (its own state, its
own rules) is a mixin, row 1. What stays on `BroadcastMixin` is steering of the same family as `steerRotation`:
five thin members and two persisted fields for the ticker's own lines and the alert hold, and three delegating
members over `Crawl` and `AlertQueue`. If a wave pushes that past ten, split it as a pure move (B1).

## The surface, by kind

### Api statics (all on `StreamApi` → `StreamLogic`; every new static takes ids or data, never a host — `lint:object-verbs`)

| static | does | not P1 / P12 / P13 because |
|---|---|---|
| `noteArrival(a: { playerId, userId, name, door: ArrivalDoor \| null }): Promise<void>` | files the first-ever arrival (D7); only then offers the welcome line and the arrival alert to resident hosts and bumps their tally | replaces the event, does not sit beside it |
| `dispatchSupport(service, n: NormalizedSupport): Promise<void>` | the one intake of platform support events (D10) | `dispatchInbound` is chat: relay, moderation, echo |
| `noteTip(t: { recipientPlayerId, tipperPlayerId }): Promise<void>` | when the recipient is a resident host on air, raises the `tip` alert naming the tipper's Compact character; otherwise nothing | the tip itself is untouched (`TipController`, both routes) |
| `nextCrawlPass(playerId): Promise<StreamCrawlLine[]>` | gathers the sources, asks the body's `Crawl` for a pass | the gather needs `SocialApi`, `ContractApi`, `VoteApi` — an orchestration |
| `tickerListing(playerId): Promise<TickerListing>` | the candidates and the streamer's own lines, unaged (`rodney ticker`) | same gather, no aging |
| `tickerPresets(): Promise<TickerPresetRow[]>` | lists `/platform/ticker-presets/` (the refusal lists them) | `standbyReasons()` is the sibling |
| `alertPresets(): Promise<AlertPreset[]>` | lists `/platform/alert-presets/` (the rehearsal picks one; the unknown-kind refusal lists them) | 〃 |
| `alertPreset(kind): Promise<AlertPreset \| null>` | one preset by exact path (a live alert) | — |
| `broadcastLog(playerId): Promise<BroadcastLog \| null>` | the log document by exact path (the controller, the REST route) | — |
| `goalMetrics(playerId): Promise<StreamMetrics>` | the goal metrics for one overlay (D8) | a count over a key range, per the host's month |

`DocumentApi.saveStreamRecord(kind: 'broadcast-log' | 'stream-arrival', key: string, data)` — gated to
`StreamLogic`, path pinned to `/platform/<kind dir>/<key>`, kind pinned to the two.

`BroadcastRecordMixin` files its log through `StreamApi.fileBroadcastLog(playerId, data)` (gated `FromMixin`).

### Mixin methods

| method | mixin | hosts today |
|---|---|---|
| `markMoment(kind: 'mark' \| 'cut' \| 'signal', label, signal?): Promise<MarkAnswer>` — refuses `not-on-air`; a signal inside the gap of another entry is skipped | `BroadcastRecordMixin` | every Avatar (as `BroadcastMixin`) |
| `noteObs(status: ObsStatus): void` — the recording and stream anchors, transient | `BroadcastRecordMixin` | 〃 |
| `getBroadcastLog(): Promise<BroadcastLog \| null>` — resident, else loaded by path | `BroadcastRecordMixin` | 〃 |
| `countForBroadcast(what: 'players' \| 'follows' \| 'subs', n): void` | `BroadcastRecordMixin` | 〃 |
| overrides of `startStream`, `goLive`, `advanceStreamAgenda`, `goOffline`, `show` — call `super`, then: open the log with the *Starting Soon* chapter / on the log's **first** `live`, record chapter 1 named for the current agenda item, or *Live* with no agenda (`back` from Away records nothing) / record the chapter for the item moved to, or none on the last / close the log / add `tally`. The answer carries the chapter so the controller can word it | `BroadcastRecordMixin` | 〃 |
| `putTickerLine(text, preset?): void` (asks `expressionRefusal` as `nameTopic` does; legal off air — the line waits for the next broadcast), `clearTickerLines(): number`, `getTickerLines()`; `goOffline` from an on-air phase clears them | `BroadcastMixin` | 〃 |
| `holdAlerts(on: boolean): number` (the count waiting; `on = false` releases them in order), `areAlertsHeld()`; `goOffline` ends the hold and drops what waited | `BroadcastMixin` | 〃 |
| `passCrawl(candidates, nowMs)`, `offerCrawlLine(line)`, `raiseAlert(alert)` — delegate to the transient `Crawl` / `AlertQueue`; `raiseAlert` emits `Events.StreamAlert` | `BroadcastMixin` | 〃 |

`MixinApi.isBroadcastRecorder`, `Mixins.BroadcastRecord`.

### Protocols / interfaces

None new. `BroadcastHost` widens; `BroadcastRecorder` is the new mixin's interface. No cross-pack call (P4).

### Value classes

`BroadcastLog` · `SignalWatch` · `Crawl` · `AlertPreset` · `AlertQueue` — each in `lib/livestream/`, `@internal`,
pure (no Api call, no timer; time is a parameter), built by the mixin or `StreamLogic`.

### Documents, kinds and catalogues

| kind | path | traits / fields | why a document |
|---|---|---|---|
| `broadcast-log` | `/platform/broadcast-logs/<playerId>` | `filed: stream-record`, `secret`; `title`, `startedAt`, `endedAt`, `streamEpoch`, `window { backMs, forwardMs }`, `entries[]`, `tally` | must outlive the night (`documents` keeps; the body is wiped or reduced) and is the streamer's alone |
| `stream-arrival` | `/platform/stream-arrivals/<sha256 of provider:subject>` | `filed: stream-record`; `at` (real ms), `door?`, `streamAt?` (`index: streamAt`, present only when a door was named) | one row per thing (an account identity), read by exact path; the month is a key range |
| `ticker-preset` | `/platform/ticker-presets/<name>` | `shipped`; `words` (required) | a row an author adds |
| `alert-preset` | `/platform/alert-presets/<kind>` | `shipped`; `brand`, `animation`, `seconds`, `linked { words, sound, each? }`, `unlinked { words, sound }` | 〃 |
| `lower-third-panel` (widened) | — | `metric?`, `target?`; `when: goal` | a goal is a panel document |

No catalogue singleton: each is read on use by path or prefix (P7). One `broadcast-log` per streamer — the current
broadcast, else the last (D1).

### Fields, per host

| field | host | persisted | empty on |
|---|---|---|---|
| `streamTicker: { text, preset? }[]` | `BroadcastMixin` | `holder_snapshots` | every body not broadcasting — the mixin's standing shape (P2, below) |
| `streamAlertsHeld: boolean` | `BroadcastMixin` | `holder_snapshots` | 〃 |
| `streamCrawl`, `streamAlerts` (transient) | `BroadcastMixin` | no | 〃 |
| `recordLog`, `recordObs`, `recordWrites` (transient) | `BroadcastRecordMixin` | no | 〃 |
| `metric`, `target` | `lower-third-panel` rows | pack | absent on every non-goal row (stored only where they mean something) |

### Retired

`StreamNewPlayerEnvelope`, `StreamVerdictEnvelope` and their two `BroadcastFeed` listeners; `Events.PlayerFirstArrival`
(no listener remains; `EventApi` `emittableBy` entry `api/event.ts:403`); Rodney's `Arrival` / `Verdict` state,
`ARRIVALS_KEEP`, `VERDICTS_KEEP`, `welcomeLine`, the looping `Crawl`, the goal bar in `CommunityPanel`
(`panels.tsx:645-701`) and `Community.goal`; the `reaction-delta` forward stays (unchanged, still unread by Rodney).

### The command layer

One view (`rodney.yaml`), one controller per subcommand, every controller on `RodneyControllerBase`. New controllers
answer refusals through `this.refuse` and reason rows; the base's word table is not grown.

| sheet row | view entry | controller | calls |
|---|---|---|---|
| `rodney mark [label…]` | `mark`: arg `label` string, optional, greedy | `RodneyMarkController` | `host.markMoment('mark', label)` |
| `rodney cut [label…]` | `cut`: same | `RodneyCutController` | `host.markMoment('cut', label)` |
| `rodney next` (widened) | unchanged | `RodneyNextController` renders the chapter, or *that was the last item*, from the answer | `host.advanceStreamAgenda()` (the override records it) |
| `rodney live` (first chapter) | unchanged | `RodneyLiveController` renders *Live. Chapter 1 at … — "…"* when the answer carries a chapter | `host.goLive()` |
| `rodney log [--last]` | `log`: option `last` boolean | `RodneyLogController` | `host.getBroadcastLog()`; renders the two time columns (stream, recording — blank where a mark has none), kind, label, window. Off air without `--last` → `not-on-air-log`; no document → `no-broadcast-log` |
| `rodney ticker` / `<line…>` / `--preset <name>` / `--clear` | `ticker`: arg `line` string optional greedy; options `preset` string, `clear` boolean | `RodneyTickerController` | `StreamApi.tickerListing` · `host.putTickerLine` · `StreamApi.tickerPresets` then `putTickerLine(words, name)` · `host.clearTickerLines()` |
| `rodney alert <kind> [--unlinked]` / `--off` / `--on` | `alert`: arg `kind` string optional; options `unlinked`, `off`, `on` boolean | `RodneyAlertController` | `StreamApi.alertPresets` (an unknown kind → `no-such-alert` with the list) then `host.raiseAlert(preset.rehearsal(linked))` · `host.holdAlerts` |

Affordance: none new — the Broadcast app and the broadcast desk already lend `rodney`; the control door already
admits any `rodney` subcommand but `token`. Settings: three anchors shown to every account — *Link YouTube* (`/auth/google/youtube`, moved out of the
`isStreamer` branch), *Link Twitch* (`/auth/twitch/link`), *Link Kick* (`/auth/kick/link`). For a streamer
(`isStreamer`, as today) the Twitch anchor carries `?scope=moderator:read:followers` (D10).

### Names

`BroadcastRecord` (no clash; `Record` in `api/record.ts` is the per-player frame store — different word in context,
checked) · `Crawl` (Rodney's component of the same name is deleted in the same wave) · `stream-record` (the
transport; `stream-token` is its sibling) · `stream-arrival` (`ArrivalDoor`, `arrivalWatch` are the session's) ·
`SignalWatch` (`watch` is a verb; the class is `@internal` and never typed) · reason codes `not-on-air`,
`not-on-air-log`, `no-broadcast-log`, `no-such-alert`, `no-ticker-preset`, `ticker-follow`, `ticker-follows`, `ticker-poll`, `ticker-welcome`, `ticker-people`, `ticker-work`, `ticker-court`, `ticker-door`.

## A shared mechanism changed — the consumer census

**The overlay feed** (`grep -rl "stream-event\|new-player\|StreamVerdictEnvelope\|PlayerFirstArrival\|CourtVerdict"`):

| reader | what changes for it | drive step |
|---|---|---|
| Rodney `useStreamState.feedWith`, `useShow.showFromFeed`, `LowerThird`, `panels` | new kinds in, two kinds out | walk (1–3, 7–8, 10–13) |
| `packages/rodney/src/hooks/__tests__/feed.test.ts` | rewritten to the new kinds | W2, W4 |
| `backend/__tests__/BroadcastFeed.test.ts` | the two fan-outs go; alert routing per streamer added | W2, W4 |
| `packages/wire/tests/court.dirty.wire.test.ts`, `e2e/tests/court-walk.spec.ts` (the verdict on the crawl) | read the line from a crawl pass; the words are unchanged | 7 (court line), re-run both files |
| `packages/wire/tests/broadcast-ready.wire.test.ts`, `stream-arrival.wire.test.ts` | `stream-state` gains `tally` and `metrics`; assert nothing else moved | 1 |
| `mud/api/__tests__/court.test.ts` (`Events.CourtVerdict`) | event unchanged; the listener moves into `StreamLogic` | 13 |
| client `StreamControls` (`stream.state` = `show()` + extras) | gains `tally`; renders nothing new | walk 1 |
| pblive's Stream Deck (own repo; the control door) | unchanged — `control-result` only | 2 (through a control socket) |
| `EmbodyController.ts`, `platform/place/Void.ts`, `world/lounge/__tests__/seed-repoint.test.ts`, `content/terminus/src/__tests__/counting-houses.test.ts` | name one of the grep's words; open each in W2 and fix or confirm a comment | — |

**The relays** (`grep -rl "dispatchInbound\|createChatSubscription\|openLiveChatStream\|onNotification\|linkedAccountOf"`):

| reader | what changes | drive step |
|---|---|---|
| relay chat into the game (`tune`, the chat card) and onto the overlay | Twitch `normalize` reads `cheer`; a cheer is **also** still a chat line | 11 (a line still relays beside the alert) |
| moderation's relay half (`retractInbound`, `admitExternal`; `moderation-go-live` drive) | the new subscription type sits beside the three; retraction untouched | re-run `moderation-go-live` wire file |
| `TwitchStaging` and `TestHooks.stageTwitch` | new ops | 11, 12 |
| the six relay unit files under `backend/__tests__/` | extended | W5 |
| `linkedAccountOf` callers (chat speaker resolution, moderation's `subjectKey`) | a YouTube id may now resolve to an account — the chat speaker for a linked YouTube user becomes `external-linked` **only if** `resolveSpeaker`'s YouTube exclusion (`:1518`) is lifted; it is not (C5) | 12 |

**`rodney next` / `advanceStreamAgenda`**: `Broadcast.test.ts`, `RodneyNextController`, the Stream Deck's Next
button — the tick is unchanged; step 5.

**`lower-third-panel`**: `LowerThirdPanel.fromData`, `StreamLogic.lowerThirdPanels`, Rodney `rowsFor` — a twelfth
`when`; the `community` row keeps its key; step 8.

**A class gains a mixin:** Avatar gains `BroadcastRecordMixin`. It holds no persisted field and no contents, so no
walk over a body's home moves; the census is the four overridden transitions (`Broadcast.test.ts` re-run).

## Convergence and divergence

- **C1 — what already does this.** A stream's durable state → `BroadcastMixin` on `holder_snapshots` (wiped
  nightly: wrong home for the log). Runtime documents written by `StreamLogic` → `stream-token`, `program`. Rows the
  overlay reads → `lower-third-panel`, `standby-reason`. Server-worded overlay lines → reason rows through
  `CommandApi.wordReason` (the verdict). A windowed ticker → `PressBoard`. A per-streamer read beside the show →
  the feed's `court` / `polls`. Linked speakers → `linkedAccountOf`.
- **C2 — unifying, or adding a head.** The crawl *replaces* the two `stream-event` kinds and Rodney's loop: both
  deleted in W2, no survivor. The goal panel *replaces* the community goal bar: deleted in W3. `rodney next` is
  widened, not doubled. `saveStreamRecord` sits beside `saveStreamToken` and `saveProgram` — three transports for
  one logic; the older two are not folded in this build (they pin different paths and rails). Survivor, logged
  under C6.
- **C3 — generic names.** `BroadcastRecord`: the record *of a broadcast* — nothing else carries it (the chronicle
  is a person's; the program is the show's standing record, public). `stream-record` names the transport only.
- **C4 — look-alikes.** `alert-preset`, `ticker-preset`, `standby-reason`, `lower-third-panel`: four small row kinds
  the overlay reads — intended, each a different shape an author edits. `Crawl` and `PressBoard`: see C5.
  `dispatchInbound` and `dispatchSupport`: two intakes on one relay — intended (chat is moderated and relayed;
  support is neither).
- **C5 — deliberate divergence.** (a) `PressBoard`'s window is a count of the newest releases on game time; the
  crawl's is a wall-clock no-repeat interval over lines from many sources. Nothing is shared. (b) `MediaAsset` is
  not the sounds' record (D12). (c) `resolveSpeaker` keeps its YouTube exclusion: chat-speaker linking for YouTube
  is not in this build's surface. (d) The overlay feed stays its own socket and envelopes, not the subscription
  wire: an overlay is not an Interactive.
- **C6 — fault lines** (add to api-normalization-slate Part 8 in W6): `StreamLogic` holds the relay, programs, the
  overlay's reads and now the show's record and intake, at about 2,000 lines; three `StreamLogic`-only filing
  transports on `DocumentApi`; the hand-mirrored wire types in Rodney.

## Plan-level decisions

- **D1 — the log is a document, one per streamer.** `/platform/broadcast-logs/<playerId>`, replaced when the next
  broadcast opens; `--last` reads the same path once it is closed. *Why not the body:* `holder_snapshots` is wiped
  nightly while the wipe lasts, and `/showpost` runs the next day. *Why one:* the surface needs
  the current log and the last, by exact path, with no list; `tools/clips` keeps each night's copy beside the
  clips. **P6:** `documents`, `keep`. It is keyed on a `playerId` that lives in wiped collections today — the same
  dependency `program` and `stream-token` already carry; while the nightly wipe lasts, a night's reset orphans it
  exactly as it orphans the program's pen. Nothing is empty: the document exists only for a body that has broadcast.
- **D2 — times derive from anchors.** An entry stores `at` (epoch ms) and `rec` (ms into the recording file at that
  instant, or null). Stream time is `at − (streamEpoch ?? startedAt)`: OBS's own stream start when Rodney has
  reported one, else the instant the log opened. Windows derive from the log's stored `window`.
- **D3 — Rodney reports OBS; the server never asks.** OBS is on the streamer's machine. `ObsLink` holds one
  obs-websocket connection, polls `GetRecordStatus` and `GetStreamStatus` every 5 s, and sends
  `obs-status { recording, recordMs, streaming, streamMs }` on the overlay socket at open, on change and every
  10 s. The body turns it into anchors (`receivedAt − recordMs`). A report older than 30 s is no report. The
  browser-source API has no timecode, so without `VITE_OBS_WS_URL` a mark has no recording time. The body keeps
  the two cases apart, because the surface words them apart: a fresh report with `recording: false` (*OBS isn't
  recording*) and no fresh report (*Rodney isn't connected to OBS*).
- **D4 — the overlay socket accepts two messages** (`obs-status`, `crawl-next`), handled in
  `backend/inbound/overlay.ts` keyed on the broadcast principal; anything else is dropped as today. Neither can
  run a command or read another streamer's state.
- **D5 — signals.** `SignalWatch.note(at)` fires when the last window's count is at least `factor ×` the running
  per-window rate since the broadcast opened (the current window excluded) and at least `floor`. Chat reuses the
  `RelayMessage` listener; reactions sum each act's rise in total from `ReactionScopeDeltaEvent` and name the
  emote that rose most. `BroadcastLog` enforces the gap. Settings (Tier B, beside `stream.outroMs`):
  `stream.signalFactor` 3, `stream.signalWindowMs` 60000, `stream.signalGapMs` 120000, `stream.signalFloor` 5,
  `stream.markBackMs` 60000, `stream.markForwardMs` 15000, `stream.tickerWindowMs` 600000,
  `stream.alertBurstMs` 10000.
- **D6 — the server chooses and ages the crawl; Rodney asks for each pass.** `crawl-next` → `nextCrawlPass` →
  `stream-event kind:'crawl' { lines: [{ source, text }] }` to the asking socket. *Why the server:* `rodney ticker`
  must list what the crawl carries; a reload or a second browser source must not forget; and the wire drive can
  hold step 9. `Crawl` keeps `shownAt` by line key; a **standing** line (people, work, court) returns after the
  window while still true; an **event** line (welcome, verdict, follow) shows once and leaves the candidates after
  one window; own and preset lines lead every pass; the door closes every pass; a pass with nothing fresh is own
  lines and the door. State is transient — a server restart forgets what was shown (Risks).
  Sources, in order: own · preset · arrivals · people · follows · work · court · polls · verdict · door. Follows
  waiting at a pass leave as **one** line (`ticker-follow`, or `ticker-follows` with the first name and the count
  of the others); a linked follower is named by character, an unlinked one by platform name. An ordinary open
  poll (`VoteApi.list()`, not a jury) is a standing line (`ticker-poll`). Each line's words
  are a reason row. *People* and *work* read one authored reference, `defaultStartLocation`: the count of online
  bodies in its locality, and the open gigs on the `JobBoard`s standing there. A place not resident is skipped,
  never loaded for the ticker.
- **D7 — a first-ever arrival is a document keyed on the account's provider identity.** `noteArrival` hashes each
  identity the account holds (`google:<googleId>`, `twitch:<id>`, `kick:<id>`); if any hash has a `stream-arrival`
  document it is a re-told arrival and nothing happens; else it writes one per identity and tells the hosts.
  *Why the identity:* the provider's subject id is the only key that survives the nightly wipe and a restore;
  neither `playerId` nor `userId` does. `Avatar.announceFirstArrival` keeps its name and call site and its body
  becomes this one call. **P6:** `documents`,
  `keep`; depends on no wiped row; `door` and `streamAt` are stored only on an arrival that named a door.
- **D8 — the conversion count is a key range, per the show's own month.** `findByKey('stream-arrival', 'streamAt',
  { min, max })` over the calendar month in the zone of the host's program's calendar entry (UTC when it has
  none). Nothing resets and last month's rows remain. `StreamLogic` caches the count per month key and bumps it on
  a new arrival; the feed reads it per streamer beside `court` and `polls`, and sends `metrics:
  { 'stream-arrivals-month': { value, period } }`. A metric not yet read is absent and its panel does not show.
- **D9 — alerts are worded by the server and queued by Rodney.** `raiseAlert` → `AlertQueue.admit`: held while
  `streamAlertsHeld`; a `gift` from one supporter waits `alertBurstMs` from the first and leaves as one alert with
  a `count`. Released alerts emit `Events.StreamAlert`; the feed sends `stream-event kind:'alert' { id, alert,
  brand, animation, linked, words, sound, each?, count?, seconds, rehearsal }`. Rodney plays them in order, one at
  a time, over the rotation. *Why the burst is the server's:* drive step 12 holds it on the wire. The hold ends
  at `goOffline` (the surface: *like a pin*). In-game sources: the arrival (D7); the verdict (`StreamLogic`
  listens to `Events.CourtVerdict`, offers the court's line to each on-air host's crawl and raises `verdict` with
  that line as its words); and the tip — `TipController`, after either route succeeds, calls
  `StreamApi.noteTip` with the recipient (`EmploymentApi.tipRecipientFor`) and the tipper, and the logic raises
  `tip` only when that recipient is a resident host on air.
  **Words** are the presets' (the requirements' table): `linked.words` and `unlinked.words` are Liquid over
  `name`, `platform`, `count`, `months`; the unlinked form names the platform display name and ends with the
  door line, except `raid`, whose two forms are the same words (channel and viewer count, no door); `tip`,
  `arrival` and `verdict` have no unlinked form. A resub is the `sub` preset with `months` set. An unlinked
  display name is outside text on screen: it is asked of the host's relay filter (`ModerationApi.admitExternal`,
  the name as the text) and a refused name drops the alert with a warning (skip, P3).
- **D10 — intake.** Each reader normalizes to `NormalizedSupport { channelKey, kind, supporterId, supporterDisplay,
  count?, months? }` (`count`: gifts given, or a raid's viewers) and calls `dispatchSupport`. The logic finds the resident hosts whose own channel it is, resolves the
  link (`linkedAccountOf` → `User.compactCharacterId()` → `CompactApi.publicFaceOf`), counts the tally and raises
  the alert (a follow: a crawl line and a count). Build 0b adds its call in `dispatchSupport` and widens the type
  with amounts.
  - **Twitch:** a fourth chat subscription, `channel.chat.notification` (the reader account's `user:read:chat`
    reads it — no broadcaster grant): `sub`, `resub` → `sub`; `sub_gift` → `gift`; `community_sub_gift` → `gift`
    with its `total` (its member `sub_gift` notices, which carry `community_gift_id`, are dropped); `raid` → `raid`.
    Bits: `channel.chat.message`'s `cheer` → `bits`. Follows: `GET /helix/channels/followers` with the **streamer's
    own** token inside the existing numbers poll, diffed against the last read; needs `moderator:read:followers`.
    *The streamer's grant, not the reader account as a channel moderator:* the reader route needs every streamer
    to make the reader a moderator by hand on Twitch and the operator to re-consent the reader — an out-of-band
    step per program — while the streamer's token is already held (`TwitchProfile`), the grant is one consent the
    surface already asks for at Link Twitch, and a second streamer needs nobody else. The scope joins the
    allowlist (`AuthRoutes.ts:407`); `/auth/twitch/link` accepts an optional `scope` checked against the same
    allowlist and added to the identity scope, and a link by an already-linked user writes the broadened token
    back (the reauth route's `already-linked` path — confirm in `Backend.handleProviderLink`). Without the
    grant, follows are absent.
    **Verify at build time, and stop if it does not hold:** that `channel.chat.notification` under the reader's
    `user:read:chat` delivers `sub`, `resub`, `sub_gift`, `community_sub_gift` and `raid` for a channel the reader
    neither owns nor moderates. If it does not, report — do not add a second EventSub session or a broadcaster
    scope unasked. Date the comment, as `TwitchRelayReader.ts:36-50` does.
  - **Kick:** the subscription asks for `channel.followed`, `channel.subscription.new`,
    `channel.subscription.renewal`, `channel.subscription.gifts` (→ `gift`; Kick's gifted currency is build 0b's and is not subscribed) beside chat (app token); `KickWebhookRoutes`
    hands every verified type to the reader. Verify the names against Kick's docs at build time.
  - **YouTube:** `normalizeItem` reads `snippet.type`: `newSponsorEvent`, `memberMilestoneChatEvent` → `member`;
    `membershipGiftingEvent` → `gift` with its count; `superChatEvent`, `superStickerEvent` → `superchat`.
    `linkedAccountOf` gains the `GoogleProfile.youtubeChannelId` lookup, which *Link YouTube* for everyone now fills.
- **D11 — `tools/clips` is Python (stdlib + `ffmpeg`), and holds its own Google grant.** It reads
  `~/.config/saxonberg/clips.env` (`SAXONBERG_URL`, `SAXONBERG_CONTROL_TOKEN`, `OBS_RECORDINGS_DIR`,
  `YT_CLIENT_ID`, `YT_CLIENT_SECRET`) and refuses by name when one is missing. The log comes from
  `GET /api/stream/log` (`Authorization: Bearer <control token>`; `StreamApi.resolveToken`, scope `control`).
  *Why its own OAuth:* the server keeps only a read-only YouTube token, and handing an upload token to a control
  socket's bearer would widen that token past *`rodney` and nothing else*. The first `--upload` runs Google's
  loopback consent for `youtube.upload` alone and caches the refresh token at
  `~/.config/saxonberg/youtube-upload.json` (mode 600). Uploads set `privacyStatus: private`. Output goes to
  `<OBS_RECORDINGS_DIR>/<date>-clips/`: `log.json`, one `NN-<label>.mp4` and `NN-<label>.short.mp4` per mark,
  `edit-list.json`, **`vod.mp4` — the recording with every cut removed** — and `chapters.txt` on the cut
  timeline (a chapter inside a cut moves to the cut's start; each later time shifts by what was removed). The
  VOD is cut by stream copy at keyframes, each cut widened outward to the nearest keyframes so nothing inside a
  cut survives. `--upload` sends `vod.mp4` and the clips; **the uncut recording is never uploaded**. A mark's
  clip whose window overlaps a cut is not made (it is listed in `edit-list.json` as skipped); `/showpost` writes `upload.json` (titles, descriptions) there before
  `--upload`. The night's recording is the newest video in the directory whose span covers the log's first and
  last `rec`.
- **D12 — sounds are files beside Rodney with a manifest, named by key.** `packages/rodney/public/media/sound/*.ogg`
  and `SOURCES.yaml` (per file: license, source URL, author, sha256). A preset's `sound` is a media key
  (`sound/gavel.ogg`); Rodney resolves it against `VITE_MEDIA_BASE_URL`, default its own `/media/`. So the shipped
  set needs no bucket and a second streamer's sound is an upload and a preset edit. *Why not `MediaAsset`:* it is
  generation provenance written per database by an offline CLI; a license and a source would be empty on every
  illustration row (P6), and the suite could not see it. A Rodney test holds the manifest to the files. The build
  fetches from Kenney (CC0) and Freesound filtered to CC0, records each, and composes the three-note fanfare (a
  short synthesized phrase, rendered with `ffmpeg`'s `sine` source or equivalent, three variants).
- **D13 — (W0) the two new show fields are optional on the wire.** `StreamShowCore.tally?` (absent on a body that
  keeps no record) and `StreamShow.metrics?` (absent until read), so W0 changed no producer; W1's `show` override
  fills `tally`, W3's feed fills `metrics`.
- **D14 — (W0) an alert is worded when it LEAVES the queue.** A burst's words name its count, so `AlertQueue<T>` is
  generic over an unworded payload and returns `{ payload, count }`; `AlertPreset` holds the Liquid forms and
  `toAlert({ id, linked, words, count?, rehearsal })` takes words the caller rendered (ProseApi is an Api call, so not
  in the value class). The command table's `preset.rehearsal(linked)` is therefore StreamLogic rendering + `toAlert`
  (W4). Brand keys `saxonberg` · `panteras-box` · `bobalu`; animations closed as `STREAM_ALERT_ANIMATIONS` (`seal`,
  `hex`, `seal-coin`, `hex-coin`, `nameplate`). `tip`, `arrival`, `verdict` presets refuse an unlinked form; every
  other kind requires one.
- **D15 — (W0) the value classes take their words from the caller.** `BroadcastLog.open` takes the opening chapter's
  label (*Starting Soon* is W1's to word) and stores chapters with `n` (0 = the opening one); `Crawl.pass` takes a
  `wordFollows(names)` function so the follow lines stay reason rows. `SignalWatch` has *no baseline* until one full
  window of history precedes the current window. A goal row (`when: goal`) must carry `metric` + `target`, and any
  other row carrying either is refused. `stream-arrival` and `broadcast-log` are the first kinds to declare
  `dated: { unit: real-ms }`.

- **D16 — (W1) `BroadcastRecordMixin` composes over `MixinConstructor`, not `NestingConstructor`.** Avatar's base
  chain carries an abstract constructor (`HasLineMixin`), which the nesting constraint refuses, and the union base
  hides `BroadcastMixin`'s members from `this` — so the mixin overrides without `override` and reaches the stream
  through one cast (`stream()`). The narrowed type is `RecordingHost` (`BroadcastHost` with `goLive` and
  `advanceStreamAgenda` widened to answer the chapter); `MixinApi.isBroadcastRecorder` narrows to it.
- **D17 — (W1) the mark's words.** The transcript's lines are reproduced literally: a bare mark names its recording
  time and *the window*; a labelled mark names neither (`Marked 1:31:02 "the kiln cracks" — 1:30:02 to 1:31:17`).
  `, in "…"` names the `rodney segment` topic when one is set (the transcript's *the glass trade* is a segment, not
  a chapter). The no-recording sentence rides marks only; a cut's line never states recording time. A mark is
  legal while the log is open and the phase is not offline (Starting, Live, Away, Ending).
- **D18 — (W1) `rodney log`'s heading and signal labels.** Wall time (`started 19:02`) is told in the program's
  calendar zone, else UTC (`getBroadcastZone()` on the mixin — W3's D8 month zone should read the same). A closed
  log reads `Your last broadcast — <title>, started HH:MM, ran H:MM:SS`. A chat signal against a zero running rate
  reads `(signal: chat — N lines)`; a reaction signal names the top emote plus `s`. On air, `--last` reads tonight's
  (one document per streamer, D1). The log's title falls back to the program's short name, then `Broadcast log`
  (the kind requires a title; unreachable through `rodney`, which needs a program).
- **D19 — (W1) `ObsLink` reports a round, not an answer.** It reports only once both of a poll's answers are in, so a
  report never pairs a fresh recording state with a stale stream time.
- **D20 — (W2) the ticker's own lines steer through ONE method, `steerTicker('put' | 'clear', line?)`, answering
  `{ onAir, cleared }`** — the `steerRotation` shape on the same mixin, not `putTickerLine` + `clearTickerLines`:
  `clear*` is mutator-shaped to `lint:controller-mutations`, and the act (asking the line of the streamer, the
  lifetime) is the body's either way. `BroadcastMixin` gained five members (`steerTicker`, `getTickerLines`,
  `passCrawl`, `offerCrawlLine`, `crawlWaiting` — the last is `rodney ticker`'s unaged read of waiting events and
  follows) and one persisted field, `streamTicker`; W4's three alert members bring it to eight. A pass off air
  carries no own lines (they wait); `goOffline` from any non-offline phase clears them and drops the crawl.
- **D21 — (W2) the arrival place is read, never landed.** `defaultStartLocation` is looked up resident only
  (`StuffApi.findByTemplatePath`); a `Warren` answers its resident members, a room itself (the warren/room fork
  `ContainmentApi.resolveLanding` makes, without its clone). People = online bodies whose covering Locality
  (`AddressApi.resolveLocalityFor`) is the place's — the lounge warren resolves through its zone's `address:
  lounge` to *The Lounge*, so no lounge content is named; the name's leading *The* is lowered mid-sentence. No
  Locality → bodies in its rooms and the row's own presentation. Work = open gigs on the `JobBoard`s in those
  rooms. ⚠ The lounge has no job board today, so the work line is absent there (real or absent); the drive points
  `defaultStartLocation` at the testbed plaza by `config`.
- **D22 — (W2) a ticker preset carries an optional `order`** (the list `no-ticker-preset` names: *brb, soon,
  lounge, ending*), then its name — rather than the kernel naming the four shipped presets.
- **D23 — (W2) every first-ever arrival counts on each on-air host's tally (`countForBroadcast('players', 1)`), the
  door or not;** the welcome is offered to hosts whose phase is not offline. The goal (W3) counts only arrivals
  that named a door (`streamAt`).
- **D24 — (W3) only the FIRST identity's `stream-arrival` carries `streamAt`.** D7 files one document per provider
  identity, so an account holding Google and Twitch would have counted twice in the key range; every identity
  still finds the arrival by exact path, but the month sees it once (the count is characters, not identities).
- **D25 — (W3) the goal's push rides `republishShow`.** A door arrival bumps `StreamLogic`'s per-`<zone>|<YYYY-MM>`
  cache (a month still being read is dropped and recounted, so nothing counts twice) and calls `republishShow` on
  every resident host **running a program** (an overlay may be open before the broadcast is); the feed's
  `factsMoved` re-read now includes `goalMetrics`, and so does `PlayerLoggedIn` (the goal is read only while the
  host is resident — `goalMetrics` answers `{}` otherwise). `FromOverlayFacts` admits `StreamLogic`. The tally
  push is `countForBroadcast` emitting `StreamShowChanged` itself (W2's gap). The month arithmetic is
  `WallTime#monthAt` (an instance method like `dateAt`, not a static — `lint:lib-statics`).
- **D26 — (W3) the community panel sits out while its tally counts nobody** (the row's own *"hidden until there is
  someone"*), and its line names subs beside players and followers (the surface: *new players, follows and subs*).
  `test-force-document` now writes a declared kind's catalogue card, so a forced `stream-arrival` is found by the
  key range (the seam step 15's month twin needed; it still skips validation).
- **D27 — (W4) the release path: the body's queue, `StreamApi.playAlert`, the logic's event.** `raiseAlert(draft,
  burstKey?)` admits an unworded `AlertDraft` (`kind`, `linked`, `rehearsal`, `vars { name, platform?, months?, line? }`,
  `count?`) to the transient `AlertQueue`; what leaves is chained in order through `StreamApi.playAlert(playerId, draft,
  count)` — gated `FromMixin(Broadcast)` to the body's own player — where `StreamLogic` reads the preset by path,
  renders the form's Liquid to plain text and emits `Events.StreamAlert`, whose emitter is `StreamLogic` alone (an alert
  is never forged onto an overlay). A burst's close is booked with `ScheduleApi` at `nextDueAt()`. The plan's
  `preset.rehearsal(linked)` is `AlertPreset.rehearsal(unlinked)` answering a draft (*Rehearsal* as `name` and `line`;
  an unlinked rehearsal names YouTube for `member`/`superchat`, else Twitch). Words gain one variable, `line` (the
  verdict's). `holdAlerts(on)` answers the count waiting (hold) or released (resume); `goOffline` from ANY phase ends the
  hold and drops what waited.
- **D28 — (W4) `noteTip` is gated to the tip verb** (`FromModule(TipController)`), and fires on a host whose phase is
  not offline (the arrival's and verdict's notion of on air). The cash route tells the stream the on-shift recipient
  (`tipRecipientFor`), the EFT route the one it paid; a tipper with no Compact character raises nothing (warned).
- **D29 — (W4) the unlinked-name filter is `offerAlert(host, draft, burstKey, external)` in `StreamLogic`** — every
  alert raised by the logic goes through it; with an `ExternalAsk` (W5's intake) an unlinked draft's name is asked of
  `ModerationApi.admitExternal` first and a refused one is dropped with a warning.
- **D30 — (W4) the shipped sounds are all synthesized in-repo** (kenney.nl answered HTTP 403 to an automated fetch;
  Freesound needs a login): ten Ogg files, each `CC0-1.0 (original, this repo)` with its exact ffmpeg commands in
  `SOURCES.yaml`. Keys: `verdict` (gavel + bell), `arrival` (TPA chime + bell), `enrolled` (stamp + flourish), `stamp`,
  `flourish`, `strongbox` (coins + till bell), `coin`, `fanfare-seal|hex|nameplate`. The unlinked form plays the
  motif's first note: `stamp` (community), `coin` (money); a raid plays the full fanfare in both forms.
- **D31 — (W5) support reaches the hosts ON AIR whose own channel it came in on.** `dispatchSupport` finds the relay
  channel by key (only an overlay read tunes it) and the resident hosts whose phase is not offline and whose program
  feed names that handle — the arrival's and the tip's notion of on air. Off air, support is nobody's news (no alert,
  no count). A support event with no supporter id or name (Twitch's anonymous gifter, Kick's anonymous gifts or
  follows) is dropped with a warning — no words exist for it (product gap, W5 report).
- **D32 — (W5) every unlinked name that goes on screen asks the filter, follows included.** A follow's platform name is
  asked of `admitExternal` as an alert's is; a refused one drops the crawl line but still counts on the tally. A raid
  always names its channel (never resolved to a character) and so is filtered as an unlinked name. A resub's months
  show only past month 1. The tally counts subs, memberships and each gift (`count`), and follows.
- **D33 — (W5) the Twitch follower diff.** Read inside the numbers poll with the streamer's own token, only while
  their profile holds `moderator:read:followers`; the FIRST read with the grant is the baseline (existing followers
  are nobody's news), later reads tell ids not yet seen, oldest first; the seen set is the broadcast's (cleared when
  the poll stops); one page of 100. `/auth/twitch/link?scope=` is additive over the scopes the profile already holds
  (Twitch grants exactly the set asked), shares the reauth allowlist (`AuthRoutes.TWITCH_EXTRA_SCOPES`), and an
  off-list scope redirects `?link=failure`. `Application.linkProvider` → `findOrCreateProfile` writes the broadened
  token back on `already-linked` (confirmed).
- **D34 — (W5) Kick and YouTube staging is `backend/PlatformStaging.ts`** (B1: test scaffolding beside
  `TwitchStaging`, not substrate), installed through new `KickClient`/`YoutubeClient.setTransportForTest` seams
  (test worlds only; they also give the singleton staged credentials). A staged Kick event enters as a VERIFIED
  delivery (`KickRelayReader.handleWebhook`; the signature is the route's and is not staged); YouTube has ONE staged
  live broadcast, since every test-linked YouTube account shares a refresh token. Kick's subscription create now
  asks for all five events in one call and keeps every id (`createChatSubscription` → `createSubscriptions`).
- **D35 — (W5) `BroadcastMixin` gains `offerCrawlFollow`** (nine members). YouTube support items still relay their
  `displayMessage` as chat, as they did before (a cheer's line relays too); Twitch notices do not.
- **D36 — (W6) `tools/clips` is tested by the wire drive, which shells out to it.** No Python test runner exists in
  the repo or CI, and the wire job is what runs a drive on every MR — so steps 17–18 run `tools/clips` against the
  running world's log (a stand-in YouTube on a local port for 18), the CI `wire` job installs `ffmpeg` (node:22 carries
  `python3`), and the steps throw naming a missing tool rather than skip. The recording is **sized to the log**, not
  three minutes (the drive's recording times reach about five): `testsrc` (its running timestamp the burned-in
  timecode) with a hue that turns 36° a second, so a clip's first frame is checked against the recording's at its
  window start and one second off is a different picture. A mark *the clean take* is pressed after step 6 clear of the
  cut — step 3's marks sit inside the cut's window, so otherwise the night owes no clip. Tool rules the plan did not
  state: the `YT_` keys are required only by `--upload`; a cut or chapter with no `rec` is placed by the clock (its
  instant less the recording's start, read off the entries that have one — a removal not applied is not one), while a
  mark with none is skipped (the surface's words); the first chapter moves to 0:00 before chapters a cut puts at one
  time collapse to the later; `--upload` sends every clip AND its Short; marks are numbered human marks first, then
  signals, which is the ranking `/showpost` keeps.
- **D37 — (W6) the arrival alert fires only for an arrival by the stream's door.** Its words say *arrived from the
  stream*; W4 raised it for every first-ever arrival. The welcome line and the tally still take every first-ever
  arrival (D23). Found while documenting.
- **D38 — (review) the goal re-reads on every crawl pass.** The month turns with the wall clock and nothing else
  moves then, so an overlay left open across the turn kept last month's count (found writing the soak drive). Each
  `crawl-next` answer re-reads `goalMetrics` (cached per zone and month, so cheap) and re-pushes the show only when
  its period or value moved: the new month shows within one pass.

- **D39 — (drive 1) a chapter takes its recording time from the first report that names the recording.** The opening
  chapter is recorded at `rodney start`, before Rodney's first `obs-status` has named a recording, so it logged with
  stream time only (the first drive's `0:04:29  chapter Starting Soon` against the transcript's two columns). As the
  stream epoch is adopted from the first report (D2), `noteObs` now gives every chapter with no `rec` whose instant is
  at or after the reported recording start (`receivedAt − recordMs`) its recording time (`BroadcastLog.anchorChapters`).
  Marks and cuts are never back-filled: a mark's reply already said it had no recording time.
- **D40 — (drive 1) a ticker preset is not asked of the expression filter.** Its words are a pack-authored row; the
  `brb` preset's door URL tripped `automod-new-account-link` for a streamer with a young account. Only a typed line is
  the streamer's expression (`steerTicker` asks the filter only without `preset`).
- **D41 — (drive 1) the alert release path, and the name asked once.** Every alert of the first drive died in
  `StreamLogic.playAlert` calling `this.alertPreset` — a member gated to `StreamApi`, so the logic calling its own
  gated sibling was refused (the unit tests mocked `playAlert`; a whole-path test now runs body → `StreamApi.playAlert`
  → `Events.StreamAlert` with nothing mocked between). The read is module-private (`readAlertPreset`); a census found
  no other self-call to a gated member in `StreamLogic`. And `deliverSupport` asks an unlinked name ONCE per event (not
  per host) through `nameAdmitted`, whose answer serves the burst window: the filter counts each ask against the
  supporter's chat allowance, so eight gifts asking the same name tripped its repeat rule and dropped five (and spent
  the gifter's own chat allowance). `offerAlert` (D29) folded away — the in-game sources raise directly.

- **D42 — (drive 2) the Twitch follows enter through `StreamApi.dispatchSupport`, the readers' own intake.** The
  follower diff runs inside the numbers poll, under a `ScheduleApi` root where the logic's frame is absent, and it
  called `deliverSupport` directly: the first follow's name asked of `ModerationApi.admitExternal` was refused by the
  filter's gate, the rejection floated out of `void pushNumbers(…)`, and the world died of an unhandled rejection mid-
  drive (step 11 onward). The poll now hands each follow to `StreamApi.dispatchSupport` (as the block's own comment
  always said), and both `pushNumbers` calls catch and name a failure.
- **D43 — (drive 2) a wire world flushes reactions.** `ReactionRegistry` skipped arming its flush when
  `NODE_ENV === 'test'`, and a wire world inherits that from the vitest that boots it — so no reaction delta ever left
  a wire world, and the reaction signal (step 6) could not fire. The guard is now `SecurityApi.isTestRunner()` (the
  documented "a runner is here" check); unit tests are unchanged.

- **D44 — (drive 3) the name's ask is kept IN FLIGHT.** D41 kept the settled answer, but a gift burst's notices land
  concurrently, so each asked before the first answer came back and the repeat rule still dropped five of eight
  (count 3 on the wire). `nameAdmitted` keeps the promise; a failed ask is forgotten so the next event asks again.

## Host placement

| item | host | what it claims of the other hosts | yes-share |
|---|---|---|---|
| `BroadcastRecordMixin` | every Avatar (it overrides `BroadcastMixin`'s transitions, so it composes where that does) | every body *can* keep a broadcast's record; all but a broadcaster's hold nothing — no field, no document | the same quiet "no" `BroadcastMixin` already answers (*"most bodies run none"*, its header). Not narrowed by a guard. **For the owner's eye (P2), not accepted here.** |
| `streamTicker`, `streamAlertsHeld` | `BroadcastMixin` | 〃 — defaults `[]` and `false` on every non-broadcaster | 〃 |
| the log, the arrival | documents, not hosts | exist only where the fact does | all |
| `metric`, `target` | goal panel rows | optional on the kind; absent elsewhere | goal rows only |
| the hold and burst, the crawl's aging | value objects on the broadcaster's body, built on first use | nothing on a body that never broadcasts | — |
| goal metrics | read per streamer in `StreamLogic`, added by the feed | not a field on any host (the count is the realm's; the month is the program's) | — |

No guard re-narrows a host set. The alternative host for the mixin — a class only broadcasters are — does not
exist: nobody is *the* streamer (stream arrival).

## Convention conformance

- **Module categories:** mixin and value classes in `lib/livestream/`; controllers in
  `platform/idea/cmd/stream/`; no new Api, no logic singleton, no hook, no free helper. `backend/` files are
  outside the table. Module scope declares only (`StreamLogic`'s per-streamer maps are declarations).
- **Persistence per content (P6):** stated under D1, D7; the two body fields ride `holder_snapshots` with the rest
  of the stream's state and die with the broadcast.
- **P3:** every refusal is a reason row; a missing preset, an unreadable start place, a malformed row and an
  unlinked supporter are skips with a warning where a row is malformed; a document write that fails throws.
- **P4:** `MixinApi.isBroadcastHost` / `isBroadcastRecorder`; `instanceof JobBoard` on a kernel class.
- **P5:** the mixins and value classes decide; controllers parse, call one method, render.
- **P7:** the log, a preset and an arrival are read by exact path; presets list by prefix when a command asks;
  nothing joins boot.
- **P17:** one new event, per streamer; `PlayerFirstArrival` (every listener) retires.
- **P18–P20:** no value moves off a row or onto a class default.
- **P19:** `saveStreamRecord` copies `saveProgram`'s shape for its reason (the writer is not the titleholder);
  `AlertPreset` copies `StandbyReason` for its reason (a validated row resolved once and sent whole).
- **American English.** `props:`/`cast:`, Locations, the namespace axes: no content rows of those kinds.
- **Gates:** `lint:family` — in particular `view-keys`, `command-views`, `one-word`, `document-kinds`,
  `object-verbs`, `mixin-names`, `mixin-clusters`, `module-scope`, `imports`, `data-ideas`, `schema`,
  `wire-content`, `test-bootstrap`, `row-repeats`. No ceiling rises.

## Waves

Each ends at a commit, green on `test:near`, the touched packages' own vitest (`packages/rodney`, `packages/client`)
and the gates the wave touches, **each by name** (the hook refuses `lint:family` in the build phase; it runs once at
code-complete with the phase set to `suite`). The wire drive file grows with each wave.

**W0 — shapes. ✅ done** — wire types + Rodney mirror, the four kinds (`stream-record` filed), `saveStreamRecord`,
the eight settings, the five value classes with unit tests, `LowerThirdPanel` validating goals (D13–D15). Rodney's
`WHEN.goal` is `() => false` until W3 renders it. The transport's admitted half is untested until W1 gives it a caller.

*(D1, D2, D5, D6, D9)* Wire types and the Rodney mirror (new kinds added; the old two stay until
W2); the four kinds; `stream-record` + `saveStreamRecord`; the eight settings; `BroadcastLog`, `SignalWatch`,
`Crawl`, `AlertQueue`, `AlertPreset` with unit tests (time passed in). Nothing reachable. *Files:*
`packages/types/src/index.ts`, `packages/rodney/src/show/wire.ts`, `content/platform/content/kinds/`,
`lib/document/DocumentKind.ts`, `api/document.ts`, `platform/idea/api/DocumentLogic.ts`,
`lib/config/AppSettings.ts` + its seed, `lib/livestream/*`. *Commit:* `feat(broadcast): W0 — the log, crawl and
alert shapes`.

**W1 — the broadcast log. ✅ done** — `BroadcastRecordMixin` on Avatar (D16), `rodney mark|cut|log`, `next` and
`live` naming chapters, the `obs-status` overlay inbound + Rodney's `ObsLink`, the chat and reaction signal watches in
`StreamLogic`, `GET /api/stream/log`; the wire drive started (1–6, 15's log half, 16 — written, not run). Decided:
D16–D19. Surprise: the stream-record kind's `titled` trait refuses an empty title — the data-fits-fields test found
it. ⚠ Two ratchets rise by 2 and are LEFT RED for the owner: `controller-mutations` (`markMoment` matches the
`mark*` mutator shape though it is the outcome-returning act the gate asks for) and `subcommand-words` (`rodney
mark`/`rodney cut` beside flat `mark` (farming) and `cut` (crafting) — the requirements' words).

*(D1–D5)* `BroadcastRecordMixin` on Avatar; `mark`, `cut`, `log`, `next`
widened, the first chapter at `live`; `obs-status` inbound and `ObsLink`; the two signal watches in `StreamLogic`; `GET /api/stream/log`;
reason rows. *Acceptance:* drive 1–6, 16, and 15's log half. *Commit:* `feat(broadcast): W1 — marks, cuts,
chapters and signals`.

**W2 — the ticker and the first-ever arrival. ✅ done** — `noteArrival` (one `stream-arrival` per provider
identity; re-told and guest do nothing), the crawl on the body (`steerTicker`, `passCrawl`, D20), the gather in
`StreamLogic` (D21) worded by eight `ticker-*` rows, the verdict on each on-air crawl, `crawl-next`, `rodney ticker`,
four preset rows (D22), Rodney playing one pass at a time; the two envelopes and `PlayerFirstArrival` retired. Wire
steps 7, 8 (welcome), 9, 10, 15 (arrival) written, not run; the court wire file and walk now start the host on air.
⚠ Product gaps: the `soon`/`lounge`/`ending` preset words and the off-air preset reply were unworded (build's words).

*(D6, D7)* `noteArrival` and
`announceFirstArrival`; the crawl on the body, the sources, `crawl-next`; `rodney ticker`; the four preset rows
(`brb`, `soon`, `lounge`, `ending`) and the source reason rows; Rodney's crawl from passes. **Retires** the two
envelope kinds, the two feed listeners and `Events.PlayerFirstArrival`; updates the court wire file and walk.
*Acceptance:* drive 7, 9, 10, the welcome half of 8, and 15's arrival half. *Commit:* `feat(broadcast): W2 — the
crawl chosen and aged by the server`.

**W3 — goals and the community tally. ✅ done** — the `conversion` row, `StreamApi.goalMetrics` (key range over
`streamAt` in the host's program zone, cached per zone+month, bumped by a door arrival), metrics on the show at
connect / re-publish / login, the tally re-emitted on every count, Rodney's `GoalPanel` paired by `when`, the goal
bar and `Community.goal` deleted. Wire 8 (count) and 15 (count + month twin) written, not run. Decided D24–D26.
Surprise: D7's one-document-per-identity would have double-counted a two-identity account (D24).

*(D8)* `when: goal`, `metric`, `target`; the `conversion` panel row
(target 25); `goalMetrics`; `tally` on the show; Rodney's `GoalPanel` (bespoke by `when`, not by key) and the
community panel on the tally; the goal bar deleted. *Acceptance:* drive 8, 15's count half; a unit test for the
month boundary in a zone. *Commit:* `feat(broadcast): W3 — goal panels and this broadcast's tally`.

**W4 — alerts. ✅ done** — nine `alert-preset` rows (words verbatim, held by a rows test), `raiseAlert`/`holdAlerts`/
`areAlertsHeld` + persisted `streamAlertsHeld` on `BroadcastMixin` (eight members now), `StreamApi.playAlert` /
`alertPreset(s)` / `noteTip`, `Events.StreamAlert` routed to one streamer's overlays, `rodney alert`, the arrival,
verdict and tip alerts; Rodney's `useAlerts` + `AlertStage` + audio; ten synthesized sounds + `SOURCES.yaml` + manifest
test; wire step 13 written, not run. Decided D27–D30. Surprise: no CC0 source was reachable without a browser.

*(D9, D12)* The nine preset rows with the requirements' words; `raiseAlert`, the hold, the burst;
`rodney alert`; the arrival, verdict and tip alerts (`noteTip` from `TipController`); `Events.StreamAlert` and its feed route; Rodney's queue, the three
brand animations and audio; the sounds and `SOURCES.yaml`. *Acceptance:* drive 13; a unit test that a tip to an on-air host raises `tip` and a tip to anyone else raises nothing; Rodney unit tests (order, no
overlap, the rotation resumes); the manifest test. *Commit:* `feat(broadcast): W4 — alerts in three brands`.

**W5 — intake and linking. ✅ done** — the three readers normalize to `NormalizedSupport` (Twitch's fourth
subscription `channel.chat.notification` + cheers; Kick's four support events through `handleWebhook`; YouTube's
`snippet.type`), `StreamApi.dispatchSupport` → `deliverSupport` (linked → Compact character, unlinked → filtered
platform name + door, gift burst key, follows to the crawl), the follower poll, YouTube in `linkedAccountOf`, the link
route's `scope`, the three Settings links, `TwitchStaging` `support`/`followers`, `PlatformStaging` +
`/auth/test-platform`; wire 11, 12, 14 written, not run. Decided D31–D35. Surprise: Kick/YouTube had no way to tune a
channel in a test world, so staging needed transport seams on both clients. ⚠ Not tested against live Twitch/Kick/YouTube.

*(D10)* The three readers; `dispatchSupport`; the follower
read and the follow lines; `linkedAccountOf` for YouTube; the allowlist entry and the link route's `scope`; `TwitchStaging` ops (`support`, `followers`) and a
`TestHooks.stageSupport` for Kick and YouTube behind `POST /auth/test-platform`; the three Settings links.
*Acceptance:* drive 11, 12, 14; the `moderation-go-live` wire file re-run. *Commit:* `feat(broadcast): W5 —
platform support events and the three links`.

**W6 — clips, the drive, the walk, the docs. ✅ done** — `tools/clips` (clips + Shorts, the cut VOD by stream copy with
cuts widened to keyframes, chapters on the cut timeline, `--upload` private with its own loopback grant), wire steps
17's footage + 17 + 18, the walk, `/showpost` + `docs/shows/README.md`, the three subsystem docs, Part 8 § 8.11, the
owner's runbook (OBS websocket, recording, follower grant, `clips.env`, the Google desktop client, the AWS topology —
no security-group change; Kick needs `KICK_WEBHOOK_URL`), a player wiki page `guide/linking-your-accounts`. Decided
D36–D37. Surprise: every mark the drive pressed sat inside the cut's window, so the night owed no clip until one was
pressed clear of it.

*(D11)* `tools/clips` (clips, the cut VOD, chapters on the cut timeline); `/showpost` and
`docs/shows/README.md` read the log; drive 17–18; the full blocking drive; `e2e/tests/broadcast-walk.spec.ts`;
`livestream.md`, `streaming.md`, `document-store.md` (the new transport and kinds); the C6 lines; the owner's
runbook lines (the OBS websocket URL, the Twitch follower grant URL, `clips.env`, the Google desktop client) in
`packages/rodney/docs/obs-setup.md`. ⭐ **The owner drives the demo instance on AWS** (the owner, 2026-12-05): write the
runbook for that topology and check it in the rehearsal — Rodney's pages run on the owner's machine as OBS browser
sources and dial **out** to the AWS server (`VITE_SAXONBERG_WS` = the demo's `wss://` URL, the overlay token); `ObsLink`
talks to OBS on the same machine (`ws://localhost:4455`); `tools/clips` reads the local recording and calls **out** to
the demo (`GET /api/stream/log`, HTTPS) and to YouTube. No inbound port on the owner's machine. Server side, confirm
the demo's public HTTPS already admits Kick's webhooks and the Twitch EventSub socket is outbound; name any security-group
change in the runbook rather than assuming none. *Commit:* `feat(broadcast): W6 — clips from the recording, the drive and the
walk`.

## W7 — Rodney is an app (re-plan in review, 2026-12-06)

The owner's ruling (review of !791; requirements § *How a person gets the verb*): the Broadcast app is renamed
**Rodney**, and everything a broadcast keeps is the app's — `BroadcastMixin` and `BroadcastRecordMixin` leave Avatar.
A pure move of host: the five phases, the log, crawl, alerts and hold behave as they do, every transcript line
unchanged. This section supersedes the Host placement rows for the two mixins and D16's "on Avatar".

### Product gaps — for the owner, not decided here

- **G1 — the desk with no app.** Today a person with no app can run a whole stream from a broadcast desk; its
  state sat on their body. With the state the app's, they have nowhere to keep one, and the requirements say both
  *"or a broadcast desk, gives you `rodney` and `program`"* and *"someone without the app has no `rodney`"*. Does
  the desk only **reach** an installed Rodney (the dead-phone case), or can a desk-only person still broadcast (and
  then where does their stream live)? Until ruled, W7c leaves the desk lending both views; a desk-only person meets
  the refusals a body with no stream already gets (*Your stream runs no program…*, *you have no stream to run*),
  and `program run <mine>` there has **no words**.
- **G2 — `apps uninstall rodney` while on air.** Refused (a new line), or it takes you off air (something that
  happens on its own, and what the overlay then shows)? Until ruled, uninstall destroys the app and W7c only
  cancels its timers.
- **G3 — what uninstall forgets (confirm).** *"Only while it is installed"* is read as: uninstall discards the
  state — including the program you run and both tokens (the OBS URL and the Stream Deck die until `rodney token`
  is run and re-pasted). Meant?
- Not a gap, to eyeball: `which --verb rodney` reads *rodney — Rodney, on your line, through your Hollis Pal*.

### Grounding (opened 2026-12-06 at `f68b840503`)

- **An installed app is already a per-person object.** `AetherHostMixin.installApp` (`lib/augmentation/AetherHost.ts`)
  clones the app row into its host; the host owns it (`_hostedApps`, `lifetime: owned`), `unhostApp` destructs it,
  and `setInstalledApps` re-clones the set from the persisted `installedApps` after a restart. `App`
  (`platform/idea/App.ts`) says *"carries no persistent state"* — that sentence is the whole gap. Since the Exchange
  build the only host is the person (`HasLineMixin` on Avatar); the fork slice `Line` carries the installed list and
  the credentials (`HasLine.ts:330-346`).
- **A host already nests its owned children's fields in its own slice:** `AdornableMixin.captureSlice` /
  `hydrateSlice` (`lib/boundary/Adornable.ts:164-230`, `FixturesSlice.fixtures`, `ctx.applyFields`).
- **The body feeds the mixin at three sites:** `CommandGiver.ts:1182` (`noteVerb`), the mixin's own
  `setClientState` override (`Broadcast.ts:640`), and `rearmBroadcast()` after a materialize (`Avatar.ts:1035`,
  `PrimaryAvatar.ts:170`). The mixin reads its body for the player id, the identity path (capture), the citizen's
  expression filter, the cockpit mode and the `stream.state` push.
- **Readers** (`git grep` of the seven names): `StreamLogic.ts` 24 (the helpers `residentHost` `:2149`,
  `programHosts` `:2158`, `onAirHosts` `:2203`, and nine direct), `api/stream.ts` (two `FromMixin` gates on the
  caller's `getPlayerId()`; `issueToken`), `api/mixin.ts`, `RodneyControllerBase.ts`, `RodneyController.ts`,
  `ProgramController.ts`, `requiresProgram.ts` (through `programGate`), `BroadcastFeed.ts:418`,
  `inbound/overlay.ts:62`, `CourtLogic.ts:456`, `VoteLogic.ts:273`, `Stuff.ts:340`, `LookController.ts:935, 972`,
  `OnAirSign.ts:34`; comments in seven more files. `lib/display/` reads none of it.
- **The app's name**: the row, the listing, `lib/paths.ts:115`, `TestHooks.ts:370`, two unit tests, help in
  `apps.yaml` / `rodney.yaml` / `program.yaml`, seven wire files, three walks, four docs — and the fixture
  `test-fixtures/…/idea/app/plus.yaml`, whose `class:` is `BroadcastApp` only to borrow a verb.

### New substrate

| # | item | ledger / genuinely new | P10 · P11 · P12 · P13 (· P17) |
|---|---|---|---|
| 17 | **an app's state on the line**: `AetherHostMixin.captureSlice` / `hydrateSlice` nest each hosted app's persistent fields under `apps: { <app row path>: fields }`, beside `installedApps` | generalizes `FixturesSlice.fixtures`. Searched exchange.md, aether-devices.md, `AetherHost*.ts`, `HasLine.ts`, the seven App classes: nothing keeps per-person app state — `CalendarMixin` on the body is the same mistake (deferred seam) | P10 n/a (state, not metadata). P11 the host never asks which app. P12 the spine's own capture, no second path. P13 *"the apps it runs, and what is installed"* — what they keep is that sentence |
| 18 | **built generic by D60** (was not built, D53) — `AetherHosted.witnessHost(notice)` (`@hook`, no-op terminal) and `AetherHost.noticeApps(notice)`; `HostNotice` = `restored` · `verb` · `client-state` | genuinely new. Searched `AetherHosted.ts`, `CommandLogic.lendHostedApps`, behavior.md § witness: a host tells its apps nothing today. One implementer now (Rodney); the calendar's re-booked ping is the second | P11 the body never names an app. P12 no call tells an app. P13 *"hosts software"*. **P17:** a direct call to the host's own apps — no event |
| 19 | `RodneyApp` (`platform/idea/RodneyApp.ts`) = `BroadcastRecordMixin(BroadcastMixin(App))`, row `/platform/idea/app/rodney`, listing `content/apps/rodney.yaml` | the rename of `BroadcastApp`; no new class | P13 the app is the stream's one host |

No new mixin, Api, logic singleton, kind, event or free helper. `MixinApi.isBroadcastHost` / `isBroadcastRecorder`
and `Mixins.Broadcast*` keep their names and now narrow an **app**. No finder is added (P12: it would be
`getHostedApps().find`): callers write `MixinApi.isAetherHost(body)` then `body.getHostedApps().find(…)`, folded once
in `StreamLogic` (module-private, beside `residentHost`) and once in `RodneyControllerBase.host()`.

### Host placement

| item | host | what it claims of the others | yes-share |
|---|---|---|---|
| `BroadcastMixin`, `BroadcastRecordMixin`, all twelve persisted fields | `RodneyApp` instances only | nothing — a body that never installed Rodney composes neither, answers no predicate, stores no field | all |
| the `apps` state map | the `AetherHostMixin` slice of a person | absent unless a hosted app declares a persistent field | Rodney's installers |
| `witnessHost` | every `App` | every app is told; one of seven classes listens | **1 of 7 — for the owner's eye (P2), not accepted here.** The alternative (apps subscribing by kind) is more machinery for the same call |

This closes the open P2 row of the Host placement table above. No guard re-narrows a host.

### Convergence

- **C1** — per-person state rides the body's mixins (`CalendarMixin`, the two broadcast ones); owned children's
  state rides `FixturesSlice`; apps hold none. **C2** — unifying: the body's stream state is deleted, not doubled;
  `BroadcastApp` is gone, no alias. **C3** — `witnessHost` / `HostNotice` are named for the host, not for Rodney.
  **C4** — `CalendarApp` is half-moved (verbs on the app, entries on the body): the look-alike this leaves.
  **C5** — the fork slice `Line` still carries the installed list only: a shade's Rodney is a fresh, offline one,
  as a shade's body mixin was (nothing forked stream state before). **C6** — the calendar's entries on the body;
  `Stuff.ts:340` naming a livestream predicate in the base class (both to Part 8 § 8.11).

### Decisions

- **D45 — the slot is the app instance.** An app that keeps something declares persistent `runtimeState` fields,
  as any Stuff does; no state record, no value class per app, no key the app must manage. The methods stay where
  they are (the mixins), now running on the per-person app the host already owns — neither a shared singleton
  acting on a slot nor a runtime object built on first use is needed.
- **D46 — persistence.** `AetherHostMixin.captureSlice` answers `{ fields: { installedApps }, apps }`, omitting an
  app with no persistent field; `hydrateSlice` applies each entry to the re-cloned app by row path
  (`ctx.applyFields`), skips with a warning an entry whose app is no longer installed (P3), then
  `noticeApps({ kind: 'restored' })`. **P6:** `holder_snapshots`, `reset: wipe`; it cites `documents` (`keep`: the
  program, the tokens, the log) exactly as the body's fields did (D1); empty on every body with no stateful app.
  The app persists by capturing its **host** (`PersistableApi.capture(host, host.getIdentityPath())`).
- **D47 — uninstall discards** (the requirements' *"only while it is installed"*): `unhostApp` already destructs
  the app; nothing is kept beside the list. `RodneyApp.onDestruct` cancels its outro and alert timers. G2/G3 are
  the owner's.
- **D48 — the mixins re-base onto `MixinConstructor<Stuff & AetherHosted>`.** Every `this as unknown as Stuff`
  that meant *the body* becomes `this.getHost()` (typed, null-checked: a hosted app always has one; an unhosted one
  is mid-destruct and does nothing). D16's cast (`stream()`) goes — `RodneyApp`'s chain has no abstract constructor.
- **D49 — the body tells its apps; it never names one.** `CommandGiver.ts:1182` → `noticeApps({ kind: 'verb' })`
  for an aether host; Avatar overrides `setClientState` (calls `super`, then notices — the override the mixin had);
  the two `rearmBroadcast()` calls go (D46 notices `restored`). The mixin's `witnessHost` is `noteVerb` /
  the SHOW_KEYS re-emit / `rearmBroadcast`, unchanged inside.
- **D50 — the gates re-key.** `FromTheRecorderItself` / `FromTheBroadcasterItself` (`api/stream.ts:55-62`) compare
  the calling app's **host's** player id; `StreamShowChanged`'s open emit (`api/event.ts:398`) and
  `Events.StreamAlert` are untouched. `issueToken` and `programGate` take the body as today and find its app.
- **D51 — the fixture app `plus` becomes a `PowerApp`** (a stateless class with a verb); the Exchange wire file's
  lapse step types `power`. Otherwise a subscriber to Plus would carry a second stream.
- **D52 — no migration, no alias (P22).** `holder_snapshots` wipes; a snapshot's stale `BroadcastMixin` slice is
  never read (hydrate walks the class's own contributors). The two retired paths (`/platform/idea/app/broadcast`,
  `/platform/apps/broadcast`) live in kept collections: confirm the pack reconcile retires rows that left the pack
  (content-packs.md); if it does not, a **content reset at deploy**, noted on the MR with the `holder_snapshots`
  wipe the demo needs (a body's `installedApps` naming the old row).
- ~~**D53 — row 18 is NOT built: the body calls its Rodney directly (W7b, 2026-12-06).**~~ **Overruled by D60.** The three feeding sites
  already name the livestream predicate on the body today (`CommandGiver.ts` narrows `MixinApi.isBroadcastHost`);
  after W7c that predicate narrows an app, so each site finds its app with a compiler-checked guard —
  `MixinApi.isAetherHost(body) && body.getHostedApps().find((a): a is … => MixinApi.isBroadcastHost(a))` — and calls
  `noteVerb` / the client-fact re-emit / `rearmBroadcast` on it. No duck typing, no kernel→app class import (the
  predicate is kernel `MixinApi`), no new kernel edge (the body names the same predicate it names now). A hook told
  to seven app classes with one listener is P1 (a method in the wrong place); `witnessHost`/`noticeApps`/`HostNotice`
  are therefore dropped from the New substrate table, and the calendar's move (deferred seam) is where a second
  listener would earn the hook. W7c owns the three re-pointed call sites: `CommandGiver` (verb), Avatar's
  `setClientState` override (calls `super`, then the app's re-emit), and the two restore sites
  (`Avatar.ts` / `PrimaryAvatar.ts`, after materialize — the app's fields are already applied by then, D46).
- **D54 — the runtime-fields read is the capture seam's (W7b).** `CaptureContext.runtimeFields(item)` (implemented in
  `PersistableLogic`, moved out of `Adornable`'s module-private helper) is what both the fixtures slice and the
  apps slice nest; `AppsSlice` (beside `FixturesSlice` in `PersistenceSlice.ts`) is the slice type. Owning a
  `captureSlice` means owning the layer's own `fields`, so `AetherHostMixin` writes `installedApps` itself; the
  field pass applies it (re-cloning the apps through the awaited `setInstalledApps`) BEFORE step 4 runs
  `hydrateSlice` — the hydrate-order risk holds by the spine's own order, and the round-trip test proves it.
- **D55 — G1 is a validator, worded by the line (W7c).** `requiresRodney` (a new file in the existing
  `lib/command/validators/` category) sits first on `rodney.yaml` and on `program.yaml`: a person with no installed
  Rodney is refused with the `app-not-installed` row's own words (*Rodney isn't on your line — `apps install rodney`
  puts it there.*), the line a person meets typing any app's verb that is not on their line. Through the app it always
  passes; it answers the desk's `peers` lending. `runProgram` refuses `app-not-installed` too (a backstop for a
  caller that skipped the view). Filtering the desk's contributions per giver in `CommandLogic` was the alternative —
  more machinery in the peer walk for the same answer.
- **D56 — G2/G3 are one method on `App` (W7c).** `App.releaseForUninstall(): Promise<UninstallRefusal | null>`
  (`@hook`, default null) is asked by `HasLineMixin.uninstall` before the instance is destructed: refuse (Rodney in
  any phase but offline → `app-on-air`, *You're on air — `rodney end` first.*), or let go of what the app keeps
  OUTSIDE its instance — Rodney revokes both tokens through the new `StreamApi.revokeToken(playerId, hash)` (gated
  `FromTheBroadcasterItself`; a hash naming another player is left alone). ⚠ Not `onDestruct`: a body leaving the
  world destructs its apps too, and a logout must not revoke tokens. `onDestruct` (on `BroadcastMixin`, where the
  timers are private) only cancels the outro and alert timers. `uninstall` now captures the host, so a restart never
  hands an uninstalled app back. The program document is untouched (the stale `runner` is harmless: the chair reads
  the runner's Rodney, and finds none).
- **D57 — the mixins narrow on `NestingConstructor<Stuff & AetherHosted>` (W7c).** The union `MixinConstructor` hid
  `getHost()` from the class body (the documented W7c-Creature trap); with the single construct signature D16's
  `stream()` cast in `BroadcastRecordMixin` is gone too. Two members joined `BroadcastHost`: `getStreamerId()` (the
  host's player id — every former `(this as Stuff).getPlayerId()`, the gates' re-key and `issueToken`) and
  `noteClientFact(key)` (the body's `setClientState` override calls it); `forgetTokens()` is the third. `issueToken`
  takes the app (it is what `RodneyControllerBase.host()` returns), not the body. The `wiki-spoiler-fields` snapshot
  did NOT move: it keys fields by their declaring class (`BroadcastMixin.*`), which did not change.
- **D58 — the drive's overlay socket listens before `open` resolves (W7 fix, 2026-12-06).** Drive6 failed step 8's
  fresh-overlay goal (and step 15's count half by cascade). Cause: the harness's `TokenSocket.open` attached its
  `message` listener after `await`ing `open`; the server sends the snapshot in the 101's tick, both land in one TCP
  read, and `ws` emits that frame before the await's continuation — lost. Reproduced off-world: 24/40 first frames
  lost cross-process, 0/40 with a 3 ms server gap, 0/40 listening first. W7 made the snapshot path faster (`show()`
  on the small app, not the Avatar), closing the gap that had hidden the race in drives 1–5. The server is right — a
  second overlay's first and only frame carries the goal (`BroadcastFeed.test.ts` D58) — and a browser overlay
  cannot lose a frame this way. Fixed in both `TokenSocket` classes (dirty drive and broadcast-ready); drive7: 22/22, all 18 steps green.
- **D59 — the readers gate (master merge of privacy-holes !792, 2026-12-06): the log moves into the streamer's home.**
  Every document read now asks `AccessApi.mayRead`; `/platform/**` is public by default and a home is its member's
  alone. At `/platform/broadcast-logs/<playerId>` the log was `secret` (never listed) but readable by exact path by
  anyone — `eval` included — against the requirements' *never public*. It now files at **`/home/<playerId>/broadcast-log`**
  (`STREAM_RECORD_KINDS` carries each kind's path and owner): the gate admits the streamer (`rodney log`, the app's
  read-back in their own frame) and the clip route, which resolves the control token as the `auth` system — the
  token is the streamer's credential, *through them*. No elevation was added (`lint:world-reads` stays 12). ⚠ A
  signal raised in someone else's frame (a reaction flush) before the streamer's first act after a restart is refused
  the read-back and skipped with a warning (`markSignal`'s catch); the log reopens on the streamer's next act.
  Unchanged, each passing as public by design: `goalMetrics`' `findByKey` and `noteArrival`'s exact reads of
  `stream-arrival` (the realm's count; the key is a sha256), the stream-token reads in `resolveToken`/`revokeToken`
  (possession of an unguessable hash, like an edition), and the shipped ticker/alert preset, reason and panel rows.
- **D60 — the body knows no app: Rodney's restore and notices ride the LINE (review, 2026-12-06; overrules D53).**
  The owner: *"why avatar should have anything to do with rodney when I'm the only player in the game using it"*.
  Row 18 is built in its generic form: `AetherHosted` gains three `@hook`s with no-op defaults — `onRestored()`,
  `onPersonActed(verb)`, `onClientFact(key)` — and `AetherHost` raises them (`notifyAppsRestored` / `notifyAppsActed`
  / `notifyAppsClientFact`). `BroadcastMixin`'s `rearmBroadcast` / `noteVerb` / `noteClientFact` were renamed to the
  hooks (one name each, P12) and left `BroadcastHost`. `rearmRodney()` and both its call sites are gone; Avatar's
  `onRestored` raises the restore notice, its `setClientState` the fact notice, `CommandGiver` the verb notice —
  `isBroadcastHost` appears in none of them. ⚠ **Not from `hydrateSlice`:** a re-arm whose outro is overdue goes
  offline and SAVES the host, and a save mid-restore (riders and placement still to come) would write a
  half-restored record; the host's `onRestored` is the point the whole record is back (it precedes PrimaryAvatar's
  mortal-state heal, which captures again after). The vessel `onCreate` call was a no-op (a fresh app keeps nothing).
  Both notices survive: the verb is an event the show cannot read later, and the client fact is the TRIGGER to
  re-emit (the show already reads the facts at build).
- **D61 — the /finalize audit's gates and races (2026-12-06).** Every new StreamApi static and every Rodney mutator
  now names its real callers, never `ApiOnly`: `dispatchSupport` admits only a relay reader's own root
  (`SecurityPolicies.SystemRootOf('twitch-relay'|'kick-relay'|'youtube-relay')` — the Twitch follow poll now tells
  follows through `TwitchRelayReader.tellFollows`, the one intake); `broadcastLog` the streamer's own recorder or the
  REST route at the network boundary; `noteArrival` an `Avatar` naming its own player; `nextCrawlPass` the overlay
  socket at the network boundary (`SecurityPolicies.NetworkBoundary`, promoted from moderation's local
  `FromNetworkBoundary`); `tickerListing` its controller. `raiseAlert` (StreamLogic + `rodney alert`), `holdAlerts`,
  `steerTicker`, `offerCrawlLine`/`offerCrawlFollow`/`countForBroadcast` (StreamLogic), `markMoment` (mark, cut,
  StreamLogic), `forgetTokens` (the app itself). ⚠ **`goalMetrics` stays public** — it is the number the overlay
  shows anyone, and the feed reads it under whatever frame moved it (a listener, a schedule, the network root), the
  `VoteApi.onAir`/`CourtApi.courtDay` precedent. `App.releaseForUninstall` is gateable after all:
  `App.RELEASE_CALLERS` = the hosting line OR the app itself (so `super.` passes); an override names it again (a
  decorator does not ride an override). A Line merge that drops an app asks it to let go first and KEEPS one that
  refuses (on air). StreamLogic's three bus listeners live on the singleton (dropped in `onDestruct`, so a hot
  reload never doubles them) and re-enter through `this`, so their work runs in the logic's frame the gates admit.
  The crawl's poll lines read `VoteApi.onAir(host)` (G5). `StreamShowChanged` admits only a broadcast host naming
  its own streamer. An anonymous sub/gift is counted before its alert is dropped. An arrival DROPS the goal cache
  right after its write (a bump could double-count a read taken in between) and one account's arrivals are told one
  at a time in-process — ⚠ the store offers no insert-if-absent, so two server processes could still both file.
  `AetherHost.getHostedApp(is)` is the one "find Rodney" walk. `rodney log`'s refusal is the recorder's
  (`readBroadcastLog(last)`). `tools/clips` refuses a cut outside the recording (exit 2, the cut named).
- **D62 — the tip alert names the tipping character (owner, 2026-12-06: alts are never linked to their account on
  stream).** `TipNote` carries the tipper's presented name as the room saw it; the Compact lookup is gone.

**P answers not above.** P4: `MixinApi` narrowing and typed `getHost()`, no `?.()`. P5: unchanged — the mixins
decide. P7: a body's app is read off its own hosted list; `onAirHosts` walks `SocialApi.online()` as today.
P16: the name, and G1–G3. P18/P20: no value leaves a row. P19: the fixtures slice is copied for its reason (owned,
re-minted children that are not hosts themselves). P21: Avatar loses about forty members and twelve fields.

### Sub-waves

Each ends at a commit, green on `test:near` and the gates named.

- **W7a — the name.** `BroadcastApp` → `RodneyApp`; `TemplatePaths.rodneyApp`; row `idea/app/rodney.yaml`
  (`appName: Rodney`), listing `apps/rodney.yaml`; `plus.yaml` (D51); help prose in `apps.yaml`, `rodney.yaml`,
  `program.yaml`; `TestHooks.ts`; `AppStore.test.ts`, `AppsController.test.ts`; every `apps install broadcast` in
  `packages/wire/tests/` (broadcast ×2, court, moderation-go-live, stream-arrival, the-exchange ×2) and the three
  walks; B4 grep of `packages/content`. *Accept:* the census greps answer nothing outside `docs/plans`. *Gates:*
  `instanceable`, `command-views`, `row-repeats`, `data-ideas`, `wire-content`. *Commit:* `refactor(broadcast): W7a
  — the app is Rodney`.
  **✅ done (d4772dd6c2).** Also caught: the store-listing assertions (`/rodney \(free\)/`, `/rodney/i`) and the
  subsystem docs' and aether-devices slate's mentions (the census needed them). The Exchange's lapse steps type
  `power` in both the blocking and soak files. Step 0 (the idea-rows merge) typechecked clean in all five
  packages — nothing to catch up. D52's reconcile question is still open for W7d's MR note.
- **W7b — an app keeps state on the line.** Rows 17–18 on `AetherHost.ts` / `AetherHosted.ts`; `App.ts`'s header.
  *Accept (unit, a test-local app class with one persistent field):* capture → materialize returns it; a stateless
  app writes no entry; uninstall then reinstall starts empty; an entry for an app not installed is skipped and
  warned; the `Line` fork carries no app state; each notice kind reaches every hosted app. *Gates:*
  `mixin-clusters`, `module-scope`, `lib-statics`, `test-bootstrap`. *Commit:* `feat(exchange): W7b — an app keeps
  its state on the line`.
  **✅ done.** Row 17 only — row 18 is not built (D53: direct calls through `MixinApi.isBroadcastHost`), so the
  "each notice kind" acceptance line is void. `AetherHost.state.test.ts` (a test-local `TallyApp`): round trip,
  stateless writes nothing, no-stateful-app writes no map, uninstall→reinstall empty, stale entry skipped + warned,
  fork carries none; the round trip was broken once and went red. D54: the runtime-fields read moved onto the
  capture seam (duck-typing ceiling −1, 448).
- **W7c — the move.** `RodneyApp` composes the two mixins; Avatar and `PrimaryAvatar` lose them (D48–D50); every
  reader in Grounding re-pointed, with the consumer table below; the mixins' headers, `App.ts`, `BroadcastDesk.ts`
  and `Author.ts` comments; the unit fixtures (`Broadcast.test.ts`, `BroadcastRecord.test.ts`, the four
  `StreamLogic.*.test.ts`, `BroadcastFeed.test.ts`, `OverlayMessage.test.ts`, `OnAirSign.test.ts`, `court.test.ts`,
  `vote.test.ts`) host a `RodneyApp` on a body instead of composing the mixin. *Accept:* `git grep
  "BroadcastMixin\|BroadcastRecordMixin" lib/character platform/agent` answers nothing; a body with no Rodney fails
  both predicates and its captured state names no `stream*` or `record*` field; an on-air app survives capture →
  materialize with its phase, program, ticker and hold, and an `ending` past its deadline goes offline at
  `restored`; the whole-path alert test (D41) passes with nothing mocked; the `wiki-spoiler-fields` snapshot is
  regenerated and read (the fields leave the body's list). *Gates:* `mixin-names`, `mixin-clusters`,
  `object-verbs`, `controller-mutations`, `imports`, `schema`. *Commit:* `refactor(broadcast): W7c — the stream is
  Rodney's, not the body's`.
  **✅ done.** `RodneyApp = BroadcastRecordMixin(BroadcastMixin(App))`; Avatar/PrimaryAvatar lost both mixins
  (`rearmRodney()` + a `setClientState` override on Avatar call the app, D53); every reader finds the person's app by
  `MixinApi.isAetherHost` + `getHostedApps()` + the kernel predicate (StreamLogic's `rodneyOf`/`residentHost`, the
  controllers' `host()`/`recorder()`, the feed, the overlay inbound, Court/Vote, `Stuff`, `look`, the sign). The owner's
  G1–G3 landed as D55–D56 with `RodneyApp.test.ts` (round trip of phase/program/ticker/hold, an `ending` past its
  deadline, a no-Rodney body storing nothing, G1, G2 in every phase, G3's revocation and fresh reinstall; the round trip
  broken once went red). The drive's step 15 gained the read (`rodney` → `stream: live — program …`, the overlay hears
  `live`), typechecked, not run. Surprise: the spoiler snapshot keys by declaring class, so it did not change (D57).
- **W7d — docs and re-verification.** `livestream.md`, `exchange.md` (§ The pieces, § Persistence),
  `aether-devices.md`, `persistence.md` (the slice), `architecture.md`, Part 8 § 8.11 (C6), the MR note (D52).
  Then, once: the blocking drive (`broadcast.dirty`, 1–18) with **one added read** — after step 15's restart the
  host's `stream-state` still carries its phase and program (made to fail once, B2; R4 for the moved state);
  `broadcast-ready`, `stream-arrival`, `court.dirty`, `moderation-go-live.dirty` and `the-exchange` wire files;
  `broadcast-walk`, and the `court` and `stream-arrival` walks (one string each). ⚠ `pnpm test` is **not** re-run
  here: a restructure in review is gated by `test:near`, the touched packs and the gates, and the suite runs at
  `/finalize` (CLAUDE.md). *Commit:* `docs(broadcast): W7d — Rodney is an app`.
  **◐ docs half done (2026-12-06):** `livestream.md` (the stream on the streamer's Rodney, `requiresRodney`,
  uninstall, the history line `f68b840503..8efdb24d4f`), `exchange.md` (§ The pieces: an app's own state,
  `releaseForUninstall`; § Persistence: the apps slice, the save on uninstall, `CalendarMixin` deferred),
  `aether-devices.md` (§ Apps, and its stale device-lending bullet), `persistence.md` (the apps slice beside the
  fixtures slice, `CaptureContext.runtimeFields`), `architecture.md` (the mixin table), Part 8 § 8.11 item 4. The
  re-verification half (the drive with its added read, the wire files, the walks) and the MR note (D52) remain.

| consumer | reads | touched by |
|---|---|---|
| the `rodney` controllers, `program`, `requiresProgram`, the control door | the giver's app | this drive 1–5, 10, 13, 16; `broadcast-ready` 4; `stream-arrival` 7 |
| `BroadcastFeed.residentShow`, `inbound/overlay.ts` (`obs-status`, `crawl-next`), token resolution | the token's player's app | this drive 1, 3–4, 9; `broadcast-ready`; the walk |
| `StreamLogic`: arrivals, the crawl gather, goal metrics, tips, support, signals, the chair (`:985-1004`) | on-air and program apps | this drive 6–8, 11–12, 15; `moderation-go-live` (relay half) |
| `CourtLogic` / `VoteLogic` `republishShow` | a juror's or host's app | `court.dirty`, `court-walk` |
| `Stuff.ts:340`, `LookController`, `OnAirSign` (is this person on air) | another body's app | `stream-arrival` 7 (the sign, `look`) |
| the body's notices (verb, client fact, restored) | — | `broadcast-ready` (last verb, layout on the overlay); this drive 15 |
| the Exchange's lapse step | `plus` → `power` | `the-exchange` |

### Risks

- **Hydrate order.** `installedApps` must have re-cloned the apps before `hydrateSlice` applies their state, at
  birth and at restore (a mixin with a `captureSlice` owns its own `fields`); W7b's round trip is the check.
- **G1 changes W7c's desk path** either way; **uninstall on air** leaves the overlay its last show until G2.
- **A second app composing `BroadcastMixin`** would give one person two streams; nothing refuses it (D51).

### Deferred seams

- The calendar's entries move to `CalendarApp` the same way (fields on the app, the ping re-booked at `restored`,
  `Avatar.ts:1033` gone). Medicine writing a date for a person with no calendar is that build's product question.
- An app refusing or acting at its own uninstall (G2) → one method on `App`, asked by `HasLineMixin.uninstall`.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| mark, cut, log | `rodney.yaml` subcommands | the Broadcast app, the desk, the control door (all shipped) | the `broadcast-log` kind declared in the platform pack | the log by exact path on first use after a restart | `label` optional greedy — a bare `rodney mark` must bind (no required arg) |
| chapters | `rodney next` (shipped) | 〃 | 〃 | 〃 | none |
| recording time | — | Rodney's live page with `VITE_OBS_WS_URL` | `obs-status` | — | the overlay handler registered in `Application.processUserMessage` **before** the no-Interactive drop |
| signals | none | — | the settings seeded | the watches start with `watchNumbersOf` (on air) | — |
| the crawl | `rodney ticker` | 〃 | `ticker-preset` rows, the source reason rows, `defaultStartLocation` | presets by prefix on use; the start place only if resident | `line` optional greedy; `preset` a string option |
| welcome, count | none | `Avatar.enter` with `firstArrival` | `stream-arrival` kind | exact path | — |
| goal panel | none | the rotation | the `conversion` row; `metric` in the closed vocabulary | the feed reads metrics at connect | the row validator knows `goal` |
| alerts | `rodney alert` | 〃 | `alert-preset` rows; sound files under Rodney's `public/media/` | preset by exact path per alert | `kind` optional (so `--off` binds alone) |
| intake | none | a tuned overlay read (`setOverlayReading`) opens the subscriptions | the reader account; the streamer's follower grant | — | — |
| linking | none | Settings, every account (three anchors) | the routes (shipped); the link route's `scope` | — | the scope allowlist |
| tip alert | `tip` (shipped) | a tip jar where the on-air streamer is the on-shift server | the `tip` preset | preset by exact path | — |
| clips | `tools/clips` | `/showpost` | `clips.env`; the control token | — | a missing key refuses by name |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| `rodney log --last` lists every chapter, mark, cut and signal with both times; clips cut and uploaded private | W1, W6 |
| `/showpost` ranks the cut list, human marks first | W6 |
| ten minutes, no line repeats but the door; every line real | W2 |
| `rodney ticker "<line>"` on the crawl within a pass | W2 |
| each platform event plays one alert in its brand; linked names the character; unlinked carries the door; bursts collapse; no overlap; held alerts play on `--on` | W4, W5 |
| a Google account links Twitch and Kick from Settings | W5 |
| the goal panel shows the real number, survives a restart; a re-told arrival neither welcomes nor counts | W2, W3 |
| every sound has its license and source; none is film audio | W4 |

Unmapped: none. Absent by design: a YouTube follow (no event on the chat read), and Twitch follows for a
streamer who has not granted follower read.

## Test & gate strategy

**Unit** (arithmetic and rules, time passed in): `BroadcastLog` (windows clamp at zero, the signal gap, both
clocks, a mark with no recording); `SignalWatch` (3× with a floor; no baseline, no signal); `Crawl` (order, the
window, event lines once, carries less); `AlertQueue` (hold, release order, the burst); `AlertPreset`; the month
range across a zone and a year end; `noteArrival` (second call, a second identity of one account, a guest); each
reader's normalizer; `BroadcastFeed` (an alert reaches one streamer's sockets only). Rodney: `feedWith`, the alert
queue with fake timers, `ObsLink` against an injected socket, the sounds manifest.

**The wire drive** — `packages/wire/tests/broadcast.dirty.wire.test.ts` (dirty: it files arrivals and a log). It
stands in for Rodney on a real overlay socket (it sends `obs-status` and `crawl-next`) and for the Stream Deck on
a control socket. Every checkpoint is made to fail once (B2).

| step | pace | staged by |
|---|---|---|
| 1–3, 5 | instant | — (`obs-status` sent by the drive: recording). Step 1 also holds the *Starting Soon* chapter and chapter 1 at `live`; step 5 holds `next` on the last item |
| 4 | staged | `obs-status { recording: false }` |
| 6 | staged | `stream.signalWindowMs` and `stream.signalGapMs` lowered by `config`; chat through `test-twitch say`; `react` from two stand-ins |
| 7, 8, 10 | instant (10 includes a line set off air and `--clear` with none) | a gig posted on the testbed board; a case contested; `?from=stream` on the new player's socket |
| 9 | **short** — 11 real minutes; the drive sends `crawl-next` every 20 s | — |
| 11, 12 | staged | `test-twitch` `support` / `followers`; `test-platform` for Kick and YouTube; a linked account from `test-login`'s linked carriers |
| 13 | instant | — (also: `--on` names the count released, an unknown kind lists the alerts, and `rodney off` ends a hold) |
| 14 | instant (wire: `/auth/twitch/link` answers for a Google-only account, and with the follower scope for a streamer; the three buttons are the walk's) | — |
| 15 | staged | `restartWorld()`; then a second login of the same account identity, and the month's twin: an arrival document carrying last month's `at`, written through a `TestHooks` seam (`test-force-document`, `TestAuthRoutes.ts:568`, if it can write a filed kind; else a seam this build owes) |
| 16 | short — the outro (`stream.outroMs` lowered) | — |
| 17 | staged | a 3-minute `ffmpeg` `testsrc` recording with a burned-in timecode; the log fetched from the running world; `ffprobe` checks each clip's span, that `vod.mp4` is shorter by the cut and that `chapters.txt` is on the cut timeline |
| 18 | staged | a stub HTTP server as the YouTube API (`YT_API_BASE` in `clips.env`); it records that `vod.mp4` and the clips arrive `private` and the uncut file never does |

**Blocking drive:** steps 1–18. **Soak drive:** `broadcast.soak.wire.test.ts` — the month turn in real time (its
staged twin is step 15), and a two-hour broadcast's signal count (recorded, never blocking).

**The walk** — `e2e/tests/broadcast-walk.spec.ts`, once at code-complete: steps 1–3, 7–8, 10–13 with the client in
one page and Rodney's live page (`RODNEY_URL`, as `court-walk.spec.ts` does) in another; step 14's three buttons.
The owner auditions the sounds on it.

`pnpm test` runs at code-complete and at `/finalize` only.

## Risks & opens

- **Twitch and Kick event shapes** are from documentation, not from a file in this repo. Verify at build time; if
  `channel.chat.notification` is not readable under the reader's grant, stop and report rather than add a second
  EventSub session.
- **The arrival place.** *People in the lounge* and *the job board in the lounge* assume `defaultStartLocation`
  resolves to a locality with a name and that the lounge's board stands in a resident place. The lounge is a
  warren (`world/lounge/idea/LoungeWarren.ts`): read `location.md` and `address.md` first; if the count cannot be
  derived without naming lounge content, stop and report.
- **The crawl's memory is the process's.** A server restart mid-show may repeat a standing line inside the window.
- **While the nightly wipe lasts, a reset orphans the log** (D1). `tools/clips` run the same night is unaffected.
- **The overlay token gains two inbound messages** and **the control token one read** (its own streamer's log).
  Both are bounded to that streamer; both change a documented *nothing else*.
- **The tip alert names the tipper on both routes**, as ruled, though a cash tip is otherwise off every ledger
  (`employment.md § Tips`). It can fire only where the on-air streamer is the on-shift server at a venue with a
  jar — narrow today.
- **An unlinked supporter's platform name is shown on screen.** It passes the host's relay filter first (D9).
- **The goal is the realm's count** on every streamer's overlay; only the month's zone is the host's.
- **Two live pages on one token** would split crawl passes between them. One live page per token, as `?switch`.

## Deferred seams

- Money on the same events → build 0b, at `dispatchSupport` ([giving-slate](../slates/society/giving-slate.md)).
- Viewer marks and hotspots → `markMoment` takes a source; go-live-slate § 1.5–6.
- More ticker sources → one reason row and one gather in `crawlCandidates`; go-live-slate § 2.3.
- Sounds in the media store → set `VITE_MEDIA_BASE_URL`; go-live-slate § 7.5.
- Kick's gifted currency → build 0b, as a new kind at `dispatchSupport`.

## Critical files

`docs/requirements/broadcast-requirements.md` · `docs/subsystems/livestream.md`, `streaming.md`,
`document-store.md` (§ kinds, § the one write funnel), `app-settings.md`, `mixins.md`, `response-envelope.md`
(§ refused) · `packages/server/src/mud/lib/livestream/Broadcast.ts` · `mud/api/stream.ts` +
`platform/idea/api/StreamLogic.ts` (`:300-345`, `:461-489`, `:1186-1201`, `:1384-1460`, `:1492-1535`) ·
`platform/idea/api/DocumentLogic.ts:630-710` · `backend/BroadcastFeed.ts` · `backend/Application.ts:240-265,
360-400` · `backend/inbound/command.ts:120-181` · `backend/TwitchRelayReader.ts`, `TwitchStaging.ts`,
`KickClient.ts`, `KickWebhookRoutes.ts`, `KickRelayReader.ts`, `YoutubeClient.ts` · `services/auth/AuthRoutes.ts:395-455`
· `lib/character/Avatar.ts:1160-1180, 1262-1280` · `content/platform/content/platform/cmd/stream/rodney.yaml` ·
`platform/idea/cmd/stream/RodneyControllerBase.ts` · `packages/rodney/src/` (`obs.ts`, `hooks/useStreamState.ts`,
`hooks/useShow.ts`, `scenes/live/LowerThird.tsx`, `scenes/live/panels.tsx`, `show/wire.ts`) ·
`packages/wire/tests/broadcast-ready.wire.test.ts`, `court.dirty.wire.test.ts` · `e2e/tests/court-walk.spec.ts`.

## Drive record

*(appended at build time)*
