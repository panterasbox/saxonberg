/**
 * StreamApi — thin facade over the {@link StreamLogic} singleton (the
 * unified relay + tuning surface). A stateless static shell forwarding to
 * the hot-reloadable logic singleton at `/platform/idea/api/stream` via
 * `StuffApi.singletonSync`, decorated by `SecurityApi.decorateApiClass`.
 *
 * The player-facing surface is **platform-agnostic** — `tune`/`watch`, the
 * target grammar, `list`/`who`/`history`, the `RelaySpeaker` union — over one
 * `StreamRelay` state table. Only the backend *transports* stay per-platform
 * (Twitch EventSub multiplex vs YouTube per-liveChatId stream). This file
 * homes the relay's call-shape types. The backend integration is reached
 * **directly** from `StreamLogic`, which imports the backend readers (the
 * bridge-in-Api pattern, like `ConnectionLogic`→`ConnectionManager`). No DI
 * port, no boot-time injection.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { StreamLogic } from '../platform/idea/api/StreamLogic';
import { fileURLToPath } from 'url';
import type { Stuff } from '../lib/stuff/Stuff';
import type Avatar from '../lib/character/Avatar';
import type { MessageFrame } from '@saxonberg/types';
import type { StreamerTarget, ParsedTarget } from '../lib/streaming/StreamerTarget';
import type { RelayChannelRef } from '../platform/idea/StreamRelay';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { Mixins } from '../lib/mixin';
import { MixinApi } from './mixin';
import type { BroadcastLog, BroadcastLogData } from '../lib/livestream/BroadcastLog';
import type { AlertDraft, AlertPreset } from '../lib/livestream/AlertPreset';
import type { StandbyReason, StandbyReading } from '../lib/livestream/StandbyReason';
import type { StreamPanelRow, ProgramListing, FrontShow, FrontEvent, ArrivalDoor, StreamCrawlLine, StreamMetrics } from '@saxonberg/types';
import type {
  BroadcastChannels,
  BroadcastHost,
  BroadcastService,
  BroadcastTokenScope,
  TickerLine,
} from '../lib/livestream/Broadcast';
import ProgramCatalogue from '../platform/idea/catalogue/ProgramCatalogue';
import type { Program } from '../lib/livestream/Program';
import type { Agenda, CalendarChange } from '../lib/calendar/Agenda';

const LOGIC_PATH = '/platform/idea/api/stream';
const PROGRAM_CATALOGUE = '/platform/idea/catalogue/ProgramCatalogue';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/StreamLogic', import.meta.url),
);

/**
 * The player whose line runs the calling app — the streamer a Rodney acts
 * for (broadcast D50: the stream is the app's, so the gates key on its
 * HOST's player, never the app's own, which has none).
 */
function streamerOf(caller: unknown): string | null {
  const app = caller as Stuff;
  return MixinApi.isAetherHosted(app) ? (app.getHost()?.getPlayerId() ?? null) : null;
}

/**
 * ⭐ Who files a broadcast log: the streamer's OWN Rodney, through its
 * record mixin, for its own person's player id (broadcast D1) — nobody
 * files another's.
 */
const FromTheRecorderItself = SecurityPolicies.FromMixin(Mixins.BroadcastRecord, {
  where: (caller, _target, _method, args) => streamerOf(caller) === args[0],
});

/** A Rodney playing its OWN person's alert, or revoking their token — its own act (broadcast D9, G3). */
const FromTheBroadcasterItself = SecurityPolicies.FromMixin(Mixins.Broadcast, {
  where: (caller, _target, _method, args) => streamerOf(caller) === args[0],
});

/** Only `tip` tells the stream a tip was given — an alert is never forged. */
const FromTheTipVerb = SecurityPolicies.FromModule('/platform/idea/cmd/employment/TipController');

/**
 * The relay readers' intake (broadcast D61): a platform event arrives under
 * the root its backend reader plants, naming itself as the acting system —
 * never from world code, which can neither plant a root nor name a system.
 */
const FromTheRelayReaders = SecurityPolicies.SystemRootOf('twitch-relay', 'kick-relay', 'youtube-relay');

/**
 * Who reads a broadcast log (broadcast D1, D61): the streamer's own Rodney
 * (its record mixin, for its own person), and the control token's REST
 * route at the network boundary (`GET /api/stream/log`) — never anyone else.
 */
const FromTheLogReaders = SecurityPolicies.AnyOf(FromTheRecorderItself, SecurityPolicies.NetworkBoundary);

/**
 * A body telling of its OWN first arrival (broadcast D7, D61): the caller
 * is an `Avatar` and the note names its own player — nobody files, welcomes
 * or counts an arrival for somebody else.
 */
const FromTheArrivingBody = SecurityPolicies.AllOf(
  SecurityPolicies.FromModule('/lib/character/Avatar', { includeSubclasses: true }),
  SecurityPolicies.Custom(
    (caller, _target, _method, args) => (caller as Stuff).getPlayerId() === (args?.[0] as ArrivalNote | undefined)?.playerId,
    'TheArrivalIsItsOwn',
  ),
);

/** `rodney ticker` lists the crawl — its controller only (broadcast D61). */
const FromTheTickerVerb = SecurityPolicies.FromModule('/platform/idea/cmd/stream/rodney/RodneyTickerController');

/** The legislature offers its own lines (floor D26): a certified carriage, an enactment, a veto. */
const FromTheFloor = SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic');

/** Resolve the HMR-able StreamLogic singleton (sync). */
function logic(): StreamLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'StreamLogic',
      ) as typeof StreamLogic | null) ?? StreamLogic)(),
  );
}

/** A fully-resolved streamer target (re-exported for the controllers). */
export type { StreamerTarget, ParsedTarget, RelayChannelRef };

/** Why a resolve / tune failed — drives the controller reject-and-point. */
export type TuneReason =
  | 'no-relay'
  | 'unknown-target'
  | 'unknown-character'
  | 'unlinked'
  | 'ambiguous-handle'
  | 'character-youtube'
  | 'url-opt-conflict'
  | 'empty'
  | 'not-live'
  | 'read-only';

/** Outcome of resolving a {@link ParsedTarget} into a transport channel. */
export type ResolveResult =
  | { ok: true; target: StreamerTarget }
  | { ok: false; reason: TuneReason };

/** Outcome of a tune (add + subscribe). */
export type TuneResult =
  | { ok: true; service: 'twitch' | 'youtube' | 'kick'; handle: string }
  | { ok: false; reason: TuneReason };

/** Outcome of resolving a YouTube `@handle`/`UC…` to its channelId (watch). */
export type YoutubeChannelResult =
  | { ok: true; channelId: string }
  | { ok: false; reason: 'no-relay' | 'unknown-target' };

/** Outcome of an untune. */
export type UntuneResult = {
  ok: boolean;
  service?: 'twitch' | 'youtube' | 'kick';
  handle?: string;
  reason?: TuneReason;
};

/** Outcome of an outbound post (drives the controller's reject-and-point). */
export type PostResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'no-channel'
        | 'empty'
        | 'unlinked'
        | 'unscoped'
        | 'throttled'
        | 'send-failed'
        | 'read-only';
      detail?: string;
    };

/**
 * A normalized inbound message handed from a backend reader to mudlib.
 * Platform-agnostic: `channelKey` is the transport key (broadcasterId /
 * liveChatId), `senderUserId` the platform user id (echo-suppress key).
 */
export interface NormalizedInbound {
  channelKey: string;
  senderUserId: string;
  senderLogin: string;
  senderDisplay: string;
  text: string;
  /**
   * The platform's id for the line (Twitch `message_id`), kept so a
   * platform delete can retract it (moderation-go-live D10). Absent when
   * the transport gives none.
   */
  messageId?: string;
}

/**
 * What a platform support event was (broadcast D10): an alert kind, or a
 * follow — which never interrupts (a crawl line and a count, no alert).
 */
export type SupportKind = 'sub' | 'gift' | 'bits' | 'raid' | 'member' | 'superchat' | 'follow';

/**
 * ⭐ A platform support event normalized by a backend reader (broadcast
 * D10): a sub, a gift, bits, a raid, a membership, a Super Chat or a
 * follow, on the channel `channelKey` (the transport key the chat read
 * uses — a broadcaster id, a liveChatId), by the supporter's platform id
 * and display name. `count` is the gifts given or a raid's viewers;
 * `months` a resub's. Build 0b widens this with amounts.
 */
export interface NormalizedSupport {
  channelKey: string;
  kind: SupportKind;
  supporterId: string;
  supporterDisplay: string;
  count?: number;
  months?: number;
  /**
   * ⭐ The money the event carries, RAW (capital-faucet D5) — what the
   * platform sent, never a valuation: a sub's tier and whether Prime paid
   * for it, a Super Chat's amount and currency, a sticker, a membership's
   * level. Present on a money event (sub, gift, bits, member, superchat),
   * absent on a raid or a follow. The capital ledger values it.
   */
  money?: SupportMoney;
  /** The platform's own id for the event, when it sends one — a redelivery is one ledger line. */
  eventId?: string;
}

/** The raw money facts on a support event (see {@link NormalizedSupport.money}). */
export interface SupportMoney {
  tier?: string;
  prime?: boolean;
  sticker?: boolean;
  /** An amount the platform sent, in micros of `currency`. */
  amountMicros?: number;
  currency?: string;
  level?: string;
}

/**
 * ⭐ A platform's own removal of relayed lines (moderation-go-live D10):
 * one line by its id (a Twitch *message delete*), or every line one
 * chatter said in the channel (a Twitch *clear user messages* — a ban or
 * timeout there).
 */
export type InboundRetraction =
  | { kind: 'message'; channelKey: string; messageId: string }
  | { kind: 'chatter'; channelKey: string; chatterId: string };

/**
 * Why a program act was refused — each a reason row (`<platform>/reasons/`)
 * that words it (stream arrival A-7).
 */
export type ProgramReason =
  | 'program-bad-name'
  | 'program-name-taken'
  | 'program-guest'
  | 'program-owner-refused'
  | 'no-such-program'
  | 'not-your-program'
  | 'no-linked-account'
  | 'not-your-channel'
  | 'program-in-use'
  | 'program-on-air'
  | 'app-not-installed'
  | 'no-program'
  | 'bad-time'
  | 'bad-time-zone'
  | 'bad-date'
  | 'time-needs-zone'
  | 'calendar-needs-date'
  | 'calendar-needs-label'
  | 'calendar-no-such-entry';

/**
 * A change to a program (D11, front-page-sources W8): its title, and/or
 * one change to its calendar — an entry added from the words a person
 * typed (`calendar add … --as /platform/programs/<name>`), or one removed
 * by its id — judged by the program's `Agenda` in the logic.
 */
export interface ProgramPatch {
  title?: string;
  calendar?: CalendarChange;
}

/** What `rodney`'s gate finds (stream arrival D12): the pen, or why not. */
export type ProgramGate = 'ok' | 'no-program' | 'not-your-program';

/** A program act: the record as it now stands, or the refusal and its facts. */
export type ProgramAnswer =
  | { ok: true; program: Program }
  | { ok: false; reason: ProgramReason; facts: Readonly<Record<string, string>> };

/**
 * A character's first arrival as the session saw it (broadcast D7): who,
 * on which account, and the stream's door when the connection came in by
 * one. The account's provider identities decide whether it is the first.
 */
export interface ArrivalNote {
  playerId: string;
  userId: string | null;
  /** The character's name — never the person's (broadcast-ready D7). */
  name: string;
  door: ArrivalDoor | null;
}

/** `rodney ticker`'s listing (broadcast D6): what a pass would carry, and the streamer's own lines. */
export interface TickerListing {
  /** The no-repeat window, in whole minutes. */
  windowMinutes: number;
  /** The gathered and waiting lines, in pass order, the door last. */
  lines: StreamCrawlLine[];
  /** The streamer's own and preset lines, in the order set. */
  own: TickerLine[];
}

/** A tip just given (broadcast — the tip ruling): who received it, and who gave it. */
export interface TipNote {
  recipientPlayerId: string;
  /**
   * The tipping CHARACTER's presented name, as the room saw it (owner,
   * 2026-12-06: an alt is never linked to its account on stream).
   */
  tipperName: string;
}

/** One installed ticker preset (`/platform/ticker-presets/<name>`). */
export interface TickerPresetRow {
  name: string;
  words: string;
  /** Where it stands in the list a refusal names. */
  order: number;
}

export class StreamApi {
  /**
   * The program register — every `program` document, served by its
   * catalogue (stream arrival D10): `ensure(path)` reads one, `need(path)`
   * finds a resident one. Written only by this Api's program statics.
   */
  static programs(): ProgramCatalogue {
    return StuffApi.singletonSync(PROGRAM_CATALOGUE, () => new ProgramCatalogue());
  }

  /**
   * File a new program named `name` (stream arrival D10, D11): its owner the
   * acting player's own home, or — `owner` — an institution's branch the
   * actor holds the pen of. First come: a taken name is refused. A guest is
   * refused (a guest's identity is thrown away at disconnect).
   */
  static createProgram(
    name: string,
    opts: { title?: string; owner?: string } = {},
  ): Promise<ProgramAnswer> {
    return logic().createProgram(name, opts);
  }

  /**
   * Change a program's title or its calendar — the owner's pen (D11, W8).
   * Calendar words that are not an entry are refused by their reason row
   * (`calendar-needs-date`, `bad-date`, `bad-time`, `bad-time-zone`,
   * `time-needs-zone`, `calendar-needs-label`; `calendar-no-such-entry`
   * for a removal).
   */
  static amendProgram(name: string, patch: ProgramPatch): Promise<ProgramAnswer> {
    return logic().amendProgram(name, patch);
  }

  /**
   * Attach the acting player's OWN channel on `carrier` to the program
   * (D13): the pen AND their linked account. `stated`, when given, must
   * equal the proven channel — a statement to check, never an input.
   */
  static attachFeed(
    name: string,
    carrier: BroadcastService,
    stated?: string,
  ): Promise<ProgramAnswer> {
    return logic().attachFeed(name, carrier, stated);
  }

  /**
   * A program's PUBLIC facts (D14) — the named one, or null when there is
   * no such program. With `carrier`, only a program with a feed on it.
   */
  static programListing(
    name: string,
    carrier?: BroadcastService,
  ): Promise<ProgramListing | null> {
    return logic().programListing(name, carrier);
  }

  /**
   * Take the chair of program `name` (D12): the pen; one chair at a time
   * (refused while another runner is on air with it, else they are
   * replaced); refused while you are on air with a different one. Points
   * the acting body at the program and the program at its player, and
   * re-opens the overlay's chat on the program's feeds.
   */
  static runProgram(name: string): Promise<ProgramAnswer> {
    return logic().runProgram(name);
  }

  /**
   * `rodney`'s gate (D12): does `host` run a program whose pen it still
   * holds? One followed reference and the title gate.
   */
  static programGate(host: Stuff): Promise<ProgramGate> {
    return logic().programGate(host);
  }

  /**
   * ⭐ The front page's program (D14): the one a link names — when it
   * exists and has a feed on `carrier` — else the featured one
   * (`stream.featuredProgram`), else null. So a link only ever selects
   * among programs' proven feeds, and the answer names the program the
   * client must use from then on. It carries the show's `host` line
   * (front-page-sources D11, `CompactApi.publicFaceOf`) — a name, never a
   * credential.
   */
  static frontListing(
    watch?: string,
    carrier?: BroadcastService,
    nowMs: number = Date.now(),
  ): Promise<FrontShow | null> {
    return logic().frontListing(watch, carrier, nowMs);
  }

  /**
   * A program's calendar (W8 C3), read by anyone — when it airs is
   * public, the front page prints it — or null when there is no such
   * program. Written only through {@link amendProgram} (the pen).
   */
  static programCalendar(name: string): Promise<Agenda | null> {
    return logic().programCalendar(name);
  }

  /**
   * ⭐ *Coming up*'s rows from the featured program's calendar (W8 C5):
   * its wall occurrences after `nowMs`, soonest first, at most `limit`
   * (default 4). Empty with no featured program. The front route merges
   * them with the front-page publishers' (`PressApi.comingUp`).
   */
  static comingUp(nowMs: number = Date.now(), limit?: number): Promise<FrontEvent[]> {
    return logic().comingUp(nowMs, limit);
  }

  /** Remove the program's feed on `carrier` — the pen only (D13). */
  static detachFeed(name: string, carrier: BroadcastService): Promise<ProgramAnswer> {
    return logic().detachFeed(name, carrier);
  }

  /**
   * Resolve a parsed target into a transport channel — Twitch login→id over
   * the network, YouTube handle/URL→channel, character→linked login over the
   * DB.
   */
  static resolveTarget(parsed: ParsedTarget): Promise<ResolveResult> {
    return logic().resolveTarget(parsed);
  }

  /** Tune a player in to a resolved channel (lazy add + 0→1 subscribe). */
  static tune(avatar: Avatar, target: StreamerTarget): Promise<TuneResult> {
    return logic().tune(avatar, target);
  }

  /** Tune a player out by service + handle (1→0 edge). */
  static untune(
    avatar: Avatar,
    service: 'twitch' | 'youtube' | 'kick',
    handle: string,
  ): Promise<UntuneResult> {
    return logic().untune(avatar, service, handle);
  }

  /** The channels a player is currently tuned in to. */
  static tunedTargetsFor(avatar: Avatar): Promise<RelayChannelRef[]> {
    return logic().tunedTargetsFor(avatar);
  }

  /** Online Avatars tuned in to a channel (by service + handle). */
  static whoTuned(
    service: 'twitch' | 'youtube' | 'kick',
    handle: string,
  ): Promise<Avatar[]> {
    return logic().whoTuned(service, handle);
  }

  /** The history ring for a channel (by service + handle). */
  static historyFor(
    service: 'twitch' | 'youtube' | 'kick',
    handle: string,
  ): Promise<readonly MessageFrame[]> {
    return logic().historyFor(service, handle);
  }

  /** Post outbound to a tuned channel as the speaker (Twitch only). */
  static post(
    speaker: Stuff,
    service: 'twitch' | 'youtube' | 'kick',
    handle: string,
    text: string,
  ): Promise<PostResult> {
    return logic().post(speaker, service, handle, text);
  }

  /** Inbound entry point — a backend reader's down-call. */
  static dispatchInbound(
    service: 'twitch' | 'youtube' | 'kick',
    n: NormalizedInbound,
  ): Promise<void> {
    return logic().dispatchInbound(service, n);
  }

  /**
   * ⭐ A platform support event — a backend reader's down-call beside
   * {@link dispatchInbound} (broadcast D10). Every resident host on air
   * whose own channel it is hears it: an alert naming the supporter's
   * Compact character when their platform account is linked, else their
   * platform name (asked of the host's relay filter first) and the door;
   * a follow is a crawl line instead. This broadcast's tally counts subs
   * and follows. A channel nobody is broadcasting on is nobody's news.
   */
  @CallSecurity(FromTheRelayReaders)
  static dispatchSupport(
    service: 'twitch' | 'youtube' | 'kick',
    n: NormalizedSupport,
  ): Promise<void> {
    return logic().dispatchSupport(service, n);
  }

  /**
   * ⭐ A platform removed relayed lines (moderation-go-live D10) — a
   * backend reader's down-call, beside {@link dispatchInbound}: one line by
   * its platform id, or every line one chatter said in the channel. Each is
   * replaced with *removed by a moderator* wherever it was delivered — the
   * channel's history, every tuned player's record and screen, and the
   * overlay. Nothing is written to the moderation record: the act was the
   * platform's, by the platform's own moderator.
   */
  static retractInbound(
    service: 'twitch' | 'youtube' | 'kick',
    r: InboundRetraction,
  ): Promise<number> {
    return logic().retractInbound(service, r);
  }

  /**
   * Drop a player from every tuned channel (logout). Returns the channels
   * that emptied — each is unsubscribed on its transport.
   */
  static dropPlayer(playerId: string): Promise<RelayChannelRef[]> {
    return logic().dropPlayer(playerId);
  }

  /**
   * Drop an entire channel (a YouTube stream ended) and notice the tuned-in
   * players. The backend reader calls this from its stream-end detection.
   */
  static dropChannel(
    service: 'twitch' | 'youtube' | 'kick',
    key: string,
  ): Promise<void> {
    return logic().dropChannel(service, key);
  }

  /**
   * Resolve a YouTube `@handle` / `UC…` to its channelId — the durable
   * `watch` embed target (`live_stream?channel=`). Reuses the YouTube reader
   * credential; reader-unconfigured → `no-relay`.
   */
  static resolveYoutubeChannelId(ref: string): Promise<YoutubeChannelResult> {
    return logic().resolveYoutubeChannelId(ref);
  }

  /**
   * Open (`on=true`) / close (`on=false`) the overlay owner's own-channel
   * reads via the sentinel-tune presence edge — the overlay chat forwarding
   * seam, driven as broadcast overlays connect / disconnect.
   */
  static setOverlayReading(playerId: string, on: boolean): Promise<void> {
    return logic().setOverlayReading(playerId, on);
  }

  /**
   * Read a `rodney away` operand: a bare duration is the generic reason;
   * a word is a reason row, optionally followed by an overriding duration.
   */
  static interpretAway(first: string, second?: string): Promise<StandbyReading> {
    return logic().interpretAway(first, second);
  }

  /** Every installed standby reason (the controls card's picker). */
  static standbyReasons(): Promise<StandbyReason[]> {
    return logic().standbyReasons();
  }

  /** Every installed lower-third panel row (the feed's `panels`). */
  static lowerThirdPanels(): Promise<StreamPanelRow[]> {
    return logic().lowerThirdPanels();
  }

  /** A shell-style duration (`15m`, `1h30m`, `90s`; bare = minutes) in ms, or null. */
  static parseDuration(word: string): number | null {
    return logic().parseDuration(word);
  }

  /** A compact label for a span (`1h 30m`, `5m`, `45s`). */
  static formatDuration(ms: number): string {
    return logic().formatDuration(ms);
  }

  /**
   * Keep `playerId`'s own numbers (viewers, uptime, chat rate, who is
   * online) coming to their controls card while they are on air (D16).
   */
  static watchNumbers(playerId: string): void {
    logic().watchNumbers(playerId);
  }

  /** Re-open `playerId`'s channel reads after their program's feeds changed. */
  static refreshOverlayReading(playerId: string): Promise<void> {
    return logic().refreshOverlayReading(playerId);
  }

  /**
   * The chat channels `playerId`'s overlay shows — the feeds of the
   * program their body runs (D12). The feed's relay filter.
   */
  static channelsFor(playerId: string): BroadcastChannels {
    return logic().channelsFor(playerId);
  }

  /**
   * Issue (or rotate) `host`'s stream token for `scope` — returned once,
   * stored only as its hash (broadcast-ready D4). The `rodney token` verb.
   */
  static issueToken(host: Stuff & BroadcastHost, scope: BroadcastTokenScope): Promise<string> {
    return logic().issueToken(host, scope);
  }

  /**
   * Revoke `playerId`'s stream token by its hash (broadcast G3): an
   * uninstalled Rodney forgets its tokens, so the OBS URL and the Stream
   * Deck stop working until `rodney token` again. A hash naming another
   * player is left alone. Only that player's own Rodney revokes.
   */
  @CallSecurity(FromTheBroadcasterItself)
  static revokeToken(playerId: string, hash: string): Promise<void> {
    return logic().revokeToken(playerId, hash);
  }

  /**
   * The player and scope a raw stream token names, or null — the WS
   * upgrade's lookup (a hash and a path read).
   */
  static resolveToken(
    raw: string,
  ): Promise<{ playerId: string; scope: BroadcastTokenScope } | null> {
    return logic().resolveToken(raw);
  }

  /**
   * File `playerId`'s broadcast log (broadcast D1) at
   * `/home/<playerId>/broadcast-log` — the current broadcast's,
   * replacing the last. Only the streamer's own Rodney files it.
   */
  @CallSecurity(FromTheRecorderItself)
  static fileBroadcastLog(playerId: string, data: BroadcastLogData): Promise<void> {
    return logic().fileBroadcastLog(playerId, data);
  }

  /**
   * `playerId`'s broadcast log by exact path — the current broadcast's,
   * else the last one's once closed; null when they never broadcast.
   * `rodney log` and `GET /api/stream/log` read it.
   */
  @CallSecurity(FromTheLogReaders)
  static broadcastLog(playerId: string): Promise<BroadcastLog | null> {
    return logic().broadcastLog(playerId);
  }

  /**
   * ⭐ A character arrived for the first time (broadcast D7) — `Avatar`'s
   * one call. Files the account's first-ever arrival (one `stream-arrival`
   * per provider identity) and only then welcomes them on every on-air
   * host's crawl and counts them on that broadcast's tally. A re-told
   * arrival (a second character, a return after a wipe or a restore) and a
   * guest do nothing.
   */
  @CallSecurity(FromTheArrivingBody)
  static noteArrival(a: ArrivalNote): Promise<void> {
    return logic().noteArrival(a);
  }

  /**
   * ⭐ The goal metrics for `playerId`'s overlay (broadcast D8): new
   * characters whose first-ever arrival came in by the stream's door, this
   * calendar month in the zone of the host's program calendar (UTC when it
   * has none) — a count over a key range, never a stored counter. Empty
   * (every metric absent, so its panel does not show) while the host is not
   * resident.
   */
  static goalMetrics(playerId: string): Promise<StreamMetrics> {
    return logic().goalMetrics(playerId);
  }

  /**
   * The next pass of `playerId`'s crawl (broadcast D6) — the overlay's
   * `crawl-next`: the sources gathered now, chosen and aged by their body.
   */
  @CallSecurity(SecurityPolicies.NetworkBoundary)
  static nextCrawlPass(playerId: string): Promise<StreamCrawlLine[]> {
    return logic().nextCrawlPass(playerId);
  }

  /**
   * ⭐ A line of the realm's own (floor S15, D26) — a bill's certified
   * carriage, its enactment, its veto — offered to every on-air host's
   * crawl, worded by its caller. A call, not an event: the hosts on air
   * are the narrower audience (P17). Source `floor`.
   */
  @CallSecurity(FromTheFloor)
  static offerRealmLine(line: { key: string; source: 'floor'; text: string }): void {
    logic().offerRealmLine(line);
  }

  /**
   * ⭐ The stream of every online person who has one, on the air or not — for
   * the court, whose day is part of a host's show. Tracked (`StreamLogic.HOSTS`).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/CourtLogic#CourtLogic'))
  static hostsOnline(): Array<Stuff & BroadcastHost> {
    return logic().hostsOnline();
  }

  /** Is somebody online on the air in the place `placeId`? What `look` marks. */
  @CallSecurity(SecurityPolicies.Public)
  static isAnyoneOnAirAt(placeId: string): boolean {
    return logic().isAnyoneOnAirAt(placeId);
  }

  /** What `playerId`'s crawl would carry now, unaged, and their own lines — `rodney ticker`. */
  @CallSecurity(FromTheTickerVerb)
  static tickerListing(playerId: string): Promise<TickerListing> {
    return logic().tickerListing(playerId);
  }

  /** One ticker preset by its name (an exact path), or null — `rodney ticker --preset <name>`. */
  static tickerPreset(name: string): Promise<TickerPresetRow | null> {
    return logic().tickerPreset(name);
  }

  /** Every installed ticker preset, in its list order — the unknown-preset refusal lists them. */
  static tickerPresets(): Promise<TickerPresetRow[]> {
    return logic().tickerPresets();
  }

  /**
   * One alert preset by its kind (an exact path,
   * `/platform/alert-presets/<kind>`), or null when none is installed. A
   * malformed row throws naming the kind.
   */
  static alertPreset(kind: string): Promise<AlertPreset | null> {
    return logic().alertPreset(kind);
  }

  /** Every installed alert preset, in the kinds' order — the unknown-kind refusal lists them. */
  static alertPresets(): Promise<AlertPreset[]> {
    return logic().alertPresets();
  }

  /**
   * ⭐ An alert left `playerId`'s queue (broadcast D9, D14): its words are
   * rendered now from its preset (`count` is the burst's), and it is sent
   * to that streamer's overlay alone (`Events.StreamAlert`). Only the
   * streamer's own Rodney plays its alerts.
   */
  @CallSecurity(FromTheBroadcasterItself)
  static playAlert(playerId: string, draft: AlertDraft, count: number): Promise<void> {
    return logic().playAlert(playerId, draft, count);
  }

  /**
   * ⭐ A tip was given (the requirements' tip ruling): when the recipient
   * is a resident host on air, the `tip` alert plays on their overlay,
   * naming the character who tipped (never the account's Compact character
   * — D62); to anyone else, nothing. Called
   * by `tip` after either route succeeds; the tip itself is untouched.
   */
  @CallSecurity(FromTheTipVerb)
  static noteTip(t: TipNote): Promise<void> {
    return logic().noteTip(t);
  }
}

SecurityApi.decorateApiClass(StreamApi);
