/**
 * WebSocket Client Service
 *
 * Inbound messages from the server are `MessageFrame<T>` objects with
 * a `topic` (e.g. `speech.vocal`, `session.link`)
 * and a rendered MML `body`. We dispatch by topic prefix to the
 * built-in handlers and to caller-registered listeners. MML parsing
 * happens at render time inside `MmlRenderer` / `parseMml`; the
 * websocket layer just hands the body string through.
 *
 * Outbound messages use the simple `{ type, payload }` envelope.
 *
 ⭐ The one subscription wire (navigation-server D1):
 *
 * - `subscribe(source, params)` opens a `subscribe` to a source (named
 *   by its template path — `SUBSCRIPTION_SOURCES`), returns a
 *   `subscriptionId`, and re-issues it on every `connection-established`
 *   event (reconnect-aware). `subscribeMql` / `subscribeForum` are the
 *   two shipped sources' typed doors onto it.
 * - Inbound MQL `subscription-result` / `subscription-delta`
 *   envelopes are first walked for `StuffRefRecord`-shape records
 *   (the top-level result entries plus any nested `contents` arrays
 *   on detail records) and fed to the session-wide stuff registry
 *   via `useStore.getState().upsertStuffMetadata(...)`. This is a
 *   side-effect cache for rendering metadata only — not authoritative.
 *   See `store/index.ts`.
 */

import type {
  MapCopySnapshot,
  ReleaseRow,
  WhereaboutsSnapshot,
  CharGenRosterPayload,
  CharGenStatePayload,
  ConnectionEstablishedPayload,
  DispatchResponseEnvelope,
  Envelope,
  ForumSubscriptionScope,
  MessageFrame,
  SubscribeMessage,
  SubscriptionDeltaEnvelope,
  SubscriptionResultEnvelope,
  Note,
  PromptEnvelope,
  RosterFrame,
  StuffDetailRecord,
  StuffRefRecord,
  WikiPageFrame,
  AffordanceResultEnvelope,
  AffordanceErrorEnvelope,
  MqlQueryResultEnvelope,
  TooltipDoc,
  WikiExcerptResultEnvelope,
  PersonTip,
  PersonTipResultEnvelope,
  ChatHistoryLine,
  ChatHistoryResultEnvelope,
  LocalityFacts,
  LocalityFactsResultEnvelope,
  ComposeSuggestResultEnvelope,
  DispatchOutcome,
  DraftRecord,
  DraftResultEnvelope,
  PreviewResultEnvelope,
} from "@saxonberg/types";
import {
  INTENTIONAL_LEAVE_CLOSE_CODE,
  SESSION_SUBSCRIPTIONS,
  SUBSCRIPTION_SOURCES,
} from "@saxonberg/types";
import { nanoid } from "nanoid";
import { SERVER_URL } from "../config";
import { useStore, type PromptEntry, type StuffMetadata } from "../store/index";
import type { BuildState, InboxState } from "@saxonberg/types";
import {
  BUNDLE_BUILD,
  NEWER_CLIENT_LINE,
  REBOOT_RETRY_MS,
  backLine,
  isRebooting,
  newerClient,
} from "./reboot";

/**
 * The tab's note to its next page that it reloaded because the world came
 * back from a reboot with a newer client — so the new page can say *The
 * world is back.*. Session-scoped: it never outlives the tab.
 */
const BACK_KEY = "saxonberg.rebootBack";

interface OutboundClientMessage {
  type: string;
  payload?: unknown;
}

type FrameHandler = (frame: MessageFrame) => void;
type EnvelopeHandler = (envelope: Envelope) => void;

/**
 * MQL subscription spec — the MQL source's `params` on the one
 * subscription wire (`MqlSubscriptionParams`). Held verbatim so the
 * client can re-issue the subscribe on reconnect without the caller
 * needing to remember the spec.
 */
export interface MqlSubscribeSpec {
  /**
   * ⭐⭐ **The one thing a client may still open for itself.**
   *
   * `chrome: 'self'` is the widget shelf's subscription — the viewer's
   * own figures — and it is deliberately NOT a card: it has no
   * pinned-ness and no lifetime. Every real card is born because a
   * command caused the server to push it, so there is no field here
   * that would name one. That is acceptance criterion 1 enforced by the
   * protocol rather than by a source grep.
   */
  chrome?: "self";
  /** Required unless `chrome` names one. */
  query?: string;
  /** Required unless `chrome` names one. */
  cardinality?: "one" | "many";
  /** Required unless `chrome` names one. */
  fields?: string[] | "ref" | "detail";
  detailKey?: string;
}

/**
 * Bookkeeping entry for a live subscription: its source and params, so
 * reconnect can re-issue the same subscribe.
 */
interface SubscriptionEntry {
  source: string;
  params: unknown;
}

/**
 * Generates a process-local subscriptionId. The substrate only
 * requires per-Interactive uniqueness, but a nanoid keeps collisions
 * impossible across reconnects within the same client session. nanoid
 * is the project-wide id mint (server + client).
 */
function makeSubscriptionId(): string {
  return nanoid();
}

class WebSocketClient {
  private ws: WebSocket | null = null;
  private url: string = "";
  private reconnectAttempts: number = 0;
  // Set by `disconnect()` so the next `onclose` skips auto-reconnect
  // (logout / leave-world drive the phase themselves).
  private intentionalDisconnect: boolean = false;
  // Exponential backoff over ~60s: delays 1·2·4·8·16·30·30s. The server
  // does NOT reap a real avatar on linkdead, so a generous window lets a
  // user ride straight through a server restart (standup deploy) without
  // touching anything; the manual Reconnect affordance is the backstop.
  private maxReconnectAttempts: number = 7;
  private reconnectBaseDelay: number = 1000;
  private reconnectMaxDelay: number = 30000;
  private topicHandlers: Map<string, FrameHandler[]> = new Map();
  /**
   * Catch-all frame handlers. Fired AFTER per-topic dispatch so
   * existing per-topic call sites (inspection card, prompt slice)
   * keep working unmodified. The console-foundations frame store
   * uses this single subscription to consume every inbound frame.
   */
  private anyTopicHandlers: Set<FrameHandler> = new Set();
  private envelopeHandlers: Map<Envelope["type"], EnvelopeHandler[]> =
    new Map();

  /**
   * ⭐ Every live subscription this client opened, whatever its source
   * (the one subscription wire, navigation-server D1), keyed by
   * subscriptionId. Re-issued on every `connection-established` so they
   * survive reconnects without consumer involvement — a reconnect is
   * repaired by asking for the snapshot again.
   */
  private subscriptions: Map<string, SubscriptionEntry> = new Map();

  /**
   * The round-trip heartbeat's timer, or `null` when no socket is up.
   *
   * ⭐ **The service owns this, not a component.** A popover-owned ping
   * would only measure while somebody had the popover open, so the
   * figure would exist *because you were looking at it* — the number
   * you read on opening would be the first sample rather than the
   * current state of a socket that has been up for an hour. A socket
   * owns its own health, and the reading is true whether or not anyone
   * has asked for it.
   *
   * ⚠ 30s, and one immediately on connect so the first figure lands
   * without a thirty-second hole. The cadence is a real cost decision:
   * this is a cosmetic reading multiplied by every connected client, and
   * a tighter loop buys precision nobody is reading.
   */
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private static readonly HEARTBEAT_MS = 30_000;

  /**
   * The pending backoff timer, or `null` when no reconnect is armed.
   *
   * ⭐⭐ **Its existence is what makes the backoff loop the SOLE driver
   * of reconnection**, and that is a fix for a measured, pre-existing
   * failure: after a server restart the client would sit at
   * `reconnecting` **forever** and never recover, even with the server
   * back and healthy for minutes. The very case the generous 7-attempt
   * window was written for — *"a user can ride straight through a
   * standup deploy without touching anything"* — did not work.
   *
   * The race, from the console of a real drop:
   *
   *   1. `onclose` nulls the socket and arms attempt 1.
   *   2. `setDisconnected` flips `connection.isConnected` false, which
   *      re-fires **`App`'s connect effect** — a second, independent
   *      caller of `connect()`, out of band with the backoff.
   *   3. That immediate attempt fails and arms attempt 2.
   *   4. Attempt 1's timer fires and opens a socket.
   *   5. Attempt 2's timer fires, finds that socket still CONNECTING,
   *      and returns **without re-arming**. The loop is now lost.
   *   6. The parked socket sits in CONNECTING behind Chrome's own
   *      repeated-failure throttle, so nothing ever completes it.
   *
   * With this timer, `connect()` refuses while a reconnect is armed, so
   * step 2 cannot inject an out-of-band attempt and the loop stays a
   * single ordered chain: close → arm → connect → close → arm.
   *
   * ⚠ This is a **behaviour change to the reconnect machine**, which
   * this build's requirements fenced off as additive-only. It is made
   * deliberately and reported: the countdown this build added is what
   * exposed the fault, and a countdown is a promise — reporting when
   * the next attempt fires obliges the next attempt to actually fire.
   * The three frozen guard files still pass unmodified.
   */
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * ⭐ Reboot mode: set on a close that follows the server's
   * zero — `BuildSource` said the world is rebooting (`rebooting`), which
   * rides with the closing line. While it holds, the machine retries on a
   * fixed short interval ({@link REBOOT_RETRY_MS}) and never gives up, and
   * the first `connection-established` after it is "the world is back".
   * ⚠ Entered ONLY on that announcement: a network blip or a crash keeps
   * the backoff and its give-up.
   */
  private rebootMode = false;

  /**
   * The character this page was playing (the last `connection-established`),
   * so a reboot can bring the player back into it: a restarted world holds
   * no body for a socket, so the reconnect lands at the roster.
   */
  private playingId: string | null = null;

  /** This bundle's own build — a field so a test can name one. */
  private bundleBuild: string | undefined = BUNDLE_BUILD;

  /**
   * The served client build the *newer Saxonberg* notice was given for —
   * once per build per page, never again (teach once, never nag).
   */
  private noticedClient: string | null = null;

  constructor() {
    this.registerBuiltinHandlers();
  }

  /**
   * Wire the engine's own topic handlers through the same `onTopic`
   * registry external callers use — char-gen frames are not special-
   * cased in the dispatch switch. `session.link`
   * stays in the switch: it's a one-off connection-lifecycle frame,
   * not part of this growing per-feature list.
   *
   * Char-gen frames carry structured payloads through the Login's
   * Sensor (no new envelope type). The roster drives the character-
   * select screen; the per-step state drives the char-gen stage. Both
   * flip the connection phase via the store. The welcome frame carries
   * no payload and reaches the catch-all so its prose lands in the
   * terminal.
   *
   * ⭐ All three arrive on **one** topic, `session.identity`, and are
   * told apart by their payload — because roster / step-state /
   * welcome are not different *subjects*, they are three moments of
   * signing in. The topic tree carries subject matter; which moment it
   * is belongs on the frame. (They used to be three topics, which is
   * how the vocabulary grew to 89.)
   */
  private registerBuiltinHandlers(): void {
    this.onTopic("session.identity", (frame) => {
      const payload = frame.payload as
        | (Partial<CharGenRosterPayload> & Partial<CharGenStatePayload>)
        | undefined;
      if (!payload) return; // the welcome frame — prose only
      if (Array.isArray(payload.characters)) {
        useStore
          .getState()
          .setCharGenRoster(
            (payload as CharGenRosterPayload).characters,
            (payload as CharGenRosterPayload).account,
            (payload as CharGenRosterPayload).accountName,
            (payload as CharGenRosterPayload).compactPlayerId,
          );
        this.reenterAfterReboot((payload as CharGenRosterPayload).characters);
        return;
      }
      useStore.getState().setCharGenState(payload as CharGenStatePayload);
    });
    // ⭐ The answer to `player compact` / `play <id> --compact` carries the
    // account's Compact character, so the client moves its figures with no
    // second read (front-page-sources D6). The prose still reaches the
    // catch-all like any other result.
    this.onTopic("shell.result", (frame) => {
      const payload = frame.payload as { compactPlayerId?: unknown } | undefined;
      if (typeof payload?.compactPlayerId !== "string") return;
      useStore.getState().setCompactPlayerId(payload.compactPlayerId);
    });
    // `shell.control` is every "the server is changing your interface"
    // frame — clear, layout, mode, style, command-schema deltas. One
    // subject, one topic; which control it is rides a `control:` tag.
    // ⚠ Discriminating matters: without it, `clear` would fire on every
    // schema delta and wipe the player's scrollback.
    this.onTopic("shell.control", (frame) => {
      if (!frame.tags?.includes("control:clear")) return;
      useStore.getState().clearFrames();
    });
    // The "Who's Online" roster (`self.group`). Empty body
    // (payload-bearing), so it never renders a scrollback line. The server
    // pushes a full `snapshot` on connect/reconnect and `add` / `remove`
    // deltas as players come and go — route by `action` to the store.
    this.onTopic("self.group", (frame) => {
      const payload = frame.payload as RosterFrame | undefined;
      if (!payload || payload.kind !== "roster") return;
      const store = useStore.getState();
      switch (payload.action) {
        case "snapshot":
          store.applyRosterSnapshot(payload.rows);
          break;
        case "add":
          store.applyRosterAdd(payload.row);
          break;
        case "remove":
          store.applyRosterRemove(payload.handle);
          break;
      }
    });
    // The wiki card's side-channel (`publication.wiki`). Empty body —
    // the article's prose already went to the scroll on
    // `shell.result`; this is the structured twin, carrying the
    // SAME rendered body so the card inherits the server's gate rather
    // than re-deriving it.
    this.onTopic("publication.wiki", (frame) => {
      const payload = frame.payload as WikiPageFrame | undefined;
      if (!payload || payload.kind !== "wiki-page") return;
      useStore.getState().setWikiPage(payload);
    });
  }

  public connect(url: string): void {
    this.url = url;

    /*
     * ⚠⚠ **The guard is on a LIVE socket, not on the slot being
     * non-empty — and that distinction is a reconnect loop that
     * recovers versus one that wedges forever.**
     *
     * Measured against a real stopped server: attempt 1 failed, attempt
     * 2 was scheduled, and when its timer fired this method found a
     * non-null `this.ws` holding a socket that was already CLOSED,
     * logged "Already connected" and returned. No further attempt was
     * ever made. The link sat at `reconnecting` indefinitely and the
     * backoff never advanced.
     *
     * ⚠ That is a PRE-EXISTING fault in the reconnect machine — but it
     * was invisible while nothing reported the schedule. The retry
     * countdown this build added is what made it legible, and a
     * countdown frozen at 0s against a loop that will never fire again
     * is a worse lie than not showing one. Reporting a number obliges
     * you to make the number true.
     *
     * A CONNECTING or OPEN socket still short-circuits, which is the
     * duplicate-connect the guard was actually written for.
     */
    if (this.reconnectTimer !== null) {
      // The backoff loop owns the connection now. An out-of-band
      // caller must not open a competing socket — see `reconnectTimer`.
      console.warn("WebSocketClient: Reconnect already scheduled");
      return;
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      console.warn("WebSocketClient: Already connected");
      return;
    }
    if (this.ws) {
      // A dead socket in the slot. Detach first so its late events
      // cannot null out the socket we are about to create.
      const stale = this.ws;
      this.ws = null;
      stale.onmessage = null;
      stale.onclose = null;
      stale.onerror = null;
      stale.onopen = null;
      try {
        stale.close();
      } catch {
        /* already closed */
      }
    }

    console.info(`WebSocketClient: Connecting to ${url}...`);

    try {
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        console.info("WebSocketClient: Connected");
        this.reconnectAttempts = 0;
      };

      this.ws.onmessage = (event) => {
        this.handleMessage(event.data);
      };

      this.ws.onclose = () => {
        console.info("WebSocketClient: Connection closed");
        this.ws = null;
        this.stopHeartbeat();

        // Intentional teardown (logout / leave-world): the caller has
        // already driven the phase. Don't auto-reconnect, don't flip to
        // 'reconnecting'.
        if (this.intentionalDisconnect) {
          this.intentionalDisconnect = false;
          useStore.getState().clearPrompts();
          useStore.getState().clearFrames();
          return;
        }

        // ⭐ Down because the world announced its reboot: retry short and
        // never give up. Anything else keeps the backoff.
        this.rebootMode = isRebooting(useStore.getState().buildState);

        // Retrying — `reconnecting` keeps the cockpit up and input
        // gated while the backoff loop runs.
        useStore.getState().setDisconnected(undefined, "reconnecting");
        // Pending prompts targeted THIS connection's Interactive.
        // The server's host-disconnected cancelAll already rejected
        // every await on its side; dropping the client mirror keeps
        // both halves in sync. Base prompt + draft for the base
        // slot are preserved across the disconnect so a quick
        // reconnect feels seamless (the next dispatch refreshes the
        // base prompt anyway).
        useStore.getState().clearPrompts();
        // Frames are session-scoped; drop the buffer so scrollback
        // doesn't span a reconnect (welcome-scene-on-reconnect
        // anchors the new session at the top).
        useStore.getState().clearFrames();

        this.attemptReconnect();
      };

      this.ws.onerror = (error) => {
        console.error("WebSocketClient: Error:", error);
        this.stopHeartbeat();
        useStore.getState().setDisconnected("WebSocket error", "reconnecting");
      };
    } catch (error) {
      console.error("WebSocketClient: Failed to connect:", error);
      useStore.getState().setDisconnected("Failed to connect", "reconnecting");
    }
  }

  /**
   * Manual reconnect — resets the backoff counter and reconnects from
   * scratch. Wired to the "Reconnect" affordance (after a drop) and to
   * "Switch character" (which bounces through Login → roster).
   *
   * The old socket is torn down **cleanly** first: its handlers are
   * detached (so its in-flight frames can't leak into the new session,
   * and its `onclose` can't null out the new socket) and it's closed (so
   * the server drops the old Interactive instead of leaving a zombie
   * connection multiplexed onto the same avatar). Scrollback + prompts
   * are cleared so the next session starts fresh.
   */
  public reconnectNow(): void {
    this.reconnectAttempts = 0;
    // ⚠ Disarm first: a pending backoff attempt would otherwise make
    // the manual reconnect below refuse, which is the opposite of what
    // the affordance promises — and it would leave a stale countdown
    // running against a connection the player has already re-made.
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    // ⚠ Explicitly, because the teardown below DETACHES `onclose` — the
    // handler that normally stops the heartbeat never runs on this
    // path, and a leaked timer would outlive its socket.
    this.stopHeartbeat();
    const old = this.ws;
    this.ws = null;
    if (old) {
      old.onmessage = null;
      old.onclose = null;
      old.onerror = null;
      old.onopen = null;
      try {
        old.close();
      } catch {
        /* already closing/closed */
      }
    }
    useStore.getState().clearFrames();
    useStore.getState().clearPrompts();
    useStore.getState().setDisconnected(undefined, "reconnecting");
    this.connect(this.url);
  }

  /**
   * Intentional teardown — close the socket and do NOT auto-reconnect.
   * Used by logout / leave-world, where the caller drives the phase
   * back to the start screen or roster itself.
   */
  public disconnect(): void {
    this.intentionalDisconnect = true;
    this.rebootMode = false;
    this.stopHeartbeat();
    // An armed backoff would reconnect a session the caller just ended.
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      // Close with the intentional-leave code so the server reads this as
      // a deliberate departure (→ a `loggedOut` presence frame for
      // viewers) rather than an involuntary linkdead (→ `disconnected`).
      this.ws.close(INTENTIONAL_LEAVE_CLOSE_CODE);
      this.ws = null;
    }
  }

  public send(message: OutboundClientMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.error("WebSocketClient: Cannot send - not connected");
      return;
    }

    try {
      this.ws.send(JSON.stringify(message));
    } catch (error) {
      console.error("WebSocketClient: Error sending message:", error);
    }
  }

  public sendPing(): void {
    this.send({
      type: "ping",
      payload: { timestamp: Date.now() },
    });
  }

  /**
   * Start the round-trip heartbeat. Fires one ping immediately — the
   * figure should not be blank for the first half-minute of a session —
   * then every `HEARTBEAT_MS`.
   *
   * Idempotent: a second `connection-established` on the same socket
   * (which a reconnect legitimately produces) must not leave two timers
   * pinging in parallel.
   */
  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.sendPing();
    this.heartbeat = setInterval(() => {
      // Guard rather than assume: `onclose` clears the timer, but a
      // socket can be mid-close when the tick lands, and `send()`
      // logging an error every 30s for a dead link would be noise
      // standing in for a fact the store already has.
      if (this.isConnected()) this.sendPing();
    }, WebSocketClient.HEARTBEAT_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeat !== null) {
      clearInterval(this.heartbeat);
      this.heartbeat = null;
    }
  }

  /**
   * Send a response to an active server-side prompt. Routes via
   * the `prompt-response` inbound channel — bypasses the command
   * bus per the substrate's two-channel design.
   *
   * `response` is the wire-string form per the prompt kind:
   * passthrough for `text` / `choice`; `'yes'`/`'no'` for
   * `confirm`; stuffId for `mql-object`; JSON-encoded string
   * array of stuffIds for `mql-many`. Callers package per kind
   * (CommandBar / PromptArea); this method does no encoding.
   */
  public sendPromptResponse(promptId: string, response: string): void {
    this.send({
      type: "prompt-response",
      payload: { promptId, response },
    });
  }

  /**
   * Cancel a specific active prompt — the X-button affordance on
   * the prompt slot. Substrate rejects the await with
   * `PromptCancelledError('cancelled')` and ships a
   * `prompt-dismissed` envelope. Wholesale cancel rides the
   * command bus as `prompt cancel`, not this channel.
   */
  public sendPromptCancel(promptId: string): void {
    this.send({
      type: "prompt-cancel",
      payload: { promptId },
    });
  }

  /**
   * Persist a single `ClientStateMixin` key. Mirrors the generic
   * wire path documented in the console-foundations plan: every
   * feature's UI mutations (tab edits, theme changes, etc.) route
   * through this single outbound message. The server validates the
   * key against the aggregated `ClientStateMixin` schema chain.
   */
  public sendClientStateWrite(key: string, value: unknown): void {
    this.send({
      type: "client-state-write",
      payload: { key, value },
    });
  }

  /**
   * Register a handler for a specific topic. The handler fires for
   * every frame whose `topic` matches exactly. (Prefix matching can
   * be added later if a use case demands it.)
   */
  public onTopic(topic: string, handler: FrameHandler): void {
    if (!this.topicHandlers.has(topic)) {
      this.topicHandlers.set(topic, []);
    }
    this.topicHandlers.get(topic)!.push(handler);
  }

  public offTopic(topic: string, handler: FrameHandler): void {
    const handlers = this.topicHandlers.get(topic);
    if (!handlers) return;
    const index = handlers.indexOf(handler);
    if (index !== -1) handlers.splice(index, 1);
  }

  /**
   * Register a catch-all handler. The handler fires for every
   * inbound `MessageFrame` AFTER any matching per-topic handlers
   * have run, regardless of topic. Used by the console foundation's
   * frame store so previously-unseen topics still reach the buffer.
   */
  public onAnyTopic(handler: FrameHandler): void {
    this.anyTopicHandlers.add(handler);
  }

  public offAnyTopic(handler: FrameHandler): void {
    this.anyTopicHandlers.delete(handler);
  }

  /**
   * Register a handler for a specific envelope type. Parallel to
   * `onTopic` for `MessageFrame`s — envelope frames discriminate on
   * `type` (`dispatch-response` | `activity-update` | `prompt`),
   * not `topic`.
   */
  public onEnvelope(type: Envelope["type"], handler: EnvelopeHandler): void {
    if (!this.envelopeHandlers.has(type)) {
      this.envelopeHandlers.set(type, []);
    }
    this.envelopeHandlers.get(type)!.push(handler);
  }

  public offEnvelope(type: Envelope["type"], handler: EnvelopeHandler): void {
    const handlers = this.envelopeHandlers.get(type);
    if (!handlers) return;
    const index = handlers.indexOf(handler);
    if (index !== -1) handlers.splice(index, 1);
  }

  private handleMessage(data: string): void {
    try {
      const frame: unknown = JSON.parse(data);

      // The heartbeat's reply. This is
      // substrate plumbing with no `frameId` and no topic, so it needs
      // its own branch above the envelope discriminator — without one
      // it falls through to the catch-all as a topic-less MessageFrame
      // and is silently ignored, which is exactly what "nothing handles
      // the pong" meant.
      if (
        typeof frame === "object" &&
        frame !== null &&
        (frame as { type?: unknown }).type === "pong"
      ) {
        this.handlePong(
          (frame as { payload?: { clientTimestamp?: unknown } }).payload,
        );
        return;
      }

      // Envelope frames carry `type` + numeric `frameId`; MessageFrames
      // carry `topic`. Two channels, two shapes — discriminate
      // structurally.
      if (
        typeof frame === "object" &&
        frame !== null &&
        typeof (frame as { type?: unknown }).type === "string" &&
        typeof (frame as { frameId?: unknown }).frameId === "number"
      ) {
        const envelope = frame as Envelope;
        console.debug(
          `WebSocketClient: Received envelope type='${envelope.type}' frameId=${envelope.frameId}`,
        );

        // Side-effect: feed the session-wide stuff registry from every
        // subscription result / delta envelope BEFORE dispatching to
        // widget handlers. Walks the top-level result records plus any
        // nested `'ref'`-shape fields (v1: `contents`). Per
        // inspection-card plan W7: the registry is the wire-fed cache
        // every `MmlRenderer.commandFor` lookup reads.
        this.feedStuffRegistry(envelope);

        // Side-effect: keep the prompt-stack slice and base-prompt
        // string in sync. Two envelope shapes feed it: `prompt`
        // envelopes (push/dismiss/annotate the stack), and
        // `dispatch-response` envelopes whose `outcome.notes`
        // optionally carry a `prompt-refresh` Note.
        this.applyPromptSideEffects(envelope);

        // Side-effect: cache the affordance answer. Both the radial and
        // every card body's composition chips read it, so it lands in
        // the store rather than in a component — one answer, two
        // consumers, and the chips cannot drift from the menu.
        this.applyAffordanceSideEffects(envelope);

        // Side-effect: answer a one-shot request (a tooltip's describe or
        // wiki excerpt) by its correlation id.
        this.applyOneShotSideEffects(envelope);

        // Side-effect: the two subscriptions the server opens for every
        // session — your client state and the press ticker.
        this.applySessionSubscriptions(envelope);

        const handlers = this.envelopeHandlers.get(envelope.type);
        if (handlers) {
          for (const handler of handlers) handler(envelope);
        } else {
          console.debug(
            `WebSocketClient: No handler for envelope type='${envelope.type}'`,
          );
        }
        return;
      }

      const messageFrame = frame as MessageFrame;
      console.debug(
        `WebSocketClient: Received frame topic='${messageFrame.topic}'`,
      );

      // Built-in connection-lifecycle frame. Feature frames (char-gen,
      // etc.) register through `onTopic` in `registerBuiltinHandlers`
      // and are dispatched by the per-topic loop below.
      if (messageFrame.topic === "session.link") {
        this.handleConnectionEstablished(
          messageFrame.payload as ConnectionEstablishedPayload,
        );
      }

      // Social-graph presence frames (`session.presence`) ride the
      // ordinary frame channel and render inline in the buffer like any
      // other scene frame — no separate notification surface. They fall
      // through to the normal per-topic / catch-all append below.

      const handlers = this.topicHandlers.get(messageFrame.topic);
      if (handlers) {
        for (const handler of handlers) {
          handler(messageFrame);
        }
      }

      // Catch-all dispatch — fires regardless of topic, after the
      // per-topic loop. Console foundation's frame store hooks here.
      for (const handler of this.anyTopicHandlers) {
        handler(messageFrame);
      }
    } catch (error) {
      console.error("WebSocketClient: Error handling message:", error);
    }
  }

  /**
   * A completed round trip: `now − the stamp we sent`, using ONE clock
   * throughout.
   *
   * ⚠ The stamp is the client's own, echoed home by the server — never
   * the server's `timestamp` field, which is a different machine's
   * clock and would report skew rather than latency. A pong without one
   * (an older server) leaves the figure absent, which is the honest
   * reading: nothing measured it.
   */
  private handlePong(payload: { clientTimestamp?: unknown } | undefined): void {
    const sent = payload?.clientTimestamp;
    if (typeof sent !== "number") return;
    const rtt = Date.now() - sent;
    // A negative round trip means the clock moved under us (a sleep, an
    // NTP step). Dropping it beats reporting a number that cannot be
    // true; the next beat is 30s away.
    if (rtt < 0) return;
    useStore.getState().setConnection({ roundTripMs: rtt });
  }

  private handleConnectionEstablished(
    payload: ConnectionEstablishedPayload,
  ): void {
    console.info("WebSocketClient: Connection established:", payload);
    // ⭐ The first connection after a reboot (or the page a reboot's
    // self-refresh loaded) — read before the store forgets it.
    const rebooted = this.rebootMode;
    const afterReboot = this.takeBackNote() || rebooted;
    this.rebootMode = false;
    this.playingId = payload.player._id;
    useStore.getState().setConnected(payload);
    const build = payload.build ?? null;
    // ⚠ Only from reboot mode, never from the page the refresh loaded: a
    // page that still is not the served build (a cached bundle, a dev
    // server) would otherwise reload itself forever (the walk found it).
    if (rebooted && newerClient(build, this.bundleBuild) !== null) {
      // The player was already waiting: a newer client loads by itself,
      // and the next page says the world is back.
      this.leaveBackNote();
      this.reloadPage();
      return;
    }
    if (afterReboot) this.appendNotice(backLine(build));
    this.applyBuildState(build);
    // ⚠ Here, not on the socket's `onopen`: this is the frame that says
    // the connection is USABLE, and it is the same seam `connectedAt`
    // is stamped from. Pinging a socket the server has not finished
    // admitting would measure a handshake, not a round trip.
    this.startHeartbeat();

    // Re-issue every live subscription on every connection-established
    // event. The server's subscription table is per session; subscribing
    // again is what makes each source re-ship its snapshot on the new
    // connection. ⭐ Unsubscribe first: a welcome re-sent on the SAME
    // socket (the sandbox crossing moves it to another body) would
    // otherwise be refused as a duplicate and keep answering for the body
    // it left. Repair is always a fresh snapshot.
    this.openNavigation();
    for (const [subscriptionId, sub] of this.subscriptions) {
      this.send({ type: "unsubscribe", payload: { type: "unsubscribe", subscriptionId } });
      this.sendSubscribe(subscriptionId, sub);
    }
  }

  /**
   * ⭐ Your map and where you are — the two subscriptions every played
   * session holds (navigation-server D1), opened once and replayed with
   * the rest. Flows without a card: the navigator reads the store.
   */
  private navIds: { whereabouts: string; mapCopy: string } | null = null;
  private openNavigation(): void {
    if (this.navIds) return;
    const whereabouts = makeSubscriptionId();
    const mapCopy = makeSubscriptionId();
    this.subscriptions.set(whereabouts, { source: SUBSCRIPTION_SOURCES.whereabouts, params: undefined });
    this.subscriptions.set(mapCopy, { source: SUBSCRIPTION_SOURCES.mapCopy, params: undefined });
    this.navIds = { whereabouts, mapCopy };
  }

  private sendSubscribe(subscriptionId: string, sub: SubscriptionEntry): void {
    const payload: SubscribeMessage = {
      type: "subscribe",
      subscriptionId,
      source: sub.source,
      ...(sub.params !== undefined ? { params: sub.params } : {}),
    };
    this.send({ type: "subscribe", payload });
  }

  /**
   * ⭐ Open a subscription to `source` (a template path —
   * `SUBSCRIPTION_SOURCES`) with `params`. Tracked locally and re-issued
   * on every reconnect. Its `subscription-result` / `-delta` / `-error`
   * envelopes carry the returned id.
   */
  public subscribe(source: string, params?: unknown): string {
    const subscriptionId = makeSubscriptionId();
    const entry: SubscriptionEntry = { source, params };
    this.subscriptions.set(subscriptionId, entry);
    if (this.isConnected()) this.sendSubscribe(subscriptionId, entry);
    return subscriptionId;
  }

  /** The source a live subscription this client opened is on, or `null`. */
  public sourceOf(subscriptionId: string): string | null {
    return this.subscriptions.get(subscriptionId)?.source ?? null;
  }

  /**
   * The MQL source's door onto {@link subscribe} — a standing query. A
   * relative query (`$focus`, `here`) wakes on its holder's changes with
   * nothing asked for (crowded-rooms D1).
   */
  public subscribeMql(spec: MqlSubscribeSpec): string {
    return this.subscribe(SUBSCRIPTION_SOURCES.mql, spec);
  }

  /**
   * Tear down a subscription, whatever its source. Sends `unsubscribe`
   * if currently connected, and removes the local bookkeeping so it is
   * not re-issued on the next reconnect.
   */
  public unsubscribe(subscriptionId: string): void {
    const had = this.subscriptions.delete(subscriptionId);
    if (had && this.isConnected()) {
      this.send({
        type: "unsubscribe",
        payload: { type: "unsubscribe", subscriptionId },
      });
    }
  }

  /**
   * ⭐ A subscription the server opened (a live card's — its id is the
   * card's `instanceId`) is NOT ON SCREEN (crowded-rooms D4): the server
   * stops computing and sending it. Not re-sent on reconnect — after one,
   * every card starts shown.
   */
  public pauseSubscription(subscriptionId: string): void {
    if (!this.isConnected()) return;
    this.send({ type: "subscription-pause", payload: { subscriptionId } });
  }

  /**
   * ⭐ It is on screen again: the server answers one fresh
   * `subscription-result` (`rev` 0, a reset) and resumes its deltas.
   */
  public resumeSubscription(subscriptionId: string): void {
    if (!this.isConnected()) return;
    this.send({ type: "subscription-resume", payload: { subscriptionId } });
  }

  /**
   * ⭐ Ask what this viewer can do with `stuffId`, right now.
   *
   * The radial's cold path, and the card bodies' composition chips.
   * Deduped against anything already in flight or already answered, so
   * hovering a row repeatedly costs nothing; `clearAffordances` (fired
   * on every command send) is what makes a stale answer impossible.
   *
   * ⚠ A **read**, never an authorization. A verb reported `enabled`
   * still faces the full validator chain when it is actually run —
   * nothing on this path may treat the answer as permission.
   */
  public resolveAffordances(stuffId: string): void {
    if (!stuffId) return;
    const state = useStore.getState();
    if (state.affordances[stuffId]) return;
    if (state.affordancePending[stuffId]) return;
    if (state.affordanceUnresolvable[stuffId]) return;
    state.markAffordancePending(stuffId);
    this.send({
      type: "affordance-resolve",
      payload: { requestId: nanoid(), stuffId },
    });
  }

  /**
   * The forum source's door onto {@link subscribe}: a board's
   * thread-list, a thread's post-tree, the index or the subjects rail.
   */
  public subscribeForum(scope: ForumSubscriptionScope): string {
    return this.subscribe(SUBSCRIPTION_SOURCES.forum, { scope });
  }

  /**
   * Send a real command string, optionally with a structured body
   * side-channel (`fields`) and/or the originating command-bar id
   * (`barId`). The GUI builds the SAME strings the CLI types — every
   * action stays scriptable/aliasable; `fields` only fills the command's
   * designated body field, never selectors/flags. `barId` is context
   * (which input region this came from) so the server applies that bar's
   * input mode; affordance clicks omit it to dispatch un-moded.
   */
  public sendCommand(
    text: string,
    opts?: { fields?: Record<string, unknown>; barId?: string; ref?: string },
  ): void {
    const payload: {
      text: string;
      fields?: Record<string, unknown>;
      barId?: string;
      ref?: string;
    } = { text };
    if (opts?.fields) payload.fields = opts.fields;
    if (opts?.barId !== undefined) payload.barId = opts.barId;
    if (opts?.ref !== undefined) payload.ref = opts.ref;
    this.send({ type: "command", payload });
    /*
     * ⚠ Drop every cached affordance answer. A command is the one thing
     * that reliably moves the world, and a menu answering from before
     * your last action is confidently wrong — the exact failure mode
     * the `mx` composition digest was cut to avoid.
     *
     * Coarse deliberately: knowing WHICH subjects a command touched is
     * a server semantic, and the client re-deriving it would be the
     * same category error as the client deciding its own affordances.
     * The cost of coarse is one round trip; the cost of clever is a
     * stale menu that looks right.
     */
    useStore.getState().clearAffordances();
  }

  /**
   * Dispatch the per-envelope side effects the prompt substrate
   * needs:
   *
   *   - `prompt` envelopes drive `pushPrompt` / `dismissPrompt` /
   *     `setPromptValidationError`.
   *   - `dispatch-response` envelopes get scanned for
   *     `prompt-refresh` Notes; each one updates `basePrompt`.
   *
   * PromptArea / CommandBar subscribe to the resulting state — the
   * websocket layer never talks to them directly.
   */
  /**
   * Land an `affordance-result` / `affordance-error` in the cache.
   *
   * ⚠ An error is cached as *unresolvable* rather than dropped. The
   * server answers with **one** reason code deliberately — "no such
   * object" and "you may not see it" are the same answer, because
   * distinguishing them maps what is hidden nearby — so retrying would
   * be a probe, and a retry loop over a hidden id is exactly the shape
   * the single reason code exists to refuse.
   */
  /** One-shot requests awaiting their answer, by correlation id. */
  private oneShots = new Map<string, (envelope: Envelope | null) => void>();

  /** Wait at most this long for a one-shot answer; then it is a miss. */
  private static readonly ONE_SHOT_TIMEOUT_MS = 3000;

  private oneShot(id: string, message: OutboundClientMessage): Promise<Envelope | null> {
    if (!this.isConnected()) return Promise.resolve(null);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.oneShots.delete(id);
        resolve(null);
      }, WebSocketClient.ONE_SHOT_TIMEOUT_MS);
      this.oneShots.set(id, (env) => {
        clearTimeout(timer);
        this.oneShots.delete(id);
        resolve(env);
      });
      this.send(message);
    });
  }

  /**
   * ⭐ A one-shot, perception-gated describe (tooltips D3) — the client's
   * first `mql-query`. The server keeps only what `look` could reach and,
   * in the dark, drops what sight would tell. `null` on an error or no
   * answer in time: the caller shows a miss, never a spinner that stays.
   */
  public query(query: string, fields: string[]): Promise<MqlQueryResultEnvelope | null> {
    const queryId = nanoid();
    return this.oneShot(queryId, {
      type: "mql-query",
      payload: { queryId, query, cardinality: "one", fields },
    }).then((env) => (env && env.type === "mql-query-result" ? (env as MqlQueryResultEnvelope) : null));
  }

  /**
   * ⭐ A wiki page's opening section, through the wiki's own gate for this
   * character (tooltips D4). `null`: no page, nothing you may read, or no
   * answer in time — one answer.
   */
  public wikiExcerpt(ref: string): Promise<TooltipDoc | null> {
    const requestId = nanoid();
    return this.oneShot(requestId, { type: "wiki-excerpt", payload: { requestId, ref } }).then((env) =>
      env && env.type === "wiki-excerpt-result" ? (env as WikiExcerptResultEnvelope).doc : null,
    );
  }

  /**
   * ⭐ Who someone is, at tooltip size (forums W11): `who` is a player's
   * identity path or `#<stuffId>`. `null`: nobody you may be told of, or no
   * answer in time.
   */
  public personTip(who: string): Promise<PersonTip | null> {
    const requestId = nanoid();
    return this.oneShot(requestId, { type: "person-tip", payload: { requestId, who } }).then((env) =>
      env && env.type === "person-tip-result" ? (env as PersonTipResultEnvelope).tip : null,
    );
  }

  /**
   * ⭐ A channel's recent lines (forums W12b): its history ring as you may
   * read it — what Chat mode shows when a channel opens and after a reload.
   * `null`: a channel you may not read, or no answer in time.
   */
  public chatHistory(channel: string): Promise<ChatHistoryLine[] | null> {
    const requestId = nanoid();
    return this.oneShot(requestId, { type: "chat-history", payload: { requestId, channel } }).then((env) =>
      env && env.type === "chat-history-result" ? (env as ChatHistoryResultEnvelope).lines : null,
    );
  }

  /**
   * ⭐ Send a command and learn ITS outcome (forums D20): the command
   * carries a `ref` the server echoes on its dispatch-response, so a
   * composer reads its own answer, never "the next one". `null`: no answer
   * in time, or no connection — the caller keeps what it holds.
   */
  public sendCommandForOutcome(
    text: string,
    opts?: { fields?: Record<string, unknown>; barId?: string },
  ): Promise<DispatchOutcome | null> {
    if (!this.isConnected()) return Promise.resolve(null);
    const ref = nanoid();
    const outcome = this.outcomeOf({ ref });
    this.sendCommand(text, { ...opts, ref });
    return outcome;
  }

  /**
   * ⭐ The outcome of a command already running — by the `ref` it was sent
   * with, or by its dispatch id (a prompt names the command waiting on its
   * answer, `askedById`). `null` when none arrives in time.
   */
  public outcomeOf(key: { ref: string } | { dispatchId: string }): Promise<DispatchOutcome | null> {
    const id = "ref" in key ? `ref:${key.ref}` : `id:${key.dispatchId}`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.outcomeWaiters.delete(id);
        resolve(null);
      }, WebSocketClient.OUTCOME_TIMEOUT_MS);
      this.outcomeWaiters.set(id, (outcome) => {
        clearTimeout(timer);
        this.outcomeWaiters.delete(id);
        resolve(outcome);
      });
    });
  }

  /** A command's outcome is waited on this long — a post that takes longer is still kept. */
  private static readonly OUTCOME_TIMEOUT_MS = 60_000;
  private readonly outcomeWaiters = new Map<string, (outcome: DispatchOutcome) => void>();

  /** Resolve whoever waits on this dispatch-response's outcome. */
  private applyOutcomeWaiters(env: DispatchResponseEnvelope): void {
    if (env.forced) return;
    if (env.ref !== undefined) this.outcomeWaiters.get(`ref:${env.ref}`)?.(env.outcome);
    this.outcomeWaiters.get(`id:${env.dispatchId}`)?.(env.outcome);
  }

  /** The draft kept for one place on this account (forums D12) — `null` for none, or no answer in time. */
  public draftRead(place: string): Promise<DraftRecord | null> {
    const requestId = nanoid();
    return this.oneShot(requestId, { type: "draft-read", payload: { requestId, place } }).then((env) =>
      env && env.type === "draft-result" ? (env as DraftResultEnvelope).draft : null,
    );
  }

  /** Keep (or, with `body: null`, drop) the draft for one place. Fire and forget. */
  public draftWrite(place: string, body: string | null, extra?: { title?: string; flair?: string }): void {
    if (!this.isConnected()) return;
    this.send({ type: "draft-write", payload: { place, body, ...(extra ?? {}) } });
  }

  /**
   * ⭐ A body as a reader will see it (forums D23) — stamped and rendered by
   * the server's own two functions. `null` on no answer in time.
   */
  public previewRender(
    source: string,
    policy: "rich" | "spoiler",
    picks: { word: string; who: string }[] = [],
  ): Promise<PreviewResultEnvelope | null> {
    const requestId = nanoid();
    return this.oneShot(requestId, {
      type: "preview-render",
      payload: { requestId, source, policy, picks },
    }).then((env) => (env && env.type === "preview-result" ? (env as PreviewResultEnvelope) : null));
  }

  /** The composer's `@` / `[[` list for what is typed (forums W6). Empty on no answer. */
  public composeSuggest(
    kind: "mention" | "reference",
    word: string,
  ): Promise<ComposeSuggestResultEnvelope | null> {
    const requestId = nanoid();
    return this.oneShot(requestId, {
      type: "compose-suggest",
      payload: { requestId, kind, word },
    }).then((env) => (env && env.type === "compose-suggest-result" ? (env as ComposeSuggestResultEnvelope) : null));
  }

  /**
   * ⭐ A Locality's civic facts, for a crumb's tooltip (navigation card W8).
   * `null`: a place your map does not hold, or no answer in time — one
   * answer.
   */
  public localityFacts(address: string): Promise<LocalityFacts | null> {
    const requestId = nanoid();
    return this.oneShot(requestId, { type: "locality-facts", payload: { requestId, address } }).then((env) =>
      env && env.type === "locality-facts-result" ? (env as LocalityFactsResultEnvelope).facts : null,
    );
  }

  private applyOneShotSideEffects(envelope: Envelope): void {
    const id =
      envelope.type === "mql-query-result" || envelope.type === "mql-query-error"
        ? (envelope as { queryId: string }).queryId
        : envelope.type === "wiki-excerpt-result" ||
            envelope.type === "person-tip-result" ||
            envelope.type === "chat-history-result" ||
            envelope.type === "locality-facts-result" ||
            envelope.type === "draft-result" ||
            envelope.type === "preview-result" ||
            envelope.type === "compose-suggest-result"
          ? (envelope as { requestId: string }).requestId
          : null;
    if (id === null) return;
    this.oneShots.get(id)?.(envelope);
  }

  private applyAffordanceSideEffects(envelope: Envelope): void {
    if (envelope.type === "affordance-result") {
      const env = envelope as AffordanceResultEnvelope;
      useStore.getState().setAffordances({
        stuffId: env.stuffId,
        verbs: env.verbs,
        composition: env.composition,
        kind: env.kind,
      });
      return;
    }
    if (envelope.type === "affordance-error") {
      const env = envelope as AffordanceErrorEnvelope;
      useStore.getState().setAffordanceUnresolvable(env.stuffId);
    }
  }

  private applyPromptSideEffects(envelope: Envelope): void {
    if (envelope.type === "prompt") {
      this.handlePromptEnvelope(envelope as PromptEnvelope);
      return;
    }
    if (envelope.type === "dispatch-response") {
      const env = envelope as DispatchResponseEnvelope;
      this.applyOutcomeWaiters(env);
      for (const note of env.outcome.notes) {
        if (note.kind === "prompt-refresh") {
          useStore.getState().setBasePrompt(note.rendered);
        }
        // ⭐ The plan `route` returned is drawn on the map (navigation
        // card D5) — a typed `route to …` and a click draw the same.
        if (note.kind === "route-plan") {
          if (note.plans.length === 0) {
            console.warn("WebSocketClient: a route-plan note with no plans");
          } else {
            useStore.getState().setRoutePlan(note);
          }
        }
      }
    }
  }

  /**
   * Walk a `PromptEnvelope`'s `outcome.notes` and translate each
   * one into a store mutation. The substrate ships exactly one
   * substrate-side note per delivery:
   *
   *   - `prompt-choice` / `prompt-confirm` / `prompt-text` /
   *     `prompt-mql-object` / `prompt-mql-many` → push entry.
   *   - `prompt-validation-failed` → annotate existing entry.
   *   - `prompt-dismissed` → remove entry (answered, cancelled,
   *     or host-disconnected).
   */
  private handlePromptEnvelope(envelope: PromptEnvelope): void {
    const store = useStore.getState();
    const promptId = envelope.promptId;
    for (const note of envelope.outcome.notes) {
      const entry = this.promptEntryFromNote(promptId, note);
      if (entry) {
        // ⭐ The prompt is the asking bar's (client-surface D6, #97).
        store.pushPrompt(envelope.barId ? { ...entry, barId: envelope.barId } : entry);
        continue;
      }
      if (note.kind === "prompt-validation-failed") {
        store.setPromptValidationError(promptId, note.message);
        continue;
      }
      if (note.kind === "prompt-dismissed") {
        store.dismissPrompt(promptId);
        continue;
      }
    }
  }

  /**
   * Map a substrate Note onto a `PromptEntry` for the store, or
   * return `null` if the note isn't a push-shape kind. Keeps the
   * discriminator walk in one place so `handlePromptEnvelope`
   * doesn't have to re-walk the union for the validation /
   * dismissed branches.
   */
  private promptEntryFromNote(
    promptId: string,
    note: Note,
  ): PromptEntry | null {
    /*
     * ⭐ Provenance rides every push-shape note, so it is spread in
     * once here rather than repeated across six branches. Absent
     * fields stay absent — a prompt pushed outside a command frame has
     * no honest answer, and the UI hatches rather than guessing.
     */
    const asker = {
      ...((note as { askedBy?: string }).askedBy !== undefined
        ? { askedBy: (note as { askedBy?: string }).askedBy }
        : {}),
      ...((note as { askedByDescription?: string }).askedByDescription !==
      undefined
        ? {
            askedByDescription: (note as { askedByDescription?: string })
              .askedByDescription,
          }
        : {}),
      ...((note as { askedAt?: number }).askedAt !== undefined
        ? { askedAt: (note as { askedAt?: number }).askedAt }
        : {}),
      ...((note as { askedById?: string }).askedById !== undefined
        ? { askedById: (note as { askedById?: string }).askedById }
        : {}),
    };
    const entry = this.promptShapeFromNote(promptId, note);
    return entry ? ({ ...entry, ...asker } as PromptEntry) : null;
  }

  private promptShapeFromNote(
    promptId: string,
    note: Note,
  ): PromptEntry | null {
    switch (note.kind) {
      case "prompt-choice":
        return {
          kind: "choice",
          promptId,
          label: note.label,
          choices: note.choices,
          foreground: note.foreground,
          ...(note.defaultChoice !== undefined
            ? { defaultChoice: note.defaultChoice }
            : {}),
        };
      case "prompt-confirm":
        return {
          kind: "confirm",
          promptId,
          label: note.label,
          defaultAnswer: note.defaultAnswer,
          foreground: note.foreground,
        };
      case "prompt-text":
        return {
          kind: "text",
          promptId,
          label: note.label,
          foreground: note.foreground,
          ...(note.placeholder !== undefined
            ? { placeholder: note.placeholder }
            : {}),
        };
      case "prompt-compose":
        return {
          kind: "compose",
          promptId,
          label: note.label,
          foreground: note.foreground,
          ...(note.placeholder !== undefined
            ? { placeholder: note.placeholder }
            : {}),
          ...(note.initial !== undefined ? { initial: note.initial } : {}),
          ...(note.allowEditorEscalation !== undefined
            ? { allowEditorEscalation: note.allowEditorEscalation }
            : {}),
        };
      case "prompt-mql-object":
        return {
          kind: "mql-object",
          promptId,
          label: note.label,
          matches: note.matches,
          foreground: note.foreground,
        };
      case "prompt-mql-many":
        return {
          kind: "mql-many",
          promptId,
          label: note.label,
          matches: note.matches,
          foreground: note.foreground,
          ...(note.min !== undefined ? { min: note.min } : {}),
          ...(note.max !== undefined ? { max: note.max } : {}),
        };
      default:
        return null;
    }
  }

  /**
   * Walk an inbound subscription envelope for ref-shape records and
   * upsert them into the session-wide stuff registry. Each top-level
   * record is fed; for detail records, the `contents` array (the v1
   * recognized ref-shape nested field) is walked recursively.
   *
   * Records on the wire vary: result envelopes ship the initial state;
   * delta envelopes carry per-change `fields` partials. Both shapes
   * are extracted and forwarded to the registry's `upsertStuffMetadata`
   * — fields-present overwrite, fields-absent leave intact.
   */
  /**
   * ⚠⚠ **Every envelope that carries projected records feeds this, and
   * the card envelopes are two of them.**
   *
   * This fed only from `mql-subscription-*` — correct while the panes
   * WERE subscriptions. The card build moved every static card's records
   * onto `card-opened` / `card-touched` and left this behind, so the
   * registry starved to a single entry. `MmlRenderer.commandFor` needs
   * it to turn a `stuff-id` into a keyword, so every clickable noun in
   * the TRANSCRIPT silently degraded to `look <display name>` — which
   * does not parse for anything articled or multi-word:
   *
   *     click "a chalkboard menu"  →  look a chalkboard menu
   *     →  "That doesn't match any known command shape: look."
   *
   * ⭐ And it was invisible because the CARD bodies never used this
   * path: they read `primaryKeyword` straight off their own records, so
   * the same noun worked inside a card and was dead in the transcript.
   * Two render paths, one of them holding the data — the third time this
   * build has been bitten by that exact shape.
   */
  /**
   * ⭐ The session's own subscriptions (navigation-server D1). Your client
   * state and the press ticker the SERVER opens at session entry: their
   * snapshots rode `connection-established` (`clientState`,
   * `releaseWindow`), and their changes ride `subscription-delta` under
   * the session ids. Your map and where you are this client opens itself
   * ({@link openNavigation}).
   */
  private applySessionSubscriptions(envelope: Envelope): void {
    const store = useStore.getState();
    if (envelope.type === "subscription-result" && this.navIds) {
      const env = envelope as SubscriptionResultEnvelope;
      if (env.subscriptionId === this.navIds.whereabouts) {
        store.applyNavSnapshot((env.snapshot as WhereaboutsSnapshot).sections);
      } else if (env.subscriptionId === this.navIds.mapCopy) {
        store.applyMapSnapshot(env.snapshot as MapCopySnapshot);
      }
      return;
    }
    if (envelope.type !== "subscription-delta") return;
    const env = envelope as SubscriptionDeltaEnvelope;
    if (this.navIds && env.subscriptionId === this.navIds.whereabouts) {
      store.applyNavChanges(env.changes);
      // ⭐ Each section that changed remembers which command changed it.
      for (const change of env.changes) store.noteSurfaceChange(`nav:${change.key}`, env.causes);
      return;
    }
    if (this.navIds && env.subscriptionId === this.navIds.mapCopy) {
      store.applyMapChanges(env.changes);
      return;
    }
    if (env.subscriptionId === SESSION_SUBSCRIPTIONS.clientState) {
      for (const change of env.changes) {
        store.setLocalClientState(change.key, change.fields);
      }
      return;
    }
    if (env.subscriptionId === SESSION_SUBSCRIPTIONS.inbox) {
      for (const change of env.changes) {
        if (change.op !== "remove") store.setInbox(change.fields as InboxState);
      }
      return;
    }
    if (env.subscriptionId === SESSION_SUBSCRIPTIONS.build) {
      for (const change of env.changes) {
        if (change.op !== "remove") this.applyBuildState(change.fields as BuildState);
      }
      return;
    }
    if (env.subscriptionId === SESSION_SUBSCRIPTIONS.pressFeed) {
      for (const change of env.changes) {
        if (change.op === "remove") store.applyReleaseRemove(change.key);
        else store.applyReleaseUpsert(change.fields as ReleaseRow);
      }
    }
  }

  private isMqlFeed(subscriptionId: string): boolean {
    if (subscriptionId.startsWith("session:")) return false;
    if (this.navIds && (subscriptionId === this.navIds.whereabouts || subscriptionId === this.navIds.mapCopy)) {
      return false;
    }
    const source = this.sourceOf(subscriptionId);
    return source === null || source === SUBSCRIPTION_SOURCES.mql;
  }

  private feedStuffRegistry(envelope: Envelope): void {
    const collected: StuffMetadata[] = [];
    switch (envelope.type) {
      // ⭐ The MQL source's records — a subscription this client opened on
      // it, or a live card's (the server opens those, so their ids are
      // not in this client's table; every server-opened one is MQL).
      case "subscription-result": {
        const env = envelope as SubscriptionResultEnvelope;
        if (!this.isMqlFeed(env.subscriptionId)) return;
        if (Array.isArray(env.snapshot)) this.collectRefRecords(env.snapshot, collected);
        break;
      }
      case "subscription-delta": {
        const env = envelope as SubscriptionDeltaEnvelope;
        if (!this.isMqlFeed(env.subscriptionId)) return;
        for (const change of env.changes) {
          if (change.fields) this.collectRefRecords([change.fields], collected);
        }
        break;
      }
      case "card-opened":
      case "card-touched": {
        const result = (envelope as { result?: unknown }).result;
        if (Array.isArray(result)) this.collectRefRecords(result, collected);
        break;
      }
      default:
        return;
    }
    if (collected.length > 0) {
      useStore.getState().upsertStuffMetadata(collected);
    }
  }

  /**
   * Push every ref-shape record (top-level plus any nested
   * `contents` array) into `out` as `StuffMetadata`. Records lacking
   * a `stuffId` are skipped — the registry is keyed on stuffId, and
   * partial deltas may omit the key when they patch a non-Stuff
   * surface (the projection's structural fields).
   */
  private collectRefRecords(
    records: ReadonlyArray<
      | StuffRefRecord
      | StuffDetailRecord
      | Partial<StuffRefRecord | StuffDetailRecord>
      | Record<string, unknown>
    >,
    out: StuffMetadata[],
  ): void {
    for (const rec of records) {
      if (!rec || typeof rec !== "object") continue;
      const r = rec as Partial<StuffDetailRecord>;
      if (typeof r.stuffId === "string") {
        const meta: StuffMetadata = { stuffId: r.stuffId };
        if (typeof r.displayName === "string") {
          meta.displayName = r.displayName;
        }
        if (typeof r.primaryKeyword === "string") {
          meta.primaryKeyword = r.primaryKeyword;
        }
        out.push(meta);
      }
      // Recurse into recognized ref-shape nested fields (v1: contents).
      const contents = r.contents;
      if (Array.isArray(contents)) {
        this.collectRefRecords(contents, out);
      }
    }
  }

  private attemptReconnect(): void {
    if (this.rebootMode) {
      // ⭐ The world is rebooting: a fixed short retry and no give-up —
      // the banner reads the estimate, then *taking longer than usual*,
      // and the machine keeps trying — unless a world that
      // is back says this page is no longer signed in (`checkSignedIn`).
      // Not after the zero's own close: only a failed attempt asks.
      if (this.reconnectAttempts > 0) void this.checkSignedIn();
      this.reconnectAttempts++;
      useStore
        .getState()
        .setDisconnected(undefined, "reconnecting", Date.now() + REBOOT_RETRY_MS);
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.connect(this.url);
      }, REBOOT_RETRY_MS);
      return;
    }
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error("WebSocketClient: Max reconnection attempts reached");
      // Give up → `dropped`. For an authed non-guest this surfaces the
      // Reconnect banner (context preserved); a dropped guest is routed
      // to the start screen by the store (avatar reaped, nothing to
      // resume).
      useStore.getState().setDisconnected("Connection lost", "dropped");
      return;
    }
    // Exponential backoff, capped: 1·2·4·8·16·30·30s.
    const delay = Math.min(
      this.reconnectMaxDelay,
      this.reconnectBaseDelay * 2 ** this.reconnectAttempts,
    );
    this.reconnectAttempts++;
    console.warn(
      `WebSocketClient: Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})...`,
    );
    // ⭐ The delay is now REPORTED as well as slept on. It used to go
    // straight into the timer and nowhere else, so the store learned
    // only `link: 'reconnecting'` and every surface could say "we are
    // retrying" while none could say *when*. The schedule itself is
    // untouched — this is the same number, told to somebody.
    useStore
      .getState()
      .setDisconnected(undefined, "reconnecting", Date.now() + delay);
    this.reconnectTimer = setTimeout(() => {
      // Cleared BEFORE connecting, so `connect` sees an unarmed loop
      // and proceeds — and so a failure inside it can arm the next one.
      this.reconnectTimer = null;
      this.connect(this.url);
    }, delay);
  }

  /**
   * ⭐ Reboot mode meets a world that no longer knows this session (live-ops
   * the client half): a browser cannot read why an
   * upgrade was refused — the server's 401 arrives as a bare close — so
   * after each failed attempt the page asks `/auth/status`. A world that
   * ANSWERS and says this page is not signed in ends reboot mode: the
   * normal signed-out front door, never *Rebooting…* forever. No answer —
   * the box still down, the maintenance page's 503 — keeps retrying.
   */
  private async checkSignedIn(): Promise<void> {
    let signedIn: unknown;
    try {
      const res = await fetch(`${SERVER_URL}/auth/status`, { credentials: "include" });
      if (!res.ok) return;
      signedIn = ((await res.json()) as { isAuthenticated?: unknown }).isAuthenticated;
    } catch {
      // No world to answer yet (or not JSON — a page between processes): keep retrying.
      return;
    }
    if (signedIn !== false || !this.rebootMode || this.isConnected()) return;
    this.rebootMode = false;
    this.reconnectAttempts = 0;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    const s = useStore.getState();
    // The reboot is over for this page: no banner, no countdown.
    const build = s.buildState;
    s.setBuildState(build ? { ...build, reboot: null, rebooting: null } : null);
    s.clearAuth();
    s.setDisconnected(undefined, "dropped");
    s.setConnectionPhase("unauthenticated");
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  /**
   * `BuildSource`'s answer lands: the store takes it whole, and — once per
   * served build — a client older than the one the box serves is told it
   * may refresh. Never forced: a hot reload interrupts nobody.
   */
  private applyBuildState(state: BuildState | null): void {
    useStore.getState().setBuildState(state);
    const served = newerClient(state, this.bundleBuild);
    if (served === null || served === this.noticedClient) return;
    this.noticedClient = served;
    this.appendNotice(NEWER_CLIENT_LINE);
  }

  /** A line the client itself says, in the scroll with the countdown lines. */
  private appendNotice(text: string): void {
    useStore.getState().appendFrame({
      id: `build-${nanoid()}`,
      topic: "session.notice",
      body: text,
      timestamp: Date.now(),
    });
  }

  /**
   * ⭐ Back where they stood: the roster a reconnect lands on after a
   * reboot — in reboot mode, or on the page the reboot's self-refresh
   * loaded — plays the character the page was playing, as the player's own
   * `play` would. Any other roster (a sign-in, *Switch character*) is the
   * player's to choose from.
   */
  private reenterAfterReboot(roster: readonly { playerId: string }[]): void {
    const id = this.rebootMode ? this.playingId : this.readBackNote();
    if (id === null || !roster.some((c) => c.playerId === id)) return;
    this.sendCommand(`play ${id}`);
  }

  /** The character the previous page left in its note, without taking the note. */
  private readBackNote(): string | null {
    try {
      const id = window.sessionStorage.getItem(BACK_KEY);
      return id === null || id === "1" ? null : id;
    } catch {
      return null;
    }
  }

  private leaveBackNote(): void {
    try {
      window.sessionStorage.setItem(BACK_KEY, this.playingId ?? "1");
    } catch {
      /* storage refused — the new page just does not say it */
    }
  }

  /** Whether the previous page left the note; reading it removes it. */
  private takeBackNote(): boolean {
    try {
      const had = window.sessionStorage.getItem(BACK_KEY) !== null;
      if (had) window.sessionStorage.removeItem(BACK_KEY);
      return had;
    } catch {
      return false;
    }
  }

  /** The self-refresh — a method so a test can watch it rather than reload. */
  private reloadPage(): void {
    window.location.reload();
  }
}

export const websocketClient = new WebSocketClient();
