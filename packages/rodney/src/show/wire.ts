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
  | 'poll'
  | 'goal';

/** The closed vocabulary of goal metrics a `when: goal` panel may name. */
export type StreamMetricKey = 'stream-arrivals-month';

/** One goal metric's reading: the value and the period it counts (`YYYY-MM`). */
export interface StreamMetric {
  value: number;
  period: string;
}

/** The goal metrics read for this overlay; a metric not yet read is absent. */
export type StreamMetrics = Partial<Record<StreamMetricKey, StreamMetric>>;

/** This broadcast's counts, read off its log (the community panel). */
export interface StreamTally {
  players: number;
  follows: number;
  subs: number;
}

export interface StreamPanelRow {
  key: string;
  weight: number;
  seconds: number;
  when: StreamPanelWhen;
  title?: string;
  body?: string;
  /** A goal panel's metric (`when: goal`). */
  metric?: StreamMetricKey;
  /** A goal panel's target, in the metric's units. */
  target?: number;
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
  /** This broadcast's tally — absent on a body that keeps no broadcast record. */
  tally?: StreamTally;
  playersOnline: number;
  build: StreamBuild | null;
  panels: StreamPanelRow[];
  court: StreamCourtDay | null;
  polls: StreamPoll[];
  /** The goal metrics read for this overlay; absent until read. */
  metrics?: StreamMetrics;
}

export interface StreamStateEnvelope {
  type: 'stream-state';
  frameId: number;
  state: StreamShow;
}

/** A world event worth a ticker line, by `kind`. */
export type StreamEventEnvelope =
  | StreamNewPlayerEnvelope
  | StreamVerdictEnvelope
  | StreamCrawlEnvelope
  | StreamAlertEnvelope;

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

/** Where a crawl line came from, in the order a pass carries them. */
export type StreamCrawlSource =
  | 'own'
  | 'preset'
  | 'arrivals'
  | 'people'
  | 'follows'
  | 'work'
  | 'court'
  | 'polls'
  | 'verdict'
  | 'door';

/** One line of the crawl, worded by the server. */
export interface StreamCrawlLine {
  source: StreamCrawlSource;
  text: string;
}

/** ⭐ One pass of the crawl, chosen and aged by the server, to the socket that asked. */
export interface StreamCrawlEnvelope {
  type: 'stream-event';
  frameId: number;
  kind: 'crawl';
  lines: StreamCrawlLine[];
}

export type StreamAlertKind =
  | 'sub'
  | 'gift'
  | 'bits'
  | 'raid'
  | 'member'
  | 'superchat'
  | 'arrival'
  | 'verdict'
  | 'tip';

export type StreamAlertBrand = 'saxonberg' | 'panteras-box' | 'bobalu';

export type StreamAlertAnimation = 'seal' | 'hex' | 'seal-coin' | 'hex-coin' | 'nameplate';

/** ⭐ One alert, worded by the server; played in order, one at a time, over the rotation. */
export interface StreamAlert {
  id: string;
  alert: StreamAlertKind;
  brand: StreamAlertBrand;
  animation: StreamAlertAnimation;
  linked: boolean;
  /** Already rendered — *Rehearsal* where the name goes on a rehearsal. */
  words: string;
  /** The sound's media key (`sound/gavel.ogg`). */
  sound: string;
  /** A burst's per-gift sound. */
  each?: string;
  /** Gifts in a burst, or a raid's viewers. */
  count?: number;
  seconds: number;
  rehearsal: boolean;
}

export interface StreamAlertEnvelope extends StreamAlert {
  type: 'stream-event';
  frameId: number;
  kind: 'alert';
}

/** What Rodney knows of OBS; the two times are null when not recording / not streaming. */
export interface ObsStatus {
  recording: boolean;
  recordMs: number | null;
  streaming: boolean;
  streamMs: number | null;
}

/** Overlay→server: Rodney's OBS report — at open, on change and every 10 s. */
export interface ObsStatusMessage extends ObsStatus {
  type: 'obs-status';
}

/** Overlay→server: ask for the crawl's next pass. */
export interface CrawlNextMessage {
  type: 'crawl-next';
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
