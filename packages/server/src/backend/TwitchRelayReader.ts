/**
 * TwitchRelayReader — the presence-gated inbound worker + the backend half
 * of the relay. Backend infrastructure, modeled on `BroadcastFeed`
 * (singleton, lazy boot). It owns the set of active EventSub chat
 * subscriptions (a line, a delete, a cleared chatter) and exposes the backend operations
 * the Api bridge (`StreamLogic`) calls **directly** (no DI port):
 *
 *  - `resolveLogin` — Helix login→broadcaster-id (tune by handle).
 *  - `subscribe` / `unsubscribe` — manage a channel's chat subscription,
 *    debounced per channel; driven by the relay's presence edges.
 *  - `send` — the stateless Helix Send Chat Message (outbound).
 *  - `isConfigured` — whether a reader account is set.
 *
 * Inbound notifications are normalized and handed to
 * `StreamApi.dispatchInbound('twitch', …)` (a down-call into mudlib). On
 * logout it observes `PlayerLoggedOut` (a real lifecycle broadcast) and
 * unsubscribes any Twitch channels that emptied.
 *
 * One operator reader account (env `TWITCH_READER_USER_ID`) holds
 * `user:read:chat` and is the `user_id` condition on every subscription —
 * Twitch lets a single user read any public channel's chat.
 */

import { TwitchClient, type TwitchNotification } from './TwitchClient';
import { StreamApi } from '../mud/api/stream';
import { EventApi } from '../mud/api/event';
import { Events } from '../mud/lib/events';
import {
  ExecutionContextApi,
  OMNI_SCOPE,
} from '../mud/api/execution-context';
import { TwitchProfile } from '../mud/lib/identity/TwitchProfile';
import type { NormalizedInbound } from '../mud/api/stream';

const DEBOUNCE_MS = 1500;

/**
 * ⭐ The EventSub chat subscriptions one tuned channel holds
 * (moderation-go-live D10). Verified against dev.twitch.tv/docs/eventsub/
 * reference/chat on 2026-11-30: all three are version `1`, take the
 * condition `{broadcaster_user_id, user_id}`, and need only
 * `user:read:chat` on the reader's token — no new scope for the reader.
 *
 *  - `channel.chat.message` — a line (`message_id`, `chatter_user_id`, …);
 *  - `channel.chat.message_delete` — a moderator removed one line
 *    (`message_id`, `target_user_id`);
 *  - `channel.chat.clear_user_messages` — a chatter was banned or timed
 *    out, so all their lines were cleared (`target_user_id`, no message id).
 */
const CHAT_MESSAGE = 'channel.chat.message';
const CHAT_MESSAGE_DELETE = 'channel.chat.message_delete';
const CHAT_CLEAR_USER = 'channel.chat.clear_user_messages';
const CHAT_SUBSCRIPTIONS = [CHAT_MESSAGE, CHAT_MESSAGE_DELETE, CHAT_CLEAR_USER] as const;

export class TwitchRelayReader {
  private static instance: TwitchRelayReader;

  private booted = false;
  /** broadcasterId → its active subscription ids (one per chat type). */
  private subs = new Map<string, string[]>();
  /** broadcasterId → pending debounce timer. */
  private pending = new Map<string, ReturnType<typeof setTimeout>>();

  private constructor() {}

  public static get(): TwitchRelayReader {
    if (!this.instance) this.instance = new TwitchRelayReader();
    return this.instance;
  }

  /** Wire the client + logout listeners. Idempotent. */
  public boot(): void {
    if (this.booted) return;
    this.booted = true;

    TwitchClient.get().onNotification((n) => this.onNotification(n));

    // A fresh EventSub session invalidates prior subscriptions — re-create.
    TwitchClient.get().onSessionReset(() => {
      const ids = [...this.subs.keys()];
      this.subs.clear();
      for (const b of ids) void this.doSubscribe(b);
    });

    // Backend observing the real lifecycle broadcast: when a player logs
    // out, `StreamApi.dropPlayer` drops them from every channel and
    // unsubscribes each emptied channel on its transport (both readers) — so
    // this single observer covers Twitch AND YouTube.
    EventApi.on<{ playerId: string; userId: string }>(
      Events.PlayerLoggedOut,
      async ({ playerId }) => {
        await StreamApi.dropPlayer(playerId);
      }
    );

    console.info('TwitchRelayReader: booted (presence-gated EventSub reader).');
  }

  /**
   * One EventSub notification: a line goes to the relay's intake; a
   * platform delete or a cleared chatter goes to its retraction (D10).
   * Anything else is not ours and is dropped.
   */
  public onNotification(n: TwitchNotification): void {
    let run: (() => Promise<unknown>) | null = null;
    if (n.subscriptionType === CHAT_MESSAGE) {
      const norm = normalize(n.event);
      if (norm) run = () => StreamApi.dispatchInbound('twitch', norm);
    } else if (n.subscriptionType === CHAT_MESSAGE_DELETE) {
      const channelKey = String(n.event.broadcaster_user_id ?? '');
      const messageId = String(n.event.message_id ?? '');
      if (channelKey && messageId) {
        run = () => StreamApi.retractInbound('twitch', { kind: 'message', channelKey, messageId });
      }
    } else if (n.subscriptionType === CHAT_CLEAR_USER) {
      const channelKey = String(n.event.broadcaster_user_id ?? '');
      const chatterId = String(n.event.target_user_id ?? '');
      if (channelKey && chatterId) {
        run = () => StreamApi.retractInbound('twitch', { kind: 'chatter', channelKey, chatterId });
      }
    }
    if (!run) return;
    void ExecutionContextApi.runRoot(null, 'twitch.inbound', run, {
      acting: { system: 'twitch-relay' },
      circleScope: OMNI_SCOPE,
    });
  }

  // ---- backend operations the Api bridge calls directly ------------------

  /** Whether a reader account is configured (`TWITCH_READER_USER_ID`). */
  public isConfigured(): boolean {
    return readerUserId() !== '';
  }

  /** Helix login → broadcaster id (the tune-by-handle lookup). */
  public async resolveLogin(
    login: string
  ): Promise<{ broadcasterId: string; login: string } | null> {
    const token = await this.readerToken();
    if (!token) return null;
    const u = await TwitchClient.get().resolveUser(login, token);
    return u ? { broadcasterId: u.id, login: u.login } : null;
  }

  /** A login's live stream numbers (viewer count, start), or null. */
  public async streamOf(
    login: string
  ): Promise<{ viewers: number; startedAt: number } | null> {
    const token = await this.readerToken();
    if (!token) return null;
    return TwitchClient.get().streamOf(login, token);
  }

  /** Stateless Helix Send Chat Message as the poster. */
  public async send(opts: {
    broadcasterId: string;
    profile: TwitchProfile;
    text: string;
  }): Promise<{ ok: boolean; messageId?: string; error?: string }> {
    try {
      const token = await TwitchClient.get().tokenFor(opts.profile);
      return await TwitchClient.get().sendChatMessage({
        broadcasterId: opts.broadcasterId,
        senderId: opts.profile.twitchUserId,
        token,
        text: opts.text,
      });
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  }

  /** Subscribe to a channel's chat (debounced). Driven by the 0->1 edge. */
  public subscribe(broadcasterId: string): void {
    this.debounce(broadcasterId, 'sub');
  }

  /** Unsubscribe from a channel's chat (debounced). Driven by the 1->0 edge. */
  public unsubscribe(broadcasterId: string): void {
    this.debounce(broadcasterId, 'unsub');
  }

  // ---- subscription lifecycle (private) ----------------------------------

  private debounce(broadcasterId: string, action: 'sub' | 'unsub'): void {
    const existing = this.pending.get(broadcasterId);
    if (existing) clearTimeout(existing);
    const t = setTimeout(() => {
      this.pending.delete(broadcasterId);
      if (action === 'sub') void this.doSubscribe(broadcasterId);
      else void this.doUnsubscribe(broadcasterId);
    }, DEBOUNCE_MS);
    this.pending.set(broadcasterId, t);
  }

  private async doSubscribe(broadcasterId: string): Promise<void> {
    if (this.subs.has(broadcasterId)) return;
    const token = await this.readerToken();
    const readerId = readerUserId();
    if (!token || !readerId) {
      console.warn(
        'TwitchRelayReader: no reader token/id (TWITCH_READER_USER_ID) — ' +
          'cannot subscribe to chat.'
      );
      return;
    }
    const ids: string[] = [];
    for (const type of CHAT_SUBSCRIPTIONS) {
      try {
        const { id } = await TwitchClient.get().createSubscription({
          type,
          version: '1',
          condition: { broadcaster_user_id: broadcasterId, user_id: readerId },
          token,
        });
        ids.push(id);
      } catch (err) {
        // Loud; the others still stand.
        console.error(`TwitchRelayReader: subscribe ${type} ${broadcasterId} failed:`, err);
      }
    }
    if (ids.length > 0) this.subs.set(broadcasterId, ids);
  }

  private async doUnsubscribe(broadcasterId: string): Promise<void> {
    const ids = this.subs.get(broadcasterId);
    if (!ids) return;
    this.subs.delete(broadcasterId);
    const token = await this.readerToken();
    if (!token) return;
    for (const id of ids) {
      try {
        await TwitchClient.get().deleteSubscription(id, token);
      } catch (err) {
        console.error(`TwitchRelayReader: unsubscribe ${broadcasterId} failed:`, err);
      }
    }
  }

  private async readerToken(): Promise<string | null> {
    const id = readerUserId();
    if (!id) return null;
    const profile = await TwitchProfile.findByTwitchUserId(id);
    if (!profile) return null;
    return TwitchClient.get().tokenFor(profile);
  }
}

function readerUserId(): string {
  return process.env.TWITCH_READER_USER_ID ?? '';
}

/** Normalize a `channel.chat.message` EventSub event payload. */
function normalize(ev: Record<string, unknown>): NormalizedInbound | null {
  const channelKey = String(ev.broadcaster_user_id ?? '');
  const senderUserId = String(ev.chatter_user_id ?? '');
  const senderLogin = String(ev.chatter_user_login ?? '');
  const senderDisplay = String(
    ev.chatter_user_name ?? ev.chatter_user_login ?? ''
  );
  const message = ev.message as { text?: string } | undefined;
  const text = String(message?.text ?? '');
  if (!channelKey || !text) return null;
  const messageId = String(ev.message_id ?? '');
  return {
    channelKey,
    senderUserId,
    senderLogin,
    senderDisplay,
    text,
    // Kept (D10): a later delete event names the line by it.
    ...(messageId ? { messageId } : {}),
  };
}
