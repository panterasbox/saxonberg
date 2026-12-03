/**
 * Engine event vocabulary and per-event default policies.
 *
 * Consolidates the well-known events table, payload type map, and
 * the access-policy lookup that `EventRegistry.onCreate`
 * frontloads at boot. Custom (unlisted) events are first-class —
 * `EventApi.emit` / `EventApi.on` auto-register on first touch with
 * the default `EventApi.emittableBy()` policy. The well-known set differs
 * only in being declared up-front with tighter per-event allowlists.
 *
 * Adding a new event:
 *   1. Add an entry to `Events` (TS key + dot-notation string).
 *   2. Optionally extend `EventPayloads` with a payload shape.
 *   3. Optionally add a `POLICIES` entry if the default
 *      `EventApi.emittableBy()` (open-public emit, EventApi-mediated) is too
 *      permissive.
 */

import type {
  RelaySpeaker,
  StreamShowCore,
  DiagnosticEvent,
} from '@saxonberg/types';

/**
 * Well-known engine event names.
 *
 * The TS keys (`Events.PlayerLoggedIn`) are ergonomic identifiers;
 * the underlying string (`'player.loggedIn'`) is the namespaced path
 * used as the property key on `EventRegistry` and (eventually) for
 * wildcard subscriptions like `EventApi.on('player.*', ...)`.
 *
 * Hierarchy is two-deep on initial ship (`category.event`). Deeper
 * nesting is fine where it organizes better; subscribers always use
 * the full string today — wildcard support is a deferred capability
 * the dot-notation enables.
 */
export const Events = {
  StuffCreated: 'stuff.created',
  StuffDestructed: 'stuff.destructed',
  StuffFieldChanged: 'stuff.fieldChanged',
  StuffPropertyChanged: 'stuff.propertyChanged',
  StuffShadowChanged: 'stuff.shadowChanged',
  ConnectionAttached: 'connection.attached',
  PlayerLoggedIn: 'player.loggedIn',
  PlayerLoggedOut: 'player.loggedOut',
  PlayerReconnected: 'player.reconnected',
  PlayerDisconnected: 'player.disconnected',
  ModuleReloaded: 'module.reloaded',
  ModuleRolledBack: 'module.rolledBack',
  ModuleUnloaded: 'module.unloaded',
  ModuleReloadFailed: 'module.reloadFailed',
  StreamShowChanged: 'stream.showChanged',
  /** A player's body arrived in the world for the first time (broadcast-ready D7). */
  PlayerFirstArrival: 'player.firstArrival',
  RelayMessage: 'stream.relayMessage',
  /** Relayed lines the platform removed, retracted by the relay (moderation-go-live D24). */
  RelayRetracted: 'stream.relayRetracted',
  Diagnostic: 'diagnostic.recorded',
  /** A verdict of the realm's court — the ticker's line (court D11). */
  CourtVerdict: 'court.verdict',
  /** The contested cases moved — a contest, a verdict, a lapse (court D11). */
  CourtDayChanged: 'court.dayChanged',
  /** A poll opened, took a vote or ended (court D11, G5). */
  PollChanged: 'poll.changed',
} as const;

export type EventName = (typeof Events)[keyof typeof Events];

/**
 * Payload shape for the four `module.*` lifecycle events emitted by
 * `HotReloadApi`. `versionId` is the truncated sha256 of the module
 * source bytes at load time; `null` for `Unloaded`. `previousVersionId`
 * carries the version that this transition replaced, or `null` when
 * there was no prior. `exports` is the set of class export names from
 * the new module; empty for `Unloaded` / `ReloadFailed`. `error` is
 * present only on `ReloadFailed`.
 */
export interface ReloadEvent {
  path: string;
  versionId: string | null;
  previousVersionId: string | null;
  exports: string[];
  error?: { message: string; stack?: string };
}

/**
 * Optional per-event payload shapes. Subscribers calling
 * `EventApi.on<T>(name, listener)` may supply a type parameter
 * matching one of these.
 *
 * Intentionally loose at the type-system level — emitters and
 * subscribers coordinate on shapes by convention. A stricter
 * mapping (e.g. discriminated union on event name) can land if
 * the looseness causes drift.
 */
export interface EventPayloads {
  [Events.StuffCreated]: { stuffId: string; templatePath?: string };
  [Events.StuffDestructed]: { stuffId: string };
  [Events.StuffFieldChanged]: {
    target: string;
    field: string;
    oldValue: unknown;
    newValue: unknown;
  };
  [Events.StuffPropertyChanged]: {
    target: string;
    property: string;
    oldValue: unknown;
    newValue: unknown;
  };
  [Events.StuffShadowChanged]: {
    target: string;
    shadow: string;
    cause: 'attach' | 'detach' | 'mutate';
  };
  [Events.ConnectionAttached]: { interactiveId: string; holderId?: string };
  [Events.PlayerLoggedIn]: { playerId: string; userId: string };
  [Events.PlayerLoggedOut]: { playerId: string };
  [Events.PlayerReconnected]: { playerId: string; userId: string };
  [Events.PlayerDisconnected]: { playerId: string };
  [Events.ModuleReloaded]: ReloadEvent;
  [Events.ModuleRolledBack]: ReloadEvent;
  [Events.ModuleUnloaded]: ReloadEvent;
  [Events.ModuleReloadFailed]: ReloadEvent;
  /**
   * One streamer's show moved (broadcast-ready D5) — fired by every
   * `BroadcastMixin` transition and by a show-relevant client fact. The
   * `BroadcastFeed` routes it to the sockets opened with THIS player's
   * token only. Carries the allowlisted projection, never a frame.
   */
  [Events.StreamShowChanged]: { playerId: string; show: StreamShowCore };
  /**
   * A player's body arrived for the first time — character creation's
   * commit (`Avatar.enter` with `firstArrival`). `arrivedFrom` is the
   * connection's door (`'stream'` when it came by the show's tagged link).
   * The feed puts *"Welcome, <name>!"* on every streamer's ticker.
   */
  [Events.PlayerFirstArrival]: { playerId: string; name: string; arrivedFrom: string | null };
  /**
   * One relay-chat line delivered by `StreamRelay.deliver` (inbound read or
   * outbound mirror), emitted per delivered line so the backend
   * `BroadcastFeed` can forward the overlay owner's OWN channels onto the
   * broadcast feed. The relay stays mud-pure (EventApi.emit only); the feed
   * filters to the `OVERLAY_*` channels — nothing else consumes it.
   */
  [Events.RelayMessage]: RelayMessageEvent;
  /**
   * One structured diagnostic recording (runtime guard / per-file type-check),
   * fired per live row by `DiagnosticApi.record`/`recordDiagnostics`/
   * `typecheck`. The boot-registered author-push listener
   * (`DiagnosticApi.startRouter`) consumes it to notify the content's
   * author; the CMS-delta seam is a future subscriber. A compile batch
   * recorded `live:false` (a verb that reports its own result) fires
   * nothing.
   */
  [Events.Diagnostic]: DiagnosticEvent;
  /**
   * Relayed lines the platform removed (moderation-go-live D10, D24),
   * fired once per retraction by `StreamRelay.retractRelayed` after it
   * rewrote its history ring and told the tuned players' screens — the
   * mirror of {@link Events.RelayMessage}. The backend `BroadcastFeed`
   * forwards it only to the overlays whose own channel it is.
   */
  [Events.RelayRetracted]: RelayRetractedEvent;
  /**
   * ⭐ A verdict of the realm's court (court D11, P17), emitted only by
   * `CourtLogic.decide`. `line` is the ticker's line, worded server-side by
   * the `court-verdict-ticker` row — the accused by handle once contested,
   * *a player* otherwise (G3). The backend `BroadcastFeed` puts it on every
   * overlay, exactly as a first arrival; nothing else is sent anything.
   */
  [Events.CourtVerdict]: CourtVerdictEvent;
  /**
   * The court's contested cases moved — a contest, a verdict, a lapse —
   * emitted only by `CourtLogic`. A payload-less poke: the feed re-reads
   * `CourtApi.courtDay()` and re-pushes when it moved.
   */
  [Events.CourtDayChanged]: Record<string, never>;
  /**
   * A poll opened, took a vote or ended (G5), emitted only by `PollLogic`.
   * `host` is the playerId whose overlay shows it (an ordinary poll), or
   * null for an advisory jury — shown on the overlays of hosts in the jury
   * pool. A vote on a jury's poll moves nothing anyone sees, and emits
   * nothing.
   */
  [Events.PollChanged]: PollChangedEvent;
}

/** Payload of {@link Events.CourtVerdict}. */
export interface CourtVerdictEvent {
  /** The ticker's line, in plain words. */
  line: string;
}

/** Payload of {@link Events.PollChanged}. */
export interface PollChangedEvent {
  /** The host whose overlay shows the poll; null — an advisory jury. */
  host: string | null;
}

/** Payload of {@link Events.RelayRetracted}. */
export interface RelayRetractedEvent {
  service: 'twitch' | 'youtube' | 'kick';
  /** Transport channel key (broadcasterId / liveChatId). */
  channelKey: string;
  /** Display handle for the channel. */
  channelHandle: string;
  /** The retracted lines' platform ids (`twitch:<message id>`). */
  relayIds: string[];
  /** What the lines now read (MML). */
  body: string;
}

/** Payload of {@link Events.RelayMessage}. */
export interface RelayMessageEvent {
  service: 'twitch' | 'youtube' | 'kick';
  /** Transport channel key (broadcasterId / liveChatId). */
  channelKey: string;
  /** Display handle for the channel. */
  channelHandle: string;
  speaker: RelaySpeaker;
  text: string;
  /** The line's platform id (`twitch:<message id>`), when it has one. */
  relayId?: string;
}

