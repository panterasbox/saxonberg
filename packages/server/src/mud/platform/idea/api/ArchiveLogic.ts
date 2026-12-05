// ArchiveLogic — the hot-reloadable logic singleton behind ArchiveApi.
// (Doc comment on the class so @internal lands on the reflection.)

import { mkdirSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import * as path from 'node:path';
import { simpleGit } from 'simple-git';
import { RecordCopy, type CopiedCollections } from '../../../../backend/RecordCopy';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { RESET_DISPOSITIONS } from '../../../lib/persistence/ResetPolicy';
import type { Collections } from '../../../lib/persistence/Collections';
import { PersistApi } from '../../../api/persist';
import { PersistableApi } from '../../../api/persistable';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { AppApi } from '../../../api/app';
import { PlayerApi } from '../../../api/player';
import { StuffApi } from '../../../api/stuff';
import { ExecutionContextApi } from '../../../api/execution-context';
import { Refusal } from '../../../lib/errors';
import ArchiveEvent, {
  type ArchiveCopyFailure,
  type ArchiveCopyFacts,
  type ArchiveDrillFacts,
  type ArchiveEventFields,
  type ArchiveRestoreFacts,
} from '../../../lib/archive/ArchiveEvent';
import { AVATAR_IDENTITY_PREFIX } from '../../../lib/character/Estate';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type ArchiveWarden from '../ArchiveWarden';
import type {
  ArchiveAct,
  ArchiveActWords,
  ArchiveDashboard,
  ArchiveResetMode,
  ArchiveResetAnswer,
} from '../../../api/archive';

const ArchiveApiCallers = SecurityPolicies.FromModule('/api/archive#ArchiveApi');

/** The seat that keeps the Record. */
export const ARCHIVIST = 'archivist';

/** The reset's hour when the Archivist never set one: 04:00 server time. */
export const DEFAULT_RESET_HOUR = 4;

/** How many acts the dashboard leads with. */
const RECENT_ACTS = 3;

/** How many acts `archive log` shows. */
const LOG_ACTS = 50;

/** The warden's template path — the one boot singleton that owns the schedule. */
const WARDEN_PATH = '/platform/idea/ArchiveWarden';

const DAY_MS = 24 * 60 * 60 * 1000;

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The modes `archive reset` accepts. */
const MODES: readonly ArchiveResetMode[] = ['off', 'dry-run', 'enforce'];

/**
 * A whole hour of the day from `4` or `04:00` (durable-record D9), or null.
 * Minutes other than `00` are not an hour.
 */
function parseHour(raw: string): number | null {
  const m = /^(\d{1,2})(?::00)?$/.exec(raw.trim());
  if (!m) return null;
  const h = Number(m[1]);
  return Number.isInteger(h) && h >= 0 && h <= 23 ? h : null;
}

/** The setting as stored, or `fallback` when unset or unreadable. */
function readSetting(key: string, fallback = ''): string {
  try {
    return AppApi.setting(key) || fallback;
  } catch {
    return fallback;
  }
}

/** The reset's mode as stored; anything unrecognized is `off`. */
function storedMode(): ArchiveResetMode {
  const raw = readSetting(AppSettingKeys.worldResetMode);
  return (MODES as readonly string[]).includes(raw) ? (raw as ArchiveResetMode) : 'off';
}

/** The reset's hour as stored; default 4. */
function storedHour(): number {
  return parseHour(readSetting(AppSettingKeys.worldResetHour)) ?? DEFAULT_RESET_HOUR;
}

/**
 * The hot-reloadable logic singleton behind {@link ArchiveApi} — the Record
 * (durable-record): its dashboard, its log, the Archivist's `archive reset`,
 * and (W2) the nightly copy.
 *
 * @internal every method is gated to the facade.
 */
export class ArchiveLogic extends ApiLogic {
  /** See {@link ArchiveApi.dashboard}. */
  @CallSecurity(ArchiveApiCallers)
  public async dashboard(): Promise<ArchiveDashboard> {
    const { CompactApi } = await import('../../../api/compact');
    const holder = await CompactApi.officeHolderOf(ARCHIVIST);
    const keeperName =
      holder.kind === 'explicit' ? await PlayerApi.storedNameOf(holder.holderPlayerId) : null;
    const lastCopy = await ArchiveEvent.newestOf('copy');
    const lastDrill = await ArchiveEvent.newestOf('drill');
    const lastPassed = await ArchiveEvent.newestPassedDrill();
    const recent = await ArchiveEvent.newest(RECENT_ACTS);
    return {
      keeper: { name: keeperName, byDefault: holder.kind !== 'explicit' },
      copiesConfigured: copiesConfigured(),
      lastCopy: lastCopy ? await actOf(lastCopy) : null,
      lastDrill: lastDrill ? await actOf(lastDrill) : null,
      lastPassedDrillAt: lastPassed?.at ?? null,
      reset: resetWords(),
      recent: await Promise.all(recent.map(actOf)),
    };
  }

  /** See {@link ArchiveApi.log}. */
  @CallSecurity(ArchiveApiCallers)
  public async log(limit: number = LOG_ACTS): Promise<ArchiveAct[]> {
    const rows = await ArchiveEvent.newest(Math.max(1, Math.min(limit, 500)));
    return Promise.all(rows.map(actOf));
  }

  /** See {@link ArchiveApi.setReset}. */
  @CallSecurity(ArchiveApiCallers)
  public async setReset(
    mode: string,
    reason: string,
    hour?: string,
  ): Promise<ArchiveResetAnswer> {
    const actor = (ExecutionContextApi.getActingAuthor() as Stuff | null) ?? null;
    const { CompactApi } = await import('../../../api/compact');
    if (!actor || !(await CompactApi.holdsOffice(actor, ARCHIVIST))) {
      return { ok: false, refusal: new Refusal('archive-not-archivist') };
    }
    const why = reason.trim().replace(/^["']|["']$/g, '').trim();
    if (!why) return { ok: false, refusal: new Refusal('archive-reason-required', { mode }) };
    let at: number | null = null;
    if (hour !== undefined && hour.trim() !== '') {
      at = parseHour(hour);
      if (at === null) return { ok: false, refusal: new Refusal('archive-bad-hour', { hour }) };
    }
    // ⭐ Each write is the seat's own Tier C dial (durable-record D14, D16):
    // the mode, the reason as the front door's notice, and the hour.
    const writes: Array<[string, string]> = [
      [AppSettingKeys.worldResetMode, mode],
      [AppSettingKeys.worldResetPolicy, why],
    ];
    if (at !== null) writes.push([AppSettingKeys.worldResetHour, String(at)]);
    for (const [key, value] of writes) {
      const wrote = await AppApi.setSetting(key, value, ARCHIVIST);
      if (!wrote.ok) return { ok: false, refusal: new Refusal('archive-not-archivist') };
    }
    wardenOf()?.rearm();
    const holder = await CompactApi.officeHolderOf(ARCHIVIST);
    await ArchiveEvent.of({
      at: Date.now(),
      kind: 'reset',
      outcome: 'ok',
      facts: { mode: mode as ArchiveResetMode, hour: at ?? storedHour() },
      by: actor.getIdentityPath() ?? '',
      byDefault: holder.kind !== 'explicit',
      reason: why,
    }).save();
    const set = resetWords();
    return { ok: true, mode: set.mode, hour: set.hour, next: set.next };
  }

  /** See {@link ArchiveApi.copy}. */
  @CallSecurity(ArchiveApiCallers)
  public async copy(opts: { late?: boolean; ifMissedSince?: number } = {}): Promise<ArchiveAct | null> {
    if (!copiesConfigured()) {
      console.warn('[archive] no copy tonight: ARCHIVE_RECIPIENT and ARCHIVE_DIR are not both set on this server');
      return null;
    }
    if (opts.ifMissedSince !== undefined) {
      // ⭐ A night is MISSED only by a server that copied before (D24): a
      // fresh database has missed nothing, and its first copy is the hour's.
      const last = await ArchiveEvent.newestOf('copy');
      if (!last || last.at >= opts.ifMissedSince) return null;
    }
    const takenAt = Date.now();
    const { collections, identities, standing } = await readDurableSet();
    const sealed = await RecordCopy.seal(collections, process.env.ARCHIVE_RECIPIENT!, takenAt);
    const dir = process.env.ARCHIVE_DIR!;
    const box = writeToBox(dir, sealed.bytes, takenAt);
    const repo = await pushToRepo(dir, sealed.bytes, takenAt, sealed.fingerprint);
    const failure: ArchiveCopyFailure | undefined = !box.ok ? 'box-write' : !repo.ok ? repo.failure : undefined;
    const facts: ArchiveCopyFacts = {
      identities,
      standing,
      bytes: sealed.bytes.byteLength,
      fingerprint: sealed.fingerprint,
      box: box.ok,
      repo: repo.ok,
      ...(failure ? { failure } : {}),
      ...(opts.late ? { late: true as const } : {}),
    };
    const row = ArchiveEvent.of({ at: takenAt, kind: 'copy', outcome: failure ? 'failed' : 'ok', facts });
    await row.save();
    console.warn(
      `[archive] copy ${failure ? `FAILED (${failure})` : 'made'}${opts.late ? ' (late)' : ''}: ` +
        `${identities} identities, ${standing} standing entries, ${facts.bytes} bytes, ${sealed.fingerprint} ` +
        `· box ${box.ok ? 'yes' : 'no'} · repo ${repo.ok ? 'yes' : 'no'}`,
    );
    return actOf(row);
  }

  /** See {@link ArchiveApi.copiesConfigured}. */
  @CallSecurity(ArchiveApiCallers)
  public copiesConfigured(): boolean {
    return copiesConfigured();
  }

  /** See {@link ArchiveApi.resetSchedule}. */
  @CallSecurity(ArchiveApiCallers)
  public resetSchedule(): { mode: ArchiveResetMode; hour: number } {
    return { mode: storedMode(), hour: storedHour() };
  }
}

/** How many nightly copies the box keeps. */
const BOX_COPIES = 14;

/**
 * Every durable collection's rows (D3): whole, except a collection with
 * `only`, whose rows are the character records narrowed to what endures —
 * so a copy never holds goods.
 */
async function readDurableSet(): Promise<{ collections: CopiedCollections; identities: number; standing: number }> {
  const collections: CopiedCollections = {};
  let identities = 0;
  let standing = 0;
  for (const name of Object.keys(RESET_DISPOSITIONS) as Collections[]) {
    const d = RESET_DISPOSITIONS[name];
    if (d.verb !== 'durable') continue;
    let rows: Array<Record<string, unknown>>;
    if (d.only) {
      const { AVATAR_DURABLE_FIELDS } = await import('../../../lib/character/Avatar');
      rows = (await PersistableApi.projectRecords(AVATAR_IDENTITY_PREFIX, AVATAR_DURABLE_FIELDS)).map((r) => ({ ...r }));
    } else {
      // `_id` comes back a string; `RecordCopy` restores its stored type.
      rows = await PersistApi.find(name, {});
    }
    collections[name] = rows;
    if (d.tally === 'identities') identities += rows.length;
    if (d.tally === 'standing') standing += rows.length;
  }
  return { collections, identities, standing };
}

/** `record-2026-12-04`, in the server's local date. */
function dayOf(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Write the copy to `<dir>/copies/record-<date>.age` and keep the newest fourteen (D11). */
function writeToBox(dir: string, bytes: Uint8Array, at: number): { ok: boolean } {
  try {
    const copies = path.join(dir, 'copies');
    mkdirSync(copies, { recursive: true });
    writeFileSync(path.join(copies, `record-${dayOf(at)}.age`), bytes);
    const files = readdirSync(copies)
      .filter((f) => /^record-\d{4}-\d{2}-\d{2}\.age$/.test(f))
      .sort();
    for (const old of files.slice(0, Math.max(0, files.length - BOX_COPIES))) {
      rmSync(path.join(copies, old));
    }
    return { ok: true };
  } catch (err) {
    console.error('[archive] the box would not take the copy:', err instanceof Error ? err.message : String(err));
    return { ok: false };
  }
}

/** The archive repo's push credential. Read only here; never logged. */
function pushToken(): string | undefined {
  const t = process.env.ARCHIVE_PUSH_TOKEN;
  return t && t.length > 0 ? t : undefined;
}

/** Strip the push token from any string before it can surface. */
function sanitize(message: string): string {
  const t = pushToken();
  return t ? message.split(t).join('***') : message;
}

/** `-c` options every git call here carries: the token as a header, never in a URL; the Record as author. */
function gitOptions(): string[] {
  const token = pushToken();
  return [
    ...(token ? ['-c', `http.extraHeader=AUTHORIZATION: bearer ${token}`] : []),
    '-c', 'user.name=The Record',
    '-c', 'user.email=record@saxonberg.invalid',
    '-c', 'commit.gpgsign=false',
  ];
}

/**
 * Overwrite `record.age` in the archive repo's clone, commit it and push
 * (D11). The repo's history is the restore points. A refusal or an
 * unreachable remote is caught and coded; the box copy stands either way.
 */
async function pushToRepo(
  dir: string,
  bytes: Uint8Array,
  at: number,
  fingerprint: string,
): Promise<{ ok: true } | { ok: false; failure: ArchiveCopyFailure }> {
  const url = process.env.ARCHIVE_REPO_URL;
  if (!url) return { ok: false, failure: 'not-configured' };
  const clone = path.join(dir, 'repo');
  try {
    if (!existsSync(path.join(clone, '.git'))) {
      mkdirSync(dir, { recursive: true });
      await simpleGit(dir).raw([...gitOptions(), 'clone', url, 'repo']);
    }
    const git = simpleGit(clone);
    // Only this server writes the archive repo, so its clone is never behind:
    // a failed night's commit is pushed with the next one.
    writeFileSync(path.join(clone, 'record.age'), bytes);
    await git.raw(['add', 'record.age']);
    await git.raw([...gitOptions(), 'commit', '--allow-empty', '-m', `copy ${dayOf(at)} ${fingerprint}`]);
    await git.raw([...gitOptions(), 'push', 'origin', 'HEAD:refs/heads/main']);
    return { ok: true };
  } catch (err) {
    const message = sanitize(err instanceof Error ? err.message : String(err));
    console.error('[archive] the archive repo did not take the copy:', message);
    const refused = /reject|denied|forbidden|403|401|protected|non-fast-forward/i.test(message);
    return { ok: false, failure: refused ? 'repo-refused' : 'repo-unreachable' };
  }
}

/** This server holds the copy's public key and a place to keep it. */
function copiesConfigured(): boolean {
  return Boolean(process.env.ARCHIVE_RECIPIENT && process.env.ARCHIVE_DIR);
}

/** The booted warden, or null before the boot manifest stood it up. */
function wardenOf(): ArchiveWarden | null {
  return StuffApi.findByTemplatePath<ArchiveWarden>(WARDEN_PATH) ?? null;
}

/** The reset as set, with its next run in words. */
function resetWords(): ArchiveDashboard['reset'] {
  const hour = storedHour();
  const nextAt = wardenOf()?.nextRunAt() ?? null;
  const next = nextAt !== null ? clock(nextAt) : `${String(hour).padStart(2, '0')}:00`;
  return { mode: storedMode(), hour, nextAt, next };
}

/** `04:00`, in the server's local time. */
function clock(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Local midnight today, epoch ms. */
function midnightOf(now: number): number {
  const t = new Date(now);
  return new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
}

/** The dashboard's when. */
function whenWords(at: number, now: number): string {
  const midnight = midnightOf(now);
  if (at >= midnight) return `${clock(at)} today`;
  if (at >= midnight - DAY_MS) return `yesterday ${clock(at)}`;
  if (at >= midnight - 6 * DAY_MS) return WEEKDAYS[new Date(at).getDay()]!;
  return new Date(at).toISOString().slice(0, 10);
}

/** The log's when. */
function stampWords(at: number, now: number): string {
  const midnight = midnightOf(now);
  if (at >= midnight) return `today ${clock(at)}`;
  if (at >= midnight - 6 * DAY_MS) return `${WEEKDAYS[new Date(at).getDay()]!.slice(0, 3)} ${clock(at)}`;
  return new Date(at).toISOString().slice(0, 10);
}

/** ` (5 days ago)`, or empty under a day. */
function agoWords(at: number, now: number): string {
  const days = Math.floor((now - at) / DAY_MS);
  if (days < 1) return '';
  return ` (${days} day${days === 1 ? '' : 's'} ago)`;
}

/** `9f3c…a71e`. */
function shortFingerprint(fingerprint: string): string {
  return fingerprint.length > 10 ? `${fingerprint.slice(0, 4)}…${fingerprint.slice(-4)}` : fingerprint;
}

/** `1.8 MB`. */
function sizeWords(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** One row as an act, with the name of whoever made it and its words. */
async function actOf(row: ArchiveEvent, now: number = Date.now()): Promise<ArchiveAct> {
  const fields: ArchiveEventFields = row.toFields();
  let byName: string | null = null;
  if (fields.by && !fields.byDefault && fields.by.startsWith(AVATAR_IDENTITY_PREFIX)) {
    byName = await PlayerApi.storedNameOf(fields.by.slice(AVATAR_IDENTITY_PREFIX.length));
  }
  const words: ArchiveActWords = {
    when: whenWords(fields.at, now),
    stamp: stampWords(fields.at, now),
    ago: agoWords(fields.at, now),
    who: fields.kind === 'copy' ? '' : fields.byDefault ? 'the founder' : (byName ?? 'the Archivist'),
  };
  const facts = fields.facts as Partial<ArchiveCopyFacts & ArchiveDrillFacts & ArchiveRestoreFacts>;
  if (fields.kind === 'copy') {
    const n = (v: number | undefined) => (v ?? 0).toLocaleString('en-US');
    words.size = sizeWords(facts.bytes ?? 0);
    words.counts = `${n(facts.identities)} identities, ${n(facts.standing)} standing entries`;
  }
  if (facts.fingerprint) words.fingerprint = shortFingerprint(facts.fingerprint);
  if (fields.kind === 'restore') {
    const put = Object.entries(facts.restored ?? {}).filter(([, count]) => count > 0);
    words.restored = put.length ? put.map(([c, count]) => `${count} ${c}`).join(', ') : 'nothing missing';
  }
  return { ...fields, byName, words };
}
