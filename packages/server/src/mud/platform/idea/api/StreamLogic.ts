// StreamLogic — the hot-reloadable logic singleton behind StreamApi.
// (Doc comment on the class so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { MessageApi } from '../../../api/message';
import { ModerationApi } from '../../../api/moderation';
import { Mml } from '../../../api/mml';
import { PlayerApi } from '../../../api/player';
import { ConnectionApi } from '../../../api/connection';
import { ParcelApi } from '../../../api/parcel';
import { TemplatePathPrefixes } from '../../../lib/paths';
import { AppApi } from '../../../api/app';
import { WorldClockApi } from '../../../api/worldclock';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { ScheduleApi } from '../../../api/schedule';
import type { ScheduleHandle } from '../../../api/schedule';
import { User } from '../../../lib/identity/User';
import { YoutubeClient } from '../../../../backend/YoutubeClient';
import { EventApi, type Subscription } from '../../../api/event';
import { Events } from '../../../lib/events';
import type { CourtVerdictEvent, OfficeChangedEvent, RelayMessageEvent } from '../../../lib/events';
import { CommandApi } from '../../../api/command';
import { ContractApi } from '../../../api/contract';
import { VoteApi } from '../../../api/vote';
import { AddressApi } from '../../../api/address';
import { TemplateApi } from '../../../api/template';
import { BankingApi, Money } from '../../../api/banking';
import type Locality from '../Locality';
import type { CrawlCandidate } from '../../../lib/livestream/Crawl';
import type { StreamCrawlLine } from '@saxonberg/types';
import { STREAM_CRAWL_SOURCES, STREAM_ALERT_KINDS } from '@saxonberg/types';
import { SocialApi } from '../../../api/social';
import { TrackedApi, type TrackedDeclaration } from '../../../api/tracked';
import { Mixins } from '../../../lib/mixin';
import { SecurityApi } from '../../../api/security';
import { AccountLink } from '../../../lib/identity/AccountLink';
import { StreamerTarget } from '../../../lib/streaming/StreamerTarget';
import type { ParsedTarget } from '../../../lib/streaming/StreamerTarget';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type Avatar from '../../../lib/character/Avatar';
import type StreamRelay from '../StreamRelay';
import type { RelayChannelRef } from '../StreamRelay';
import type { MessageFrame, RelaySpeaker } from '@saxonberg/types';
import { TWITCH_SCOPE_WRITE_CHAT, TWITCH_SCOPE_READ_FOLLOWERS } from '@saxonberg/types';
import { TwitchRelayReader } from '../../../../backend/TwitchRelayReader';
import { createHash, randomBytes } from 'node:crypto';
import { DocumentApi } from '../../../api/document';
import { CompactApi } from '../../../api/compact';
import { StandingApi } from '../../../api/standing';
import { CapitalSplit } from '../../../lib/livestream/CapitalSplit';
import { PRIME_HOLDER } from '../../../lib/standing/StandingLine';
import { ProseApi } from '../../../api/prose';
import { StandbyReason } from '../../../lib/livestream/StandbyReason';
import { LowerThirdPanel } from '../../../lib/livestream/LowerThirdPanel';
import { AlertPreset, type AlertDraft } from '../../../lib/livestream/AlertPreset';
import type { ExternalAsk } from '../../../api/moderation';
import { BroadcastLog, type BroadcastLogData, type SignalReading } from '../../../lib/livestream/BroadcastLog';
import { SignalWatch } from '../../../lib/livestream/SignalWatch';
import { ReactionScopeDeltaEvent, type ReactionScopeDeltaPayload } from '../../../lib/events/ReactionScopeDeltaEvent';
import type { StandbyReading } from '../../../lib/livestream/StandbyReason';
import type { StreamPanelRow, ProgramListing, FrontShow, FrontEvent, StreamMetrics } from '@saxonberg/types';
import { WallTime } from '../../../lib/time/WallTime';
import { BROADCAST_TOKEN_SCOPES, BROADCAST_SERVICES } from '../../../lib/livestream/Broadcast';
import type {
  BroadcastChannels,
  BroadcastHost,
  BroadcastService,
  BroadcastTokenScope,
} from '../../../lib/livestream/Broadcast';
import { MixinApi } from '../../../api/mixin';
import { ModerationNode } from '../../../lib/moderation/ModerationNode';
import { ExecutionContextApi } from '../../../api/execution-context';
import ProgramCatalogue from '../catalogue/ProgramCatalogue';
import {
  Program,
  PROGRAM_NAME_RE,
  PROGRAMS_BRANCH,
  type ProgramData,
  type ProgramFeeds,
} from '../../../lib/livestream/Program';
import { Agenda } from '../../../lib/calendar/Agenda';
import { Refusal } from '../../../lib/errors';
import { YoutubeRelayReader } from '../../../../backend/YoutubeRelayReader';
import { KickRelayReader } from '../../../../backend/KickRelayReader';
import type {
  ProgramAnswer,
  ProgramGate,
  ProgramPatch,
  ProgramReason,
  PostResult,
  ResolveResult,
  TuneResult,
  UntuneResult,
  NormalizedInbound,
  NormalizedSupport,
  InboundRetraction,
  YoutubeChannelResult,
  ArrivalNote,
  TickerListing,
  TickerPresetRow,
  TipNote,
} from '../../../api/stream';
import { SerialQueue } from '../../../lib/SerialQueue';

type Service = 'twitch' | 'youtube' | 'kick';

const RELAY_PATH = '/platform/idea/StreamRelay';
const StreamApiCallers = SecurityPolicies.FromModule('/api/stream#StreamApi');

/**
 * StreamLogic — the gated logic singleton behind {@link StreamApi}, at
 * `/platform/idea/api/stream`. Stateless (no `onCreate` override); every method
 * resolves the {@link StreamRelay} state singleton via the module-private
 * `requireRelay` and gates on `FromModule('/api/stream#StreamApi')`. Channels
 * are addressed by `(service, handle)`; each transport is reached directly —
 * Twitch via {@link TwitchRelayReader}, YouTube via `YoutubeRelayReader`.
 *
 * @internal
 */
@Unshadowable
export class StreamLogic extends ApiLogic {
  /**
   * ⭐ **The streams** (sweep-2 K4): every person's Rodney that is hosted, by
   * what it is doing — `''` all of them, `up` with a broadcast up (any phase
   * but offline), `air` on the air, `program` running a program. Kept current by the
   * stream itself, which reports each phase and program change; whether its
   * person is there to host is asked when it is read ({@link hostsOnline}).
   */
  static readonly HOSTS: TrackedDeclaration<Stuff> = {
    name: 'stream.hosts',
    storage: 'index',
    feed: {
      kind: 'derived',
      from: Mixins.Broadcast,
      reads: ['BroadcastMixin.streamPhase', 'BroadcastMixin.streamProgram'],
      keysOf: (app) => {
        if (!MixinApi.isBroadcastHost(app)) return [];
        const keys = [''];
        if (app.getStreamPhase() !== 'offline') keys.push('up');
        if (app.isOnAir()) keys.push('air');
        if (app.getStreamProgram() !== null) keys.push('program');
        return keys;
      },
    },
    lifetime: 'live',
    rebuild: () => StuffApi.findByMixin(Mixins.Broadcast).map((member) => ({ member })),
    readers: SecurityPolicies.FromModule('/platform/idea/api/StreamLogic#StreamLogic'),
  };

  /**
   * ⭐ The logic's three bus listeners (broadcast D5, D9, D61) — on the
   * INSTANCE, so a hot reload (which destructs this singleton) drops them in
   * {@link onDestruct} and the fresh singleton registers its own, never a
   * second copy beside the stale one. Each listener re-enters through
   * `this` (the proxy), so what it does runs in the logic's own frame — the
   * frame the Rodney's gates admit.
   */
  private chatSub: Subscription<RelayMessageEvent> | null = null;
  private reactionSub: Subscription<ReactionScopeDeltaPayload> | null = null;
  private verdictSub: Subscription<CourtVerdictEvent> | null = null;
  private officeSub: Subscription<OfficeChangedEvent> | null = null;

  /**
   * See {@link StreamApi.resolveTarget}. The async resolver (D2): URL/handle
   * → direct login resolve; character → linked-login walk. Pure parsing
   * lives on `StreamerTarget.parse`; this does the network / DB work.
   */
  @CallSecurity(StreamApiCallers)
  public async resolveTarget(parsed: ParsedTarget): Promise<ResolveResult> {
    if (parsed.form === 'reject') {
      return { ok: false, reason: parsed.reason };
    }
    if (parsed.form === 'character') {
      return this.resolveCharacter(parsed.identifier);
    }
    // url / handle forms carry the platform.
    if (parsed.platform === 'youtube') {
      return this.resolveYoutube(parsed.identifier);
    }
    if (parsed.platform === 'kick') {
      return this.resolveKickSlug(parsed.identifier);
    }
    // Twitch: the identifier is a channel login.
    return this.resolveTwitchLogin(parsed.identifier);
  }

  /** See {@link StreamApi.tune}. Add + drive the 0→1 subscribe. */
  @CallSecurity(StreamApiCallers)
  public async tune(
    avatar: Avatar,
    target: StreamerTarget,
  ): Promise<TuneResult> {
    const relay = await requireRelay();
    const playerId = avatar.getPlayerId();
    const opened = relay.addTuned(
      playerId,
      target.platform,
      target.key,
      target.handle,
    );
    if (opened) {
      if (target.platform === 'twitch') {
        TwitchRelayReader.get().subscribe(target.key);
      } else if (target.platform === 'youtube') {
        await YoutubeRelayReader.get().subscribe(target.key);
      } else {
        await KickRelayReader.get().subscribe(target.key);
      }
    }
    return { ok: true, service: target.platform, handle: target.handle };
  }

  /** See {@link StreamApi.untune}. On the 1→0 edge, unsubscribe. */
  @CallSecurity(StreamApiCallers)
  public async untune(
    avatar: Avatar,
    service: Service,
    handle: string,
  ): Promise<UntuneResult> {
    const relay = await requireRelay();
    const lower = handle.trim().toLowerCase();
    const res = relay.removeTuned(avatar.getPlayerId(), service, lower);
    if (res.emptied && res.key) {
      unsubscribeReader(res.service ?? service, res.key);
    }
    return {
      ok: res.ok,
      service,
      handle: lower,
      reason: res.ok ? undefined : 'unknown-target',
    };
  }

  /**
   * See {@link StreamApi.dropPlayer}. Drops the player from every channel
   * and unsubscribes each emptied channel on its transport (centralized here
   * so a single `PlayerLoggedOut` observer covers both readers).
   */
  @CallSecurity(StreamApiCallers)
  public async dropPlayer(playerId: string): Promise<RelayChannelRef[]> {
    const emptied = (await requireRelay()).dropPlayer(playerId);
    for (const ref of emptied) unsubscribeReader(ref.service, ref.key);
    return emptied;
  }

  /**
   * See {@link StreamApi.dropChannel}. A YouTube stream ended: drop the whole
   * channel and notice the tuned-in players.
   */
  @CallSecurity(StreamApiCallers)
  public async dropChannel(service: Service, key: string): Promise<void> {
    const relay = await requireRelay();
    const channel = relay.channelByKey(service, key);
    const players = relay.dropChannel(service, key);
    if (players.length === 0) return;
    const handle = channel?.handle ?? key;
    const body = Mml.compose`\n${service} #${handle} — the stream ended.\n`;
    for (const playerId of players) {
      const avatar = PlayerApi.findAvatarByPlayerId(playerId);
      if (!avatar) continue;
      avatar.onMessage({
        id: `stream-end-${key}-${playerId}`,
        topic: `world.${service}.message`,
        tags: ['audience:witness'],
        body: body.toString(),
        meta: { timestamp: Date.now(), channelId: key },
      });
    }
  }

  /**
   * See {@link StreamApi.resolveYoutubeChannelId}. `@handle`/`UC…` →
   * channelId for the `watch` embed (the D4=(c) durable form). Reader
   * unconfigured → `no-relay`.
   */
  @CallSecurity(StreamApiCallers)
  public async resolveYoutubeChannelId(
    ref: string,
  ): Promise<YoutubeChannelResult> {
    const reader = YoutubeRelayReader.get();
    if (!reader.isConfigured()) return { ok: false, reason: 'no-relay' };
    const channelId = await reader.resolveChannelId(ref);
    if (channelId === 'unknown') return { ok: false, reason: 'unknown-target' };
    return { ok: true, channelId };
  }

  /** See {@link StreamApi.tunedTargetsFor}. */
  @CallSecurity(StreamApiCallers)
  public async tunedTargetsFor(avatar: Avatar): Promise<RelayChannelRef[]> {
    const relay = await requireRelay();
    return SecurityApi.projectAcross(relay, undefined, () => relay.tunedChannelsFor(avatar.getPlayerId()), this);
  }

  /** See {@link StreamApi.whoTuned}. */
  @CallSecurity(StreamApiCallers)
  public async whoTuned(service: Service, handle: string): Promise<Avatar[]> {
    const relay = await requireRelay();
    const channel = relay.resolveByHandle(service, handle.trim().toLowerCase());
    if (!channel) return [];
    const out: Avatar[] = [];
    for (const playerId of relay.whoTuned(service, channel.key)) {
      const avatar = PlayerApi.findAvatarByPlayerId(playerId);
      if (avatar) out.push(avatar);
    }
    return out;
  }

  /** See {@link StreamApi.historyFor}. */
  @CallSecurity(StreamApiCallers)
  public async historyFor(
    service: Service,
    handle: string,
  ): Promise<readonly MessageFrame[]> {
    const relay = await requireRelay();
    const channel = relay.resolveByHandle(service, handle.trim().toLowerCase());
    if (!channel) return [];
    return relay.historyFor(service, channel.key);
  }

  /** See {@link StreamApi.post}. Twitch only — YouTube is read-only. */
  @CallSecurity(StreamApiCallers)
  public async post(
    speaker: Stuff,
    service: Service,
    handle: string,
    text: string,
  ): Promise<PostResult> {
    if (service !== 'twitch') return { ok: false, reason: 'read-only' };
    const relay = await requireRelay();
    // You must tune in (which resolves + caches the handle) before posting.
    const channel = relay.resolveByHandle('twitch', handle.trim().toLowerCase());
    if (!channel) return { ok: false, reason: 'no-channel' };
    const body = text.trim();
    if (!body) return { ok: false, reason: 'empty' };

    // ⭐ The admission question (moderation-go-live D2): a game mute on the
    // speaker's account, or one held in this relay chat, blocks `tune`
    // too — asked before anything leaves for Twitch.
    refuseIfModerated(speaker, body, new ModerationNode(`relay:twitch:${channel.key}`), `${channel.handle}'s Twitch chat`);
    if (!PlayerApi.isAvatarStuff(speaker)) {
      return { ok: false, reason: 'unlinked' };
    }
    const userId = speaker.getUser()?._id;
    const [profile] = userId ? await AccountLink.forUser(userId, 'twitch') : [];
    if (!profile) return { ok: false, reason: 'unlinked' };
    if (!profile.hasScope(TWITCH_SCOPE_WRITE_CHAT)) {
      return { ok: false, reason: 'unscoped' };
    }

    if (!relay.tryAcquireSend(speaker.getPlayerId())) {
      return { ok: false, reason: 'throttled' };
    }
    const result = await TwitchRelayReader.get().send({
      broadcasterId: channel.key,
      profile,
      text: body,
    });
    if (!result.ok) {
      return { ok: false, reason: 'send-failed', detail: result.error };
    }

    // Mirror in-game (case-1 speaker, egress) only AFTER a successful send,
    // and tag the echo so the reader drops our own read-back.
    relay.deliver(
      'twitch',
      channel.key,
      channel.handle,
      // The name they are posting under, which the line prints; whose body it is,
      // nobody who reads a relay is told (sweep-2 D234).
      { kind: 'in-game', ref: { displayName: speaker.getPresentation() } },
      body,
      true,
      // Twitch's id for the sent line, so its own delete retracts the mirror too.
      result.messageId ? `twitch:${result.messageId}` : undefined,
    );
    relay.noteEcho(profile.externalId, body);
    return { ok: true };
  }

  /** See {@link StreamApi.dispatchInbound}. */
  @CallSecurity(StreamApiCallers)
  public async dispatchInbound(
    service: Service,
    n: NormalizedInbound,
  ): Promise<void> {
    const relay = await requireRelay();
    // Suppress the echo of our own outbound post.
    if (relay.isEcho(n.senderUserId, n.text)) return;
    const channel = relay.channelByKey(service, n.channelKey);
    if (!channel) return; // nobody tuned in to this channel
    const linked = await linkedAccountOf(service, n.senderUserId);
    // ⭐ The admission question for a speaker with no body (D2, D10): the
    // host's filter (D12), then the acts on the chatter — their account
    // when linked, else their platform id — that cover this relay chat, its
    // mode and automod. A refused line is simply not relayed: nobody, the
    // overlay included, receives it, and an external chatter has no body to
    // tell.
    const refused = await ModerationApi.admitExternal({
      service,
      externalId: n.senderUserId,
      login: n.senderLogin,
      display: n.senderDisplay,
      subjectKey: linked ? `account:${linked}` : `${service}:${n.senderUserId}`,
      node: `relay:${service}:${n.channelKey}`,
      where: `${channel.handle}'s ${SERVICE_WORDS[service]} chat`,
      text: n.text,
    });
    if (refused !== null) return;
    const speaker = await resolveSpeaker(service, n.senderUserId, n.senderDisplay, linked);
    const relayId = n.messageId ? `${service}:${n.messageId}` : undefined;
    relay.deliver(service, n.channelKey, channel.handle, speaker, n.text, false, relayId);
  }

  /**
   * ⭐ See {@link StreamApi.dispatchSupport} (broadcast D10): the channel
   * the event came in on, the resident hosts on air whose own channel it
   * is, and the support delivered to each — an alert, or a follow's crawl
   * line. A channel no overlay reads, or nobody on air owns, drops it.
   */
  @CallSecurity(StreamApiCallers)
  public async dispatchSupport(service: Service, n: NormalizedSupport): Promise<void> {
    const relay = await requireRelay();
    const channel = relay.channelByKey(service, n.channelKey);
    if (!channel) return;
    const hosts = channelHosts(service, channel.handle);
    // ⭐ Money reaches the capital ledger whether or not anyone is on air
    // (capital-faucet D7): an off-air gift on a receiving channel is
    // recorded as support and mints nothing. Before the no-host return.
    if (n.money !== undefined) await recordCapital(service, channel.handle, n, hosts);
    if (hosts.length === 0) return;
    await deliverSupport(hosts, service, channel.handle, n);
  }

  /** See {@link StreamApi.retractInbound}. */
  @CallSecurity(StreamApiCallers)
  public async retractInbound(service: Service, r: InboundRetraction): Promise<number> {
    const relay = await requireRelay();
    const relayIds =
      r.kind === 'message'
        ? [`${service}:${r.messageId}`]
        : relay.relayIdsBy(service, r.channelKey, r.chatterId);
    if (relayIds.length === 0) return 0;
    // The stored copies first, so a screen told below that reconnects
    // backfills the replacement; then the relay tells the live side (D24).
    const n = await ModerationApi.retractRelayed(relayIds);
    relay.retractRelayed(service, r.channelKey, relayIds, Mml.em('removed by a moderator').toString());
    return n;
  }

  /**
   * See {@link StreamApi.setOverlayReading}. Open (`on=true`) / close the
   * overlay owner's OWN-channel reads by sentinel-tuning their program's
   * feeds — reusing the presence edge so the reader opens, independent of
   * any player `tune`. Twitch resolves the login; Kick resolves the slug
   * (persistent bind, no poll); YouTube resolves the current live
   * broadcast + starts a light live-status poll to catch a stream
   * restart. Idempotent on the current on/off state.
   */
  /**
   * ⭐ Issue (or rotate) one streamer's token for `scope` (broadcast-ready
   * D4): 32 random bytes, returned ONCE in base64url; only the sha256 is
   * stored, at `/platform/stream-tokens/<hex>`, naming the player. The
   * previous token of that scope is revoked first, so issuing again
   * rotates. The streamer's body remembers the live hash per scope.
   */
  @CallSecurity(StreamApiCallers)
  public async issueToken(
    host: Stuff & BroadcastHost,
    scope: BroadcastTokenScope,
  ): Promise<string> {
    const playerId = host.getStreamerId();
    if (!playerId) throw new Error('StreamApi.issueToken: the host has no player');
    const previous = host.getStreamTokenHash(scope);
    if (previous) await DocumentApi.deleteStreamToken(previous);
    const raw = randomBytes(32).toString('base64url');
    const hash = hashToken(raw);
    await DocumentApi.saveStreamToken(hash, { playerId, scope, issuedAt: Date.now() });
    host.setStreamTokenHash(scope, hash);
    return raw;
  }

  /**
   * Resolve a raw token to the player and scope it names — a hash and a
   * path READ, never a search. Null for an unknown, revoked or malformed
   * token (the upgrade answers 401).
   */
  @CallSecurity(StreamApiCallers)
  public async resolveToken(
    raw: string,
  ): Promise<{ playerId: string; scope: BroadcastTokenScope } | null> {
    if (raw.length < 16 || raw.length > 256) return null;
    const doc = await DocumentApi.read(`/platform/stream-tokens/${hashToken(raw)}`);
    if (!doc || doc.getKind() !== 'stream-token') return null;
    const { playerId, scope } = doc.getData();
    if (typeof playerId !== 'string' || playerId === '') return null;
    if (!(BROADCAST_TOKEN_SCOPES as readonly unknown[]).includes(scope)) return null;
    return { playerId, scope: scope as BroadcastTokenScope };
  }

  /** See {@link StreamApi.revokeToken}. */
  @CallSecurity(StreamApiCallers)
  public async revokeToken(playerId: string, hash: string): Promise<void> {
    if (!/^[0-9a-f]{64}$/.test(hash)) return;
    const doc = await DocumentApi.read(`/platform/stream-tokens/${hash}`);
    if (!doc || doc.getKind() !== 'stream-token' || doc.getData().playerId !== playerId) return;
    await DocumentApi.deleteStreamToken(hash);
  }

  /** See {@link StreamApi.fileBroadcastLog}. */
  @CallSecurity(StreamApiCallers)
  public async fileBroadcastLog(playerId: string, data: BroadcastLogData): Promise<void> {
    await DocumentApi.saveStreamRecord('broadcast-log', playerId, { ...data });
  }

  /** See {@link StreamApi.broadcastLog}. A malformed log throws naming the field. */
  @CallSecurity(StreamApiCallers)
  public async broadcastLog(playerId: string): Promise<BroadcastLog | null> {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(playerId)) return null;
    const home = ParcelApi.homePathFor(`${TemplatePathPrefixes.avatar}${playerId}`);
    if (home === null) return null;
    const doc = await DocumentApi.read(`${home}/${BROADCAST_LOG_LEAF}`);
    if (!doc || doc.getKind() !== 'broadcast-log') return null;
    return BroadcastLog.fromData(doc.getData());
  }

  /**
   * ⭐ See {@link StreamApi.noteArrival} (broadcast D7). Each provider
   * identity the account holds is hashed; a `stream-arrival` under any of
   * them means this arrival is RE-TOLD (a second character, a returning
   * player after a wipe or a restore) and nothing happens. Otherwise one is
   * filed per identity and every resident host on air hears it: the
   * welcome on their crawl, a new player on this broadcast's tally. No
   * identity (a guest) is nobody's news.
   */
  @CallSecurity(StreamApiCallers)
  public async noteArrival(a: ArrivalNote): Promise<void> {
    // ⚠ The store has no insert-if-absent, so one account's arrivals are
    // told one at a time in this process (D61): two characters entering at
    // once must not both find no filing and both be welcomed.
    return arrivalsTelling.run(a.userId ?? '', () => tellArrival(a));
  }

  /**
   * ⭐ See {@link StreamApi.goalMetrics} (broadcast D8): the month is the
   * show's own — the host's program calendar zone, else UTC — and the
   * count is a key range over `streamAt`, cached per zone and month and
   * dropped by {@link noteArrival} once its arrival is filed. Nothing resets: last month's rows stay.
   */
  @CallSecurity(StreamApiCallers)
  public async goalMetrics(playerId: string): Promise<StreamMetrics> {
    const host = residentHost(playerId);
    if (!host) return {};
    const zone = MixinApi.isBroadcastRecorder(host) ? host.getBroadcastZone() : 'UTC';
    const month = monthIn(Date.now(), zone);
    const key = `${month.zone}|${month.period}`;
    const cached = goalCounts.get(key);
    if (cached && cached.value !== null) {
      return { 'stream-arrivals-month': { value: cached.value, period: month.period } };
    }
    const entry: GoalCount = { startMs: month.startMs, endMs: month.endMs, value: null };
    goalCounts.set(key, entry);
    const docs = await DocumentApi.findByKey(STREAM_ARRIVAL_KIND, 'streamAt', {
      min: month.startMs,
      below: month.endMs,
    });
    // An arrival filed while this read ran dropped the entry: the next read recounts.
    if (goalCounts.get(key) === entry) entry.value = docs.length;
    return { 'stream-arrivals-month': { value: docs.length, period: month.period } };
  }

  /**
   * ⭐ See {@link StreamApi.nextCrawlPass} (broadcast D6): the sources
   * gathered now, and the streamer's own crawl asked for a pass — the
   * lines it carries, in order, aged by the window. A streamer not
   * resident gets nothing (fail closed — the overlay holds its crawl).
   */
  @CallSecurity(StreamApiCallers)
  public async nextCrawlPass(playerId: string): Promise<StreamCrawlLine[]> {
    this.listen();
    const host = residentHost(playerId);
    if (!host) return [];
    const gather = await gatherCrawl(playerId);
    const now = Date.now();
    // ⚠ The follows line is worded ahead of the pass (the row is read
    // async; the pass is sync): a follow landing in between rides the next.
    const names = host.crawlWaiting(now).follows;
    const follows = names.length > 0 ? await wordFollows(names, gather.place) : null;
    return host.passCrawl(
      { standing: gather.standing, door: gather.door, wordFollows: (n) => follows ?? n.join(', ') },
      Date.now(),
    );
  }

  /**
   * See {@link StreamApi.tickerListing} — `rodney ticker`: what a pass
   * would carry, unaged (the gathered lines, the events and follows
   * waiting, the door), and the streamer's own lines.
   */
  @CallSecurity(StreamApiCallers)
  public async tickerListing(playerId: string): Promise<TickerListing> {
    this.listen();
    const windowMinutes = Math.round(tickerWindowMs() / 60_000);
    const host = residentHost(playerId);
    if (!host) return { windowMinutes, lines: [], own: [] };
    const gather = await gatherCrawl(playerId);
    const waiting = host.crawlWaiting(Date.now());
    const lines: StreamCrawlLine[] = [...waiting.events, ...gather.standing.map((c) => ({ source: c.source, text: c.text }))];
    if (waiting.follows.length > 0) {
      const follows = await wordFollows(waiting.follows, gather.place);
      if (follows !== null) lines.push({ source: 'follows', text: follows });
    }
    lines.sort((x, y) => CRAWL_ORDER.indexOf(x.source) - CRAWL_ORDER.indexOf(y.source));
    if (gather.door !== null) lines.push({ source: 'door', text: gather.door });
    return { windowMinutes, lines, own: host.getTickerLines() };
  }

  /** See {@link StreamApi.tickerPreset} — one preset by exact path, or null. */
  @CallSecurity(StreamApiCallers)
  public async tickerPreset(name: string): Promise<TickerPresetRow | null> {
    const key = name.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(key)) return null;
    const doc = await DocumentApi.read(`${TICKER_PRESETS_PREFIX}${key}`);
    if (!doc || doc.getKind() !== TICKER_PRESET_KIND) return null;
    const { words, order } = doc.getData();
    if (typeof words !== 'string' || words.trim() === '') return null;
    return { name: key, words: words.trim(), order: typeof order === 'number' ? order : Number.MAX_SAFE_INTEGER };
  }

  /** See {@link StreamApi.tickerPresets} — every installed ticker preset, by name; malformed rows skipped. */
  @CallSecurity(StreamApiCallers)
  public async tickerPresets(): Promise<TickerPresetRow[]> {
    const docs = await DocumentApi.list(TICKER_PRESETS_PREFIX);
    const rows: TickerPresetRow[] = [];
    for (const doc of docs) {
      if (doc.getKind() !== TICKER_PRESET_KIND) continue;
      const words = doc.getData().words;
      const name = doc.getPath().slice(TICKER_PRESETS_PREFIX.length);
      if (typeof words !== 'string' || words.trim() === '') {
        console.warn(`StreamApi.tickerPresets: skipping '${name}' — it has no words`);
        continue;
      }
      const order = doc.getData().order;
      rows.push({ name, words: words.trim(), order: typeof order === 'number' ? order : Number.MAX_SAFE_INTEGER });
    }
    // The row's own `order` (the list a refusal names), then the name.
    return rows.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  }

  /** See {@link StreamApi.alertPreset}. */
  @CallSecurity(StreamApiCallers)
  public async alertPreset(kind: string): Promise<AlertPreset | null> {
    return readAlertPreset(kind);
  }

  /** See {@link StreamApi.alertPresets} — a malformed row is skipped with a warning. */
  @CallSecurity(StreamApiCallers)
  public async alertPresets(): Promise<AlertPreset[]> {
    const presets: AlertPreset[] = [];
    for (const doc of await DocumentApi.list(ALERT_PRESETS_PREFIX)) {
      if (doc.getKind() !== ALERT_PRESET_KIND) continue;
      const kind = doc.getPath().slice(ALERT_PRESETS_PREFIX.length);
      try {
        presets.push(AlertPreset.fromData(kind, doc.getData()));
      } catch (err) {
        // @quiet a malformed row is skipped and named; the rest still list
        console.warn(`StreamApi.alertPresets: skipping '${kind}' — ${String(err)}`);
      }
    }
    const order = STREAM_ALERT_KINDS as readonly string[];
    return presets.sort((a, b) => order.indexOf(a.getKind()) - order.indexOf(b.getKind()));
  }

  /**
   * ⭐ See {@link StreamApi.playAlert} (D14): the preset read by path, its
   * form's words rendered as plain text with the burst's count, and the
   * alert emitted for this streamer alone. A kind with no preset installed
   * is skipped with a warning.
   */
  @CallSecurity(StreamApiCallers)
  public async playAlert(playerId: string, draft: AlertDraft, count: number): Promise<void> {
    // ⚠ Not `this.alertPreset`: that member is gated to `StreamApi`, and the
    // logic calling its own gated sibling is refused (the first drive's
    // every alert died here). The read is module-private.
    const preset = await readAlertPreset(draft.kind);
    if (!preset) {
      console.warn(`StreamApi.playAlert: no '${draft.kind}' alert preset is installed — the alert is skipped`);
      return;
    }
    const linked = draft.linked || !preset.hasUnlinked();
    const form = preset.form(linked);
    if (!form) return;
    // A gift names the burst's count; a raid its viewers; nothing else counts.
    const shown = draft.kind === 'gift' ? count : draft.count;
    const vars: Record<string, unknown> = { ...draft.vars };
    if (shown !== undefined) vars.count = shown;
    const words = Mml.stripTags(ProseApi.format(form.words, vars).toString()).replace(/\s+/g, ' ').trim();
    const alert = preset.toAlert({
      id: randomBytes(8).toString('hex'),
      linked,
      words,
      ...(shown !== undefined ? { count: shown } : {}),
      rehearsal: draft.rehearsal,
    });
    EventApi.emit(Events.StreamAlert, { playerId, alert });
  }

  /** See {@link StreamApi.noteTip}. */
  @CallSecurity(StreamApiCallers)
  public async noteTip(t: TipNote): Promise<void> {
    const host = residentHost(t.recipientPlayerId);
    if (!host || host.getStreamPhase() === 'offline') return;
    // ⭐ The character who tipped, as the room saw it — never the account's
    // Compact character: an alt is never linked to its account on stream
    // (owner, 2026-12-06; D62).
    const name = t.tipperName.trim();
    if (name.length === 0) return;
    host.raiseAlert({ kind: 'tip', linked: true, rehearsal: false, vars: { name } });
  }

  /**
   * Open (or close) ONE streamer's own channel reads — the sentinel-tune
   * presence edge, per streamer (broadcast-ready D5/D15). Driven by the
   * feed as that streamer's first overlay socket connects and their last
   * one leaves. Idempotent per player.
   */
  @CallSecurity(StreamApiCallers)
  public async setOverlayReading(playerId: string, on: boolean): Promise<void> {
    if (on) await openOverlayFor(playerId, channelsOf(playerId));
    else await closeOverlayFor(playerId);
  }

  /**
   * ⭐ Read a `rodney away` operand (D10): a bare duration is the
   * `generic` reason for that long (the shipped `rodney away 15m`); a word
   * is a reason row, optionally followed by a duration overriding its
   * default. A privacy reason never carries a countdown. An unknown word
   * that is not a duration refuses naming both readings.
   */
  @CallSecurity(StreamApiCallers)
  public async interpretAway(first: string, second?: string): Promise<StandbyReading> {
    const word = first.trim().toLowerCase();
    const asDuration = parseDurationMs(word);
    if (asDuration !== null && (second ?? '').trim() === '') {
      const generic = await readReason(GENERIC_REASON);
      if (!generic) {
        return { ok: false, refusal: 'unknown-reason', detail: `no '${GENERIC_REASON}' standby reason is installed` };
      }
      return { ok: true, reason: generic, durationMs: generic.privacy ? null : asDuration };
    }
    const reason = await readReason(word);
    if (!reason) {
      return {
        ok: false,
        refusal: 'unknown-reason',
        detail: `'${first}' is neither a standby reason nor a duration (try 15m, 1h, 1h30m, 90s)`,
      };
    }
    const overrideWord = (second ?? '').trim();
    if (overrideWord === '') return { ok: true, reason, durationMs: reason.defaultDurationMs };
    const override = parseDurationMs(overrideWord);
    if (override === null) {
      return { ok: false, refusal: 'bad-duration', detail: `can't parse duration '${overrideWord}' (try 15m, 1h, 1h30m, 90s)` };
    }
    return { ok: true, reason, durationMs: reason.privacy ? null : override };
  }

  /** Every installed standby reason, for the controls card's picker. */
  @CallSecurity(StreamApiCallers)
  public async standbyReasons(): Promise<StandbyReason[]> {
    const docs = await DocumentApi.list(REASONS_PREFIX);
    const out: StandbyReason[] = [];
    for (const doc of docs) {
      if (doc.getKind() !== REASON_KIND) continue;
      try {
        out.push(StandbyReason.fromData(doc.getPath().slice(REASONS_PREFIX.length), doc.getData()));
      } catch (err) {
        console.warn(`StreamApi.standbyReasons: skipping a malformed row — ${String(err)}`);
      }
    }
    return out.sort((a, b) => a.key.localeCompare(b.key));
  }

  /** Every installed lower-third panel row, malformed rows skipped. */
  @CallSecurity(StreamApiCallers)
  public async lowerThirdPanels(): Promise<StreamPanelRow[]> {
    const docs = await DocumentApi.list(LOWER_THIRD_PREFIX);
    const rows: StreamPanelRow[] = [];
    for (const doc of docs) {
      if (doc.getKind() !== LOWER_THIRD_KIND) continue;
      try {
        rows.push(LowerThirdPanel.fromData(doc.getPath().slice(LOWER_THIRD_PREFIX.length), doc.getData()));
      } catch (err) {
        console.warn(`StreamApi.lowerThirdPanels: skipping a malformed row — ${String(err)}`);
      }
    }
    return rows.sort((a, b) => a.key.localeCompare(b.key));
  }

  /** A shell-style duration (`15m`, `1h30m`, `90s`; bare = minutes) in ms. */
  @CallSecurity(StreamApiCallers)
  public parseDuration(word: string): number | null {
    return parseDurationMs(word);
  }

  /** A compact label for a span (`1h 30m`, `5m`, `45s`). */
  @CallSecurity(StreamApiCallers)
  public formatDuration(ms: number): string {
    const totalSec = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const min = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const parts: string[] = [];
    if (h > 0) parts.push(`${h}h`);
    if (min > 0) parts.push(`${min}m`);
    if (s > 0 && h === 0) parts.push(`${s}s`);
    return parts.length > 0 ? parts.join(' ') : '0s';
  }

  /**
   * Keep a streamer's own numbers coming while they are on air (D16) —
   * viewer counts, uptime, chat rate, who is online — to their controls
   * card only. Idempotent; the poll stops itself off air.
   */
  @CallSecurity(StreamApiCallers)
  public watchNumbers(playerId: string): void {
    this.listen();
    watchNumbersOf(playerId);
  }

  /** Register the bus listeners once per singleton (see {@link chatSub}). */
  private listen(): void {
    this.chatSub ??= EventApi.on<RelayMessageEvent>(Events.RelayMessage, (m) => this.heardRelayLine(m));
    this.reactionSub ??= EventApi.on<ReactionScopeDeltaPayload>(ReactionScopeDeltaEvent.KIND, (p) =>
      this.heardReactions(p.acts),
    );
    this.verdictSub ??= EventApi.on<CourtVerdictEvent>(Events.CourtVerdict, (v) => this.heardVerdict(v.line));
    this.officeSub ??= EventApi.on<OfficeChangedEvent>(Events.OfficeChanged, (o) => this.heardOffice(o));
  }

  /** A relayed line, counted for the chat rate and the chat signal. */
  private heardRelayLine(m: RelayMessageEvent): void {
    noteRelayLine(m);
  }

  /** In-game reactions, noted against every on-air streamer's reaction signal. */
  private heardReactions(acts: ReactionScopeDeltaPayload['acts']): void {
    noteReactions(acts);
  }

  /** ⭐ A verdict of the realm's court goes on every on-air host's crawl, as the court worded it (court D11, broadcast D9). */
  private heardVerdict(line: string): void {
    const now = Date.now();
    for (const host of onAirHosts()) {
      host.offerCrawlLine({ key: `verdict:${line}`, source: 'verdict', text: line }, now);
      // The Saxonberg brand's verdict alert (D9): its words are the court's line.
      host.raiseAlert({ kind: 'verdict', linked: true, rehearsal: false, vars: { name: line, line } });
    }
  }

  /**
   * ⭐ An office changing hands goes on every on-air host's crawl, as the
   * Compact worded it (archive D6, D37: "the livestream ticker that rodney
   * renders"). No alert: the owner ruled only the ticker line.
   */
  private heardOffice(o: OfficeChangedEvent): void {
    const now = Date.now();
    for (const host of onAirHosts()) {
      host.offerCrawlLine({ key: `office:${o.office}:${o.at}`, source: 'office', text: o.line }, now);
    }
  }

  /** See {@link StreamApi.hostsOnline}. */
  @CallSecurity(StreamApiCallers)
  public hostsOnline(): Array<Stuff & BroadcastHost> {
    return hostsOnline('');
  }

  /** See {@link StreamApi.isAnyoneOnAirAt}. */
  @CallSecurity(StreamApiCallers)
  public isAnyoneOnAirAt(placeId: string): boolean {
    // Asked by `look`, which may be somebody's in a circle: read across.
    return hostsOnline('air').some((app) =>
      SecurityApi.projectAcross(app, undefined, () => {
        const person: Stuff | null = app.getHost();
        return person !== null && MixinApi.isContainable(person) && person.getContainer()?.stuffId === placeId;
      }),
    );
  }

  /** See {@link StreamApi.offerRealmLine} — every on-air host's crawl, as the caller worded it (floor D26). */
  @CallSecurity(StreamApiCallers)
  public offerRealmLine(line: { key: string; source: 'floor'; text: string }): void {
    const now = Date.now();
    for (const host of onAirHosts()) host.offerCrawlLine({ key: line.key, source: line.source, text: line.text }, now);
  }

  /** @hook A hot reload destructs the singleton: its listeners go with it. */
  public override onDestruct(): void {
    for (const sub of [this.chatSub, this.reactionSub, this.verdictSub, this.officeSub]) sub?.unsubscribe();
    this.chatSub = null;
    this.reactionSub = null;
    this.verdictSub = null;
    this.officeSub = null;
    super.onDestruct();
  }

  /**
   * Re-open a streamer's channel reads after their program changed — a
   * no-op when no overlay of theirs is open.
   */
  @CallSecurity(StreamApiCallers)
  public async refreshOverlayReading(playerId: string): Promise<void> {
    if (!overlayReads.has(playerId)) return;
    await closeOverlayFor(playerId);
    await openOverlayFor(playerId, channelsOf(playerId));
  }

  /**
   * ⭐ The chat channels a streamer's overlay shows: the feeds of the
   * program their body runs (stream arrival D12). Handles lower-cased for
   * matching.
   */
  @CallSecurity(StreamApiCallers)
  public channelsFor(playerId: string): BroadcastChannels {
    return channelsOf(playerId);
  }

  // ---- the program (stream arrival D10–D13) -------------------------------

  /** See {@link StreamApi.createProgram}. */
  @CallSecurity(StreamApiCallers)
  public async createProgram(
    name: string,
    opts: { title?: string; owner?: string },
  ): Promise<ProgramAnswer> {
    const actor = actingPlayer();
    if (!actor) return refused('program-guest', {});
    if (!PROGRAM_NAME_RE.test(name)) return refused('program-bad-name', { name });
    // A player's own home branch — where their program is owned by default.
    const home = actor.getHomePath() ?? '';
    const owner = (opts.owner ?? '').trim().replace(/\/+$/, '') || home;
    if (!(await holdsPen(actor, owner, name))) {
      return refused('program-owner-refused', { owner });
    }
    // A program's title is on the front page (D19).
    if ((opts.title ?? '').trim() !== '') refuseIfModerated(actor, opts.title!, new ModerationNode('realm'));
    const program = new Program(name, {
      title: (opts.title ?? '').trim(),
      owner,
      ownerName: captionFor(actor, owner),
      calendar: [],
      feeds: {},
      runner: null,
    });
    const saved = await DocumentApi.saveProgram(name, program.toData(), 'create');
    if (saved === 'taken') return refused('program-name-taken', { name });
    return { ok: true, program: programCatalogue().remember(program.getPath(), program) };
  }

  /** See {@link StreamApi.amendProgram}. */
  @CallSecurity(StreamApiCallers)
  public async amendProgram(
    name: string,
    patch: ProgramPatch,
  ): Promise<ProgramAnswer> {
    const held = await this.heldProgram(name);
    if (!held.ok) return held;
    const { actor, program } = held;
    const next: Partial<ProgramData> = { ownerName: captionFor(actor, program.getOwner()) };
    if (patch.title !== undefined && patch.title.trim() !== '') {
      refuseIfModerated(actor, patch.title, new ModerationNode('realm'));
    }
    if (patch.title !== undefined) next.title = patch.title.trim();
    // ⭐ The calendar is judged here, by its value object (W8, P5): the
    // controller binds words and passes them on unread; a refusal is thrown
    // by the Agenda before anything is written.
    try {
      if (patch.calendar !== undefined) {
        next.calendar = program
          .getCalendar()
          .applying(patch.calendar, WorldClockApi.getNow().rawValue())
          .toData();
      }
    } catch (err) {
      if (err instanceof Refusal) return refused(err.reason as ProgramReason, { ...err.facts } as Record<string, string>);
      throw err;
    }
    return this.rewrite(program.with(next));
  }

  /** See {@link StreamApi.attachFeed}. */
  @CallSecurity(StreamApiCallers)
  public async attachFeed(
    name: string,
    carrier: BroadcastService,
    stated?: string,
  ): Promise<ProgramAnswer> {
    const held = await this.heldProgram(name);
    if (!held.ok) return held;
    const { actor, program } = held;
    const proven = await provenChannel(actor, carrier);
    if (!proven) return refused('no-linked-account', { carrier: carrierLabel(carrier) });
    const claim = (stated ?? '').trim();
    if (claim.length > 0 && normalizeChannel(carrier, claim) !== proven) {
      return refused('not-your-channel', { carrier: carrierLabel(carrier), stated: claim, proven });
    }
    const feeds: ProgramFeeds = {
      ...program.toData().feeds,
      [carrier]: {
        channel: proven,
        provenBy: actor.getIdentityPath() ?? '',
        provenAt: Date.now(),
      },
    };
    const answer = await this.rewrite(
      program.with({ feeds, ownerName: captionFor(actor, program.getOwner()) }),
    );
    await refreshRunnerReads(program.getRunner());
    return answer;
  }

  /** See {@link StreamApi.detachFeed}. */
  @CallSecurity(StreamApiCallers)
  public async detachFeed(name: string, carrier: BroadcastService): Promise<ProgramAnswer> {
    const held = await this.heldProgram(name);
    if (!held.ok) return held;
    const feeds: ProgramFeeds = { ...held.program.toData().feeds };
    delete feeds[carrier];
    const answer = await this.rewrite(held.program.with({ feeds }));
    await refreshRunnerReads(held.program.getRunner());
    return answer;
  }

  /** See {@link StreamApi.programListing}. */
  @CallSecurity(StreamApiCallers)
  public async programListing(
    name: string,
    carrier?: BroadcastService,
  ): Promise<ProgramListing | null> {
    return namedListing(name, carrier);
  }

  /** See {@link StreamApi.frontListing}. */
  @CallSecurity(StreamApiCallers)
  public async frontListing(
    watch?: string,
    carrier?: BroadcastService,
    nowMs: number = Date.now(),
  ): Promise<FrontShow | null> {
    let program: Program | null = null;
    if (watch && carrier && PROGRAM_NAME_RE.test(watch)) {
      const named = await readProgram(watch);
      if (named?.feedOn(carrier)) program = named;
    }
    if (!program) {
      const featured = AppApi.setting(AppSettingKeys.streamFeaturedProgram).trim().toLowerCase();
      if (!featured) return null;
      program = await readProgram(featured);
      if (!program) return null;
    }
    const show: FrontShow = listingOf(program, nowMs);
    // ⭐ D11 — the host line: the account behind the show, as the Compact
    // names it. The in-game listing never computes it.
    const hostId = program.hostPlayerId();
    const face = hostId ? await CompactApi.publicFaceOf(hostId) : null;
    if (face) show.host = { name: face.name };
    return show;
  }

  /** See {@link StreamApi.programCalendar}. */
  @CallSecurity(StreamApiCallers)
  public async programCalendar(name: string): Promise<Agenda | null> {
    return (await readProgram(name))?.getCalendar() ?? null;
  }

  /** See {@link StreamApi.comingUp}. */
  @CallSecurity(StreamApiCallers)
  public async comingUp(nowMs: number = Date.now(), limit?: number): Promise<FrontEvent[]> {
    const featured = AppApi.setting(AppSettingKeys.streamFeaturedProgram).trim().toLowerCase();
    if (!featured) return [];
    const program = await readProgram(featured);
    if (!program) return [];
    return program
      .getCalendar()
      .upcoming(nowMs, comingUpSize(limit))
      .map((o) => ({ headline: o.label, date: o.on, ...(o.atMs !== undefined ? { atMs: o.atMs } : {}) }));
  }

  /** See {@link StreamApi.runProgram}. */
  @CallSecurity(StreamApiCallers)
  public async runProgram(name: string): Promise<ProgramAnswer> {
    const held = await this.heldProgram(name);
    if (!held.ok) return held;
    const { actor: body, program } = held;
    // The chair is taken by the person's Rodney — the stream is the app's (W7).
    const actor = rodneyOf(body);
    if (!actor) return refused('app-not-installed', { app: 'Rodney', listing: 'rodney' });
    const playerId = body.getPlayerId() ?? '';
    const current = actor.getStreamProgram();
    if (actor.isOnAir() && current !== program.getPath()) {
      const now = current ? current.slice(current.lastIndexOf('/') + 1) : name;
      return refused('program-on-air', { name: now });
    }
    // ⭐ One chair at a time: the named runner keeps it while they are on
    // the air with it; otherwise they are replaced.
    const runner = program.getRunner();
    if (runner && runner !== playerId) {
      const other = rodneyOf(PlayerApi.findAvatarByPlayerId(runner));
      if (other && other.getStreamProgram() === program.getPath()) {
        if (other.isOnAir()) return refused('program-in-use', { name });
        await other.setStreamProgram(null);
      }
    }
    // Leaving the chair of the program this body ran before.
    if (current && current !== program.getPath()) await leaveChair(current, playerId);
    const answer = await this.rewrite(program.with({ runner: playerId }));
    if (!answer.ok) return answer;
    await actor.setStreamProgram(program.getPath());
    if (overlayReads.has(playerId)) {
      await closeOverlayFor(playerId);
      await openOverlayFor(playerId, channelsOf(playerId));
    }
    return answer;
  }

  /** See {@link StreamApi.programGate}. */
  @CallSecurity(StreamApiCallers)
  public async programGate(host: Stuff): Promise<ProgramGate> {
    const rodney = rodneyOf(host);
    if (!rodney || !PlayerApi.isAvatarStuff(host)) return 'no-program';
    const path = rodney.getStreamProgram();
    if (!path) return 'no-program';
    const name = path.slice(path.lastIndexOf('/') + 1);
    const program = await readProgram(name);
    if (!program) return 'no-program';
    return (await holdsPen(host, program.getOwner(), name)) ? 'ok' : 'not-your-program';
  }

  /**
   * The program `name`, read, and the acting player holding its pen — or
   * the refusal. Every owner write starts here.
   */
  private async heldProgram(
    name: string,
  ): Promise<{ ok: true; actor: Avatar; program: Program } | Extract<ProgramAnswer, { ok: false }>> {
    const actor = actingPlayer();
    if (!actor) return refused('program-guest', {});
    const program = await readProgram(name);
    if (!program) return refused('no-such-program', { name });
    if (!(await holdsPen(actor, program.getOwner(), name))) {
      return refused('not-your-program', { name });
    }
    return { ok: true, actor, program };
  }

  /** Save an existing program's next record and keep it resident. */
  private async rewrite(program: Program): Promise<ProgramAnswer> {
    const saved = await DocumentApi.saveProgram(program.getName(), program.toData(), 'update');
    if (saved === 'missing') return refused('no-such-program', { name: program.getName() });
    return { ok: true, program: programCatalogue().remember(program.getPath(), program) };
  }

  // ---- resolution helpers (private) --------------------------------------

  /** Resolve a Twitch login (cache-first) to a channel target. */
  private async resolveTwitchLogin(login: string): Promise<ResolveResult> {
    const relay = await requireRelay();
    const lower = login.trim().toLowerCase();
    const cached = relay.resolveByHandle('twitch', lower);
    if (cached) {
      return {
        ok: true,
        target: new StreamerTarget('twitch', cached.key, cached.handle),
      };
    }
    const reader = TwitchRelayReader.get();
    if (!reader.isConfigured()) return { ok: false, reason: 'no-relay' };
    const r = await reader.resolveLogin(lower);
    if (!r) return { ok: false, reason: 'unknown-target' };
    return {
      ok: true,
      target: new StreamerTarget('twitch', r.broadcasterId, r.login),
    };
  }

  /**
   * Resolve a YouTube channel/video ref to its current live chat (live-only
   * bind). `identifier` is the display handle; the key is the liveChatId.
   */
  private async resolveYoutube(identifier: string): Promise<ResolveResult> {
    const reader = YoutubeRelayReader.get();
    if (!reader.isConfigured()) return { ok: false, reason: 'no-relay' };
    const resolved = await reader.resolveChannel(identifier);
    if (resolved === 'unknown') return { ok: false, reason: 'unknown-target' };
    if (resolved === 'not-live') return { ok: false, reason: 'not-live' };
    return {
      ok: true,
      target: new StreamerTarget('youtube', resolved.liveChatId, identifier),
    };
  }

  /**
   * Resolve a Kick channel slug (cache-first) to a channel target. The
   * key is the broadcaster id — a durable, persistent bind (the Twitch
   * model; no live-only bind, no auto-untune).
   */
  private async resolveKickSlug(slug: string): Promise<ResolveResult> {
    const relay = await requireRelay();
    const lower = slug.trim().toLowerCase();
    const cached = relay.resolveByHandle('kick', lower);
    if (cached) {
      return {
        ok: true,
        target: new StreamerTarget('kick', cached.key, cached.handle),
      };
    }
    const reader = KickRelayReader.get();
    if (!reader.isConfigured()) return { ok: false, reason: 'no-relay' };
    const r = await reader.resolveSlug(lower);
    if (r === 'unknown') return { ok: false, reason: 'unknown-target' };
    return {
      ok: true,
      target: new StreamerTarget('kick', r.broadcasterId, r.slug),
    };
  }

  /**
   * Resolve a character/MQL identifier to its linked channel — Twitch
   * first, Kick fallback (a character linked to both resolves Twitch,
   * the two-way platform; deterministic). `unlinked` only when neither
   * provider resolves. (Character→YouTube is a non-goal.)
   */
  private async resolveCharacter(identifier: string): Promise<ResolveResult> {
    const name = identifier.replace(/^@/, '').trim().toLowerCase();
    if (!name) return { ok: false, reason: 'unknown-character' };
    const avatar = PlayerApi.findAvatarByName(name);
    if (!avatar) return { ok: false, reason: 'unknown-character' };
    const userId = avatar.getUser()?._id;
    const links = userId ? await AccountLink.forUser(userId) : [];
    const twitch = links.find((l) => l.provider === 'twitch');
    const kick = links.find((l) => l.provider === 'kick');

    if (twitch?.handle) {
      const resolved = await this.resolveTwitchLogin(twitch.handle);
      if (!resolved.ok) return resolved;
      return {
        ok: true,
        target: new StreamerTarget(
          'twitch',
          resolved.target.key,
          resolved.target.handle,
          MessageApi.refOf(avatar),
        ),
      };
    }

    if (kick?.handle) {
      const resolved = await this.resolveKickSlug(kick.handle);
      if (!resolved.ok) return resolved;
      return {
        ok: true,
        target: new StreamerTarget(
          'kick',
          resolved.target.key,
          resolved.target.handle,
          MessageApi.refOf(avatar),
        ),
      };
    }

    return { ok: false, reason: 'unlinked' };
  }
}

/** Unsubscribe a channel on its transport's backend reader. */
function unsubscribeReader(service: Service, key: string): void {
  if (service === 'twitch') TwitchRelayReader.get().unsubscribe(key);
  else if (service === 'youtube') YoutubeRelayReader.get().unsubscribe(key);
  else KickRelayReader.get().unsubscribe(key);
}

// ---- per-streamer overlay reading -----------------------------------------
// Each streamer's own channels (their body's, else the deploy env's seed)
// are `addTuned` under that streamer's sentinel so the reader opens via the
// presence edge; delivered lines carry the channel handle, which
// `BroadcastFeed` matches against each streamer's channels before
// forwarding. Module-level (it resets on HMR, orphaning a poll and the
// sentinel tunes; a broadcast reconnect re-drives `setOverlayReading`).

/** One streamer's open overlay reads. */
interface OverlayRead {
  playerId: string;
  sentinel: string;
  channels: BroadcastChannels;
  /** The liveChatId the sentinel is reading for this streamer's YouTube. */
  youtubeKey: string | null;
  poll: ScheduleHandle | null;
}

const overlayReads = new Map<string, OverlayRead>();

/** How many rows *Coming up* shows, and the most a caller may ask for (W8 C5). */
const COMING_UP_DEFAULT = 4;
const COMING_UP_MAX = 20;

/** The rows asked for, clamped. */
function comingUpSize(limit?: number): number {
  return typeof limit === 'number' && limit > 0
    ? Math.min(Math.floor(limit), COMING_UP_MAX)
    : COMING_UP_DEFAULT;
}

// ---- standby reasons + lower-third panels (pack documents, D2) ---------

/** Where the platform pack installs the reason rows (root + content dir). */
const REASONS_PREFIX = '/platform/standby-reasons/';
const REASON_KIND = 'standby-reason';
/** The reason a bare duration means. */
const GENERIC_REASON = 'generic';
/** Where the platform pack installs the panel rows. */
const LOWER_THIRD_PREFIX = '/platform/lower-third-panels/';
const LOWER_THIRD_KIND = 'lower-third-panel';
/** Each streamer's broadcast log, filed in their own home (broadcast D1, D59). */
const BROADCAST_LOG_LEAF = 'broadcast-log';

const STREAM_ARRIVALS_BRANCH = '/platform/stream-arrivals';
const STREAM_ARRIVAL_KIND = 'stream-arrival';
const TICKER_PRESETS_PREFIX = '/platform/ticker-presets/';
const TICKER_PRESET_KIND = 'ticker-preset';

/** Milliseconds per duration unit. */
const UNIT_MS: Readonly<Record<string, number>> = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

/** The reason row at `key`, read by path on use (P7), or null. */
async function readReason(key: string): Promise<StandbyReason | null> {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(key)) return null;
  const doc = await DocumentApi.read(`${REASONS_PREFIX}${key}`);
  if (!doc || doc.getKind() !== REASON_KIND) return null;
  return StandbyReason.fromData(key, doc.getData());
}

/**
 * Parse a shell-style duration into milliseconds: a chain of
 * `<number><unit>` segments, or a bare number read as minutes. Null on
 * anything else, and on zero.
 */
function parseDurationMs(input: string): number | null {
  const text = input.trim().toLowerCase();
  if (text.length === 0) return null;
  if (/^\d+$/.test(text)) {
    const minutes = Number(text);
    return minutes > 0 ? minutes * UNIT_MS.m! : null;
  }
  const re = /(\d+)\s*([smhd])/g;
  let total = 0;
  let consumed = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    consumed += m[0].length;
    total += Number(m[1]) * UNIT_MS[m[2] as string]!;
  }
  // Every character must belong to a segment (whitespace aside).
  if (consumed === 0 || consumed !== text.replace(/\s/g, '').length) return null;
  return total > 0 ? total : null;
}

// ---- the program's helpers (stream arrival D10–D13) -------------------------

const PROGRAM_CATALOGUE = '/platform/idea/catalogue/ProgramCatalogue';

/** The program register (the same singleton `StreamApi.programs()` answers). */
function programCatalogue(): ProgramCatalogue {
  return StuffApi.singletonSync(PROGRAM_CATALOGUE, () => new ProgramCatalogue());
}

/** A refusal answer. */
function refused(
  reason: ProgramReason,
  facts: Record<string, string>,
): Extract<ProgramAnswer, { ok: false }> {
  return { ok: false, reason, facts };
}

/**
 * The acting PLAYER — a played, non-guest body — or null. ⭐ Read from the
 * execution context, never a parameter (P14): nobody can name somebody
 * else as the one acting.
 */
/**
 * ⭐ The admission question (moderation-go-live D2, D19) for what a
 * streamer's audience reads — a relayed line, a program's title: asked of
 * the speaker before anything leaves. Thrown; the command's root words it.
 */
function refuseIfModerated(speaker: Stuff, text: string, node: ModerationNode, where?: string): void {
  if (!MixinApi.isCitizen(speaker)) return;
  const refused = speaker.expressionRefusal({ kind: 'speech', node, ...(where ? { where } : {}), text, freeSlots: [], private: false });
  if (refused) throw refused;
}

function actingPlayer(): Avatar | null {
  const actor = ExecutionContextApi.getActor() as Stuff | null;
  if (!actor || !PlayerApi.isAvatarStuff(actor)) return null;
  if (actor.getIsGuest() || !actor.getPlayerId()) return null;
  return actor;
}

/**
 * ⭐ **Whose pen** (D11): may `actor` write under `owner`? The document
 * store's own write gate, asked of a path inside the owner's branch — it
 * answers a player's own home and a committee's branch alike, so nobody
 * here asks what kind of owner it is.
 */
async function holdsPen(actor: Avatar, owner: string, name: string): Promise<boolean> {
  if (!owner.startsWith('/')) return false;
  // The ordinary save's own gate (your home, else the title), asked of a
  // path inside the owner's branch — one rule for whose pen it is.
  return DocumentApi.mayWrite(actor, `${owner}/programs/${name}`);
}

/**
 * The owner's caption for a page (D11): the writer's own name when the
 * owner is their home, else the institution's last word. Re-captured on
 * every owner write.
 */
function captionFor(actor: Avatar, owner: string): string {
  if (owner === actor.getHomePath()) return actor.getName() || actor.getPresentation();
  return owner.split('/').filter(Boolean).pop() ?? owner;
}

/** A program by its short name, read (null when there is none). */
async function readProgram(name: string): Promise<Program | null> {
  if (!PROGRAM_NAME_RE.test(name)) return null;
  const path = `${PROGRAMS_BRANCH}/${name}`;
  const catalogue = programCatalogue();
  const resident = catalogue.peek(path);
  if (resident) return resident;
  try {
    return await catalogue.ensure(path);
  } catch {
    // @quiet no document at that path, or not a program: there is no such
    // program, and every caller answers `no-such-program` for it.
    return null;
  }
}

/** The carrier as a person says it. */
function carrierLabel(carrier: BroadcastService): string {
  return carrier === 'youtube' ? 'YouTube' : carrier === 'kick' ? 'Kick' : 'Twitch';
}

/** A channel in the form the embed uses: Twitch and Kick lower-cased. */
function normalizeChannel(carrier: BroadcastService, channel: string): string {
  return carrier === 'youtube' ? channel.trim() : channel.trim().toLowerCase();
}

/**
 * ⭐ The actor's OWN channel on `carrier`, read from their linked account
 * (D13) — a stored field, no call to the carrier — or null when they have
 * none: Twitch's login, Kick's slug (empty when the account has no
 * channel), the stepped-up YouTube channel id.
 */
async function provenChannel(actor: Avatar, carrier: BroadcastService): Promise<string | null> {
  const userId = actor.getUser()?._id;
  if (!userId) return null;
  // Twitch's login, Kick's slug, the stepped-up YouTube channel id — each
  // its link's own (a YouTube link is keyed by its channel).
  const [link] = await AccountLink.forUser(userId, carrier);
  if (!link) return null;
  const channel = normalizeChannel(carrier, carrier === 'youtube' ? link.externalId : link.handle);
  return channel.length > 0 ? channel : null;
}

/**
 * ⭐ **On air** (D12): the program's runner is a resident body running THIS
 * program and on the air. Not resident → off air. Two followed references,
 * never a scan of who is online.
 */
function programIsOnAir(program: Program): boolean {
  const runner = program.getRunner();
  if (!runner) return false;
  const rodney = residentHost(runner);
  if (!rodney) return false;
  return rodney.getStreamProgram() === program.getPath() && rodney.isOnAir();
}

/** The named program's listing — with `carrier`, only one fed there. */
async function namedListing(
  name: string,
  carrier?: BroadcastService,
  nowMs: number = Date.now(),
): Promise<ProgramListing | null> {
  const program = await readProgram(name);
  if (!program) return null;
  if (carrier && !program.feedOn(carrier)) return null;
  return listingOf(program, nowMs);
}

/**
 * A program's public facts — the wire listing (D14). `nowMs` places the
 * next show (front-page-sources D19, D30): the schedule's words and the
 * one derived instant the page and the tile both read.
 */
function listingOf(program: Program, nowMs: number = Date.now()): ProgramListing {
  const feeds: ProgramListing['feeds'] = {};
  for (const carrier of program.feedCarriers()) {
    const feed = program.feedOn(carrier);
    if (feed) feeds[carrier] = feed.channel;
  }
  const out: ProgramListing = {
    name: program.getName(),
    title: program.getTitle(),
    live: programIsOnAir(program),
    feeds,
  };
  if (program.getOwnerName()) out.ownerName = program.getOwnerName();
  const schedule = program.scheduleInWords(nowMs);
  if (schedule) out.schedule = schedule;
  const next = program.nextShowAt(nowMs);
  if (next !== null) out.nextShowAt = next;
  return out;
}

/**
 * Leave the chair of the program at `path` when `playerId` holds it — no
 * pen needed to stand up. A program nobody runs keeps its record.
 */
async function leaveChair(path: string, playerId: string): Promise<void> {
  const program = await readProgram(path.slice(path.lastIndexOf('/') + 1));
  if (!program || program.getRunner() !== playerId) return;
  const next = program.with({ runner: null });
  if ((await DocumentApi.saveProgram(next.getName(), next.toData(), 'update')) === 'saved') {
    programCatalogue().remember(next.getPath(), next);
  }
}

/** Re-open a runner's overlay reads after their program's feeds changed. */
async function refreshRunnerReads(runner: string | null): Promise<void> {
  if (!runner || !overlayReads.has(runner)) return;
  await closeOverlayFor(runner);
  await openOverlayFor(runner, channelsOf(runner));
}

/** sha256 hex of a raw stream token — what is stored and looked up. */
function hashToken(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

/**
 * See {@link StreamLogic.channelsFor}. ⭐ The feeds of the program the body
 * runs (stream arrival D12) — a synchronous read, because the program is
 * resident whenever the body citing it is (its setter loads it). No
 * environment variable names anybody's channel any more (D15).
 */
function channelsOf(playerId: string): BroadcastChannels {
  // An open overlay read knows its channels — including a YouTube channel
  // found through the streamer's own login (D12) rather than named.
  const open = overlayReads.get(playerId);
  if (open) return { ...open.channels };
  const path = residentHost(playerId)?.getStreamProgram() ?? null;
  const program = path ? programCatalogue().peek(path) : null;
  const out: BroadcastChannels = {};
  if (!program) return out;
  for (const service of BROADCAST_SERVICES) {
    const channel = program.feedOn(service)?.channel;
    if (channel) out[service] = channel;
  }
  return out;
}

/** Open one streamer's channel reads. Idempotent per player. */
async function openOverlayFor(playerId: string, channels: BroadcastChannels): Promise<void> {
  if (overlayReads.has(playerId)) return;
  const relay = await requireRelay();
  const read: OverlayRead = {
    playerId,
    sentinel: relay.overlaySentinelFor(playerId),
    channels,
    youtubeKey: null,
    poll: null,
  };
  overlayReads.set(playerId, read);
  await openOverlayTwitch(relay, read);
  await openOverlayKick(relay, read);
  await openOverlayYoutube(relay, read);
  startOverlayYoutubePoll(playerId, read);
}

/** Close one streamer's channel reads. A no-op when none are open. */
async function closeOverlayFor(playerId: string): Promise<void> {
  const open = overlayReads.get(playerId);
  if (!open) return;
  overlayReads.delete(playerId);
  const relay = await requireRelay();
  stopOverlayYoutubePoll(open);
  closeOverlayTwitch(relay, open);
  closeOverlayKick(relay, open);
  closeOverlayYoutube(relay, open);
}

async function openOverlayTwitch(relay: StreamRelay, read: OverlayRead): Promise<void> {
  const login = read.channels.twitch?.toLowerCase();
  if (!login) return;
  const reader = TwitchRelayReader.get();
  if (!reader.isConfigured()) return;
  let key = relay.resolveByHandle('twitch', login)?.key;
  if (!key) {
    const r = await reader.resolveLogin(login);
    if (!r) return;
    key = r.broadcasterId;
  }
  if (relay.addTuned(read.sentinel, 'twitch', key, login)) {
    reader.subscribe(key);
  }
}

function closeOverlayTwitch(relay: StreamRelay, read: OverlayRead): void {
  const login = read.channels.twitch?.toLowerCase();
  if (!login) return;
  const res = relay.removeTuned(read.sentinel, 'twitch', login);
  if (res.emptied && res.key) TwitchRelayReader.get().unsubscribe(res.key);
}

async function openOverlayKick(relay: StreamRelay, read: OverlayRead): Promise<void> {
  const slug = read.channels.kick?.toLowerCase();
  if (!slug) return;
  const reader = KickRelayReader.get();
  if (!reader.isConfigured()) return;
  let key = relay.resolveByHandle('kick', slug)?.key;
  if (!key) {
    const r = await reader.resolveSlug(slug);
    if (r === 'unknown') return;
    key = r.broadcasterId;
  }
  if (relay.addTuned(read.sentinel, 'kick', key, slug)) {
    await reader.subscribe(key);
  }
}

function closeOverlayKick(relay: StreamRelay, read: OverlayRead): void {
  const slug = read.channels.kick?.toLowerCase();
  if (!slug) return;
  const res = relay.removeTuned(read.sentinel, 'kick', slug);
  if (res.emptied && res.key) KickRelayReader.get().unsubscribe(res.key);
}

async function openOverlayYoutube(relay: StreamRelay, read: OverlayRead): Promise<void> {
  const reader = YoutubeRelayReader.get();
  if (!reader.isConfigured()) return;
  // ⭐ The streamer's own login first (D12): their active broadcast for one
  // quota unit. The named channel's `search.list` is the fallback, for a
  // streamer who has not stepped up yet.
  const linked = await linkedYoutubeLive(read.playerId);
  if (linked) {
    const chan = read.channels.youtube ?? linked.channelId;
    read.channels.youtube = chan;
    if (relay.addTuned(read.sentinel, 'youtube', linked.liveChatId, chan)) {
      await reader.subscribe(linked.liveChatId);
    }
    read.youtubeKey = linked.liveChatId;
    return;
  }
  const chan = read.channels.youtube;
  if (!chan) return;
  const resolved = await reader.resolveChannel(chan);
  if (typeof resolved === 'string') return; // not-live / unknown → poll catches it
  const key = resolved.liveChatId;
  if (relay.addTuned(read.sentinel, 'youtube', key, chan)) {
    await reader.subscribe(key);
  }
  read.youtubeKey = key;
}

/**
 * The streamer's own live YouTube broadcast through their stepped-up
 * Google login, or null (not resident, not linked, not live). One quota
 * unit — never a search.
 */
async function linkedYoutubeLive(
  playerId: string,
): Promise<{ liveChatId: string; videoId: string; channelId: string; token: string } | null> {
  const avatar = PlayerApi.findAvatarByPlayerId(playerId);
  const userId = avatar?.getUser()?._id;
  const [link] = userId ? await AccountLink.forUser(userId, 'youtube') : [];
  if (!link?.refreshToken) return null;
  const token = await YoutubeClient.get().userToken(link.refreshToken);
  if (!token) return null;
  const live = await YoutubeClient.get().liveBroadcastOfUser(token);
  if (!live) return null;
  return { ...live, channelId: link.externalId, token };
}

function closeOverlayYoutube(relay: StreamRelay, read: OverlayRead): void {
  read.youtubeKey = null;
  const chan = read.channels.youtube;
  if (!chan) return;
  const res = relay.removeTuned(read.sentinel, 'youtube', chan);
  if (res.emptied && res.key) YoutubeRelayReader.get().unsubscribe(res.key);
}

/**
 * A light live-status poll re-resolving a streamer's YouTube channel to
 * catch a stream restart (a new `activeLiveChatId`). A `search.list` is
 * quota-costly, so the interval is deliberately slow (AppSetting).
 */
function startOverlayYoutubePoll(playerId: string, read: OverlayRead): void {
  if (read.poll || !YoutubeRelayReader.get().isConfigured()) return;
  read.poll = ScheduleApi.recurring(overlayPollIntervalMs(), () => {
    void reresolveOverlayYoutube(playerId);
  });
}

function stopOverlayYoutubePoll(read: OverlayRead): void {
  if (!read.poll) return;
  ScheduleApi.cancel(read.poll);
  read.poll = null;
}

async function reresolveOverlayYoutube(playerId: string): Promise<void> {
  const read = overlayReads.get(playerId);
  const reader = YoutubeRelayReader.get();
  if (!read || !reader.isConfigured()) return;
  const relay = await requireRelay();
  const linked = await linkedYoutubeLive(playerId);
  let chan = read.channels.youtube;
  let newKey: string | null;
  if (linked) {
    chan = chan ?? linked.channelId;
    read.channels.youtube = chan;
    newKey = linked.liveChatId;
  } else {
    if (!chan) return;
    const resolved = await reader.resolveChannel(chan);
    newKey = typeof resolved === 'string' ? null : resolved.liveChatId;
  }
  if (newKey === read.youtubeKey) return; // unchanged
  // The streamer restarted (or went offline). Drop the sentinel from the
  // old stream (by exact key — the handle cache may have moved), then bind
  // the new.
  if (read.youtubeKey) {
    const res = relay.removeTunedByKey(read.sentinel, 'youtube', read.youtubeKey);
    if (res.emptied) YoutubeRelayReader.get().unsubscribe(read.youtubeKey);
  }
  read.youtubeKey = newKey;
  if (newKey && chan && relay.addTuned(read.sentinel, 'youtube', newKey, chan)) {
    await reader.subscribe(newKey);
  }
}

// ---- the streamer's own numbers (D16) --------------------------------------
// Viewer counts, uptime, chat rate and who is online go to the STREAMER'S
// client only (`stream.state` via `loadControls`), never to the feed. One
// poll per streamer while they are on air; it stops itself when they are not.

const numberPolls = new Map<string, ScheduleHandle>();
/** Relay-line timestamps per streamer, the last five minutes (chat rate). */
const chatLines = new Map<string, number[]>();
const CHAT_WINDOW_MS = 5 * 60_000;

function statsPollMs(): number {
  try {
    const n = Number(AppApi.setting(AppSettingKeys.streamStatsPollMs));
    return Number.isFinite(n) && n > 0 ? n : 60_000;
  } catch {
    return 60_000;
  }
}

/** Count a relayed line against every streamer whose channel it is. */
function noteRelayLine(m: RelayMessageEvent): void {
  const handle = m.channelHandle.trim().toLowerCase();
  for (const playerId of numberPolls.keys()) {
    const own = channelsOf(playerId)[m.service];
    if (!own || own.trim().toLowerCase() !== handle) continue;
    const now = Date.now();
    const lines = (chatLines.get(playerId) ?? []).filter((t) => t > now - CHAT_WINDOW_MS);
    lines.push(now);
    chatLines.set(playerId, lines);
    // ⭐ The chat signal (broadcast D5): the same line, against the
    // broadcast's own running rate.
    const reading = signalWatches.get(playerId)?.chat.note(now) ?? null;
    if (reading) markSignal(playerId, reading);
  }
}

// ---- the broadcast's signals (broadcast D5) --------------------------------
// While a streamer is on air (their numbers poll runs), two rate watches:
// their own chat, and the realm's in-game reactions (reactions are
// world-public — every overlay already gets them). A spike is written into
// the broadcast log as a signal mark; the log enforces the gap.

/** Each on-air streamer's two watches, opened with their numbers poll. */
const signalWatches = new Map<string, { chat: SignalWatch; reactions: SignalWatch }>();
/** The last count seen per act and emote — what a reaction delta rose by. */
const reactionCounts = new Map<string, Map<string, number>>();
/** How many acts' counts are kept (oldest forgotten first). */
const REACTION_ACTS_KEPT = 2_000;

/** A signal tuning setting, or its shipped default when unreadable. */
function signalSetting(key: string, fallback: number): number {
  try {
    const n = Number(AppApi.setting(key));
    return Number.isFinite(n) && n > 0 ? n : fallback;
  } catch {
    // @quiet an unreadable setting falls back to the shipped default
    return fallback;
  }
}

/** Open a streamer's two watches, tuned by the `stream.signal*` settings. */
function openSignalWatches(playerId: string): void {
  if (signalWatches.has(playerId)) return;
  const now = Date.now();
  const tuning = {
    factor: signalSetting(AppSettingKeys.streamSignalFactor, 3),
    floor: signalSetting(AppSettingKeys.streamSignalFloor, 5),
    windowMs: signalSetting(AppSettingKeys.streamSignalWindowMs, 60_000),
  };
  signalWatches.set(playerId, {
    chat: new SignalWatch('chat', now, tuning),
    reactions: new SignalWatch('reactions', now, tuning),
  });
}

/**
 * Sum each act's rise since its last delta, by emote, and note it against
 * every on-air streamer's reaction watch, labelled by the emote.
 */
function noteReactions(acts: ReactionScopeDeltaPayload['acts']): void {
  const rises = new Map<string, number>();
  for (const act of acts) {
    const seen = reactionCounts.get(act.commandId) ?? new Map<string, number>();
    for (const bucket of act.buckets) {
      const rise = bucket.count - (seen.get(bucket.emote) ?? 0);
      if (rise > 0) rises.set(bucket.emote, (rises.get(bucket.emote) ?? 0) + rise);
      seen.set(bucket.emote, bucket.count);
    }
    reactionCounts.delete(act.commandId);
    reactionCounts.set(act.commandId, seen);
  }
  while (reactionCounts.size > REACTION_ACTS_KEPT) {
    const oldest = reactionCounts.keys().next().value;
    if (oldest === undefined) break;
    reactionCounts.delete(oldest);
  }
  if (rises.size === 0) return;
  const now = Date.now();
  for (const [playerId, watches] of signalWatches) {
    let reading: SignalReading | null = null;
    for (const [emote, rise] of rises) reading = watches.reactions.note(now, rise, emote) ?? reading;
    if (reading) markSignal(playerId, reading);
  }
}

/**
 * Write a signal into the streamer's log (skipped inside the gap; refused
 * off air). A log that cannot be filed is logged — a signal never fails the
 * relay line or the reaction that raised it.
 */
function markSignal(playerId: string, reading: SignalReading): void {
  const host = residentHost(playerId);
  if (!host || !MixinApi.isBroadcastRecorder(host)) return;
  host.markMoment('signal', null, reading).catch((err: unknown) => {
    console.warn(`StreamLogic: a ${reading.source} signal for ${playerId} was not filed — ${String(err)}`);
  });
}

/** Start a streamer's numbers poll if they are on air and none runs. */
function watchNumbersOf(playerId: string): void {
  const host = residentHost(playerId);
  if (!host || !host.isOnAir()) return;
  if (numberPolls.has(playerId)) return;
  openSignalWatches(playerId);
  numberPolls.set(
    playerId,
    ScheduleApi.recurring(statsPollMs(), () => {
      void pushNumbers(playerId).catch((err: unknown) => numbersFailed(playerId, err));
    }),
  );
  void pushNumbers(playerId).catch((err: unknown) => numbersFailed(playerId, err));
}

/** A numbers poll that threw: named, and the next poll still runs. */
function numbersFailed(playerId: string, err: unknown): void {
  console.warn(`StreamLogic: the numbers poll for ${playerId} failed — ${String(err)}`);
}

function stopNumbersOf(playerId: string): void {
  const handle = numberPolls.get(playerId);
  if (handle) ScheduleApi.cancel(handle);
  numberPolls.delete(playerId);
  chatLines.delete(playerId);
  signalWatches.delete(playerId);
  followerReads.delete(playerId);
}

async function pushNumbers(playerId: string): Promise<void> {
  const host = residentHost(playerId);
  if (!host || !host.isOnAir()) {
    stopNumbersOf(playerId);
    return;
  }
  const channels = channelsOf(playerId);
  const twitch = channels.twitch ? await TwitchRelayReader.get().streamOf(channels.twitch) : null;
  const linked = await linkedYoutubeLive(playerId);
  const youtube = linked ? await YoutubeClient.get().liveNumbersOf(linked.videoId, linked.token) : null;
  const now = Date.now();
  const lines = (chatLines.get(playerId) ?? []).filter((t) => t > now - CHAT_WINDOW_MS);
  const starts = [twitch?.startedAt, youtube?.startedAt].filter(
    (t): t is number => typeof t === 'number',
  );
  await pollTwitchFollows(playerId);
  host.loadControls({
    viewers: { twitch: twitch?.viewers ?? null, youtube: youtube?.viewers ?? null },
    startedAt: starts.length > 0 ? Math.min(...starts) : null,
    chatRate: lines.length / (CHAT_WINDOW_MS / 60_000),
    online: SocialApi.online().map((a) => a.getName() || a.getPresentation()),
  });
}

function overlayPollIntervalMs(): number {
  try {
    const n = Number(AppApi.setting(AppSettingKeys.youtubeOverlayPollIntervalMs));
    return Number.isFinite(n) && n > 0 ? n : 900_000;
  } catch {
    return 900_000;
  }
}

let relayRef: StreamRelay | null = null;

async function requireRelay(): Promise<StreamRelay> {
  if (relayRef) return relayRef;
  relayRef = await StuffApi.singleton<StreamRelay>(RELAY_PATH);
  return relayRef;
}

/**
 * Resolve the relay speaker for an inbound line. Twitch/Kick: a linked
 * player with an online Avatar → `external-linked` (carries the Avatar
 * ref); otherwise → `external`. YouTube: always `external` (no channel
 * stored → no reverse link this cycle). Honest-to-origin either way.
 */
/**
 * The account a chatter's platform id is linked to, or null — what a
 * linked chatter's relayed line answers to (moderation-go-live D10).
 */
async function linkedAccountOf(service: Service, senderUserId: string): Promise<string | null> {
  if (!senderUserId) return null;
  // A Twitch or Kick user id, or (broadcast D10) the YouTube channel a
  // Google sign-in stepped up with — *Link YouTube*, in every account's
  // Settings, makes that link. One resolve for all three (D31).
  const link = await AccountLink.of(service, senderUserId);
  if (!link?.userId) return null;
  return (await User.findById<User>(link.userId))?._id ?? null;
}

async function resolveSpeaker(
  service: Service,
  senderUserId: string,
  display: string,
  linkedUserId: string | null,
): Promise<RelaySpeaker> {
  // The chatter's platform id rides the speaker (N17): what a sanction on
  // an unlinked chatter attaches to, and what a platform ban retracts by.
  const externalId = senderUserId ? { externalId: senderUserId } : {};
  if (service !== 'youtube') {
    const linked = linkedOnlineAvatar(linkedUserId ?? undefined);
    if (linked) {
      return { kind: 'external-linked', service, externalName: display, ref: linked, ...externalId };
    }
  }
  return { kind: 'external', service, externalName: display, ...externalId };
}

/** How each platform is named in a notice (`bobalu's Twitch chat`). */
const SERVICE_WORDS: Readonly<Record<Service, string>> = { twitch: 'Twitch', youtube: 'YouTube', kick: 'Kick' };

/** The online Avatar ref for a user id, or null. */
function linkedOnlineAvatar(userId: string | undefined) {
  if (!userId) return null;
  const avatar = PlayerApi.findAvatarByUserId(userId);
  return avatar ? MessageApi.refOf(avatar) : null;
}

// ---- platform support events (broadcast D10) --------------------------------
// The three readers normalize subs, gifts, bits, raids, memberships, Super
// Chats and follows to one shape and hand them to `dispatchSupport`. Twitch
// follows have no notification on the reader's grant: they are read with the
// STREAMER'S own token inside the numbers poll and diffed against the last
// read. Build 0b adds money at `deliverSupport`.

/** Each on-air streamer's Twitch followers seen so far (ids); absent until the first read, which is the baseline. */
const followerReads = new Map<string, Set<string>>();

/** The resident hosts on air whose own channel on `service` is `handle`. */
function channelHosts(service: Service, handle: string): Array<Stuff & BroadcastHost> {
  const want = handle.trim().toLowerCase();
  return onAirHosts().filter((host) => {
    const playerId = host.getStreamerId();
    const own = playerId ? channelsOf(playerId)[service] : undefined;
    return own !== undefined && own.trim().toLowerCase() === want;
  });
}

/** Where each platform's split row is read — the Receivership's (capital-faucet D5). */
const SPLITS_ROOT = '/compact/executive/organization/capital/splits';

/** A service's split row, parsed, or null (a malformed row warns). */
async function readSplit(service: string): Promise<CapitalSplit | null> {
  const doc = await DocumentApi.read(`${SPLITS_ROOT}/${service}`);
  if (!doc) return null;
  try {
    return new CapitalSplit(doc.getData() as Record<string, unknown>);
  } catch (err) {
    // @quiet a malformed split row is warned; the channel receives nothing until it is fixed
    console.warn(`StreamLogic: the ${service} split row is malformed:`, err);
    return null;
  }
}

/** Is `handle` (folded) the channel `service`'s split row names as receiving (D7)? */
async function receives(service: string, handle: string): Promise<CapitalSplit | null> {
  const split = await readSplit(service);
  return split?.channel && split.channel === handle ? split : null;
}

/** Hundredths of `currency` as the giver would read them (`$4.99`, `¥1,000`). */
function moneyWords(hundredths: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(hundredths / 100);
  } catch {
    // @quiet an unknown currency code prints as a plain amount with its code; the figure is unchanged
    return `${(hundredths / 100).toFixed(2)} ${currency}`;
  }
}

/** A split row's template, rendered to plain words. */
function renderSplitWords(template: string, vars: Record<string, unknown>): string {
  try {
    return Mml.stripTags(ProseApi.format(template, vars).toString()).trim();
  } catch (err) {
    // @quiet a template that does not render prints as written; warned, the gift is still recorded
    console.warn('StreamLogic: a split row template did not render:', err);
    return template;
  }
}

/**
 * ⭐ Value one money event and hand it to the standing ledger (capital-faucet
 * D7; one standing R4 — payment integration is the intake's, not standing's):
 * the channel it came in on must be the one its split row names as
 * receiving; the split row prices it at the time it arrived, in US dollars
 * or not at all; its words are the row's. The broadcast on air, when a host
 * whose own channel it is is on air. Standing decides what it earns. A
 * failure is logged and the alert still plays: the ledger never gates it.
 */
async function recordCapital(
  service: Service,
  handle: string,
  n: NormalizedSupport,
  hosts: Array<Stuff & BroadcastHost>,
): Promise<void> {
  try {
    const split = await receives(service, handle);
    if (!split) return;
    const host = hosts[0];
    let onAir: { title: string; startedAt: number; zone: string } | null = null;
    if (host) {
      onAir = MixinApi.isBroadcastRecorder(host) ? await host.currentBroadcast() : null;
      onAir ??= { title: handle, startedAt: Date.now(), zone: 'UTC' };
    }
    const money = n.money ?? {};
    const at = Date.now();
    const product = money.prime ? 'prime' : money.sticker ? 'supersticker' : n.kind;
    const value = split.valueOf(product, {
      ...(n.count !== undefined ? { count: n.count } : {}),
      ...(money.tier !== undefined ? { tier: money.tier } : {}),
      ...(money.level !== undefined ? { level: money.level } : {}),
      ...(money.amountMicros !== undefined ? { amountMicros: money.amountMicros } : {}),
      ...(money.currency !== undefined ? { currency: money.currency } : {}),
    }, at);
    const vars: Record<string, unknown> = {
      count: n.count ?? 1,
      tier: money.tier ?? '',
      tierWord: money.tier ? String(Math.round(Number(money.tier) / 1000) || money.tier) : '',
      level: money.level ?? '',
      amount: money.amountMicros !== undefined && money.currency ? moneyWords(Math.round(money.amountMicros / 10_000), money.currency) : '',
    };
    if (value.ok) {
      if (value.paid !== undefined) vars['paid'] = moneyWords(value.paid, 'USD');
      if (value.kept !== undefined) vars['kept'] = moneyWords(value.kept, 'USD');
      vars['net'] = moneyWords(value.net, 'USD');
    }
    const label = value.label ? renderSplitWords(value.label, vars) : product;
    const heldTemplate = value.held ?? value.label;
    const holder = product === 'prime' ? PRIME_HOLDER : n.supporterId ? `${service}:${n.supporterId}` : undefined;
    await StandingApi.recordGift({
      ...(holder !== undefined ? { holder } : {}),
      ...(n.supporterDisplay ? { display: n.supporterDisplay } : {}),
      source: {
        service,
        channel: handle,
        product,
        ...(n.eventId ? { eventId: n.eventId } : {}),
        ...(n.count !== undefined ? { count: n.count } : {}),
        ...(money.tier !== undefined ? { tier: money.tier } : {}),
        ...(money.level !== undefined ? { level: money.level } : {}),
      },
      value: value.ok
        ? {
            ok: true,
            ...(value.paid !== undefined ? { paid: value.paid } : {}),
            ...(value.kept !== undefined ? { kept: value.kept } : {}),
            net: value.net,
            split: { path: `${SPLITS_ROOT}/${service}`, from: value.from },
          }
        : value.outcome === 'not-usd'
          ? { ok: false, outcome: 'not-usd', currency: value.currency, amount: value.amount }
          : { ok: false, outcome: 'unpriced', currency: money.currency ?? 'USD' },
      label,
      heldLabel: heldTemplate ? renderSplitWords(heldTemplate, vars) : label,
      ...(value.ok ? { words: renderSplitWords(value.words, vars) } : {}),
      at,
      onAir,
    });
  } catch (err) {
    // @quiet logged loudly; the ledger never gates the alert — the support event still plays
    console.error(`StreamLogic: the standing ledger could not record a ${service} ${n.kind}:`, err);
  }
}

/** The Compact character's name of the account a platform id is linked to, or null. */
async function linkedFaceOf(service: Service, supporterId: string): Promise<string | null> {
  const userId = await linkedAccountOf(service, supporterId);
  if (!userId) return null;
  const user = await User.findById<User>(userId);
  const playerId = user?.compactCharacterId() ?? null;
  if (!playerId) return null;
  return (await CompactApi.publicFaceOf(playerId))?.name ?? null;
}

/**
 * ⭐ Deliver one support event to the hosts whose channel it came in on
 * (broadcast D9, D10). A LINKED supporter is named by their Compact
 * character; an unlinked one by their platform name, which is outside text
 * going on screen and so is asked of the host's relay filter first (a
 * refused name drops the alert or the follow line, with a warning). A raid
 * names its channel, which is public — the same words either way. A follow
 * is a crawl line and a count, never an alert; gifts from one gifter
 * collapse into one alert inside the burst window. ⭐ The seam build 0b
 * widens: money rides the same event here.
 */
async function deliverSupport(
  hosts: Array<Stuff & BroadcastHost>,
  service: Service,
  handle: string,
  n: NormalizedSupport,
): Promise<void> {
  const count = n.kind === 'gift' ? Math.max(1, n.count ?? 1) : n.kind === 'raid' ? n.count : undefined;
  // ⭐ The tally counts the act before anything decides the alert (D61):
  // an anonymous sub or gift is still a sub — only its alert is dropped.
  const tallied = n.kind === 'follow' ? 'follows' : n.kind === 'sub' || n.kind === 'member' || n.kind === 'gift' ? 'subs' : null;
  if (tallied !== null) {
    for (const host of hosts) {
      if (MixinApi.isBroadcastRecorder(host)) host.countForBroadcast(tallied, n.kind === 'gift' ? (count ?? 1) : 1);
    }
  }
  if (!n.supporterId || !n.supporterDisplay) {
    console.warn(`StreamLogic: a ${service} ${n.kind} with no supporter to name was counted, and its alert dropped`);
    return;
  }
  const face = n.kind === 'raid' ? null : await linkedFaceOf(service, n.supporterId);
  const linked = face !== null;
  const name = face ?? n.supporterDisplay;
  const external: Omit<ExternalAsk, 'text'> = {
    service,
    externalId: n.supporterId,
    login: n.supporterDisplay,
    display: n.supporterDisplay,
    subjectKey: `${service}:${n.supporterId}`,
    node: `relay:${service}:${n.channelKey}`,
    where: `${handle}'s ${SERVICE_WORDS[service]} chat`,
  };
  const now = Date.now();
  // Asked ONCE for the event, never once per host or per gift (D41).
  const admitted = linked || (await nameAdmitted(external, name, now));
  if (n.kind === 'follow') {
    const shown = admitted;
    if (!shown) console.warn(`StreamLogic: a ${service} follow line was dropped — the host's filter refused the follower's name`);
    for (const host of hosts) {
      if (shown) host.offerCrawlFollow({ key: `${service}:${n.supporterId}`, name }, now);
    }
    return;
  }
  const draft: AlertDraft = {
    kind: n.kind,
    linked,
    rehearsal: false,
    vars: {
      name,
      ...(linked ? {} : { platform: SERVICE_WORDS[service] }),
      ...(n.months !== undefined && n.months > 1 ? { months: n.months } : {}),
    },
    ...(count !== undefined ? { count } : {}),
  };
  const burstKey = n.kind === 'gift' ? `gift:${service}:${n.supporterId}` : null;
  if (!admitted) console.warn(`StreamLogic: a ${n.kind} alert was dropped — the host's filter refused the supporter's name`);
  if (admitted) for (const host of hosts) host.raiseAlert(draft, burstKey);
}

/**
 * A supporter's name and the filter's answer, kept for the burst window
 * (D41) — the PROMISE, so events arriving together share one ask (a gift
 * burst's notices land concurrently; the second drive caught them each
 * asking before the first answer came back).
 */
const nameVerdicts = new Map<string, { at: number; admitted: Promise<boolean> }>();

/**
 * Whether an unlinked supporter's platform name may go on screen — asked of
 * the host's relay filter (`ModerationApi.admitExternal`, the name as the
 * text). ⭐ One answer serves the burst window: the filter counts what it
 * is asked against the asker's chat allowance, so eight gift subs asking
 * the same name eight times tripped the repeat rule and dropped five of
 * them (the first drive) — and spent the gifter's own chat allowance.
 */
async function nameAdmitted(external: Omit<ExternalAsk, 'text'>, name: string, now: number): Promise<boolean> {
  const windowMs = signalSetting(AppSettingKeys.streamAlertBurstMs, 10_000);
  for (const [key, v] of nameVerdicts) if (now - v.at > windowMs) nameVerdicts.delete(key);
  const key = `${external.subjectKey}\n${name}`;
  const kept = nameVerdicts.get(key);
  if (kept) return kept.admitted;
  const admitted = ModerationApi.admitExternal({ ...external, text: name }).then((refused) => refused === null);
  nameVerdicts.set(key, { at: now, admitted });
  void admitted.catch(() => {
    // @quiet a failed ask is not an answer: forgotten so the next event asks again; the caller awaits the same promise and sees the failure
    nameVerdicts.delete(key);
  });
  return admitted;
}

/** The streamer's own Twitch link when it has granted the follower read, else null. */
async function followerGrantOf(playerId: string): Promise<AccountLink | null> {
  const userId = PlayerApi.findAvatarByPlayerId(playerId)?.getUser()?._id;
  const [profile] = userId ? await AccountLink.forUser(userId, 'twitch') : [];
  return profile && profile.hasScope(TWITCH_SCOPE_READ_FOLLOWERS) ? profile : null;
}

/**
 * ⭐ The Twitch follows since the last read (broadcast D10): the channel's
 * newest followers through the streamer's own token, diffed against what
 * this broadcast has seen. The first read is the baseline — the channel's
 * existing followers are nobody's news. Without the grant, follows are
 * absent.
 */
async function pollTwitchFollows(playerId: string): Promise<void> {
  const login = channelsOf(playerId).twitch?.trim().toLowerCase();
  if (!login) return;
  const key = (await requireRelay()).resolveByHandle('twitch', login)?.key;
  if (!key) return;
  const profile = await followerGrantOf(playerId);
  if (!profile) return;
  const read = await TwitchRelayReader.get().followersOf(key, profile);
  if (!read) return;
  const seen = followerReads.get(playerId);
  followerReads.set(playerId, new Set([...(seen ?? []), ...read.map((f) => f.id)]));
  if (!seen) return;
  // Newest first from Twitch; told oldest first — by the reader, through
  // the one intake every platform event takes (D42, D61).
  await TwitchRelayReader.get().tellFollows(key, read.filter((x) => !seen.has(x.id)).reverse());
}

// ---- the crawl and the first-ever arrival (broadcast D6, D7) ---------------
// The server chooses the crawl's lines and the streamer's body ages them
// (`BroadcastMixin.passCrawl` over a transient `Crawl`). Every line's words
// are a reason row (`ticker-*`). People and work read ONE authored
// reference, `defaultStartLocation` — the place a newcomer arrives — and a
// place not resident is skipped, never loaded for the ticker.

/** The order a pass carries its sources in. */
const CRAWL_ORDER: readonly string[] = STREAM_CRAWL_SOURCES;


/** The crawl's no-repeat window (`stream.tickerWindowMs`), else the shipped ten minutes. */
function tickerWindowMs(): number {
  return signalSetting(AppSettingKeys.streamTickerWindowMs, 600_000);
}

/** The arrival-key hashes of every sign-in identity `userId`'s account holds (D7); [] for none. */
async function arrivalKeysOf(userId: string | null): Promise<string[]> {
  if (!userId) return [];
  const subjects = (await AccountLink.forUser(userId))
    .filter((l) => l.isFor('login') && l.externalId)
    .map((l) => `${l.provider}:${l.externalId}`);
  return subjects.map((s) => createHash('sha256').update(s).digest('hex'));
}

/** A ticker row worded as plain words, or null (logged) when the row is missing. */
async function wordLine(code: string, facts: Readonly<Record<string, unknown>>): Promise<string | null> {
  const worded = await CommandApi.wordReason(code, facts);
  if (!worded) {
    console.warn(`StreamLogic: the row '${code}' did not word — the crawl line is skipped`);
    return null;
  }
  return Mml.stripTags(worded.line.toString()).trim();
}

/** The follows waiting at a pass as ONE line: the first name and, past one, the count of the others. */
async function wordFollows(names: string[], place: string | null): Promise<string | null> {
  const first = names[0];
  if (first === undefined || place === null) return null;
  return names.length === 1
    ? wordLine('ticker-follow', { name: first, place })
    : wordLine('ticker-follows', { name: first, others: names.length - 1, place });
}

/**
 * ⭐ A person's installed Rodney, or null (broadcast W7, D53): the stream is
 * the app's, found on the person's own hosted list by the kernel predicate —
 * never a search, never a class import.
 */
function rodneyOf(body: Stuff | null | undefined): (Stuff & BroadcastHost) | null {
  if (!body || !MixinApi.isAetherHost(body)) return null;
  return body.getHostedApp((a) => MixinApi.isBroadcastHost(a));
}

/** A streamer's Rodney, their body resident, or null. */
function residentHost(playerId: string): (Stuff & BroadcastHost) | null {
  return rodneyOf(PlayerApi.findAvatarByPlayerId(playerId));
}

/**
 * The streams under one of `StreamLogic.HOSTS`' keys whose person is online —
 * a stream is a played body's, and one whose player dropped is nobody's to
 * tell. Costs the streams it reads, never the players.
 */
function hostsOnline(key: '' | 'up' | 'air' | 'program'): Array<Stuff & BroadcastHost> {
  const hosts: Array<Stuff & BroadcastHost> = [];
  for (const app of TrackedApi.members(StreamLogic.HOSTS, key)) {
    if (!MixinApi.isBroadcastHost(app)) continue;
    const online = SecurityApi.projectAcross(app, undefined, () => {
      const body = PlayerApi.findAvatarByPlayerId(app.getStreamerId() ?? '');
      return body !== undefined && app.getHost() === (body as Stuff) && body.isConnected();
    });
    if (online) hosts.push(app);
  }
  return hosts;
}

/**
 * Every resident host running a program — whose overlay may show a goal
 * (an overlay can be open before the broadcast is).
 */
function programHosts(): Array<Stuff & BroadcastHost> {
  return hostsOnline('program');
}

/** A goal month's count, cached (D8). `value` is null while its first read runs. */
interface GoalCount {
  startMs: number;
  endMs: number;
  value: number | null;
}

/** The goal counts read so far, by `<zone>|<YYYY-MM>` — the process's; a restart recounts. */
const goalCounts = new Map<string, GoalCount>();

/**
 * ⭐ The first-ever arrival, told (see {@link StreamLogic.noteArrival},
 * broadcast D7): run inside the logic's own frame, one account at a time.
 */
async function tellArrival(a: ArrivalNote): Promise<void> {
  const keys = await arrivalKeysOf(a.userId);

  if (keys.length === 0) return;
  for (const key of keys) {
    const doc = await DocumentApi.read(`${STREAM_ARRIVALS_BRANCH}/${key}`);
    if (doc && doc.getKind() === STREAM_ARRIVAL_KIND) return;
  }
  const at = Date.now();
  // ⭐ The goal counts CHARACTERS (one per account), so only the first
  // identity's document carries `streamAt` — every identity still finds
  // the arrival by exact path, but the month's key range sees it once.
  for (const [i, key] of keys.entries()) {
    const data: Record<string, unknown> = a.door
      ? { at, door: a.door, ...(i === 0 ? { streamAt: at } : {}) }
      : { at };
    await DocumentApi.saveStreamRecord(STREAM_ARRIVAL_KIND, key, data);
  }
  // ⭐ The goal moved (D8, D23 — only an arrival by the door counts): the
  // cached months it falls in are DROPPED, right after the write and
  // before anything else awaits, so the next read recounts — a bump could
  // land on a count a read took after the write and count it twice (D61).
  if (a.door) dropGoalCounts(at);
  const text = await wordLine('ticker-welcome', { name: a.name, ...(a.door ? { stream: a.door } : {}) });
  for (const host of onAirHosts()) {
    if (text !== null) host.offerCrawlLine({ key: `arrival:${a.playerId}`, source: 'arrivals', text }, at);
    if (MixinApi.isBroadcastRecorder(host)) host.countForBroadcast('players', 1);
    // The Saxonberg brand's arrival alert (D9) — always a character, and
    // only for an arrival by the stream's door: its words say so (W6).
    if (a.door) {
      host.raiseAlert({ kind: 'arrival', linked: true, rehearsal: false, vars: { name: a.name } });
    }
  }
  if (a.door) {
    // Each resident host with a program re-publishes, so its overlay
    // re-reads its metrics.
    for (const host of programHosts()) host.republishShow();
  }
}

/** Each account's arrival being told now — the in-process order (D61). */
const arrivalsTelling = new SerialQueue();

/** Drop every cached goal count `at` falls in (and any expired) — the next read recounts. */
function dropGoalCounts(at: number): void {
  for (const [key, entry] of goalCounts) {
    if (entry.endMs <= at || at >= entry.startMs) goalCounts.delete(key);
  }
}

/** The calendar month `nowMs` falls in, in `zone`; a zone `Intl` refuses is told as UTC, with a warning. */
function monthIn(nowMs: number, zone: string): { zone: string; period: string; startMs: number; endMs: number } {
  try {
    return { zone, ...new WallTime('', '', zone).monthAt(nowMs) };
  } catch (err) {
    // @quiet a zone the calendar accepted but this ICU refuses: warned, and the month is told in UTC
    console.warn(`StreamApi.goalMetrics: zone '${zone}' is unknown — counting the UTC month (${String(err)})`);
    return { zone: 'UTC', ...new WallTime('', '', 'UTC').monthAt(nowMs) };
  }
}

/** Every resident host with a broadcast up — whose crawls an event line is offered to. */
function onAirHosts(): Array<Stuff & BroadcastHost> {
  return hostsOnline('up');
}

/** Where the alert presets live (broadcast D9) — read by path, listed by prefix on use. */
const ALERT_PRESETS_PREFIX = '/platform/alert-presets/';
const ALERT_PRESET_KIND = 'alert-preset';

/** One alert preset by exact path, or null (an unknown kind, no row, another kind at the path). */
async function readAlertPreset(kind: string): Promise<AlertPreset | null> {
  const key = kind.trim().toLowerCase();
  if (!(STREAM_ALERT_KINDS as readonly string[]).includes(key)) return null;
  const doc = await DocumentApi.read(`${ALERT_PRESETS_PREFIX}${key}`);
  if (!doc || doc.getKind() !== ALERT_PRESET_KIND) return null;
  return AlertPreset.fromData(key, doc.getData());
}


/** The arrival place, as the crawl names it and reads it. */
interface ArrivalPlace {
  /** How a line names it mid-sentence — *the lounge*. */
  name: string;
  /** The Locality covering it, or null — whose online bodies are "in" it. */
  locality: Locality | null;
  /** Its resident rooms — where its job boards stand. */
  rooms: Stuff[];
}

/**
 * ⭐ `defaultStartLocation`, read for the crawl: a Warren's resident
 * member rooms, or the one room — never loaded, never cloned (a landing
 * would bud a host; the crawl only looks). Named by its covering Locality
 * (the article lowered mid-sentence), else its own row's presentation.
 */
async function arrivalPlace(): Promise<ArrivalPlace | null> {
  let ref = '';
  try {
    ref = String(AppApi.setting(AppSettingKeys.defaultStartLocation) ?? '').trim();
  } catch {
    // @quiet no start place configured — the people, work and door lines sit out
    return null;
  }
  if (ref === '') return null;
  const at = StuffApi.findByTemplatePath(ref);
  if (!at) return null;
  const { Warren } = await import('../../../lib/place/Warren');
  const rooms: Stuff[] = at instanceof Warren ? (at.getMembers() as Stuff[]) : MixinApi.isContainer(at) ? [at] : [];
  const locality = await AddressApi.resolveLocalityFor(at);
  const own = locality ? locality.getName().replace(/^The /, 'the ') : ((await TemplateApi.presentationOf(ref))?.definite() ?? null);
  if (!own) return null;
  return { name: own, locality, rooms };
}

/** The standing lines true now, the door, and the arrival place's name (for the follows). */
async function gatherCrawl(playerId: string): Promise<{ standing: CrawlCandidate[]; door: string | null; place: string | null }> {
  const standing: CrawlCandidate[] = [];
  const place = await arrivalPlace();
  if (place) {
    // The rooms people are in, each asked once — never every player.
    let here = 0;
    for (const room of ConnectionApi.occupiedPlaces({ away: true })) {
      const inPlace = place.locality
        ? (await AddressApi.resolveLocalityFor(room)) === place.locality
        : place.rooms.includes(room);
      if (inPlace) here += PlayerApi.onlineIn(room.stuffId).length;
    }
    const people = await wordLine('ticker-people', { total: PlayerApi.connectedCount(), here, place: place.name });
    if (people !== null) standing.push({ key: 'people', source: 'people', text: people });
    const { default: JobBoard } = await import('../../thing/JobBoard');
    for (const room of place.rooms) {
      if (!MixinApi.isContainer(room)) continue;
      for (const board of room.getContents()) {
        if (!(board instanceof JobBoard)) continue;
        // ⭐ A board kept for one group shows its gigs to its members only
        // (paths D12) — never on a public crawl.
        if (board.getAudience() !== null) continue;
        const boardPath = board.getTemplatePath();
        if (!boardPath) continue;
        const boardName = (await TemplateApi.presentationOf(boardPath))?.definite() ?? board.getPresentation();
        for (const gig of await ContractApi.openGigsOn(boardPath)) {
          const act = (await gig.namedActPhrase()) ?? gig.actPhrase();
          const pay = Money.of(gig.rewardMinor, BankingApi.compactCurrency()).render();
          const text = await wordLine('ticker-work', { act, pay, board: boardName, place: place.name });
          if (text !== null) standing.push({ key: `work:${gig.contractId}`, source: 'work', text });
        }
      }
    }
  }
  // ⭐ The alpha capital terms (capital-faucet D17): one standing line while
  // they are posted, and only on a host whose own channel receives.
  // Handles folded as the relay folds them (a YouTube channel id is mixed case).
  let receiving = false;
  for (const [service, handle] of Object.entries(channelsOf(playerId))) {
    if (typeof handle === 'string' && handle && (await receives(service, handle.trim().toLowerCase()))) receiving = true;
  }
  const terms = receiving ? await StandingApi.fundTickerLine() : null;
  if (terms !== null) standing.push({ key: 'terms', source: 'terms', text: terms });
  // ⭐ G5 (D61): only the votes THIS host's overlay shows — its own polls,
  // and the juries when it holds the court — never every host's.
  // A poll is numbered under its parent (paths D8): the show's poll 1 and a
  // case's jury (poll 1 under the case) are told apart by what they are.
  const aired = (p: { jury: boolean; poll: number; question: string }): string => `${String(p.jury)}|${p.poll}|${p.question}`;
  const onAir = new Set((await VoteApi.onAir(playerId)).map(aired));
  for (const poll of onAir.size > 0 ? await VoteApi.list() : []) {
    if (poll.state !== 'open' || !onAir.has(aired(poll))) continue;
    if (poll.jury && poll.case !== null) {
      const text = await wordLine('ticker-court', { case: poll.case, poll: poll.poll });
      if (text !== null) standing.push({ key: `court:${poll.in}`, source: 'court', text });
    } else if (!poll.jury) {
      const text = await wordLine('ticker-poll', { poll: poll.poll, question: poll.question });
      if (text !== null) standing.push({ key: `poll:${poll.in}:${poll.poll}`, source: 'polls', text });
    }
  }
  const door = place ? await wordLine('ticker-door', { place: place.name }) : null;
  return { standing, door, place: place?.name ?? null };
}
