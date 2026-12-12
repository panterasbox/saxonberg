/**
 * PlatformStaging — a fake Kick and a fake YouTube the TEST WORLD's real
 * readers talk to (broadcast W5, drive steps 11 and 12). The sibling of
 * `TwitchStaging`, for the two transports whose support events the drive
 * stages.
 *
 * Each reader runs exactly as it does against the platform: staging swaps
 * the running client SINGLETON's transport (`KickClient` /
 * `YoutubeClient.setTransportForTest`, which also give it staged
 * credentials), so the streamer's overlay read resolves the channel and
 * subscribes, and a staged event arrives the way the platform sends it:
 *
 *   - **Kick** — a channel slug resolves to the broadcaster id
 *     `e2e-kick:<slug>`; the webhook subscriptions are recorded; an event is
 *     handed to the reader exactly as `KickWebhookRoutes` hands a VERIFIED
 *     delivery (the signature is the route's, and is not staged).
 *   - **YouTube** — every stepped-up streamer's own broadcast is live, with
 *     the one live chat `e2e-yt-chat` (the test world's linked YouTube
 *     accounts share one refresh token, so there is one staged broadcast);
 *     an item is pushed down the open read as a `liveChatMessages.list`
 *     item, normalized by the reader's own normalization.
 *
 * Reached only through `TestHooks` (`POST /auth/test-platform`), mounted
 * only when `AUTH_MODE === 'test'`; `install` refuses otherwise, and so do
 * the client seams it uses.
 */

import { KickClient, type KickTransport } from './KickClient';
import { KickRelayReader } from './KickRelayReader';
import { YoutubeClient, type LiveChatStreamHandle, type YoutubeTransport, type YoutubeInboundMessage } from './YoutubeClient';

/** The staged YouTube broadcast's video and live chat. */
const YT_VIDEO = 'e2e-yt-video';
const YT_CHAT = 'e2e-yt-chat';

interface OpenRead {
  liveChatId: string;
  onMessage: (m: YoutubeInboundMessage) => void;
  closed: boolean;
}

export class PlatformStaging {
  static #instance: PlatformStaging | null = null;

  #kickInstalled = false;
  #youtubeInstalled = false;
  /** The Kick event names subscribed, per broadcaster id. */
  #kickSubscriptions: Array<{ broadcasterId: unknown; events: string[] }> = [];
  #reads: OpenRead[] = [];
  #seq = 0;

  /** A staged Kick channel's broadcaster id, from its slug. */
  public static kickChannelId(slug: string): string {
    return `e2e-kick:${slug.trim().toLowerCase()}`;
  }

  public static get(): PlatformStaging {
    if (!this.#instance) this.#instance = new PlatformStaging();
    return this.#instance;
  }

  /** Put the fake under the running world's reader for `service`. Idempotent. */
  public install(service: 'kick' | 'youtube'): { service: string } {
    if (process.env.AUTH_MODE !== 'test') throw new Error('PlatformStaging: test worlds only');
    if (service === 'kick' && !this.#kickInstalled) {
      KickClient.get().setTransportForTest(this.#kickTransport());
      this.#kickInstalled = true;
    }
    if (service === 'youtube' && !this.#youtubeInstalled) {
      YoutubeClient.get().setTransportForTest(this.#youtubeTransport());
      this.#youtubeInstalled = true;
    }
    return { service };
  }

  /** One verified Kick webhook event of `eventType` on the channel `slug`. */
  public kickEvent(slug: string, eventType: string, payload: Record<string, unknown>): { delivered: boolean } {
    if (!this.#kickInstalled) throw new Error('PlatformStaging: Kick is not installed');
    const broadcaster = { user_id: PlatformStaging.kickChannelId(slug), channel_slug: slug.trim().toLowerCase() };
    KickRelayReader.get().handleWebhook(eventType, { broadcaster, ...payload }, this.#next('e2e-kick-msg'));
    return { delivered: true };
  }

  /** One live-chat item pushed down every open read of the staged broadcast. */
  public youtubeItem(item: Record<string, unknown>): { reads: number } {
    if (!this.#youtubeInstalled) throw new Error('PlatformStaging: YouTube is not installed');
    const msg = YoutubeClient.normalizeItem(item);
    let n = 0;
    for (const read of this.#reads) {
      if (read.closed || read.liveChatId !== YT_CHAT) continue;
      if (msg) read.onMessage(msg);
      n++;
    }
    return { reads: n };
  }

  /** What the staged platforms hold: Kick's subscriptions, YouTube's open reads. */
  public state(): { kick: Array<{ broadcasterId: unknown; events: string[] }>; youtubeReads: number } {
    return {
      kick: this.#kickSubscriptions.map((s) => ({ ...s, events: [...s.events] })),
      youtubeReads: this.#reads.filter((r) => !r.closed).length,
    };
  }

  #next(prefix: string): string {
    this.#seq += 1;
    return `${prefix}-${this.#seq}`;
  }

  #kickTransport(): KickTransport {
    return {
      fetch: (async (input: unknown, init?: RequestInit) => {
        const u = new URL(String(input));
        const method = (init?.method ?? 'GET').toUpperCase();
        if (u.hostname === 'id.kick.com') return json(200, { access_token: this.#next('e2e-kick-token'), expires_in: 24 * 3600 });
        switch (`${method} ${u.pathname}`) {
          case 'GET /public/v1/channels': {
            const slug = (u.searchParams.get('slug') ?? '').toLowerCase();
            return json(200, { data: slug ? [{ broadcaster_user_id: PlatformStaging.kickChannelId(slug), slug }] : [] });
          }
          case 'POST /public/v1/events/subscriptions': {
            const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
            const events = (Array.isArray(body.events) ? body.events : []).map((e) => String((e as { name?: unknown }).name ?? ''));
            this.#kickSubscriptions.push({ broadcasterId: body.broadcaster_user_id, events });
            return json(200, { data: events.map((name) => ({ name, version: 1, subscription_id: this.#next('e2e-kick-sub') })) });
          }
          case 'DELETE /public/v1/events/subscriptions':
            return new Response(null, { status: 204 });
          default:
            return json(404, { message: `staged Kick has no ${method} ${u.pathname}` });
        }
      }) as typeof fetch,
    };
  }

  #youtubeTransport(): YoutubeTransport {
    return {
      fetch: (async (input: unknown) => {
        const u = new URL(String(input));
        if (u.hostname === 'oauth2.googleapis.com') return json(200, { access_token: this.#next('e2e-yt-token'), expires_in: 24 * 3600 });
        switch (u.pathname) {
          case '/youtube/v3/liveBroadcasts':
            return json(200, { items: [{ id: YT_VIDEO, snippet: { liveChatId: YT_CHAT } }] });
          case '/youtube/v3/videos':
            return json(200, {
              items: [{ liveStreamingDetails: { activeLiveChatId: YT_CHAT, concurrentViewers: '0', actualStartTime: new Date().toISOString() } }],
            });
          default:
            return json(404, { error: { message: `staged YouTube has no ${u.pathname}` } });
        }
      }) as typeof fetch,
      openLiveChatStream: (opts): LiveChatStreamHandle => {
        const read: OpenRead = { liveChatId: opts.liveChatId, onMessage: opts.onMessage, closed: false };
        this.#reads.push(read);
        return {
          close() {
            read.closed = true;
          },
        };
      },
    };
  }
}

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}
