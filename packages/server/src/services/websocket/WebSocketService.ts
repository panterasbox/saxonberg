/**
 * WebSocketService - WebSocket server management
 *
 * Responsibilities:
 * - Initialize WebSocket server
 * - Handle WebSocket upgrades with session validation
 * - Delegate connections to Backend
 */

import { WebSocketServer } from 'ws';
import type { Server as HttpServer } from 'http';
import type { IncomingMessage } from 'http';
import type { Socket } from 'net';
import type { RequestHandler, Request, Response } from 'express';
import { Backend } from '../../backend/Backend';
import { AuthMiddleware } from '../auth/AuthMiddleware';
import { Refusal } from '../../mud/lib/errors';
import { SecurityApi } from '../../mud/api/security';
import { AppApi } from '../../mud/api/app';
import type { AccessToken } from '../../mud/lib/identity/AccessToken';

/**
 * The environment names retired by stream arrival (D15) — a deploy that
 * still sets one is told, once and loudly, what replaced it.
 */
const RETIRED_STREAM_ENV: Readonly<Record<string, string>> = {
  OVERLAY_TWITCH_LOGIN: 'a program\'s Twitch feed (`program channel <name> twitch`)',
  OVERLAY_YOUTUBE_CHANNEL: 'a program\'s YouTube feed (`program channel <name> youtube`)',
  OVERLAY_KICK_CHANNEL: 'a program\'s Kick feed (`program channel <name> kick`)',
  STREAMER_PLAYER_IDS: 'running a program (`program run <name>`) — nobody is the streamer',
  BROADCAST_TOKEN: 'the per-player overlay token (`rodney token`)',
};

/**
 * WebSocketService - Manages WebSocket server.
 */
export class WebSocketService {
  private wss: WebSocketServer | null = null;
  private backend: Backend;

  /**
   * The configured broadcast token, or `null` when the broadcast feed
   * is disabled (env var unset or too weak). Resolved once at
   * `initialize()` so per-upgrade work is a cheap compare.
   */

  /**
   * Constructor.
   *
   * @param backend - Backend instance for connection callbacks
   */
  constructor(backend: Backend) {
    this.backend = backend;
  }

  /**
   * Initialize WebSocket server.
   *
   * @param httpServer - HTTP server to attach to
   * @param sessionMiddleware - Express session middleware
   * @returns WebSocket server instance
   */
  public initialize(
    httpServer: HttpServer,
    sessionMiddleware: RequestHandler
  ): WebSocketServer {
    this.wss = new WebSocketServer({
      noServer: true,
      clientTracking: true,
      maxPayload: 1024 * 1024, // 1 MB — the longest thing typed is a post
    });

    this.warnRetiredStreamEnv();

    // Handle WebSocket upgrade with session middleware
    httpServer.on('upgrade', (request: IncomingMessage, socket: Socket, head: Buffer) => {
      // ⭐ From the reboot's zero until the process exits nothing new
      // connects (live-ops.md): the socket is closed as the booting
      // listener closes it, and the client — already in reboot mode —
      // waits for the world to come back.
      if (AppApi.scheduledReboot()?.zero) {
        socket.destroy();
        return;
      }
      // Run session middleware to populate req.session. The upgrade
      // request isn't a full Express Request/Response, but the session
      // middleware only touches the bits it needs.
      sessionMiddleware(
        request as unknown as Request,
        {} as unknown as Response,
        () => {
          this.handleUpgrade(request, socket, head);
        }
      );
    });

    console.info('WebSocketService: WebSocket server initialized');

    return this.wss;
  }

  /** One loud line for each retired stream env name still set (D15). */
  private warnRetiredStreamEnv(): void {
    for (const [name, replacement] of Object.entries(RETIRED_STREAM_ENV)) {
      if ((process.env[name] ?? '').trim() === '') continue;
      console.warn(
        `WebSocketService: ${name} is set but RETIRED (stream arrival) and read by nothing — ` +
          `its job is now ${replacement}. Remove it from the environment.`,
      );
    }
  }

  /**
   * Handle WebSocket upgrade request.
   * Validates session and delegates to Backend if authenticated.
   *
   * @param request - HTTP upgrade request
   * @param socket - TCP socket
   * @param head - First packet of upgraded stream
   */
  private handleUpgrade(
    request: IncomingMessage,
    socket: Socket,
    head: Buffer
  ): void {
    // ⭐ Token principals (broadcast-ready D4/D11): `?broadcast=<token>`
    // (an OBS browser source — it can't set WS headers) and
    // `?control=<token>` (pblive's Stream Deck). Checked BEFORE session
    // auth so a cookieless token socket isn't 401'd. Each token names ONE
    // player; neither becomes an Avatar or a CommandGiver.
    const broadcastToken = this.readQueryParam(request.url, 'broadcast');
    const controlToken = this.readQueryParam(request.url, 'control');
    if (broadcastToken !== null || controlToken !== null) {
      void this.acceptTokenSocket(
        request,
        socket,
        head,
        broadcastToken !== null ? 'broadcast' : 'control',
        (broadcastToken ?? controlToken)!,
      );
      return;
    }

    // ⭐ An access token (the MCP build, D6): `Authorization: Bearer` on the
    // upgrade — a program's own socket (Node's `ws` sets headers; a browser
    // cannot). Checked BEFORE the session, and a bearer request is a token
    // request and nothing else: a token the game will not admit is a 401,
    // never a fall-through to a cookie the same request carries.
    const bearer = AuthMiddleware.bearerSecretOf(this.headerOf(request, 'authorization'));
    if (bearer !== null) {
      void this.acceptAccessTokenSocket(request, socket, head, bearer);
      return;
    }

    // Get session from request (populated by the session middleware above).
    const session = (
      request as unknown as {
        session?: { id: string; passport?: { user?: { id?: string } } };
      }
    ).session;
    const userId = session?.passport?.user?.id;

    if (!userId || !session) {
      console.warn('WebSocketService: WebSocket upgrade rejected - no userId in session');
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    // Capture the client IP at the handshake (one hop of trust: a
    // proxy's X-Forwarded-For, else the raw socket address). Passed
    // forward so the connection layer can derive country of origin; the
    // raw IP is never persisted.
    const clientIp = this.clientIpOf(request);

    // Session is valid - proceed with WebSocket upgrade
    this.wss!.handleUpgrade(request, socket, head, (ws) => {
      const sessionId = session.id;

      console.info(
        `WebSocketService: WebSocket upgrade successful - userId=${userId}, sessionId=${sessionId}`
      );

      // Delegate to Backend. `?from=` is the door a tagged link names
      // (stream arrival D7) — a closed vocabulary, anything else is none.
      const from = this.readQueryParam(request.url, 'from');
      // The guest's arrival words (stream arrival D4); the Interactive
      // validates them and only the guest mint reads them.
      const watch = this.readQueryParam(request.url, 'watch');
      const carrier = this.readQueryParam(request.url, 'carrier');
      this.backend.handleWebSocketConnect(ws, userId, sessionId, {
        kind: 'player',
        clientIp,
        // The Interactive keeps only the four door words (D7).
        arrivedFrom: from,
        arrivalWatch: watch && carrier ? { program: watch, carrier } : null,
      });
    });
  }

  /**
   * Resolve a token socket to its player and accept or refuse it.
   *
   * ⭐ Fail loud, never open: an unknown, revoked or wrong-scope token is
   * a 401 with a warning — never a fallback to some shared feed. Every
   * token is a player's own (`rodney token`); there is no env door
   * (stream arrival D15).
   */
  private async acceptTokenSocket(
    request: IncomingMessage,
    socket: Socket,
    head: Buffer,
    kind: 'broadcast' | 'control',
    token: string,
  ): Promise<void> {
    const refuse = (why: string): void => {
      console.warn(`WebSocketService: ${kind} upgrade rejected - ${why}`);
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    };
    let resolved: { playerId: string; scope: string } | null = null;
    try {
      resolved = await this.backend.resolveStreamToken(token);
    } catch (err) {
      console.error('WebSocketService: stream token lookup failed', err);
      return refuse('token lookup failed');
    }
    const wanted = kind === 'broadcast' ? 'overlay' : 'control';
    if (!resolved) return refuse('unknown or revoked token');
    if (resolved.scope !== wanted) return refuse(`a ${resolved.scope} token on the ${kind} door`);
    const playerId = resolved.playerId;
    const principal = `${kind}:${playerId}`;
    const pid = playerId;
    this.wss!.handleUpgrade(request, socket, head, (ws) => {
      console.info(`WebSocketService: ${kind} upgrade successful - principal=${principal}`);
      this.backend.handleWebSocketConnect(ws, principal, principal, { kind, playerId: pid });
    });
  }

  /**
   * ⭐ Admit a token socket (the MCP build, D6): a token that may `read` or
   * `run` signs in — a `read`-only one too; `run` is asked of each command,
   * so its first command is refused `token-scope-run`. A token with
   * neither is refused here: the connection receives everything its body
   * perceives, which is a read. The socket is the token's character's
   * connection, the token riding on it as its grant. A refusal (unknown,
   * revoked, expired, the account or character gone or barred, neither
   * scope) is a 401. The secret is never logged.
   */
  private async acceptAccessTokenSocket(
    request: IncomingMessage,
    socket: Socket,
    head: Buffer,
    secret: string,
  ): Promise<void> {
    let grant: AccessToken;
    try {
      grant = await Backend.admitAccessToken(secret, null);
      if (!grant.allows('read') && !grant.allows('run')) throw new Refusal('token-scope-read', {});
    } catch (err) {
      const why = err instanceof Refusal ? err.reason : 'token admission failed';
      if (!(err instanceof Refusal)) console.error('WebSocketService: token admission failed', (err as Error).message);
      console.warn(`WebSocketService: token upgrade rejected - ${why}`);
      // ⭐ The refusal's words ride the 401, shaped as the CMS door's
      // (`{ error, reason, message }`): a program can only say *the token
      // "laptop" is revoked* if the game told it so.
      const body =
        err instanceof Refusal
          ? JSON.stringify({
              error: 'token',
              reason: err.reason,
              // @quiet a row that cannot be read leaves the code, never an unanswered socket.
              message: await Backend.wordRefusal(err).catch(() => err.reason),
            })
          : JSON.stringify({ error: 'token', message: 'the game could not admit this token' });
      socket.end(
        'HTTP/1.1 401 Unauthorized\r\n' +
          'Content-Type: application/json; charset=utf-8\r\n' +
          `Content-Length: ${Buffer.byteLength(body)}\r\n` +
          'Connection: close\r\n\r\n' +
          body,
      );
      return;
    }
    const clientIp = this.clientIpOf(request);
    const userId = grant.getUserId();
    // The session names no part of the token — not the secret, and not its
    // id (the hash, the record's path): the grant rides on the Interactive.
    const sessionId = `token:${SecurityApi.uuid()}`;
    this.wss!.handleUpgrade(request, socket, head, (ws) => {
      console.info(`WebSocketService: token upgrade successful - userId=${userId}, token=${grant.getName()}`);
      this.backend.handleWebSocketConnect(ws, userId, sessionId, { kind: 'player', clientIp, grant });
    });
  }

  /** One request header's value (the first, when it is repeated), or undefined. */
  private headerOf(request: IncomingMessage, name: string): string | undefined {
    const value = request.headers[name];
    return Array.isArray(value) ? value[0] : value;
  }

  /**
   * The connecting client's IP: the first hop of `X-Forwarded-For` when a
   * trusted proxy set it (production behind Caddy), else the raw socket
   * remote address (dev). Returns `undefined` when neither is present.
   */
  private clientIpOf(request: IncomingMessage): string | undefined {
    const xff = request.headers['x-forwarded-for'];
    const forwarded =
      typeof xff === 'string' ? xff.split(',')[0]?.trim() : undefined;
    return forwarded || request.socket.remoteAddress || undefined;
  }

  /**
   * Extract a single query-param value from a raw upgrade-request URL
   * (e.g. `/ws?broadcast=abc`). Returns `null` when the URL or param is
   * absent. A base is supplied because `request.url` is path-relative.
   */
  private readQueryParam(rawUrl: string | undefined, key: string): string | null {
    if (!rawUrl) return null;
    try {
      return new URL(rawUrl, 'http://localhost').searchParams.get(key);
    } catch {
      return null;
    }
  }

  /**
   * Get the WebSocket server instance.
   */
  public getServer(): WebSocketServer | null {
    return this.wss;
  }

  /**
   * Close WebSocket server.
   */
  public close(): void {
    if (this.wss) {
      this.wss.close();
      this.wss = null;
      console.info('WebSocketService: WebSocket server closed');
    }
  }
}
