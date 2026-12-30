# Streaming — the unified livestream tuning surface

One platform-agnostic surface for **tuning into a livestream** — any live
broadcast on **Twitch, YouTube, or Kick** — and consuming it inside the
cockpit: **watch** its video in the focal embed, **follow** its chat in the
aggregated chat card, and (Twitch this cycle) **post** to that chat under
your own linked identity. The streamer is named by an argument string (a
URL, a handle + a platform opt, or an in-game character), resolved lazily
into a runtime `StreamerTarget` — **nothing is persisted**.

This subsystem unifies three formerly-separate surfaces: the shipped
**Twitch chat relay** (folded in here — see the superseded banner atop
[twitch-relay.md](./twitch-relay.md)), the **livestream-viewer video embed**
(was an operator-curated `broadcastSources` picker, now `watch`-driven —
[cockpit.md](./cockpit.md)), and **YouTube chat** (new,
read-only). The **player-facing surface is one code path**; only the
backend *transports* stay per-platform because the protocols genuinely
differ. **Kick** (read-only) joined as the third transport — the first
**inbound-webhook** transport (Kick pushes signed HTTP POSTs; there is no
outbound socket or poll) — alongside Kick becoming a co-equal **auth
provider** (a Kick `AccountLink`, login + link; see
[connection.md](./connection.md)).

It also extends the [broadcast overlay](./livestream.md): the single overlay
owner's OWN active-stream chat (both platforms) is forwarded onto the
`BroadcastFeed` while live.

## The two verbs — `watch` (single) vs `tune` (multi)

Two top-level verbs in the `content/platform/cmd/stream/` category (beside the
overlay-owner `stream` verb), because the cardinalities are a genuine
semantic difference:

- **`watch <target>`** — the focal **video** embed (cardinality **1**). Sets
  the server-authoritative per-viewer `cockpit.watch` clientState; a second
  `watch` swaps it; `watch off` clears it. `watch` also **implies** `tune`
  (watching a stream pulls its chat in).
- **`tune <target>`** — **chat** follow (cardinality **N**). Follows a
  streamer's chat into the aggregated card; many at once, interleaved with
  per-line provenance. `tune <target> <message>` posts (Twitch, linked
  account). `tune off <target>` stops; bare `tune` lists; `tune
  list`/`who`/`history` behave platform-agnostically.

Both live at `platform/idea/cmd/stream/` over one `StreamApi`: `watch`'s
controllers over `WatchControllerBase` (`WatchHorizon`/`WatchOff` for the
subcommands; `WatchStream` and `WatchOn` for the two shapes `watch <target>`
and `watch <target> on <screen>`, each its own view — controller-liquidity
W7a), and `tune`'s one controller per subcommand over `TuneControllerBase`
(`TuneOff`/`TuneList`/`TuneWho`/`TuneHistory`; bare `tune` is `TuneList`), and
two more shapes of the verb, each its own view — `tune <target>`
(`TuneFollowController`) and `tune <target> <message>` (`TunePostController`;
controller-liquidity W7a).

## The target grammar — opt, not prefix

`StreamerTarget.parse` (`lib/streaming/StreamerTarget.ts`) is **pure, total,
and unit-tested** — no network / DB. It classifies `arg` + the mutually-
exclusive `--twitch` / `--youtube` / `--kick` boolean opts into a
`ParsedTarget`:

1. **URL** — `twitch.tv/shroud`, `youtu.be/…`, `youtube.com/@handle` /
   `watch?v=…` / `live/…` / `channel/UC…`, `kick.com/<slug>` (slug-only —
   video/clip URL forms are out of scope). Platform + identifier parsed
   from the URL; a **conflicting** platform opt → `url-opt-conflict`
   reject.
2. **Bare handle + opt** — `shroud --twitch`, `mkbhd --youtube`,
   `xqc --kick` (slugs lowercased). A bare handle with **no** opt and
   **multiple** opts are rejects (`ambiguous-handle`). No
   `platform:handle` prefixed strings — the platform rides in the URL or
   the opt, never smuggled into the arg.
3. **Character / MQL** — `tune alice`, `tune @alice` (no opt). Resolved
   **Twitch-first, Kick-fallback**: the account's Twitch link's `handle`
   (the login), else its Kick link's (the slug) (a character linked to both resolves
   Twitch — the two-way platform; deterministic). `unlinked` only when
   neither link exists. A `@`-seed with `--youtube` is a
   `character-youtube` reject (a deferred non-goal).

`StreamerTarget.classifyYoutubeRef` (also pure) sub-classifies a YouTube
identifier into `videoId` / `channelId` / `handle` — the shared branch point
for both the `watch` embed shape and the chat resolve.

The **resolved** `StreamerTarget` value (`{platform, key, handle,
character?}`) is produced by `StreamLogic` (the async resolver — the network
/ DB half); `key` is the transport's stable channel key (Twitch/Kick
broadcasterId / YouTube liveChatId).

## Module layout (CLAUDE.md taxonomy)

| Piece | Where | Role |
|---|---|---|
| `StreamerTarget` | `lib/streaming/StreamerTarget.ts` | Named value-object + the pure parser/classifier. Backend-free. |
| `StreamRelay` | `obj/StreamRelay.ts` (`/platform/idea/StreamRelay`) | In-memory `Idea` singleton — the channel table + caches. Pure mudlib (EventApi.emit only, no backend import). |
| `StreamLogic` | `platform/idea/api/StreamLogic.ts` (`/platform/idea/api/stream`) | Gated logic singleton (`FromModule('/api/stream#StreamApi')`). The async resolver + the Api→backend bridge. |
| `StreamApi` | `api/stream.ts` | Thin forwarding facade + the call-shape types. `decorateApiClass`. |
| `TwitchClient` / `TwitchRelayReader` | `backend/` | Twitch transport (EventSub multiplex + Helix). |
| `YoutubeClient` / `YoutubeRelayReader` | `backend/` | YouTube transport (per-`liveChatId` read). |
| `KickClient` / `KickRelayReader` | `backend/` | Kick transport (app-token subscriptions; inbound via the webhook). |
| `KickWebhookVerifier` / `KickWebhookRoutes` | `backend/` | The signed-inbound receiver (see below). |
| `tune` / `watch` | `content/platform/cmd/stream/*.yaml` + `platform/idea/cmd/stream/*Controller.ts` | The verbs. |

There is **no** `mud/api/youtube.ts` / `YoutubeLogic` (nor a kick
sibling) — the surface is unified on `StreamApi`; only the *transport* is
per-platform.

## The relay state — `StreamRelay`

Player-initiated, memory-resident, lazy (no registry collection; evaporates
on reboot). The channel table is keyed by a composite
`channelKey(service, key)` so Twitch + YouTube + Kick channels coexist in one table
read by the platform-agnostic `list`/`who`/`history`. Each entry carries its
`service` + display `handle`. Mutators (`addTuned` / `removeTuned` /
`dropPlayer` / `dropChannel`) return the presence **edges** (0→1 / 1→0); the
`StreamLogic` bridge reads the edges and drives the right backend reader's
subscribe/unsubscribe. Delivery reuses the lone `onMessage`
chokepoint (external speakers have no `Stuff` actor, so not `.scene`) on the
`world.<service>.message` topic — subscription-gated, not implant-gated.

`deliver` also emits `Events.RelayMessage` per line (the overlay-forwarding
seam — see below). An **overlay sentinel** (`overlay:<playerId>`, one per
streamer whose overlay is open — `relay.overlaySentinelFor(pid)`) is
`addTuned`-able to a channel so a reader opens with no real player tuned; it
counts toward the presence edge but is guarded out of `whoTuned` /
`tunedChannelsFor` (`relay.isOverlaySentinel`).

## The transports (per-platform, behind the unified Api)

**Twitch** — `TwitchClient` holds **one** EventSub websocket session and
multiplexes N `channel.chat.message` subscriptions over it; `TwitchRelayReader`
is the presence-gated subscribe/unsubscribe worker + Helix login→id resolve +
Send Chat Message (outbound). One operator reader account
(`TWITCH_READER_USER_ID`, `user:read:chat`) reads any public channel. The
three-case `RelaySpeaker` identity bridge (in-game egress mirror, which
carries the name it prints and no body id /
external-unlinked / external-linked persona-on-hover), echo-suppress, and the
token-bucket throttle all live here (the Twitch relay's grandfathered dials).

⭐ Outbound is a **stateless** call — one Helix *Send Chat Message* POST
under the player's own linked token (`sender_id` = their Twitch user id;
no moderator or bot scope needed) — and receive is **one** shared reader.
That "many out, one in" shape is why the relay is tractable at all: the
earlier panterasbot attempt held one persistent authenticated IRC
`ChatClient` per user and never stabilized. Never reintroduce a per-user
socket.

**YouTube (read-only)** — no multiplexed session; each `liveChatId` is its
own long-lived read. `YoutubeClient` (`backend/`) owns:

- **Reader auth** — a single operator reader account via env
  (`YOUTUBE_READER_CLIENT_ID` / `_SECRET` / `_REFRESH_TOKEN`), refreshed
  against Google's token endpoint. **No account link, no per-player
  tokens** (posting is deferred), and **no separate `YOUTUBE_API_KEY`** — the
  reader token covers both chat reads and the `channels.list` resolve.
- **Resolution** — `@handle` → channelId (`channels.list?forHandle`, 1 quota
  unit, **memoized** — the single home consumed by both `tune` and `watch`);
  channel/video → the current live broadcast's `activeLiveChatId`
  (`search.list?eventType=live` → `videos.list?part=liveStreamingDetails`).
- **Streaming** — the `list`-poll path (wired day one behind the transport
  seam; `streamList` is a later optimization) at the server's
  `pollingIntervalMillis` (floor `youtube.pollIntervalMs`), delivering each
  line + the stream-end signal through the injected transport (tests drive
  synthetic chat).

`YoutubeRelayReader` is the presence-gated per-`liveChatId` reader:
`isConfigured`, `resolveChannelId` (the `watch` embed path), `resolveChannel`
(→ live `activeLiveChatId`, **live-only** — `not-live` reject),
`subscribe`/`unsubscribe`, and **stream-end auto-untune**: when the read
ends, `StreamApi.dropChannel('youtube', liveChatId)` drops the relay entry
and notices the tuned players ("the stream ended").

### YouTube boundaries this cycle

- **Read-only.** `tune … --youtube <message>` → `read-only` reject. Outbound
  posting (`youtube.force-ssl`, per-player Google OAuth, the quota
  accountant) is deferred; the CLI reserves the shape.
- **Character → YouTube in chat** is still deferred: `resolveSpeaker` keeps
  its YouTube exclusion, so a YouTube chatter always speaks as
  external-unlinked. (A YouTube *supporter* does resolve to a character for
  an alert — § Support events — through the account's YouTube link.)
- **Live-only bind**; a *new* broadcast on an already-tuned channel means
  re-tuning (viewer auto-rebind deferred; the overlay owner gets a slow
  live-status poll instead).
- **Dials are `youtube.*` AppSettings** (historyCap, reconnectBackoffMs,
  pollIntervalMs, overlayPollIntervalMs) — not hardcoded constants.

### Kick (read-only, the webhook transport)

The third transport inverts the shape: Kick's official API delivers chat
as **event subscriptions pushed to a registered public HTTPS webhook** —
the first inbound receiver in the streaming stack. Pieces:

- **`KickClient`** (`backend/`) — the outbound half: the **app access
  token** (client-credentials grant, cached; Kick allows app-token
  subscriptions with an explicit `broadcaster_user_id`, so the read path
  needs **no user token at all**), slug → broadcaster-id resolve
  (`GET /channels?slug=`, TTL-cached via `kick.resolveCacheTtlMs`),
  subscription create/delete — `createSubscriptions` asks for chat
  (`chat.message.sent`) and the four support events in ONE call and keeps
  every id (broadcast D34) — and the webhook public-key fetch.
- **`KickWebhookRoutes`** (`POST /webhooks/kick`) — mounts in
  `Server.setupMiddleware` **before the global body parser and before
  session/passport**: signature verification needs the byte-exact raw
  body (`express.json()` consumes the stream irrecoverably), and the
  early mount makes the route structurally session-free. Route-local
  `express.raw`; 404 when the transport is unconfigured (dormant, no
  info leak).
- **`KickWebhookVerifier`** — verification precedes ALL parsing:
  header presence → **RSA-PKCS1v15/SHA256** over the period-joined
  `messageId.timestamp.rawBody` against Kick's published public key
  (`GET /public-key`, cached, ONE re-fetch-and-retry on failure — the
  key-rotation hedge) → replay window (`kick.replayWindowSec`, both
  skews) → **ULID dedup ring** (`kick.dedupTtlSec` / `kick.dedupMaxSize`
  — Kick delivers at-least-once). `duplicate` is acked 200 (acking stops
  retries) but never re-dispatched; everything else non-ok → 401 + a
  warn carrying only the reason + messageId (never the body or
  signature).
- **`KickRelayReader`** — the presence-gated subscription worker:
  create on the relay's 0→1 tuned-player edge, delete on 1→0, over a
  memory-only `broadcasterId → subscriptionId` map (a crashed process
  can orphan a subscription on Kick's side — harmless, deliveries for
  un-tuned channels drop at the relay's channel-key miss; a boot-time
  reconciliation sweep is a named deferred seam). `KickWebhookRoutes`
  hands every verified delivery to `KickRelayReader.handleWebhook`: a chat
  line is normalized → `StreamApi.dispatchInbound('kick', …)`, a support
  event → `StreamApi.dispatchSupport` (§ Support events), anything else
  dropped.

**Binding is persistent, Twitch-style** — no live-only bind, no
stream-end auto-untune (Kick chatrooms outlive broadcasts; the embed
renders offline channels). Kick boundaries this cycle: **read-only**
(`tune … --kick <message>` → `read-only` reject; posting = the phase-2
`kick-reauth` + `chat:write` seam), and local dev runs
**transport-dormant** (`isConfigured` gates on `KICK_CLIENT_ID` /
`KICK_CLIENT_SECRET` / `KICK_WEBHOOK_URL`; the verifier + route are
keypair-unit-tested, so no dev tunnel is needed).

## The `watch` embed

`watch` writes `cockpit.watch` (`WatchTarget | null`, transient clientState)
and pushes it; the client mirrors it and plays it in **the one** sandboxed
iframe it has — the `StreamPlayer` mounted above every screen, which follows
whatever slot a layout registers (stream arrival; see
[client-shell.md](./client-shell.md)) — no picker, the verb is the control.
⭐ Every page load starts **muted**; a NEW target the player types unmutes,
and the arrival's own target (the stream they came from) stays as it was. Most forms resolve with **no external
call** (Twitch handle, Kick slug — `player.kick.com/<slug>`, muted
autoplay, renders offline channels gracefully — YouTube URL / videoId /
`UC…` channelId), so watching works even when the chat relay is
unconfigured. A bare YouTube **`@handle`**
resolves to a durable `{platform:'youtube', channelId}` via
`StreamApi.resolveYoutubeChannelId` (reusing the reader credential, memoized;
reader-unconfigured → reject-and-point at a URL) — rendered
`live_stream?channel=<channelId>` so it tracks the channel's live status.
Watching also best-effort delegates to `StreamApi.tune` (Twitch now; the
YouTube implied chat-tune resolves live-or-not through the same path). See
[cockpit.md](./cockpit.md) for the client half.

### A shared screen — `watch <target> on <screen>` (libations)

The same key, written by the **server for every viewer who can see a
display**. `watch <target> on <tv>` / `watch off on <tv>` take an `on`
object arg (`peers` scope, `requires: DisplayMixin`); `display.mayDrive(actor)`
decides who may (the remote in hand, the house's seat, or anyone in
reach — by the screen's `pairing`), and `display.show(source)` writes each
perceiving viewer's `cockpit.watch` with a `display: { stuffId, label }`
marker. Walk out of the room and `refreshViewer` clears it; the personal
`watch` (no marker) is untouched. On the client the only change is the
caption under the embed ("on <label> — whoever holds the remote switches
it off"); the iframe path is identical. See [display.md](./display.md).

## Identity / rendering

`RelaySpeaker.service` spans `'twitch' | 'youtube' | 'kick'`. Twitch and
Kick lines from a linked speaker render `external-linked` (handle default,
persona-on-hover via the reverse link → account walk); YouTube lines are `external`-only (no channel stored → no reverse
link this cycle). The client `relayTemplate` (parameterized by service —
Twitch-purple / YouTube-red / Kick-green glyph) renders
`speech.relay` (one topic; the platform rides `payload.service`);
message text is escaped plain text, never MML (untrusted external
input).

## Overlay chat forwarding (each streamer's own chat)

⭐ **Per streamer** (broadcast-ready D5/D15). A streamer's channels are the
**feeds of the program their stream runs** (`program run <name>`; each feed
proven from the attacher's own linked account at `program channel` — stream
arrival, 2026-11-24). There is no env seed any more: the `OVERLAY_*` names
retired. `BroadcastFeed` drives `StreamApi.setOverlayReading(playerId,
on)` on THAT streamer's 0→1 / 1→0 overlay-socket edge (and
`refreshOverlayReading` when their channels change or their body logs in),
which **sentinel-tunes** their channels under `overlay:<playerId>`. The relay
emits `Events.RelayMessage` per delivered line; the feed pushes a
**`RelayChatEnvelope`** only to the overlays of the streamer whose channel it
is (by handle — a viewer tuning a different channel never matches). The relay
stays mud-pure (event bus only); the render is Rodney. Full seam in
[livestream.md](./livestream.md).

### ⭐ YouTube under the streamer's own login (D12)

`search.list?eventType=live` costs ~100 quota units, most of a day's quota
for one channel. A streamer who opens **`/auth/google/youtube`** (the
*Link YouTube* button in settings) grants `youtube.readonly` with an offline
refresh token on the Google identity they already linked — a **scope
step-up on that sign-in, never a way to sign in**. ⭐ It is stored as the
account's own **YouTube link** (standing W6, D31): `provider: youtube`,
keyed by the channel the grant authorizes (`channels.list?mine=true`),
the refresh token encrypted at rest, purpose `broadcast`. A grant with no
channel stores nothing (`?youtube=no-channel`).
The overlay then finds their live chat with
`liveBroadcasts.list?broadcastStatus=active` — **one unit, no search** —
refreshed against the Google login app's client; the named channel's
`search.list` remains the fallback for a streamer who has not stepped up.
⚠ The Google OAuth client needs the YouTube Data API enabled and the consent
screen listing `youtube.readonly`; an unverified app is limited to its test
users (the founder is one).

### ⭐ Support events (broadcast D10, 2026-12)

Beside chat, each reader turns a platform's **support** into
`NormalizedSupport { channelKey, kind, supporterId, supporterDisplay,
count?, months? }` (`kind`: `sub` · `gift` · `bits` · `raid` · `member` ·
`superchat` · `follow`; `count` is gifts given or a raid's viewers) and
calls `StreamApi.dispatchSupport(service, n)` — never `dispatchInbound`:
support is neither moderated nor relayed. What it becomes on the overlay
(alerts, the follow crawl line, the tally) is
[livestream.md](./livestream.md)'s § Support from the platforms.

| platform | how it arrives | mapping |
|---|---|---|
| **Twitch** | a **fourth** chat subscription on the reader's one EventSub session, `channel.chat.notification` (the reader's own `user:read:chat`, no broadcaster grant — read from Twitch's docs 2026-12-05, not yet exercised live); bits on `channel.chat.message`'s `cheer` | `sub` → `sub`; `resub` → `sub` with its cumulative months; `sub_gift` → `gift`; `community_sub_gift` → one `gift` of its `total` (its member `sub_gift` notices, carrying `community_gift_id`, are dropped); `raid` → `raid` with viewers; a cheer → `bits` — **and the line still relays as chat** |
| **Twitch follows** | `GET /helix/channels/followers` with the **streamer's own** token (their Twitch link, `moderator:read:followers`), read inside the numbers poll | the first read with the grant is the baseline (existing followers are nobody's news); later reads tell the ids not yet seen, oldest first; one page of 100; the seen set is the broadcast's (D33). No grant → no follows |
| **Kick** | the webhook (§ Kick): `channel.followed`, `channel.subscription.new`, `channel.subscription.renewal`, `channel.subscription.gifts`, on the app token | → `follow`; `sub`; `sub` with `duration` as months; `gift` of as many subs as `giftees`. Kick's own gifted currency is build 0b's and is not subscribed |
| **YouTube** | the live-chat read: `normalizeItem` reads `snippet.type` | `newSponsorEvent`, `memberMilestoneChatEvent` → `member` (with its month); `membershipGiftingEvent` → `gift` with its count; `superChatEvent`, `superStickerEvent` → `superchat`. Their `displayMessage` still relays as chat (D35) |

An anonymous supporter (no id or name — Twitch's anonymous gifter, Kick's
`is_anonymous`) has no words and is dropped with a warning (D31).

**Linked or not** — `linkedAccountOf(service, id)` answers the account a
platform id belongs to — one resolve for all three, `AccountLink.of(service,
id)`: a Twitch or Kick user id, and ⭐ **a YouTube channel id** (the link
*Link YouTube* makes). The alert then names the account's Compact character.

**Linking, for everyone.** Settings' **Account links** list (one list,
standing W6) shows **Link YouTube** (`/auth/google/youtube`), **Link
Twitch** (`/auth/twitch/link`), **Link Kick** (`/auth/kick/link`) and
**Link GitLab** (`/auth/gitlab/link`) to **every** account, each with the
handle the account is linked as — Link YouTube was the
streamer's alone. For a streamer (whoever holds the stream controls' state)
Link Twitch carries `?scope=moderator:read:followers`. The link route takes
an optional `scope`, checked against the same allowlist as
`/auth/twitch/reauth` (`AuthRoutes.TWITCH_EXTRA_SCOPES`); it is **additive**
over the scopes the link already holds (Twitch grants exactly the set
asked), an off-list scope redirects `?link=failure`, and a link by an
already-linked account writes the broadened token back
(`Application.linkProvider`) — and a later plain sign-in never narrows it.

**Staging (D34).** `backend/PlatformStaging.ts` — `TwitchStaging`'s
sibling, test scaffolding not substrate — puts a fake Kick and a fake
YouTube under the real readers through `KickClient` /
`YoutubeClient.setTransportForTest` (test worlds only; they also hand the
singleton staged credentials), reached through `POST /auth/test-platform`
(`AUTH_MODE=test`). A staged Kick event enters as a VERIFIED delivery
(`handleWebhook`; the signature is the route's and is not staged); YouTube
has ONE staged live broadcast (every test-linked account shares a refresh
token). `TwitchStaging` gained `support` and `followers` ops.

### The streamer's own numbers (D16)

While a streamer is on air, `StreamApi.watchNumbers` polls every
`stream.statsPollMs` (60 s): Twitch Helix `/streams?user_login=` (viewer
count, start) through the reader token, and — linked — YouTube
`videos.list?part=liveStreamingDetails` (concurrent viewers). With the chat
rate (relay lines per minute over five minutes) and who is online, they go
to the streamer's controls card only (`stream.state`), never to the feed.
The poll stops itself off air. The broadcast build hangs three more reads
on it: the Twitch follower diff (above), and the broadcast's two signal
watches — the streamer's own chat and the realm's reactions — open while it
runs ([livestream.md](./livestream.md) § The broadcast log).

## Moderation of relayed chat

Inbound relay lines are asked `ModerationApi.admitExternal` (gated to
`StreamLogic`) before delivery: the host's filter, acts at
`relay:<service>:<channel>`, node modes, automod. A linked chatter's subject
is their account; an unlinked one is `<service>:<id>` (the login → id map is
in memory, re-learned as they speak). A dropped line never reaches the
overlay. A `tune` post asks its speaker's own question first.

**Twitch retractions:** the reader also subscribes `channel.chat.message_delete`
and `channel.chat.clear_user_messages` (scope `user:read:chat` — the reader's
own, nothing new) and hands them to `StreamApi.retractInbound` (a clear
finds the chatter's lines still in the 200-line ring) →
`ModerationApi.retractRelayed` (the stored copies, first) → the relay's own
`StreamRelay.retractRelayed`, the mirror of `deliver`: it rewrites the ring,
sends `line-retracted` by `relayId` to the tuned players' screens, and emits
`Events.RelayRetracted` (service, channel, relay ids), which `BroadcastFeed`
forwards only to the overlays whose own channel it is — the same scoping as
relay chat. No moderation entry is written — the act was Twitch's. YouTube
and Kick deletes are not wired.

**Also on Twitch:** `mod mute`/`mod ban --twitch` times out or bans through Helix
when the seat's own token (`user:read:moderated_channels`,
`moderator:manage:banned_users`, granted through `/auth/twitch/reauth`) reads
them as a mod of the channel; the game act stands whatever Helix answers. The
test seam is `backend/TwitchStaging.ts` + `POST /auth/test-twitch`
(`AUTH_MODE=test` only). See [moderation.md](./moderation.md).

## Presence-gating, invariants

- A channel's backend read exists only while ≥1 player (or the overlay
  sentinel) is tuned (0→1 opens, 1→0 closes; Twitch debounced; YouTube per
  `liveChatId`; Kick per webhook subscription, undebounced). `PlayerLoggedOut`
  drops a player from every channel; the drop + per-transport unsubscribe is
  **centralized in `StreamLogic.dropPlayer`** (so one observer — the Twitch
  reader — covers all three readers).
- **Actor from context** — the posting player is `context.commandGiver` /
  `getActingAuthor`, never a parameter.
- **No hardcoded streamer list** anywhere except the single overlay-owner
  account.

## The tuned rail — `cockpit.tuned` (Wave 6)

The set of channels a viewer follows lived only in the relay and as prose
from a bare `tune`. The client's rail needs it as **state**: scraping the
verb's own output would make the rail a reader of its own scrollback.

`cockpit.tuned` is a transient `clientState` key beside `cockpit.watch`,
an array of `{ platform, handle, canPost }`. Transient for the same
reason: what you are following belongs to the live session, and
`StreamApi.dropPlayer` drops you from every channel at logout anyway, so
a persisted list would outlive the thing it describes.

⭐ **Derived from the relay after every change, never accumulated.**
`TuneControllerBase.publishTuned` re-reads `tunedTargetsFor` and republishes.
Pushing a row per `tune` would make the client's list a *second* record
of who follows what, free to drift from the relay's own.

⭐⭐ **`canPost` is a server fact, and it is what the composer branches
on.** Outbound posting needs a linked identity with chat authorized, and
only Twitch has that path this cycle — YouTube and Kick chat are
read-only, as the verb's own help says. The rail's composer is *dead* for
a read-only target and its copy says why, which is Convention 3 (controls
branch on the state their copy describes). Keying off the flag rather
than the platform name means the day a Twitch authorization lapses, the
composer dies with it and no client edit is needed.

⚠ **Known seam.** The relay's own drop paths do not republish, so a
channel dropped by `StreamApi.dropChannel` (a YouTube stream ending)
leaves a stale row until the next `tune`. Logout is covered by the key
being transient.

⚠ **All three platforms embed.** `StreamEmbed` handles Twitch, YouTube
(both `videoId` and the durable `channelId` form) and Kick. Its header
comment said "Both platforms are wired" over a three-way switch for a
whole build after Kick landed, and an audit believed the comment over the
code and reported Kick as a gap — a stale comment being worse than none,
since it is confidently actionable and false.

## Deferred / non-goals

YouTube + Kick outbound (posting — Kick's is the `kick-reauth` +
`chat:write` phase-2 seam through the existing throttle/echo-suppress);
character→YouTube; Kick boot-time subscription reconciliation;
`kick.com/video/…` URL forms; the outbound platform-action
family (`follow`/`sub`/`cheer`/`gift`) + monetization; go-live notifications
& follow-groups; persisted tunes / discoverability; multi-streamer overlay
scoping; YouTube stream-start auto-rebind while tuned. See the requirements
for the full non-goal list.

## Cross-references

- [twitch-relay.md](./twitch-relay.md) — the Twitch-relay detail this folds
  in (superseded banner points here)
- [livestream.md](./livestream.md) — the overlay `BroadcastFeed` +
  `RelayChatEnvelope` seam
- [cockpit.md](./cockpit.md) — the `watch`-driven
  `cockpit.watch` embed
- [connection.md](./connection.md) — the OAuth spine + account links
  (`AccountLink`, the `provider` catalogue)
- [messaging.md](./messaging.md) — the `sendMessage` chokepoint
- [belief.md](./belief.md) — the persona the external-linked speaker reveals

## History

Built in six phases on `feature/stream-tuning` (P0 shared seams → P1 unify
chat + retire `twitch` → P2 `watch` + retire `broadcastSources` → P3
read-only YouTube → P4 overlay chat forwarding → P5 docs). Requirements +
plan: `docs/requirements/stream-tuning-requirements.md`,
`docs/plans/stream-tuning-plan.md`. The **Kick transport + the Kick auth
provider** landed on `feature/kick-relay` (vocabulary → provider →
client/verifier → relay wiring → docs; the first webhook-inbound
transport).

**Stream arrival (2026-11-24, MR !655)** — the overlay's channels became the
program's proven feeds (the `OVERLAY_*` env retired); `watch` plays in the
client's one `StreamPlayer`, muted on load.

**The broadcast build (2026-12, `build/broadcast`)** — support events from
all three platforms (`dispatchSupport`, Twitch's `channel.chat.notification`
+ cheers + the follower read, Kick's four support subscriptions, YouTube's
`snippet.type`), YouTube in `linkedAccountOf`, the link route's `scope`,
the three Settings links for everyone, `PlatformStaging`.
