/**
 * Zustand Store - Client-side state management
 *
 * Manages:
 * - Authentication state
 * - Connection state
 * - User actions
 * - Session-wide stuff metadata registry (populated as a side effect
 *   of MQL subscription / query envelope handling — see
 *   `services/websocket.ts`).
 * - Inspection card state (header focus name + fragment, body
 *   paint/clear flag, last subscription result snapshot, breadcrumb
 *   trail). Single slice per inspection-card requirements — no
 *   competing-rendering-authority splits.
 */

import { create } from "zustand";
import type {
  CardId,
  NoticeOpens,
  ChatHistoryLine,
  AccountLinkSummary,
  AuthState,
  BuildState,
  InboxState,
  ReleaseRow,
  StreamBuild,
  CharGenRosterEntry,
  AccountStandingPayload,
  CharGenStatePayload,
  ConnectionEstablishedPayload,
  ConnectionState,
  ConsoleTab,
  FeedDestination,
  ForumChange,
  ForumEntryRecord,
  ForumSubscriptionScope,
  MqlMatchSummary,
  PromptChoice,
  ReactionActState,
  ReactionSampleEntry,
  RosterRow,
  SelfFigureRecord,
  StuffDetailRecord,
  StuffRefRecord,
  TopicDescriptor,
  WikiPageFrame,
  EmoteCatalogueEntry,
  ForumSubjectRecord,
  ForumChannelMemberRecord,
} from "@saxonberg/types";

/**
 * What a forum subscription's records are, discriminated by its scope.
 * Kept as one union so the store holds ONE map rather than two that
 * could disagree about which subscription is which.
 */
export type ForumProjectedRecord = ForumEntryRecord | ForumSubjectRecord | ForumChannelMemberRecord;
import { createCmsSlice, type CmsSlice } from "./cmsSlice";
import { createStudioSlice, type StudioSlice } from "./studioSlice";
import { createCardFeedSlice, type CardFeedSlice } from "./cardFeedSlice";
import { prints } from "./prints";
import { createNavSlice, type NavSlice } from "./navSlice";
import { createChangeSlice, type ChangeSlice } from "./changeSlice";
import { createTooltipSlice, type TooltipSlice } from "./tooltipSlice";
import { createPlayerSlice, type PlayerSlice } from "./playerSlice";
import {
  createAffordanceSlice,
  type AffordanceSlice,
} from "./affordanceSlice";

/**
 * The mutually-exclusive top-level UI phase. Derived from the auth /
 * connection state and the char-gen wire frames:
 *
 *   - `unauthenticated` — no Google session yet; the login takeover.
 *   - `connecting` — authenticated, WebSocket connecting; a neutral
 *     splash while we wait for the first server frame to choose the
 *     real destination. Never shows the roster/character-select screen.
 *   - `character-select` — a `session.identity` frame
 *     arrived; the player picks an existing character or creates one.
 *   - `char-gen` — a `session.identity` frame arrived; the
 *     dedicated character-creation stage owns the screen.
 *   - `in-world` — a `session.link` frame for an
 *     Avatar arrived; the cockpit takes over.
 *
 * App.tsx switches the whole render on this single field. The phases
 * are exclusive — exactly one screen renders at a time.
 */
export type ConnectionPhase =
  | "unauthenticated"
  | "connecting"
  | "character-select"
  | "char-gen"
  | "in-world";

/**
 * Client mirror of one entry on the per-Interactive prompt stack.
 * One per active server-pushed `PromptEnvelope`, keyed by
 * `promptId`. The substrate ships the entry's shape in
 * `outcome.notes`; this discriminator gives the renderer a
 * single field to branch on without re-walking notes.
 *
 * `foreground` mirrors the wire-level UX hint from the substrate:
 * when `true` (default) the client makes this prompt the active
 * slot on arrival; when `false` it appends to the stack without
 * seizing input.
 *
 * `validationError` is set when the substrate keeps the prompt
 * alive via `prompt-validation-failed`. The renderer surfaces it
 * inline; the player retries on the same id.
 */
/**
 * ⭐⭐ **What a prompt remembers about who asked it.**
 *
 * Every prompt is pushed from inside a running command, so the verb,
 * its description and how long it has waited ride the envelope. That is
 * what makes an abandoned prompt judgeable — and what lets the cancel
 * button NAME the command that dies, because cancelling rejects the
 * awaiting command with `PromptCancelledError` and a button reading
 * only "cancel" is a lie about what it does.
 *
 * ⚠ Every field is optional and absent means absent. A prompt with no
 * command frame behind it has no honest answer, and the UI hatches.
 */
export interface PromptAsker {
  askedBy?: string;
  askedByDescription?: string;
  askedAt?: number;
  /** The waiting command's dispatch id — its outcome's envelope carries it (forums D20). */
  askedById?: string;
  /**
   * ⭐ The bar whose command asked (client-surface D6, #97). A prompt is
   * that bar's; absent → the primary bar's.
   */
  barId?: string;
}

export type PromptEntry = PromptAsker &
  (
  | {
      kind: "choice";
      promptId: string;
      label: string;
      choices: PromptChoice[];
      defaultChoice?: string;
      foreground: boolean;
      validationError?: string;
    }
  | {
      kind: "confirm";
      promptId: string;
      label: string;
      defaultAnswer: "yes" | "no";
      foreground: boolean;
      validationError?: string;
    }
  | {
      kind: "text";
      promptId: string;
      label: string;
      placeholder?: string;
      foreground: boolean;
      validationError?: string;
    }
  | {
      kind: "compose";
      promptId: string;
      label: string;
      placeholder?: string;
      /** What the composer opens with — the current body on an edit. */
      initial?: string;
      allowEditorEscalation?: boolean;
      foreground: boolean;
      validationError?: string;
    }
  | {
      kind: "mql-object";
      promptId: string;
      label: string;
      matches: MqlMatchSummary[];
      foreground: boolean;
      validationError?: string;
    }
  | {
      kind: "mql-many";
      promptId: string;
      label: string;
      matches: MqlMatchSummary[];
      min?: number;
      max?: number;
      foreground: boolean;
      validationError?: string;
    }
  );

/**
 * Reserved key for the always-present base command slot on the
 * CommandBar's slot picker. Distinguishes from `promptId`s, which
 * are nanoids and therefore never collide.
 */
export const BASE_SLOT = "base" as const;

/**
 * One pending echo-pairing snapshot. The CommandBar pushes one of
 * these onto the FIFO queue every time a command goes out; the
 * websocket service shifts one off on every inbound input-echo
 * MessageFrame (`shell.diagnostic`) and uses it to
 * annotate the rendered terminal line. Slot is the active slot at
 * send time (`BASE_SLOT` or a promptId); sigil is the base-prompt
 * string at send time, so the scrollback stays internally
 * consistent even if focus moves before the echo arrives.
 */
/** How many typed commands' answers are still recognized as typed. */
const TYPED_WINDOW = 50;

export interface EchoSnapshot {
  slot: string;
  sigil: string;
  /** Typed in a command bar (not a click): its answer shows whatever the view's filter. */
  typed?: boolean;
}

/**
 * Per-stuff metadata cached on the client for rendering paths that
 * need a per-stuff lookup (today: `MmlRenderer.commandFor()`).
 *
 * The registry is a **side-effect cache for rendering metadata**,
 * not a source of truth for client logic. Widgets that need live
 * state about a Stuff subscribe for it via MQL; they do not query
 * the registry. The single-store, partial-merge, never-evict shape
 * only works because the registry isn't authoritative.
 */
export interface StuffMetadata {
  stuffId: string;
  displayName?: string;
  primaryKeyword?: string;
}

/**
 * A line that popped up, and what a click on it opens (the inbox build): what
 * its frame says it is about, or the conversation it is in.
 */
export interface ToastLine {
  id: string;
  body: string;
  opens?: NoticeOpens;
  /** A direct message: its conversation is found by the line itself. */
  direct?: true;
}

/**
 * One frame as the cockpit's tabbed terminal stores it. `id` is
 * the server's `MessageFrame.id`; `topic` is the raw dotted-path
 * string the wire carries; `body` is the rendered MML body the
 * Terminal pipes through `MmlRenderer`; `sigil` is the optional
 * echo-paired prompt sigil for command-echo frames (only set on
 * `shell.diagnostic` deliveries).
 *
 * Sigils are held alongside the body, NOT concatenated in — the
 * Terminal renderer is responsible for prefix-concatenation at
 * render time so topic-keyed rendering decisions see a clean body.
 */
export interface Frame {
  id: string;
  topic: string;
  body: string;
  sigil?: string;
  timestamp: number;
  /**
   * The act key (`meta.commandId`). Carried for reaction render-
   * correlation: an incoming `reaction-delta` keyed by `commandId`
   * finds the displayed message so the counter renders on the right
   * line. NOT used for input (a clicked/typed reaction emits `react
   * --msg <gutter#>`; gutter→commandId stays server-side).
   */
  commandId?: string;
  /**
   * ⭐ The echo or an answer of a command the player TYPED (owner, after
   * the forums walk): it shows in every view, whatever the filter — the
   * Chat view no longer hides what `inbox` answered.
   */
  typed?: boolean;
  /**
   * A relayed line's platform id (`meta.relayId`) — what a platform
   * delete retracts by (moderation-go-live D13).
   */
  relayId?: string;
  /**
   * ⭐ The command whose work composed this frame, even a beat later
   * (`meta.causingCommandId`) — what a changed card or pane's `causes`
   * name, so the change is tied to this line.
   */
  causingCommandId?: string;
  /**
   * Set on a frame that is itself a reaction (`meta.inReactionTo` =
   * the act's `commandId`). Lets the client group reaction prose lines
   * onto the target message's always-on indicator with no extra wire.
   */
  inReactionTo?: string;
  /**
   * ⭐ **This frame's content is also on a card** (`meta.carded`).
   *
   * The `shell.result` setting filters on it: `card` drops the frame,
   * `terminal` hides the card, `both` renders both. Stamped by the
   * producer that opens the card, so the two cannot disagree about
   * which content is duplicated.
   */
  carded?: string;
  /**
   * The per-Interactive gutter number (`meta.frameId`). Used as the
   * `react --msg <#>` selector for the per-row quick-react affordance;
   * the server resolves the gutter → commandId.
   */
  frameId?: number;
  /**
   * ⭐⭐ Which feeds this frame was routed to (`meta.feeds`).
   *
   * Decided **server-side** against the player's routing table, because
   * the predicates read the topic's FACETS and the facets live on the
   * server's catalogue. The client groups by this and never evaluates a
   * rule: two evaluators disagree the first time one of them changes,
   * and nothing about the disagreement is visible until somebody's
   * message is in the wrong tab.
   *
   * Absent on a frame delivered before the player had a table — the
   * reader treats absence as `world`, the same answer the catch-all
   * gives.
   */
  feeds?: FeedDestination[];
  /**
   * The chat channel's subject PATH (`payload.channelId`), when this is a
   * chat frame — how a command names it (`chat <path> …`) and what a
   * terminal's channel filter matches (the floor build, D21). A CLIENT
   * filter, like the console tabs.
   */
  channelId?: string;
  /**
   * The chat channel's subject TITLE (`payload.channelName`) — what a line
   * shows, never what a command sends.
   */
  channelName?: string;
  /**
   * ⭐ The frame's tags as the server sent them. A chat frame carries
   * `channel:<path>` (client-surface D6), which the record layer keeps —
   * so a BACKFILLED line, which has no payload, still finds its channel's
   * terminal.
   */
  tags?: string[];
  /** Who spoke the line (`payload.speaker`), when it is speech. */
  speaker?: { stuffId: string; displayName?: string };
  /**
   * Relay-chat provenance (`speech.relay`
   * frames), extracted from `payload` at ingest. Structured so the relay
   * template renders the distinct per-platform treatment and reveals the
   * linked MUD persona on hover without re-parsing the body string.
   * CLIENT-only (not on the wire type). `speaker` is the honest-to-origin
   * default name (the external handle, or the local player's name for an
   * `egress` mirror); `persona` is the linked MUD identity surfaced on hover
   * when present (Twitch only this cycle).
   */
  relay?: {
    service: "twitch" | "youtube" | "kick";
    channelHandle: string;
    speaker: string;
    persona?: string;
    text: string;
    egress?: boolean;
  };
}

/**
 * Combined store state. Extends {@link CmsSlice} (the CMS editor's
 * state + actions) — composed in via `createCmsSlice` in the store body.
 */
interface StoreState
  extends CmsSlice,
    StudioSlice,
    CardFeedSlice,
    NavSlice,
    ChangeSlice,
    TooltipSlice,
    PlayerSlice,
    AffordanceSlice {
  // Auth state
  auth: AuthState;
  setAuth: (auth: Partial<AuthState>) => void;
  clearAuth: () => void;
  /**
   * The login providers the server reports as configured (from
   * `/auth/status`). `null` = not yet known (render all buttons
   * enabled); a list = disable start-screen buttons for providers the
   * server can't honor. UX only — the routes guard server-side.
   */
  configuredProviders: string[] | null;
  setConfiguredProviders: (providers: string[] | null) => void;
  /**
   * ⭐ The signed-in account's own outside accounts (`/auth/status`'s
   * `links`, account links D33): the account page lists each beside its
   * *Link* action. Empty when signed out or none are linked.
   */
  accountLinks: AccountLinkSummary[];
  setAccountLinks: (links: AccountLinkSummary[]) => void;
  /**
   * Facts the server reports about itself, for the front door.
   *
   * ⚠ Each is optional and **absent means the server did not answer**,
   * never a default. `resetPolicy` especially: the handoff art shipped
   * "the world resets nightly" as fixed copy while nothing implemented
   * a wipe, so the notice renders only when a server says it is true.
   */
  serverFacts: {
    resetPolicy?: string;
    /** The running build, for the footer's version line (live-ops). */
    build?: StreamBuild;
  };
  setServerFacts: (facts: {
    resetPolicy?: string;
    build?: StreamBuild;
  }) => void;
  /**
   * ⭐ The signed-in account has not answered the age question (front-page
   * D14, `/auth/status`'s `ageAsked: false`): the front page asks it in the
   * sign-in panel before the session is taken up — no socket opens until it
   * is answered.
   */
  ageAsk: boolean;
  setAgeAsk: (ask: boolean) => void;

  /**
   * ⭐ The running build and any scheduled reboot —
   * `BuildSource`'s answer: the snapshot from `connection-established`,
   * every change from its session subscription. ⚠ NOT cleared on a drop:
   * `rebooting` is what tells the reconnect machine and every surface that
   * the link went down because the world is rebooting. null before
   * the first connection, or from a server that predates it.
   */
  buildState: BuildState | null;
  setBuildState: (state: BuildState | null) => void;

  // Connection state
  connection: ConnectionState;
  /**
   * The stuffId of the local Interactive — stamped onto the input
   * echoes the server fires for THIS connection. Compared against
   * `payload.originInteractiveId` to recognize our own echo for
   * filtering in multi-device deployments.
   */
  selfInteractiveId: string | null;
  /**
   * The stuffId of the connected Avatar — used by `MmlRenderer` for
   * self-mention / own-name highlight comparisons.
   */
  selfAvatarId: string | null;
  /**
   * ⭐ The connected character's identity path (forums W3) — a stamped
   * `<mention who>` naming it lights as your own name.
   */
  selfIdentityPath: string | null;
  /** ⭐ Your inbox's counts (forums W3) — the inbox subscription's state; null before it arrives. */
  inbox: InboxState | null;
  setInbox: (inbox: InboxState | null) => void;
  /**
   * ⭐ The toasts showing now (forums D9): a frame the server tagged
   * `attention:toast` — a mention of you, a reply to your post. The same
   * line is in the terminal; a toast only draws the eye to it.
   */
  toasts: ToastLine[];
  pushToast: (toast: ToastLine) => void;
  dismissToast: (id: string) => void;
  /**
   * ⭐ The card the bell asked for (the inbox build): the next one of this kind
   * to arrive is put in front of whoever asked (a phone's whole screen, or over
   * a stage with no column to show it in), and the asking is spent.
   */
  sheetAsked: { cardId: CardId; at: number } | null;
  askForSheet: (cardId: CardId | null) => void;
  setConnection: (connection: Partial<ConnectionState>) => void;
  setConnected: (payload: ConnectionEstablishedPayload) => void;
  /**
   * ⚠ `retryAt` is a THIRD OPTIONAL param rather than a separate action,
   * and both halves of that matter. Optional: every existing call site
   * — including the frozen reconnect test's 0-, 1- and 2-arg calls —
   * compiles and behaves identically. One action: a second action would
   * split one transition across two calls, and a caller that forgot the
   * second would leave a stale countdown ticking against a link that is
   * already back.
   */
  setDisconnected: (
    error?: string,
    link?: "reconnecting" | "dropped",
    retryAt?: number,
  ) => void;

  // Connection-phase slice — the mutually-exclusive top-level screen.
  /**
   * Which top-level screen renders. Initialised from the auth state
   * (`unauthenticated` until a Google session is confirmed). The
   * char-gen frames and `setConnected` drive the transitions:
   *
   *   - a `session.identity` frame → `character-select`
   *   - a `session.identity` frame  → `char-gen`
   *   - `setConnected` (avatar entered world)  → `in-world`
   *   - disconnect drops back as appropriate.
   */
  connectionPhase: ConnectionPhase;
  /** Set the top-level phase directly (idempotent no-op on no change). */
  setConnectionPhase: (phase: ConnectionPhase) => void;

  /**
   * The ghost command line — the always-on preview/teaching strip beside
   * the primary command bar. `ghostPreview` is the exact command a
   * hovered affordance would run (passive teaching); `ghostFlash` is a
   * transient post-action message (`› <ran>` on click, `copied: …` on
   * copy). Input mode itself is now server-authoritative (the per-bar
   * `cockpit.inputModes` clientState map + the interpreter prepend); the
   * client no longer wraps input.
   */
  ghostPreview: string | null;
  ghostFlash: string | null;
  setGhostPreview: (command: string | null) => void;
  /** Show a transient ghost-line flash (auto-clears in the component). */
  flashGhost: (message: string) => void;

  /**
   * The command sheet — the command a tapped affordance WILL send,
   * awaiting the player's confirmation, or `null` when no sheet is up.
   *
   * ⚠⚠ **Deliberately NOT `ghostPreview`, and the separation is the
   * point.** A guard asserts exactly one module reads `ghostPreview`;
   * a sheet reading it would trip that guard *and* would be conflating
   * two different facts — *"what a hover would send"* is a question
   * with a before, and *"what this tap will send, pending
   * confirmation"* is a commitment already begun. Desktop hover has a
   * moment before you commit; **on a phone a tap IS the commit**, so
   * the sheet is not a preview surface at all. The guard catching a
   * reuse would be correct behaviour, not a false positive.
   *
   * ⚠ ONE command, because that is what an affordance affords today:
   * `commandFor(node)` returns a single string. A sheet offering
   * several would be an interface promising a resolution the renderer
   * does not perform.
   */
  commandSheet: string | null;
  openCommandSheet: (command: string) => void;
  closeCommandSheet: () => void;

  /**
   * The widget shelf's figures — the latest record from the `self`
   * card, or `null` before the first delivery.
   *
   * ⚠ Store state rather than component state so a test can drive the
   * shelf with `useStore.setState` and no socket, exactly as the
   * inspection card's slices allow.
   *
   * ⚠⚠ **Every field is optional and an absent key is meaningful.** The
   * server omits a field its descriptor could not answer for, and the
   * shelf renders that absence as the not-wired state with a reason —
   * never as a zero. Do not default anything here.
   */
  shelfFigures: SelfFigureRecord | null;
  /** Replace the shelf record wholesale (a subscription RESULT). */
  setShelfFigures: (record: SelfFigureRecord | null) => void;
  /**
   * Merge a field patch into the shelf record (a subscription `update`
   * DELTA). Separate from `set` because a delta carries only what
   * changed, and replacing wholesale would drop every field the poke
   * did not touch.
   */
  mergeShelfFigures: (patch: Partial<SelfFigureRecord>) => void;

  /**
   * Whether the "Social / Notifications" settings card (a modal over the
   * `notify` verb) is open. Opened from the account menu; ephemeral
   * client-only UI state, never persisted.
   */
  socialPanelOpen: boolean;
  /**
   * ⭐ Whether the player wants the mode panel open (client-surface D9).
   * The stage still shuts it when the window cannot afford it — the panel
   * costs two-thirds of a unit, so it collapses first.
   */
  modePanelOpen: boolean;
  /** ⭐ The terminal dock's height in Chat and Post (W11), in px — `null` until the player drags it. */
  dockHeight: number | null;
  setDockHeight: (px: number) => void;
  setModePanelOpen: (open: boolean) => void;
  /**
   * ⭐ What the Govern screen shows (floor S19): the stage's page — the
   * docket, a house, the elections, or a subject (a law, a room) by path —
   * and the bill opened in its panel, by number.
   */
  governView: import("../components/govern/GovernPage").GovernView;
  setGovernView: (
    next: Partial<import("../components/govern/GovernPage").GovernView>,
  ) => void;
  /** ⭐ What Post mode shows (forums W7): the place, the open thread, the sort, Create post. */
  postView: import("../components/post/postView").PostView;
  setPostView: (next: Partial<import("../components/post/postView").PostView>) => void;
  /** ⭐ What Chat mode shows (forums W8): the open channel or DM, and when you last read each DM this session. */
  chatView: import("../components/chat/chatView").ChatView;
  setChatView: (next: Partial<import("../components/chat/chatView").ChatView>) => void;
  setSocialPanelOpen: (open: boolean) => void;

  /**
   * The summoned-card tier — the no-modal replacement for "pop a modal".
   * A transient card that renders BESIDE the current layout's terminal
   * (never full-screen, never blocks input — the inspection card is the
   * existing proof). `null` = none summoned. v1 kind: `'settings'`.
   * Opening a card is client UI state (like the inspection card), not a
   * layout switch; the controls inside send real commands.
   */
  summonedPanel: "settings" | null;
  openPanel: (kind: "settings") => void;
  closePanel: () => void;

  /**
   * Which right-column cockpit card the world layout shows —
   * `'inspect'` (the inspection card), `'who'` (the "Who's Online"
   * roster), or `'news'` (the release news-ticker). Ephemeral
   * client-only UI state, never persisted. Consulted by the world
   * layout's right-column card switch.
   */

  /**
   * The article the wiki card is showing (`publication.wiki`), or
   * `null` before anything has been read this session.
   *
   * The body arrives **already rendered and already gated** — the card
   * displays it and never re-renders from a source, which is what
   * keeps the reveal model's one gate on the server where it lives.
   * Ephemeral, never persisted: the page is one `wiki <name>` away.
   */
  wikiPage: WikiPageFrame | null;
  /** Show a pushed article (a `publication.wiki` frame). */
  setWikiPage: (page: WikiPageFrame) => void;

  /**
   * The "Who's Online" roster (`self.group` topic). `roster` maps
   * the stable per-target `handle` → the viewer-lensed {@link RosterRow};
   * `rosterOrder` is the display order (recognized first, then by header).
   * The server pushes a full `snapshot` on connect/reconnect and `add` /
   * `remove` deltas as players come and go — the client only renders. See
   * `services/websocket.ts` (the `self.group` handler).
   */
  roster: Record<string, RosterRow>;
  rosterOrder: string[];
  /** Replace the whole roster (a `snapshot` frame). */
  applyRosterSnapshot: (rows: RosterRow[]) => void;
  /** Upsert one row by `handle` (an `add` frame). */
  applyRosterAdd: (row: RosterRow) => void;
  /** Delete one row by `handle` (a `remove` frame). */
  applyRosterRemove: (handle: string) => void;

  /**
   * The release news-ticker feed (the press-feed subscription). `feed`
   * maps each release's stable `releaseId` → the {@link ReleaseRow}
   * projection; `feedOrder` is the display order (pins first, then by
   * `publishedAt` desc — a STABLE tiebreaker over the already-server-
   * ordered payload; the server is authoritative on order, the client
   * re-sort only keeps the keyed map deterministic). The initial
   * `snapshot` rides the welcome payload (`releaseWindow` in
   * `setConnected`); live `upsert` / `remove` frames flow through
   * `services/websocket.ts` (the press-feed subscription handler).
   */
  feed: Record<string, ReleaseRow>;
  feedOrder: string[];
  /** Replace the whole feed (a `snapshot` frame / the welcome window). */
  applyReleaseSnapshot: (rows: ReleaseRow[]) => void;
  /** Upsert one row by `releaseId` (an `upsert` frame). */
  applyReleaseUpsert: (row: ReleaseRow) => void;
  /** Delete one row by `releaseId` (a `remove` frame). */
  applyReleaseRemove: (releaseId: string) => void;
  /**
   * Append a batch of older rows (the REST archive "load older"
   * control). Upserts each by `releaseId`; the stable tiebreaker
   * folds them into the existing order.
   */
  appendReleases: (rows: ReleaseRow[]) => void;

  /**
   * Where the forum is pointed: a board is (subject path, organizer) — the
   * floor build, D49. `subject` is the path every command is composed
   * from (`forum post <path>`) and the `board` scope's id; `organizer`
   * names which of its two boards (null: the server picks the open one
   * when lit, else the ordered). `threadId` is the open thread's root
   * entry id (null at the board's thread-list level).
   *
   * ⚠ Two facts, not one: a subject that lights both forum surfaces has one
   * path and two boards, so the organizer travels beside the path.
   */
  forumNav: {
    subject: string | null;
    organizer: "open" | "ordered" | null;
    threadId: string | null;
  };
  setForumNav: (nav: {
    subject?: string | null;
    organizer?: "open" | "ordered" | null;
    threadId?: string | null;
  }) => void;

  /**
   * Live forum records keyed by subscriptionId — fed by
   * the forum source's `subscription-result` (snapshot) + `subscription-delta`
   * (live changes). Mirrors the MQL feed-registry pattern but for forum
   * Documents. See `store/forumActions.ts`.
   */
  forumRecords: Record<string, ForumProjectedRecord[]>;
  /**
   * The scope each subscription watches. ⭐ It is also the DISCRIMINANT
   * for that subscription's records: a `subjects` scope holds
   * `ForumSubjectRecord`s, every other scope holds `ForumEntryRecord`s.
   * Readers narrow with `forumSubjects` / `forumEntries` rather than
   * casting at each call site.
   */
  forumScopes: Record<string, ForumSubscriptionScope>;
  applyForumResult: (
    subscriptionId: string,
    scope: ForumSubscriptionScope,
    records: ForumProjectedRecord[],
  ) => void;
  applyForumDelta: (subscriptionId: string, changes: ForumChange[]) => void;
  clearForumSubscription: (subscriptionId: string) => void;

  /**
   * Dev-only one-shot: set by the dev "Skip to world" button so that,
   * when the roster arrives, `CharacterSelect` auto-plays the first
   * character instead of stopping at the picker. Cleared once consumed.
   * Real players never set it, so the roster behaves normally for them.
   */
  autoEnterPending: boolean;
  setAutoEnterPending: (pending: boolean) => void;

  // Char-gen slices — the pre-world character-creation surfaces.
  /**
   * The character-select roster, populated from the most recent
   * `session.identity` frame. Empty until the frame
   * arrives. Setting it flips the phase to `character-select`.
   */
  charGenRoster: CharGenRosterEntry[];
  /**
   * The ACCOUNT's own standing, from the same roster frame.
   *
   * ⚠ Character select is the one screen where the account is the
   * subject, and it is also the one screen with no character — so no
   * subscription is available and these must ride the payload. An
   * absent member means the server could not answer, never zero.
   */
  accountStanding: AccountStandingPayload;
  /**
   * The signed-in account's display name, from the roster frame. The
   * character-select header names the PERSON — that screen's subject is
   * the account, not any one character on it.
   */
  accountName?: string;
  /**
   * The account's **Compact character** — the one character it takes part
   * in the Compact through, whose card carries the account's figures. From
   * the roster frame, and moved by the answer to `play <id> --compact`.
   * Absent until the server names one.
   */
  compactPlayerId?: string;
  /** Store the roster and flip to `character-select`. */
  setCharGenRoster: (
    roster: CharGenRosterEntry[],
    account?: AccountStandingPayload,
    accountName?: string,
    compactPlayerId?: string,
  ) => void;
  /** The server's answer to `player compact` / `play <id> --compact`. */
  setCompactPlayerId: (compactPlayerId: string) => void;
  /**
   * The current char-gen step state, from the most recent
   * `session.identity` frame. `null` until char-gen begins.
   * Setting a non-`done` state flips the phase to `char-gen`.
   */
  charGenState: CharGenStatePayload | null;
  /** Store the char-gen state and flip to `char-gen` (unless done). */
  setCharGenState: (state: CharGenStatePayload) => void;

  // Client state — server-persisted UI bag.
  /**
   * Cached snapshot of `_clientState` mirrored from the server on
   * session-establish. Keyed by dotted-string (e.g. `'console.tabs'`,
   * `'console.activeTab'`). The shape of each value is feature-defined
   * — components read via typed selectors and cast.
   *
   * Mutations: feature actions (see `consoleActions` exports) call
   * `setLocalClientState` for the optimistic local update and emit
   * the wire write via `websocketClient.sendClientStateWrite`. The
   * store layer stays pure state; the wire layer handles IO.
   */
  clientState: Record<string, unknown>;
  /** Wholesale replace; called from session-establish. */
  setClientStateSnapshot: (snapshot: Record<string, unknown>) => void;
  /**
   * Optimistic local update of one key. Pure state mutation — does
   * NOT emit a wire write. Composed actions (e.g. `addTab`) call
   * this AND `websocketClient.sendClientStateWrite`.
   */
  setLocalClientState: (key: string, value: unknown) => void;

  // Frames — typed message-frame buffer feeding the Terminal.
  /**
   * Catch-all message log. Every `MessageFrame` the server emits to
   * this client is appended here (regardless of topic). Tabs filter
   * over this single array — they don't own their own histories.
   */
  frames: Frame[];
  /** Append one frame; preserves arrival order. */
  /**
   * Epoch ms of the most recent frame to arrive, or `undefined` before
   * the first one.
   *
   * ⭐⭐ **It is a separate slot precisely so it can OUTLIVE the
   * buffer.** The dropped row reports *how long since the last frame*,
   * and the obvious source — `frames[frames.length - 1].timestamp` —
   * is structurally always absent exactly when it is wanted:
   * `WebSocketClient.onclose` calls `clearFrames()`, so by the time the
   * row renders, the buffer is empty. Measured on a real drop: the
   * figure read *"no frame has arrived this session"* in a session that
   * had just rendered a full transcript.
   *
   * ⚠ So `clearFrames` deliberately does not touch it. Scrollback is
   * session-scoped; *when the link last carried something* is a fact
   * about the LINK, and dropping it with the scrollback made the one
   * surface that needs it unable to answer.
   */
  lastFrameAt?: number;
  appendFrame: (frame: Frame) => void;
  /**
   * ⭐ A line was retracted (moderation-go-live D13, the `line-retracted`
   * envelope): every buffered frame whose `commandId` (or `relayId`)
   * matches now reads `body`, and loses the relay text it rendered from.
   * The line is replaced, never dropped — so the terminal and the phone
   * view, which both read this buffer, show *removed by a moderator* in
   * its place.
   */
  retractLine: (key: { commandId?: string; relayId?: string }, body: string) => void;
  /**
   * ⭐ A channel's recent lines (forums W12b — Chat mode opening a channel,
   * and after a reload): each line the buffer does not already hold — by
   * its act (`commandId`), else its id — is placed among the held frames
   * by its time. A line already held keeps the copy you were sent.
   */
  mergeChannelHistory: (lines: readonly ChatHistoryLine[]) => void;
  /** Empty the buffer; called on disconnect. */
  clearFrames: () => void;

  // Console session-scoped state — not persisted, cleared on disconnect.
  /**
   * Unread counter per tab name. Incremented in `appendFrame` for
   * every frame matching an inactive tab's filter; cleared on tab
   * switch. Keys are tab names; missing keys treated as 0.
   */
  /**
   * ⭐ Which routed feed the terminal is showing.
   *
   * Session-scoped, deliberately: a feed is *where you are looking
   * right now*, not a preference. Persisting it would mean logging in
   * tomorrow into Diagnostics because that is where you were when you
   * closed the tab.
   */
  activeFeed: FeedDestination;
  setActiveFeed: (feed: FeedDestination) => void;
  unreadCounts: Record<string, number>;
  /** Bump the counter for one tab by 1. */
  incrementUnread: (tabName: string) => void;
  /** Clear the counter for one tab (called on tab switch). */
  clearUnreadFor: (tabName: string) => void;
  /**
   * Per-tab scroll position. Captured on the active tab's scroll
   * events and restored on tab switch. Keys are tab names.
   */
  scrollPositions: Record<string, number>;
  setScrollPosition: (tabName: string, offset: number) => void;
  /**
   * Per-topic count of frames the ACTIVE tab muted since the start
   * of the session. Drives the filter-drawer badges (Phase 4).
   */
  mutedSinceSessionStart: Record<string, number>;

  // Topic catalogue — session-wide cache of authored descriptors.
  /**
   * `Map<topic, TopicDescriptor>`. Wholesale replaced on every
   * session-establish from `payload.topicCatalogue`. Lookups go
   * through `getTopicDescriptor` — three-tier resolution
   * (cache hit → family-inherited → derived default) mirroring the
   * server's `TopicCatalogue.getDescriptor` so a frame on a
   * previously-unknown topic still resolves to a populated
   * descriptor.
   */
  topicCatalogue: Map<string, TopicDescriptor>;
  /** Replace the cache wholesale. Called from session-establish. */
  setTopicCatalogue: (records: TopicDescriptor[]) => void;
  /** Resolve a topic via the three-tier chain. Always returns a value. */
  getTopicDescriptor: (topic: string) => TopicDescriptor;

  // Emote catalogue — session-wide cache of the authored palette.
  /**
   * `Map<verb, EmoteCatalogueEntry>`, canonical verbs only. Replaced
   * wholesale on session-establish from `payload.emoteCatalogue`.
   *
   * ⚠ **This is the only source the picker may draw from.** It replaced
   * a hardcoded six-entry array whose emoji were typed out beside the
   * verbs they were meant to match — a pairing that drifts from the
   * server's catalogue with nothing failing when it does.
   */
  emoteCatalogue: Map<string, EmoteCatalogueEntry>;
  /**
   * How the catalogue's lazy fetch is doing.
   *
   * ⚠ `failed` is a distinct state from an empty catalogue on purpose.
   * An empty catalogue is a real answer — a world with nothing authored
   * — and the picker renders it as "nothing to pick". A failure that
   * looked the same would be an unwired state wearing an empty state's
   * clothes, which is the exact confusion the honest-state convention
   * exists to prevent.
   */
  emoteCatalogueState: "idle" | "loading" | "loaded" | "failed";
  /**
   * The topics whose frames are reactable acts, as the SERVER defines
   * them. Empty until session-establish, which is the honest state: with
   * no answer from the server the client offers no reaction affordance
   * rather than guessing at one.
   */
  reactableTopics: Set<string>;

  // Stuff registry — session-wide metadata cache (no eviction in v1).
  /**
   * `Map<stuffId, StuffMetadata>`. Populated by every MQL subscription
   * / query consumer the client owns. Reads are O(1) Map lookups.
   * Never evicted; sessions are bounded.
   */
  stuffRegistry: Map<string, StuffMetadata>;
  /**
   * Merge a batch of `StuffMetadata` records into the registry by
   * `stuffId`. Fields present in the new record overwrite; fields
   * absent leave existing values intact (so a subsequent ref-only
   * delta does not clobber detail data previously cached).
   */
  upsertStuffMetadata: (records: StuffMetadata[]) => void;

  // Reactions slice ---------------------------------------------------
  /**
   * `Record<commandId, ReactionActState>` — the live aggregate per
   * reactable act, keyed by the act's `commandId`. Replaced (NOT summed)
   * on each `reaction-delta`: counts are authoritative absolute totals.
   */
  reactions: Record<string, ReactionActState>;
  /**
   * `Record<commandId, epochMs>` — a "moved this tick" marker the
   * counter/train widget animates from. Stamped on every delta.
   */
  reactionMoved: Record<string, number>;
  /**
   * `Record<commandId, ReactionSampleEntry[]>` — the FULL reactor set
   * for an expanded act, populated by `reaction-expand-result`.
   */
  reactionExpansions: Record<string, ReactionSampleEntry[]>;
  /**
   * Replace each act's aggregate from a `reaction-delta`. Counts are
   * authoritative — the widget replaces and animates, never sums.
   */
  applyReactionDelta: (acts: ReactionActState[], at?: number) => void;
  /** Store the full reactor set from a `reaction-expand-result`. */
  applyReactionExpandResult: (
    commandId: string,
    reactors: ReactionSampleEntry[],
  ) => void;
  /**
   * The viewer's client-honored reaction render prefs, from the
   * connection-established payload (intensity / alwaysAggregate /
   * muteChannels). Defaults until the payload arrives.
   */
  reactionPrefs: NonNullable<ConnectionEstablishedPayload["reactionPrefs"]>;

  // Prompt-stack slice -------------------------------------------------
  /**
   * Per-Interactive prompt stack ordered by arrival. Server
   * pushes append; dismissals remove by `promptId`. Doesn't
   * include the base command slot — that's an implicit always-
   * present slot keyed by `BASE_SLOT`.
   */
  prompts: PromptEntry[];
  /**
   * Per-slot draft text. Keyed by `BASE_SLOT` for the base
   * command line, or by `promptId` for each pending prompt.
   * Persists across active-slot switches so a half-typed
   * response survives the player checking on a different prompt.
   * Removed when its prompt dismisses; the base entry persists
   * for the session.
   */
  promptDrafts: Record<string, string>;
  /**
   * ⭐ The primary bar's draft, handed across a remount (client-surface):
   * the fallback bar the stage shows before the primary terminal arrives
   * is replaced by the terminal's own bar, a different element, and the
   * text the player had begun typing must survive the swap.
   */
  primaryDraftCarry: string;
  setPrimaryDraftCarry: (text: string) => void;
  /**
   * ⭐ Text a click put on the PRIMARY bar's command line (the which build:
   * a verb clicked on the `which` card is typed, never sent). A new
   * `nonce` re-seeds the same text.
   */
  primarySeed: { text: string; nonce: number } | null;
  seedPrimaryDraft: (text: string) => void;
  /**
   * Which slot the CommandBar input is currently bound to. Either
   * `BASE_SLOT` or a `promptId` from `prompts`. Set to a new
   * arrival iff `foreground` is true; preserved otherwise.
   */
  activeSlot: string;
  /**
   * ⭐ Which slot EACH bar is on (client-surface D6, #97) — a prompt
   * belongs to the bar that asked, so a second terminal's Enter still
   * sends a command. `activeSlot` mirrors the last bar that moved, for
   * the readers that predate per-bar slots.
   */
  activeSlotByBar: Record<string, string>;
  /** The primary terminal's bar — where an un-barred prompt lands. */
  primaryBarId: string | null;
  setPrimaryBarId: (barId: string | null) => void;
  /**
   * Server-rendered base-prompt string from the most recent
   * `prompt-refresh` Note. Defaults to a quiet `'>'` until the
   * first dispatch-response lands. Shown as the CommandBar sigil
   * when the base slot is active.
   */
  basePrompt: string;
  /**
   * FIFO queue of pending echo-pairing snapshots. One per
   * outbound command; shifted by the inbound `shell.diagnostic`
   * handler so the rendered echo line carries the prompt context
   * that was active when the command was sent (per the slate's
   * snapshot-on-send pattern).
   */
  echoSnapshotQueue: EchoSnapshot[];
  /** The act keys of the last commands the player typed (newest last, a short window). */
  typedCommandIds: string[];
  /** Note an act key as a typed command's. */
  noteTypedCommand: (commandId: string) => void;
  /**
   * Push a fresh prompt entry. If `entry.foreground` is true (the
   * default), the active slot flips to the new entry; if false,
   * the entry joins the stack but active stays put. Idempotent
   * on duplicate `promptId` (substrate should never re-push the
   * same id, but the dedupe keeps client state honest).
   */
  pushPrompt: (entry: PromptEntry) => void;
  /**
   * Remove a prompt by id. Drops its draft. If the dismissed
   * prompt was active, fall through to the new top of stack, or
   * back to `BASE_SLOT` when the stack empties.
   */
  dismissPrompt: (promptId: string) => void;
  /**
   * Annotate (or clear) a prompt's inline validation error. The
   * server keeps the prompt alive when the validator rejects;
   * the renderer surfaces the message and waits for a fresh
   * response on the same id.
   */
  setPromptValidationError: (promptId: string, message: string | null) => void;
  /**
   * Switch the active slot. Pass `BASE_SLOT` to return to command
   * mode. Pass a `promptId` to bind input to that prompt. Unknown
   * slots are no-ops (so a stale UI click after the prompt
   * dismissed doesn't strand the state).
   */
  setActiveSlot: (slot: string, barId?: string) => void;
  /**
   * Replace the draft text for a slot. Writes to `BASE_SLOT` or
   * any pending prompt id; unknown slots are stored anyway so
   * a same-tick race (typing while a prompt dismisses) doesn't
   * silently swallow input.
   */
  setDraft: (slot: string, text: string) => void;
  /**
   * Replace the base-prompt string. Called whenever a
   * `prompt-refresh` Note arrives on a dispatch-response.
   */
  setBasePrompt: (rendered: string) => void;
  /**
   * Push an echo-pairing snapshot onto the FIFO queue. Called by
   * the App's `sendCommand` seam at command send time.
   */
  pushEchoSnapshot: (snap: EchoSnapshot) => void;
  /**
   * Pop the FIFO head and return it; `null` when the queue is
   * empty (which can happen on server-initiated echoes the
   * client didn't trigger — disconnect-replay, audit injection,
   * etc.).
   */
  shiftEchoSnapshot: () => EchoSnapshot | null;
  /**
   * Drop all prompt state. Called by the WebSocket service on
   * disconnect — pending awaits server-side are already being
   * cancelled via `cancelAll('host-disconnected')` and the
   * client-side stack should match. Base prompt is preserved
   * across disconnects (reconnect refreshes it on the next
   * dispatch).
   */
  clearPrompts: () => void;
}

/**
 * Maximum breadcrumb history depth — the inspection-card
 * requirements' "last 6 focus values" rule.
 */
const CARD_BREADCRUMB_CAP = 6;

/**
 * Three-tier topic resolution mirroring
 * `TopicCatalogue.getDescriptor` on the server. Cache hit →
 * family-inherited (walk the dotted-path chain for the nearest
 * authored ancestor) → derived default (titlecased last segment,
 * `'(no description)'`). Always returns a populated descriptor.
 */
function resolveTopicDescriptor(
  cache: Map<string, TopicDescriptor>,
  topic: string,
): TopicDescriptor {
  const authored = cache.get(topic);
  if (authored) return authored;
  const segments = topic.split(".");
  for (let i = segments.length - 1; i >= 1; i--) {
    const ancestorPath = segments.slice(0, i).join(".");
    const ancestor = cache.get(ancestorPath);
    if (ancestor) {
      const leaf = segments[segments.length - 1] ?? "";
      return {
        topic,
        family: ancestorPath,
        label: `${ancestor.label} (${titleCase(leaf)})`,
        description: ancestor.description,
        // A leaf inherits its ancestor's attention shape along with its
        // prose, exactly as the server's TopicCatalogue does. The two
        // resolvers must agree or the client renders a frame the server
        // classified differently.
        address: ancestor.address,
        actor: ancestor.actor,
        weight: ancestor.weight,
        audience: ancestor.audience,
        durable: ancestor.durable,
        affordance: ancestor.affordance,
      };
    }
  }
  const leaf = segments[segments.length - 1] ?? topic;
  const family = segments.length > 1 ? segments.slice(0, -1).join(".") : "";
  return {
    topic,
    family,
    label: titleCase(leaf),
    description: "(no description)",
    // The conservative floor, mirroring the server's FACET_FLOOR: an
    // unauthored topic should be quiet, not loud.
    address: "ambient",
    actor: "system",
    weight: "diagnostic",
    audience: "all",
    durable: false,
    affordance: "decays",
  };
}

function titleCase(segment: string): string {
  if (!segment) return segment;
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

/**
 * Stable display order for the "Who's Online" roster: recognized
 * characters first, then case-insensitively by `header`, with `handle` as
 * the final tiebreaker so the order is deterministic.
 */
function orderRoster(roster: Record<string, RosterRow>): string[] {
  return Object.values(roster)
    .sort((a, b) => {
      if (a.recognized !== b.recognized) return a.recognized ? -1 : 1;
      const byHeader = a.header.localeCompare(b.header, undefined, {
        sensitivity: "base",
      });
      if (byHeader !== 0) return byHeader;
      return a.handle.localeCompare(b.handle);
    })
    .map((row) => row.handle);
}

/**
 * Stable display order for the release news-ticker: pinned rows first,
 * then by `publishedAt` descending (newest first), with `releaseId` as
 * the final tiebreaker so the order is deterministic. This is a STABLE
 * tiebreaker over the already-server-ordered payload — the server owns
 * order/pins; the client re-sort only keeps the keyed map deterministic
 * after individual upserts/removes.
 */
function orderFeed(feed: Record<string, ReleaseRow>): string[] {
  return Object.values(feed)
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (a.publishedAt !== b.publishedAt) return b.publishedAt - a.publishedAt;
      return a.releaseId.localeCompare(b.releaseId);
    })
    .map((row) => row.releaseId);
}

/**
 * Append every backfilled frame the buffer does not already hold.
 *
 * ⚠ Deduped by frame `id`, not by position: a reconnect's backfill
 * window overlaps whatever the buffer kept, and the overlap is the
 * normal case rather than the edge one. Order is the server's — the
 * store returns oldest→newest — so appending the tail is the only
 * placement that is right without re-sorting, and re-sorting is not
 * available anyway: several frames legitimately share a millisecond.
 */
function appendMissing(
  buffer: readonly Frame[],
  backfill: readonly Frame[],
): Frame[] {
  if (backfill.length === 0) return buffer as Frame[];
  const stored = new Map(backfill.map((f) => [f.id, f]));
  /*
   * ⭐ The record is the truth for a line you already hold, too: a line a
   * moderator removed while you were away comes back from the record
   * already replaced (moderation-go-live D13), so a buffered copy whose
   * body differs from its stored one takes the stored body.
   */
  let changed = false;
  const kept = buffer.map((f) => {
    const s = stored.get(f.id);
    if (!s || s.body === f.body) return f;
    changed = true;
    return retracted(f, s.body);
  });
  const have = new Set(buffer.map((f) => f.id));
  const missing = backfill.filter((f) => !have.has(f.id));
  if (missing.length === 0) return changed ? kept : (buffer as Frame[]);
  return [...kept, ...missing];
}

/**
 * ⭐ Place a channel's ring lines among the held frames by their time
 * (forums W12b). A line already held — the same act (`commandId`) or the
 * same id — is skipped: the copy you were sent is the one rendered for you.
 * Returns the buffer itself when nothing is missing.
 */
export function mergeHistory(buffer: readonly Frame[], lines: readonly ChatHistoryLine[]): Frame[] {
  // ⭐ A held line with no gutter number this session (a backfilled one)
  // takes the number the history gave it — so its controls work (W12b).
  const numberOf = new Map(
    lines.filter((l) => l.commandId !== undefined && l.frameId !== undefined).map((l) => [l.commandId!, l.frameId!]),
  );
  let numbered = false;
  const held = buffer.map((f) => {
    const n = f.commandId !== undefined && f.frameId === undefined ? numberOf.get(f.commandId) : undefined;
    if (n === undefined) return f;
    numbered = true;
    return { ...f, frameId: n };
  });
  buffer = numbered ? held : buffer;
  const acts = new Set(buffer.map((f) => f.commandId).filter((c): c is string => c !== undefined));
  const ids = new Set(buffer.map((f) => f.id));
  const missing: Frame[] = lines
    .filter((l) => !ids.has(l.id) && (l.commandId === undefined || !acts.has(l.commandId)))
    .map((l) => ({
      id: l.id,
      topic: l.topic,
      body: l.body,
      timestamp: l.at,
      ...(l.tags !== undefined ? { tags: l.tags } : {}),
      ...(l.commandId !== undefined ? { commandId: l.commandId } : {}),
      ...(l.frameId !== undefined ? { frameId: l.frameId } : {}),
    }));
  if (missing.length === 0) return buffer as Frame[];
  const out = [...buffer];
  for (const m of missing) {
    let at = out.findIndex((f) => f.timestamp > m.timestamp);
    if (at < 0) at = out.length;
    out.splice(at, 0, m);
  }
  return out;
}

/**
 * A frame as it reads once retracted: the new body, and none of the
 * structured fields a template would render the old words from.
 */
function retracted(frame: Frame, body: string): Frame {
  const { relay: _relay, ...rest } = frame;
  return { ...rest, body };
}

/**
 * Initial auth state.
 */
const initialAuthState: AuthState = {
  isAuthenticated: false,
  user: null,
  player: null,
};

/**
 * Initial connection state.
 */
const initialConnectionState: ConnectionState = {
  // 'connected' is the silent default — the indicator only speaks up
  // once an established connection actually drops. `isConnected` is the
  // literal socket boolean (false until the WS opens).
  link: "connected",
  isConnected: false,
  socketId: null,
  sessionId: null,
  error: null,
};

/**
 * Zustand store.
 */
export const useStore = create<StoreState>((set, get) => ({
  // CMS editor slice (state + REST-driven actions). Composed first; it
  // only touches the `cms.*` keys, so the slice's narrower `set`/`get`
  // are structurally compatible with the store's.
  ...createCmsSlice(
    set as Parameters<typeof createCmsSlice>[0],
    get as Parameters<typeof createCmsSlice>[1],
  ),

  // CMS Studio composer slice (state + REST-driven describe). Only
  // touches the `studio.*` keys; shares the same narrow set/get shape.
  ...createStudioSlice(
    set as Parameters<typeof createStudioSlice>[0],
    get as Parameters<typeof createStudioSlice>[1],
  ),

  // The card feed — the right column's cards, keyed by subscription
  // handle. Only touches `cards`; same narrow set/get shape.
  ...createCardFeedSlice(
    set as Parameters<typeof createCardFeedSlice>[0],
    get as Parameters<typeof createCardFeedSlice>[1],
  ),

  // ⭐ Your map and where you are — the two navigation subscriptions.
  // Only touches `navSections` / `mapCopy`.
  ...createNavSlice(set as Parameters<typeof createNavSlice>[0]),

  // ⭐ What last changed each live surface, and which command did it.
  ...createChangeSlice(set as Parameters<typeof createChangeSlice>[0]),

  // ⭐ The open tooltip stack — a snapshot per entry, never a card.
  ...createTooltipSlice(set as Parameters<typeof createTooltipSlice>[0]),

  // ⭐ The one stream player: its slot, sound, ✕ and the front page's program.
  ...createPlayerSlice(set as Parameters<typeof createPlayerSlice>[0]),

  // The affordance cache — one answer per subject, read by BOTH the
  // radial and every card body's composition chips. Only touches the
  // `affordance*` keys.
  ...createAffordanceSlice(
    set as Parameters<typeof createAffordanceSlice>[0],
    get as Parameters<typeof createAffordanceSlice>[1],
  ),

  // Auth state
  auth: initialAuthState,

  configuredProviders: null,
  setConfiguredProviders: (providers) =>
    set({ configuredProviders: providers }),

  accountLinks: [],
  setAccountLinks: (links) => set({ accountLinks: links }),

  serverFacts: {},
  setServerFacts: (facts) => set({ serverFacts: facts }),
  ageAsk: false,
  setAgeAsk: (ask) => set({ ageAsk: ask }),
  buildState: null,
  setBuildState: (buildState) => set({ buildState }),

  setAuth: (auth) =>
    set((state) => {
      const nextAuth = { ...state.auth, ...auth };
      // Crossing the unauthenticated boundary: once a Google session
      // is confirmed, leave the login takeover. The specific
      // post-login destination (character-select / char-gen / in-world)
      // is chosen by the first server frame after the WebSocket
      // connects; until then we sit in the neutral `connecting` phase (a
      // quiet splash), never the character-select/roster screen and never
      // bouncing back to login. If auth is cleared, return to
      // `unauthenticated`.
      let connectionPhase = state.connectionPhase;
      if (
        nextAuth.isAuthenticated &&
        state.connectionPhase === "unauthenticated"
      ) {
        connectionPhase = "connecting";
      } else if (!nextAuth.isAuthenticated) {
        connectionPhase = "unauthenticated";
      }
      return { auth: nextAuth, connectionPhase };
    }),

  clearAuth: () =>
    set({
      auth: initialAuthState,
      connectionPhase: "unauthenticated",
    }),

  // Connection state
  connection: initialConnectionState,
  selfInteractiveId: null,
  selfAvatarId: null,
  selfIdentityPath: null,
  inbox: null,
  setInbox: (inbox) => set({ inbox }),
  toasts: [],
  // Newest last; at most three at once — a fourth pushes the oldest out.
  pushToast: (toast) =>
    set((state) => ({ toasts: [...state.toasts.filter((t) => t.id !== toast.id), toast].slice(-3) })),
  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
  sheetAsked: null,
  askForSheet: (cardId) => set({ sheetAsked: cardId === null ? null : { cardId, at: Date.now() } }),

  // Connection-phase slice. Initial phase mirrors the initial auth
  // state (unauthenticated until /auth/status confirms a session);
  // setAuth/setConnected/the char-gen frames advance it from there.
  connectionPhase: "unauthenticated",

  setConnectionPhase: (phase) =>
    set((state) =>
      state.connectionPhase === phase
        ? {}
        : // ⭐ A new screen starts with a clean status bar (#59): a preview
          // left hovering on the roster or in intake must not follow the
          // player into the world.
          { connectionPhase: phase, ghostPreview: null, ghostFlash: null },
    ),

  // Ghost command line — preview + transient flash. Input mode is now
  // server-authoritative (the per-bar `cockpit.inputModes` map applied by
  // the command interpreter); the client only displays it.
  ghostPreview: null,
  ghostFlash: null,
  setGhostPreview: (command) => set(() => ({ ghostPreview: command })),
  flashGhost: (message) => set(() => ({ ghostFlash: message })),

  commandSheet: null,
  openCommandSheet: (command) => set(() => ({ commandSheet: command })),
  closeCommandSheet: () => set(() => ({ commandSheet: null })),

  // The widget shelf's `self`-card record.
  shelfFigures: null,
  setShelfFigures: (record) => set(() => ({ shelfFigures: record })),
  mergeShelfFigures: (patch) =>
    set((s) =>
      s.shelfFigures === null
        ? // A patch with no prior record cannot be merged into
          // anything. Dropping it is correct: the card's initial
          // RESULT is what establishes the record, and a delta that
          // arrives first would produce a partial record with an
          // invented `stuffId`.
          {}
        : { shelfFigures: { ...s.shelfFigures, ...patch } },
    ),

  // "Social / Notifications" settings-card modal toggle (account menu).
  socialPanelOpen: false,
  modePanelOpen: true,
  dockHeight: null,
  setDockHeight: (px) => set(() => ({ dockHeight: px })),
  setModePanelOpen: (open) => set(() => ({ modePanelOpen: open })),
  governView: { page: { kind: "docket" }, bill: null },
  setGovernView: (next) => set((s) => ({ governView: { ...s.governView, ...next } })),
  postView: { place: { kind: "home" }, thread: null, sort: "hot", creating: false, browsing: false },
  setPostView: (next) => set((s) => ({ postView: { ...s.postView, ...next } })),
  chatView: { place: null, dmReadAt: {}, since: Date.now(), browsing: false },
  setChatView: (next) => set((s) => ({ chatView: { ...s.chatView, ...next } })),
  setSocialPanelOpen: (open) => set(() => ({ socialPanelOpen: open })),

  // Summoned-card tier (the no-modal side panel).
  summonedPanel: null,
  openPanel: (kind) => set(() => ({ summonedPanel: kind })),
  closePanel: () => set(() => ({ summonedPanel: null })),

  // Right-column cockpit card axis (world layout): inspection | who's-online
  // | news-ticker.

  wikiPage: null,
  // Reading a page SWITCHES to the card. The verb's whole purpose is
  // to put an article in front of somebody, and leaving it behind a
  // tab they have to know about would make the card a thing you find
  // rather than a thing you use.
  setWikiPage: (page) => set(() => ({ wikiPage: page })),

  // "Who's Online" roster (self.group). Keyed by stable handle;
  // ordering recomputed on every mutation (recognized first, then header).
  roster: {},
  rosterOrder: [],
  applyRosterSnapshot: (rows) =>
    set(() => {
      const roster: Record<string, RosterRow> = {};
      for (const row of rows) roster[row.handle] = row;
      return { roster, rosterOrder: orderRoster(roster) };
    }),
  applyRosterAdd: (row) =>
    set((state) => {
      const roster = { ...state.roster, [row.handle]: row };
      return { roster, rosterOrder: orderRoster(roster) };
    }),
  applyRosterRemove: (handle) =>
    set((state) => {
      if (!(handle in state.roster)) return {};
      const { [handle]: _drop, ...roster } = state.roster;
      return { roster, rosterOrder: orderRoster(roster) };
    }),

  // Release news-ticker feed (the press-feed subscription). Keyed by stable
  // releaseId; ordering recomputed on every mutation (pins first, then
  // publishedAt desc) as a stable tiebreaker over the server's order.
  feed: {},
  feedOrder: [],
  applyReleaseSnapshot: (rows) =>
    set(() => {
      const feed: Record<string, ReleaseRow> = {};
      for (const row of rows) feed[row.releaseId] = row;
      return { feed, feedOrder: orderFeed(feed) };
    }),
  applyReleaseUpsert: (row) =>
    set((state) => {
      const feed = { ...state.feed, [row.releaseId]: row };
      return { feed, feedOrder: orderFeed(feed) };
    }),
  applyReleaseRemove: (releaseId) =>
    set((state) => {
      if (!(releaseId in state.feed)) return {};
      const { [releaseId]: _drop, ...feed } = state.feed;
      return { feed, feedOrder: orderFeed(feed) };
    }),
  appendReleases: (rows) =>
    set((state) => {
      if (rows.length === 0) return {};
      const feed = { ...state.feed };
      for (const row of rows) feed[row.releaseId] = row;
      return { feed, feedOrder: orderFeed(feed) };
    }),

  forumNav: { subject: null, organizer: null, threadId: null },
  setForumNav: (nav) =>
    set((state) => ({
      forumNav: {
        subject: nav.subject !== undefined ? nav.subject : state.forumNav.subject,
        organizer:
          nav.organizer !== undefined ? nav.organizer : state.forumNav.organizer,
        threadId:
          nav.threadId !== undefined ? nav.threadId : state.forumNav.threadId,
      },
    })),

  forumRecords: {},
  forumScopes: {},
  applyForumResult: (subscriptionId, scope, records) =>
    set((state) => ({
      forumRecords: { ...state.forumRecords, [subscriptionId]: records },
      forumScopes: { ...state.forumScopes, [subscriptionId]: scope },
    })),
  applyForumDelta: (subscriptionId, changes) =>
    set((state) => {
      const current = state.forumRecords[subscriptionId] ?? [];
      const byId = new Map(current.map((r) => [r.id, r]));
      for (const change of changes) {
        if (change.op === "remove") {
          byId.delete(change.key);
        } else if (change.fields) {
          // add / replace both upsert the full record.
          byId.set(change.key, change.fields);
        }
      }
      return {
        forumRecords: {
          ...state.forumRecords,
          [subscriptionId]: [...byId.values()],
        },
      };
    }),
  clearForumSubscription: (subscriptionId) =>
    set((state) => {
      const records = { ...state.forumRecords };
      const scopes = { ...state.forumScopes };
      delete records[subscriptionId];
      delete scopes[subscriptionId];
      return { forumRecords: records, forumScopes: scopes };
    }),

  autoEnterPending: false,
  setAutoEnterPending: (pending) => set({ autoEnterPending: pending }),

  // Char-gen slices (initial cleared state).
  charGenRoster: [],
  accountStanding: {},

  setCharGenRoster: (roster, account, accountName, compactPlayerId) =>
    set(() => ({
      charGenRoster: roster,
      accountStanding: account ?? {},
      accountName,
      compactPlayerId,
      connectionPhase: "character-select",
    })),

  setCompactPlayerId: (compactPlayerId) => set(() => ({ compactPlayerId })),

  charGenState: null,

  setCharGenState: (charGenState) =>
    set(() => ({
      charGenState,
      // A char-gen state frame means we're mid-creation. The in-world
      // flip rides the `session.link` that `embody
      // confirm` fires after commit (setConnected), not a state frame.
      connectionPhase: "char-gen" as const,
    })),

  setConnection: (connection) =>
    set((state) => ({
      connection: { ...state.connection, ...connection },
    })),

  setConnected: (payload) => {
    const topicMap = new Map<string, TopicDescriptor>();
    for (const d of payload.topicCatalogue ?? []) {
      topicMap.set(d.topic, d);
    }
    // ⚠ The reactable-topic set rides the payload; the emote CATALOGUE
    // does not — it is fetched lazily from `/api/emotes` on the first
    // picker open. See `store/emoteCatalogue.ts` for why.
    const reactable = new Set<string>(payload.reactableTopics ?? []);
    // Seed the news-ticker feed from the welcome snapshot, exactly as the
    // topic catalogue is consumed — releases have no presence event to
    // hang a snapshot on, so the welcome window is the initial `snapshot`.
    const feed: Record<string, ReleaseRow> = {};
    for (const row of payload.releaseWindow ?? []) {
      feed[row.releaseId] = row;
    }
    /*
     * ⭐⭐ **The record layer's backfill — the buffer stops being the
     * only copy.**
     *
     * Before this, clearing site data destroyed your scrollback and a
     * second device started empty. The server now retains a bounded
     * per-player window and ships it with the welcome payload, so the
     * client buffer is a CACHE over it.
     *
     * ⚠ This changes the meaning of an existing behaviour rather than
     * adding one, which is why `clearFrames` is deliberately left in
     * place below: the old path is not deleted until the backfill has
     * been driven live.
     */
    /*
     * ⭐ **A backfilled frame never carries `carded`, and that is a
     * decision.**
     *
     * The `shell.result` filter hides a frame because a card is showing
     * the same content RIGHT NOW. A backfilled frame has no card — it is
     * your history — so hiding it would lose exactly what the
     * filter-not-placement design promised to keep: *filtering keeps
     * your `who` history searchable while keeping it out of sight.*
     *
     * ⚠ Stated rather than left to the field list below, because "the
     * mapper happens not to copy it" and "history is deliberately
     * unfiltered" look identical from the code and only one of them
     * survives a refactor.
     */
    const backfill: Frame[] = (payload.frameBackfill ?? []).map((f) => ({
      id: f.id,
      topic: f.topic,
      body: f.body,
      timestamp: f.at,
      // ⭐ The tags, as the record keeps them (W12b): a chat line finds its
      // channel by its `channel:<path>` tag, and a backfilled line had none —
      // so Chat mode lost every line on a reload.
      ...(f.tags !== undefined ? { tags: f.tags } : {}),
      // The line's key, so a later retraction finds a backfilled line.
      ...(f.commandId !== undefined ? { commandId: f.commandId } : {}),
      ...(f.relayId !== undefined ? { relayId: f.relayId } : {}),
    }));
    set((state) => ({
      // Entering the world from char-gen or the roster starts a fresh
      // terminal — drop the buffer (and its unread/muted bookkeeping) so
      // the player doesn't carry the `embody …` command echoes into the
      // world, and seed it from the server's record instead of from
      // nothing. A reconnect (already in-world) keeps its scrollback and
      // takes only what it MISSED: frames delivered while it was
      // linkdead are the whole reason a reconnect needs the store at
      // all, and appending is order-correct because those are by
      // definition the newest ones.
      ...(state.connectionPhase === "in-world"
        ? {
            frames: appendMissing(state.frames, backfill),
          }
        : {
            frames: backfill,
            unreadCounts: {},
            mutedSinceSessionStart: {},
          }),
      connection: {
        link: "connected",
        isConnected: true,
        socketId: payload.socketId,
        sessionId: payload.sessionId,
        error: null,
        // ⚠ Stamped here, not on the socket open: this is the frame
        // that says the connection is USABLE. A reconnect re-issues it,
        // so the clock restarts — which is why the popover's row is
        // labelled "this connection" rather than "session".
        connectedAt: Date.now(),
        // ⭐ `roundTripMs` and `retryAt` are absent here by
        // CONSTRUCTION — this is a whole-object replacement, not a
        // merge, so a stale trip measured on the dead socket and a
        // countdown to an attempt that has already succeeded both
        // vanish without anyone having to remember to clear them. The
        // heartbeat's first ping repopulates the trip within a beat.
      },
      // An established frame always carries an Avatar (avatarStuffId),
      // so it is unconditionally the in-world flip — regardless of
      // prior phase (char-gen commit, roster select, or a fresh
      // login that already had a character).
      connectionPhase: "in-world",
      charGenState: null,
      /*
       * ⚠ Cards belong to the server's SESSION (its Interactive). A
       * reconnect that resumes it keeps them; a NEW one — a fresh login,
       * a server restart — starts with an empty registry, so the cards
       * the client still held were orphans: a second room card, a second
       * `who`, controls that act on nothing.
       */
      ...(state.selfInteractiveId !== payload.interactiveStuffId
        ? { cards: {}, cardOrder: [] }
        : {}),
      selfInteractiveId: payload.interactiveStuffId,
      selfAvatarId: payload.avatarStuffId,
      selfIdentityPath: payload.avatarIdentityPath ?? null,
      inbox: payload.inbox ?? null,
      topicCatalogue: topicMap,
      reactableTopics: reactable,
      feed,
      feedOrder: orderFeed(feed),
      /*
       * ⭐ Every setting the server declares `client: true` (`shell.result`,
       * `spoiler.appetite`) arrives IN the client-state snapshot, and the
       * write path pushes it there too (tooltips D5) — one home, so the
       * first render and a later `settings set` cannot disagree.
       */
      clientState: { ...(payload.clientState ?? {}) },
      ...(payload.reactionPrefs
        ? { reactionPrefs: payload.reactionPrefs }
        : {}),
      auth: {
        isAuthenticated: true,
        user: {
          id: payload.userId,
          email: "",
          displayName: [
            payload.player.honorific,
            payload.player.name,
            payload.player.surname,
            payload.player.nameSuffix,
          ]
            .filter(Boolean)
            .join(" ")
            .trim(),
        },
        player: payload.player,
      },
    }));
  },

  setDisconnected: (error, link = "reconnecting", retryAt) =>
    set((state) => {
      // A dropped guest can't resume — the server reaped the avatar on
      // disconnect — so route them to the start screen (their throwaway
      // session is over). Real users stay in-world on a drop; the
      // Reconnect banner handles give-up, and the avatar persists
      // server-side for a seamless resume.
      const droppedGuest =
        link === "dropped" && state.auth.player?.isGuest === true;
      const toStartScreen = !state.auth.isAuthenticated || droppedGuest;
      return {
        connection: {
          link,
          isConnected: false,
          socketId: null,
          sessionId: null,
          error: error || null,
          // ⚠ `connectedAt` is deliberately NOT carried over. There is
          // no live connection to have a duration, and reporting the
          // dead one's age would be a figure about nothing.
          //
          // ⚠ Nor is `roundTripMs`, for the same reason and more
          // sharply: the last measured trip belongs to a socket that no
          // longer exists, so keeping it would leave a confident
          // latency reading sitting beside the word "dropped".
          //
          /*
           * ⚠⚠ An omitted `retryAt` means *"I have nothing to say about
           * the schedule"*, NOT *"there is no schedule"* — so it is
           * CARRIED OVER rather than dropped.
           *
           * Measured: a failing socket fires `onerror` before `onclose`,
           * and `onerror` calls this with two arguments. Treating the
           * omission as a clear made the countdown blink to empty on
           * every attempt, and — worse — a late `onerror` arriving after
           * the machine had given up would restore `reconnecting` with
           * no schedule at all, leaving the bar promising a retry that
           * nothing would ever fire.
           *
           * ⭐ A `dropped` link is the one state that genuinely has no
           * next attempt, so it clears — which is the rule the honest
           * figure needs and the reason it is expressed as a rule
           * rather than as a parameter every caller must remember.
           */
          ...(link === "dropped"
            ? {}
            : retryAt !== undefined
              ? { retryAt }
              : state.connection.retryAt !== undefined
                ? { retryAt: state.connection.retryAt }
                : {}),
        },
        selfInteractiveId: null,
        selfAvatarId: null,
        selfIdentityPath: null,
        inbox: null,
        toasts: [],
        // Drop char-gen surfaces on disconnect; the next connection
        // re-issues the roster / char-gen frames.
        charGenRoster: [],
        charGenState: null,
        connectionPhase: toStartScreen
          ? "unauthenticated"
          : state.connectionPhase === "in-world"
            ? "in-world"
            : state.connectionPhase,
        // Clear identity for a dropped guest so the start screen shows
        // the logged-out state, not a stale guest.
        ...(droppedGuest
          ? { auth: { isAuthenticated: false, user: null, player: null } }
          : {}),
      };
    }),

  // Inspection-card slice (initial cleared state)
  // Prompt-stack slice (initial cleared state)
  prompts: [],
  promptDrafts: { [BASE_SLOT]: "" },
  primaryDraftCarry: "",
  primarySeed: null,
  activeSlot: BASE_SLOT,
  activeSlotByBar: {},
  primaryBarId: null,
  basePrompt: ">",
  echoSnapshotQueue: [],
  typedCommandIds: [],
  noteTypedCommand: (commandId) =>
    set((state) =>
      state.typedCommandIds.includes(commandId)
        ? {}
        : { typedCommandIds: [...state.typedCommandIds, commandId].slice(-TYPED_WINDOW) },
    ),

  setPrimaryBarId: (barId) =>
    set((state) => (state.primaryBarId === barId ? {} : { primaryBarId: barId })),

  pushPrompt: (entry) =>
    set((state) => {
      // Dedupe on promptId — if a duplicate id arrives (substrate
      // bug or replay), replace the existing entry so the renderer
      // doesn't double-display it.
      const filtered = state.prompts.filter(
        (p) => p.promptId !== entry.promptId,
      );
      const prompts = [...filtered, entry];
      // A compose prompt may arrive with the text it is EDITING. Seed
      // the draft with it, or the box opens empty and posting
      // replaces the whole body — "edit" would mean "retype".
      const seed =
        entry.kind === "compose" && entry.initial !== undefined
          ? entry.initial
          : "";
      const drafts =
        state.promptDrafts[entry.promptId] !== undefined
          ? state.promptDrafts
          : { ...state.promptDrafts, [entry.promptId]: seed };
      // foreground: true → take the active slot; false → leave
      // whatever the player was on. Per the slate's auto-switch
      // default.
      const activeSlot = entry.foreground ? entry.promptId : state.activeSlot;
      // ⭐ …on the bar that asked, or the primary's (#97).
      const bar = entry.barId ?? state.primaryBarId ?? "*";
      const activeSlotByBar = entry.foreground
        ? { ...state.activeSlotByBar, [bar]: entry.promptId }
        : state.activeSlotByBar;
      return { prompts, promptDrafts: drafts, activeSlot, activeSlotByBar };
    }),

  dismissPrompt: (promptId) =>
    set((state) => {
      const prompts = state.prompts.filter((p) => p.promptId !== promptId);
      if (prompts.length === state.prompts.length) {
        // Nothing to dismiss. Fall back to BASE if active was the
        // missing id anyway (paranoia for stale UI state).
        return state.activeSlot === promptId ? { activeSlot: BASE_SLOT } : {};
      }
      // Drop the draft for the dismissed slot. The base slot's
      // draft is never the target here (BASE_SLOT never matches a
      // promptId).
      const { [promptId]: _drop, ...promptDrafts } = state.promptDrafts;
      let activeSlot: string = state.activeSlot;
      if (activeSlot === promptId) {
        const newTop = prompts[prompts.length - 1];
        activeSlot = newTop ? newTop.promptId : BASE_SLOT;
      }
      // Each bar that was on it falls to its own newest prompt, or base.
      const activeSlotByBar: Record<string, string> = {};
      for (const [bar, slot] of Object.entries(state.activeSlotByBar)) {
        if (slot !== promptId) {
          activeSlotByBar[bar] = slot;
          continue;
        }
        const mine = prompts.filter(
          (p) => (p.barId ?? state.primaryBarId ?? "*") === bar,
        );
        const top = mine[mine.length - 1];
        activeSlotByBar[bar] = top ? top.promptId : BASE_SLOT;
      }
      return { prompts, promptDrafts, activeSlot, activeSlotByBar };
    }),

  setPromptValidationError: (promptId, message) =>
    set((state) => {
      let changed = false;
      const prompts = state.prompts.map((p) => {
        if (p.promptId !== promptId) return p;
        if (message === null) {
          if (p.validationError === undefined) return p;
          changed = true;
          const { validationError: _drop, ...rest } = p;
          return rest as PromptEntry;
        }
        if (p.validationError === message) return p;
        changed = true;
        return { ...p, validationError: message } as PromptEntry;
      });
      return changed ? { prompts } : {};
    }),

  setActiveSlot: (slot, barId) =>
    set((state) => {
      if (slot !== BASE_SLOT && !state.prompts.some((p) => p.promptId === slot)) {
        return {};
      }
      const bar = barId ?? state.primaryBarId ?? "*";
      if (slot === state.activeSlot && state.activeSlotByBar[bar] === slot) return {};
      return {
        activeSlot: slot,
        activeSlotByBar: { ...state.activeSlotByBar, [bar]: slot },
      };
    }),

  setPrimaryDraftCarry: (text) => set(() => ({ primaryDraftCarry: text })),

  seedPrimaryDraft: (text) =>
    set((state) => ({ primarySeed: { text, nonce: (state.primarySeed?.nonce ?? 0) + 1 } })),

  setDraft: (slot, text) =>
    set((state) => {
      if (state.promptDrafts[slot] === text) return {};
      return { promptDrafts: { ...state.promptDrafts, [slot]: text } };
    }),

  setBasePrompt: (rendered) =>
    set((state) => {
      if (state.basePrompt === rendered) return {};
      return { basePrompt: rendered };
    }),

  pushEchoSnapshot: (snap) =>
    set((state) => ({
      echoSnapshotQueue: [...state.echoSnapshotQueue, snap],
    })),

  shiftEchoSnapshot: () => {
    let popped: EchoSnapshot | null = null;
    set((state) => {
      if (state.echoSnapshotQueue.length === 0) return {};
      const [head, ...rest] = state.echoSnapshotQueue;
      popped = head ?? null;
      return { echoSnapshotQueue: rest };
    });
    return popped;
  },

  clearPrompts: () =>
    set(() => ({
      prompts: [],
      promptDrafts: { [BASE_SLOT]: "" },
      activeSlot: BASE_SLOT,
      activeSlotByBar: {},
      echoSnapshotQueue: [],
    })),

  // Client state slice
  clientState: {},

  setClientStateSnapshot: (snapshot) =>
    set(() => ({ clientState: { ...snapshot } })),

  setLocalClientState: (key, value) =>
    set((state) => ({
      clientState: { ...state.clientState, [key]: value },
    })),

  // Frames slice
  frames: [],

  appendFrame: (frame) =>
    set((state) => {
      const tabs =
        (state.clientState["console.tabs"] as ConsoleTab[] | undefined) ?? [];
      const active =
        (state.clientState["console.activeTab"] as string | undefined) ?? "All";
      let unreadCounts = state.unreadCounts;
      let mutedSinceSessionStart = state.mutedSinceSessionStart;
      let unreadChanged = false;
      const nextUnread: Record<string, number> = { ...unreadCounts };
      for (const tab of tabs) {
        if (tab.name === active || !prints(frame)) continue;
        if (tab.muted.includes(frame.topic)) continue;
        const prev = nextUnread[tab.name] ?? 0;
        nextUnread[tab.name] = prev + 1;
        unreadChanged = true;
      }
      if (unreadChanged) unreadCounts = nextUnread;
      // Track frames suppressed by the active tab's mute set.
      const activeTab = tabs.find((t) => t.name === active);
      if (activeTab && activeTab.muted.includes(frame.topic)) {
        mutedSinceSessionStart = {
          ...mutedSinceSessionStart,
          [frame.topic]: (mutedSinceSessionStart[frame.topic] ?? 0) + 1,
        };
      }
      return {
        frames: [...state.frames, frame],
        // ⭐ Stamped alongside the buffer, and deliberately NOT part of
        // it — see `lastFrameAt`.
        lastFrameAt: frame.timestamp,
        ...(unreadChanged ? { unreadCounts } : {}),
        ...(mutedSinceSessionStart !== state.mutedSinceSessionStart
          ? { mutedSinceSessionStart }
          : {}),
      };
    }),

  retractLine: (key, body) =>
    set((state) => {
      const hit = (f: Frame): boolean =>
        (key.commandId !== undefined && f.commandId === key.commandId) ||
        (key.relayId !== undefined && f.relayId === key.relayId);
      if (!state.frames.some(hit)) return {};
      return {
        frames: state.frames.map((f) => (hit(f) ? retracted(f, body) : f)),
      };
    }),

  mergeChannelHistory: (lines) =>
    set((state) => {
      const merged = mergeHistory(state.frames, lines);
      return merged === state.frames ? {} : { frames: merged };
    }),

  clearFrames: () =>
    set((state) =>
      state.frames.length === 0 &&
      Object.keys(state.unreadCounts).length === 0 &&
      Object.keys(state.mutedSinceSessionStart).length === 0
        ? {}
        : {
            frames: [],
            unreadCounts: {},
            mutedSinceSessionStart: {},
            // ⚠ `lastFrameAt` deliberately SURVIVES. See its declaration.
          },
    ),

  activeFeed: "world",
  setActiveFeed: (feed) => set(() => ({ activeFeed: feed })),
  unreadCounts: {},
  incrementUnread: (tabName) =>
    set((state) => ({
      unreadCounts: {
        ...state.unreadCounts,
        [tabName]: (state.unreadCounts[tabName] ?? 0) + 1,
      },
    })),
  clearUnreadFor: (tabName) =>
    set((state) => {
      if (!(tabName in state.unreadCounts)) return {};
      const { [tabName]: _drop, ...rest } = state.unreadCounts;
      return { unreadCounts: rest };
    }),

  scrollPositions: {},
  setScrollPosition: (tabName, offset) =>
    set((state) => ({
      scrollPositions: { ...state.scrollPositions, [tabName]: offset },
    })),

  mutedSinceSessionStart: {},

  // Topic catalogue slice
  topicCatalogue: new Map<string, TopicDescriptor>(),

  // Emote catalogue slice. Both start empty and stay empty until the
  // server answers — an empty palette shows no picker, which is the
  // honest state for "we have not been told yet".
  emoteCatalogue: new Map<string, EmoteCatalogueEntry>(),
  emoteCatalogueState: "idle",
  reactableTopics: new Set<string>(),

  setTopicCatalogue: (records) =>
    set(() => {
      const map = new Map<string, TopicDescriptor>();
      for (const d of records) {
        map.set(d.topic, d);
      }
      return { topicCatalogue: map };
    }),

  getTopicDescriptor: (topic) =>
    resolveTopicDescriptor(get().topicCatalogue, topic),

  // Stuff registry slice
  stuffRegistry: new Map<string, StuffMetadata>(),

  upsertStuffMetadata: (records) =>
    set((state) => {
      if (records.length === 0) {
        return {};
      }
      // Mutate the existing Map in place — Zustand selectors that
      // consume the registry via `useStore.getState()` snapshot at
      // call time, and the registry is read-on-demand from the
      // renderer rather than driving React subscriptions. Returning
      // the same reference avoids forcing every consumer to re-render
      // on each metadata upsert.
      const registry = state.stuffRegistry;
      for (const incoming of records) {
        if (!incoming || typeof incoming.stuffId !== "string") {
          continue;
        }
        const existing = registry.get(incoming.stuffId);
        if (!existing) {
          // Defensive shallow copy so callers can't keep mutating
          // the stored record by holding a reference.
          registry.set(incoming.stuffId, { ...incoming });
          continue;
        }
        // Merge fields-present-overwrite, fields-absent-leave.
        const merged = { ...existing } as unknown as Record<string, unknown>;
        for (const [key, value] of Object.entries(incoming)) {
          if (value !== undefined) {
            merged[key] = value;
          }
        }
        registry.set(incoming.stuffId, merged as unknown as StuffMetadata);
      }
      return { stuffRegistry: registry };
    }),

  // Reactions slice
  reactions: {},
  reactionMoved: {},
  reactionExpansions: {},
  reactionPrefs: {
    intensity: "normal",
    alwaysAggregate: false,
    muteChannels: false,
  },

  applyReactionDelta: (acts, at) =>
    set((state) => {
      if (acts.length === 0) return {};
      const stamp = at ?? Date.now();
      const reactions = { ...state.reactions };
      const reactionMoved = { ...state.reactionMoved };
      for (const act of acts) {
        // Replace, never sum — counts are authoritative absolute totals.
        reactions[act.commandId] = act;
        reactionMoved[act.commandId] = stamp;
      }
      return { reactions, reactionMoved };
    }),

  applyReactionExpandResult: (commandId, reactors) =>
    set((state) => ({
      reactionExpansions: {
        ...state.reactionExpansions,
        [commandId]: reactors,
      },
    })),
}));
