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
  StreamAlert,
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
  /** An alert left one streamer's queue, worded (broadcast D9). */
  StreamAlert: 'stream.alert',
  RelayMessage: 'stream.relayMessage',
  /** Relayed lines the platform removed, retracted by the relay (moderation-go-live D24). */
  RelayRetracted: 'stream.relayRetracted',
  Diagnostic: 'diagnostic.recorded',
  /** A verdict of the realm's court — the ticker's line (court D11). */
  CourtVerdict: 'court.verdict',
  OfficeChanged: 'office.changed',
  /** A folder's readers setting was filed or cleared (forums /finalize audit). */
  ReadersChanged: 'access.readersChanged',
  /** Subject documents were written or deleted — `paths`, or every one when absent. */
  SubjectChanged: 'subject.changed',
} as const;

export type EventName = (typeof Events)[keyof typeof Events];

/**
 * ⭐ The kinds whose payload names ONE object (`payload.target`, a stuffId).
 * A listener of one may say which objects it cares about, and a fire about
 * an object nobody named goes no further than a lookup
 * (`lib/events/EventAudience`): no history record, no last payload.
 *
 * Only a kind anybody may emit belongs here: a fire that is passed over is
 * never put to the emit policy.
 */
export const TargetedEvents: ReadonlySet<string> = new Set<EventName>([
  Events.StuffFieldChanged,
  Events.StuffPropertyChanged,
  Events.StuffShadowChanged,
]);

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
  /** `returned`: the first back since a drop that was told — a second window's arrival is no return. */
  [Events.PlayerReconnected]: { playerId: string; userId: string; returned: boolean };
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
   * `factsMoved` — set only by `BroadcastMixin.republishShow`: what this
   * host's overlay shows BESIDE the show moved (its polls, the court it
   * holds — court D11, G5), so the feed re-reads those for this host alone.
   */
  [Events.StreamShowChanged]: { playerId: string; show: StreamShowCore; factsMoved?: true };
  /**
   * ⭐ An alert left ONE streamer's queue (broadcast D9, P17), worded by
   * `StreamLogic` from its preset. The backend `BroadcastFeed` sends it to
   * the overlay sockets opened with THIS player's token and no other.
   */
  [Events.StreamAlert]: StreamAlertEvent;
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
   * ⭐ An office changed hands (archive D6, P17). Two emitters:
   * `CompactLogic` for the Compact's offices — the appointment act
   * (`office assign` / `office vacate`) and a house seating its elected
   * Speaker (floor D27) — and `FloorLogic` for a seat a body keeps itself,
   * filled by its election (bodies D156; the owner's G-B6: *office
   * appointments of any kind should be global events*). Never from the
   * registry write, so the harness's seats are silent. `line` is
   * worded server-side by the `office-ticker-appointed` /
   * `office-ticker-vacant` / `office-ticker-elected` rows. The backend `BroadcastFeed` puts it on
   * every stream overlay's ticker (D37), exactly as a verdict; nothing
   * else is sent anything.
   */
  [Events.OfficeChanged]: OfficeChangedEvent;
  /**
   * ⭐ A folder's own readers setting was filed or cleared (the forums
   * /finalize audit, P35) — emitted only by `AccessRegistry`'s one writer of
   * the kind, after the setting is live. Who reads `path` and everything
   * under it may have changed: a live record of a subject's readers there
   * (the channel catalogue's members) is dropped and built again on use.
   */
  [Events.ReadersChanged]: { path: string };
  /**
   * ⭐ Subject documents were written or deleted (the forums /finalize
   * audit, P35) — emitted by `SubjectCatalogue.forget`, the go-live every
   * subject write and delete already reaches. `paths` absent: every subject.
   * A title, a close or a delete stales a live record built from the old
   * subject.
   */
  [Events.SubjectChanged]: { paths?: string[] };
}

/** Payload of {@link Events.OfficeChanged}. */
export interface OfficeChangedEvent {
  /**
   * The office's path (its row at `<body>/offices/<key>` — paths D10) — or,
   * for a seat a body keeps (a Speaker, the Guild Master), `<body
   * path>:<house key>` (`/guild/moderators:members`).
   */
  office: string;
  /** The new holder's player id, or `null` when the seat went vacant. */
  holderPlayerId: string | null;
  /** The ticker's line, in plain words. */
  line: string;
  /** When, in game seconds (the world clock — the ticker's time). */
  at: number;
}

/** Payload of {@link Events.StreamAlert}. */
export interface StreamAlertEvent {
  playerId: string;
  alert: StreamAlert;
}

/** Payload of {@link Events.CourtVerdict}. */
export interface CourtVerdictEvent {
  /** The ticker's line, in plain words. */
  line: string;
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

