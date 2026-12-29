/**
 * Backend - I/O layer singleton
 *
 * Responsibilities:
 * - WebSocket connection management (Map<socketId, WebSocket>)
 * - Message serialization/deserialization
 * - Network I/O
 * - Implements IBackend interface
 *
 * Does NOT:
 * - Track game objects (that's StuffApi's job)
 * - Manage game logic (that's Application's job)
 * - Handle database operations (privileged code uses PersistenceManager directly)
 *
 * This is a singleton - only one instance exists per application.
 */

import type { WebSocket } from 'ws';
import type { IBackend } from './IBackend';
import type { AccountLinkSummary, AuthProvider, Envelope } from '@saxonberg/types';
import { INTENTIONAL_LEAVE_CLOSE_CODE } from '@saxonberg/types';
import type {
  LinkResult,
  ProviderProfile,
  UnlinkResult,
} from './Application';
import { Application } from './Application';
import { PersistenceManager } from './PersistenceManager';
import type { Db } from 'mongodb';
import type { InboundClientMessage } from './inbound';
import { ConnectionApi } from '../mud/api/connection';
import { Refusal } from '../mud/lib/errors';
import { ExecutionContextApi, type Acting } from '../mud/api/execution-context';
import { SecurityApi } from '../mud/api/security';
import { StreamApi } from '../mud/api/stream';
import { AccessTokenApi } from '../mud/api/access-token';
import { CommandApi } from '../mud/api/command';
import { Mml } from '../mud/api/mml';
import type { AccessToken, TokenScope } from '../mud/lib/identity/AccessToken';
import { AccountLink } from '../mud/lib/identity/AccountLink';
import type { LinkProvider } from '../mud/lib/identity/LinkProvider';
import type { ConnectOptions } from './Application';
import { ImageClient } from './ImageClient';
import { User } from '../mud/lib/identity/User';
import { PlayerApi } from '../mud/api/player';

/**
 * A stop on its way: whether it was planned (a countdown ran
 * — the PM's `reboot`, or an armed signal), why, who asked (an identity
 * path, or `box`), and its zero (epoch ms) — the `stop` row's facts.
 */
export interface PlannedStop {
  planned: boolean;
  reason: string;
  by: string;
  since: number;
}

/** How long the stop waits for the follower's look in flight to finish its merge. */
const FOLLOWER_STOP_BOUND_MS = 60_000;

/** The reserve's memo for what a closed account held: the fact, never why (front-page D15). */
const ACCOUNT_CLOSED_MEMO = 'account closed';

/**
 * Backend - Singleton for I/O operations.
 */
export class Backend implements IBackend {
  /**
   * The failure a sign-in ends in when it would mint an account and the age
   * question was not answered (front-page D13) — the callback sends the
   * page `?auth=age` for it, and `?auth=failure` for anything else.
   */
  public static readonly AGE_UNASKED = 'age';

  private static instance: Backend;

  /**
   * Map of socket IDs to WebSocket connections.
   */
  private socketsBySocketId: Map<string, WebSocket> = new Map();

  /**
   * Per-socket inbound serialization chain. `ws` fires the `message`
   * callback synchronously per frame and never awaits the async
   * handler, so two rapid messages from one client would otherwise
   * process concurrently. We instead chain each socket's messages so
   * they apply in arrival order. This is the player-facing invariant
   * (a single actor's commands run in sequence, not interleaved) and
   * it also prevents same-template clone collisions — char-gen routes
   * every `embody` field through the one `EmbodyController` template,
   * and two concurrent clones of one path trip `StuffApi.clone`'s
   * in-flight cycle guard. Entry removed on socket close.
   */

  /**
   * Reference to Application singleton.
   */
  private application: Application | null = null;

  /**
   * Private constructor (singleton pattern).
   */
  private constructor() {}

  /**
   * Get the singleton instance.
   */
  public static get(): Backend {
    if (!this.instance) {
      this.instance = new Backend();
    }
    return this.instance;
  }

  /**
   * Initialize Backend with Application reference.
   *
   * @param application - Application instance
   */
  public initialize(application: Application): void {
    this.application = application;
    // ⭐ Real or placeholder images, decided once (images plan D7) — and the
    // provider key taken out of the environment before any game code runs.
    ImageClient.configure(process.env);
  }

  /**
   * The process's own stop, as the transport registered it (`Server`): the
   * save to completion, the sockets, the exit. Null until a server listens
   * (a script, a test).
   */
  private stopHandler: ((stop: PlannedStop) => void) | null = null;

  /** `Server` registers how this process stops. */
  public onStopRequested(handler: (stop: PlannedStop) => void): void {
    this.stopHandler = handler;
  }

  /**
   * ⭐ **The world has reached zero — stop the process**: the
   * clock, the flush, the save with sockets still open, the `stop` row, the
   * page, the sockets, the exit. Called by the reboot's zero (`AppLogic`),
   * once. With no server registered there is nothing to stop; it says so.
   *
   * ⚠ The stop runs at the process boundary — a root of its own — never
   * inside the caller's frames: the zero arrives from inside `AppLogic`,
   * and the clock's `WorldClockApi.shutdown` admits only a root caller
   * (`SystemRoot`). Run in the caller's stack it was refused at every
   * stop, and the clock came back from its last periodic save (found by
   * the Docker image's first run).
   */
  public requestStop(stop: PlannedStop): void {
    const handler = this.stopHandler;
    if (handler === null) {
      console.warn('Backend: a stop was requested, but no server is registered to stop');
      return;
    }
    // ⭐ The follower stops first: no look starts, and a look in flight
    // finishes its merge before the save — its `apply` row lands before the
    // `stop` row, never after. Bounded: a look that hangs never holds the stop.
    const followerStopped = import('./MasterFollower').then(({ MasterFollower }) => MasterFollower.get().stop());
    let bound: ReturnType<typeof setTimeout> | null = null;
    const waited = new Promise<void>((resolve) => {
      bound = setTimeout(() => {
        console.error('Backend: the follower\'s look did not finish within a minute; stopping anyway');
        resolve();
      }, FOLLOWER_STOP_BOUND_MS);
    });
    void Promise.race([followerStopped, waited])
      .catch((err: unknown) => console.error('Backend: the follower did not stop cleanly; stopping anyway:', err))
      .then(() => {
        if (bound !== null) clearTimeout(bound);
        ExecutionContextApi.runRoot(null, 'system:stop', () => handler(stop), { acting: { system: 'stop' } });
      });
  }

  /** Is `socketId`'s connection still open here? Its close takes it off at once. */
  public holdsSocket(socketId: string): boolean {
    return this.socketsBySocketId.has(socketId);
  }

  /**
   * Send a message to a specific WebSocket connection.
   *
   * @param socketId - The socket ID to send to
   * @param message - The message object to send
   */
  public sendMessageToSocket(socketId: string, message: unknown): void {
    const ws = this.socketsBySocketId.get(socketId);

    if (!ws) {
      console.error(`Backend.sendMessageToSocket(): Socket ${socketId} not found`);
      return;
    }

    if (ws.readyState !== ws.OPEN) {
      console.error(`Backend.sendMessageToSocket(): Socket ${socketId} not open`);
      return;
    }

    try {
      const json = JSON.stringify(message);
      ws.send(json);
    } catch (error) {
      console.error(`Backend.sendMessageToSocket(): Error sending message:`, error);
    }
  }

  /**
   * Send an envelope (dispatch-response, activity-update, prompt)
   * to a specific WebSocket connection. The wire layer is JSON
   * stringify; envelope and MessageFrame share the same transport.
   * The client discriminates on the `type` field.
   */
  public sendEnvelopeToSocket(socketId: string, envelope: Envelope): void {
    const ws = this.socketsBySocketId.get(socketId);

    if (!ws) {
      console.error(`Backend.sendEnvelopeToSocket(): Socket ${socketId} not found`);
      return;
    }

    if (ws.readyState !== ws.OPEN) {
      console.error(`Backend.sendEnvelopeToSocket(): Socket ${socketId} not open`);
      return;
    }

    try {
      ws.send(JSON.stringify(envelope));
    } catch (error) {
      console.error(`Backend.sendEnvelopeToSocket(): Error sending envelope:`, error);
    }
  }

  /**
   * Handle WebSocket connection.
   * Called by WebSocketService when a new connection is established.
   *
   * @param ws - WebSocket connection
   * @param userId - User ID from session (sentinel `service:broadcast`
   *   for the read-only broadcast principal)
   * @param sessionId - Session ID
   * @param isBroadcast - true for the read-only livestream broadcast
   *   principal: no User/Login/Avatar is created — Application routes it
   *   straight to the `BroadcastFeed` as a pure push target, so it can't
   *   run commands by construction.
   */
  public handleWebSocketConnect(
    ws: WebSocket,
    userId: string,
    sessionId: string,
    opts: ConnectOptions = {},
  ): void {
    // Generate socket ID
    const socketId = `socket_${SecurityApi.uuid()}`;

    // Store WebSocket connection
    this.socketsBySocketId.set(socketId, ws);

    console.info(`Backend: WebSocket connected - socketId=${socketId}, userId=${userId}`);

    // Setup WebSocket event handlers
    ws.on('message', (data: Buffer) => {
      this.handleWebSocketMessage(socketId, data);
    });

    ws.on('close', (code: number) => {
      this.handleWebSocketClose(socketId, code);
    });

    ws.on('error', (error: Error) => {
      this.handleWebSocketError(socketId, error);
    });

    // Notify Application of new connection. Plant the call-security
    // root frame around the call so the call stack has a well-defined
    // bottom — Backend at the network → Application boundary.
    if (this.application) {
      const app = this.application;
      const entering = ExecutionContextApi.runRoot(Backend, 'handleUserConnect', () =>
        app.handleUserConnect(userId, sessionId, socketId, opts), { acting: { system: 'connection' } }
      );
      // ⭐ The entry is the socket's FIRST turn (#131): its lane is held until
      // whoever will answer it holds it, so a line sent the moment it opens
      // waits and runs — it used to find no holder, or a login screen on its
      // way out, and was dropped.
      ConnectionApi.sequenceInbound(socketId, 'connect', async () => {
        await entering;
      });
    }
  }

  /**
   * Resolve a raw stream token (`?broadcast=` / `?control=`) to the player
   * and scope it names, or null (broadcast-ready D4). A hash and a path
   * read through `StreamApi`, rooted at this network boundary.
   */
  public resolveStreamToken(
    raw: string,
  ): Promise<{ playerId: string; scope: 'overlay' | 'control' } | null> {
    return ExecutionContextApi.runRoot(Backend, 'resolveStreamToken', () =>
      StreamApi.resolveToken(raw), { acting: { system: 'auth' } },
    );
  }

  /**
   * ⭐ **The second way in** (the MCP build, D2): admit a raw access-token
   * secret for `need` — the `AccessToken` it names when the token may be
   * used now, else the `Refusal` that says why (unknown, revoked, expired,
   * the account or character gone or barred, the scope lacking). Rooted at
   * this network boundary as the auth system, as `resolveStreamToken` is.
   * `need` null admits any valid token (the socket's sign-in, a REST write
   * whose write scope its tree's funnel asks). Static: a REST middleware
   * asks it with no Backend in hand.
   */
  public static admitAccessToken(secret: string, need: TokenScope | null): Promise<AccessToken> {
    return ExecutionContextApi.runRoot(Backend, 'admitAccessToken', () =>
      AccessTokenApi.admit(secret, need), { acting: { system: 'auth' } },
    );
  }

  /**
   * {@link admitAccessToken} for a connection already signed in on `token`
   * (the MCP build, D6): the token read afresh by its id, so a revocation,
   * an expiry or a ban since is refused at the next command.
   */
  public static readmitAccessToken(token: AccessToken, need: TokenScope | null): Promise<AccessToken> {
    return ExecutionContextApi.runRoot(Backend, 'readmitAccessToken', () =>
      AccessTokenApi.readmit(token.getId(), need), { acting: { system: 'auth' } },
    );
  }

  /**
   * A refusal in its reason row's words, tags stripped — for a caller
   * outside the game (a REST client, the MCP) that reads text, not MML.
   * Falls back to the refusal's code when no row ships it.
   */
  public static async wordRefusal(refusal: Refusal): Promise<string> {
    const worded = await ExecutionContextApi.runRoot(Backend, 'wordRefusal', () =>
      CommandApi.wordReason(refusal.reason, refusal.facts), { acting: { system: 'auth' } },
    );
    return worded === null ? refusal.reason : Mml.stripTags(worded.line.toString());
  }

  /**
   * Handle WebSocket message from client.
   *
   * @param socketId - Socket ID
   * @param data - Raw message data
   */
  private handleWebSocketMessage(socketId: string, data: Buffer): void {
    let message: InboundClientMessage;
    try {
      const parsed: unknown = JSON.parse(data.toString());
      // Valid JSON is not yet a message: `null`, a list, or a `type` that is
      // no string is answered like a frame that does not parse.
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        typeof (parsed as { type?: unknown }).type !== 'string'
      ) {
        throw new TypeError('a message is an object with a string type');
      }
      message = parsed as InboundClientMessage;
    } catch (error) {
      console.error(`Backend: Error parsing WebSocket message:`, error);

      // Send error response
      this.sendMessageToSocket(socketId, {
        type: 'error',
        payload: {
          message: 'Invalid message format',
        },
      });
      return;
    }

    if (!this.application) return;
    const app = this.application;

    // WHICH LANE is the connection subsystem's business — arrival
    // order for commands, a second lane for prompt replies that must
    // not wait on the command awaiting them (see
    // `ConnectionApi.sequenceInbound`). WHAT FRAME it runs in is
    // this boundary's: an inbound turn begins here, so its root frame
    // is planted here, and `ExecutionContextApi`'s frame mutators are
    // gated to boundary files for exactly that reason.
    ConnectionApi.sequenceInbound(socketId, message.type, () =>
      ExecutionContextApi.runRoot(Backend, 'processUserMessage', () => {
        this.establishInboundScope(socketId);
        return app.processUserMessage(socketId, message);
      }, { acting: this.actingFor(socketId) }),
    );
  }

  /**
   * Plant the socket's circle scope on the current root frame — the
   * sandbox taint at the INBOUND boundary (roots table, kind (a),
   * Interactive principal): everything this socket asks for runs as
   * the body currently holding it.
   *
   * A prompt VALIDATOR runs synchronously inside its reply's frame, so
   * both lanes need this for the same reason: a handler that ran
   * unscoped would be field-scoped while its author stands inside
   * their circle, and the boundary would deny reads of their own body.
   */
  /**
   * ⭐ Who an inbound message is FROM (tropes D3): the body the socket
   * drives, else the connection boundary (a login before any body, an
   * unknown socket) — never a system, which protective checks admit for
   * anyone.
   */
  private actingFor(socketId: string): Acting {
    const interactive = ConnectionApi.getInteractive(socketId);
    const holder = interactive?.getHolder?.() ?? null;
    if (!holder) return { boundary: 'connection' };
    // ⭐ A token connection's every message arrives through the token (the
    // MCP build, D4, D6) — a prompt's answer as much as a command.
    const grant = interactive?.getGrant() ?? null;
    return grant !== null ? { actor: holder, agent: grant.toMark() } : { actor: holder };
  }

  private establishInboundScope(socketId: string): void {
    const holder = ConnectionApi.getInteractive(socketId)?.getHolder?.() as
      | { getCircleScope?: () => string | null }
      | null;
    const scope = holder?.getCircleScope?.() ?? null;
    if (scope !== null) ExecutionContextApi.establishCircleScope(scope);
  }

  /**
   * Handle WebSocket close.
   *
   * @param socketId - Socket ID
   * @param code - WebSocket close code. The client closes with
   *   {@link INTENTIONAL_LEAVE_CLOSE_CODE} on a deliberate sign-out /
   *   switch-character (vs a network drop), so a clean departure is
   *   distinguishable from an involuntary linkdead downstream.
   */
  private handleWebSocketClose(socketId: string, code?: number): void {
    console.info(`Backend: WebSocket closed - socketId=${socketId}`);

    // Remove from registry
    this.socketsBySocketId.delete(socketId);

    // Notify Application of disconnection. Root frame on the boundary.
    if (this.application) {
      const app = this.application;
      const intentional = code === INTENTIONAL_LEAVE_CLOSE_CODE;
      ExecutionContextApi.runRoot(Backend, 'handleUserDisconnect', () =>
        app.handleUserDisconnect(socketId, intentional), { acting: { system: 'connection' } }
      );
    }
  }

  /**
   * Handle WebSocket error.
   *
   * @param socketId - Socket ID
   * @param error - Error object
   */
  private handleWebSocketError(socketId: string, error: Error): void {
    console.error(`Backend: WebSocket error - socketId=${socketId}:`, error);

    // Clean up connection
    this.socketsBySocketId.delete(socketId);
  }

  /**
   * Handle a successful provider authentication (login). Called by a
   * Passport strategy's verify callback after the provider OAuth
   * succeeds. Provider-parameterized: the verify callback passes its
   * `provider` argument so the find-or-create routes to the right
   * collection/key. `runRoot` lives here because only `backend/**` may
   * push call frames — `services/` may not.
   *
   * @param provider - which login provider authenticated
   * @param profile - normalized profile (Google) / profile+tokens (Twitch)
   * @param done - Passport callback (session principal carries authProvider)
   */
  public async handleProviderAuth(
    provider: AuthProvider,
    profile: ProviderProfile,
    done: (
      error: unknown,
      user?: { id: string; authProvider: AuthProvider } | false,
      info?: { message: string }
    ) => void,
    clientIp?: string,
    over13 = false
  ): Promise<void> {
    try {
      if (!this.application) {
        throw new Error('Backend: Application not initialized');
      }
      const app = this.application;
      const userId = await ExecutionContextApi.runRoot(
        Backend,
        'findOrCreateUserFromProvider',
        () => app.findOrCreateUserFromProvider(provider, profile, clientIp, over13), { acting: { system: 'auth' } }
      );
      // ⭐ No account and no answer to the age question (front-page D13):
      // nothing was minted, and the page asks before signing in again.
      if (userId === null) {
        done(null, false, { message: Backend.AGE_UNASKED });
        return;
      }
      // Session principal carries authProvider for downstream
      // name-refraction (reserved this build).
      done(null, { id: userId, authProvider: provider });
    } catch (error) {
      // ⭐ A network ban refused a new account (moderation D7): an
      // authentication failure, not a server error — the strategy's
      // failure redirect follows.
      if (error instanceof Refusal) {
        console.info(`Backend: sign-up refused (${error.reason})`);
        done(null, false);
        return;
      }
      console.error('Backend: Error in handleProviderAuth:', error);
      done(error);
    }
  }

  /**
   * Handle a provider *link* — the authenticated link OAuth round-trip
   * attaches another outside account to the current `User` rather
   * than minting a session. The `services/`-layer route never calls
   * `Application` across the frame boundary directly; this seam plants
   * the root frame (only `backend/**` may push call frames).
   *
   * @param provider - which provider is being linked (a `provider` document's key)
   * @param userId - the currently-authenticated user's id
   * @param profile - the link OAuth's resolved profile
   * @param done - callback delivered the {@link LinkResult}
   */
  public async handleProviderLink(
    provider: string,
    userId: string,
    profile: ProviderProfile,
    done: (error: unknown, result?: LinkResult) => void
  ): Promise<void> {
    try {
      if (!this.application) {
        throw new Error('Backend: Application not initialized');
      }
      const app = this.application;
      const result = await ExecutionContextApi.runRoot(
        Backend,
        'linkProvider',
        () => app.linkProvider(userId, provider, profile), { acting: { system: 'auth' } }
      );
      done(null, result);
    } catch (error) {
      console.error('Backend: Error in handleProviderLink:', error);
      done(error);
    }
  }

  /**
   * ⭐ Every outside site a person may link an account from — the
   * `provider` documents (standing plan D32), read under a root of the
   * auth spine's own so `services/` never pushes a frame. `PassportConfig`
   * reads it to register the generic link strategies.
   */
  public async linkProviders(): Promise<LinkProvider[]> {
    return ExecutionContextApi.runRoot(Backend, 'linkProviders', () => ConnectionApi.providers(), {
      acting: { system: 'auth' },
    });
  }

  /**
   * ⭐ The signed-in account's own outside accounts, one list for the
   * account page (`/auth/status`, standing plan D33): each link's provider
   * and handle, nothing else — never another account's.
   *
   * ⭐ Never an email (owner, 2026-12-17): Google knows an account by its
   * address, so a Google link shows its name (`displayName`, else
   * `givenName`), else nothing — the row then says just *Google*. Any
   * other handle that is an address is dropped the same way.
   */
  public async accountLinksOf(userId: string): Promise<AccountLinkSummary[]> {
    const shown = (l: AccountLink): string => {
      const handle = l.provider === 'google' ? l.displayName || l.givenName : l.handle;
      return handle.includes('@') ? '' : handle;
    };
    return ExecutionContextApi.runRoot(
      Backend,
      'accountLinksOf',
      async () => (await AccountLink.forUser(userId)).map((l) => ({ provider: l.provider, handle: shown(l) })),
      { acting: { system: 'auth' } },
    );
  }

  /**
   * ⭐ Has this account answered the age question (front-page D14)? The
   * mark alone — `/auth/status`'s `ageAsked`, for the session's own
   * account. False for an account that is gone.
   */
  public async ageAskedOf(userId: string): Promise<boolean> {
    return ExecutionContextApi.runRoot(
      Backend,
      'ageAskedOf',
      async () => (await User.findById<User>(userId))?.isOver13() === true,
      { acting: { system: 'auth' } },
    );
  }

  /**
   * ⭐ The session's own account answers the age question (front-page D14):
   * 13 or older marks it; under 13 closes it (`PlayerApi.closeAccounts`) and
   * keeps nothing — no record of the answer, and nothing in the log beyond
   * the fact of closing. `'gone'` when the account no longer exists.
   */
  public async answerAge(userId: string, under: boolean): Promise<'marked' | 'closed' | 'gone'> {
    return ExecutionContextApi.runRoot(
      Backend,
      'answerAge',
      async () => {
        const user = await User.findById<User>(userId);
        if (!user) return 'gone';
        if (under) {
          await PlayerApi.closeAccounts([userId], ACCOUNT_CLOSED_MEMO);
          return 'closed';
        }
        if (!user.isOver13()) {
          user.markOver13();
          await user.save();
        }
        return 'marked';
      },
      { acting: { system: 'auth' } },
    );
  }

  /**
   * ⭐ Store a streamer's YouTube step-up as their YouTube link
   * (broadcast-ready D12, standing plan D31). The grant's Google identity
   * must be the one already linked to this user — a step-up never links a
   * new sign-in.
   */
  public async handleYoutubeStepUp(
    userId: string,
    googleId: string,
    refreshToken: string,
  ): Promise<'success' | 'not-linked' | 'no-token' | 'no-channel'> {
    if (!this.application) throw new Error('Backend: Application not initialized');
    const app = this.application;
    return ExecutionContextApi.runRoot(Backend, 'youtubeStepUp', () =>
      app.storeYoutubeStepUp(userId, googleId, refreshToken), { acting: { system: 'auth' } },
    );
  }

  /**
   * Handle a provider *unlink* — deletes the current `User`'s link to that
   * provider (its tokens and profile data with it). No OAuth round-trip;
   * plain authenticated operation behind the same root-frame discipline.
   *
   * @param provider - which provider to unlink (a `provider` document's key)
   * @param userId - the currently-authenticated user's id
   * @param done - callback delivered the {@link UnlinkResult}
   */
  public async handleProviderUnlink(
    provider: string,
    userId: string,
    done: (error: unknown, result?: UnlinkResult) => void
  ): Promise<void> {
    try {
      if (!this.application) {
        throw new Error('Backend: Application not initialized');
      }
      const app = this.application;
      const result = await ExecutionContextApi.runRoot(
        Backend,
        'unlinkProvider',
        () => app.unlinkProvider(userId, provider), { acting: { system: 'auth' } }
      );
      done(null, result);
    } catch (error) {
      console.error('Backend: Error in handleProviderUnlink:', error);
      done(error);
    }
  }

  /**
   * Get count of active WebSocket connections.
   */
  /**
   * The database the login sessions are kept in (the `sessions` collection,
   * so a reboot signs nobody out). The backend owns the connection; the web
   * server asks for it here rather than reaching the persistence singleton.
   */
  public sessionDatabase(): Db {
    const db = PersistenceManager.get().getDatabase();
    if (!db) {
      throw new Error('Backend: the session store needs the database connected first');
    }
    return db;
  }

  public getConnectionCount(): number {
    return this.socketsBySocketId.size;
  }

  /**
   * Close all WebSocket connections (for shutdown).
   */
  /** See {@link IBackend.closeSocket}. */
  public closeSocket(socketId: string): void {
    const ws = this.socketsBySocketId.get(socketId);
    if (!ws) return;
    try {
      ws.close();
    } catch (error) {
      console.error(`Backend: Error closing socket ${socketId}:`, error);
    }
  }

  public closeAllConnections(): void {
    for (const [socketId, ws] of this.socketsBySocketId.entries()) {
      try {
        ws.close();
      } catch (error) {
        console.error(`Backend: Error closing socket ${socketId}:`, error);
      }
    }

    this.socketsBySocketId.clear();
  }
}
