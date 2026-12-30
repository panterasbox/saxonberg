/**
 * HasInteractiveMixin — **a human may be on the other side of this**.
 *
 * The connection set and nothing else: which `Interactive` objects are
 * driving this host, the feed-routing table its frames are stamped with,
 * the witness hooks that fire as they come and go,
 * the residency veto that says a session holder is never culled, the
 * derived presence status, and the portrait of the account behind the
 * socket.
 *
 * ⭐⭐ This mixin knows **no UI vocabulary at all**, and that is the
 * deliverable of the split it came out of. It used to be 1,168 lines
 * holding six concerns; what a connection is, what a client-state
 * mechanism is, and what *our* client's words are were three different
 * questions answered in one file, so there was no sentence anyone
 * could write about what a second client would have to implement.
 *
 * The tower, outermost first:
 *
 *   `SaxonbergClientMixin` → `ClientStateMixin` → `HasInteractiveMixin`
 *      our client's words      the mechanism         a human is here
 *
 * Composed by `Avatar` (the whole family inherits it identically) and
 * by `Login`. ⭐ `Login` is the proof this is not avatar plumbing: it
 * is an `Idea`, not a body, and it has a human on the other side.
 *
 * Use `MixinApi.isHasInteractive(obj)` to narrow — and narrow to the
 * mixin you actually need: a reader of `cockpit.*` wants
 * `isSaxonbergClient`, a reader of arbitrary client state wants
 * `isClientState`, and only *is somebody connected?* wants this one.
 */

import type { MixinConstructor } from '../mixin';
import type { CommandContributions } from '../../api/command';
import type { VetoResult } from '../errors';
import type { EvictionContext, Stuff } from '../stuff/Stuff';
import type Interactive from '../../platform/idea/Interactive';
import { ShellApi } from '../../api/shell';
import { StuffApi } from '../../api/stuff';
import { TrackedApi } from '../../api/tracked';
import type { EnvelopeTemplate, MessageFrame, PresenceStatus, RoutingRule } from '@saxonberg/types';
// eslint-disable-next-line no-restricted-imports -- the F2 object face: a session holder's presenceStatus() forwards into the presence logic singleton exactly as the api/social facade does (the Combustible/Energized precedent)
import { PresenceLogic } from '../../platform/idea/api/PresenceLogic';
import { AccountLink } from '../identity/AccountLink';


/**
 * Public shape provided by HasInteractiveMixin.
 *
 * Witness hooks (optional methods) — fire from `ConnectionApi`:
 *   - `onLinkdead()` — the presence transition, when the connection
 *     count drops to 0.
 *
 * ⚠ `onConnectionDetached()` / `onLinkRestored()` were declared here and
 * implemented by NOBODY (controllers-are-io D7a, `lint:duck-typing`'s dead
 * names): deleted rather than kept as branches that could never run. A
 * holder that needs one adds it with its first implementer.
 */
export interface HasInteractive {
  /**
   * Read-only view of the connected `Interactive` set. To mutate, use
   * `addInteractive` / `removeInteractive`.
   */
  getInteractives(): ReadonlySet<Interactive>;

  /** Add an Interactive connection. */
  addInteractive(interactive: Interactive): void;

  /** Remove an Interactive connection. Returns true iff it was present. */
  removeInteractive(interactive: Interactive): boolean;

  /** Membership test. */
  hasInteractive(interactive: Interactive): boolean;

  /** Drop every connection in one call. Used during destruct. */
  clearInteractives(): void;

  /** True iff at least one Interactive is connected. */
  isConnected(): boolean;

  /**
   * ⭐ Is a person at one of its connections, able to read what is said to it
   * now ({@link Interactive.isAttended})? An agent on an access token keeps a
   * holder connected while its person is out: what only the agent was sent,
   * nobody has heard or read. The one question for that.
   */
  isAttended(): boolean;

  /** True iff no Interactives are connected. MUD-style alias for `!isConnected()`. */
  isLinkdead(): boolean;

  /**
   * Is a person behind this body, now or coming back? Connected, or a body whose
   * session is still open while its connection is down.
   */
  hasLiveSession(): boolean;

  /**
   * The country this holder's person is connecting from — a display name,
   * broadly readable — or `undefined` when nobody is on the line or it did
   * not resolve (localhost, a private address). Country only: the raw
   * address never leaves the connection layer.
   */
  getConnectionCountry(): string | undefined;

  /** Fired when the connection count drops to zero. */
  onLinkdead?(): void;

  /** Send a message to every connection this holder has (P30). */
  sendMessage(message: unknown): void;

  /**
   * This holder's feed-routing table: where each frame it is told lands
   * on the client. Empty unless the holder keeps one (H3: `Login` keeps
   * none, a played body reads its own). The catch-all is never stored
   * here — the evaluator appends it, so every frame lands somewhere.
   */
  getRoutingRules(): readonly RoutingRule[];

  /**
   * Resolve the display portrait URL for this connected identity.
   * Chain: the `identity.portrait` setting (empty on a Login, value-
   * or-unset on an Avatar) -> the connected account's Google photo ->
   * empty (the client renders a generated placeholder). Lives here, on
   * the connection layer, so the portrait is available from the moment
   * of connection — on a `Login` (start screen / character-select) as
   * well as an in-world `Avatar`.
   */
  getPortraitUrl(): Promise<string>;

  /**
   * Derived session-liveness for this holder, in display-precedence
   * order (`reconnecting` > `engaged` > `idle` > `active`).
   */
  presenceStatus(): PresenceStatus;
}

// mixin-order: outside SensorMixin -- handleMessage, handleEnvelope: the socket's delivery replaces the sensor's no-op hooks (sweep-2 D56)
export function HasInteractiveMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class HasInteractiveMixin extends Base {
    static _mixinName: string = 'HasInteractiveMixin';

    /**
     * ⭐⭐ `prompt` — **a prompt is addressed to a CONNECTION**, so
     * whoever has a human on the other side is who can clear it.
     *
     * ⚠⚠ The view and `PromptController` shipped and nothing named the
     * file, so a player with a stuck question had no way to dismiss it:
     * `prompt cancel` answered *"I don't understand 'prompt'"*, which is
     * the worst place in the game for a dead verb — the one moment the
     * player is already blocked. The view's only validator is
     * `requiresHasInteractive`, i.e. exactly this mixin, so the
     * affordance and the gate agree by construction and no guard
     * re-narrows anything.
     *
     * ⭐ `Login` composes this too, and that is RIGHT, not collateral:
     * the enroll machine's questions are prompts on a connection with a
     * human behind it, and `Login` already carries its own
     * contributions static one tier up
     * (`platform/idea/Login.ts:130`). The precedent for conferring at
     * the connection tier is `SaxonbergClientMixin`'s `cockpit`
     * (`lib/connection/SaxonbergClient.ts:598-602`); the behavioural
     * analogue is `lib/activity/Engaged.ts:111` conferring `cancel`.
     *
     * Not `SaxonbergClientMixin` — that tier holds OUR client's
     * vocabulary, and a prompt is a connection fact any client has.
     */
    static commandContributions: CommandContributions = {
      self: ['platform/cmd/system/prompt.yaml'],
      inventory: [],
      environment: [],
      peers: [],
    };

    /**
     * Residency veto: a session holder (Avatar / Login) is never culled
     * by the self-eviction sweep — its lifecycle is owned by connection
     * teardown. Unconditional (does not chain `super`).
     */
    public canEvict(_context: EvictionContext): VetoResult {
      return { ok: false, reason: 'interactive session holder' };
    }

    /**
     * Connected Interactives. Host-internal storage; external consumers
     * use `addInteractive` / `removeInteractive` / `getInteractives()`.
     * ⭐ Each write reports this holder (`TrackedApi.touch`): who is online and
     * where they stand are tracked from it (`PlayerLogic.ONLINE`, `ConnectionLogic.OCCUPIED`).
     */
    protected interactives: Set<Interactive> = new Set();
    public getInteractives(): ReadonlySet<Interactive> {
      return this.interactives;
    }

    public addInteractive(interactive: Interactive): void {
      this.interactives.add(interactive);
      TrackedApi.touch(this as unknown as Stuff);
    }

    public removeInteractive(interactive: Interactive): boolean {
      const was = this.interactives.delete(interactive);
      TrackedApi.touch(this as unknown as Stuff);
      return was;
    }

    public hasInteractive(interactive: Interactive): boolean {
      return this.interactives.has(interactive);
    }

    /** Drop every connection in one call. Used during destruct. */
    public clearInteractives(): void {
      this.interactives.clear();
      TrackedApi.touch(this as unknown as Stuff);
    }

    public isConnected(): boolean {
      return this.interactives.size > 0;
    }

    public isAttended(): boolean {
      return [...this.interactives].some((i) => i.isAttended());
    }

    public isLinkdead(): boolean {
      return !this.isConnected();
    }

    public hasLiveSession(): boolean {
      return this.isConnected();
    }

    /** See the interface docstring. */
    public getConnectionCountry(): string | undefined {
      const [first] = this.getInteractives();
      return first?.getOrigin()?.country ?? undefined;
    }

    /**
     * Send a message to every connected Interactive (broadcast) — every
     * connection, as it always was (P30).
     */
    public sendMessage(message: unknown): void {
      for (const interactive of this.interactives) {
        interactive.send(message);
      }
    }

    /**
     * The sensor's delivery, for a holder with a human behind it: every
     * frame it is told goes to each of its connections, as it is — no feed
     * is stamped here (a played body stamps its own routing; a `Login`'s
     * frames carry none, as they never did).
     */
    protected handleMessage(frame: MessageFrame): void {
      for (const interactive of this.interactives) {
        interactive.sendMessage(frame);
      }
    }

    /** The sensor's envelope delivery: each connection gets the envelope. */
    protected handleEnvelope(envelope: EnvelopeTemplate): void {
      for (const interactive of this.interactives) {
        interactive.sendEnvelope(envelope);
      }
    }

    /**
     * The routing table (H3): a holder that keeps none answers empty, and
     * the evaluator's catch-all still lands every frame.
     */
    public getRoutingRules(): readonly RoutingRule[] {
      return [];
    }

    /**
     * Empty `portraitUrl` sentinel — "no image; client renders a
     * generated placeholder" (initials/icon from the name). We don't
     * mint a fake asset URL server-side; the empty string is the
     * honest "default" the client interprets.
     */
    static DEFAULT_PORTRAIT = '';

    public async getPortraitUrl(): Promise<string> {
      // 1. The per-character setting (Persona-declared).
      //    `ShellApi.resolveSetting` returns '' (the schema default)
      //    when unset on an Avatar, and `undefined` on a Login that has
      //    no such setting — both fall through. No per-layer override
      //    needed.
      const set = ShellApi.resolveSetting<string>(
        this as unknown as Parameters<typeof ShellApi.resolveSetting>[0],
        'identity.portrait',
      );
      if (set) return set;

      // 2. The connected account's Google photo. Any interactive will
      //    do — they all belong to the same user.
      for (const interactive of this.interactives) {
        const userId = interactive.getUser()._id;
        if (!userId) continue;
        const [google] = await AccountLink.forUser(userId, 'google');
        if (google?.avatarUrl) return google.avatarUrl;
        break;
      }

      // 3. No image — client generates a placeholder.
      return HasInteractiveMixin.DEFAULT_PORTRAIT;
    }

    /**
     * Derived session-liveness for this holder, in display-precedence
     * order (`reconnecting` > `engaged` > `idle` > `active`) — computed
     * on read against the `social.idleAfter` AppSetting; no stored idle
     * state (the F2 object face). Boundary-exempt: a roster row is
     * composed for viewers across circle boundaries, and the interior
     * read rides the logic's own aperture.
     */
    public presenceStatus(): PresenceStatus {
      return hasInteractivePresenceLogic().statusOf(this as never);
    }
  };
}

/** Resolve the HMR-able PresenceLogic singleton (the liveness derive). */
function hasInteractivePresenceLogic(): PresenceLogic {
  return StuffApi.singletonSync(
    '/platform/idea/api/presence',
    () => new PresenceLogic(),
  );
}
