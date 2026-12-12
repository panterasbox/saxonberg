/**
 * YoutubeClient — the backend YouTube live-chat integration substrate
 * (read-only this cycle). The YouTube sibling of {@link TwitchClient}, but
 * the transport genuinely differs: there is no one multiplexed session —
 * each `liveChatId` is its own long-lived read (the `list`-poll path, wired
 * day one behind the transport seam; `streamList` is a later optimization).
 *
 * Responsibilities:
 *   - **Reader auth** — a single operator reader account supplies the read
 *     credential via env (`YOUTUBE_READER_CLIENT_ID` / `_SECRET` /
 *     `_REFRESH_TOKEN`), refreshed against Google's token endpoint. NO
 *     `GoogleProfile`, no per-player tokens — posting is deferred.
 *   - **Resolution** — `@handle` → channelId (`channels.list?forHandle`, 1
 *     quota unit, memoized — the single home for handle→channelId consumed
 *     by both `tune` and `watch`); channel/video → the current live
 *     broadcast's `activeLiveChatId`.
 *   - **Streaming** — open / close a per-`liveChatId` read; each delivered
 *     line and the stream-end signal ride the injected transport so tests
 *     drive synthetic chat with no live YouTube dependency.
 *
 * Layer: backend/ infrastructure, peer to `TwitchClient`. It reaches mud/
 * only for the pure `StreamerTarget` classifier (a value-object, no backend
 * dep). Tokens are never logged.
 */

import { StreamerTarget } from '../mud/lib/streaming/StreamerTarget';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';

/** One normalized inbound live-chat line (pre-relay). */
export interface YoutubeInboundMessage {
  authorChannelId: string;
  authorName: string;
  /** The line as YouTube displays it; '' when the item carries none. */
  text: string;
  /**
   * ⭐ What support the item was (broadcast D10), read off `snippet.type`:
   * a membership (a new one, or a milestone with its month), gifted
   * memberships with their count, or a Super Chat / Super Sticker.
   * Absent on an ordinary line.
   */
  support?: {
    kind: 'member' | 'gift' | 'superchat';
    count?: number;
    months?: number;
    /** The money the item carries, raw (capital-faucet D5): never valued here. */
    money?: { amountMicros?: number; currency?: string; sticker?: boolean; level?: string };
    /** The item's own id — a redelivery is one ledger line. */
    eventId?: string;
  };
}

/** A handle on an open per-liveChatId read; `close()` aborts it. */
export interface LiveChatStreamHandle {
  close(): void;
}

/**
 * Injected transport: raw `fetch` + the higher-level per-liveChatId read
 * loop (the `openWebSocket` analogue). The real impl polls
 * `liveChatMessages.list`; the test impl drives `onMessage` / `onEnd`
 * synchronously.
 */
export interface YoutubeTransport {
  fetch: typeof fetch;
  openLiveChatStream(opts: {
    liveChatId: string;
    token: string;
    pollIntervalMs: number;
    onMessage: (m: YoutubeInboundMessage) => void;
    onEnd: () => void;
  }): LiveChatStreamHandle;
}

/** Result of resolving a channel/video ref to its live chat. */
export type LiveChatResolution =
  | { liveChatId: string }
  | 'not-live'
  | 'unknown';

function realTransport(): YoutubeTransport {
  const openLiveChatStream = (opts: {
    liveChatId: string;
    token: string;
    pollIntervalMs: number;
    onMessage: (m: YoutubeInboundMessage) => void;
    onEnd: () => void;
  }): LiveChatStreamHandle => {
    let aborted = false;
    let pageToken: string | undefined;
    const run = async (): Promise<void> => {
      while (!aborted) {
        const url = new URL(`${YOUTUBE_API_BASE}/liveChatMessages`);
        url.searchParams.set('part', 'snippet,authorDetails');
        url.searchParams.set('liveChatId', opts.liveChatId);
        if (pageToken) url.searchParams.set('pageToken', pageToken);
        let waitMs = opts.pollIntervalMs;
        try {
          const res = await fetch(url.toString(), {
            headers: { Authorization: `Bearer ${opts.token}` },
          });
          if (!res.ok) {
            // 403/404 = the chat ended (or the token lapsed) — signal end.
            opts.onEnd();
            return;
          }
          const json = (await res.json()) as YoutubeListResponse;
          for (const item of json.items ?? []) {
            const msg = normalizeItem(item);
            if (msg) opts.onMessage(msg);
          }
          pageToken = json.nextPageToken;
          waitMs = Math.max(
            opts.pollIntervalMs,
            json.pollingIntervalMillis ?? 0,
          );
          if (json.offlineAt) {
            opts.onEnd();
            return;
          }
        } catch {
          // Transient error — back off one interval and retry.
        }
        if (aborted) return;
        await delay(waitMs);
      }
    };
    void run();
    return {
      close() {
        aborted = true;
      },
    };
  };
  return { fetch, openLiveChatStream };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class YoutubeClient {
  private static instance: YoutubeClient;

  private transport: YoutubeTransport;
  private clientId: string;
  private clientSecret: string;
  private refreshToken: string;

  private token: { value: string; expiresAt: number } | null = null;
  /** Streamers' own access tokens, keyed by their refresh token (D12). */
  private readonly userTokens = new Map<string, { value: string; expiresAt: number }>();
  /** handle → channelId (stable; memoized so repeat resolves cost nothing). */
  private readonly handleCache = new Map<string, string>();
  private readonly streams = new Map<string, LiveChatStreamHandle>();
  /** A staged Google login app (the test world's `setTransportForTest`); null reads the env. */
  private loginClient: { id: string; secret: string } | null = null;

  private constructor(opts?: { transport?: YoutubeTransport }) {
    this.transport = opts?.transport ?? realTransport();
    this.clientId = process.env.YOUTUBE_READER_CLIENT_ID ?? '';
    this.clientSecret = process.env.YOUTUBE_READER_CLIENT_SECRET ?? '';
    this.refreshToken = process.env.YOUTUBE_READER_REFRESH_TOKEN ?? '';
  }

  public static get(): YoutubeClient {
    if (!this.instance) this.instance = new YoutubeClient();
    return this.instance;
  }

  /** Test-only factory over an injected transport. */
  public static forTest(transport: YoutubeTransport): YoutubeClient {
    return new YoutubeClient({ transport });
  }

  /**
   * One `liveChatMessages.list` item as the reader receives it, or null
   * when it is neither a line nor support — the real read loop's
   * normalization, for a transport that hands over raw items (the staged
   * YouTube, and the tests).
   */
  public static normalizeItem(item: unknown): YoutubeInboundMessage | null {
    return typeof item === 'object' && item !== null ? normalizeItem(item as YoutubeListItem) : null;
  }

  /**
   * ⭐ TEST WORLD ONLY (broadcast W5): swap the SINGLETON's transport for a
   * staged YouTube and give it a staged reader credential, so the running
   * world's real reader finds the streamer's live chat and reads it
   * through a fake the harness drives (`/auth/test-platform`). Refuses
   * outside `AUTH_MODE=test` — the singleton is the production client.
   */
  public setTransportForTest(transport: YoutubeTransport): void {
    if (process.env.AUTH_MODE !== 'test') {
      throw new Error('YoutubeClient.setTransportForTest: test worlds only');
    }
    for (const handle of this.streams.values()) handle.close();
    this.streams.clear();
    this.transport = transport;
    this.clientId = 'e2e-youtube-client';
    this.clientSecret = 'e2e-youtube-secret';
    this.refreshToken = 'e2e-youtube-refresh';
    this.loginClient = { id: 'e2e-google-client', secret: 'e2e-google-secret' };
    this.token = null;
    this.userTokens.clear();
  }

  /** Whether a reader account is configured (env credential present). */
  public isConfigured(): boolean {
    return (
      this.clientId !== '' &&
      this.clientSecret !== '' &&
      this.refreshToken !== ''
    );
  }

  /**
   * A live reader access token — refreshed against Google's token endpoint
   * with the env reader credential (cached until near expiry). No
   * `GoogleProfile`; the `channels.list` resolve reuses this too, so no
   * separate `YOUTUBE_API_KEY`.
   */
  public async readerToken(): Promise<string | null> {
    if (!this.isConfigured()) return null;
    if (this.token && this.token.expiresAt > Date.now() + 60_000) {
      return this.token.value;
    }
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: this.refreshToken,
      client_id: this.clientId,
      client_secret: this.clientSecret,
    });
    const res = await this.transport.fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!json.access_token) return null;
    this.token = {
      value: json.access_token,
      expiresAt: Date.now() + (json.expires_in ?? 0) * 1000,
    };
    return this.token.value;
  }

  /**
   * Resolve an `@handle` / bare handle to a `UC…` channelId
   * (`channels.list?forHandle`, 1 quota unit, memoized). A `UC…` ref passes
   * through unchanged. `'unknown'` on any failure. The single home for
   * handle→channelId — consumed by both `tune` and `watch`.
   */
  public async resolveChannelId(ref: string): Promise<string | 'unknown'> {
    const id = ref.trim();
    if (StreamerTarget.classifyYoutubeRef(id) === 'channelId') return id;
    const handle = id.startsWith('@') ? id : `@${id}`;
    const cached = this.handleCache.get(handle.toLowerCase());
    if (cached) return cached;
    const token = await this.readerToken();
    if (!token) return 'unknown';
    const url = new URL(`${YOUTUBE_API_BASE}/channels`);
    url.searchParams.set('part', 'id');
    url.searchParams.set('forHandle', handle);
    const res = await this.transport.fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return 'unknown';
    const json = (await res.json()) as { items?: Array<{ id?: string }> };
    const channelId = json.items?.[0]?.id;
    if (!channelId) return 'unknown';
    this.handleCache.set(handle.toLowerCase(), channelId);
    return channelId;
  }

  /**
   * Resolve a channel/video ref to its currently-live `activeLiveChatId`.
   * A videoId resolves directly; a channelId / `@handle` finds the channel's
   * current live broadcast first. `'not-live'` when nothing is streaming.
   */
  public async resolveLiveChatId(ref: string): Promise<LiveChatResolution> {
    const kind = StreamerTarget.classifyYoutubeRef(ref);
    const token = await this.readerToken();
    if (!token) return 'unknown';
    let videoId: string | null;
    if (kind === 'videoId') {
      videoId = ref.trim();
    } else {
      const channelId =
        kind === 'channelId' ? ref.trim() : await this.resolveChannelId(ref);
      if (channelId === 'unknown') return 'unknown';
      videoId = await this.liveVideoOf(channelId, token);
      if (!videoId) return 'not-live';
    }
    return this.liveChatIdOfVideo(videoId, token);
  }

  /**
   * ⭐ An access token for a STREAMER'S own YouTube authorization — the
   * `youtube.readonly` step-up on their Google link (broadcast-ready
   * D12). Refreshed against the Google login app's client (the one that
   * issued it), cached per refresh token until near expiry.
   */
  public async userToken(refreshToken: string): Promise<string | null> {
    const cached = this.userTokens.get(refreshToken);
    if (cached && cached.expiresAt > Date.now() + 60_000) return cached.value;
    const clientId = this.loginClient?.id ?? process.env.GOOGLE_CLIENT_ID ?? '';
    const clientSecret = this.loginClient?.secret ?? process.env.GOOGLE_CLIENT_SECRET ?? '';
    if (!clientId || !clientSecret || !refreshToken) return null;
    const res = await this.transport.fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!json.access_token) return null;
    this.userTokens.set(refreshToken, {
      value: json.access_token,
      expiresAt: Date.now() + (json.expires_in ?? 0) * 1000,
    });
    return json.access_token;
  }

  /** The authorized user's own channel id (`channels.list?mine=true`, 1 unit). */
  public async myChannelId(accessToken: string): Promise<string | null> {
    const url = new URL(`${YOUTUBE_API_BASE}/channels`);
    url.searchParams.set('part', 'id');
    url.searchParams.set('mine', 'true');
    const res = await this.transport.fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { items?: Array<{ id?: string }> };
    return json.items?.[0]?.id ?? null;
  }

  /**
   * ⭐ The authorized user's OWN active broadcast
   * (`liveBroadcasts.list?broadcastStatus=active`, 1 unit) — its video id
   * and live chat id, or null when nothing is live. This is what replaces
   * the ~100-unit `search.list` for a linked streamer (D12).
   */
  public async liveBroadcastOfUser(
    accessToken: string,
  ): Promise<{ videoId: string; liveChatId: string } | null> {
    const url = new URL(`${YOUTUBE_API_BASE}/liveBroadcasts`);
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('broadcastStatus', 'active');
    url.searchParams.set('broadcastType', 'all');
    const res = await this.transport.fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      items?: Array<{ id?: string; snippet?: { liveChatId?: string } }>;
    };
    const item = json.items?.[0];
    if (!item?.id || !item.snippet?.liveChatId) return null;
    return { videoId: item.id, liveChatId: item.snippet.liveChatId };
  }

  /**
   * A live video's concurrent viewers and actual start
   * (`videos.list?part=liveStreamingDetails`, 1 unit), or null.
   */
  public async liveNumbersOf(
    videoId: string,
    accessToken: string,
  ): Promise<{ viewers: number; startedAt: number } | null> {
    const url = new URL(`${YOUTUBE_API_BASE}/videos`);
    url.searchParams.set('part', 'liveStreamingDetails');
    url.searchParams.set('id', videoId);
    const res = await this.transport.fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      items?: Array<{
        liveStreamingDetails?: { concurrentViewers?: string; actualStartTime?: string };
      }>;
    };
    const d = json.items?.[0]?.liveStreamingDetails;
    if (!d) return null;
    const startedAt = d.actualStartTime ? Date.parse(d.actualStartTime) : NaN;
    return {
      viewers: Number(d.concurrentViewers ?? 0) || 0,
      startedAt: Number.isNaN(startedAt) ? Date.now() : startedAt,
    };
  }

  /** Open a per-liveChatId read; delivered lines + end ride the transport. */
  public async openStream(
    liveChatId: string,
    handlers: {
      onMessage: (m: YoutubeInboundMessage) => void;
      onEnd: () => void;
    },
    pollIntervalMs: number,
  ): Promise<boolean> {
    if (this.streams.has(liveChatId)) return true;
    const token = await this.readerToken();
    if (!token) return false;
    const handle = this.transport.openLiveChatStream({
      liveChatId,
      token,
      pollIntervalMs,
      onMessage: handlers.onMessage,
      onEnd: handlers.onEnd,
    });
    this.streams.set(liveChatId, handle);
    return true;
  }

  /** Close a per-liveChatId read (idempotent). */
  public closeStream(liveChatId: string): void {
    const handle = this.streams.get(liveChatId);
    if (!handle) return;
    handle.close();
    this.streams.delete(liveChatId);
  }

  // ---- resolution helpers (private) --------------------------------------

  /** The current live videoId of a channel (`search.list?eventType=live`). */
  private async liveVideoOf(
    channelId: string,
    token: string,
  ): Promise<string | null> {
    const url = new URL(`${YOUTUBE_API_BASE}/search`);
    url.searchParams.set('part', 'id');
    url.searchParams.set('channelId', channelId);
    url.searchParams.set('eventType', 'live');
    url.searchParams.set('type', 'video');
    const res = await this.transport.fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      items?: Array<{ id?: { videoId?: string } }>;
    };
    return json.items?.[0]?.id?.videoId ?? null;
  }

  /** A video's `activeLiveChatId` (`videos.list?part=liveStreamingDetails`). */
  private async liveChatIdOfVideo(
    videoId: string,
    token: string,
  ): Promise<LiveChatResolution> {
    const url = new URL(`${YOUTUBE_API_BASE}/videos`);
    url.searchParams.set('part', 'liveStreamingDetails');
    url.searchParams.set('id', videoId);
    const res = await this.transport.fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return 'unknown';
    const json = (await res.json()) as {
      items?: Array<{
        liveStreamingDetails?: { activeLiveChatId?: string };
      }>;
    };
    const liveChatId =
      json.items?.[0]?.liveStreamingDetails?.activeLiveChatId ?? null;
    return liveChatId ? { liveChatId } : 'not-live';
  }
}

interface YoutubeListResponse {
  items?: YoutubeListItem[];
  nextPageToken?: string;
  pollingIntervalMillis?: number;
  offlineAt?: string;
}

interface YoutubeListItem {
  snippet?: {
    type?: string;
    displayMessage?: string;
    memberMilestoneChatDetails?: { memberMonth?: number; memberLevelName?: string };
    membershipGiftingDetails?: { giftMembershipsCount?: number; giftMembershipsLevelName?: string };
    newSponsorDetails?: { memberLevelName?: string };
    superChatDetails?: { amountMicros?: string | number; currency?: string };
    superStickerDetails?: { amountMicros?: string | number; currency?: string };
  };
  authorDetails?: { channelId?: string; displayName?: string };
  id?: string;
}

/** An amount in micros as YouTube sends it (a string), or undefined. */
function microsOf(v: unknown): number | undefined {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
}

/** A level name, or nothing. */
function levelOf(v: unknown): { level?: string } {
  return typeof v === 'string' && v.trim() ? { level: v.trim() } : {};
}

/** A positive whole number, or undefined. */
function wholeOf(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : undefined;
}

/**
 * The support a live-chat item was, by `snippet.type` (broadcast D10,
 * the types per developers.google.com/youtube/v3/live/docs/liveChatMessages):
 * `newSponsorEvent` and `memberMilestoneChatEvent` → a membership (the
 * milestone with its month); `membershipGiftingEvent` → gifted memberships
 * with their count; `superChatEvent` and `superStickerEvent` → a Super
 * Chat. Every other type (an ordinary line, a received gift, a poll…) is
 * no support.
 */
function supportOf(snippet: NonNullable<YoutubeListItem['snippet']>): YoutubeInboundMessage['support'] {
  switch (snippet.type) {
    case 'newSponsorEvent':
      return { kind: 'member', money: levelOf(snippet.newSponsorDetails?.memberLevelName) };
    case 'memberMilestoneChatEvent': {
      const months = wholeOf(snippet.memberMilestoneChatDetails?.memberMonth);
      return {
        kind: 'member',
        ...(months !== undefined ? { months } : {}),
        money: levelOf(snippet.memberMilestoneChatDetails?.memberLevelName),
      };
    }
    case 'membershipGiftingEvent':
      return {
        kind: 'gift',
        count: wholeOf(snippet.membershipGiftingDetails?.giftMembershipsCount) ?? 1,
        money: levelOf(snippet.membershipGiftingDetails?.giftMembershipsLevelName),
      };
    case 'superChatEvent':
    case 'superStickerEvent': {
      const sticker = snippet.type === 'superStickerEvent';
      const details = sticker ? snippet.superStickerDetails : snippet.superChatDetails;
      const amountMicros = microsOf(details?.amountMicros);
      return {
        kind: 'superchat',
        money: {
          ...(amountMicros !== undefined ? { amountMicros } : {}),
          ...(details?.currency ? { currency: details.currency } : {}),
          ...(sticker ? { sticker: true } : {}),
        },
      };
    }
    default:
      return undefined;
  }
}

function normalizeItem(item: YoutubeListItem): YoutubeInboundMessage | null {
  const text = item.snippet?.displayMessage ?? '';
  const authorChannelId = item.authorDetails?.channelId ?? '';
  const authorName = item.authorDetails?.displayName ?? 'someone';
  const found = item.snippet ? supportOf(item.snippet) : undefined;
  const support = found && item.id ? { ...found, eventId: item.id } : found;
  if (!text && !support) return null;
  return { authorChannelId, authorName, text, ...(support ? { support } : {}) };
}
