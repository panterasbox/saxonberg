/**
 * @saxonberg/types - Shared TypeScript types for Saxonberg 2.0
 *
 * This package contains shared type definitions used across client and server packages.
 */

// ============================================================================
// Message Frame (outbound wire envelope)
// ============================================================================

/**
 * Reference to a Stuff object suitable for transmission over the wire.
 * Display names are pre-resolved server-side at compose time.
 */
export interface StuffRef {
  stuffId: string;
  displayName?: string;
}

/**
 * MudlogApi log level.
 */
export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

/**
 * Outbound wire envelope. One per audience.
 *
 * - `topic` is mandatory and intrinsic ("what kind of message is this?").
 * - `tags` are orthogonal flat properties (e.g. `audience:witness`).
 * - `body` is always present (MML markup string).
 * - `payload` is optional and typed per topic.
 * - `meta.commandId` is set IFF the frame was composed during the
 *   synchronous span of `executeCommand`.
 * - `meta.causingCommandId` is set IFF the frame was composed inside
 *   work descended from a command (sync or async-via-ScheduleApi).
 * - `meta.frameId` is stamped per-Interactive at send-time by
 *   `Application.sendMessageToInteractive`. Absent at compose time;
 *   producers ignore it. The same logical frame multiplexed to N
 *   Interactives gets N different `frameId`s.
 */
export interface MessageFrame<T = unknown> {
  id: string;
  topic: string;
  tags?: string[];
  body: string;
  payload?: T;
  meta: {
    timestamp: number;
    commandId?: string;
    causingCommandId?: string;
    frameId?: number;
    /**
     * Perception-modality attribution. When present, the frame is
     * dropped at `SensorMixin.filterMessage` for recipients whose
     * sensorium doesn't include the named modality (except for
     * actor self-frames, which always deliver). Frames without
     * `meta.modality` deliver unconditionally — system / log /
     * narrative frames don't ride a sensory channel.
     *
     * Producer-side: `Scene.modality(name)` stamps this; the
     * canonical names are the modality singleton names
     * (`'vision'`, `'hearing'`, `'smell'`, `'touch'`, `'taste'`,
     * `'verbal-esp'`, `'emotive-esp'`).
     */
    modality?: string;
    /**
     * Source amplitude in decibels for acoustic frames. Stamped by
     * `VocalMixin.{say,whisper,shout}` (60 / 30 / 90 by default) so
     * the sound-propagation walk in `HearingModality.signalAt` can
     * compute multi-room reach. Frames without `acousticDb` don't
     * propagate as sound; the senses substrate decides the reach
     * curve from the source level. ⭐ On a frame delivered by the
     * cross-room walk (`Scene.toAudible`) it is the level that ARRIVED at
     * that recipient — what a sleeper's waking reads.
     */
    acousticDb?: number;
    /**
     * The pace an arrival came at (`walk`, `run`, `sneak`, …) — stamped by
     * `Mobile.announceArrival` on a crossing; a teleport stamps none. A
     * light sleeper wakes to it (organism-sleep D10).
     */
    pace?: string;
    /**
     * The language a line was spoken in — the `language` row's path
     * (`/culture/ninefold-hold/languages/hold-tongue`), stamped by
     * `Scene.inLanguage` on every frame of the utterance, the words' and
     * the unheard ones' alike. Absent on speech in a common language.
     * ⚠ A listener who does not know it gets the unheard body and no
     * `payload.text`: the words never ride a frame to someone who cannot
     * follow them.
     */
    language?: string;
    /**
     * Channel attribution for chat / multi-party DM frames. Present on
     * every frame whose audience came from a channel — chat posts,
     * chat-routed emotes, multi-party DM frames, DM-cohort-routed
     * emotes. Absent on single-target DM, in-room say/whisper/shout/
     * emote, and channel-management responses.
     */
    channelId?: string;
    /**
     * ⭐⭐ **This frame's content is also on a CARD.**
     *
     * The `shell.result` setting is a filter over this flag: under
     * `card` the client drops a carded frame; under `terminal` it hides
     * the card instead; under `both` it renders both.
     *
     * ⚠ **A per-frame marker, not a topic key, and the difference is
     * a plan finding.** Decision 10 keyed the filter on the topic
     * `shell.result`, on the premise that *every structured command
     * result already carries it*. The card build falsifies that
     * premise: `look`'s two cards ride `sense.survey`, which twelve
     * other verbs share — `get`, `drop`, `inventory`, `wear`… A topic
     * key would either miss `look` entirely or silence all twelve.
     *
     * The marker is exact by construction: the producer that opens the
     * card is the producer that stamps the frame, so the two cannot
     * disagree about which content is duplicated.
     *
     * ⚠⚠ **It carries the card's `instanceId`, not `true`, and that is
     * the difference between a promise and a fact.** As a boolean it
     * was stamped BEFORE the card opened — so a controller that then
     * touched an existing card, or failed to open one, suppressed its
     * own prose in favor of a card the player never saw. `look dave`
     * in Dave's Bar printed the echo and **nothing else**: the room
     * path marked the frame carded and then merely touched the room
     * card that was already open.
     *
     * With the id, the client drops the terminal copy only when a card
     * with that id is actually on screen — which also closes the case
     * where a named view filters that card's kind out of the feed.
     * *Suppressing prose is only safe if something visible replaced
     * it.*
     */
    carded?: string;
    /**
     * Reaction scope. Present on a frame that is itself a *reaction* —
     * an emote aimed at a prior act — carrying the `meta.commandId` of
     * the act being reacted to. The client uses it for render-correlation
     * (grouping reaction prose lines onto the target message's always-on
     * indicator). A reaction's own frame is never itself reactable, so
     * `inReactionTo` and "is this act reactable" are orthogonal. See
     * docs/subsystems/reactions.md.
     */
    inReactionTo?: string;
    /**
     * ⭐⭐ **Which feeds this frame belongs in, decided server-side.**
     *
     * Routing is a predicate over the frame's topic FACETS, and the
     * facets live on the server's topic catalogue — so the frame
     * arrives already knowing where it goes and the client never
     * re-derives a rule. A client that evaluated the table would be
     * holding a server semantic, and two evaluators disagree the first
     * time one of them is changed.
     *
     * Stamped per-RECIPIENT (the table is per-player), which is why it
     * lands at the Avatar's delivery seam rather than at compose time.
     * Absent on frames delivered before a player has a table — the
     * client treats absence as `world`, the same answer the catch-all
     * gives.
     */
    feeds?: FeedDestination[];
    /**
     * The relayed line's own id on its platform (a Twitch `message_id`),
     * on a relay frame only — what a platform delete retracts by
     * (moderation-go-live D13). Absent on every game frame.
     */
    relayId?: string;
  };
}

// ============================================================================
// Social-graph presence notification (the `world.social.presence` payload)
// ============================================================================

/**
 * WebSocket close code the client uses on a **deliberate** teardown (sign
 * out / switch character) so the server can distinguish a clean departure
 * (→ `loggedOut`) from an involuntary network drop / linkdead (→
 * `disconnected`). In the application-private range (4000–4999) per the
 * WebSocket spec, so it never collides with protocol codes.
 */
export const INTENTIONAL_LEAVE_CLOSE_CODE = 4000;

/**
 * Payload of a `world.social.presence` frame — the social-graph Wave 3
 * presence notification (server `SocialLogic.relayPresence`). Rides the
 * ordinary `MessageFrame` channel (no new wire message type, no separate
 * client notification surface): a presence frame renders **inline in the
 * message buffer** like any other scene frame. The payload is carried for
 * structured consumers (filtering, future styling); the human-readable
 * line is the frame body, tinted server-side by the rule `color`.
 *
 * - `event` is the player-level presence transition, gated on having a
 *   character in the world:
 *   - `loggedIn` — a character entered the game (fresh session);
 *   - `reconnected` — a connection returned to a still-in-world character
 *     that had gone linkdead;
 *   - `loggedOut` — a character deliberately left the game (sign out /
 *     switch character);
 *   - `disconnected` — a character's last connection dropped (linkdead),
 *     the body lingering for a possible reconnect.
 *   A bare socket to the welcome screen and the OAuth/user layer never
 *   surface here.
 * - `color` is a named theme-palette token (e.g. `'amber'`), never raw
 *   hex, so the inline highlight resolves through the theme cascade.
 * - `country` is the connecting player's country of origin (display
 *   name), present on `loggedIn` / `reconnected` when resolvable from the
 *   connection IP (`ConnectionApi.originOf`). Absent on localhost / when
 *   geo can't resolve, and on departures.
 */
export interface SocialNotificationPayload {
  kind: 'presence';
  event: 'loggedIn' | 'loggedOut' | 'reconnected' | 'disconnected';
  /** Who, as the reader knows them; no id for somebody under a disguise. */
  actor: { stuffId?: string; displayName: string };
  color: string;
  country?: string;
}

/**
 * A NOTABLE presence status on a `world.social.roster` row. Mirrors the
 * server `PresenceApi.PresenceStatus`. A bare `active` (online, nothing
 * notable) is represented by the **absence** of `RosterRow.status`, so the
 * "Who's Online" card only badges the exceptional states.
 */
export type PresenceStatus = 'active' | 'idle' | 'engaged' | 'reconnecting';

/**
 * One row of the `world.social.roster` projection — the viewer-lensed
 * "who's online" record the server composes per-viewer (mirrors the server
 * `ProfileApi.RosterRow`). The header is already lensed server-side
 * (recognized → a name; stranger → a salient-feature description), so the
 * client only renders — it owns zero naming/recognition semantics.
 *
 * - `handle` is the stable per-target key (the Avatar template path); the
 *   client keys the roster map on it for stable add/remove/upsert.
 * - `header` is the display string AND the targeting token the row's
 *   `profile <header>` command uses.
 * - `country` is the resolved country of origin (display name), present
 *   when the server could resolve it.
 * - `status` is a notable status only (idle/engaged/reconnecting); absent
 *   means plain online.
 * - `recognized` drives styling — known characters render emphasized,
 *   strangers muted.
 */
export interface RosterRow {
  /** The row's key: who they are — or, `veiled`, this row's alone, which names nobody. */
  handle: string;
  header: string;
  /** `@<id>` — what to type to address this player (absent when masked). */
  address?: string;
  country?: string;
  status?: PresenceStatus;
  recognized: boolean;
  /** Under a disguise that hides who they are: the row says only how they look. */
  veiled?: true;
}

/**
 * Payload of a `world.social.roster` frame (mirrors the server
 * `PresenceApi.RosterFrame`). Rides the ordinary `MessageFrame` channel
 * (empty body, structured payload). The client routes by `action`:
 * `snapshot` replaces the whole roster, `add` upserts one row by `handle`,
 * `remove` deletes by `handle`. A full `snapshot` arrives automatically on
 * connect/reconnect — there is no request RPC.
 */
export type RosterFrame =
  | { kind: 'roster'; action: 'add'; handle: string; row: RosterRow }
  | { kind: 'roster'; action: 'remove'; handle: string }
  | { kind: 'roster'; action: 'snapshot'; rows: RosterRow[] };

/**
 * Which broadcast realm a release belongs to — `ooc` (out-of-character /
 * operator) vs `world` (in-fiction). Mirrors the server `ReleaseRealm`.
 */
export type ReleaseRealm = 'ooc' | 'world';

/**
 * The editorial classification of a release. Mirrors the server
 * `ReleaseKind`.
 */
export type ReleaseKind =
  | 'changelog'
  | 'decision'
  | 'event'
  | 'notice'
  | 'repost'
  | 'security';

/**
 * The client-facing projection of one release (the news-ticker row). The
 * server owns all semantics (ordering, pin-cap, expiry, soft-retract) — a
 * **retracted** release is never projected to the client. MML `headline` /
 * `body` render through the existing parse path; the client owns zero
 * ordering/recognition semantics.
 */
export interface ReleaseRow {
  releaseId: string;
  /** The publisher organization's durable path. */
  publisher: string;
  realm: ReleaseRealm;
  kind: ReleaseKind;
  headline: string;
  body: string;
  /** The acting author's durable identity string, when present. */
  author?: string;
  /** Where a `repost`'s substance came from; absent on an original. */
  source?: string;
  /** Publish time, game seconds (the world clock — a release is in-world). */
  publishedAt: number;
  /** The publish date in words, on the world's calendar (rendered by the server). */
  publishedOn: string;
  pinned: boolean;
  /** Expiry, game seconds; absent / `0` = never expires. */
  expiresAt?: number;
}

/**
 * The **anonymous** projection of one release — what an unauthenticated
 * visitor reads on the start screen's press room.
 *
 * ⚠ **A standalone interface, deliberately.** Not a `Pick<ReleaseRow>` and
 * not an extension of it: structural sharing is how a field added to the
 * authenticated row later leaks to the open internet without anyone
 * noticing. The key set is frozen and asserted as frozen.
 *
 * ⚠ **No `author` and no `expiresAt`.** An expiry is operational metadata,
 * not press-room content, and the person who typed a release is not part
 * of what a publisher published — the organization is the speaker.
 */
export interface PublicReleaseRow {
  releaseId: string;
  /** The publisher organization's durable path. */
  publisher: string;
  /** The publisher's display name. */
  publisherLabel: string;
  realm: ReleaseRealm;
  kind: ReleaseKind;
  /** Where a `repost`'s substance came from; absent on an original. */
  source?: string;
  headline: string;
  body: string;
  /** Publish time, game seconds (ordering, and the archive's `before`). */
  publishedAt: number;
  /**
   * Publish time in WALL time, epoch ms (front-page-sources D14b) — the page
   * formats it in the visitor's zone. Absent on a release published before
   * it was stamped: no date is shown, never the game calendar (a stranger
   * cannot read it) and never an invented one.
   */
  publishedAtMs?: number;
  pinned: boolean;
}

/**
 * ⭐ One row of the PUBLIC moderation log (moderation-go-live W5) — what
 * `GET /api/moderation/log` serves, anonymous. A standalone frozen row (the
 * {@link PublicReleaseRow} precedent): the seat, the act, where, the rule
 * and how long — ⛔ never the person acted on, never who acted, never a
 * note, evidence or address.
 */
export interface PublicModerationRow {
  /** The entry number (the cursor: `?before=<entry>`). */
  entry: number;
  /** When it was recorded, epoch ms. */
  at: number;
  /**
   * `delete · mute · emote-only · eject · ban · slow`; an override of
   * automod (`release · false-positive · dismiss · tune`); or `court` — the
   * court's entry on an act (a plea, a verdict, a lapse; see `court`).
   */
  act: string;
  /** The seat's words (`the High Constable`). */
  seat: string;
  /** The conduct code rule cited, or null — *uncited*. */
  rule: number | null;
  /** Where, in words (`Help`, `the realm`). */
  where: string;
  /** When it ends, epoch ms; null when permanent. */
  until: number | null;
  /** `hold` ends itself; `sentence` was entered by the operator as judge. */
  class: "hold" | "sentence";
  lifted: boolean;
  /** The sentence the log reads. */
  line: string;
  /**
   * The court's entry (`act: "court"`): the case number and how it ended —
   * never the person; null on every other row.
   */
  court: PublicCourtOutcome | null;
}

/** ⭐ How the court ended a case, as the public log reads it (`case 7 · … · varied`). */
export interface PublicCourtOutcome {
  case: number;
  outcome: "pleaded" | "upheld" | "lifted" | "varied" | "lapsed";
}

/**
 * ⭐ One seat's reversal rate (`GET /api/moderation/rates`, anonymous) —
 * *a constable — 12 acts taken to court · 3 reversed or changed*. The
 * seat's words and two counts; never a case, an entry or a person.
 */
export interface PublicSeatRate {
  /** The seat's words (`a constable`). */
  seat: string;
  /** Every case on this seat's acts, in any state. */
  taken: number;
  /** The cases the court decided *lifted* or *varied*. */
  reversed: number;
}

/** One rule of the conduct code, as served publicly. Numbers are never reused. */
export interface PublicConductRule {
  number: number;
  title: string;
  text: string;
  retired?: true;
}

/**
 * The alpha capital terms as the web shows them (capital-faucet D16) —
 * `GET /api/front/terms`, anonymous: the posted terms, the draft (not in
 * effect) or withdrawn, the heading saying which; the same page as the
 * game's `standing terms`.
 */
export interface PublicCapitalTerms {
  state: "draft" | "posted" | "withdrawn";
  heading: string;
  version?: number;
  pages: string[];
}

/** ⭐ The conduct code (`GET /api/conduct`, anonymous) — the canonical text. */
export interface PublicConductCode {
  title: string;
  version: string;
  status: string;
  applies: string;
  preamble: string;
  rules: PublicConductRule[];
  notCovered: string;
  enforcement: string;
}

/**
 * ⭐ One row on the front page's *Coming up* (front-page-sources W8 C5) —
 * the next occurrence of one calendar entry, from the calendars of the
 * front page's publishers and of the featured program, still ahead. A
 * standalone frozen row (the {@link PublicReleaseRow} precedent): no
 * author, no holder path, nothing a visitor should not read.
 */
export interface FrontEvent {
  /** The entry's label. */
  headline: string;
  /**
   * The occurrence's civil date, `YYYY-MM-DD` — printed unshifted when there
   * is no time; `''` on an undated row.
   */
  date: string;
  /** The instant, epoch ms, when the occurrence has a time of day. */
  atMs?: number;
  /**
   * ⭐ A row with no date yet (front-page D26) — the Speakers' elections while
   * a seat's nominations are open: *To be set*. Always after every dated row.
   */
  undated?: true;
}

/**
 * One heading in an article, as the wiki card's outline shows it.
 * `anchor` is the **sticky** anchor — the durable citation target, not
 * a slug re-derived from the title, so a reworded heading keeps it.
 */
export interface WikiSectionSummary {
  level: 1 | 2 | 3;
  anchor: string;
  title: string;
}

/**
 * `world.wiki.page` payload — the article the wiki card is showing.
 *
 * The **same rendered body** the terminal received, which is the
 * point: it has already been through the render pipeline's gate, so
 * over-capability content is absent from this payload for the same
 * reason it is absent from the scroll. The card never re-renders and
 * never sees a source it was not sent.
 *
 * Everything the card can act on is a **command** it composes and
 * emits (`wiki edit <handle>`, `wiki history <handle>`) — bus-primacy;
 * there is no private wiki channel from the client.
 *
 * `mayEdit` is the server's answer, sent so the card can hide an
 * affordance that would be refused. It is a display hint and nothing
 * more — the verb re-checks on arrival, which is where the decision
 * actually lives.
 */
export interface WikiPageFrame {
  kind: 'wiki-page';
  /** `namespace:slug` — what every command the card emits addresses. */
  handle: string;
  title: string;
  rev: number;
  /** Rendered, gated MML. */
  body: string;
  tags: string[];
  related: string[];
  sections: WikiSectionSummary[];
  subject: { kind: string; ref: string } | null;
  updatedBy: string;
  updatedAt: number;
  mayEdit: boolean;
  /**
   * True when this is an unsaved `wiki preview`. The card says so, or
   * a preview is indistinguishable from the saved page it is not.
   */
  preview?: boolean;
}

/**
 * What changed in the press ticker's live window — the hint the press
 * poke carries to the press-feed source (`SUBSCRIPTION_SOURCES.pressFeed`),
 * which pushes it as a `replace` (upsert) or `remove` keyed by
 * `releaseId`. The initial window is the source's snapshot, carried on
 * `ConnectionEstablishedPayload.releaseWindow`.
 */
export type ReleaseFeedFrame =
  | { kind: 'release'; action: 'upsert'; row: ReleaseRow }
  | { kind: 'release'; action: 'remove'; releaseId: string };

/**
 * One row of the `social.rules` client-state projection — a flattened,
 * wire-safe view of a `NotifyRule` for the "Social / Notifications"
 * settings card. The server pushes the viewer's effective ordered list
 * (stored rules spliced into the virtual reserved baseline) via
 * `host.pushClientStateUpdate('social.rules', SocialRulesState)` (a
 * change on the client-state subscription) after
 * every `notify` mutation; the card reads it as a **read-only cache** —
 * the per-character rule store stays the single source of truth, and all
 * writes go back through the `notify` verb.
 *
 * - `groupRef` is the canonical ref the verb addresses (`contacts:<pid>:
 *   <label>`, a group's path, `mql:<q>`, or the bare `everyone-else` /
 *   `strangers` pseudo-subjects).
 * - `label` is the human-friendly display name (a contacts ref's bare
 *   label, else the ref itself) — display only; commands address
 *   `groupRef`.
 * - `reserved` is `true` for a virtual baseline row not yet materialized
 *   into the stored list (the card styles it as a default that
 *   editing/reordering will pin).
 * - `color` is a named theme-palette token (never raw hex), mapped
 *   client-side through `tokens.palette`.
 */
export interface SocialRuleProjection {
  groupRef: string;
  label: string;
  /** What the player types to name this rule in `notify` (`~friends`,
   *  `~bookclub`, `strangers`) — the card's commands use it, never `groupRef`. */
  subject: string;
  nameRendering: 'name' | 'feature-string' | 'count-only' | 'hidden';
  boostInDense: boolean;
  onConnect: 'show' | 'silent';
  onDisconnect: 'show' | 'silent';
  onMessage: 'full' | 'summary' | 'silent';
  color: string;
  reserved: boolean;
}

/**
 * The `social.rules` client-state projection value — the viewer's
 * effective ordered notify-rule list, top = highest precedence. Pushed
 * server→client (a change on the client-state subscription) after every `notify` mutation
 * (and on a bare `notify` list) so the settings card re-renders without a
 * reconnect snapshot. Not a persisted client-state key — a pure push
 * cache.
 */
export interface SocialRulesState {
  rules: SocialRuleProjection[];
  /**
   * The viewer's current `social.presenceFormat` Liquid template (the
   * per-character presence-line format). The card shows + edits it; writes
   * go back through `settings set social.presenceFormat "…"`. A pure push
   * cache like `rules` — the setting store is the source of truth.
   */
  presenceFormat: string;
  /** The other four groups `notify` lists: the game, your apps, your feeds, your log. */
  reach: ReachSettings;
}

// ============================================================================
// Response Envelope (dispatch outcome wire frame)
// ============================================================================

/**
 * Dispatch outcome status. Auto-escalation table lives in
 * `DispatchApi.autoEscalation` on the server.
 */
export type Status = 'ok' | 'partial' | 'declined' | 'error';

/* ---- Stack / quantity notes -------------------------------------- */

export interface QuantityClampedNote {
  kind: 'quantity-clamped';
  field: string;
  requested: number;
  applied: number;
}

export interface QuantityClampedRejectedNote {
  kind: 'quantity-clamped-rejected';
  field: string;
  requested: number;
  available: number;
}

export interface MatchAmbiguousNote {
  kind: 'match-ambiguous';
  field: string;
  query: string;
  candidates: StuffRef[];
}

export interface EmptyResultNote {
  kind: 'empty-result';
  field: string;
  query: string;
}

/**
 * ⭐⭐ **Candidates matched the player's word and were discarded for being
 * the wrong KIND** — the missing half of the ambiguity story.
 *
 * Two questions arise at exactly the same moment, when a word matches
 * more than one thing: *how many matched* (the count axis —
 * `cardinality` / `onExcess`, declared and configurable since the
 * affordance build) and *how many are the right kind* (`requires:`,
 * which was silent). An author could say **"two matched — ask which"**
 * and could not say **"two matched, I discarded one — say so"**.
 *
 * ⚠ This note is that sentence. `open box` in a room with a chest and a
 * painting has always opened the chest; now it can SAY it did, which is
 * what teaches a player that `second box` exists.
 */
export interface CandidatesFilteredNote {
  kind: 'candidates-filtered';
  field: string;
  /** The player's word, verbatim. */
  query: string;
  /** How many survived the slot's `requires:`. */
  kept: number;
  /** What matched the word and was not the right kind. */
  discarded: StuffRef[];
}

export interface TargetDeclinedNote {
  kind: 'target-declined';
  target: StuffRef;
  /** open-enum, per controller */
  reason: string;
}

/* ---- Controller-side failure notes (from v1 audit) -------------- */

export interface ControllerRejectedNote {
  kind: 'controller-rejected';
  /** open-enum, per controller */
  reason: string;
  detail?: string;
}

/** One fact a `refused` note carries: a thing by reference, several, text, a number. */
export type RefusalFactWire = StuffRef | StuffRef[] | string | number;

/**
 * ⭐⭐ **The act was refused, for a reason a row words** (failure-model D4).
 * `reason` is the canonical code — a bare word is the platform's
 * (`locked`), a path any pack's (`/trade/forestry/reasons/wrong-tool`) —
 * and `facts` are what that row's sentence words. The server words it at
 * emit, from the row; a client reads the code and the facts.
 *
 * A new kind rather than fields on `controller-rejected`, whose shape is
 * frozen (response-envelope.md § Note kind versioning): an unmigrated
 * controller still notes that, and the two are told apart by kind.
 */
export interface RefusedNote {
  kind: 'refused';
  reason: string;
  facts: Record<string, RefusalFactWire>;
  /** The script line that was refused, when a script stopped here. */
  at?: string;
  /**
   * The refusal as its reason's row words it for the giver (MML) — the
   * same line the terminal shows, so a composer can show it under itself
   * and keep the text (forums D20).
   */
  line?: string;
}

export interface MixinMissingNote {
  kind: 'mixin-missing';
  /** e.g. 'WorkspaceMixin', 'BodyPlanMixin', 'ContainerMixin' */
  mixin: string;
}

/**
 * The body could not hold the pace it was asked for and dropped to a
 * slower mode — a fresh body's `run` breaking to a walk. The traverse
 * still happens, under `to`. Nutrition-and-fitness W2.
 */
export interface PaceBrokenNote {
  kind: 'pace-broken';
  from: string;
  to: string;
}

export interface LocomotionGateFailedNote {
  kind: 'locomotion-gate-failed';
  gate:
    | 'exit-mode'
    | 'posture'
    | 'body-plan'
    | 'enablement'
    | 'capability'
    | 'no-conveyance'
    | 'blocked'
    | 'door'
    | 'terrain'
    | 'breakaway'
    | 'veto'
    // ⭐ The guards that had no word of their own and reported as
    // `exit-mode` (the storage-and-ice drive: a laden swimmer refused for
    // the load read as a way that does not swim).
    | 'encumbrance'
    | 'locked'
    | 'unbuilt'
    | 'unpublished'
    // ⭐ Size and carrying (D20/D21): what comes through does not fit the
    // way; the mode wants more free hands than you have (a ladder).
    | 'clearance'
    | 'hands-needed'
    // ⭐ A guard this vocabulary has no word for reports its own raw name; it
    // used to read as `exit-mode` whatever it was (controllers-are-io D31).
    | (string & Record<never, never>);
  /** 'walk', 'climb', 'swim', etc. */
  mode: string;
}

export interface SlotOccupiedNote {
  kind: 'slot-occupied';
  host: StuffRef;
  slot: string;
  occupant?: StuffRef;
}

/* ---- Pre-controller dispatcher-emitted notes -------------------- */

export interface CommandRejectedNote {
  kind: 'command-rejected';
  reason:
    | 'parse-failed'
    | 'unknown-verb'
    /**
     * The verb EXISTS but nothing here affords it — *"there is nothing
     * to drink"*, never *"unknown command"*. Distinct from
     * `unknown-verb` on purpose: conferral controls the affordance
     * list, never the parser, and the two answers teach opposite
     * things about whether the verb is real.
     */
    | 'shape-fall-through'
    | 'bind-failed'
    | 'missing-subcommand'
    | 'unknown-subcommand'
    /**
     * `verb@source` named nothing: the scope after the `@` resolved to
     * no object the giver can reach.
     */
    | 'source-not-found'
    /**
     * `verb@source` named something, and nothing it named affords the
     * verb — *"the watch does not answer `drink`"*.
     */
    | 'source-affords-nothing'
    /**
     * The command needed an answer — a choice, a confirmation, a body —
     * and nobody is there to give one (a script line, an NPC). A script
     * fails CLOSED: `detail` names the input it would have asked for.
     */
    | 'needs-input';
  detail?: string;
  /**
   * ⭐ A line that WOULD run — the quote hint's fitted form (`buy "dog
   * loaf"`, controller-liquidity D3). The shell's prose offers it as a
   * link the player can tap; a script reads it here.
   */
  suggestion?: string;
}

/**
 * ⭐ **The other offer** — the line was refused, and a different source
 * here would have taken it. The dispatcher proves it with the binder
 * alone (assemble, resolve, validators — the controller is never run
 * speculatively) and says so: *"The wheat on the far bed also answers
 * `harvest` — `harvest@here:2nd wheat`."*
 */
export interface OtherOfferNote {
  kind: 'other-offer';
  /** The verb as typed. */
  verb: string;
  /** The source that would have taken the line. */
  source: StuffRef;
  /** The `@` form that names it, proved by resolving it once. */
  scopedForm: string;
}

export interface MqlErrorNote {
  kind: 'mql-error';
  field: string;
  stage: 'desugar' | 'lex' | 'parse' | 'resolve';
  detail: string;
}

/**
 * ⭐⭐ **What a registry-wide read cost**, told to the one person
 * entitled to make one.
 *
 * The whole realm is unreadable by typed input — for everybody, on every
 * surface — with exactly one exception: the holder of the Prime
 * Minister's seat, who may type `world:` in any command. That grant is
 * only defensible if the holder is told what they just did, so the
 * answer arrives with its price beside it.
 *
 * `scanned` is objects READ, not matched: a query returning three things
 * after reading eighteen hundred is precisely the case worth showing.
 * `indexed: false` means the whole registry was walked because the shape
 * answered to no index — the number that grows with the realm.
 */
/**
 * ⭐ A route plan as DATA (navigation-server D5) — beside `route`'s prose,
 * saying the same: every leg, the cost on each axis, the assumptions, and
 * which leg is least certain. A note because the plan is the command's
 * outcome, and notes are how outcomes travel. Paths tagged (D6).
 */
export interface RoutePlanNote {
  kind: 'route-plan';
  /** The destination as you know it. */
  to: string;
  plans: WireRoutePlan[];
}

export interface WireRoutePlan {
  /** Aboard: the first leg is off her, onto where she lies. */
  ashoreFrom?: string;
  nodes: { place: TaggedPath; name: string }[];
  legs: { from: TaggedPath; to: TaggedPath; dir: string; minutes: number | null; conditional: boolean }[];
  cost: { minutes: number; legs: number; conditional: number; unmeasured: number };
  assumptions: { kind: 'conditional' | 'stale' | 'unmeasured' | 'disputed'; leg: number; text: string }[];
  /** The least certain leg's index, or -1 when every leg is sure. */
  leastCertain: number;
}

export interface RegistryScanNote {
  kind: 'registry-scan';
  /** The command field whose query this was. */
  field: string;
  /** Objects read to answer it. */
  scanned: number;
  /** False ⇒ the whole registry was walked. */
  indexed: boolean;
  /** The leading fragment as typed, e.g. `world:[class.Door]`. */
  shape: string;
}

export interface ValidatorFailedNote {
  kind: 'validator-failed';
  /** present for field validators */
  field?: string;
  /** resolved path or name */
  validator: string;
  detail: string;
}

export interface ControllerErrorNote {
  kind: 'controller-error';
  controller: string;
  detail: string;
  /** The reference `detail` ends with, when it broke for a person. */
  ref?: string;
}

/* ---- Engagement lifecycle (reserved; no v1 producer) ------------ */

export interface EngagementStartedNote {
  kind: 'engagement-started';
  engagementId: string;
  engagementType: string;
  startedAt: number;
  /** absent for SustainedEngagement */
  duration?: number;
  cancelable: boolean;
}

export interface EngagementCompletedNote {
  kind: 'engagement-completed';
  engagementId: string;
}

export interface EngagementCancelledNote {
  kind: 'engagement-cancelled';
  engagementId: string;
  reason: AbortReason;
}

/**
 * Empty registry the activity framework will augment via
 * declaration merging. v1 declares the surface so the envelope's
 * `engagement-cancelled.reason` typechecks; v1 has no augmentations,
 * so `AbortReason = never` in v1. Harmless because no v1 producer.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-interface
export interface AbortReasonRegistry {}
export type AbortReason = keyof AbortReasonRegistry;

/* ---- Prompt substrate notes ------------------------------------- */

/**
 * Tier 1 prompt-content Note kinds. Each rides on a `PromptEnvelope`
 * as the push-side payload describing what the substrate is asking.
 * The client renders the prompt area accordingly; the player's
 * response routes back via `PromptResponseMessage`.
 */

export interface PromptChoice {
  label: string;
  response: string;
}

/**
 * UX-hint flag carried on every push-shape prompt Note. `true` (the
 * default) tells the client to auto-focus the new prompt — the
 * input swaps to its response channel immediately. `false` joins the
 * stack without seizing the active slot — the player notices via
 * the stack-depth badge and switches in when they choose.
 *
 * The server's `PromptOpts.foreground` opt is the source of truth;
 * this field carries that decision onto the wire.
 */
/**
 * ⭐⭐ **A prompt remembers who asked, and that is what makes an
 * abandoned one judgeable.**
 *
 * Every prompt is pushed from inside a running command, so the verb,
 * its one-line description, and when it started waiting are facts the
 * server already has. Carrying them turns two otherwise-impossible
 * surfaces into ordinary ones:
 *
 * - the WAITING strip can say *what* is waiting rather than just *that*
 *   something is;
 * - ⚠⚠ **cancel can name the command it kills.** Cancelling is not
 *   dismissing a dialog — it rejects the awaiting command with
 *   `PromptCancelledError` — so a button that says only *"cancel"* is a
 *   lie about what it does.
 *
 * Every field is optional: a prompt pushed outside a command frame
 * (engine-initiated, a future scheduled ask) genuinely has no answer,
 * and inventing one would be worse than the absence. The client hatches
 * rather than guessing.
 */
export interface PromptProvenance {
  /** The command that is waiting on this answer, as it was dispatched. */
  askedBy?: string;
  /** That verb's one-line description, from its own spec. */
  askedByDescription?: string;
  /** Epoch ms the prompt was pushed — the elapsed clock's origin. */
  askedAt?: number;
  /**
   * The waiting command's dispatch id — its `dispatch-response` carries the
   * same id, so a composer that answered knows whether the command took
   * the text or refused it (forums D20).
   */
  askedById?: string;
}

export interface ChoicePromptNote extends PromptProvenance {
  kind: 'prompt-choice';
  label: string;
  choices: PromptChoice[];
  defaultChoice?: string;
  foreground: boolean;
}

export interface ConfirmPromptNote extends PromptProvenance {
  kind: 'prompt-confirm';
  label: string;
  defaultAnswer: 'yes' | 'no';
  foreground: boolean;
}

export interface TextPromptNote extends PromptProvenance {
  kind: 'prompt-text';
  label: string;
  placeholder?: string;
  foreground: boolean;
}

/**
 * Multiline body-composition prompt — the interactive route to a post
 * body (forums first; CMS/wiki later). The client renders a multiline
 * `<textarea>` (markdown; ⌘/Ctrl+Enter submits) with an optional live MML
 * preview; an "open in editor" escalation is stubbed for when the CMS
 * rich editor ships. A *shared* PromptApi/client capability, not
 * forum-only. The response is a plain string (the markdown body).
 */
export interface ComposePromptNote extends PromptProvenance {
  kind: 'prompt-compose';
  label: string;
  placeholder?: string;
  /**
   * Text the composer opens with — the **current** body when the
   * prompt is an edit rather than a creation.
   *
   * ⚠ Without it "edit" means "retype": the box opens empty and
   * whatever is posted replaces the whole article. The server sends
   * what the author is editing; the client seeds the draft with it.
   */
  initial?: string;
  /** Hint the client may show an "open in editor" escalation affordance. */
  allowEditorEscalation?: boolean;
  foreground: boolean;
}

/**
 * Minimal disambiguation-target descriptor sent on `mqlObject` /
 * `mqlMany` prompts. The substrate projects matches at push time
 * (server resolves `displayName` via `Stuff.getPresentation()`);
 * client never sees a Stuff reference.
 */
export interface MqlMatchSummary {
  stuffId: string;
  displayName: string;
}

export interface MqlObjectPromptNote extends PromptProvenance {
  kind: 'prompt-mql-object';
  label: string;
  matches: MqlMatchSummary[];
  foreground: boolean;
}

export interface MqlManyPromptNote extends PromptProvenance {
  kind: 'prompt-mql-many';
  label: string;
  matches: MqlMatchSummary[];
  /** Substrate-enforced minimum selection count (default 0). */
  min?: number;
  /** Substrate-enforced maximum selection count (default unbounded). */
  max?: number;
  foreground: boolean;
}

/**
 * Sent when a `validate` predicate rejects a response. The substrate
 * keeps the prompt alive; the client renders the message inline and
 * awaits a fresh response on the same `promptId`.
 */
export interface PromptValidationFailedNote {
  kind: 'prompt-validation-failed';
  message: string;
  /** Multi-field prompts (future) carry which field failed. */
  field?: string;
}

/**
 * Sent when a prompt leaves the per-Interactive stack. `reason`:
 *   - `'answered'`   — a valid response arrived; the await resolved.
 *   - `'cancelled'`  — the player cancelled (X button or
 *                     `prompt cancel` verb).
 *   - `'host-disconnected'` — connection dropped; substrate
 *                             rejected the await.
 */
export interface PromptDismissedNote {
  kind: 'prompt-dismissed';
  reason: 'answered' | 'cancelled' | 'host-disconnected';
}

/**
 * Server-rendered base-prompt content. Lands inside every
 * `DispatchResponseEnvelope`'s `outcome.notes` so the client can
 * update its command-line prompt area after every command.
 * Rendered from the actor's `prompt.format` setting via
 * `ProseApi.format` against the standard prompt Liquid context.
 */
export interface PromptRefreshNote {
  kind: 'prompt-refresh';
  rendered: string;
}

/* ---- Wiki ------------------------------------------------------- */

/**
 * A wiki edit was rejected because the page moved under it — the
 * compare-and-swap on `rev` (A3).
 *
 * ⭐ **No auto-merge, deliberately.** A wiki edit is prose, and a
 * machine-merged paragraph is worse than an honest conflict: it reads
 * as somebody's writing and is nobody's. So the server returns the
 * three bodies and lets a person decide.
 *
 * ⚠ **All three bodies are filtered through the same reveal gate as a
 * reading.** A conflict response is a revision-facing surface, so
 * without that it is a hole in the wall the renderer built: a reader
 * who cannot see a level-3 section could read it by provoking a
 * conflict. Above the reader's ceiling a fragment is *absent* — not
 * redacted, not counted (criteria 67, 68).
 *
 * A new `Note` kind is the sanctioned extension here: the union is
 * explicitly append-only, and the alternative (a bespoke error shape)
 * would not ride the dispatch-response envelope at all.
 */
export interface WikiEditConflictNote {
  kind: 'wiki-edit-conflict';
  /** The page's `namespace:slug` handle. */
  page: string;
  /** The section anchor, when the edit was section-scoped. */
  section?: string;
  /** The revision the submitted edit was based on. */
  baseRev: number;
  /** The revision the page is actually at now. */
  currentRev: number;
  /** The body as it stood at `baseRev` — gated. */
  base: string;
  /** The body as it stands now — gated. */
  current: string;
  /** What the author tried to save — gated. */
  submitted: string;
}

export type Note =
  | RoutePlanNote
  | WikiEditConflictNote
  | QuantityClampedNote
  | QuantityClampedRejectedNote
  | MatchAmbiguousNote
  | EmptyResultNote
  | CandidatesFilteredNote
  | TargetDeclinedNote
  | ControllerRejectedNote
  | RefusedNote
  | MixinMissingNote
  | LocomotionGateFailedNote
  | PaceBrokenNote
  | SlotOccupiedNote
  | CommandRejectedNote
  | OtherOfferNote
  | MqlErrorNote
  | RegistryScanNote
  | ValidatorFailedNote
  | ControllerErrorNote
  | EngagementStartedNote
  | EngagementCompletedNote
  | EngagementCancelledNote
  | ChoicePromptNote
  | ConfirmPromptNote
  | TextPromptNote
  | ComposePromptNote
  | MqlObjectPromptNote
  | MqlManyPromptNote
  | PromptValidationFailedNote
  | PromptDismissedNote
  | PromptRefreshNote;

export interface DispatchOutcome {
  status: Status;
  notes: Note[];
}

export interface NoteOnlyOutcome {
  notes: Note[];
}

export interface DispatchResponseEnvelope {
  type: 'dispatch-response';
  frameId: number;
  dispatchId: string;
  outcome: DispatchOutcome;
  /**
   * The `ref` the command was sent with, echoed (forums D20): a composer
   * that sent a command reads ITS outcome by this, never by "the next
   * dispatch-response". Absent when the command carried none.
   */
  ref?: string;
  /**
   * ⭐ Set when the command was FORCED on the giver by the runtime (the
   * auto-`sense` on arrival, a brain, a dialogue effect) rather than
   * typed. Every command fires exactly one envelope, and a forced one
   * fires INSIDE the typed command that caused it — so on the wire the
   * auto-sense's envelope lands before `run`'s own, and a correlator
   * that takes "the next dispatch-response" reads the wrong outcome.
   * Absent (never `false`) for player-typed input.
   */
  forced?: true;
}

export interface ActivityUpdateEnvelope {
  type: 'activity-update';
  frameId: number;
  engagementId: string;
  outcome: NoteOnlyOutcome;
}

export interface PromptEnvelope {
  type: 'prompt';
  frameId: number;
  promptId: string;
  outcome: NoteOnlyOutcome;
  /**
   * ⭐ The bar that asked (client-surface D6, #97): a prompt belongs to
   * the terminal whose command raised it. Absent for a command no bar
   * sent (an affordance click) — the primary terminal takes it then.
   */
  barId?: string;
}

// ============================================================================
// MQL Subscription Substrate (server ↔ client live-query channel)
// ============================================================================

/**
 * Inbound subscribe message. The substrate registers a re-resolving
 * MQL query under `subscriptionId`, projects the requested `fields`
 * (or the `'ref'` / `'detail'` alias defaults), and ships the
 * initial result + future deltas to the connecting Interactive's
 * holder.
 *
 * When `detailKey` is present, projection runs in focused-detail
 * mode: every mixin that contributes per-detail state surfaces its
 * slice at the key, merged across mixins into a
 * `StuffDetailFocusRecord`. Focus mode requires `cardinality: 'one'`;
 * a `'many'` subscribe with a `detailKey` is rejected with
 * a `subscription-error` with reason `parse`. The `fields`
 * parameter is ignored in focus mode.
 *
 * Every query-bound subscription depends on its HOLDER (crowded-rooms
 * D1): a relative query (`$focus`, `here`) wakes on `setFocus` /
 * `setContainer` with nothing asked for.
 */
/**
 * A **card** the server knows by name.
 *
 * ⭐⭐ **The server owns this vocabulary, and that is the whole point.**
 * A subscription's `subscriptionId` is a client-minted `nanoid` — a
 * transport handle that dies on reconnect — so it can name a card for
 * the length of one socket and nothing longer. Anything durable that
 * refers to a card (a saved arrangement, a pin, a future authored
 * layout) needs an identity the server issues and can still recognize
 * tomorrow. That is this.
 *
 * ⚠ **Naming a card is not the same as describing one.** The client
 * sends `card: 'inspect'` and NOTHING else — the server supplies the
 * query, the cardinality, the field set, the dependency flags and the
 * hold. Before this, `InspectionCard.tsx` hardcoded `query: "$focus"`,
 * which is the client holding a server semantic: the same category
 * error as a client deciding its own affordances, and the reason a
 * wrong figure on the wire becomes a wrong figure on screen.
 *
 * ⚠ The vocabulary is deliberately SMALL and grows with real consumers.
 * It is not a menu of hypothetical cards — every entry here is one a
 * COMMAND actually opens. The server-side definitions live in
 * `lib/connection/Cards.ts`.
 *
 * ⚠⚠ **`self` is not here, and that is structural.** The widget shelf's
 * subscription has no pinned-ness and no lifetime; forcing it to declare
 * them would make the catalogue's required-fields gate meaningless. It
 * lives beside the catalogue as `SHELF_SUBSCRIPTION`, explicitly not a
 * card, and the client names it on the wire as `chrome: 'self'`.
 *
 * ⚠ `inspect` and `location` are gone with the focus signal: `inspect`
 * was the client-side inference this build retires, and `location`'s
 * detail trail already lives on the card body.
 *
 * ⚠⚠ **`place` is gone too, and its removal is the point.** A room card
 * and an item card were two rows whose `source` blocks had become
 * character-for-character identical — one subject, resolved once,
 * `fields: 'detail'`. What actually differs between looking at a room
 * and looking at a lamp is **what the subject IS**, and that is
 * {@link StuffKind}, carried per-card on the wire and dispatched on by
 * the body. Two ids for one concept meant every consumer had to know
 * both, and the second one is the one somebody forgets.
 */
export type CardId =
  | "subject"
  | "who"
  | "news"
  | "wiki"
  | "prompt"
  | "cms"
  | "git"
  | "studio"
  | "stock"
  | "survey"
  /** ⭐ A terminal is a card (client-surface D6): a filtered view of the one frame store. */
  | "terminal"
  /** Your settings, as a card (client-surface D10). */
  | "settings"
  /** ⭐ Where you are, at zone level — the navigator (map slate, wave-1 stub). */
  | "map"
  /** ⭐ The stream controls (broadcast-ready D10) — opened by bare `stream`. */
  | "stream"
  /** ⭐ What you can type here, and what gives each verb (the which build). */
  | "which"
  /** ⭐ An image's label, drafts and history (`illustrate <thing>`, images D14). */
  | "illustration"
  /** ⭐ Every subject under a path, captioned (`illustrate --set <path>`). */
  | "illustration-set"
  /** ⭐ One standing line opened — its parts, its acts, its arithmetic (standing plan W9). */
  | "receipt"
  | "book"
  /** ⭐ What reached you: the inbox and your phone's screen, one card (the inbox build). */
  | "notifications"
  /** ⭐ Your log of this session (`log`). */
  | "log";

/** Every {@link CardId}. The server validates against this; the client picks from it. */
export const CARD_IDS: readonly CardId[] = [
  "subject",
  "who",
  "news",
  "wiki",
  "prompt",
  "cms",
  "git",
  "studio",
  "stock",
  "survey",
  "terminal",
  "settings",
  "map",
  "stream",
  "which",
  "illustration",
  "illustration-set",
  "receipt",
  "book",
  "notifications",
  "log",
];

/**
 * A row on the **widget shelf** — the pinnable figures in the top bar.
 *
 * Shaped exactly like {@link CardId}, and for the same reason: pinning
 * is a real command persisting to the `cockpit.shelf` clientState key,
 * so the server validates a row name against this list and the client
 * picks from it. A shelf the client owned would falsify the one claim
 * the status bar exists to make — *every click sends a command, and the
 * interface shows which*.
 *
 * ⚠ **What is here is the ID vocabulary and nothing else.** Each row's
 * label, description, and — critically — whether it is live or hatched
 * and why, are CLIENT-side, in `components/frame/Shelf.tsx`.
 * Hatched-ness is a property of the client's wiring, not of the
 * server's capability: the server cannot know that the client declined
 * to paint `COIN`, only the client knows which of the fields it
 * receives it actually renders. Modeling that here would be a second
 * source of truth for something only one side observes.
 *
 * ⚠⚠ **`trait` is not in this union, and must never be added.** It is
 * in the reference art's catalogue and it is a permanent non-goal: the
 * psychology vocation rests on self-other asymmetry, and a pinned
 * always-on readout of your own personality is the stat sheet that
 * makes the therapist unnecessary. The server-side guard forbidding
 * subscribable field names matching `trait|disposition|personality`
 * stands unmodified; this is its client-vocabulary twin, placed here
 * because this is where a future contributor would add the row.
 */
export type ShelfRowId =
  | "aether"
  | "play"
  | "renown"
  | "skill"
  | "body"
  | "make"
  | "coin"
  | "status"
  | "time"
  | "online"
  | "docket";

/** Every {@link ShelfRowId}, in catalogue order. */
export const SHELF_ROW_IDS: readonly ShelfRowId[] = [
  "aether",
  "play",
  "renown",
  "skill",
  "body",
  "make",
  "coin",
  "status",
  "time",
  "online",
  "docket",
];

/**
 * What `cockpit.shelf` holds for a player who has never touched it:
 * **the rows that are actually wired**, and nothing else.
 *
 * ⭐ **Never default-pin a widget that does not do anything yet.** An
 * earlier cut defaulted to all nine, reasoning that the shelf being
 * mostly hatched *is* the honesty convention working and should
 * therefore be visible on first login. That mistook a principle for a
 * product: a new player's first impression should not be six dead
 * boxes, however truthfully each one explains itself.
 *
 * The convention is not lost by this — it moves to where it is
 * actually useful. The `＋ widget` menu lists the whole catalogue with
 * every row's reason in visible text, which is the moment a player is
 * asking "why can't I have COIN?" A reason shown at the point of the
 * question beats a reason shown on a bar nobody asked about.
 *
 * ⚠ So the nine-row assertion is about the **catalogue**, not the
 * default shelf. A row joins this list when it starts answering.
 */
export const DEFAULT_SHELF: readonly ShelfRowId[] = [
  "play",
  "renown",
  "skill",
  // ⭐ Joined the default the day it started answering (nutrition-and-
  // fitness W8): the body is the most immediate figure a person has,
  // and it is words — winded · hungry · in good flesh — never a gauge.
  "body",
  // ⭐ Joined the default the day it started answering (aether-devices
  // D13): whether you can reach past the room — `tuned 80%`, `packed`,
  // `off`, `dead`, `no tuner` — is the one thing a social player needs
  // to see without asking.
  "aether",
];

/**
 * The MQL source's `params` on a `subscribe` ({@link SubscribeMessage}
 * with `source: SUBSCRIPTION_SOURCES.mql`) — a standing query.
 */
export interface MqlSubscriptionParams {
  /**
   * ⭐⭐ **The client can no longer name a CARD at the wire level.**
   *
   * A card exists because a command caused the server to push it, so
   * there is nothing for a client to ask for. What remains is exactly
   * one **chrome** subscription — the widget shelf's `self` figures,
   * which is not a card (no pinned-ness, no lifetime) and is the only
   * standing query the client legitimately opens for itself.
   *
   * ⚠ This is acceptance criterion 1 enforced by the PROTOCOL rather
   * than by a source grep: a client cannot mint a card even if its code
   * tried to, because the message has no field that would say which.
   */
  chrome?: 'self';
  query?: string;
  cardinality?: 'one' | 'many';
  fields?: string[] | 'ref' | 'detail';
  detailKey?: string;
}

/**
 * Why a card closed. A card that vanishes without a reason reads as a
 * bug and the player cannot tell a rule from a defect — so the reason
 * is on the wire rather than inferred.
 *
 * ⚠⚠ **The five HOLDS are gone and this is not their replacement.**
 * The four spatial holds (`here`, `present`, `inReach`, `carried`) were
 * world-condition lifetimes, each costing a wake to fire; they are
 * retired for one relevance window plus `pinned`. `unanswered` was the
 * one the design leaned on — *nothing still actionable ever leaves* —
 * and its guarantee moves onto the pinned axis: a prompt card opens
 * PINNED and auto-releases with `answered` when the prompt settles.
 */
export type CardCloseReason =
  /** A prompt card's prompt settled. */
  | "answered"
  /** The relevance window lapsed. States its reason (AC 4). */
  | "aged-out"
  /** The player dropped it. */
  | "dismissed"
  /**
   * ⭐ The workspace changed, not the world. A mode switch resolves its
   * arrangement server-side and pushes the card set, so cards the new
   * arrangement does not name are closed — and they need a reason that
   * does not claim somebody walked out.
   */
  | "rearranged"
  /** A live card's subject stopped existing. */
  | "gone";

/** Which viewport a per-form-factor setting override addresses. */
export type FormFactor = 'desktop' | 'mobile';

/**
 * One named view over the **card feed** — the terminal tab strip's
 * sibling for the other column.
 *
 * ⚠ `All` is never one of these. It is the *absence* of a filter, which
 * is what makes it locked, unstored and undeletable: a stored `All` row
 * could be edited into a view that quietly filtered, and the lock has
 * to hold against state that predates it.
 *
 * ⚠ Views filter on card **kind**, not on topic paths. A card's kind is
 * the one axis a player can name (*"just the wiki and the news"*);
 * asking the terminal's facet question in this column would be
 * borrowing a vocabulary that does not fit what is being filtered.
 */
export interface CardView {
  name: string;
  kinds: CardId[];
}

/**
 * Where a structured command result appears.
 *
 * ⭐ A **filter**, not a placement: the server still sends the frame in
 * every mode, and the client decides whether to render it. Placement
 * would save the wire, but the frame would then never reach the frame
 * store and `recall` could not find it — filtering keeps your `who`
 * history searchable while keeping it out of sight.
 */
export type ResultDisplay = 'card' | 'terminal' | 'both';

/**
 * What a `payload`-source card carries instead of MQL records.
 *
 * ⭐ **The catalogue cannot be MQL-only, and this is why.** MQL speaks
 * **Stuff**. The roster is `RosterRow[]`, releases are `Release`
 * documents, a wiki page is a rendered payload and a help topic is a
 * `HelpTopic` — none of them is a Stuff, so three of the ten shipped
 * rows would be unbuildable if a card's only content source were a
 * query. The producer forwards to the Api that already owns the read;
 * no new read Apis exist for this.
 */
export type CardPayload =
  | { kind: 'roster'; rows: RosterRow[] }
  | { kind: 'releases'; rows: ReleaseRow[] }
  | { kind: 'wikiPage'; page: WikiPageFrame }
  | { kind: 'helpTopic'; topic: HelpTopic }
  | { kind: 'survey'; survey: SurveyFrame }
  | { kind: 'terminal'; filter: TerminalFilter; barId: string; primary: boolean }
  /** ⭐ The `which` answer (the which build); kept current by `WhichSource` while live. */
  | { kind: 'which'; answer: WhichAnswer }
  /** ⭐ `illustrate <thing>` — the label the terminal printed, as data (images D14). */
  | { kind: 'illustration'; label: IllustrationLabel }
  /** ⭐ `illustrate --set <path>` — every subject under it, captioned. */
  | { kind: 'illustrationSet'; set: IllustrationSet }
  /** ⭐ One standing line opened (`standing receipt <#line>`, standing plan W9). */
  | { kind: 'receipt'; receipt: ReceiptFrame }
  /** ⭐ A page of a text, or what is in it (`read <book>`). */
  | { kind: 'textPage'; page: TextPageFrame }
  /** ⭐ What reached you (the inbox build); kept current by `NotificationsSource` while live. */
  | { kind: 'notifications'; answer: NotificationsAnswer }
  /** ⭐ The lines `log` printed, as data. */
  | { kind: 'log'; lines: LogCardLine[] }
  /**
   * ⭐ Where the `cms` card opens (cms D3): `cms <path>` held in one tree
   * opens and selects it; held in several, opens on a search for it. A bare
   * `cms` carries no target. Rides a `client`-source card.
   */
  | { kind: 'cmsTarget'; open?: CmsNodeRef; search?: string };

/**
 * ⭐ What a copy of a text has open, as ONE reader reads it (`read <book>`):
 * the reading page, whatever the copy is — paper, a phone, anything later. It
 * says no more than the page does: a text in a language the reader does not
 * know arrives with its title and its page count, and no word of it.
 *
 * ⭐ Every button's command is here, whole. The client sends them and makes
 * none up (`find` alone is finished by the reader, who types the words).
 */
export interface TextPageFrame {
  title: string;
  /** The part it is, level by level (*The Kings* · *chapter 14*). */
  heading: string[];
  /** What the part that begins here is called besides its number (a psalm's superscription), or null. */
  called: string | null;
  /** Its page; null for a missing part, a contents list and a search. */
  page: number | null;
  pages: number;
  body: TextPageBody;
  /** *printed 3 Ingot* · *always current*; empty for handwriting. */
  footer: string;
  commands: {
    /** What asks for this again. */
    again: string;
    /** Back to the page, from a contents list or a search; null on a page. */
    page: string | null;
    /** The turn either side; null past an end. */
    back: string | null;
    next: string | null;
    /** What is in it; null when there is nothing to list. */
    contents: string | null;
    /** What the words to look for are added to; null for a copy with no search. */
    find: string | null;
  };
}

export type TextPageBody =
  /** `marked`: the line that was asked for by its number. `runs`: the same words, when some are set apart in italic. */
  | { kind: 'lines'; lines: Array<{ id: string; text: string; runs?: Array<{ text: string; em: boolean }> }>; numbered: boolean; marked: string | null }
  /** A part somebody has only described. */
  | { kind: 'described'; text: string }
  | { kind: 'missing'; note: string }
  /** Handwriting: whose hand, and each thing it wrote. */
  | { kind: 'hands'; hands: Array<{ whose: string; passages: string[] }> }
  /** Nothing to read on it, and the line that says why. */
  | { kind: 'blank' | 'torn' | 'closed'; line: string }
  | { kind: 'contents'; entries: TextContentsRow[] }
  /** Where some words are: the line that counts them, and each place it lists. */
  | { kind: 'places'; line: string; places: Array<{ cite: string; excerpt: string; open: string }>; more: string };

/** One part, in a contents list. */
export interface TextContentsRow {
  /** Its name where it stands (*chapter 14*), and in full (*The Kings, chapter 14*). */
  name: string;
  label: string;
  title: string | null;
  /** Its number, when it goes by one. */
  number: string | null;
  depth: number;
  state: 'written' | 'described' | 'missing';
  /** The page it opens at; null for a missing one. */
  page: number | null;
  /** It is the part the reader has open. */
  here: boolean;
  /** The command that opens it. */
  open: string;
}

/**
 * ⭐ What opens the thing a notice is about: a command its reader runs as
 * themselves, and, when it is a channel or a post, which one, so a client can
 * show it in place instead of printing it.
 */
export interface NoticeOpens {
  /** The command line: `court case 12`, `messages`, `chat history /compact/floor`. */
  runs: string;
  /** The channel it is, by path. */
  channel?: string;
  /** The post it is, by id. */
  post?: string;
}

/** One entry of the inbox or of a screen, as the card shows it. */
export interface NoticeRow {
  /** Its number in its list, which is what `read` names it by. */
  n: number;
  /** The app that said it (*Messages*), on a phone entry. */
  app?: string;
  /** Its words, as MML, a message's sender first. */
  text: string;
  /** The first words of the line it is about. */
  excerpt?: string;
  /** Real milliseconds. */
  at: number;
  unread: boolean;
  /** A security alert: it protects the account, and only its own number reads it. */
  alert?: true;
  /** The command that marks it read. */
  reads: string;
  /** What it is about; absent when reading it is all there is. */
  opens?: NoticeOpens;
}

/** Something that waits on you until it is done, and the command that opens it. */
export interface WaitingRow {
  text: string;
  runs: string;
}

/** ⭐ An app on a screen: what it is called, what of its is unread, and how it opens. */
export interface AppTile {
  name: string;
  unread: number;
  /** Its subscription is past its term. */
  lapsed?: true;
  /** The command that opens it, when its author named one. */
  opens?: string;
  /** Else what it gives you to type, and what each does. */
  commands: { verb: string; description: string }[];
}

/**
 * ⭐ A screen that shows apps: a plain description, whatever thing shows it.
 * What the apps said, then the apps. `refusal` stands in place of everything
 * else when nothing can show it now.
 */
export interface AppScreen {
  /** What it is shown on (*Hollis Pal*); absent when nothing is looked at. */
  heading?: string;
  /** Why it cannot be read now, and the fix, as MML. */
  refusal?: string;
  entries: NoticeRow[];
  /** The command that marks everything here read. */
  readsAll: string;
  apps: AppTile[];
  /** The command that offers more apps. */
  more: string;
}

/** ⭐ The `notifications` card's answer: the two lists, and which one was asked for. */
export interface NotificationsAnswer {
  shows: 'inbox' | 'phone';
  inbox: { waiting: WaitingRow[]; entries: NoticeRow[]; readsAll: string };
  phone: AppScreen;
}

/** What keeps a live `notifications` card current: which list was asked for last. */
export interface NotificationsSubscriptionParams {
  shows: 'inbox' | 'phone';
}

/** One line of your log as the card shows it. */
export interface LogCardLine {
  /** Real milliseconds. */
  at: number;
  level: LogLevel;
  /** What said it (`shell`, `command`), when it says. */
  category?: string;
  /** Its words, as MML; a second line is its detail. */
  text: string;
}

/** How something reaches you: a line and a pop-up, a line, or nothing until you look. */
export type ReachLevel = 'toast' | 'line' | 'quiet';

/** One thing that reaches you, as `notify` lists it. */
export interface ReachSetting {
  /** The word `notify level <name>` takes. */
  name: string;
  /** Where it lies, which names it when its word is another's too. */
  path: string;
  level: ReachLevel;
  /** Its level is not yours to change (security). */
  always?: boolean;
  /** Its entries also go to your inbox. */
  forwarded?: boolean;
}

/** Everything that reaches you but people, and how (`notify`). */
export interface ReachSettings {
  game: ReachSetting[];
  apps: ReachSetting[];
  feeds: ReachSetting[];
  /** The lowest log level that prints; null for a body with no log. */
  log: LogLevel | null;
}

/**
 * ⭐ One standing line opened as a receipt (`standing receipt <#line>`,
 * standing plan W9): the line's heading, then its parts, the acts behind
 * them (as counts) and its arithmetic — decay, caps, debt, reversals — as
 * the transcript prints them; and the git commits its credit was read at,
 * which only the card names.
 *
 * ⚠ Counts only: a receipt never names another player, never says when one
 * act happened, and carries no identity path — not even the holder's.
 */
export interface ReceiptFrame {
  /** The line as the ledger prints its id (`#m-0007`). */
  ref: string;
  /** `Draw as content author, week of 12-19 · provisional (alpha meter)`. */
  heading: string;
  /** The body, line by line, indented as printed. */
  lines: string[];
  /** The commits the line's credit was read at (git's), newest first; empty when none. */
  commits: string[];
}

/**
 * ⭐ A way's whole state, in one word (boundary build, 2026-11): `open` —
 * nothing stands in it, or what does is open; `shut`; `locked`; `window` —
 * it shows the far side and passes no body.
 */
export type WayState = 'open' | 'shut' | 'locked' | 'window';

/**
 * ⭐ One perceivable way out — the ONE shape every screen reads (the
 * navigator, the room card's chips, the phone bar). The `exits`
 * subscription and the whereabouts push both emit it, so they cannot
 * disagree about a way.
 */
export interface WayRecord {
  /** What the player types to cross it (`go <direction>`). */
  direction: string;
  state: WayState;
  /** ⭐ It leaves this zone's coordinate frame — a threshold, a list entry not a compass arm. */
  crossesZone: boolean;
  /** Where it leads, by name — the whereabouts producer only (the navigator earns it by standing here). */
  destination?: string;
  /** The boundary standing in it, when there is one. */
  boundary?: { stuffId: string; name: string; primaryKeyword?: string };
}

// ============================================================================
// ⭐⭐ Navigation as data (navigation-server) — your map and where you are
// ============================================================================

/**
 * ⭐ A path on the wire, among the spoiler levels (navigation-server D6):
 * level **2** (tooltips requirements — was 1) — appetite, one click, never a
 * capability. The appetite defaults to 0, so a path arrives collapsed until
 * a reader raises theirs to 2. Every identity or template path the
 * navigation sources and a thing's `path` field send is one of these; a
 * Locality ADDRESS is not a path and travels bare.
 */
export interface TaggedPath {
  path: string;
  spoiler: 2;
}

/** What kind of Locality, by address depth: 1 realm, 2 settlement, 3+ district. */
export const LOCALITY_KINDS = ['realm', 'settlement', 'district'] as const;
export type LocalityKind = (typeof LOCALITY_KINDS)[number];

/** Where a claim's place is, written when it was perceived. */
export interface WirePosition {
  zone?: TaggedPath;
  x?: number;
  y?: number;
  z?: number;
  level?: number;
  /** On a river's line: which course, and how far above the mouth. */
  line?: { course: TaggedPath; km: number };
  /** At sea, by somebody's reckoning (never the true position). */
  geo?: { latDeg: number; lonDeg: number };
  reckoned?: true;
  errorNm?: number;
  bracket?: string;
}

/**
 * One claim of your map, as the client holds it — the stored claim with
 * every path tagged. `key` is the claim's identity within its Locality
 * document (a change replaces it by that key).
 */
export interface WireClaim {
  key: string;
  kind: 'place' | 'edge' | 'band' | 'locality';
  place: TaggedPath | string;
  label?: TaggedPath;
  name?: string;
  keywords?: string[];
  group?: string;
  dir?: string;
  to?: TaggedPath | null;
  toLabel?: TaggedPath | null;
  channel: 'walked' | 'seen' | 'searched' | 'published' | 'charted' | 'told';
  conditional?: boolean;
  where?: string;
  toldBy?: TaggedPath;
  via?: TaggedPath;
  viaName?: string;
  at?: WirePosition;
  state?: WayState;
  government?: { key: string; name: string };
  localityKind?: LocalityKind;
  firstSeen: number;
  lastSeen: number;
}

/** Your map: every Locality document you hold a claim in. */
export interface MapCopySnapshot {
  documents: { locality: string; claims: WireClaim[] }[];
}

/**
 * ⭐ Where the craft you are aboard lies (navigation-server D10) — made
 * fast at a landing, on a river's line, or at sea. Names, never paths:
 * the landing and the river are what a body aboard can see.
 */
export type Lie =
  | { at: 'berth'; ship: string; landing?: string }
  | { at: 'river'; ship?: string; river: string; km: number }
  | { at: 'sea'; ship?: string };

/** The zone you stand in, as a frame — never its extent or levels. */
export interface ZoneSection {
  v: number;
  id?: TaggedPath;
  kind?: 'grid' | 'sphere' | 'chart' | 'water';
  cellSizeM?: number;
  label?: string;
}

/** Your Localities, outermost first, and whose ground this is. */
export interface LocalitiesSection {
  v: number;
  chain: {
    name: string;
    address: string;
    kind?: LocalityKind;
    government?: { key: string; name: string };
  }[];
  /** The last crumb aboard: the ship. */
  ship?: { name: string };
  /** Where she (or the moving place) lies. */
  outer?: Lie;
  /** Innermost first — what `government` answers here. */
  jurisdiction: { key: string; name: string }[];
}

/** What stands on the horizon, landmarks first — rough direction, never degrees. */
export interface HorizonSection {
  v: number;
  atSea: boolean;
  things: {
    stuffId: string;
    name: string;
    landmark: boolean;
    /** The rough direction and miles `query horizon` gives — or *close by* (no point). */
    glance?: { point?: string; closeBy?: boolean; roughMiles?: number };
  }[];
  traffic: number;
}

/** The building you are in (or, outside, the ones standing here). */
export interface BuildingSection {
  v: number;
  name?: string;
  level?: number;
  levels?: number;
  /** `{ here: true }`, or the entrance's name and the first way toward it on your map. */
  entrance?: { here: true } | { name: string; dir?: string };
  heightM?: number;
  landmark?: boolean;
  titleSold?: boolean;
  /** Outside: the buildings standing here. */
  landed?: { name: string; landmark: boolean }[];
}

/** What would let you through a way you cannot take as you stand. */
export interface WayWorks {
  mode?: string;
  command?: string;
  remove?: { stuffId: string; name: string };
  dismount?: true;
  freeHands?: number;
}

/**
 * ⭐ Can you take it now — the check `go` runs, asked without moving
 * (navigation-server D8). Three honest forms: *no*, in trying's words;
 * *yes*; *yes, as far as you know* (`unseen`). Only what differs from way
 * to way: a fact about you whichever way you leave (a fight) is
 * `YouSection.fighting`.
 */
export type WayTake =
  | { ok: true; unseen?: true }
  | { ok: false; gate: string; reason: string; works?: WayWorks };

/** One way out, as the ways section carries it. */
export interface NavWay extends WayRecord {
  oneWay?: boolean;
  muffled?: boolean;
  needs?: string;
  lengthM?: number;
  opening?: string;
  /** The way's and its boundary's projected facts (`aspect: 'way'`). */
  facts?: Record<string, string | number | boolean>;
  take?: WayTake;
}

export interface WaysSection {
  v: number;
  ways: NavWay[];
}

/** The place you stand in. */
export interface PlaceSection {
  v: number;
  stuffId: string;
  name: string;
  at?: { x: number; y: number; z: number };
  light?: string;
  dark?: boolean;
  openSky?: boolean;
  weather?: string;
  season?: string;
  daylight?: 'day' | 'night';
  water?: string;
  /**
   * ⭐ Is what is left here KEPT (persistence-model D13)? `true` when the
   * place keeps what is set down in it; `false` when it comes back as
   * authored at the next restage.
   */
  kept?: boolean;
  crowd?: number;
  lowCeiling?: boolean;
  /** The total height above the sea: the zone's elevation plus the room's within it. */
  elevationM?: number;
  searched?: boolean;
  found?: number;
}

/** You, as moving needs you. */
export interface YouSection {
  v: number;
  pace?: string;
  posture?: string;
  hands?: { slot: string; holds?: string }[];
  freeHands?: number;
  load?: string;
  /** What your load bars, in the gates' own words. */
  bars?: string[];
  light?: string;
  mount?: string;
  led?: string[];
  cart?: string;
  /**
   * ⭐ You are in a fight: leaving by ANY way is fleeing it — `foes` take a
   * parting shot each, and `breakaway` is the refusal when there are too
   * many to break away from (every way then refuses in those words).
   */
  fighting?: { foes: number; breakaway: string | null };
}

/**
 * ⭐ What you perceive from here, now — seven sections. The where-you-are
 * source's snapshot; a change replaces ONE section by its name. A read
 * that failed leaves its section absent.
 */
export interface NavSections {
  zone?: ZoneSection;
  localities?: LocalitiesSection;
  horizon?: HorizonSection;
  building?: BuildingSection | null;
  ways?: WaysSection;
  place?: PlaceSection;
  you?: YouSection;
}

export type NavSectionName = keyof NavSections;
export const NAV_SECTION_NAMES: readonly NavSectionName[] = [
  'zone',
  'localities',
  'horizon',
  'building',
  'ways',
  'place',
  'you',
];

export interface WhereaboutsSnapshot {
  sections: NavSections;
}


/**
 * ⭐ What a terminal card shows (client-surface D6): a view by name (the
 * shipped `console.tabs` vocabulary), a channel, or both; plus the mutes
 * and facets a view carries. An empty filter is everything.
 */
export interface TerminalFilter {
  /** A `console.tabs` view name (or `All`). */
  view?: string;
  /** A chat channel's name — the `channel:<name>` frame tag. */
  channel?: string;
  muted?: string[];
  facets?: FacetFilter;
  /** What the terminal is called when neither a view nor a channel names it. */
  label?: string;
}

/**
 * One measurement a character has taken and remembers.
 *
 * ⚠ **This is a projection of a BELIEF, not a UI cache.** What
 * `measure strike` learns is written to the belief store's DISCOVERY
 * realm keyed on the observation point, so two characters standing on
 * one outcrop hold different records and a survey record is a tradeable
 * asset. The card shows what the character knows; nothing accumulates
 * in it.
 */
export interface SurveyPoint {
  /** Where the reading was taken, as the player would say it. */
  where: string;
  /** Which channel — `strike`, `dip`, `grade`. */
  channel: string;
  /** The figure this observer actually read. */
  reading: string;
  /** The half-width their competence gives it, or `null` when exact. */
  error: string | null;
}

/**
 * The survey card's body — a character's readings for one deposit, plus
 * the parameters their competence lets them INFER from those readings.
 *
 * ⭐ The three-point problem is played across three places, so it needs a
 * readable surface or it is trigonometry on scrollback. ⚠ Deliberately
 * not a map and not a minimap: the card is a LEDGER of what you have
 * measured, which is the thing a real prospector carried.
 */
export interface SurveyFrame {
  /** The deposit these readings are about, named as the player knows it. */
  deposit: string;
  points: SurveyPoint[];
  /**
   * What the readings ADD UP TO, where the reader's competence makes the
   * inference available at all. Empty is a legitimate, informative
   * answer: three green rocks under a novice are three green rocks.
   */
  solved: Array<{ parameter: string; value: string; from: number }>;
  /**
   * ⭐ **The rock you are standing on**, as this reader sees it — a
   * color word for anyone with eyes, the mineral's NAME only from
   * `competent` up (the same band that makes three points a plane), and
   * a lean/fair/rich word for the grade.
   *
   * `null` where the ground under this cell is barren, which is the
   * common case and an informative one.
   *
   * ⚠ **Optional**, because this frame is shared: `analyze soil` renders
   * through it too, and the soil channel has no mineral underfoot to
   * name. A required field would have made the other subsystem invent
   * an answer.
   */
  ground?: string | null;
  /** Why an inference is unavailable, when it is. Never a bare blank. */
  note: string | null;
}

/**
 * A card opened (or re-opened after being closed). **Every** card
 * arrives this way: there is exactly one birth path and the server owns
 * it, so there is no `pushed` flag to distinguish a server push from a
 * client one — the client never opens a card at all.
 */
/**
 * ⭐⭐ **The four top-level Stuff branches, which is what an inspection
 * card's layout keys on.**
 *
 * A card opened by LOOKING at something is laid out by what that thing
 * IS — a place, a person, an object, an idea — because those want to
 * spotlight genuinely different material. This is the whole taxonomy
 * on purpose: narrower splits (a weapon vs a lamp, an NPC vs a player)
 * wait until something forces them.
 *
 * ⚠ Not every card is an inspection card. `who`, `news`, `wiki`,
 * `help`, `prompt` and the authoring surfaces are born of interactions
 * that have nothing to do with looking at a thing, and they carry their
 * own bodies rather than one of these.
 *
 * (`Shadow` is the fifth branch and never appears here — it is a
 * framework attachment riding another Stuff, not a thing you can look
 * at.)
 */
/**
 * ⭐⭐ **The cards born of LOOKING at something.**
 *
 * The one grouping the feed's tabs need, and the axis a player can
 * actually name: *the things I've looked at*, as against a roster, a
 * wiki page or an editor, which arrive from interactions that have
 * nothing to do with inspection.
 *
 * ⚠ It is the same set as the catalogue's `needsSubject` rows —
 * `card-catalogue.test.ts` asserts the two cannot drift. A card is an
 * inspection card exactly when it is ABOUT a subject you looked at,
 * which is also why those are the cards that carry a `StuffKind`.
 *
 * ⚠⚠ **It is a set of ONE, and that is the shape working rather than a
 * degenerate case.** Inspection has one card; the four things you can
 * inspect are {@link StuffKind}s of its subject, not four cards. The
 * list stays a list because the *tab* is "cards born of looking", and a
 * second such card (a card about a Shadow, say) would join it without
 * anything downstream changing.
 */
export const INSPECTION_CARD_IDS: readonly CardId[] = ['subject'];

export type StuffKind = "location" | "agent" | "thing" | "idea";

/**
 * ⭐ Which interface said a line of `look` (client-surface D1/D2): a
 * mixin's augmenter (`mixin`, the name minus `Mixin`), a class-level
 * augmenter (`class`, the class name), or the controller's own section
 * (`look`, the printed heading — "Owned by", "Obvious exits").
 */
export interface SegmentSource {
  kind: 'mixin' | 'class' | 'look';
  name: string;
}

/** The shape a line of `look` takes on the card. */
export type SegmentShape = 'prose' | 'state' | 'list' | 'notice';
export const SEGMENT_SHAPES: readonly SegmentShape[] = ['prose', 'state', 'list', 'notice'];

/**
 * One chip in a `list` segment. A group of identical things is one item
 * with `count > 1` and its `members` (expandable in place).
 */
export interface SegmentItem {
  stuffId: string;
  label: string;
  keyword: string;
  count: number;
  members?: SegmentItem[];
  /** A person's status line ("behind the bar"), read beside their name. */
  status?: string;
  /**
   * ⭐ What a person is resting on — "seated on" + the seat, which is its
   * own clickable thing ("*Tolla*, seated on *a bar stool*").
   */
  seat?: { posture: string; on: SegmentItem };
}

/**
 * ⭐ One segment of what `look` said — the same text the terminal printed,
 * split by shape and source, in the same order. Joining the `text`s in
 * order gives the terminal's lines (AC 6).
 */
export interface LookSegment {
  shape: SegmentShape;
  sources: SegmentSource[];
  text: string;
  /** A `list` segment's printed heading. */
  heading?: string;
  /** A `list` segment's chips. */
  items?: SegmentItem[];
}

/** A segment of a thing's own description — prose or a state line. */
export type ProseSegment = LookSegment & { shape: 'prose' | 'state' };

/**
 * ⭐ An illustration on the wire (species D18; image-provenance-slate § 9):
 * the bucket-relative media `key` (e.g. `location/bar.png`;
 * the client prepends its media base URL) and the path of the node it
 * `depicts` — the one whose own `illustration` holds the key. Never the key
 * alone.
 */
export interface IllustrationRef {
  key: string;
  depicts: string;
}

/**
 * ⭐ One draft of a subject as its label lists it (images plan): its
 * number, its key, where it stands, and the words of its line.
 */
export interface IllustrationDraft {
  draft: number;
  key: string;
  status: 'pending' | 'ready' | 'failed';
  /** Whether it is the image hung on the subject now. */
  hung: boolean;
  /** *school of Art Deco · gpt-image-2.6 · 2026-12-20 · $0.19*, or what became of it. */
  line: string;
}

/**
 * ⭐ An image's label — its wall text (image-provenance-slate § 3): the
 * eight parts for a subject with an image hung, else what it is shown as.
 * `lines` is the terminal's rendering of the same label.
 */
export interface IllustrationLabel {
  /** The path of the subject. */
  subject: string;
  title: string;
  /** The key hung on the subject, or null. */
  key: string | null;
  /** With none of its own: the nearest node it comes from that has one. */
  shownAs: { node: string; title: string; key: string; attribution: string } | null;
  attribution: string | null;
  medium: string | null;
  commissionedBy: string | null;
  statement: string | null;
  /** The chain the recipe extends (*the lambret plate ▸ Pilot*) and what was drawn from it. */
  recipe: { chain: string[]; text: string } | null;
  drafts: IllustrationDraft[];
  history: string | null;
  exhibitedAt: string[];
  /**
   * The same places as {@link exhibitedAt}, by what each is — so the card's
   * *in context* can show the draft as it would hang there.
   */
  exhibited: Array<{ where: 'card' | 'wiki' | 'picker' | 'place'; name: string }>;
  /** *Made outside the engine, before 2026-12-17.* — an image the engine did not draw; else null. */
  madeOutside: string | null;
  /**
   * ⭐ The lineage strip: the plates the subject's image (or, with none, its
   * latest draft) was drawn from, farthest first — and the images since
   * drawn from the subject's own (*later portraits*).
   */
  lineage: IllustrationLink[];
  later: IllustrationLink[];
  /** What the subject is and the shape it is shown at, where a live one says (else null). */
  kind: StuffKind | null;
  shape: IllustrationShape | null;
  /**
   * ⭐ A HINT for the card (images plan D14): present only when the reader
   * holds the seat that commissions — the pens in use and the subject's
   * default. Who may is still asked at the act; the card's buttons send
   * commands.
   */
  commission: { pens: Array<{ key: string; name: string }>; pen: string | null } | null;
  lines: string[];
}

/** One image a lineage strip links to — its subject's title, its key, the node it depicts. */
export interface IllustrationLink {
  title: string;
  key: string;
  depicts: string;
}

/**
 * ⭐ The image budget line (`illustrate spend`) — the state's books, public
 * (images plan W2): what the engine's drafts cost, in all and this month (or
 * since a day), and by pen. A placeholder draft costs nothing and counts; a
 * failed one was not charged and does not. `lines` is the terminal's
 * rendering.
 */
export interface IllustrationSpend {
  /** `YYYY-MM-DD`, when asked since a day; else null. */
  since: string | null;
  totalUsd: number;
  count: number;
  /** This month (UTC), when not asked since a day. */
  monthUsd: number;
  monthCount: number;
  byPen: Array<{ pen: string; name: string; usd: number }>;
  lines: string[];
}

/** One subject in a set (`illustrate --set <path>`): its caption, or none of its own. */
export interface IllustrationSetEntry {
  path: string;
  title: string;
  /** The key hung on it, or null. */
  key: string | null;
  /** *after John James Audubon · 2026-12-13*; null with no image of its own. */
  caption: string | null;
}

/** Every subject under a path, captioned — and the terminal's rendering of it. */
export interface IllustrationSet {
  path: string;
  entries: IllustrationSetEntry[];
  lines: string[];
}

/**
 * ⭐ The rung a viewer reads a creature at, as the card's chip (species
 * D18, G14): the rung's words as the viewer would say them (*troll*,
 * *something like a cat*), the tree node, and the wiki page the chip opens
 * — the nearest rung at or above it that has one. No `page`: the chip
 * opens nothing.
 */
export interface RungChip {
  folkName: string;
  node: string;
  page?: string;
}

/** The declared shape of an illustration; the client never crops it. */
export type IllustrationShape = 'wide' | 'tall' | 'square';

// ============================================================================
// Tooltips — a small document that previews something you can open
// ============================================================================

/**
 * ⭐ Where one tooltip fact came from (tooltips D2). `client` = composed
 * from what the client already holds (a control, a frame); `seen` = a
 * perception-gated describe, or a map claim on that channel. The other map
 * channels are your map's own (navigation card D12): `walked` · `searched`
 * · `published` · `charted` · `told` — the six words a claim is filed on.
 */
export type TooltipSource =
  | 'seen'
  | 'help'
  | 'wiki'
  | 'client'
  | 'walked'
  | 'searched'
  | 'published'
  | 'charted'
  | 'told';

/** A tooltip's (and a card's) head: icon, name, what kind of thing. */
export interface TooltipHeader {
  /** An icon-map name (`kind.thing`, `card.pin`…); absent = no icon. */
  icon?: string;
  kind?: StuffKind;
  name: string;
  /** The kind in words — *thing*, *help*, *wiki page*, *control*. */
  kindWord?: string;
}

/** One fact row: a label, a value, and where and when it was learned. */
export interface TooltipFact {
  /** ⭐ An icon-map name the row leads with — icons are the visual language. */
  icon?: string;
  label: string;
  value: string;
  source: TooltipSource;
  /** Epoch ms the fact was taken; absent for timeless facts. */
  at?: number;
}

/**
 * ⭐ The one spoiler block (spoiler-slate § Paths are a spoiler). The
 * client opens it iff `level <= appetite`; otherwise it is collapsed under
 * `label`, one click open. Never withheld — the capability ceiling deletes
 * before anything reaches a tooltip.
 */
export interface TooltipSpoiler {
  level: 0 | 1 | 2 | 3;
  label: string;
  text: string;
}

/**
 * ⭐⭐ A tooltip is a small document, not a string (tooltips D2). The same
 * blocks render a card's head, facts and spoiler — two containers, one
 * content. A tooltip is a SNAPSHOT: nothing updates an open one. It opens
 * no card: clicking the thing it is attached to does that, as it always did
 * (the owner, review — the "pin" button was cut).
 */
export interface TooltipDoc {
  header?: TooltipHeader;
  facts?: TooltipFact[];
  /** MML — carries identity links and term links. */
  prose?: string;
  /** The thing's own picture; `depicts` is the node it is of, which its click opens the label of. */
  image?: { key: string; shape?: IllustrationShape; depicts?: string };
  spoilers?: TooltipSpoiler[];
  /** The footer hint — what a click does. */
  hint?: string;
  /** What a click on the anchor runs. */
  command?: string;
  /** A line said instead of content — *You can't see that now.* */
  miss?: string;
  /**
   * ⭐ A small map of a zone you know (navigation card D12) — the zone a way
   * leads into, drawn from your own map. `zone` is the zone's path, a KEY
   * the client looks up in its copy; it is never shown.
   */
  zoneThumb?: { zone: string; level: number };
}
export const ILLUSTRATION_SHAPES: readonly IllustrationShape[] = ['wide', 'tall', 'square'];

/**
 * ⭐ A card's width class (client-surface D5/D9): `unit` is the card
 * column, `medium` the slot above the terminal, `full` the stage. A
 * terminal card may also be a `line` (a ticker). Medium and full hold one
 * card each.
 */
export type WidthClass = 'line' | 'unit' | 'medium' | 'full';
export const WIDTH_CLASSES: readonly WidthClass[] = ['line', 'unit', 'medium', 'full'];

/** Where a PLACED card sits, in unit columns and rows — never pixels. */
export interface CardPlacement {
  col: number;
  row: number;
}

/**
 * A role a card fills (client-surface D10/D6): `here` is the room card,
 * rebinding as you move; `primary` is the one terminal that cannot close.
 */
export type CardRole = 'here' | 'primary';
export const CARD_ROLES: readonly CardRole[] = ['here', 'primary'];

export interface CardOpenedEnvelope {
  type: 'card-opened';
  /**
   * What the card's subject IS — present on inspection cards, absent on
   * every card born of something other than looking at a thing.
   */
  subjectKind?: StuffKind;
  frameId: number;
  /**
   * Server-minted, and **IS the subscription id when the card is
   * live** — which is what lets a live card's deltas keep riding
   * `mql-subscription-delta` with no new envelope and no join table.
   */
  instanceId: string;
  cardId: CardId;
  /**
   * ⭐ The normalized command that produced this card. It is the card's
   * IDENTITY (the dedup key) and it is exactly what a refresh control
   * re-issues — so the control previews what it sends, per the
   * every-clickable-previews-its-command rule.
   */
  key: string;
  live: boolean;
  pinned: boolean;
  /**
   * When the content was resolved. **Static cards only** — a live card
   * has no stale answer to stamp, and a timestamp on one would invite
   * the refresh control that hides a wake that never fires (AC 6).
   */
  takenAt?: number;
  /**
   * ⭐ The server's word that the card is about something private
   * (broadcast-ready D8) — a terminal on a player-made channel or a group
   * handle. A streamer's client renders it as a husk (title only) on air.
   */
  private?: boolean;
  title?: string;
  subjectId?: string;
  promptId?: string;
  /**
   * ⭐ The MML the controller already emitted to the terminal, carried
   * so `shell.result: terminal` is a real rendering rather than a
   * second one. Absent when the card declares `noProse` — a Monaco
   * editor cannot degrade to prose.
   */
  prose?: string;
  /** `mql`-source cards. */
  result?: (StuffRefRecord | StuffDetailRecord | StuffDetailFocusRecord)[];
  /** `payload`-source cards. */
  payload?: CardPayload;
  /** ⭐ What `look` said, by shape and source (client-surface D1). */
  segments?: LookSegment[];
  /** The card's width class (client-surface D5). */
  size: WidthClass;
  /**
   * ⭐ How many of the card area's columns the card spans while it flows at
   * unit size (its catalogue row's word — the CMS takes two); absent = one.
   */
  span?: number;
  /** Set when the player PLACED it; flowing cards carry none. */
  placed?: CardPlacement;
  /** In the tray. */
  minimized: boolean;
  role?: CardRole;
}

/**
 * The same command was re-issued: bring the card forward, reset its
 * relevance window, and — for a static card — re-resolve it.
 */
export interface CardTouchedEnvelope {
  type: 'card-touched';
  /**
   * ⭐ A card that has stopped being LIVE.
   *
   * Only the newest card of a live kind tracks anything — once you have
   * walked on, the card for the room you left is a record of a place you
   * were, and its subscription is torn down. Sent as `false` so the
   * client stops treating it as live: it gains its `takenAt` stamp and
   * its refresh control, like any other snapshot.
   */
  live?: boolean;
  frameId: number;
  instanceId: string;
  key: string;
  takenAt?: number;
  title?: string;
  prose?: string;
  result?: (StuffRefRecord | StuffDetailRecord | StuffDetailFocusRecord)[];
  payload?: CardPayload;
  /** A re-look replaces the segments. */
  segments?: LookSegment[];
  /**
   * ⭐ The `here` card REBOUND to a new subject (client-surface D10,
   * #53/#92) — the room card follows you; it is never a second card.
   */
  subjectId?: string;
  subjectKind?: StuffKind;
  role?: CardRole;
  /** See {@link CardOpenedEnvelope.private}; re-sent when it changes. */
  private?: boolean;
}

/**
 * ⭐ A card's shape or place changed — every `client-card` action reports
 * here (client-surface D8). The client renders; the server decides.
 */
export interface CardArrangedEnvelope {
  type: 'card-arranged';
  frameId: number;
  instanceId: string;
  size: WidthClass;
  placed?: CardPlacement;
  minimized: boolean;
  pinned: boolean;
  live: boolean;
  /** The role it fills now; absent = none (a kept room card stepped down). */
  role?: CardRole;
}

/** The card went away, and why. */
export interface CardClosedEnvelope {
  type: 'card-closed';
  frameId: number;
  instanceId: string;
  reason: CardCloseReason;
}

/**
 * The pin override took. Mirrored from the server, never set
 * optimistically: `client-card pin` is a real command the server may
 * refuse, and a local toggle would show a pin that is not there.
 */
export interface CardPinnedEnvelope {
  type: 'card-pinned';
  frameId: number;
  instanceId: string;
  pinned: boolean;
}

/**
 * One-shot MQL read. Mirrors {@link MqlSubscriptionParams} on the wire —
 * same `query` / `cardinality` / `fields` / `detailKey` fields — but
 * the substrate reuses ONLY the parse + resolve + project pipeline:
 * no registration in the per-Interactive registry, no dependency-
 * index entries, no listener installation. The result envelope ships
 * once; no follow-up deltas are emitted.
 *
 * Discriminator is `queryId` (not `subscriptionId`) so a client may
 * have both subscriptions and queries in flight without correlation
 * collisions.
 */
export interface MqlQueryMessage {
  type: 'mql-query';
  queryId: string;
  query: string;
  cardinality: 'one' | 'many';
  fields?: string[] | 'ref' | 'detail';
  detailKey?: string;
}

/**
 * Client pull for the full reactor-set behind one reactable act. The
 * fixed-cadence {@link ReactionDeltaEnvelope} ships only a capped,
 * per-recipient familiar-biased sample; expand requests the complete
 * (still recognition-named) list on demand — e.g. when the player opens
 * the reaction tray on a message. Correlated by `requestId`; the act is
 * keyed by `commandId`. See docs/subsystems/reactions.md.
 */
export interface ReactionExpandMessage {
  type: 'reaction-expand';
  requestId: string;
  commandId: string;
}

/**
 * ⭐ A draft — what a person was writing in one place (forums D12): a
 * channel, a reply, a new post. Kept on their account, read by them alone.
 */
export interface DraftRecord {
  /** The place it is written in — the composer's own key. */
  place: string;
  /** The body as typed (markdown). */
  body: string;
  title?: string;
  flair?: string;
  /** Epoch ms of the last keep. */
  at: number;
}

/** Keep (or, with `body: null`, drop) the draft for one place. No answer. */
export interface DraftWriteMessage {
  type: 'draft-write';
  place: string;
  body: string | null;
  title?: string;
  flair?: string;
}

/** Ask for the draft kept for one place — see {@link DraftResultEnvelope}. */
export interface DraftReadMessage {
  type: 'draft-read';
  requestId: string;
  place: string;
}

export interface DraftResultEnvelope {
  type: 'draft-result';
  frameId: number;
  requestId: string;
  place: string;
  draft: DraftRecord | null;
}

/**
 * ⭐ Preview a body as a reader will see it (forums D23): stamped and
 * rendered by the same two functions a post takes, nothing stored, nobody
 * told — see {@link PreviewResultEnvelope}.
 */
export interface PreviewRenderMessage {
  type: 'preview-render';
  requestId: string;
  source: string;
  policy: 'rich' | 'spoiler';
  /** The mentions picked from the `@` list, as the send will carry them. */
  picks?: { word: string; who: string }[];
}

export interface PreviewResultEnvelope {
  type: 'preview-result';
  frameId: number;
  requestId: string;
  /** The rendered body (MML), or null when the stamp refused it. */
  body: string | null;
  /** The stamp's refusal as its row words it (MML) — `Which Re? …`. */
  refusal?: string;
}

/** One person the writer can name, as the `@` list offers them. */
export interface MentionCandidate {
  /** Identity path — what the stamp writes as `who`; sent back as a pick. */
  who: string;
  /** The word written after `@`. */
  word: string;
  /** How the list shows them (a shared channel beside a shared name). */
  words: string;
}

/** One thing a `[[…]]` can open, as the list offers it. */
export interface ReferenceCandidate {
  /** What goes between the brackets — resolves to exactly this one target. */
  write: string;
  /** Its title. */
  label: string;
  /** Its kind, in the stamp's own words (`the law`, `the board`, …). */
  words: string;
}

/**
 * ⭐ The composer's `@` and `[[` lists (forums W6): candidates from the SAME
 * resolvers the stamp uses, so the list cannot offer what the server would
 * refuse — see {@link ComposeSuggestResultEnvelope}.
 */
export interface ComposeSuggestMessage {
  type: 'compose-suggest';
  requestId: string;
  kind: 'mention' | 'reference';
  /** What is typed after the trigger. */
  word: string;
}

export interface ComposeSuggestResultEnvelope {
  type: 'compose-suggest-result';
  frameId: number;
  requestId: string;
  kind: 'mention' | 'reference';
  mentions: MentionCandidate[];
  references: ReferenceCandidate[];
}

/** Ask for a wiki page's opening section — see {@link WikiExcerptResultEnvelope}. */
export interface WikiExcerptMessage {
  type: 'wiki-excerpt';
  requestId: string;
  /** A page handle — what `wiki <handle>` takes. */
  ref: string;
}

/**
 * ⭐ Ask for a wiki page's opening section at tooltip size (tooltips D4).
 * Rendered through the wiki's own gate for the acting character: the
 * capability ceiling deletes, the appetite collapses — exactly as `wiki
 * <page>` would. One answer (`doc: null`) for *no such page* and *nothing
 * you may read*.
 */
export interface WikiExcerptResultEnvelope {
  type: 'wiki-excerpt-result';
  frameId: number;
  requestId: string;
  ref: string;
  doc: TooltipDoc | null;
}

/**
 * ⭐ Who someone is, at tooltip size (forums W11 — a name's tooltip). What
 * the asker may know and nothing else: their OWN relationship to the person
 * (their contacts' label, whether they were introduced) and the facts
 * `score` shows a stranger. Read from what is already kept — the live body
 * when it is in the world, the asker's own memory when it is not; never a
 * scan, never a ledger walk.
 */
export interface PersonTip {
  /** The name the asker knows them by, else how they look to the asker; `null` → the anchor's own words. */
  name: string | null;
  /** The asker's relationship to them. */
  relation: { kind: 'self' } | { kind: 'contact'; label: string } | { kind: 'introduced' } | { kind: 'stranger' };
  /** Their body is in the world now. Absent facts below mean *not shown*, never *none*. */
  here: boolean;
  /** What anyone can see — species, sex, pronouns, age stage (as `score` words them). */
  physical?: string[];
  /** `From <country>` and a notable presence status (as `score` words them). */
  facts?: string[];
  /** When their account began (epoch ms) — only while it is young (the first week). */
  joinedAt?: number;
  /** Public standing, each by its subject's own setting: `renown: <band>`, `skilled: …`. */
  standing?: string[];
}

/** Ask who someone is — see {@link PersonTipResultEnvelope}. */
export interface PersonTipMessage {
  type: 'person-tip';
  requestId: string;
  /** A player's identity path (`/platform/agent/Avatar/<id>`), or `#<stuffId>` for a body a line names. */
  who: string;
}

/** The answer: `tip: null` for nobody the asker may be told of. */
export interface PersonTipResultEnvelope {
  type: 'person-tip-result';
  frameId: number;
  requestId: string;
  who: string;
  tip: PersonTip | null;
}

/**
 * ⭐ Ask for a channel's recent lines (forums W12b) — what Chat mode shows
 * when a channel opens, and after a reload. The channel's history ring as
 * the asker may read it (`ChatApi.historyFor`: a subject's readers, an
 * ad-hoc handle's members); a line taken back reads as taken back.
 */
export interface ChatHistoryMessage {
  type: 'chat-history';
  requestId: string;
  /** A subject's path, or an ad-hoc handle. */
  channel: string;
}

/** One line of a channel's ring, as the client stores a frame. */
export interface ChatHistoryLine {
  id: string;
  topic: string;
  /** The MML body, as a reader who is not its speaker sees it. */
  body: string;
  tags?: string[];
  /** `meta.timestamp` of the line. */
  at: number;
  /** The command that composed the line — the key an edit or a retraction finds it by. */
  commandId?: string;
  /** The gutter number THIS screen now shows the line by — what `chat edit <#>` and the rest name it with. */
  frameId?: number;
}

/** The answer: `lines: null` for a channel the asker may not read. */
export interface ChatHistoryResultEnvelope {
  type: 'chat-history-result';
  frameId: number;
  requestId: string;
  channel: string;
  lines: ChatHistoryLine[] | null;
}

/**
 * ⭐ Ask for a Locality's civic facts — a crumb's tooltip (navigation card
 * W8). Answered only for a Locality the asker's own map holds a claim for:
 * a place you have not been gets the same `null` as no such place.
 */
export interface LocalityFactsMessage {
  type: 'locality-facts';
  requestId: string;
  /** The Locality's address (`terminus/city`) — a crumb's own. */
  address: string;
}

/** A Locality's civic facts, as a crumb's tooltip shows them. */
export interface LocalityFacts {
  government?: { key: string; name: string };
  /** Each seat and who holds it now — a name, never a path; `null` = vacant. */
  seats: { seat: string; holder: string | null }[];
  /** Whether you are a resident under that government (else a visitor). */
  resident: boolean;
  /** The weather coming where you stand — inside every crumb's Locality. */
  forecast?: string;
}

export interface LocalityFactsResultEnvelope {
  type: 'locality-facts-result';
  frameId: number;
  requestId: string;
  address: string;
  facts: LocalityFacts | null;
}

/**
 * Ask the server what a viewer can do with one object, right now —
 * the request behind the radial menu. Correlated by `requestId`; the
 * subject is named by `stuffId`, the same token every identity tag
 * already carries on the wire.
 *
 * One-shot request/response, deliberately not a subscription: a menu
 * is open for a second or two. Keeping an open radial live as the
 * world changes is possible on the subscription substrate and is
 * deferred until something needs it.
 */
export interface AffordanceResolveMessage {
  type: 'affordance-resolve';
  requestId: string;
  stuffId: string;
}

/**
 * Whether a verb can be run on the subject right now.
 *
 * `pending-operand` is the state that keeps a radial honest: `put`
 * passes every check a menu can evaluate, but still needs a container
 * the menu cannot know. Reporting it plainly `enabled` would promise
 * a click that then stalls on a prompt.
 */
export type AffordanceState = 'enabled' | 'disabled' | 'pending-operand';

/** One verb in an {@link AffordanceResultEnvelope}. */
export interface AffordanceEntry {
  verb: string;
  /**
   * ⭐ The exact command the server validated this verb with — the verb
   * and the target by `#id`, never a word that could resolve to another
   * thing. Sent only for the `links ids` shortcut; by default a client
   * sends the verb alone and the dispatcher asks "Ring what?". Absent
   * when the target is not the verb's first argument (#91).
   */
  command?: string;
  /** Authored one-line description — the menu's label text. */
  description: string;
  state: AffordanceState;
  /**
   * Why it is unavailable — **the validator's own words**, verbatim.
   * Present only on `disabled`. The strings are already written in
   * player-facing prose, because a validator's return value is what
   * the player would have been shown had they typed the verb.
   */
  reason?: string;
  /**
   * Which validator refused, on `disabled` — the note's own name
   * (`field`, `verb`, `subcommand:<name>`, …).
   */
  validator?: string;
  /**
   * The `requires:` mixin the bound target was found WITHOUT, on
   * `disabled`, when that is why — so a client can say what is missing
   * rather than only that something is.
   */
  missing?: string;
  /**
   * The field still needing a value, on `pending-operand` — so the
   * client can open the right prompt rather than guessing.
   */
  operand?: string;
  /**
   * ⭐ Which category the verb belongs to — the directory its spec
   * lives in (`perception`, `movement`, `social`, `inventory`, …), or
   * `'domain'` for a locality's own verb.
   *
   * ⚠⚠ **The radial's geometry is FIXED per category and must never
   * reflow to fit the verbs a particular object affords.** Muscle
   * memory across objects is the entire point of a radial menu; one
   * that rearranges itself has none. Which quadrant a category sits in
   * is a client rendering decision — several categories share a slot —
   * but WHICH category a verb is in is a server fact, so it rides here
   * rather than being pattern-matched off the verb's name.
   */
  category?: string;
  /**
   * ⭐ **Where this verb came from: the SUBJECT, or the actor.**
   *
   * `'subject'` — the target itself affords it (an NPC's `talk`, a
   * noticeboard's `read`, a door's `open`). `'actor'` — the viewer can
   * always do it and the target merely happens to be a legal operand
   * (`cast`, `defend`, `destruct`).
   *
   * ⚠⚠ **This is what a card's action row was missing.** It shipped
   * showing `cast · defend · destruct` on everything, because the entry
   * could not tell *the actor can always do this* from *this subject
   * affords it* — so the row said the same three words on a lamp, a
   * person and a room. The resolver ALREADY computed the distinction
   * (`fromTarget`) and used it as a filter; it simply never carried it
   * onto the entry, so nothing downstream could tell the two apart.
   *
   * ⚠ The RADIAL still shows both, deliberately: a radial is *what can
   * I do here*, and hiding the actor's own verbs would make it answer a
   * narrower question than the one the gesture asks. The card's action
   * row is *what is this thing for*, which is the other question.
   */
  source?: 'subject' | 'actor';
}

/* ─────────────── `which` — what can I type here (the which build) ─────────────── */

/**
 * ⭐ One thing that gives verbs, in the asker's words. `handle` is the one
 * word to type for it; `name` the definite phrase (*the rod*, *your
 * calendar*, *you*); `place` where it is (*in your right hand*, *here*) —
 * empty for the asker and for what is theirs.
 */
export interface WhichSource {
  id: string;
  handle: string;
  name: string;
  place: string;
}

/**
 * The verbs one source gives, with each verb's state as the radial
 * reports it (the validator's own words when grayed). Alike sources — the
 * same handle, place and verbs — are one group with a `count`.
 */
export interface WhichGroup {
  /** Stable across re-reads while the same things give the same verbs. */
  key: string;
  source: WhichSource;
  count: number;
  /** Every alike source's id (the first is `source.id`). */
  ids: string[];
  verbs: WhichVerb[];
}

/**
 * ⭐ One verb as `which` reports it — the radial's entry, plus where it
 * comes from (owner, review: the mixin source is the metadata that teaches).
 */
export interface WhichVerb extends AffordanceEntry {
  /** The class or mixin whose `commandContributions` put it on its source. */
  from?: string;
  /** How it reaches you: a thing you hold, one beside you, or your own. */
  reach: 'held' | 'beside' | 'yours';
  /** The view that defines it — `perception/ring`. */
  view: string;
}

/**
 * ⭐ A word that means more than one COMMAND here — two views answer it
 * (the same view from many things is one command, and is not this). Per
 * meaning: help's one line, who gives it, and the scope that picks it
 * (`hearth::fire`; your own and your apps' with `me::`).
 */
export interface WhichCollision {
  verb: string;
  meanings: { description: string; sources: WhichSource[]; scope: string }[];
}

/** One `~` word: what it means, whose it is, and how many it holds now. */
export interface WhichRelation {
  name: string;
  meaning: string;
  /** Members resident now, when the word is kept by something (a list, a book). */
  count?: number;
}

/** What was asked — and the command that asks it again (a card's refresh). */
export interface WhichAsk {
  mode: 'all' | 'thing' | 'verb' | 'relations' | 'clashes';
  command: string;
  /** The word typed after `which`, when there was one. */
  what?: string;
  /** For `thing`: the things the word named. */
  subjectIds?: string[];
}

/**
 * ⭐ The `which` answer: what the asker can type here, grouped by what
 * gives it. `common` is the closing line of verbs every carried article
 * gives (*and anything you're carrying: throw, ring*); `usual` the body's
 * own verbs (*and the usual: look, say, go, … (you)*).
 */
/**
 * ⭐ Your apps in `which`, in their own section headed by how your line at
 * the Exchange reaches you (the Exchange build): *Your line, through your
 * Hollis Pal*. Grayed (`dim`) with its `mark` (*dead — charge it*) when no
 * carrier shows it — still listed, so the fix is in reach.
 */
export interface WhichLine {
  heading: string;
  mark?: string;
  dim: boolean;
  apps: WhichGroup[];
}

export interface WhichAnswer {
  ask: WhichAsk;
  groups: WhichGroup[];
  /** Your line's apps, under the carrier they come through (`which`, bare). */
  line?: WhichLine;
  /** For `which <carrier>`: the apps it carries — your line's, shown through it. */
  carries?: { apps: string[] };
  common?: { verbs: string[]; sources: WhichSource[] };
  usual?: { verbs: string[] };
  /** `which ~` / `which ~ <thing>`. */
  relations?: WhichRelation[];
  /** For `which ~ <thing>`: whose words these are. */
  keeper?: WhichSource;
  /** Words that mean more than one command here, with the scope that picks each. */
  collisions?: WhichCollision[];
}

/**
 * Inbound response to a server-pushed prompt. The substrate looks
 * up the resolver by `promptId`, decodes `response` per the prompt
 * kind (string for `choice` / `text`; `'yes'` / `'no'` for
 * `confirm`; stuffId for `mqlObject`; JSON-encoded string-array of
 * stuffIds for `mqlMany`), runs the validator if present, and
 * resolves the caller's await.
 *
 * Routes directly to `PromptApi.handleResponse` — bypasses the
 * command bus deliberately. Wholesale cancel lives on the command
 * bus as the `prompt cancel` verb; this surface is per-prompt
 * direct.
 */
export interface PromptResponseMessage {
  type: 'prompt-response';
  payload: { promptId: string; response: string };
}

/**
 * Inbound per-prompt cancel — the X-button affordance on the
 * client's prompt area. Substrate rejects the await with
 * `PromptCancelledError { reason: 'cancelled' }` and ships a
 * `prompt-dismissed` envelope. Wholesale cancel rides the
 * command bus via `prompt cancel`, not this channel.
 */
export interface PromptCancelMessage {
  type: 'prompt-cancel';
  payload: { promptId: string };
}

/**
 * Minimal Stuff-ref record carried on subscription envelopes.
 * Distinct from {@link StuffRef} (used as a note payload field) so the
 * subscription substrate can grow its record shape independently.
 *
 * `displayName` is non-optional here — the substrate's synthetic
 * descriptor ensures `Stuff.getPresentation()` always renders a
 * usable string. `quantity` rides along for Stackable hosts; absent
 * for non-Stackable. `primaryKeyword` rides along for Perceptible
 * hosts (every in-world Stuff with a keyword pool); absent otherwise.
 */
export interface StuffRefRecord {
  stuffId: string;
  displayName: string;
  /** Which branch this Stuff is on — the kind icon. Asked for by name. */
  kind?: StuffKind;
  /**
   * ⭐ The thing's template path — what it is, really. Always a spoiler
   * (the client collapses it below appetite 2); a sight field.
   */
  path?: TaggedPath;
  quantity?: number;
  primaryKeyword?: string;
  /**
   * ⭐ **How this item sits in its host** — the placement member name
   * (`on` / `in` / `from`, a row-extensible vocabulary), omitted when
   * the item is merely loose. Rung 1 of the containment read: the wire
   * stops discarding the placement the model already knows, so a `look`
   * can say what's *on* the lid vs *in* the box without a drill-in.
   */
  placement?: string;
  /**
   * ⭐ **This item is itself a holder** — it composes `Container` or
   * `Placing`, so it holds more (a fridge's freezer compartment, a
   * chest, the hive). A capability, not a count: it is true for an empty
   * container too. Omitted for a thing that holds nothing. The client
   * marks these so a fridge reads as one appliance with two
   * compartments, not two anonymous boxes.
   */
  holds?: boolean;
}

/**
 * ⭐ One placement group under a `Placing` host, for the detail card:
 * the items sitting under one member (`on` / `in` / `from`), with the
 * member's own heading (`On it`, `In it`, `Hanging from it`) off its
 * `Placement` row. Rung 1 — a flat, per-member grouping, NOT a recursive
 * nesting view (that is Rung 2).
 */
export interface StuffPlacedGroup {
  /** The member name — `on` / `in` / `from`. */
  name: string;
  /** The member's drill-in heading, e.g. `On it` / `Hanging from it`. */
  heading: string;
  items: StuffRefRecord[];
}

/**
 * Top-level examinable sub-part of a Stuff. Mirrors DetailedMixin's
 * server-side `DetailEntry`. `ids` carries every alias (multi-key
 * detail); `hasChildren` hints that nested details exist behind a
 * drill-down query.
 */
export interface WireDetailEntry {
  ids: string[];
  description: string;
  hasChildren: boolean;
}

/**
 * Minimal Material wire summary. Identity + display name only;
 * properties (density, hardness, etc.) ship when a consumer
 * demands them — same "no premature wire fields" rule that gates
 * `mixins` and `capabilities`.
 */
export interface MaterialSummary {
  materialId: string;
  templatePath: string;
  name: string;
}

/**
 * Detail-record carried on subscription envelopes when the client
 * subscribes with the `'detail'` field set. Adds the flat detail
 * surface (descriptions, details list, bulk material, mass, contents)
 * on top of the `StuffRefRecord` ref surface. Optional fields are
 * absent when the host doesn't compose the contributing mixin.
 *
 * `contents` is a per-viewer-filtered list of `StuffRefRecord`-shape
 * entries for Container hosts — children the viewer can perceive,
 * minus self / adornments / non-Visible items. The filter mirrors
 * the `look` controller's room-occupants policy.
 */
export interface StuffDetailRecord extends StuffRefRecord {
  shortDescription?: string;
  longDescription?: string;
  /**
   * This thing's OWN illustration, omitted when it has none — never a
   * picture borrowed from its species or a parent row (species D18).
   */
  illustration?: IllustrationRef;
  /** The illustration's declared shape (client-surface D10). */
  illustrationShape?: IllustrationShape;
  /**
   * ⭐ The rung of the living tree this viewer reads a creature at, for a
   * creature with no picture of its own (species D18, G14) — the card shows
   * it as a chip in place of a picture. Omitted for a thing with its own
   * picture, a thing that is not alive, or one the viewer cannot place.
   */
  rung?: RungChip;
  details?: WireDetailEntry[];
  bulkMaterial?: MaterialSummary | null;
  mass?: { value: number; unit: 'kg' };
  contents?: StuffRefRecord[];
  /**
   * ⭐ A place's people, LIVE — the chips its "Here" line shows (the same
   * rule as `look`'s, `Place.peopleHereFor`): a live room card renders
   * "Here" from this, so an arrival shows (navigation-server review).
   */
  present?: SegmentItem[];
  /**
   * What the subject is **wearing** — the body half against `contents`'
   * pack half, and a partition of the same set rather than a second copy
   * of it: a worn garment is filtered OUT of `contents` and appears
   * here instead.
   *
   * Outermost-first. Per-viewer filtered exactly as `contents` is (no
   * self, `Visible` only, perceivable only). Omitted entirely for hosts
   * that expose no slots.
   *
   * ⚠ Worn is **public** in a way carried is not — it is what anyone
   * looking at you can see — which is why the card renders it for an
   * `agent`, where contents is deliberately suppressed.
   */
  worn?: StuffRefRecord[];
  /**
   * ⭐ Rung 1: items placed ON a `Placing` host, grouped by member
   * (`on` / `in` / `from`) with the member's own heading. The card half
   * of the `look`-drill-in prose — a flat per-member grouping, not a
   * recursive nesting view (Rung 2). Omitted for a host with nothing
   * placed on it, or one that is not a Placing host.
   */
  placed?: StuffPlacedGroup[];
  /**
   * Obvious exits for Exitable hosts — what `look` would surface as
   * "Obvious exits: ...". Omitted entirely for non-Exitable hosts.
   * Each entry carries the direction string (`'south'`, `'up'`); the
   * destination is resolved by walking, not displayed.
   */
  exits?: StuffExitRecord[];
}

/** A room card's exit — a {@link WayRecord}. */
export type StuffExitRecord = WayRecord;

/**
 * What the `self` card puts on the wire — the viewer's own figures, as
 * the widget shelf reads them.
 *
 * ⚠ **Every field is optional, and an absent key is the honest
 * answer.** `projectFields` omits any field whose descriptor `read`
 * returns `undefined`, and the standing descriptors return `undefined`
 * for anyone but the subject — so a record with no `playStanding` is
 * not an error, it is "not resolved for you". The shelf renders each
 * absence as the not-wired state with its own reason rather than
 * substituting a zero.
 *
 * ⭐ **`makeStanding` joined this record when the account roll-up
 * landed.** It had been kept off the wire entirely — not
 * sent-and-declined — because *Make* is an account-level stock whose
 * arithmetic was unbuilt, so the figure's LEVEL was wrong, and a figure
 * whose level is wrong cannot be rendered. What made it safe was the
 * arithmetic PLUS an honest absence: the descriptor returns `undefined`
 * when the account cannot be resolved, so the shelf hatches rather than
 * showing a per-character number under an account-level label.
 *
 * ⭐ `renown` is absent — not `0` — for a scope that was never
 * materialized. `RenownApi.measuredRenownOf` preserves that
 * distinction, so a `{ value: 0 }` that arrives here genuinely means
 * *measured, and the answer is zero*, and renders as a live figure.
 */
export interface SelfFigureRecord {
  stuffId: string;
  /**
   * Influence earned by taking part — the ACCOUNT's band (standing plan
   * W1), shown on its **Compact character** only, as `makeStanding` is: on
   * any other body `{ elsewhere: true }`. Absent when the account could not
   * be resolved.
   */
  playStanding?: { band: string } | { elsewhere: true };
  /**
   * Influence earned by building — the ACCOUNT's band, summed across
   * its characters. It is shown on the account's **Compact character**
   * only: on any other body it is `{ elsewhere: true }`, which says where
   * the figure lives and carries no number. Absent when the account could
   * not be resolved.
   */
  makeStanding?: { band: string } | { elsewhere: true };
  /** Signed standing. Present only when the scope is materialized. */
  renown?: { value: number };
  /**
   * The competence currently being practiced. `null` — as distinct from
   * absent — means the transcript answered and nothing is being
   * practiced.
   */
  practicingCompetence?: { discipline: string; band: string } | null;
  /**
   * ⭐ The body, as WORDS — breath (`fresh`·`tired`·`winded`·`spent`),
   * hunger, thirst, and the build phrase the mirror prints. Re-resolved
   * when a band turns over, never every slice. No number ever rides
   * here: a meter would let a player stop at 51 % and never learn what
   * winded feels like. ⭐ `pain` (`sore` · `hurting` · `in agony`) is
   * present only when the body hurts (pain D9).
   */
  bodyState?: {
    breath: string;
    hunger: string;
    thirst: string;
    build: string;
    pain?: string;
    /** ⭐ How much the body asks for sleep (sleep D8): drowsy · weary · exhausted. */
    sleepiness?: string;
    /** ⭐ The body is asleep (sleep D8) — shown first on the row. */
    asleep?: boolean;
    /** ⭐ How steady the mind is (mind D16): unsettled · frayed · ragged — absent at steady. */
    mind?: string;
    /**
     * ⭐ The body line, joined once on the server (first-hour D1): the words
     * the BODY row prints, in order — never empty (the breath word always).
     */
    words: string[];
  };
  /**
   * ⭐ Whether you can reach past the room, as a WORD (aether-devices
   * D13): `tuned 80%` (a phone, its charge in tens), `tuned` (an implant,
   * or by nature), `packed`, `off`, `dead`, `not yours`, `no Messages`,
   * `no tuner`. Poked when the word changes.
   */
  aetherState?: string;
}

/**
 * Focused-detail projection — entity-oriented view of one detail
 * across every mixin that contributes per-detail state. Sent when
 * the subscribe message carries `detailKey`.
 *
 * Each contributing mixin's `perDetailRead` returns a partial of
 * this record; the substrate merges them via Object.assign. Shape
 * stays open (`[key: string]: unknown`) so future per-detail
 * contributions don't break clients pinned to a closed type.
 */
export interface StuffDetailFocusRecord {
  stuffId: string;
  detailKey: string;
  // From DetailedMixin (omitted when no Detail at this key):
  ids?: string[];
  description?: string;
  hasChildren?: boolean;
  // From TangibleMixin (omitted when no material resolves):
  material?: MaterialSummary;
  // Future per-detail fields land additively here.
  [key: string]: unknown;
}

/** One record a live MQL subscription carries — flat or focus mode. */
export type MqlRecord = StuffRefRecord | StuffDetailRecord | StuffDetailFocusRecord;

/** A change the MQL source pushes — the protocol's change, its fields a partial record. */
export type Change = SubscriptionChange<Partial<MqlRecord>>;

export type MqlSubscriptionErrorReason =
  | 'parse'
  | 'resolve'
  | 'permission'
  | 'closed';

/**
 * One-shot query result. Mirrors
 * the MQL source's `subscription-result` but correlates to a
 * {@link MqlQueryMessage} via `queryId` instead of
 * `subscriptionId`. The wire shape of the projected records is
 * identical — flat-mode queries ship `StuffRefRecord | StuffDetailRecord`,
 * focus-mode queries ship `StuffDetailFocusRecord`. No delta envelope
 * follows: queries are one-shot reads.
 */
export interface MqlQueryResultEnvelope {
  type: 'mql-query-result';
  frameId: number;
  queryId: string;
  result: (StuffRefRecord | StuffDetailRecord | StuffDetailFocusRecord)[];
  /**
   * ⭐ The viewer's place is too dark to see by (tooltips D3): every field
   * a descriptor marks `sense: 'vision'` was dropped from the records. Said
   * once, here — a fact about the viewer's place, not about each subject.
   */
  dark?: true;
}

/**
 * One-shot query failure. Reuses {@link MqlSubscriptionErrorReason} so
 * client error-handling code can branch by reason uniformly across
 * subscribes and queries.
 */
export interface MqlQueryErrorEnvelope {
  type: 'mql-query-error';
  frameId: number;
  queryId: string;
  reason: MqlSubscriptionErrorReason;
  detail?: string;
}

// ============================================================================
// Forum subscription (document-change observer — distinct from MQL-sub)
// ============================================================================

/**
 * What a forum subscription watches:
 *   - `subjects` — the subjects the viewer may read, each with the surfaces
 *     it lights up; `id` is unused. This is the rail.
 *   - `index` — the boards the viewer may read (the forum landing list);
 *     `id` is unused.
 *   - `board` — a board's thread-list; `id` is the subject's PATH (the floor
 *     build, D21), `organizer` which of its two boards (absent: its open
 *     forum when lit, else its ordered one).
 *   - `thread` — a thread's post-tree; `id` is the thread-root entry `_id`.
 *   - `channel` — a subject's chat as Chat mode shows it (forums W8): `id`
 *     is the subject's PATH; the records are its members
 *     ({@link ForumChannelMemberRecord}), live with presence. While it is
 *     open and on screen the channel counts as read (D11).
 *
 * ⭐ `subjects` and `index` are not the same question. A board is one
 * SURFACE of a subject; the rail is a list of subjects, and a subject may
 * light up as many as four.
 */
export interface ForumSubscriptionScope {
  kind: ForumScopeKind;
  id: string;
  /** For a `board` scope: which of the subject's two boards. */
  organizer?: 'open' | 'ordered';
}

/**
 * Every forum subscription scope kind.
 *
 * ⚠⚠ **Exported because the vocabulary had a second copy, and it
 * drifted.** The inbound WS handler listed the kinds literally as a
 * shape-check; adding `subjects` to the type and to the registry left
 * that list stale, and it **returned silently**. Both sides read this now.
 */
export const FORUM_SCOPE_KINDS = [
  'subjects',
  'index',
  'board',
  'thread',
  'channel',
] as const;

export type ForumScopeKind = (typeof FORUM_SCOPE_KINDS)[number];

/**
 * Who reads a subject, projected for display: its path's readers (the floor
 * build, D22) — `public`, everyone; `private`, its holder and whoever they
 * allow.
 */
export interface SubjectAudience {
  kind: 'public' | 'private';
  /** What to show beside the title. */
  label: string;
}

/**
 * One subject projected for the rail.
 *
 * ⭐ **A subject is ONE record: a path, its readers, and the surfaces it
 * lights up** (the floor build, D18). It is not a board — a board is one of
 * the four surfaces a subject can light. Every command names it by its path
 * (or its last word, when that is unambiguous).
 */
export interface ForumSubjectRecord {
  /** The subject's path — its identity, and how every command names it. */
  id: string;
  path: string;
  title: string;
  /**
   * The nearest subject above this one in the tree (a promoted thread's
   * parent, a bill's law), or null.
   */
  parent: string | null;
  audience: SubjectAudience;
  /** The surfaces this subject has lit, in vocabulary order. */
  surfaces: SubjectSurfaceName[];
  /** A closed subject: read-only, and where it continues (null: nowhere named). */
  closed: { continuesAt: string | null } | null;
  /**
   * Objections on this subject's ordered board that nothing answers. Zero
   * when there is no ordered board. ⚠ Derived from the SAME `openObjection`
   * computation the entry projection uses — the badge and the rows must
   * never be able to disagree.
   */
  openObjections: number;

  // ── Post mode's board list (forums W7) — per reader. ──
  /**
   * The reader's CHOSEN follow (owner, after W7): `true` when they followed
   * it by an act (`forum follow`, `chat join`), `false` when they left it
   * (`forum unfollow`, `chat leave`) or never joined a feed that is heard only
   * by joining, absent when they never chose. Post
   * mode's **Home** is the `true` ones; Chat's channels are every one not
   * `false` (a channel is heard by default until it is left).
   */
  followed?: boolean;
  /** The reader holds its path — the pen (Post mode's **Your boards**). */
  held?: true;
  /** Its board's flairs, when its holder set any (Create post's flair). */
  flairs?: string[];

  // ── Chat mode's channel list (forums W8) — per reader. ──
  /** Only its holder posts on its chat: a feed. Absent on an ordinary channel. */
  readOnly?: true;
  /**
   * When the reader last read its chat (epoch ms, D11) — absent when they
   * never have. A channel's unread is the client's arithmetic over the
   * lines it holds against this; the server pushes nothing per line.
   */
  chatReadAt?: number;
}

/**
 * The four surfaces a subject can light up, at most one of each.
 *
 * ⚠ `rules-chat` is **parked** server-side, not merely unbuilt in the
 * client: `chat on --rules` describes itself as deferred. It is in the
 * vocabulary so the client can show it as unavailable rather than
 * offering a control that reliably refuses.
 */
export type SubjectSurfaceName =
  | 'open-forum'
  | 'ordered-forum'
  | 'open-chat'
  | 'ordered-chat';

/** One forum entry projected for the client (thread root or post). */
export interface ForumEntryRecord {
  id: string;
  /** Its short id as commands print and take it (`6b29` — the end of `id`, forums after W5). */
  short?: string;
  /** Parent entry id, or null for a thread root. */
  parent: string | null;
  /** The path of the subject whose board this entry is on. */
  subject: string;
  /** Author player reference (durable id; empty for anonymous guests). */
  author: string;
  /** Author display name captured at post time (the byline). */
  authorName: string;
  title: string;
  /**
   * Body as MML markup (the client `parseMml`/`MmlRenderer` displays it) —
   * rendered for THIS viewer: a spoiler over their ceiling is absent.
   */
  body: string;
  /**
   * The markdown as the author typed it — what the edit box opens on.
   * Present only for the entry's author and the board's holder.
   */
  source?: string;
  up: number;
  down: number;
  /** True net score; the client may prefer `displayScore` for the gate. */
  score: number;
  /** Anti-snowball display gate: the net score, or null while suppressed. */
  displayScore: number | null;
  state: 'active' | 'locked';
  /** The path of the child subject this thread was promoted to, or null. */
  promotedTo: string | null;
  /** Creation time (ms since epoch). */
  createdAt: number;
  /** Last-edit time (ms since epoch), or null — drives the "edited" marker. */
  editedAt?: number | null;

  // ── The Reddit basics (forums W4) — optional, absent when not set. ──
  /** A thread root's flair. */
  flair?: string;
  /** A thread root pinned by its board's holder (the pin mark; sorts first). */
  pinned?: boolean;
  /** The thread is locked — no new replies (*Locked — no new replies.*). */
  locked?: boolean;
  /** Its author retracted it: `body` reads *retracted by its author*, `source` is absent. */
  retracted?: boolean;
  /** Removed by its board's holder or a moderator — the reason shown (*removed by a moderator — <reason>*). */
  removed?: string;
  /** A thread root's replies, every depth. */
  commentCount?: number;
  /** A thread root's replies since this reader last read it (read marks — forums D11, W7). */
  newCount?: number;
  /** A thread root's first line, flattened and cut server-side — the row's preview. */
  snippet?: string;
  /** The reactions saved on it, one chip per glyph: how many, and whether the reader is among them — never who. */
  reactions?: ForumReactionChip[];

  // ── Argument organizer (cycle 2) — all optional, so a popularity
  // projection is byte-identical when they are absent. ──
  /**
   * The board's organizer, stamped so the client picks its render mode
   * explicitly rather than inferring. Present on every argument record;
   * absent (or `'open'`) for the open view.
   */
  organizer?: 'open' | 'ordered';
  /** The typed edge to the parent (argument boards): pro/con/neutral. */
  relation?: 'reply' | 'supports' | 'objects-to' | 'responds-to';
  /**
   * True on an `objects-to` claim with no answering child — the
   * open-objection flag (the triage cue + convergence signal). Computed
   * from relations only; never read from `up`/`down`.
   */
  openObjection?: boolean;
  /**
   * Per-viewer highlight: the author is in the viewer's circle. A
   * non-reordering overlay (it never changes node order).
   */
  inCircle?: boolean;
}

/** One reaction chip on a post (forums D15): a glyph, its count, and whether the reader reacted so. */
export interface ForumReactionChip {
  glyph: string;
  count: number;
  mine: boolean;
}

/** The forum source's `params` on a `subscribe`. */
export interface ForumSubscriptionParams {
  scope: ForumSubscriptionScope;
}

/**
 * ⚠ `records` is discriminated by `scope.kind`, not by a second tag: a
 * `subjects` subscription carries {@link ForumSubjectRecord}s, a `channel`
 * one {@link ForumChannelMemberRecord}s, every other scope
 * {@link ForumEntryRecord}s. The client already knows
 * its own scope — it asked for it — so a tag here would be a second copy
 * of a fact that cannot get out of step.
 */
export interface ForumSubscriptionSnapshot {
  scope: ForumSubscriptionScope;
  records: ForumProjectedRecord[];
}

/**
 * ⭐ One member of a channel, as Chat mode's member list shows it (forums
 * W8) — the `chat who` read, live. A member is someone loaded in the world
 * who reads the channel's path and is tuned in (muted or not); `present`
 * marks the ones connected now. ⚠ Offline people are the person handle's
 * build: nobody is found by scanning stored characters.
 */
export interface ForumChannelMemberRecord {
  /** The member's identity path — the record's key. */
  id: string;
  /** How they are named, as `chat who` names them. */
  name: string;
  present: boolean;
}

/** Any record a forum subscription carries. */
export type ForumProjectedRecord = ForumEntryRecord | ForumSubjectRecord | ForumChannelMemberRecord;

export interface ForumChange {
  op: 'add' | 'replace' | 'remove';
  key: string;
  /** Same discrimination as the result envelope's `records`. */
  fields?: ForumProjectedRecord;
}

export type ForumSubscriptionErrorReason = 'parse' | 'resolve' | 'closed';

// ============================================================================
// ⭐⭐ The subscription protocol — ONE wire for every state push
// ============================================================================

/**
 * ⭐⭐ Where each subscription source lives — its template path. A source
 * is named on the wire by its path and loaded on use; there is no list
 * the server keeps (navigation-server D1). These are the engine's own.
 */
export const SUBSCRIPTION_SOURCES = {
  mql: '/platform/idea/registry/MqlSubscriptionRegistry',
  forum: '/platform/idea/registry/ForumSubscriptionRegistry',
  /** Your client state — a keyed store, a change per key replaced. */
  clientState: '/platform/idea/source/ClientStateSource',
  /** The press ticker's live window — a change per release. */
  pressFeed: '/platform/idea/source/PressFeedSource',
  /** ⭐ Your map, as a copy the client holds — a change per claim. */
  mapCopy: '/platform/idea/source/MapCopySource',
  /** ⭐ What you perceive from here, now — a change per section. */
  whereabouts: '/platform/idea/source/WhereaboutsSource',
  /** ⭐ What you can type here — the `which` answer, one change (key `answer`). */
  which: '/platform/idea/source/WhichSource',
  /** ⭐ The legislature as the Govern screen shows it — one change per scope (floor S16). */
  floor: '/platform/idea/source/FloorSource',
  /** ⭐ The running build and the scheduled reboot — one change (key `build`), the same for everyone. */
  build: '/platform/idea/source/BuildSource',
  /** ⭐ Your inbox's counts — one change (key `inbox`) whenever a notice is filed or read. */
  inbox: '/platform/idea/source/InboxSource',
  /** ⭐ The two lists themselves, for the card while it is open — one change (key `answer`). */
  notifications: '/platform/idea/source/NotificationsSource',
} as const;

/**
 * ⭐ The subscriptions the SERVER opens for every played session at
 * session entry, silently, like a live card's: their snapshots ride
 * `connection-established` (`clientState`, `releaseWindow`) so the first
 * render has them, and their changes ride `subscription-delta` under
 * these ids. A reconnect is a new session entry, so a new snapshot.
 */
export const SESSION_SUBSCRIPTIONS = {
  clientState: 'session:client-state',
  pressFeed: 'session:press-feed',
  build: 'session:build',
  inbox: 'session:inbox',
} as const;

/**
 * ⭐ What your inbox subscription shows (forums W3; the inbox build): how
 * many entries are unread in the inbox, and how many of those name you (a
 * mention, a reply, `@channel`); how many wait on your phone's list; how many
 * both lists hold together, a forwarded entry counted once (`total`); how many
 * security alerts you have not read. Counts only: the entries are read
 * with `inbox` and `notifications`.
 */
export interface InboxState {
  unread: number;
  mentions: number;
  phone: number;
  total: number;
  alerts: number;
}

/**
 * Client → server: keep `source`'s answer for `params` current under
 * `subscriptionId`. Answered by a {@link SubscriptionResultEnvelope}
 * (the snapshot, `rev` 0) or a {@link SubscriptionErrorEnvelope}.
 */
export interface SubscribeMessage {
  type: 'subscribe';
  subscriptionId: string;
  source: string;
  params?: unknown;
}

/** Client → server: stop. */
export interface UnsubscribeMessage {
  type: 'unsubscribe';
  subscriptionId: string;
}

/**
 * ⭐ Client → server: this subscription is NOT ON SCREEN (crowded-rooms
 * D4/D5) — a card scrolled away, minimized, displaced by a `full` card, or
 * the tab hidden. Nothing is sent for it, and its source may stop
 * computing; the id stays. One fact, one source: the server never infers
 * it. Unknown ids are skipped.
 */
export interface SubscriptionPauseMessage {
  type: 'subscription-pause';
  subscriptionId: string;
}

/**
 * ⭐ Client → server: on screen again. Answered by ONE fresh
 * {@link SubscriptionResultEnvelope} at `rev` 0 — a reset the client
 * replaces its copy with — and deltas from there. Ids that are not paused
 * are skipped.
 */
export interface SubscriptionResumeMessage {
  type: 'subscription-resume';
  subscriptionId: string;
}

/** One keyed change to a subscription's copy. */
export interface SubscriptionChange<F = unknown> {
  op: 'add' | 'replace' | 'update' | 'remove';
  key: string;
  fields?: F;
}

/**
 * The snapshot. `rev` is 0; each delta after it is `rev + 1`. A break in
 * `rev` is a defect, never a repair path: repair is always to subscribe
 * again (a gap, a reconnect, a restart).
 */
export interface SubscriptionResultEnvelope<S = unknown> {
  type: 'subscription-result';
  frameId: number;
  subscriptionId: string;
  rev: number;
  snapshot: S;
}

export interface SubscriptionDeltaEnvelope<F = unknown> {
  type: 'subscription-delta';
  frameId: number;
  subscriptionId: string;
  rev: number;
  changes: SubscriptionChange<F>[];
  /**
   * ⭐ What changed it: the ids of the command(s) whose work produced this
   * delta — the same id as `MessageFrame.meta.causingCommandId` on the
   * prose that command sent, so a client ties the change to the line in
   * scrollback (yours, or one you saw somebody else's command make). An
   * id with no line the viewer received is a change whose cause they did
   * not see. Absent: no command did it (the clock, the world).
   */
  causes?: string[];
}

/**
 * The subscription is refused or ended. `reason` is the source's word —
 * `source` (no such source), `duplicate` (the id is in use), and each
 * source's own (`parse`, `resolve`, `permission`, `closed`).
 */
export interface SubscriptionErrorEnvelope {
  type: 'subscription-error';
  frameId: number;
  subscriptionId: string;
  reason: string;
  detail?: string;
}

/**
 * ⭐ Each source's shapes, by path — so the client and the harness narrow
 * on the source they asked for.
 */
export interface SubscriptionSources {
  '/platform/idea/registry/MqlSubscriptionRegistry': {
    params: MqlSubscriptionParams;
    snapshot: MqlRecord[];
    fields: Partial<MqlRecord>;
  };
  '/platform/idea/registry/ForumSubscriptionRegistry': {
    params: ForumSubscriptionParams;
    snapshot: ForumSubscriptionSnapshot;
    fields: ForumEntryRecord | ForumSubjectRecord;
  };
  /** Change key: the client-state key; `replace` carries the value. */
  '/platform/idea/source/ClientStateSource': {
    params: undefined;
    snapshot: Record<string, unknown>;
    fields: unknown;
  };
  /** Change key: the releaseId; `replace` carries the row, `remove` none. */
  '/platform/idea/source/PressFeedSource': {
    params: undefined;
    snapshot: ReleaseRow[];
    fields: ReleaseRow;
  };
  /** Change key: `<locality>|<claim key>`, always `replace`. */
  '/platform/idea/source/MapCopySource': {
    params: { locality?: string } | undefined;
    snapshot: MapCopySnapshot;
    fields: { locality: string; claim: WireClaim };
  };
  /** Change key: the section's name, always `replace`. */
  '/platform/idea/source/WhereaboutsSource': {
    params: undefined;
    snapshot: WhereaboutsSnapshot;
    fields: NavSections[NavSectionName];
  };
  /** Change key: `answer`, always `replace` — the whole answer re-read. */
  '/platform/idea/source/WhichSource': {
    params: WhichSubscriptionParams;
    snapshot: WhichAnswer;
    fields: WhichAnswer;
  };
  /** Change key: `answer`, always `replace` — the whole answer re-read. */
  '/platform/idea/source/NotificationsSource': {
    params: NotificationsSubscriptionParams;
    snapshot: NotificationsAnswer;
    fields: NotificationsAnswer;
  };
  /** Change key: the scope's word, always `replace` — the whole answer re-read. */
  '/platform/idea/source/FloorSource': {
    params: FloorSubscriptionParams;
    snapshot: FloorSnapshot;
    fields: FloorSnapshot;
  };
}

/**
 * What a live `which` card keeps current: the word asked (`which counter`
 * keeps the counter's answer), or nothing for the whole answer.
 */
export interface WhichSubscriptionParams {
  /** `which <thing>` — the thing the binder named, by id. */
  thingId?: string;
  /** `which --verb <verb>`. */
  verb?: string;
  /** `which --clashes`. */
  clashes?: boolean;
}

// ============================================================================
// ⭐ The floor — the Compact's legislature, as its reads answer (floor S1, S16)
// ============================================================================

/**
 * One line of a bill's diff against the law it amends: kept (`' '`),
 * removed (`'-'`) or added (`'+'`). The server's `DocumentDiffLine`.
 */
export interface FloorDiffLine {
  op: ' ' | '-' | '+';
  text: string;
}

/**
 * ⭐ A house as a line names it (bodies W9): its key (the word a command
 * types — `capital`), its short name (`Capital`), its name (`Capital
 * House`; a house that is the whole body is the body's own name) and its
 * seat's title (`Speaker`). The body declares them; nothing in code does.
 */
export interface HouseNames {
  key: string;
  house: string;
  houseName: string;
  seat: string;
}

/** One house's count of a bill's version on the floor, now — the figures its lines print. */
export interface HouseFigures extends HouseNames {
  /** The weight behind support, and behind oppose, now (ramped), whole. */
  support: number;
  oppose: number;
  /** Each side's share of the house's total weight, a whole percent. */
  supportShare: number;
  opposeShare: number;
  /** The standing of everyone holding support or oppose (no ramp), whole. */
  present: number;
  /** The house's whole weight, whole. */
  total: number;
  /** The weight a quorum needs, whole. */
  needed: number;
  quorumMet: boolean;
  carries: boolean;
  /** Where its certification stands for the version on the floor. */
  certification: HouseCertificationView;
  /**
   * ⭐ The method the house counts this bill by, as stamped at its second
   * (standing W10, D35–D37) — the law's title as a line cites it (`Votes
   * Act`), the provision (`4.1`), its kind. Null for a bill seconded before
   * methods were stamped (by standing alone).
   */
  method: {
    law: string;
    provision: string;
    kind: 'standing' | 'double-majority' | 'heads';
    /** The share of the house's standing one delegate may carry, a whole percent (the law's cap) — null when none. */
    delegationCap: number | null;
  } | null;
  /** The heads for and against, where the method counts heads; null otherwise. */
  byHead: { yea: number; nay: number } | null;
  /** Which test the count fails now — null when it carries, or for an unstamped bill. */
  failedBy: 'standing' | 'head' | 'quorum' | null;
  /** The recused, by name, each with their measured stake (a whole percent) — null on a bill that changes nothing that pays. */
  recused: Array<{ name: string; stake: number | null }>;
  /**
   * Every delegate holding a position and whom they carry, by name — each
   * with the member they named themselves when their ballot came along a
   * chain (`through`); `uncounted` is what the cap scaled away, `counts` the
   * whole percent each delegation they carry counts at past the cap (null
   * under it).
   */
  delegates: Array<{
    name: string;
    side: 'support' | 'oppose';
    carries: Array<{ name: string; through: string | null }>;
    uncounted: number;
    counts: number | null;
  }>;
  /** The standing carried past the delegation cap across the house, which counted for no position, whole. */
  uncounted: number;
}

/**
 * ⭐ How an MML `<when>` renders its instant (front-page D4): `civic` —
 * *Tue Jan 12, 6:00 PM*, the floor's deadlines; `entry` — *Tue 2027-01-12
 * 18:00 America/Los_Angeles*, a calendar line. The server words it in the
 * fallback zone (Pacific); a client re-renders it in the reader's own.
 */
export type WhenForm = 'civic' | 'entry' | 'clock';

/**
 * ⭐ A floor time as it leaves the server (front-page D5): the real instant
 * (`at`, epoch ms) and the server's words for it (`words`, the `civic` form
 * in the fallback zone). A screen formats `at` in its reader's zone; a line
 * of text carries `words`.
 */
export interface FloorWhen {
  at: number;
  words: string;
}

/**
 * A house's certification of the version on the floor, in the floor's date
 * words: still counting · carried and waiting (when it crossed, when it
 * certifies itself) · held by its Speaker · certified.
 */
export type HouseCertificationView =
  | { kind: 'counting' }
  | { kind: 'waiting'; crossed: FloorWhen; deadline: FloorWhen }
  | { kind: 'held'; reason: string; since: FloorWhen }
  | { kind: 'certified'; at: FloorWhen; bySpeaker: boolean };

/**
 * The executive's part in a passed bill: the window open, or what they did
 * — or silence. A body with no executive: its passing enacted the bill, on
 * the day of its last certification (`passed`, with the body's name).
 */
export type PrimeMinisterView =
  | { kind: 'window'; until: FloorWhen }
  | { kind: 'signed'; at: FloorWhen }
  | { kind: 'vetoed'; at: FloorWhen; reason: string }
  | { kind: 'silence'; at: FloorWhen }
  | { kind: 'passed'; at: FloorWhen; body: string };

/** One house as `chamber` shows it. */
export interface ChamberView extends HouseNames {
  /** Its Speaker by name (and since when, where the record says), or null while the seat is vacant. */
  speaker: { name: string; since: FloorWhen | null } | null;
  /** How many members carry weight in it — its roll. */
  members: number;
  /** The weight a quorum needs, and the house's whole weight, whole. */
  quorum: number;
  total: number;
  /** Its room, where one is kept, and whether everyone reads it. */
  room: { path: string; readers: 'public' | 'private' } | null;
  /** The counts carried and waiting certification: when each crossed, and when it certifies itself. */
  waiting: Array<{ n: number; carried: FloorWhen; deadline: FloorWhen }>;
  /** The counts its Speaker holds, with the public reason. */
  held: Array<{ n: number; reason: string; since: FloorWhen }>;
}

/**
 * ⭐ One house as `chamber --in <body>` shows it to somebody who may not
 * read the body's books (bodies R2, owner 2026-12-12): its seat's holder
 * and how many are on its roll — and nothing else (no quorum, no counts
 * waiting, no names of members). Charter 0.4: *anyone may read how many
 * members it has*.
 */
export interface ChamberCountView extends HouseNames {
  /** The seat's holder by name, or null while it is vacant. */
  speaker: { name: string } | null;
  /** How many are on its roll. */
  members: number;
}

/** `chamber --in <body>` for somebody off its readers: each house's count (R2). */
export interface ChamberCounts {
  counts: ChamberCountView[];
}

/** One bill as the docket lists it. */
export interface DocketBill {
  n: number;
  title: string;
  /** The name of who filed the version in question. */
  author: string;
  /** When that version was filed. */
  filed: FloorWhen;
  /** Who seconded the version on the floor, by name; null while it seeks a second. */
  seconder: string | null;
  /** Each house's count, on the floor; null while it seeks a second. */
  houses: HouseFigures[] | null;
  /** For a bill awaiting the Prime Minister: until when. */
  pmUntil: FloorWhen | null;
}

/** A bill that left the floor lately (or was vetoed), and how. */
export interface RecentBill {
  n: number;
  how: 'lapsed-unseconded' | 'lapsed-floor' | 'signed' | 'enacted-by-silence' | 'vetoed' | 'overridden' | 'passed';
  /** For a lapse: the days it had (to find a second, or on the floor). */
  days?: number;
  /** For a veto: the Prime Minister's reason. */
  reason?: string;
}

/** The docket (`bill`): the four lists. */
export interface FloorDocket {
  /** The executive's office by name (`Prime Minister`), who signs a passed bill — null for a body with none. */
  executive: string | null;
  seeking: DocketBill[];
  floor: DocketBill[];
  awaiting: DocketBill[];
  recently: RecentBill[];
}

/** One named position on a bill: whose, and its weight (whole) in each house that weighs it. */
export interface BillPosition {
  name: string;
  weights: Array<{ house: string; houseName: string; weight: number }>;
}

/** A version by its number and filing date words. */
export interface BillVersionLine {
  version: number;
  filed: FloorWhen;
}

/** One bill in full (`bill <n>`). */
export interface BillView {
  n: number;
  title: string;
  /** The version shown: the one on the floor, else the one seeking a second. */
  version: number;
  author: string;
  seconder: string | null;
  /** The version on the floor and the earlier ones — null for a bill of one version. */
  versions: { current: BillVersionLine; earlier: BillVersionLine[] } | null;
  /** The version's text, line by line — as its author wrote it (the diff compares these). */
  text: string[];
  /**
   * The same lines as display MML, one for one (owner, after W8/W9): a
   * provision's `[[…]]` links and `@mentions` as stamped at filing, nothing
   * else — every other character escaped.
   */
  textMml: string[];
  /** The law it amends, by title — null for a new law (no diff). */
  against: string | null;
  diff: FloorDiffLine[];
  /** The diff's lines as display MML, one for one with `diff` (a removed line as the law wrote it). */
  diffMml: string[];
  /** Each house's count, on the floor; null while it seeks a second. */
  houses: HouseFigures[] | null;
  /** The Prime Minister's part, once the bill has passed; null before. */
  pm: PrimeMinisterView | null;
  /** The executive's office by name (`Prime Minister`) — null for a body with none. */
  executive: string | null;
  supporting: BillPosition[];
  opposing: BillPosition[];
  /**
   * Its discussion's subject, by PATH (bodies D155) — a reader names it by
   * the shortest part of the path no other subject they may read ends with
   * (`forum bill-12`, or `forum standing-act/bill-12` beside another).
   */
  discussion: string;
}

/** A candidate for Speaker, by name, with their statement. */
export interface ElectionCandidateView {
  name: string;
  statement: string;
}

/**
 * The closing count of a round of nominations (E1), as its line prints it:
 * the shares of the house's weight behind closing and behind keeping them
 * open, a quorum or not, and — once it carries — when it certifies itself.
 */
export interface ClosingFigures {
  support: number;
  keep: number;
  quorumMet: boolean;
  carries: boolean;
  /** When a crossing certifies itself; null while it does not carry. */
  certifies: FloorWhen | null;
}

/** One round of a ranked count, published without names of voters or weights (G5): each candidate's share, and who was dropped. */
export interface ElectionRoundView {
  shares: Array<{ name: string; share: number }>;
  out: string[];
}

/**
 * Why nominations are open again (owner, 2026-12-11): they closed with
 * nobody standing · nobody voted · the winner could not take the seat
 * (`name`) · nobody voted in the runoff.
 */
export interface ElectionReopenedView {
  why: 'nobody-standing' | 'empty-vote' | 'winner-ineligible' | 'empty-runoff';
  /** The winner who could not take the seat; null for every other reason. */
  name: string | null;
}

/**
 * A house's election of its Speaker, as `election` shows it: nominations
 * open (who stands, the closing count) · the vote or its runoff open ·
 * the seat filled by its election (the rounds, the rankings, the
 * attestation) · or held with no election on the record (a seat filled by
 * the test seam).
 */
export type ElectionView = HouseNames & {
  /** The seat by its office's name (`Speaker of the Capital House`). */
  seatName: string;
} & (
  | { kind: 'nominations'; candidates: ElectionCandidateView[]; closing: ClosingFigures | null; reopened: ElectionReopenedView | null }
  | { kind: 'voting'; runoff: boolean; closed: FloorWhen; until: FloorWhen; candidates: ElectionCandidateView[] }
  | {
      kind: 'seated';
      name: string;
      /** When the winner was seated. */
      seated: FloorWhen;
      attested: { by: string; at: FloorWhen } | null;
      rounds: ElectionRoundView[];
      /** Every ballot's ranking, by candidate name — no voter, no weight. */
      rankings: string[][];
      candidates: ElectionCandidateView[];
    }
  | { kind: 'held'; name: string }
);

/**
 * ⭐ What the Govern screen keeps current (`SUBSCRIPTION_SOURCES.floor`,
 * floor S16): one scope per subscription — the docket, one bill by its
 * number, the houses (one, by its word, or all three), the elections
 * (one house's, or every seat's), the viewer's own part ({@link FloorMine}),
 * or the bodies the viewer is on the roll of ({@link FloorBody}). Each is
 * `FloorApi`'s own read.
 */
export type FloorSubscriptionParams = (
  | { scope: 'docket' }
  | { scope: 'bill'; bill: number }
  | { scope: 'chamber'; house?: string }
  | { scope: 'election'; house?: string }
  | { scope: 'mine' }
  | { scope: 'bodies' }
) & {
  /**
   * The body the scope reads (bodies D141) — `--in`'s word: its path or a
   * trailing part of it. Absent: the Compact's legislature.
   */
  in?: string;
};

/**
 * ⭐ The viewer's OWN part of the floor (owner, 2026-12-11) — read for the
 * session's own body and pushed to that session alone, never shared:
 * the position they hold on each bill on the floor, the ranking they cast
 * in each open Speaker vote (read back by their own slip; nobody else's is
 * ever read), and the seats they hold, so the screen shows a seat's
 * buttons only to its holder (the law still refuses everyone else).
 */
export interface FloorMine {
  positions: Array<{ n: number; side: 'support' | 'oppose' }>;
  /** Each ballot by its house's key. */
  ballots: Array<{ key: string; names: string[] }>;
  /** The keys of the houses whose seat the viewer holds. */
  seats: string[];
  /** Does the viewer hold the executive's seat? */
  executive: boolean;
}

/**
 * ⭐ A body the viewer is on the roll of (bodies D157, G-B7) — the Govern
 * rail lists each by its name, the default body (the Compact's
 * legislature) first. Read for the session's own body and pushed to that
 * session alone (the `bodies` scope), as {@link FloorMine} is.
 */
export interface FloorBody {
  /** The body's path — what `--in` sends for it. */
  path: string;
  /** Its name, without the article (`legislature`, `Moderators' Guild`). */
  name: string;
  /** Is it the default body — the one every command reads when no `--in` names another? */
  isDefault: boolean;
}

/** A floor scope's answer, as its read gave it. */
export type FloorSnapshot =
  | { scope: 'docket'; docket: FloorDocket }
  | { scope: 'bill'; bill: BillView }
  | { scope: 'chamber'; chambers: ChamberView[] }
  | { scope: 'election'; elections: ElectionView[] }
  | { scope: 'mine'; mine: FloorMine }
  | { scope: 'bodies'; bodies: FloorBody[] };

// ============================================================================
// The emote catalogue (what the picker draws)
// ============================================================================

/**
 * One declared slot of an emote's grammar, projected for the picker.
 *
 * The picker offers one control per slot, in declaration order, because
 * an emote with grammar (`;wave <at> <manner>`) cannot be reached from a
 * flat grid otherwise. `stuff` slots resolve by MQL; `free` slots take
 * arbitrary text and render in the free treatment.
 */
export interface EmoteSlotSpec {
  name: string;
  kind: 'stuff' | 'free' | 'enum';
  required: boolean;
  /** MQL resolution scope for a `stuff` slot; absent for `free`. */
  scope?: string;
  /**
   * An `enum` slot that also takes words outside its list (the manner
   * vocabulary): typed like a free slot. Absent on a closed list.
   */
  open?: true;
}

/**
 * One canonical emote, projected for the client's picker.
 *
 * Rides {@link ConnectionEstablishedPayload.emoteCatalogue}. Search terms
 * are carried on their canonical entry rather than appearing as entries
 * of their own — the grid shows verbs you can send; a search term is a
 * typeahead word for finding one, never a verb.
 */
export interface EmoteCatalogueEntry {
  verb: string;
  /** Present only for emoji-bearing emotes; glyph-less emotes render as
   *  prose and never as a chip, so the grid skips them. */
  emoji?: string;
  /** Typeahead corpus — lookup words that never dispatch. */
  searchTerms: string[];
  tags: string[];
  /** Declaration order — the order the picker offers the controls in. */
  slots: EmoteSlotSpec[];
}

// ============================================================================
// Reactions (act-scoped emote aggregation)
// ============================================================================

/**
 * One emote-or-tag bucket's running count on one act. Counts are
 * **absolute running totals**, never deltas — the client replaces its
 * bucket count on receipt and synthesizes animation from the change.
 */
export interface ReactionBucket {
  /** Tag-group key (e.g. `'approval'`) OR the verb when the act is ungrouped. */
  tag: string;
  /** Canonical emote verb that dominates the bucket. */
  emote: string;
  emoji?: string;
  /** Authoritative running total (NOT a delta). */
  count: number;
  /**
   * Viewer-named reactors for this bucket, present only when the bucket
   * is **small enough to display** (count ≤ the name cap). Drives the
   * "who reacted" hover on the chip. Omitted on large buckets (the chip
   * shows just the count). Per-recipient (recognition-named).
   */
  reactors?: string[];
}

/**
 * A capped, per-recipient attributed sample entry — one named reactor
 * the recipient recognizes / has in contacts. Strangers stay in the
 * count, unnamed. `reactorName` is `RecognitionApi.describe(viewer,
 * reactor)`, so two recipients may see the same reactor named
 * differently.
 */
export interface ReactionSampleEntry {
  /** Durable stuffId. */
  reactorId: string;
  /** Viewer-aware name (recognition / disguise resolved per recipient). */
  reactorName: string;
  emote: string;
  emoji?: string;
  /** Free-form / fill text inherited from the underlying emote. */
  customText?: string;
}

/** Per-act aggregate state as it stands this tick (counts are absolute). */
export interface ReactionActState {
  /** The act key — `meta.commandId` of the act being reacted to. */
  commandId: string;
  /** `payload.speaker.stuffId` of the act's author. */
  /** The act's author, sent to the author alone (it marks their own act); absent for everybody else. */
  subjectId?: string;
  /** Audience-scope key: `'channel:<groupRef>' | 'location:<stuffId>'`. */
  scope: string;
  buckets: ReactionBucket[];
  /** Capped, familiar-biased, per-recipient. */
  sample: ReactionSampleEntry[];
  total: number;
  /** True once at/above threshold (client switches prose → counter). */
  aggregated: boolean;
  /**
   * The recipient's OWN present reactions on this act (the emote verbs).
   * Per-recipient. The client marks these chips active and clicks them
   * to `react --remove` (un-react) rather than add — reacting is
   * add-only, so removal is the explicit op.
   */
  mine?: string[];
}

/**
 * Fixed-cadence delta: one per recipient per tick, carrying only the
 * acts that *moved in that recipient's view* this window. This is the
 * bounded backbone — per-tick wire cost is `audience × cadence`, never a
 * function of reaction throughput. The "delta" framing is *which acts
 * moved*, not arithmetic deltas; the counts inside are absolute.
 */
export interface ReactionDeltaEnvelope {
  type: 'reaction-delta';
  frameId: number;
  acts: ReactionActState[];
}

/** Result of a {@link ReactionExpandMessage}: the FULL reactor set. */
export interface ReactionExpandResultEnvelope {
  type: 'reaction-expand-result';
  frameId: number;
  requestId: string;
  commandId: string;
  /** Every present reactor, still recognition-named per viewer. */
  reactors: ReactionSampleEntry[];
}

/**
 * One mixin in a subject's active composition, as the card's chip row
 * presents it (controllers-are-io D8b).
 */
export interface CompositionEntry {
  /** The mixin's `_mixinName` (`DipBathMixin`). */
  name: string;
  /**
   * `protocol` — a verb protocol (`_mixinKind = 'protocol'`): the thing
   * ANSWERS a verb, so the chip names the verb. `mixin` — everything else,
   * a fact about what the thing is.
   */
  kind: 'mixin' | 'protocol';
  /**
   * For a protocol: the verbs whose views `requires:` it — the words the
   * chip reads (*answers: dip*). Empty when no view names it yet (its
   * verb's slot is `requires: any`); the chip then reads the mixin's name.
   */
  verbs?: string[];
}

/**
 * Result of an {@link AffordanceResolveMessage}: what this viewer can
 * do with this object, at this instant.
 *
 * ⚠ **Both lists are filtered, and filtering means DELETION.** A verb
 * the viewer is not entitled to know about is absent — never present
 * and flagged — because a response that admits a hidden verb exists
 * leaks the fact that it exists. Same for a concealed mixin. The
 * honest-fog rule; see docs/subsystems/concealment.md.
 */
export interface AffordanceResultEnvelope {
  type: 'affordance-result';
  frameId: number;
  requestId: string;
  stuffId: string;
  verbs: AffordanceEntry[];
  /**
   * The subject's active mixin composition, so the menu can label and
   * group without a second round trip. **Active**, not declared:
   * augments, implants, species innates and on-shift conferral all
   * change it at runtime.
   *
   * ⭐ Each entry says what KIND of mixin it is (controllers-are-io D8b): a
   * `protocol` mixin (`_mixinKind = 'protocol'`) is presented as the verb
   * it serves — the card reads *answers: dip* — and a `mixin` as a noun
   * chip.
   */
  composition: CompositionEntry[];
  /**
   * What the subject IS, to this viewer — the center chip's middle
   * term (*"cast-iron anvil · thing · 6 mixins"*).
   *
   * ⚠ Viewer-aware, via the same `RecognitionApi.kindOf` gates the
   * prose path uses: a viewer who cannot see, or who is looking at a
   * mask, is told `npc` rather than `player`. A third "unknown" value
   * would announce *that* something is being withheld, which is the
   * honest-fog failure the whole face is built to avoid.
   */
  kind: 'player' | 'npc' | 'thing';
}

/**
 * The subject could not be resolved for this viewer.
 *
 * ⚠ One reason code, and that is deliberate: distinguishing "no such
 * object" from "you may not see that object" would answer the
 * question the gate exists to refuse.
 */
export interface AffordanceErrorEnvelope {
  type: 'affordance-error';
  frameId: number;
  requestId: string;
  stuffId: string;
  reason: 'unresolvable';
}

/**
 * The five phases of a stream (broadcast-ready D1). `starting`, `live` and
 * `ending` are ON AIR — the streamer's client redacts private frames in
 * them; `standby` and `offline` show nothing of the desktop.
 */
export type StreamPhase = "offline" | "starting" | "live" | "standby" | "ending";

/** The closed phase vocabulary, in lifecycle order. */
export const STREAM_PHASES: readonly StreamPhase[] = [
  "offline",
  "starting",
  "live",
  "standby",
  "ending",
];

/**
 * A standby reason as the overlay reads it — a `standby-reason` pack
 * document resolved at `stream away` (broadcast-ready D2). `privacy` means
 * the overlay shows no countdown; `scene` is an OBS scene hint.
 */
export interface StreamReason {
  key: string;
  label: string;
  copy: string;
  privacy: boolean;
  scene: string | null;
}

/** Where the streamer's Saxonberg client is, as the client reports it. */
export type StreamForeground = "saxonberg" | "other-tab" | "other-app";

/** The closed foreground vocabulary (the `stream.foreground` validator). */
export const STREAM_FOREGROUNDS: readonly StreamForeground[] = [
  "saxonberg",
  "other-tab",
  "other-app",
];

/**
 * The streamer's own client facts on the feed — ⭐ the VERB of the last
 * command only, never its arguments (broadcast-ready § One token).
 */
export interface StreamClientFacts {
  foreground: StreamForeground | null;
  mode: string | null;
  layout: string | null;
  lastVerb: string | null;
}

/** One agenda line as the overlay renders it (Rodney's `Show.agenda`). */
export interface StreamAgendaItem {
  title: string;
  done: boolean;
}

/**
 * The lower-third rotation's live steering from the controls card:
 * a pinned panel key and the keys skipped this pass.
 */
export interface StreamRotation {
  pinned: string | null;
  skip: string[];
}

/**
 * ⭐ The streamer's own half of the show — what `BroadcastMixin.show()`
 * projects. The allowlist: nothing of another player, no frame body, no
 * card content, no argument of any command.
 */
export interface StreamShowCore {
  phase: StreamPhase;
  reason: StreamReason | null;
  /** Epoch ms the Starting countdown targets; null = no countdown. */
  startsAt: number | null;
  /** Epoch ms the Away countdown targets; null = no countdown (privacy). */
  awayUntil: number | null;
  /** Epoch ms the Ending outro ends and the stream goes offline. */
  endsAt: number | null;
  topic: string | null;
  agenda: StreamAgendaItem[];
  /** Index of the current agenda item, or -1 for none. */
  current: number;
  client: StreamClientFacts | null;
  rotation: StreamRotation;
  /**
   * ⭐ This broadcast's community tally (broadcast — the community
   * panel): new players, follows and subs counted since the broadcast's
   * log opened. Absent on a body that keeps no broadcast record.
   */
  tally?: StreamTally;
}

/** This broadcast's counts, read off its log (the community panel). */
export interface StreamTally {
  /** New characters whose first-ever arrival came from the stream. */
  players: number;
  follows: number;
  /** Subs, resubs, gift subs and memberships, each gift one. */
  subs: number;
}

/**
 * The closed vocabulary of goal metrics a `when: goal` panel may name
 * (broadcast D8). The first: new characters from the stream this month.
 */
export type StreamMetricKey = "stream-arrivals-month";

export const STREAM_METRICS: readonly StreamMetricKey[] = ["stream-arrivals-month"];

/** One goal metric's reading: the value and the period it counts (`YYYY-MM`). */
export interface StreamMetric {
  value: number;
  period: string;
}

/**
 * The goal metrics a feed read for one overlay (D8). A metric not yet read
 * is absent, and its panel does not show.
 */
export type StreamMetrics = Partial<Record<StreamMetricKey, StreamMetric>>;

/**
 * A lower-third panel row (a `lower-third-panel` pack document). `when` is
 * the closed vocabulary the overlay evaluates against its own show; a row
 * with no bespoke renderer renders `title` + `body`.
 */
export interface StreamPanelRow {
  key: string;
  weight: number;
  seconds: number;
  when: StreamPanelWhen;
  title?: string;
  body?: string;
  /** A goal panel's metric (`when: goal`) — stored only where it means something. */
  metric?: StreamMetricKey;
  /** A goal panel's target, in the metric's units. */
  target?: number;
}

export type StreamPanelWhen =
  | "always"
  | "world"
  | "money"
  | "community"
  | "wiki"
  | "client"
  | "court"
  | "poll"
  | "goal";

export const STREAM_PANEL_WHENS: readonly StreamPanelWhen[] = [
  "always",
  "world",
  "money",
  "community",
  "wiki",
  "client",
  "court",
  "poll",
  "goal",
];

/**
 * ⭐ One contested case on the overlay's Court Day panel (the court build,
 * D11): the accused by handle — contesting is public — the rule, the first
 * line of the statement, and the advisory jury's totals once its poll has
 * closed (null while it is open: the overlay reads *jury: open*). Never a
 * pleaded or a plain hold's case, never evidence, never an account.
 */
export interface StreamCourtCase {
  case: number;
  /** The accused's handle. */
  who: string;
  /** `rule 1`, or `uncited`. */
  rule: string;
  /** The statement's first line; null when the case was contested with none (an adopted appeal). */
  statement: string | null;
  /** The jury's totals (`uphold 2 · lift 9 · vary 0`) once its poll closed; null while it is open. */
  advice: string | null;
}

/** ⭐ The Court Day panel's facts: the contested cases, lowest first. */
export interface StreamCourtDay {
  cases: StreamCourtCase[];
}

/**
 * ⭐ One open poll on an overlay (the court build, G5): an ordinary poll
 * on its host's own overlay, an advisory jury's on the overlay of a host
 * in the jury pool. `tally` is null while it is hidden — a jury's, until
 * it closes — and the overlay reads *hidden until close*.
 */
export interface StreamPoll {
  poll: number;
  question: string;
  /** An advisory jury. */
  jury: boolean;
  /** `harbor 4 · mill 2 · bridge 1`, or null while hidden. */
  tally: string | null;
}

/**
 * ⭐ The door a visitor came in by (stream arrival D7): the carrier they
 * watched on (`twitch` · `youtube` · `kick`), or `stream` — Rodney's one
 * on-screen card and QR, sent to every carrier, which means Twitch unless
 * the referrer names another. A closed vocabulary; anything else is no door.
 */
export type ArrivalDoor = "twitch" | "youtube" | "kick" | "stream";

/** The four door words. */
export const ARRIVAL_DOORS: readonly ArrivalDoor[] = ["twitch", "youtube", "kick", "stream"];

/** A carrier a program's video may be on (stream arrival). */
export type ProgramCarrier = "twitch" | "youtube" | "kick";

/** The three carriers, in the order the page and the help name them. */
export const PROGRAM_CARRIERS: readonly ProgramCarrier[] = ["twitch", "youtube", "kick"];

/**
 * ⭐ A program's PUBLIC facts (stream arrival D14) — what the front page and
 * `program show` read. `feeds` are bare channel strings in the form the
 * embed uses (a Twitch login, a Kick slug, a YouTube `UC…` id), and only
 * ever ones somebody proved were theirs. `live` is whether the program's
 * runner is on the air with it now.
 */
export interface ProgramListing {
  /** The short name — what a link names, and what the client sends back. */
  name: string;
  title: string;
  ownerName?: string;
  live: boolean;
  feeds: Partial<Record<ProgramCarrier, string>>;
  /**
   * The weekly slot in words, in the host's zone (`Saturdays at 10:00
   * America/Los_Angeles`, with `, back on <date>` during a break) — for
   * `program about`. Absent when no slot is set.
   */
  schedule?: string;
  /**
   * ⭐ The next show, epoch ms — DERIVED from the slot (front-page-sources
   * D19). The calendar and the offline tile both format this one value, in
   * the visitor's own zone, so they cannot disagree. Absent with no slot.
   */
  nextShowAt?: number;
}

/**
 * ⭐ A public face on the front page (front-page-sources D11): the show's
 * host line carries the Compact character's NAME only; the masthead also
 * carries the seat, `acting` while it rests on the founder default, and the
 * avatar. A standalone frozen row: it has no field for an email, a handle
 * or a playerId, so no credential can reach a visitor.
 */
export interface FrontHost {
  name: string;
  /** The seat's display name (the masthead only). */
  seat?: string;
  /** True while that seat rests on the founder default (no hand-off). */
  acting?: boolean;
  /** The character's own avatar image, a media key (the client resolves it). */
  avatar?: string;
}

/** The front page's show: a program's public listing plus its host line. */
export interface FrontShow extends ProgramListing {
  /** Absent when the program's account has no character to name. */
  host?: FrontHost;
}

/**
 * The footer's operator-set links (front-page-sources D29) — each present
 * only when its `front.*` setting holds an `https:` URL.
 */
export interface FrontLinks {
  discord?: string;
  publicRecord?: string;
}

/**
 * ⭐ One employer hanging off a guild box (hiring D15): the employer's
 * name, its seat's noun, how many of its seats are filled (the durable
 * appointed record — a holder signed out still fills one) of how many,
 * the seat's own one-line `label`, and whether it is paid. Counts and
 * authored words only — no field a person's name could ride in.
 */
export interface FrontEmployer {
  name: string;
  seat: string;
  filled: number;
  /** The seat's `headcount`; absent when it authors none. */
  of?: number;
  /** The seat's authored `summary` — what it does, *keeps the peace*; absent when it has none. */
  line?: string;
  /** Whether the seat pays — a wage, or any compensation basis (a rate agreed on hire). */
  paid: boolean;
}

/**
 * ⭐ A guild with an ad open to apply (hiring D15): its name, its own
 * one-line `description`, its member count (signed-out members included),
 * whether membership is paid, the ad's document path, and the employers
 * whose seats hire from it (both rows agreeing).
 */
export interface FrontGuild {
  name: string;
  /** The guild row's authored `description`; absent when it has none. */
  description?: string;
  members: number;
  /** *membership is paid* (true) or *membership is unpaid*. */
  paid: boolean;
  /** The ad's document path — the link's `?ad=`. */
  ad: string;
  employers: FrontEmployer[];
}

/**
 * ⭐ The front page's hiring block (hiring D15, front-page-slate § 4b): a
 * box per guild with an ad open to apply.
 * A projection, stored nowhere: counts, authored words, titles and
 * document paths — never a person's name, an answer or an application
 * number.
 */
export interface FrontHiring {
  guilds: FrontGuild[];
}

/**
 * The anonymous front-page read, `GET /api/front` (stream arrival D14,
 * front-page-sources D28). ⭐ **Every slice is independently absent**: a
 * read that throws or overruns its budget drops its own slice and the
 * rest still answer, and an empty slice is simply not sent — the page
 * renders a block only from rows it was given.
 *
 * - `show` — the featured (or linked) program, with its host line.
 * - `events` — *Coming up* (front-page D26): the calendars' rows still ahead,
 *   soonest first, then the undated row; at most six — the page shows five,
 *   and a sixth only proves *The full calendar*.
 * - `links` — the footer's set links.
 */
export interface FrontResponse {
  /** The front page's masthead: the Prime Minister's seat holder, *Acting* on the founder default. */
  masthead?: FrontHost;
  show?: FrontShow;
  events?: FrontEvent[];
  links?: FrontLinks;
  /** Make's hiring block (hiring D15) — absent when no ad is open. */
  hiring?: FrontHiring;
  /**
   * ⭐ People inside right now (front-page D21): every live connection —
   * never memoized. Absent when unread (neither line is shown); `0` → the page
   * names the next broadcast instead.
   */
  inside?: number;
  /** Play's goods and gigs (front-page D81) — absent when neither has anything open. */
  play?: FrontPlay;
  /** Fund's figures (front-page D20, D24) — absent when unread. */
  fund?: FrontFund;
}

/** One open order on Play (front-page D18, D81): *Ale, a keg · Dave's Bar · 33z*. */
export interface FrontPlayGood {
  /** The category, then the pieces in words: `Ale, a keg`. */
  words: string;
  /** The house buying it — a house's public name only: `Dave's Bar`. */
  buyer: string;
  /** What it pays, whole zorkmids. */
  pay: number;
}

/**
 * One gig on Play: a house's open courier run as posted (front-page D83) —
 * *Courier: whatever needs stocking, from Market Street · Dave's Bar
 * · 3z* — or an open paid seat (D81): *Shop hand · the testbed chandlery · 3
 * zorkmids a game-hour*.
 */
export interface FrontPlayGig {
  /** The run's posted title, or the seat in words: `Shop hand`. */
  words: string;
  /** The house posting it or hiring — a house's public name only. */
  house: string;
  /** A run's reward as a fixed sum (`3z`), or the seat's own pay phrase: `1 zorkmid a game-hour`, `the rate is agreed when you're hired`. */
  pay: string;
}

/** One of Play's two lists, as a read answers it: the top few rows and how many there are. */
export interface FrontPlayList<T> {
  rows: T[];
  total: number;
}

/**
 * ⭐ Play's block (front-page D81 — *goods and gigs, any house*): the open
 * supply orders every house has posted and the open paid seats every house
 * is hiring for, each highest pay first. Words, a house's public name and
 * pay only — no claimant, no person, no path, no id. Absent when both are
 * empty.
 */
export interface FrontPlay {
  /** At most three open orders; empty when none. */
  goods: FrontPlayGood[];
  /** At most three gigs — the open courier runs, then the open paid seats; empty when none. */
  gigs: FrontPlayGig[];
  /** How many goods and gigs are open in all (`goods` and `gigs` show at most three each). */
  total: number;
}

/**
 * ⭐ Fund's figures (front-page D20, D24): the shown month's running costs
 * against support from others (absent until the books hold one),
 * and the Fund standing no account has claimed yet — a bare number, whole
 * units, `0` when nothing is unclaimed, absent while the ledger is not read (the owner wants people to see it rise).
 */
export interface FrontFund {
  costs?: FrontFundCosts;
  unclaimed?: number;
}

/** A policy page (front-page D27): `docs/policies/<file>.md`, as MML. */
export interface FrontPolicy {
  name: "terms" | "privacy";
  /** The page, as MML (long-form markdown converted on the server). */
  body: string;
}

/**
 * ⭐ Fund's running costs (front-page D24): the Compact's books — once any
 * month is booked, the latest booked month's expenses; until then, the
 * current month's estimate — against the support from other people that
 * month. Dollars in cents; never who paid. Absent (null at the read) when
 * the books hold neither.
 */
export interface FrontFundCosts {
  /** The month, `YYYY-MM` (UTC). */
  month: string;
  /** The month's running costs: booked expenses, or the estimate. */
  costsCents: number;
  /** Support from other people that month (`Income:Support:*`). */
  supportCents: number;
  /** True while the costs are the estimate (the month is not booked). */
  estimated: boolean;
}

/**
 * The running build's identity — null when there is no build
 * to name (no checkout, no image stamp). Rides the overlay's show and the
 * front door's `/auth/status`.
 */
export interface StreamBuild {
  /** The commit's full sha. */
  sha: string;
  /** The commit's committer date, ISO-8601. */
  at: string;
  /** The version in its short form: `2026.51 · alpha`. */
  version: string;
}

/**
 * ⭐ The running build and any scheduled reboot, the same for every session:
 * `BuildSource`'s answer — its snapshot rides
 * `connection-established.build`, a change replaces key `build` whole.
 */
export interface BuildState {
  /** The running build, or null when there is none to name. */
  build: StreamBuild | null;
  /** The scheduled reboot: when (epoch ms) and why (empty when no reason was given). */
  reboot: { at: number; reason: string } | null;
  /**
   * The world is stopping: since when (epoch ms, the countdown's zero) and
   * the measured estimate of the reboot (ms), or null when no reboot has
   * been measured. Past twice the estimate the client says it is taking
   * longer than usual.
   */
  rebooting: { since: number; estimateMs: number | null } | null;
  /**
   * The client build the box serves (`dist/build.json`'s
   * `sha`), or absent when the box serves no stamped bundle. A client
   * whose own bundle (`VITE_BUILD_SHA`) differs offers a refresh once,
   * and after a reboot refreshes itself.
   */
  client?: string;
}

/**
 * ⭐ The whole show on a broadcast feed (broadcast-ready D5): the
 * streamer's own half plus the world facts the feed adds — the player
 * count, the build stamp, the panel rows, the court's contested cases and
 * the polls this overlay shows (court D11).
 */
export interface StreamShow extends StreamShowCore {
  playersOnline: number;
  build: StreamBuild | null;
  panels: StreamPanelRow[];
  /** The Court Day panel's cases — null when nothing is contested (the panel is absent). */
  court: StreamCourtDay | null;
  /** The open polls THIS overlay shows (G5) — empty when none. */
  polls: StreamPoll[];
  /** The goal metrics read for this overlay (broadcast D8); absent until read. */
  metrics?: StreamMetrics;
}

/**
 * Server→broadcast push of the whole {@link StreamShow} for the streamer
 * whose token opened the socket. Re-sent whole on every change.
 */
export interface StreamStateEnvelope {
  type: "stream-state";
  frameId: number;
  state: StreamShow;
}

/**
 * Server→broadcast push of a stream event, by `kind`: a crawl pass (to the
 * one socket that asked) or an alert (to the streamer it plays for).
 */
export type StreamEventEnvelope =
  | StreamCrawlEnvelope
  | StreamAlertEnvelope;

/**
 * Where a crawl line came from (broadcast D6), in the order a pass carries
 * them: the streamer's own and preset lines lead, the door closes.
 */
export type StreamCrawlSource =
  | "own"
  | "preset"
  | "arrivals"
  | "people"
  | "follows"
  | "work"
  | "court"
  | "polls"
  | "verdict"
  | "office"
  | "floor"
  | "terms"
  | "door";

export const STREAM_CRAWL_SOURCES: readonly StreamCrawlSource[] = [
  "own",
  "preset",
  "arrivals",
  "people",
  "follows",
  "work",
  "court",
  "polls",
  "verdict",
  "office",
  "floor",
  "terms",
  "door",
];

/** One line of the crawl, worded by the server. */
export interface StreamCrawlLine {
  source: StreamCrawlSource;
  text: string;
}

/**
 * ⭐ One pass of the crawl (broadcast D6), chosen and aged by the server
 * and sent to the ONE socket that asked (`crawl-next`).
 */
export interface StreamCrawlEnvelope {
  type: "stream-event";
  frameId: number;
  kind: "crawl";
  lines: StreamCrawlLine[];
}

/** The kinds of alert (broadcast — the names). A resub is `sub` with `months`. */
export type StreamAlertKind =
  | "sub"
  | "gift"
  | "bits"
  | "raid"
  | "member"
  | "superchat"
  | "arrival"
  | "verdict"
  | "tip";

export const STREAM_ALERT_KINDS: readonly StreamAlertKind[] = [
  "sub",
  "gift",
  "bits",
  "raid",
  "member",
  "superchat",
  "arrival",
  "verdict",
  "tip",
];

/** Whose mark an alert carries, by the act's job (go-live § 3.10). */
export type StreamAlertBrand = "saxonberg" | "panteras-box" | "bobalu";

export const STREAM_ALERT_BRANDS: readonly StreamAlertBrand[] = [
  "saxonberg",
  "panteras-box",
  "bobalu",
];

/**
 * How an alert takes the lower third: the seal stamps in, the hex opens,
 * either on a coin (money), or the nameplate slides out (a raid).
 */
export type StreamAlertAnimation = "seal" | "hex" | "seal-coin" | "hex-coin" | "nameplate";

export const STREAM_ALERT_ANIMATIONS: readonly StreamAlertAnimation[] = [
  "seal",
  "hex",
  "seal-coin",
  "hex-coin",
  "nameplate",
];

/**
 * ⭐ One alert, worded by the server from its preset (broadcast D9) and
 * queued by the overlay: played in order, one at a time, over the rotation.
 */
export interface StreamAlert {
  /** Unique per alert — the overlay's queue key. */
  id: string;
  alert: StreamAlertKind;
  brand: StreamAlertBrand;
  animation: StreamAlertAnimation;
  /** Whether the supporter's account is linked (the full alert, not the door). */
  linked: boolean;
  /** The words, already rendered — *Rehearsal* where the name goes on a rehearsal. */
  words: string;
  /** The sound's media key (`sound/gavel.ogg`). */
  sound: string;
  /** A burst's per-gift sound (a gift stamps once per gift, then the flourish). */
  each?: string;
  /** Gifts in a burst, or a raid's viewers. */
  count?: number;
  /** How long the alert holds the lower third. */
  seconds: number;
  rehearsal: boolean;
}

/** Server→broadcast: one alert, to the streamer it plays for and nobody else. */
export interface StreamAlertEnvelope extends StreamAlert {
  type: "stream-event";
  frameId: number;
  kind: "alert";
}

/**
 * What the overlay knows of OBS (broadcast D3), read over obs-websocket on
 * the streamer's machine. `recordMs`/`streamMs` are how far into the
 * recording / the stream OBS was when the report was made; null when not
 * recording / not streaming.
 */
export interface ObsStatus {
  recording: boolean;
  recordMs: number | null;
  streaming: boolean;
  streamMs: number | null;
}

/** Overlay→server: Rodney's OBS report (D4) — at open, on change and every 10 s. */
export interface ObsStatusMessage extends ObsStatus {
  type: "obs-status";
}

/** Overlay→server: ask for the crawl's next pass (D4, D6). */
export interface CrawlNextMessage {
  type: "crawl-next";
}

/**
 * Server→control-socket echo of one `stream …` command a control token
 * ran (pblive's Stream Deck): ✓ or ⚠ with a reason word.
 */
export interface ControlResultEnvelope {
  type: "control-result";
  frameId: number;
  command: string;
  ok: boolean;
  reason?: string;
}

/**
 * Server→broadcast push of one relay-chat line from the overlay owner's
 * OWN active stream (Twitch or YouTube, unified + provenance-tagged),
 * forwarded onto the `service:broadcast` overlay feed while live. Filtered
 * server-side to the `OVERLAY_*`-configured channels — a viewer tuning a
 * DIFFERENT channel never reaches this envelope. Escaped plain text,
 * never MML (untrusted external input). The overlay *render* lives in the
 * sibling `pbox-stream` repo; this is the wire contract it consumes.
 */
export interface RelayChatEnvelope {
  type: 'relay-chat';
  frameId: number;
  service: 'twitch' | 'youtube' | 'kick';
  channelHandle: string;
  speaker: RelaySpeaker;
  text: string;
  /** The line's platform id (`twitch:<message id>`) — a later `line-retracted` names it. */
  relayId?: string;
}

/**
 * ⭐ A line's **body changed** (moderation-go-live D13, D24; forums D18):
 * a moderator's `delete`, its author's `chat delete` or `chat edit`, a
 * `chat pin` marking it — or the platform's own delete of a relayed line.
 * (The name is narrower than the job: forums C6.) A game line's
 * retraction (`commandId`) goes only to the screens of the players who hold
 * it; a relayed line's (`relayId`) to the screens tuned to its channel and
 * that channel's own overlays. A surface replaces each line it holds whose
 * `meta.commandId` (or relay id) matches with `body` — the line is
 * replaced, never silently removed. The record layer and the
 * channel history are rewritten the same way, so a reconnect's backfill
 * already carries the replacement.
 */
export interface LineRetractedEnvelope {
  type: 'line-retracted';
  frameId: number;
  /** The command that composed the line — a game line. */
  commandId?: string;
  /** The platform's id for a relayed line. */
  relayId?: string;
  /** What the line now reads — *removed by a moderator*, *retracted by its author*, or this holder's copy edited. MML. */
  body: string;
}

export type Envelope =
  | DispatchResponseEnvelope
  | ActivityUpdateEnvelope
  | PromptEnvelope
  | SubscriptionResultEnvelope
  | SubscriptionDeltaEnvelope
  | SubscriptionErrorEnvelope
  | MqlQueryResultEnvelope
  | MqlQueryErrorEnvelope
  | ReactionDeltaEnvelope
  | ReactionExpandResultEnvelope
  | AffordanceResultEnvelope
  | AffordanceErrorEnvelope
  | WikiExcerptResultEnvelope
  | PersonTipResultEnvelope
  | ChatHistoryResultEnvelope
  | LocalityFactsResultEnvelope
  | DraftResultEnvelope
  | PreviewResultEnvelope
  | ComposeSuggestResultEnvelope
  | StreamStateEnvelope
  | StreamEventEnvelope
  | ControlResultEnvelope
  | RelayChatEnvelope
  | CardOpenedEnvelope
  | CardTouchedEnvelope
  | CardClosedEnvelope
  | CardPinnedEnvelope
  | CardArrangedEnvelope
  | LineRetractedEnvelope;

/**
 * Envelope shape pre-`frameId`-stamp. Producers build this; the
 * delivery layer stamps `frameId` per-Interactive at send-time.
 */
export type EnvelopeTemplate =
  | Omit<DispatchResponseEnvelope, 'frameId'>
  | Omit<ActivityUpdateEnvelope, 'frameId'>
  | Omit<PromptEnvelope, 'frameId'>
  | Omit<SubscriptionResultEnvelope, 'frameId'>
  | Omit<SubscriptionDeltaEnvelope, 'frameId'>
  | Omit<SubscriptionErrorEnvelope, 'frameId'>
  | Omit<MqlQueryResultEnvelope, 'frameId'>
  | Omit<MqlQueryErrorEnvelope, 'frameId'>
  | Omit<ReactionDeltaEnvelope, 'frameId'>
  | Omit<ReactionExpandResultEnvelope, 'frameId'>
  | Omit<AffordanceResultEnvelope, 'frameId'>
  | Omit<AffordanceErrorEnvelope, 'frameId'>
  | Omit<WikiExcerptResultEnvelope, 'frameId'>
  | Omit<PersonTipResultEnvelope, 'frameId'>
  | Omit<ChatHistoryResultEnvelope, 'frameId'>
  | Omit<LocalityFactsResultEnvelope, 'frameId'>
  | Omit<DraftResultEnvelope, 'frameId'>
  | Omit<PreviewResultEnvelope, 'frameId'>
  | Omit<ComposeSuggestResultEnvelope, 'frameId'>
  | Omit<StreamStateEnvelope, 'frameId'>
  | Omit<StreamCrawlEnvelope, 'frameId'>
  | Omit<StreamAlertEnvelope, 'frameId'>
  | Omit<ControlResultEnvelope, 'frameId'>
  | Omit<RelayChatEnvelope, 'frameId'>
  | Omit<CardOpenedEnvelope, 'frameId'>
  | Omit<CardTouchedEnvelope, 'frameId'>
  | Omit<CardClosedEnvelope, 'frameId'>
  | Omit<CardPinnedEnvelope, 'frameId'>
  | Omit<CardArrangedEnvelope, 'frameId'>
  | Omit<LineRetractedEnvelope, 'frameId'>;

// ============================================================================
// Identity Types (Persistent Objects)
// ============================================================================

/**
 * Pronouns enum for gendered references.
 */
export enum Pronouns {
  He = 'he',
  She = 'she',
  They = 'they',
  It = 'it',
}

/**
 * Human-readable display label for each pronoun value (the enum holds
 * the canonical short value; the full "subject/object" form shown in UI
 * can't be derived from it, so it's colocated here with the enum it
 * labels). Keyed by `Pronouns` value.
 */
export const PRONOUN_LABELS: Record<Pronouns, string> = {
  [Pronouns.They]: 'they/them',
  [Pronouns.She]: 'she/her',
  [Pronouns.He]: 'he/him',
  [Pronouns.It]: 'it/its',
};

/**
 * User account (persistent). It holds no provider keys: every outside
 * account behind it is an `account_links` row that names it (account
 * links, standing plan D31).
 */
export interface User {
  /** MongoDB ObjectId */
  _id?: string;
  /** Account creation timestamp */
  createdAt: Date;
  /** Last updated timestamp */
  updatedAt: Date;
}

/**
 * Categories for `AlternateName.kind` — see NamedMixin.
 */
export type NameKind =
  | 'nickname'
  | 'title'
  | 'credential'
  | 'middle'
  | 'maiden'
  | 'alias';

export interface AlternateName {
  kind: NameKind;
  value: string;
}

// ============================================================================
// Authentication Types
// ============================================================================

/**
 * The sites a person may SIGN IN through — each a bespoke strategy, and
 * each also linkable. Every other linkable site (YouTube, GitLab) is a
 * `provider` document's key, never a value here: a link names its site by
 * that key (account links, standing plan D32).
 */
export type AuthProvider = 'google' | 'twitch' | 'kick';

/**
 * One outside account linked to the signed-in account, as the account page
 * lists it (`/auth/status`'s `links`): the site's key and the handle the
 * site knows the account by.
 */
export interface AccountLinkSummary {
  provider: string;
  handle: string;
}

/**
 * The identity a GENERIC OAuth strategy reads off a `provider` row's
 * userinfo endpoint (GitLab first): the stable id, the handle, the names,
 * the verified emails, and the grant. The bespoke strategies' profiles
 * (Google, Twitch, Kick) are read into the same link fields by the auth
 * spine.
 */
export interface PassportLinkIdentity {
  id: string;
  handle: string;
  displayName: string;
  profileUrl?: string;
  avatarUrl?: string;
  /** Addresses the site says are verified. */
  emails: string[];
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scopes: string[];
}

/**
 * Session user data stored in express-session.
 */
export interface SessionUser {
  /** User ID from database */
  id: string;
  /**
   * Which provider authenticated *this* session. Reserved for
   * downstream name-refraction; unused by char-gen this build.
   */
  authProvider?: AuthProvider;
}

/**
 * Normalized Twitch identity the verify callback produces from the
 * Helix `/users` fetch, parallel to {@link PassportGoogleProfile}. The
 * OAuth tokens ride alongside on a {@link PassportTwitchProfileWithTokens}
 * before reaching the find-or-create path.
 */
export interface PassportTwitchProfile {
  id: string;
  login: string;
  displayName: string;
  email?: string;
  _json: Record<string, unknown>;
}

/**
 * {@link PassportTwitchProfile} plus the OAuth credentials harvested in
 * the verify callback. This is what the find-or-create / link paths
 * persist into the account's Twitch link.
 */
export interface PassportTwitchProfileWithTokens extends PassportTwitchProfile {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scopes: string[];
}

/**
 * Normalized Kick identity the verify callback produces from the
 * `/public/v1/users` (+ owner-channel) fetch, parallel to
 * {@link PassportTwitchProfile}. `slug`/`broadcasterUserId` are empty
 * when the account has no channel.
 */
export interface PassportKickProfile {
  id: string;
  slug: string;
  displayName: string;
  email?: string;
  broadcasterUserId: string;
  _json: Record<string, unknown>;
}

/**
 * {@link PassportKickProfile} plus the OAuth credentials harvested in
 * the verify callback — what the find-or-create / link paths persist
 * into the account's Kick link.
 */
export interface PassportKickProfileWithTokens extends PassportKickProfile {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scopes: string[];
}

/**
 * Passport user profile from Google OAuth.
 */
export interface PassportGoogleProfile {
  id: string;
  displayName: string;
  name?: {
    familyName?: string;
    givenName?: string;
  };
  emails?: Array<{
    value: string;
    verified?: boolean;
  }>;
  photos?: Array<{
    value: string;
  }>;
  provider: string;
  _raw: string;
  _json: Record<string, unknown>;
}

// ============================================================================
// Connection Types (Runtime)
// ============================================================================

/**
 * Interactive connection state (runtime only, not persisted).
 * Represents an active WebSocket connection.
 */
export interface InteractiveData {
  /** Runtime ID (nanoid) */
  stuffId: string;
  /** Socket ID for this connection */
  socketId: string;
  /** Session ID */
  sessionId: string;
  /** User ID */
  userId: string;
  /** Player ID */
  playerId: string;
  /** Connection timestamp */
  connectedAt: Date;
}

/**
 * Wire-safe descriptor for an authored message topic. The
 * `TopicCatalogue` snapshot ships an array of these on session-
 * establish; the client mirrors the same three-tier resolution
 * (cache hit → family-inherited → derived default) the server uses
 * so a frame on a previously-unknown topic still resolves to a
 * populated descriptor.
 */
export interface TopicDescriptor {
  /** Dotted topic path (e.g. `'world.speech.say'`). */
  topic: string;
  /** Dotted family prefix (e.g. `'world.speech'`); `''` at root. */
  family: string;
  /** Friendly display label. */
  label: string;
  /** Authored prose description. */
  description: string;
  /** Who the frame is aimed at — drives badging and notification. */
  address: TopicAddress;
  /** Whose voice it is — drives gutter color. */
  actor: TopicActor;
  /** How much it matters — drives default filter levels. */
  weight: TopicWeight;
  /** Which surface it belongs to. */
  audience: TopicAudience;
  /** Keep in scrollback and transcripts, or let it age out. */
  durable: boolean;
  /** Whether affordances in this frame survive the frame aging. */
  affordance: TopicAffordance;
}

/**
 * ⭐ **The facets — five cross-cutting answers the client used to have
 * to guess.**
 *
 * The dotted topic tree expresses exactly one hierarchy, so anything
 * that cuts across it — *everything addressed to me*, *everything that
 * matters* — had to become a client-side lookup table keyed on ~90
 * topic strings, drifting silently from the seeds every time a topic
 * was added. These five fields put those answers in the data, where
 * they are authored once and shipped on the existing
 * `topicCatalogue` snapshot.
 *
 * The tree still does the job facets cannot: muting a *subtree*
 * ("everything about the air in here") is a prefix operation. Both
 * halves are needed; neither replaces the other.
 */

/**
 * Who a frame is aimed at. `direct` earns a push notification;
 * `ambient` never does.
 */
export type TopicAddress = 'direct' | 'personal' | 'ambient' | 'broadcast';

/**
 * Whose voice a frame speaks in. Replaces color-by-family, which
 * encoded which subsystem emitted the frame rather than who is
 * talking.
 */
export type TopicActor = 'self' | 'person' | 'world' | 'system';

/**
 * How much a frame matters. Turns "quiet mode" into one rule —
 * `weight ≤ activity` — instead of a list of sixty topic paths.
 */
export type TopicWeight =
  | 'consequence'
  | 'activity'
  | 'chatter'
  | 'diagnostic';

/** Which surface a frame belongs to. */
export type TopicAudience = 'player' | 'author' | 'all';

/**
 * Whether the affordances inside a frame stay usable as the frame ages
 * in scrollback.
 *
 * Without this the client cannot tell a live link from a dead one, so
 * every affordance in history looks equally clickable — a door tagged
 * `unlock` ten minutes ago is a lie the UI tells confidently. `decays`
 * is the floor because a wrongly-`permanent` affordance is exactly that
 * lie, while a wrongly-`decays` one only costs a re-resolve.
 */
export type TopicAffordance =
  /** Still valid; re-resolve on use and expect it to work. */
  | 'live'
  /** Was valid when emitted; gray it once the frame is not current. */
  | 'decays'
  /** Never goes stale — a wiki link, a press archive entry. */
  | 'permanent';

/**
 * ⭐ **The seven topic roots — a closed set.**
 *
 * The tree carries *subject matter* and nothing else; every
 * cross-cutting axis (who it is aimed at, whose voice, how much it
 * matters, which surface) lives in the facets above. That is why seven
 * roots suffice where the pre-facet vocabulary needed eighty-nine
 * paths: it was five facets flattened into a string.
 *
 * ⚠ **Content packs may add leaves, never roots.** A pack-minted root
 * would mean a player's mute of `sense` no longer catches everything
 * sense-shaped, and subtree-mute integrity is the entire reason this is
 * a tree instead of flat tags. Enforced at install time by pack
 * reconcile and at build time by `pnpm lint:topics`.
 *
 * Exported from `@saxonberg/types` for the same reason as
 * {@link LAYOUT_NAMES}: the server's gate and the client's filter
 * surface must never drift.
 */
export type TopicRoot =
  /** Words from a person. */
  | 'speech'
  /** Something was done — by a person or by the world. */
  | 'act'
  /** The world reaching your senses, solicited or not. */
  | 'sense'
  /** Your own person — body, standing, holdings, affiliations. */
  | 'self'
  /** Authored durable content. */
  | 'publication'
  /** The client↔server relationship. */
  | 'shell'
  /** The connection itself. */
  | 'session';

/** Every {@link TopicRoot}. `lint:topics` and pack reconcile both
 *  validate against this; nothing may emit outside it. */
export const TOPIC_ROOTS: readonly TopicRoot[] = [
  'speech',
  'act',
  'sense',
  'self',
  'publication',
  'shell',
  'session',
];

/**
 * Shape of a single console tab in the cockpit's tabbed terminal.
 * Wire transport is `Record<string, unknown>` inside `clientState`;
 * this type keeps client + server aligned on the structure.
 */
export interface ConsoleTab {
  name: string;
  /** Leaf topic strings the tab suppresses. */
  muted: string[];
  /**
   * ⭐⭐ The tab's standing **facet predicate** — its filter set.
   *
   * A tab IS a saved filter set, which is why this upgraded the
   * existing primitive rather than adding a third. `muted` stays
   * beside it and neither replaces the other: facets fix cross-cutting
   * questions (*everything that matters*), and only the topic TREE
   * fixes subtree mutes (*everything about the air in here*), which is
   * a prefix operation no facet can express.
   */
  facets?: FacetFilter;
}

/**
 * ⭐ A standing predicate over topic FACETS.
 *
 * **Within an axis, OR; across axes, AND; an absent axis means any.**
 * That is the whole grammar, and it is enough: *"quiet"* is
 * `weight: ['consequence','activity']` — **one rule**, where the same
 * filter as topic strings is a list of sixty paths that drifts every
 * time a topic is added, silently.
 *
 * This is the payoff the S2 facet taxonomy was built for. The facet
 * names here are the shipped ones, verified against the corpus rather
 * than taken from the reference art (which predates it) — they agree.
 */
export interface FacetFilter {
  address?: TopicAddress[];
  actor?: TopicActor[];
  weight?: TopicWeight[];
  /**
   * Topic-prefix ALLOWLIST — `['speech.channel']` passes
   * `speech.channel` and anything under it.
   *
   * ⚠⚠ **Facets cannot express every filter worth having, and the
   * `Aether` preset is the proof.** *Talking out loud in a room* and
   * *talking on a channel* carry **identical facets** — both
   * `address: broadcast, actor: person` — so no combination of the
   * three axes separates the room from the network. A preset that
   * means "the electronic layer" has to name topics.
   *
   * This is the include direction of the tree half the model already
   * had: `ConsoleTab.muted` is the same operation pointed the other
   * way. Facets stay the default because they do not drift when a
   * topic is added; this is for the cases where the facet space is
   * genuinely not fine-grained enough.
   */
  topics?: string[];
}

/**
 * A named view — a predicate over the frame buffer, with a label.
 *
 * ⚠⚠ **There is no such thing as a "preset" here, and that is the
 * point.** `DEFAULT_VIEWS` below is the set a player STARTS with;
 * the moment it is seeded into `console.tabs` it is ordinary player
 * data, editable and deletable like anything they compose themselves.
 * A shipped view the player could not touch, sitting in the same strip
 * as one they could, is two mechanisms wearing one costume — which is
 * exactly how it was reported: *"'forge watch' I can edit but aether
 * and diag I can't? I thought a filter was a filter."*
 */
export interface ViewDefinition {
  name: string;
  filter: FacetFilter;
  /** One line saying what it does, shown beside the chip. */
  note: string;
}

/**
 * The four presets.
 *
 * ⚠ Exported from here so the panel and any future server-side reader
 * (a `filter` verb) cannot drift — the `DEFAULT_SHELF` precedent.
 */
export const DEFAULT_VIEWS: readonly ViewDefinition[] = [
  {
    name: 'Chat',
    /*
     * ⚠ Topics, not facets, and not by choice — see `FacetFilter.topics`.
     * `speech.vocal` is facet-identical to `speech.channel`, so a facet
     * rule for "the electronic layer" would drag the room in with it,
     * which is the exact opposite of what the word means.
     *
     * `speech.relay` is in because stream chat forwarded into the world
     * is chat: it arrives over the network and nobody in the room hears
     * it.
     */
    filter: { topics: ['speech.comms', 'speech.channel', 'speech.relay'] },
    note: 'dms and chat — what reaches you over the network',
  },
];

/**
 * The unfiltered view, and it is **not** one of the above.
 *
 * ⚠⚠ `All` is the ABSENCE of a filter, not a filter that happens to
 * pass everything — which is why it is locked rather than merely
 * privileged. There is nothing in it to edit (the predicate is empty by
 * definition), and it is what guarantees the player can always get back
 * to seeing everything, so there is nothing to delete either.
 *
 * It is therefore not stored in `console.tabs` at all. A locked ROW in
 * a list of editable rows would be a special case; a structural first
 * entry that is simply a different thing is not.
 */
export const ALL_VIEW = 'All';

// ============================================================================
// Feed routing — one stream, several destinations
// ============================================================================

/**
 * Where a frame can land.
 *
 * A closed set, exported so the server's evaluator and the client's tab
 * strip cannot drift — the `TOPIC_ROOTS` precedent. A fifth destination
 * is a deliberate edit here, not something a rule can invent.
 */
export type FeedDestination =
  | 'world'
  | 'attention'
  | 'channels'
  | 'diagnostics';

export const FEED_DESTINATIONS: readonly FeedDestination[] = [
  'world',
  'attention',
  'channels',
  'diagnostics',
];

/**
 * What a rule does once it matches.
 *
 * - `move` — routes here and **stops**; later rules never see the frame.
 * - `copy` — routes here and **keeps going**, which is how a tell
 *   reaches Attention *and* still lands in World.
 */
export type FeedDisposition = 'move' | 'copy';

/**
 * ⭐ **A predicate over the frame's FACETS, not over topic strings.**
 *
 * This is why the S2 facet work exists. `weight = diagnostic` is one
 * rule; the same rule expressed as topic paths is a list of sixty that
 * drifts every time a topic is added, and the drift is silent.
 *
 * Every field present must match (AND). `topic` is the one tree
 * operation — an exact leaf, or a `*`-suffixed prefix, because subtree
 * containment is what the tree is FOR and no facet can express it.
 *
 * An empty predicate matches everything: that is the catch-all.
 */
export interface FeedPredicate {
  address?: TopicAddress;
  actor?: TopicActor;
  weight?: TopicWeight;
  /** `'speech.channel'` or `'speech.*'`. */
  topic?: string;
}

/** One ordered routing rule. */
export interface RoutingRule {
  when: FeedPredicate;
  to: FeedDestination;
  disposition: FeedDisposition;
}

/**
 * ⚠⚠ **The last rule is a catch-all and cannot be deleted.**
 *
 * Every frame must land somewhere. Without one, a mistyped predicate
 * silently drops output — and *in a world where a frame can be "you are
 * on fire", a lost message is not a cosmetic bug.* The client states
 * that reason where the rule is, rather than in a doc nobody reading
 * the table will open.
 *
 * It is appended by the evaluator rather than stored, so it cannot be
 * edited away by writing the clientState key directly.
 */
export const CATCH_ALL_RULE: RoutingRule = {
  when: {},
  to: 'world',
  disposition: 'move',
};

/**
 * The routing table a player starts with.
 *
 * ⚠⚠ **Copy-to-Attention ships ON.** On a desktop it is a convenience —
 * the frame is visible in World anyway. On a phone World may not be the
 * feed you are looking at, so it stops being a convenience and becomes
 * the safety net; turning it off has to state what it costs.
 */
export const DEFAULT_ROUTING: readonly RoutingRule[] = [
  { when: { weight: 'diagnostic' }, to: 'diagnostics', disposition: 'move' },
  { when: { topic: 'speech.channel' }, to: 'channels', disposition: 'move' },
  { when: { address: 'direct' }, to: 'attention', disposition: 'copy' },
];

/**
 * The cockpit layout vocabulary — the server-authoritative axis on the
 * `cockpit.layout` clientState key. The client holds a `layout →
 * component` registry keyed by these names and swaps the whole cockpit
 * on a `cockpit.layout` change. Both ends import this one list so the
 * `layout` verb's validator and the client registry can never drift.
 *
 *   - `world`             — the classic terminal cockpit (default).
 *   - `forum`             — the forum board view.
 *   - `livestream-viewer` — a video embed + chat/game terminals.
 *   - `streamer`          — the viewer layout minus the embed.
 *   - `builder`           — the CMS tree + editor, re-homed in-session.
 */
export type LayoutName =
  | "world"
  | "forum"
  | "livestream-viewer"
  | "streamer"
  | "builder";

/** Every {@link LayoutName}, in menu order. The `layout` verb validates
 *  against this; the client `LAYOUT_REGISTRY` is keyed by it. */
export const LAYOUT_NAMES: readonly LayoutName[] = [
  "world",
  "forum",
  "livestream-viewer",
  "streamer",
  "builder",
];

/**
 * The cockpit's **activity axis** — the front doors, answering *what am
 * I here to do*. Held server-authoritative on the `cockpit.mode`
 * clientState key and set by `cockpit mode <name>`.
 *
 * This is the axis that used to be conflated with {@link LayoutName}:
 * the five old layout values were really a mode plus that mode's
 * arrangement, flattened into one string (see
 * {@link LEGACY_LAYOUT_MIGRATION}).
 *
 * ⚠ **A mode is a view, never a gate.** Everything runnable in `explore`
 * is runnable in `build`. A mode that forbade a verb would be a
 * permission system wearing a UI costume, with its checks in the wrong
 * layer entirely. A mode owns which arrangements ship, which one you
 * land in, and which card kinds may be summoned — nothing else.
 *
 * ⚠ `govern` ships as a peer of `build` rather than a tier inside it.
 * The seeding slate writes the pair as "the Build / Govern ascent",
 * which reads as one progression; they are two values here because a
 * front door is a front door. If `govern` turns out to belong *within*
 * `build`, that is a one-line edit to this list, not a redesign —
 * flagged deliberately rather than silently resolved.
 */
export type CockpitMode =
  /** Talking to people — channels, boards, the social surface. */
  | "chat"
  /** Posting — the boards, Reddit-shaped (forums D24). */
  | "post"
  /** Living in the world — exploring it. The default. */
  | "explore"
  /** Watching a stream, as viewer or broadcaster. */
  | "watch"
  /** Making things — the content editor. */
  | "build"
  /** The offices and the polity. */
  | "govern";

/** Every {@link CockpitMode}, in menu order — the requirements' order
 *  (forums D24: Chat · Post · Explore · Watch · Build · Govern). The
 *  `cockpit mode` validator and the client's mode registry both read
 *  this one list. */
export const COCKPIT_MODES: readonly CockpitMode[] = [
  "chat",
  "post",
  "explore",
  "watch",
  "build",
  "govern",
];

/** The mode a player lands in with nothing stored. */
export const DEFAULT_COCKPIT_MODE: CockpitMode = "explore";

/**
 * The **arrangement axis** — savable card arrangements *inside* a mode.
 * These are the shipped defaults; a player composes and names their own
 * with `client-layout save <name>`, so this is a floor, not a closed
 * vocabulary. The first entry of each list is that mode's default
 * arrangement, the one you land in on entry.
 *
 * `watch` ships two because the two legacy livestream layouts are
 * genuinely different arrangements of one activity — which is exactly
 * why {@link LEGACY_LAYOUT_MIGRATION} is a mapping and not a rename.
 */
export const COCKPIT_ARRANGEMENTS: Readonly<
  Record<CockpitMode, readonly string[]>
> = {
  chat: ["default"],
  post: ["default"],
  explore: ["default"],
  watch: ["viewer", "streamer"],
  build: ["default"],
  govern: ["default"],
};

/**
 * ⭐ The cards a SHIPPED arrangement opens, keyed **(mode, arrangement)**.
 *
 * A saved arrangement carries its own `cards` (that is what `cockpit
 * layout save` records). A shipped one has no stored spec, so this is
 * what it resolves to.
 *
 * ⚠ **Keyed by mode AND arrangement, not by mode alone.** The mode-only
 * shape was left in place because "re-keying an empty map is churn";
 * filling it expires that argument — `watch` ships two arrangements
 * (`viewer`, `streamer`) and one flat list cannot express them.
 *
 * ⚠ A mode's entry need not be total over
 * {@link COCKPIT_ARRANGEMENTS}: an arrangement with no row here simply
 * opens nothing, which is what `govern` still does.
 */
const STREAM_CHAT_TERMINAL: ArrangementCard = {
  cardId: 'terminal',
  terminal: { filter: { facets: { topics: ['speech.relay'] }, label: 'Stream chat' } },
};

export const SHIPPED_ARRANGEMENT_CARDS: Readonly<
  Record<CockpitMode, Readonly<Record<string, readonly (CardId | ArrangementCard)[]>>>
> = {
  // ⭐ Chat and Post: the stage IS the page — Chat's member list is the
  // `who` card's answer, live beside the stream (forums W12b: the card
  // opened beside the dock unasked, a second copy of the list).
  chat: { default: [] },
  post: { default: [] },
  /*
   * ⭐ Explore opens the NAVIGATOR (`map`, the map slate's zone navigation
   * card) — where you are. ⚠ It does not name the room card: an
   * arrangement names a card KIND, and an inspection card is ABOUT a
   * subject the arrangement cannot know, so `applyArrangement` skips
   * subject cards on both sides. Arrival mints the room card (the `here`
   * role), an ordinary card in the gallery.
   *
   * ⭐ No row names the primary TERMINAL either: every mode has one, so
   * `openArrangement` mints it whenever none is up (client-surface D6),
   * filtered by {@link MODE_PRIMARY_FILTER}.
   */
  explore: { default: ['map'] },
  /*
   * ⭐ Watch's stream chat is a TERMINAL CARD (client-surface D6/D9): the
   * relayed chat at unit width beside the game terminal, with its own
   * bar — the shape the livestream layouts' second column always was.
   */
  watch: {
    viewer: [STREAM_CHAT_TERMINAL],
    // ⭐ The streamer's arrangement opens the stream controls card
    // (broadcast-ready D10) beside the stream chat, which hides on air.
    streamer: ['stream', STREAM_CHAT_TERMINAL],
  },
  build: { default: ['cms', 'git', 'studio'] },
  govern: { default: [] },
};

/**
 * ⭐ What each mode's primary terminal shows when the arrangement does not
 * say (client-surface D6): chat opens on the chat view; everything else
 * shows everything.
 */
export const MODE_PRIMARY_FILTER: Readonly<Record<CockpitMode, TerminalFilter>> = {
  chat: { view: 'Chat' },
  post: {},
  explore: {},
  watch: {},
  build: {},
  govern: {},
};

/**
 * Legacy `cockpit.layout` → the (mode, arrangement) pair it always
 * really meant.
 *
 * ⚠ **A mapping, not a rename.** Every player who ever ran `layout
 * builder` has that string persisted, and the read path resolves it
 * through this table. `livestream-viewer` and `streamer` are the row
 * that matters: two legacy values collapse into ONE mode carrying
 * *different* arrangements, so the collapse is lossy in the mode column
 * and only the arrangement column keeps them apart.
 */
export const LEGACY_LAYOUT_MIGRATION: Readonly<
  Record<LayoutName, { mode: CockpitMode; arrangement: string }>
> = {
  world: { mode: "explore", arrangement: "default" },
  forum: { mode: "chat", arrangement: "default" },
  "livestream-viewer": { mode: "watch", arrangement: "viewer" },
  streamer: { mode: "watch", arrangement: "streamer" },
  builder: { mode: "build", arrangement: "default" },
};

/**
 * The inverse of {@link LEGACY_LAYOUT_MIGRATION}: (mode, arrangement)
 * → the legacy {@link LayoutName} that best represents it.
 *
 * ⚠ **This is a compatibility projection, and it is meant to die.** The
 * cockpit's real axes are now mode + arrangement, but the shipped
 * client still swaps its whole frame off `cockpit.layout` keyed by
 * `LayoutName`, and repainting the client is a separate cycle. So the
 * server keeps `cockpit.layout` populated with the closest legacy name
 * while the two real axes carry the truth. When the client reads mode +
 * arrangement directly, this table and the `cockpit.layout` key go
 * together.
 *
 * Not total, and cannot be: `govern` has no legacy layout at all, and a
 * player-saved arrangement has no legacy name by construction. Both
 * fall back to the mode's first entry here — see
 * `legacyLayoutFor` on the server.
 */
export const LEGACY_LAYOUT_FOR: Readonly<
  Record<CockpitMode, Readonly<Record<string, LayoutName>>>
> = {
  chat: { default: "forum" },
  // The boards were the legacy forum layout's; Chat keeps the migration's row.
  post: { default: "forum" },
  explore: { default: "world" },
  watch: { viewer: "livestream-viewer", streamer: "streamer" },
  // No legacy layout ever meant "govern" — the builder frame is the
  // closest thing the current client can paint for it.
  build: { default: "builder" },
  govern: { default: "builder" },
};

/**
 * A saved card arrangement. `cards` is the ordered list of card kinds
 * the arrangement opens with; it is empty until the card set exists to
 * capture, which is deliberate — naming an arrangement and populating
 * it are separate acts.
 */
export interface ArrangementSpec {
  cards: ArrangementCard[];
}

/**
 * ⭐ One card of a saved arrangement (client-surface D5): which card, and
 * the shape and place the player gave it. A terminal card also records
 * its filter and input mode. Positions are units, never pixels.
 */
export interface ArrangementCard {
  cardId: string;
  size?: WidthClass;
  placed?: CardPlacement;
  minimized?: boolean;
  pinned?: boolean;
  /** A terminal card's filter, input mode, and whether it is the primary. */
  terminal?: { filter: TerminalFilter; inputMode?: string; primary?: true };
}

/**
 * Cap on a player-supplied arrangement name. These are player INPUT
 * that become keys in a persisted map and get rendered back, so they
 * are bounded at the boundary rather than trusted.
 */
export const MAX_ARRANGEMENT_NAME_LENGTH = 32;

/**
 * Cap on how many arrangements one player may save **per mode**.
 *
 * ⚠ Saving writes a player-chosen KEY into a persisted map, so without
 * a cap a player can grow their own stored document without bound. It
 * is self-inflicted rather than an attack on anyone else — which is
 * exactly why it is easy to leave uncapped and easy to regret: the cost
 * lands on storage and on every read of that document, not on the
 * player doing it.
 *
 * The number is deliberately generous. This is a guard against
 * unbounded growth, not a design statement about how many layouts a
 * person ought to want.
 */
export const MAX_SAVED_ARRANGEMENTS_PER_MODE = 32;

/**
/**
 * The per-viewer focal-embed target held as server-authoritative
 * `cockpit.watch` clientState (set by the `watch` verb, pushed to the
 * client, which renders the platform's public-player iframe). Embed-shaped:
 * a Twitch channel, a YouTube videoId or channelId (the `@handle`/`UC…`
 * durable form, rendered `live_stream?channel=<channelId>` so it tracks
 * the channel's live status across streams), or a Kick channel slug
 * (`player.kick.com/<slug>`, which renders offline channels gracefully).
 * `null` = nothing watched. Replaces the retired operator-curated
 * broadcast-source list.
 */
export type WatchTarget = (
  | { platform: "twitch"; channel: string }
  | { platform: "youtube"; videoId: string }
  | { platform: "youtube"; channelId: string }
  | { platform: "kick"; channel: string }
) & {
  /**
   * ⭐ Set when the embed is a SHARED display's — the booth TV, not the
   * viewer's own `watch`. The server writes it for every viewer who can
   * see the screen; the client renders "on <label>" around the same
   * iframe and drops the personal `watch off` hint (whoever holds the
   * remote clears it). Absent for a personal `watch`.
   */
  display?: { stuffId: string; label: string };
};

/**
 * One channel the viewer is tuned to, as the rail needs it.
 *
 * ⭐ `canPost` is a SERVER fact, not a client guess: posting outbound
 * needs a linked identity with chat authorized, and only Twitch has that
 * path this cycle. The rail's composer branches on the same flag its
 * copy describes — a live input over a read-only channel would refuse
 * after the player had typed.
 *
 * Distinct from {@link WatchTarget}, and deliberately: `watch` picks the
 * ONE focal embed, `tune` follows as many chats as you like. Conflating
 * them would make watching a stream imply reading its chat and vice
 * versa, which is not how either verb behaves.
 */
export interface TunedTarget {
  platform: "twitch" | "youtube" | "kick";
  /** The channel's display handle — what `tune off <handle>` names. */
  handle: string;
  canPost: boolean;
}

/**
 * Payload of the `system.connection.established` MessageFrame.
 * Server composes at connection-finalization; client stashes
 * `interactiveStuffId` as `selfInteractiveId` for own-echo
 * filtering downstream.
 */
export interface ConnectionEstablishedPayload {
  userId: string;
  socketId: string;
  sessionId: string;
  /** Freshly-minted Interactive's stuffId. */
  interactiveStuffId: string;
  /** The connected Avatar's stuffId — used by the renderer for
   *  self-mention / own-name highlight comparisons (mention
   *  `stuff-id="X"` matches this → self-match treatment). */
  avatarStuffId: string;
  /** ⭐ The connected character's identity path — a stamped `<mention who="…">` naming it is the own-name highlight (forums W3). */
  avatarIdentityPath?: string;
  /** ⭐ Your inbox's counts — the inbox subscription's snapshot (forums W3); absent for a guest. */
  inbox?: InboxState;
  player: {
    _id: string;
    honorific?: string;
    name: string;
    surname?: string;
    nameSuffix?: string;
    alternateNames?: AlternateName[];
    pronouns: Pronouns;
    /** Resolved portrait URL (setting → account photo → placeholder).
     *  Always present — the server resolves to at least a placeholder. */
    portraitUrl: string;
    /** True iff this is an anonymous guest avatar (throwaway, never
     *  persisted). Drives guest UI treatment; absent/false for real
     *  characters. */
    isGuest?: boolean;
  };
  /**
   * Authored topic descriptors. The client caches this snapshot for
   * the session; mid-session descriptor edits land at next login.
   * Inherited / derived shapes are NOT in the snapshot — the client
   * runs the same three-tier resolution against its cached snapshot.
   */
  topicCatalogue: TopicDescriptor[];
  /**
   * The topics whose frames denote a reactable act, as the server
   * defines them.
   *
   * Sent so the client cannot hold its own copy of the answer. It held
   * one (`REACTABLE_PREFIXES`), the S2 topic collapse moved the server
   * set underneath it, and combat frames stopped offering the
   * affordance without anything failing.
   *
   * ⚠ This STAYS on the payload while the emote catalogue moved off it
   * to `GET /api/emotes`. Four strings, and they gate whether the `＋`
   * exists at all — a client that had to fetch before it could decide
   * whether to offer anything would flash the affordance in and out.
   */
  reactableTopics: string[];
  /**
   * Client UI state persisted server-side (tabs, theme, notification
   * prefs, etc.). Dense snapshot — schema-declared keys carry their
   * stored value or their default. Keys are open enums declared by
   * `ClientStateMixin`-contributing mixins on the holder.
   */
  clientState: Record<string, unknown>;
  /**
   * The viewer's reaction render preferences — the client-honored subset
   * of the `social.react.*` settings, resolved server-side at connect.
   * The *delta-shaping* prefs (`tagGroup`, `collapseThreshold`) are
   * honored server-side in the per-recipient reaction delta and so are
   * NOT sent here; these three are pure render/transcript choices the
   * client applies. See docs/subsystems/reactions.md. Optional on the
   * wire — the client falls back to defaults when absent.
   */
  reactionPrefs?: {
    /** `social.react.intensity` — counter/train animation level. */
    intensity: 'off' | 'subtle' | 'normal' | 'vivid';
    /** `social.react.alwaysAggregate` — hide reaction prose lines (chip only). */
    alwaysAggregate: boolean;
    /** `social.react.muteChannels` — no reaction widgets on chat lines. */
    muteChannels: boolean;
  };
  /**
   * The live news-ticker window at connect time — the pins-first,
   * recency-ordered, retract/expiry-filtered slice the client seeds its
   * feed card from (consumed as a `snapshot`, exactly as `topicCatalogue`
   * is). Live deltas thereafter ride `world.press.feed` frames. Empty
   * when nothing is published.
   */
  releaseWindow: ReleaseRow[];
  /**
   * ⭐ The running build and any scheduled reboot — the
   * `BuildSource` subscription's snapshot; its changes ride
   * `subscription-delta` under `SESSION_SUBSCRIPTIONS.build`. Absent from
   * a server that predates it.
   */
  build?: BuildState;
  /**
   * ⭐⭐ **The record layer's backfill — the frames the server retained
   * for this player, oldest→newest.**
   *
   * Before this existed the client buffer was the ONLY copy of your
   * scrollback: clearing site data destroyed it and a second device
   * started empty. After it, the buffer is a **cache** over a
   * server-side rolling window.
   *
   * ⚠ **This changes the meaning of an existing behavior** rather than
   * adding one — `clearFrames` on disconnect stops being a data
   * question. The old path is deliberately left in place until the
   * backfill has been driven live.
   *
   * Absent when the store is empty or unreachable; the client renders
   * whatever arrives and never invents a frame.
   */
  frameBackfill?: StoredFrameRecord[];
}

// ============================================================================
// The record layer — what the server remembers for you
// ============================================================================

/**
 * One retained frame in a player's record.
 *
 * ⚠ **Deliberately a projection of `MessageFrame`, not the frame
 * itself.** `meta.frameId` is stamped per-Interactive at send time, so
 * the same logical frame multiplexed to two devices carries two of
 * them; storing one would make the record a statement about a socket
 * rather than about the player. `payload` is likewise absent — it is
 * per-topic structured data whose consumers are live surfaces
 * (subscriptions, rosters, feeds) that re-resolve on connect anyway,
 * and carrying it would make the highest-volume write in the system
 * unbounded in row size.
 */
export interface StoredFrameRecord {
  /** The frame's own id, as delivered. */
  id: string;
  topic: string;
  /** The MML body, verbatim — the client re-renders it unchanged. */
  body: string;
  tags?: string[];
  /** `meta.timestamp` of the delivered frame. */
  at: number;
  /**
   * The command that composed the frame (`meta.commandId`), when one did
   * — the key a moderator's `delete` retracts by, so a line removed while
   * you were away comes back from the record already replaced, and one
   * removed while you are connected is found in your buffer.
   */
  commandId?: string;
  /**
   * A relayed line's platform id (`meta.relayId`), when the frame is one —
   * what a platform delete (or ban) retracts by, the same way.
   */
  relayId?: string;
  /**
   * Per-owner monotonic order key.
   *
   * ⚠ Ordering is NOT by `at`: two frames composed in the same
   * millisecond are common (a scene fans several at once) and a
   * timestamp sort would shuffle them. `seq` is also what eviction
   * deletes on, so the window bound is one indexed range delete.
   */
  seq: number;
}

/** The corpora `recall` searches. Scope is an argument, not a verb. */
export type RecallScope = 'frames' | 'wiki' | 'forums';

/**
 * The closed scope list, exported for the same reason `TOPIC_ROOTS` is:
 * the verb's validator and any client affordance must not drift.
 */
export const RECALL_SCOPES: readonly RecallScope[] = [
  'frames',
  'wiki',
  'forums',
];

/** One `recall` hit, already shaped for display. */
export interface RecallHit {
  scope: RecallScope;
  /** What the hit is called — a topic label, a page title, a thread title. */
  title: string;
  /** The matching text, plain (never MML — `recall` output is quoted). */
  excerpt: string;
  /**
   * The command that opens the hit, when one exists. Absent for a frame
   * (scrollback has no address); present for a wiki page or a thread.
   */
  command?: string;
  /** When it happened / was last edited. */
  at?: number;
}

/**
 * Char-gen — the pre-world character-creation phase. Both payloads ride
 * as `MessageFrame.payload` on system-family topics (no new envelope
 * type): the roster on `system.charactergen.roster`, the per-step state
 * on `system.charactergen.state`. Delivered to the connected `Login`
 * (a Sensor) and read by the cockpit's char-gen layout.
 */

/**
 * How a char-gen field is rendered. The **renderer discriminator** — the
 * thing that lets the payload be a generic list instead of one option
 * array per field.
 *
 * ⭐ A new interaction is a new member here plus one client renderer.
 * Nothing about the shell, the gating or the flow changes, which is the
 * property the lineage model needs (see char-gen.md).
 *
 * - `choose-one` — pick one of `options`.
 * - `text` — free text. When the field carries a `suggestion` whose
 *   `surname` is set, the renderer shows two inputs; that shape is the
 *   one/two-input discriminator and there is deliberately no second
 *   mechanism for it.
 */
export type CharGenFieldKind = 'choose-one' | 'text';

/**
 * One settable char-gen field, as the server describes it.
 *
 * ⭐⭐ `field` is a **plain string, not a closed union** — deliberately.
 * The predecessor named every field twice (a `CharGenField` union *and*
 * a `<field>Options` array per member), so every new char-gen concept
 * was a `types` change plus a client change. The field key vocabulary
 * now lives in exactly one place: the server's `FIELDS` table, which
 * this list is projected from.
 *
 * The client must therefore render a field it does not recognize rather
 * than dropping it — an unrendered field can still gate `embody confirm`
 * through `missing`, which is a dead end the player cannot diagnose.
 */
export interface CharGenFieldState {
  /** The token the client sends as `embody <field> <value>`. */
  field: string;
  /** Which renderer to dispatch to. */
  kind: CharGenFieldKind;
  /** Human-facing heading. Server-supplied so the client holds no copy. */
  label: string;
  /**
   * Whether this field currently applies — e.g. `sex` does not, for a
   * non-sexed species. Replaces the predecessor's implicit
   * "`sexOptions` is empty ⇒ N/A", which conflated *no options* with
   * *not applicable*.
   */
  applicable: boolean;
  /** The closed choice set, for `choose-one`. */
  options?: CharGenOption[];
  /** The current value as a display string, when set. */
  value?: string;
  /** Current suggestion for a `text` field (drives pre-fill + reroll). */
  suggestion?: { name: string; surname?: string };
  /** Optional one-line note under the field. */
  hint?: string;
}

/** One closed-choice option for the current char-gen step. */
export interface CharGenOption {
  /** The token the client sends as `embody <field> <value>`. */
  value: string;
  /** Human-facing label. */
  label: string;
  /** Optional one-line description (themed flavor). */
  description?: string;
  /**
   * Optional illustration for the option, surfaced in the char-gen
   * detail card (3:4 portrait). A bucket-relative media key (e.g.
   * `species/robustus.png`), or `null` when no asset exists (the
   * client renders a framed placeholder). The client prepends its
   * configured `MEDIA_BASE_URL` to resolve it — same key contract as
   * `StuffDetailRecord.illustration`.
   */
  image?: string | null;
  /**
   * Optional structured dossier shown in the detail card — the
   * showcase of how deeply the species is modeled (scientific name,
   * full taxonomic classification, biology, anatomy, material). Derived
   * server-side from the real `Species` template and its resolved
   * `BodyPlan` / `Material` / clade chain; every row is real data, so
   * a missing section/row means the data genuinely isn't authored.
   * Species options only; other fields omit it.
   */
  dossier?: SpeciesDossier;
}

/** One labeled section of a {@link SpeciesDossier} (e.g. "Classification"). */
export interface DossierSection {
  heading: string;
  rows: DossierRow[];
}

/**
 * One dossier row.
 *
 * ⭐ `spoiler` carries the field's **reveal level** across the char-gen
 * boundary. It is declared on `fieldMeta` precisely so it travels
 * "wherever it surfaces — a wiki panel, the Studio, help, a future
 * codex", and it used to be dropped here, so char-gen rendered expanded
 * what every other surface renders collapsed.
 *
 * ⚠ Level 1 means **collapsed by default, not forbidden** — a renderer
 * puts the row behind a disclosure, it does not withhold it. This is an
 * *appetite* axis ("does this reader want to be spoiled"), not an
 * epistemic one ("does this character know it"); the latter has no
 * substrate. A collapse toggle is not a lock.
 */
export interface DossierRow {
  label: string;
  value: string;
  /** Reveal level from `fieldMeta`; absent or 0 = show expanded. */
  spoiler?: number;
}

/**
 * The species dossier surfaced in char-gen. `binomial` is the Latin
 * scientific name; `sections` are pre-formatted, content-driven groups
 * (Classification, Biology, Anatomy, Composition) so the client renders
 * them generically without knowing the field taxonomy.
 */
export interface SpeciesDossier {
  binomial: string;
  sections: DossierSection[];
}

/**
 * `system.charactergen.state` payload — the complete live draft state.
 * The server re-emits the whole thing after every `embody <field>
 * <value>`; the client renders whatever layout it wants from it. No
 * notion of a "current step" — flow/layout is entirely client-side.
 *
 * ⭐ The payload is **projected from the server's `FIELDS` table**, not
 * assembled beside it. Adding a char-gen concept is one table entry; it
 * used to be a `types` change plus a payload change plus a client
 * change.
 */
export interface CharGenStatePayload {
  /**
   * Every settable field, in canonical order, each carrying its own
   * options and current value.
   *
   * ⚠ Replaced `picks` + four `<field>Options` arrays. Two sources of
   * truth for one fact is what forced the client's `optionsFor(field)`
   * adapter switch; a field now describes itself.
   */
  fields: CharGenFieldState[];
  /**
   * Required fields still unset — gates `embody confirm` and lets the
   * client show what's left. A `sex` entry appears only when applicable.
   *
   * ⚠ The client must gate on THIS and never on a field list of its
   * own, or it re-encodes which fields exist and in what order they are
   * required — the coupling this payload shape exists to remove.
   */
  missing: string[];
  /** Current name suggestion (also mirrored on the `name` field). */
  suggestion?: { name: string; surname?: string };
  /**
   * The player's real account display name (Google `displayName`; Twitch
   * later), shown on the name field for reference. Absent if unavailable.
   */
  accountName?: string;
  /** Last validation rejection, scoped to the field it concerns. */
  error?: { field: string; message: string };
}

/** One character in the post-login roster. */
export interface CharGenRosterEntry {
  playerId: string;
  name: string;
  species: string;
  description: string;
  /**
   * ⭐ **At Login you are not embodied**, and that is the structural
   * fact this block exists for. Every figure below is readable in
   * session through a subscription — but the character-select screen
   * has no character, so no subscription is available to it. The roster
   * is therefore the one payload that must CARRY what is elsewhere
   * subscribed to.
   */
  /** Epoch ms of this character's last logout. Absent = never played. */
  lastSeen?: number;
  /**
   * Play standing band — the ACCOUNT's (standing plan W1), carried on the
   * account's Compact character's entry only; absent on every other entry.
   */
  playStanding?: string;
  /** Where you left them, as a display name. */
  lastLocation?: string;
  /** The practice record: every discipline with evidence, and its band. */
  practice?: { discipline: string; band: string }[];
  /**
   * The scientific binomial (`Homo sapiens`). The roster names a
   * character by species the way the dossier does — the world models
   * species properly, and the one screen listing your characters is a
   * good place to show it.
   */
  binomial?: string;
  /**
   * Portrait, as a **bucket-relative media key** — same contract as
   * `CharGenOption.image`; the client prepends `MEDIA_BASE_URL`.
   *
   * ⚠ This is the character's SPECIES portrait, not a bespoke likeness:
   * no per-character art exists, and inventing a URL for one would be a
   * fabricated asset. Rendering the species plate is the honest
   * available answer, and a real per-character portrait would replace
   * this field's source without changing its shape.
   */
  portrait?: string;
}

/**
 * The account's own standing — the figures that belong to the PERSON,
 * not to any one character.
 *
 * ⭐ Character select is the one screen where the account is the
 * subject, so this rides beside the roster rather than on an entry.
 *
 * ⚠ Every member is optional and an absent one means **the server
 * cannot answer**, never zero. `fund` has no faucet at all today and is
 * therefore always absent; `make` is absent when the account could not
 * be resolved. The client hatches either with its own reason.
 */
export interface AccountStandingPayload {
  /** Make (creation) band — summed across the account's characters. */
  make?: string;
  /** Fund (capital) band — the capital ledger's figure for the account. */
  fund?: string;
}

/** `system.charactergen.roster` payload — the character-select list. */
export interface CharGenRosterPayload {
  characters: CharGenRosterEntry[];
  /**
   * The signed-in account's display name. The roster header names the
   * PERSON, because this is the one screen whose subject is the account
   * rather than any character on it.
   */
  accountName?: string;
  /** The account-level figures. Absent when none could be derived. */
  account?: AccountStandingPayload;
  /**
   * The account's **Compact character** — the one character it takes part
   * in the Compact through, whose card carries the account's figures.
   * Absent only for an account with no character.
   */
  compactPlayerId?: string;
}

/**
 * Inbound client mutation of a `ClientStateMixin` key. The server
 * validates the key against the aggregated schema chain (rejects
 * unknown keys; runs the entry's optional validator), calls
 * `setClientState`, then `save()` to persist.
 */
export interface ClientStateWriteMessage {
  type: 'client-state-write';
  payload: { key: string; value: unknown };
}

/**
 * ⭐⭐ The color words a dyed thing can be named by — the SHARED half
 * of the dye color model.
 *
 * The server folds a dye stack subtractively into a continuous color
 * and names it by its nearest neighbor here (`lib/perception/Color.ts`);
 * the client maps each word onto one of the theme's eight tints
 * (`MmlRenderer`'s `COLOR_ALIASES`). The **positions** stay server-side,
 * because where madder-with-alum lands is physics and not wire.
 *
 * ⚠⚠ It lives here because the two sides must not drift. An unlisted
 * token falls through to `neutral` **silently** in the renderer, so a
 * word added on the server and forgotten on the client would render a
 * whole textile economy gray with nothing to say so. Both ends assert
 * against this array, which is what turns that into a failing test
 * instead of a shrug.
 */
export const DYE_COLOR_TAGS = [
  'white',
  'cream',
  'oatmeal',
  'fawn',
  'gray',
  'black',
  'pale blue',
  'sage',
  'straw',
  'dusty rose',
  'slate',
  'brown',
  'russet',
  'red',
  'maroon',
  'pink',
  'orange',
  'gold',
  'yellow',
  'olive',
  'green',
  'teal',
  'blue',
  'indigo',
  'purple',
  'violet',
] as const;

/** One of the {@link DYE_COLOR_TAGS}. */
export type DyeColorTag = (typeof DYE_COLOR_TAGS)[number];

// ============================================================================
// Style overlay (message-rendering Wave 1)
// ============================================================================

/**
 * A single visual treatment applied to a selector match. Bounded
 * vocabulary: the stylesheet engine recognizes the keys below and
 * no-ops on anything else. Color values are palette tokens or
 * raw CSS color strings — the renderer trusts them; the channel
 * gating is at the editor (`style` verb validators), not at render
 * time.
 */
export interface StyleTreatment {
  fg?: string;
  bg?: string;
  weight?: 'normal' | 'bold';
  italic?: boolean;
  prefix?: string;
  chip?: boolean;
  indent?: 'hang' | 'block' | 'none';
}

/**
 * Reader-owned visual customization overlay, persisted as one blob on
 * `HasInteractiveMixin.clientState` under key `style.overlay`. Keys
 * are dotted selectors; values are either scalars (for the toggle
 * keys) or `StyleTreatment` objects.
 *
 * Selector vocabulary the engine recognizes:
 *   - `theme`             — `'ink' | 'marble' | 'high-contrast'`
 *   - `plain`             — boolean (global plain-mode)
 *   - `plain.channel.<k>` — boolean (per-channel plain-mode)
 *   - `mention.self`      — boolean (own-name highlight; default ON)
 *   - `channel.<k>.color` — `string`
 *   - `element.<tag>`     — `StyleTreatment`
 *   - `topic.<prefix>`    — `StyleTreatment`
 *   - `attribute.<attr>.<value>` — `StyleTreatment`
 *   - `mention.match`     — `StyleTreatment` (self-mention)
 *   - `mention.other`     — `StyleTreatment` (mention of someone else)
 *
 * Unknown selectors are silently ignored by the engine; the
 * `client-state-write` validator accepts any object shape so a
 * future visual editor can write partial states mid-edit.
 */
export type StyleOverlay = Record<string, string | boolean | StyleTreatment>;

// ============================================================================
// API Response Types
// ============================================================================

/**
 * Standard API response structure.
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

/**
 * Authentication status response.
 */
export interface AuthStatusResponse {
  isAuthenticated: boolean;
  /**
   * How often the world is reset, in words, when it is reset at all.
   *
   * ⚠⚠ **Absent means the server makes no such promise, and the client
   * must then say nothing.** The handoff art shipped "the world resets
   * nightly · nothing survives to tomorrow yet" as fixed copy while no
   * cron, CI job or script implemented a wipe, and three design
   * documents went on to reason *from* it. A claim about whether the
   * player's own work survives the night is the most expensive kind to
   * get wrong, so it is reported by the server that would do the
   * resetting or it is not rendered.
   */
  resetPolicy?: string;
  /**
   * The build that is running (live-ops): the version line the front page's
   * footer shows (`Saxonberg 2026.51 · alpha`). Absent when there is no
   * build to name — the client then shows no line.
   */
  build?: StreamBuild;
  /**
   * The running build's release tag, `2026.51.N`: what
   * CI's Friday `tag-release` job tags that commit with. No client shows it.
   */
  tag?: string;
  /**
   * The login providers this server has configured (env-gated strategy
   * registration). Drives start-screen button *enablement* only — the
   * OAuth routes independently guard-and-redirect when a provider is
   * unconfigured, so this is UX, never authorization.
   */
  providers?: AuthProvider[];
  /**
   * Non-authoritative wizard-tier hint: true iff the session's loaded
   * Avatar is a wizard (`AccessApi.isWizard`). The client uses it
   * only to hide the CMS launcher for non-wizards; the REST CMS gates
   * remain the server-side authority. Absent/false when no in-world Avatar
   * is loaded for the session.
   */
  isWizard?: boolean;
  /**
   * ⭐ Has the signed-in account answered the age question (front-page
   * D14)? Sent for a signed-in account, never a guest: `false` for an
   * account made before the question existed, which the page asks once
   * before connecting (`POST /auth/age`). Only the mark is kept — this is
   * whether the account is marked 13 or older.
   */
  ageAsked?: boolean;
  /**
   * ⭐ The signed-in account's own outside accounts, one list (account
   * links, standing plan D33) — the account page shows each beside its
   * *Link* action. Absent when signed out; only ever the asker's own.
   */
  links?: AccountLinkSummary[];
  user?: {
    id: string;
    email: string;
    displayName: string;
  };
  player?: {
    _id: string;
    honorific?: string;
    name: string;
    surname?: string;
    nameSuffix?: string;
    alternateNames?: AlternateName[];
    pronouns: Pronouns;
    portraitUrl: string;
    isGuest?: boolean;
  };
}

// ============================================================================
// Client Store Types
// ============================================================================

/**
 * Client-side auth state.
 */
export interface AuthState {
  isAuthenticated: boolean;
  /**
   * Non-authoritative wizard-tier hint, mirrored from the
   * {@link AuthStatusResponse.isWizard} field of `/auth/status`. The
   * client uses it only to decide whether to show the CMS launcher; the
   * REST CMS gates remain the server-side authority. Absent/false when no
   * wizard Avatar is loaded for the session.
   */
  isWizard?: boolean;
  user: {
    id: string;
    email: string;
    displayName: string;
  } | null;
  player: {
    _id: string;
    honorific?: string;
    name: string;
    surname?: string;
    nameSuffix?: string;
    alternateNames?: AlternateName[];
    pronouns: Pronouns;
    portraitUrl: string;
    isGuest?: boolean;
  } | null;
}

/**
 * Client-side connection state.
 *
 * `link` is the authoritative three-state of the bus connection;
 * `isConnected` is derived (`link === 'connected'`) and kept for
 * existing callers. `reconnecting` = auto-retrying with backoff;
 * `dropped` = gave up (manual reconnect / routing applies).
 */
export interface ConnectionState {
  link: "connected" | "reconnecting" | "dropped";
  isConnected: boolean;
  socketId: string | null;
  sessionId: string | null;
  error: string | null;
  /**
   * Epoch ms this socket was established — what the connection
   * popover's live duration row is derived from.
   *
   * ⚠ **Optional, and the optionality is load-bearing twice over.**
   * Practically: `store/__tests__/connectionLink.test.ts` builds a
   * complete `ConnectionState` literal, and the client's `tsc` includes
   * its tests, so a REQUIRED field would break a frozen reconnect test
   * under `build:types` while still passing `vitest` (esbuild strips
   * types without checking them) — the worst possible failure shape.
   * Honestly: before the first connection and after a drop there is no
   * duration to report, and a `0` or `null` sentinel would be a value
   * standing in for an absence.
   *
   * ⭐ It measures THIS CONNECTION, not the session: a successful
   * reconnect issues a fresh `connection-established` and the timestamp
   * resets. The popover's label says "this connection" rather than
   * papering over that with a fake continuous session clock — the same
   * move as hatching `MAKE`, where the honest fix for a figure at the
   * wrong level is to correct the claim rather than the number.
   */
  connectedAt?: number;
  /**
   * Round-trip milliseconds from the last completed ping/pong.
   *
   * ⭐ **Measured, not estimated.** `WebSocketClient` runs a heartbeat
   * and `backend/inbound/ping.ts` echoes the client's own send stamp
   * back, so this is a real observation of this socket. It was hatched
   * in the honest-chrome build with the reason *"needs a ping/pong"* —
   * which was inaccurate: the protocol existed end to end and nothing
   * called it.
   *
   * ⚠ Absent until the first pong lands, and cleared on a drop. There
   * is no round trip before one has completed, and a `0` would be a
   * fabricated figure standing in for an absence — the same rule
   * `connectedAt` follows, and the same reason its optionality is
   * load-bearing (`connectionLink.test.ts` builds a complete literal).
   */
  roundTripMs?: number;
  /**
   * Epoch ms at which the next automatic reconnect attempt fires.
   *
   * ⭐ **Exposed, not invented.** `attemptReconnect()` already computes
   * an exponential backoff (1·2·4·8·16·30·30s) and then discards it
   * into a bare `setTimeout` — the store only ever learned
   * `link: 'reconnecting'`. This is the same shape as the renown
   * measurement: the information exists and is thrown away one line
   * before it leaves. Surfacing it is not new measurement, and the
   * backoff schedule itself is unchanged.
   *
   * ⚠ Absent while connected, and after the final attempt — there is no
   * *next* attempt to count down to once the machine has given up, and
   * a countdown still ticking against a link that will never retry
   * would be the most misleading figure on the screen.
   */
  retryAt?: number;
}

// ============================================================================
// Utility Types
// ============================================================================

/**
 * Persistable interface for objects that can be saved to database.
 */
export interface Persistable {
  _id?: string;
  save(): Promise<void>;
  delete(): Promise<void>;
}

/**
 * Constructor type for Persistable classes.
 */
export interface PersistableConstructor<T extends Persistable> {
  new (...args: never[]): T;
  findById(id: string): Promise<T | null>;
  find(query: Record<string, unknown>): Promise<T[]>;
}

// ============================================================================
// CMS data surface (REST: explorer tree + read/write/stat)
// ============================================================================

export type CmsBackend = 'content' | 'source' | 'document';
export type CmsNodeKind = 'folder' | 'leaf';

/**
 * How a content row's body is spoken: `json` (the editor's — the row's
 * `data` alone) or `yaml` (the row as an author writes it in a pack —
 * `class:`, `extends:` when present, `abstract:` when true, `data:`).
 * Only the content backend has a row form; the other two ignore it.
 */
export type CmsRowForm = 'json' | 'yaml';

/**
 * ⭐ The reserved version a write names for a path that does NOT exist yet
 * (mcp D8). A real version is a 12-hex-digit fingerprint of what is stored,
 * so this word can never collide with one. A read or stat of an absent path
 * reports it; a write naming it creates, and is `stale` if something is
 * there.
 */
export const CMS_ABSENT_VERSION = 'new';

/** One node of one CMS tree — the canonical identity of a path in a tree. */
export interface CmsNodeRef {
  backend: CmsBackend;
  path: string;
}

/**
 * ⭐ A search across the three trees (cms D2): every readable path whose
 * name or path holds the query, case ignored, grouped by tree. Paths only;
 * uncapped. A tree with no match has an empty list.
 */
export interface CmsSearchResult {
  query: string;
  content: string[];
  source: string[];
  document: string[];
}

/** One entry in a directory/folder listing. */
export interface CmsTreeEntry {
  backend: CmsBackend;
  path: string; // backend-local canonical path
  name: string; // last segment, for display
  kind: CmsNodeKind;
  /** The version of the document here (mcp D8), a folder's too when one stands over it; absent on a source file (read it for its version, #342). */
  version?: string;
}

/** Result of listTree — the children of one node. */
export interface CmsTreeListing {
  backend: CmsBackend;
  path: string; // the listed node
  entries: CmsTreeEntry[];
  /** Documents only: may the reader save something in this folder? A hint, as {@link CmsReadResult.writable} is. */
  writable?: boolean;
}

/** Result of read — the editable body of one leaf. */
export interface CmsReadResult {
  backend: CmsBackend;
  path: string;
  kind: CmsNodeKind; // always 'leaf' on success
  /** Content: pretty-printed JSON of template.data. Source: raw file bytes.
   *  Document: the stored `data` (a script kind's source text, else
   *  pretty-printed JSON). */
  body: string;
  /** Editor language hint: 'json' | 'typescript' | 'yaml' | 'plaintext'. */
  language: string;
  /**
   * ⭐ A short fingerprint of what is stored (mcp D8) — content: the raw
   * row; document: its kind and data; source: the file's bytes. Nothing is
   * counted or kept; any writer that changes the thing moves it. A write
   * names it back, and is refused `stale` if it has moved.
   */
  version: string;
  /** Content only: the form `body` is in (default `json`). */
  form?: CmsRowForm;
  /**
   * ⭐ May the reader write this leaf (cms D4) — the write gate asked dry
   * for the acting character, an access token's write scope first. A hint
   * (the **read only** chip); the write is still decided at the write.
   */
  writable: boolean;
  /**
   * ⭐ The command that opens this leaf as its own card (cms D4b) — a wiki
   * page's `wiki <ref>`, or what a card row lists for the document's kind.
   * Absent when no card opens it.
   */
  card?: string;
  /** Documents only (never a wiki page): the kind it is, which a save never changes. */
  documentKind?: CmsDocumentKind;
  /** Documents only (never a wiki page): who holds title to its path, as the reader is told. */
  owner?: string;
  /** Content-only: the template's EFFECTIVE backing class (what the row
   *  clones into), plus its parent and the resolved chain when the row
   *  `extends` another. The editable `body` is the RAW row. Absent for
   *  source. */
  templateMeta?: {
    class: string;
    extends?: string;
    chain?: string[];
    /**
     * ⭐ What will FILL an instance of this row in, in the order the
     * applier does it, plus any source the class's composition declares.
     * Replaces the dropped `hydratorClass` (retired 2026-10-01): the
     * question that field looked like it answered, actually answered.
     * Each entry is already a sentence — `keywords`,
     * `quantity (birth-only)`, `unapplied: material`, `remembers: beliefs`.
     */
    fill?: string[];
    /**
     * What this row REMOVES from its ancestors, by field — each entry
     * the removed key, the ancestor that states it, and the row's reason
     * (`{ remove, why }` in a by-entry list). Absent when it removes
     * nothing.
     */
    removed?: Record<string, Array<{ key: string; from: string; why: string }>>;
    /** The row is ABSTRACT — a kind, refused by `clone`. */
    abstract?: true;
  };
}

/** stat — lightweight existence/kind probe (no body). */
export interface CmsStatResult {
  backend: CmsBackend;
  path: string;
  exists: boolean;
  kind?: CmsNodeKind;
  /** A leaf's version; {@link CMS_ABSENT_VERSION} when nothing is there;
   *  absent on a folder. */
  version?: string;
  /** Documents only, there or not: who holds title to the path, as the reader is told. */
  owner?: string;
}

/** A kind of document, by its name (`msh`) and its title (*Msh script*). */
export interface CmsDocumentKind {
  name: string;
  title: string;
}

/** What `GET /api/cms/kinds` answers: every kind a person may make. */
export interface CmsDocumentKinds {
  kinds: CmsDocumentKind[];
}

/** write request body (REST POST). */
export interface CmsWriteRequest {
  backend: CmsBackend;
  path: string;
  body: string; // JSON (content) | raw bytes (source)
  /** The version the writer read — {@link CMS_ABSENT_VERSION} to create.
   *  Required: a write that names none is refused. */
  version: string;
  /** Content only: the form `body` is in (default `json`). */
  form?: CmsRowForm;
  /**
   * Documents only: the kind's name. A NEW document is refused without one,
   * and one named for a document that exists must be the kind it is.
   */
  kind?: string;
}

/** write result — what went live. */
export interface CmsWriteResult {
  backend: CmsBackend;
  path: string;
  reloaded: boolean; // did the go-live step run
  reloadDetail?: string; // human note, e.g. 're-hydrated 1 live instance'
  /** The version now stored — what the next write names. */
  version: string;
}

/** Uniform error body for the REST surface. */
export interface CmsErrorBody {
  error: string; // machine code: 'denied' | 'not-found' | 'invalid' | 'stale' | 'sandbox' | 'internal'
  message: string; // human detail
  /** On `stale`: the reason row's code, `token-stale-version`. */
  reason?: string;
  /** On `stale`: the version now stored. */
  version?: string;
}

// ============================================================================
// Git workflow / in-runtime VCS (the GitApi call-shape closure)
// ============================================================================

/**
 * One dirty file in `git status` porcelain terms. `path` is
 * repo-relative (`packages/server/src/mud/obj/Foo.ts`); `index` /
 * `workingDir` are the porcelain XY status codes (`M`, `A`, `?`, ' ',
 * …) for the staged and working-tree halves.
 */
export interface GitFileStatus {
  path: string;
  index: string;
  workingDir: string;
}

/** Result of `status` — branch/tracking summary + the dirty set + warnings. */
export interface GitStatusResult {
  branch: string;
  tracking: string | null;
  ahead: number;
  behind: number;
  diverged: boolean;
  files: GitFileStatus[];
  /** Non-blocking advisories (e.g. local diverges from its remote). */
  warnings: string[];
}

/** One commit in `log`. */
export interface GitLogEntry {
  sha: string;
  author: string;
  date: string;
  message: string;
}

/** Result of `diff` — a unified patch, optionally scoped to one path. */
export interface GitDiffResult {
  path?: string;
  patch: string;
}

/**
 * Result of `publish` — the permission-filtered snapshot-and-push. Only
 * files in zones the actor can write are committed (`committedPaths`);
 * the rest are left dirty (`skippedPaths`). `pushed` is false when the
 * commit is durable locally but the push was rejected (protected branch
 * / non-fast-forward) — the commit is retained, re-pushable.
 */
export interface GitPublishResult {
  committed: boolean;
  sha?: string;
  committedPaths: string[];
  skippedPaths: string[];
  pushed: boolean;
  branch: string;
  detail: string;
  /** True when this was `--dry-run`: the split was reported and nothing
   *  was staged, committed or pushed. */
  dryRun?: boolean;
}

/** Result of `revert` — an additive revert commit (or a no-op). */
export interface GitRevertResult {
  reverted: boolean;
  sha?: string;
  detail: string;
}

/**
 * The machine error codes `GitApi` throws, mapped by the REST layer to
 * HTTP status: `denied` → 403, `bad-ref`/`nothing-to-do` → 400,
 * `conflict`/`push-rejected` → 409, `not-a-repo` → 404.
 */
export type GitErrorCode =
  | 'not-a-repo'
  | 'denied'
  | 'nothing-to-do'
  | 'push-rejected'
  | 'conflict'
  | 'bad-ref';

/** Uniform REST error body for the git surface. */
export interface GitErrorBody {
  error: string; // a GitErrorCode, or 'internal'
  message: string;
}

// ---- Author diagnostics (the diagnostics subsystem) --------------------

/** Which producer emitted a structured diagnostic. */
export type DiagnosticSource = "runtime" | "compile" | "console";

/** Severity of a structured diagnostic. */
export type DiagnosticSeverity = "error" | "warning" | "info";

/**
 * One persisted row in the `diagnostics` collection — the shared shape
 * every producer (runtime guard / compile watcher / console promote)
 * writes and both readers (the `errors` verb, the CMS panel) read. Plain
 * scalars only (no marshalled value-objects), so the store is a raw
 * `getCollection` read/write, not a `Document` subclass.
 */
export interface DiagnosticDoc {
  /** Stringified Mongo `_id` (present on reads). */
  _id?: string;
  source: DiagnosticSource;
  severity: DiagnosticSeverity;
  /** Routing key, a pure function of `path` (`zone.<x>`, `lib.<x>`, `command`, `api`, `global`). */
  channel: string;
  /** The content/source path that produced it; `null` when unresolved. */
  path: string | null;
  /** `ProvenanceApi.authorOf(path)` at write time — the "my items" index. */
  author: string | null;
  /** sha256[:16] of the file bytes (compile/source only). */
  versionId: string | null;
  /** TS diagnostic code (compile only). */
  code: number | null;
  line: number | null;
  col: number | null;
  message: string;
  /** Runtime throws only. */
  stack: string | null;
  /** The reference the person it broke for was given (`7QF2`); absent when nobody was. */
  ref?: string;
  /** Epoch ms the row was recorded. */
  ts: number;
  /** TTL anchor — Mongo evicts at this instant. */
  expiresAt: Date;
}

/** One raw diagnostic as a producer hands it in (pre-channel/author derivation). */
export interface RawDiagnostic {
  severity: DiagnosticSeverity;
  line?: number | null;
  col?: number | null;
  code?: number | null;
  message: string;
}

/**
 * The outcome of type-checking ONE source file (`DiagnosticApi.typecheck`):
 * what the out-of-process check found in that file, and nothing about the
 * files that import it.
 */
export interface TypecheckResult {
  /** Absolute path of the file checked. */
  file: string;
  errors: number;
  warnings: number;
  diagnostics: RawDiagnostic[];
}

/** A single captured runtime throw (the runRoot guard / command-path capture). */
export interface RuntimeDiagnostic {
  path: string | null;
  severity?: DiagnosticSeverity; // defaults to 'error'
  message: string;
  stack?: string | null;
  /** The reference the person whose command broke was given, to find it by. */
  ref?: string;
  /**
   * Explicit channel override. When absent the channel derives from
   * `path`. Used by producers whose rows classify by mechanism rather
   * than by content path (e.g. the sandbox boundary's
   * `sandbox.boundary` denial receipts). ⭐ `content-error`
   * (failure-model D6): `path` is a content ROW that is wrong, and the
   * row goes to whoever holds title over it, not its last author.
   * `call-security` (call-security pass D7): `path` is the code that made a
   * claim the engine refused, and it goes to that path's title holder too.
   */
  channel?: string;
}

/** One raw line held in the console ring (unattributed). */
export interface RawConsoleLine {
  level: "log" | "info" | "warn" | "error";
  text: string;
  ts: number;
}

/** Reader filter for `DiagnosticApi.list` (the `errors` verb + CMS panel). */
export interface DiagnosticListFilter {
  channels?: readonly string[];
  pathPrefix?: string;
  /** The reference a person whose command broke was given (`7QF2`), or several; case does not matter. */
  ref?: string | readonly string[];
  severity?: DiagnosticSeverity;
  source?: DiagnosticSource;
  /** Restrict to rows whose `author` equals this explicit value. */
  author?: string;
  /**
   * The "my content" lens: restrict to rows the *acting* author owns. The
   * author is resolved server-side from the execution context (never
   * client-supplied), so this is the spoof-safe form of `author`.
   */
  mine?: boolean;
  since?: number; // epoch ms
  limit?: number; // default 50
}

/** Filter for the raw console ring tail (`errors raw` / the panel raw view). */
export interface RawConsoleFilter {
  grep?: string;
  limit?: number;
}

/** The event fired on each structured recording (delivery listener seam). */
export interface DiagnosticEvent {
  source: DiagnosticSource;
  channel: string;
  path: string | null;
  author: string | null;
  severity: DiagnosticSeverity;
  message: string;
  ts: number;
}

// ---- Authorable-fields artifact (Studio / composition surface) ---------

/**
 * One author-facing field of a mixin, as projected from the TypeDoc
 * model by the `@authorable` projector (see
 * `packages/server/scripts/project-author-surface.ts`). The composer
 * form generator reads these to pick a widget per field.
 *
 * `typeShape` is the **projected** readable type string (`string`,
 * `number`, `Quantity<Mass>`, `"a" | "b"`, …) — it is derived from the
 * signature, never a hand-authored enum. That keeps the artifact a
 * single source of truth (the code) rather than a second one.
 */
export interface AuthorableFieldDescriptor {
  /** The declaring mixin's `_mixinName` (e.g. `'NamedMixin'`). */
  mixin: string;
  /** The persistent- / instruction-field name (e.g. `'name'`). */
  field: string;
  /**
   * `property` — a stored field whose runtime type is `typeShape`.
   * `instruction` — a declarative field applied by an `apply<Field>`
   * method; `typeShape` is the applier's **payload** shape, not the
   * runtime field type.
   */
  kind: 'property' | 'instruction';
  /** Projected readable type string (the widget-selection key). */
  typeShape: string;
  /** First-paragraph TSDoc summary; `''` when absent. */
  description: string;
  /** For a union-of-string-literals field: the allowed values. */
  enumValues?: string[];
  /** Present when the field points at other Stuff by path (Pattern A). */
  refShape?: 'path';
  /** The referenced Stuff/type name for a `ref:` field. */
  refType?: string;
}

/**
 * The emitted `authorable-fields.json` — the field descriptors keyed by
 * mixin name, plus the coverage audit. `coverage.unclassified` holds
 * `"<mixin>.<field>"` strings for persistent/instruction fields carrying
 * neither `@authorable` nor `@runtimeState`; `doubleClassified` holds
 * those carrying both. Both are the audit worklist the coverage-guard
 * test asserts empty.
 */
export interface AuthorableFieldsArtifact {
  fields: Record<string, AuthorableFieldDescriptor[]>;
  coverage: {
    unclassified: string[];
    doubleClassified: string[];
  };
}

// ---- Studio composition surface (describeClass) -------------------------

/**
 * Where an effective field value was read from when describing a class:
 *   - `instance` — the value the representative live instance holds itself.
 *   - `resolution-chain` — the instance had no own value; the value came
 *     from the engine's `Zone.lookupField` → biome resolution chain.
 *   - `class-default` — no live instance existed; the value is the class
 *     field initializer read off a throwaway construction.
 */
export type StudioValueSource =
  | 'instance'
  | 'resolution-chain'
  | 'class-default';

/**
 * One author-facing field of a described class, joined from the runtime
 * mixin/field introspection to its projected shape and effective value.
 * The composer form generator reads these to pick a widget per field.
 */
export interface StudioFieldDescriptor {
  /** The persistent- / instruction-field name (e.g. `'name'`). */
  name: string;
  /** The declaring mixin's `_mixinName` (e.g. `'NamedMixin'`). */
  mixin: string;
  /**
   * `property` — a stored field whose runtime type is `typeShape`.
   * `instruction` — a declarative field applied by an `apply<Field>`
   * method.
   */
  kind: 'property' | 'instruction';
  /**
   * Projected/inferred readable type string (the widget-selection key):
   * `string`, `number`, `boolean`, `array`, `Quantity`, a union of string
   * literals, … or `json` when the shape can't be determined (the
   * raw-JSON fallback widget).
   */
  typeShape: string;
  /** First-paragraph TSDoc summary; omitted when absent. */
  description?: string;
  /** For a union-of-string-literals field: the allowed values. */
  enumValues?: string[];
  /** Present when the field points at other Stuff by path (Pattern A). */
  refShape?: 'path';
  /** The referenced Stuff/type name for a `ref:` field. */
  refType?: string;
  /** The effective value read for the field; omitted when undefined. */
  defaultValue?: unknown;
  /** Where {@link defaultValue} was read from. */
  valueSource: StudioValueSource;
}

/**
 * The result of `StudioApi.describeClass` — a backing class's effective
 * authorable field list joined to shapes + effective value + source.
 */
export interface ClassDescription {
  classPath: string;
  /** The effective mixin set (each layer's `_mixinName`). */
  mixins: string[];
  fields: StudioFieldDescriptor[];
}

/** Uniform error body for the Studio REST surface. */
export interface StudioErrorBody {
  code: string; // machine code: 'denied' | 'not-found' | 'invalid'
  message: string; // human detail
}

// ---- Blueprint catalogue (Studio / composition surface) -----------------

/**
 * The disposition of a Studio write (name/publish/commit). `committed` — the
 * write landed; `denied` — the trust gate refused it (a graceful refusal, not
 * a throw). The `proposed` slot is reserved for the future propose →
 * wizard-review workflow (not implemented this build).
 */
export type StudioDisposition = 'committed' | 'denied'; // 'proposed' reserved

/**
 * A blueprint's structural kind:
 *   - `composition` — a pure mixin-over-base composition (no custom
 *     methods/own fields); recomposable, the palette's building blocks.
 *   - `concrete` — a logic-bearing backing class (owns methods/state);
 *     catalogued as a whole `kind` pointing at its `classPath`, NOT a
 *     recomposable particle set.
 */
export type BlueprintKind = 'composition' | 'concrete';

/**
 * A catalogued blueprint — a structural composition (derived from a backing
 * class or authored in the curated overlay). `blueprintId`/`signature` are
 * the durable keys; `name` is a mutable display label. The `signature` is
 * `<baseClass>|<sorted-mixin-names>` — two authors composing the same
 * particles collide to one blueprint (the dedup key).
 */
export interface BlueprintSummary {
  /** Durable id; stable across rename. The catalogue's primary key. */
  blueprintId: string;
  /** Mutable display label (never a key). */
  name: string;
  kind: BlueprintKind;
  /** The composition base class name (`Idea`, `Thing`, `Character`, …). */
  baseClass: string;
  /** The effective mixin set's `_mixinName`s, sorted. */
  mixinNames: string[];
  /** Concrete kinds only: the backing class path (`/platform/thing/firebox/Campfire`). */
  classPath?: string;
  /** Hierarchy grouping — a parent blueprintId or category key. */
  parent?: string;
  /** Curated + endorsed; blessed blueprints surface first in the picker. */
  blessed: boolean;
  /** Optional author-facing description. */
  description?: string;
  /**
   * `<baseClass>|<sorted-mixin-names>` — the structural dedup key. Carried on
   * the summary (not just the detail) so a client can compute exact-match
   * (`signature` equality) and superset (`mixinNames ⊇ selected`) filters
   * locally without a per-row detail fetch.
   */
  signature: string;
}

/**
 * A blueprint detail — the summary (which already carries `signature`). A
 * distinct type is retained for API symmetry (`getBlueprint` returns a
 * detail).
 */
export interface BlueprintDetail extends BlueprintSummary {
  /** `<baseClass>|<sorted-mixin-names>` — the dedup key. */
  signature: string;
}

/**
 * The `StudioApi.publishBlueprint` call shape — name/publish a composition of
 * already-approved classes (author-tier, no wizard). The **actor is derived
 * from context, never a parameter** (anti-spoof). Dedup is on the computed
 * `signature` (`baseClass` + `mixinNames`): a collision reuses the existing
 * `blueprintId`, so a rename attaches to the derived entry rather than
 * duplicating it.
 */
export interface PublishBlueprintInput {
  name: string;
  kind: BlueprintKind;
  baseClass: string;
  mixinNames: string[];
  classPath?: string;
  parent?: string;
  blessed?: boolean;
  description?: string;
}

/** The result of a `publishBlueprint` — the disposition + the durable id. */
export interface BlueprintWriteResult {
  disposition: StudioDisposition;
  /** The blueprint's durable id when `committed`; absent on `denied`. */
  blueprintId?: string;
  /** Human detail on `denied`. */
  message?: string;
}

/**
 * The `StudioApi.createTemplate` call shape — save a NEW content template
 * pointing at an already-approved backing class (creation act #1: "instantiate
 * a template"). CREATE-only: an existing path is refused (updates go through
 * `CmsApi.write('content', …)`). The **actor is derived from context, never a
 * parameter** (anti-spoof); the wizard-lockdown code-field gate inside
 * `TemplateApi.saveTemplate` still applies to the `classPath` being set.
 */
export interface CreateTemplateInput {
  /** The new template path (`/world/<zone>/<leaf>`). Must not already exist. */
  path: string;
  /** The backing class the template points at (`/platform/thing/issued/Coin`). */
  classPath: string;
  /** The template's initial `data` block. */
  data: Record<string, unknown>;
}

/**
 * The result of `StudioApi.createTemplate` — a graceful disposition, never a
 * throw for the trust/existence gates. `denied` — a template already exists
 * at the path, OR the code-field gate refused the `class` set (a non-wizard
 * naming a class); the message says which. `committed` — the template was
 * written at `path`.
 */
export interface TemplateWriteResult {
  disposition: StudioDisposition;
  /** The written template path when `committed`; absent on `denied`. */
  path?: string;
  /**
   * Human detail. On `denied`, why. ⭐ On `committed`, **what the row will
   * actually do** — which of the author's keys the applier applies, which
   * nobody applies, and what an instance will also be filled from. The
   * Studio's create used to drop the row's hydrator and then apply none
   * of the typed `data`, reporting `committed` either way; this is the
   * line that makes the fix visible rather than merely true.
   */
  message?: string;
}

// ---- New-class scaffold + commit (Studio) -------------------------------

/**
 * One entry of the composition palette — a mixin (or an instantiable base
 * class) the author can pick when scaffolding a new backing class. `name`
 * is the exported identifier used verbatim in the generated `extends`
 * clause (`StackableMixin`, `Idea`, …).
 */
export interface MixinPaletteEntry {
  /** The exported identifier (a mixin factory name or a base class name). */
  name: string;
  /**
   * `mixin` — a class-factory mixin (`FooMixin`), applied over the base.
   * `base` — an instantiable base class (`Idea`/`Thing`/…) the mixins wrap.
   * `protocol` — a verb protocol mixin (`_mixinKind = 'protocol'`): composing
   * it makes the class ANSWER a verb (controllers-are-io D8b).
   */
  kind: 'mixin' | 'base' | 'protocol';
  /**
   * For a `protocol`: the verbs whose views `requires:` it (`['dip']`).
   * Absent for a noun mixin or a base.
   */
  verbs?: string[];
  /**
   * A one-line summary — the first sentence of the mixin's TSDoc doc
   * comment (or its companion interface's), from the server source scan.
   * Absent when the mixin carries no doc comment. Always available (source-
   * sourced, no docs-build dependency); surfaced inline in the composer as
   * per-chip help so a 100-mixin palette is legible.
   */
  summary?: string;
}

/**
 * One composition base class the palette offers, with the mixin set the base
 * *already* implies (its own prototype chain's `_mixinName`s, in composition
 * order). Lets a client pre-seed a base's composition instead of starting
 * from an empty mixin set (e.g. picking `Character` should not re-offer the
 * mixins it already composes).
 */
export interface BaseClassEntry {
  /** The base class name (`Idea`, `Thing`, `Character`, …). */
  name: string;
  /** The base's backing class path (mud-rooted source path). */
  classPath: string;
  /** The `_mixinName`s the base already composes, deduped, composition order. */
  impliedMixins: string[];
}

/**
 * The `StudioApi.listMixins` return — the palette vocabulary split into the
 * pickable mixin/base entries (`mixins`, unchanged) and the base classes with
 * their implied mixin sets (`bases`, for composition pre-seeding).
 */
export interface MixinPalette {
  /** The full palette entry list (base entries + every registry mixin). */
  mixins: MixinPaletteEntry[];
  /** Each offered base class with its implied mixin set. */
  bases: BaseClassEntry[];
}

/**
 * The `StudioApi.scaffoldClass` call shape — compose a new backing class
 * from a base plus an ordered mixin set. The **actor is derived from
 * context, never a parameter** (anti-spoof). Scaffolding is author-tier and
 * open to all: the generated module is inert text until a wizard commits it.
 */
export interface ScaffoldClassInput {
  /** The new class name (PascalCase identifier). */
  name: string;
  /** The base class the mixins are applied over (`Idea`, `Thing`, …). */
  baseClass: string;
  /** The mixin factories to compose, outermost-first. */
  mixinNames: string[];
}

/**
 * The result of `StudioApi.scaffoldClass` — the generated TS source module
 * plus the stable paths the commit / draft workflows write into.
 */
export interface ScaffoldResult {
  /** The generated static TS source module (imports + `extends` clause). */
  source: string;
  /** The wizard-commit target: `/obj/<Name>.ts` (a CMS-relative source path). */
  targetPath: string;
  /**
   * The reserved non-wizard draft path (`/home/<self>/drafts/<Name>.ts`).
   * Present only for a non-wizard scaffolder; v1 does NOT persist here — it
   * is the stable seam the future review workflow fills in.
   */
  draftPath?: string;
}

/**
 * The `StudioApi.commitClass` call shape — write a scaffolded backing class
 * to source (creation act #3, wizard-gated). The **actor is derived from
 * context, never a parameter** (anti-spoof).
 */
export interface CommitClassInput {
  /** The source path to write (`/obj/<Name>.ts`, from `scaffoldClass`). */
  targetPath: string;
  /** The (possibly wizard-edited) TS source module body. */
  source: string;
}

/**
 * The result of `StudioApi.commitClass` — a graceful disposition, never a
 * throw for the trust gate. `denied` — a non-wizard tried to publish (the
 * banner warned first). `committed` — the source was written; `reloaded`
 * reports whether the module went live (a compile failure leaves it
 * persisted-but-not-live, `reloaded: false` + `reloadDetail`, NOT a 500).
 */
export interface ClassCommitResult {
  disposition: StudioDisposition;
  /** The committed source path (`/obj/<Name>.ts`); absent on `denied`. */
  classPath?: string;
  /** True when the written module compiled + went live. */
  reloaded?: boolean;
  /** The reload outcome detail (the compile error on `reloaded: false`). */
  reloadDetail?: string;
  /** Human detail on `denied`. */
  message?: string;
}

// ---- Mixin inspector (Studio composer) ----------------------------------

/**
 * One field a mixin contributes, for the Studio inspector card. `kind`
 * mirrors {@link StudioFieldDescriptor.kind}; `typeShape` is best-effort
 * (the same inference `describeClass` uses), degrading to `json` when the
 * mixin can't be composed for a live read.
 */
export interface MixinFieldDetail {
  /** The persistent- / instruction-field name (e.g. `'quantity'`). */
  name: string;
  /** Projected/inferred readable type string, or `json` when unknown. */
  typeShape: string;
  /**
   * `property` — a stored field; `instruction` — a declarative field
   * applied by an `apply<Field>` method.
   */
  kind: 'property' | 'instruction';
}

/**
 * The rich detail for a single mixin — the Studio composer's inspector
 * card reads this. Assembled from multiple sources with graceful
 * degradation: `description` + `authorableFields` + `runtimeState` come
 * from the always-available server source scan; `relations` + `methods`
 * are optional HelpApi enrichment (empty when the help artifact is
 * absent — the card never throws on a missing topic).
 */
export interface MixinDetail {
  /** The mixin's `_mixinName` (e.g. `'StackableMixin'`). */
  name: string;
  /**
   * The mixin file's FULL top TSDoc concept comment as clean text —
   * paragraph breaks and numbered/bulleted list structure preserved,
   * `{@link}` wrappers and `**bold**` markdown stripped. `''` when the
   * mixin carries no doc comment. The substance of the card.
   */
  description: string;
  /** The authorable fields the mixin contributes (name + best-effort type). */
  authorableFields: MixinFieldDetail[];
  /** The runtime-state (`@runtimeState`) field names the mixin declares. */
  runtimeState: string[];
  /**
   * Typed help relations (requires/composes/confers/consumed-by/see-also
   * /method-of) — from the boot-warmed help index. Empty when the help
   * artifact is absent.
   */
  relations: HelpRelation[];
  /**
   * Conferred method names the mixin adds to its host — from the help
   * index's `confers` edges. Empty when the help artifact is absent.
   */
  methods: string[];
  /** A `docs/…` reference named in the concept comment, when present. */
  docRef?: string;
}

// ---- Help system --------------------------------------------------------

/**
 * The graded subdivisions a help topic can belong to. `command` and
 * `api`/`mixin`/`type` are the two Wave 1 subdivisions (the latter three
 * are the API projector's graded kinds); `collection` is the third
 * projector — one topic per Mongo collection, from its authored schema
 * doc, so a player can read how the persistence layer works.
 *
 * ⭐⭐ `concept` is the fourth, and it is the only one that is not
 * harvested from something that exists for another reason. Every other
 * kind answers *what can I call, and what does it do*; this one answers
 * **what IS this** — what nitrogen is, what a body condition score
 * means, why a sward has a residual. `help api` is the author surface;
 * player help is a different thing, and a world with an agronomy in it
 * owes both.
 */
export type HelpKind =
  | 'command'
  | 'api'
  | 'mixin'
  | 'type'
  | 'collection'
  | 'concept'
  /** A law of the Compact, read as its provisions (`help law.<leaf>`). */
  | 'law';

/** The typed edges between help topics — see {@link HelpRelation}. */
export type HelpRelationKind =
  | 'method-of'
  | 'confers'
  | 'composes'
  | 'requires'
  | 'consumed-by'
  | 'see-also';

/** One typed edge between topics, denormalized for one-fetch render. */
export interface HelpRelation {
  kind: HelpRelationKind;
  targetId: string;
  targetTitle: string;
}

/** Provenance: which subdivision/source a topic was harvested from. */
export interface HelpSource {
  subdivision: 'commands' | 'api' | 'persistence';
  /**
   * command → primary verb; api/mixin/type → qualified
   * `module#Face.member`; collection → the collection name.
   */
  ref: string;
}

/** The single uniform shape the index/search/REST/verb all traffic in. */
export interface HelpTopic {
  /**
   * 'command.look' | 'api.ContainmentApi.move' | 'mixin.Container' |
   * 'type.Grade' | 'collection.bank_ledger'.
   */
  id: string;
  kind: HelpKind;
  title: string;
  /** One line; '' when none. */
  summary: string;
  /** Typeahead corpus: verbs/aliases, member name, mixin concept, kind. */
  keywords: string[];
  /** MML markup string (the rulebook entry). */
  body: string;
  relations: HelpRelation[];
  /** Capability flag; false at the anonymous floor this cycle. */
  spoiler: boolean;
  source: HelpSource;
}

/** Light index entry — instant card render + client-local typeahead. */
export interface HelpIndexEntry {
  id: string;
  kind: HelpKind;
  title: string;
  summary: string;
  keywords: string[];
}

export interface HelpCategory {
  kind: HelpKind;
  title: string;
  count: number;
}

// REST request/response DTOs.
export interface HelpIndexResult {
  entries: HelpIndexEntry[];
  categories: HelpCategory[];
}
export interface HelpKindListResult {
  kind: HelpKind;
  topics: HelpIndexEntry[];
}
export interface HelpTopicResult {
  topic: HelpTopic;
  /**
   * ⭐ For a mixin topic: the reference `wiki <ref>` opens that mixin's page
   * by (cms D13) — what the inspection popover's **About <Mixin>** sends.
   */
  wikiPage?: string;
}
export interface HelpSearchGroup {
  kind: HelpKind;
  hits: HelpIndexEntry[];
}
export interface HelpSearchResult {
  query: string;
  groups: HelpSearchGroup[];
}
export interface HelpErrorBody {
  error: 'not-found' | 'invalid';
  message: string;
}

// ---- Twitch relay -------------------------------------------------------

/**
 * Twitch OAuth scope names the relay spends. Identity scope
 * (`user:read:email`) lives in the auth spine; these two are the
 * incremental chat scopes acquired on demand: the reader account holds
 * `user:read:chat`, a posting player holds `user:write:chat`.
 */
export const TWITCH_SCOPE_READ_CHAT = 'user:read:chat';
export const TWITCH_SCOPE_WRITE_CHAT = 'user:write:chat';

/**
 * ⭐ The two moderation scopes (moderation-go-live D10, verified against
 * dev.twitch.tv 2026-11-30): a seat holder who is one of the owner's Twitch
 * mods grants them through the same incremental re-consent. Helix *Get
 * Moderated Channels* (`GET /helix/moderation/channels`) needs
 * `user:read:moderated_channels` on the mod's own token — it answers
 * "is this person a mod of that channel" without the broadcaster's token;
 * Helix *Ban User* (`POST /helix/moderation/bans`) needs
 * `moderator:manage:banned_users`. The delete and clear-user-messages
 * EventSub subscriptions need nothing new: `user:read:chat`, the reader's.
 */
export const TWITCH_SCOPE_READ_MODERATED = 'user:read:moderated_channels';
export const TWITCH_SCOPE_BAN = 'moderator:manage:banned_users';

/**
 * ⭐ The follower read (broadcast D10, verified against dev.twitch.tv
 * 2026-12-05): Helix *Get Channel Followers* (`GET /helix/channels/
 * followers`) names each follower only to the broadcaster or a moderator
 * holding `moderator:read:followers`; without it the answer is a bare
 * `total`. A streamer grants it on their own token at Link Twitch, so the
 * game can tell a new follow without anyone moderating anyone.
 */
export const TWITCH_SCOPE_READ_FOLLOWERS = 'moderator:read:followers';

/**
 * Kick OAuth scopes the provider spends: both the login and link flows
 * request identity + own-channel read (the owner-channel fetch needs
 * `channel:read`; it feeds the relay's character-form resolve). The
 * posting scope (`chat:write`) is the deferred phase-2 seam.
 */
export const KICK_SCOPE_USER_READ = 'user:read';
export const KICK_SCOPE_CHANNEL_READ = 'channel:read';

/**
 * The speaker on a relay frame. Honest-to-origin: an external line carries an
 * `external` (or `external-linked`) speaker; an outbound mirror of a local
 * player's post carries `in-game`: the name the line prints, and no body id.
 * `external-linked` carries BOTH the
 * external handle and a {@link StuffRef} to the linked Avatar, so the client
 * can show the handle by default and reveal the MUD persona on hover. The
 * `service` axis spans the relay transports
 * (`'twitch' | 'youtube' | 'kick'`); `external-linked` spans twitch + kick
 * (no YouTube reverse link).
 */
export type RelaySpeaker =
  | { kind: 'in-game'; ref: Pick<StuffRef, 'displayName'> }
  | {
      kind: 'external';
      service: 'twitch' | 'youtube' | 'kick';
      externalName: string;
      /**
       * The chatter's stable id on the platform (a Twitch user id) — what
       * a sanction on an unlinked chatter attaches to and what a platform
       * ban retracts by (moderation-go-live N17). Absent when the transport
       * gave none.
       */
      externalId?: string;
    }
  | {
      kind: 'external-linked';
      service: 'twitch' | 'youtube' | 'kick';
      externalName: string;
      ref: StuffRef;
      /** See the `external` arm. */
      externalId?: string;
    };

/**
 * Payload of a relay chat frame (`world.twitch.message` /
 * `world.youtube.message` / `world.kick.message`). Platform-agnostic:
 * `service` names the transport, `channelKey` is the transport's stable
 * channel key (Twitch broadcasterId / YouTube liveChatId / Kick
 * broadcasterId), `channelHandle` the display handle. `egress` marks the
 * outbound mirror of a local player's post (rendered with the `⊳ …→`
 * marker; Twitch-only this cycle).
 */
export interface RelayMessagePayload {
  service: 'twitch' | 'youtube' | 'kick';
  channelKey: string;
  channelHandle: string;
  speaker: RelaySpeaker;
  text: string;
  egress?: boolean;
  /**
   * The line's own id on its platform, service-prefixed (`twitch:<message
   * id>`) — what a platform delete retracts by (moderation-go-live D10).
   * Also on the frame's `meta.relayId`.
   */
  relayId?: string;
}
