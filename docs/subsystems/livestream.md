# Livestream

The livestream subsystem is the server half of the **Rodney** overlay
(`packages/rodney`) and of a streamer's own controls: **the stream a
person runs, kept by their installed Rodney app** (`BroadcastMixin` on
`RodneyApp`), the **program** it runs (a
document at `/platform/programs/<name>`), the `rodney` and `program` verbs,
the per-streamer **broadcast feed** that pushes an allowlisted show to
the streamer's OBS browser sources, the **control door** pblive's Stream
Deck uses, and the two things that protect the people a broadcast shows —
**redaction** and the **on-air marker**. Built by broadcast-ready
(2026-11); Phase 1 (MR !72) was the single in-memory `StreamState`, which
retired. The broadcast build (2026-12) added what a show **records and
announces**: the **broadcast log** (chapters, marks, cuts and signals,
timed against the stream and the OBS recording), the **crawl** the server
chooses and ages, **alerts** in three brands from the platforms' support
events and the game's own acts, the **conversion goal**, and the owner's
clip tooling (`tools/clips`).

> **Not to be confused with the `broadcast` verb.** The in-world
> `broadcast` verb ([comms.md](./comms.md) / one-to-many ESP) sends a
> message to every online player — a comms concept. The "broadcast"
> here is the **livestream**: an out-of-band, read-only projection to
> overlay clients. They share an English word, not a namespace — which is
> also why the mixin is `BroadcastMixin` (the stream a person's Rodney carries).

## The pieces

| Piece | Where | Role |
|---|---|---|
| `BroadcastMixin` | `lib/livestream/Broadcast.ts`, composed on `RodneyApp` only (broadcast W7) | The stream's state and every transition; the allowlisted `show()`; `getStreamerId()` (the host's player), `forgetTokens()`. `Mixins.Broadcast`, `MixinApi.isBroadcastHost` — which narrows an **app**, never a body. |
| `StandbyReason` · `LowerThirdPanel` | `lib/livestream/` (`@internal` value objects) | A reason row and a panel row, validated. |
| `standby-reason` · `lower-third-panel` · `stream-token` | kind declarations (`/platform/kinds/<kind>`) | Reasons and panels are platform-pack rows (`/platform/standby-reasons/<key>`, `/platform/lower-third-panels/<key>`); tokens are runtime-written (`/platform/stream-tokens/<sha256>`, `onVanish: keep`). |
| `StreamApi` ↔ `StreamLogic` | `api/stream.ts`, `platform/idea/api/StreamLogic.ts` | Tokens (`issueToken`/`resolveToken`), the away grammar (`interpretAway`, `parseDuration`), the rows (`standbyReasons`, `lowerThirdPanels`), the program statics (`createProgram`, `amendProgram`, `attachFeed`, `detachFeed`, `runProgram`, `programGate`, `programListing`, `frontListing`, `programs()`), `revokeToken` (uninstall), the streamer's numbers. |
| `program` kind · `Program` · `ProgramCatalogue` | `documents/kinds/stream/program.kind.yaml`, `lib/livestream/Program.ts`, `platform/idea/catalogue/ProgramCatalogue.ts` | A broadcast's standing record at `/platform/programs/<name>`: title, owner (a titled path) + `ownerName`, a `calendar` (the one calendar's entries — [calendar.md](./calendar.md)), proven `feeds`, the `runner`. Written only by `StreamLogic` through `DocumentApi.saveProgram` (filing transport `program`). |
| `requiresRodney` | `lib/command/validators/requiresRodney.ts` | First on `rodney` and `program`: the giver has Rodney installed — else the `app-not-installed` words (*Rodney isn't on your line — `apps install rodney` puts it there.*). It answers the desk's `peers` lending. |
| `requiresProgram` | `lib/command/validators/requiresProgram.ts` | `rodney`'s gate: the giver's stream runs a program and the giver still holds its pen. |
| `FrontRoutes` | `backend/FrontRoutes.ts` | Anonymous `GET /api/front`: the named program (`?watch=&carrier=`), else the featured one (`stream.featuredProgram`). |
| `RodneyApp` · `BroadcastDesk` · `OnAirSign` | `platform/idea/RodneyApp.ts`, `platform/thing/` | `RodneyApp = BroadcastRecordMixin(BroadcastMixin(App))`, row `/platform/idea/app/rodney`: the stream's one host, one instance per person who installed it, on their line ([exchange.md](./exchange.md)). It affords `rodney` + `program`; a desk you sit at (`peers`) only reaches an installed Rodney. The sign's light is derived. |
| `BroadcastRecordMixin` | `lib/livestream/BroadcastRecord.ts`, on `RodneyApp` outside `BroadcastMixin` | The record a broadcast keeps: overrides the transitions to open, chapter and close the log; `markMoment`, `noteObs`, `getBroadcastLog`, `countForBroadcast`. `Mixins.BroadcastRecord`, `MixinApi.isBroadcastRecorder`. |
| `BroadcastLog` · `SignalWatch` · `Crawl` · `AlertQueue` · `AlertPreset` | `lib/livestream/` (`@internal`, pure — time is a parameter) | The log's entries and windows; a rate against its running rate; the crawl's order and aging; the alert hold and burst; one alert kind's row, validated. |
| `broadcast-log` · `stream-arrival` · `ticker-preset` · `alert-preset` | kind declarations | The log (`/home/<playerId>/broadcast-log`) and a first-ever arrival (`/platform/stream-arrivals/<sha256>`) are runtime-written through `DocumentApi.saveStreamRecord` (filing transport `stream-record`); presets are platform-pack rows ([document-store.md](./document-store.md)). |
| `Events.StreamShowChanged` · `Events.StreamAlert` | `lib/events.ts` | `{ playerId, show }` on every change; `{ playerId, alert }` — one worded alert for one streamer, emitted by `StreamLogic` alone. |
| `Events.CourtVerdict` | `lib/events.ts` | The court's verdict line — emitted only by `CourtLogic`; Court Day and the polls are told locally, through the host's re-published show (§ The court and polls on the overlay). |
| `BroadcastFeed` | `backend/BroadcastFeed.ts` | Routes each streamer's show and alerts to the sockets opened with THEIR token; adds the world facts and the goal metrics; remembers control sockets. |
| overlay inbound | `backend/inbound/overlay.ts` | The overlay socket's two messages, `obs-status` and `crawl-next` (§ Tokens and the two doors). |
| `StreamRoutes` | `backend/StreamRoutes.ts` | `GET /api/stream/log` with the control token — the clip tooling's read. |
| token doors | `WebSocketService` + `Backend` + `Application` | `?broadcast=<token>` (overlay) and `?control=<token>` (pblive); neither becomes an `Interactive`. |
| `handleControlCommand` | `backend/inbound/command.ts` | The control principal's one verb. |
| `privacy:private` | `MessageApi.Tags.Privacy.Private` | The server's word that a frame is private. |
| `stream` card | `Cards.ts` (client source) + client `StreamControls` | The controls; body is the `stream.state` client-state key. |

## The stream on the streamer's Rodney

⭐⭐ **The stream is the app's, not the body's** (broadcast W7, D45–D57;
the owner: *"at least the phone I can opt in and everyone else can ignore
all this"*). An installed app is already a per-person object — the line
clones the row and owns the instance ([exchange.md](./exchange.md)) — so the
instance is the slot: a person who never installed Rodney composes none of
this, answers neither predicate and stores no field. The app reaches its
person through `getHost()`: the player id (`getStreamerId()`), the identity
path it is saved under, the citizen's filter, the client facts and the
`stream.state` push are all the host's. Every reader finds the person's app
the same way — `MixinApi.isAetherHost(body)`, then `getHostedApps()` and
the kernel predicate (`StreamLogic`'s `rodneyOf`, the controllers' `host()`,
the feed, the overlay inbound, Court and Vote, `look`, the sign, `Stuff`'s
on-air read). The body never names the app class; it names the same kernel
predicate it always did.

`BroadcastMixin` fields, all persistent and `runtimeState` (they ride the
host's `holder_snapshots` record, in the line's apps slice —
`AetherHostMixin.captureSlice`, [persistence.md](./persistence.md)): `streamPhase` (`offline · starting · live ·
standby · ending`), `streamReason` (the reason row as resolved at `stream
away` — stored whole, so a restart needs no read to show it),
`streamStartsAt` / `streamAwayUntil` / `streamEndsAt` (epoch ms),
`streamTopic`, `streamAgenda` + `streamAgendaIndex`, `streamProgram` (the
program whose chair this stream holds — `program run`; cleared, quietly, if
the program is gone or the pen lost), `streamTokenHashes` (the live token
per scope), `streamTicker` (the streamer's own and preset crawl lines —
`rodney ticker`) and `streamAlertsHeld` (`rodney alert --off`). The stream
carries no channels: they are the program's. Transient: the outro
timer, the last verb, the rotation's pin/skip, the controls card's extras,
the crawl's memory (`Crawl`) and the alert queue (`AlertQueue`), and — on
`BroadcastRecordMixin` — the resident log, the last OBS report and the
chained log writes. `goOffline` from any phase ends the alert hold and
drops what waited (*like a pin*); from an on-air phase it also clears the
streamer's crawl lines and the crawl's memory.

**On air** = `starting`, `live` or `ending` — the phases redaction covers.
Every transition refuses BY NAME on an illegal move (`not-streaming`,
`ending`, `already-on-air`, `no-agenda`, `agenda-done`, `unknown-panel`);
the controller renders the refusal. ⭐ `rodney away` is legal from
`offline` too.

⏱ **Wall time, deliberately.** Deadlines are epoch ms and the outro is
`ScheduleApi` milliseconds (`stream.outroMs`, default 60 s): the stream is
interface tier and its minutes are the audience's. ⭐ **Only `ending →
offline` happens on a timer.** An Away or Starting countdown that runs out
changes nothing — only the streamer returns the desktop to the air (fail
closed). Rodney re-arms on the line's restore notice (`App.onRestored`,
raised by `AetherHost.notifyAppsRestored` from the person's `onRestored`
once the whole record — the app's fields, contents, placement — is back;
the body names no app, broadcast D60): an overdue outro goes offline at
once, a running one is re-booked, nothing else moves.

Every change emits `StreamShowChanged`, pushes `stream.state` to the
streamer's own client, and saves the host (the overlay must find the
state after a crash, and the autosave is minutes away). A show-relevant
client fact (`stream.foreground`, `cockpit.mode`, `cockpit.layout`)
re-emits while a stream is up (the app's `onClientFact`); the VERB of each
typed command is noted at parse time (the app's `onPersonActed` — never a
forced command, never the arguments). Both are the line's generic notices
(`notifyAppsClientFact` / `notifyAppsActed`, raised by the person's
`setClientState` and by `CommandGiver`), heard by every hosted app — the
person's code names no app (D60).

**Uninstalling Rodney** (the owner's G2/G3, D56). `HasLineMixin.uninstall`
asks the app `App.releaseForUninstall()` before the instance is destructed.
Rodney refuses in any phase but `offline` (`app-on-air`: *You're on air —
`rodney end` first.*); off air it revokes both tokens
(`forgetTokens()` → `StreamApi.revokeToken(playerId, hash)`, gated to the
broadcaster itself, leaving a hash that names another player alone) and the
rest dies with the instance — the stream state, the program it runs. The
program DOCUMENT is not the app's and stays (its stale `runner` is harmless:
the chair reads the runner's Rodney and finds none). `uninstall` then
captures the host, so a restart never hands the app back; a reinstall starts
empty. ⚠ Not `onDestruct`: a body leaving the world destructs its apps too,
and a logout must not revoke tokens — `onDestruct` only cancels the outro
and alert timers.

## The show — an allowlist

`show()` builds the wire `StreamShowCore` field by field: phase, reason,
the three timers, topic, agenda (`{ title, done }`) and `current`, the
client facts (`foreground`, `mode`, `layout`, `lastVerb`) while a stream
is up, and the rotation's pin/skip. The feed adds `playersOnline`
(`PlayerApi.connectedCount()`), `build` (`SAXONBERG_BUILD_SHA` +
`SAXONBERG_BUILD_AT`, stamped into `.env` by `deploy/dev/update.sh`; unset
→ `null`, and the overlay hides the line), the `panels` rows (listed
once per socket at connect), and the court's two facts — `court` (Court
Day) and `polls` (the polls this overlay shows) — below. The record mixin
adds `tally` (this broadcast's new players, follows and subs, read off the
log — the community panel; absent on a body that keeps no record), and the
feed adds `metrics` (the goal metrics, § The first-ever arrival and the
goal). **Nothing of another player, no frame body,
no card content, no argument of any command.** The streamer-only numbers
(viewer counts, uptime, chat rate, who is online) go to `stream.state`
via `loadControls`, never to the feed.

## The court and polls on the overlay

The court build (2026-12) added two lower-third rows and one ticker event
([court.md](./court.md), [votes.md](./votes.md)):

- **`court-day`** (`when: court`, weight 2, 20 s) — `StreamShow.court`,
  `CourtApi.courtDay(playerId)`: on the overlay of a host who holds the court
  (in the jury pool) only — the contested cases by handle (contesting is
  public), the rule, the statement's first line (whole — Rodney ellipsizes),
  and the jury's totals once its poll has closed; `null` — and the panel
  absent — when nothing is contested, or for any other host.
- **`poll`** (`when: poll`, weight 2, 18 s) — `StreamShow.polls`,
  `VoteApi.onAir(playerId)`: an ordinary poll on its host's own overlay only;
  an advisory jury's on the overlay of a host in the jury pool; live tallies,
  or `tally: null` for an open jury. *vote in game: `poll vote <#>
  <answer#>`* is the row's own words (Rodney's).
- Each panel shows **at most three rows**; a fourth waits (court D25).
  `STREAM_PANEL_WHENS` gained `court` and `poll`.
- **The verdict on the crawl** — the line is worded by the court
  (`court-verdict-ticker`: *COURT · case 7 · Bea · mute in help varied to 7
  days*) and emitted as `Events.CourtVerdict`; `StreamLogic` listens and
  offers it to **each on-air host's** crawl as an event line, and raises
  the `verdict` alert with the line as its words (§ The crawl, § Alerts).
  The court build's `stream-event kind:'verdict'` (sent to every overlay)
  retired with the broadcast build.

The feed pulls `court` and `polls` **per streamer** beside the panel rows at
connect, and re-pulls them for one streamer when that streamer's body
re-publishes its show (P17 — told locally, never broadcast):
`BroadcastMixin.republishShow()` re-emits `StreamShowChanged` with
`factsMoved: true`, and only then does the feed re-read that host's Court Day
and polls, re-pushing only when they moved (an ordinary show change — a phase,
a verb — reads neither). An ordinary poll's ask, vote and end re-publish its
host's show; a contest, a verdict on a contested case or a lapse re-publishes
the shows of the signed-in hosts who hold the court — which carries the jury's
poll opening and closing with it. A vote on a jury's poll, a plea and a filing
re-publish nothing.

## Tokens and the two doors

`rodney token` mints 32 random bytes, shows them once, and stores only the
sha256 at `/platform/stream-tokens/<hex>` (`{ playerId, scope, issuedAt }`)
through the narrow `DocumentApi.saveStreamToken` transport (gated to
`StreamLogic`); issuing again revokes the previous one (rotation), and uninstalling Rodney
revokes both (§ The stream on the streamer's Rodney).
`rodney token --control` does the same for the `control` scope.

- `?broadcast=<token>` — hash, read the path, require `scope: overlay` →
  principal `broadcast:<playerId>`; the feed sends the resident streamer's
  snapshot at once, or **nothing** until they load (never a synthesized
  phase). There is no env door: `BROADCAST_TOKEN` and the other four
  stream env names (`STREAMER_PLAYER_IDS`, `OVERLAY_TWITCH_LOGIN`,
  `OVERLAY_YOUTUBE_CHANNEL`, `OVERLAY_KICK_CHANNEL`) retired with stream
  arrival, and boot warns if one is still set.
- `?control=<token>` — `scope: control` → principal `control:<playerId>`.
  Its only accepted message is a `command` whose line parses to ONE
  command with the verb literally `rodney` (no `verb@source`, no emote),
  never `rodney token`, never through an alias named `rodney`; the
  streamer's body must be online; it runs as them through the ordinary
  dispatcher (`requiresProgram` still gates) and every answer is echoed
  as `control-result` so the Stream Deck lights ✓ or ⚠. A deck still
  sending `stream …` is refused `rodney-only`; an alias named `rodney`,
  `alias-shadows-rodney`.

- **The overlay sends two messages** (broadcast D4,
  `backend/inbound/overlay.ts`, keyed on the token's player, handled before
  the no-Interactive drop): `obs-status` (Rodney's OBS report — § The
  broadcast log) and `crawl-next` (the next crawl pass, answered to THAT
  socket only). Anything else from an overlay socket is dropped; neither can
  run a command or read another streamer's state.
- **The control token reads one thing**: `GET /api/stream/log`
  (`Authorization: Bearer <control token>`, `StreamRoutes`) answers its own
  streamer's broadcast log — 401 for an overlay token or a bad one, 404 when
  the streamer never broadcast. The route takes no player.

A bad, revoked or wrong-scope token is a 401 with a warning — never a
fallback to a shared feed.

## Chat on the overlay

The channels are **the program's feeds** — the program the streamer's
stream runs (`program run`) — read under a per-streamer relay
sentinel (`overlay:<playerId>`), opened on that streamer's first overlay
socket and closed on their last. A relayed line reaches the overlays of
the streamer whose channel it is and no other. YouTube is found under the
streamer's own login when they have stepped up (see
[streaming.md](./streaming.md)), one quota unit instead of a search.

## Nobody is broadcast without being told

- **Redaction.** Tells, DMs, replies, hails, posts on a player-made
  channel and group handles carry `privacy:private`; a terminal card on a
  player-made channel or a group handle is flagged `private`. The
  streamer's client renders such a frame as *[private message]* and such a
  card as a husk **only** on those stamps and **only** while its own
  `stream.state` phase is on air. Standby and offline show everything —
  which is what a privacy standby is for. The record layer keeps tags, so
  a backfilled line redacts too.
- **The on-air marker.** `look`'s presence line and the person chip say
  `broadcasting`; the room says *"A broadcast reaches this place."* when
  anyone in it is on air. A statement, not a gate.

## The broadcast log — what a show records

⭐ **One document per streamer** (broadcast D1): `/home/<playerId>/broadcast-log`
(kind `broadcast-log`, `filed: stream-record`, `secret`), opened by
`rodney start` from offline — replacing the last one — and closed by
`goOffline` (the end of `rodney end`'s outro, or `rodney off`). `rodney log`
reads the open log; `rodney log --last` reads the same path once it is
closed. *Why a document:* `holder_snapshots` is wiped nightly and the
clip tooling runs the next day. The app holds the log only transiently
(`BroadcastRecordMixin`) and files every change through
`StreamApi.fileBroadcastLog`, which writes through
`DocumentApi.saveStreamRecord`; after a restart the open log is read back by
exact path on first use. ⭐ **In the streamer's home** (D59): a home is
its member's alone (privacy-holes), so the read gate admits the streamer —
`rodney log` and the app's read-back in their own frames — and the clip
tooling's `GET /api/stream/log`, which resolves the control token as the
`auth` system; nobody else reads it by any route, `eval` included. ⚠ A
signal raised in someone else's frame (a reaction) before the streamer's
first act after a restart is refused the read-back and skipped with a
warning — the log reopens on the streamer's next act.

`BroadcastRecordMixin` is composed on `RodneyApp` beside `BroadcastMixin`
and **overrides its transitions**, each calling `super` and then recording:
`startStream` opens the log with the *Starting Soon* chapter (chapter 0);
the log's FIRST `goLive` records chapter 1, named for the current agenda
item, or *Live* with no agenda (`back` from Away records nothing);
`advanceStreamAgenda` records the chapter for the item it moves to, or
none when it ticked the last; `goOffline` closes the log; `show` adds the
`tally`. The answers carry the chapter, so `rodney live` and `rodney next`
word it (*Live. Chapter 1 at 0:04:30 — "the week".*).

**Entries** are `chapter`, `mark`, `cut` and `signal`. An entry stores only
its instant (`at`, epoch ms) and **how far into the OBS recording** that
instant was (`rec`, or null) — ⭐ **times derive from anchors** (D2): stream
time is `at − (streamEpoch ?? startedAt)`, OBS's own stream start once
Rodney has reported one, else the instant the log opened. A mark's window
is the log's stored `window` (`stream.markBackMs` 60 s back,
`stream.markForwardMs` 15 s forward) around its instant, on both clocks,
clamped at zero. `rodney mark` / `rodney cut` are legal while the log is
open and the phase is not offline (Starting, Live, Away, Ending), and
refuse `not-on-air` otherwise. A labeled mark's line names the label; `,
in "…"` names the `rodney segment` topic when one is set.

⭐ **OBS is reported, never asked** (D3). OBS runs on the streamer's
machine, so Rodney's `ObsLink` holds one obs-websocket connection
(`VITE_OBS_WS_URL`), polls `GetRecordStatus` and `GetStreamStatus` every
5 s, and sends `obs-status { recording, recordMs, streaming, streamMs }`
on the overlay socket at open, on change and every 10 s — only once both of
a poll's answers are in (D19). The body (`noteObs`) keeps the last report
and turns it into anchors (`receivedAt − recordMs`). A report older than
30 s is no report, and the two absences are told apart because the
streamer is told them apart: a fresh report that is not recording (*OBS
isn't recording*) and no fresh report at all (*Rodney isn't connected to
OBS*). Without `VITE_OBS_WS_URL` a mark has no recording time — the
browser-source API has no timecode.

⭐ **Signals** (D5) are marks the broadcast writes itself, while its
numbers poll runs (on air). Two `SignalWatch`es per streamer: its **own
chat** (the relayed lines on its program's channels) and the realm's
**in-game reactions** (the rise in each act's emote counts from
`ReactionScopeDeltaEvent` — reactions are world-public, so every on-air
streamer's watch hears every one). A watch fires when the last window's
count is at least `stream.signalFactor` (3) × the running per-window rate
since the broadcast opened (the current window excluded) and at least
`stream.signalFloor` (5); with less than one full window of history there
is no baseline and no signal. ⭐ **The gap is the log's**: a signal never
lands within `stream.signalGapMs` (2 min) of another signal or of a human
mark — it is skipped; a human mark is never skipped.
`stream.signalWindowMs` is 60 s. All are Tier B grain values the soak
judges. The log names a chat signal *(signal: chat ×3)* (or *— N lines*
against a zero rate) and a reaction signal by its top emote
(*(signal: reactions — 41 laughs)*).

`rodney log` prints both clocks, the kind, the label and the window; the
heading's wall time is in the program's calendar zone, else UTC
(`getBroadcastZone()`). The **tally** (`players`, `follows`, `subs`) rides
the log and the show; `countForBroadcast` bumps it and re-emits the show.

## The crawl — chosen and aged by the server

⭐ The lower third's crawl is the server's (D6): Rodney asks for each pass
(`crawl-next`) and plays it; `StreamApi.nextCrawlPass` gathers the
sources and asks the app's transient `Crawl` (`passCrawl`) for the pass,
sent as `stream-event kind:'crawl' { lines: [{ source, text }] }` to the
ONE socket that asked. *Why the server:* `rodney ticker` must list what
the crawl carries, and a reload or a second browser source must not
forget. The memory is the process's — a restart may repeat a standing line
inside the window.

- **Sources, in order:** `own` · `preset` · `arrivals` · `people` ·
  `follows` · `work` · `court` · `polls` · `verdict` · `door`. Every line's
  words are a reason row (`ticker-welcome`, `ticker-people`, `ticker-work`,
  `ticker-court`, `ticker-poll`, `ticker-follow`, `ticker-follows`,
  `ticker-door`; the verdict is the court's own line).
- **Three lifetimes.** The streamer's own and preset lines lead every pass
  and the door line closes every pass — the only lines that return inside
  the window. A **standing** line (people, work, court, an open poll) is
  gathered fresh each pass while true and, once shown, sits out
  `stream.tickerWindowMs` (10 min). An **event** line (a welcome, a
  verdict, a follow) is offered once, shows once, or leaves unshown after
  one window. A pass with nothing fresh carries the streamer's lines and
  the door — less, never padded.
- **Follows** waiting at a pass leave as ONE line (*"BlueHeron and 4 others
  are following — the lounge is open: panterasbox.com"*); a linked
  follower is named by character, an unlinked one by platform name.
- **People and work read one authored reference**, `defaultStartLocation`
  (D21), looked up resident only — never loaded or landed: people is the
  count of online bodies whose covering Locality is the place's; work is
  the open gigs on the `JobBoard`s standing in its resident rooms. A place
  not resident, or a source with nothing true, gives no line.
- **The streamer's lines** steer through one method, `steerTicker('put' |
  'clear', line?)` (D20), held in the persisted `streamTicker`. A line put
  off air waits for the next broadcast; a pass off air carries none.
  `rodney ticker --preset <name>` reads `/platform/ticker-presets/<name>`;
  an unknown one is refused with the list (ordered by the rows' `order`,
  then name — D22). `rodney ticker` lists the candidates unaged
  (`StreamApi.tickerListing`, plus `crawlWaiting`).

## The first-ever arrival and the goal

`PlayerMixin.announceFirstArrival` calls `StreamApi.noteArrival` (D7), which
hashes each provider identity the account holds (`google:<id>`,
`twitch:<id>`, `kick:<id>`): if any has a `stream-arrival` document the
arrival is **re-told** (a second character, a returning player, a
restart) and nothing happens; else it files one document per identity
(*why the identity:* the provider's subject id is the only key that
survives the nightly wipe). Then, on each on-air host: the welcome line
(`ticker-welcome`, *— straight from the stream* only when the connection
came in by the show's door) and the tally's `players` — for every
first-ever arrival, door or not (D23) — and, only for an arrival by the
door, the `arrival` alert (its words say *arrived from the stream*; D37).
`Events.PlayerFirstArrival` retired with it.

**The conversion goal** (D8) is a `lower-third-panel` row with `when:
goal`, `metric: stream-arrivals-month` and `target` (the shipped
`conversion` row: 25). The count is a **key range, never a stored
counter**: `findByKey('stream-arrival', 'streamAt', {min, max})` over the
calendar month in the zone of the host's program calendar (UTC when it has
none) — so the month turns by itself and last month's rows remain. Only an
arrival by the door carries `streamAt`, and only on the account's first
identity, so an account counts once (D24). `StreamLogic` caches the count
per `<zone>|<YYYY-MM>`; a door arrival bumps the cached months and calls
`republishShow` on every resident host running a program, so the feed
re-reads `StreamApi.goalMetrics` and sends `metrics:
{ 'stream-arrivals-month': { value, period } }` (D25). A metric not yet
read is absent and its panel does not show; the goal is read only while
the host is resident. The community panel sits out while its tally counts
nobody (D26).

## Alerts

⭐ **Worded by the server, queued by the app, played by Rodney** (D9,
D27). An alert kind is one `alert-preset` row at
`/platform/alert-presets/<kind>` (`sub`, `gift`, `bits`, `raid`, `member`,
`superchat`, `arrival`, `verdict`, `tip`): its **brand** (`saxonberg` the
world · `panteras-box` the community · `bobalu` the person), its
**animation** (`seal`, `hex`, `seal-coin`, `hex-coin`, `nameplate`), its
`seconds`, and a **linked** form (the character is named) and an
**unlinked** one (the platform name, the mark in outline, and the door:
*Link your <platform> at panterasbox.com and the realm will know your
name*). `tip`, `arrival` and `verdict` are always a character's and have
no unlinked form; a `raid`'s two forms are the same words (it names its
channel). Words are Liquid over `name`, `platform`, `count`, `months`,
`line` (a resub is `sub` with `months`, shown past month 1).

1. A source raises an unworded `AlertDraft` on the host:
   `raiseAlert(draft, burstKey?)` admits it to the transient `AlertQueue`.
2. **The hold:** while `streamAlertsHeld` (`rodney alert --off`), nothing
   leaves and what would have left waits in order; `--on` releases it.
   `goOffline` ends the hold and drops what waited.
3. **The burst:** gifts sharing a burst key (one gifter, one platform)
   inside `stream.alertBurstMs` (10 s) of the first leave as ONE alert with
   their counts summed; an alert admitted behind an open burst waits, so
   order holds. The close is booked with `ScheduleApi`.
4. What leaves is chained through `StreamApi.playAlert(playerId, draft,
   count)` (gated to the calling app's host's player), where `StreamLogic` reads the
   preset by path, renders the form's words and emits `Events.StreamAlert`
   — `StreamLogic` is its only emitter, so nothing forges an alert onto an
   overlay. The feed sends `stream-event kind:'alert'` to **that
   streamer's** overlay sockets only.
5. Rodney plays alerts in order, one at a time, over the rotation, then the
   rotation resumes (`AlertStage`).

**Sources:** a platform's support event (§ Support from the platforms);
the first-ever arrival; a **verdict** of the realm's court (the court's
line as the words); a **tip** — `TipController`, after either route
succeeds, calls `StreamApi.noteTip` (gated to the tip verb), which raises
`tip` when the recipient is a resident host whose phase is not offline,
naming the character who tipped as the room saw it — never the account's Compact character (D62: an alt is never linked to its account on stream). `rodney alert <kind>
[--unlinked]` raises a **rehearsal** (*Rehearsal* where the name goes).
⭐ An unlinked name is outside text on screen: platform intake asks it of
the host's relay filter (`ModerationApi.admitExternal`) **once per event**,
never once per host, and one answer serves the burst window — the filter
counts each ask against the supporter's chat allowance, so eight gifts
asking the same name tripped its repeat rule (D41). A refused name drops
the alert with a warning (D29). ⚠ `playAlert` reads its preset through a
module-private read, never `this.alertPreset` — that member is gated to
`StreamApi`, and the logic calling its own gated sibling is refused (D41).

⚠ Every support event enters through `StreamApi.dispatchSupport`, the Twitch follower diff included: the poll runs
under a `ScheduleApi` root, and only the logic's own frame may ask the filter (D42).

**The log's recording times** (D39): the opening chapter is recorded at
`rodney start`, usually before Rodney has reported the recording; the first
fresh report naming one gives every chapter without a recording time that
fell inside it its time. A mark or a cut keeps what it was told at the press.

**Ticker presets** are pack-authored rows: only a typed `rodney ticker
<line>` is asked of the streamer's expression filter, never a preset's words
(D40).

**Sounds** (D12, D30) are files beside Rodney,
`packages/rodney/public/media/sound/*.ogg`, with `SOURCES.yaml` recording
each file's license, source, author, sha256 and the exact `ffmpeg`
commands that synthesized it (all ten are original, CC0). A preset names a
sound by media key (`sound/verdict.ogg`), resolved against
`VITE_MEDIA_BASE_URL`; a Rodney test holds the manifest to the files.
⚠ Not an `illustration` document: that is generation provenance with no license field.

## Support from the platforms

Each relay reader normalizes a platform's support event to
`NormalizedSupport { channelKey, kind, supporterId, supporterDisplay,
count?, months? }` and calls `StreamApi.dispatchSupport` (D10) — beside
`dispatchInbound` (chat), never through it: support is neither moderated
nor relayed. The per-platform mapping is
[streaming.md](./streaming.md)'s § Support events. The logic finds the
relay channel by key and the **resident hosts on air whose program feeds
name that channel** (D31) — off air, support is nobody's news. It resolves
the link (`linkedAccountOf` → the account's Compact character, by
`CompactApi.publicFaceOf`), counts the tally (subs, memberships and each
gift, follows) and raises the alert; a **follow** is a crawl line and a
count, never an alert. A raid always names its channel. An event with no
supporter id or name (an anonymous gifter) is dropped with a warning — no
words exist for it (D31). Every unlinked name that goes on screen asks the
filter, follows included; a refused follow still counts (D32). Build 0b
adds money at `dispatchSupport`.

## After the show — the clips

The owner's clip tooling, `tools/clips` (Python, `ffmpeg`), runs on the
owner's machine (D11): it reads the log over `GET /api/stream/log` with the
control token, finds the night's OBS recording, cuts every mark into a
horizontal clip and a 9:16 Short candidate, writes the VOD with every cut
removed (each cut widened outward to keyframes) and the chapters on the
cut timeline, and with `--upload` sends the VOD and the clips to YouTube
as **private** drafts under its own `youtube.upload` grant — the uncut
recording never leaves the machine. `/showpost` ranks the cut list from
the log (human marks first, then signals). The owner's setup (`clips.env`,
the OBS websocket, the Google desktop client, the AWS topology) is
[packages/rodney/docs/obs-setup.md](../../packages/rodney/docs/obs-setup.md).

## The program — who may run a stream

⭐ **Nobody is *the* streamer; the unit is the program.** A program is a
document at `/platform/programs/<name>` (kind `program`): a short name
(first come, never changes), a title, an **owner** — a titled path whose
pen edits it (a player's own home, or an institution's branch with
`--owner`) — a calendar of when it airs, and its feeds. **The pen is the document
store's own write gate, `DocumentApi.mayWrite`** (own `/home/<key>/`
first, else `AccessApi.canAtPath`) asked of `<owner>/programs/<name>`.

A **feed is proven at attach**, never typed: `program channel <name>
<carrier>` reads the attacher's OWN linked account — the Twitch link's
login, the Kick link's slug, or the YouTube link's channel after *Link
YouTube* — and records who proved it. A program with no feed is still a
program.

`program run <name>` puts the giver's stream in its chair (`runner`;
`streamProgram` on the giver's Rodney). **`requiresProgram`** then gates `rodney`:
the stream runs a program and the giver still holds its pen. A second
broadcaster is a second program — no group, no env, no code.

## The `rodney` and `program` verbs

`rodney` drives the overlay (named for what it drives — stream arrival
D22; it was `stream`): `start [in <dur>]` · `live` · `away <reason>
[<dur>]` / `away <dur>` · `back` · `end` · `off` · `segment <title>` ·
`agenda <a, b, …>` / `agenda clear` · `next` · `token [--control]` ·
`pin <panel>` · `skip <panel>` · `unpin` (the lower third, flat — the
`stream-rotation` verb is gone) · `mark [label…]` · `cut [label…]` ·
`log [--last]` · `ticker` / `ticker <line…>` / `ticker --preset <name>` /
`ticker --clear` · `alert <kind> [--unlinked]` / `alert --off` /
`alert --on` (the broadcast build). `next` and `live` also name the
chapter they record. One controller per subcommand; the new ones answer
refusals through reason rows (`not-on-air`, `not-on-air-log`,
`no-broadcast-log`, `no-such-alert`, `no-ticker-preset`). Bare
`rodney` prints the phase and opens the controls card. Shipped reasons:
`bathroom` 5m, `food` 15m, `water` 3m, `privacy` (no timer, ever),
`technical` (no timer), `generic` (what a bare duration means).

`program`: `create <name> [--title …] [--owner <path>]` · `retitle` ·
`channel <name> <carrier>` / `--clear` · `run <name>` · `about <name>`.
Bare `program` shows the program your stream runs. When it airs is the
`calendar` verb's, as the program (below).

⭐ **Neither verb is on the body.** They are afforded by the **Rodney
app** on your line (`apps install rodney` — an installed app's verbs sit on
your command line and run while a carrier shows the line, see
[exchange.md](./exchange.md)), and reached also from a **broadcast desk**
(`peers`) — but the desk only REACHES an installed Rodney (the owner's G1):
it is where you steer when your phone is dead, and `requiresRodney` refuses
a person with no app there as anywhere. Hallett's booth, off the University Avenue crossing in
Terminus, has the desk and an **on-air sign** whose light is DERIVED —
lit while anyone in the booth runs a Rodney that is on air — never switched
(`OnAirSign` overrides `getEmittedFlux` and `getLong`). The testbed hut has
both.

## When it airs — the program's calendar

⭐ **A program keeps the one calendar** (front-page-sources W8 —
[calendar.md](./calendar.md)); there is no slot field and no `program
schedule`. When it airs is a **wall-clock** entry on it, written with
the calendar verb as the program:

```
calendar add 2027-01-02 10:00 The Cafe Hour --zone America/Los_Angeles --every week --as /platform/programs/cafe-hour
```

— *back on January 2nd, weekly* is ONE entry: `every: 'week'` repeats on
the weekday of its `on` date, starting on it, so a break is simply the
weeks before `on` (the retired `returnsOn`). The entries ride the program's
own record (`ProgramData.calendar`, written by `StreamLogic` through
`DocumentApi.saveProgram`); writing is the program's pen (`heldProgram`,
`not-your-program`), reading is anyone's (`StreamApi.programCalendar`).
The words are judged by the `Agenda` inside `StreamLogic.amendProgram`
(`ProgramPatch.calendar`, one `CalendarChange`); each bad part is its own
row (`calendar-needs-date`, `bad-date`, `bad-time`, `bad-time-zone`,
`time-needs-zone`, `calendar-needs-label`, `calendar-no-such-entry`).

`Program.nextShowAt(nowMs)` is the calendar's soonest occurrence
(`Agenda.nextOccurrenceAfter`) — at the instant it is still that show, a
second later a weekly one rolls a week; DST keeps the wall time.
`scheduleInWords(nowMs)` is that entry in the host's zone (*Saturdays at
10:00 America/Los_Angeles, from 2027-01-02*). The listing carries
`schedule` and `nextShowAt`; `StreamApi.comingUp(nowMs, limit)` answers
the featured program's coming occurrences as *Coming up* rows, which the
front route merges with the publishers' — the sign-in panel's *Next broadcast* and
its *Coming up* row are one derived instant, formatted by one client
function. In-game `program about` prints the entry in the host's zone and
the next show in UTC, labeled.

## The front page's show

`stream.featuredProgram` (Tier B setting, `config stream.featuredProgram
<name>`) names the program the anonymous `GET /api/front` answers with,
unless a link named one (`?watch=<name>&carrier=<c>`). The answer carries
the title, live flag, `schedule`/`nextShowAt`, the PROVEN feeds only, and
⭐ the **host line**: `Program.hostPlayerId()` (the player whose home owns
it — `/home/<playerId>` exactly — else the runner, else none) →
`CompactApi.publicFaceOf` → `{ name }`, the account's Compact
character's name and nothing else — the seat is the masthead's
(governance.md § The Compact character). The tile prints the host, never `ownerName`; no credential is
in the shape. Nothing is shown when no program is named or featured.

## The client and the overlay

The client (W4/W5): the `stream` card (`StreamControls`), redaction, type
at 140% on air, the relay chat hidden on air, the foreground report
(`stream.foreground` on visibility/focus), `?from=stream` carried onto the
socket, **Link YouTube**, **Link Twitch** and **Link Kick** in Settings
for **every** account (a streamer's Link Twitch also asks for the follower
read — [streaming.md](./streaming.md)), and pop-out — see
[client-shell.md](./client-shell.md). Rodney reads the feed, maps phases
to OBS scenes by its own rules table, holds its scene when the feed
drops, and renders the panel rows. Since the broadcast build it also
reports OBS (`ObsLink`, `src/obs.ts`), plays the crawl one server pass at a
time (asking `crawl-next` as each pass leaves — the looping joined string
is gone), queues and plays alerts one at a time over the rotation
(`useAlerts` + `AlertStage`, the sounds resolved against
`VITE_MEDIA_BASE_URL`, default its own `/media/`), and renders a goal row
by its `when` (`GoalPanel`; the community panel's goal bar is gone)
(`packages/rodney/README.md`, `docs/obs-setup.md`).

## Cross-references

- [document-store.md](./document-store.md) — the `program` kind and its
  filing transport; `DocumentApi.mayWrite`, the pen.
- [aether-devices.md](./aether-devices.md) — the Rodney app, and how an
  installed app lends its verbs.
- [connection.md](./connection.md) — the WS upgrade path the broadcast
  principal short-circuits.
- [comms.md](./comms.md) — the in-world `broadcast` ESP verb (the
  distinct concept this subsystem is *not*).
- [response-envelope.md](./response-envelope.md) — the `Envelope` wire
  union `StreamStateEnvelope`, `StreamEventEnvelope` and
  `ControlResultEnvelope` join.
- [streaming.md](./streaming.md) — the relay transports, the YouTube
  step-up the overlay's chat reads through, and the support events each
  platform sends.
- [court.md](./court.md) — the verdict line the crawl and the `verdict`
  alert carry.
- [employment.md](./employment.md) — tips (the `tip` alert's source).

## History

- **Phase 1 (broadcast feed)** — `StreamState` + `StreamStateEnvelope`
  + `?broadcast=` auth + `BroadcastFeed` + `requiresStreamer`/`streamers`
  + the `stream` verb. saxonberg `feature/broadcast-feed` (commit
  `532725ce`, MR !72). The overlay side shipped in `pbox-stream`
  `feature/phase-1-broadcast`.
- **broadcast-ready (2026-11)** — the stream moves onto the streamer's
  body (`BroadcastMixin`, five phases, reasons and panels as rows,
  durable), per-streamer tokens and feeds, the control door for pblive,
  redaction and the on-air marker, the YouTube step-up, the controls card
  and pop-out, Rodney on the real feed. `StreamState` retired.
  saxonberg `build/rodney`, MR !556 (`origin/master...build/rodney`);
  pblive `!1` and pblive-streamdeck `!1` in their own repos. What is
  left lives on [broadcast-ready-slate](../slates/platform/broadcast-ready-slate.md).
  Drive record: the wire drive `packages/wire/tests/broadcast-ready.wire.test.ts`
  14/14 on a standing world, the browser walk `e2e/tests/broadcast-ready-walk.spec.ts`
  2/2. The drive found two defects — the agenda split on `;` (the shell's
  command separator; it splits on commas now) and an overlay snapshot that
  waited on the panel listing (it is sent at once now). Unproven on the wire,
  left to the owner's rehearsal: the Elgato cut, real Twitch/YouTube chat,
  OBS scene switching, a real process restart.
- **Stream arrival (2026-11-24, MR !655)** — the unit became the
  **program** (a document, owned through the pen, feeds proven at attach);
  `stream` → **`rodney`** + **`program`**; `requiresStreamer`, the
  `streamers` group, `stream-rotation`, `stream channel` and the five env
  names retired; the verbs moved off the body onto the Broadcast app (now Rodney) and
  the broadcast desk; Hallett's booth and its derived on-air sign;
  `stream.featuredProgram` + `GET /api/front`. Drive:
  `packages/wire/tests/stream-arrival.wire.test.ts`.
- **The court build (2026-12, `b5b5623187`)** — the `court-day` and `poll`
  lower-third rows, `StreamShow.court`/`.polls`, `stream-event kind:'verdict'`,
  the three events; Rodney gained a test runner (`vitest` + `jsdom`). See
  [court.md](./court.md) § The overlay.
- **The broadcast build (2026-12, `build/broadcast`)** — the broadcast log
  (`BroadcastRecordMixin`, `rodney mark|cut|log`, chapters at `live` and
  `next`, signals, `obs-status` + Rodney's `ObsLink`, `GET /api/stream/log`),
  the crawl chosen and aged by the server (`crawl-next`, `rodney ticker`,
  the four ticker presets), the first-ever arrival as a `stream-arrival`
  document and the conversion goal as a key range, alerts in three brands
  (nine presets, `rodney alert`, the hold and the burst, ten synthesized
  sounds), support intake from Twitch, Kick and YouTube, the three links in
  Settings for everyone, and `tools/clips`. Retired: `StreamNewPlayerEnvelope`,
  `StreamVerdictEnvelope`, `Events.PlayerFirstArrival`, Rodney's looping
  crawl and the community goal bar. Plan:
  `docs/plans/broadcast-plan.md` (D1–D62, retired at the sweep; read it at `2e37e9b92e`). Drive:
  `packages/wire/tests/broadcast.dirty.wire.test.ts`; walk:
  `e2e/tests/broadcast-walk.spec.ts`.
- **Rodney is an app (2026-12-06, broadcast review, `f68b840503..8efdb24d4f`)** —
  the Broadcast app was renamed **Rodney** (`RodneyApp`, row
  `/platform/idea/app/rodney`; `BroadcastApp` gone, no alias), and the stream
  moved off the body onto it: `BroadcastMixin` and `BroadcastRecordMixin` left
  Avatar and `PrimaryAvatar` (about forty members and twelve fields) and compose
  on the app; the line keeps an app's persistent fields in its apps slice; the
  two gates re-keyed on the calling app's host's player; `requiresRodney`; the
  desk only reaches an installed Rodney; uninstall refused on air, and off air it
  revokes both tokens (`App.releaseForUninstall`, `StreamApi.revokeToken`).
  Every transcript line unchanged. Plan: broadcast-plan § W7 (D45–D60, retired).
