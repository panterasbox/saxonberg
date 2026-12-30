/**
 * Application - Game logic coordinator singleton
 *
 * Responsibilities:
 * - User connection lifecycle (handleUserConnect, handleUserDisconnect)
 * - Message routing between client and game
 * - Initial game state (starting location - future)
 * - User/Player creation and lookup
 *
 * Does NOT:
 * - Track connections (that's ConnectionManager's job)
 * - Track all objects (that's StuffApi's job)
 * - Handle I/O directly (that's Backend's job)
 * - Manage database (that's PersistenceManager's job)
 *
 * This is a singleton - only one instance exists per application.
 */

import type { IBackend } from './IBackend';
import type {
  AuthProvider,
  Envelope,
  EnvelopeTemplate,
  MessageFrame,
  PassportGoogleProfile,
  PassportTwitchProfileWithTokens,
  PassportKickProfileWithTokens,
  PassportLinkIdentity,
} from '@saxonberg/types';
import { ConnectionManager } from './ConnectionManager';
import { BroadcastFeed } from './BroadcastFeed';
import type Interactive from '../mud/platform/idea/Interactive';
import Login from '../mud/platform/idea/Login';
import { ReactionApi } from '../mud/api/reaction';
import { StandingApi } from '../mud/api/standing';
import { User } from '../mud/lib/identity/User';
import type { AccessToken } from '../mud/lib/identity/AccessToken';
import { AccountLink, type LinkGrant } from '../mud/lib/identity/AccountLink';
import { ConnectionApi } from '../mud/api/connection';
import { YoutubeClient } from './YoutubeClient';
import { StuffApi } from '../mud/api/stuff';
import { PlayerApi } from '../mud/api/player';
import { ModerationApi } from '../mud/api/moderation';
import { Refusal } from '../mud/lib/errors';
import { CallSecurity } from '../mud/lib/security/decorators';
import { SecurityPolicies } from '../mud/lib/security/SecurityPolicies';
import geoip from 'geoip-lite';
import {
  inboundHandlers,
  type InboundClientMessage,
} from './inbound';
import { handleOverlayMessage } from './inbound/overlay';
import { handleControlCommand } from './inbound/command';

/**
 * The OAuth profile shapes the provider-parameterized find-or-create /
 * link paths accept — one per provider. The spine branches on the
 * `provider` argument, narrowing the union at the profile-upsert seam.
 */
/**
 * How a socket connected (broadcast-ready D4/D7/D11): a player's session,
 * an overlay's token or a control token, with the player a token names,
 * the client IP and the door the client came in by (`?from=`).
 */
export interface ConnectOptions {
  kind?: 'player' | 'broadcast' | 'control';
  playerId?: string;
  clientIp?: string;
  arrivedFrom?: string | null;
  /**
   * The guest's arrival words (stream arrival D4): `watch=<program>` and
   * `carrier=<carrier>` off the socket URL — a guest runs no command, so
   * this is the only request that can say it. Read once, at the guest mint.
   */
  arrivalWatch?: { program: string; carrier: string } | null;
  /**
   * ⭐ The access token a `player` socket signed in on (the MCP build, D6):
   * an `Authorization: Bearer` upgrade, admitted at the door. The
   * connection plays that token's character and nothing else.
   */
  grant?: AccessToken | null;
}

/**
 * ⭐ What a token connection may send (the MCP build, D6, D15): a command,
 * the answer to (or cancel of) a question a command asked, and a ping.
 * Everything else a browser sends — a query, a subscription, a card — is
 * refused: `run` is commands.
 */
const TOKEN_INBOUND: ReadonlySet<string> = new Set(['command', 'prompt-response', 'prompt-cancel', 'ping']);

export type ProviderProfile =
  | PassportGoogleProfile
  | PassportTwitchProfileWithTokens
  | PassportKickProfileWithTokens
  | PassportLinkIdentity;

/**
 * Outcome of {@link Application.linkProvider}. `collision` carries the
 * clear refusal message; the route surfaces it on the redirect.
 */
export type LinkResult =
  | { status: 'linked' }
  | { status: 'already-linked' }
  | { status: 'collision'; message: string };

/**
 * Outcome of {@link Application.unlinkProvider}. `only-provider` carries
 * the at-least-one-invariant message.
 */
export type UnlinkResult =
  | { status: 'unlinked' }
  | { status: 'not-linked' }
  | { status: 'only-provider'; message: string };

/**
 * Resolve an IP to a country display name via the offline `geoip-lite`
 * dataset. Returns `undefined` for localhost / private / unroutable IPs
 * (no country) and on any lookup failure. Strips an IPv6-mapped-v4
 * prefix (`::ffff:127.0.0.1` → `127.0.0.1`) so dev/proxy addresses
 * resolve. Country is the only datum derived — never city/region here.
 * (Moved from ConnectionLogic with the recordOrigin OO conversion —
 * the backend is the sole caller and the layer that owns the request.)
 */
const REGION_NAMES = new Intl.DisplayNames(['en'], { type: 'region' });
function geolocateCountry(ip: string | undefined): string | undefined {
  if (!ip) return undefined;
  try {
    const normalized = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
    const hit = geoip.lookup(normalized);
    if (!hit?.country) {
      // Dev-only fallback: localhost / private IPs never geolocate, so a
      // local session would never show a country. When `DEV_GEO_COUNTRY`
      // is set, treat an unresolved IP as coming from it — a testing knob
      // only (production has real client IPs via X-Forwarded-For).
      return process.env.DEV_GEO_COUNTRY || undefined;
    }
    return REGION_NAMES.of(hit.country) ?? hit.country;
  } catch {
    return undefined;
  }
}


/**
 * Sets the class-default policy for Application's instance methods to
 * `Public`. Backend wraps every entry call site in
 * `ExecutionContextApi.runRoot(Backend, ...)`, so the live frame at
 * Application's top is the network → Application root frame; this
 * decorator is a forward-compatible declaration of intent rather than
 * a runtime intercept (instance methods on Application aren't
 * proxy-mediated). Per-method `@CallSecurity(...)` on any specific
 * Application method would override.
 */
@CallSecurity(SecurityPolicies.Public)

export class Application {
  private static instance: Application;

  private backend: IBackend | null = null;

  private constructor() {}

  public static get(): Application {
    if (!this.instance) {
      this.instance = new Application();
    }
    return this.instance;
  }

  public initialize(backend: IBackend): void {
    this.backend = backend;
    console.info('Application: Initialized with Backend');
  }

  /**
   * Send a `MessageFrame` to a specific Interactive's client. Sole
   * gateway for game objects to reach Backend — Application owns
   * Backend communication. Stamps `meta.frameId` per-Interactive at
   * send-time so multi-device Avatars receive monotonic streams from
   * each Interactive's perspective.
   *
   * Error / auth notifications (raw `{type, payload}` shapes) go
   * directly through `Backend.sendMessageToSocket` and bypass this
   * chokepoint — they're not Sensor-pipeline frames and have no
   * `frameId` to stamp.
   */
  public sendMessageToInteractive(
    interactive: Interactive,
    frame: MessageFrame,
  ): void {
    const socketId = interactive.getSocketId();
    if (!this.backend || !socketId) return;
    const frameId = interactive.nextFrameId();
    const stamped: MessageFrame = {
      ...frame,
      meta: { ...frame.meta, frameId },
    };
    this.backend.sendMessageToSocket(socketId, stamped);

    // Reaction gutter ring: when a reactable-act frame lands, remember
    // its (frameId → commandId) for this Interactive so `react --msg <n>`
    // resolves server-side, and register the per-player reaction sink so
    // the fixed-cadence delta can reach this witness. Cheap map lookups;
    // skips every non-reactable frame.
    const commandId = frame.meta.commandId;
    if (
      commandId !== undefined &&
      ReactionApi.isReactableTopic(frame.topic) &&
      ReactionApi.isReactableAct(commandId)
    ) {
      interactive.registerReactions();
      interactive.noteDeliveredFrame(frameId, commandId);
    }
  }

  /**
   * Close one Interactive's socket (moderation-go-live D8): the same
   * disconnect path a dropped connection takes follows.
   */
  public closeInteractive(interactive: Interactive): void {
    const socketId = interactive.getSocketId();
    if (!this.backend || !socketId) return;
    this.backend.closeSocket(socketId);
  }

  /**
   * Envelope counterpart to {@link sendMessageToInteractive}. Stamps
   * `frameId` per-Interactive from the same `Interactive.nextFrameId`
   * counter used for prose frames — one ordering primitive across all
   * server→client traffic.
   */
  public sendEnvelopeToInteractive(
    interactive: Interactive,
    template: EnvelopeTemplate
  ): void {
    const socketId = interactive.getSocketId();
    if (!this.backend || !socketId) return;
    const stamped: Envelope = {
      ...template,
      frameId: interactive.nextFrameId(),
    } as Envelope;
    this.backend.sendEnvelopeToSocket(socketId, stamped);
  }

  /**
   * Handle user connection. Loads the authenticated User, spins up an
   * Interactive, and hands off to Login to run the entry procedure.
   *
   * The read-only broadcast principal (`isBroadcast`) short-circuits
   * before any of that: no User load, no Interactive, no Login, no
   * Avatar — it's registered with the `BroadcastFeed` as a pure push
   * target. With no Interactive in the connection registry it can never
   * run a command (`processUserMessage` finds no holder) and is never
   * routed game traffic.
   */
  public async handleUserConnect(
    userId: string,
    sessionId: string,
    socketId: string,
    opts: ConnectOptions = {}
  ): Promise<void> {
    if (!this.backend) {
      console.error('Application: Backend not initialized');
      return;
    }
    const { kind = 'player', playerId, clientIp, arrivedFrom = null, arrivalWatch = null, grant = null } = opts;

    // ⭐ Token sockets (broadcast-ready D4/D11) never become an
    // Interactive: an overlay is a push target for ONE streamer's feed,
    // a control socket may run that streamer's `rodney` and nothing else.
    if (kind === 'broadcast' || kind === 'control') {
      if (!playerId) {
        console.error(`Application: ${kind} connection with no player - socketId=${socketId}`);
        return;
      }
      console.info(
        `Application: ${kind} connection - player=${playerId}, socketId=${socketId}`,
      );
      if (kind === 'broadcast') await BroadcastFeed.get().addConnection(socketId, playerId);
      else BroadcastFeed.get().addControl(socketId, playerId);
      return;
    }

    try {
      console.info(`Application: User connecting - userId=${userId}, socketId=${socketId}`);

      // Anonymous (guest) principal: `anon:<nanoid>`, no persisted
      // account. Build an ephemeral, never-saved User the rest of the
      // connect path consumes unchanged; `Login.enter` reads
      // `user.anonymous` to mint a throwaway guest avatar. (Auth axis —
      // distinct from the avatar's `isGuest`.)
      let user: User | null;
      if (userId.startsWith(User.ANONYMOUS_PREFIX)) {
        user = new User();
        user._id = userId;
        user.anonymous = true;
      } else {
        user = await User.findById(userId);
      }
      if (!user) {
        throw new Error(`Application: User ${userId} not found`);
      }

      const interactive = await ConnectionManager.get().createInteractive(
        socketId,
        sessionId,
        user,
        grant
      );

      // ⭐ The socket may have closed while the account was read: its close found
      // no Interactive to take down, so nobody ever would, and a token's body
      // stood online on nobody's line until a restart (sweep-2 D210).
      if (!this.backend.holdsSocket(socketId)) {
        ConnectionManager.get().removeInteractive(socketId);
        return;
      }

      // Capture the connection's geographic origin (country only is
      // surfaced; the raw IP stays transient on the Interactive). The
      // country is derived HERE — the backend owns the raw request, and
      // the geoip import may not cross into the mudlib's object tier.
      interactive.recordOrigin(clientIp, geolocateCountry(clientIp));
      // ⭐ The address this account last signed in from (moderation D7) —
      // what a network ban acts on. Kept in its own collection; nothing in
      // the game returns it.
      await ModerationApi.noteAddress(String(user._id ?? userId), 'signin', clientIp);
      // The door this connection came in by (D7) — `stream` when the
      // client was opened from the show's tagged link.
      interactive.setArrivedFrom(arrivedFrom);
      interactive.setArrivalWatching(arrivalWatch);

      const login = await StuffApi.create(() => new Login(interactive));
      await login.enter();
    } catch (error) {
      console.error('Application: Error in handleUserConnect:', error);

      if (this.backend) {
        this.backend.sendMessageToSocket(socketId, {
          type: 'error',
          payload: {
            message: 'Failed to connect user',
            error: error instanceof Error ? error.message : String(error),
          },
        });
      }
    }
  }

  public handleUserDisconnect(socketId: string, intentional = false): void {
    console.info(`Application: User disconnecting - socketId=${socketId}`);

    // Broadcast connections live only in the feed's set (no Interactive).
    // Cheap no-op for normal sockets.
    BroadcastFeed.get().removeConnection(socketId);

    // Tear down per-Interactive substrate state BEFORE removing the
    // Interactive so any final substrate-side delivery still has a live
    // Interactive to address. The teardown list lives on Interactive
    // itself (subscriptions, reactions, prompts) — Application just
    // triggers it at the network boundary, then removes (below).
    const interactive = ConnectionManager.get().getInteractive(socketId);
    if (interactive) {
      // A deliberate sign-out / switch-character closed the socket with
      // the intentional-leave code. Record it on the holder (the in-world
      // avatar) BEFORE teardown so its `onLinkdead` fires `loggedOut`
      // (a clean departure) rather than `disconnected` (an involuntary
      // linkdead). A bare network drop leaves the flag unset.
      // ⚠ Written on EVERY close, not only the deliberate one: the last
      // connection's own code decides, so one tab signing out and another
      // dropping later is a drop.
      // ⭐ A token connection's close is ALWAYS a deliberate leave (the MCP
      // build, D7): a program has no tab to come back to, so its body never
      // waits linkdead for it — when it was the last connection, the body
      // leaves as at a logout; a browser tab still holding it keeps it.
      // (A Login holder has no body to leave.)
      const holder = interactive.getHolder();
      if (holder !== null && PlayerApi.isAvatarStuff(holder)) {
        holder.setLeaveIntent(intentional || interactive.getGrant() !== null);
      }
      interactive.teardownSubstrateState();
    }

    const removed = ConnectionManager.get().removeInteractive(socketId);

    if (removed) {
      console.info(`Application: User disconnected successfully`);
    } else {
      console.warn(`Application: No Interactive found for socket ${socketId}`);
    }
  }

  /**
   * Dispatch an inbound wire message. Resolves the Interactive,
   * looks up the handler in `inboundHandlers`, and invokes it
   * with a `HandlerContext`. Handler bodies live in
   * `backend/inbound/<substrate>.ts` — adding a new message type
   * means adding a handler file there and registering it in
   * `inbound/index.ts`. Do not grow this method.
   */
  public async processUserMessage(
    socketId: string,
    message: InboundClientMessage,
  ): Promise<void> {
    // ⭐ A control socket (pblive) has no Interactive — its one verb is
    // gated in the inbound layer, keyed on the principal (D11).
    const controlPlayer = BroadcastFeed.get().controlPlayerOf(socketId);
    if (controlPlayer !== null) {
      await handleControlCommand(socketId, controlPlayer, message);
      return;
    }
    // ⭐ An overlay socket (Rodney) has no Interactive either — what it may
    // send is taken here, keyed on its principal, before the drop
    // below (broadcast D4); anything else it sends is still dropped.
    const overlayPlayer = BroadcastFeed.get().overlayPlayerOf(socketId);
    if (overlayPlayer !== null) {
      handleOverlayMessage(socketId, overlayPlayer, message);
      return;
    }
    const interactive = ConnectionManager.get().getInteractive(socketId);
    if (!interactive) {
      console.warn(`Application: No Interactive found for socket ${socketId}`);
      return;
    }
    if (!this.backend) {
      console.error('Application: Backend not initialized');
      return;
    }

    // ⭐ A token connection takes commands only (the MCP build, D6).
    if (interactive.getGrant() !== null && !TOKEN_INBOUND.has(message.type)) {
      this.backend.sendMessageToSocket(socketId, {
        type: 'error',
        payload: { message: `A token connection takes commands only, not '${message.type}'.` },
      });
      return;
    }

    const handler = inboundHandlers[message.type];
    if (!handler) {
      console.warn(`Application: Unknown message type: ${message.type}`);
      this.backend.sendMessageToSocket(socketId, {
        type: 'error',
        payload: { message: `Unknown message type: ${message.type}` },
      });
      return;
    }

    // Await the handler so the caller's per-socket serialization chain
    // (and the enclosing `runRoot` frame) span the command's full async
    // dispatch, not just the synchronous prefix. Rejections are logged,
    // not rethrown — one bad command must not wedge the socket's chain.
    try {
      await handler(
        { socketId, interactive, backend: this.backend, application: this },
        message,
      );
    } catch (error) {
      console.error(
        `Application: inbound '${message.type}' error for socket ${socketId}:`,
        error,
      );
    }
  }

  /**
   * Find or create the account behind an outside sign-in. ⭐ Login resolves
   * `(provider, externalId)` → its `AccountLink` → the link's account, the
   * same way for every provider (standing plan D31). A known link is
   * refreshed (names, emails, and its grant — never narrowed); an unknown
   * one mints an account and the link that names it. For new users, the
   * roster starts empty (char-gen owns character creation). Returns the
   * User's id.
   *
   * ⭐ The age mark (front-page D13): `over13` is the person's answer to the
   * front door's question, carried from the sign-in's start. A new account
   * is marked before its first save — and with no answer it is NOT minted:
   * the return is `null` and nothing is written, so the page asks and the
   * sign-in starts again. An existing account signs in either way, and is
   * marked now if it had no mark and the answer came with this sign-in.
   */
  public async findOrCreateUserFromProvider(
    provider: AuthProvider,
    profile: ProviderProfile,
    clientIp?: string,
    over13 = false
  ): Promise<string | null> {
    try {
      const identity = Application.identityOf(provider, profile);
      const link = await AccountLink.of(provider, identity.externalId);
      const owner = link ? await User.findById<User>(link.userId) : null;
      if (link && owner?._id) {
        Application.refreshLink(link, identity);
        await link.save();
        if (over13 && !owner.isOver13()) {
          owner.markOver13();
          await owner.save();
        }
        console.debug(`Application: Found existing User ${owner._id}`);
        return owner._id;
      }

      // ⭐ No account is minted unmarked (D13): without the answer, nothing.
      if (!over13) return null;

      // ⭐ A network ban refuses a NEW account from the address it holds
      // (moderation D7); an existing account is never asked (above). The
      // refusal is thrown — the sign-in fails and no account is made.
      const refused = await ModerationApi.signupRefusal(clientIp);
      if (refused) throw refused;

      const user = new User();
      user.markOver13();
      await user.save();
      console.info(`Application: Created new User ${user._id}`);
      await ModerationApi.noteAddress(user._id!, 'signup', clientIp);
      await this.writeLink(link ?? (await Application.newLink(provider, identity)), user._id!, identity);

      // Char-gen owns character creation now: signup mints ZERO avatars.
      // A new user starts with an empty roster (`playerIds: []`); on first
      // login the empty roster routes them into char-gen (the `embody`
      // flow), which forks the per-character template at commit. The
      // provider's name survives on the link only as the seed for the
      // name suggester. See docs/plans/char-gen-plan.md (A1).
      return user._id!;
    } catch (error) {
      console.error(
        'Application: Error in findOrCreateUserFromProvider:',
        error
      );
      throw error;
    }
  }


  /**
   * ⭐ One provider's profile read into the fields every link carries. The
   * three bespoke strategies hand their own shapes; every other provider
   * comes through the generic strategy already in this shape. Only
   * addresses the site verified become `emails`.
   */
  private static identityOf(provider: string, profile: ProviderProfile): LinkIdentity {
    if (provider === 'google') {
      const g = profile as PassportGoogleProfile;
      const emails = (g.emails ?? []).filter((e) => e.verified === true).map((e) => e.value.trim().toLowerCase());
      return {
        externalId: g.id,
        handle: (g.emails?.[0]?.value ?? '').trim().toLowerCase(),
        displayName: g.displayName ?? '',
        givenName: g.name?.givenName ?? '',
        avatarUrl: g.photos?.[0]?.value ?? '',
        emails,
      };
    }
    if (provider === 'twitch') {
      const t = profile as PassportTwitchProfileWithTokens;
      return {
        externalId: t.id,
        handle: t.login.toLowerCase(),
        displayName: t.displayName,
        // Helix answers only a verified address.
        emails: t.email ? [t.email.trim().toLowerCase()] : [],
        grant: { accessToken: t.accessToken, refreshToken: t.refreshToken, expiresAt: t.expiresAt, scopes: t.scopes },
      };
    }
    if (provider === 'kick') {
      const k = profile as PassportKickProfileWithTokens;
      return {
        externalId: k.id,
        handle: k.slug.toLowerCase(),
        displayName: k.displayName,
        channelId: k.broadcasterUserId,
        emails: [],
        grant: { accessToken: k.accessToken, refreshToken: k.refreshToken, expiresAt: k.expiresAt, scopes: k.scopes },
      };
    }
    const o = profile as PassportLinkIdentity;
    return {
      externalId: o.id,
      handle: o.handle.trim().toLowerCase(),
      displayName: o.displayName,
      profileUrl: o.profileUrl ?? '',
      avatarUrl: o.avatarUrl ?? '',
      emails: o.emails.map((e) => e.trim().toLowerCase()),
      grant: { accessToken: o.accessToken, refreshToken: o.refreshToken, expiresAt: o.expiresAt, scopes: o.scopes },
    };
  }

  /** A new link for `provider`, carrying its row's purposes; throws when no row names it. */
  private static async newLink(provider: string, identity: LinkIdentity): Promise<AccountLink> {
    const row = await ConnectionApi.provider(provider);
    if (!row) throw new Error(`Application: no provider document names '${provider}'`);
    const link = new AccountLink();
    link.provider = provider;
    link.externalId = identity.externalId;
    link.purposes = [...row.getPurposes()];
    return link;
  }

  /** Refresh a link's names, emails and grant from a fresh sign-in. Does not save. */
  private static refreshLink(link: AccountLink, identity: LinkIdentity): void {
    link.handle = identity.handle;
    link.displayName = identity.displayName;
    if (identity.givenName !== undefined) link.givenName = identity.givenName;
    if (identity.profileUrl !== undefined) link.profileUrl = identity.profileUrl;
    if (identity.avatarUrl !== undefined) link.avatarUrl = identity.avatarUrl;
    if (identity.channelId !== undefined) link.channelId = identity.channelId;
    link.emails = identity.emails;
    // ⚠ Never narrowed: a plain sign-in keeps a streamer's chat scopes.
    if (identity.grant) link.takeGrant(identity.grant);
  }

  /** Give `link` to `userId`, refreshed from `identity`, and save it through the Document. */
  private async writeLink(link: AccountLink, userId: string, identity: LinkIdentity): Promise<void> {
    link.userId = userId;
    Application.refreshLink(link, identity);
    await link.save();
    console.info(`Application: ${link.toString()} → User ${userId}`);
  }

  /**
   * Provider-agnostic default avatar name read at account creation. A
   * throwaway (char-gen overwrites it), but a non-Google-origin user
   * must not fall to `'Unnamed'`. Google: `givenName ?? displayName`;
   * Twitch: `displayName ?? login`; Kick: `displayName ?? slug`.
   */
  public static defaultAvatarNameFor(
    provider: AuthProvider,
    profile: ProviderProfile
  ): string {
    if (provider === 'twitch') {
      const t = profile as PassportTwitchProfileWithTokens;
      return t.displayName || t.login || 'Unnamed';
    }
    if (provider === 'kick') {
      const k = profile as PassportKickProfileWithTokens;
      return k.displayName || k.slug || 'Unnamed';
    }
    const g = profile as PassportGoogleProfile;
    return g.name?.givenName || g.displayName || 'Unnamed';
  }

  /**
   * ⭐ An account's links changed: the capital ledger re-answers the
   * platform identities it names (capital-faucet D4) — a held gift attaches
   * the moment its account is linked, and an unlinked one detaches. A
   * failure is logged; the link itself stands.
   */
  private async capitalAccountChanged(userId: string): Promise<void> {
    try {
      await StandingApi.accountChanged(userId);
    } catch (err) {
      console.error(`Application: the capital ledger could not re-answer user ${userId}:`, err);
    }
  }

  /**
   * ⭐ The YouTube step-up (broadcast-ready D12), now its own link
   * (`provider: youtube`, keyed by the channel it authorizes, purpose
   * `broadcast` — standing plan D31): the offline refresh token, encrypted
   * at rest. The grant must come from the user's OWN linked Google
   * identity (`not-linked` otherwise), carry an offline token
   * (`no-token`), and authorize a YouTube channel (`no-channel` — with
   * none there is nothing to broadcast from). A channel another account
   * holds is that account's (`not-linked`).
   */
  public async storeYoutubeStepUp(
    userId: string,
    googleId: string,
    refreshToken: string,
  ): Promise<'success' | 'not-linked' | 'no-token' | 'no-channel'> {
    const google = await AccountLink.of('google', googleId);
    if (!google || google.userId !== userId) return 'not-linked';
    if (!refreshToken) return 'no-token';
    const access = await YoutubeClient.get().userToken(refreshToken);
    const channelId = (access ? await YoutubeClient.get().myChannelId(access) : null) ?? '';
    if (!channelId) return 'no-channel';
    const existing = await AccountLink.of('youtube', channelId);
    if (existing && existing.userId !== userId) return 'not-linked';
    const identity: LinkIdentity = {
      externalId: channelId,
      handle: channelId,
      displayName: google.displayName,
      emails: [],
      grant: { accessToken: '', refreshToken, expiresAt: 0, scopes: [YOUTUBE_READONLY_SCOPE] },
    };
    await this.writeLink(existing ?? (await Application.newLink('youtube', identity)), userId, identity);
    await this.capitalAccountChanged(userId);
    console.info(`Application: YouTube step-up stored for user ${userId}`);
    return 'success';
  }

  /**
   * Attach an outside account to an existing `User` (the authenticated
   * link flow). Data-integrity logic lives here, not in a route handler:
   *   - identity unlinked        → link           → `linked`
   *   - linked to this user      → refresh it     → `already-linked`
   *   - linked to another user   → refuse, no write → `collision`
   * No merge: a collision is refused with a clear message. A re-link by
   * its own account writes a broadened grant back (a re-consent), and
   * never a narrower one.
   */
  public async linkProvider(
    userId: string,
    provider: string,
    profile: ProviderProfile
  ): Promise<LinkResult> {
    const identity = Application.identityOf(provider, profile);
    // Resolve the EXISTING link by identity and check ownership *before*
    // any write, so a collision never overwrites another user's names or
    // tokens (the requirement's "no merge, no data mutation").
    const existing = await AccountLink.of(provider, identity.externalId);
    if (existing && existing.userId !== userId && (await User.findById<User>(existing.userId))) {
      return {
        status: 'collision',
        message: 'That account is already linked to another login.',
      };
    }
    if (!(await User.findById<User>(userId))) {
      throw new Error(`Application.linkProvider: no user ${userId}`);
    }
    const already = existing?.userId === userId;
    await this.writeLink(existing ?? (await Application.newLink(provider, identity)), userId, identity);
    if (already) return { status: 'already-linked' };
    await this.capitalAccountChanged(userId);
    console.info(`Application: Linked ${provider} ${identity.externalId} to User ${userId}`);
    return { status: 'linked' };
  }

  /**
   * Detach an outside account from an existing `User`, deleting its link
   * (and with it the stored tokens and profile data).
   *   - not linked                         → no-op   → `not-linked`
   *   - removal would leave no way to sign in → refuse → `only-provider`
   *   - otherwise delete                              → `unlinked`
   */
  public async unlinkProvider(
    userId: string,
    provider: string
  ): Promise<UnlinkResult> {
    if (!(await User.findById<User>(userId))) {
      throw new Error(`Application.unlinkProvider: no user ${userId}`);
    }
    const links = await AccountLink.forUser(userId);
    const doomed = links.filter((l) => l.provider === provider);
    if (doomed.length === 0) return { status: 'not-linked' };

    // At-least-one invariant: refuse to remove the last way to sign in.
    if (doomed.some((l) => l.isFor('login')) && !links.some((l) => l.provider !== provider && l.isFor('login'))) {
      return {
        status: 'only-provider',
        message:
          'Cannot unlink your only login provider — link another first.',
      };
    }

    for (const link of doomed) await link.delete();
    await this.capitalAccountChanged(userId);
    console.info(`Application: Unlinked ${provider} from User ${userId}`);
    return { status: 'unlinked' };
  }
}

/** The `youtube.readonly` scope the step-up grants. */
const YOUTUBE_READONLY_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';

/**
 * One sign-in's identity, read into the fields every `AccountLink` carries
 * — whichever strategy produced it. A field left undefined is not refreshed.
 */
interface LinkIdentity {
  externalId: string;
  handle: string;
  displayName: string;
  givenName?: string;
  profileUrl?: string;
  avatarUrl?: string;
  channelId?: string;
  emails: string[];
  grant?: LinkGrant;
}
