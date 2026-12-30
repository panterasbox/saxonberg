/**
 * StreamRelay - the relay's in-memory state singleton (both transports).
 *
 * Channels are **player-initiated and memory-resident**: there is no
 * registry collection. A player tunes in by target; `StreamLogic` resolves
 * the target to a transport channel key (Twitch broadcasterId via the
 * backend reader, YouTube liveChatId via the live-broadcast resolve) and
 * calls `addTuned` with the resolved `(service, key, handle)`, which lazily
 * creates a channel entry. All of it lives only in memory and evaporates on
 * reboot; the next login + tune re-initializes lazily.
 *
 * The channel table is keyed by a composite `channelKey(service, key)` so
 * Twitch and YouTube channels coexist in one table read by the
 * platform-agnostic `list`/`who`/`history` surface. Each `ChannelEntry`
 * carries its `service` + display `handle`.
 *
 * This singleton is **pure mudlib state**: no backend import. Its mutators
 * (`addTuned` / `removeTuned` / `dropPlayer`) return the presence **edges**
 * (0->1 / 1->0); the Api bridge (`StreamLogic`) reads those edges and drives
 * the per-platform backend reader's subscribe/unsubscribe. The seams to
 * the backend are `deliver`, which emits `Events.RelayMessage` per delivered
 * line (via `EventApi.emit`) so the `BroadcastFeed` can forward the overlay
 * owner's own chat, and its mirror `retractRelayed`, which emits
 * `Events.RelayRetracted` when the platform removes lines — the relay
 * never imports `backend/`.
 *
 * Delivery reuses the lone `MessageApi.sendMessage` chokepoint with a
 * hand-built frame on the relay's own `world.<service>.message` topic and a
 * Stuff-less / external-linked speaker in the payload (never `MessageApi.
 * scene`, which requires a Stuff actor). Frames carry no `modality`, so
 * the relay is **subscription-gated, not implant-gated**.
 */

import { Idea } from '../../lib/stuff/Idea';
import { MessageApi } from '../../api/message';
import { StuffApi } from '../../api/stuff';
import { SecurityApi } from '../../api/security';
import { PlayerApi } from '../../api/player';
import { EventApi } from '../../api/event';
import { Events } from '../../lib/events';
import { Mml } from '../../api/mml';
import { TokenBucket } from '../../lib/moderation/TokenBucket';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';
import type {
  MessageFrame,
  RelaySpeaker,
  RelayMessagePayload,
} from '@saxonberg/types';

type Avatar = NonNullable<ReturnType<typeof PlayerApi.findAvatarByPlayerId>>;
type Service = 'twitch' | 'youtube' | 'kick';

// Dials - the unified relay's shared constants (candidates for `stream.*`
// AppSettings; the YouTube reader reads `youtube.*` instead).
const HISTORY_CAP = 200;
const ECHO_TTL_MS = 15_000;
const PLAYER_BURST = 5; // tokens
const PLAYER_REFILL_PER_SEC = 1;
const GLOBAL_BURST = 20;
const GLOBAL_REFILL_PER_SEC = 10;

interface ChannelEntry {
  service: Service;
  key: string; // broadcasterId | liveChatId
  handle: string; // display handle (login / channel handle), lowercased
  tuned: Set<string>; // playerIds (may include the overlay sentinel)
}

/** A resolved channel handle (composite-keyed, service-tagged). */
export interface RelayChannelRef {
  service: Service;
  key: string;
  handle: string;
}

const StreamRelayBase = Idea;

/**
 * ⭐ A platform chatter as everybody may be told of them: by the name the
 * platform shows, and nothing of the character they play here (sweep-2 D211).
 */
function unlinked(speaker: RelaySpeaker): RelaySpeaker {
  if (speaker.kind !== 'external-linked') return speaker;
  const { service, externalName, externalId } = speaker;
  return { kind: 'external', service, externalName, ...(externalId !== undefined ? { externalId } : {}) };
}

/** …and as `reader` is told: with the character, when the reader knows them by it. */
function speakerFor(reader: Avatar, speaker: RelaySpeaker): RelaySpeaker {
  if (speaker.kind !== 'external-linked') return speaker;
  const linked = StuffApi.findById(speaker.ref.stuffId);
  if (linked === undefined || !reader.composeRosterRow(linked).recognized) return unlinked(speaker);
  return { ...speaker, ref: MessageApi.refOf(linked, reader) };
}

/**
 * The relay's intake (`StreamLogic`) is the only caller of the retraction
 * pair (moderation-go-live D25): a platform's delete or ban is what removes
 * a relayed line, never a caller in the world.
 */
const FromStreamLogic = SecurityPolicies.FromModule('/platform/idea/api/StreamLogic#StreamLogic');

export default class StreamRelay extends StreamRelayBase {
  /**
   * The overlay sentinel "players" — one per streamer whose overlay is
   * open, `overlay:<playerId>` (broadcast-ready D5), `addTuned`ed to that
   * streamer's own channels so the reader opens (reusing the presence
   * edge) without any real player tuned. Guarded out of `whoTuned` /
   * `tunedChannelsFor` (none is an Avatar); each still counts toward the
   * presence edge and keeps the channel entry alive so `deliver` fans +
   * emits.
   */
  static readonly OVERLAY_SENTINEL_PREFIX = 'overlay:';

  /** The sentinel that holds `playerId`'s overlay channels open. */
  public overlaySentinelFor(playerId: string): string {
    return `${StreamRelay.OVERLAY_SENTINEL_PREFIX}${playerId}`;
  }

  /** Is this tuned id an overlay sentinel rather than a player? */
  public isOverlaySentinel(id: string): boolean {
    return id.startsWith(StreamRelay.OVERLAY_SENTINEL_PREFIX);
  }

  /** composite `channelKey(service,key)` -> ChannelEntry. Memory-only. */
  private channels = new Map<string, ChannelEntry>();
  /** `${service}:${handleLower}` -> composite channelKey (resolution cache). */
  private handleToKey = new Map<string, string>();

  private history = new Map<string, MessageFrame[]>();
  private echoTags = new Map<string, number>();
  private playerBuckets = new Map<string, TokenBucket>();
  private globalBucket = new TokenBucket(GLOBAL_BURST, GLOBAL_REFILL_PER_SEC, Date.now());

  /** Composite table key for a `(service, key)` channel. */
  private static channelKey(service: Service, key: string): string {
    return `${service}:${key}`;
  }

  private handleKey(service: Service, handleLower: string): string {
    return `${service}:${handleLower}`;
  }

  // ---- tune / untune (pure mutators; return the presence edges) ----------

  /** Cached channel key for an already-resolved (lowercased) handle. */
  public cachedKey(service: Service, handleLower: string): string | undefined {
    return this.handleToKey.get(this.handleKey(service, handleLower));
  }

  /**
   * Add a player to a channel by ALREADY-RESOLVED transport key, caching the
   * handle and creating the channel entry lazily. Returns true on the 0->1
   * edge — the Api bridge then tells the reader to subscribe.
   */
  public addTuned(
    playerId: string,
    service: Service,
    key: string,
    handle: string,
  ): boolean {
    const lower = handle.trim().toLowerCase();
    const composite = StreamRelay.channelKey(service, key);
    this.handleToKey.set(this.handleKey(service, lower), composite);
    let entry = this.channels.get(composite);
    if (!entry) {
      entry = { service, key, handle: lower, tuned: new Set() };
      this.channels.set(composite, entry);
    }
    const prev = entry.tuned.size;
    entry.tuned.add(playerId);
    return prev === 0 && entry.tuned.size > 0;
  }

  /**
   * Remove a player from a channel by handle. `emptied` is the 1->0 edge —
   * the Api bridge then tells the reader to unsubscribe. The handle is
   * folded as {@link addTuned} folds it: a YouTube channel id is mixed case
   * (`UC…`), and an unfolded one never found its read, so it never closed.
   */
  public removeTuned(
    playerId: string,
    service: Service,
    handle: string,
  ): { ok: boolean; service?: Service; key?: string; emptied: boolean } {
    const composite = this.handleToKey.get(this.handleKey(service, handle.trim().toLowerCase()));
    const entry = composite ? this.channels.get(composite) : undefined;
    if (!composite || !entry) return { ok: false, emptied: false };
    const prev = entry.tuned.size;
    entry.tuned.delete(playerId);
    const emptied = prev > 0 && entry.tuned.size === 0;
    return { ok: true, service: entry.service, key: entry.key, emptied };
  }

  /**
   * Remove a player from a channel addressed by its exact transport key
   * (not its handle) — used when the overlay poll re-tunes the sentinel to a
   * restarted YouTube stream (the handle→key cache has already moved on).
   */
  public removeTunedByKey(
    playerId: string,
    service: Service,
    key: string,
  ): { ok: boolean; emptied: boolean } {
    const entry = this.channels.get(StreamRelay.channelKey(service, key));
    if (!entry) return { ok: false, emptied: false };
    const prev = entry.tuned.size;
    entry.tuned.delete(playerId);
    return { ok: true, emptied: prev > 0 && entry.tuned.size === 0 };
  }

  /**
   * Remove a player from every channel (logout). Returns the channels that
   * hit 0 — the Api bridge unsubscribes each on its transport.
   */
  public dropPlayer(playerId: string): RelayChannelRef[] {
    const emptied: RelayChannelRef[] = [];
    for (const entry of this.channels.values()) {
      if (!entry.tuned.has(playerId)) continue;
      const prev = entry.tuned.size;
      entry.tuned.delete(playerId);
      if (prev > 0 && entry.tuned.size === 0) {
        emptied.push({
          service: entry.service,
          key: entry.key,
          handle: entry.handle,
        });
      }
    }
    return emptied;
  }

  // ---- resolution / queries ---------------------------------------------

  /** The channels a player is tuned in to (overlay sentinel excluded). */
  public tunedChannelsFor(playerId: string): RelayChannelRef[] {
    if (this.isOverlaySentinel(playerId)) return [];
    const out: RelayChannelRef[] = [];
    for (const entry of this.channels.values()) {
      if (entry.tuned.has(playerId)) {
        out.push({
          service: entry.service,
          key: entry.key,
          handle: entry.handle,
        });
      }
    }
    return out;
  }

  /** Tuned-in playerIds for a channel — the overlay sentinel excluded. */
  public whoTuned(service: Service, key: string): string[] {
    const entry = this.channels.get(StreamRelay.channelKey(service, key));
    if (!entry) return [];
    return [...entry.tuned].filter((p) => !this.isOverlaySentinel(p));
  }

  /**
   * Drop an entire channel (a YouTube stream ended). Returns the tuned-in
   * playerIds (overlay sentinel excluded) so the reader can notify them,
   * and removes the channel entry + its handle cache + history ring.
   */
  public dropChannel(service: Service, key: string): string[] {
    const composite = StreamRelay.channelKey(service, key);
    const entry = this.channels.get(composite);
    if (!entry) return [];
    const players = [...entry.tuned].filter(
      (p) => !this.isOverlaySentinel(p),
    );
    this.channels.delete(composite);
    this.handleToKey.delete(this.handleKey(service, entry.handle));
    this.history.delete(composite);
    return players;
  }

  /** Cache-only handle -> channel resolve (no port call). */
  public resolveByHandle(
    service: Service,
    handleLower: string,
  ): RelayChannelRef | null {
    const composite = this.handleToKey.get(this.handleKey(service, handleLower));
    const entry = composite ? this.channels.get(composite) : undefined;
    if (!entry) return null;
    return { service: entry.service, key: entry.key, handle: entry.handle };
  }

  public channelByKey(
    service: Service,
    key: string,
  ): { handle: string } | null {
    const entry = this.channels.get(StreamRelay.channelKey(service, key));
    return entry ? { handle: entry.handle } : null;
  }

  // ---- echo tag-and-suppress --------------------------------------------

  public noteEcho(senderUserId: string, text: string): void {
    this.echoTags.set(
      this.echoKey(senderUserId, text),
      Date.now() + ECHO_TTL_MS,
    );
  }

  /** Consume a pending echo tag; true if this (user, text) was our own send. */
  public isEcho(senderUserId: string, text: string): boolean {
    const key = this.echoKey(senderUserId, text);
    const exp = this.echoTags.get(key);
    if (exp === undefined) return false;
    this.echoTags.delete(key);
    return exp >= Date.now();
  }

  private echoKey(senderUserId: string, text: string): string {
    return `${senderUserId} ${text}`;
  }

  // ---- throttle (per-player + global token buckets) ----------------------

  /**
   * Acquire a send slot; false = throttled (shaped, not thrown). The global
   * bucket is asked first, so a throttled player still spends a global slot
   * — the shape the relay has always had. Both are `TokenBucket`s
   * (moderation-go-live W6: the private bucket this class kept is gone).
   */
  public tryAcquireSend(playerId: string): boolean {
    const now = Date.now();
    if (!this.globalBucket.tryTake(now)) return false;
    let bucket = this.playerBuckets.get(playerId);
    if (!bucket) {
      bucket = new TokenBucket(PLAYER_BURST, PLAYER_REFILL_PER_SEC, now);
      this.playerBuckets.set(playerId, bucket);
    }
    return bucket.tryTake(now);
  }

  // ---- delivery (inbound + outbound mirror share this) -------------------

  /**
   * Deliver one relay message to every tuned-in (and online) player on
   * `world.<service>.message` and append it to the channel's history ring.
   * `egress` marks the mirror of a local player's outbound post. Always
   * emits `Events.RelayMessage` (independent of the Avatar fanout) so the
   * overlay-owner forwarding can pick delivered lines off the event bus.
   *
   * `relayId` is the line's platform id, service-prefixed
   * (`twitch:<message id>`; moderation-go-live D10): it rides the frame's
   * `meta.relayId` (so the record keeps it and a surface can swap the line),
   * the payload and the overlay event, and a platform delete names it.
   */
  public deliver(
    service: Service,
    key: string,
    handle: string,
    speaker: RelaySpeaker,
    text: string,
    egress: boolean,
    relayId?: string,
  ): void {
    const name =
      speaker.kind === 'in-game'
        ? speaker.ref.displayName ?? 'someone'
        : speaker.externalName;
    const marker = egress ? `${service}->` : service;
    const body = Mml.compose`[${marker} #${handle}] ${name}: ${text}`.toString();
    // One topic for every platform. The platform is a transport
    // attribute — it rides `payload.service` and the body's marker —
    // not a subject, so `speech.relay` / `.youtube.` / `.kick.`
    // were three topics describing one thing, and a fourth platform
    // would have silently minted a fourth unauthored key.
    const topic = 'speech.relay';
    const payload: RelayMessagePayload = {
      service,
      channelKey: key,
      channelHandle: handle,
      speaker,
      text,
      egress,
      ...(relayId ? { relayId } : {}),
    };
    const meta = { timestamp: Date.now(), channelId: key, ...(relayId ? { relayId } : {}) };

    for (const playerId of this.whoTuned(service, key)) {
      const avatar = PlayerApi.findAvatarByPlayerId(playerId);
      if (!avatar) continue; // offline - skip
      avatar.onMessage({
        id: SecurityApi.uuid(),
        topic,
        tags: ['audience:witness'],
        body,
        meta: { ...meta },
        payload: { ...payload, speaker: speakerFor(avatar, speaker) },
      });
    }
    this.appendToHistory(service, key, {
      id: SecurityApi.uuid(),
      topic,
      tags: ['audience:witness'],
      body,
      meta: { ...meta },
      payload: { ...payload, speaker: unlinked(speaker) },
    });

    // Overlay-forwarding seam (D3): emit each delivered line. The backend
    // BroadcastFeed filters to the OVERLAY_* channels; nothing else consumes
    // it. Relay stays backend-free — EventApi.emit only.
    EventApi.emit(Events.RelayMessage, {
      service,
      channelKey: key,
      channelHandle: handle,
      speaker: unlinked(speaker),
      text,
      ...(relayId ? { relayId } : {}),
    });
  }

  // ---- retraction (moderation-go-live D10) -------------------------------

  /**
   * The platform ids of the lines one chatter said in a channel that the
   * history ring still holds — what a platform's *clear user messages*
   * (their ban or timeout there) retracts. Matched on the speaker's
   * `externalId`, never on a display name.
   */
  @CallSecurity(FromStreamLogic)
  public relayIdsBy(service: Service, key: string, externalId: string): string[] {
    const out: string[] = [];
    for (const frame of this.historyFor(service, key)) {
      const payload = frame.payload as RelayMessagePayload | undefined;
      const sp = payload?.speaker;
      if (!sp || sp.kind === 'in-game' || sp.externalId !== externalId) continue;
      const id = frame.meta?.relayId;
      if (id) out.push(id);
    }
    return out;
  }

  /**
   * ⭐ Retract relayed lines the platform removed (moderation-go-live D10,
   * D24) — the mirror of `deliver`, reaching the same places: every
   * history frame whose `meta.relayId` is one of `relayIds` is replaced
   * with `body` (never removed, and keeping none of its text — the payload
   * goes); each tuned player's screens get a `line-retracted` per id; and
   * `Events.RelayRetracted` carries the channel to the backend, which
   * tells only that channel's overlays. Returns how many ring frames
   * changed. A channel nobody holds open has no ring, no tuned player and
   * no overlay, so nothing is told.
   */
  @CallSecurity(FromStreamLogic)
  public retractRelayed(service: Service, key: string, relayIds: readonly string[], body: string): number {
    const ids = [...new Set(relayIds.filter((id) => id !== ''))];
    if (ids.length === 0) return 0;
    const composite = StreamRelay.channelKey(service, key);
    const entry = this.channels.get(composite);
    if (!entry) return 0;
    const wanted = new Set(ids);
    const ring = this.history.get(composite);
    let n = 0;
    if (ring) {
      this.history.set(
        composite,
        ring.map((f) => {
          const id = f.meta?.relayId;
          if (!id || !wanted.has(id)) return f;
          n++;
          const { payload: _dropped, ...rest } = f;
          return { ...rest, body };
        }),
      );
    }
    for (const playerId of this.whoTuned(service, key)) {
      const avatar = PlayerApi.findAvatarByPlayerId(playerId);
      // Offline, or mid-teardown (getInteractives() is undefined then).
      for (const interactive of avatar?.getInteractives() ?? []) {
        for (const relayId of ids) interactive.sendEnvelope({ type: 'line-retracted', relayId, body });
      }
    }
    EventApi.emit(Events.RelayRetracted, {
      service,
      channelKey: key,
      channelHandle: entry.handle,
      relayIds: ids,
      body,
    });
    return n;
  }

  // ---- history ring ------------------------------------------------------

  public appendToHistory(
    service: Service,
    key: string,
    frame: MessageFrame,
  ): void {
    const composite = StreamRelay.channelKey(service, key);
    let ring = this.history.get(composite);
    if (!ring) {
      ring = [];
      this.history.set(composite, ring);
    }
    ring.push(frame);
    if (ring.length > HISTORY_CAP) ring.shift();
  }

  public historyFor(service: Service, key: string): readonly MessageFrame[] {
    return this.history.get(StreamRelay.channelKey(service, key)) ?? [];
  }
}
