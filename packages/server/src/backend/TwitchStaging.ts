/**
 * TwitchStaging — a fake Twitch the TEST WORLD's real relay talks to
 * (moderation-go-live N19, drive steps 20, 21, 23).
 *
 * The relay is backend code over one injected seam — `TwitchClient`'s
 * transport (`fetch` + the EventSub websocket). Staging swaps the running
 * singleton's transport for this one (`TwitchClient.setTransportForTest`),
 * so everything above it runs exactly as it does against Twitch: the
 * reader's three chat subscriptions, the notification parse and dispatch,
 * the relay's intake and retraction, Helix *Get Moderated Channels* and
 * Helix *Ban User*. What is staged is only Twitch's side of the wire:
 *
 *   - a chatter's line, a delete, a cleared chatter, a support notice (a
 *     sub, a gift, a raid) or a cheer — pushed down the open EventSub socket
 *     as notification frames, the shape Twitch sends;
 *   - a channel's followers — what *Get Channel Followers* answers, to a
 *     streamer whose staged consent granted the follower read;
 *   - which channels a Twitch user moderates — what the moderated-channels
 *     read answers;
 *   - every ban and timeout the game asked for — recorded, for the drive
 *     to read back;
 *   - logins resolve to `e2e-chan:<login>`; token refreshes always succeed.
 *
 * Reached only through `TestHooks` (`POST /auth/test-twitch`), mounted only
 * when `AUTH_MODE === 'test'`; `install` refuses otherwise, and so does the
 * client seam it uses.
 */

import { randomBytes } from 'crypto';
import { TwitchClient, type TwitchSocket, type TwitchTransport } from './TwitchClient';
import { AccountLink } from '../mud/lib/identity/AccountLink';
import { TWITCH_SCOPE_READ_CHAT, TWITCH_SCOPE_READ_FOLLOWERS } from '@saxonberg/types';

/** The staged reader account (the `user_id` condition on every subscription). */
const READER_ID = 'e2e:reader';

/** One Helix call the game made that the drive reads back. */
export interface StagedTwitchCall {
  kind: 'ban' | 'chat' | 'subscribe';
  /** The call's own fields (a ban: broadcaster, moderator, user, duration). */
  fields: Record<string, unknown>;
}

interface OpenSocket {
  onMessage: Array<(data: string) => void>;
  onClose: Array<(data: string) => void>;
  closed: boolean;
}

export class TwitchStaging {
  static #instance: TwitchStaging | null = null;

  #installed = false;
  #sockets: OpenSocket[] = [];
  #calls: StagedTwitchCall[] = [];
  /** Twitch user id → the channels (by login) Helix says they moderate. */
  #moderated = new Map<string, string[]>();
  /** Broadcaster id → its followers, newest first, as Helix names them. */
  #followers = new Map<string, Array<{ user_id: string; user_login: string; user_name: string; followed_at: string }>>();
  #seq = 0;

  /** A staged channel's broadcaster id, from its login. */
  public static channelId(login: string): string {
    return `e2e-chan:${login.trim().toLowerCase()}`;
  }

  public static get(): TwitchStaging {
    if (!this.#instance) this.#instance = new TwitchStaging();
    return this.#instance;
  }

  /**
   * Put the fake under the running world's relay: the transport, a reader
   * account with a live token, and the encryption key the token fields
   * need when the test world has none. Idempotent.
   */
  public async install(): Promise<{ readerUserId: string }> {
    if (process.env.AUTH_MODE !== 'test') throw new Error('TwitchStaging: test worlds only');
    if (!this.#installed) {
      // A process-lifetime key only when the world was started without one:
      // tokens written now are read back by this same process.
      if (!process.env.TOKEN_ENC_KEY) process.env.TOKEN_ENC_KEY = randomBytes(32).toString('base64');
      TwitchClient.get().setTransportForTest(this.#transport());
      process.env.TWITCH_READER_USER_ID = READER_ID;
      this.#installed = true;
    }
    // The platform's reader account: a Twitch link no account holds (a
    // world's real reader signs in as itself).
    const reader = (await AccountLink.of('twitch', READER_ID)) ?? new AccountLink();
    reader.provider = 'twitch';
    reader.externalId = READER_ID;
    reader.handle = 'e2e_reader';
    reader.displayName = 'e2e reader';
    reader.purposes = ['login', 'broadcast'];
    await reader.applyRefreshedToken({
      accessToken: 'e2e-reader-token',
      refreshToken: 'e2e-reader-refresh',
      expiresAt: Date.now() + 365 * 24 * 3600_000,
      scopes: [TWITCH_SCOPE_READ_CHAT],
    });
    return { readerUserId: READER_ID };
  }

  /** Push one EventSub notification down every open socket. */
  public notify(type: string, event: Record<string, unknown>): { sockets: number } {
    const frame = JSON.stringify({
      metadata: { message_type: 'notification', subscription_type: type },
      payload: { subscription: { type }, event },
    });
    let n = 0;
    for (const socket of this.#sockets) {
      if (socket.closed) continue;
      socket.onMessage.forEach((cb) => cb(frame));
      n++;
    }
    return { sockets: n };
  }

  /** Say which channels (by login) a Twitch user moderates, from now on. */
  public setModerated(twitchUserId: string, channels: readonly string[]): void {
    this.#moderated.set(twitchUserId, channels.map((c) => c.trim().toLowerCase()));
  }

  /**
   * ⭐ New follows of a channel (broadcast W5): each joins the channel's
   * follower list, newest first, as Helix *Get Channel Followers* answers
   * it. With `grant`, that Twitch user's profile is given a live token
   * carrying `moderator:read:followers` — the consent a streamer gives at
   * Link Twitch, which the harness cannot click.
   */
  public async follow(
    login: string,
    followers: ReadonlyArray<{ id: string; login: string; name: string }>,
    grant?: string,
  ): Promise<{ followers: number }> {
    const channelId = TwitchStaging.channelId(login);
    const list = this.#followers.get(channelId) ?? [];
    for (const f of followers) {
      if (list.some((x) => x.user_id === f.id)) continue;
      list.unshift({ user_id: f.id, user_login: f.login, user_name: f.name, followed_at: new Date().toISOString() });
    }
    this.#followers.set(channelId, list);
    if (grant) {
      const profile = await AccountLink.of('twitch', grant);
      if (!profile) throw new Error(`TwitchStaging.follow: no Twitch link ${grant} to grant`);
      await profile.applyRefreshedToken({
        accessToken: this.#next('e2e-streamer-token'),
        refreshToken: 'e2e-streamer-refresh',
        expiresAt: Date.now() + 365 * 24 * 3600_000,
        scopes: Array.from(new Set([...profile.scopes, TWITCH_SCOPE_READ_FOLLOWERS])),
      });
    }
    return { followers: list.length };
  }

  /** The calls recorded so far, of one kind or all. */
  public calls(kind?: StagedTwitchCall['kind']): StagedTwitchCall[] {
    return this.#calls.filter((c) => kind === undefined || c.kind === kind);
  }

  /** How many sockets are open, and which subscription types were created. */
  public state(): { sockets: number; subscriptions: string[] } {
    return {
      sockets: this.#sockets.filter((s) => !s.closed).length,
      subscriptions: this.calls('subscribe').map((c) => String(c.fields.type)),
    };
  }

  #next(prefix: string): string {
    this.#seq += 1;
    return `${prefix}-${this.#seq}`;
  }

  #transport(): TwitchTransport {
    return {
      fetch: (async (input: unknown, init?: RequestInit) =>
        this.#answer(String(input), init)) as typeof fetch,
      openWebSocket: (): TwitchSocket => {
        const socket: OpenSocket = { onMessage: [], onClose: [], closed: false };
        this.#sockets.push(socket);
        // Twitch greets a new socket; a long keepalive keeps the watchdog quiet.
        setTimeout(() => {
          const welcome = JSON.stringify({
            metadata: { message_type: 'session_welcome' },
            payload: { session: { id: this.#next('e2e-session'), keepalive_timeout_seconds: 3600 } },
          });
          socket.onMessage.forEach((cb) => cb(welcome));
        }, 0);
        return {
          on(event: 'message' | 'close' | 'error', cb: (data: string) => void) {
            if (event === 'message') socket.onMessage.push(cb);
            else if (event === 'close') socket.onClose.push(cb);
          },
          close() {
            if (socket.closed) return;
            socket.closed = true;
            socket.onClose.forEach((cb) => cb(''));
          },
        };
      },
    };
  }

  #answer(url: string, init?: RequestInit): Response {
    const u = new URL(url);
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
    const json = (status: number, payload: unknown): Response =>
      new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });

    if (u.hostname === 'id.twitch.tv') {
      return json(200, {
        access_token: this.#next('e2e-token'),
        refresh_token: 'e2e-refresh',
        expires_in: 24 * 3600,
        scope: ['user:read:email', 'user:read:chat', 'user:write:chat', 'user:read:moderated_channels', 'moderator:manage:banned_users'],
      });
    }
    switch (`${method} ${u.pathname}`) {
      case 'GET /helix/users': {
        const login = (u.searchParams.get('login') ?? '').toLowerCase();
        return json(200, { data: login ? [{ id: TwitchStaging.channelId(login), login }] : [] });
      }
      case 'POST /helix/eventsub/subscriptions': {
        this.#calls.push({ kind: 'subscribe', fields: { type: body.type, condition: body.condition } });
        return json(202, { data: [{ id: this.#next('e2e-sub') }] });
      }
      case 'DELETE /helix/eventsub/subscriptions':
        return new Response(null, { status: 204 });
      case 'GET /helix/streams':
        return json(200, { data: [] });
      case 'POST /helix/chat/messages': {
        const messageId = this.#next('e2e-sent');
        this.#calls.push({ kind: 'chat', fields: { ...body, messageId } });
        return json(200, { data: [{ message_id: messageId, is_sent: true }] });
      }
      case 'GET /helix/channels/followers': {
        const broadcasterId = u.searchParams.get('broadcaster_id') ?? '';
        const list = this.#followers.get(broadcasterId) ?? [];
        return json(200, { data: list.slice(0, 100), total: list.length, pagination: {} });
      }
      case 'GET /helix/moderation/channels': {
        const userId = u.searchParams.get('user_id') ?? '';
        const logins = this.#moderated.get(userId) ?? [];
        return json(200, {
          data: logins.map((login) => ({ broadcaster_id: TwitchStaging.channelId(login), broadcaster_login: login })),
          pagination: {},
        });
      }
      case 'POST /helix/moderation/bans': {
        const broadcasterId = u.searchParams.get('broadcaster_id') ?? '';
        const moderatorId = u.searchParams.get('moderator_id') ?? '';
        const data = (body.data ?? {}) as Record<string, unknown>;
        const mods = this.#moderated.get(moderatorId) ?? [];
        const isMod = mods.some((login) => TwitchStaging.channelId(login) === broadcasterId);
        this.#calls.push({
          kind: 'ban',
          fields: { broadcasterId, moderatorId, userId: data.user_id, duration: data.duration ?? null, ok: isMod },
        });
        if (!isMod) return json(403, { error: 'Forbidden', status: 403, message: 'not a moderator' });
        return json(200, { data: [{ broadcaster_id: broadcasterId, moderator_id: moderatorId, user_id: data.user_id }] });
      }
      default:
        return json(404, { error: 'Not Found', status: 404, message: `staged Twitch has no ${method} ${u.pathname}` });
    }
  }
}
