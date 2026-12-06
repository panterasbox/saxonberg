/**
 * BroadcastLog — what a broadcast's log IS (broadcast D1, D2): the
 * chapters, marks, cuts and signals of one broadcast, read off and
 * written back as the data of the streamer's `broadcast-log` document at
 * `/platform/broadcast-logs/<playerId>`.
 *
 * ⭐ **Times derive from anchors (D2).** An entry stores only the instant
 * (`at`, epoch ms) and how far into the OBS recording that instant was
 * (`rec`, or null when nothing was recording). Stream time is
 * `at − (streamEpoch ?? startedAt)`: OBS's own stream start once Rodney
 * has reported one, else the instant the log opened. A mark's window is
 * the log's stored `window` around its instant, on both clocks, clamped
 * at zero — so a mark pressed ten seconds in reaches back to the start,
 * never before it.
 *
 * ⭐ **The gap is the log's (D5).** A signal is never closer than the gap
 * to another signal or to a human mark (a mark or a cut); a signal inside
 * it is skipped. A human mark is never skipped.
 *
 * Pure: no Api, no timer, time is a parameter. The record mixin holds one
 * on the broadcaster's body and files its data through `StreamApi`.
 *
 * @internal
 */

import type { StreamTally } from '@saxonberg/types';

/** The log's kinds (the names): chapter, mark, cut, signal. */
export type BroadcastLogKind = 'chapter' | 'mark' | 'cut' | 'signal';

/** What a signal heard (broadcast D5) — the words are the reader's. */
export interface SignalReading {
  source: 'chat' | 'reactions';
  /** The window's count (chat lines, or the rise in reactions). */
  count: number;
  /** The count against the running per-window rate; null when that rate was zero. */
  ratio: number | null;
  /** The label that rose most in the window (a reaction's emote), with its count. */
  top: { label: string; count: number } | null;
}

/** One entry, as stored. */
export interface BroadcastLogEntry {
  kind: BroadcastLogKind;
  /** The instant, epoch ms. */
  at: number;
  /** Ms into the OBS recording at that instant; null when it was not recording. */
  rec: number | null;
  /** A chapter's name, or a mark's or cut's label; null for a bare mark. */
  label: string | null;
  /** A chapter's number: 0 for the opening chapter, then 1, 2, 3… */
  n?: number;
  /** What a signal heard. */
  signal?: SignalReading;
}

/** How far a mark reaches back from, and forward of, its instant. */
export interface MarkWindow {
  backMs: number;
  forwardMs: number;
}

/** A span on one clock, in ms. */
export interface ClockSpan {
  from: number;
  to: number;
}

/** The log document's data, as stored. */
export interface BroadcastLogData {
  title: string;
  startedAt: number;
  endedAt: number | null;
  streamEpoch: number | null;
  window: MarkWindow;
  entries: BroadcastLogEntry[];
  tally: StreamTally;
}

const KINDS: readonly BroadcastLogKind[] = ['chapter', 'mark', 'cut', 'signal'];

/** A finite, non-negative number. */
function isTime(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

/** One broadcast's log. @internal */
export class BroadcastLog {
  private constructor(private data: BroadcastLogData) {}

  /**
   * Open a new log at `at` with its opening chapter (`chapter` — the
   * broadcast's first scene, recorded as chapter 0).
   */
  public static open(o: {
    title: string;
    at: number;
    rec: number | null;
    window: MarkWindow;
    chapter: string;
  }): BroadcastLog {
    if (!isTime(o.at)) throw new Error('BroadcastLog.open: the instant must be a time');
    if (!isTime(o.window.backMs) || !isTime(o.window.forwardMs)) {
      throw new Error('BroadcastLog.open: the window must be two non-negative spans');
    }
    return new BroadcastLog({
      title: o.title,
      startedAt: o.at,
      endedAt: null,
      streamEpoch: null,
      window: { backMs: o.window.backMs, forwardMs: o.window.forwardMs },
      entries: [{ kind: 'chapter', at: o.at, rec: o.rec, label: o.chapter, n: 0 }],
      tally: { players: 0, follows: 0, subs: 0 },
    });
  }

  /**
   * Read a log off its document's data. Throws naming the field on a
   * malformed log — a log the store holds was written by this class.
   */
  public static fromData(data: Record<string, unknown>): BroadcastLog {
    const d = data as Partial<Record<keyof BroadcastLogData, unknown>>;
    if (typeof d.title !== 'string') throw new Error("broadcast log: 'title' must be a string");
    if (!isTime(d.startedAt)) throw new Error("broadcast log: 'startedAt' must be a time");
    if (d.endedAt != null && !isTime(d.endedAt)) throw new Error("broadcast log: 'endedAt' must be a time");
    if (d.streamEpoch != null && !isTime(d.streamEpoch)) {
      throw new Error("broadcast log: 'streamEpoch' must be a time");
    }
    const w = d.window as Partial<MarkWindow> | undefined;
    if (!w || !isTime(w.backMs) || !isTime(w.forwardMs)) {
      throw new Error("broadcast log: 'window' must hold 'backMs' and 'forwardMs'");
    }
    if (!Array.isArray(d.entries)) throw new Error("broadcast log: 'entries' must be a list");
    const entries = d.entries.map((raw, i) => {
      const e = raw as Partial<BroadcastLogEntry>;
      if (!KINDS.includes(e.kind as BroadcastLogKind) || !isTime(e.at)) {
        throw new Error(`broadcast log: entry ${i} has no kind or instant`);
      }
      if (e.rec != null && !isTime(e.rec)) throw new Error(`broadcast log: entry ${i}'s 'rec' must be a time`);
      const out: BroadcastLogEntry = {
        kind: e.kind as BroadcastLogKind,
        at: e.at,
        rec: e.rec ?? null,
        label: typeof e.label === 'string' ? e.label : null,
      };
      if (typeof e.n === 'number') out.n = e.n;
      if (e.signal) out.signal = { ...e.signal, top: e.signal.top ? { ...e.signal.top } : null };
      return out;
    });
    const t = (d.tally ?? {}) as Partial<StreamTally>;
    return new BroadcastLog({
      title: d.title,
      startedAt: d.startedAt,
      endedAt: d.endedAt ?? null,
      streamEpoch: d.streamEpoch ?? null,
      window: { backMs: w.backMs, forwardMs: w.forwardMs },
      entries,
      tally: {
        players: isTime(t.players) ? t.players : 0,
        follows: isTime(t.follows) ? t.follows : 0,
        subs: isTime(t.subs) ? t.subs : 0,
      },
    });
  }

  /** The document's data, a copy. */
  public toData(): BroadcastLogData {
    return {
      ...this.data,
      window: { ...this.data.window },
      entries: this.getEntries(),
      tally: { ...this.data.tally },
    };
  }

  public getTitle(): string {
    return this.data.title;
  }

  public getStartedAt(): number {
    return this.data.startedAt;
  }

  public getEndedAt(): number | null {
    return this.data.endedAt;
  }

  /** Whether the broadcast is still running (`rodney end` closes it). */
  public isOpen(): boolean {
    return this.data.endedAt === null;
  }

  public getWindow(): MarkWindow {
    return { ...this.data.window };
  }

  /** Every entry in the order recorded, copies. */
  public getEntries(): BroadcastLogEntry[] {
    return this.data.entries.map((e) => ({
      ...e,
      ...(e.signal ? { signal: { ...e.signal, top: e.signal.top ? { ...e.signal.top } : null } } : {}),
    }));
  }

  public getTally(): StreamTally {
    return { ...this.data.tally };
  }

  /** OBS's own stream start (D2), or null until Rodney has reported one. */
  public getStreamEpoch(): number | null {
    return this.data.streamEpoch;
  }

  /** A span on either clock as the log tells it: `h:mm:ss` (`0:04:30`, `1:12:40`). */
  public clock(ms: number): string {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  /**
   * Set OBS's own stream start (D2) — `receivedAt − streamMs` from a
   * fresh report. Every stream time then reads against it.
   */
  public setStreamEpoch(epoch: number): void {
    if (!isTime(epoch)) throw new Error('BroadcastLog.setStreamEpoch: not a time');
    this.data.streamEpoch = epoch;
  }

  /**
   * Give a recording time to every chapter that has none and fell inside
   * the recording that started at `recordStart` (epoch ms, `receivedAt −
   * recordMs` from a fresh report) — the opening chapter is recorded at
   * `rodney start`, often before Rodney's first report has named the
   * recording. Marks and cuts keep what they were told at the press (a
   * mark's reply already said it had no recording time). Answers how many
   * chapters took one.
   */
  public anchorChapters(recordStart: number): number {
    if (!isTime(recordStart)) throw new Error('BroadcastLog.anchorChapters: not a time');
    let anchored = 0;
    this.data.entries = this.data.entries.map((e) => {
      if (e.kind !== 'chapter' || e.rec !== null || e.at < recordStart) return e;
      anchored++;
      return { ...e, rec: e.at - recordStart };
    });
    return anchored;
  }

  /** Ms into the stream at `at`, never below zero. */
  public streamTime(at: number): number {
    return Math.max(0, at - (this.data.streamEpoch ?? this.data.startedAt));
  }

  /** A mark's or cut's window on the stream clock; null for a chapter. */
  public streamWindow(entry: BroadcastLogEntry): ClockSpan | null {
    if (entry.kind === 'chapter') return null;
    return this.span(this.streamTime(entry.at));
  }

  /** A mark's or cut's window on the recording clock; null for a chapter or with no recording. */
  public recordingWindow(entry: BroadcastLogEntry): ClockSpan | null {
    if (entry.kind === 'chapter' || entry.rec === null) return null;
    return this.span(entry.rec);
  }

  /** The chapter in force at `at` — the last one recorded at or before it. */
  public chapterAt(at: number): BroadcastLogEntry | null {
    let found: BroadcastLogEntry | null = null;
    for (const e of this.data.entries) {
      if (e.kind === 'chapter' && e.at <= at) found = e;
    }
    return found ? { ...found } : null;
  }

  /** Record a chapter, numbered after the last one. */
  public addChapter(at: number, rec: number | null, label: string): BroadcastLogEntry {
    let last = -1;
    for (const e of this.data.entries) if (e.kind === 'chapter' && typeof e.n === 'number') last = Math.max(last, e.n);
    return this.push({ kind: 'chapter', at, rec, label, n: last + 1 });
  }

  /** Record a human mark or cut. Never skipped. */
  public addMark(kind: 'mark' | 'cut', at: number, rec: number | null, label: string | null): BroadcastLogEntry {
    return this.push({ kind, at, rec, label: label && label.trim().length > 0 ? label.trim() : null });
  }

  /**
   * Record a signal — or skip it (null) when it lands within `gapMs` of
   * another signal or of a human mark or cut, on either side.
   */
  public addSignal(at: number, rec: number | null, signal: SignalReading, gapMs: number): BroadcastLogEntry | null {
    for (const e of this.data.entries) {
      if (e.kind === 'chapter') continue;
      if (Math.abs(e.at - at) < gapMs) return null;
    }
    return this.push({ kind: 'signal', at, rec, label: null, signal: { ...signal, top: signal.top ? { ...signal.top } : null } });
  }

  /** Count `n` more new players, follows or subs for this broadcast. */
  public count(what: keyof StreamTally, n: number): void {
    if (!(n > 0)) return;
    this.data.tally = { ...this.data.tally, [what]: this.data.tally[what] + n };
  }

  /** Close the log at `at` (`rodney end`). A closed log stays closed. */
  public close(at: number): void {
    if (this.data.endedAt === null) this.data.endedAt = at;
  }

  private push(entry: BroadcastLogEntry): BroadcastLogEntry {
    if (!isTime(entry.at)) throw new Error('BroadcastLog: an entry needs an instant');
    if (entry.rec !== null && !isTime(entry.rec)) throw new Error('BroadcastLog: a recording time must be a time');
    this.data.entries = [...this.data.entries, entry];
    return { ...entry };
  }

  private span(t: number): ClockSpan {
    return { from: Math.max(0, t - this.data.window.backMs), to: t + this.data.window.forwardMs };
  }
}
