/**
 * Interactive - Runtime connection state object.
 *
 * Represents an active WebSocket connection. Runtime-only — not
 * persisted. Holds:
 *   - The authenticated `User` (stamped by Application before handoff
 *     to Login).
 *   - The `holder`: whoever currently owns this connection — a `Login`
 *     during entry, an `Avatar` (or another `HasInteractive`) after the
 *     entry handoff. Routing is done through `ConnectionApi.transfer`
 *     and `ConnectionApi.detach`; this class doesn't perform the
 *     routing itself.
 *
 * Interactive deliberately knows nothing about Avatars. Avatars are an
 * in-world concept; Interactive is a connection concept. Code that
 * needs to load, look up, or operate on a user's Avatars goes through
 * `PlayerApi`.
 *
 * Lifetime: created when a user connects, destroyed when the connection
 * drops. `onDestruct` detaches from the current holder via
 * `ConnectionApi.detach`.
 */

import { Idea } from '../../lib/stuff/Idea';
import type { VetoResult } from '../../lib/errors';
import type { EvictionContext } from '../../lib/stuff/Stuff';
import { StuffApi } from '../../api/stuff';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { User } from '../../lib/identity/User';
import type { HasInteractive } from '../../lib/connection/HasInteractive';
import type { AccessToken } from '../../lib/identity/AccessToken';
import type {
  CardCloseReason,
  CardId,
  EnvelopeTemplate,
  MessageFrame,
  PromptChoice,
  CardPlacement,
  ArrangementCard,
  TerminalFilter,
} from '@saxonberg/types';
import {
  SUBSCRIPTION_SOURCES,
  ARRIVAL_DOORS,
  PROGRAM_CARRIERS,
  type ArrivalDoor,
  type ProgramCarrier,
} from '@saxonberg/types';
import type { CardOpenOptions, CardListing, CardArrangeAction } from './registry/CardRegistry';
import type {
  ChoicePromptOpts,
  ComposePromptOpts,
  MqlManyPromptOpts,
  PromptOpts,
  TextPromptOpts,
} from '../../api/prompt';
import { ConnectionLogic } from './api/ConnectionLogic';
import { CardLogic } from './api/CardLogic';
import { PromptLogic } from './api/PromptLogic';
import ReactionRegistry from './registry/ReactionRegistry';
import SubscriptionRegistry, { type SubscriptionOpenOptions } from './registry/SubscriptionRegistry';
import { Final, Unshadowable } from '../../lib/security/decorators';
import { TemplatePaths } from '../../lib/paths';

import type { BoundaryRole } from '../../lib/security/BoundaryRole';
/*
 * Logic-singleton resolvers (the `Energized` precedent): the instance
 * methods below forward into the same HMR-able singletons the Api
 * facades reach, resolved lazily so module eval stays declaration-only.
 * `singletonSync` only constructs when the singleton is absent — in a
 * wired process the Api facade's HMR-aware factory has usually run
 * first, so these plain constructors are the cold-start fallback.
 */
function connectionLogic(): ConnectionLogic {
  return StuffApi.singletonSync(
    '/platform/idea/api/connection',
    () => new ConnectionLogic(),
  );
}
function cardLogic(): CardLogic {
  return StuffApi.singletonSync('/platform/idea/api/card', () => new CardLogic());
}
function promptLogic(): PromptLogic {
  return StuffApi.singletonSync(
    '/platform/idea/api/prompt',
    () => new PromptLogic(),
  );
}
/** The one subscription table (lazy-created in tests; a row in prod). */
function subscriptionRegistry(): SubscriptionRegistry {
  return StuffApi.singletonSync<SubscriptionRegistry>(
    TemplatePaths.subscriptionRegistry,
    () => new SubscriptionRegistry(),
  );
}

/** The reaction state singleton (lazy-created in tests; manifest in prod). */
function reactionRegistry(): ReactionRegistry {
  return StuffApi.singletonSync<ReactionRegistry>(
    TemplatePaths.reactionRegistry,
    () => new ReactionRegistry(),
  );
}

/** See {@link Interactive.getArrival}. */
export type ArrivalStage = 'ahead' | 'gathering' | 'told';

export default class Interactive extends Idea {
  /**
   * the connection transport — sockets attach to holders on either side of the boundary and no domain state rides the surface.
   *
   * See `lib/security/BoundaryRole.ts` — this replaces a
   * hand-maintained list in `api/security.ts` /
   * `BootstrapManager`, and `lint:boundary-roles` holds the
   * `commons` census at its measured ceiling.
   */
  static boundaryRole: BoundaryRole = 'infrastructure';


  /**
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  protected socketId: string;
  protected sessionId: string;
  protected user: User;
  protected connectedAt: Date;

  /**
   * The wall-clock time of this session's most recent player input.
   * Transient (in-memory only — Interactive is never persisted), the
   * sibling of {@link connectedAt}; seeded to `connectedAt` so a freshly
   * connected session reads as active. Refreshed by {@link touchInput}
   * at the `CommandGiver` dispatch tail. The idle status is *derived* from
   * this against `social.idleAfter` (see `SocialApi.statusOf`) — there
   * is no stored idle flag and no per-player timer.
   */
  protected lastInputAt: Date;

  public getSocketId(): string { return this.socketId; }
  public getSessionId(): string { return this.sessionId; }
  public getUser(): User { return this.user; }

  /**
   * ⭐ The access token this connection signed in on (the MCP build, D6),
   * or null for a browser's session connection. Transient, fixed at
   * construction — a connection never gains or changes its credential.
   * A token connection plays the token's one character, takes only
   * commands (and a prompt's answer, and a ping), is admitted again on
   * every command, and its close is always a deliberate leave (D7).
   */
  protected grant: AccessToken | null;
  public getGrant(): AccessToken | null { return this.grant; }

  /**
   * The body whose world its client was last given to draw (`session.link`).
   * What it is sent before that, it throws away: at sign-in, and again when it
   * crosses to another body.
   */
  private welcomedBy: string | null = null;
  public markWelcomed(): void { this.welcomedBy = this.holder?.stuffId ?? null; }

  /**
   * ⭐ Is a person at this connection, able to read what it is sent? No token
   * opened it (that is an agent's), and its client is in its holder's world.
   */
  public isAttended(): boolean {
    return this.grant === null && this.holder !== null && this.welcomedBy === this.holder.stuffId;
  }

  /**
   * Where its person's sign-in screen stands: not told yet, being gathered
   * (what is filed for them meanwhile waits, and is told with it), or told. One
   * that crosses into a circle, or out of a death, was told already.
   */
  private arrival: ArrivalStage = 'ahead';
  public getArrival(): ArrivalStage { return this.arrival; }
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic'))
  public setArrival(stage: ArrivalStage): void { this.arrival = stage; }

  public getConnectedAt(): Date { return this.connectedAt; }
  public getLastInputAt(): Date { return this.lastInputAt; }

  /** Mark this session active as of now (a single transient assignment). */
  public touchInput(): void { this.lastInputAt = new Date(); }

  /**
   * Per-Interactive monotonic frame counter. Shared by every
   * server→client frame (prose MessageFrame + dispatch-response
   * Envelope alike). State-sync, when it ships, reads the same
   * counter — single ordering primitive across all wire traffic
   * per Interactive. Resets naturally on reconnect because the
   * client gets a fresh `Interactive`.
   *
   * `_` prefix marks this as the sealed-mutation surface for
   * `nextFrameId()` — touch the counter only through that method.
   */
  private _frameCounter = 0;

  /**
   * Allocate the next frame id. Returns 1 on the first call after
   * connection; monotonic from there. Stamped per-Interactive by
   * `Application.sendMessageToInteractive` / `sendEnvelopeToInteractive`.
   */
  public nextFrameId(): number {
    return ++this._frameCounter;
  }

  /**
   * Whoever currently owns this connection. Set via
   * `ConnectionApi.transfer`; cleared via `ConnectionApi.detach`. Always
   * a Stuff at runtime — `HasInteractiveMixin` only composes onto Stuff
   * — so the typed intersection captures that. Mutation goes through
   * the Api, not direct assignment.
   */
  protected holder: (HasInteractive & Stuff) | null = null;
  public getHolder(): (HasInteractive & Stuff) | null { return this.holder; }
  public setHolder(value: (HasInteractive & Stuff) | null): void { this.holder = value; }

  /**
   * Transient connection origin captured at the WS handshake: the raw
   * client `ip` and the derived `country` display name. **In-memory only**
   * — an Interactive is never persisted, so the IP's lifetime is bounded
   * to the live connection (the PII posture: country may surface broadly;
   * the IP stays here). `null` until `recordOrigin` runs (or
   * when geo can't resolve). Set/read through the Api, not directly.
   */
  protected origin: { ip?: string; country?: string } | null = null;
  public getOrigin(): { ip?: string; country?: string } | null {
    return this.origin;
  }
  public setOrigin(value: { ip?: string; country?: string } | null): void {
    this.origin = value;
  }

  /**
   * Record the connection's transient origin (the B2 vanguard of the
   * Interactive method surface). Ungated: the caller is the backend
   * connection layer, which carries no module stamp (every FromX
   * policy would fail closed on it) — and which is also the layer that
   * owns the raw request, so the country is derived THERE and handed
   * in. No-op without an ip.
   */
  public recordOrigin(ip: string | undefined, country?: string): void {
    if (!ip) return;
    this.origin = { ip, country };
  }

  /**
   * The door this connection came in by (broadcast-ready D7, stream
   * arrival D7) — a carrier's word or `stream` when the client was opened
   * from a tagged link (`?from=`), else null. Runtime only: a connection
   * concept nothing in-world reads.
   */
  protected arrivedFrom: ArrivalDoor | null = null;
  public getArrivedFrom(): ArrivalDoor | null {
    return this.arrivedFrom;
  }
  /** Closed vocabulary (`ARRIVAL_DOORS`) or null; anything else is dropped. */
  public setArrivedFrom(value: string | null): void {
    this.arrivedFrom = (ARRIVAL_DOORS as readonly string[]).includes(value ?? '')
      ? (value as ArrivalDoor)
      : null;
  }

  /**
   * What the guest asked to arrive watching (stream arrival D4) — the two
   * words off the socket URL, validated here (a short name, a carrier), and
   * read ONLY by `Login.enterAsGuest`. Runtime only.
   */
  protected arrivalWatching: { program: string; carrier: ProgramCarrier } | null = null;
  public getArrivalWatching(): { program: string; carrier: ProgramCarrier } | null {
    return this.arrivalWatching;
  }
  public setArrivalWatching(value: { program: string; carrier: string } | null): void {
    const program = (value?.program ?? '').trim().toLowerCase();
    const carrier = (value?.carrier ?? '').trim().toLowerCase();
    this.arrivalWatching =
      /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])$/.test(program) &&
      (PROGRAM_CARRIERS as readonly string[]).includes(carrier)
        ? { program, carrier: carrier as ProgramCarrier }
        : null;
  }

  constructor(socketId: string, sessionId: string, user: User, grant: AccessToken | null = null) {
    super();

    this.socketId = socketId;
    this.sessionId = sessionId;
    this.user = user;
    this.grant = grant;
    this.connectedAt = new Date();
    this.lastInputAt = this.connectedAt;
  }

  /**
   * Convenience: owning user's `_id`. May be undefined for an unsaved
   * User (primarily relevant in tests). Host-internal accessor; external
   * callers go through `getUserId()`.
   */
  protected get userId(): string | undefined {
    return this.user._id;
  }
  public getUserId(): string | undefined { return this.userId; }

  /**
   * Stub for client messaging. Actual delivery runs through
   * Application.sendMessageToInteractive().
   */
  public send(message: unknown): void {
    console.debug(`Interactive.send(): Message to ${this.socketId}:`, message);
  }

  public getConnectionDuration(): number {
    return Date.now() - this.connectedAt.getTime();
  }

  /* ──────────────── the outbound message surface ─────────────── */

  /**
   * Deliver a `MessageFrame` to this connection's client — the
   * sensor-pipeline exit (a multiplexing `SensorMixin` host calls this
   * once per forwarding target). `frameId` is stamped per-Interactive
   * at send time from this object's own monotonic counter, which is
   * why the pair below is `@Final @Unshadowable`: the ordering
   * primitive must not be overridable or shadowable. A detached or
   * socket-less Interactive is a silent no-op. Ungated — sending a
   * frame to your own client is the trusted relationship every caller
   * already has by holding the Interactive.
   */
  @Final
  @Unshadowable
  public sendMessage(frame: MessageFrame): void {
    connectionLogic().sendMessage(this, frame);
  }

  /**
   * Envelope counterpart to {@link sendMessage} — the structured
   * server→client push, stamped from the same per-Interactive `frameId`
   * counter so one ordering primitive covers all wire traffic.
   */
  @Final
  @Unshadowable
  public sendEnvelope(template: EnvelopeTemplate): void {
    connectionLogic().sendEnvelope(this, template);
  }

  /* ─────────────────── connection routing ────────────────────── */

  /**
   * Route this connection to a new holder. Idempotent on the same
   * target. **Connection routing**, not character control — `target`
   * is deliberately the broad `HasInteractive` set (Login during
   * entry, Avatar during play). Ungated: the caller is the backend
   * connection layer (Login/entry handoff), which carries no module
   * stamp.
   */
  public transferTo(target: HasInteractive & Stuff): void {
    connectionLogic().transfer(this, target);
  }

  /**
   * Detach from the current holder (disconnect / cleanup;
   * {@link onDestruct} calls this). No-op when there's no holder.
   * Ungated — same trusted backend caller as {@link transferTo}.
   */
  public detach(): void {
    connectionLogic().detach(this);
  }

  /* ─────────────────── the card surface ──────────────────────── */
  // Ungated parity with the retired CardApi statics: card pushes are
  // server-side by construction (the wire cannot name a card), and the
  // one client-influenced entry keeps its `opens_card` gate on
  // `CardApi.open`.

  /** Push a card with no running command (arrangement resolver, prompts). */
  public pushCard(cardId: CardId, opts: CardOpenOptions = {}): string | null {
    return cardLogic().open(this, cardId, opts);
  }

  /** Bring a card forward and reset its window; re-resolve if static. */
  public touchCard(key: string, opts: CardOpenOptions = {}): boolean {
    return cardLogic().touchCard(this, key, opts);
  }

  /**
   * Pin / unpin, resolving `cardRef` by catalogue name first and
   * instance id second. `null` hands the decision back to the
   * catalogue's own default.
   */
  public setCardPinned(cardRef: string, pinned: boolean | null): boolean {
    return cardLogic().setPinned(this, cardRef, pinned);
  }

  /** Close one card, stating the reason. */
  public closeCard(instanceId: string, reason: CardCloseReason): boolean {
    return cardLogic().close(this, instanceId, reason);
  }

  /** The open cards — `client-card list`'s report. */
  public listCards(): CardListing[] {
    return cardLogic().list(this);
  }

  /**
   * ⭐ Change one card's shape or place — the `client-card` actions
   * (client-surface D8). Returns the refusal reason, or `refused: null`.
   */
  public arrangeCard(
    cardRef: string,
    action: CardArrangeAction,
    at?: CardPlacement,
  ): { refused: string | null; instanceId?: string } {
    return cardLogic().arrange(this, cardRef, action, at);
  }

  /**
   * ⭐⭐ Open exactly the cards an arrangement names — the SERVER
   * resolving a workspace, not the client replaying it.
   */
  public applyCardArrangement(
    cards: readonly ArrangementCard[],
    primaryFilter?: TerminalFilter,
  ): {
    opened: number;
    closed: number;
  } {
    return cardLogic().applyArrangement(this, cards, primaryFilter);
  }

  /**
   * ⭐ Show a view or channel in the primary terminal, or in a new terminal
   * card beside it (`cockpit terminal`, client-surface D6).
   */
  public showInTerminal(filter: TerminalFilter, beside: boolean): string | null {
    return cardLogic().showInTerminal(this, filter, beside);
  }

  /** Make another terminal card the primary; the refusal reason, or null. */
  public promoteTerminal(cardRef: string): string | null {
    return cardLogic().promoteTerminal(this, cardRef);
  }

  /**
   * ⭐ A prompt settled — close the card waiting on it, with reason
   * `answered` (the retired `unanswered` hold's guarantee).
   */
  public notifyPromptSettled(promptId: string): void {
    cardLogic().notifyPromptSettled(this, promptId);
  }

  /**
   * ⭐ How long this connection's cards last has changed — its holder's
   * `cards.*` settings, or who holds it. The next sweep looks at them.
   */
  public cardRulesChanged(): void {
    cardLogic().rulesChanged(this);
  }

  /** Drop every card (disconnect). No envelopes. */
  public cancelAllCards(): void {
    cardLogic().cancelAllForInteractive(this);
  }

  /* ─────────────────── the prompt surface ────────────────────── */
  // Ungated: a controller prompting its own player is the trusted
  // relationship, and the inbound handlers' caller is the backend
  // routing layer. Await-shaped — the promise settles when the player
  // answers (or the prompt is cancelled / times out).

  /** Tier-1 choice prompt. */
  public promptChoice<T extends string = string>(
    label: string,
    choices: PromptChoice[],
    opts?: ChoicePromptOpts<T>,
  ): Promise<T> {
    return promptLogic().choice(this, label, choices, opts);
  }

  /** Tier-1 yes/no confirm prompt. */
  public promptConfirm(
    label: string,
    defaultAnswer: 'yes' | 'no' = 'no',
    opts?: PromptOpts<boolean>,
  ): Promise<boolean> {
    return promptLogic().confirm(this, label, defaultAnswer, opts);
  }

  /** Tier-1 single-line text prompt. */
  public promptText(label: string, opts?: TextPromptOpts): Promise<string> {
    return promptLogic().text(this, label, opts);
  }

  /** Multiline body-composition prompt (markdown; forums/CMS/wiki). */
  public promptCompose(
    label: string,
    opts?: ComposePromptOpts,
  ): Promise<string> {
    return promptLogic().compose(this, label, opts);
  }

  /** Pick-one disambiguation over an MQL match set. */
  public promptMqlObject(
    label: string,
    matches: Stuff[],
    opts?: PromptOpts<Stuff | null>,
  ): Promise<Stuff | null> {
    return promptLogic().mqlObject(this, label, matches, opts);
  }

  /** Pick-many selection over an MQL match set. */
  public promptMqlMany(
    label: string,
    matches: Stuff[],
    opts?: MqlManyPromptOpts,
  ): Promise<Stuff[]> {
    return promptLogic().mqlMany(this, label, matches, opts);
  }

  /** Route a `prompt-response` wire message (inbound layer). */
  public handlePromptResponse(payload: {
    promptId: string;
    response: string;
  }): void {
    promptLogic().handleResponse(this, payload);
  }

  /** Route a `prompt-cancel` wire message (inbound layer). */
  public handlePromptCancel(payload: { promptId: string }): void {
    promptLogic().handleCancel(this, payload);
  }

  /**
   * Server-side wholesale cancel — every prompt held here. Returns the
   * count cancelled (`prompt cancel` verb; disconnect teardown).
   */
  public cancelPrompts(reason: 'cancelled' | 'host-disconnected'): number {
    return promptLogic().cancelAll(this, reason);
  }

  /**
   * Is `promptId` still awaiting an answer? The read behind the
   * `unanswered` card hold — absence IS the answer.
   */
  public hasPendingPrompt(promptId: string): boolean {
    return promptLogic().isPending(this, promptId);
  }

  /* ──────────────── the subscription surface ─────────────── */

  /**
   * ⭐ Open `subscriptionId` to the source at `source` (a template path)
   * with `params` — the one subscription protocol (navigation-server D1).
   * Answers the snapshot, or `null` when it was refused (the error is
   * already on the wire). Synchronous when the source stands and answers
   * synchronously (a live card's open); a promise otherwise.
   */
  public subscribe(
    subscriptionId: string,
    source: string,
    params?: unknown,
    opts?: SubscriptionOpenOptions,
  ): unknown | null | Promise<unknown | null> {
    return subscriptionRegistry().open(this, subscriptionId, source, params, opts ?? {});
  }

  /** Is `subscriptionId` open on this session? */
  public hasSubscription(subscriptionId: string): boolean {
    return subscriptionRegistry().has(this, subscriptionId);
  }

  /** Close one live subscription, whatever its source (the `unsubscribe` wire). */
  public cancelSubscription(subscriptionId: string): void {
    subscriptionRegistry().close(this, subscriptionId);
  }

  /** Close every live subscription (disconnect). */
  public cancelAllSubscriptions(): void {
    subscriptionRegistry().closeAll(this);
  }

  /**
   * ⭐ The client says this subscription is not on screen (crowded-rooms
   * D4): nothing is sent, and its source may stop computing, until
   * {@link resumeSubscription}. The `subscription-pause` wire. Unknown ids
   * are a skip.
   */
  public pauseSubscription(subscriptionId: string): void {
    subscriptionRegistry().pause(this, subscriptionId);
  }

  /** ⭐ On screen again: one fresh result at `rev` 0, then deltas (`subscription-resume`). */
  public resumeSubscription(subscriptionId: string): void {
    void subscriptionRegistry().resume(this, subscriptionId);
  }

  /** Is this subscription paused? */
  public isSubscriptionPaused(subscriptionId: string): boolean {
    return subscriptionRegistry().isPaused(this, subscriptionId);
  }

  /**
   * Re-resolve every MQL subscription this Interactive holds — the sandbox
   * crossing calls this after moving a socket between bodies, so the
   * client's cards re-render for the body it now drives.
   */
  public refreshMqlSubscriptions(): void {
    // A poke with the body it now drives: the MQL source re-resolves this
    // session's subscriptions for it.
    const body = this.getHolder();
    if (body !== null) subscriptionRegistry().poke(SUBSCRIPTION_SOURCES.mql, body, undefined);
  }

  /* ─────────────────── the reaction surface ──────────────────── */

  /** Register the normal per-player reaction sink (on connect). */
  public registerReactions(): void {
    reactionRegistry().registerInteractive(this);
  }

  /** Disconnect cleanup (mirrors the MQL-subscription sweep). */
  public cancelAllReactions(): void {
    reactionRegistry().cancelAllForInteractive(this);
  }

  /** The most-recent reactable act delivered here (default selector). */
  public lastDeliveredAct(): string | null {
    return reactionRegistry().lastDeliveredActFor(this);
  }

  /**
   * Record that a reactable-act frame was delivered, keying its gutter
   * `frameId` → the act's `commandId` so `react --msg <n>` resolves
   * server-side. Bounded ring.
   */
  public noteDeliveredFrame(frameId: number, commandId: string): void {
    reactionRegistry().noteDeliveredFrame(this, frameId, commandId);
  }

  /** The gutter number this screen shows for `commandId`, or null when it shows none (the pin listing). */
  public gutterNumberOf(commandId: string): number | null {
    return reactionRegistry().gutterNumberOf(this, commandId);
  }

  /** Resolve a gutter number to a `commandId`. */
  public resolveGutter(frameId: number): string | null {
    return reactionRegistry().resolveGutter(this, frameId);
  }

  /**
   * Tear down all per-Interactive substrate state on disconnect: live
   * subscriptions (MQL + forum), reaction streams, and pending prompts.
   * This is the one home for the per-Interactive teardown list — each
   * subsystem's `cancelAllForInteractive` is invoked from here rather
   * than enumerated at the network boundary (Application).
   *
   * Called by `Application.handleUserDisconnect` BEFORE the Interactive
   * is removed, so any final substrate-side delivery still has a live
   * Interactive to address. Prompts reject last (`host-disconnected`)
   * so a controller's catch block can react while the Interactive is
   * still around.
   */
  public teardownSubstrateState(): void {
    this.cancelAllSubscriptions();
    this.cancelAllCards();
    this.cancelAllReactions();
    this.cancelPrompts('host-disconnected');
  }

  public onDestruct(): void {
    this.detach();
    // ⚠ This call was MISSING, and the three Interactive-keyed
    // registries rely on it.
    //
    // `SubscriptionRegistry` (and the MQL and forum sources behind it) and
    // `ReactionRegistry` are all keyed by a live `Interactive`. They are
    // indexes, not references — they do not own their keys, and
    // `Interactive` must not grow a back-ref to them — so no `lifetime`
    // declaration is the right answer for any of the three. What they
    // DO need is for a destructed key to be swept, and
    // `teardownSubstrateState` is the sweep. It was wired to the
    // disconnect path only, so an `Interactive` that was destructed
    // without disconnecting first left three registry entries behind
    // pointing at a dead key.
    //
    // Idempotent (each `cancelAllFor*` is a no-op on an unknown
    // Interactive), so the disconnect path calling it first costs
    // nothing.
    this.teardownSubstrateState();
    super.onDestruct();
  }

  public toString(): string {
    const holderInfo = this.holder
      ? ` holder=${this.holder.getPresentation()}`
      : '';
    return `[Interactive socketId=${this.socketId} userId=${this.getUserId() ?? '(unsaved)'}${holderInfo}]`;
  }
}
