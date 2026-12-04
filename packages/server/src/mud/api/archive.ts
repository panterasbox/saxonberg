/**
 * ArchiveApi — **the Record** (durable-record): what is kept, its nightly
 * copy, and who answers for it.
 *
 * The Record is the durable set — accounts, their logins, each character's
 * record (what char-gen chose), the standing ledgers, who holds each office,
 * the world clock — and its encrypted nightly copy, kept on the box and in
 * a private repo. The **Archivist** keeps it, independent like the Central
 * Bank: the seat arms the nightly reset with a reason, and runs the drill
 * and the restore on the box. Every act is a row of `archive_events`, read
 * the same by everyone through `archive` and `archive log`.
 *
 * ⚠ Not `RecordApi`: that is the per-player frame store and `recall`
 * (record-layer.md). The institution's code name is Archive throughout;
 * "the Record" is player-facing text.
 *
 * See docs/subsystems/archive.md.
 */

import { fileURLToPath } from 'url';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SecurityApi } from './security';
import { ArchiveLogic } from '../platform/idea/api/ArchiveLogic';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { Refusal } from '../lib/errors';
import type { ArchiveEventFields } from '../lib/archive/ArchiveEvent';

/** The nightly reset's three modes. */
export type ArchiveResetMode = 'off' | 'dry-run' | 'enforce';

/**
 * An act's words, worked out by the model so a controller only lays them
 * out: when it happened, how long ago, and a copy's size, counts and
 * fingerprint in the Record's own register.
 */
export interface ArchiveActWords {
  /** The dashboard's when: `04:00 today`, `yesterday 04:00`, `Sunday`, `2026-11-02`. */
  when: string;
  /** The log's when: `today 04:00`, `Sun 05:12`, `2026-11-02`. */
  stamp: string;
  /** ` (5 days ago)`, or empty under a day. */
  ago: string;
  /** Who made it: a named holder, `the founder` while the seat is the founder's, or empty for a copy. */
  who: string;
  /** A copy's `1.8 MB`. */
  size?: string;
  /** A copy's `412 identities, 1,240 standing entries`. */
  counts?: string;
  /** A copy's or a drill's `9f3c…a71e`. */
  fingerprint?: string;
  /** A restore's `3 users, 12 renown_events`, or `nothing missing`. */
  restored?: string;
}

/** One act on the Record, with the name of the person who made it. */
export type ArchiveAct = ArchiveEventFields & {
  /** The name of `by`'s character, when it was a named holder; null otherwise. */
  byName: string | null;
  words: ArchiveActWords;
};

/** What `archive` shows. */
export interface ArchiveDashboard {
  /** Who keeps the Record: the holder's name, or the founder by default. */
  keeper: { name: string | null; byDefault: boolean };
  /** False when this server has no key or no place to copy to. */
  copiesConfigured: boolean;
  lastCopy: ArchiveAct | null;
  lastDrill: ArchiveAct | null;
  /** When the newest passed drill ran, or null. */
  lastPassedDrillAt: number | null;
  /** `next` is the next run's `04:00`. */
  reset: { mode: ArchiveResetMode; hour: number; nextAt: number | null; next: string };
  /** The newest few acts. */
  recent: ArchiveAct[];
}

/** `archive reset`'s answer: the mode and hour now set, or a refusal. */
export type ArchiveResetAnswer =
  | { ok: true; mode: ArchiveResetMode; hour: number; next: string }
  | { ok: false; refusal: Refusal };

const LOGIC_PATH = '/platform/idea/api/archive';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/ArchiveLogic', import.meta.url),
);

/** Resolve the HMR-able ArchiveLogic singleton (sync). */
function logic(): ArchiveLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'ArchiveLogic') as
        | typeof ArchiveLogic
        | null) ?? ArchiveLogic)(),
  );
}

export class ArchiveApi {
  private constructor() {}

  /** The Record's dashboard — what `archive` shows, the same to everyone. */
  static dashboard(): Promise<ArchiveDashboard> {
    return logic().dashboard();
  }

  /** Every act on the Record, newest first (`archive log`). */
  static log(limit?: number): Promise<ArchiveAct[]> {
    return logic().log(limit);
  }

  /**
   * ⭐ The Archivist's one in-game act (`archive reset <mode> "<reason>"
   * [--at <hour>]`): writes the mode, the reason as the front door's notice
   * and the hour (each the seat's own Tier C dial), re-arms the nightly run
   * and records the act with who and why. The acting principal is the
   * dispatched context's, never a parameter. Refuses
   * `archive-not-archivist`, `archive-reason-required`, `archive-bad-hour`.
   */
  static setReset(mode: string, reason: string, hour?: string): Promise<ArchiveResetAnswer> {
    return logic().setReset(mode, reason, hour);
  }

  /**
   * ⭐ The nightly copy (D6, D9–D11): every durable collection, the
   * character records narrowed to what endures, sealed to the Archivist's
   * public key, written to the box (the newest fourteen kept) and pushed to
   * the archive repo, and recorded as a `copy` act — a failure too, with
   * its code and where it landed. `late` marks a copy made at boot for a
   * night the server missed; with `ifMissedSince`, nothing is copied unless
   * the newest copy is older than that instant (a fresh database has
   * missed nothing). Null when nothing was copied. The warden's alone.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/ArchiveWarden'))
  static copy(opts?: { late?: boolean; ifMissedSince?: number }): Promise<ArchiveAct | null> {
    return logic().copy(opts);
  }

  /**
   * True when this server can copy the Record: it holds the copy's public
   * key (`ARCHIVE_RECIPIENT`) and a place to keep it (`ARCHIVE_DIR`).
   */
  static copiesConfigured(): boolean {
    return logic().copiesConfigured();
  }

  /** The nightly reset's mode and hour, as the Archivist set them. */
  static resetSchedule(): { mode: ArchiveResetMode; hour: number } {
    return logic().resetSchedule();
  }
}

SecurityApi.decorateApiClass(ArchiveApi);
