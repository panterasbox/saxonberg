// ArchiveLogic — the hot-reloadable logic singleton behind ArchiveApi.
// (Doc comment on the class so @internal lands on the reflection.)

import { RecordCopy } from '../../../../backend/RecordCopy';
import { ArchiveStore, KEEP_ON_BOX, OFF_BOX_DAYS } from '../../../../backend/ArchiveStore';
import { KeyShares } from '../../../../backend/KeyShares';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { AppApi } from '../../../api/app';
import { PlayerApi } from '../../../api/player';
import { ParcelApi } from '../../../api/parcel';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { CommandApi } from '../../../api/command';
import { Mml } from '../../../api/mml';
import { OpsPaths } from '../../../lib/paths';
import ArchiveEvent, {
  type ArchiveCopyFacts,
  type ArchiveCopyFailure,
  type ArchiveDrillFacts,
  type ArchiveEventFields,
  type ArchiveEventKind,
  type ArchiveHands,
  type ArchiveReKeyFacts,
  type ArchiveRestoreFacts,
} from '../../../lib/archive/ArchiveEvent';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { ArchiveAct, ArchiveDashboard } from '../../../api/archive';

const ArchiveApiCallers = SecurityPolicies.FromModule('/api/archive#ArchiveApi');

/** The statute seat that keeps the archive. */
const ARCHIVIST = 'archivist';

/** The copy's hour when nobody set one: 04:00 server time. */
const DEFAULT_COPY_HOUR = 4;

/** How many acts `archive log` shows by default. */
const LOG_ACTS = 50;

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The hot-reloadable logic singleton behind {@link ArchiveApi}: the nightly
 * copy, its schedule, and the words of `archive` and `archive log`.
 *
 * @internal every method is gated to the facade.
 */
export class ArchiveLogic extends ApiLogic {
  /** See {@link ArchiveApi.dashboard}. */
  @CallSecurity(ArchiveApiCallers)
  public async dashboard(): Promise<ArchiveDashboard> {
    const { CompactApi } = await import('../../../api/compact');
    const now = Date.now();
    // ⭐ The key in force is the newest re-key's; a re-split counts only when
    // it split THAT key, after it was made (an old pair re-split says nothing).
    const reKey = await newestOf('re-key');
    const keyEvent = reKey
      ? ((await newestReSplitOf((reKey.facts as ArchiveReKeyFacts).key, reKey.at)) ?? reKey)
      : null;
    const configured = await copiesConfigured();
    const lastCopy = await newestOf('copy');
    const lastDrill = await newestOf('drill');
    const lastRestore = await newestOf('restore');
    return {
      keptBy: `The archive · kept by ${await CompactApi.seatWords(ARCHIVIST)}`,
      key: keyEvent ? `Key: ${await keyWords(keyEvent.facts as ArchiveHands)}` : null,
      copy: !configured && !lastCopy ? 'Copies are not configured on this server.' : await copyLine(lastCopy, now),
      kept: `Kept: the newest ${KEEP_ON_BOX} on the box, ${offBoxDays()} days off the box`,
      drill: await drillLine(lastDrill, now),
      restore: restoreLine(lastRestore, now),
    };
  }

  /** See {@link ArchiveApi.log}. */
  @CallSecurity(ArchiveApiCallers)
  public async log(limit: number = LOG_ACTS): Promise<ArchiveAct[]> {
    const now = Date.now();
    // The newest rows, newest first, over the `{at: -1}` index (sweep-2 D39).
    const rows = await ArchiveEvent.find<ArchiveEvent>(
      {},
      { sort: { at: -1 }, limit: Math.max(1, Math.min(limit, 500)) },
    );
    return Promise.all(rows.map((r) => actOf(r.toFields(), now)));
  }

  /** See {@link ArchiveApi.copy}. */
  @CallSecurity(ArchiveApiCallers)
  public async copy(opts: { late?: boolean; at?: number } = {}): Promise<ArchiveAct | null> {
    const row = await copyNow(opts.at ?? Date.now(), opts.late === true);
    return row ? actOf(row.toFields(), Date.now()) : null;
  }

  /**
   * How long until the next night, on the WALL clock (the copy protects real
   * data on a real night, as the wipe runs on real time). Read afresh each
   * night, so a changed hour takes effect the following night.
   */
  @CallSecurity(ArchiveApiCallers)
  public msToNextNight(): number {
    const now = Date.now();
    return nextHourAt(now, copyHourImpl()) - now;
  }

  /** The night's copy (see {@link ArchiveApi.armNightly}). */
  @CallSecurity(ArchiveApiCallers)
  public async night(): Promise<void> {
    await copyNow(Date.now(), false);
  }

  /** See {@link ArchiveApi.copyIfMissed}. */
  @CallSecurity(ArchiveApiCallers)
  public async copyIfMissed(): Promise<void> {
    if (!(await copiesConfigured())) {
      console.warn('[archive] no late copy: copies are not configured on this server');
      return;
    }
    // A night whose copy landed nowhere (or was never made) is not a copy.
    const last = await newestLandedCopy();
    // ⭐ A night is MISSED only by a server that copied before: a fresh
    // database has missed nothing, and its first copy is the hour's.
    if (!last) return;
    const now = Date.now();
    if (last.at >= lastHourAt(now, copyHourImpl())) return;
    await copyNow(now, true);
  }

  /** See {@link ArchiveApi.copyHour}. */
  @CallSecurity(ArchiveApiCallers)
  public copyHour(): number {
    return copyHourImpl();
  }
}

/* ───────────────────────────── the log ───────────────────────────── */

/** The newest act of any of `kinds`, or null. */
async function newestOf(...kinds: ArchiveEventKind[]): Promise<ArchiveEvent | null> {
  const rows = await ArchiveEvent.find<ArchiveEvent>(
    { kind: { $in: kinds } },
    { sort: { at: -1 }, limit: 1 },
  );
  return rows[0] ?? null;
}

/**
 * The newest `re-split` of the key fingerprinted `key` taken after `after`
 * — an older key's re-split says nothing about the key in force.
 */
async function newestReSplitOf(key: string, after: number): Promise<ArchiveEvent | null> {
  const rows = await ArchiveEvent.find<ArchiveEvent>({ kind: 're-split' }, { sort: { at: -1 }, limit: 50 });
  return rows.find((r) => r.at >= after && (r.facts as { key?: string }).key === key) ?? null;
}

/** The newest copy that landed somewhere (on the box or off it), or null. */
async function newestLandedCopy(): Promise<ArchiveEvent | null> {
  const rows = await ArchiveEvent.find<ArchiveEvent>({ kind: 'copy' }, { sort: { at: -1 }, limit: 50 });
  return rows.find((r) => {
    const f = r.facts as { box?: boolean; offBox?: boolean };
    return f.box === true || f.offBox === true;
  }) ?? null;
}

/* ───────────────────────────── the copy ───────────────────────────── */

/** The copy's hour as set (`archive.copyHour`), else 04:00. */
function copyHourImpl(): number {
  const raw = AppApi.setting(AppSettingKeys.archiveCopyHour);
  const h = Number(raw);
  return raw !== '' && Number.isInteger(h) && h >= 0 && h <= 23 ? h : DEFAULT_COPY_HOUR;
}

/** The stand-in's (and the runbook's) retention, in days. */
function offBoxDays(): number {
  const days = Number(process.env.ARCHIVE_OFFBOX_DAYS);
  return Number.isFinite(days) && days > 0 ? days : OFF_BOX_DAYS;
}

/** The env's three settings, when all are set. */
function envOf(): { recipient: string; store: ArchiveStore } | null {
  const recipient = process.env.ARCHIVE_RECIPIENT;
  const store = ArchiveStore.fromEnv();
  return recipient && store ? { recipient, store } : null;
}

/**
 * ⭐ Configured means four things (D11): the public key, the box's directory
 * and off-box storage are set, and the log holds a key — a copy sealed to a
 * key nobody split is a copy nobody can open.
 */
async function copiesConfigured(): Promise<boolean> {
  return envOf() !== null && (await newestOf('re-key')) !== null;
}

/** Make, land and record one copy taken at `at`; null when not configured. */
async function copyNow(at: number, late: boolean): Promise<ArchiveEvent | null> {
  const env = envOf();
  const keyed = await newestOf('re-key');
  if (!env || !keyed) {
    console.warn('[archive] no copy: copies are not configured on this server');
    return null;
  }
  const key = KeyShares.keyOf(env.recipient);
  const lateMark = late ? { late: true as const } : {};
  if ((keyed.facts as ArchiveReKeyFacts).key !== key) {
    // ⚠ A key that is not the log's newest (a deploy that reverted the env
    // after a re-key): a copy sealed to it might never open. Loud, and
    // nothing written.
    const facts: ArchiveCopyFacts = {
      collections: 0, bytes: 0, fingerprint: '', key, box: false, offBox: false,
      failure: 'key-mismatch', ...lateMark,
    };
    const row = new ArchiveEvent({ at, kind: 'copy', outcome: 'failed', facts });
    await row.save();
    console.error('[archive] copy FAILED: this server\'s key is not the archive\'s newest; no copy was made');
    return row;
  }
  let collections: Awaited<ReturnType<typeof ArchiveStore.readWorld>>;
  let sealed: Awaited<ReturnType<typeof RecordCopy.seal>>;
  try {
    collections = await ArchiveStore.readWorld();
    sealed = await RecordCopy.seal(collections, env.recipient, at);
  } catch (err) {
    // @quiet the failure is recorded below, as a failed copy on the archive's public log.
    // ⚠ Recorded, never swallowed: a night that could not read or seal is a
    // failed copy on the log, so `archive` does not go on showing the last good one.
    const facts: ArchiveCopyFacts = {
      collections: 0, bytes: 0, fingerprint: '', key, box: false, offBox: false,
      failure: 'read-failed', ...lateMark,
    };
    const row = new ArchiveEvent({ at, kind: 'copy', outcome: 'failed', facts });
    await row.save();
    console.error('[archive] copy FAILED: the database could not be read or sealed', err);
    return row;
  }
  const landing = await env.store.land(sealed.bytes, at);
  const failure: ArchiveCopyFailure | undefined = landing.failure;
  const facts: ArchiveCopyFacts = {
    collections: Object.keys(collections).length,
    bytes: sealed.bytes.byteLength,
    fingerprint: sealed.fingerprint,
    key,
    box: landing.box,
    offBox: landing.offBox,
    ...(failure ? { failure } : {}),
    ...lateMark,
  };
  const row = new ArchiveEvent({ at, kind: 'copy', outcome: failure ? 'failed' : 'ok', facts });
  await row.save();
  console.warn(
    `[archive] copy ${failure ? `FAILED (${failure})` : 'made'}${late ? ' (late)' : ''}: ` +
      `${facts.collections} collections, ${facts.bytes} bytes, ${sealed.fingerprint} · ` +
      `box ${landing.box ? 'yes' : 'no'} · off-box ${landing.offBox ? 'yes' : 'no'}`,
  );
  return row;
}

/* ─────────────────────────── the schedule ─────────────────────────── */

/** The next `hour`:00 strictly after `now`, local time. */
function nextHourAt(now: number, hour: number): number {
  const d = new Date(now);
  const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, 0, 0, 0).getTime();
  return at > now ? at : new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, hour, 0, 0, 0).getTime();
}

/** The latest `hour`:00 at or before `now`, local time. */
function lastHourAt(now: number, hour: number): number {
  const d = new Date(now);
  const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, 0, 0, 0).getTime();
  return at <= now ? at : new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, hour, 0, 0, 0).getTime();
}

/* ──────────────────────────── the words ──────────────────────────── */

/** `04:00`, local. */
function clock(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** `today`, `5 Dec`, or `5 Dec 2025` in another year. */
function dayWords(at: number, now: number): string {
  const d = new Date(at);
  const n = new Date(now);
  if (d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()) {
    return 'today';
  }
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]!}`;
  return d.getFullYear() === n.getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

/** The dashboard's when: `04:00 today`, `5 Dec`. */
function whenWords(at: number, now: number): string {
  const day = dayWords(at, now);
  return day === 'today' ? `${clock(at)} today` : day;
}

/** `9f3c…a71e`. */
function shortFingerprint(fingerprint: string): string {
  return fingerprint.length > 10 ? `${fingerprint.slice(0, 4)}…${fingerprint.slice(-4)}` : fingerprint;
}

/** `14.2 MB`. */
function sizeWords(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** A reason row's words, tags stripped; a missing row throws (CourtLogic's precedent). */
async function rowWords(code: string, facts: Record<string, unknown> = {}): Promise<string> {
  const worded = await CommandApi.wordReason(code, facts);
  if (worded === null) throw new Error(`ArchiveLogic: the row '${code}' did not word`);
  return Mml.stripTags(worded.line.toString());
}

/**
 * A holder's stored name, else `fallback` — never the player id (a name, never
 * an id, on anything everyone reads; a wiped night leaves no stored name).
 */
async function nameOf(playerId: string, fallback: string): Promise<string> {
  return (await PlayerApi.storedNameOf(playerId)) ?? fallback;
}

/**
 * Who holds the Archivist's share BY TITLE now (D16): the title of the
 * share's document → its organization's appointing-authority office → that
 * office's holder. Null while the seat is vacant.
 */
async function shareHolderByTitle(): Promise<string | null> {
  const owner = await ParcelApi.ownerOf(OpsPaths.ShareArchivist);
  if (!owner || owner.kind !== 'organization') {
    throw new Error(`ArchiveLogic: ${OpsPaths.ShareArchivist} is not titled to an organization`);
  }
  const org = await StuffApi.singleton<Stuff>(owner.templatePath);
  const authority = MixinApi.isOrganization(org) ? org.getAppointingAuthority() : null;
  if (!authority || authority.kind !== 'office') {
    throw new Error(`ArchiveLogic: ${owner.templatePath} does not answer to an office`);
  }
  const { CompactApi } = await import('../../../api/compact');
  const held = await CompactApi.officeHolderOf(authority.office);
  return held.kind === 'seated' ? held.holderPlayerId : null;
}

/**
 * ⭐ The key line (D16) — a comparison, not a timestamp: who really took the
 * Archivist's share at the last re-key or re-split, against who holds it by
 * title now.
 */
async function keyWords(last: ArchiveHands): Promise<string> {
  const now = await shareHolderByTitle();
  if (last.archivist === null) {
    if (now === null) return "split in two · the Prime Minister holds both shares while the Archivist's seat is vacant";
    const name = await nameOf(now, 'the new Archivist');
    return `split in two · the Archivist's share is ${name}'s by title, but the key has not been re-split since ${name} was appointed — the Prime Minister still holds both`;
  }
  if (now === last.archivist) {
    return last.archivistName
      ? `split in two · the Prime Minister and the Archivist (${last.archivistName}) each hold one`
      : 'split in two · the Prime Minister and the Archivist each hold one';
  }
  const former = last.archivistName ?? 'the former Archivist';
  if (now === null) {
    return `split in two · the Archivist's seat is vacant, but the key has not been re-keyed since ${former} left it — ${former} still holds a share`;
  }
  const name = await nameOf(now, 'the new Archivist');
  return `split in two · the Archivist's share is ${name}'s by title, but the key has not been re-split since ${name} was appointed — ${former} still holds a share`;
}

/** Where a copy landed, in the dashboard's words. */
function placesWords(f: ArchiveCopyFacts): string {
  if (f.box && f.offBox) return 'on the box and in off-box storage';
  if (f.box) return 'on the box only';
  if (f.offBox) return 'in off-box storage only';
  return 'nowhere';
}

/** Where a copy landed, in the log's words. */
function placesShort(f: ArchiveCopyFacts): string {
  if (f.box && f.offBox) return 'box + off-box';
  if (f.box) return 'box only';
  if (f.offBox) return 'off-box only';
  return 'nowhere';
}

/** `58 collections · 14.2 MB`. */
function copyMeasure(f: ArchiveCopyFacts): string {
  return `${f.collections.toLocaleString('en-US')} collections · ${sizeWords(f.bytes)}`;
}

/** The dashboard's copy line. */
async function copyLine(row: ArchiveEvent | null, now: number): Promise<string> {
  if (!row) return 'Last copy: never';
  const f = row.facts as ArchiveCopyFacts;
  if (row.outcome === 'failed' && f.failure) {
    return `Last copy: FAILED at ${whenWords(row.at, now)} — ${await rowWords(`archive-copy-${f.failure}`)}`;
  }
  const when = `${whenWords(row.at, now)}${f.late ? ' (late: the server was down at the hour)' : ''}`;
  return `Last copy: ${when} · ${copyMeasure(f)} · fingerprint ${shortFingerprint(f.fingerprint)} · ${placesWords(f)}`;
}

/** `the Prime Minister and the Archivist (Wren)`, or `… the Archivist's share (vacant)`. */
function handsWords(h: ArchiveHands, joiner: string): string {
  return h.archivist === null
    ? `the Prime Minister${joiner}the Archivist's share (vacant)`
    : h.archivistName
      ? `the Prime Minister${joiner}the Archivist (${h.archivistName})`
      : `the Prime Minister${joiner}the Archivist`;
}

/** The dashboard's drill line. */
async function drillLine(row: ArchiveEvent | null, now: number): Promise<string> {
  if (!row) return 'Last drill: never';
  const f = row.facts as ArchiveDrillFacts;
  const when = whenWords(row.at, now);
  if (!f.passed) return `Last drill: ${when} · FAILED — ${await rowWords(`archive-drill-${f.failure ?? 'digest-mismatch'}`)}`;
  const held = f.archivist === null ? 'the Prime Minister' : (f.archivistName ?? 'the Archivist');
  return `Last drill: ${when} · passed · both shares (Prime Minister, Archivist's share held by ${held})`;
}

/** The dashboard's restore line. */
function restoreLine(row: ArchiveEvent | null, now: number): string {
  if (!row) return 'Last restore: never';
  const f = row.facts as ArchiveRestoreFacts;
  const why = row.reason ? ` · "${row.reason}"` : '';
  return `Last restore: ${whenWords(row.at, now)} · ${f.added.toLocaleString('en-US')} rows added, 0 overwritten${why}`;
}

/** One row as a line of `archive log`. */
async function actOf(fields: ArchiveEventFields, now: number): Promise<ArchiveAct> {
  const head = { at: fields.at, kind: fields.kind, outcome: fields.outcome, day: dayWords(fields.at, now), time: clock(fields.at) };
  const why = fields.reason ? ` · "${fields.reason}"` : '';
  switch (fields.kind) {
    case 'copy': {
      const f = fields.facts as ArchiveCopyFacts;
      const late = f.late ? ' · late' : '';
      if (fields.outcome === 'failed' && f.failure) {
        return { ...head, detail: `FAILED — ${await rowWords(`archive-copy-${f.failure}`)}${late}` };
      }
      return { ...head, detail: `${copyMeasure(f)} · ${shortFingerprint(f.fingerprint)} · ${placesShort(f)}${late}` };
    }
    case 'drill': {
      const f = fields.facts as ArchiveDrillFacts;
      const opened = `opened ${dayWords(f.copyAt, now)} ${clock(f.copyAt)}'s copy`;
      const verdict = f.passed ? 'passed' : `FAILED — ${await rowWords(`archive-drill-${f.failure ?? 'digest-mismatch'}`)}`;
      return { ...head, detail: `${verdict} · ${opened} · ${handsWords(f, ' and ')}` };
    }
    case 'restore': {
      const f = fields.facts as ArchiveRestoreFacts;
      return {
        ...head,
        detail: `${f.added.toLocaleString('en-US')} rows added, 0 overwritten · from ${dayWords(f.copyAt, now)} ${clock(f.copyAt)}'s copy${why}`,
      };
    }
    case 're-key':
      return { ...head, detail: `the key was made and split · ${handsWords(fields.facts as ArchiveHands, ', ')}${why}` };
    case 're-split': {
      const h = fields.facts as ArchiveHands;
      return {
        ...head,
        detail: h.archivist === null
          ? "the Prime Minister kept the Archivist's share (vacant)"
          : h.archivistName
            ? `${h.archivistName} took the Archivist's share`
            : "the Archivist took their share",
      };
    }
  }
}
