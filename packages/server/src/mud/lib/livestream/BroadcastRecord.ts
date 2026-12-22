/**
 * BroadcastRecordMixin — the record a broadcast keeps (broadcast D1–D5):
 * its chapters, marks, cuts and signals, timed against the stream and the
 * OBS recording, kept as the streamer's `broadcast-log` document.
 *
 * ⭐ **Composed outside `BroadcastMixin`, overriding its transitions** (the
 * plan's P21: the log is its own state with its own rules, so it is not
 * thirteen more members on the stream). Each override calls `super`, then
 * records:
 *
 * - `startStream` from offline OPENS a new log with its *Starting Soon*
 *   chapter (chapter 0), replacing the last one (D1 — one per streamer);
 * - the log's FIRST `goLive` records chapter 1, named for the current
 *   agenda item, or *Live* with no agenda; `back` from Away records nothing
 *   (chapter 1 already stands);
 * - `advanceStreamAgenda` records the chapter for the item it moves to, or
 *   none when it ticked the last;
 * - `goOffline` CLOSES the log (`rodney end`'s outro ends in it), and
 *   `rodney log --last` reads the closed one afterwards;
 * - `show` adds this broadcast's `tally`.
 *
 * ⭐ **The log is a document, not a field (D1).** `holder_snapshots` is
 * wiped nightly and `/showpost` runs the next day, so the app holds the log
 * only transiently (`recordLog`) and files every change through
 * `StreamApi.fileBroadcastLog`. After a restart the open log is read back
 * by exact path on first use.
 *
 * ⭐ **OBS is reported, never asked (D3).** Rodney sends `obs-status`; the
 * app keeps the last report (`recordObs`) and turns it into anchors. A
 * report older than {@link OBS_FRESH_MS} is no report, and the two absences
 * stay apart because the streamer is told them apart: a fresh report that
 * is not recording, and no fresh report at all.
 *
 * Composed on `RodneyApp`, over `BroadcastMixin` (broadcast W7): a person
 * without Rodney holds nothing of it; one with Rodney who never broadcasts
 * holds no field and no document.
 */

import type { NestingConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { AetherHosted } from '../augmentation/AetherHosted';
import type { ObsStatus, StreamShowCore, StreamTally } from '@saxonberg/types';
import type { ActRefusal } from '../craft/ActPlan';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { StreamApi } from '../../api/stream';
import { EventApi } from '../../api/event';
import { Events } from '../events';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { BroadcastLog, type SignalReading } from './BroadcastLog';
import type { BroadcastHost, BroadcastRefusal, BroadcastResult } from './Broadcast';

/** The stream's own logic: the intake's and the arrival's counts, a signal mark (broadcast D61). */
const FromStreamLogic = SecurityPolicies.FromModule('/platform/idea/api/StreamLogic#StreamLogic');

/**
 * ⭐ Who writes into the broadcast log (broadcast D2, D5, D61): `rodney
 * mark` and `rodney cut`, and the stream's logic for a signal — never
 * anyone else.
 */
const FromTheMarkers = SecurityPolicies.AnyOf(
  FromStreamLogic,
  SecurityPolicies.FromModule('/platform/idea/cmd/stream/rodney/RodneyMarkController'),
  SecurityPolicies.FromModule('/platform/idea/cmd/stream/rodney/RodneyCutController'),
);

/** A report older than this is no report (D3). */
const OBS_FRESH_MS = 30_000;

/** The opening chapter's name — the Starting Soon scene. */
const OPENING_CHAPTER = 'Starting Soon';

/** A log's title when the stream runs no program — the kind's own title. */
const UNTITLED_LOG = 'Broadcast log';

/** Chapter 1's name when the broadcast has no agenda. */
const NO_AGENDA_CHAPTER = 'Live';

/** What Rodney knows of OBS at an instant: the three cases the streamer is told apart. */
export type ObsReading = 'recording' | 'not-recording' | 'not-connected';

/** A recorded chapter, in the words the controller needs. */
export interface ChapterFacts {
  /** The chapter's number (1, 2, 3…). */
  n: number;
  /** Its stream time, `h:mm:ss`. */
  at: string;
  label: string;
}

/** A recorded mark, cut or signal, in the words the controller needs. */
export interface MarkFacts {
  kind: 'mark' | 'cut' | 'signal';
  /** Stream time, `h:mm:ss`. */
  at: string;
  /** Recording time, `h:mm:ss`, or null with no recording. */
  rec: string | null;
  /** The window on the stream clock. */
  from: string;
  to: string;
  label: string | null;
  /** The segment the stream is in (`rodney segment`), or null. */
  topic: string | null;
  obs: ObsReading;
}

/**
 * What a mark answers: recorded (`facts`), skipped (a signal inside the gap
 * of another entry — `facts: null`), or refused off air.
 */
export type MarkAnswer = { ok: true; facts: MarkFacts | null } | ActRefusal<'not-on-air'>;

/**
 * What `rodney log [--last]` answers (broadcast D1, D61): the log — tonight's
 * on air, the last one's off air when `--last` asks — or why not.
 */
export type LogAnswer = { ok: true; log: BroadcastLog } | ActRefusal<'not-on-air-log' | 'no-broadcast-log'>;

/** `rodney live` / `back`: the transition, plus chapter 1 on the log's first live. */
export type LiveAnswer = { ok: true; chapter: ChapterFacts | null } | { ok: false; refusal: BroadcastRefusal };

/** `rodney next`: the item ticked, and the chapter moved to — or `last` when it was the last. */
export type AgendaAnswer =
  | { ok: true; ticked: string | null; chapter: ChapterFacts | null; last: boolean }
  | { ok: false; refusal: BroadcastRefusal };

/** The surface other Stuff (the controllers, StreamLogic, the overlay inbound) speak to. */
export interface BroadcastRecorder {
  markMoment(kind: 'mark' | 'cut' | 'signal', label: string | null, signal?: SignalReading): Promise<MarkAnswer>;
  noteObs(status: ObsStatus): void;
  readBroadcastLog(last: boolean): Promise<LogAnswer>;
  countForBroadcast(what: keyof StreamTally, n: number): void;
  /** The zone the broadcast's wall times are told in: its program's calendar zone, else UTC. */
  getBroadcastZone(): string;
  /** The broadcast on air now — its title, when it opened, its zone — or null (capital-faucet: a gift cites it). */
  currentBroadcast(): Promise<{ title: string; startedAt: number; zone: string } | null>;
  goLive(): LiveAnswer;
  advanceStreamAgenda(): AgendaAnswer;
}

/**
 * A Rodney that runs a stream AND keeps its record — the stream's surface
 * with the two transitions whose answers the record widens.
 */
export type RecordingHost = Omit<BroadcastHost, 'goLive' | 'advanceStreamAgenda'> & BroadcastRecorder;

/** A number setting, or its fallback when unreadable. */
function settingMs(key: string, fallback: number): number {
  try {
    const n = Number(AppApi.setting(key));
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  } catch {
    // @quiet an unreadable setting falls back to the shipped default
    return fallback;
  }
}

// mixin-order: outside BroadcastMixin -- advanceStreamAgenda, goLive, goOffline, show, startStream: this layer wraps the inner one through super
export function BroadcastRecordMixin<
  TBase extends NestingConstructor<Stuff & AetherHosted & BroadcastHost>,
>(Base: TBase) {
  class BroadcastRecordMixin extends Base implements BroadcastRecorder {
    static _mixinName = 'BroadcastRecordMixin';

    /** The open (or last-read) log — transient; the document is the record. */
    private recordLog: BroadcastLog | null = null;
    /** Rodney's last OBS report and when it arrived — transient. */
    private recordObs: { at: number; status: ObsStatus } | null = null;
    /** The log's writes, chained so they land in order — transient. */
    private recordWrites: Promise<void> = Promise.resolve();

    // ---- the transitions --------------------------------------------------

    /** `rodney start` — from offline, a new log opens with *Starting Soon*. */
    public startStream(atMs: number | null): BroadcastResult {
      const opening = this.getStreamPhase() === 'offline';
      if (opening) {
        // Opened before the transition so its show carries the new tally.
        const at = Date.now();
        this.recordLog = BroadcastLog.open({
          title: this.programTitle(),
          at,
          rec: this.recordingAt(at),
          window: {
            backMs: settingMs(AppSettingKeys.streamMarkBackMs, 60_000),
            forwardMs: settingMs(AppSettingKeys.streamMarkForwardMs, 15_000),
          },
          chapter: OPENING_CHAPTER,
        });
        this.adoptStreamEpoch(at);
      }
      const result = super.startStream(atMs);
      if (opening && result.ok) this.fileQuietly();
      else if (opening) this.recordLog = null;
      return result;
    }

    /** `rodney live` / `back` — chapter 1 on the log's first live. */
    public goLive(): LiveAnswer {
      const result = super.goLive();
      if (!result.ok) return result;
      const log = this.recordLog;
      if (!log || !log.isOpen() || log.getEntries().some((e) => e.kind === 'chapter' && (e.n ?? 0) >= 1)) {
        return { ok: true, chapter: null };
      }
      const show = this.show();
      const item = show.current >= 0 ? show.agenda[show.current]?.title ?? null : null;
      return { ok: true, chapter: this.recordChapter(log, item ?? NO_AGENDA_CHAPTER) };
    }

    /** `rodney next` — the chapter for the item moved to; none on the last. */
    public advanceStreamAgenda(): AgendaAnswer {
      const before = this.show();
      const result = super.advanceStreamAgenda();
      if (!result.ok) return result;
      const ticked = before.current >= 0 ? before.agenda[before.current]?.title ?? null : null;
      const after = this.show();
      const next = after.current >= 0 ? after.agenda[after.current]?.title ?? null : null;
      if (next === null) return { ok: true, ticked, chapter: null, last: true };
      const log = this.recordLog;
      const chapter = log && log.isOpen() && this.getStreamPhase() !== 'offline' ? this.recordChapter(log, next) : null;
      return { ok: true, ticked, chapter, last: false };
    }

    /** `rodney off` and the outro's end — the log closes. */
    public goOffline(): BroadcastResult {
      const result = super.goOffline();
      const log = this.recordLog;
      if (log && log.isOpen()) {
        log.close(Date.now());
        this.fileQuietly();
      }
      this.recordObs = null;
      return result;
    }

    /** The show, with this broadcast's tally. */
    public show(): StreamShowCore {
      const core = super.show();
      return this.recordLog ? { ...core, tally: this.recordLog.getTally() } : core;
    }

    // ---- the record -------------------------------------------------------

    /**
     * Mark a moment (`rodney mark`, `rodney cut`, a signal): the window
     * reaches back and forward of NOW on both clocks. Refuses off air; a
     * signal inside the gap of another entry is skipped (`facts: null`).
     * The write is awaited — a log that cannot be filed throws.
     */
    @CallSecurity(FromTheMarkers)
    public async markMoment(
      kind: 'mark' | 'cut' | 'signal',
      label: string | null,
      signal?: SignalReading,
    ): Promise<MarkAnswer> {
      const log = await this.openLog();
      if (!log) return { ok: false, reason: 'not-on-air' };
      const at = Date.now();
      const rec = this.recordingAt(at);
      let entry;
      if (kind === 'signal') {
        if (!signal) throw new Error('BroadcastRecordMixin.markMoment: a signal needs its reading');
        entry = log.addSignal(at, rec, signal, settingMs(AppSettingKeys.streamSignalGapMs, 120_000));
        if (!entry) return { ok: true, facts: null };
      } else {
        entry = log.addMark(kind, at, rec, label);
      }
      await this.fileLog();
      const window = log.streamWindow(entry);
      return {
        ok: true,
        facts: {
          kind,
          at: log.clock(log.streamTime(entry.at)),
          rec: entry.rec === null ? null : log.clock(entry.rec),
          from: window ? log.clock(window.from) : '',
          to: window ? log.clock(window.to) : '',
          label: entry.label,
          topic: this.show().topic,
          obs: this.obsAt(at),
        },
      };
    }

    /**
     * Rodney's OBS report (D3, the overlay socket's `obs-status`): kept as
     * the anchors. OBS's own stream start becomes the log's stream epoch
     * the first time a report names it, and a chapter recorded before the
     * recording was reported takes its recording time from it (D39).
     */
    public noteObs(status: ObsStatus): void {
      const at = Date.now();
      this.recordObs = {
        at,
        status: {
          recording: status.recording === true,
          recordMs: typeof status.recordMs === 'number' && status.recordMs >= 0 ? status.recordMs : null,
          streaming: status.streaming === true,
          streamMs: typeof status.streamMs === 'number' && status.streamMs >= 0 ? status.streamMs : null,
        },
      };
      const epoch = this.adoptStreamEpoch(at);
      const anchored = this.anchorChapters(at);
      if (epoch || anchored) this.fileQuietly();
    }

    /**
     * `rodney log [--last]` (broadcast D1, D61): the open log, else the
     * document (the current broadcast's after a restart, else the last
     * one's). Off air it is read only when `last` asks for it.
     */
    public async readBroadcastLog(last: boolean): Promise<LogAnswer> {
      if (this.getStreamPhase() === 'offline' && !last) return { ok: false, reason: 'not-on-air-log' };
      const log = (await this.openLog()) ?? (await this.readLog());
      return log ? { ok: true, log } : { ok: false, reason: 'no-broadcast-log' };
    }

    /**
     * Count `n` more new players, follows or subs for this broadcast — and
     * re-emit the show, so the community panel on this streamer's overlay
     * reads the new tally (the feed routes by `playerId`).
     */
    @CallSecurity(FromStreamLogic)
    public countForBroadcast(what: keyof StreamTally, n: number): void {
      const log = this.recordLog;
      if (!log || !log.isOpen() || !(n > 0)) return;
      log.count(what, n);
      this.fileQuietly();
      const playerId = this.getStreamerId();
      if (playerId) EventApi.emit(Events.StreamShowChanged, { playerId, show: this.show() });
    }

    /** The zone the program's calendar tells its show in, else UTC. */
    public getBroadcastZone(): string {
      const path = this.getStreamProgram();
      const program = path ? StreamApi.programs().peek(path) : null;
      for (const entry of program?.getCalendar().getEntries() ?? []) {
        const zone = entry.getWallTime()?.zone;
        if (zone) return zone;
      }
      return 'UTC';
    }

    /**
     * The broadcast on air now, as a capital ledger line cites it (which
     * broadcast a gift was given during): its log's title and the time it
     * opened, and the zone its times are told in. Null when no log is open.
     */
    public async currentBroadcast(): Promise<{ title: string; startedAt: number; zone: string } | null> {
      const log = await this.openLog();
      if (!log) return null;
      return { title: log.getTitle(), startedAt: log.getStartedAt(), zone: this.getBroadcastZone() };
    }

    // ---- internals --------------------------------------------------------

    /** The open log: resident, or read back after a restart while the stream runs. */
    private async openLog(): Promise<BroadcastLog | null> {
      if (this.getStreamPhase() === 'offline') return null;
      if (this.recordLog?.isOpen()) return this.recordLog;
      const read = await this.readLog();
      if (!read || !read.isOpen() || this.getStreamPhase() === 'offline') return null;
      this.recordLog ??= read;
      return this.recordLog.isOpen() ? this.recordLog : null;
    }

    private async readLog(): Promise<BroadcastLog | null> {
      const playerId = this.getStreamerId();
      return playerId ? StreamApi.broadcastLog(playerId) : null;
    }

    private recordChapter(log: BroadcastLog, label: string): ChapterFacts {
      const at = Date.now();
      const entry = log.addChapter(at, this.recordingAt(at), label);
      this.fileQuietly();
      return { n: entry.n ?? 0, at: log.clock(log.streamTime(entry.at)), label };
    }

    /** What Rodney knows of OBS at `at`. */
    private obsAt(at: number): ObsReading {
      const obs = this.recordObs;
      if (!obs || at - obs.at > OBS_FRESH_MS) return 'not-connected';
      return obs.status.recording && obs.status.recordMs !== null ? 'recording' : 'not-recording';
    }

    /** Ms into the OBS recording at `at`, or null when nothing is recording or OBS is unreported. */
    private recordingAt(at: number): number | null {
      const obs = this.recordObs;
      if (this.obsAt(at) !== 'recording' || !obs || obs.status.recordMs === null) return null;
      return Math.max(0, obs.status.recordMs + (at - obs.at));
    }

    /** Set the log's stream epoch from a fresh report naming OBS's stream; true when it was set. */
    private adoptStreamEpoch(at: number): boolean {
      const log = this.recordLog;
      const obs = this.recordObs;
      if (!log || !log.isOpen() || log.getStreamEpoch() !== null) return false;
      if (!obs || at - obs.at > OBS_FRESH_MS || !obs.status.streaming || obs.status.streamMs === null) return false;
      log.setStreamEpoch(Math.max(0, obs.at - obs.status.streamMs));
      return true;
    }

    /** Give the chapters recorded before the recording was reported their recording time (D39); true when any took one. */
    private anchorChapters(at: number): boolean {
      const log = this.recordLog;
      const obs = this.recordObs;
      if (!log || !log.isOpen() || !obs || this.obsAt(at) !== 'recording' || obs.status.recordMs === null) return false;
      return log.anchorChapters(Math.max(0, obs.at - obs.status.recordMs)) > 0;
    }

    /**
     * The log's title: the program's (the kind requires one). `rodney`
     * runs only with a program, so the fallbacks — its short name, then the
     * kind's own title — are for a stream with none.
     */
    private programTitle(): string {
      const path = this.getStreamProgram();
      const program = path ? StreamApi.programs().peek(path) : null;
      return program?.getTitle() || program?.getName() || UNTITLED_LOG;
    }

    /** File the log now, after any write already under way. Throws when it cannot be filed. */
    private fileLog(): Promise<void> {
      const log = this.recordLog;
      const playerId = this.getStreamerId();
      if (!log || !playerId) return Promise.resolve();
      const data = log.toData();
      const next = this.recordWrites.then(() => StreamApi.fileBroadcastLog(playerId, data));
      // @quiet the chain only orders the writes; `next` carries the failure to its caller
      this.recordWrites = next.catch(() => undefined);
      return next;
    }

    /** File from a transition, which cannot wait: a failure is logged, never swallowed. */
    private fileQuietly(): void {
      this.fileLog().catch((err: unknown) => {
        console.warn(`BroadcastRecordMixin: filing the broadcast log failed — ${String(err)}`);
      });
    }
  }
  return BroadcastRecordMixin;
}
