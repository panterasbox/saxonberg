/**
 * BroadcastFeed — the outbound, read-only livestream projection, one feed
 * per streamer (broadcast-ready D5, D7, D11).
 *
 * Serves two kinds of token socket, neither of which ever becomes an
 * Interactive/Login/Avatar:
 *
 * - **overlay** sockets (`?broadcast=<token>`, OBS browser sources) — pure
 *   push targets keyed by the player the token names. ⭐ A streamer's show
 *   reaches ONLY the sockets opened with that streamer's token: two
 *   streamers never move each other's overlay.
 * - **control** sockets (`?control=<token>`, pblive's Stream Deck) — may
 *   run `stream …` as their player and nothing else (the inbound layer
 *   decides); the feed only remembers whose they are and echoes results.
 *
 * What crosses is an ALLOWLIST: the streamer's own `BroadcastMixin.show()`
 * plus the world facts this feed adds — the player count, the build stamp,
 * the panel rows, and — read per streamer — the court's contested cases
 * (Court Day, on the overlay of a host who holds the court), the polls
 * this overlay shows (court D11, G5) and the goal metrics in the host's
 * own month (broadcast D8). Nothing of another player, no frame,
 * no card. The crawl is not pushed: each overlay asks for its next pass
 * (`crawl-next`, broadcast D6) and the pass goes to that socket alone.
 *
 * ⭐ **Fail closed.** A socket whose streamer is not resident gets NO
 * snapshot — it waits (holding its last scene) until the streamer's body
 * loads or moves. The feed never synthesizes a phase.
 *
 * Layer: backend/ infrastructure, peer to ConnectionManager. It reaches
 * the wire via `Backend.sendEnvelopeToSocket` directly (same layer).
 */

import type {
  StreamShow,
  StreamShowCore,
  StreamStateEnvelope,
  StreamCrawlEnvelope,
  StreamAlertEnvelope,
  StreamCrawlLine,
  StreamCourtDay,
  StreamPoll,
  StreamMetrics,
  ControlResultEnvelope,
  ReactionDeltaEnvelope,
  RelayChatEnvelope,
  LineRetractedEnvelope,
  StreamPanelRow,
  StreamBuild,
  Envelope,
  EnvelopeTemplate,
} from '@saxonberg/types';
import { Backend } from './Backend';
import { EventApi } from '../mud/api/event';
import { Events } from '../mud/lib/events';
import type {
  RelayMessageEvent,
  RelayRetractedEvent,
  StreamAlertEvent,
} from '../mud/lib/events';
import { StreamApi } from '../mud/api/stream';
import { CourtApi } from '../mud/api/court';
import { VoteApi } from '../mud/api/vote';
import { PlayerApi } from '../mud/api/player';
import { SocialApi } from '../mud/api/social';
import { MixinApi } from '../mud/api/mixin';
import {
  ReactionScopeDeltaEvent,
  type ReactionScopeDeltaPayload,
} from '../mud/lib/events/ReactionScopeDeltaEvent';

export class BroadcastFeed {
  private static instance: BroadcastFeed;

  /** Overlay sockets → the player whose show they receive. */
  private connections: Map<string, string> = new Map();

  /** Control sockets → the player whose `rodney` they may run. */
  private controls: Map<string, string> = new Map();

  /** The panel rows each overlay socket was given at connect (P7). */
  private panelsBySocket: Map<string, StreamPanelRow[]> = new Map();

  /** The panel rows the last listing returned (sent ahead of a re-list). */
  private knownPanels: StreamPanelRow[] = [];

  /**
   * The Court Day each streamer's overlay shows (`CourtApi.courtDay`) —
   * null when nothing is contested or that streamer does not hold the court.
   */
  private court: Map<string, StreamCourtDay | null> = new Map();

  /** The open polls each streamer's overlay shows (`VoteApi.onAir`, G5). */
  private polls: Map<string, StreamPoll[]> = new Map();

  /**
   * The goal metrics each streamer's overlay shows (`StreamApi.goalMetrics`,
   * broadcast D8) — absent until read, and a metric absent from the reading
   * hides its panel.
   */
  private metrics: Map<string, StreamMetrics> = new Map();

  /** Each streamer's last show — re-sent when a world fact moves. */
  private lastShow: Map<string, StreamShowCore> = new Map();

  /**
   * Per-socket monotonic frame counter. Token sockets have no
   * Interactive, so the feed owns the ordering primitive.
   */
  private frameCounters: Map<string, number> = new Map();

  /** The build stamp, read once from env (D7). `undefined` = unread. */
  private build: StreamBuild | null | undefined = undefined;

  /** One-shot guard for the EventApi subscriptions (installed lazily on
   *  first connection, well after boot — so the EventRegistry is live). */
  private subscribed = false;

  private constructor() {}

  public static get(): BroadcastFeed {
    if (!this.instance) {
      this.instance = new BroadcastFeed();
    }
    return this.instance;
  }

  /** Test seam — drop the singleton so each test starts unsubscribed. */
  public static _resetForTesting(): void {
    this.instance = new BroadcastFeed();
  }

  /**
   * Register an overlay socket for `playerId` and send the snapshot when
   * the streamer is resident. Idempotent for a given socketId.
   */
  public async addConnection(socketId: string, playerId: string): Promise<void> {
    this.ensureSubscribed();
    const firstForPlayer = !this.hasSocketsFor(playerId);
    this.connections.set(socketId, playerId);
    this.frameCounters.set(socketId, 0);
    console.info(
      `BroadcastFeed: overlay added - socketId=${socketId}, player=${playerId}, ` +
        `total=${this.connections.size}`,
    );
    // 0→1 edge for THIS streamer: open their own channel reads.
    if (firstForPlayer) void StreamApi.setOverlayReading(playerId, true);
    // ⭐ The snapshot goes FIRST — an overlay must not wait on a document
    // listing to learn its phase (the drive found a busy world taking
    // longer than a browser source's patience). It carries the rows the
    // feed last listed; the fresh listing follows and re-sends if it moved.
    this.panelsBySocket.set(socketId, this.knownPanels);
    const show = this.residentShow(playerId);
    if (show) this.pushShowTo(socketId, show);
    // This streamer's Court Day and polls are read beside the panel rows
    // (court D11): pulled at connect, re-pulled when the host re-publishes.
    // The goal metrics too (broadcast D8), in the host's own month.
    const [panels, court, polls, metrics] = await Promise.all([
      StreamApi.lowerThirdPanels(),
      CourtApi.courtDay(playerId),
      VoteApi.onAir(playerId),
      StreamApi.goalMetrics(playerId),
    ]);
    if (!this.connections.has(socketId)) return;
    const moved =
      JSON.stringify(panels) !== JSON.stringify(this.knownPanels) ||
      JSON.stringify(court) !== JSON.stringify(this.court.get(playerId) ?? null) ||
      JSON.stringify(polls) !== JSON.stringify(this.polls.get(playerId) ?? []) ||
      JSON.stringify(metrics) !== JSON.stringify(this.metrics.get(playerId) ?? {});
    this.knownPanels = panels;
    this.panelsBySocket.set(socketId, panels);
    this.court.set(playerId, court);
    this.polls.set(playerId, polls);
    this.metrics.set(playerId, metrics);
    const latest = this.residentShow(playerId);
    if (moved && latest) this.pushShowTo(socketId, latest);
  }

  /** Register a control socket (pblive) for `playerId`. */
  public addControl(socketId: string, playerId: string): void {
    this.controls.set(socketId, playerId);
    this.frameCounters.set(socketId, 0);
    console.info(`BroadcastFeed: control added - socketId=${socketId}, player=${playerId}`);
  }

  /** The player a control socket acts for, or null for any other socket. */
  public controlPlayerOf(socketId: string): string | null {
    return this.controls.get(socketId) ?? null;
  }

  /** The player an overlay socket shows, or null for any other socket (D4). */
  public overlayPlayerOf(socketId: string): string | null {
    return this.connections.get(socketId) ?? null;
  }

  /** Is this socket one of the feed's (overlay or control)? */
  public owns(socketId: string): boolean {
    return this.connections.has(socketId) || this.controls.has(socketId);
  }

  /** Echo a control command's outcome to the Stream Deck (✓ / ⚠). */
  public sendControlResult(
    socketId: string,
    command: string,
    ok: boolean,
    reason?: string,
  ): void {
    const envelope: Omit<ControlResultEnvelope, 'frameId'> = {
      type: 'control-result',
      command,
      ok,
      ...(reason ? { reason } : {}),
    };
    this.send(socketId, envelope);
  }

  /**
   * ⭐ One pass of the crawl (broadcast D6), to the ONE overlay socket that
   * asked (`crawl-next`) — never fanned out. ⚠ Two live pages on one token
   * split the passes between them: one live page per token.
   */
  public sendCrawlPass(socketId: string, lines: StreamCrawlLine[]): void {
    if (!this.connections.has(socketId)) return;
    const envelope: Omit<StreamCrawlEnvelope, 'frameId'> = { type: 'stream-event', kind: 'crawl', lines };
    this.send(socketId, envelope);
    // The goal's month turns with the wall clock and nothing else moves then, so
    // each pass re-reads the (cached) goal and re-pushes the show only when its
    // period or count changed — an overlay left open across the turn shows the
    // new month within one pass (broadcast D38).
    const playerId = this.connections.get(socketId);
    if (playerId) {
      void this.refreshMetrics(playerId).catch((err: unknown) => {
        console.warn(`BroadcastFeed: goal re-read failed for ${playerId}: ${String(err)}`);
      });
    }
  }

  /** Re-read one streamer's goal metrics; re-push their overlays only when they moved. */
  private async refreshMetrics(playerId: string): Promise<void> {
    const metrics = await StreamApi.goalMetrics(playerId);
    if (!this.hasSocketsFor(playerId)) return;
    if (JSON.stringify(metrics) === JSON.stringify(this.metrics.get(playerId) ?? {})) return;
    this.metrics.set(playerId, metrics);
    this.repushResident(playerId);
  }

  /**
   * Drop a token socket. No-op (cheap) for any other socket —
   * Application calls this for every disconnect.
   */
  public removeConnection(socketId: string): void {
    if (this.controls.delete(socketId)) {
      this.frameCounters.delete(socketId);
      return;
    }
    const playerId = this.connections.get(socketId);
    if (playerId === undefined) return;
    this.connections.delete(socketId);
    this.panelsBySocket.delete(socketId);
    this.frameCounters.delete(socketId);
    console.info(
      `BroadcastFeed: overlay removed - socketId=${socketId}, total=${this.connections.size}`,
    );
    // 1→0 edge for THIS streamer: close their channel reads.
    if (!this.hasSocketsFor(playerId)) {
      this.lastShow.delete(playerId);
      this.court.delete(playerId);
      this.polls.delete(playerId);
      this.metrics.delete(playerId);
      void StreamApi.setOverlayReading(playerId, false);
    }
  }

  public getConnectionCount(): number {
    return this.connections.size;
  }

  /** Install the listeners exactly once. */
  private ensureSubscribed(): void {
    if (this.subscribed) return;
    EventApi.on<{ playerId: string; show: StreamShowCore; factsMoved?: true }>(
      Events.StreamShowChanged,
      ({ playerId, show, factsMoved }) => {
        this.lastShow.set(playerId, show);
        this.pushShowToPlayer(playerId, show);
        // ⭐ The host re-published because a poll it asked or the court it
        // holds moved (court D11, P17 — told locally, not broadcast): re-read
        // those for THIS streamer and re-push when they moved.
        if (factsMoved && this.hasSocketsFor(playerId)) {
          void this.refreshFacts(playerId).catch((err: unknown) => {
            console.error('BroadcastFeed: Court Day or the polls on air could not be read', err);
          });
        }
      },
    );
    // ⭐ An alert plays for ONE streamer (broadcast D9, P17): it goes to
    // the overlay sockets opened with that streamer's token, never a
    // control socket and never another streamer's overlay.
    EventApi.on<StreamAlertEvent>(Events.StreamAlert, ({ playerId, alert }) => {
      const envelope: Omit<StreamAlertEnvelope, 'frameId'> = { type: 'stream-event', kind: 'alert', ...alert };
      for (const [socketId, pid] of this.connections) {
        if (pid === playerId) this.send(socketId, envelope);
      }
    });
    // The player count is on every feed: re-send each open show. A
    // streamer whose overlay is waiting gets their snapshot on login.
    EventApi.on<{ playerId: string }>(Events.PlayerLoggedIn, ({ playerId }) => {
      if (this.hasSocketsFor(playerId)) {
        const show = this.residentShow(playerId);
        if (show) this.lastShow.set(playerId, show);
        // Their own channels (and their YouTube login) are readable now.
        void StreamApi.refreshOverlayReading(playerId);
        // …and their month: the goal is read only while the host is resident.
        void this.refreshFacts(playerId).catch((err: unknown) => {
          console.error('BroadcastFeed: the overlay facts could not be read at login', err);
        });
      }
      this.repushAll();
    });
    EventApi.on<{ playerId: string }>(Events.PlayerLoggedOut, () => {
      this.repushAll();
    });
    // Reactions are world-public already: every overlay gets them.
    EventApi.on<ReactionScopeDeltaPayload>(
      ReactionScopeDeltaEvent.KIND,
      (payload) => {
        const envelope: Omit<ReactionDeltaEnvelope, 'frameId'> = {
          type: 'reaction-delta',
          acts: payload.acts,
        };
        for (const socketId of this.connections.keys()) this.send(socketId, envelope);
      },
    );
    // Chat: a relayed line goes to the overlays of the streamers whose
    // OWN channel it is — a viewer's unrelated tune never matches.
    EventApi.on<RelayMessageEvent>(Events.RelayMessage, (payload) => {
      this.pushRelayChat(payload);
    });
    // A retracted relayed line (moderation-go-live D24) leaves the overlays
    // that showed it — scoped exactly like the chat itself.
    EventApi.on<RelayRetractedEvent>(Events.RelayRetracted, (payload) => {
      this.pushRelayRetracted(payload);
    });
    this.subscribed = true;
  }

  private pushRelayChat(payload: RelayMessageEvent): void {
    const envelope: Omit<RelayChatEnvelope, 'frameId'> = {
      type: 'relay-chat',
      service: payload.service,
      channelHandle: payload.channelHandle,
      speaker: payload.speaker,
      text: payload.text,
      // The line's platform id: a later `line-retracted` names it (D10).
      ...(payload.relayId !== undefined ? { relayId: payload.relayId } : {}),
    };
    for (const socketId of this.ownChannelSockets(payload.service, payload.channelHandle)) {
      this.send(socketId, envelope);
    }
  }

  /** One `line-retracted` per relay id, to the same overlays the chat reached. */
  private pushRelayRetracted(payload: RelayRetractedEvent): void {
    const sockets = this.ownChannelSockets(payload.service, payload.channelHandle);
    if (sockets.length === 0) return;
    for (const relayId of payload.relayIds) {
      const envelope: Omit<LineRetractedEnvelope, 'frameId'> = {
        type: 'line-retracted',
        relayId,
        body: payload.body,
      };
      for (const socketId of sockets) this.send(socketId, envelope);
    }
  }

  /**
   * The overlay sockets of the streamers whose OWN channel on `service` is
   * `channelHandle` — a viewer's unrelated tune never matches.
   */
  private ownChannelSockets(service: RelayMessageEvent['service'], channelHandle: string): string[] {
    const handle = channelHandle.trim().toLowerCase();
    const out: string[] = [];
    for (const playerId of new Set(this.connections.values())) {
      const own = StreamApi.channelsFor(playerId)[service];
      if (!own || own.trim().toLowerCase() !== handle) continue;
      for (const [socketId, pid] of this.connections) {
        if (pid === playerId) out.push(socketId);
      }
    }
    return out;
  }

  /** Re-read one streamer's Court Day, polls and goal metrics; re-push their overlays when any moved. */
  private async refreshFacts(playerId: string): Promise<void> {
    const [court, polls, metrics] = await Promise.all([
      CourtApi.courtDay(playerId),
      VoteApi.onAir(playerId),
      StreamApi.goalMetrics(playerId),
    ]);
    if (!this.hasSocketsFor(playerId)) return;
    const moved =
      JSON.stringify(court) !== JSON.stringify(this.court.get(playerId) ?? null) ||
      JSON.stringify(polls) !== JSON.stringify(this.polls.get(playerId) ?? []) ||
      JSON.stringify(metrics) !== JSON.stringify(this.metrics.get(playerId) ?? {});
    if (!moved) return;
    this.court.set(playerId, court);
    this.polls.set(playerId, polls);
    this.metrics.set(playerId, metrics);
    this.repushResident(playerId);
  }

  /** Re-send a resident streamer's show to their sockets — never a synthesized one. */
  private repushResident(playerId: string): void {
    const show = this.residentShow(playerId);
    if (show) this.pushShowToPlayer(playerId, show);
  }

  /** The resident streamer's show, or null — never a synthesized one. */
  private residentShow(playerId: string): StreamShowCore | null {
    // The stream is the streamer's Rodney's (broadcast W7), on their line.
    const avatar = PlayerApi.findAvatarByPlayerId(playerId);
    if (!avatar || !MixinApi.isAetherHost(avatar)) return null;
    for (const app of avatar.getHostedApps()) if (MixinApi.isBroadcastHost(app)) return app.show();
    return null;
  }

  private repushAll(): void {
    for (const [playerId, show] of this.lastShow) {
      this.pushShowToPlayer(playerId, show);
    }
  }

  private pushShowToPlayer(playerId: string, show: StreamShowCore): void {
    for (const [socketId, pid] of this.connections) {
      if (pid === playerId) this.pushShowTo(socketId, show);
    }
  }

  private pushShowTo(socketId: string, core: StreamShowCore): void {
    const state: StreamShow = {
      ...core,
      playersOnline: SocialApi.online().length,
      build: this.buildStamp(),
      panels: this.panelsBySocket.get(socketId) ?? [],
      court: this.court.get(this.connections.get(socketId) ?? '') ?? null,
      polls: this.polls.get(this.connections.get(socketId) ?? '') ?? [],
    };
    // A metric not yet read is absent (D8): the field rides only once read.
    const metrics = this.metrics.get(this.connections.get(socketId) ?? '');
    if (metrics) state.metrics = metrics;
    const envelope: Omit<StreamStateEnvelope, 'frameId'> = { type: 'stream-state', state };
    this.send(socketId, envelope);
  }

  /**
   * The running build (D7): `SAXONBERG_BUILD_SHA` + `SAXONBERG_BUILD_AT`,
   * written by the deploy. Unset → null, and the overlay hides the line —
   * never a fabricated date.
   */
  private buildStamp(): StreamBuild | null {
    if (this.build !== undefined) return this.build;
    const sha = (process.env.SAXONBERG_BUILD_SHA ?? '').trim();
    const at = (process.env.SAXONBERG_BUILD_AT ?? '').trim();
    this.build = sha && at && !Number.isNaN(Date.parse(at)) ? { sha, at } : null;
    return this.build;
  }

  private hasSocketsFor(playerId: string): boolean {
    for (const pid of this.connections.values()) if (pid === playerId) return true;
    return false;
  }

  /** Stamp the socket's next frame id and send. */
  private send(socketId: string, template: EnvelopeTemplate): void {
    const frameId = (this.frameCounters.get(socketId) ?? 0) + 1;
    this.frameCounters.set(socketId, frameId);
    Backend.get().sendEnvelopeToSocket(socketId, { ...template, frameId } as Envelope);
  }
}
