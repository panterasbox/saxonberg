// RecordLogic — the hot-reloadable logic singleton behind RecordApi.
// (Doc comment on the class so @internal lands on the reflection.)

import type {
  LogCardLine,
  LogLevel,
  MessageFrame,
  RecallHit,
  RecallScope,
  StoredFrameRecord,
} from '@saxonberg/types';
import { AccessApi } from '../../../api/access';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Collections } from '../../../lib/persistence/Collections';
import { RESET_DISPOSITIONS } from '../../../lib/persistence/ResetPolicy';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { AppApi } from '../../../api/app';
import { PersistApi } from '../../../api/persist';
import { TrackedApi } from '../../../api/tracked';
import { ScheduleApi, type ScheduleHandle } from '../../../api/schedule';
import { SubjectApi } from '../../../api/subject';
import { Stuff } from '../../../lib/stuff/Stuff';
import { Mml } from '../../../api/mml';
import { MessageApi } from '../../../api/message';
import { MixinApi } from '../../../api/mixin';
import { DiagnosticApi } from '../../../api/diagnostics';
import { DocumentApi } from '../../../api/document';
import { StuffApi } from '../../../api/stuff';
import RecordRegistry from '../registry/RecordRegistry';
import { ExecutionContextApi } from '../../../api/execution-context';
import { WikiPage } from '../../../lib/wiki/WikiPage';

const RecordApiCallers = SecurityPolicies.FromModule('/api/record#RecordApi');

/* ─── configuration, all overridable through AppSettings ─── */

/**
 * How many frames the store keeps per player.
 *
 * ⚠ A **window**, not a quota — the oldest go, silently and by design.
 * The mailbox model clips get (never expires, you delete to make room)
 * is the wrong shape here: a clip is evidence in a dispute that can take
 * weeks; a frame is your scrollback, whose value decays fast and whose
 * volume does not.
 */
const DEFAULT_WINDOW = 2000;

/** How often the buffered writer drains. See {@link RecordLogic.record}. */
const DEFAULT_FLUSH_MS = 1000;

/** Hits per scope in one `recall`. */
const DEFAULT_RECALL_LIMIT = 20;

/** How many lines of a session's log `log` shows. */
const LOG_LINES = 500;

/** The tag that names a broken command's reference on its sentence's frame. */
const REF_TAG = 'ref:';

/**
 * The most a search by FRAGMENT answers of the wiki or the forums, whatever
 * `record.recall.limit` says (owner, 2026-12-24) — and the rows one page of
 * it reads.
 */
const FRAGMENT_CAP = 50;
/** The pages such a search reads before it answers with what it has. */
const FRAGMENT_PAGES = 10;

/**
 * How many inserts one owner may accumulate before the window is
 * re-trimmed.
 *
 * ⭐ Eviction is deliberately **lazy**. Trimming on every flush would
 * cost two indexed operations per active player per second to delete, on
 * average, one row. Letting the store run up to `window + slack` and
 * trimming in one range delete costs the same two operations per 64
 * frames. The store's contract is *bounded*, not *exact*.
 */
const EVICT_SLACK = 64;

function readInt(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : fallback;
  } catch {
    return fallback; // AppSettings not warmed (pre-boot / tests)
  }
}

/** Persistence is a no-op unless Mongo is connected (tests, pre-boot). */
function connected(): boolean {
  return PersistApi.isConnected();
}

/**
 * The stored row. `StoredFrameRecord` is the wire projection; this adds
 * the owner key that the whole confidentiality story rests on.
 */
export interface StoredFrameRow extends StoredFrameRecord {
  owner: string;
}

/** One collection's line in a reset report. `-1` means the write threw. */
export interface WipeLine {
  readonly collection: string;
  readonly verb: 'wipe' | 'wipe-except' | 'keep';
  readonly count: number;
}

/** What a reset run did, or would have done. */
export interface WipeReport {
  readonly dryRun: boolean;
  readonly lines: readonly WipeLine[];
  readonly removed: number;
  /** How many collections were left alone. */
  readonly kept: number;
  readonly ms: number;
}

/** Where sessions, and the frames on their way to the store, are remembered. */
function registry(): RecordRegistry {
  return StuffApi.singletonSync('/platform/idea/registry/RecordRegistry', () => new RecordRegistry());
}

/** What `log` answers: the session's lines, or that this person has no log. */
export type LogRead =
  | { ok: true; lines: LogCardLine[] }
  | { ok: false; reason: 'log-guest'; facts: Record<string, string> };

/** What `log save` answers: where the copy is, or why there is none. */
export type LogSaved =
  | { ok: true; path: string }
  | { ok: false; reason: 'log-no-home' | 'log-nothing-to-save' | 'log-already-saved'; facts: Record<string, string> };

/** What follows `prefix` in the tag that carries it. */
function tagged(row: StoredFrameRecord, prefix: string): string | undefined {
  return row.tags?.find((t) => t.startsWith(prefix))?.slice(prefix.length);
}

/** Rows out of Mongo, narrowed to the wire shape. */
function toRecord(raw: Record<string, unknown>): StoredFrameRecord {
  return {
    id: String(raw.id ?? ''),
    topic: String(raw.topic ?? ''),
    body: String(raw.body ?? ''),
    ...(Array.isArray(raw.tags) ? { tags: raw.tags as string[] } : {}),
    at: Number(raw.at ?? 0),
    seq: Number(raw.seq ?? 0),
    ...(typeof raw.commandId === 'string' && raw.commandId !== ''
      ? { commandId: raw.commandId }
      : {}),
    ...(typeof raw.relayId === 'string' && raw.relayId !== ''
      ? { relayId: raw.relayId }
      : {}),
  };
}

/**
 * What a retraction names (moderation-go-live D13, D10): the command that
 * composed a game line, or the platform ids of relayed lines (a platform's
 * delete, or its ban clearing a chatter).
 */
export interface RetractKey {
  /** The command that composed a game line. */
  readonly commandId?: string;
  /** Relayed lines' platform ids — used when `commandId` is absent. */
  readonly relayIds?: readonly string[];
}

/**
 * What a retraction changed (moderation-go-live D24): how many rows now
 * read the replacement, and the distinct owners (playerIds) whose copy
 * changed. The owner set goes only to the moderation record, to address
 * those holders' screens — it is never a frame and never a read.
 */
export interface RetractResult {
  readonly count: number;
  readonly owners: string[];
}

/**
 * What an amendment changed (forums D18): each owner's copy of the line as
 * it now reads, so the editor's catalogue can tell exactly those holders'
 * screens — each keeps its own prefix (`[Floor] Remy:`), only the `<msg>`
 * span changed. Like {@link RetractResult}'s owner set, it goes only to the
 * caller that wrote it, to address the holders — never a read.
 */
export interface AmendResult {
  readonly count: number;
  readonly amended: ReadonlyArray<{ readonly owner: string; readonly body: string }>;
}

/** The first `<msg …>…</msg>` region of a stored body (forums D18). */
const MSG_SPAN = /<msg(?:\s[^>]*)?>[\s\S]*?<\/msg>/;

/**
 * A plain-text excerpt around the first matched term.
 *
 * `recall` output is **quoted**, not re-rendered: an excerpt is
 * evidence of a match, and pasting live MML from an arbitrary corpus
 * into a new frame would let a stored body's markup act in a context
 * that never composed it.
 */
function excerpt(body: string, terms: readonly string[]): string {
  const flat = Mml.flatten(body).replace(/\s+/g, ' ').trim();
  const lower = flat.toLowerCase();
  let at = -1;
  for (const t of terms) {
    const i = lower.indexOf(t.toLowerCase());
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  if (at < 0) return flat.slice(0, 160);
  const start = Math.max(0, at - 60);
  const end = Math.min(flat.length, at + 100);
  return (
    (start > 0 ? '…' : '') + flat.slice(start, end) + (end < flat.length ? '…' : '')
  );
}

/** Split a raw search string into terms; empty input yields no terms. */
function terms(search: string): string[] {
  return search
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

/**
 * The match rule `recall` uses (audience-writes G2, owner 2026-12-11:
 * *substring, all words*): every searched word, case-insensitive, as a
 * substring of the row's text (for frames, the flattened text the player
 * read, not its markup) — `lant` finds *lantern*, `wren lantern`
 * needs both, `lanterns` does not find *lantern*.
 *
 * ⭐ For your own lines (the `frames` scope) it is THE rule: there is no
 * text index on `player_frames` (it was ~40 % of the collection's bytes),
 * and the scan is bounded by the player's own window. The wiki and forum
 * scopes still try their `$text` index first and fall back to this — the
 * same query with the index turned off.
 */
function looseMatch(
  row: Record<string, unknown>,
  fields: readonly string[],
  want: readonly string[],
): boolean {
  const hay = fields
    .map((f) => String(row[f] ?? ''))
    .join(' ')
    .toLowerCase();
  return want.every((t) => hay.includes(t.toLowerCase()));
}

/** {@link looseMatch}, asked of the store: one condition per word. */
function fragmentsIn(fields: readonly string[], want: readonly string[]): Record<string, unknown>[] {
  return want.map((t) => {
    const word = { $regex: t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    return { $or: fields.map((f) => ({ [f]: word })) };
  });
}

/**
 * ⭐ The first `limit` rows `keep` admits, a page at a time, newest first as
 * `read` sorts them (sweep-2, the capped fallback): a row the asker may not
 * have is dropped BEFORE the cap is counted, so it never costs them one they
 * may. Never past {@link FRAGMENT_CAP}, nor past {@link FRAGMENT_PAGES} pages.
 */
async function admitted(
  limit: number,
  read: (page: { sort: { _id: -1 }; limit: number; skip: number }) => Promise<Record<string, unknown>[]>,
  keep: (row: Record<string, unknown>) => boolean | Promise<boolean>,
): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  const most = Math.min(limit, FRAGMENT_CAP);
  for (let page = 0; page < FRAGMENT_PAGES; page++) {
    const rows = await read({ sort: { _id: -1 }, limit: FRAGMENT_CAP, skip: page * FRAGMENT_CAP });
    for (const row of rows) {
      if (out.length >= most) return out;
      if (await keep(row)) out.push(row);
    }
    if (rows.length < FRAGMENT_CAP) break;
  }
  return out;
}

/**
 * RecordLogic — the hot-reloadable logic singleton behind
 * {@link RecordApi}.
 *
 * Lives at `/platform/idea/api/record` (a `Stuff` singleton with no backing
 * `Template`); `RecordApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Owns the `player_frames` collection, the
 * `recall` reads over it and its two neighbours, and the nightly reset.
 *
 * ## The buffered writer
 *
 * ⚠⚠ **The frame-store write is the highest-volume write in the system
 * and must never sit on the render hot path.** `record` is therefore
 * synchronous, allocation-cheap, and does no I/O: it stamps a sequence
 * number and pushes onto an in-memory buffer. A recurring drain
 * (`record.frames.flushMs`, default 1s) does the Mongo work, one
 * `save` per row and one range delete per owner that has drifted past
 * the window.
 *
 * The cost of that choice, stated rather than hidden: up to one flush
 * interval of frames is lost if the process dies. That is the correct
 * trade for scrollback — the alternative is an awaited write inside
 * every message fan-out.
 *
 * ## The sequence number
 *
 * `seq` is monotonic **per owner** and derived from the wall clock
 * (`max(now, last + 1)`), so a fresh process starts above anything a
 * previous one wrote without reading the store first. Ordering is never
 * by `at`: a scene fans several frames in the same millisecond, and a
 * timestamp sort would shuffle them.
 *
 * @internal
 */
@Unshadowable
export class RecordLogic extends ApiLogic {
  /** Pending rows, oldest first. Drained by {@link flush}. */
  private buffer: StoredFrameRow[] = [];

  /** Last sequence number handed out, per owner. */
  private lastSeq: Map<string, number> = new Map();

  /** Inserts since this owner's window was last trimmed. */
  private sinceEvict: Map<string, number> = new Map();

  /** The drain timer; installed on first `record`, never before. */
  private writer: ScheduleHandle | null = null;

  /* ─── write ─── */

  /**
   * See {@link RecordApi.record}. Synchronous and I/O-free by contract.
   */
  @CallSecurity(RecordApiCallers)
  public record(owner: string, frame: MessageFrame): void {
    if (!owner) return;
    if (!connected()) return;
    /*
     * ⚠⚠ **A frame with no body is not scrollback.**
     *
     * `shell.control` (command-schema pushes) and `self.group` carry
     * their whole content in `payload`, and the row deliberately drops
     * `payload` — its consumers re-resolve on connect, and storing it
     * would make the highest-volume write unbounded in row size. So a
     * body-less frame stores a row that **can never be rendered**: on
     * backfill it comes back as a bare coloured bar in the transcript.
     *
     * Found by driving. It was not a cosmetic share either — measured
     * live, **32 of 75 stored rows (43%) were body-less**, so nearly
     * half of every player's retention window was spent on frames with
     * nothing in them. Dropping them at the writer is the only place
     * that fixes both the junk and the budget; a renderer-side skip
     * would still have paid for the rows.
     */
    if (!frame.body || !frame.body.trim()) return;
    // ⭐ A frame tagged never-kept (a secret shown once, D10) is not scrollback.
    if (frame.tags?.includes(MessageApi.Tags.Record.Never)) return;
    const now = Date.now();
    const prev = this.lastSeq.get(owner) ?? 0;
    const seq = now > prev ? now : prev + 1;
    this.lastSeq.set(owner, seq);
    this.buffer.push({
      owner,
      id: frame.id,
      topic: frame.topic,
      body: frame.body,
      ...(frame.tags && frame.tags.length ? { tags: [...frame.tags] } : {}),
      at: frame.meta?.timestamp ?? now,
      seq,
      ...(frame.meta?.commandId ? { commandId: frame.meta.commandId } : {}),
      ...(frame.meta?.relayId ? { relayId: frame.meta.relayId } : {}),
    });
    this.startWriter();
  }

  /**
   * See {@link RecordApi.flush}. Drains the buffer and trims any owner
   * that has drifted past the window. Safe to call concurrently — the
   * buffer is swapped out before the first await.
   */
  @CallSecurity(RecordApiCallers)
  public async flush(): Promise<void> {
    await this.drain();
  }

  /**
   * The drain itself.
   *
   * ⚠ Private and undecorated **on purpose**: the recurring writer fires
   * it from a `runRoot` frame whose caller is `null`, which no
   * `FromModule` policy admits. Splitting the gated face from the
   * internal body is the same shape `DiagnosticLogic` records — an
   * intra-singleton call must not have to satisfy the external gate.
   */
  private async drain(): Promise<void> {
    if (this.buffer.length === 0) return;
    const batch = this.buffer;
    this.buffer = [];
    if (!connected()) return;
    registry().writes(batch);

    // Frames per owner in this drain: the trim counts FRAMES (D10), so the
    // store runs to `window + slack` frames as the schema doc says, not to
    // `window` + 64 drains.
    const touched = new Map<string, number>();
    for (const row of batch) touched.set(row.owner, (touched.get(row.owner) ?? 0) + 1);
    // ⭐ One round trip for the drain, not one per frame (db-performance
    // H5): every row is an insert, so the batch is a list of docs.
    try {
      await PersistApi.saveMany(
        Collections.PlayerFrames,
        batch.map((row) => ({ doc: row as unknown as Record<string, unknown> })),
      );
    } catch (err) {
      console.warn(`[record] frame write failed (${batch.length} row(s))`, err);
    } finally {
      registry().wrote(batch);
    }

    const window = readInt(AppSettingKeys.recordFrameWindow, DEFAULT_WINDOW);
    for (const [owner, frames] of touched) {
      const n = (this.sinceEvict.get(owner) ?? 0) + frames;
      if (n < EVICT_SLACK) {
        this.sinceEvict.set(owner, n);
        continue;
      }
      this.sinceEvict.set(owner, 0);
      await this.evict(owner, window);
    }
  }

  /**
   * Trim `owner` back to the window.
   *
   * ⚠ The cut point is read from the store rather than computed, because
   * `seq` is a clock value and not a count — `high - window` would be
   * arithmetic on milliseconds. One indexed lookup of the Nth-newest row
   * and one indexed range delete.
   */
  private async evict(owner: string, window: number): Promise<void> {
    try {
      const edge = await PersistApi.find(
        Collections.PlayerFrames,
        { owner },
        { sort: { seq: -1 }, skip: window, limit: 1 },
      );
      const cut = edge[0];
      if (!cut) return;
      await PersistApi.deleteMany(Collections.PlayerFrames, {
        owner,
        seq: { $lte: Number(cut.seq) },
      });
    } catch (err) {
      console.warn('[record] window trim failed', err);
    }
  }

  /** Install the drain timer once, on first use. */
  private startWriter(): void {
    if (this.writer) return;
    this.writer = ScheduleApi.recurring(
      readInt(AppSettingKeys.recordFrameFlushMs, DEFAULT_FLUSH_MS),
      () => {
        void this.drain().catch((err) =>
          console.warn('[record] flush failed', err),
        );
      },
    );
  }

  /* ─── retract ─── */

  /**
   * See {@link RecordApi.retract}. Every owner's copy of the line — the
   * rows still in the write buffer and the stored ones — reads `body`
   * from now on. ⚠ A **write across owners**, never a read: no frame is
   * returned, so the owner-only read invariant is untouched. The owners
   * whose copy changed come back (D24) so the moderation record can tell
   * exactly those holders' screens.
   *
   * Two round trips (find the rows on the partial `commandId` index,
   * then one batch of keyed partial updates) rather than an
   * `updateMany`, which `PersistApi` does not offer; the batch form is
   * the store's one bulk write.
   */
  @CallSecurity(RecordApiCallers)
  public async retract(key: RetractKey, body: string): Promise<RetractResult> {
    const commandId = key.commandId ?? '';
    const relayIds = !commandId && key.relayIds ? new Set(key.relayIds.filter((id) => id !== '')) : null;
    if (relayIds === null ? !commandId : relayIds.size === 0) return { count: 0, owners: [] };
    const hit = (row: { commandId?: string; relayId?: string }): boolean =>
      relayIds === null ? row.commandId === commandId : row.relayId !== undefined && relayIds.has(row.relayId);
    let n = 0;
    const owners = new Set<string>();
    for (const row of this.buffer) {
      if (!hit(row)) continue;
      row.body = body;
      owners.add(row.owner);
      n++;
    }
    if (!connected()) return { count: n, owners: [...owners] };
    try {
      const rows = await PersistApi.find(
        Collections.PlayerFrames,
        relayIds === null ? { commandId } : { relayId: { $in: [...relayIds] } },
      );
      // Keyed by `{owner, seq}` — one row per owner per sequence number —
      // as a partial update that never inserts.
      const writes = rows.map((r) => ({
        doc: { owner: r.owner, seq: r.seq, body } as Record<string, unknown>,
        key: ['owner', 'seq'] as const,
        insert: false,
      }));
      if (writes.length > 0) {
        await PersistApi.saveMany(Collections.PlayerFrames, writes);
      }
      for (const r of rows) if (typeof r.owner === 'string') owners.add(r.owner);
      n += writes.length;
    } catch (err) {
      // Loud: a retraction that did not reach the store would come back
      // on the next reconnect's backfill.
      console.error('[record] retraction write failed', err);
      throw err;
    }
    return { count: n, owners: [...owners] };
  }

  /* ─── amend ─── */

  /**
   * See {@link RecordApi.amend}. Every owner's copy of the line — the rows
   * still in the write buffer and the stored ones — has its first `<msg>`
   * region replaced by `span`; a copy with no such region (retracted, or
   * composed before the region existed) is left as it is. ⚠ A write
   * across owners, never a read, as {@link retract} is.
   */
  @CallSecurity(RecordApiCallers)
  public async amend(key: { commandId: string }, span: string): Promise<AmendResult> {
    const commandId = key.commandId;
    if (!commandId || !MSG_SPAN.test(span)) return { count: 0, amended: [] };
    const amended = new Map<string, string>();
    let n = 0;
    for (const row of this.buffer) {
      if (row.commandId !== commandId || !MSG_SPAN.test(row.body)) continue;
      row.body = row.body.replace(MSG_SPAN, () => span);
      amended.set(row.owner, row.body);
      n++;
    }
    if (!connected()) return { count: n, amended: [...amended].map(([owner, body]) => ({ owner, body })) };
    try {
      const rows = await PersistApi.find(Collections.PlayerFrames, { commandId });
      const writes: Array<{ doc: Record<string, unknown>; key: readonly ['owner', 'seq']; insert: false }> = [];
      for (const r of rows) {
        const body = typeof r.body === 'string' ? r.body : '';
        if (typeof r.owner !== 'string' || !MSG_SPAN.test(body)) continue;
        const next = body.replace(MSG_SPAN, () => span);
        writes.push({ doc: { owner: r.owner, seq: r.seq, body: next }, key: ['owner', 'seq'] as const, insert: false });
        amended.set(r.owner, next);
      }
      if (writes.length > 0) await PersistApi.saveMany(Collections.PlayerFrames, writes);
      n += writes.length;
    } catch (err) {
      // Loud: an edit that did not reach the store comes back unedited on
      // the next reconnect's backfill.
      console.error('[record] amendment write failed', err);
      throw err;
    }
    return { count: n, amended: [...amended].map(([owner, body]) => ({ owner, body })) };
  }

  /* ─── read ─── */

  /** `owner`'s frames no drain has taken yet, oldest first. */
  private pendingOf(owner: string): StoredFrameRow[] {
    return this.buffer.filter((r) => r.owner === owner);
  }

  /**
   * See {@link RecordApi.recent}. Oldest→newest, so the client can
   * append the result to an empty buffer in arrival order.
   *
   * ⭐ The **pending buffer is included**. Without it a reconnect one
   * second after a frame arrived would silently miss it, and the store
   * would appear to lose exactly the frames closest to the thing the
   * player was doing when they dropped.
   */
  @CallSecurity(RecordApiCallers)
  public async recent(
    owner: string,
    limit: number,
  ): Promise<StoredFrameRecord[]> {
    if (!owner) return [];
    const pending = this.pendingOf(owner).map((r) => toRecord(r as unknown as Record<string, unknown>));
    if (!connected()) return pending.slice(-limit);

    let stored: StoredFrameRecord[] = [];
    try {
      const rows = await PersistApi.find(
        Collections.PlayerFrames,
        { owner },
        { sort: { seq: -1 }, limit },
      );
      stored = rows.map(toRecord).reverse();
    } catch (err) {
      console.warn('[record] backfill read failed', err);
    }
    const seen = new Set(stored.map((r) => r.seq));
    const merged = [...stored, ...pending.filter((r) => !seen.has(r.seq))];
    return merged.slice(-limit);
  }

  /* ─── the session's log ─── */

  /** See {@link RecordApi.sessionStarts}. */
  @CallSecurity(RecordApiCallers)
  public sessionStarts(owner: string): void {
    if (owner) this.sessionOf(owner);
  }

  /** Where `owner`'s session began: here, when none is under way. */
  private sessionOf(owner: string): number {
    return registry().sessionOf(owner, Math.max(Date.now(), (this.lastSeq.get(owner) ?? 0) + 1));
  }

  /** See {@link RecordApi.sessionEnds}. */
  @CallSecurity(RecordApiCallers)
  public sessionEnds(owner: string): void {
    registry().endSession(owner);
  }

  /** See {@link RecordApi.sessionLog}. */
  @CallSecurity(RecordApiCallers)
  public async sessionLog(owner: string, person: Stuff | null): Promise<LogRead> {
    if (this.homeOf(person) === null) return { ok: false, reason: 'log-guest', facts: {} };
    return { ok: true, lines: await this.readLog(owner) };
  }

  /** Where `person` keeps things; a guest, whose frames are not kept either, has nowhere. */
  private homeOf(person: Stuff | null): string | null {
    return person !== null && MixinApi.isWorkspace(person) ? person.getHomePath() : null;
  }

  /** See {@link RecordApi.saveSessionLog}. */
  @CallSecurity(RecordApiCallers)
  public async saveSessionLog(owner: string, person: Stuff | null, name: string): Promise<LogSaved> {
    const home = this.homeOf(person);
    if (home === null) return { ok: false, reason: 'log-no-home', facts: {} };
    const lines = await this.readLog(owner);
    if (lines.length === 0) return { ok: false, reason: 'log-nothing-to-save', facts: {} };
    // A file name, whatever was typed: the answer says what it became.
    const leaf = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'log';
    const path = `${home}/logs/${leaf}`;
    if ((await DocumentApi.read(path)) !== null) return { ok: false, reason: 'log-already-saved', facts: { name: leaf } };
    await DocumentApi.save(
      path,
      'log',
      {
        savedAt: Date.now(),
        lines: lines.map((l) => `${new Date(l.at).toISOString()} ${l.level} ${l.category ?? '-'}: ${Mml.flatten(l.text)}`),
      },
      'new',
    );
    return { ok: true, path: `~/logs/${leaf}` };
  }

  /**
   * The newest {@link LOG_LINES} log lines since `owner` signed in, oldest
   * first. The store reads the owner's rows from the session's start and no
   * further back (`{owner, seq}`), and stops at the last it needs.
   *
   * What the store has not got yet is taken first, so a line said a moment
   * ago is in it. An access token reads it as it reads `recall`'s frames.
   */
  private async readLog(owner: string): Promise<LogCardLine[]> {
    const noRead = AccessApi.agentRefusal('read', null);
    if (noRead !== null) throw noRead;
    if (!owner || !connected() || ExecutionContextApi.getActingAgent()?.bounded() === true) return [];
    const since = this.sessionOf(owner);
    const unstored = [...registry().beingWritten(owner), ...this.pendingOf(owner)].filter(
      (r) => r.seq >= since && r.tags?.includes(MessageApi.Tags.Log.Line),
    );
    const stored = await PersistApi.find(
      Collections.PlayerFrames,
      { owner, seq: { $gte: since }, tags: MessageApi.Tags.Log.Line },
      { sort: { seq: -1 }, limit: LOG_LINES },
    );
    const bySeq = new Map([...stored.map(toRecord), ...unstored].map((r) => [r.seq, r]));
    const rows = [...bySeq.values()].sort((a, b) => a.seq - b.seq).slice(-LOG_LINES);
    const details = await this.detailsOf(rows.map((r) => tagged(r, REF_TAG)).filter((ref) => ref !== undefined));
    return rows.map((r) => {
      const category = tagged(r, 'category:');
      const detail = details.get(tagged(r, REF_TAG) ?? '');
      return {
        at: r.at,
        level: tagged(r, 'level:') as LogLevel,
        ...(category === undefined ? {} : { category }),
        text: detail === undefined ? r.body : Mml.compose`${Mml.fromMarkup(r.body)}\n${detail}`.toString(),
      };
    });
  }

  /**
   * What went wrong under each reference, of those `errors` would show the
   * person asking: the listing itself is asked, so no frame ever carries it.
   */
  private async detailsOf(refs: readonly string[]): Promise<Map<string, string>> {
    if (refs.length === 0) return new Map();
    const rows = await DiagnosticApi.list({ ref: refs, limit: refs.length });
    return new Map(rows.map((d) => [d.ref ?? '', d.message]));
  }

  /* ─── recall ─── */

  /** See {@link RecordApi.recall}. */
  @CallSecurity(RecordApiCallers)
  public async recall(
    owner: string,
    scope: RecallScope,
    search: string,
  ): Promise<RecallHit[]> {
    // ⭐ Through an access token (cms D8): no `read`, refused — recall is at
    // no path, so the scope alone is asked; with `read`, only what lies
    // inside the token's extent is answered, and nothing says what was
    // left out (a count would be the leak).
    const noRead = AccessApi.agentRefusal('read', null);
    if (noRead !== null) throw noRead;
    const want = terms(search);
    if (want.length === 0) return [];
    const limit = readInt(
      AppSettingKeys.recordRecallLimit,
      DEFAULT_RECALL_LIMIT,
    );
    if (!connected()) return [];
    const agent = ExecutionContextApi.getActingAgent();
    if (scope === 'frames') {
      // ⚠ A stored frame records no place it was heard (owner, topic,
      // body, tags, time — never where), so it is outside every extent:
      // an extent-held token recalls no frame at all. Fail closed (D8).
      if (agent?.bounded() === true) return [];
      return this.recallFrames(owner, want, limit);
    }
    // A page and a post are at a path — a page's own, a post's subject's.
    const within = (path: string): boolean => agent === null || agent.covers(path);
    if (scope === 'wiki') return this.recallWiki(want, limit, within);
    return this.recallForums(want, limit, within);
  }

  /**
   * ⚠⚠ **Owner-only, and the owner is a parameter the caller cannot
   * choose** — `RecordApi` derives it from the acting context and there
   * is no overload that takes one. The gate is on the STORE rather than
   * on each frame because the frames are not all self-addressed: a room
   * frame you received names other people, so the store contains
   * third-party content by construction and per-frame filtering could
   * never be made correct.
   */
  private async recallFrames(
    owner: string,
    want: string[],
    limit: number,
  ): Promise<RecallHit[]> {
    if (!owner) return [];
    // ⭐ One read of the owner's own window, newest first (D9): the store
    // holds at most `window + slack` frames per player, so this is bounded
    // by what the player could ever recall. Not the pending buffer — a
    // frame is searchable once it is flushed (within a second).
    const window = readInt(AppSettingKeys.recordFrameWindow, DEFAULT_WINDOW);
    const all = await PersistApi.find(
      Collections.PlayerFrames,
      { owner },
      { sort: { seq: -1 }, limit: window + EVICT_SLACK },
    );
    // ⭐ Matched against what the player READ — the flattened text, not the
    // stored markup (an audit found `recall quot` matched every quoted line,
    // and a search for `"` or `'` matched nothing).
    const rows = all
      .filter((r) => looseMatch({ body: Mml.flatten(String(r.body ?? '')) }, ['body'], want))
      .slice(0, limit);
    return rows.map((r) => ({
      scope: 'frames' as const,
      title: String(r.topic ?? ''),
      excerpt: excerpt(String(r.body ?? ''), want),
      at: Number(r.at ?? 0),
    }));
  }

  private async recallWiki(
    want: string[],
    limit: number,
    within: (path: string) => boolean,
  ): Promise<RecallHit[]> {
    let rows: Record<string, unknown>[] = [];
    try {
      rows = await PersistApi.find(
        Collections.Wiki,
        { $text: { $search: want.join(' ') } },
        { limit },
      );
    } catch {
      rows = [];
    }
    // ⚠ Soft-deleted pages stop resolving for readers, so they must stop
    // resolving here too — a search that surfaces a deleted page is a
    // back door around the delete.
    const shown = (r: Record<string, unknown>): boolean =>
      r.deletedAt == null && within(`${WikiPage.zonePathFor(String(r.namespace ?? ''))}/${String(r.slug ?? '')}`);
    if (rows.length === 0) {
      // The live pages, newest first, holding every word somewhere — along
      // `{deletedAt, _id}`, so it stops at the page it needs.
      const words = fragmentsIn(['title', 'body'], want);
      rows = await admitted(
        limit,
        (page) => PersistApi.find(Collections.Wiki, { deletedAt: null, $and: words }, page),
        shown,
      );
    }
    return rows
      .filter(shown)
      .map((r) => {
        const handle = `${String(r.namespace ?? '')}:${String(r.slug ?? '')}`;
        return {
          scope: 'wiki' as const,
          title: String(r.title ?? handle),
          excerpt: excerpt(String(r.body ?? ''), want),
          command: `wiki read ${handle}`,
        };
      });
  }

  private async recallForums(
    want: string[],
    limit: number,
    within: (path: string) => boolean,
  ): Promise<RecallHit[]> {
    let rows: Record<string, unknown>[] = [];
    try {
      rows = await PersistApi.find(
        Collections.ForumEntries,
        { $text: { $search: want.join(' ') } },
        { limit },
      );
    } catch {
      rows = [];
    }
    // ⭐ A post is its subject's record, read by the subject's readers (the
    // floor build, D22): a hit on a subject the asker may not read is no hit.
    const readableTo = async (r: Record<string, unknown>): Promise<boolean> => {
      const subject = String(r.subject ?? '');
      return subject.startsWith('/') && within(subject) && (await AccessApi.mayRead(subject));
    };
    const readable: Record<string, unknown>[] = [];
    if (rows.length > 0) {
      for (const r of rows) if (await readableTo(r)) readable.push(r);
    } else {
      // The posts of the subjects the asker may read, newest first, holding
      // every word somewhere: the privacy rule narrows the read itself, and
      // is asked of each hit again.
      const actor: unknown = ExecutionContextApi.getActor();
      const subjects = actor instanceof Stuff ? await SubjectApi.readableBy(actor) : [];
      const paths = subjects.map((s) => s.getPath()).filter(within);
      const words = fragmentsIn(['title', 'body'], want);
      readable.push(...(await admitted(
        limit,
        (page) => PersistApi.find(Collections.ForumEntries, { subject: { $in: paths }, $and: words }, page),
        readableTo,
      )));
    }
    return readable.map((r) => {
      // A post has no title of its own; the thread it hangs under is the
      // addressable thing, so a post's hit opens its root.
      const threadId = String((r.parent as string | null) ?? r._id ?? '');
      const title = String(r.title ?? '') || 'a reply';
      return {
        scope: 'forums' as const,
        title,
        excerpt: excerpt(String(r.body ?? ''), want),
        command: `forum read ${String(r.subject)} ${threadId}`,
      };
    });
  }

  /* ─── the nightly reset ─── */

  /** See {@link RecordApi.wipe}. */
  @CallSecurity(RecordApiCallers)
  public async wipe(opts: { dryRun: boolean }): Promise<WipeReport> {
    const started = Date.now();
    const lines: WipeLine[] = [];
    if (!connected()) {
      return { dryRun: opts.dryRun, lines, removed: 0, kept: 0, ms: 0 };
    }

    for (const name of Object.keys(RESET_DISPOSITIONS) as Collections[]) {
      const d = RESET_DISPOSITIONS[name];
      if (d.verb === 'keep') {
        lines.push({ collection: name, verb: 'keep', count: 0 });
        continue;
      }
      const filter = d.verb === 'wipe-except' ? { $nor: [d.keep] } : {};
      try {
        // ⚠ A dry run must READ the same predicate the enforce path
        // deletes on. Counting a different query is how a dry run
        // reassures you about a wipe that then takes something else.
        const doomed = opts.dryRun || name === Collections.Documents ? await PersistApi.find(name, filter) : [];
        if (opts.dryRun) {
          lines.push({ collection: name, verb: d.verb, count: doomed.length });
        } else {
          const n = await PersistApi.deleteMany(name, filter);
          // ⭐ Whatever is tracked from the documents (who holds a seat) is told
          // each one went: the wipe takes them past their store.
          for (const kind of new Set(doomed.map((row) => row.kind))) if (typeof kind === 'string') TrackedApi.kindWritten(kind);
          if (name === Collections.HolderSnapshots) TrackedApi.recordsTaken();
          lines.push({ collection: name, verb: d.verb, count: n });
        }
      } catch (err) {
        console.error(`[reset] ${name} failed`, err);
        lines.push({ collection: name, verb: d.verb, count: -1 });
      }
    }

    const removed = lines
      .filter((l) => l.verb !== 'keep' && l.count > 0)
      .reduce((a, l) => a + l.count, 0);
    const kept = lines.filter((l) => l.verb === 'keep').length;
    const report: WipeReport = {
      dryRun: opts.dryRun,
      lines,
      removed,
      kept,
      ms: Date.now() - started,
    };

    /*
     * ⚠⚠ **Loud, always, and loudest on a dry run.** Destructive work
     * whose only record is a return value is destructive work nobody
     * can audit after the fact, and there is no reflog here.
     */
    console.warn(
      `[reset] ${opts.dryRun ? 'DRY RUN — nothing removed' : 'ENFORCED'}: ` +
        `${removed} rows across ${lines.filter((l) => l.verb !== 'keep').length} ` +
        `collections in ${report.ms}ms; ${kept} kept`,
    );
    for (const l of lines) {
      if (l.verb === 'keep') continue;
      if (l.count === 0) continue;
      console.warn(
        `[reset]   ${l.collection}: ${l.count === -1 ? 'FAILED' : l.count}`,
      );
    }

    // In-memory state that mirrors wiped rows has to go with them, or
    // the next flush writes frames back into a store that was just
    // emptied — with sequence numbers a fresh session would then
    // disagree with.
    if (!opts.dryRun) {
      this.buffer = [];
      this.lastSeq.clear();
      this.sinceEvict.clear();
    }
    return report;
  }

  /* ─── test seams ─── */

  /** Drop every buffered row and per-owner counter (per-test isolation). */
  @CallSecurity(RecordApiCallers)
  public _clearAll(): void {
    this.buffer = [];
    this.lastSeq.clear();
    this.sinceEvict.clear();
    registry().clear();
    if (this.writer) {
      ScheduleApi.cancel(this.writer);
      this.writer = null;
    }
  }

  /** How many rows are waiting to be drained. */
  @CallSecurity(RecordApiCallers)
  public _pendingCount(): number {
    return this.buffer.length;
  }

  /**
   * Force the window trim for one owner, skipping the slack counter.
   * The eviction property is about the BOUND, not about when the trim
   * happens to run, and a test that had to push 64 frames to see it
   * would be testing the slack constant.
   */
  @CallSecurity(RecordApiCallers)
  public async _evictNow(owner: string): Promise<void> {
    await this.evict(
      owner,
      readInt(AppSettingKeys.recordFrameWindow, DEFAULT_WINDOW),
    );
  }
}
