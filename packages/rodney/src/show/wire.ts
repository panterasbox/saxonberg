/**
 * The broadcast feed's wire shapes, as Rodney reads them.
 *
 * ⚠ A MIRROR of `packages/types/src/index.ts` (`StreamShow`,
 * `StreamStateEnvelope`, `StreamEventEnvelope`, `RelayChatEnvelope`, …),
 * inlined because Rodney builds on its own and does not depend on the
 * workspace types package. Change both together; the server is the source.
 */

export type StreamPhase = 'offline' | 'starting' | 'live' | 'standby' | 'ending';

export interface StreamReason {
  key: string;
  label: string;
  copy: string;
  privacy: boolean;
  scene: string | null;
}

export type StreamForeground = 'saxonberg' | 'other-tab' | 'other-app';

export interface StreamClientFacts {
  foreground: StreamForeground | null;
  mode: string | null;
  layout: string | null;
  lastVerb: string | null;
}

export interface StreamAgendaItem {
  title: string;
  done: boolean;
}

export interface StreamRotation {
  pinned: string | null;
  skip: string[];
}

export type StreamPanelWhen =
  | 'always'
  | 'world'
  | 'money'
  | 'community'
  | 'wiki'
  | 'client'
  | 'court'
  | 'poll';

export interface StreamPanelRow {
  key: string;
  weight: number;
  seconds: number;
  when: StreamPanelWhen;
  title?: string;
  body?: string;
}

export interface StreamBuild {
  sha: string;
  /** ISO 8601. */
  at: string;
}

/** One contested case on Court Day: the handle, the rule, the statement's first line, the jury's totals once closed. */
export interface StreamCourtCase {
  case: number;
  who: string;
  rule: string;
  statement: string | null;
  /** Null while the jury's poll is open — *jury: open*. */
  advice: string | null;
}

/** Court Day — the contested cases; null on the show when none is. */
export interface StreamCourtDay {
  cases: StreamCourtCase[];
}

/** One open poll this overlay shows; `tally` null while hidden (a jury's, until it closes). */
export interface StreamPoll {
  poll: number;
  question: string;
  jury: boolean;
  tally: string | null;
}

export interface StreamShow {
  phase: StreamPhase;
  reason: StreamReason | null;
  startsAt: number | null;
  awayUntil: number | null;
  endsAt: number | null;
  topic: string | null;
  agenda: StreamAgendaItem[];
  current: number;
  client: StreamClientFacts | null;
  rotation: StreamRotation;
  playersOnline: number;
  build: StreamBuild | null;
  panels: StreamPanelRow[];
  court: StreamCourtDay | null;
  polls: StreamPoll[];
}

export interface StreamStateEnvelope {
  type: 'stream-state';
  frameId: number;
  state: StreamShow;
}

/** A world event worth a ticker line, by `kind`. */
export type StreamEventEnvelope = StreamNewPlayerEnvelope | StreamVerdictEnvelope | StreamOfficeEnvelope;

export interface StreamNewPlayerEnvelope {
  type: 'stream-event';
  frameId: number;
  kind: 'new-player';
  name: string;
  fromStream: boolean;
}

/** ⭐ A verdict of the realm's court: the ticker's line, worded by the server (plain words). */
export interface StreamVerdictEnvelope {
  type: 'stream-event';
  frameId: number;
  kind: 'verdict';
  line: string;
}

/** ⭐ An office changed hands: the ticker's line, worded by the server (plain words). */
export interface StreamOfficeEnvelope {
  type: 'stream-event';
  frameId: number;
  kind: 'office';
  line: string;
}

export type ChatService = 'twitch' | 'youtube' | 'kick';

export type RelaySpeaker =
  | { kind: 'in-game'; ref: { stuffId: string; displayName?: string } }
  | { kind: 'external'; service: ChatService; externalName: string }
  | {
      kind: 'external-linked';
      service: ChatService;
      externalName: string;
      ref: { stuffId: string; displayName?: string };
    };

export interface RelayChatEnvelope {
  type: 'relay-chat';
  frameId: number;
  service: ChatService;
  channelHandle: string;
  speaker: RelaySpeaker;
  text: string;
  /** The line's platform id (`twitch:<message id>`) — a later retraction names it. */
  relayId?: string;
}

/**
 * ⭐ A relayed line was retracted (moderation-go-live D10, D24): the
 * platform's own delete or ban. Only the overlays of the channel that
 * carried the line are told. The overlay replaces the line whose `relayId`
 * matches — it is never silently dropped. (A game line never reaches an
 * overlay, so its retraction never does either.)
 */
export interface LineRetractedEnvelope {
  type: 'line-retracted';
  frameId: number;
  relayId: string;
  /** What the line now reads, as MML; the overlay shows it as plain words. */
  body: string;
}
