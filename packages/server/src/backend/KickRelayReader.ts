/**
 * KickRelayReader — the presence-gated webhook-subscription worker + the
 * backend half of the Kick relay (read-only). The third transport
 * sibling of `TwitchRelayReader` / `YoutubeRelayReader`, with the shape
 * inverted at the transport: there is NO outbound socket or poll —
 * inbound chat arrives as signed HTTP POSTs at `KickWebhookRoutes`,
 * which verifies and hands the parsed event to `handleInbound` here.
 * This reader owns only the subscription lifecycle (create on the
 * relay's 0→1 tuned-player edge, delete on 1→0, via `KickClient`) and
 * inbound normalization → `StreamApi.dispatchInbound('kick', …)` for a
 * chat line, `StreamApi.dispatchSupport('kick', …)` for a follow, sub or
 * gifted subs (broadcast D10).
 *
 * Binding is persistent (Twitch-style): no live-only bind, no
 * stream-end auto-untune — Kick chatrooms outlive broadcasts and the
 * embed renders offline channels. The `PlayerLoggedOut` drop is
 * centralized in `StreamLogic.dropPlayer` (the single observer lives in
 * `TwitchRelayReader.boot`), so this reader does not observe it.
 *
 * The `broadcasterId → subscriptionId` map is memory-only; a crashed
 * process can orphan a webhook subscription on Kick's side, which is
 * harmless — deliveries for un-tuned channels drop at the relay's
 * channel-key miss (a boot-time reconciliation sweep is a named
 * deferred seam).
 */

import { KickClient } from './KickClient';
import { StreamApi } from '../mud/api/stream';
import type { NormalizedInbound, NormalizedSupport } from '../mud/api/stream';
import { AppApi } from '../mud/api/app';
import { AppSettingKeys } from '../mud/lib/config/AppSettings';
import {
  ExecutionContextApi,
  OMNI_SCOPE,
} from '../mud/api/execution-context';

export class KickRelayReader {
  private static instance: KickRelayReader;

  private booted = false;
  private readonly client: KickClient;

  /** broadcasterId → its subscription ids (the DELETE keys). Memory-only. */
  private readonly subs = new Map<string, string[]>();

  private constructor(client?: KickClient) {
    this.client = client ?? KickClient.get();
  }

  public static get(): KickRelayReader {
    if (!this.instance) this.instance = new KickRelayReader();
    return this.instance;
  }

  /** Test-only factory over an injected client. */
  public static forTest(client: KickClient): KickRelayReader {
    return new KickRelayReader(client);
  }

  /** Wire boot state. Idempotent. No PlayerLoggedOut observer (header). */
  public boot(): void {
    if (this.booted) return;
    this.booted = true;
    console.info(
      'KickRelayReader: booted (read-only, webhook-subscription ' +
        'presence-gated).'
    );
  }

  /** Whether the transport is configured (credentials + webhook URL). */
  public isConfigured(): boolean {
    return this.client.isConfigured();
  }

  /** Slug → `{ broadcasterId, slug }` (TTL-cached), or `'unknown'`. */
  public resolveSlug(
    slug: string
  ): Promise<{ broadcasterId: string; slug: string } | 'unknown'> {
    return this.client.resolveSlug(slug, resolveCacheTtlMs());
  }

  /**
   * Create the channel's subscriptions — its chat and its support events
   * (the 0→1 edge). Idempotent per broadcaster; failures are logged, not
   * thrown (the `TwitchRelayReader.doSubscribe` posture).
   */
  public async subscribe(broadcasterId: string): Promise<void> {
    if (this.subs.has(broadcasterId)) return;
    try {
      const created = await this.client.createSubscriptions(broadcasterId);
      this.subs.set(broadcasterId, created.ids);
    } catch (err) {
      console.error(
        `KickRelayReader: subscribe ${broadcasterId} failed:`,
        err
      );
    }
  }

  /** Delete the subscriptions (the 1→0 edge). No-op when not held. */
  public unsubscribe(broadcasterId: string): void {
    const ids = this.subs.get(broadcasterId);
    if (!ids) return;
    this.subs.delete(broadcasterId);
    void this.client.deleteSubscriptions(ids).catch((err) => {
      console.error(
        `KickRelayReader: unsubscribe ${broadcasterId} failed:`,
        err
      );
    });
  }

  /**
   * A verified, parsed webhook event of `eventType` from the route: a
   * chat line goes to the relay's intake, a follow, sub, renewal or gifted
   * subs to the support intake (broadcast D10). Malformed events and
   * every other type drop.
   */
  public handleWebhook(eventType: string, event: unknown, messageId?: string): void {
    if (eventType === 'chat.message.sent') {
      this.handleInbound(event);
      return;
    }
    const found = normalizeKickSupport(eventType, event);
    if (!found) return;
    // ⭐ The delivery's own id (capital-faucet D13): a redelivered webhook
    // is one capital ledger line.
    const support = messageId && found.money ? { ...found, eventId: messageId } : found;
    void ExecutionContextApi.runRoot(
      null,
      'kick.support',
      () => StreamApi.dispatchSupport('kick', support),
      { acting: { system: 'kick-relay' }, circleScope: OMNI_SCOPE }
    );
  }

  /**
   * A verified, parsed `chat.message.sent` event from the webhook route.
   * Normalize defensively and hand to the relay; malformed events drop.
   */
  public handleInbound(event: unknown): void {
    const norm = normalizeKickChatEvent(event);
    if (!norm) return;
    void ExecutionContextApi.runRoot(
      null,
      'kick.inbound',
      () => StreamApi.dispatchInbound('kick', norm),
      { acting: { system: 'kick-relay' }, circleScope: OMNI_SCOPE }
    );
  }
}

/** A Kick id (number or string) as a string; '' when absent. */
function kickId(v: unknown): string {
  return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
}

/**
 * Normalize a Kick support webhook (broadcast D10, the payloads per
 * docs.kick.com/events/event-types, read 2026-12-05): `channel.followed`
 * → a follow; `channel.subscription.new` → a sub; `.renewal` → a sub with
 * its `duration` as months; `channel.subscription.gifts` → a gift of as
 * many subs as `giftees`. An anonymous follower or gifter has no name.
 */
function normalizeKickSupport(eventType: string, ev: unknown): NormalizedSupport | null {
  if (typeof ev !== 'object' || ev === null) return null;
  const o = ev as Record<string, unknown>;
  const channelKey = kickId((o.broadcaster as Record<string, unknown> | undefined)?.user_id);
  if (!channelKey) return null;
  const person = (key: string): { supporterId: string; supporterDisplay: string } => {
    const p = o[key] as Record<string, unknown> | null | undefined;
    if (!p || p.is_anonymous === true) return { supporterId: '', supporterDisplay: '' };
    const name = typeof p.username === 'string' ? p.username : typeof p.channel_slug === 'string' ? p.channel_slug : '';
    return { supporterId: kickId(p.user_id), supporterDisplay: name };
  };
  switch (eventType) {
    case 'channel.followed':
      return { channelKey, kind: 'follow', ...person('follower') };
    // A sub and gifted subs carry no amount: the split row prices them
    // (capital-faucet D5). `money` marks them as money events.
    case 'channel.subscription.new':
      return { channelKey, kind: 'sub', ...person('subscriber'), money: {} };
    case 'channel.subscription.renewal': {
      const months = typeof o.duration === 'number' && o.duration > 0 ? Math.floor(o.duration) : undefined;
      return { channelKey, kind: 'sub', ...person('subscriber'), money: {}, ...(months !== undefined ? { months } : {}) };
    }
    case 'channel.subscription.gifts': {
      const giftees = Array.isArray(o.giftees) ? o.giftees.length : 0;
      return { channelKey, kind: 'gift', ...person('gifter'), money: {}, count: Math.max(1, giftees) };
    }
    default:
      return null;
  }
}

/** Normalize a Kick `chat.message.sent` webhook payload. */
function normalizeKickChatEvent(ev: unknown): NormalizedInbound | null {
  if (typeof ev !== 'object' || ev === null) return null;
  const o = ev as Record<string, unknown>;
  const broadcaster = o.broadcaster as Record<string, unknown> | undefined;
  const sender = o.sender as Record<string, unknown> | undefined;
  const rawChannel = broadcaster?.user_id;
  const channelKey =
    typeof rawChannel === 'string' || typeof rawChannel === 'number'
      ? String(rawChannel)
      : '';
  const rawSender = sender?.user_id;
  const senderUserId =
    typeof rawSender === 'string' || typeof rawSender === 'number'
      ? String(rawSender)
      : '';
  const senderLogin =
    typeof sender?.username === 'string'
      ? sender.username
      : typeof sender?.channel_slug === 'string'
        ? sender.channel_slug
        : '';
  const senderDisplay = senderLogin;
  const text = typeof o.content === 'string' ? o.content : '';
  if (!channelKey || !text) return null;
  return { channelKey, senderUserId, senderLogin, senderDisplay, text };
}

function resolveCacheTtlMs(): number {
  try {
    const raw = AppApi.setting(AppSettingKeys.kickResolveCacheTtlMs);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 3_600_000;
  } catch {
    return 3_600_000;
  }
}
